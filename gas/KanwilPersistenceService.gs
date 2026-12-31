/**
 * Kanwil application persistence v1.
 * All writes target the dedicated KANWIL staging spreadsheet only.
 * No connection to monthly datasets, importer, registry, or Daily Input.
 */
const KANWIL_APPLICATION_FIELDS_V1 = Object.freeze([
  'tanggal_pembayaran','tanggal_mulai_verifikasi','tanggal_auto_terbit','layanan',
  'kategori_produk','nomor_permohonan','tanggal_permohonan','penjamin','nama',
  'jenis_kelamin','tanggal_lahir','kebangsaan','no_passport','jenis_produk',
  'tujuan','posisi_permohonan','status_permohonan'
]);
function kanwilEntryEnabled_(){
  return PropertiesService.getScriptProperties().getProperty('KANWIL_STAGING_ENABLED')==='true';
}
function kanwilRequireReady_(){
  if(!kanwilEntryEnabled_())throw new Error('KANWIL_ENTRY_DISABLED');
  const readiness=kanwilStagingReadinessV1_();
  if(!readiness.ready)throw new Error('KANWIL_STAGING_NOT_READY: '+readiness.reason);
  return identityGatewayOpenBusinessSpreadsheetByIdV1_(kanwilStagingSpreadsheetId_());
}
/**
 * Read-only access to finalized Kanwil records. This path deliberately does not
 * depend on the staging write feature flag, Drive archive readiness, or the full
 * intake/review schema. It validates only the isolated records sheet contract.
 */
