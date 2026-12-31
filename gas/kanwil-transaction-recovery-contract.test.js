'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, 'KanwilPersistenceService.gs'), 'utf8');
assert.match(source, /function kanwilRecoveryErrorV1_\(/);
const functions = [
  'saveKanwilApplication',
  'reconcileKanwilBatch',
  'cancelKanwilIncompleteEntriesV1',
  'reviseKanwilApplication',
  'reviewKanwilApplication',
  'commitKanwilApplication'
];
for (const name of functions) {
  const start = source.indexOf('function ' + name + '(');
  assert.ok(start >= 0, name + ' must exist');
  const next = source.slice(start + 1).search(/\nfunction [A-Za-z0-9_]+\(/);
  const body = source.slice(start, next < 0 ? source.length : start + 1 + next);
  assert.match(body, /kanwilRecoveryErrorV1_\(/, name + ' must surface recovery outcome');
  assert.doesNotMatch(body, /catch\s*\(rollbackError\)\s*\{\s*\}/,
    name + ' must not swallow rollback failure');
}
assert.match(source, /KANWIL_STAGING_WRITE_FAILED_ROLLED_BACK/);
assert.match(source, /KANWIL_RECONCILIATION_WRITE_FAILED_ROLLED_BACK/);
assert.match(source, /record row:/);
assert.match(source, /staging column/);
assert.match(source, /function kanwilRestoreCellV1_\(sheet,row,column,value,label\)/,
  'staging rollback must use a shared read-back verifier');
assert.match(source, /const actual=range\.getValue\(\)/,
  'rollback must read the restored cell back from storage');
assert.match(source, /function kanwilRestoreRowV1_\(sheet,row,values,label\)/,
  'existing finalized record rollback must use a row-level read-back verifier');
assert.match(source, /const actual=range\.getValues\(\)\[0\]/,
  'row rollback must read the complete restored row back from storage');
assert.match(source, /kanwilRestoreRowV1_\(sheets\.records,existingRecordIndex\+1,previousRecordRow,'review existing record row'\)/,
  'review rollback must verify restoration of an existing finalized record row');
assert.match(source, /KANWIL_ROLLBACK_READBACK_MISMATCH/,
  'silent/no-op cell restoration must be reported as incomplete recovery');
assert.match(source, /kanwilRestoreCellV1_\(sheets\.staging,index\+1,h\[key\]\+1,value,'revision '\+key\)/,
  'revision rollback must verify every restored staging cell');
assert.match(source, /kanwilRestoreCellV1_\(sheets\.staging,index\+1,column\+1,value,'review\/commit staging column '\+column\)/,
  'review and commit rollback must verify restored staging cells');
const reviewStart = source.indexOf('function reviewKanwilApplication(');
const reviewEnd = source.indexOf('\nfunction ', reviewStart + 1);
const reviewBody = source.slice(reviewStart, reviewEnd);
assert.match(reviewBody, /const correlationId=Utilities\.getUuid\(\)/,
  'review/commit transaction must allocate one correlation ID before constructing the finalized record');
assert.match(reviewBody, /correlation_id:correlationId/,
  'finalized record must share the transaction correlation ID with lifecycle and audit events');
assert.equal((reviewBody.match(/const correlationId=Utilities\.getUuid\(\)/g)||[]).length, 1,
  'review transaction must not create a second correlation ID that disconnects record, lifecycle, and audit evidence');

const commitStart = source.indexOf('function commitKanwilApplication(');
const commitEnd = source.indexOf('\nfunction ', commitStart + 1);
const commitBody = source.slice(commitStart, commitEnd);
assert.match(commitBody, /kanwilRestoreCellV1_\(sheets\.staging,index\+1,column\+1,value,'commit staging column '\+column\)/,
  'commit rollback must verify each restored staging cell');
const recoveryStart = source.indexOf('function kanwilBuildRecoveryInspectionV1_(');
const recoveryEnd = source.indexOf('\nfunction ', recoveryStart + 1);
const recoveryBody = source.slice(recoveryStart, recoveryEnd);
assert.ok(recoveryBody.includes("String(row.source_evidence_status||'')!==(String(batch.source_channel||'').toUpperCase()==='CSV'?'SERVER_VERIFIED_CSV':'CLIENT_ATTESTED')"),
  'recovery inspection must accept server-verified CSV evidence and client-attested Excel evidence according to channel');

const reconciliationStart = source.indexOf('function kanwilBuildBatchReconciliationV1_(');
const reconciliationEnd = source.indexOf('\nfunction ', reconciliationStart + 1);
const reconciliationBody = source.slice(reconciliationStart, reconciliationEnd);
assert.ok(reconciliationBody.includes("tabularChannel==='CSV'?'SERVER_VERIFIED_CSV':'CLIENT_ATTESTED'"),
  'batch reconciliation must validate CSV server-verified and Excel client-attested source evidence');
assert.ok(reconciliationBody.includes("mismatches.push({code:'SOURCE_ROW_MANIFEST_MISMATCH'"),
  'batch reconciliation must verify the source-row manifest for both tabular evidence modes');
assert.match(source, /function kanwilVerifyDriveArchiveV1_\(file,expectedFolderId\)/,
  'archive verification must be centralized');
const archiveStart = source.indexOf('function kanwilVerifyDriveArchiveV1_(');
const archiveEnd = source.indexOf('\nfunction ', archiveStart + 1);
const archiveBody = source.slice(archiveStart, archiveEnd);
assert.match(archiveBody, /DriveApp\.getFolderById\(folderId\)/,
  'archive verification must resolve the configured folder identity');
assert.match(archiveBody, /folder\.getSharingAccess\(\)/,
  'archive verification must check inherited folder sharing exposure');
assert.match(archiveBody, /KANWIL_DRIVE_ARCHIVE_INHERITED_PUBLIC_SHARING_FORBIDDEN/,
  'public sharing inherited from the archive folder must fail closed');
assert.match(archiveBody, /parentIds\.length!==1\|\|parentIds\[0\]!==folderId/,
  'archive file must have exactly the configured parent folder');
assert.match(archiveBody, /folder\.isTrashed\(\)/,
  'archive verification must reject a trashed configured folder');
assert.match(reconciliationBody, /SOURCE_ROW_IDENTITY_INVALID_OR_DUPLICATE/,
  'batch reconciliation must reject duplicate or invalid persisted source row identities');
assert.match(recoveryBody, /SOURCE_ROW_IDENTITY_INVALID_OR_DUPLICATE/,
  'recovery inspection must reject duplicate or invalid persisted source row identities');

assert.ok(source.includes('COMMIT_RECORD_CORRELATION_MISMATCH'),
  'reconciliation must detect a final record whose transaction correlation differs from its terminal commit event');
assert.match(source, /String\(row\.correlation_id\|\|''\)===String\(terminal\.correlation_id\|\|''\)/,
  'approval and terminal commit events must share one transaction correlation ID');

assert.ok(recoveryBody.includes("if(String(row.source_evidence_status||'')===(String(batch.source_channel||'').toUpperCase()==='CSV'?'SERVER_VERIFIED_CSV':'CLIENT_ATTESTED'))"),
  'recovery inspection must verify source-row manifest for both CSV server-verified and Excel client-attested evidence');

console.log('Kanwil transaction recovery reporting contracts: PASS');
