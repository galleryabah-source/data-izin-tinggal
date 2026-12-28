'use strict';
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const crypto=require('node:crypto');
const assert=require('node:assert/strict');
const source=fs.readFileSync(path.join(__dirname,'..','gas/ImportService.gs'),'utf8');
function extract(name){
  const start=source.indexOf('function '+name+'(');
  assert.notEqual(start,-1,'missing helper '+name);
  const end=source.indexOf('\\nfunction ',start+1);
  return source.slice(start,end<0?source.length:end);
}
const context={
  Utilities:{
    DigestAlgorithm:{SHA_256:'sha256'},
    Charset:{UTF_8:'utf8'},
    computeDigest:(algorithm,value)=>Array.from(crypto.createHash(algorithm).update(value,'utf8').digest()).map(x=>x>127?x-256:x)
  }
};
vm.createContext(context);
vm.runInContext(extract('normalizeImportRequestKeyV1_')+'\\n'+extract('fingerprintImportRequestV1_')+'\\n'+extract('findImportRequestV1_'),context);
const key='123e4567-e89b-42d3-a456-426614174000';
assert.equal(context.normalizeImportRequestKeyV1_(key),key);
assert.throws(()=>context.normalizeImportRequestKeyV1_('not-a-uuid'),/IMPORT_REQUEST_KEY_INVALID/);
const schema={signature:'schema-v1',contractVersion:'2'};
const sourceRows=[['2026-01','Bandung','10'],['2026-01','Bogor','bad']];
const validRows=[['2026-01','Bandung',10]];
const fingerprint=context.fingerprintImportRequestV1_(schema,sourceRows,validRows,{sourceType:'PASTE'});
assert.match(fingerprint,/^[a-f0-9]{64}$/);
assert.notEqual(fingerprint,context.fingerprintImportRequestV1_(schema,[['2026-01','Bandung','10'],['2026-01','Bogor','changed']],validRows,{sourceType:'PASTE'}),
  'changing a rejected/source row changes fingerprint');
assert.notEqual(fingerprint,context.fingerprintImportRequestV1_(schema,sourceRows,validRows,{sourceType:'GOOGLE_SHEETS'}),
  'changing provenance changes fingerprint');
const headers=['batch_id','timestamp','actor','dataset_key','contract_version','source_rows','accepted','rejected','duplicates','status','details'];
function lookup(rows){
  return context.findImportRequestV1_({getDataRange:()=>({getValues:()=>[headers,...rows]})},key,fingerprint);
}
const batch=key+'.'+fingerprint;
const success=['2026-01-01','operator','PASSPORT_SERVICE_MONTHLY','2',2,1,1,0,'SUCCESS',''];
const replay=lookup([[batch,...success]]);
assert.equal(replay.replay,true);
assert.equal(replay.inserted,1);
assert.equal(replay.rejected,1);
assert.throws(()=>lookup([[key+'.'+'f'.repeat(64),...success]]),/IMPORT_IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD/);
assert.throws(()=>lookup([[batch,'2026-01-01','operator','PASSPORT_SERVICE_MONTHLY','2',2,1,1,0,'PENDING','']]),/IMPORT_IDEMPOTENCY_RECONCILIATION_REQUIRED/);
assert.equal(lookup([[batch,'2026-01-01','operator','PASSPORT_SERVICE_MONTHLY','2',2,1,1,0,'FAILED','rolled back']]),null,
  'a confirmed rollback permits retry with the same key');
assert.equal(lookup([]),null,'a new request key can proceed independently');
console.log('Import idempotency helper behavior passed with mocked Apps Script Utilities and journal.');