function kanwilRequireFinalRecordsReadReadyV1_(){
  const id=kanwilStagingSpreadsheetId_();
  const scope=String(PropertiesService.getScriptProperties().getProperty('KANWIL_SCOPE_ID')||'').trim();
  if(!scope)throw new Error('KANWIL_SCOPE_ID_NOT_CONFIGURED');
  const ss=identityGatewayOpenBusinessSpreadsheetByIdV1_(id);
  if(!ss||String(ss.getId())!==id)throw new Error('KANWIL_RECORDS_STORAGE_IDENTITY_MISMATCH');
  const sheet=ss.getSheetByName('KANWIL_RECORDS');
  if(!sheet||sheet.getLastRow()<1)throw new Error('KANWIL_RECORDS_SHEET_NOT_READY');
  const expected=KANWIL_STAGING_SHEETS_V1.records;
  const actual=sheet.getRange(1,1,1,sheet.getLastColumn()).getValues()[0].map(String);
  if(actual.length!==expected.length||actual.join('|')!==expected.join('|'))throw new Error('KANWIL_RECORDS_SCHEMA_MISMATCH');
  const scopeIndex=actual.indexOf('kanwil_scope_id');
  if(scopeIndex<0)throw new Error('KANWIL_RECORDS_SCOPE_COLUMN_MISSING');
  if(sheet.getLastRow()>1){
    const rows=sheet.getRange(2,1,sheet.getLastRow()-1,actual.length).getValues();
    if(rows.some(row=>String(row[scopeIndex]||'').trim()!==scope))
      throw new Error('KANWIL_RECORD_SCOPE_MISMATCH');
  }
  return {spreadsheet:ss,records:sheet,scopeId:scope};
}
function kanwilSheets_(ss){
  const out={};
  Object.keys(KANWIL_STAGING_SHEETS_V1).forEach(key=>out[key]=ss.getSheetByName('KANWIL_'+key.toUpperCase()));
  return out;
}
function kanwilHeader_(sh){return Object.fromEntries(sh.getRange(1,1,1,sh.getLastColumn()).getValues()[0].map((x,i)=>[String(x),i]));}
function kanwilOperationalCompletenessErrorsV1_(values){
  const required=['nomor_permohonan','nama','layanan','kategori_produk','tanggal_permohonan',
    'kebangsaan','jenis_produk','tujuan','status_permohonan'];
  const source=values&&typeof values==='object'?values:{};
  return required.filter(key=>!String(source[key]??'').trim()).map(key=>'REQUIRED_FIELD_MISSING: '+key);
}
function kanwilApplicationNumberKeyV1_(value){
  return String(value==null?'':value).normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleUpperCase('id');
}
function kanwilPayloadV1_(input){
  const x=input&&typeof input==='object'&&!Array.isArray(input)?input:{};
  const values=x.values&&typeof x.values==='object'&&!Array.isArray(x.values)?x.values:x;
  const normalized={};
  KANWIL_APPLICATION_FIELDS_V1.forEach(key=>{
    const raw=values[key];
    const value=raw===undefined||raw===null?'':String(raw).trim();
    if(value.length>500)throw new Error('KANWIL_FIELD_TOO_LONG: '+key);
    normalized[key]=value||null;
  });
  if(!normalized.nomor_permohonan)throw new Error('KANWIL_APPLICATION_NUMBER_REQUIRED');
  if(!normalized.nama)throw new Error('KANWIL_APPLICANT_NAME_REQUIRED');
  if(normalized.jenis_kelamin&&!['MALE','FEMALE'].includes(String(normalized.jenis_kelamin).toUpperCase()))
    throw new Error('KANWIL_GENDER_INVALID');
  normalized.jenis_kelamin=normalized.jenis_kelamin?String(normalized.jenis_kelamin).toUpperCase():null;
  const category=kanwilNormalizeProductCategoryV1_(normalized.kategori_produk,{layanan:normalized.layanan,jenis_produk:normalized.jenis_produk,tujuan:normalized.tujuan});
  normalized.kategori_produk=category.value;

  ['tanggal_lahir'].forEach(key=>{
    if(normalized[key]){const value=normalized[key],date=new Date(value+'T00:00:00Z');
      if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==value)throw new Error('KANWIL_DATE_INVALID: '+key);}
  });
  ['tanggal_pembayaran','tanggal_mulai_verifikasi','tanggal_auto_terbit','tanggal_permohonan'].forEach(key=>{
    if(normalized[key]){const value=normalized[key],iso=value.replace(' ','T'),date=new Date(iso+'Z');
      if(!/^\d{4}-\d{2}-\d{2}(?:[ T]\d{2}:\d{2}(?::\d{2})?)?$/.test(value)||!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==value.slice(0,10))
        throw new Error('KANWIL_DATETIME_INVALID: '+key);}
  });
  return normalized;
}
function kanwilSafeCellTextV1_(value){const text=String(value??'');return /^[=+@-]/.test(text)?"'"+text:text;}
function kanwilHashV1_(value){
  const bytes=Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,JSON.stringify(value),Utilities.Charset.UTF_8);
  return bytes.map(b=>(b<0?b+256:b).toString(16).padStart(2,'0')).join('');
}
function kanwilSha256BytesV1_(bytes){
  const digest=Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,bytes);
  return digest.map(b=>(b<0?b+256:b).toString(16).padStart(2,'0')).join('');
}
function kanwilHasByteSignatureV1_(bytes,signature){
  return Array.isArray(bytes)&&bytes.length>=signature.length&&signature.every((value,index)=>(Number(bytes[index])&255)===value);
}
function kanwilValidateSourceFileEnvelopeV1_(channel,fileName,mime,bytes){
  const sourceChannel=String(channel||'').toUpperCase();
  const name=String(fileName||'').trim();
  const extension=(name.split('.').pop()||'').toLowerCase();
  const contentType=String(mime||'application/octet-stream').split(';')[0].trim().toLowerCase();
  const extensions={
    CSV:['csv'],EXCEL:['xlsx','xls'],
    SCREENSHOT:['png','jpg','jpeg'],CAMERA_PHOTO:['png','jpg','jpeg']
  };
  if(!extensions[sourceChannel]||!extensions[sourceChannel].includes(extension))
    throw new Error('KANWIL_SOURCE_FILE_CHANNEL_EXTENSION_MISMATCH');
  const mimeAllowlist={
    csv:['text/csv','text/plain','application/vnd.ms-excel','application/octet-stream'],
    xlsx:['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','application/octet-stream','application/zip'],
    xls:['application/vnd.ms-excel','application/octet-stream'],
    png:['image/png','application/octet-stream'],
    jpg:['image/jpeg','image/jpg','application/octet-stream'],
    jpeg:['image/jpeg','image/jpg','application/octet-stream']
  };
  if(!mimeAllowlist[extension].includes(contentType))
    throw new Error('KANWIL_SOURCE_FILE_MIME_EXTENSION_MISMATCH');
  if(!Array.isArray(bytes)||!bytes.length)throw new Error('KANWIL_SOURCE_FILE_BYTES_REQUIRED');
  if(extension==='xlsx'&&!kanwilHasByteSignatureV1_(bytes,[0x50,0x4b,0x03,0x04]))
    throw new Error('KANWIL_XLSX_SIGNATURE_INVALID');
  if(extension==='xls'&&!kanwilHasByteSignatureV1_(bytes,[0xd0,0xcf,0x11,0xe0,0xa1,0xb1,0x1a,0xe1]))
    throw new Error('KANWIL_XLS_SIGNATURE_INVALID');
  if(extension==='png'&&!kanwilHasByteSignatureV1_(bytes,[0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]))
    throw new Error('KANWIL_PNG_SIGNATURE_INVALID');
  if((extension==='jpg'||extension==='jpeg')&&!kanwilHasByteSignatureV1_(bytes,[0xff,0xd8,0xff]))
    throw new Error('KANWIL_JPEG_SIGNATURE_INVALID');
  if(extension==='csv'&&bytes.some(value=>(Number(value)&255)===0))
    throw new Error('KANWIL_CSV_BINARY_CONTENT_REJECTED');
  return {extension,contentType};
}
function kanwilSourceRowNumberV1_(record,index){
  const row=record&&typeof record==='object'?record:{};
  const raw=row.sourceRowNumber===undefined||row.sourceRowNumber===null||row.sourceRowNumber===''?index+1:row.sourceRowNumber;
  const value=Number(raw);
  if(!Number.isSafeInteger(value)||value<1)throw new Error('KANWIL_SOURCE_ROW_NUMBER_INVALID');
  return value;
}
function kanwilAssertCsvRowsMatchV1_(clientRows,serverRows){
  if(!Array.isArray(clientRows)||!Array.isArray(serverRows)||clientRows.length!==serverRows.length)
    throw new Error('KANWIL_BROWSER_SERVER_ROW_COUNT_MISMATCH');
  clientRows.forEach((client,index)=>{
    const server=serverRows[index]||{};
    if(Number(client&&client.sourceRowNumber)!==Number(server.sourceRowNumber))
      throw new Error('KANWIL_BROWSER_SERVER_ROW_NUMBER_MISMATCH');
    const clientValues=kanwilLoosePayloadV1_(client&&(client.normalizedValues||client.values||client.rawValues)||{});
    const serverValues=kanwilLoosePayloadV1_(server.normalizedValues||{});
    if(JSON.stringify(clientValues)!==JSON.stringify(serverValues))
      throw new Error('KANWIL_BROWSER_SERVER_ROW_CONTENT_MISMATCH');
  });
  return true;
}
function kanwilBuildExistingIdempotencyIndexV1_(rows,keyIndex,hashIndex){
  const index=new Map();
  (rows||[]).forEach(row=>{
    const key=String(row[keyIndex]||'');
    if(!key)return;
    if(index.has(key))throw new Error('KANWIL_STAGING_IDEMPOTENCY_KEY_DUPLICATE');
    index.set(key,String(row[hashIndex]||''));
  });
  return index;
}
function kanwilCheckpointV1_(sheets,names){const out={};names.forEach(name=>out[name]=sheets[name].getLastRow());return out;}
function kanwilRecoveryErrorV1_(code,cause,failures){
  const details=(failures||[]).filter(Boolean);
  const suffix=details.length?'; recovery='+details.join(' | '):'; recovery=verified';
  return new Error(code+': '+String(cause&&cause.message||cause)+suffix);
}
function kanwilRollbackV1_(sheets,checkpoint){
  const failures=[];
  Object.keys(checkpoint).reverse().forEach(name=>{
    try{
      const sheet=sheets[name],baseline=Number(checkpoint[name]);
      if(!sheet||!Number.isSafeInteger(baseline)||baseline<0)throw new Error('CHECKPOINT_INVALID');
      const current=sheet.getLastRow(),extra=current-baseline;
      if(extra>0)sheet.deleteRows(baseline+1,extra);
      const observed=sheet.getLastRow();
      if(observed!==baseline)throw new Error('ROW_COUNT_MISMATCH expected='+baseline+' observed='+observed);
    }catch(error){
      failures.push(name+': '+String(error&&error.message||error));
    }
  });
  if(failures.length)throw new Error('KANWIL_ROLLBACK_INCOMPLETE: '+failures.join(' | '));
  return {ok:true,verifiedSheets:Object.keys(checkpoint).length};
}
function kanwilAppendEventV1_(sheets,recordId,stagingId,eventType,fromState,toState,revision,hash,actor,reason,correlationId){
  const rows=sheets.events.getDataRange().getValues(),header=kanwilHeader_(sheets.events);
  const sequence=rows.slice(1).filter(r=>(stagingId&&String(r[header.staging_id])===stagingId)||(recordId&&String(r[header.record_id])===recordId)).reduce((max,r)=>Math.max(max,Number(r[header.event_sequence])||0),0)+1;
  sheets.events.appendRow([Utilities.getUuid(),recordId||'',stagingId||'',sequence,eventType,fromState||'',toState,
    revision,hash,actor,kanwilSafeCellTextV1_(reason||''),correlationId,nowIso_()]);
}
function kanwilResolveBatchScopeV1_(batchRows,batchHeader,batchId,configuredScope){
  const matches=batchRows.slice(1).filter(row=>String(row[batchHeader.batch_id]||'')===String(batchId));
  if(matches.length!==1)throw new Error(matches.length?'KANWIL_BATCH_ID_NOT_UNIQUE':'KANWIL_BATCH_NOT_FOUND');
  const persistedScope=String(matches[0][batchHeader.kanwil_scope_id]||'').trim();
  if(!persistedScope||persistedScope!==String(configuredScope||'').trim())throw new Error('KANWIL_BATCH_SCOPE_MISMATCH');
  return persistedScope;
}
function kanwilAssertStagingScopeV1_(sheets,stagingRow,stagingHeader){
  const configuredScope=String(PropertiesService.getScriptProperties().getProperty('KANWIL_SCOPE_ID')||'').trim();
  if(!configuredScope)throw new Error('KANWIL_SCOPE_ID_NOT_CONFIGURED');
  const batchId=String(stagingRow[stagingHeader.batch_id]||'').trim();
  const batchValues=sheets.batches.getDataRange().getValues(),batchHeader=kanwilHeader_(sheets.batches);
  const resolved=kanwilResolveBatchScopeV1_(batchValues,batchHeader,batchId,configuredScope);
  if(resolved!==configuredScope)throw new Error('KANWIL_STAGING_SCOPE_MISMATCH');
  return resolved;
}
function kanwilAppendAuditV1_(sheets,batchId,recordId,stagingId,actor,action,reason,correlationId,fileId){
  sheets.audit.appendRow([Utilities.getUuid(),batchId||'',fileId||'',recordId||'',stagingId||'',actor,action,kanwilSafeCellTextV1_(reason||''),correlationId,nowIso_()]);
}
function kanwilIsExplicitOwnerV1_(user){
  const email=String(user&&user.email||'').trim().toLowerCase();
  if(!email)return false;
  const configured=String(PropertiesService.getScriptProperties().getProperty('KANWIL_OWNER_EMAILS')||'').trim();
  const configuredOwners=configured.split(/[;,\s]+/).map(value=>value.trim().toLowerCase()).filter(Boolean);
  // Privileged owner identities are configuration, never embedded in source code.
  return configuredOwners.includes(email);
}
function getKanwilEntryStatus(){
  requireBackOfficeAccess_();
  const readiness=kanwilStagingReadinessV1_();
  const props=PropertiesService.getScriptProperties();
  const folderId=String(props.getProperty('KANWIL_DRIVE_FOLDER_ID')||'').trim();
  const scopeConfigured=!!String(props.getProperty('KANWIL_SCOPE_ID')||'').trim();
  let driveReady=false;
  if(folderId){try{const folder=DriveApp.getFolderById(folderId);driveReady=!!folder&&String(folder.getId())===folderId;}catch(error){}}
  const enabled=kanwilEntryEnabled_()&&readiness.ready&&driveReady&&scopeConfigured;
  const reason=!readiness.ready?readiness.reason:(!scopeConfigured?'KANWIL_SCOPE_ID_NOT_CONFIGURED':(!driveReady?'DRIVE_FOLDER_NOT_READY':(kanwilEntryEnabled_()?'READY':'FEATURE_FLAG_OFF')));
  return {enabled,configured:readiness.ready,driveConfigured:driveReady,scopeConfigured,reason,
    writeMode:'ISOLATED_KANWIL_STAGING',canonicalWrites:false};
}
function saveKanwilApplication(payload){
  const user=requireBackOfficeAccess_(),ss=kanwilRequireReady_(),p=kanwilPayloadV1_(payload);
  const submissionId=String(payload&&payload.submissionId||'').trim();
  if(!/^[A-Za-z0-9_-]{16,80}$/.test(submissionId))throw new Error('KANWIL_SUBMISSION_ID_INVALID');
  const reason=kanwilSafeCellTextV1_(String(payload&&payload.sourceReason||'MANUAL_ENTRY').trim().slice(0,250));
  const scope=String(PropertiesService.getScriptProperties().getProperty('KANWIL_SCOPE_ID')||'').trim();
  if(!scope)throw new Error('KANWIL_SCOPE_ID_NOT_CONFIGURED');
  const completenessErrors=kanwilOperationalCompletenessErrorsV1_(p);
  const intakeState=completenessErrors.length?'VALIDATION_REQUIRED':'REVIEW_REQUIRED';
  const hash=kanwilHashV1_(p),lock=LockService.getScriptLock();lock.waitLock(30000);
  try{
    const sheets=kanwilSheets_(ss),values=sheets.staging.getDataRange().getValues(),h=kanwilHeader_(sheets.staging);
    const submissionMatches=values.slice(1).filter(row=>String(row[h.idempotency_key]||'')===submissionId);
    if(submissionMatches.length>1)throw new Error('KANWIL_STAGING_IDEMPOTENCY_KEY_DUPLICATE');
    const existing=submissionMatches[0]||null;
    if(existing){
      if(String(existing[h.payload_sha256]||'')!==hash)throw new Error('KANWIL_IDEMPOTENCY_CONFLICT');
      const persistedBatches=sheets.batches.getDataRange().getValues(),persistedBatchHeader=kanwilHeader_(sheets.batches);
      kanwilResolveBatchScopeV1_(persistedBatches,persistedBatchHeader,String(existing[h.batch_id]),scope);
      return {ok:true,stagingId:String(existing[h.staging_id]),state:String(existing[h.state]),idempotent:true};
    }
    const batchId=Utilities.getUuid(),fileId='',stagingId=Utilities.getUuid(),correlationId=Utilities.getUuid(),now=nowIso_();
    const batchHeaders=kanwilHeader_(sheets.batches);
    const batchRow=KANWIL_STAGING_SHEETS_V1.batches.map(k=>({
      batch_id:batchId,kanwil_scope_id:scope,source_channel:'MANUAL',contract_version:'KANWIL_PERMIT_APPLICATION_V1',
      parser_version:'manual-v1',created_by:user.email,created_at:now,state:intakeState,
      file_count:0,record_count:1,correlation_id:correlationId
    }[k]??''));
    const stagingRow=KANWIL_STAGING_SHEETS_V1.staging.map(k=>({
      staging_id:stagingId,batch_id:batchId,file_id:fileId,source_row_number:1,idempotency_key:submissionId,
      contract_version:'KANWIL_PERMIT_APPLICATION_V1',raw_values_json:JSON.stringify(p),normalized_values_json:JSON.stringify(p),field_evidence_json:'{}',
      validation_errors_json:JSON.stringify(completenessErrors),validation_warnings_json:'[]',review_state:'PENDING',state:intakeState,revision:1,
      payload_sha256:hash,created_by:user.email,created_at:now,updated_at:now
    }[k]??''));
    const applicationNumberKey=kanwilApplicationNumberKeyV1_(p.nomor_permohonan);
    const duplicateStaging=values.slice(1).some(r=>{let saved={};try{saved=JSON.parse(String(r[h.normalized_values_json]||'{}'));}catch(e){}return kanwilApplicationNumberKeyV1_(saved.nomor_permohonan)===applicationNumberKey&&!['REJECTED','CANCELLED'].includes(String(r[h.state]||''));});
    const recordValues=sheets.records.getDataRange().getValues(),recordHeader=kanwilHeader_(sheets.records);
    const duplicateFinal=recordValues.slice(1).some(r=>kanwilApplicationNumberKeyV1_(r[recordHeader.application_number])===applicationNumberKey);
    if(duplicateStaging||duplicateFinal)throw new Error('KANWIL_DUPLICATE_APPLICATION_NUMBER');
    const checkpoint=kanwilCheckpointV1_(sheets,['batches','staging','events','audit']);
    try{
      sheets.batches.appendRow(batchRow);
      sheets.staging.appendRow(stagingRow);
      kanwilAppendEventV1_(sheets,'',stagingId,'INTAKE_CREATED','',intakeState,1,hash,user.email,reason,correlationId);
      kanwilAppendAuditV1_(sheets,batchId,'',stagingId,user.email,'INTAKE_CREATED',reason,correlationId);
    }catch(error){
      const recoveryFailures=[];
      try{kanwilRollbackV1_(sheets,checkpoint);}catch(rollbackError){recoveryFailures.push(String(rollbackError&&rollbackError.message||rollbackError));}
      if(recoveryFailures.length)throw kanwilRecoveryErrorV1_('KANWIL_STAGING_RECOVERY_REQUIRED',error,recoveryFailures);
      throw new Error('KANWIL_STAGING_WRITE_FAILED_ROLLED_BACK: '+String(error&&error.message||error));
    }
    return {ok:true,batchId,stagingId,state:intakeState,validationErrors:completenessErrors,idempotent:false};
  }finally{lock.releaseLock();}
}
function saveKanwilImportBatch(payload){
  const user=requireBackOfficeAccess_(),ss=kanwilRequireReady_(),x=payload&&typeof payload==='object'?payload:{};
  const source=x.sourceFile&&typeof x.sourceFile==='object'?x.sourceFile:{},channel=String(x.sourceChannel||'').toUpperCase();
  if(!['CSV','EXCEL','SCREENSHOT','CAMERA_PHOTO'].includes(channel))throw new Error('KANWIL_SOURCE_CHANNEL_INVALID');
  const fileName=kanwilSafeCellTextV1_(String(source.name||'').replace(/[\/\\]/g,'_').slice(0,255));
  const clientSha=String(source.sha256||'').toLowerCase(),size=Number(source.size||0),mime=kanwilSafeCellTextV1_(String(source.mime||'application/octet-stream').slice(0,120));
  if(!fileName||! /^[a-f0-9]{64}$/.test(clientSha))throw new Error('KANWIL_SOURCE_FILE_METADATA_INVALID');
  if(!Number.isSafeInteger(size)||size<1||size>10*1024*1024)throw new Error('KANWIL_SOURCE_FILE_SIZE_INVALID');
  const base64=String(source.base64Data||'');
  if(!base64||base64.length>14*1024*1024||!/^[A-Za-z0-9+/]+={0,2}$/.test(base64))throw new Error('KANWIL_SOURCE_FILE_BYTES_REQUIRED');
  const bytes=Utilities.base64Decode(base64);
  if(bytes.length!==size)throw new Error('KANWIL_SOURCE_FILE_SIZE_MISMATCH');
  kanwilValidateSourceFileEnvelopeV1_(channel,fileName,mime,bytes);
  const sha=kanwilSha256BytesV1_(bytes);
  if(sha!==clientSha)throw new Error('KANWIL_SOURCE_FILE_HASH_MISMATCH');
  const records=Array.isArray(x.records)?x.records:[];
  const folderId=String(PropertiesService.getScriptProperties().getProperty('KANWIL_DRIVE_FOLDER_ID')||'').trim();
  if(!folderId)throw new Error('KANWIL_DRIVE_FOLDER_NOT_CONFIGURED');
  const folder=DriveApp.getFolderById(folderId);
  if(!folder||folder.getId()!==folderId)throw new Error('KANWIL_DRIVE_FOLDER_IDENTITY_MISMATCH');
  if(!records.length||records.length>500)throw new Error('KANWIL_IMPORT_ROW_LIMIT');
  const sourceEvidence=x.sourceEvidence&&typeof x.sourceEvidence==='object'?x.sourceEvidence:{};
  const tabularSource=channel==='CSV'||channel==='EXCEL';
  const evidenceVersion='KANWIL_SOURCE_ROW_EVIDENCE_V1';
  if(tabularSource){
    if(sourceEvidence.version!==evidenceVersion)throw new Error('KANWIL_SOURCE_EVIDENCE_REQUIRED');
    if(!Number.isSafeInteger(sourceEvidence.sourceDataRowCount)||sourceEvidence.sourceDataRowCount<0||
       !Number.isSafeInteger(sourceEvidence.parsedRecordCount)||sourceEvidence.parsedRecordCount!==records.length||
       sourceEvidence.sourceDataRowCount!==records.length)
      throw new Error('KANWIL_SOURCE_ROW_COUNT_INVALID');
    if(!Array.isArray(sourceEvidence.sourceRowNumbers)||sourceEvidence.sourceRowNumbers.length!==records.length)
      throw new Error('KANWIL_SOURCE_ROW_MANIFEST_INVALID');
    records.forEach((record,index)=>{
      const row=record&&typeof record==='object'?record:{};
      if(Number(sourceEvidence.sourceRowNumbers[index])!==kanwilSourceRowNumberV1_(row,index))
        throw new Error('KANWIL_SOURCE_ROW_MANIFEST_MISMATCH');
    });
  }
  let serverCsvVerification=null;
  if(channel==='CSV'){
    serverCsvVerification=kanwilVerifyCsvBlobV1_(Utilities.newBlob(bytes,mime,fileName),sourceEvidence,clientSha);
    kanwilAssertCsvRowsMatchV1_(records,serverCsvVerification.records);
  }
  const scope=String(PropertiesService.getScriptProperties().getProperty('KANWIL_SCOPE_ID')||'').trim();
  if(!scope)throw new Error('KANWIL_SCOPE_ID_NOT_CONFIGURED');
  const contractVersion='KANWIL_PERMIT_APPLICATION_V1',parserVersion=kanwilSafeCellTextV1_(String(x.parserVersion||'browser-parser-v1').slice(0,80));
  const lock=LockService.getScriptLock();lock.waitLock(30000);
  try{
    const sheets=kanwilSheets_(ss),files=sheets.files.getDataRange().getValues(),fh=kanwilHeader_(sheets.files);
    const batchRows=sheets.batches.getDataRange().getValues(),batchHeader=kanwilHeader_(sheets.batches);
    const stagingValues=sheets.staging.getDataRange().getValues(),sh=kanwilHeader_(sheets.staging);
    const priorFileMatches=files.slice(1).filter(r=>
      String(r[fh.source_file_sha256]||'').toLowerCase()===sha&&
      String(r[fh.parser_version]||'')===parserVersion
    );
    if(priorFileMatches.length>1)throw new Error('KANWIL_FILE_IDENTITY_NOT_UNIQUE');
    if(priorFileMatches.length===1){
      const previous=priorFileMatches[0],parentMatches=batchRows.slice(1).filter(b=>
        String(b[batchHeader.batch_id]||'')===String(previous[fh.batch_id]||'')
      );
      if(parentMatches.length!==1)throw new Error('KANWIL_FILE_PARENT_BATCH_INVALID');
      const parent=parentMatches[0];
      if(String(parent[batchHeader.kanwil_scope_id]||'').trim()!==scope||
         String(parent[batchHeader.source_channel]||'').toUpperCase()!==channel)
        throw new Error('KANWIL_FILE_IDENTITY_SCOPE_OR_CHANNEL_CONFLICT');
      const priorBatchId=String(previous[fh.batch_id]||''),priorFileId=String(previous[fh.file_id]||'');
      if(!priorFileId)throw new Error('KANWIL_FILE_IDENTITY_INVALID');
      if(String(previous[fh.storage_status]||'')!=='STORED'||
         String(previous[fh.server_verified_sha256]||'').toLowerCase()!==sha||
         !String(previous[fh.drive_file_id]||'').trim())
        throw new Error('KANWIL_FILE_ARCHIVE_EVIDENCE_INCOMPLETE');
      const expectedRows=Number(previous[fh.source_row_count]),expectedSize=Number(previous[fh.source_file_size]);
      if(!Number.isSafeInteger(expectedRows)||expectedRows!==records.length||
         !Number.isSafeInteger(expectedSize)||expectedSize!==size||
         Number(previous[fh.parsed_record_count])!==records.length)
        throw new Error('KANWIL_FILE_MANIFEST_COUNT_MISMATCH');
      const expectedSourceRows=records.map((record,index)=>
        kanwilSourceRowNumberV1_(record,index));
      const retryEvidence=serverCsvVerification?serverCsvVerification.sourceEvidence:sourceEvidence;
      const retrySourceDataRowCount=tabularSource?Number(retryEvidence.sourceDataRowCount):null;
      const retryManifestSha=kanwilHashV1_({fileSha256:sha,parserVersion,
        sourceDataRowCount:retrySourceDataRowCount,parsedRecordCount:records.length,sourceRowNumbers:expectedSourceRows});
      if(String(previous[fh.source_row_manifest_sha256]||'')!==retryManifestSha||
         String(previous[fh.source_data_row_count]||'')!==(retrySourceDataRowCount===null?'':String(retrySourceDataRowCount)))
        throw new Error('KANWIL_FILE_ROW_EVIDENCE_MISMATCH');
      const persistedRows=stagingValues.slice(1).filter(row=>
        String(row[sh.file_id]||'')===priorFileId
      );
      if(persistedRows.length!==expectedRows||
         persistedRows.some(row=>String(row[sh.batch_id]||'')!==priorBatchId)||
         persistedRows.some((row,index)=>Number(row[sh.source_row_number])!==expectedSourceRows[index]))
        throw new Error('KANWIL_FILE_STAGING_MANIFEST_MISMATCH');
      try{
        kanwilVerifyDriveArchiveV1_({
          drive_file_id:String(previous[fh.drive_file_id]),
          source_file_sha256:sha,server_verified_sha256:String(previous[fh.server_verified_sha256]||''),
          source_file_size:size
        },folderId);
      }catch(archiveError){
        throw new Error('KANWIL_FILE_ARCHIVE_RECHECK_FAILED: '+String(archiveError&&archiveError.message||archiveError));
      }
      return {ok:true,batchId:priorBatchId,fileId:priorFileId,idempotent:true,archiveVerified:true,stagingRowsVerified:persistedRows.length};
    }
    const existingKeys=kanwilBuildExistingIdempotencyIndexV1_(stagingValues.slice(1),sh.idempotency_key,sh.payload_sha256);
    const recordRowsForUniqueness=sheets.records.getDataRange().getValues(),recordHeaderForUniqueness=kanwilHeader_(sheets.records);
    const committedApplicationKeys=new Set(recordRowsForUniqueness.slice(1).map(row=>kanwilApplicationNumberKeyV1_(row[recordHeaderForUniqueness.application_number])).filter(Boolean));
    const batchId=Utilities.getUuid(),fileId=Utilities.getUuid(),correlationId=Utilities.getUuid(),now=nowIso_();
    const stageRows=[],eventRows=[],seenApplications=new Set(),seenSourceRows=new Set();
    let validCount=0,invalidCount=0;
    records.forEach((record,index)=>{
      const row=record&&typeof record==='object'?record:{},sourceRow=kanwilSourceRowNumberV1_(row,index);
      if(seenSourceRows.has(sourceRow))throw new Error('KANWIL_DUPLICATE_SOURCE_ROW_NUMBER');
      seenSourceRows.add(sourceRow);
      const raw=kanwilLoosePayloadV1_(row.rawValues||row.values||row.normalizedValues||{});
      let normalized=kanwilLoosePayloadV1_(row.normalizedValues||row.values||row.rawValues||{});
      const fieldEvidence=row.fieldEvidence&&typeof row.fieldEvidence==='object'&&!Array.isArray(row.fieldEvidence)?row.fieldEvidence:{};
      if(channel==='SCREENSHOT'){
        const missingEvidence=KANWIL_APPLICATION_FIELDS_V1.filter(key=>!fieldEvidence[key]||
          !fieldEvidence[key].columnBounds||!Number.isFinite(Number(fieldEvidence[key].columnBounds.left))||
          !Number.isFinite(Number(fieldEvidence[key].columnBounds.right))||
          !Array.isArray(fieldEvidence[key].reviewFlags));
        if(missingEvidence.length)throw new Error('KANWIL_SCREENSHOT_CELL_EVIDENCE_REQUIRED: '+missingEvidence.join(','));
      }
      const descriptor=buildKanwilIdempotencyDescriptorV1({kanwilScopeId:scope,sourceFileSha256:sha,
        contractVersion,parserVersion,sourceRowNumber:sourceRow});
      if(!descriptor.ok)throw new Error(descriptor.reason);
      const key=descriptor.key;
      let errors=Array.isArray(row.validationErrors)?row.validationErrors.map(item=>typeof item==='string'?item:String(item&&item.code||'OCR_VALIDATION_REVIEW')).slice(0,50):[];
      try{normalized=kanwilPayloadV1_({values:normalized});}
      catch(error){errors.push(String(error&&error.message||error));}
      // Hash the exact server-normalized payload that is persisted below.
      const hash=kanwilHashV1_(normalized);
      if(existingKeys.has(key)){
        if(existingKeys.get(key)!==hash)throw new Error('KANWIL_IMPORT_IDEMPOTENCY_CONFLICT');
        // A normal retry is handled by the verified prior-file branch above.
        // A surviving staging key without its file manifest is an orphaned/partial transaction;
        // never skip it and create a new batch with an incomplete source manifest.
        throw new Error('KANWIL_IMPORT_ORPHAN_STAGING_IDEMPOTENCY_KEY');
      }
      errors=errors.concat(kanwilOperationalCompletenessErrorsV1_(normalized));
    const appNo=kanwilApplicationNumberKeyV1_(normalized.nomor_permohonan);
      if(appNo&&committedApplicationKeys.has(appNo))errors.push('DUPLICATE_APPLICATION_NUMBER_FINAL_RECORD');
      if(appNo&&seenApplications.has(appNo))errors.push('DUPLICATE_APPLICATION_NUMBER_IN_BATCH');
      if(appNo)seenApplications.add(appNo);
      let duplicateTrace=null;
      if(appNo){
        const match=stagingValues.slice(1).map(r=>{
          let saved={};try{saved=JSON.parse(String(r[sh.normalized_values_json]||'{}'));}catch(e){}
          if(kanwilApplicationNumberKeyV1_(saved.nomor_permohonan)!==appNo||['REJECTED','CANCELLED'].includes(String(r[sh.state]||'')))return null;
          const sameIdentity=String(saved.nama||'').trim().toLowerCase()===String(normalized.nama||'').trim().toLowerCase()
            &&String(saved.no_passport||'').trim().toUpperCase()===String(normalized.no_passport||'').trim().toUpperCase();
          const samePayload=kanwilHashV1_(saved)===hash;
          return {row:r,saved,sameIdentity,samePayload};
        }).find(Boolean);
        if(match){
          const originalFile=files.find(file=>String(file[fh.file_id]||'')===String(match.row[sh.file_id]||''))||{};
          const classification=match.samePayload?'IDENTICAL_PAYLOAD':(match.sameIdentity?'POSSIBLE_DOCUMENT_REVISION':'SAME_NUMBER_DIFFERENT_DATA');
          duplicateTrace={
            classification,
            applicationNumber:appNo,
            original:{stagingId:String(match.row[sh.staging_id]||''),applicationNumber:String(match.saved.nomor_permohonan||''),name:String(match.saved.nama||''),passport:String(match.saved.no_passport||''),
              createdAt:String(match.row[sh.created_at]||''),createdBy:String(match.row[sh.created_by]||''),
              sourceFileName:String(originalFile[fh.source_filename]||''),sourceRowNumber:Number(match.row[sh.source_row_number]||0),
              state:String(match.row[sh.state]||'')},
            incoming:{name:String(normalized.nama||''),passport:String(normalized.no_passport||''),sourceFileName:fileName,sourceRowNumber:sourceRow}
          };
          errors.push('DUPLICATE_APPLICATION_NUMBER_EXISTING');
        }
      }
      const warnings=[...(Array.isArray(row.warnings)?row.warnings:[]),...(Array.isArray(row.validationWarnings)?row.validationWarnings:[])].slice(0,100);
      const state=errors.length?'VALIDATION_REQUIRED':'REVIEW_REQUIRED';
      if(errors.length)invalidCount++;else validCount++;
      const stagingId=Utilities.getUuid();
      const valuesByKey={
        staging_id:stagingId,batch_id:batchId,file_id:fileId,source_row_number:sourceRow,idempotency_key:key,
        contract_version:contractVersion,raw_values_json:JSON.stringify(raw),normalized_values_json:JSON.stringify(normalized),
        validation_errors_json:JSON.stringify(errors),validation_warnings_json:JSON.stringify(warnings),field_evidence_json:JSON.stringify({cells:fieldEvidence,rowGeometry:row.rowGeometry||null,duplicateTrace:duplicateTrace||null}),
        review_state:'PENDING',state,payload_sha256:hash,revision:1,created_by:user.email,created_at:now,updated_at:now
      };
      stageRows.push(KANWIL_STAGING_SHEETS_V1.staging.map(k=>valuesByKey[k]??''));
      eventRows.push([Utilities.getUuid(),' ',stagingId,1,'FILE_IMPORT_ROW','',state,1,hash,user.email,
        errors.join('; ').slice(0,500),correlationId,now]);
    });
    if(!stageRows.length)return {ok:true,batchId:null,fileId:null,inserted:0,idempotent:true};
    const batchValues={
      batch_id:batchId,kanwil_scope_id:scope,source_channel:channel,contract_version:contractVersion,
      parser_version:parserVersion,source_exported_at:kanwilSafeCellTextV1_(String(x.sourceExportedAt||'')),source_authorization_ref:'',
      created_by:user.email,created_at:now,state:invalidCount?'VALIDATION_REQUIRED':'REVIEW_REQUIRED',
      file_count:1,record_count:stageRows.length,correlation_id:correlationId
    };
    const batchRow=KANWIL_STAGING_SHEETS_V1.batches.map(k=>batchValues[k]??'');
    const sourceRowNumbers=records.map((record,index)=>kanwilSourceRowNumberV1_(record,index));
    const effectiveSourceEvidence=serverCsvVerification?serverCsvVerification.sourceEvidence:sourceEvidence;
    const sourceDataRowCount=tabularSource?Number(effectiveSourceEvidence.sourceDataRowCount):null;
    const sourceEvidenceStatus=serverCsvVerification?'SERVER_VERIFIED_CSV':(tabularSource?'CLIENT_ATTESTED':'UNAVAILABLE');
    const sourceRowManifestSha256=kanwilHashV1_({fileSha256:sha,parserVersion,sourceDataRowCount,
      parsedRecordCount:records.length,sourceRowNumbers});
    const fileValues={file_id:fileId,batch_id:batchId,source_filename:fileName,source_file_sha256:sha,
      source_file_mime:mime,source_file_size:size,source_row_count:records.length,
      source_data_row_count:sourceDataRowCount===null?'':sourceDataRowCount,parsed_record_count:records.length,
      source_row_manifest_sha256:sourceRowManifestSha256,source_evidence_status:sourceEvidenceStatus,
      parser_version:parserVersion,processing_state:'PARSED',drive_file_id:'',drive_file_url:'',storage_status:'PENDING',
      server_verified_sha256:'',created_by:user.email,created_at:now};
    const fileRow=KANWIL_STAGING_SHEETS_V1.files.map(k=>fileValues[k]??'');
    const checkpoint=kanwilCheckpointV1_(sheets,['batches','files','staging','events','audit']);
    let driveFile=null;
    try{
      const blob=Utilities.newBlob(bytes,mime,fileName);
      driveFile=folder.createFile(blob);
      if(!driveFile||!driveFile.getId())throw new Error('KANWIL_DRIVE_FILE_CREATE_FAILED');
      const archivedBytes=driveFile.getBlob().getBytes();
      const archivedSha=kanwilSha256BytesV1_(archivedBytes);
      if(archivedBytes.length!==size||archivedSha!==sha)throw new Error('KANWIL_DRIVE_ARCHIVE_READBACK_MISMATCH');
      fileValues.server_verified_sha256=archivedSha;
      fileValues.drive_file_id=driveFile.getId();
      fileValues.drive_file_url=driveFile.getUrl();
      fileValues.storage_status='STORED';
      const persistedFileRow=KANWIL_STAGING_SHEETS_V1.files.map(k=>fileValues[k]??'');
      sheets.batches.appendRow(batchRow);sheets.files.appendRow(persistedFileRow);
      sheets.staging.getRange(sheets.staging.getLastRow()+1,1,stageRows.length,stageRows[0].length).setValues(stageRows);
      sheets.events.getRange(sheets.events.getLastRow()+1,1,eventRows.length,eventRows[0].length).setValues(eventRows);
      kanwilAppendAuditV1_(sheets,batchId,'','',user.email,'FILE_IMPORT','Imported '+stageRows.length+' rows; '+invalidCount+' require validation',correlationId,fileId);
    }catch(error){
      const recoveryFailures=[];
      try{kanwilRollbackV1_(sheets,checkpoint);}catch(rollbackError){
        recoveryFailures.push(String(rollbackError&&rollbackError.message||rollbackError));
      }
      if(driveFile){
        try{
          driveFile.setTrashed(true);
          if(!driveFile.isTrashed())throw new Error('DRIVE_TRASH_STATE_NOT_CONFIRMED');
        }catch(cleanupError){
          recoveryFailures.push('DRIVE_FILE_CLEANUP_FAILED fileId='+driveFile.getId()+': '+String(cleanupError&&cleanupError.message||cleanupError));
        }
      }
      if(recoveryFailures.length)
        throw new Error('KANWIL_IMPORT_RECOVERY_REQUIRED: '+String(error&&error.message||error)+'; '+recoveryFailures.join(' | '));
      throw new Error('KANWIL_IMPORT_WRITE_FAILED_ROLLED_BACK: '+String(error&&error.message||error));
    }
    return {ok:true,batchId,fileId,driveFileId:driveFile.getId(),driveFileUrl:driveFile.getUrl(),storageStatus:'STORED',serverVerifiedSha256:sha,inserted:stageRows.length,validCount,invalidCount,state:invalidCount?'VALIDATION_REQUIRED':'REVIEW_REQUIRED',sourceEvidenceStatus,sourceDataRowCount:sourceDataRowCount===null?null:sourceDataRowCount,parsedRecordCount:records.length,sourceRowManifestSha256};
  }finally{lock.releaseLock();}
}
function kanwilLoosePayloadV1_(input){
  const x=input&&typeof input==='object'&&!Array.isArray(input)?input:{},out={};
  KANWIL_APPLICATION_FIELDS_V1.forEach(key=>{
    const value=x[key]===undefined||x[key]===null?'':String(x[key]).trim();
    if(value.length>500)throw new Error('KANWIL_FIELD_TOO_LONG: '+key);
    out[key]=value||null;
  });
  return out;
}

