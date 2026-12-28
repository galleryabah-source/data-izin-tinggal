'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'..','gas','KanwilPersistenceService.gs'),'utf8');
const start=source.indexOf('function kanwilBuildBatchReconciliationV1_(batch,files,staging,records,events,audit){');
const end=source.indexOf('\nfunction reconcileKanwilBatch(',start);
assert(start>=0&&end>start,'Kanwil batch reconciliation helper exists');
const helper=source.slice(start,end);
const build=new Function('kanwilHashV1_',helper+'\nreturn kanwilBuildBatchReconciliationV1_;')(()=> 'unused');
function batch(){return {batch_id:'batch-1',kanwil_scope_id:'scope-1',file_count:0,record_count:2};}
function stage(id,state,application,hash){return {batch_id:'batch-1',staging_id:id,state,normalized_values_json:JSON.stringify({nomor_permohonan:application}),payload_sha256:hash,validation_errors_json:'[]'};}
function record(id,application,hash,scope='scope-1'){return {source_staging_id:id,record_id:'record-'+id,application_number:application,current_payload_sha256:hash,kanwil_scope_id:scope};}
{
 const result=build(batch(),[],[
  stage('stage-1','COMMITTED','APP-1','hash-1'),
  stage('stage-2','COMMITTED','APP-2','hash-2')
 ],[
  record('stage-1','APP-1','hash-1'),
  {...record('stage-1','APP-1','hash-1'),record_id:'record-duplicate'}
 ]);
 const codes=result.mismatches.map(item=>item.code);
 assert(codes.includes('MULTIPLE_RECORDS_FOR_STAGING'),'Detects multiple records linked to one committed staging row');
 assert(codes.includes('COMMITTED_STAGING_RECORD_MISSING'),'Detects another committed staging row with no record even when total counts cancel out');
}
{
 const result=build(batch(),[],[
  stage('stage-1','COMMITTED','APP-1','expected-hash'),
  stage('stage-2','REVIEW_REQUIRED','APP-2','hash-2')
 ],[
  record('stage-1','APP-1','different-hash'),
  record('stage-2','APP-2','hash-2')
 ]);
 const codes=result.mismatches.map(item=>item.code);
 assert(codes.includes('COMMITTED_PAYLOAD_HASH_MISMATCH'),'Detects committed payload hash drift');
 assert(codes.includes('RECORD_LINKED_TO_NONCOMMITTED_STAGING'),'Detects record linked to staging not in COMMITTED state');
}
{
 const result=build(batch(),[],[
  stage('stage-1','COMMITTED','APP-1','hash-1'),
  stage('stage-2','COMMITTED','APP-2','hash-2')
 ],[
  {...record('stage-1','APP-1','hash-1'),kanwil_scope_id:'scope-other'},
  record('stage-2','APP-2','hash-2')
 ]);
 assert(result.mismatches.some(item=>item.code==='COMMITTED_RECORD_SCOPE_MISMATCH'),
  'Detects finalized record outside the parent batch scope');
}

{
 const stageRows=[stage('stage-1','COMMITTED','APP-1','hash-1')];
 const recordRows=[record('stage-1','APP-1','hash-1')];
 const events=[{event_id:'event-1',staging_id:'stage-1',record_id:'record-stage-1',
   event_sequence:1,event_type:'REVIEW_APPROVE',actor_id:'reviewer@example.test',correlation_id:'corr-1'}];
 const matchingAudit={audit_id:'audit-1',batch_id:'batch-1',staging_id:'stage-1',
   record_id:'record-stage-1',action:'REVIEW_APPROVE',actor_id:'reviewer@example.test',correlation_id:'corr-1'};
 const pass=build(batch(),[],stageRows,recordRows,events,[matchingAudit]);
 assert(!pass.mismatches.some(item=>item.code==='EVENT_AUDIT_MISSING'),
  'Accepts an event with exactly one matching audit identity');
 const missing=build(batch(),[],stageRows,recordRows,events,[]);
 assert(missing.mismatches.some(item=>item.code==='EVENT_AUDIT_MISSING'),
  'Detects lifecycle event without its matching audit row');
 const ambiguous=build(batch(),[],stageRows,recordRows,events,[matchingAudit,{...matchingAudit,audit_id:'audit-2'}]);
 assert(ambiguous.mismatches.some(item=>item.code==='EVENT_AUDIT_AMBIGUOUS'),
  'Detects duplicate audit rows for one lifecycle event');
 const sequenceGap=build(batch(),[],stageRows,recordRows,[
  ...events,{...events[0],event_id:'event-2',event_sequence:3,event_type:'REVIEW_REJECT',correlation_id:'corr-2'}
 ],[matchingAudit,{...matchingAudit,audit_id:'audit-3',action:'REVIEW_REJECT',correlation_id:'corr-2'}]);
 assert(sequenceGap.mismatches.some(item=>item.code==='EVENT_SEQUENCE_GAP_OR_DUPLICATE'),
  'Detects gaps in per-staging lifecycle event sequence');
}

console.log('Kanwil batch reconciliation identity and audit contract passed.');
