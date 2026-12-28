'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'..','gas','KanwilPersistenceService.gs'),'utf8');
assert(source.includes('function kanwilRollbackOrThrowV1_(sheets,checkpoint,operation,originalError){'),
  'Explicit rollback error propagation helper exists');
assert.equal((source.match(/kanwilRollbackOrThrowV1_\(sheets,checkpoint,'KANWIL_TRANSACTION',error\)/g)||[]).length,3,
  'All remaining Kanwil checkpoint rollback paths use explicit propagation');
assert(!/try\{kanwilRollbackV1_\(sheets,checkpoint\);\}catch\(rollbackError\)\{\}/.test(source),
  'No silent Kanwil checkpoint rollback catch remains');
const start=source.indexOf('function kanwilRollbackOrThrowV1_(sheets,checkpoint,operation,originalError){');
const end=source.indexOf('\nfunction kanwilRollbackV1_(',start);
assert(start>=0&&end>start,'Rollback propagation helper boundaries exist');
const helperSource=source.slice(start,end);
{
 let calls=0;
 const fn=new Function('kanwilRollbackV1_',helperSource+'\nreturn kanwilRollbackOrThrowV1_;')(()=>{calls++;});
 assert.deepEqual(fn({}, {}, 'TEST',new Error('write failed')),{ok:true,rolledBack:true});
 assert.equal(calls,1,'Rollback is attempted exactly once');
}
{
 const fn=new Function('kanwilRollbackV1_',helperSource+'\nreturn kanwilRollbackOrThrowV1_;')(()=>{throw new Error('identity conflict');});
 assert.throws(()=>fn({}, {}, 'TEST',new Error('audit failed')),error=>
   /KANWIL_RECONCILIATION_REQUIRED:TEST/.test(error.message)&&
   /write=audit failed/.test(error.message)&&/rollback=identity conflict/.test(error.message));
}
console.log('Kanwil recovery error propagation contract passed.');
