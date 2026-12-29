'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const source=fs.readFileSync('gas/BackupRecoveryService.gs','utf8');
const start=source.indexOf('function buildBackupSnapshotAuditCorrelationIndexV1_(){');
const end=source.indexOf('\nfunction ',start+10);
assert(start>=0&&end>start,'audit correlation helper exists');
const helper=source.slice(start,end);
function run(rows,options={}){
  const sheet={
    getLastRow:()=>options.lastRow===undefined?rows.length:options.lastRow,
    getDataRange:()=>({getValues:()=>{if(options.throwRead)throw new Error('AUDIT_READ_FAILED');return rows;}})
  };
  const api=new Function('getDb_','SHEETS','isValidSnapshotLogicalIdV1_',helper+'\nreturn buildBackupSnapshotAuditCorrelationIndexV1_;')(
    ()=>({getSheetByName:()=>options.noSheet?null:sheet}),
    {AUDIT_LOG:'AUDIT_LOG'},
    value=>/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(value||''))
  );
  return api();
}
const header=['event_id','timestamp','action','dataset_key','batch_id','status'];
const row=(id,action,status,stamp='2026-12-28T10:00:00.000Z',dataset='PASSPORT_SERVICE_MONTHLY',snapshot='snapshot-1')=>[id,stamp,action,dataset,snapshot,status];
let result=run([header,
 row('e1','BACKUP_SNAPSHOT_CREATE','SUCCESS'),
 row('e2','BACKUP_SNAPSHOT_FINALIZE','SUCCESS'),
 row('e3','BACKUP_SNAPSHOT_VERIFY','SUCCESS'),
 row('e4','BACKUP_SNAPSHOT_VERIFY','FAILED','2026-12-28T09:00:00.000Z')
]);
assert.equal(result.available,true);
assert.equal(result.bySnapshot['snapshot-1|PASSPORT_SERVICE_MONTHLY'].eventCount,4);
assert.equal(result.bySnapshot['snapshot-1|PASSPORT_SERVICE_MONTHLY'].verifyStatus,'FAILED','latest physical audit row is authoritative even if its timestamp is earlier');
assert.equal(result.bySnapshot['snapshot-1|PASSPORT_SERVICE_MONTHLY'].latestEventRow,5);
assert.equal(result.bySnapshot['snapshot-1|PASSPORT_SERVICE_MONTHLY'].latestEventAt,'2026-12-28T09:00:00.000Z');
const detailedHeader=['event_id','timestamp','action','dataset_key','batch_id','status','details'];
const detailedRow=(id,action,status,batchId,details)=>[id,'2026-12-28T10:00:00.000Z',action,'PASSPORT_SERVICE_MONTHLY',batchId,status,JSON.stringify(details)];
result=run([detailedHeader,
 detailedRow('legacy-create','BACKUP_SNAPSHOT_CREATE','PENDING_FINALIZATION','550e8400-e29b-41d4-a716-446655440000',{backupSpreadsheetId:'drive-file-legacy',snapshotId:'550e8400-e29b-41d4-a716-446655440000'}),
 detailedRow('legacy-finalize','BACKUP_SNAPSHOT_FINALIZE','SUCCESS','550e8400-e29b-41d4-a716-446655440000',{backupSpreadsheetId:'drive-file-legacy',snapshotId:'550e8400-e29b-41d4-a716-446655440000'}),
 detailedRow('new-verify','BACKUP_SNAPSHOT_VERIFY','SUCCESS','drive-file-legacy',{snapshotSpreadsheetId:'drive-file-legacy'})
]);
assert.equal(result.bySnapshot['drive-file-legacy|PASSPORT_SERVICE_MONTHLY'].eventCount,3,'legacy logical UUID batch IDs join with modern Drive-ID verification events using audit details');
assert.equal(result.bySnapshot['drive-file-legacy|PASSPORT_SERVICE_MONTHLY'].createStatus,'PENDING_FINALIZATION');
assert.equal(result.bySnapshot['drive-file-legacy|PASSPORT_SERVICE_MONTHLY'].finalizeStatus,'SUCCESS');
result=run([detailedHeader,
 detailedRow('conflict-event','BACKUP_SNAPSHOT_CREATE','SUCCESS','not-a-uuid-batch',{backupSpreadsheetId:'drive-file-other'})
]);
assert.equal(result.identityMismatchCount,1,'conflicting non-UUID batch and detail identities must be rejected');
assert.equal(Object.keys(result.bySnapshot).length,0,'conflicting audit identity must not be correlated');
result=run([header,row('duplicate','BACKUP_SNAPSHOT_VERIFY','SUCCESS'),row('duplicate','BACKUP_SNAPSHOT_VERIFY','FAILED')]);
assert.equal(result.duplicateEventCount,2);
assert.equal(Object.keys(result.bySnapshot).length,0,'duplicate event IDs are excluded from correlation');
result=run([header,row('','BACKUP_SNAPSHOT_CREATE','SUCCESS')]);
assert.equal(result.invalidEventCount,1);
assert.equal(Object.keys(result.bySnapshot).length,0,'blank event IDs are excluded');
result=run([header,row('valid-1','BACKUP_SNAPSHOT_CREATE','SUCCESS'),row('valid-2','BACKUP_SNAPSHOT_CREATE','FAILED')]);
assert.equal(result.bySnapshot['snapshot-1|PASSPORT_SERVICE_MONTHLY'].createStatus,'FAILED');
result=run([['timestamp','action','dataset_key','batch_id','status'],row('e1','BACKUP_SNAPSHOT_CREATE','SUCCESS')]);
assert.equal(result.available,false,'incompatible audit schema fails closed');
result=run([header],{noSheet:true});
assert.equal(result.available,false,'missing audit sheet remains unavailable');
result=run([header,row('e1','BACKUP_SNAPSHOT_CREATE','SUCCESS')],{throwRead:true});
assert.equal(result.available,false,'audit read failure remains unavailable');

