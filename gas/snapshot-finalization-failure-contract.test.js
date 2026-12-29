'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const source=fs.readFileSync('gas/BackupService.gs','utf8');
function body(name){
  const start=source.indexOf('function '+name+'(');
  assert(start>=0,'missing '+name);
  const end=source.indexOf('\nfunction ',start+10);
  return source.slice(start,end<0?source.length:end);
}
function harness(options={}){
  const events=[];
  let auditCalls=0,statusCalls=0,trashCalls=0;
  const api=new Function('appendAudit_','setSnapshotManifestStatusV1_','invalidateSnapshotArtifactV1_','snapshotRollbackCompletedV1_',body('finalizeSnapshotCreationV1_')+'\nreturn finalizeSnapshotCreationV1_;')(
    (...args)=>{auditCalls++;events.push(['audit',args[0],args[4]]);if(options.failAuditAt===auditCalls)throw new Error('AUDIT_WRITE_FAILED');},
    (manifest,status)=>{statusCalls++;events.push(['status',status]);if(options.failStatusAt===statusCalls)throw new Error('MANIFEST_WRITE_FAILED');},
    (p,status,action,details)=>{events.push(['invalidate',status,action,details.reason]);trashCalls++;return {complete:options.trashResult!==false,cleanupSucceeded:options.trashResult!==false,auditRecorded:true,manifestMarked:true};},
    result=>Boolean(result&&result.complete===true)
  );
  return {run:()=>api({backupId:'snapshot-1',manifest:{},datasetKey:'DATASET',snapshotId:'snapshot-1',rowCount:2,details:{}}),events,get auditCalls(){return auditCalls;},get statusCalls(){return statusCalls;},get trashCalls(){return trashCalls;}};
}
const success=harness();
success.run();
assert.deepEqual(success.events.map(e=>e.slice(0,2)),[
  ['audit','BACKUP_SNAPSHOT_CREATE'],
  ['status','FINALIZING'],
  ['audit','BACKUP_SNAPSHOT_FINALIZE'],
  ['status','COMPLETE']
],'COMPLETE must be written only after both audit records');
const auditFailure=harness({failAuditAt:1,trashResult:true});
assert.throws(()=>auditFailure.run(),/SNAPSHOT_AUDIT_FAILED_ROLLED_BACK/);
assert.equal(auditFailure.trashCalls,1,'failed create audit triggers artifact cleanup');
const cleanupFailure=harness({failAuditAt:1,trashResult:false});
assert.throws(()=>cleanupFailure.run(),/SNAPSHOT_AUDIT_FAILED_RECONCILIATION_REQUIRED:snapshot-1/);
assert.equal(cleanupFailure.trashCalls,1,'failed cleanup must be surfaced as reconciliation required');
const finalAuditFailure=harness({failAuditAt:2,trashResult:true});
assert.throws(()=>finalAuditFailure.run(),/SNAPSHOT_FINAL_AUDIT_FAILED_ROLLED_BACK/);
assert(finalAuditFailure.events.some(e=>e[0]==='invalidate'&&e[3]==='FINAL_AUDIT_FAILED'),'failed final audit invalidates snapshot');
const completeFailure=harness({failStatusAt:2,trashResult:false});
assert.throws(()=>completeFailure.run(),/SNAPSHOT_FINALIZE_FAILED_RECONCILIATION_REQUIRED:snapshot-1/);
assert(completeFailure.events.some(e=>e[0]==='invalidate'&&e[3]==='MANIFEST_COMPLETE_FAILED'),'failed COMPLETE write triggers invalidation');
console.log('Snapshot finalization failure contract passed.');