function kanwilAuditSensitiveReadV1_(source,returnedRows,totalRows,filters){
  const f=filters&&typeof filters==='object'?filters:{};
  const filterKeys=['state','limit','page','periodMode','periodMonth','periodYear','fromDate','toDate','layanan',
    'kategori_produk','jenis_produk','kebangsaan','tujuan','posisi_permohonan','status_permohonan','search']
    .filter(key=>f[key]!==undefined&&f[key]!==null&&String(f[key]).trim()!=='');
  const details={
    source:String(source||'KANWIL'),
    returnedRows:Math.max(0,Number(returnedRows)||0),
    totalRows:Math.max(0,Number(totalRows)||0),
    filterKeys,
    searchApplied:Boolean(String(f.search||'').trim()),
    periodMode:String(f.periodMode||'').trim().toUpperCase()||null
  };
  // Never persist search terms, names, passport numbers, or raw filter values in the audit record.
  appendAudit_('KANWIL_SENSITIVE_READ',details.source,'',details.returnedRows,'SUCCESS',JSON.stringify(details));
}
function listKanwilApplications(filters){
  requireBackOfficeAccess_();const ss=kanwilRequireReady_(),sheets=kanwilSheets_(ss),f=filters||{};
  const scope=String(PropertiesService.getScriptProperties().getProperty('KANWIL_SCOPE_ID')||'').trim();
  if(!scope)throw new Error('KANWIL_SCOPE_ID_NOT_CONFIGURED');
  const scopedBatchIds=new Set(kanwilRowsAsObjectsV1_(sheets.batches)
    .filter(batch=>String(batch.kanwil_scope_id||'').trim()===scope)
    .map(batch=>String(batch.batch_id||'')));
  const h=kanwilHeader_(sheets.staging),allValues=sheets.staging.getDataRange().getValues();
  const values=allValues.length?[allValues[0],...allValues.slice(1).filter(row=>scopedBatchIds.has(String(row[h.batch_id]||'')))]:[];
  if(values.length<2){kanwilAuditSensitiveReadV1_('KANWIL_STAGING',0,0,f);return {ok:true,rows:[]};}
  const files=kanwilRowsAsObjectsV1_(sheets.files).filter(file=>scopedBatchIds.has(String(file.batch_id||'')));
  const fileById=new Map(files.map(file=>[String(file.file_id||''),file]));
  const status=String(f.state||'').trim().toUpperCase();
  const rawLimit=f.limit===undefined||f.limit===null||String(f.limit).trim()===''?100:Number(f.limit);
  if(!Number.isSafeInteger(rawLimit)||rawLimit<1||rawLimit>200)throw new Error('KANWIL_STAGING_PAGE_LIMIT_INVALID');
  const limit=rawLimit;
  const rows=values.slice(1).filter(r=>r[h.staging_id]&&(status?String(r[h.state]).toUpperCase()===status:!['REJECTED','CANCELLED'].includes(String(r[h.state]).toUpperCase())))
    .slice(-limit).reverse().map(r=>{
      kanwilAssertStagingScopeV1_(sheets,r,h);
      const evidence=JSON.parse(String(r[h.field_evidence_json]||'{}')),file=fileById.get(String(r[h.file_id]||''))||{};
      const normalized=JSON.parse(String(r[h.normalized_values_json]||'{}'));
      let duplicateTrace=evidence.duplicateTrace||null;
      const storedErrors=JSON.parse(String(r[h.validation_errors_json]||'[]'));
      if(!duplicateTrace&&storedErrors.includes('DUPLICATE_APPLICATION_NUMBER_EXISTING')){
        const original=values.slice(1).find(candidate=>{
          if(String(candidate[h.staging_id]||'')===String(r[h.staging_id]||'')||['REJECTED','CANCELLED'].includes(String(candidate[h.state]||'')))return false;
          try{return kanwilApplicationNumberKeyV1_(JSON.parse(String(candidate[h.normalized_values_json]||'{}')).nomor_permohonan)===kanwilApplicationNumberKeyV1_(normalized.nomor_permohonan);}catch(error){return false;}
        });
        if(original){
          const originalPayload=JSON.parse(String(original[h.normalized_values_json]||'{}'));
          const originalFile=fileById.get(String(original[h.file_id]||''))||{};
          const sameIdentity=String(originalPayload.nama||'').trim().toLowerCase()===String(normalized.nama||'').trim().toLowerCase()
            &&String(originalPayload.no_passport||'').trim().toUpperCase()===String(normalized.no_passport||'').trim().toUpperCase();
          const samePayload=kanwilHashV1_(originalPayload)===kanwilHashV1_(normalized);
          duplicateTrace={classification:samePayload?'IDENTICAL_PAYLOAD':(sameIdentity?'POSSIBLE_DOCUMENT_REVISION':'SAME_NUMBER_DIFFERENT_DATA'),
            applicationNumber:String(normalized.nomor_permohonan||''),
            original:{stagingId:String(original[h.staging_id]||''),applicationNumber:String(originalPayload.nomor_permohonan||''),
              name:String(originalPayload.nama||''),passport:String(originalPayload.no_passport||''),createdAt:String(original[h.created_at]||''),
              createdBy:String(original[h.created_by]||''),sourceFileName:String(originalFile.source_filename||''),
              sourceRowNumber:Number(original[h.source_row_number]||0),state:String(original[h.state]||'')},
            incoming:{name:String(normalized.nama||''),passport:String(normalized.no_passport||''),sourceFileName:String(file.source_filename||''),
              sourceRowNumber:Number(r[h.source_row_number]||0)}};
        }
      }
      return {stagingId:String(r[h.staging_id]),batchId:String(r[h.batch_id]),
        sourceRowNumber:Number(r[h.source_row_number]),state:String(r[h.state]),reviewState:String(r[h.review_state]),
        revision:Number(r[h.revision]),values:JSON.parse(String(r[h.normalized_values_json]||'{}')),
        validationErrors:Array.from(new Set(JSON.parse(String(r[h.validation_errors_json]||'[]')).concat(kanwilOperationalCompletenessErrorsV1_(JSON.parse(String(r[h.normalized_values_json]||'{}')))))),
        validationWarnings:JSON.parse(String(r[h.validation_warnings_json]||'[]')),
        fieldEvidence:evidence.cells||evidence,rowGeometry:evidence.rowGeometry||null,duplicateTrace,
        sourceFileName:String(file.source_filename||''),sourceFileUrl:String(file.drive_file_url||''),
        sourceFileSha256:String(file.server_verified_sha256||file.source_file_sha256||''),
        createdBy:String(r[h.created_by]),createdAt:String(r[h.created_at])};
    });
  kanwilAuditSensitiveReadV1_('KANWIL_STAGING',rows.length,rows.length,f);
  return {ok:true,rows};
}
function kanwilRowsAsObjectsV1_(sheet){
  const values=sheet.getDataRange().getValues();
  if(!values.length)return [];
  const headers=values[0].map(String);
  return values.slice(1).filter(row=>row.some(value=>value!==''&&value!==null))
    .map(row=>Object.fromEntries(headers.map((key,index)=>[key,row[index]])));
}
function kanwilBatchHistoryMismatchesV1_(batchId,stageRows,allStaging,records,events,revisions,audit){
  const mismatches=[];
  const add=(code,stagingId,details)=>mismatches.push({code,stagingId:String(stagingId||''),details});
  const recordRows=(records||[]).filter(row=>stageRows.some(stage=>String(stage.staging_id||'')===String(row.source_staging_id||'')));
  const globalStageCounts=new Map();
  (allStaging||[]).forEach(row=>{const id=String(row.staging_id||'');if(id)globalStageCounts.set(id,(globalStageCounts.get(id)||0)+1);});
  stageRows.forEach(stage=>{
    const id=String(stage.staging_id||''),state=String(stage.state||''),revision=Math.max(1,Number(stage.revision)||1);
    if(!id){add('STAGING_ID_MISSING','', 'Staging row has no immutable staging_id.');return;}
    if((globalStageCounts.get(id)||0)!==1)add('STAGING_ID_NOT_GLOBALLY_UNIQUE',id,'staging_id must be unique across all batches, not only within this batch.');
    const stageEvents=(events||[]).filter(row=>String(row.staging_id||'')===id);
    const seq=stageEvents.map(row=>Number(row.event_sequence)).sort((a,b)=>a-b);
    if(seq.some((value,index)=>!Number.isSafeInteger(value)||value!==index+1))
      add('EVENT_SEQUENCE_GAP_OR_DUPLICATE',id,'Event sequence must be contiguous and unique from 1.');
    const stageRevisions=(revisions||[]).filter(row=>String(row.staging_id||'')===id);
    const revisionNumbers=stageRevisions.map(row=>Number(row.revision)).sort((a,b)=>a-b);
    if(new Set(revisionNumbers).size!==revisionNumbers.length||
       revisionNumbers.length!==revision-1||
       revisionNumbers.some((value,index)=>!Number.isSafeInteger(value)||value!==index+2))
      add('REVISION_HISTORY_SEQUENCE_MISMATCH',id,'Revision history must contain exactly one row for every revision from 2 through current revision.');
    const linked=recordRows.filter(row=>String(row.source_staging_id||'')===id);
    const commitEvents=stageEvents.filter(row=>['COMMIT','REVISE_COMMIT','OWNER_OVERRIDE_COMMIT'].includes(String(row.event_type||'')));
    if(state==='COMMITTED'){
      if(linked.length!==1)add('COMMITTED_RECORD_CARDINALITY',id,'Committed staging must link to exactly one final record.');
      const terminal=commitEvents.slice().sort((a,b)=>Number(b.event_sequence)-Number(a.event_sequence))[0];
      if(commitEvents.length!==1||!terminal)add('COMMIT_EVENT_CARDINALITY',id,'Committed staging must have exactly one terminal commit event.');
      if(linked.length===1&&terminal){
        const record=linked[0];
        if(String(terminal.record_id||'')!==String(record.record_id||'')||
           Number(terminal.revision)!==revision||
           String(terminal.payload_sha256||'')!==String(stage.payload_sha256||''))
          add('COMMIT_EVENT_RECORD_EVIDENCE_MISMATCH',id,'Commit event does not match final record and current staging evidence.');
        if(!String(terminal.correlation_id||'').trim()||
           String(record.correlation_id||'')!==String(terminal.correlation_id||''))
          add('COMMIT_RECORD_CORRELATION_MISMATCH',id,'Final record and terminal commit event must share the same non-empty transaction correlation ID.');
        if(Number(record.current_revision)!==revision||
           String(record.current_payload_sha256||'')!==String(stage.payload_sha256||''))
          add('FINAL_RECORD_REVISION_HASH_MISMATCH',id,'Final record current revision/hash does not match the approved staging revision/hash.');
        let finalPayload=null;
        try{finalPayload=kanwilPayloadV1_({values:JSON.parse(String(record.current_payload_json||'{}'))});}
        catch(error){add('FINAL_RECORD_PAYLOAD_INVALID',id,'Final record payload JSON is invalid or does not satisfy the canonical payload contract.');}
        if(finalPayload&&kanwilHashV1_(finalPayload)!==String(stage.payload_sha256||''))
          add('FINAL_RECORD_PAYLOAD_HASH_MISMATCH',id,'Canonical final record payload does not match the approved staging payload hash.');
        if(finalPayload&&kanwilApplicationNumberKeyV1_(record.application_number)!==kanwilApplicationNumberKeyV1_(finalPayload.nomor_permohonan))
          add('FINAL_RECORD_APPLICATION_NUMBER_MISMATCH',id,'Final record application number does not match its canonical payload.');
        const approvalType=String(terminal.event_type||'')==='REVISE_COMMIT'?'REVISE_APPROVE':
          (String(terminal.event_type||'')==='OWNER_OVERRIDE_COMMIT'?'OWNER_OVERRIDE_APPROVE':'REVIEW_APPROVE');
        const approvals=stageEvents.filter(row=>String(row.event_type||'')===approvalType&&
          String(row.to_state||'')==='APPROVED'&&Number(row.revision)===revision&&
          String(row.payload_sha256||'')===String(stage.payload_sha256||'')&&
          String(row.correlation_id||'')===String(terminal.correlation_id||'')&&
          Number(row.event_sequence)<Number(terminal.event_sequence));
        if(approvals.length!==1)
          add('P0','COMMIT_APPROVAL_EVIDENCE_MISSING_OR_AMBIGUOUS','event',id,'Terminal commit must have exactly one preceding approval for the same revision and payload hash.','Freeze downstream use and reconcile approval actor, revision, payload hash, and event ordering before any repair.');
        const correlated=(audit||[]).filter(row=>String(row.staging_id||'')===id&&
          String(row.record_id||'')===String(record.record_id||'')&&
          String(row.correlation_id||'')===String(terminal.correlation_id||'')&&
          String(row.action||'')===String(terminal.event_type||''));
        if(correlated.length!==1)add('COMMIT_AUDIT_CORRELATION_MISMATCH',id,'Terminal commit event must have exactly one matching audit record.');
      }
    }else if(linked.length||commitEvents.length)
      add('NONCOMMITTED_FINALIZATION_EVIDENCE',id,'Non-committed staging has a final record or terminal commit event.');
  });
  return mismatches;
}
function kanwilBuildBatchReconciliationV1_(batch,files,staging,records,events,revisions,audit){
  const batchId=String(batch.batch_id||''),fileRows=(files||[]).filter(row=>String(row.batch_id||'')===batchId);
  const stageRows=(staging||[]).filter(row=>String(row.batch_id||'')===batchId);
  const globalFileIdCounts=new Map(),globalFileContentCounts=new Map(),globalDriveIdCounts=new Map();
  (files||[]).forEach(row=>{
    const fileId=String(row.file_id||'');
    if(fileId)globalFileIdCounts.set(fileId,(globalFileIdCounts.get(fileId)||0)+1);
    const driveId=String(row.drive_file_id||'');
    if(driveId)globalDriveIdCounts.set(driveId,(globalDriveIdCounts.get(driveId)||0)+1);
    const digest=String(row.source_file_sha256||'').toLowerCase(),parser=String(row.parser_version||'');
    if(digest&&parser){const key=digest+'|'+parser;globalFileContentCounts.set(key,(globalFileContentCounts.get(key)||0)+1);}
  });
  const stageIds=new Set(),duplicateStagingIds=[];
  stageRows.forEach(row=>{const id=String(row.staging_id||'');if(stageIds.has(id))duplicateStagingIds.push(id);stageIds.add(id);});
  const fileIds=new Set(fileRows.map(row=>String(row.file_id||'')));
  const sourceRowsExpected=fileRows.length
    ?fileRows.reduce((sum,row)=>sum+Math.max(0,Number(row.source_data_row_count!==''&&row.source_data_row_count!==undefined?row.source_data_row_count:row.source_row_count)||0),0)
    :Math.max(0,Number(batch.record_count)||0);
  const parsedRows=fileRows.length
    ?fileRows.reduce((sum,row)=>sum+Math.max(0,Number(row.parsed_record_count!==''&&row.parsed_record_count!==undefined?row.parsed_record_count:row.source_row_count)||0),0)
    :stageRows.length;
  const validRows=stageRows.filter(row=>{try{return JSON.parse(String(row.validation_errors_json||'[]')).length===0;}catch(error){return false;}}).length;
  const invalidRows=stageRows.length-validRows;
  const countState=state=>stageRows.filter(row=>String(row.state||'')===state).length;
  const committedStageRows=countState('COMMITTED');
  const committedRecords=(records||[]).filter(row=>stageIds.has(String(row.source_staging_id||'')));
  const mismatches=[];
  if(fileRows.length!==Math.max(0,Number(batch.file_count)||0))mismatches.push({code:'FILE_COUNT_MISMATCH',expected:Number(batch.file_count)||0,observed:fileRows.length});
  if(stageRows.length!==Math.max(0,Number(batch.record_count)||0))mismatches.push({code:'BATCH_RECORD_COUNT_MISMATCH',expected:Number(batch.record_count)||0,observed:stageRows.length});
  if(sourceRowsExpected!==stageRows.length)mismatches.push({code:'SOURCE_TO_STAGING_COUNT_MISMATCH',expected:sourceRowsExpected,observed:stageRows.length});
  fileRows.forEach(file=>{
    const fileId=String(file.file_id||''),digest=String(file.source_file_sha256||'').toLowerCase(),parser=String(file.parser_version||'');
    if(!fileId||(globalFileIdCounts.get(fileId)||0)!==1)
      mismatches.push({code:'FILE_ID_NOT_GLOBALLY_UNIQUE',fileId:fileId||'(blank)',observed:globalFileIdCounts.get(fileId)||0});
    if(digest&&parser&&(globalFileContentCounts.get(digest+'|'+parser)||0)!==1)
      mismatches.push({code:'DUPLICATE_SOURCE_FILE_IDENTITY',fileId,sourceFileSha256:digest,parserVersion:parser,
        observed:globalFileContentCounts.get(digest+'|'+parser)});
    const driveId=String(file.drive_file_id||'');
    if(String(file.storage_status||'')!=='STORED'||!driveId)
      mismatches.push({code:'DRIVE_ARCHIVE_METADATA_INCOMPLETE',fileId,storageStatus:String(file.storage_status||''),driveFileId:driveId});
    if(driveId&&(globalDriveIdCounts.get(driveId)||0)!==1)
      mismatches.push({code:'DRIVE_FILE_ID_NOT_GLOBALLY_UNIQUE',fileId,driveFileId:driveId,observed:globalDriveIdCounts.get(driveId)});
    if(!digest||String(file.server_verified_sha256||'').toLowerCase()!==digest)
      mismatches.push({code:'DRIVE_SERVER_HASH_METADATA_MISMATCH',fileId,sourceFileSha256:digest,serverVerifiedSha256:String(file.server_verified_sha256||'')});
  });
  fileRows.forEach(file=>{
    const fileStages=stageRows.filter(row=>String(row.file_id||'')===String(file.file_id||''));
    const observed=fileStages.length;
    const parsedExpected=Math.max(0,Number(file.parsed_record_count!==''&&file.parsed_record_count!==undefined?file.parsed_record_count:file.source_row_count)||0);
    const sourceExpectedRaw=file.source_data_row_count;
    const sourceExpected=sourceExpectedRaw===''||sourceExpectedRaw===undefined||sourceExpectedRaw===null?null:Number(sourceExpectedRaw);
    if(sourceExpected!==null&&Number.isFinite(sourceExpected)&&sourceExpected!==parsedExpected)
      mismatches.push({code:'SOURCE_TO_PARSER_COUNT_MISMATCH',fileId:String(file.file_id||''),expected:sourceExpected,observed:parsedExpected});
    if(observed!==parsedExpected)mismatches.push({code:'PARSER_TO_STAGING_COUNT_MISMATCH',fileId:String(file.file_id||''),expected:parsedExpected,observed});
    const tabularChannel=String(batch.source_channel||'').toUpperCase();
    const expectedEvidenceStatus=tabularChannel==='CSV'?'SERVER_VERIFIED_CSV':'CLIENT_ATTESTED';
    if(['CSV','EXCEL'].includes(tabularChannel)&&String(file.source_evidence_status||'')===expectedEvidenceStatus){
      const sourceRowNumbers=fileStages.map(row=>Number(row.source_row_number));
      const uniqueSourceRows=new Set(sourceRowNumbers);
      if(sourceRowNumbers.some(value=>!Number.isSafeInteger(value)||value<1)||uniqueSourceRows.size!==sourceRowNumbers.length)
        mismatches.push({code:'SOURCE_ROW_IDENTITY_INVALID_OR_DUPLICATE',fileId:String(file.file_id||''),observed:sourceRowNumbers});
      const manifest=kanwilHashV1_({fileSha256:String(file.source_file_sha256||''),parserVersion:String(file.parser_version||''),
        sourceDataRowCount:sourceExpected,parsedRecordCount:parsedExpected,sourceRowNumbers});
      if(manifest!==String(file.source_row_manifest_sha256||''))
        mismatches.push({code:'SOURCE_ROW_MANIFEST_MISMATCH',fileId:String(file.file_id||''),expected:String(file.source_row_manifest_sha256||''),observed:manifest});
    }else if(['CSV','EXCEL'].includes(tabularChannel)){
      mismatches.push({code:'SOURCE_EVIDENCE_UNAVAILABLE',fileId:String(file.file_id||'')});
    }
  });
  const orphanFileRows=stageRows.filter(row=>fileRows.length?!fileIds.has(String(row.file_id||'')):!!row.file_id);
  if(orphanFileRows.length)mismatches.push({code:'STAGING_FILE_REFERENCE_ORPHAN',count:orphanFileRows.length});
  if(duplicateStagingIds.length)mismatches.push({code:'DUPLICATE_STAGING_ID',ids:duplicateStagingIds});
  if(committedStageRows!==committedRecords.length)mismatches.push({code:'COMMIT_RECORD_COUNT_MISMATCH',expected:committedStageRows,observed:committedRecords.length});
  mismatches.push(...kanwilBatchHistoryMismatchesV1_(batchId,stageRows,staging,records,events,revisions,audit));
  const snapshot={
    batchId,sourceRowsExpected,parsedRows,stagedRows:stageRows.length,validRows,invalidRows,
    reviewRequiredRows:countState('REVIEW_REQUIRED')+countState('VALIDATION_REQUIRED'),
    approvedRows:countState('APPROVED'),rejectedRows:countState('REJECTED'),
    committedRows:committedStageRows,fileCountExpected:Math.max(0,Number(batch.file_count)||0),
    fileCountObserved:fileRows.length,mismatches
  };
  return {status:mismatches.length?'MISMATCH':'PASS',...snapshot,snapshotSha256:kanwilHashV1_(snapshot)};
}
function kanwilVerifyDriveArchiveV1_(file,expectedFolderId){
  const fileId=String(file&&file.drive_file_id||'').trim(),expectedHash=String(file&&file.source_file_sha256||'').toLowerCase();
  const folderId=String(expectedFolderId||'').trim();
  if(!fileId||!expectedHash||!folderId)throw new Error('KANWIL_DRIVE_ARCHIVE_METADATA_INCOMPLETE');
  if(!/^[a-f0-9]{64}$/.test(expectedHash))throw new Error('KANWIL_DRIVE_ARCHIVE_HASH_INVALID');
  const folder=DriveApp.getFolderById(folderId);
  if(!folder||String(folder.getId())!==folderId)throw new Error('KANWIL_DRIVE_FOLDER_IDENTITY_MISMATCH');
  if(folder.isTrashed())throw new Error('KANWIL_DRIVE_ARCHIVE_FOLDER_TRASHED');
  const folderAccess=folder.getSharingAccess();
  if(folderAccess===DriveApp.Access.ANYONE||folderAccess===DriveApp.Access.ANYONE_WITH_LINK)
    throw new Error('KANWIL_DRIVE_ARCHIVE_INHERITED_PUBLIC_SHARING_FORBIDDEN');
  const archived=DriveApp.getFileById(fileId);
  if(!archived||String(archived.getId())!==fileId)throw new Error('KANWIL_DRIVE_FILE_IDENTITY_MISMATCH');
  if(archived.isTrashed())throw new Error('KANWIL_DRIVE_ARCHIVE_TRASHED');
  const sharingAccess=archived.getSharingAccess();
  if(sharingAccess===DriveApp.Access.ANYONE||sharingAccess===DriveApp.Access.ANYONE_WITH_LINK)
    throw new Error('KANWIL_DRIVE_ARCHIVE_PUBLIC_SHARING_FORBIDDEN');
  const bytes=archived.getBlob().getBytes(),actualHash=kanwilSha256BytesV1_(bytes);
  if(bytes.length!==Number(file.source_file_size)||actualHash!==expectedHash||
     String(file.server_verified_sha256||'').toLowerCase()!==actualHash)
    throw new Error('KANWIL_DRIVE_ARCHIVE_CONTENT_MISMATCH');
  const parents=archived.getParents(),parentIds=[];
  while(parents.hasNext())parentIds.push(String(parents.next().getId()));
  if(parentIds.length!==1||parentIds[0]!==folderId)
    throw new Error('KANWIL_DRIVE_ARCHIVE_PARENT_FOLDER_MISMATCH');
  return {verified:true,fileId,driveFileId:fileId,size:bytes.length,sha256:actualHash,parentFolderId:folderId};
}
function reconcileKanwilBatch(batchId){
  const user=requireBackOfficeAccess_(),ss=kanwilRequireReady_(),id=String(batchId||'').trim();
  if(!id)throw new Error('KANWIL_RECONCILIATION_BATCH_REQUIRED');
  const lock=LockService.getScriptLock();lock.waitLock(30000);
  try{
    const sheets=kanwilSheets_(ss),batchRows=kanwilRowsAsObjectsV1_(sheets.batches);
    const matches=batchRows.filter(row=>String(row.batch_id||'')===id);
    if(matches.length!==1)throw new Error(matches.length?'KANWIL_BATCH_ID_NOT_UNIQUE':'KANWIL_BATCH_NOT_FOUND');
    const scope=String(PropertiesService.getScriptProperties().getProperty('KANWIL_SCOPE_ID')||'').trim();
    if(!scope)throw new Error('KANWIL_SCOPE_ID_NOT_CONFIGURED');
    if(String(matches[0].kanwil_scope_id||'').trim()!==scope)throw new Error('KANWIL_BATCH_SCOPE_MISMATCH');
    const allFiles=kanwilRowsAsObjectsV1_(sheets.files),batchFiles=allFiles.filter(row=>String(row.batch_id||'')===id);
    const result=kanwilBuildBatchReconciliationV1_(matches[0],allFiles,
      kanwilRowsAsObjectsV1_(sheets.staging),kanwilRowsAsObjectsV1_(sheets.records),
      kanwilRowsAsObjectsV1_(sheets.events),kanwilRowsAsObjectsV1_(sheets.revisions),kanwilRowsAsObjectsV1_(sheets.audit));
    const driveFolderId=String(PropertiesService.getScriptProperties().getProperty('KANWIL_DRIVE_FOLDER_ID')||'').trim();
    if(!driveFolderId)result.mismatches.push({code:'DRIVE_ARCHIVE_FOLDER_NOT_CONFIGURED'});
    else batchFiles.forEach(file=>{try{kanwilVerifyDriveArchiveV1_(file,driveFolderId);}catch(error){
      result.mismatches.push({code:'DRIVE_ARCHIVE_RUNTIME_VERIFICATION_FAILED',fileId:String(file.file_id||''),
        driveFileId:String(file.drive_file_id||''),reason:String(error&&error.message||error)});
    }});
    result.status=result.mismatches.length?'MISMATCH':'PASS';
    const snapshotForHash={batchId:result.batchId,sourceRowsExpected:result.sourceRowsExpected,parsedRows:result.parsedRows,
      stagedRows:result.stagedRows,validRows:result.validRows,invalidRows:result.invalidRows,
      reviewRequiredRows:result.reviewRequiredRows,approvedRows:result.approvedRows,rejectedRows:result.rejectedRows,
      committedRows:result.committedRows,fileCountExpected:result.fileCountExpected,fileCountObserved:result.fileCountObserved,
      mismatches:result.mismatches};
    result.snapshotSha256=kanwilHashV1_(snapshotForHash);
    const reconciliationId=Utilities.getUuid(),correlationId=Utilities.getUuid(),createdAt=nowIso_();
    const checkpoint=kanwilCheckpointV1_(sheets,['reconciliations','audit']);
    try{
      sheets.reconciliations.appendRow([
        reconciliationId,id,result.status,result.sourceRowsExpected,result.parsedRows,result.stagedRows,
        result.validRows,result.invalidRows,result.reviewRequiredRows,result.approvedRows,result.rejectedRows,
        result.committedRows,result.fileCountExpected,result.fileCountObserved,JSON.stringify(result.mismatches),
        result.snapshotSha256,user.email,createdAt,correlationId
      ]);
      kanwilAppendAuditV1_(sheets,id,'','',user.email,'BATCH_RECONCILIATION',
        result.status+'; '+result.mismatches.length+' mismatch(es)',correlationId);
    }catch(error){
      const recoveryFailures=[];
      try{kanwilRollbackV1_(sheets,checkpoint);}catch(rollbackError){recoveryFailures.push(String(rollbackError&&rollbackError.message||rollbackError));}
      if(recoveryFailures.length)throw kanwilRecoveryErrorV1_('KANWIL_RECONCILIATION_RECOVERY_REQUIRED',error,recoveryFailures);
      throw new Error('KANWIL_RECONCILIATION_WRITE_FAILED_ROLLED_BACK: '+String(error&&error.message||error));
    }
    return {ok:true,reconciliationId,batchId:id,...result,createdAt,canonicalWrites:false};
  }finally{lock.releaseLock();}
}

