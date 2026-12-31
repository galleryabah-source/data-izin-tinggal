'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, 'KanwilPersistenceService.gs'), 'utf8');
const start = source.indexOf('function saveKanwilImportBatch(');
const end = source.indexOf('\nfunction kanwilLoosePayloadV1_', start);
assert.ok(start >= 0 && end > start, 'Kanwil import handler must exist');
const body = source.slice(start, end);
[
  'KANWIL_FILE_ARCHIVE_EVIDENCE_INCOMPLETE',
  'KANWIL_FILE_MANIFEST_COUNT_MISMATCH',
  'KANWIL_FILE_STAGING_MANIFEST_MISMATCH',
  'KANWIL_FILE_ROW_EVIDENCE_MISMATCH',
  'kanwilVerifyDriveArchiveV1_({',
  'archiveVerified:true',
  'stagingRowsVerified:persistedRows.length'
].forEach(fragment => assert.ok(body.includes(fragment), 'missing retry integrity guard: ' + fragment));
assert.ok(!body.includes('return {ok:true,batchId:String(previous[fh.batch_id]),fileId:String(previous[fh.file_id]),idempotent:true};'), 'unverified prior-file success must not remain');
const manualStart=source.indexOf('function saveKanwilApplication(payload){');
const manualEnd=source.indexOf('\nfunction saveKanwilImportBatch(',manualStart);
assert.ok(manualStart>=0&&manualEnd>manualStart,'Kanwil manual intake handler must exist');
const manualBody=source.slice(manualStart,manualEnd);
assert.ok(manualBody.includes('submissionMatches.length>1'), 'manual intake must fail closed on duplicate submission IDs');
assert.ok(manualBody.includes('KANWIL_STAGING_IDEMPOTENCY_KEY_DUPLICATE'), 'manual intake must reject ambiguous idempotency identity');
assert.ok(manualBody.includes('LockService.getScriptLock()'), 'manual intake must serialize duplicate application checks with a script lock');
assert.ok(manualBody.includes('const applicationNumberKey=kanwilApplicationNumberKeyV1_(p.nomor_permohonan)') && manualBody.includes('kanwilApplicationNumberKeyV1_(saved.nomor_permohonan)===applicationNumberKey'), 'manual intake must use canonical application number normalization');
assert.ok(manualBody.includes('duplicateFinal') && manualBody.includes('recordHeader.application_number'), 'manual intake must check application-number uniqueness against final records');
assert.ok(body.includes('committedApplicationKeys') && body.includes('DUPLICATE_APPLICATION_NUMBER_FINAL_RECORD'), 'file import must reject application numbers already present in final records');
assert.ok(!/no_paspor/.test(body), 'file import duplicate identity evidence must use canonical no_passport field');
assert.ok(body.includes('saved.no_passport') && body.includes('normalized.no_passport'), 'file import duplicate identity comparison must use canonical passport field');
const duplicateListStart = source.indexOf('function listKanwilApplications(');
const duplicateListEnd = source.indexOf('\nfunction ', duplicateListStart + 12);
const duplicateListBody = source.slice(duplicateListStart, duplicateListEnd);
assert.ok(!/no_paspor/.test(duplicateListBody), 'staging duplicate trace must use canonical no_passport field');
assert.ok(duplicateListBody.includes('originalPayload.no_passport') && duplicateListBody.includes('normalized.no_passport'), 'staging duplicate trace must compare canonical passport field');
const keyStart = source.indexOf('function kanwilApplicationNumberKeyV1_(value){');
const keyEnd = source.indexOf('\nfunction kanwilPayloadV1_', keyStart);
assert.ok(keyStart >= 0 && keyEnd > keyStart, 'canonical application-number key helper must exist');
const keySource = source.slice(keyStart, keyEnd);
const applicationNumberKey = new Function(keySource + '\nreturn kanwilApplicationNumberKeyV1_;')();
assert.equal(applicationNumberKey(' kw-2026 / 001 '), 'KW-2026 / 001');
assert.equal(applicationNumberKey('ＫＷ-２０２６ / ００１'), 'KW-2026 / 001', 'NFKC must normalize full-width characters');
assert.equal(applicationNumberKey('kw-2026   / 001'), 'KW-2026 / 001', 'whitespace variants must share a duplicate key');
assert.ok(source.includes('kanwilApplicationNumberKeyV1_(saved.nomor_permohonan)===applicationNumberKey'), 'manual intake must use the canonical duplicate key');
assert.ok(body.includes('kanwilApplicationNumberKeyV1_(saved.nomor_permohonan)!==appNo'), 'file import must use the canonical duplicate key');
assert.ok(source.includes('kanwilApplicationNumberKeyV1_(saved.nomor_permohonan)===appNo'), 'revision must use the canonical duplicate key');
assert.ok((source.match(/kanwilApplicationNumberKeyV1_\(r\[rh\.application_number\]\)/g) || []).length === 2, 'review and commit must guard finalized record duplicates using the canonical key');

