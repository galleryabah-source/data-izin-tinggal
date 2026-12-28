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
assert(backup.includes('live.manifestChecksumMatches=currentManifestContentChecksum===details.manifestChecksum&&currentManifestContentChecksum===sourceChecksum'), 'manifest checksum is bound to current source checksum');
const factory=new Function('requirePermission_','getDb_','SHEETS','SpreadsheetApp','APP','Utilities','sha256Hex_',backup+'\nreturn getLatestSnapshotVerificationEvidenceV1_;');
let auditRows=[],manifestRows=[['key','value'],['status','COMPLETE']];
const auditSheet={getLastRow:()=>auditRows.length,getDataRange:()=>({getValues:()=>auditRows})};
let openCalls=0;
const snapshot={getSheetByName:name=>name==='SNAPSHOT_MANIFEST'?{getDataRange:()=>({getValues:()=>manifestRows})}:null};
const fn=factory(()=>true,()=>({getSheetByName:()=>auditSheet}),{AUDIT_LOG:'AUDIT_LOG'},{openById:()=>{openCalls++;return snapshot;}},{TZ:'Asia/Jakarta'},{formatDate:value=>value.toISOString(),DigestAlgorithm:{SHA_256:'SHA_256'},Charset:{UTF_8:'UTF-8'},computeDigest:(algorithm,value)=>Array.from(crypto.createHash('sha256').update(String(value)).digest()).map(byte=>byte>127?byte-256:byte)},value=>value);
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
manifestRows=[['key','value'],['status','COMPLETE'],['tampered','yes']];
result=fn('PASSPORT_SERVICE_MONTHLY','snapshot-001');
assert.equal(result.valid,false,'manifest drift invalidates historical evidence');
assert.equal(result.checks.currentManifestUnchanged,false);
manifestRows=[['key','value'],['status','COMPLETE']];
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

const sourceValues=[['periode','kantor_imigrasi','biasa_24'],['2026-01','KANIM-UAT',2]];
const sourceCsv=sourceValues.map(row=>row.map(value=>String(value??'').replace(/"/g,'""')).join(',')).join('\\n');
const sourceChecksum=crypto.createHash('sha256').update(sourceCsv).digest('hex');
const manifest=[['key','value'],['snapshot_id','snapshot-uat-001'],['backup_spreadsheet_id','snapshot-uat-001'],['created_at','2026-12-28T00:00:00+07:00'],['dataset_key','PASSPORT_SERVICE_MONTHLY'],['schema_version','1'],['schema_signature','schema-uat-v1'],['source_spreadsheet_id','source-uat-001'],['source_sheet','PASSPORT_SERVICE_MONTHLY'],['row_count','1'],['content_sha256',sourceChecksum],['status','COMPLETE']];
const manifestFingerprint=crypto.createHash('sha256').update(JSON.stringify(manifest)).digest('hex');
const validDetails={auditEventId:'event-uat-001',ok:true,issues:[],datasetKey:'PASSPORT_SERVICE_MONTHLY',snapshotSpreadsheetId:'snapshot-uat-001',sourceStableDuringVerification:true,manifestFingerprint,sourceChecksum,snapshotChecksum:sourceChecksum,manifestChecksum:sourceChecksum,sourceRowCount:1,snapshotRowCount:1,actor:'operator@example.test',verifiedAt:'2026-12-28T00:00:00+07:00'};
const validAuditRows=[header,['event-uat-001','2026-12-28T00:00:00+07:00','operator@example.test','BACKUP_SNAPSHOT_VERIFY','PASSPORT_SERVICE_MONTHLY','snapshot-uat-001',1,'SUCCESS',JSON.stringify(validDetails)]];
const validAuditSheet={getLastRow:()=>validAuditRows.length,getDataRange:()=>({getValues:()=>validAuditRows})};
const dataSheet={getDataRange:()=>({getValues:()=>sourceValues})};
const manifestSheet={getDataRange:()=>({getValues:()=>manifest})};
const snapshotBook={getSheetByName:name=>name==='SNAPSHOT_MANIFEST'?manifestSheet:name==='PASSPORT_SERVICE_MONTHLY'?dataSheet:null};
const sourceBook={getId:()=> 'source-uat-001',getSheetByName:name=>name==='PASSPORT_SERVICE_MONTHLY'?dataSheet:name==='AUDIT_LOG'?validAuditSheet:null};
const sourceContract={sheet:dataSheet,sheetName:'PASSPORT_SERVICE_MONTHLY',registryRow:['PASSPORT_SERVICE_MONTHLY','PASSPORT_SERVICE_MONTHLY','schema-uat-v1','ACTIVE'],registryIndex:{schema_signature:2}};
const validFactory=new Function('requirePermission_','getDb_','SHEETS','SpreadsheetApp','APP','Utilities','sha256Hex_','backupConfig_','DriveApp','getActiveDatasetContract_',backup+'\nreturn getLatestSnapshotVerificationEvidenceV1_;');
const validReader=validFactory(
  ()=>true,()=>sourceBook,{AUDIT_LOG:'AUDIT_LOG',DATASET_REGISTRY:'DATASET_REGISTRY'},
  {openById:id=>{assert.equal(id,'snapshot-uat-001');return snapshotBook;}},
  {TZ:'Asia/Jakarta'},
  {formatDate:value=>value.toISOString(),DigestAlgorithm:{SHA_256:'SHA_256'},Charset:{UTF_8:'UTF-8'},computeDigest:(algorithm,value)=>Array.from(crypto.createHash('sha256').update(String(value)).digest()).map(byte=>byte>127?byte-256:byte)},
  value=>crypto.createHash('sha256').update(String(value)).digest('hex'),
  ()=>({folderId:'folder-uat-001'}),
  {getFileById:id=>({getParents:()=>({hasNext:()=>true,next:()=>({getId:()=> 'folder-uat-001'})})})},
  ()=>sourceContract
);
const liveResult=validReader('PASSPORT_SERVICE_MONTHLY','snapshot-uat-001');
assert.equal(liveResult.integrityVerified,true,'fully revalidated synthetic source, snapshot, manifest, schema, audit, and folder evidence passes: '+JSON.stringify(liveResult));
assert.equal(liveResult.checks.live_sourceChecksumMatches,true);
assert.equal(liveResult.checks.live_snapshotChecksumMatches,true);
assert.equal(liveResult.checks.live_manifestChecksumMatches,true);
assert.equal(liveResult.checks.live_schemaSignatureMatches,true);
assert.equal(liveResult.checks.live_folderMembershipMatches,true);

console.log('Snapshot verification evidence reader contract: PASS');