/**
 * Read-only recovery diagnostics. This function never repairs, deletes, or rewrites
 * staging data; it returns findings and operator-reviewed next steps only.
 */
function kanwilBuildRecoveryInspectionV1_(batch,files,staging,records,events,revisions,audit){
  const batchId=String(batch.batch_id||'');
  const fileRows=(files||[]).filter(row=>String(row.batch_id||'')===batchId);
  const stageRows=(staging||[]).filter(row=>String(row.batch_id||'')===batchId);
  const stageById=new Map(),findings=[];
  const add=(severity,code,entityType,entityId,details,recommendedAction)=>
    findings.push({severity,code,entityType,entityId:String(entityId||''),details,recommendedAction});
  stageRows.forEach(row=>{
    const id=String(row.staging_id||'');
    if(!id)add('P0','STAGING_ID_MISSING','staging',batchId,'A staging row has no staging_id.','Quarantine the affected batch and reconcile its source evidence before any manual repair.');
    else if(stageById.has(id))add('P0','DUPLICATE_STAGING_ID','staging',id,'More than one staging row uses the same staging_id.','Do not commit either row; preserve both rows and resolve identity with owner-reviewed evidence.');
    else stageById.set(id,row);
  });
  const fileIds=new Set(fileRows.map(row=>String(row.file_id||'')).filter(Boolean));
  stageRows.forEach(row=>{
    const fileId=String(row.file_id||'');
    if(fileRows.length&&(!fileId||!fileIds.has(fileId)))add('P1','STAGING_FILE_REFERENCE_ORPHAN','staging',row.staging_id,'Staging row references a missing or blank file_id.','Compare the original uploaded file and batch audit before restoring the file reference.');
  });
  const fileIdsSeen=new Set(),driveIdsSeen=new Set();
  const globalDriveCounts=new Map();
  (files||[]).forEach(row=>{const driveId=String(row.drive_file_id||'');if(driveId)globalDriveCounts.set(driveId,(globalDriveCounts.get(driveId)||0)+1);});
  fileRows.forEach(row=>{
    const id=String(row.file_id||''),driveId=String(row.drive_file_id||''),sourceHash=String(row.source_file_sha256||'').toLowerCase(),serverHash=String(row.server_verified_sha256||'').toLowerCase();
    if(!id||fileIdsSeen.has(id))add('P0','FILE_ID_MISSING_OR_DUPLICATE','file',id||batchId,'File identity is blank or duplicated within the batch.','Stop intake finalization and verify file identity against its SHA-256 and parent batch.');
    fileIdsSeen.add(id);
    if(!driveId||String(row.storage_status||'')!=='STORED')
      add('P1','DRIVE_ARCHIVE_METADATA_INCOMPLETE','file',id,'Drive archive ID or STORED status is missing.','Do not recreate or relink the archive automatically; verify the original upload and storage audit first.');
    if(driveId&&(driveIdsSeen.has(driveId)||(globalDriveCounts.get(driveId)||0)!==1))
      add('P0','DRIVE_FILE_ID_COLLISION','file',id,'Drive file ID is reused by more than one file metadata row.','Freeze archive operations and resolve the collision using Drive metadata and immutable hashes.');
    if(driveId)driveIdsSeen.add(driveId);
    if(!sourceHash||sourceHash!==serverHash)
      add('P0','DRIVE_SERVER_HASH_MISMATCH','file',id,'Server-verified SHA-256 does not match the source file SHA-256.','Preserve the archive and source metadata; perform a controlled byte-level verification before any repair.');
    if(!Number.isSafeInteger(Number(row.source_file_size))||Number(row.source_file_size)<0)
      add('P1','DRIVE_ARCHIVE_SIZE_INVALID','file',id,'Persisted source file size is missing or invalid.','Verify archive size against the original upload before updating metadata.');
    if(['CSV','EXCEL'].includes(String(batch.source_channel||'').toUpperCase())){
      const sourceRaw=row.source_data_row_count,parsedRaw=row.parsed_record_count;
      const sourceCount=Number(sourceRaw),parsedCount=Number(parsedRaw);
      if(sourceRaw===''||sourceRaw===null||sourceRaw===undefined||parsedRaw===''||parsedRaw===null||parsedRaw===undefined||
         String(row.source_evidence_status||'')!==(String(batch.source_channel||'').toUpperCase()==='CSV'?'SERVER_VERIFIED_CSV':'CLIENT_ATTESTED')||!Number.isSafeInteger(sourceCount)||!Number.isSafeInteger(parsedCount))
        add('P1','SOURCE_EVIDENCE_MISSING','file',id,'Tabular source lacks complete client-attested source-row evidence.','Re-run parsing from the original file using the reviewed parser and preserve the source file hash.');
      if(Number.isFinite(sourceCount)&&Number.isFinite(parsedCount)&&sourceCount!==parsedCount)
        add('P0','SOURCE_TO_PARSER_COUNT_DRIFT','file',id,'Source data-row count '+sourceCount+' differs from parsed record count '+parsedCount+'.','Quarantine this file batch and inspect parser omissions before review or commit.');
      if(String(row.source_evidence_status||'')===(String(batch.source_channel||'').toUpperCase()==='CSV'?'SERVER_VERIFIED_CSV':'CLIENT_ATTESTED')){
        const fileStages=stageRows.filter(stage=>String(stage.file_id||'')===id);
        const sourceRowNumbers=fileStages.map(stage=>Number(stage.source_row_number));
        const uniqueSourceRows=new Set(sourceRowNumbers);
        if(sourceRowNumbers.some(value=>!Number.isSafeInteger(value)||value<1)||uniqueSourceRows.size!==sourceRowNumbers.length)
          add('P0','SOURCE_ROW_IDENTITY_INVALID_OR_DUPLICATE','file',id,'Persisted source row numbers must be unique positive safe integers.','Preserve source and staging evidence; reconcile row identities against the archived source before any repair.');
        const manifest=kanwilHashV1_({fileSha256:String(row.source_file_sha256||''),parserVersion:String(row.parser_version||''),
          sourceDataRowCount:sourceCount,parsedRecordCount:parsedCount,sourceRowNumbers});
        if(manifest!==String(row.source_row_manifest_sha256||''))
          add('P0','SOURCE_ROW_MANIFEST_DRIFT','file',id,'Persisted source-row identities no longer match the intake manifest checksum.','Preserve the file and staging rows; compare source row numbers and original file checksum before controlled repair.');
      }
    }
  });
  const allStageIds=new Set((staging||[]).map(row=>String(row.staging_id||'')).filter(Boolean));
  const globalStagesById=new Map();
  (staging||[]).forEach(row=>{const id=String(row.staging_id||'');if(!id)return;const list=globalStagesById.get(id)||[];list.push(row);globalStagesById.set(id,list);});
  const batchRevisions=(revisions||[]).filter(row=>{
    const stage=stageById.get(String(row.staging_id||''));return !!stage;
  });
  const revisionsByStage=new Map();
  (revisions||[]).forEach(row=>{
    const id=String(row.staging_id||'');
    if(!allStageIds.has(id))add('P1','REVISION_STAGING_ORPHAN','revision',row.revision_id,'Revision history references a staging_id that does not exist.','Preserve the revision row and investigate the missing staging identity; do not recreate it automatically.');
    if(stageById.has(id)){
      const list=revisionsByStage.get(id)||[];list.push(row);revisionsByStage.set(id,list);
    }
  });
  revisionsByStage.forEach((rows,id)=>{
    const nums=rows.map(row=>Number(row.revision)).sort((a,b)=>a-b);
    if(new Set(nums).size!==nums.length)add('P0','REVISION_NUMBER_DUPLICATE','revision',id,'Revision history contains duplicate revision numbers.','Freeze further corrections and compare revision payload hashes with the current staging row.');
    const stage=stageById.get(id),current=Number(stage.revision||1);
    if(nums.some(n=>!Number.isInteger(n)||n<2||n>current)||nums.length!==Math.max(0,current-1))
      add('P1','REVISION_SEQUENCE_GAP','revision',id,'Append-only revision history does not account for every revision up to the current staging revision.','Compare prior/current payload hashes and audit evidence before deciding whether history can be reconstructed.');
    const ordered=rows.slice().sort((a,b)=>Number(a.revision)-Number(b.revision));
    let previousHash='';
    ordered.forEach((revisionRow,index)=>{
      const revisionNumber=Number(revisionRow.revision),priorHash=String(revisionRow.prior_payload_sha256||''),nextHash=String(revisionRow.payload_sha256||'');
      if(!String(revisionRow.revision_id||'').trim()||!String(revisionRow.correlation_id||'').trim())
        add('P0','REVISION_IDENTITY_EVIDENCE_MISSING','revision',id,'Revision row lacks revision_id or correlation_id.','Preserve revision evidence and reconcile its identity against event and audit history.');
      if(!priorHash||!nextHash)
        add('P0','REVISION_HASH_CHAIN_INCOMPLETE','revision',id,'Revision row lacks prior or resulting payload SHA-256.','Freeze further revisions and reconstruct the chain only from verified payload evidence.');
      if(index>0&&priorHash!==previousHash)
        add('P0','REVISION_HASH_CHAIN_BROKEN','revision',id,'Revision '+revisionNumber+' prior hash does not match the preceding revision result hash.','Preserve all revision rows and compare prior/current payload snapshots before controlled repair.');
      let priorPayload=null,nextPayload=null;
      try{priorPayload=kanwilPayloadV1_({values:JSON.parse(String(revisionRow.prior_payload_json||'{}'))});}
      catch(error){add('P0','REVISION_PRIOR_PAYLOAD_INVALID','revision',id,'Revision '+revisionNumber+' prior payload snapshot is invalid.','Retain the original revision row and verify its source snapshot before repair.');}
      try{nextPayload=kanwilPayloadV1_({values:JSON.parse(String(revisionRow.payload_json||'{}'))});}
      catch(error){add('P0','REVISION_NEXT_PAYLOAD_INVALID','revision',id,'Revision '+revisionNumber+' resulting payload snapshot is invalid.','Retain the original revision row and verify its resulting snapshot before repair.');}
      if(priorPayload&&kanwilHashV1_(priorPayload)!==priorHash)
        add('P0','REVISION_PRIOR_PAYLOAD_HASH_MISMATCH','revision',id,'Revision '+revisionNumber+' prior payload snapshot does not match prior hash.','Do not rewrite the chain; compare archived evidence and revision audit.');
      if(nextPayload&&kanwilHashV1_(nextPayload)!==nextHash)
        add('P0','REVISION_NEXT_PAYLOAD_HASH_MISMATCH','revision',id,'Revision '+revisionNumber+' resulting payload snapshot does not match resulting hash.','Do not rewrite the chain; compare archived evidence and revision audit.');
      previousHash=nextHash;
    });
    if(ordered.length&&Number(ordered[ordered.length-1].revision)===current&&
       String(ordered[ordered.length-1].payload_sha256||'')!==String(stage.payload_sha256||''))
      add('P0','REVISION_CHAIN_CURRENT_HASH_MISMATCH','revision',id,'Latest revision result hash does not match current staging payload hash.','Freeze approval/commit and reconcile current staging payload against the immutable revision chain.');
  });
  (events||[]).forEach(row=>{
    const id=String(row.staging_id||''),stage=stageById.get(id);
    if(id&&!allStageIds.has(id))add('P1','EVENT_STAGING_ORPHAN','event',row.event_id,'Lifecycle event references a missing staging_id.','Retain the event as evidence and investigate the missing staging row; do not synthesize a replacement.');
    const linkedStages=globalStagesById.get(id)||[];
    if(id&&linkedStages.length>1)add('P0','EVENT_STAGING_ID_AMBIGUOUS','event',row.event_id,'Lifecycle event staging_id resolves to multiple staging rows.','Preserve all evidence and resolve the duplicate staging identity before any repair.');
    if(id&&String(row.batch_id||'')&&linkedStages.length===1&&String(row.batch_id)!==String(linkedStages[0].batch_id||''))
      add('P0','EVENT_BATCH_STAGING_MISMATCH','event',row.event_id,'Lifecycle event batch_id does not match its globally resolved staging row batch_id.','Preserve the event and staging evidence; resolve the cross-batch identity conflict with owner approval.');
    if(String(row.to_state||'')==='COMMITTED'&&!String(row.record_id||''))
      add('P0','COMMIT_EVENT_RECORD_MISSING','event',row.event_id,'COMMIT event has no record_id.','Block further finalization and reconcile the event with records and audit history.');
  });
  (audit||[]).filter(row=>String(row.batch_id||'')===batchId).forEach(row=>{
    const id=String(row.staging_id||''),linkedStages=globalStagesById.get(id)||[];
    if(id&&!allStageIds.has(id))add('P1','AUDIT_STAGING_ORPHAN','audit',row.audit_id,'Audit row references a missing staging_id.','Preserve audit evidence and investigate the referenced identity; do not rewrite audit history.');
    if(id&&linkedStages.length>1)add('P0','AUDIT_STAGING_ID_AMBIGUOUS','audit',row.audit_id,'Audit staging_id resolves to multiple staging rows.','Preserve audit history and resolve the duplicate staging identity before any repair.');
    if(id&&linkedStages.length===1&&String(row.batch_id)!==String(linkedStages[0].batch_id||''))
      add('P0','AUDIT_BATCH_STAGING_MISMATCH','audit',row.audit_id,'Audit batch_id does not match its globally resolved staging row batch_id.','Preserve audit and staging evidence; resolve the cross-batch identity conflict with owner approval.');
  });
  const recordIds=new Map();
  (records||[]).forEach(row=>{
    const id=String(row.record_id||'');
    if(!id)add('P0','RECORD_ID_MISSING','record',row.source_staging_id||batchId,'A committed record has no record_id.','Freeze downstream use and reconcile the final record against its source staging row and commit evidence.');
    else if(recordIds.has(id))add('P0','DUPLICATE_RECORD_ID','record',id,'record_id is reused by more than one final-record row.','Freeze downstream use of both rows and resolve the identity collision from immutable commit evidence.');
    else recordIds.set(id,String(row.source_staging_id||''));
  });
  const eventIds=new Map();
  (events||[]).forEach(row=>{
    const id=String(row.event_id||'');
    if(!id)add('P0','EVENT_ID_MISSING','event',row.staging_id||batchId,'A lifecycle event has no event_id.','Preserve the event row and verify its correlation and sequence evidence before repair.');
    else if(eventIds.has(id))add('P0','DUPLICATE_EVENT_ID','event',id,'event_id is reused by more than one lifecycle event.','Preserve both event rows and resolve the collision without rewriting audit history.');
    else eventIds.set(id,String(row.staging_id||''));
  });
  const auditIds=new Map();
  (audit||[]).forEach(row=>{
    const id=String(row.audit_id||'');
    if(!id)add('P0','AUDIT_ID_MISSING','audit',row.staging_id||batchId,'An audit row has no audit_id.','Preserve the audit row and verify its correlation and actor evidence before repair.');
    else if(auditIds.has(id))add('P0','DUPLICATE_AUDIT_ID','audit',id,'audit_id is reused by more than one audit row.','Preserve both audit rows and resolve the identity collision without deleting evidence.');
    else auditIds.set(id,String(row.staging_id||''));
  });
  const eventSequences=new Map();
  (events||[]).forEach(row=>{
    const stageId=String(row.staging_id||'');
    if(!stageId)return;
    const seq=Number(row.event_sequence);
    if(!Number.isSafeInteger(seq)||seq<1){
      if(globalStagesById.has(stageId))add('P0','EVENT_SEQUENCE_INVALID','event',row.event_id,'Lifecycle event sequence is missing or invalid.','Preserve the event and reconstruct sequence only from verified chronological and correlation evidence.');
      return;
    }
    const key=stageId+'::'+seq;
    if(eventSequences.has(key))add('P0','EVENT_SEQUENCE_DUPLICATE','event',row.event_id,'A staging lifecycle stream contains duplicate event_sequence '+seq+'.','Freeze lifecycle transitions and compare all event and audit rows before controlled repair.');
    else eventSequences.set(key,String(row.event_id||''));
  });
  const auditByEventKey=new Map();
  (audit||[]).forEach(row=>{
    const key=[String(row.staging_id||''),String(row.record_id||''),String(row.correlation_id||''),String(row.action||'')].join('::');
    const list=auditByEventKey.get(key)||[];list.push(row);auditByEventKey.set(key,list);
  });
  (events||[]).forEach(event=>{
    const stageId=String(event.staging_id||''),eventId=String(event.event_id||'');
    const actor=String(event.actor_id||'').trim().toLowerCase();
    const reason=String(event.reason||'').trim();
    const correlation=String(event.correlation_id||'').trim();
    if(!actor||!reason||!correlation)
      add('P0','EVENT_ACTOR_REASON_CORRELATION_INCOMPLETE','event',eventId,'Lifecycle event lacks actor, reason, or correlation evidence.','Preserve the event and investigate source request and paired audit evidence before repair.');
    const key=[stageId,String(event.record_id||''),correlation,String(event.event_type||'')].join('::');
    const paired=auditByEventKey.get(key)||[];
    if(paired.length!==1)
      add('P0','EVENT_AUDIT_PAIR_MISSING_OR_AMBIGUOUS','event',eventId,'Lifecycle event must have exactly one audit row with matching staging, record, correlation, and action.','Preserve both evidence streams and resolve the missing or duplicate pair without rewriting history.');
    else{
      const auditRow=paired[0];
      if(String(auditRow.actor_id||'').trim().toLowerCase()!==actor)
        add('P0','EVENT_AUDIT_ACTOR_MISMATCH','event',eventId,'Event actor does not match paired audit actor.','Retain both rows and investigate authenticated actor evidence before repair.');
      if(String(auditRow.reason||'').trim()!==reason)
        add('P0','EVENT_AUDIT_REASON_MISMATCH','event',eventId,'Event reason does not match paired audit reason.','Retain both rows and compare original request evidence before repair.');
    }
    const stage=stageById.get(stageId);
    if(!stage)return;
    const type=String(event.event_type||'');
    if(['REVIEW_APPROVE','REVISE_APPROVE'].includes(type)){
      const creator=String(stage.created_by||'').trim().toLowerCase();
      if(actor&&creator&&actor===creator)
        add('P0','SELF_APPROVAL_DETECTED','event',eventId,'Approval actor matches the original staging submitter.','Freeze downstream use and verify reviewer identity and any owner override evidence.');
      if(type==='REVISE_APPROVE'){
        const revision=Number(event.revision);
        const revisionRows=(revisions||[]).filter(row=>String(row.staging_id||'')===stageId&&Number(row.revision)===revision);
        if(revisionRows.length!==1||!String(revisionRows[0].actor_id||'').trim())
          add('P0','REVISION_REVIEWER_EVIDENCE_MISSING','event',eventId,'Revision approval lacks one unambiguous revision actor.','Preserve revision and approval rows and resolve actor evidence before accepting the approval.');
        else if(actor===String(revisionRows[0].actor_id||'').trim().toLowerCase())
          add('P0','REVISION_SELF_APPROVAL_DETECTED','event',eventId,'Approval actor matches the actor who submitted the revision.','Freeze downstream use and verify reviewer identity or documented owner override.');
      }
    }
    if(['OWNER_OVERRIDE_APPROVE','OWNER_OVERRIDE_COMMIT'].includes(type)&&!kanwilIsExplicitOwnerV1_({email:actor}))
      add('P0','OWNER_OVERRIDE_ACTOR_NOT_CONFIGURED','event',eventId,'Owner override event actor is not present in configured owner identities.','Do not accept the override; verify the privileged owner configuration and original actor evidence.');
  });
  const batchRecords=(records||[]).filter(row=>stageById.has(String(row.source_staging_id||'')));
  const recordsByStage=new Map();
  (records||[]).forEach(row=>{
    const id=String(row.source_staging_id||'');
    const linkedStages=globalStagesById.get(id)||[];
    if(id&&!allStageIds.has(id))add('P1','RECORD_STAGING_ORPHAN','record',row.record_id,'Committed record references a missing staging_id.','Do not delete the record; verify the original approval and commit evidence with the owner.');
    if(id&&linkedStages.length>1)add('P0','RECORD_STAGING_ID_AMBIGUOUS','record',row.record_id,'Record source_staging_id resolves to multiple staging rows.','Freeze downstream use and resolve the duplicate staging identity before any repair.');
    if(id&&String(row.batch_id||'')&&linkedStages.length===1&&String(row.batch_id)!==String(linkedStages[0].batch_id||''))
      add('P0','RECORD_BATCH_STAGING_MISMATCH','record',row.record_id,'Final record batch_id does not match its globally resolved source staging batch_id.','Freeze downstream use and resolve the cross-batch link against the commit event and audit evidence.');
    if(stageById.has(id)){
      const list=recordsByStage.get(id)||[];list.push(row);recordsByStage.set(id,list);
    }
  });
  recordsByStage.forEach((rows,id)=>{
    if(rows.length>1)add('P0','MULTIPLE_RECORDS_FOR_STAGING','record',id,'More than one committed record references the same staging_id.','Suspend downstream use of the duplicate records and resolve against immutable commit/audit evidence.');
    if(rows.length===1){
      const record=rows[0],stage=stageById.get(id),revision=Number(stage.revision||1);
      if(Number(record.current_revision)!==revision||
         String(record.current_payload_sha256||'')!==String(stage.payload_sha256||''))
        add('P0','FINAL_RECORD_REVISION_HASH_MISMATCH','record',id,'Final record current revision/hash does not match the current staging revision/hash.','Freeze downstream use and reconcile final record against approved staging evidence.');
      let finalPayload=null;
      try{finalPayload=kanwilPayloadV1_({values:JSON.parse(String(record.current_payload_json||'{}'))});}
      catch(error){add('P0','FINAL_RECORD_PAYLOAD_INVALID','record',id,'Final record payload JSON is invalid or violates the canonical payload contract.','Preserve the record and inspect its original commit evidence before repair.');}
      if(finalPayload&&kanwilHashV1_(finalPayload)!==String(stage.payload_sha256||''))
        add('P0','FINAL_RECORD_PAYLOAD_HASH_MISMATCH','record',id,'Canonical final payload does not match the current staging payload hash.','Do not rewrite the record; compare immutable staging and commit evidence.');
      if(finalPayload&&kanwilApplicationNumberKeyV1_(record.application_number)!==kanwilApplicationNumberKeyV1_(finalPayload.nomor_permohonan))
        add('P0','FINAL_RECORD_APPLICATION_NUMBER_MISMATCH','record',id,'Final record application number does not match its canonical payload.','Freeze downstream use and reconcile the application identity against the approved payload.');
      const stageEvents=(events||[]).filter(event=>String(event.staging_id||'')===id);
      const terminalEvents=stageEvents.filter(event=>['COMMIT','REVISE_COMMIT','OWNER_OVERRIDE_COMMIT'].includes(String(event.event_type||'')));
      if(terminalEvents.length===1){
        const terminal=terminalEvents[0],approvalType=String(terminal.event_type||'')==='REVISE_COMMIT'?'REVISE_APPROVE':
          (String(terminal.event_type||'')==='OWNER_OVERRIDE_COMMIT'?'OWNER_OVERRIDE_APPROVE':'REVIEW_APPROVE');
        const approvals=stageEvents.filter(event=>String(event.event_type||'')===approvalType&&
          String(event.to_state||'')==='APPROVED'&&Number(event.revision)===Number(terminal.revision)&&
          String(event.payload_sha256||'')===String(terminal.payload_sha256||'')&&
          Number(event.event_sequence)<Number(terminal.event_sequence));
        if(approvals.length!==1)
          add('P0','COMMIT_APPROVAL_EVIDENCE_MISSING_OR_AMBIGUOUS','event',id,'Terminal commit must have exactly one preceding approval for the same revision and payload hash.','Freeze downstream use and reconcile approval actor, revision, payload hash, and event ordering before any repair.');
      }else if(terminalEvents.length>1){
        add('P0','COMMIT_APPROVAL_EVIDENCE_MISSING_OR_AMBIGUOUS','event',id,'Multiple terminal commit events make approval binding ambiguous.','Preserve event history and resolve duplicate terminal commits before downstream use.');
      }
    }
  });
  stageRows.forEach(row=>{
    const id=String(row.staging_id||''),state=String(row.state||''),linked=recordsByStage.get(id)||[];
    if(state==='COMMITTED'&&linked.length!==1)add('P0','COMMITTED_RECORD_CARDINALITY','staging',id,'COMMITTED staging row must have exactly one matching record; observed '+linked.length+'.','Do not recommit. Compare commit event, record, and audit evidence before a controlled repair.');
    if(state!=='COMMITTED'&&linked.length)add('P0','RECORD_WITHOUT_COMMITTED_STATE','staging',id,'A final record exists while staging state is '+state+'.','Freeze the affected record and verify whether the commit transaction partially completed.');
  });
  const keys=new Map();
  (staging||[]).forEach(row=>{
    const key=String(row.idempotency_key||'');if(!key)return;
    if(keys.has(key))add('P0','DUPLICATE_IDEMPOTENCY_KEY','staging',row.staging_id,'Idempotency key is also used by staging_id '+keys.get(key)+'.','Stop retries/import for the affected identity and resolve the duplicate without deleting evidence.');
    else keys.set(key,String(row.staging_id||''));
  });
  if(fileRows.length!==Math.max(0,Number(batch.file_count)||0))
    add('P1','BATCH_FILE_COUNT_MISMATCH','batch',batchId,'Expected '+(Number(batch.file_count)||0)+' files; observed '+fileRows.length+'.','Compare batch metadata with file rows and source upload evidence.');
  if(stageRows.length!==Math.max(0,Number(batch.record_count)||0))
    add('P1','BATCH_STAGING_COUNT_MISMATCH','batch',batchId,'Expected '+(Number(batch.record_count)||0)+' staging rows; observed '+stageRows.length+'.','Compare parser output, staging rows, and the original source file before correcting counts.');
  const recoveryPlan=findings.map((finding,index)=>({step:index+1,code:finding.code,entityType:finding.entityType,
    entityId:finding.entityId,action:finding.recommendedAction,requiresOwnerApproval:true,automatic:false}));
  return {batchId,mode:'DRY_RUN',findings,recoveryPlan,summary:{
    findingCount:findings.length,p0:findings.filter(x=>x.severity==='P0').length,
    p1:findings.filter(x=>x.severity==='P1').length,p2:findings.filter(x=>x.severity==='P2').length
  },mutationsApplied:false,canonicalWrites:false};
}
function kanwilInspectRecoveryLockedV1_(ss,id,inspectedBy){
  const sheets=kanwilSheets_(ss),batchRows=kanwilRowsAsObjectsV1_(sheets.batches);
  const matches=batchRows.filter(row=>String(row.batch_id||'')===id);
  if(matches.length!==1)throw new Error(matches.length?'KANWIL_BATCH_ID_NOT_UNIQUE':'KANWIL_BATCH_NOT_FOUND');
  const scope=String(PropertiesService.getScriptProperties().getProperty('KANWIL_SCOPE_ID')||'').trim();
  if(!scope)throw new Error('KANWIL_SCOPE_ID_NOT_CONFIGURED');
  if(String(matches[0].kanwil_scope_id||'').trim()!==scope)throw new Error('KANWIL_BATCH_SCOPE_MISMATCH');
  const allFiles=kanwilRowsAsObjectsV1_(sheets.files),batchFiles=allFiles.filter(row=>String(row.batch_id||'')===id);
  const result=kanwilBuildRecoveryInspectionV1_(matches[0],allFiles,
    kanwilRowsAsObjectsV1_(sheets.staging),kanwilRowsAsObjectsV1_(sheets.records),
    kanwilRowsAsObjectsV1_(sheets.events),kanwilRowsAsObjectsV1_(sheets.revisions),
    kanwilRowsAsObjectsV1_(sheets.audit));
  const folderId=String(PropertiesService.getScriptProperties().getProperty('KANWIL_DRIVE_FOLDER_ID')||'').trim();
  batchFiles.forEach(file=>{try{if(!folderId)throw new Error('KANWIL_DRIVE_FOLDER_NOT_CONFIGURED');kanwilVerifyDriveArchiveV1_(file,folderId);}
    catch(error){result.findings.push({severity:'P0',code:'DRIVE_ARCHIVE_RUNTIME_VERIFICATION_FAILED',entityType:'file',
      entityId:String(file.file_id||''),details:String(error&&error.message||error),
      recommendedAction:'Preserve the current file and metadata. Verify original upload, Drive object, parent folder, byte length and SHA-256 before owner-approved repair.'});}});
  result.summary={findingCount:result.findings.length,p0:result.findings.filter(x=>x.severity==='P0').length,
    p1:result.findings.filter(x=>x.severity==='P1').length,p2:result.findings.filter(x=>x.severity==='P2').length};
  result.recoveryPlan=result.findings.map((finding,index)=>({step:index+1,code:finding.code,entityType:finding.entityType,
    entityId:finding.entityId,action:finding.recommendedAction,requiresOwnerApproval:true,automatic:false}));
  result.snapshotSha256=kanwilHashV1_({batchId:id,findings:result.findings,summary:result.summary});
  return {ok:true,...result,inspectedAt:nowIso_(),inspectedBy};
}
function inspectKanwilRecovery(batchId){
  const user=requireBackOfficeAccess_(),ss=kanwilRequireReady_(),id=String(batchId||'').trim();
  if(!id)throw new Error('KANWIL_RECOVERY_BATCH_REQUIRED');
  const lock=LockService.getScriptLock();lock.waitLock(30000);
  try{return kanwilInspectRecoveryLockedV1_(ss,id,user.email);}
  finally{lock.releaseLock();}
}

