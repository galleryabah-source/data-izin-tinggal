const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const backup=fs.readFileSync(path.join(__dirname,'BackupService.gs'),'utf8');
const recovery=fs.readFileSync(path.join(__dirname,'BackupRecoveryService.gs'),'utf8');
const health=fs.readFileSync(path.join(__dirname,'DatasetHealthService.gs'),'utf8');
assert(health.includes("'PASSPORT_SERVICE_MONTHLY_2025'].map(getDatasetHealth_)"), 'Dataset Health Center includes Passport 2025');
assert(health.includes("datasetKey==='PASSPORT_SERVICE_MONTHLY_2025'?'BACKUP_PASSPORT_SERVICE_MONTHLY_2025_'"), 'Passport 2025 uses its dedicated snapshot prefix');
assert(health.includes("datasetKey==='PASSPORT_SERVICE_MONTHLY'&&name.indexOf('BACKUP_PASSPORT_SERVICE_MONTHLY_2025_')===0"), 'Passport monthly excludes Passport 2025 snapshots');
const passport=fs.readFileSync(path.join(__dirname,'PassportGovernanceService.gs'),'utf8');
assert(passport.includes(".join('\\\\n')"), 'Passport 2025 retains its historical literal backslash-n checksum separator');
assert(passport.includes(".join('\\n')"), 'Passport monthly retains its historical newline checksum separator');
assert(health.includes("datasets:['RESIDENCE_PERMIT_SERVICE_MONTHLY','PASSPORT_SERVICE_MONTHLY','PASSPORT_SERVICE_MONTHLY_2025'].map(getDatasetHealth_)"), 'health center exposes exactly the three supported backup datasets');

assert(recovery.includes('const integrityVerified=evidence.integrityVerified===true;'), 'Recovery Center derives integrity from live evidence');
assert(recovery.includes("integrityStatus:integrityVerified?'LIVE_REVALIDATION_PASSED':evidence.status||'NOT_VERIFIED'"), 'Recovery Center exposes live evidence status');
assert(recovery.includes("(d.issues||[]).filter(issue=>issue!=='snapshot_integrity_not_verified')"), 'Recovery Center clears only the metadata-only integrity warning after live validation');
assert(recovery.includes('ok:datasets.length>0&&datasets.every(d=>d.readiness.ok===true)'), 'Recovery Center readiness derives from all dataset evidence and remaining health issues');
assert(backup.includes('getSnapshotSourceFingerprintV1_(sourceSheet,sep)'), 'live source is re-read to detect mutation during evidence validation');
assert(backup.includes('integrityVerified:valid'), 'integrity is certified only after every live check passes');
assert(backup.includes('live.snapshotChecksumMatches'), 'snapshot content checksum is revalidated live');
assert(backup.includes('live.snapshotMatchesSourceChecksum=snapshotChecksum===sourceChecksum'), 'snapshot checksum must directly equal the current source checksum');
assert(backup.includes('live.snapshotMatchesSourceRowCount=snapshotRowCount===sourceRowCount'), 'snapshot row count must directly equal the current source row count');

assert(backup.includes('live.manifestChecksumMatches=currentManifestContentChecksum===details.manifestChecksum&&currentManifestContentChecksum===sourceChecksum'), 'manifest checksum is bound to current source checksum');
assert(backup.includes('checks.manifestKeysUnique=manifestReadable&&!duplicateManifestKeys'), 'duplicate manifest keys invalidate live evidence');
assert(backup.includes('live.manifestSnapshotIdMatches=isValidSnapshotLogicalIdV1_(currentManifestMap.snapshot_id)'), 'logical manifest snapshot ID must be a valid UUID without being confused with the Drive file ID');
assert(backup.includes('live.manifestBackupIdMatches=currentManifestMap.backup_spreadsheet_id===snapshotId'), 'manifest backup spreadsheet identity is matched');
assert(backup.includes('live.manifestDatasetMatches=currentManifestMap.dataset_key===key'), 'manifest dataset identity is matched');
assert(backup.includes('live.manifestSourceSpreadsheetMatches=currentManifestMap.source_spreadsheet_id===source.getId()'), 'manifest source spreadsheet identity is matched');
assert(backup.includes('live.manifestSourceSheetMatches=currentManifestMap.source_sheet===sourceSheet.getName()'), 'manifest source sheet identity is matched');
assert(backup.includes('live.manifestRowCountMatches=Number(currentManifestMap.row_count)===sourceRowCount'), 'manifest row count is matched to current source');
assert(backup.includes('live.manifestSchemaVersionMatches=currentManifestMap.schema_version===schemaVersion'), 'manifest schema version is validated against active dataset contract');
assert(backup.includes("schemaVersion=String(contract.contract.version)"), 'Passport manifest schema version follows active dataset contract');

