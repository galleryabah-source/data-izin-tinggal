'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'..','gas','KanwilPersistenceService.gs'),'utf8');
const start=source.indexOf('function kanwilRecoverStateAndReportV1_(sheets,checkpoint,restoreActions,operation,originalError){');
const end=source.indexOf('\nfunction kanwilRollbackV1_(',start);
assert(start>=0&&end>start,'Kanwil state recovery helper exists');
const helper=source.slice(start,end);
{
 let rollbackCalls=0,restores=0;
 const fn=new Function('kanwilRollbackV1_',helper+'\nreturn kanwilRecoverStateAndReportV1_;')(()=>rollbackCalls++);
 const result=fn({}, {}, [()=>restores++,()=>restores++],'TEST',new Error('audit failed'));
 assert.deepEqual(result,{ok:true,restored:true});
 assert.equal(rollbackCalls,1);
 assert.equal(restores,2);
}
{
 let restores=0;
 const fn=new Function('kanwilRollbackV1_',helper+'\nreturn kanwilRecoverStateAndReportV1_;')(()=>{throw new Error('checkpoint failed');});
 assert.throws(()=>fn({}, {}, [()=>{restores++;throw new Error('staging restore failed');},()=>restores++],'REVISION',new Error('write failed')),
  error=>/KANWIL_RECONCILIATION_REQUIRED:REVISION/.test(error.message)&&
    /sheet_rollback=checkpoint failed/.test(error.message)&&
    /state_restore_0=staging restore failed/.test(error.message));
 assert.equal(restores,2,'All restore actions are attempted even when one fails');
}
assert(source.includes("],'CANCELLATION',error);"),'Cancellation uses verified state recovery');
assert(source.includes("],'REVISION',error);"),'Revision uses verified state recovery');
assert(source.includes("kanwilRecoverIdentityTransactionV1_(sheets,{")&&source.includes("kanwilRestoreRecordByIdentityV1_(sheets.records,recordId,previousRecordRow)")&&source.includes("kanwilRestoreFieldsByIdentityV1_(sheets.staging,'staging_id',id"),
 'Review uses verified identity-based record and staging restoration');
assert(!/catch\(rollbackError\)\{\}/.test(source),'No silent rollbackError catches remain in Kanwil persistence');
assert(!/catch\(recordRollbackError\)\{\}/.test(source),'No silent record restoration catches remain');
console.log('Kanwil state restore verification contract passed.');
