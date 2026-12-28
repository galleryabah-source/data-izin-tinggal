'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'..','gas','KanwilPersistenceService.gs'),'utf8');
const start=source.indexOf('function kanwilAssertImportReplayIntegrityV1_(file,batch,files,staging,events,audit){');
const end=source.indexOf('\nfunction saveKanwilImportBatch(payload){',start);
assert(start>=0&&end>start,'Import replay integrity helper exists');
const helper=source.slice(start,end);
const verify=new Function(helper+'\nreturn kanwilAssertImportReplayIntegrityV1_;')();
const file={file_id:'file-1',batch_id:'batch-1',source_file_sha256:'sha-1',server_verified_sha256:'sha-1',
 storage_status:'STORED',drive_file_id:'drive-1',source_row_count:2,parsed_record_count:2,created_by:'u@example.test'};
const batch={batch_id:'batch-1',kanwil_scope_id:'scope-1',source_channel:'CSV',
 file_count:1,record_count:2,correlation_id:'corr-1'};
const files=[{...file}];
const staging=[
 {staging_id:'stage-1',batch_id:'batch-1',file_id:'file-1',source_row_number:2,payload_sha256:'hash-1',
  state:'REVIEW_REQUIRED',revision:1,created_by:'u@example.test'},
 {staging_id:'stage-2',batch_id:'batch-1',file_id:'file-1',source_row_number:3,payload_sha256:'hash-2',
  state:'VALIDATION_REQUIRED',revision:1,created_by:'u@example.test'}
];
const events=staging.map((row,i)=>({event_id:'event-'+(i+1),staging_id:row.staging_id,
 event_type:'FILE_IMPORT_ROW',payload_sha256:row.payload_sha256,to_state:row.state,revision:row.revision,
 actor_id:row.created_by,correlation_id:'corr-1'}));
const audit=[{audit_id:'audit-1',batch_id:'batch-1',file_id:'file-1',action:'FILE_IMPORT',
 actor_id:'u@example.test',correlation_id:'corr-1'}];
assert.deepEqual(verify(file,batch,files,staging,events,audit),
 {ok:true,batchId:'batch-1',fileId:'file-1',stagedRows:2,verifiedInitialEvents:2},
 'Accepts a fully persisted and auditable import replay');
assert.throws(()=>verify(file,batch,files,staging.slice(0,1),events,audit),
 /STAGING_ROW_COUNT_MISMATCH/,'Rejects incomplete staging replay');
assert.throws(()=>verify(file,batch,files,staging,[events[0],{...events[1],payload_sha256:'tampered'}],audit),
 /INITIAL_IMPORT_EVENT_IDENTITY_MISMATCH/,'Rejects initial event payload drift');
assert.throws(()=>verify(file,batch,files,staging,events,[]),
 /FILE_IMPORT_AUDIT_MISSING_OR_DUPLICATE/,'Rejects replay without file import audit');
assert.throws(()=>verify(file,batch,files,staging,events,[...audit,{...audit[0],audit_id:'audit-2'}]),
 /FILE_IMPORT_AUDIT_MISSING_OR_DUPLICATE/,'Rejects duplicate file import audit');
assert.throws(()=>verify({...file,server_verified_sha256:'wrong'},batch,files,staging,events,audit),
 /SOURCE_ARCHIVE_NOT_VERIFIED/,'Rejects an archive hash mismatch');
const importStart=source.indexOf('function saveKanwilImportBatch(payload){');
const importEnd=source.indexOf('\nfunction kanwilLoosePayloadV1_',importStart);
const importFunction=source.slice(importStart,importEnd);
assert(importFunction.includes('kanwilAssertImportReplayIntegrityV1_('),
 'File replay path invokes persisted integrity verification before returning idempotent success');
console.log('Kanwil import replay integrity contract passed.');
