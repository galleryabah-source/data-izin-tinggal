'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const source=fs.readFileSync('gas/BackupService.gs','utf8');
const passportSource=fs.readFileSync('gas/PassportGovernanceService.gs','utf8');
function body(name){
  const start=source.indexOf('function '+name+'(');
  assert(start>=0,'missing '+name);
  const end=source.indexOf('\nfunction ',start+10);
  return source.slice(start,end<0?source.length:end);
}
function trashHarness(options={}){
  const calls=[];
  const api=new Function('DriveApp','SpreadsheetApp',body('trashSnapshotArtifactV1_')+'\nreturn trashSnapshotArtifactV1_;')(
    {getFileById:id=>{calls.push(['getFileById',id]);if(options.failLookup)throw new Error('DRIVE_LOOKUP_FAILED');return {setTrashed:value=>{calls.push(['setTrashed',value]);if(options.failTrash)throw new Error('DRIVE_TRASH_FAILED');}};}},
    {flush:()=>{calls.push(['flush']);if(options.failFlush)throw new Error('FLUSH_FAILED');}}
  );
  return {api,calls};
}
const ok=trashHarness();
assert.equal(ok.api('snapshot-1'),true);
assert.deepEqual(ok.calls,[['getFileById','snapshot-1'],['setTrashed',true],['flush']]);
for(const options of [{failLookup:true},{failTrash:true},{failFlush:true}]){
  const failed=trashHarness(options);
  assert.equal(failed.api('snapshot-1'),false,'cleanup failures must fail closed');
}

function nameTrashHarness(options={}){
  const calls=[];
  const files=(options.matches||[]).map(id=>({setTrashed:value=>calls.push(['setTrashed',id,value])}));
  let cursor=0;
  const api=new Function('DriveApp','SpreadsheetApp',body('trashSnapshotArtifactByUniqueNameV1_')+'\\nreturn trashSnapshotArtifactByUniqueNameV1_;')(
    {searchFiles:query=>{calls.push(['searchFiles',query]);cursor=0;return {hasNext:()=>cursor<files.length,next:()=>files[cursor++]};}},
    {flush:()=>calls.push(['flush'])}
  );
  return {run:()=>api("BACKUP_DATASET_20261229_uuid-unique"),calls};
}
const unique=nameTrashHarness({matches:['file-unique']});
assert.equal(unique.run(),true,'exactly one unique-name match is safely trashed');
assert(unique.calls.some(call=>call[0]==='setTrashed'&&call[1]==='file-unique'&&call[2]===true));
const missing=nameTrashHarness({matches:[]});
assert.equal(missing.run(),false,'no match is surfaced for reconciliation');
const ambiguous=nameTrashHarness({matches:['file-a','file-b']});
assert.equal(ambiguous.run(),false,'ambiguous exact-name matches are never deleted');
assert(!ambiguous.calls.some(call=>call[0]==='setTrashed'),'ambiguous cleanup performs no deletion');
for (const name of ['createResidencePermitSnapshotLocked_']) {
  const creator=body(name);
  assert(creator.includes('backup=SpreadsheetApp.create(filename);'),'Spreadsheet creation is inside cleanup guard');
  assert(creator.includes("+'_'+snapshotId;"),'snapshot filename includes unique logical UUID');
  assert(creator.includes('invalidateSnapshotArtifactV1_({manifest,backupId,filename,datasetKey,snapshotId,rowCount}'),'cleanup receives unique filename fallback');
}

function bodyFrom(src,name){
  const start=src.indexOf('function '+name+'(');
  assert(start>=0,'missing '+name);
  const end=src.indexOf('\\nfunction ',start+10);
  return src.slice(start,end<0?src.length:end);
}
for(const [src,name] of [
  [source,'createResidencePermitSnapshotLocked_'],
  [passportSource,'createPassportServiceSnapshotLocked_'],
  [passportSource,'createPassportServiceMonthly2025SnapshotLocked_']
]){
  const creator=bodyFrom(src,name);
  assert(creator.includes('backup=SpreadsheetApp.create(filename);'),name+': create call is guarded');
  assert(creator.includes("+'_'+snapshotId;"),name+': filename carries UUID uniqueness');
  assert(creator.includes('invalidateSnapshotArtifactV1_({manifest,backupId,filename,datasetKey,snapshotId,rowCount}'),name+': cleanup receives filename fallback');
  assert(creator.includes("SNAPSHOT_CREATION_FAILED_RECONCILIATION_REQUIRED:'+(backupId||filename)"),name+': failure returns artifact ID or exact unique filename');
}

console.log('Snapshot artifact cleanup contract passed.');
