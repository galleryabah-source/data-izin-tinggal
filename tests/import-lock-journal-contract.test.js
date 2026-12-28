'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const read = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const dataset = read('gas/DatasetService.gs');
const importer = read('gas/ImportService.gs');
function fn(source, name) {
  const re = new RegExp('function\\s+' + name.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\$&') + '\\s*\\(');
  const match = re.exec(source);
  assert.ok(match, 'function exists: ' + name);
  const open = source.indexOf('{', match.index);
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
assert.match(ensure, /waitLock\\(30000\\)/, 'standalone dataset provisioning acquires a lock');
assert.match(ensure, /ensureDatasetLockedV1_\\(schema,actor\\)/, 'standalone provisioning delegates to lock-held helper');
assert.match(ensure, /finally\\{lock\\.releaseLock\\(\\);\\}/, 'standalone provisioning releases lock');
assert.doesNotMatch(locked, /LockService|waitLock|releaseLock/, 'lock-held helper never acquires a nested lock');
assert.match(locked, /getDatasetBySignature_\\(schema\\.signature\\)/, 'lock-held helper rechecks dataset identity under lock');
const commit = fn(importer, 'commitImportInternalV1_');
const initialGuard = commit.indexOf("requirePermission_('dataset.import')");
const acquire = commit.indexOf('lock.waitLock(30000)');
const reauth = commit.indexOf("requirePermission_('dataset.import')", initialGuard + 1);
const journal = commit.indexOf('assertImportJournalReadyV1_(');
const provision = commit.indexOf('ensureDatasetLockedV1_(');
assert.ok(initialGuard >= 0 && initialGuard < acquire, 'import checks permission before lock acquisition');
assert.ok(acquire >= 0 && reauth > acquire, 'import reauthorizes after acquiring the lock');
assert.ok(journal > reauth && provision > journal, 'journal preflight occurs before dataset provisioning');
assert.doesNotMatch(commit, /ensureDataset_\\(/, 'import never enters the nested-lock wrapper');
const journalFn = fn(importer, 'assertImportJournalReadyV1_');
assert.match(journalFn, /IMPORT_LOG_NOT_READY/, 'missing import journal fails closed');
assert.match(journalFn, /AUDIT_LOG_NOT_READY/, 'missing audit journal fails closed');
assert.match(journalFn, /IMPORT_LOG_SCHEMA_INVALID/, 'malformed import journal fails before dataset creation');
assert.match(journalFn, /AUDIT_LOG_SCHEMA_INVALID/, 'malformed audit journal fails before dataset creation');
const googleCommit = fn(read('gas/SourceConnectorService.gs'), 'commitGoogleSourceImport');
assert.match(googleCommit, /commitImportInternalV1_\\(/, 'Google Sheets source uses the canonical import transaction');
console.log('Import lock and journal preflight contract passed.');