const factory=new Function('requirePermission_','getDb_','SHEETS','SpreadsheetApp','APP','Utilities','LockService','sha256Hex_','identityGatewayOpenBusinessSpreadsheetByIdV1_',backup+'\nreturn getLatestSnapshotVerificationEvidenceV1_;');
let auditRows=[],manifestRows=[['key','value'],['snapshot_id','550e8400-e29b-41d4-a716-446655440000'],['status','COMPLETE']];
const auditSheet={getLastRow:()=>auditRows.length,getDataRange:()=>({getValues:()=>auditRows})};
let openCalls=0;
const snapshot={getSheetByName:name=>name==='SNAPSHOT_MANIFEST'?{getDataRange:()=>({getValues:()=>manifestRows})}:null};
const fn=factory(()=>true,()=>({getSheetByName:()=>auditSheet}),{AUDIT_LOG:'AUDIT_LOG'},{openById:()=>{openCalls++;return snapshot;}},{TZ:'Asia/Jakarta'},{formatDate:value=>value.toISOString(),DigestAlgorithm:{SHA_256:'SHA_256'},Charset:{UTF_8:'UTF-8'},computeDigest:(algorithm,value)=>Array.from(crypto.createHash('sha256').update(String(value)).digest()).map(byte=>byte>127?byte-256:byte)},{getScriptLock:()=>({waitLock:()=>{},releaseLock:()=>{}})},value=>value,(id)=>snapshot);
const eventId='event-001',details={auditEventId:eventId,ok:true,issues:[],datasetKey:'PASSPORT_SERVICE_MONTHLY',snapshotSpreadsheetId:'snapshot-001',sourceStableDuringVerification:true,manifestFingerprint:crypto.createHash('sha256').update(JSON.stringify(manifestRows)).digest('hex'),sourceChecksum:'source-hash',snapshotChecksum:'snapshot-hash',manifestChecksum:'manifest-hash',actor:'operator@example.test',verifiedAt:'2026-12-28T00:00:00+07:00'};
const header=['event_id','timestamp','actor','action','dataset_key','batch_id','affected_rows','status','details'];
const row=[eventId,'2026-12-28T00:00:00+07:00','operator@example.test','BACKUP_SNAPSHOT_VERIFY','PASSPORT_SERVICE_MONTHLY','snapshot-001',3,'SUCCESS',JSON.stringify(details)];
auditRows=[header,row];
let result=fn('NOT_SUPPORTED_DATASET','snapshot-001');
assert.equal(result.status,'UNSUPPORTED_DATASET','unsupported dataset is rejected by explicit allowlist');
assert.equal(openCalls,0,'unsupported dataset is rejected before opening external spreadsheet');
result=fn('PASSPORT_SERVICE_MONTHLY','snapshot-001');
assert.equal(result.valid,false,'evidence remains fail-closed when the live canonical source cannot be reopened');
assert.equal(result.checks.currentManifestUnchanged,true,'current manifest fingerprint is correlated');
assert.equal(result.checks.live_sourceReadable,false,'unsupported or unavailable source cannot pass live revalidation');
assert.equal(result.integrityVerified,false,'audit correlation alone never certifies integrity');
assert.equal(result.checks.eventIdMatches,true);
manifestRows=[['key','value'],['snapshot_id','550e8400-e29b-41d4-a716-446655440000'],['status','COMPLETE'],['tampered','yes']];
result=fn('PASSPORT_SERVICE_MONTHLY','snapshot-001');
assert.equal(result.valid,false,'manifest drift invalidates historical evidence');
assert.equal(result.checks.currentManifestUnchanged,false);
manifestRows=[['key','value'],['snapshot_id','550e8400-e29b-41d4-a716-446655440000'],['status','COMPLETE']];
auditRows=[header,[...row.slice(0,8),JSON.stringify({...details,auditEventId:'different-event'})]];
result=fn('PASSPORT_SERVICE_MONTHLY','snapshot-001');
assert.equal(result.valid,false,'event ID mismatch is rejected');
assert.equal(result.checks.eventIdMatches,false);
auditRows=[header,[...row.slice(0,8),JSON.stringify({...details,actor:'other@example.test'})]];
result=fn('PASSPORT_SERVICE_MONTHLY','snapshot-001');
assert.equal(result.valid,false,'audit actor must match evidence actor');
assert.equal(result.checks.actorMatches,false);
auditRows=[header,row,row];
result=fn('PASSPORT_SERVICE_MONTHLY','snapshot-001');
assert.equal(result.valid,false,'duplicate event IDs are rejected');
assert.equal(result.checks.eventIdMatches,false,'duplicated latest event ID invalidates evidence');

