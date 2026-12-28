'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const source=fs.readFileSync('gas/BackupService.gs','utf8');
function body(name){
  const start=source.indexOf('function '+name+'(');
  assert(start>=0,'missing '+name);
  const end=source.indexOf('\\nfunction ',start+10);
  return source.slice(start,end<0?source.length:end);
}
function trashHarness(options={}){
  const calls=[];
  const api=new Function('DriveApp','SpreadsheetApp',body('trashSnapshotArtifactV1_')+'\\nreturn trashSnapshotArtifactV1_;')(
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
console.log('Snapshot artifact cleanup contract passed.');
