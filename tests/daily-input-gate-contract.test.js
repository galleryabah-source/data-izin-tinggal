'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../gas/DailyInputService.gs'), 'utf8');
const packageJson = JSON.parse(fs.readFileSync(path.join(__dirname, '../package.json'), 'utf8'));

// Gate 9.1 must remain blocked even when CONFIG contains permissive values.
// The code-level release guard is an independent, fail-closed control.
const ledgerHeaders = [
  'record_id','submission_id','service_family','operational_date','office_key','office_name',
  'contract_version','revision','status','measures_json','total','source_record_id',
  'source_submission_id','created_by','created_at','updated_by','updated_at',
  'submitted_by','submitted_at','reviewed_by','reviewed_at','decision_reason',
  'correction_reason','payload_hash','late_entry_reason'
];
const auditHeaders = ['event_id','timestamp','actor','action','dataset_key','correlation_id','affected_rows','status','details'];
const makeSheet = headers => ({
  getLastRow: () => 1,
  getLastColumn: () => headers.length,
  getFrozenRows: () => 1,
  getRange: () => ({ getValues: () => [headers] })
});
const sheets = {
  DAILY_INPUT_LEDGER: makeSheet(ledgerHeaders),
  DAILY_INPUT_AUDIT: makeSheet(auditHeaders)
};
const configRows = [
  ['key','value'],
  ['DAILY_INPUT_GATE_9_1','PASS'],
  ['DAILY_INPUT_ENABLED','true']
];
const context = {
  SHEETS: { CONFIG: 'CONFIG' },
  PropertiesService: {
    getScriptProperties: () => ({
      getProperty: key => ({
        SPREADSHEET_ID: 'canonical-store',
        DAILY_INPUT_SPREADSHEET_ID: 'separate-daily-store'
      })[key] || ''
    })
  },
  SpreadsheetApp: {
    openById: id => ({
      getId: () => id,
      getSheetByName: name => sheets[name] || null
    })
  },
  getDb_: () => ({
    getSheetByName: name => name === 'CONFIG' ? {
      getDataRange: () => ({ getValues: () => configRows })
    } : null
  }),
  requirePermission_: permission => ({ email: 'operator@example.test', role: 'OPERATOR', permissions: [permission] })
};
vm.createContext(context);
vm.runInContext(source, context);

const policy = vm.runInContext('getDailyInputPolicyV1()', context);
assert.equal(policy.enabled, false, 'CONFIG PASS + feature flag true cannot bypass the code-level gate');
assert.equal(policy.gateStatus, 'PASS');
assert.equal(policy.featureEnabled, true);
assert.equal(policy.ownerOverride, false);
assert.ok(policy.blockers.includes('CODE_GUARD_DISABLED'));
assert.throws(
  () => vm.runInContext('assertDailyInputEnabled_()', context),
  /DAILY_INPUT_GATE_BLOCKED/,
  'All Daily Input execution must remain blocked while the code guard is closed'
);

// Ensure each state-changing RPC keeps authorization and the independent gate
// before acquiring locks or reaching the staging ledger.
function functionBody(name) {
  const match = source.match(new RegExp('function\\s+' + name + '\\s*\\([^)]*\\)\\s*\\{'));
  assert.ok(match, 'Function exists: ' + name);
  const start = match.index + match[0].length;
  let depth = 1, quote = '', state = 'code';
  for (let i = start; i < source.length; i++) {
    const c = source[i];
    if (state === 'string') {
      if (c === '\\') { i++; continue; }
      if (c === quote) state = 'code';
      continue;
    }
    if (c === "'" || c === '"') { quote = c; state = 'string'; continue; }
    if (c === '{') depth++;
    if (c === '}' && --depth === 0) return source.slice(start, i);
  }
  throw new Error('Unclosed function: ' + name);
}
for (const name of [
  'saveDailyDraft','submitDailyInput','reviewDailySubmission',
  'correctDailySubmission','voidDailySubmission','reopenDailySubmission'
]) {
  const body = functionBody(name);
  const permission = body.indexOf('requirePermission_(');
  const gate = body.indexOf('assertDailyInputEnabled_()');
  const lock = body.indexOf('LockService.getScriptLock()');
  assert.ok(permission >= 0 && gate > permission, name + ': permission check precedes Gate 9.1 check');
  assert.ok(lock < 0 || gate < lock, name + ': Gate 9.1 check precedes lock acquisition');
}
const provisionBody = functionBody('provisionDailyInputStorageV1');
const provisionPermission = provisionBody.indexOf("requirePermission_('admin.config')");
const provisionLock = provisionBody.indexOf('LockService.getScriptLock()');
const provisionPermissionAfterLock = provisionBody.lastIndexOf("requirePermission_('admin.config')");
assert.ok(provisionPermission >= 0 && provisionPermission < provisionLock,
  'Staging provisioning requires admin.config before lock acquisition');
assert.ok(provisionPermissionAfterLock > provisionLock,
  'Staging provisioning revalidates admin.config after acquiring the lock');
assert.ok(provisionBody.includes('dailyStagingId_()') && provisionBody.includes('id===canonicalId'),
  'Staging provisioning validates a dedicated spreadsheet distinct from canonical storage');
assert.ok(!provisionBody.includes('getDb_()') && !provisionBody.includes('SHEETS.CONFIG'),
  'Staging provisioning does not write to or provision canonical storage');

const sheetBody = functionBody('ensureDailyInputSheet_');
assert.ok(sheetBody.indexOf('assertDailyInputEnabled_()') < sheetBody.indexOf('getDailyStagingDb_()'),
  'Shared ledger helper checks Gate 9.1 before opening staging storage');

assert.ok(packageJson.scripts.test.includes('tests/daily-input-gate-contract.test.js'),
  'Daily Input gate contract is part of the required npm test suite');
console.log('Daily Input Gate 9.1 bypass-resistance contract: PASS');
