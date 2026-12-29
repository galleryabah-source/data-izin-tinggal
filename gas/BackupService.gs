function appendSnapshotVerificationAuditV1_(result){
  const eventId=Utilities.getUuid();
  result.auditEventId=eventId;
  appendAudit_('BACKUP_SNAPSHOT_VERIFY',result.datasetKey,result.snapshotSpreadsheetId,result.sourceRowCount,result.ok?'SUCCESS':'FAILED',JSON.stringify(result),eventId);
  return eventId;
}

function runSnapshotVerificationWithFailureAuditV1_(datasetKey,snapshotSpreadsheetId,work){
  try{return work();}
  catch(error){
    const message=String(error&&error.message||error||'SNAPSHOT_VERIFICATION_FAILED');
    let actor='system';
    try{const user=getCurrentUser_();actor=String(user&&user.email||'system');}catch(actorError){}
    const failure={
      ok:false,
      auditEventId:Utilities.getUuid(),
      verifiedAt:nowIso_(),
      actor,
      datasetKey:String(datasetKey||''),
      snapshotSpreadsheetId:String(snapshotSpreadsheetId||''),
      sourceRowCount:0,
      snapshotRowCount:0,
      sourceStableDuringVerification:false,
      issues:['VERIFICATION_EXCEPTION:'+message],
      verificationError:message
    };
    try{appendSnapshotVerificationAuditV1_(failure);}catch(auditError){}
    throw error;
  }
}

function getLatestSnapshotVerificationEvidenceV1_(datasetKey,snapshotSpreadsheetId){
  return withSnapshotVerificationLockV1_(()=>getLatestSnapshotVerificationEvidenceLockedV1_(datasetKey,snapshotSpreadsheetId));
}