// Repeated successful verification: the newest append-only audit row is authoritative.
const row2=['event-002','2026-12-28T00:01:00+07:00','operator@example.test','BACKUP_SNAPSHOT_VERIFY','PASSPORT_SERVICE_MONTHLY','snapshot-001',3,'SUCCESS',JSON.stringify({...details,auditEventId:'event-002'})];
auditRows=[header,row,row2];
result=fn('PASSPORT_SERVICE_MONTHLY','snapshot-001');
assert.equal(result.eventId,'event-002','latest successful retry is selected');
assert.equal(result.checks.success,true,'latest successful retry remains successful');
assert.equal(result.matchingEventCount,2);
assert.equal(result.supersededEventCount,1);

// Success followed by failure: a newer failed attempt must never be masked.
const failedRow=['event-003','2026-12-28T00:02:00+07:00','operator@example.test','BACKUP_SNAPSHOT_VERIFY','PASSPORT_SERVICE_MONTHLY','snapshot-001',3,'FAILED',JSON.stringify({...details,auditEventId:'event-003',ok:false,issues:['checksum mismatch']})];
auditRows=[header,row,row2,failedRow];
result=fn('PASSPORT_SERVICE_MONTHLY','snapshot-001');
assert.equal(result.eventId,'event-003','latest failed attempt is selected over older success');
assert.equal(result.checks.success,false,'latest failure is visible and fail-closed');

// Failed followed by successful remediation: latest successful attempt becomes authoritative.
const recoveredRow=['event-004','2026-12-28T00:03:00+07:00','operator@example.test','BACKUP_SNAPSHOT_VERIFY','PASSPORT_SERVICE_MONTHLY','snapshot-001',3,'SUCCESS',JSON.stringify({...details,auditEventId:'event-004'})];
auditRows=[header,failedRow,recoveredRow];
result=fn('PASSPORT_SERVICE_MONTHLY','snapshot-001');
assert.equal(result.eventId,'event-004','successful remediation supersedes the earlier failed attempt');
assert.equal(result.checks.success,true,'latest remediation success is visible');

// Corrupted/missing IDs remain invalid even when the event is the latest row.
auditRows=[header,[...row.slice(0,8),JSON.stringify({...details,auditEventId:'wrong-id'})]];
result=fn('PASSPORT_SERVICE_MONTHLY','snapshot-001');
assert.equal(result.checks.eventIdMatches,false,'corrupted event correlation is rejected');
auditRows=[header,[...row.slice(0,8),JSON.stringify({...details,auditEventId:''})]];
result=fn('PASSPORT_SERVICE_MONTHLY','snapshot-001');
assert.equal(result.checks.eventIdMatches,false,'empty event ID is rejected');

