function getBackupRecoveryCenterV1(){
  const user=requirePermission_('audit.read');
  const health=getDatasetHealthCenterV1();
  const datasets=(health.datasets||[]).map(d=>{
    const evidence=d.snapshot&&d.snapshot.spreadsheetId
      ?getLatestSnapshotVerificationEvidenceV1_(d.datasetKey,d.snapshot.spreadsheetId)
      :{available:false,valid:false,integrityVerified:false,status:'NO_SNAPSHOT'};
    const integrityVerified=evidence.integrityVerified===true;
    const unresolvedHealthIssues=(d.issues||[]).filter(issue=>issue!=='snapshot_integrity_not_verified');
    const datasetReady=unresolvedHealthIssues.length===0&&Boolean(d.snapshot&&d.snapshot.configured&&d.snapshot.fresh&&d.snapshot.manifestStatus==='COMPLETE')&&integrityVerified;
    return {
      datasetKey:d.datasetKey,
      rowCount:d.rowCount,
      periodRange:d.periodRange,
      readiness:{ok:datasetReady,issues:unresolvedHealthIssues},
      snapshot:{
        configured:Boolean(d.snapshot&&d.snapshot.configured),
        fresh:Boolean(d.snapshot&&d.snapshot.fresh),
        name:d.snapshot&&d.snapshot.name||'',
        spreadsheetId:d.snapshot&&d.snapshot.spreadsheetId||'',
        rowCount:Number(d.snapshot&&d.snapshot.rowCount||0),
        manifestStatus:d.snapshot&&d.snapshot.manifestStatus||'',
        freshnessBasis:d.snapshot&&d.snapshot.freshnessBasis||'UNKNOWN',
        integrityVerified,
        integrityStatus:integrityVerified?'LIVE_REVALIDATION_PASSED':evidence.status||'NOT_VERIFIED',
        verificationEvidence:evidence,
        lastUpdated:d.snapshot&&d.snapshot.lastUpdated||''
      }
    };
  });
  return {
    ok:datasets.length>0&&datasets.every(d=>d.readiness.ok===true),
    verifiedAt:nowIso_(),
    actor:user.email,
    restoreEnabled:false,
    restorePolicy:'RESTORE_DISABLED_P0_3_READ_ONLY',
    backupFolderConfigured:datasets.some(d=>d.snapshot.configured),
    datasets
  };
}

function getBackupSnapshotReconciliationPreviewV1(){
  const user=requirePermission_('audit.read'),cfg=backupConfig_();
  if(!cfg.folderId)return {ok:false,readOnly:true,actor:user.email,items:[],truncated:false,status:'BACKUP_FOLDER_NOT_CONFIGURED'};
  const folder=DriveApp.getFolderById(cfg.folderId),files=folder.getFiles(),items=[];
  const auditIndex=buildBackupSnapshotAuditCorrelationIndexV1_();
  const definitions=[
    {datasetKey:'RESIDENCE_PERMIT_SERVICE_MONTHLY',prefix:'BACKUP_RESIDENCE_PERMIT_SERVICE_MONTHLY_'},
    {datasetKey:'PASSPORT_SERVICE_MONTHLY_2025',prefix:'BACKUP_PASSPORT_SERVICE_MONTHLY_2025_'},
    {datasetKey:'PASSPORT_SERVICE_MONTHLY',prefix:'BACKUP_PASSPORT_SERVICE_MONTHLY_'}
  ];
  let scanned=0,truncated=false;
  while(files.hasNext()){
    const file=files.next(),name=String(file.getName()||'');
    const definition=definitions.find(x=>name.indexOf(x.prefix)===0);
    if(!definition)continue;
    if(definition.datasetKey==='PASSPORT_SERVICE_MONTHLY'&&name.indexOf('BACKUP_PASSPORT_SERVICE_MONTHLY_2025_')===0)continue;
    scanned++;
    if(items.length>=200){truncated=true;continue;}
    const item={datasetKey:definition.datasetKey,spreadsheetId:String(file.getId()),name,createdAt:file.getDateCreated().toISOString(),manifestStatus:'UNREADABLE',classification:'REVIEW_REQUIRED',reason:'MANIFEST_NOT_INSPECTED'};
    const audit=auditIndex.available?auditIndex.bySnapshot[item.spreadsheetId+'|'+definition.datasetKey]:null;
    item.auditCorrelation=audit?{available:true,eventCount:audit.eventCount,createStatus:audit.createStatus||'NOT_FOUND',finalizeStatus:audit.finalizeStatus||'NOT_FOUND',verifyStatus:audit.verifyStatus||'NOT_FOUND',latestEventAt:audit.latestEventAt||''}:{available:auditIndex.available,eventCount:0,status:auditIndex.available?'NO_MATCHING_AUDIT_EVENTS':'AUDIT_LOG_UNAVAILABLE'};
    try{
      const snapshot=SpreadsheetApp.openById(item.spreadsheetId),manifest=snapshot.getSheetByName('SNAPSHOT_MANIFEST');
      if(!manifest){item.classification='REVIEW_REQUIRED';item.reason='MANIFEST_MISSING';}
      else{
        const values=manifest.getDataRange().getValues(),map={},duplicates=[];
        values.slice(1).forEach(row=>{const key=String(row[0]||'').trim();if(!key)return;if(Object.prototype.hasOwnProperty.call(map,key))duplicates.push(key);map[key]=String(row[1]??'');});
        item.manifestStatus=map.status||'MISSING';
        if(duplicates.length){item.reason='DUPLICATE_MANIFEST_KEYS';item.duplicateKeys=duplicates;}
        else if(map.dataset_key!==definition.datasetKey){item.reason='DATASET_IDENTITY_MISMATCH';}
        else if(map.backup_spreadsheet_id!==item.spreadsheetId){item.reason='SPREADSHEET_IDENTITY_MISMATCH';}
        else if(item.manifestStatus!=='COMPLETE'){item.reason='INCOMPLETE_MANIFEST_STATUS';}
        else{item.reason='COMPLETE_MANIFEST_REQUIRES_LIVE_EVIDENCE';}
      }
    }catch(error){item.reason='SNAPSHOT_INSPECTION_FAILED';item.error=String(error&&error.message||error);}
    items.push(item);
  }
  return {ok:true,readOnly:true,restoreEnabled:false,actor:user.email,verifiedAt:nowIso_(),scanned,returned:items.length,truncated,auditCorrelationSummary:{available:auditIndex.available,invalidEventCount:auditIndex.invalidEventCount||0,duplicateEventCount:auditIndex.duplicateEventCount||0},items,policy:'PREVIEW_ONLY_NO_DELETE_NO_REPAIR'};
}