function getLatestSnapshotVerificationEvidenceLockedV1_(datasetKey,snapshotSpreadsheetId){
  requirePermission_('audit.read');
  const key=String(datasetKey||'').trim(),snapshotId=String(snapshotSpreadsheetId||'').trim();
  if(!key||!snapshotId)return {available:false,valid:false,integrityVerified:false,status:'IDENTITY_REQUIRED'};
  const supportedKeys=['RESIDENCE_PERMIT_SERVICE_MONTHLY','PASSPORT_SERVICE_MONTHLY','PASSPORT_SERVICE_MONTHLY_2025'];
  if(supportedKeys.indexOf(key)<0)return {available:false,valid:false,integrityVerified:false,status:'UNSUPPORTED_DATASET'};
  const db=getDb_(),audit=db.getSheetByName(SHEETS.AUDIT_LOG);
  if(!audit||audit.getLastRow()<2)return {available:false,valid:false,integrityVerified:false,status:'NO_AUDIT_EVIDENCE'};
  const values=audit.getDataRange().getValues(),header=values[0]||[],i=Object.fromEntries(header.map((v,n)=>[String(v),n]));
  const required=['event_id','timestamp','actor','action','dataset_key','batch_id','status','details'];
  if(required.some(name=>i[name]===undefined))return {available:false,valid:false,integrityVerified:false,status:'AUDIT_SCHEMA_INVALID'};
  const matches=[];
  for(let n=1;n<values.length;n++){
    const row=values[n];
    if(String(row[i.action]||'')!=='BACKUP_SNAPSHOT_VERIFY'||String(row[i.dataset_key]||'')!==key||String(row[i.batch_id]||'')!==snapshotId)continue;
    matches.push({row,rowNumber:n+1});
  }
  if(!matches.length)return {available:false,valid:false,integrityVerified:false,status:'NO_AUDIT_EVIDENCE'};
  // AUDIT_LOG is append-only. The last matching physical row is the authoritative
  // latest attempt; never fall back to an older success when the latest attempt failed.
  // Event IDs must remain globally unique, including across superseded attempts.
  const selected=matches[matches.length-1],row=selected.row,eventId=String(row[i.event_id]||'');
  const duplicateEventId=!eventId||values.slice(1).filter(r=>String(r[i.event_id]||'')===eventId).length!==1;
  let details;
  try{details=JSON.parse(String(row[i.details]||''));}catch(error){return {available:true,valid:false,integrityVerified:false,status:'AUDIT_DETAILS_INVALID',eventId};}
  if(!details||typeof details!=='object'||Array.isArray(details))return {available:true,valid:false,integrityVerified:false,status:'AUDIT_DETAILS_INVALID',eventId};
  const checks={
    eventIdMatches:Boolean(eventId)&&details.auditEventId===eventId&&!duplicateEventId,
    identityMatches:details.datasetKey===key&&details.snapshotSpreadsheetId===snapshotId,
    success:String(row[i.status]||'').toUpperCase()==='SUCCESS'&&details.ok===true,
    issuesClear:Array.isArray(details.issues)&&details.issues.length===0,
    sourceStable:details.sourceStableDuringVerification===true,
    fingerprintsPresent:Boolean(details.manifestFingerprint&&details.sourceChecksum&&details.snapshotChecksum&&details.manifestChecksum),
    actorMatches:Boolean(String(row[i.actor]||'').trim()&&String(row[i.actor]||'')===String(details.actor||'')),
    verifiedAtPresent:Boolean(details.verifiedAt)
  };
  let currentManifestFingerprint='',manifestStatus='',manifestStatusCount=0,manifestReadable=false,currentManifestSchemaSignature='',currentManifestContentChecksum='',currentManifestMap={},manifestKeyCounts={},duplicateManifestKeys=false;
  try{
    const snapshot=identityGatewayOpenBusinessSpreadsheetByIdV1_(snapshotId),manifest=snapshot.getSheetByName('SNAPSHOT_MANIFEST');
    if(manifest){
      const manifestValues=manifest.getDataRange().getValues();
      currentManifestFingerprint=getSnapshotManifestFingerprintV1_(manifestValues);
      manifestValues.slice(1).forEach(r=>{const manifestKey=String(r[0]||'').trim();if(!manifestKey)return;manifestKeyCounts[manifestKey]=(manifestKeyCounts[manifestKey]||0)+1;if(manifestKeyCounts[manifestKey]>1)duplicateManifestKeys=true;currentManifestMap[manifestKey]=String(r[1]??'');if(manifestKey==='status'){manifestStatusCount++;manifestStatus=String(r[1]||'');}if(manifestKey==='schema_signature')currentManifestSchemaSignature=String(r[1]||'');if(manifestKey==='content_sha256')currentManifestContentChecksum=String(r[1]||'');});
      manifestReadable=true;
    }
  }catch(error){}
  checks.currentManifestReadable=manifestReadable;
  checks.currentManifestUnchanged=Boolean(manifestReadable&&currentManifestFingerprint===details.manifestFingerprint);
  checks.manifestComplete=manifestStatusCount===1&&manifestStatus==='COMPLETE';
  checks.manifestKeysUnique=manifestReadable&&!duplicateManifestKeys;
  let live={sourceReadable:false,snapshotDataReadable:false,sourceChecksumMatches:false,snapshotChecksumMatches:false,manifestChecksumMatches:false,sourceRowCountMatches:false,snapshotRowCountMatches:false,headerMatches:false,schemaSignatureMatches:false,folderMembershipMatches:false};
  try{
    const cfg=backupConfig_(),source=getDb_();
    let sourceSheet=null,snapshotSheetName=key,schemaSignature='',schemaVersion='1';
    if(key==='RESIDENCE_PERMIT_SERVICE_MONTHLY'){
      const registry=source.getSheetByName(SHEETS.DATASET_REGISTRY),rv=registry.getDataRange().getValues(),rh=rv[0]||[],ri=Object.fromEntries(rh.map((v,n)=>[String(v),n]));
      const reg=rv.slice(1).find(r=>String(r[ri.dataset_key]||'')===key&&String(r[ri.status]||'').toUpperCase()==='ACTIVE');
      if(reg){snapshotSheetName=key;const name=String(reg[ri.sheet_name]||APP.SHEET_PREFIX+key);sourceSheet=source.getSheetByName(name);schemaSignature=String(reg[ri.schema_signature]||'');}
    }else if(key==='PASSPORT_SERVICE_MONTHLY'||key==='PASSPORT_SERVICE_MONTHLY_2025'){
      const contract=getActiveDatasetContract_(key);sourceSheet=contract.sheet;schemaSignature=String(contract.registryRow[contract.registryIndex.schema_signature]||'');schemaVersion=String(contract.contract.version);
    }
    const snap=identityGatewayOpenBusinessSpreadsheetByIdV1_(snapshotId),snapData=snap.getSheetByName(snapshotSheetName);
    if(sourceSheet){
      const sourceValues=sourceSheet.getDataRange().getValues(),normalizedSource=sourceValues.map(row=>row.map(v=>v instanceof Date?Utilities.formatDate(v,APP.TZ,"yyyy-MM-dd'T'HH:mm:ssXXX"):v));
      const sep=key==='PASSPORT_SERVICE_MONTHLY_2025'?'\\n':'\n';
      const sourceCsv=normalizedSource.map(row=>row.map(csvEscapeBackup_).join(',')).join(sep),sourceChecksum=sha256Hex_(sourceCsv),sourceRowCount=Math.max(0,sourceValues.length-1);
      live.sourceReadable=true;live.sourceChecksumMatches=sourceChecksum===details.sourceChecksum;live.manifestChecksumMatches=currentManifestContentChecksum===details.manifestChecksum&&currentManifestContentChecksum===sourceChecksum;live.sourceRowCountMatches=sourceRowCount===Number(details.sourceRowCount);
      live.manifestSnapshotIdMatches=isValidSnapshotLogicalIdV1_(currentManifestMap.snapshot_id);
      live.manifestBackupIdMatches=currentManifestMap.backup_spreadsheet_id===snapshotId;
      live.manifestDatasetMatches=currentManifestMap.dataset_key===key;
      live.manifestSourceSpreadsheetMatches=currentManifestMap.source_spreadsheet_id===source.getId();
      live.manifestSourceSheetMatches=currentManifestMap.source_sheet===sourceSheet.getName();
      live.manifestRowCountMatches=Number(currentManifestMap.row_count)===sourceRowCount;
      live.manifestSchemaVersionMatches=currentManifestMap.schema_version===schemaVersion;
      if(snapData){
        const snapshotValues=snapData.getDataRange().getValues(),normalizedSnapshot=snapshotValues.map(row=>row.map(v=>v instanceof Date?Utilities.formatDate(v,APP.TZ,"yyyy-MM-dd'T'HH:mm:ssXXX"):v));
        const snapshotCsv=normalizedSnapshot.map(row=>row.map(csvEscapeBackup_).join(',')).join(sep),snapshotChecksum=sha256Hex_(snapshotCsv),snapshotRowCount=Math.max(0,snapshotValues.length-1);
        live.snapshotDataReadable=true;live.snapshotChecksumMatches=snapshotChecksum===details.snapshotChecksum;live.snapshotRowCountMatches=snapshotRowCount===Number(details.snapshotRowCount);
        live.snapshotMatchesSourceChecksum=snapshotChecksum===sourceChecksum;
        live.snapshotMatchesSourceRowCount=snapshotRowCount===sourceRowCount;
        live.headerMatches=JSON.stringify(snapshotValues[0]||[])===JSON.stringify(sourceValues[0]||[]);
      }
      const sourceAfterRead=getSnapshotSourceFingerprintV1_(sourceSheet,sep);
      live.sourceStableDuringRead=sourceAfterRead.checksum===sourceChecksum&&sourceAfterRead.rowCount===sourceRowCount;
      live.schemaSignatureMatches=Boolean(schemaSignature&&schemaSignature===currentManifestSchemaSignature);
      live.folderMembershipMatches=Boolean(cfg.folderId&&assertSnapshotInConfiguredFolderV1_(snapshotId,cfg.folderId));
    }
  }catch(error){live.error=String(error&&error.message||error);}
  Object.keys(live).forEach(name=>{if(name!=='error')checks['live_'+name]=live[name];});
  const valid=Object.keys(checks).every(name=>checks[name]===true);
  return {
    available:true,valid,integrityVerified:valid,status:valid?'INTEGRITY_REVALIDATED_LIVE':'EVIDENCE_INVALID_OR_STALE',
    eventId,timestamp:String(row[i.timestamp]||''),actor:String(row[i.actor]||''),datasetKey:key,
    snapshotSpreadsheetId:snapshotId,manifestFingerprint:details.manifestFingerprint,matchingEventCount:matches.length,supersededEventCount:Math.max(0,matches.length-1),
    currentManifestFingerprint,checks,verifiedAt:String(details.verifiedAt||''),
    verificationBasis:'AUDIT_CORRELATION_PLUS_LIVE_SOURCE_SNAPSHOT_MANIFEST_SCHEMA_AND_FOLDER_REVALIDATION'
  };
}

