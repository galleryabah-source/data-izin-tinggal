'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'..','gas','KanwilPersistenceService.gs'),'utf8');
const start=source.indexOf('function kanwilRecoverFileImportFailureV1_(sheets,checkpoint,driveFile,originalError,ownedRows){');
const end=source.indexOf('\nfunction kanwilRecoverStateAndReportV1_(',start);
assert(start>=0&&end>start,'File import recovery helper exists');
const helper=source.slice(start,end);
{
 let rollbackCalls=0,trashCalls=0;
 const fn=new Function('kanwilRollbackV1_','kanwilRollbackOwnedRowsV1_',helper+'\nreturn kanwilRecoverFileImportFailureV1_;')(()=>rollbackCalls++,()=>({ok:true,removed:{}}));
 const result=fn({}, {}, {getId:()=> 'drive-1',setTrashed:()=>trashCalls++,isTrashed:()=>true},new Error('audit failed'));
 assert.deepEqual(result,{ok:true,rolledBack:true,driveCleanup:'TRASH_CONFIRMED'});
 assert.equal(rollbackCalls,1);
 assert.equal(trashCalls,1);
}
{
 let cleanupAttempted=false;
 const fn=new Function('kanwilRollbackV1_','kanwilRollbackOwnedRowsV1_',helper+'\nreturn kanwilRecoverFileImportFailureV1_;')(()=>{},()=>({ok:true,removed:{}}));
 assert.throws(()=>fn({}, {}, {getId:()=> 'drive-2',setTrashed:()=>{cleanupAttempted=true;throw new Error('drive unavailable');}},new Error('write failed')),
  error=>/KANWIL_RECONCILIATION_REQUIRED:FILE_IMPORT/.test(error.message)&&/drive_cleanup=drive-2:drive unavailable/.test(error.message));
 assert.equal(cleanupAttempted,true,'Drive cleanup is attempted and failure is surfaced');
}
{
 let cleanupAttempted=false;
 const fn=new Function('kanwilRollbackV1_',helper+'\nreturn kanwilRecoverFileImportFailureV1_;')(()=>{throw new Error('sheet rollback failed');},()=>{throw new Error('sheet rollback failed');});
 assert.throws(()=>fn({}, {}, {getId:()=> 'drive-3',setTrashed:()=>{cleanupAttempted=true;},isTrashed:()=>false},new Error('audit failed')),
  error=>/sheet_rollback=sheet rollback failed/.test(error.message)&&/DRIVE_TRASH_STATE_NOT_CONFIRMED/.test(error.message));
 assert.equal(cleanupAttempted,true,'Drive cleanup is still attempted when sheet rollback fails');
}
assert(source.includes('kanwilRecoverFileImportFailureV1_(sheets,checkpoint,driveFile,error,{'),
 'File import catch uses verified recovery');
assert(!/if\(driveFile\)\{try\{driveFile\.setTrashed\(true\);\}catch\(cleanupError\)\{\}\}/.test(source),
 'Drive cleanup failure is not silently ignored');
console.log('Kanwil Drive cleanup reconciliation contract passed.');