assert.ok(source.includes("const linkedRecords=records.slice(1).filter(r=>String(r[rh.source_staging_id]||'')===id)"), 'commit must enforce a unique staging-to-final-record link');
assert.ok(source.includes("KANWIL_STAGING_ALREADY_HAS_FINAL_RECORD") && source.includes("KANWIL_COMMITTED_RECORD_NOT_UNIQUE"), 'commit must fail closed for existing or ambiguous final-record links');
assert.ok(source.includes('function kanwilAssertCommittedRecordLinkV1_(sheets,stagingId,stagingRow,stagingHeader){'), 'committed retry must verify the canonical staging-to-record link');
assert.ok(source.includes('KANWIL_COMMITTED_RECORD_LINK_MISSING') && source.includes('KANWIL_COMMITTED_RECORD_NOT_UNIQUE'), 'committed retry must fail closed for missing or duplicate final records');
assert.ok(source.includes('KANWIL_COMMITTED_STAGING_PAYLOAD_HASH_MISMATCH') && source.includes('KANWIL_COMMITTED_RECORD_EVIDENCE_MISMATCH'), 'committed retry must verify staging and final payload evidence');
assert.ok(source.includes("if(state==='COMMITTED'&&action==='APPROVE'){\n      const committed=kanwilAssertCommittedRecordLinkV1_(sheets,id,row,h);"), 'review idempotency must verify the committed record before returning success');
assert.ok(source.includes("if(state==='COMMITTED'){\n      const committed=kanwilAssertCommittedRecordLinkV1_(sheets,id,row,h);"), 'commit idempotency must verify the committed record before returning success');
assert.ok(source.includes("matches.length?'KANWIL_STAGING_ID_NOT_UNIQUE':'KANWIL_STAGING_NOT_FOUND'"), 'review and commit must reject duplicate staging identifiers');

assert.ok(source.includes('function kanwilAssertCommittedHistoryV1_(sheets,stagingId,recordId,stagingRow,stagingHeader){'), 'committed retry must validate revision and event history');
assert.ok(source.includes('KANWIL_EVENT_SEQUENCE_GAP_OR_DUPLICATE'), 'event sequence gaps and duplicates must fail closed');
assert.ok(source.includes('KANWIL_REVISION_HISTORY_MISSING_OR_AMBIGUOUS') && source.includes('KANWIL_REVISION_HISTORY_HASH_MISMATCH'), 'revision history must match the current staging revision and payload hash');
assert.ok(source.includes('KANWIL_COMMIT_EVENT_EVIDENCE_MISMATCH') && source.includes('KANWIL_COMMIT_AUDIT_CORRELATION_MISMATCH'), 'terminal commit event must correlate to exactly one audit record');
assert.ok(source.includes('kanwilAssertCommittedHistoryV1_(sheets,stagingId,String(record[header.record_id]),stagingRow,stagingHeader)'), 'committed record retry must invoke history verification');

