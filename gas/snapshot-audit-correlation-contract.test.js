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
  const api=new Function('getDb_','SHEETS',helper+'\nreturn buildBackupSnapshotAuditCorrelationIndexV1_;')(
    ()=>({getSheetByName:()=>options.noSheet?null:sheet}),{AUDIT_LOG:'AUDIT_LOG'}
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
console.log('Snapshot audit correlation behavioral contract: PASS');