function buildBackupSnapshotAuditCorrelationIndexV1_(){
  const result={available:false,bySnapshot:{},invalidEventCount:0,duplicateEventCount:0};
  try{
    const sheet=getDb_().getSheetByName(SHEETS.AUDIT_LOG);
    if(!sheet||sheet.getLastRow()<2)return result;
    const values=sheet.getDataRange().getValues(),header=values[0]||[],index=Object.fromEntries(header.map((v,n)=>[String(v),n]));
    const required=['event_id','timestamp','action','dataset_key','batch_id','status'];
    if(required.some(key=>index[key]===undefined))return result;
    const eventCounts={};
    values.slice(1).forEach(row=>{const id=String(row[index.event_id]||'').trim();if(id)eventCounts[id]=(eventCounts[id]||0)+1;});
    result.available=true;
    for(let n=1;n<values.length;n++){
      const row=values[n],action=String(row[index.action]||''),datasetKey=String(row[index.dataset_key]||'').trim(),snapshotId=String(row[index.batch_id]||'').trim();
      if(['BACKUP_SNAPSHOT_CREATE','BACKUP_SNAPSHOT_FINALIZE','BACKUP_SNAPSHOT_VERIFY'].indexOf(action)<0)continue;
      if(!datasetKey||!snapshotId)continue;
      const eventId=String(row[index.event_id]||'').trim();
      if(!eventId){result.invalidEventCount++;continue;}
      if(eventCounts[eventId]!==1){result.duplicateEventCount++;continue;}
      const key=snapshotId+'|'+datasetKey,entry=result.bySnapshot[key]||(result.bySnapshot[key]={eventCount:0,latestEventRow:0});
      entry.eventCount++;
      const status=String(row[index.status]||'').trim().toUpperCase();
      // Audit is append-only: last physical matching row is the latest attempt.
      if(action==='BACKUP_SNAPSHOT_CREATE')entry.createStatus=status||'EMPTY_STATUS';
      if(action==='BACKUP_SNAPSHOT_FINALIZE')entry.finalizeStatus=status||'EMPTY_STATUS';
      if(action==='BACKUP_SNAPSHOT_VERIFY')entry.verifyStatus=status||'EMPTY_STATUS';
      entry.latestEventRow=n+1;
      const timestamp=row[index.timestamp] instanceof Date?row[index.timestamp].toISOString():String(row[index.timestamp]||'');
      entry.latestEventAt=timestamp;
    }
  }catch(error){result.available=false;result.error=String(error&&error.message||error);}
  return result;
}
function verifyBackupRecoverySnapshotV1(datasetKey,snapshotSpreadsheetId){
  requirePermission_('audit.read');
  const key=String(datasetKey||'').trim();
  const id=String(snapshotSpreadsheetId||'').trim();
  if(key==='RESIDENCE_PERMIT_SERVICE_MONTHLY')return verifyResidencePermitSnapshot(id);
  if(key==='PASSPORT_SERVICE_MONTHLY')return verifyPassportServiceSnapshot(id);
  if(key==='PASSPORT_SERVICE_MONTHLY_2025')return verifyPassportServiceMonthly2025Snapshot(id);
  throw new Error('UNSUPPORTED_BACKUP_DATASET: '+key);
}