function requestKanwilRecoveryPlanApproval(batchId,reason){
  const user=requireBackOfficeAccess_(),id=String(batchId||'').trim(),why=String(reason||'').trim();
  if(!id||!why)throw new Error('KANWIL_RECOVERY_REQUEST_INPUT_REQUIRED');
  if(why.length>500)throw new Error('KANWIL_RECOVERY_REASON_TOO_LONG');
  const inspection=inspectKanwilRecovery(id);
  if(!inspection.findings.length)throw new Error('KANWIL_RECOVERY_NO_FINDINGS');
  const correlationId=Utilities.getUuid(),ss=kanwilRequireReady_(),lock=LockService.getScriptLock();
  lock.waitLock(30000);
  try{
    const sheets=kanwilSheets_(ss),audit=kanwilRowsAsObjectsV1_(sheets.audit);
    const duplicate=audit.some(row=>String(row.batch_id||'')===id&&String(row.correlation_id||'')===correlationId);
    if(duplicate)throw new Error('KANWIL_RECOVERY_CORRELATION_COLLISION');
    const pending=audit.filter(row=>String(row.batch_id||'')===id&&
      String(row.action||'')==='RECOVERY_PLAN_REQUESTED'&&
      String(row.reason||'').includes('[snapshot_sha256='+inspection.snapshotSha256+']'));
    const completed=pending.filter(request=>audit.some(row=>String(row.batch_id||'')===id&&
      String(row.correlation_id||'')===String(request.correlation_id||'')&&
      String(row.action||'')==='RECOVERY_PLAN_APPROVED'));
    if(pending.length!==completed.length)throw new Error('KANWIL_RECOVERY_PLAN_APPROVAL_ALREADY_PENDING');
    kanwilAppendAuditV1_(sheets,id,'','',user.email,'RECOVERY_PLAN_REQUESTED',
      '[snapshot_sha256='+inspection.snapshotSha256+'] '+why,correlationId);
    return {ok:true,batchId:id,correlationId,snapshotSha256:inspection.snapshotSha256,
      findingCount:inspection.findings.length,approvalRequired:true,mutationsApplied:false,canonicalWrites:false};
  }finally{lock.releaseLock();}
}
function approveKanwilRecoveryPlan(batchId,correlationId,snapshotSha256,reason){
  const user=requireBackOfficeAccess_(),id=String(batchId||'').trim(),correlation=String(correlationId||'').trim(),
    expectedHash=String(snapshotSha256||'').toLowerCase(),why=String(reason||'').trim();
  if(!kanwilIsExplicitOwnerV1_(user))throw new Error('KANWIL_OWNER_REQUIRED');
  if(!id||!correlation||! /^[a-f0-9]{64}$/.test(expectedHash)||!why)
    throw new Error('KANWIL_RECOVERY_APPROVAL_INPUT_INVALID');
  if(why.length>500)throw new Error('KANWIL_RECOVERY_REASON_TOO_LONG');
  const ss=kanwilRequireReady_(),lock=LockService.getScriptLock();lock.waitLock(30000);
  try{
    const inspection=kanwilInspectRecoveryLockedV1_(ss,id,user.email);
    if(inspection.snapshotSha256!==expectedHash)throw new Error('KANWIL_RECOVERY_SNAPSHOT_CHANGED');
    const sheets=kanwilSheets_(ss),audit=kanwilRowsAsObjectsV1_(sheets.audit);
    const requests=audit.filter(row=>String(row.batch_id||'')===id&&String(row.correlation_id||'')===correlation&&
      String(row.action||'')==='RECOVERY_PLAN_REQUESTED'&&String(row.reason||'').includes('[snapshot_sha256='+expectedHash+']'));
    if(requests.length!==1)throw new Error(requests.length?'KANWIL_RECOVERY_REQUEST_AMBIGUOUS':'KANWIL_RECOVERY_REQUEST_NOT_FOUND');
    const requester=String(requests[0].actor_id||'').trim().toLowerCase();
    if(!requester)throw new Error('KANWIL_RECOVERY_REQUESTER_IDENTITY_MISSING');
    if(requester===String(user.email||'').trim().toLowerCase())throw new Error('KANWIL_RECOVERY_SELF_APPROVAL_FORBIDDEN');
    const approvals=audit.filter(row=>String(row.batch_id||'')===id&&String(row.correlation_id||'')===correlation&&
      String(row.action||'')==='RECOVERY_PLAN_APPROVED');
    if(approvals.length)throw new Error('KANWIL_RECOVERY_PLAN_ALREADY_APPROVED');
    kanwilAppendAuditV1_(sheets,id,'','',user.email,'RECOVERY_PLAN_APPROVED',
      '[snapshot_sha256='+expectedHash+'] '+why,correlation);
    return {ok:true,batchId:id,correlationId:correlation,snapshotSha256:expectedHash,
      approvedBy:user.email,approved:true,repairExecuted:false,mutationsApplied:false,canonicalWrites:false};
  }finally{lock.releaseLock();}
}

