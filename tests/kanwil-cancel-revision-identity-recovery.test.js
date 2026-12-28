'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'..','gas','KanwilPersistenceService.gs'),'utf8');
const cancelStart=source.indexOf('function cancelKanwilIncompleteEntriesV1(');
const cancelEnd=source.indexOf('\nfunction reviseKanwilApplication(',cancelStart);
const cancel=source.slice(cancelStart,cancelEnd);
assert(cancelStart>=0&&cancelEnd>cancelStart,'Cancellation function boundaries exist');
assert(cancel.includes("transactionEventIds.push(kanwilAppendEventV1_"),'Cancellation retains event identities');
assert(cancel.includes("transactionAuditIds.push(kanwilAppendAuditV1_"),'Cancellation retains audit identities');
assert(cancel.includes("kanwilRecoverIdentityTransactionV1_(sheets,{"),'Cancellation uses identity transaction recovery');
assert(cancel.includes("kanwilRestoreFieldsByIdentityV1_(sheets.staging,'staging_id',id"),'Cancellation restores staging by staging_id');
assert(!cancel.includes('kanwilRecoverStateAndReportV1_'),'Cancellation no longer uses positional checkpoint rollback');
const revisionStart=source.indexOf('function reviseKanwilApplication(');
const revisionEnd=source.indexOf('\nfunction reviewKanwilApplication(',revisionStart);
const revision=source.slice(revisionStart,revisionEnd);
assert(revisionStart>=0&&revisionEnd>revisionStart,'Revision function boundaries exist');
assert(revision.includes('const transactionEventIds=[],transactionAuditIds=[],revisionId=Utilities.getUuid();'),
 'Revision allocates stable transaction identities before writes');
assert(revision.includes("revisions:{identityField:'revision_id',ids:[revisionId]}"),
 'Revision rollback targets only its own revision row');
assert(revision.includes("events:{identityField:'event_id',ids:transactionEventIds}")&&
 revision.includes("audit:{identityField:'audit_id',ids:transactionAuditIds}"),
 'Revision rollback targets only its own event and audit rows');
assert(revision.includes("kanwilRestoreFieldsByIdentityV1_(sheets.staging,'staging_id',id"),
 'Revision restores staging by stable identity');
assert(!revision.includes('kanwilRecoverStateAndReportV1_'),'Revision no longer uses positional checkpoint rollback');
console.log('Kanwil cancellation/revision identity recovery contract passed.');