assert.ok(source.includes('function kanwilBatchHistoryMismatchesV1_(batchId,stageRows,allStaging,records,events,revisions,audit){'), 'batch reconciliation must inspect lifecycle history');
assert.ok(source.includes('EVENT_SEQUENCE_GAP_OR_DUPLICATE') && source.includes('REVISION_HISTORY_SEQUENCE_MISMATCH'), 'batch reconciliation must reject event and revision sequence drift');
assert.ok(source.includes('COMMIT_EVENT_CARDINALITY') && source.includes('COMMIT_EVENT_RECORD_EVIDENCE_MISMATCH'), 'batch reconciliation must verify commit event cardinality and record evidence');
assert.ok(source.includes('COMMIT_AUDIT_CORRELATION_MISMATCH') && source.includes('NONCOMMITTED_FINALIZATION_EVIDENCE'), 'batch reconciliation must correlate commit audit and reject premature finalization');
assert.ok(source.includes('kanwilRowsAsObjectsV1_(sheets.events),kanwilRowsAsObjectsV1_(sheets.revisions),kanwilRowsAsObjectsV1_(sheets.audit)'), 'reconciliation endpoint must pass event, revision and audit evidence');
assert.ok(source.includes("if(!id){add('STAGING_ID_MISSING'"), 'reconciliation must reject blank staging identities');
assert.ok(source.includes("STAGING_ID_NOT_GLOBALLY_UNIQUE"), 'reconciliation must check staging identity uniqueness across batches');
assert.ok(source.includes('kanwilBatchHistoryMismatchesV1_(batchId,stageRows,staging,records,events,revisions,audit)'), 'reconciliation must provide the complete staging set for global identity checks');
assert.ok(source.includes('if(linked.length===1&&terminal){'), 'commit evidence validation must not dereference a missing final record');
assert.ok(source.includes('FILE_ID_NOT_GLOBALLY_UNIQUE') && source.includes('DUPLICATE_SOURCE_FILE_IDENTITY'), 'batch reconciliation must detect cross-batch file identity collisions');
assert.ok(source.includes('function kanwilVerifyDriveArchiveV1_(file,expectedFolderId){'), 'runtime reconciliation must verify the archived Drive object');
assert.ok(source.includes('KANWIL_DRIVE_ARCHIVE_TRASHED') && source.includes('KANWIL_DRIVE_ARCHIVE_PARENT_FOLDER_MISMATCH') && source.includes('KANWIL_DRIVE_ARCHIVE_CONTENT_MISMATCH'), 'Drive archive verification must reject trashed, misplaced, or changed archive objects');
assert.ok(source.includes('KANWIL_DRIVE_ARCHIVE_PUBLIC_SHARING_FORBIDDEN') && source.includes('DriveApp.Access.ANYONE_WITH_LINK'), 'Drive archive verification must reject public link sharing');
assert.ok(source.includes('kanwilVerifyDriveArchiveV1_({') && source.includes('},folderId);'), 'idempotent retry must reuse the full Drive archive security verifier');
assert.ok(source.includes('DRIVE_FILE_ID_NOT_GLOBALLY_UNIQUE') && source.includes('DRIVE_SERVER_HASH_METADATA_MISMATCH'), 'batch reconciliation must validate global Drive identity and server-verified hash metadata');
assert.ok(source.includes('kanwilVerifyDriveArchiveV1_(file,driveFolderId)'), 'batch reconciliation must perform live Drive archive readback');
assert.ok(source.includes('DRIVE_FILE_ID_COLLISION') && source.includes('DRIVE_SERVER_HASH_MISMATCH'), 'recovery inspection must detect duplicate Drive IDs and server hash drift');
assert.ok(source.includes('DRIVE_ARCHIVE_SIZE_INVALID') && source.includes('DRIVE_ARCHIVE_METADATA_INCOMPLETE'), 'recovery inspection must detect missing or invalid Drive archive metadata');
assert.ok(source.includes("sourceRaw===''||sourceRaw===null||sourceRaw===undefined"), 'recovery inspection must not treat blank source counts as numeric zero');
assert.ok(source.includes('kanwilVerifyDriveArchiveV1_(file,folderId)'), 'recovery inspection must perform live Drive archive readback');
assert.ok(source.includes('DRIVE_ARCHIVE_RUNTIME_VERIFICATION_FAILED'), 'recovery inspection must surface live Drive archive failures as P0 findings');
assert.ok(source.includes('EVENT_BATCH_STAGING_MISMATCH'), 'recovery inspection must detect lifecycle events linked across different batches');
assert.ok(source.includes('RECORD_BATCH_STAGING_MISMATCH'), 'recovery inspection must detect final records linked across different batches');
assert.ok(source.includes('const globalStagesById=new Map();'), 'recovery inspection must resolve staging identities across every batch');
assert.ok(source.includes('EVENT_STAGING_ID_AMBIGUOUS') && source.includes('EVENT_BATCH_STAGING_MISMATCH'), 'recovery inspection must detect ambiguous and cross-batch lifecycle links');
assert.ok(source.includes('RECORD_STAGING_ID_AMBIGUOUS') && source.includes('RECORD_BATCH_STAGING_MISMATCH'), 'recovery inspection must detect ambiguous and cross-batch final record links');
assert.ok(source.includes('AUDIT_STAGING_ID_AMBIGUOUS') && source.includes('AUDIT_BATCH_STAGING_MISMATCH'), 'recovery inspection must detect ambiguous and cross-batch audit links');
assert.ok(source.includes('function requestKanwilRecoveryPlanApproval(batchId,reason){'), 'recovery plan requests must be explicitly recorded');
assert.ok(source.includes('function approveKanwilRecoveryPlan(batchId,correlationId,snapshotSha256,reason){'), 'recovery plan approval must require an explicit owner action');
assert.ok(source.includes('KANWIL_RECOVERY_SNAPSHOT_CHANGED'), 'recovery approval must fail if the inspected evidence snapshot changed');
assert.ok(source.includes('KANWIL_RECOVERY_REQUEST_NOT_FOUND') && source.includes('KANWIL_RECOVERY_PLAN_ALREADY_APPROVED'), 'recovery approval must require one unique request and reject duplicate approval');
assert.ok(source.includes('function kanwilInspectRecoveryLockedV1_(ss,id,inspectedBy){'), 'recovery inspection must expose a lock-scoped internal verifier');
assert.ok(source.includes('const inspection=kanwilInspectRecoveryLockedV1_(ss,id,user.email);'), 'owner approval must re-inspect under the same script lock used to append approval');
assert.ok(source.includes('repairExecuted:false') && source.includes('mutationsApplied:false') && source.includes('canonicalWrites:false'), 'approval must not execute a repair or mutate canonical records');
assert.ok(source.includes("result.snapshotSha256=kanwilHashV1_({batchId:id,findings:result.findings,summary:result.summary})"), 'recovery approval must bind to a deterministic findings snapshot');

