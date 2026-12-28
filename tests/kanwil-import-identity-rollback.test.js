'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'..','gas','KanwilPersistenceService.gs'),'utf8');
const start=source.indexOf('function kanwilRollbackOwnedRowsV1_(sheets,ownedRows){');
const end=source.indexOf('\nfunction kanwilRecoverFileImportFailureV1_',start);
assert(start>=0&&end>start,'Identity-owned rollback helper exists');
const helper=source.slice(start,end);
function makeSheet(rows){
 const state=rows.map(row=>row.slice());
 return {
  state,
  getDataRange(){return {getValues:()=>state.map(row=>row.slice())};},
  deleteRow(rowNumber){state.splice(rowNumber-1,1);}
 };
}
function run(sheet,ids){
 const header=sheet.state[0];
 const headerFn=sh=>Object.fromEntries(sh.state[0].map((key,index)=>[key,index]));
 const fn=new Function('kanwilHeader_',helper+'\nreturn kanwilRollbackOwnedRowsV1_;')(headerFn);
 return fn({staging:sheet},{staging:{identityField:'staging_id',ids}});
}
{
 const sheet=makeSheet([['staging_id','value'],['owned-1','transaction'],['external-1','other transaction'],['owned-2','transaction']]);
 const result=run(sheet,['owned-1','owned-2']);
 assert.deepEqual(result,{ok:true,removed:{staging:2}});
 assert.deepEqual(sheet.state,[['staging_id','value'],['external-1','other transaction']],
  'Only rows with transaction-owned identities are removed; external append is preserved');
}
{
 const sheet=makeSheet([['staging_id','value'],['duplicate','first'],['duplicate','second'],['external','keep']]);
 assert.throws(()=>run(sheet,['duplicate']),/KANWIL_IDENTITY_ROLLBACK_FAILED:staging:IDENTITY_NOT_UNIQUE/);
 assert.equal(sheet.state.length,4,'Ambiguous identity is not deleted');
}
{
 const sheet=makeSheet([['staging_id','value'],['external','keep']]);
 const result=run(sheet,['not-yet-appended']);
 assert.deepEqual(result,{ok:true,removed:{staging:0}});
 assert.equal(sheet.state.length,2,'Rows not owned by the transaction are preserved');
}
assert(source.includes("kanwilRecoverFileImportFailureV1_(sheets,checkpoint,driveFile,error,{"),
 'File import recovery uses identity-owned rollback');
assert(source.includes("identityField:'batch_id',ids:[batchId]")&&
 source.includes("identityField:'file_id',ids:[fileId]")&&
 source.includes("identityField:'staging_id',ids:stageRows.map")&&
 source.includes("identityField:'event_id',ids:eventRows.map")&&
 source.includes("identityField:'audit_id',ids:auditId?[auditId]:[]"),
 'File import recovery supplies expected identities for every transactional sheet');
console.log('Kanwil identity-owned rollback contract passed.');