function getSnapshotManifestFingerprintV1_(manifestValues){
  const rows=(manifestValues||[]).map(row=>(row||[]).map(value=>value instanceof Date?Utilities.formatDate(value,APP.TZ,"yyyy-MM-dd'T'HH:mm:ssXXX"):String(value===null||value===undefined?'':value)));
  return sha256Hex_(JSON.stringify(rows));
}
function setSnapshotManifestStatusV1_(manifest,status){
  const values=manifest.getDataRange().getValues(),matches=[];
  for(let i=1;i<values.length;i++)if(String(values[i][0]||'').trim()==='status')matches.push(i+1);
  if(matches.length!==1)throw new Error('SNAPSHOT_MANIFEST_STATUS_ROW_INVALID');
  manifest.getRange(matches[0],2).setValue(status);
  SpreadsheetApp.flush();
}
function trashSnapshotArtifactByUniqueNameV1_(filename,folderId){
  const name=String(filename||'').trim(),folder=String(folderId||'').trim();
  if(!name||!folder)return false;
  try{
    const escaped=name.replace(/\\/g,'\\\\').replace(/'/g,"\\'");
    const escapedFolder=folder.replace(/'/g,"\\'");
    const files=DriveApp.searchFiles("'"+escapedFolder+"' in parents and title = '"+escaped+"' and trashed = false");
    if(!files.hasNext())return false;
    const file=files.next();
    if(files.hasNext())return false;
    file.setTrashed(true);
    SpreadsheetApp.flush();
    return true;
  }catch(cleanupError){return false;}
}
function trashSnapshotArtifactV1_(backupId){
  try{DriveApp.getFileById(backupId).setTrashed(true);SpreadsheetApp.flush();return true;}
  catch(cleanupError){return false;}
}
function invalidateSnapshotArtifactV1_(p,status,action,details){
  const x=p||{},backupId=String(x.backupId||'').trim(),filename=String(x.filename||(details&&details.filename)||'').trim(),folderId=String(x.folderId||(details&&details.folderId)||'').trim();
  let manifestMarked=!x.manifest,auditRecorded=false,cleanupSucceeded=false;
  if(x.manifest){try{setSnapshotManifestStatusV1_(x.manifest,status);manifestMarked=true;}catch(markerError){}}
  try{appendAudit_(action,x.datasetKey,backupId,x.rowCount,'FAILED',JSON.stringify(Object.assign({},details||{},{snapshotId:String(x.snapshotId||''),backupSpreadsheetId:backupId,filename})));auditRecorded=true;}catch(auditError){}
  if(backupId)cleanupSucceeded=trashSnapshotArtifactV1_(backupId);
  if(!cleanupSucceeded)cleanupSucceeded=trashSnapshotArtifactByUniqueNameV1_(filename,folderId);
  return {manifestMarked,auditRecorded,cleanupSucceeded,complete:manifestMarked&&auditRecorded&&cleanupSucceeded};
}
function snapshotRollbackCompletedV1_(result){
  return Boolean(result&&result.complete===true);
}
function finalizeSnapshotCreationV1_(p){
  const x=p||{},backupId=String(x.backupId||'').trim();
  if(!backupId||!x.manifest)throw new Error('SNAPSHOT_FINALIZATION_INPUT_INVALID');
  try{
    appendAudit_('BACKUP_SNAPSHOT_CREATE',x.datasetKey,backupId,x.rowCount,'PENDING_FINALIZATION',JSON.stringify(Object.assign({},x.details||{},{snapshotId:String(x.snapshotId||''),backupSpreadsheetId:backupId})));
  }catch(auditError){
    const rolledBack=invalidateSnapshotArtifactV1_(x,'AUDIT_FAILED_RECONCILIATION_REQUIRED','BACKUP_SNAPSHOT_FINALIZE',{reason:'CREATE_AUDIT_FAILED'});
    if(snapshotRollbackCompletedV1_(rolledBack))throw new Error('SNAPSHOT_AUDIT_FAILED_ROLLED_BACK');
    throw new Error('SNAPSHOT_AUDIT_FAILED_RECONCILIATION_REQUIRED:'+backupId);
  }
  try{
    setSnapshotManifestStatusV1_(x.manifest,'FINALIZING');
  }catch(finalizeError){
    const rolledBack=invalidateSnapshotArtifactV1_(x,'FINALIZATION_FAILED_RECONCILIATION_REQUIRED','BACKUP_SNAPSHOT_FINALIZE',{reason:'MANIFEST_FINALIZING_FAILED'});
    if(snapshotRollbackCompletedV1_(rolledBack))throw new Error('SNAPSHOT_FINALIZE_FAILED_ROLLED_BACK');
    throw new Error('SNAPSHOT_FINALIZE_FAILED_RECONCILIATION_REQUIRED:'+backupId);
  }
  try{
    appendAudit_('BACKUP_SNAPSHOT_FINALIZE',x.datasetKey,backupId,x.rowCount,'SUCCESS',JSON.stringify(Object.assign({},x.details||{},{snapshotId:String(x.snapshotId||''),backupSpreadsheetId:backupId})));
  }catch(finalAuditError){
    const rolledBack=invalidateSnapshotArtifactV1_(x,'FINAL_AUDIT_FAILED_RECONCILIATION_REQUIRED','BACKUP_SNAPSHOT_FINALIZE',{reason:'FINAL_AUDIT_FAILED'});
    if(snapshotRollbackCompletedV1_(rolledBack))throw new Error('SNAPSHOT_FINAL_AUDIT_FAILED_ROLLED_BACK');
    throw new Error('SNAPSHOT_FINAL_AUDIT_FAILED_RECONCILIATION_REQUIRED:'+backupId);
  }
  try{
    setSnapshotManifestStatusV1_(x.manifest,'COMPLETE');
  }catch(completeError){
    const rolledBack=invalidateSnapshotArtifactV1_(x,'FINALIZATION_FAILED_RECONCILIATION_REQUIRED','BACKUP_SNAPSHOT_FINALIZE',{reason:'MANIFEST_COMPLETE_FAILED'});
    if(snapshotRollbackCompletedV1_(rolledBack))throw new Error('SNAPSHOT_FINALIZE_FAILED_ROLLED_BACK');
    throw new Error('SNAPSHOT_FINALIZE_FAILED_RECONCILIATION_REQUIRED:'+backupId);
  }
}
function backupConfig_(){
  const props=PropertiesService.getScriptProperties();
  return {folderId:String(props.getProperty('BACKUP_FOLDER_ID')||'').trim()};
}
function normalizeDriveFolderId_(value){
  const raw=String(value||'').trim();
  if(!raw)throw new Error('BACKUP_FOLDER_ID wajib diisi.');
  const match=raw.match(/\/folders\/([A-Za-z0-9_-]+)/);
  const id=match?match[1]:raw;
  if(!/^[A-Za-z0-9_-]{10,}$/.test(id))throw new Error('BACKUP_FOLDER_ID tidak valid. Masukkan Folder ID atau URL folder Google Drive.');
  return id;
}
function setBackupFolder(folderId){
  requirePermission_('admin.config');
  const id=normalizeDriveFolderId_(folderId);
  const lock=LockService.getScriptLock();
  lock.waitLock(30000);
  try{
    // Reauthorize after waiting: permissions may have changed while this call queued.
    requirePermission_('admin.config');
    const folder=DriveApp.getFolderById(id);
    if(!folder)throw new Error('BACKUP_FOLDER_NOT_FOUND');
    PropertiesService.getScriptProperties().setProperty('BACKUP_FOLDER_ID',id);
    return {ok:true,folderId:id,name:folder.getName()};
  }finally{
    lock.releaseLock();
  }
}
function getBackupConfig(){
  requirePermission_('admin.config');
  const cfg=backupConfig_();
  return {configured:Boolean(cfg.folderId),folderId:cfg.folderId};
}
function csvEscapeBackup_(value){
  const s=String(value===null||value===undefined?'':value);
  return /[",\n\r]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;
}
function isValidSnapshotLogicalIdV1_(value){return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(value||'').trim());}
function sha256Hex_(text){
  const bytes=Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,String(text),Utilities.Charset.UTF_8);
  return bytes.map(b=>('0'+((b+256)%256).toString(16)).slice(-2)).join('');
}
function getSnapshotSourceFingerprintV1_(sheet,rowSeparator){
  const values=sheet.getDataRange().getValues();
  const normalized=values.map(row=>row.map(v=>v instanceof Date?Utilities.formatDate(v,APP.TZ,"yyyy-MM-dd'T'HH:mm:ssXXX"):v));
  const csv=normalized.map(r=>r.map(csvEscapeBackup_).join(',')).join(rowSeparator===undefined?'\n':String(rowSeparator));
  return {checksum:sha256Hex_(csv),rowCount:Math.max(0,values.length-1)};
}

function createResidencePermitSnapshot(){
  requirePermission_('admin.config');
  const lock=LockService.getScriptLock();
  lock.waitLock(30000);
  try{
    // Reauthorize after waiting before reading source or creating Drive artifacts.
    requirePermission_('admin.config');
    return createResidencePermitSnapshotLocked_();
  }finally{
    lock.releaseLock();
  }
}

function createResidencePermitSnapshotLocked_(){
  requirePermission_('admin.config');
  const cfg=backupConfig_();
  if(!cfg.folderId)throw new Error('BACKUP_FOLDER_NOT_CONFIGURED');
  const source=getDb_(),datasetKey='RESIDENCE_PERMIT_SERVICE_MONTHLY';
  const registry=source.getSheetByName(SHEETS.DATASET_REGISTRY);
  const rv=registry.getDataRange().getValues(),rh=rv[0]||[],ri=Object.fromEntries(rh.map((x,n)=>[x,n]));
  const reg=rv.slice(1).find(r=>String(r[ri.dataset_key]||'')===datasetKey&&String(r[ri.status]||'').toUpperCase()==='ACTIVE');
  if(!reg)throw new Error('DATASET_NOT_REGISTERED');
  const sheetName=String(reg[ri.sheet_name]||APP.SHEET_PREFIX+datasetKey),sourceSheet=source.getSheetByName(sheetName);
  if(!sourceSheet)throw new Error('DATASET_SHEET_NOT_FOUND: '+sheetName);
  const values=sourceSheet.getDataRange().getValues();
  const normalized=values.map(row=>row.map(v=>v instanceof Date?Utilities.formatDate(v,APP.TZ,"yyyy-MM-dd'T'HH:mm:ssXXX"):v));
  const csv=normalized.map(r=>r.map(csvEscapeBackup_).join(',')).join('\n');
  const checksum=sha256Hex_(csv),rowCount=Math.max(0,values.length-1),snapshotId=Utilities.getUuid(),timestamp=nowIso_();
  const filename='BACKUP_'+datasetKey+'_'+Utilities.formatDate(new Date(),APP.TZ,'yyyyMMdd_HHmmss')+'_'+snapshotId;
  let backup=null,backupId='',dataSheet=null,manifest=null,finalizationStarted=false;
  try{
  backup=SpreadsheetApp.create(filename);
  backupId=backup.getId();
  dataSheet=backup.getSheets()[0];
  dataSheet.setName(datasetKey);
  if(values.length&&values[0].length){dataSheet.getRange(1,1,values.length,values[0].length).setValues(normalized);dataSheet.setFrozenRows(1);}
  manifest=backup.insertSheet('SNAPSHOT_MANIFEST');
  manifest.getRange(1,1,1,2).setValues([['key','value']]);
  manifest.getRange(2,1,11,2).setValues([
    ['snapshot_id',snapshotId],['backup_spreadsheet_id',backupId],['created_at',timestamp],['dataset_key',datasetKey],['schema_version','1'],
    ['schema_signature',String(reg[ri.schema_signature]||'')],['source_spreadsheet_id',source.getId()],
    ['source_sheet',sheetName],['row_count',rowCount],['content_sha256',checksum],['status','AUDIT_PENDING']
  ]);
  manifest.setFrozenRows(1);
  const folder=DriveApp.getFolderById(cfg.folderId),file=DriveApp.getFileById(backupId);
  folder.addFile(file);
  try{DriveApp.getRootFolder().removeFile(file);}catch(e){}
  finalizationStarted=true;
  finalizeSnapshotCreationV1_({manifest,backupId,datasetKey,snapshotId,rowCount,details:{backupSpreadsheetId:backupId,filename,checksum,folderId:cfg.folderId}});
  return {ok:true,snapshotId,backupSpreadsheetId:backupId,filename,rowCount,checksum,folderId:cfg.folderId};
  }catch(error){
    const message=String(error&&error.message||error);
    // Once finalization starts, its own failure path owns rollback/reconciliation.
    if(finalizationStarted)throw error;
    const rolledBack=invalidateSnapshotArtifactV1_({manifest,backupId,filename,folderId:cfg.folderId,datasetKey,snapshotId,rowCount},'CREATION_FAILED_RECONCILIATION_REQUIRED','BACKUP_SNAPSHOT_CREATE',{reason:'PRE_FINALIZATION_FAILED',error:message});
    if(snapshotRollbackCompletedV1_(rolledBack))throw new Error('SNAPSHOT_CREATION_FAILED_ROLLED_BACK:'+(backupId||filename));
    throw new Error('SNAPSHOT_CREATION_FAILED_RECONCILIATION_REQUIRED:'+(backupId||filename));
  }
}

function assertSnapshotInConfiguredFolderV1_(snapshotId,folderId){
  let file;
  try{file=DriveApp.getFileById(snapshotId);}catch(error){throw new Error('SNAPSHOT_NOT_FOUND');}
  const parents=file.getParents();
  while(parents.hasNext()){
    if(parents.next().getId()===folderId)return true;
  }
  throw new Error('SNAPSHOT_OUTSIDE_CONFIGURED_FOLDER');
}

function withSnapshotVerificationLockV1_(work){
  requirePermission_('audit.read');
  const lock=LockService.getScriptLock();
  lock.waitLock(30000);
  try{
    // Reauthorize after waiting; verification must observe a serialized source/snapshot state.
    requirePermission_('audit.read');
    return work();
  }finally{
    lock.releaseLock();
  }
}

function verifyResidencePermitSnapshot(snapshotSpreadsheetId){
  const snapshotId=String(snapshotSpreadsheetId||'').trim();
  return withSnapshotVerificationLockV1_(()=>runSnapshotVerificationWithFailureAuditV1_('RESIDENCE_PERMIT_SERVICE_MONTHLY',snapshotId,()=>verifyResidencePermitSnapshotLocked_(snapshotId)));
}

function verifyResidencePermitSnapshotLocked_(snapshotSpreadsheetId){
  const user=requirePermission_('audit.read');
  const cfg=backupConfig_();
  if(!cfg.folderId)throw new Error('BACKUP_FOLDER_NOT_CONFIGURED');
  const snapshotId=String(snapshotSpreadsheetId||'').trim();
  if(!snapshotId)throw new Error('SNAPSHOT_SPREADSHEET_ID_REQUIRED');

  const source=getDb_(),datasetKey='RESIDENCE_PERMIT_SERVICE_MONTHLY';
  const registry=source.getSheetByName(SHEETS.DATASET_REGISTRY);
  const rv=registry.getDataRange().getValues(),rh=rv[0]||[],ri=Object.fromEntries(rh.map((x,n)=>[x,n]));
  const reg=rv.slice(1).find(r=>String(r[ri.dataset_key]||'')===datasetKey&&String(r[ri.status]||'').toUpperCase()==='ACTIVE');
  if(!reg)throw new Error('DATASET_NOT_REGISTERED');
  const sheetName=String(reg[ri.sheet_name]||APP.SHEET_PREFIX+datasetKey);
  const sourceSheet=source.getSheetByName(sheetName);
  if(!sourceSheet)throw new Error('DATASET_SHEET_NOT_FOUND: '+sheetName);

  const sourceValues=sourceSheet.getDataRange().getValues();
  const normalizedSource=sourceValues.map(row=>row.map(v=>v instanceof Date?Utilities.formatDate(v,APP.TZ,"yyyy-MM-dd'T'HH:mm:ssXXX"):v));
  const sourceCsv=normalizedSource.map(r=>r.map(csvEscapeBackup_).join(',')).join('\n');
  const sourceChecksum=sha256Hex_(sourceCsv);
  const sourceRowCount=Math.max(0,sourceValues.length-1);
  const sourceHeader=normalizedSource[0]||[];

  // Enforce configured-folder membership before opening the supplied spreadsheet ID.
  const inConfiguredFolder=assertSnapshotInConfiguredFolderV1_(snapshotId,cfg.folderId);
  let snapshot;
  try{snapshot=identityGatewayOpenBusinessSpreadsheetByIdV1_(snapshotId);}catch(e){throw new Error('SNAPSHOT_NOT_FOUND: '+snapshotId);}
  const dataSheet=snapshot.getSheetByName(datasetKey);
  const manifest=snapshot.getSheetByName('SNAPSHOT_MANIFEST');
  if(!dataSheet)throw new Error('SNAPSHOT_DATASET_SHEET_NOT_FOUND');
  if(!manifest)throw new Error('SNAPSHOT_MANIFEST_NOT_FOUND');

  const manifestValues=manifest.getDataRange().getValues();
  const manifestMap={},manifestKeys=new Set();let duplicateManifestKeys=false;
  manifestValues.slice(1).forEach(r=>{const key=String(r[0]||'');if(!key)return;if(manifestKeys.has(key))duplicateManifestKeys=true;manifestKeys.add(key);manifestMap[key]=String(r[1]??'');});
  const snapshotValues=dataSheet.getDataRange().getValues();
  const normalizedSnapshot=snapshotValues.map(row=>row.map(v=>v instanceof Date?Utilities.formatDate(v,APP.TZ,"yyyy-MM-dd'T'HH:mm:ssXXX"):v));
  const snapshotCsv=normalizedSnapshot.map(r=>r.map(csvEscapeBackup_).join(',')).join('\n');
  const snapshotChecksum=sha256Hex_(snapshotCsv);
  const snapshotRowCount=Math.max(0,snapshotValues.length-1);
  const issues=[];
  if(duplicateManifestKeys)issues.push('Manifest memiliki key duplikat.');
  if(!isValidSnapshotLogicalIdV1_(manifestMap.snapshot_id))issues.push('Manifest snapshot_id tidak valid.');
  if(manifestMap.backup_spreadsheet_id!==snapshotId)issues.push('Manifest backup_spreadsheet_id tidak cocok dengan file yang diminta.');
  if(manifestMap.status!=='COMPLETE')issues.push('Snapshot manifest status bukan COMPLETE.');
  if(manifestMap.dataset_key!==datasetKey)issues.push('Manifest dataset_key berbeda.');
  if(manifestMap.schema_version!=='1')issues.push('Manifest schema_version bukan 1.');
  if(manifestMap.source_spreadsheet_id!==source.getId())issues.push('Manifest source_spreadsheet_id berbeda.');
  if(manifestMap.source_sheet!==sheetName)issues.push('Manifest source_sheet berbeda.');
  if(manifestMap.schema_signature!==String(reg[ri.schema_signature]||''))issues.push('Manifest schema_signature berbeda.');
  if(Number(manifestMap.row_count)!==sourceRowCount)issues.push('Manifest row_count berbeda dari source.');
  if(manifestMap.content_sha256!==sourceChecksum)issues.push('Manifest checksum berbeda dari source.');
  if(!inConfiguredFolder)issues.push('Snapshot berada di luar BACKUP_FOLDER_ID.');
  if(JSON.stringify(snapshotValues[0]||[])!==JSON.stringify(sourceValues[0]||[]))issues.push('Snapshot header berbeda dari source.');
  if(snapshotRowCount!==sourceRowCount)issues.push('Snapshot row count berbeda dari source.');
  if(snapshotChecksum!==sourceChecksum)issues.push('Snapshot content checksum berbeda dari source.');
  if(snapshotValues.length!==normalizedSource.length)issues.push('Snapshot physical row count berbeda dari source.');
  const width=Math.max(sourceHeader.length,normalizedSnapshot[0]?normalizedSnapshot[0].length:0);
  if(width!==sourceHeader.length)issues.push('Snapshot column count berbeda dari source.');
  if(issues.length===0){
    for(let r=0;r<normalizedSource.length;r++){
      const a=normalizedSource[r]||[],z=normalizedSnapshot[r]||[];
      for(let c=0;c<sourceHeader.length;c++){
        if(String(a[c]??'')!==String(z[c]??'')){issues.push('Snapshot cell mismatch pada row '+(r+1)+', column '+(c+1)+'.');r=normalizedSource.length;break;}
      }
    }
  }
  const sourceAfterVerification=getSnapshotSourceFingerprintV1_(sourceSheet,'\n');
  const sourceStableDuringVerification=sourceAfterVerification.checksum===sourceChecksum&&sourceAfterVerification.rowCount===sourceRowCount;
  if(!sourceStableDuringVerification)issues.push('Source berubah selama proses verifikasi snapshot.');
  const manifestFingerprint=getSnapshotManifestFingerprintV1_(manifestValues);
  const result={
    ok:issues.length===0,
    manifestFingerprint,
    sourceStableDuringVerification,
    verifiedAt:nowIso_(),
    actor:user.email,
    datasetKey,
    snapshotSpreadsheetId:snapshotId,
    snapshotName:snapshot.getName(),
    sourceSheet:sheetName,
    inConfiguredFolder,
    sourceRowCount,
    snapshotRowCount,
    manifestRowCount:Number(manifestMap.row_count||0),
    sourceChecksum,
    snapshotChecksum,
    manifestChecksum:String(manifestMap.content_sha256||''),
    schemaSignature:String(reg[ri.schema_signature]||''),
    manifestSchemaSignature:String(manifestMap.schema_signature||''),
    issues
  };
  appendSnapshotVerificationAuditV1_(result);
  Logger.log(JSON.stringify(result));
  return result;
}
