const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'AuditService.gs'),'utf8');
let storedRow=null,uuidCalls=0;
const api=new Function(
  'getCurrentUser_','getDb_','SHEETS','Utilities','nowIso_',
  source+'\nreturn {appendAudit_};'
)(
  ()=>({email:'auditor@example.test'}),
  ()=>({getSheetByName:name=>({appendRow:row=>{assert.equal(name,'AUDIT_LOG');storedRow=row;}})}),
  {AUDIT_LOG:'AUDIT_LOG'},
  {getUuid:()=>{uuidCalls++;return 'evidence-event-uuid';}},
  ()=> '2026-12-28T10:00:00+07:00'
);
const id=api.appendAudit_('BACKUP_SNAPSHOT_VERIFY','DATASET_X','snapshot-1',12,'SUCCESS','{"checksum":"abc"}');
assert.equal(id,'evidence-event-uuid','appendAudit_ returns the exact persisted event ID');
assert.equal(uuidCalls,1,'event ID is generated exactly once');
assert.deepEqual(storedRow,[
  'evidence-event-uuid','2026-12-28T10:00:00+07:00','auditor@example.test',
  'BACKUP_SNAPSHOT_VERIFY','DATASET_X','snapshot-1',12,'SUCCESS','{"checksum":"abc"}'
],'returned event ID is the same ID stored in AUDIT_LOG');
storedRow=null;
const fallbackId=api.appendAudit_('TEST','','',0,undefined,undefined);
assert.equal(fallbackId,'evidence-event-uuid');
assert.equal(storedRow[7],'SUCCESS','existing default status behavior is preserved');
assert.equal(storedRow[8],'','existing empty details behavior is preserved');
const beforeOverrideCalls=uuidCalls;\nstoredRow=null;\nconst suppliedId=api.appendAudit_('BACKUP_SNAPSHOT_VERIFY','DATASET_X','snapshot-2',12,'SUCCESS','{\\\"auditEventId\\\":\\\"pre-generated-event\\\"}','pre-generated-event');\nassert.equal(suppliedId,'pre-generated-event','caller-supplied event ID is preserved');\nassert.equal(storedRow[0],'pre-generated-event','pre-generated event ID is persisted');\nassert.equal(uuidCalls,beforeOverrideCalls,'supplied event ID avoids generating a second UUID');\nconsole.log('Audit event correlation ID contract: PASS');