const assessmentStart=source.indexOf('function evaluateBackupSnapshotAuditLifecycleV1_(');
const assessmentEnd=source.indexOf('\nfunction ',assessmentStart+10);
assert(assessmentStart>=0&&assessmentEnd>assessmentStart,'snapshot lifecycle assessment helper exists');
const assessmentSource=source.slice(assessmentStart,assessmentEnd);
const assess=new Function(assessmentSource+'\nreturn evaluateBackupSnapshotAuditLifecycleV1_;')();
const base={available:true,eventCount:3,createStatus:'PENDING_FINALIZATION',finalizeStatus:'SUCCESS',verifyStatus:'NOT_FOUND'};
assert.equal(assess(base,'COMPLETE').status,'LIVE_VERIFY_REQUIRED');
assert.equal(assess({...base,verifyStatus:'FAILED'},'COMPLETE').status,'LATEST_VERIFY_FAILED');
assert.equal(assess({...base,verifyStatus:'SUCCESS'},'COMPLETE').status,'VERIFY_RECORDED_REQUIRES_LIVE_REVALIDATION');
assert.equal(assess({...base,finalizeStatus:'NOT_FOUND'},'COMPLETE').status,'FINALIZE_AUDIT_MISSING');
assert.equal(assess({...base,finalizeStatus:'FAILED'},'COMPLETE').status,'FINALIZE_AUDIT_NOT_SUCCESS');
assert.equal(assess({...base,createStatus:'FAILED'},'COMPLETE').status,'CREATE_AUDIT_NOT_SUCCESS');
assert.equal(assess(base,'FINALIZING').status,'SNAPSHOT_INCOMPLETE');
assert.equal(assess({available:false,eventCount:0},'COMPLETE').status,'AUDIT_UNAVAILABLE');
assert.equal(assess({available:true,eventCount:0},'COMPLETE').status,'AUDIT_LIFECYCLE_MISSING');
assert.equal(assess({...base,createStatus:'SUCCESS'},'COMPLETE').integrityVerified,false,'audit lifecycle never grants live integrity proof');

assert(source.includes('evaluateBackupSnapshotAuditLifecycleV1_(item.auditCorrelation,item.manifestStatus)'),'preview attaches lifecycle assessment');
assert(fs.readFileSync('gas/index.html','utf8').includes('x.lifecycleAssessment'),'UI displays lifecycle assessment');

const backupSource=fs.readFileSync('gas/BackupService.gs','utf8');
function bodyOf(name){
  const start=backupSource.indexOf('function '+name+'(');
  assert(start>=0,'missing '+name);
  const end=backupSource.indexOf('\nfunction ',start+10);
  return backupSource.slice(start,end<0?backupSource.length:end);
}
const finalizeSource=bodyOf('finalizeSnapshotCreationV1_');
const finalizeCalls=[];
const finalizeApi=new Function('appendAudit_','setSnapshotManifestStatusV1_','invalidateSnapshotArtifactV1_',finalizeSource+'\nreturn finalizeSnapshotCreationV1_;')(
  (...args)=>finalizeCalls.push(args),
  ()=>{},
  ()=>true
);
finalizeApi({backupId:'drive-file-1',snapshotId:'550e8400-e29b-41d4-a716-446655440000',datasetKey:'PASSPORT_SERVICE_MONTHLY',rowCount:80,manifest:{},details:{folderId:'uat-folder'}});
assert.equal(finalizeCalls[0][2],'drive-file-1','CREATE audit batch_id must use the Drive spreadsheet ID');
assert.equal(finalizeCalls[1][2],'drive-file-1','FINALIZE audit batch_id must use the Drive spreadsheet ID');
assert.equal(JSON.parse(finalizeCalls[0][5]).snapshotId,'550e8400-e29b-41d4-a716-446655440000','logical UUID remains available in audit details');
assert.equal(JSON.parse(finalizeCalls[0][5]).backupSpreadsheetId,'drive-file-1','Drive identity remains explicit in audit details');
const invalidationSource=bodyOf('invalidateSnapshotArtifactV1_');
let invalidationAuditArgs=null;
const invalidationApi=new Function('setSnapshotManifestStatusV1_','appendAudit_','trashSnapshotArtifactV1_',invalidationSource+'\nreturn invalidateSnapshotArtifactV1_;')(
  ()=>{},
  (...args)=>{invalidationAuditArgs=args;},
  ()=>true
);
invalidationApi({backupId:'drive-file-2',snapshotId:'550e8400-e29b-41d4-a716-446655440001',datasetKey:'PASSPORT_SERVICE_MONTHLY',rowCount:80},'FAILED','BACKUP_SNAPSHOT_FINALIZE',{reason:'TEST'});
assert.equal(invalidationAuditArgs[2],'drive-file-2','failure audit batch_id must use the Drive spreadsheet ID');
assert.equal(JSON.parse(invalidationAuditArgs[5]).snapshotId,'550e8400-e29b-41d4-a716-446655440001','failure audit retains logical UUID');

console.log('Snapshot audit correlation behavioral contract: PASS');