const lifecycleBody = name => {
  const at = source.indexOf('function ' + name + '(');
  assert.ok(at >= 0, name + ' must exist');
  const next = source.slice(at + 1).search(/\nfunction [A-Za-z0-9_]+\(/);
  return source.slice(at, next < 0 ? source.length : at + 1 + next);
};
const revisionBody = lifecycleBody('reviseKanwilApplication');
const reviewBody = lifecycleBody('reviewKanwilApplication');
const commitBody = lifecycleBody('commitKanwilApplication');
for (const [name, body] of [['revision', revisionBody], ['review', reviewBody], ['commit', commitBody]]) {
  assert.ok(body.includes('LockService.getScriptLock()'), name + ' must serialize lifecycle transitions');
  assert.ok(body.includes('KANWIL_STAGING_ID_NOT_UNIQUE'), name + ' must reject ambiguous staging identity');
}
assert.ok(revisionBody.includes('KANWIL_REVISION_CONFLICT'), 'revision must enforce optimistic revision precondition');
assert.ok(revisionBody.includes('KANWIL_COMMITTED_RECORD_REVISION_CONFLICT'), 'committed correction must bind to the current final-record revision and hash');
assert.ok(reviewBody.includes('KANWIL_STAGED_PAYLOAD_HASH_MISMATCH'), 'review must revalidate staged payload integrity');
assert.ok(reviewBody.includes('KANWIL_DUPLICATE_APPLICATION_NUMBER'), 'review must enforce final application-number uniqueness');
assert.ok(reviewBody.includes('KANWIL_COMMITTED_RECORD_NOT_UNIQUE'), 'review must reject multiple final records linked to one staging identity');
assert.ok(commitBody.includes('KANWIL_APPROVAL_EVIDENCE_STALE'), 'commit must reject stale approval revision/hash evidence');
assert.ok(commitBody.includes('KANWIL_STAGING_ALREADY_HAS_FINAL_RECORD'), 'commit must reject a second final record for the same staging identity');
assert.ok(commitBody.includes('KANWIL_DUPLICATE_APPLICATION_NUMBER'), 'commit must enforce final application-number uniqueness');
assert.ok(source.includes('KANWIL_EVENT_SEQUENCE_GAP_OR_DUPLICATE'), 'committed history verification must reject event sequence gaps and duplicates');
assert.ok(source.includes('KANWIL_COMMIT_AUDIT_CORRELATION_MISMATCH'), 'committed history verification must bind terminal event to one audit row');
const recoveryStart=source.indexOf('function kanwilBuildRecoveryInspectionV1_(');
const recoveryEnd=source.indexOf('\nfunction ',recoveryStart+1);
assert.ok(recoveryStart>=0&&recoveryEnd>recoveryStart,'recovery inspection builder must exist');
const recoveryBody=source.slice(recoveryStart,recoveryEnd);
for(const code of ['DUPLICATE_RECORD_ID','RECORD_ID_MISSING','DUPLICATE_EVENT_ID','EVENT_ID_MISSING','DUPLICATE_AUDIT_ID','AUDIT_ID_MISSING','EVENT_SEQUENCE_INVALID','EVENT_SEQUENCE_DUPLICATE'])
  assert.ok(recoveryBody.includes(code),'recovery inspection must detect '+code);
for(const code of ['FINAL_RECORD_REVISION_HASH_MISMATCH','FINAL_RECORD_PAYLOAD_INVALID','FINAL_RECORD_PAYLOAD_HASH_MISMATCH','FINAL_RECORD_APPLICATION_NUMBER_MISMATCH'])
  assert.ok(recoveryBody.includes(code),'recovery inspection must detect '+code);
for(const code of ['REVISION_IDENTITY_EVIDENCE_MISSING','REVISION_HASH_CHAIN_INCOMPLETE','REVISION_HASH_CHAIN_BROKEN','REVISION_PRIOR_PAYLOAD_INVALID','REVISION_NEXT_PAYLOAD_INVALID','REVISION_PRIOR_PAYLOAD_HASH_MISMATCH','REVISION_NEXT_PAYLOAD_HASH_MISMATCH','REVISION_CHAIN_CURRENT_HASH_MISMATCH','COMMIT_APPROVAL_EVIDENCE_MISSING_OR_AMBIGUOUS'])
  assert.ok(recoveryBody.includes(code),'recovery inspection must detect '+code);
assert.ok(recoveryBody.includes('prior_payload_sha256')&&recoveryBody.includes('prior_payload_json'),'revision chain must verify previous payload evidence');
assert.ok(recoveryBody.includes('Number(event.event_sequence)<Number(terminal.event_sequence)'),'approval must precede terminal commit');
for(const code of ['EVENT_ACTOR_REASON_CORRELATION_INCOMPLETE','EVENT_AUDIT_PAIR_MISSING_OR_AMBIGUOUS','EVENT_AUDIT_ACTOR_MISMATCH','EVENT_AUDIT_REASON_MISMATCH','SELF_APPROVAL_DETECTED','REVISION_REVIEWER_EVIDENCE_MISSING','REVISION_SELF_APPROVAL_DETECTED','OWNER_OVERRIDE_ACTOR_NOT_CONFIGURED'])
  assert.ok(recoveryBody.includes(code),'recovery inspection must detect '+code);
assert.ok(recoveryBody.includes('kanwilIsExplicitOwnerV1_({email:actor})'),'owner override must be checked against configured owner identities');
assert.ok(recoveryBody.includes('auditByEventKey'),'event and audit evidence must be paired by staging, record, correlation, and action');
assert.ok(source.includes('function kanwilAssertStagingScopeV1_'),'staging scope guard must be centralized');
for(const endpoint of ['permanentlyDeleteKanwilUatSampleV1','cancelKanwilIncompleteEntriesV1','reviseKanwilApplication','reviewKanwilApplication','resolveKanwilDuplicateV1']){
  const start=source.indexOf('function '+endpoint+'('),end=source.indexOf('\nfunction ',start+12),body=source.slice(start,end<0?undefined:end);
  assert.ok(body.includes('kanwilAssertStagingScopeV1_'),'endpoint must enforce configured scope: '+endpoint);
}
assert.ok(source.includes('KANWIL_BATCH_SCOPE_MISMATCH'),'scope mismatch must fail closed');
assert.ok(recoveryBody.includes('kanwilHashV1_(finalPayload)!==String(stage.payload_sha256||\'\')'),'recovery inspection must recompute canonical final payload hash');
const requestRecoveryStart=source.indexOf('function requestKanwilRecoveryPlanApproval('),approveRecoveryStart=source.indexOf('function approveKanwilRecoveryPlan(');
const requestRecoveryBody=source.slice(requestRecoveryStart,source.indexOf('\nfunction ',requestRecoveryStart+12));
const approveRecoveryBody=source.slice(approveRecoveryStart,source.indexOf('\nfunction ',approveRecoveryStart+12));
assert.ok(requestRecoveryBody.includes('KANWIL_RECOVERY_PLAN_APPROVAL_ALREADY_PENDING'),'duplicate pending recovery requests must be rejected');
assert.ok(approveRecoveryBody.includes('requests[0].actor_id'),'approval must read canonical audit actor_id');
assert.ok(approveRecoveryBody.includes('KANWIL_RECOVERY_SELF_APPROVAL_FORBIDDEN'),'recovery requester cannot approve their own plan');
assert.ok(approveRecoveryBody.includes('KANWIL_RECOVERY_REQUESTER_IDENTITY_MISSING'),'approval fails closed when requester identity evidence is missing');
const workspaceStart=source.indexOf('function getKanwilWorkspaceDataV1('),workspaceEnd=source.indexOf('\nfunction ',workspaceStart+12),workspaceBody=source.slice(workspaceStart,workspaceEnd);
assert.ok(workspaceBody.includes('KANWIL_RECORD_SCOPE_MISMATCH'),'every returned final record must be rechecked against configured scope');
assert.ok(workspaceBody.includes('KANWIL_PAGE_LIMIT_INVALID'),'workspace pagination limit must be a safe bounded integer');
assert.ok(workspaceBody.includes('KANWIL_PAGE_NUMBER_INVALID'),'workspace page number must be a safe bounded integer');
assert.ok(workspaceBody.includes('KANWIL_PAGE_OFFSET_INVALID'),'workspace page offset must be a safe integer');
const listStart=source.indexOf('function listKanwilApplications('),listEnd=source.indexOf('\nfunction ',listStart+12),listBody=source.slice(listStart,listEnd);
assert.ok(listBody.includes('kanwilAssertStagingScopeV1_(sheets,r,h)'),'staging list must revalidate each returned row scope');
assert.ok(listBody.includes('KANWIL_STAGING_PAGE_LIMIT_INVALID'),'staging list limit must be a safe bounded integer');

const rowNumberHelperStart = source.indexOf('function kanwilSourceRowNumberV1_(');
const rowNumberHelperEnd = source.indexOf('\nfunction ', rowNumberHelperStart + 1);
assert.ok(rowNumberHelperStart >= 0 && rowNumberHelperEnd > rowNumberHelperStart, 'canonical source row normalizer must exist');
const rowNumberContext = {};
vm.runInNewContext(source.slice(rowNumberHelperStart, rowNumberHelperEnd) +
  '\nthis.normalizeSourceRow = kanwilSourceRowNumberV1_;', rowNumberContext);
assert.equal(rowNumberContext.normalizeSourceRow({ sourceRowNumber: null }, 4), 5,
  'null source row must use the same deterministic fallback as staging');
assert.equal(rowNumberContext.normalizeSourceRow({ sourceRowNumber: '' }, 2), 3,
  'blank source row must use the same deterministic fallback as staging');
assert.equal(rowNumberContext.normalizeSourceRow({ sourceRowNumber: 17 }, 2), 17,
  'explicit source row must be preserved');
assert.throws(() => rowNumberContext.normalizeSourceRow({ sourceRowNumber: 0 }, 2),
  /KANWIL_SOURCE_ROW_NUMBER_INVALID/, 'invalid explicit source row must fail closed');
assert.ok(source.includes('const expectedSourceRows=records.map((record,index)=>\n        kanwilSourceRowNumberV1_(record,index))'),
  'retry manifest must use canonical source row normalization');
assert.ok(source.includes('const sourceRowNumbers=records.map((record,index)=>kanwilSourceRowNumberV1_(record,index))'),
  'persisted manifest must use canonical source row normalization');

assert.ok(body.includes("KANWIL_IMPORT_ORPHAN_STAGING_IDEMPOTENCY_KEY"),
  'a staging idempotency key without its verified file manifest must fail closed rather than silently skip a row');
assert.ok(body.includes('A normal retry is handled by the verified prior-file branch above.'),
  'normal idempotent retry must be distinguished from an orphan staging key');

console.log('Kanwil import idempotent retry archive and manifest contract: PASS');
