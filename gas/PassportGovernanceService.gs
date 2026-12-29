function getActiveDatasetContract_(datasetKey){
  const contract=DATASET_CONTRACTS[datasetKey];
  if(!contract)throw new Error('DATASET_CONTRACT_NOT_FOUND: '+datasetKey);
  const ss=getDb_(),registry=ss.getSheetByName(SHEETS.DATASET_REGISTRY);
  const values=registry.getDataRange().getValues(),header=values[0]||[];
  const i=Object.fromEntries(header.map((x,n)=>[x,n]));
  const row=values.slice(1).find(r=>String(r[i.dataset_key]||'')===datasetKey&&String(r[i.status]||'').toUpperCase()==='ACTIVE');
  if(!row)throw new Error('DATASET_NOT_REGISTERED: '+datasetKey);
  const sheetName=String(row[i.sheet_name]||APP.SHEET_PREFIX+datasetKey);
  const sheet=ss.getSheetByName(sheetName);
  if(!sheet)throw new Error('DATASET_SHEET_NOT_FOUND: '+sheetName);
  return {contract,registryRow:row,registryIndex:i,sheetName,sheet};
}

function verifyPassportServiceMonthly(){
  return verifyDatasetIntegrityV1('PASSPORT_SERVICE_MONTHLY');
}

