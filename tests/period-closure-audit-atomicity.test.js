'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'..','gas','PeriodClosingService.gs'),'utf8');
const start=source.indexOf('function restorePeriodClosureRowV1_(sheet,closureId,priorRow){');
const end=source.indexOf('\nfunction getPeriodClosureRows_(){',start);
assert(start>=0&&end>start,'Period closure rollback helper exists');
const harness=new Function('SpreadsheetApp',source.slice(start,end)+'\nreturn {restorePeriodClosureRowV1_,periodClosureAuditFailureV1_};');
class MockSheet{
 constructor(rows){this.rows=rows.map(r=>r.slice());}
 getLastColumn(){return this.rows[0]?.length||0;}
 getLastRow(){return this.rows.length;}
 getRange(row,col,nr=1,nc=1){return {
  getValues:()=>this.rows.slice(row-1,row-1+nr).map(r=>r.slice(col-1,col-1+nc)),
  setValues:values=>{for(let r=0;r<values.length;r++)this.rows[row-1+r]=values[r].slice();}
 };}
 deleteRow(row){this.rows.splice(row-1,1);}
}
const {restorePeriodClosureRowV1_}=harness({flush(){}});
const headers=['closure_id','dataset_key','periode','status','closed_by','closed_at','reason','reopened_by','reopened_at','reopen_reason'];
{
 const prior=['closure-1','PASSPORT_SERVICE_MONTHLY','2026-01','CLOSED','admin','t0','close reason','','',''];
 const sheet=new MockSheet([headers,prior]);
 sheet.rows[1][3]='OPEN';sheet.rows[1][9]='reopen reason';
 assert.deepEqual(restorePeriodClosureRowV1_(sheet,'closure-1',prior),{ok:true,restored:true,removed:false});
 assert.deepEqual(sheet.rows[1],prior,'Audit failure restores the exact prior closure row');
}
{
 const sheet=new MockSheet([headers,['external','PASSPORT_SERVICE_MONTHLY','2026-02','OPEN','','','','','','']]);
 assert.deepEqual(restorePeriodClosureRowV1_(sheet,'new-closure',null),{ok:true,restored:true,removed:false});
 assert.equal(sheet.rows.length,2,'Missing newly appended closure is a safe no-op');
}
{
 const sheet=new MockSheet([headers,['new-closure','PASSPORT_SERVICE_MONTHLY','2026-03','CLOSED','','','','','',''],['external','PASSPORT_SERVICE_MONTHLY','2026-04','OPEN','','','','','','']]);
 assert.deepEqual(restorePeriodClosureRowV1_(sheet,'new-closure',null),{ok:true,restored:true,removed:true});
 assert.equal(sheet.rows.length,2);
 assert.equal(sheet.rows[1][0],'external','Rollback preserves unrelated closure rows');
}
{
 const sheet=new MockSheet([headers,['duplicate','PASSPORT_SERVICE_MONTHLY','2026-01','CLOSED','','','','','',''],['duplicate','PASSPORT_SERVICE_MONTHLY','2026-02','CLOSED','','','','','','']]);
 assert.throws(()=>restorePeriodClosureRowV1_(sheet,'duplicate',null),/PERIOD_CLOSURE_ROLLBACK_ID_NOT_UNIQUE/);
 assert.equal(sheet.rows.length,3,'Ambiguous closure identity fails closed');
}
assert(source.includes("catch(auditError){\n    try{restorePeriodClosureRowV1_(sh,id,priorRow);}"),'Close operation restores its prior row if audit fails');
assert(source.includes("catch(auditError){\n    try{restorePeriodClosureRowV1_(sh,closureId,priorRow);}"),'Reopen operation restores its prior row if audit fails');
assert(source.includes('PERIOD_CLOSURE_RECONCILIATION_REQUIRED'),'Uncertain rollback is surfaced for reconciliation');
console.log('Period closure audit atomicity contract passed.');
