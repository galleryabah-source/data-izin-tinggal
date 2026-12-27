'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'..','gas','DailyInputService.gs'),'utf8');
const start=source.indexOf('function dailyRollbackAppendedRecordV1_(sh,recordId,submissionId){');
const end=source.indexOf('\nfunction dailyAppendAudit_(',start);
assert(start>=0&&end>start,'Identity-verified rollback helper exists');
const harness=new Function('SpreadsheetApp',source.slice(start,end)+'\nreturn {dailyRollbackAppendedRecordV1_,dailyThrowAuditRollbackFailureV1_};');
class MockSheet{
  constructor(rows){this.rows=rows.map(row=>row.slice());}
  getLastColumn(){return this.rows[0]?.length||0;}
  getLastRow(){return this.rows.length;}
  getRange(row,column,numRows,numColumns){
    return {getValues:()=>this.rows.slice(row-1,row-1+numRows).map(r=>r.slice(column-1,column-1+numColumns))};
  }
  deleteRow(row){this.rows.splice(row-1,1);}
}
const spreadsheet={flush(){}};
const {dailyRollbackAppendedRecordV1_,dailyThrowAuditRollbackFailureV1_}=harness(spreadsheet);
const headers=['record_id','submission_id','status'];
{
  const sheet=new MockSheet([headers,['target-record','submission-1','DRAFT'],['external-record','external-submission','DRAFT']]);
  const result=dailyRollbackAppendedRecordV1_(sheet,'target-record','submission-1');
  assert.deepEqual(result,{ok:true,removed:true});
  assert.equal(sheet.rows.length,2);
  assert.equal(sheet.rows[1][0],'external-record','Rollback preserves a later unrelated append');
}
{
  const sheet=new MockSheet([headers,['target-record','different-submission','DRAFT'],['external-record','external-submission','DRAFT']]);
  assert.throws(()=>dailyRollbackAppendedRecordV1_(sheet,'target-record','submission-1'),/DAILY_ROLLBACK_SUBMISSION_ID_MISMATCH/);
  assert.equal(sheet.rows.length,3,'Mismatched identity is never deleted');
}
{
  const sheet=new MockSheet([headers,['target-record','submission-1','DRAFT'],['target-record','submission-1','DRAFT']]);
  assert.throws(()=>dailyRollbackAppendedRecordV1_(sheet,'target-record','submission-1'),/DAILY_ROLLBACK_RECORD_ID_NOT_UNIQUE/);
  assert.equal(sheet.rows.length,3,'Ambiguous identity is never deleted');
}
{
  const sheet=new MockSheet([headers,['external-record','external-submission','DRAFT']]);
  assert.deepEqual(dailyRollbackAppendedRecordV1_(sheet,'missing-record','submission-1'),{ok:true,removed:false});
  assert.equal(sheet.rows.length,2);
}
assert.equal((source.match(/dailyRollbackAppendedRecordV1_\(sh,rec\[0\],p\.submissionId\)/g)||[]).length,5,
  'All five append rollback paths use verified record identity');
assert(!/catch\(e\)\{sh\.deleteRow\(sh\.getLastRow\(\)\)/.test(source),
  'No Daily Input rollback deletes the current last row blindly');
assert(source.includes('DAILY_AUDIT_RECONCILIATION_REQUIRED'),
  'Rollback uncertainty is surfaced as an explicit reconciliation failure');
console.log('Daily rollback identity contract passed: exact record deletion, mismatch and duplicate fail-closed, unrelated appends preserved.');