function verifyPassportServiceMonthly2026Ytd(){
  requirePermission_('audit.read');
  const datasetKey='PASSPORT_SERVICE_MONTHLY';
  const base=verifyDatasetIntegrityV1(datasetKey);
  const d=getActiveDatasetContract_(datasetKey);
  const values=d.sheet.getDataRange().getValues();
  const header=values[0]||[];
  const hi=Object.fromEntries(header.map((x,n)=>[x,n]));
  const rows=values.slice(1).filter(r=>r.some(v=>String(v)!==''));
  const periods=[...new Set(rows.map(r=>normalizePeriodCell_(r[hi.periode])).filter(Boolean))].sort();
  const offices=[...new Set(rows.map(r=>String(r[hi.kantor_imigrasi]||'').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'id'));
  const periods2026=periods.filter(p=>p.slice(0,4)==='2026');
  const latestPeriod=periods[periods.length-1]||'';
  const issues=(base.issues||[]).slice();
  if(periods2026.length!==9)issues.push('Periode 2026 harus tepat 9 bulan (Januari-September).');
  if(latestPeriod!=='2026-09')issues.push('Periode terakhir canonical Paspor 2026 bukan 2026-09.');
  if(offices.length!==10)issues.push('Jumlah kantor canonical Paspor 2026 harus 10.');
  const garut=offices.find(o=>o.toUpperCase().indexOf('GARUT')>=0);
  if(!garut)issues.push('Kantor Garut belum ditemukan pada canonical Paspor 2026.');
  const result={ok:issues.length===0,contract:'PASSPORT_2026_YTD_SEPTEMBER_GATE_V1',readOnly:true,verifiedAt:nowIso_(),datasetKey,latestPeriod,periods2026,periodCount2026:periods2026.length,officeCount:offices.length,offices,garutPresent:!!garut,rowCount:rows.length,integrity:base,issues};
  appendAudit_('PASSPORT_2026_YTD_VERIFY',datasetKey,'',rows.length,result.ok?'SUCCESS':'FAILED',JSON.stringify(result));
  return result;
}

function exportPassportServiceMonthly(filters){
  const user=requirePermission_('dataset.export');
  const d=getActiveDatasetContract_('PASSPORT_SERVICE_MONTHLY'),values=d.sheet.getDataRange().getValues();
  if(values.length<2)throw new Error('DATASET_EMPTY');
  const header=values[0],hi=Object.fromEntries(header.map((x,n)=>[x,n]));
  const requestedPeriod=String((filters&&filters.periode)||'').trim(),requestedOffice=String((filters&&filters.kantor_imigrasi)||'').trim();
  const periodOf_=r=>normalizePeriodCell_(r[hi.periode]),officeOf_=r=>String(r[hi.kantor_imigrasi]||'').trim();
  const rows=values.slice(1).filter(r=>r.some(v=>String(v)!=='')).filter(r=>(!requestedPeriod||periodOf_(r)===requestedPeriod)&&(!requestedOffice||officeOf_(r)===requestedOffice));
  const csv=[header.map(csvEscape_).join(',')];
  rows.forEach(r=>csv.push(r.map((v,i)=>i===hi.periode?periodOf_(r):v).map(csvEscape_).join(',')));
  const filename='passport_service_monthly'+(requestedPeriod||requestedOffice?'_filtered':'_all')+'_'+Utilities.formatDate(new Date(),APP.TZ,'yyyyMMdd_HHmmss')+'.csv';
  appendAudit_('DATASET_EXPORT','PASSPORT_SERVICE_MONTHLY','',rows.length,'SUCCESS',JSON.stringify({format:'csv',periode:requestedPeriod,kantor_imigrasi:requestedOffice,filename,actor:user.email}));
  return {ok:true,filename,rowCount:rows.length,content:csv.join('\n')};
}

function verifyPassportServiceExportV1(filters){
  const user=requirePermission_('audit.read');
  requirePermission_('dataset.export');
  const datasetKey='PASSPORT_SERVICE_MONTHLY',d=getActiveDatasetContract_(datasetKey),values=d.sheet.getDataRange().getValues();
  if(values.length<2)throw new Error('DATASET_EMPTY');
  const header=values[0],hi=Object.fromEntries(header.map((x,n)=>[x,n]));
  const requestedPeriod=String((filters&&filters.periode)||'').trim(),requestedOffice=String((filters&&filters.kantor_imigrasi)||'').trim();
  const periodOf_=r=>normalizePeriodCell_(r[hi.periode]),officeOf_=r=>String(r[hi.kantor_imigrasi]||'').trim();
  const expectedRows=values.slice(1).filter(r=>r.some(v=>String(v)!=='')).filter(r=>(!requestedPeriod||periodOf_(r)===requestedPeriod)&&(!requestedOffice||officeOf_(r)===requestedOffice));
  const exported=exportPassportServiceMonthly(filters),lines=String(exported.content||'').split('\n');
  const parseCsvLine_=line=>{const out=[],re=/("(?:[^"]|"")*"|[^,]*)(?:,|$)/g;let m;while((m=re.exec(line))!==null){let value=m[1]||'';if(value.charAt(0)==='"'&&value.charAt(value.length-1)==='"')value=value.slice(1,-1).replace(/""/g,'"');out.push(value);if(m.index+m[0].length>=line.length)break;}return out;};
  const exportedHeader=parseCsvLine_(lines[0]||''),exportedRows=lines.slice(1).filter(line=>line!=='').map(parseCsvLine_),issues=[];
  if(JSON.stringify(exportedHeader)!==JSON.stringify(header))issues.push('CSV header berbeda dari dataset header.');
  if(exportedRows.length!==expectedRows.length)issues.push('CSV row count '+exportedRows.length+' berbeda dari expected '+expectedRows.length+'.');
  if(Number(exported.rowCount)!==expectedRows.length)issues.push('Export response rowCount berbeda dari expected.');
  let valueMismatches=0,totalExpected=0,totalExported=0;const businessKeys={};
  expectedRows.forEach((row,rowIndex)=>{
    const csvRow=exportedRows[rowIndex];if(!csvRow)return;
    header.forEach((column,index)=>{
      let expected=row[index];
      if(index===hi.periode)expected=periodOf_(row);
      const expectedText=String(expected===null||expected===undefined?'':expected);
      if(csvRow[index]!==expectedText)valueMismatches++;
    });
    const key=periodOf_(row)+'|'+officeOf_(row).toUpperCase();businessKeys[key]=(businessKeys[key]||0)+1;
    totalExpected+=Number(row[hi.total]||0);totalExported+=Number(csvRow[hi.total]||0);
  });
  const duplicateExportKeys=Object.values(businessKeys).filter(n=>n>1).length;
  if(valueMismatches!==0)issues.push('CSV value mismatches: '+valueMismatches+'.');
  if(duplicateExportKeys!==0)issues.push('CSV duplicate business keys: '+duplicateExportKeys+'.');
  if(totalExported!==totalExpected)issues.push('CSV aggregate total '+totalExported+' berbeda dari expected '+totalExpected+'.');
  const result={ok:issues.length===0,verifiedAt:nowIso_(),actor:user.email,datasetKey,filters:{periode:requestedPeriod,kantor_imigrasi:requestedOffice},expectedRows:expectedRows.length,exportedRows:exportedRows.length,expectedTotal:totalExpected,exportedTotal:totalExported,valueMismatches,duplicateExportKeys,filename:exported.filename,issues};
  Logger.log(JSON.stringify(result));return result;
}

function findLatestPassportServiceSnapshot_(){
  const cfg=backupConfig_();if(!cfg.folderId)return '';
  const folder=DriveApp.getFolderById(cfg.folderId),files=folder.getFiles();let latest=null;
  while(files.hasNext()){const file=files.next(),name=file.getName();if(name.indexOf('BACKUP_PASSPORT_SERVICE_MONTHLY_')!==0)continue;if(!latest||file.getLastUpdated().getTime()>latest.getLastUpdated().getTime())latest=file;}
  return latest?latest.getId():'';
}

function createPassportServiceSnapshot(){
  requirePermission_('admin.config');
  const lock=LockService.getScriptLock();
  lock.waitLock(30000);
  try{
    // Reauthorize after waiting before reading source or creating Drive artifacts.
    requirePermission_('admin.config');
    return createPassportServiceSnapshotLocked_();
  }finally{
    lock.releaseLock();
  }
}

function createPassportServiceSnapshotLocked_(){
  requirePermission_('admin.config');
  const cfg=backupConfig_();if(!cfg.folderId)throw new Error('BACKUP_FOLDER_NOT_CONFIGURED');
  const datasetKey='PASSPORT_SERVICE_MONTHLY',d=getActiveDatasetContract_(datasetKey),source=getDb_(),values=d.sheet.getDataRange().getValues();
  const normalized=values.map(row=>row.map(v=>v instanceof Date?Utilities.formatDate(v,APP.TZ,"yyyy-MM-dd'T'HH:mm:ssXXX"):v));
  const csv=normalized.map(r=>r.map(csvEscapeBackup_).join(',')).join('\n'),checksum=sha256Hex_(csv),rowCount=Math.max(0,values.length-1),snapshotId=Utilities.getUuid(),timestamp=nowIso_();
  const filename='BACKUP_PASSPORT_SERVICE_MONTHLY_'+Utilities.formatDate(new Date(),APP.TZ,'yyyyMMdd_HHmmss')+'_'+snapshotId;
  let backup=null,backupId='',dataSheet=null,manifest=null,finalizationStarted=false;
  try{
  backup=SpreadsheetApp.create(filename);
  backupId=backup.getId();
  dataSheet=backup.getSheets()[0];
  dataSheet.setName('PASSPORT_SERVICE_MONTHLY');
  dataSheet.getRange(1,1,values.length,values[0].length).setValues(normalized);dataSheet.setFrozenRows(1);
  manifest=backup.insertSheet('SNAPSHOT_MANIFEST');manifest.getRange(1,1,1,2).setValues([['key','value']]);
  manifest.getRange(2,1,11,2).setValues([['snapshot_id',snapshotId],['backup_spreadsheet_id',backupId],['created_at',timestamp],['dataset_key','PASSPORT_SERVICE_MONTHLY'],['schema_version',String(d.contract.version)],['schema_signature',String(d.registryRow[d.registryIndex.schema_signature]||'')],['source_spreadsheet_id',source.getId()],['source_sheet',d.sheetName],['row_count',rowCount],['content_sha256',checksum],['status','AUDIT_PENDING']]);manifest.setFrozenRows(1);
  const folder=DriveApp.getFolderById(cfg.folderId),file=DriveApp.getFileById(backupId);folder.addFile(file);try{DriveApp.getRootFolder().removeFile(file);}catch(e){}
  finalizationStarted=true;
  finalizeSnapshotCreationV1_({manifest,backupId,datasetKey:'PASSPORT_SERVICE_MONTHLY',snapshotId,rowCount,details:{backupSpreadsheetId:backupId,filename,checksum,folderId:cfg.folderId}});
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

function verifyPassportServiceSnapshot(snapshotSpreadsheetId){
  const snapshotId=String(snapshotSpreadsheetId||'').trim();
  return withSnapshotVerificationLockV1_(()=>runSnapshotVerificationWithFailureAuditV1_('PASSPORT_SERVICE_MONTHLY',snapshotId,()=>verifyPassportServiceSnapshotLocked_(snapshotId)));
}

function verifyPassportServiceSnapshotLocked_(snapshotSpreadsheetId){
  const user=requirePermission_('audit.read'),cfg=backupConfig_();if(!cfg.folderId)throw new Error('BACKUP_FOLDER_NOT_CONFIGURED');
  const snapshotId=String(snapshotSpreadsheetId||'').trim();if(!snapshotId)throw new Error('SNAPSHOT_SPREADSHEET_ID_REQUIRED');
  const d=getActiveDatasetContract_('PASSPORT_SERVICE_MONTHLY'),source=getDb_(),sourceValues=d.sheet.getDataRange().getValues(),normalizedSource=sourceValues.map(row=>row.map(v=>v instanceof Date?Utilities.formatDate(v,APP.TZ,"yyyy-MM-dd'T'HH:mm:ssXXX"):v));
  const sourceCsv=normalizedSource.map(r=>r.map(csvEscapeBackup_).join(',')).join('\n'),sourceChecksum=sha256Hex_(sourceCsv),sourceRowCount=Math.max(0,sourceValues.length-1);
  const inConfiguredFolder=assertSnapshotInConfiguredFolderV1_(snapshotId,cfg.folderId);
  let snapshot;try{snapshot=identityGatewayOpenBusinessSpreadsheetByIdV1_(snapshotId);}catch(e){throw new Error('SNAPSHOT_NOT_FOUND: '+snapshotId);}
  const dataSheet=snapshot.getSheetByName('PASSPORT_SERVICE_MONTHLY'),manifest=snapshot.getSheetByName('SNAPSHOT_MANIFEST');if(!dataSheet)throw new Error('SNAPSHOT_DATASET_SHEET_NOT_FOUND');if(!manifest)throw new Error('SNAPSHOT_MANIFEST_NOT_FOUND');
  const mv=manifest.getDataRange().getValues(),mm={},manifestKeys=new Set();let duplicateManifestKeys=false;mv.slice(1).forEach(r=>{const key=String(r[0]||'');if(!key)return;if(manifestKeys.has(key))duplicateManifestKeys=true;manifestKeys.add(key);mm[key]=String(r[1]??'');});
  const snapshotValues=dataSheet.getDataRange().getValues(),normalizedSnapshot=snapshotValues.map(row=>row.map(v=>v instanceof Date?Utilities.formatDate(v,APP.TZ,"yyyy-MM-dd'T'HH:mm:ssXXX"):v)),snapshotCsv=normalizedSnapshot.map(r=>r.map(csvEscapeBackup_).join(',')).join('\n'),snapshotChecksum=sha256Hex_(snapshotCsv),snapshotRowCount=Math.max(0,snapshotValues.length-1),issues=[];
  if(duplicateManifestKeys)issues.push('Manifest memiliki key duplikat.');
  if(!isValidSnapshotLogicalIdV1_(mm.snapshot_id))issues.push('Manifest snapshot_id tidak valid.');
  if(mm.backup_spreadsheet_id!==snapshotId)issues.push('Manifest backup_spreadsheet_id tidak cocok dengan file yang diminta.');
  if(mm.status!=='COMPLETE')issues.push('Snapshot manifest status bukan COMPLETE.');
  if(mm.dataset_key!=='PASSPORT_SERVICE_MONTHLY')issues.push('Manifest dataset_key berbeda.');
  if(mm.schema_version!==String(d.contract.version))issues.push('Manifest schema_version berbeda.');
  if(mm.source_spreadsheet_id!==source.getId())issues.push('Manifest source_spreadsheet_id berbeda.');
  if(mm.source_sheet!==d.sheetName)issues.push('Manifest source_sheet berbeda.');
  if(mm.schema_signature!==String(d.registryRow[d.registryIndex.schema_signature]||''))issues.push('Manifest schema_signature berbeda.');
  if(Number(mm.row_count)!==sourceRowCount)issues.push('Manifest row_count berbeda dari source.');
  if(mm.content_sha256!==sourceChecksum)issues.push('Manifest checksum berbeda dari source.');
  if(!inConfiguredFolder)issues.push('Snapshot berada di luar BACKUP_FOLDER_ID.');
  if(JSON.stringify(snapshotValues[0]||[])!==JSON.stringify(sourceValues[0]||[]))issues.push('Snapshot header berbeda dari source.');
  if(snapshotRowCount!==sourceRowCount)issues.push('Snapshot row count berbeda dari source.');
  if(snapshotChecksum!==sourceChecksum)issues.push('Snapshot content checksum berbeda dari source.');
  const sourceAfterVerification=getSnapshotSourceFingerprintV1_(d.sheet,'\n');
  const sourceStableDuringVerification=sourceAfterVerification.checksum===sourceChecksum&&sourceAfterVerification.rowCount===sourceRowCount;
  if(!sourceStableDuringVerification)issues.push('Source berubah selama proses verifikasi snapshot.');
  const manifestFingerprint=getSnapshotManifestFingerprintV1_(mv);
  const result={ok:issues.length===0,manifestFingerprint,sourceStableDuringVerification,verifiedAt:nowIso_(),actor:user.email,datasetKey:'PASSPORT_SERVICE_MONTHLY',snapshotSpreadsheetId:snapshotId,inConfiguredFolder,sourceRowCount,snapshotRowCount,sourceChecksum,snapshotChecksum,manifestChecksum:String(mm.content_sha256||''),issues};
  appendSnapshotVerificationAuditV1_(result);
  return result;
}


function verifyPassportServiceMonthly2025(){
  return verifyDatasetIntegrityV1('PASSPORT_SERVICE_MONTHLY_2025');
}

function createPassportServiceMonthly2025Snapshot(){
  requirePermission_('admin.config');
  const lock=LockService.getScriptLock();
  lock.waitLock(30000);
  try{
    // Reauthorize after waiting before reading source or creating Drive artifacts.
    requirePermission_('admin.config');
    return createPassportServiceMonthly2025SnapshotLocked_();
  }finally{
    lock.releaseLock();
  }
}

function createPassportServiceMonthly2025SnapshotLocked_(){
  requirePermission_('admin.config');
  const cfg=backupConfig_();if(!cfg.folderId)throw new Error('BACKUP_FOLDER_NOT_CONFIGURED');
  const datasetKey='PASSPORT_SERVICE_MONTHLY_2025',d=getActiveDatasetContract_(datasetKey),source=getDb_(),values=d.sheet.getDataRange().getValues();
  const normalized=values.map(row=>row.map(v=>v instanceof Date?Utilities.formatDate(v,APP.TZ,"yyyy-MM-dd'T'HH:mm:ssXXX"):v));
  const csv=normalized.map(r=>r.map(csvEscapeBackup_).join(',')).join('\\n'),checksum=sha256Hex_(csv),rowCount=Math.max(0,values.length-1),snapshotId=Utilities.getUuid(),timestamp=nowIso_();
  const filename='BACKUP_'+datasetKey+'_'+Utilities.formatDate(new Date(),APP.TZ,'yyyyMMdd_HHmmss')+'_'+snapshotId;
  let backup=null,backupId='',dataSheet=null,manifest=null,finalizationStarted=false;
  try{
  backup=SpreadsheetApp.create(filename);
  backupId=backup.getId();
  dataSheet=backup.getSheets()[0];
  dataSheet.setName(datasetKey);
  dataSheet.getRange(1,1,values.length,values[0].length).setValues(normalized);dataSheet.setFrozenRows(1);
  manifest=backup.insertSheet('SNAPSHOT_MANIFEST');manifest.getRange(1,1,1,2).setValues([['key','value']]);
  manifest.getRange(2,1,11,2).setValues([
    ['snapshot_id',snapshotId],['backup_spreadsheet_id',backupId],['created_at',timestamp],['dataset_key',datasetKey],['schema_version',String(d.contract.version)],
    ['schema_signature',String(d.registryRow[d.registryIndex.schema_signature]||'')],['source_spreadsheet_id',source.getId()],
    ['source_sheet',d.sheetName],['row_count',rowCount],['content_sha256',checksum],['status','AUDIT_PENDING']
  ]);manifest.setFrozenRows(1);
  const folder=DriveApp.getFolderById(cfg.folderId),file=DriveApp.getFileById(backupId);folder.addFile(file);try{DriveApp.getRootFolder().removeFile(file);}catch(e){}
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

function verifyPassportServiceMonthly2025Snapshot(snapshotSpreadsheetId){
  const snapshotId=String(snapshotSpreadsheetId||'').trim();
  return withSnapshotVerificationLockV1_(()=>runSnapshotVerificationWithFailureAuditV1_('PASSPORT_SERVICE_MONTHLY_2025',snapshotId,()=>verifyPassportServiceMonthly2025SnapshotLocked_(snapshotId)));
}

function verifyPassportServiceMonthly2025SnapshotLocked_(snapshotSpreadsheetId){
  const user=requirePermission_('audit.read'),cfg=backupConfig_();if(!cfg.folderId)throw new Error('BACKUP_FOLDER_NOT_CONFIGURED');
  const snapshotId=String(snapshotSpreadsheetId||'').trim();if(!snapshotId)throw new Error('SNAPSHOT_SPREADSHEET_ID_REQUIRED');
  const datasetKey='PASSPORT_SERVICE_MONTHLY_2025',d=getActiveDatasetContract_(datasetKey),source=getDb_();
  const sourceValues=d.sheet.getDataRange().getValues(),normalizedSource=sourceValues.map(row=>row.map(v=>v instanceof Date?Utilities.formatDate(v,APP.TZ,"yyyy-MM-dd'T'HH:mm:ssXXX"):v));
  const sourceCsv=normalizedSource.map(r=>r.map(csvEscapeBackup_).join(',')).join('\\n'),sourceChecksum=sha256Hex_(sourceCsv),sourceRowCount=Math.max(0,sourceValues.length-1);
  const inConfiguredFolder=assertSnapshotInConfiguredFolderV1_(snapshotId,cfg.folderId);
  let snapshot;try{snapshot=identityGatewayOpenBusinessSpreadsheetByIdV1_(snapshotId);}catch(e){throw new Error('SNAPSHOT_NOT_FOUND: '+snapshotId);}
  const dataSheet=snapshot.getSheetByName(datasetKey),manifest=snapshot.getSheetByName('SNAPSHOT_MANIFEST');if(!dataSheet)throw new Error('SNAPSHOT_DATASET_SHEET_NOT_FOUND');if(!manifest)throw new Error('SNAPSHOT_MANIFEST_NOT_FOUND');
  const mv=manifest.getDataRange().getValues(),mm={},manifestKeys=new Set();let duplicateManifestKeys=false;mv.slice(1).forEach(r=>{const key=String(r[0]||'');if(!key)return;if(manifestKeys.has(key))duplicateManifestKeys=true;manifestKeys.add(key);mm[key]=String(r[1]??'');});
  const snapshotValues=dataSheet.getDataRange().getValues(),normalizedSnapshot=snapshotValues.map(row=>row.map(v=>v instanceof Date?Utilities.formatDate(v,APP.TZ,"yyyy-MM-dd'T'HH:mm:ssXXX"):v));
  const snapshotCsv=normalizedSnapshot.map(r=>r.map(csvEscapeBackup_).join(',')).join('\\n'),snapshotChecksum=sha256Hex_(snapshotCsv),snapshotRowCount=Math.max(0,snapshotValues.length-1),issues=[];if(duplicateManifestKeys)issues.push('Manifest memiliki key duplikat.');
  if(!isValidSnapshotLogicalIdV1_(mm.snapshot_id))issues.push('Manifest snapshot_id tidak valid.');
  if(mm.backup_spreadsheet_id!==snapshotId)issues.push('Manifest backup_spreadsheet_id tidak cocok dengan file yang diminta.');
  if(mm.status!=='COMPLETE')issues.push('Snapshot manifest status bukan COMPLETE.');
  if(mm.dataset_key!==datasetKey)issues.push('Manifest dataset_key berbeda.');
  if(mm.schema_version!==String(d.contract.version))issues.push('Manifest schema_version berbeda.');
  if(mm.source_spreadsheet_id!==source.getId())issues.push('Manifest source_spreadsheet_id berbeda.');
  if(mm.source_sheet!==d.sheetName)issues.push('Manifest source_sheet berbeda.');
  if(mm.schema_signature!==String(d.registryRow[d.registryIndex.schema_signature]||''))issues.push('Manifest schema_signature berbeda.');
  if(Number(mm.row_count)!==sourceRowCount)issues.push('Manifest row_count berbeda dari source.');
  if(mm.content_sha256!==sourceChecksum)issues.push('Manifest checksum berbeda dari source.');
  if(!inConfiguredFolder)issues.push('Snapshot berada di luar BACKUP_FOLDER_ID.');
  if(JSON.stringify(snapshotValues[0]||[])!==JSON.stringify(sourceValues[0]||[]))issues.push('Snapshot header berbeda dari source.');
  if(snapshotRowCount!==sourceRowCount)issues.push('Snapshot row count berbeda dari source.');
  if(snapshotChecksum!==sourceChecksum)issues.push('Snapshot content checksum berbeda dari source.');
  const sourceAfterVerification=getSnapshotSourceFingerprintV1_(d.sheet,'\\n');
  const sourceStableDuringVerification=sourceAfterVerification.checksum===sourceChecksum&&sourceAfterVerification.rowCount===sourceRowCount;
  if(!sourceStableDuringVerification)issues.push('Source berubah selama proses verifikasi snapshot.');
  const manifestFingerprint=getSnapshotManifestFingerprintV1_(mv);
  const result={ok:issues.length===0,manifestFingerprint,sourceStableDuringVerification,verifiedAt:nowIso_(),actor:user.email,datasetKey,snapshotSpreadsheetId:snapshotId,inConfiguredFolder,sourceRowCount,snapshotRowCount,sourceChecksum,snapshotChecksum,manifestChecksum:String(mm.content_sha256||''),issues};
  appendSnapshotVerificationAuditV1_(result);
  return result;
}


function repairPassportServiceMonthly2025DerivedTotal(){
  const user=requirePermission_('dataset.write'),datasetKey='PASSPORT_SERVICE_MONTHLY_2025';
  const lock=LockService.getScriptLock();lock.waitLock(30000);
  try{
    const d=getActiveDatasetContract_(datasetKey),values=d.sheet.getDataRange().getValues(),header=values[0]||[],hi=Object.fromEntries(header.map((x,n)=>[x,n]));
    const totalKey=d.contract.derived.find(k=>k==='total'||k==='total_permohonan'||k==='total_layanan');
    if(!totalKey||hi[totalKey]===undefined)throw new Error('DERIVED_TOTAL_COLUMN_NOT_FOUND: '+datasetKey);
    const measures=d.contract.measures||[];
    const updates=[]; let beforeTotal=0,afterTotal=0;
    let changedRows=0;
    for(let i=1;i<values.length;i++){
      const row=values[i]||[];if(!row.some(v=>String(v)!==''))continue;
      const computed=measures.reduce((sum,key)=>sum+Number(row[hi[key]]||0),0);
      const current=Number(row[hi[totalKey]]||0);
      beforeTotal+=Number.isFinite(current)?current:0;
      afterTotal+=computed;
      if(current!==computed){updates.push([i+1,computed,current]);d.sheet.getRange(i+1,hi[totalKey]+1).setValue(computed);changedRows++;}
    }
    const cacheGeneration=bumpReadCacheGeneration_();SpreadsheetApp.flush();
    const result={ok:true,datasetKey,sheetName:d.sheetName,totalKey,measureCount:measures.length,rowCount:values.length-1,changedRows,beforeTotal,afterTotal,cacheGeneration,actor:user.email,verifiedAt:nowIso_()};
    appendAudit_('DATASET_DERIVED_TOTAL_REPAIR',datasetKey,'',changedRows,'SUCCESS',JSON.stringify(result));
    return result;
  }finally{lock.releaseLock();}
}


function verifyPassportYearOverYearForensic(){
  requirePermission_('audit.read');
  const analytics=getPassportYearOverYearAnalytics_({baseYear:'2025',compareYear:'2026',periodEnd:'2026-09'});
  const issues=[];
  const p=analytics.period, t=analytics.totals, o=analytics.offices;
  if(!p||p.monthCount!==9||p.matchedPeriods.length!==9)issues.push('Matched period harus tepat 9 bulan.');
  if(p.matchedPeriods[0]!=='2025-01'||p.matchedPeriods[8]!=='2025-09')issues.push('Matched period harus 2025-01 s.d. 2025-09.');
  if(!analytics.datasets||analytics.datasets.length!==2)issues.push('Dua canonical dataset tidak terdeteksi.');
  const d25=analytics.datasets[0],d26=analytics.datasets[1];
  if(d25.datasetKey!=='PASSPORT_SERVICE_MONTHLY_2025')issues.push('Dataset 2025 tidak sesuai canonical key.');
  if(d26.datasetKey!=='PASSPORT_SERVICE_MONTHLY')issues.push('Dataset 2026 tidak sesuai canonical key.');
  if(d25.officeCount!==9)issues.push('Dataset 2025 harus memiliki 9 kantor.');
  if(d26.officeCount!==10)issues.push('Dataset 2026 harus memiliki 10 kantor.');
  if(o.comparableCount!==9)issues.push('Jumlah kantor comparable harus 9.');
  const garut=(o.new2026||[]).filter(x=>String(x).toUpperCase().includes('GARUT'));
  if(garut.length!==1)issues.push('Garut harus tepat satu kali sebagai NEW_2026.');
  const officeDelta=(o.rows||[]).reduce((s,r)=>s+Number(r.delta||0),0);
  if(officeDelta!==Number(t.delta||0))issues.push('Jumlah delta kantor tidak sama dengan delta total.');
  const monthlyDelta=(analytics.monthly||[]).reduce((s,r)=>s+Number(r.delta||0),0);
  if(monthlyDelta!==Number(t.delta||0))issues.push('Jumlah delta bulanan tidak sama dengan delta total.');
  const contribution=(Number(t.comparableOfficeDelta||0)+Number(t.newOfficeContribution2026||0));
  if(contribution!==Number(t.delta||0))issues.push('Comparable + Garut tidak merekonsiliasi delta total.');
  const comparableContribution=(Number(t.comparableDeltaContributionPct||0));
  const newContribution=(Number(t.newOfficeDeltaContributionPct||0));
  if(Number(t.delta||0)!==0 && Math.abs((comparableContribution+newContribution)-100)>0.2)issues.push('Kontribusi delta tidak merekonsiliasi 100%.');
  const negativeBase=(o.rows||[]).filter(r=>Number(r.base2025)<0||Number(r.compare2026)<0);
  if(negativeBase.length)issues.push('Terdapat nilai layanan negatif.');
  const result={
    ok:issues.length===0,
    contract:'PASSPORT_YOY_FORENSIC_CLOSURE_V1',
    readOnly:true,
    verifiedAt:nowIso_(),
    period:{from:'2025-01',to:'2025-09',months:9},
    datasets:analytics.datasets,
    offices:{comparable:o.comparableCount,new2026:o.new2026,only2025:o.only2025},
    totals:t,
    monthlyChecks:{rowCount:(analytics.monthly||[]).length,sumDelta:monthlyDelta,expectedDelta:t.delta},
    officeChecks:{rowCount:(o.rows||[]).length,sumDelta:officeDelta,expectedDelta:t.delta},
    contributionChecks:{comparableDelta:t.comparableOfficeDelta,newOfficeDelta:t.newOfficeContribution2026,delta:t.delta,comparablePct:comparableContribution,newOfficePct:newContribution},
    issues
  };
  appendAudit_('PASSPORT_YOY_FORENSIC_CLOSURE','PASSPORT_YOY_ANALYTICS_V1','',0,result.ok?'SUCCESS':'FAILED',JSON.stringify(result));
  return result;
}