// Valid JSON primitives and arrays are not valid verification evidence objects.
for(const invalidDetails of ['null','[]','"text"','{broken-json']){
  auditRows=[header,[...row.slice(0,8),invalidDetails]];
  result=fn('PASSPORT_SERVICE_MONTHLY','snapshot-001');
  assert.equal(result.status,'AUDIT_DETAILS_INVALID','non-object or malformed audit details fail closed');
  assert.equal(result.valid,false,'invalid audit details never validate');
  assert.equal(result.integrityVerified,false,'invalid audit details never certify integrity');
}

console.log('Snapshot verification evidence reader contract: PASS');



// Positive end-to-end fixture: a current Residence source, snapshot, manifest,
// audit event, schema signature, and configured Drive folder all agree.
const positiveValues=[['period','office','total'],['2026-01','A',12]];
const positiveCsv=positiveValues.map(row=>row.map(value=>String(value===null||value===undefined?'':value)).join(',')).join('\n');
const positiveChecksum=crypto.createHash('sha256').update(positiveCsv).digest('hex');
const positiveManifest=[
  ['key','value'],
  ['snapshot_id','550e8400-e29b-41d4-a716-446655440001'],
  ['backup_spreadsheet_id','snapshot-positive'],
  ['created_at','2026-12-28T00:00:00+07:00'],
  ['dataset_key','RESIDENCE_PERMIT_SERVICE_MONTHLY'],
  ['schema_version','1'],
  ['schema_signature','schema-signature-1'],
  ['source_spreadsheet_id','source-positive'],
  ['source_sheet','RESIDENCE_PERMIT_SERVICE_MONTHLY'],
  ['row_count','1'],
  ['content_sha256',positiveChecksum],
  ['status','COMPLETE']
];
const positiveEventId='event-positive-001';
const positiveDetails={
  auditEventId:positiveEventId,ok:true,issues:[],
  datasetKey:'RESIDENCE_PERMIT_SERVICE_MONTHLY',
  snapshotSpreadsheetId:'snapshot-positive',
  sourceStableDuringVerification:true,
  manifestFingerprint:crypto.createHash('sha256').update(JSON.stringify(positiveManifest)).digest('hex'),
  sourceChecksum:positiveChecksum,snapshotChecksum:positiveChecksum,manifestChecksum:positiveChecksum,
  sourceRowCount:1,snapshotRowCount:1,
  actor:'operator@example.test',verifiedAt:'2026-12-28T00:00:00+07:00'
};
const positiveAuditRows=[header,[
  positiveEventId,'2026-12-28T00:00:00+07:00','operator@example.test',
  'BACKUP_SNAPSHOT_VERIFY','RESIDENCE_PERMIT_SERVICE_MONTHLY','snapshot-positive',
  1,'SUCCESS',JSON.stringify(positiveDetails)
]];
const positiveAuditSheet={getLastRow:()=>positiveAuditRows.length,getDataRange:()=>({getValues:()=>positiveAuditRows})};
const positiveDataSheet={
  getName:()=>'RESIDENCE_PERMIT_SERVICE_MONTHLY',
  getDataRange:()=>({getValues:()=>positiveValues})
};
const positiveRegistryValues=[
  ['dataset_key','status','sheet_name','schema_signature'],
  ['RESIDENCE_PERMIT_SERVICE_MONTHLY','ACTIVE','RESIDENCE_PERMIT_SERVICE_MONTHLY','schema-signature-1']
];
const positiveRegistrySheet={getDataRange:()=>({getValues:()=>positiveRegistryValues})};
const positiveSource={
  getId:()=>'source-positive',
  getSheetByName:name=>{
    if(name==='AUDIT_LOG')return positiveAuditSheet;
    if(name==='DATASET_REGISTRY')return positiveRegistrySheet;
    if(name==='RESIDENCE_PERMIT_SERVICE_MONTHLY')return positiveDataSheet;
    return null;
  }
};
const positiveSnapshot={
  getName:()=>'positive snapshot',
  getSheetByName:name=>{
    if(name==='SNAPSHOT_MANIFEST')return {getDataRange:()=>({getValues:()=>positiveManifest})};
    if(name==='RESIDENCE_PERMIT_SERVICE_MONTHLY')return positiveDataSheet;
    return null;
  }
};
const positiveUtilities={
  formatDate:value=>value.toISOString(),
  DigestAlgorithm:{SHA_256:'SHA_256'},Charset:{UTF_8:'UTF-8'},
  computeDigest:(algorithm,value)=>Array.from(crypto.createHash('sha256').update(String(value)).digest()).map(byte=>byte>127?byte-256:byte)
};
const positiveFactory=new Function(
  'requirePermission_','getDb_','SHEETS','SpreadsheetApp','APP','Utilities',
  'LockService','DriveApp','PropertiesService','identityGatewayOpenBusinessSpreadsheetByIdV1_',
  backup+'\nreturn getLatestSnapshotVerificationEvidenceV1_;'
);
const positiveFn=positiveFactory(
  ()=>true,
  ()=>positiveSource,
  {AUDIT_LOG:'AUDIT_LOG',DATASET_REGISTRY:'DATASET_REGISTRY'},
  {openById:id=>{assert.equal(id,'snapshot-positive');return positiveSnapshot;}},
  {TZ:'Asia/Jakarta',SHEET_PREFIX:''},
  positiveUtilities,
  {getScriptLock:()=>({waitLock:()=>{},releaseLock:()=>{}})},
  {getFileById:id=>({getParents:()=>{let done=false;return {hasNext:()=>!done,next:()=>{done=true;return {getId:()=> 'folder-positive'};}};}})},
  {getScriptProperties:()=>({getProperty:key=>key==='BACKUP_FOLDER_ID'?'folder-positive':''})},
  id=>{assert.equal(id,'snapshot-positive');return positiveSnapshot;}
);
const positiveResult=positiveFn('RESIDENCE_PERMIT_SERVICE_MONTHLY','snapshot-positive');
assert.equal(positiveResult.valid,true,'matching live source, snapshot, manifest, schema, audit, and folder evidence validates');
assert.equal(positiveResult.integrityVerified,true,'only complete live revalidation certifies integrity');
assert.equal(positiveResult.status,'INTEGRITY_REVALIDATED_LIVE');
for(const [name,value] of Object.entries(positiveResult.checks)){
  assert.equal(value,true,'positive fixture must pass check: '+name);
}