function kanwilRestoreCellV1_(sheet,row,column,value,label){
  const range=sheet.getRange(row,column);
  range.setValue(value);
  const actual=range.getValue();
  const same=actual instanceof Date&&value instanceof Date
    ?actual.getTime()===value.getTime()
    :actual===value;
  if(!same)throw new Error('KANWIL_ROLLBACK_READBACK_MISMATCH: '+String(label||('R'+row+'C'+column)));
  return true;
}
function kanwilRestoreRowV1_(sheet,row,values,label){
  if(!Array.isArray(values))throw new Error('KANWIL_ROLLBACK_ROW_SNAPSHOT_INVALID: '+String(label||row));
  const range=sheet.getRange(row,1,1,values.length);
  range.setValues([values]);
  const actual=range.getValues()[0];
  const same=actual.length===values.length&&values.every((expected,index)=>{
    const observed=actual[index];
    return observed instanceof Date&&expected instanceof Date
      ?observed.getTime()===expected.getTime()
      :observed===expected;
  });
  if(!same)throw new Error('KANWIL_ROLLBACK_READBACK_MISMATCH: '+String(label||('row '+row)));
  return true;
}
function kanwilLatestReviewEventV1_(sheets,stagingId){
  const rows=sheets.events.getDataRange().getValues(),h=kanwilHeader_(sheets.events);
  return rows.slice(1).filter(r=>String(r[h.staging_id]||'')===String(stagingId)&&
    ['REVIEW_APPROVE','REVIEW_REJECT','OWNER_OVERRIDE_APPROVE','REVISE_APPROVE'].includes(String(r[h.event_type]||'')))
    .sort((a,b)=>Number(b[h.event_sequence]||0)-Number(a[h.event_sequence]||0))[0]||null;
}
function permanentlyDeleteKanwilUatSampleV1(stagingId,reason){
  const user=requireBackOfficeAccess_(),ss=kanwilRequireReady_(),id=String(stagingId||'').trim(),why=String(reason||'').trim();
  if(!kanwilIsExplicitOwnerV1_(user))throw new Error('KANWIL_OWNER_REQUIRED');
  if(!id||!why)throw new Error('KANWIL_UAT_DELETE_INPUT_REQUIRED');
  const lock=LockService.getScriptLock();lock.waitLock(30000);
  try{
    const sheets=kanwilSheets_(ss),rows=sheets.staging.getDataRange().getValues(),h=kanwilHeader_(sheets.staging);
    const index=rows.findIndex((row,i)=>i>0&&String(row[h.staging_id]||'')===id);
    if(index<1)throw new Error('KANWIL_UAT_SAMPLE_NOT_FOUND');
    const row=rows[index];kanwilAssertStagingScopeV1_(sheets,row,h);const values=JSON.parse(String(row[h.normalized_values_json]||'{}'));
    if(String(values.nomor_permohonan||'')!=='UAT-KW-2026-001'||String(values.nama||'').trim().toUpperCase()!=='PEMOHON UJI KANWIL')
      throw new Error('KANWIL_PERMANENT_DELETE_TEST_SAMPLE_ONLY');
    const records=kanwilRowsAsObjectsV1_(sheets.records);
    if(records.some(record=>String(record.source_staging_id||'')===id))throw new Error('KANWIL_UAT_SAMPLE_ALREADY_COMMITTED');
    const state=String(row[h.state]||'').toUpperCase();
    if(!['VALIDATION_REQUIRED','REVIEW_REQUIRED','CANCELLED','REJECTED'].includes(state))
      throw new Error('KANWIL_UAT_SAMPLE_STATE_NOT_DELETABLE');
    const correlationId=Utilities.getUuid(),batchId=String(row[h.batch_id]||'');
    const tombstoneReason='[PERMANENT_TEST_SAMPLE_DELETE] '+why;
    kanwilAppendAuditV1_(sheets,batchId,'',id,user.email,'OWNER_PERMANENT_DELETE_UAT_SAMPLE',tombstoneReason,correlationId);
    sheets.staging.deleteRow(index+1);
    return {ok:true,deleted:true,stagingId:id,applicationNumber:'UAT-KW-2026-001',auditRetained:true};
  }finally{lock.releaseLock();}
}
function cancelKanwilIncompleteEntriesV1(reason){
  const user=requireBackOfficeAccess_(),ss=kanwilRequireReady_(),why=String(reason||'').trim();
  if(!kanwilIsExplicitOwnerV1_(user))throw new Error('KANWIL_OWNER_REQUIRED');
  if(!why)throw new Error('KANWIL_CANCELLATION_REASON_REQUIRED');
  const lock=LockService.getScriptLock();lock.waitLock(30000);
  try{
    const sheets=kanwilSheets_(ss),rows=sheets.staging.getDataRange().getValues(),h=kanwilHeader_(sheets.staging);
    const records=kanwilRowsAsObjectsV1_(sheets.records),committedStages=new Set(records.map(r=>String(r.source_staging_id||'')));
    const targets=[];
    rows.slice(1).forEach((row,i)=>{
      const state=String(row[h.state]||'').toUpperCase(),id=String(row[h.staging_id]||'');
      if(!id||!['VALIDATION_REQUIRED','REVIEW_REQUIRED'].includes(state)||committedStages.has(id))return;
      kanwilAssertStagingScopeV1_(sheets,row,h);
      let errors=[];try{errors=JSON.parse(String(row[h.validation_errors_json]||'[]'));}catch(e){}
      let values={};try{values=JSON.parse(String(row[h.normalized_values_json]||'{}'));}catch(e){}
      const missingStatus=errors.includes('REQUIRED_FIELD_MISSING: status_permohonan')||!String(values.status_permohonan||'').trim();
      if(missingStatus)targets.push({index:i+2,row,id,state});
    });
    if(!targets.length)return {ok:true,cancelled:0,stagingIds:[],message:'NO_MATCHING_INCOMPLETE_ENTRIES'};
    const checkpoint=kanwilCheckpointV1_(sheets,['events','audit']);
    const changes=[];
    try{
      targets.forEach(({index,row,id,state})=>{
        const now=nowIso_(),correlationId=Utilities.getUuid(),revision=Number(row[h.revision]||0);
        const hash=String(row[h.payload_sha256]||'');
        sheets.staging.getRange(index,h.state+1).setValue('CANCELLED');
        sheets.staging.getRange(index,h.review_state+1).setValue('CANCELLED');
        sheets.staging.getRange(index,h.updated_at+1).setValue(now);
        kanwilAppendEventV1_(sheets,'',id,'OWNER_CANCEL_INCOMPLETE',state,'CANCELLED',revision,hash,user.email,why,correlationId);
        kanwilAppendAuditV1_(sheets,String(row[h.batch_id]||''),'',id,user.email,'OWNER_CANCEL_INCOMPLETE','[OWNER_CANCEL_INCOMPLETE] '+why,correlationId);
        changes.push({index,row});
      });
    }catch(error){
      const recoveryFailures=[];
      try{kanwilRollbackV1_(sheets,checkpoint);}catch(rollbackError){recoveryFailures.push(String(rollbackError&&rollbackError.message||rollbackError));}
      changes.forEach(({index,row})=>{
        try{
          kanwilRestoreCellV1_(sheets.staging,index,h.state+1,row[h.state],'cancellation state');
          kanwilRestoreCellV1_(sheets.staging,index,h.review_state+1,row[h.review_state],'cancellation review_state');
          kanwilRestoreCellV1_(sheets.staging,index,h.updated_at+1,row[h.updated_at],'cancellation updated_at');
        }catch(restoreError){recoveryFailures.push('staging row '+index+': '+String(restoreError&&restoreError.message||restoreError));}
      });
      throw kanwilRecoveryErrorV1_('KANWIL_CANCELLATION_RECOVERY_REQUIRED',error,recoveryFailures);
    }
    return {ok:true,cancelled:targets.length,stagingIds:targets.map(x=>x.id),state:'CANCELLED'};
  }finally{lock.releaseLock();}
}
function reviseKanwilApplication(stagingId,expectedRevision,payload,reason,sourceRecordId){
  const user=requireBackOfficeAccess_(),ss=kanwilRequireReady_(),id=String(stagingId||'').trim(),why=String(reason||'').trim();
  const expected=Number(expectedRevision);
  if(!id||!Number.isInteger(expected)||expected<1||!why)throw new Error('KANWIL_REVISION_REQUEST_INVALID');
  const lock=LockService.getScriptLock();lock.waitLock(30000);
  try{
    const sheets=kanwilSheets_(ss),rows=sheets.staging.getDataRange().getValues(),h=kanwilHeader_(sheets.staging);
    const matches=rows.map((r,i)=>({r,i})).filter(x=>x.i>0&&String(x.r[h.staging_id])===id);
    if(matches.length!==1)throw new Error(matches.length?'KANWIL_STAGING_ID_NOT_UNIQUE':'KANWIL_STAGING_NOT_FOUND');
    const {r:row,i:index}=matches[0],state=String(row[h.state]||''),currentRevision=Number(row[h.revision]||0);
    kanwilAssertStagingScopeV1_(sheets,row,h);
    if(currentRevision!==expected)throw new Error('KANWIL_REVISION_CONFLICT');
    const currentPayloadForCorrection=(()=>{try{return JSON.parse(String(row[h.normalized_values_json]||'{}'));}catch(error){return {};}})();
    const correctableReviewRequired=state==='REVIEW_REQUIRED';
    const requestedRecordId=String(sourceRecordId||'').trim();
    let committedRecordIndex=-1,committedRecordHeader=null;
    if(state==='COMMITTED'){
      if(!requestedRecordId)throw new Error('KANWIL_COMMITTED_RECORD_ID_REQUIRED');
      const recordRows=sheets.records.getDataRange().getValues();committedRecordHeader=kanwilHeader_(sheets.records);
      const recordMatches=recordRows.map((record,i)=>({record,i})).filter(x=>x.i>0&&String(x.record[committedRecordHeader.record_id]||'')===requestedRecordId&&String(x.record[committedRecordHeader.source_staging_id]||'')===id);
      if(recordMatches.length!==1)throw new Error('KANWIL_COMMITTED_RECORD_NOT_FOUND_OR_AMBIGUOUS');
      committedRecordIndex=recordMatches[0].i;
      if(Number(recordMatches[0].record[committedRecordHeader.current_revision]||0)!==expected||String(recordMatches[0].record[committedRecordHeader.current_payload_sha256]||'')!==String(row[h.payload_sha256]||''))throw new Error('KANWIL_COMMITTED_RECORD_REVISION_CONFLICT');
    }
    const committedCorrection=state==='COMMITTED'&&committedRecordIndex>0;
    if(!['REJECTED','VALIDATION_REQUIRED'].includes(state)&&!correctableReviewRequired&&!committedCorrection)throw new Error('KANWIL_REVISION_STATE_NOT_ALLOWED');
    if(String(row[h.created_by]||'').toLowerCase()!==String(user.email||'').toLowerCase()&&!kanwilIsExplicitOwnerV1_(user))throw new Error('KANWIL_REVISION_ACTOR_NOT_ORIGINAL_SUBMITTER');
    const raw=kanwilLoosePayloadV1_(payload&&payload.values?payload.values:payload||{});
    let normalized=raw,errors=[];
    try{normalized=kanwilPayloadV1_({values:raw});}catch(error){errors.push(String(error&&error.message||error));}
    const appNo=kanwilApplicationNumberKeyV1_(normalized.nomor_permohonan);
    if(appNo&&rows.slice(1).some((other,i)=>i+1!==index&&!['REJECTED','CANCELLED'].includes(String(other[h.state]||''))&&(()=>{
      let saved={};try{saved=JSON.parse(String(other[h.normalized_values_json]||'{}'));}catch(e){}
      return kanwilApplicationNumberKeyV1_(saved.nomor_permohonan)===appNo;
    })()))errors.push('DUPLICATE_APPLICATION_NUMBER_EXISTING');
    const nextState=errors.length?'VALIDATION_REQUIRED':'REVIEW_REQUIRED',nextRevision=currentRevision+1;
    const priorHash=String(row[h.payload_sha256]||''),nextHash=kanwilHashV1_(normalized),now=nowIso_(),correlationId=Utilities.getUuid();
    const eventCheckpoint=kanwilCheckpointV1_(sheets,['revisions','events','audit']);
    const previous={raw:row[h.raw_values_json],normalized:row[h.normalized_values_json],errors:row[h.validation_errors_json],
      warnings:row[h.validation_warnings_json],review:row[h.review_state],state:row[h.state],revision:row[h.revision],
      hash:row[h.payload_sha256],updated:row[h.updated_at]};
    try{
      sheets.revisions.appendRow([Utilities.getUuid(),id,nextRevision,priorHash,nextHash,
        String(row[h.normalized_values_json]||'{}'),JSON.stringify(normalized),kanwilSafeCellTextV1_(why),user.email,now,correlationId]);
      sheets.staging.getRange(index+1,h.raw_values_json+1).setValue(JSON.stringify(raw));
      sheets.staging.getRange(index+1,h.normalized_values_json+1).setValue(JSON.stringify(normalized));
      sheets.staging.getRange(index+1,h.validation_errors_json+1).setValue(JSON.stringify(errors));
      sheets.staging.getRange(index+1,h.validation_warnings_json+1).setValue('[]');
      sheets.staging.getRange(index+1,h.review_state+1).setValue('PENDING');
      sheets.staging.getRange(index+1,h.state+1).setValue(nextState);
      sheets.staging.getRange(index+1,h.revision+1).setValue(nextRevision);
      sheets.staging.getRange(index+1,h.payload_sha256+1).setValue(nextHash);
      sheets.staging.getRange(index+1,h.updated_at+1).setValue(now);
      kanwilAppendEventV1_(sheets,'',id,'REVISION_SUBMITTED',state,nextState,nextRevision,nextHash,user.email,why,correlationId);
      kanwilAppendAuditV1_(sheets,String(row[h.batch_id]),'',id,user.email,'REVISION_SUBMITTED',why,correlationId);
    }catch(error){
      const recoveryFailures=[];
      try{kanwilRollbackV1_(sheets,eventCheckpoint);}catch(rollbackError){recoveryFailures.push(String(rollbackError&&rollbackError.message||rollbackError));}
      Object.entries({raw_values_json:previous.raw,normalized_values_json:previous.normalized,
        validation_errors_json:previous.errors,validation_warnings_json:previous.warnings,
        review_state:previous.review,state:previous.state,revision:previous.revision,
        payload_sha256:previous.hash,updated_at:previous.updated}).forEach(([key,value])=>{
          try{kanwilRestoreCellV1_(sheets.staging,index+1,h[key]+1,value,'revision '+key);}
          catch(restoreError){recoveryFailures.push(key+': '+String(restoreError&&restoreError.message||restoreError));}
        });
      throw kanwilRecoveryErrorV1_('KANWIL_REVISION_RECOVERY_REQUIRED',error,recoveryFailures);
    }
    return {ok:true,stagingId:id,revision:nextRevision,state:nextState,validationErrors:errors};
  }finally{lock.releaseLock();}
}
function kanwilAssertCommittedRecordLinkV1_(sheets,stagingId,stagingRow,stagingHeader){
  const records=sheets.records.getDataRange().getValues(),header=kanwilHeader_(sheets.records);
  const linked=records.slice(1).filter(row=>String(row[header.source_staging_id]||'')===String(stagingId));
  if(linked.length!==1)throw new Error(linked.length?'KANWIL_COMMITTED_RECORD_NOT_UNIQUE':'KANWIL_COMMITTED_RECORD_LINK_MISSING');
  const record=linked[0];
  let payload,stagingPayload;
  try{
    payload=kanwilPayloadV1_({values:JSON.parse(String(record[header.current_payload_json]||'{}'))});
    stagingPayload=kanwilPayloadV1_({values:JSON.parse(String(stagingRow[stagingHeader.normalized_values_json]||'{}'))});
  }catch(error){throw new Error('KANWIL_COMMITTED_RECORD_PAYLOAD_INVALID');}
  const expectedHash=String(stagingRow[stagingHeader.payload_sha256]||'');
  if(kanwilHashV1_(stagingPayload)!==expectedHash)throw new Error('KANWIL_COMMITTED_STAGING_PAYLOAD_HASH_MISMATCH');
  const configuredScope=String(PropertiesService.getScriptProperties().getProperty('KANWIL_SCOPE_ID')||'').trim();
  if(!configuredScope||String(record[header.kanwil_scope_id]||'').trim()!==configuredScope)
    throw new Error('KANWIL_COMMITTED_RECORD_SCOPE_MISMATCH');
  if(!String(record[header.record_id]||'').trim()||
     Number(record[header.current_revision])!==Number(stagingRow[stagingHeader.revision])||
     String(record[header.current_payload_sha256]||'')!==expectedHash||
     kanwilHashV1_(payload)!==expectedHash||
     kanwilApplicationNumberKeyV1_(record[header.application_number])!==kanwilApplicationNumberKeyV1_(payload.nomor_permohonan)||
     kanwilApplicationNumberKeyV1_(payload.nomor_permohonan)!==kanwilApplicationNumberKeyV1_(stagingPayload.nomor_permohonan))
    throw new Error('KANWIL_COMMITTED_RECORD_EVIDENCE_MISMATCH');
  kanwilAssertCommittedHistoryV1_(sheets,stagingId,String(record[header.record_id]),stagingRow,stagingHeader);
  return {recordId:String(record[header.record_id]),record};
}
function kanwilAssertCommittedHistoryV1_(sheets,stagingId,recordId,stagingRow,stagingHeader){
  const events=sheets.events.getDataRange().getValues(),eh=kanwilHeader_(sheets.events);
  const stream=events.slice(1).filter(row=>String(row[eh.staging_id]||'')===String(stagingId));
  const sequences=stream.map(row=>Number(row[eh.event_sequence])).sort((a,b)=>a-b);
  if(sequences.some((value,index)=>!Number.isInteger(value)||value!==index+1))
    throw new Error('KANWIL_EVENT_SEQUENCE_GAP_OR_DUPLICATE');
  const currentRevision=Number(stagingRow[stagingHeader.revision]||0);
  if(currentRevision>1){
    const revisions=sheets.revisions.getDataRange().getValues(),rh=kanwilHeader_(sheets.revisions);
    const evidence=revisions.slice(1).filter(row=>String(row[rh.staging_id]||'')===String(stagingId)&&Number(row[rh.revision])===currentRevision);
    if(evidence.length!==1)throw new Error('KANWIL_REVISION_HISTORY_MISSING_OR_AMBIGUOUS');
    const revision=evidence[0];
    if(String(revision[rh.payload_sha256]||'')!==String(stagingRow[stagingHeader.payload_sha256]||'')||
       !String(revision[rh.correlation_id]||'').trim())
      throw new Error('KANWIL_REVISION_HISTORY_EVIDENCE_MISMATCH');
    let revisionPayload;
    try{revisionPayload=kanwilPayloadV1_({values:JSON.parse(String(revision[rh.payload_json]||'{}'))});}
    catch(error){throw new Error('KANWIL_REVISION_HISTORY_PAYLOAD_INVALID');}
    if(kanwilHashV1_(revisionPayload)!==String(stagingRow[stagingHeader.payload_sha256]||''))
      throw new Error('KANWIL_REVISION_HISTORY_HASH_MISMATCH');
  }
  const terminal=stream.filter(row=>String(row[eh.event_type]||'')==='COMMIT'||
    String(row[eh.event_type]||'')==='REVISE_COMMIT'||
    String(row[eh.event_type]||'')==='OWNER_OVERRIDE_COMMIT').sort((a,b)=>Number(b[eh.event_sequence])-Number(a[eh.event_sequence]))[0];
  if(!terminal||String(terminal[eh.record_id]||'')!==String(recordId)||
     Number(terminal[eh.revision])!==currentRevision||
     String(terminal[eh.payload_sha256]||'')!==String(stagingRow[stagingHeader.payload_sha256]||'')||
     !String(terminal[eh.correlation_id]||'').trim())
    throw new Error('KANWIL_COMMIT_EVENT_EVIDENCE_MISMATCH');
  const audits=sheets.audit.getDataRange().getValues(),ah=kanwilHeader_(sheets.audit);
  const matchingAudit=audits.slice(1).filter(row=>String(row[ah.correlation_id]||'')===String(terminal[eh.correlation_id])&&
    String(row[ah.staging_id]||'')===String(stagingId)&&String(row[ah.record_id]||'')===String(recordId)&&
    String(row[ah.action]||'')===String(terminal[eh.event_type]));
  if(matchingAudit.length!==1)throw new Error('KANWIL_COMMIT_AUDIT_CORRELATION_MISMATCH');
  return {eventCount:stream.length,revision:currentRevision,correlationId:String(terminal[eh.correlation_id])};
}
function reviewKanwilApplication(stagingId,decision,reason){
  const user=requireBackOfficeAccess_(),ss=kanwilRequireReady_(),id=String(stagingId||'').trim();
  const action=String(decision||'').trim().toUpperCase(),why=String(reason||'').trim();
  if(!id||!['APPROVE','REJECT'].includes(action))throw new Error('KANWIL_REVIEW_REQUEST_INVALID');
  if(!why)throw new Error('KANWIL_REVIEW_REASON_REQUIRED');
  const lock=LockService.getScriptLock();lock.waitLock(30000);
  try{
    const sheets=kanwilSheets_(ss),v=sheets.staging.getDataRange().getValues(),h=kanwilHeader_(sheets.staging);
    const matches=v.map((r,i)=>({r,i})).filter(x=>x.i>0&&String(x.r[h.staging_id])===id);
    if(matches.length!==1)throw new Error(matches.length?'KANWIL_STAGING_ID_NOT_UNIQUE':'KANWIL_STAGING_NOT_FOUND');
    const index=matches[0].i,row=matches[0].r,state=String(row[h.state]),now=nowIso_(),hash=String(row[h.payload_sha256]||'');
    kanwilAssertStagingScopeV1_(sheets,row,h);
    if(state==='COMMITTED'&&action==='APPROVE'){
      const committed=kanwilAssertCommittedRecordLinkV1_(sheets,id,row,h);
      return {ok:true,stagingId:id,recordId:committed.recordId,state:'COMMITTED',idempotent:true};
    }
    if(state==='REJECTED'&&action==='REJECT')return {ok:true,stagingId:id,state:'REJECTED',idempotent:true};
    if(state!=='REVIEW_REQUIRED'&&!(state==='VALIDATION_REQUIRED'&&action==='REJECT'))throw new Error('KANWIL_STAGING_NOT_REVIEWABLE');
    let payload=null,recordRow=null,recordId='',scope='',existingRecordIndex=-1,previousRecordRow=null,records=null,rh=null;
    const correlationId=Utilities.getUuid();
    const isOwner=kanwilIsExplicitOwnerV1_(user);
    const ownerOverride=isOwner;
    if(action==='APPROVE'){
      records=sheets.records.getDataRange().getValues();rh=kanwilHeader_(sheets.records);
      const linked=records.map((record,i)=>({record,i})).filter(x=>x.i>0&&String(x.record[rh.source_staging_id]||'')===id);
      if(linked.length>1)throw new Error('KANWIL_COMMITTED_RECORD_NOT_UNIQUE');
      if(linked.length){existingRecordIndex=linked[0].i;previousRecordRow=linked[0].record.slice();recordId=String(linked[0].record[rh.record_id]||'');}
      if(existingRecordIndex>0){
        const revisionRows=sheets.revisions.getDataRange().getValues(),revisionHeader=kanwilHeader_(sheets.revisions);
        const revisionEvidence=revisionRows.slice(1).filter(r=>String(r[revisionHeader.staging_id]||'')===id&&Number(r[revisionHeader.revision])===Number(row[h.revision]));
        if(revisionEvidence.length!==1)throw new Error('KANWIL_REVISION_EVIDENCE_MISSING_OR_AMBIGUOUS');
        const revisionActor=String(revisionEvidence[0][revisionHeader.actor_id]||'').trim().toLowerCase();
        if(!revisionActor)throw new Error('KANWIL_REVISION_ACTOR_MISSING');
        if(!isOwner&&revisionActor===String(user.email||'').trim().toLowerCase())throw new Error('KANWIL_SEPARATION_OF_DUTIES_REVISION_REVIEWER');
        if(!isOwner&&String(row[h.created_by]||'').trim().toLowerCase()===String(user.email||'').trim().toLowerCase())throw new Error('KANWIL_SEPARATION_OF_DUTIES_ORIGINAL_SUBMITTER');
      }else if(String(row[h.created_by]||'').trim().toLowerCase()===String(user.email||'').trim().toLowerCase()&&!ownerOverride){
        throw new Error('KANWIL_SEPARATION_OF_DUTIES');
      }
    }else if(String(row[h.created_by]||'').trim().toLowerCase()===String(user.email||'').trim().toLowerCase()&&!ownerOverride){
      throw new Error('KANWIL_SEPARATION_OF_DUTIES');
    }
    if(action==='APPROVE'){
      let validationErrors=[];
      try{validationErrors=JSON.parse(String(row[h.validation_errors_json]||'[]'));payload=JSON.parse(String(row[h.normalized_values_json]||'{}'));}catch(error){throw new Error('KANWIL_VALIDATION_EVIDENCE_INVALID');}
      if(!Array.isArray(validationErrors)||validationErrors.length)throw new Error('KANWIL_VALIDATION_ERRORS_BLOCK_APPROVAL');
      const completeness=kanwilOperationalCompletenessErrorsV1_(payload);
      if(completeness.length)throw new Error('KANWIL_REQUIRED_FIELDS_BLOCK_APPROVAL: '+completeness.join(', '));
      let canonicalPayload;
      try{canonicalPayload=kanwilPayloadV1_({values:payload});}catch(error){throw new Error('KANWIL_STAGED_PAYLOAD_INVALID: '+String(error&&error.message||error));}
      if(kanwilHashV1_(canonicalPayload)!==hash)throw new Error('KANWIL_STAGED_PAYLOAD_HASH_MISMATCH');
      payload=canonicalPayload;
      const configuredScope=String(PropertiesService.getScriptProperties().getProperty('KANWIL_SCOPE_ID')||'').trim();
      if(!configuredScope)throw new Error('KANWIL_SCOPE_ID_NOT_CONFIGURED');
      const batchValues=sheets.batches.getDataRange().getValues(),batchHeader=kanwilHeader_(sheets.batches);
      scope=kanwilResolveBatchScopeV1_(batchValues,batchHeader,String(row[h.batch_id]),configuredScope);
      if(records.slice(1).some((r,i)=>i+1!==existingRecordIndex&&kanwilApplicationNumberKeyV1_(r[rh.application_number])===kanwilApplicationNumberKeyV1_(payload.nomor_permohonan)))throw new Error('KANWIL_DUPLICATE_APPLICATION_NUMBER');
      if(!recordId)recordId=Utilities.getUuid();
      recordRow=KANWIL_STAGING_SHEETS_V1.records.map(k=>({
        record_id:recordId,kanwil_scope_id:scope,application_number:payload.nomor_permohonan,current_revision:Number(row[h.revision]),
        current_payload_sha256:hash,current_payload_json:JSON.stringify(payload),committed_at:now,committed_by:user.email,
        source_staging_id:id,correlation_id:correlationId
      }[k]??''));
    }
    const checkpoint=kanwilCheckpointV1_(sheets,action==='APPROVE'?['records','events','audit']:['events','audit']);
    const previous={state,review:String(row[h.review_state]||''),updated:String(row[h.updated_at]||'')};
    try{
      if(action==='APPROVE'){
        if(existingRecordIndex>0)sheets.records.getRange(existingRecordIndex+1,1,1,recordRow.length).setValues([recordRow]);
        else sheets.records.appendRow(recordRow);
        sheets.staging.getRange(index+1,h.review_state+1).setValue('COMMITTED');
        sheets.staging.getRange(index+1,h.state+1).setValue('COMMITTED');
        sheets.staging.getRange(index+1,h.updated_at+1).setValue(now);
        const approvalEvent=existingRecordIndex>0?'REVISE_APPROVE':(ownerOverride?'OWNER_OVERRIDE_APPROVE':'REVIEW_APPROVE');
        const approvalReason=ownerOverride?'[OWNER_OVERRIDE] '+why:why;
        kanwilAppendEventV1_(sheets,recordId,id,approvalEvent,state,'APPROVED',Number(row[h.revision]),hash,user.email,approvalReason,correlationId);
        kanwilAppendAuditV1_(sheets,String(row[h.batch_id]),recordId,id,user.email,approvalEvent,approvalReason,correlationId);
        const commitEvent=existingRecordIndex>0?'REVISE_COMMIT':(ownerOverride?'OWNER_OVERRIDE_COMMIT':'COMMIT');
        kanwilAppendEventV1_(sheets,recordId,id,commitEvent,'APPROVED','COMMITTED',Number(row[h.revision]),hash,user.email,'Finalisasi atomik setelah persetujuan: '+approvalReason,correlationId);
        kanwilAppendAuditV1_(sheets,String(row[h.batch_id]),recordId,id,user.email,commitEvent,'Finalisasi atomik setelah persetujuan: '+approvalReason,correlationId);
      }else{
        sheets.staging.getRange(index+1,h.review_state+1).setValue('REJECTED');
        sheets.staging.getRange(index+1,h.state+1).setValue('REJECTED');
        sheets.staging.getRange(index+1,h.updated_at+1).setValue(now);
        kanwilAppendEventV1_(sheets,'',id,'REVIEW_REJECT',state,'REJECTED',Number(row[h.revision]),hash,user.email,why,correlationId);
        kanwilAppendAuditV1_(sheets,String(row[h.batch_id]),'',id,user.email,'REVIEW_REJECT',why,correlationId);
      }
    }catch(error){
      const recoveryFailures=[];
      try{kanwilRollbackV1_(sheets,checkpoint);}catch(rollbackError){recoveryFailures.push(String(rollbackError&&rollbackError.message||rollbackError));}
      if(existingRecordIndex>0&&previousRecordRow){
        try{kanwilRestoreRowV1_(sheets.records,existingRecordIndex+1,previousRecordRow,'review existing record row');}
        catch(recordRollbackError){recoveryFailures.push('record row: '+String(recordRollbackError&&recordRollbackError.message||recordRollbackError));}
      }
      [[h.review_state,previous.review],[h.state,previous.state],[h.updated_at,previous.updated]].forEach(([column,value])=>{
        try{kanwilRestoreCellV1_(sheets.staging,index+1,column+1,value,'review/commit staging column '+column);}
        catch(restoreError){recoveryFailures.push('staging column '+column+': '+String(restoreError&&restoreError.message||restoreError));}
      });
      throw kanwilRecoveryErrorV1_('KANWIL_REVIEW_TRANSACTION_RECOVERY_REQUIRED',error,recoveryFailures);
    }
    return {ok:true,stagingId:id,recordId:recordId||null,state:action==='APPROVE'?'COMMITTED':'REJECTED'};
  }finally{lock.releaseLock();}
}
function commitKanwilApplication(stagingId,reason){
  const user=requireBackOfficeAccess_(),ss=kanwilRequireReady_(),id=String(stagingId||'').trim(),why=String(reason||'').trim();
  if(!id||!why)throw new Error('KANWIL_COMMIT_FIELDS_REQUIRED');
  const lock=LockService.getScriptLock();lock.waitLock(30000);
  try{
    const sheets=kanwilSheets_(ss),v=sheets.staging.getDataRange().getValues(),h=kanwilHeader_(sheets.staging);
    const matches=v.map((r,i)=>({r,i})).filter(x=>x.i>0&&String(x.r[h.staging_id])===id);
    if(matches.length!==1)throw new Error(matches.length?'KANWIL_STAGING_ID_NOT_UNIQUE':'KANWIL_STAGING_NOT_FOUND');
    const index=matches[0].i,row=matches[0].r,state=String(row[h.state]);
    let payload={},validationErrors=[];
    try{
      payload=JSON.parse(String(row[h.normalized_values_json]||'{}'));
      validationErrors=JSON.parse(String(row[h.validation_errors_json]||'[]'));
    }catch(error){throw new Error('KANWIL_COMMIT_EVIDENCE_INVALID');}
    if(!Array.isArray(validationErrors)||validationErrors.length)throw new Error('KANWIL_VALIDATION_ERRORS_BLOCK_COMMIT');
    const completenessErrors=kanwilOperationalCompletenessErrorsV1_(payload);
    if(completenessErrors.length)throw new Error('KANWIL_REQUIRED_FIELDS_BLOCK_COMMIT: '+completenessErrors.join(', '));
    let canonicalPayload;
    try{canonicalPayload=kanwilPayloadV1_({values:payload});}catch(error){throw new Error('KANWIL_COMMIT_PAYLOAD_INVALID: '+String(error&&error.message||error));}
    const canonicalHash=kanwilHashV1_(canonicalPayload);
    if(canonicalHash!==String(row[h.payload_sha256]||''))throw new Error('KANWIL_COMMIT_PAYLOAD_HASH_MISMATCH');
    payload=canonicalPayload;
    const configuredScope=String(PropertiesService.getScriptProperties().getProperty('KANWIL_SCOPE_ID')||'').trim();
    if(!configuredScope)throw new Error('KANWIL_SCOPE_ID_NOT_CONFIGURED');
    const batchValues=sheets.batches.getDataRange().getValues(),batchHeader=kanwilHeader_(sheets.batches);
    const scope=kanwilResolveBatchScopeV1_(batchValues,batchHeader,String(row[h.batch_id]),configuredScope);
    if(state==='COMMITTED'){
      const committed=kanwilAssertCommittedRecordLinkV1_(sheets,id,row,h);
      return {ok:true,stagingId:id,recordId:committed.recordId,state:'COMMITTED',idempotent:true};
    }
    if(state!=='APPROVED')throw new Error('KANWIL_APPROVAL_REQUIRED');
    const latestReview=kanwilLatestReviewEventV1_(sheets,id),eventHeader=kanwilHeader_(sheets.events);
    if(!latestReview||String(latestReview[eventHeader.to_state]||'')!=='APPROVED')throw new Error('KANWIL_APPROVAL_EVIDENCE_MISSING');
    if(Number(latestReview[eventHeader.revision])!==Number(row[h.revision])||
       String(latestReview[eventHeader.payload_sha256]||'')!==String(row[h.payload_sha256]||''))
      throw new Error('KANWIL_APPROVAL_EVIDENCE_STALE');
    const ownerOverrideCommit=kanwilIsExplicitOwnerV1_(user)&&
      String(latestReview[eventHeader.event_type]||'')==='OWNER_OVERRIDE_APPROVE'&&
      String(latestReview[eventHeader.actor_id]||'').trim().toLowerCase()===String(user.email||'').trim().toLowerCase()&&
      String(row[h.created_by]||'').trim().toLowerCase()===String(user.email||'').trim().toLowerCase();
    if(!ownerOverrideCommit&&(
       String(latestReview[eventHeader.actor_id]||'').toLowerCase()===String(user.email||'').toLowerCase()||
       String(latestReview[eventHeader.actor_id]||'').toLowerCase()===String(row[h.created_by]||'').toLowerCase()))
      throw new Error('KANWIL_SEPARATION_OF_DUTIES');

    const records=sheets.records.getDataRange().getValues(),rh=kanwilHeader_(sheets.records);
    const linkedRecords=records.slice(1).filter(r=>String(r[rh.source_staging_id]||'')===id);
    if(linkedRecords.length)throw new Error(linkedRecords.length===1?'KANWIL_STAGING_ALREADY_HAS_FINAL_RECORD':'KANWIL_COMMITTED_RECORD_NOT_UNIQUE');
    if(records.slice(1).some(r=>kanwilApplicationNumberKeyV1_(r[rh.application_number])===kanwilApplicationNumberKeyV1_(payload.nomor_permohonan)))throw new Error('KANWIL_DUPLICATE_APPLICATION_NUMBER');
    const recordId=Utilities.getUuid(),correlationId=Utilities.getUuid(),now=nowIso_(),hash=String(row[h.payload_sha256]);
    const recordRow=KANWIL_STAGING_SHEETS_V1.records.map(k=>({
      record_id:recordId,kanwil_scope_id:scope,application_number:payload.nomor_permohonan,current_revision:Number(row[h.revision]),
      current_payload_sha256:hash,current_payload_json:JSON.stringify(payload),committed_at:now,committed_by:user.email,
      source_staging_id:id,correlation_id:correlationId
    }[k]??''));
    const checkpoint=kanwilCheckpointV1_(sheets,['records','events','audit']);
    const previousUpdatedAt=String(row[h.updated_at]||'');
    try{
      sheets.records.appendRow(recordRow);
      sheets.staging.getRange(index+1,h.state+1).setValue('COMMITTED');
      sheets.staging.getRange(index+1,h.review_state+1).setValue('COMMITTED');
      sheets.staging.getRange(index+1,h.updated_at+1).setValue(now);
      kanwilAppendEventV1_(sheets,recordId,id,'COMMIT','APPROVED','COMMITTED',Number(row[h.revision]),hash,user.email,why,correlationId);
      kanwilAppendAuditV1_(sheets,String(row[h.batch_id]),recordId,id,user.email,'COMMIT',why,correlationId);
    }catch(error){
      const recoveryFailures=[];
      try{kanwilRollbackV1_(sheets,checkpoint);}catch(rollbackError){recoveryFailures.push(String(rollbackError&&rollbackError.message||rollbackError));}
      [[h.state,state],[h.review_state,String(row[h.review_state]||'')]].forEach(([column,value])=>{
        try{kanwilRestoreCellV1_(sheets.staging,index+1,column+1,value,'commit staging column '+column);}
        catch(restoreError){recoveryFailures.push('staging column '+column+': '+String(restoreError&&restoreError.message||restoreError));}
      });
      try{kanwilRestoreCellV1_(sheets.staging,index+1,h.updated_at+1,previousUpdatedAt,'commit updated_at');}
      catch(timestampRestoreError){recoveryFailures.push('staging updated_at: '+String(timestampRestoreError&&timestampRestoreError.message||timestampRestoreError));}
      throw kanwilRecoveryErrorV1_('KANWIL_COMMIT_RECOVERY_REQUIRED',error,recoveryFailures);
    }
    return {ok:true,recordId,stagingId:id,state:'COMMITTED'};
  }finally{lock.releaseLock();}
}

