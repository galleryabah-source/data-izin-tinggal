'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'..','gas','KanwilPersistenceService.gs'),'utf8');
const start=source.indexOf('function kanwilAssertCommittedReplayIntegrityV1_(sheets,stagingRow,stagingHeader,stagingId){');
const end=source.indexOf('\nfunction kanwilLatestReviewEventV1_(',start);
assert(start>=0&&end>start,'Committed replay integrity helper exists');
const helper=source.slice(start,end);
const verify=new Function('kanwilRowsAsObjectsV1_',helper+'\nreturn kanwilAssertCommittedReplayIntegrityV1_;')(
 sheet=>sheet.rows);
const stage={state:'COMMITTED',review_state:'COMMITTED',revision:2,payload_sha256:'hash-2',
 normalized_values_json:JSON.stringify({nomor_permohonan:'APP-1'}),batch_id:'batch-1'};
const header={state:'state',review_state:'review_state',revision:'revision',payload_sha256:'payload_sha256',
 normalized_values_json:'normalized_values_json',batch_id:'batch_id'};
const record={record_id:'record-1',source_staging_id:'stage-1',current_revision:2,
 current_payload_sha256:'hash-2',application_number:'APP-1',kanwil_scope_id:'scope-1',committed_by:'reviewer@example.test'};
const event={event_id:'event-2',record_id:'record-1',staging_id:'stage-1',event_type:'COMMIT',
 to_state:'COMMITTED',revision:2,payload_sha256:'hash-2',actor_id:'reviewer@example.test',correlation_id:'corr-2'};
const audit={audit_id:'audit-2',batch_id:'batch-1',record_id:'record-1',staging_id:'stage-1',
 action:'COMMIT',actor_id:'reviewer@example.test',correlation_id:'corr-2'};
function sheets(records=[record],events=[event],audits=[audit]){
 return {records:{rows:records},batches:{rows:[{batch_id:'batch-1',kanwil_scope_id:'scope-1'}]},
  events:{rows:events},audit:{rows:audits}};
}
assert.deepEqual(verify(sheets(),stage,header,'stage-1'),
 {recordId:'record-1',revision:2,payloadSha256:'hash-2',commitEventId:'event-2'},
 'Accepts a fully evidenced committed replay');
assert.throws(()=>verify(sheets([]),stage,header,'stage-1'),
 /COMMITTED_RECORD_MISSING/,'Rejects committed staging without a record');
assert.throws(()=>verify(sheets([record,{...record,record_id:'record-2'}]),stage,header,'stage-1'),
 /COMMITTED_RECORD_AMBIGUOUS/,'Rejects multiple records for the same staging identity');
assert.throws(()=>verify(sheets([record],[{...event,payload_sha256:'stale'}]),stage,header,'stage-1'),
 /COMMIT_EVENT_MISSING_OR_STALE/,'Rejects stale or missing commit evidence');
assert.throws(()=>verify(sheets([record],[event],[]),stage,header,'stage-1'),
 /COMMIT_AUDIT_MISSING/,'Rejects missing commit audit evidence');
assert.throws(()=>verify(sheets([record],[event],[audit,{...audit,audit_id:'audit-3'}]),stage,header,'stage-1'),
 /COMMIT_AUDIT_AMBIGUOUS/,'Rejects ambiguous commit audit evidence');
const reviewStart=source.indexOf('function reviewKanwilApplication(');
const reviewEnd=source.indexOf('\nfunction commitKanwilApplication(',reviewStart);
const review=source.slice(reviewStart,reviewEnd);
const commitStart=reviewEnd+1;
const commitEnd=source.indexOf('\n/**',commitStart);
const commit=source.slice(commitStart,commitEnd);
assert(review.includes("if(state==='COMMITTED'&&action==='APPROVE'){\n      const integrity=kanwilAssertCommittedReplayIntegrityV1_(sheets,row,h,id);"),
 'Review approval replay verifies committed evidence');
assert(commit.includes("if(state==='COMMITTED'){\n      const integrity=kanwilAssertCommittedReplayIntegrityV1_(sheets,row,h,id);"),
 'Commit replay verifies committed evidence');
console.log('Kanwil committed replay integrity contract passed.');
