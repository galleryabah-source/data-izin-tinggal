'use strict';
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const importer=read('gas/ImportService.gs');
const source=read('gas/SourceConnectorService.gs');
const ui=read('gas/index.html');
const pkg=JSON.parse(read('package.json'));
function fn(source,name){
  const start=source.indexOf('function '+name+'(');
  assert.notEqual(start,-1,'function exists: '+name);
  const end=source.indexOf('\\nfunction ',start+1);
  return source.slice(start,end<0?source.length:end);
}
const key=fn(importer,'normalizeImportRequestKeyV1_');
assert.ok(key.includes('IMPORT_REQUEST_KEY_INVALID'),'request key must be a UUID v4');
const fingerprint=fn(importer,'fingerprintImportRequestV1_');
assert.ok(fingerprint.includes('schema.signature')&&fingerprint.includes('sourceRows')&&fingerprint.includes('validRows')&&fingerprint.includes('sourceProvenance'),
  'fingerprint binds schema, complete submitted rows, valid canonical rows, and source provenance');
assert.ok(fingerprint.includes('SHA_256'),'fingerprint uses SHA-256');
const lookup=fn(importer,'findImportRequestV1_');
assert.ok(lookup.includes('IMPORT_IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD'),'same key with different payload is rejected');
assert.ok(lookup.includes("latest.status==='SUCCESS'")&&lookup.includes('replay:true'),'successful retry returns the previous committed result');
assert.ok(lookup.includes('IMPORT_IDEMPOTENCY_RECONCILIATION_REQUIRED'),'ambiguous in-flight requests fail closed');
const commit=fn(importer,'commitImportInternalV1_');
assert.ok(commit.includes('normalizeImportRequestKeyV1_(requestKey)'),'canonical import transaction requires a validated request key');
const validation=fn(importer,'validateRows_');
assert.ok(validation.includes('options&&options.ignoreExisting'),'replay fingerprint validation can ignore already-committed business keys');
assert.ok(commit.includes('validateRows_(schema,sourceRows,{ignoreExisting:true})')&&commit.includes('fingerprintImportRequestV1_(schema,sourceRows,candidate.valid,sourceProvenance)')&&commit.includes('findImportRequestV1_('),
  'request fingerprint is built from payload-only validation before existing-row duplicate checks');
assert.ok(commit.indexOf('findImportRequestV1_(')<commit.indexOf('const check=validateRows_(schema,sourceRows)'),'successful replay is resolved before ordinary existing-row duplicate validation');
assert.ok(commit.indexOf('findImportRequestV1_(')<commit.indexOf('assertPeriodsOpenForImport_('),'a replay returns prior success without being blocked by a subsequently closed period');
assert.ok(commit.indexOf('findImportRequestV1_(')<commit.indexOf('ensureDatasetLockedV1_('),'retry is resolved before dataset provisioning');
assert.ok(commit.includes('idempotentReplay:true'),'retry response is explicitly marked');
assert.ok(fn(importer,'commitImport').includes('commitImportInternalV1_(pastedText,null,requestKey)'),
  'paste/file RPC forwards the browser request key');
assert.ok(fn(source,'commitGoogleSourceImport').includes('},(payload||{}).requestKey)'),
  'Google Sheets source forwards the same request key into canonical transaction');
assert.ok(ui.includes('importRequestKey=\'\''),'UI keeps one request key state per explicit commit');
assert.ok(ui.includes('requestKey:importRequestKey')&&ui.includes('importRequestKey);'),
  'all import source modes send the stable request key');
assert.ok(ui.includes('Ulangi Commit tanpa menjalankan Preview'),'UI explains retry-key preservation');
assert.ok(ui.includes(`importRequestKey='';clearStoredImportRequestKey();await refreshDashboard()`)&&ui.includes(`sessionStorage.getItem('intal.import.request.v1:'+serviceKey)`),'successful commit clears persisted key; retry key is retained across reload');
assert.ok(pkg.scripts.test.includes('tests/import-request-idempotency-contract.test.js'),
  'idempotency contract test is part of npm test');
console.log('Import request idempotency contract passed.');