/**
 * Protected Kanwil operational table and analytics API.
 * Reads only finalized KANWIL_RECORDS; never touches canonical datasets.
 */
function kanwilCanonicalNationalityLabelV1_(value){
  const raw=String(value==null?'':value).normalize('NFKC').trim().replace(/[’']/g,'').replace(/[._-]+/g,' ').replace(/\s+/g,' ').toLocaleUpperCase('id');
  if(!raw)return 'Tidak diisi';
  if(['TURK','TURKI','TURKEY','TÜRKIYE','TURKIYE','REPUBLIC OF TURKIYE','REPUBLIC OF TURKEY'].includes(raw))return 'TURKI';
  return raw;
}
function getKanwilWorkspaceDataV1(filters){
  requireBackOfficeAccess_();
  const readStore=kanwilRequireFinalRecordsReadReadyV1_(),f=filters&&typeof filters==='object'?filters:{};
  const source=kanwilRowsAsObjectsV1_(readStore.records),rows=[];
  source.forEach(record=>{
    if(String(record.kanwil_scope_id||'').trim()!==String(readStore.scopeId||'').trim())
      throw new Error('KANWIL_RECORD_SCOPE_MISMATCH');
    let values={};
    try{values=JSON.parse(String(record.current_payload_json||'{}'));}catch(error){return;}
    if(!values||typeof values!=='object'||Array.isArray(values))return;
    const productCategory=kanwilNormalizeProductCategoryV1_(values.kategori_produk,{layanan:values.layanan,jenis_produk:values.jenis_produk,tujuan:values.tujuan});
    rows.push({...values,kategori_produk:productCategory.value,status_permohonan:'TERBIT',record_id:String(record.record_id||''),record_state:'COMMITTED',
      record_revision:Number(record.current_revision||0),committed_at:String(record.committed_at||''),committed_by:String(record.committed_by||''),
      source_staging_id:String(record.source_staging_id||'')});
  });
  const periodMode=String(f.periodMode||'CUSTOM').toUpperCase();
  let from='',to='';
  if(periodMode==='ALL'){}
  else if(periodMode==='MONTH'){
    const month=String(f.periodMonth||'');if(!/^\d{4}-\d{2}$/.test(month))throw new Error('KANWIL_PERIOD_MONTH_INVALID');
    const [year,monthNumber]=month.split('-').map(Number);if(monthNumber<1||monthNumber>12)throw new Error('KANWIL_PERIOD_MONTH_INVALID');
    from=month+'-01';to=year+'-'+String(monthNumber).padStart(2,'0')+'-'+String(new Date(Date.UTC(year,monthNumber,0)).getUTCDate()).padStart(2,'0');
  }else if(periodMode==='YEAR'){
    const year=String(f.periodYear||'');if(!/^\d{4}$/.test(year))throw new Error('KANWIL_PERIOD_YEAR_INVALID');from=year+'-01-01';to=year+'-12-31';
  }else if(periodMode==='CUSTOM'){
    from=kanwilDateKey_(f.fromDate);to=kanwilDateKey_(f.toDate);if(from&&to&&from>to)throw new Error('KANWIL_PERIOD_RANGE_INVALID');
  }else throw new Error('KANWIL_PERIOD_MODE_INVALID');
  const needle=String(f.search||'').trim().toLocaleLowerCase('id');
  const filtered=rows.filter(row=>{
    const date=kanwilDateKey_(row.tanggal_permohonan);
    if(from&&(!date||date<from))return false;
    if(to&&(!date||date>to))return false;
    for(const key of ['layanan','kategori_produk','jenis_produk','kebangsaan','tujuan','posisi_permohonan','status_permohonan']){
      if(f[key]){
        const actual=key==='layanan'?kanwilCanonicalServiceLabelV1_(row[key]):(key==='kebangsaan'?kanwilCanonicalNationalityLabelV1_(row[key]):(key==='jenis_produk'?kanwilCanonicalProductTypeLabelV1_(row[key]):String(row[key]||'')));
        const expected=key==='layanan'?kanwilCanonicalServiceLabelV1_(f[key]):(key==='kebangsaan'?kanwilCanonicalNationalityLabelV1_(f[key]):(key==='jenis_produk'?kanwilCanonicalProductTypeLabelV1_(f[key]):String(f[key]||'')));
        if(actual!==expected)return false;
      }
    }
    if(needle&&!['nomor_permohonan','nama','no_passport','penjamin'].some(key=>String(row[key]||'').toLocaleLowerCase('id').includes(needle)))return false;
    return true;
  }).sort((a,b)=>String(b.tanggal_permohonan||'').localeCompare(String(a.tanggal_permohonan||''))||
    String(b.committed_at||'').localeCompare(String(a.committed_at||'')));
  const countBy=(key)=>{const counts={};filtered.forEach(row=>{const label=key==='layanan'?kanwilCanonicalServiceLabelV1_(row[key]):(key==='kebangsaan'?kanwilCanonicalNationalityLabelV1_(row[key]):(key==='jenis_produk'?kanwilCanonicalProductTypeLabelV1_(row[key]):(String(row[key]||'').trim()||'Tidak diisi')));counts[label]=(counts[label]||0)+1;});return Object.keys(counts).sort((a,b)=>counts[b]-counts[a]||a.localeCompare(b,'id')).map(label=>({label,count:counts[label]}));};
  const monthlyCounts={};filtered.forEach(row=>{const date=kanwilDateKey_(row.tanggal_permohonan);if(date){const month=date.slice(0,7);monthlyCounts[month]=(monthlyCounts[month]||0)+1;}});
  const nationalityMatrix=buildKanwilNationalityItapMatrixV1_(filtered);
  const analytics={totalPermohonan:filtered.length,jumlahLayanan:countBy('layanan'),jenisKelamin:countBy('jenis_kelamin'),
    kebangsaan:countBy('kebangsaan'),matriksKebangsaan:nationalityMatrix,kategoriProduk:countBy('kategori_produk').filter(item=>KANWIL_ITAP_PRODUCT_CATEGORIES_V1.includes(item.label)),kategoriProdukBelumTerklasifikasi:filtered.filter(row=>!row.kategori_produk).length,jenisProduk:countBy('jenis_produk'),
    bulanan:Object.keys(monthlyCounts).sort().map(month=>({month,count:monthlyCounts[month]}))};
  const rawLimit=f.limit===undefined||f.limit===null||String(f.limit).trim()===''?50:Number(f.limit);
  const rawPage=f.page===undefined||f.page===null||String(f.page).trim()===''?1:Number(f.page);
  if(!Number.isSafeInteger(rawLimit)||rawLimit<1||rawLimit>200)throw new Error('KANWIL_PAGE_LIMIT_INVALID');
  if(!Number.isSafeInteger(rawPage)||rawPage<1||rawPage>1000000)throw new Error('KANWIL_PAGE_NUMBER_INVALID');
  const limit=rawLimit,page=rawPage,start=(page-1)*limit;
  if(!Number.isSafeInteger(start))throw new Error('KANWIL_PAGE_OFFSET_INVALID');
  const pageRows=filtered.slice(start,start+limit);
  kanwilAuditSensitiveReadV1_('KANWIL_RECORDS',pageRows.length,filtered.length,f);
  return {ok:true,contractVersion:'KANWIL_WORKSPACE_DATA_V1',
    totalRows:filtered.length,page,limit,totalPages:Math.max(1,Math.ceil(filtered.length/limit)),
    rows:pageRows,analytics,
    period:{mode:periodMode,fromDate:from||null,toDate:to||null,dateBasis:'tanggal_permohonan'},
    source:'KANWIL_RECORDS',recordState:'COMMITTED',canonicalWrites:false};
}

function resolveKanwilDuplicateV1(stagingId,resolution,reason){
  const user=requireBackOfficeAccess_(),ss=kanwilRequireReady_(),id=String(stagingId||'').trim();
  const choice=String(resolution||'').trim().toUpperCase(),why=String(reason||'').trim();
  const allowed=['CONFIRMED_DUPLICATE','POSSIBLE_REVISION','ESCALATE'];
  if(!id||!allowed.includes(choice)||why.length<8)throw new Error('KANWIL_DUPLICATE_RESOLUTION_INVALID');
  const lock=LockService.getScriptLock();lock.waitLock(30000);
  try{
    const sheets=kanwilSheets_(ss),values=sheets.staging.getDataRange().getValues(),header=kanwilHeader_(sheets.staging);
    const index=values.findIndex((row,i)=>i>0&&String(row[header.staging_id]||'')===id);
    if(index<1)throw new Error('KANWIL_STAGING_NOT_FOUND');
    const row=values[index];kanwilAssertStagingScopeV1_(sheets,row,header);const state=String(row[header.state]||'');
    if(!['VALIDATION_REQUIRED','REVIEW_REQUIRED'].includes(state))throw new Error('KANWIL_DUPLICATE_RESOLUTION_STATE_INVALID');
    let evidence={};try{evidence=JSON.parse(String(row[header.field_evidence_json]||'{}'));}catch(error){throw new Error('KANWIL_DUPLICATE_EVIDENCE_INVALID');}
    const trace=evidence.duplicateTrace;
    if(!trace||!trace.original||!trace.original.stagingId)throw new Error('KANWIL_DUPLICATE_TRACE_MISSING');
    const now=nowIso_(),correlationId=Utilities.getUuid(),hash=String(row[header.payload_sha256]||'');
    const auditReason='resolution='+choice+'; classification='+String(trace.classification||'UNKNOWN')+'; original_staging_id='+String(trace.original.stagingId)+'; reason='+why;
    kanwilAppendEventV1_(sheets,'',id,'DUPLICATE_RESOLUTION',state,state,Number(row[header.revision]),hash,user.email,auditReason,correlationId);
    kanwilAppendAuditV1_(sheets,String(row[header.batch_id]||''),'',id,user.email,'DUPLICATE_RESOLUTION',auditReason,correlationId,String(row[header.file_id]||''));
    return {ok:true,stagingId:id,resolution:choice,classification:trace.classification,recordState:state,updatedAt:now,mutatedApplicationState:false};
  }finally{lock.releaseLock();}
}
