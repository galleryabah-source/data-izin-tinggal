'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const read = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const dataset = read('gas/DatasetService.gs');
const importer = read('gas/ImportService.gs');
function fn(source, name) {
  const start = source.indexOf('function ' + name + '(');
  assert.notEqual(start, -1, 'function exists: ' + name);
  const end = source.indexOf('\\nfunction ', start + 1);
  return source.slice(start, end < 0 ? source.length : end);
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
