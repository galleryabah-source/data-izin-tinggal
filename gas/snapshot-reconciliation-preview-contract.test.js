'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const source=fs.readFileSync('gas/BackupRecoveryService.gs','utf8');
const ui=fs.readFileSync('gas/index.html','utf8');
const start=source.indexOf('function getBackupSnapshotReconciliationPreviewV1(');
const end=source.indexOf('\nfunction ',start+10);
assert(start>=0,'read-only reconciliation preview exists');
const body=source.slice(start,end<0?source.length:end);
for(const token of [
  "requirePermission_('audit.read')",
  'backupConfig_()',
  'DriveApp.getFolderById(cfg.folderId)',
  "getSheetByName('SNAPSHOT_MANIFEST')",
  'DUPLICATE_MANIFEST_KEYS',
  'SNAPSHOT_INSPECTION_FAILED',
  'restoreEnabled:false',
  'PREVIEW_ONLY_NO_DELETE_NO_REPAIR'
])assert(body.includes(token),'reconciliation preview missing '+token);
for(const forbidden of ['setTrashed(','deleteFile(','setValue(','setValues(','appendRow(','deleteRow(','insertSheet(']){
  assert(!body.includes(forbidden),'reconciliation preview must not mutate data: '+forbidden);
}
assert(body.includes('items.length>=200'),'reconciliation preview must cap returned inventory');
assert(ui.includes("getBackupSnapshotReconciliationPreviewV1"),'Recovery Center invokes protected reconciliation preview RPC');
assert(ui.includes('refreshBackupReconciliation()'),'Recovery Center exposes explicit manual scan action');
assert(ui.includes('backupReconciliationItems'),'Recovery Center renders reconciliation findings');
assert(ui.includes('x.auditCorrelation'),'Recovery Center displays audit correlation summary');
assert(ui.includes('r.filesVisited||0')&&ui.includes('5.000 file'),'Recovery Center reports bounded Drive scan coverage and truncation');
assert(ui.includes('aq.identityMismatchCount||0')&&ui.includes('konflik identitas'),'Recovery Center surfaces conflicting audit identity count');

const manifestStart=source.indexOf('function assessBackupSnapshotManifestV1_(');
const manifestEnd=source.indexOf('\nfunction ',manifestStart+10);
assert(manifestStart>=0&&manifestEnd>manifestStart,'manifest assessment helper exists');
const manifestSource=source.slice(manifestStart,manifestEnd);
const logicalIdValidator=value=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(value||'').trim());
const assessManifest=new Function('isValidSnapshotLogicalIdV1_',manifestSource+'\nreturn assessBackupSnapshotManifestV1_;')(logicalIdValidator);
const validManifest={snapshot_id:'550e8400-e29b-41d4-a716-446655440000',backup_spreadsheet_id:'snapshot-1',dataset_key:'PASSPORT_SERVICE_MONTHLY',schema_version:'1',schema_signature:'schema-v1',source_spreadsheet_id:'source-1',source_sheet:'PASSPORT_SERVICE_MONTHLY',row_count:'80',content_sha256:'a'.repeat(64),status:'COMPLETE'};
assert.equal(assessManifest(validManifest,'PASSPORT_SERVICE_MONTHLY','snapshot-1').reason,'COMPLETE_MANIFEST_REQUIRES_LIVE_EVIDENCE');
assert.equal(assessManifest(validManifest,'PASSPORT_SERVICE_MONTHLY','snapshot-1').valid,true,'logical snapshot UUID may differ from Drive spreadsheet ID');
assert.equal(assessManifest({...validManifest,backup_spreadsheet_id:'other'},'PASSPORT_SERVICE_MONTHLY','snapshot-1').reason,'SPREADSHEET_IDENTITY_MISMATCH');
assert.equal(assessManifest({...validManifest,snapshot_id:''},'PASSPORT_SERVICE_MONTHLY','snapshot-1').reason,'MANIFEST_REQUIRED_KEYS_MISSING');
assert.equal(assessManifest({...validManifest,snapshot_id:'logical-snapshot-1'},'PASSPORT_SERVICE_MONTHLY','snapshot-1').reason,'MANIFEST_SNAPSHOT_ID_INVALID');
assert.equal(assessManifest({...validManifest,dataset_key:'OTHER'},'PASSPORT_SERVICE_MONTHLY','snapshot-1').reason,'DATASET_IDENTITY_MISMATCH');
assert.equal(assessManifest({...validManifest,source_sheet:''},'PASSPORT_SERVICE_MONTHLY','snapshot-1').reason,'MANIFEST_REQUIRED_KEYS_MISSING');
assert.equal(assessManifest({...validManifest,schema_version:'7'},'PASSPORT_SERVICE_MONTHLY','snapshot-1').valid,true,'schema version is dataset-contract-specific and must not be hardcoded');
assert.equal(assessManifest({...validManifest,schema_version:'x'},'PASSPORT_SERVICE_MONTHLY','snapshot-1').reason,'MANIFEST_SCHEMA_VERSION_INVALID');
assert.equal(assessManifest({...validManifest,row_count:'80.5'},'PASSPORT_SERVICE_MONTHLY','snapshot-1').reason,'MANIFEST_ROW_COUNT_INVALID');
assert.equal(assessManifest({...validManifest,content_sha256:'bad'},'PASSPORT_SERVICE_MONTHLY','snapshot-1').reason,'MANIFEST_CHECKSUM_INVALID');
assert.equal(assessManifest({...validManifest,status:'FINALIZING'},'PASSPORT_SERVICE_MONTHLY','snapshot-1').reason,'INCOMPLETE_MANIFEST_STATUS');
assert(source.includes('assessBackupSnapshotManifestV1_(map,definition.datasetKey,item.spreadsheetId)'),'preview applies manifest assessment');

assert(body.includes('const maxFilesToVisit=5000'),'reconciliation Drive traversal has a hard file-visit bound');
assert(body.includes('if(filesVisited>=maxFilesToVisit){truncated=true;break;}'),'reconciliation scan stops after the hard file-visit bound');
assert(body.includes('filesVisited++'),'reconciliation scan reports the number of visited Drive files');
const previewApi=new Function(
  'requirePermission_','backupConfig_','DriveApp','buildBackupSnapshotAuditCorrelationIndexV1_','SpreadsheetApp','assessBackupSnapshotManifestV1_','evaluateBackupSnapshotAuditLifecycleV1_','nowIso_',
  body+'\nreturn getBackupSnapshotReconciliationPreviewV1;'
)(
  ()=>({email:'uat@example.invalid'}),
  ()=>({folderId:'uat-folder'}),
  {getFolderById:()=>({getFiles:()=>({hasNext:()=>cursor<6000,next:()=>{cursor++;return {getName:()=> 'unrelated-'+cursor,getId:()=>String(cursor),getDateCreated:()=>new Date(0)};}})})},
  ()=>({available:true,bySnapshot:{},invalidEventCount:0,duplicateEventCount:0}),
  {},
  ()=>({valid:false,reason:'NOT_RELEVANT'}),
  ()=>({status:'UNAVAILABLE'}),
  ()=> '2026-12-29T00:00:00+07:00'
);
let cursor=0;
const bounded=previewApi();
assert.equal(cursor,5000,'reconciliation must not traverse beyond 5000 Drive files');
assert.equal(bounded.filesVisited,5000,'reconciliation reports bounded file traversal');
assert.equal(bounded.truncated,true,'reconciliation warns that the inventory scan was truncated');
assert.equal(bounded.scanned,0,'unrelated files are not counted as backup snapshots');

console.log('Read-only snapshot reconciliation preview contract passed.');
