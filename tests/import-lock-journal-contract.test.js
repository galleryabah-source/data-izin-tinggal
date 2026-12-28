'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const read = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const dataset = read('gas/DatasetService.gs');
const importer = read('gas/ImportService.gs');
function fn(source, name) {
  const marker = 'function ' + name + '(';
  const start = source.indexOf(marker);
  assert.notEqual(start, -1, 'function exists: ' + name);
  const open = source.indexOf('{', start);
  let depth = 0, quote = '', state = 'code';
  for (let i = open; i < source.length; i++) {
    const c = source[i], n = source[i + 1];
    if (state === 'line') { if (c === '\\n') state = 'code'; continue; }
    if (state === 'block') { if (c === '*' && n === '/') { state = 'code'; i++; } continue; }
    if (state === 'string') { if (c === '\\\\') { i++; continue; } if (c === quote) state = 'code'; continue; }
    if (c === '/' && n === '/') { state = 'line'; i++; continue; }
    if (c === '/' && n === '*') { state = 'block'; i++; continue; }
    if (c === "'" || c === '"' || c === '`') { quote = c; state = 'string'; continue; }
    if (c === '{') depth++;
    if (c === '}' && --depth === 0) return source.slice(open + 1, i);
  }
  throw new Error('Unbalanced function: ' + name);
}
const ensure = fn(dataset, 'ensureDataset_');
const locked = fn(dataset, 'ensureDatasetLockedV1_');
assert.ok(ensure.includes('waitLock(30000)'), 'standalone dataset provisioning acquires a lock');
assert.ok(ensure.includes('ensureDatasetLockedV1_(schema,actor)'), 'standalone provisioning delegates to lock-held helper');
assert.ok(ensure.includes('finally{lock.releaseLock();}'), 'standalone provisioning releases lock');
assert.ok(!locked.includes('LockService') && !locked.includes('waitLock') && !locked.includes('releaseLock'),
  'lock-held helper never acquires a nested lock');
assert.ok(locked.includes('getDatasetBySignature_(schema.signature)'), 'lock-held helper rechecks dataset identity under lock');
const commit = fn(importer, 'commitImportInternalV1_');
const initialGuard = commit.indexOf("requirePermission_('dataset.import')");
const acquire = commit.indexOf('lock.waitLock(30000)');
const reauth = commit.indexOf("requirePermission_('dataset.import')", initialGuard + 1);
const journal = commit.indexOf('assertImportJournalReadyV1_(');
const provision = commit.indexOf('ensureDatasetLockedV1_(');
assert.ok(initialGuard >= 0 && initialGuard < acquire, 'import checks permission before lock acquisition');
assert.ok(acquire >= 0 && reauth > acquire, 'import reauthorizes after acquiring the lock');
assert.ok(journal > reauth && provision > journal, 'journal preflight occurs before dataset provisioning');
assert.ok(!commit.includes('ensureDataset_(schema,'), 'import never enters the nested-lock wrapper');
const journalFn = fn(importer, 'assertImportJournalReadyV1_');
assert.ok(journalFn.includes('JSON.stringify(importHeaders)!==JSON.stringify(requiredImport)'), 'import journal enforces canonical column order');
assert.ok(journalFn.includes('JSON.stringify(auditHeaders)!==JSON.stringify(requiredAudit)'), 'audit journal enforces canonical column order');
for (const token of ['IMPORT_LOG_NOT_READY','AUDIT_LOG_NOT_READY','IMPORT_LOG_SCHEMA_INVALID','AUDIT_LOG_SCHEMA_INVALID']) {
  assert.ok(journalFn.includes(token), 'journal preflight fails closed: ' + token);
}
const sourceConnector = read('gas/SourceConnectorService.gs');
assert.ok(fn(sourceConnector, 'commitGoogleSourceImport').includes('commitImportInternalV1_('),
  'Google Sheets source uses the canonical import transaction');
console.log('Import lock and journal preflight contract passed.');
