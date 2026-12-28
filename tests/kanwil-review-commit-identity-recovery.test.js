'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'..','gas','KanwilPersistenceService.gs'),'utf8');
function extract(name,nextName){
 const start=source.indexOf('function '+name+'(');
 const end=source.indexOf('\nfunction '+nextName+'(',start);
 assert(start>=0&&end>start,name+' helper exists');
 return source.slice(start,end);
}
{
 const helper=extract('kanwilRestoreFieldsByIdentityV1_','kanwilRestoreRecordByIdentityV1_');
 const fn=new Function('kanwilHeader_',helper+'\nreturn kanwilRestoreFieldsByIdentityV1_;')(
  sheet=>Object.fromEntries(sheet.headers.map((key,index)=>[key,index])));
 const state=[['staging_id','state','review_state','updated_at'],['stage-1','REVIEW_REQUIRED','PENDING','old'],['stage-2','REVIEW_REQUIRED','PENDING','untouched']];
 const sheet={headers:['staging_id','state','review_state','updated_at'],
  getDataRange(){return {getValues:()=>state.map(row=>row.slice())};},
  getRange(row,col){return {setValue(value){state[row-1][col-1]=value;}};}};
 fn(sheet,'staging_id','stage-1',{state:'APPROVED',review_state:'COMMITTED',updated_at:'restored'});
 assert.deepEqual(state,[['staging_id','state','review_state','updated_at'],['stage-1','APPROVED','COMMITTED','restored'],['stage-2','REVIEW_REQUIRED','PENDING','untouched']]);
 assert.throws(()=>fn(sheet,'staging_id','missing',{state:'X'}),/KANWIL_RESTORE_IDENTITY_NOT_UNIQUE/);
}
{
 const helper=extract('kanwilRestoreRecordByIdentityV1_','kanwilRecoverIdentityTransactionV1_');
 const fn=new Function('kanwilHeader_',helper+'\nreturn kanwilRestoreRecordByIdentityV1_;')(
  sheet=>Object.fromEntries(sheet.headers.map((key,index)=>[key,index])));
 const state=[['record_id','payload'],['record-1','new'],['record-2','unchanged']];
 const sheet={headers:['record_id','payload'],
  getDataRange(){return {getValues:()=>state.map(row=>row.slice())};},
  getRange(row,col,count,width){return {setValues(rows){state.splice(row-1,1,rows[0].slice());}};}};
 fn(sheet,'record-1',['record-1','previous']);
 assert.deepEqual(state,[['record_id','payload'],['record-1','previous'],['record-2','unchanged']]);
 assert.throws(()=>fn(sheet,'missing',['missing','old']),/KANWIL_RECORD_RESTORE_IDENTITY_NOT_UNIQUE/);
}
{
 const helper=extract('kanwilRecoverIdentityTransactionV1_','kanwilRecoverStateAndReportV1_');
 let removed=0,restored=0;
 const rollback=()=>{removed++;};
 const fn=new Function('kanwilRollbackOwnedRowsV1_',helper+'\nreturn kanwilRecoverIdentityTransactionV1_;')(rollback);
 const result=fn({}, {}, [()=>restored++],'TEST',new Error('write failed'));
 assert.deepEqual(result,{ok:true,restored:true});
 assert.equal(removed,1);assert.equal(restored,1);
}
assert(source.includes("kanwilRecoverIdentityTransactionV1_(sheets,{"), 'Review and commit use identity recovery');
assert(source.includes("transactionEventIds.push(kanwilAppendEventV1_"),'Transaction event IDs are retained');
assert(source.includes("transactionAuditIds.push(kanwilAppendAuditV1_"),'Transaction audit IDs are retained');
assert(source.includes("kanwilRestoreRecordByIdentityV1_(sheets.records,recordId,previousRecordRow)"),
 'Review restores an existing record by record_id');
assert(source.includes("kanwilRestoreFieldsByIdentityV1_(sheets.staging,'staging_id',id"),
 'Staging state restoration resolves by staging_id');
console.log('Kanwil review/commit identity recovery contract passed.');