// Positive live-revalidation fixtures for both Passport datasets. The fixtures
// intentionally use each dataset's canonical separator and active contract.
function runPositivePassportFixture(datasetKey,rowSeparator,snapshotId){
  const values=[['period','office','total'],['2025-01','Kanim A',17]];
  const csv=values.map(row=>row.map(value=>String(value===null||value===undefined?'':value)).join(',')).join(rowSeparator);
  const checksum=crypto.createHash('sha256').update(csv).digest('hex');
  const schemaSignature='schema-'+datasetKey;
  const sheetName='SHEET_'+datasetKey;
  const manifest=[
    ['key','value'],
    ['snapshot_id','550e8400-e29b-41d4-a716-446655440002'],
    ['backup_spreadsheet_id',snapshotId],
    ['created_at','2026-12-28T00:00:00+07:00'],
    ['dataset_key',datasetKey],
    ['schema_version','7'],
    ['schema_signature',schemaSignature],
    ['source_spreadsheet_id','source-'+datasetKey],
    ['source_sheet',sheetName],
    ['row_count','1'],
    ['content_sha256',checksum],
    ['status','COMPLETE']
  ];
  const eventId='event-'+datasetKey;
  const details={
    auditEventId:eventId,ok:true,issues:[],datasetKey,snapshotSpreadsheetId:snapshotId,
    sourceStableDuringVerification:true,
    manifestFingerprint:crypto.createHash('sha256').update(JSON.stringify(manifest)).digest('hex'),
    sourceChecksum:checksum,snapshotChecksum:checksum,manifestChecksum:checksum,
    sourceRowCount:1,snapshotRowCount:1,actor:'operator@example.test',
    verifiedAt:'2026-12-28T00:00:00+07:00'
  };
  const auditRows=[header,[
    eventId,'2026-12-28T00:00:00+07:00','operator@example.test',
    'BACKUP_SNAPSHOT_VERIFY',datasetKey,snapshotId,1,'SUCCESS',JSON.stringify(details)
  ]];
  const audit={getLastRow:()=>auditRows.length,getDataRange:()=>({getValues:()=>auditRows})};
  const data={getName:()=>sheetName,getDataRange:()=>({getValues:()=>values})};
  const registryValues=[
    ['dataset_key','status','sheet_name','schema_signature'],
    [datasetKey,'ACTIVE',sheetName,schemaSignature]
  ];
  const registry={getDataRange:()=>({getValues:()=>registryValues})};
  const source={
    getId:()=> 'source-'+datasetKey,
    getSheetByName:name=>name==='AUDIT_LOG'?audit:name==='DATASET_REGISTRY'?registry:name===sheetName?data:null
  };
  const snap={
    getSheetByName:name=>name==='SNAPSHOT_MANIFEST'?{getDataRange:()=>({getValues:()=>manifest})}:name===datasetKey?data:null
  };
  const utilities={
    formatDate:value=>value.toISOString(),
    DigestAlgorithm:{SHA_256:'SHA_256'},Charset:{UTF_8:'UTF-8'},
    computeDigest:(algorithm,value)=>Array.from(crypto.createHash('sha256').update(String(value)).digest()).map(byte=>byte>127?byte-256:byte)
  };
  const contract={
    sheet:data,sheetName,registryRow:registryValues[1],
    registryIndex:{schema_signature:3},
    contract:{version:7}
  };
  const passportFactory=new Function(
    'requirePermission_','getDb_','SHEETS','SpreadsheetApp','APP','Utilities',
    'LockService','DriveApp','PropertiesService','getActiveDatasetContract_','identityGatewayOpenBusinessSpreadsheetByIdV1_',
    backup+'\nreturn getLatestSnapshotVerificationEvidenceV1_;'
  );
  const reader=passportFactory(
    ()=>true,()=>source,{AUDIT_LOG:'AUDIT_LOG',DATASET_REGISTRY:'DATASET_REGISTRY'},
    {openById:id=>{assert.equal(id,snapshotId);return snap;}},
    {TZ:'Asia/Jakarta',SHEET_PREFIX:''},utilities,
    {getScriptLock:()=>({waitLock:()=>{},releaseLock:()=>{}})},
    {getFileById:()=>({getParents:()=>{let done=false;return {
      hasNext:()=>!done,next:()=>{done=true;return {getId:()=> 'folder-positive'};}
    };}})},
    {getScriptProperties:()=>({getProperty:key=>key==='BACKUP_FOLDER_ID'?'folder-positive':''})},
    key=>{assert.equal(key,datasetKey);return contract;},
    id=>{assert.equal(id,snapshotId);return snap;}
  );
  const result=reader(datasetKey,snapshotId);
  assert.equal(result.valid,true,datasetKey+' matching live evidence validates');
  assert.equal(result.integrityVerified,true,datasetKey+' certifies integrity only after live checks');
  assert.equal(result.status,'INTEGRITY_REVALIDATED_LIVE');
  for(const [name,value] of Object.entries(result.checks)){
    assert.equal(value,true,datasetKey+' positive fixture must pass check: '+name);
  }
}
runPositivePassportFixture('PASSPORT_SERVICE_MONTHLY','\n','snapshot-passport-monthly');
runPositivePassportFixture('PASSPORT_SERVICE_MONTHLY_2025','\\n','snapshot-passport-2025');
