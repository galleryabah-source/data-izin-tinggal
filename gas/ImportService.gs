function parseDelimited_(text){
  const raw=String(text||'').replace(/\r\n/g,'\n').replace(/\r/g,'\n').split('\n').filter(x=>x.trim()!=='');
  if(!raw.length)throw new Error('Data kosong.');
  const sample=raw.slice(0,5).join('\n'),counts={tab:(sample.match(/\t/g)||[]).length,semi:(sample.match(/;/g)||[]).length,comma:(sample.match(/,/g)||[]).length};
  const key=Object.keys(counts).sort((a,b)=>counts[b]-counts[a])[0],delimiter={tab:'\t',semi:';',comma:','}[key]||'\t';
  return raw.map(line=>parseDelimitedLine_(line,delimiter));
}
function parseDelimitedLine_(line,delimiter){
  const out=[],buf=[];let quoted=false;
  for(let i=0;i<line.length;i++){
    const ch=line[i];
    if(ch==='"'){if(quoted&&line[i+1]==='"'){buf.push('"');i++;}else quoted=!quoted;continue;}
    if(ch===delimiter&&!quoted){out.push(buf.join('').trim());buf.length=0;continue;}
    buf.push(ch);
  }
  out.push(buf.join('').trim());return out;
}
function normalizePeriod_(value){
  const s=String(value||'').trim().toUpperCase().replace(/\s+/g,' ');
  if(/^[0-9]{4}-(0[1-9]|1[0-2])$/.test(s))return s;
  const m=s.match(/^(JAN|JANUARI|FEB|FEBRUARI|MAR|MARET|APR|APRIL|MEI|MAY|JUN|JUNI|JUL|JULI|AGU|AGS|AGUST|AGUSTUS|SEP|SEPT|SEPTEMBER|OKT|OKTOBER|NOV|NOVEMBER|DES|DESEMBER)[ -](20[0-9]{2})$/);
  const names={JAN:'01',JANUARI:'01',FEB:'02',FEBRUARI:'02',MAR:'03',MARET:'03',APR:'04',APRIL:'04',MEI:'05',MAY:'05',JUN:'06',JUNI:'06',JUL:'07',JULI:'07',AGU:'08',AGS:'08',AGUST:'08',AGUSTUS:'08',SEP:'09',SEPT:'09',SEPTEMBER:'09',OKT:'10',OKTOBER:'10',NOV:'11',NOVEMBER:'11',DES:'12',DESEMBER:'12'};
  if(m)return m[2]+'-'+names[m[1]];
  const n=s.match(/^([0-9]{1,2})[-/]((20)[0-9]{2})$/);if(n&&Number(n[1])>=1&&Number(n[1])<=12)return n[2]+'-'+('0'+n[1]).slice(-2);
  throw new Error('Periode harus berupa YYYY-MM atau nama bulan + tahun.');
}
function normalizePeriodCell_(value){
  if(value===null||value===undefined||String(value).trim()==='')return '';
  if(value instanceof Date)return Utilities.formatDate(value,APP.TZ,'yyyy-MM');
  return normalizePeriod_(value);
}
function normalizeInteger_(value,key){
  const s=String(value===null||value===undefined?'':value).trim();if(s==='')throw new Error(key+' wajib diisi.');
  const n=Number(s.replace(/,/g,''));if(!Number.isFinite(n)||!Number.isInteger(n)||n<0)throw new Error(key+' harus bilangan bulat >= 0.');return n;
}
function assertImportCellSafeV1_(value,key){
  if(typeof value!=='string')return;
  const candidate=value.replace(/^[\s\uFEFF]+/,'');
  if(/^[=+\-@]/.test(candidate))throw new Error('IMPORT_FORMULA_INJECTION_BLOCKED: '+String(key||'cell'));
}
function validateRows_(schema,rows){
  if(rows.length>APP.MAX_IMPORT_ROWS)throw new Error('Maksimum '+APP.MAX_IMPORT_ROWS+' baris per import.');
  const errors=[],valid=[],duplicateRows=[];
  const contract=schema.contractKey?DATASET_CONTRACTS[schema.contractKey]:null;
  const inputColumns=schema.sourceColumns||schema.columns;
  const positions=Object.fromEntries(inputColumns.map((c,i)=>[c,i]));
  if(contract){
    const missing=contract.required.filter(k=>!inputColumns.includes(k));if(missing.length)throw new Error('Kolom wajib contract v'+contract.version+' belum tersedia: '+missing.join(', '));
  }else{
    const required=getDictionary_().filter(d=>d.required).map(d=>d.key),missing=required.filter(k=>!schema.columns.includes(k));
    if(missing.length)throw new Error('Kolom wajib belum tersedia: '+missing.join(', '));
  }
  const seen={};
  let existing={};
  if(contract){
    const dataset=getDatasetBySignature_(schema.signature);
    if(dataset){
      const sh=getDb_().getSheetByName(dataset.sheetName),values=sh.getDataRange().getValues(),header=values[0]||[],hi=Object.fromEntries(header.map((x,i)=>[x,i])),pi=hi.periode,oi=hi.kantor_imigrasi;
      if(pi!==undefined&&oi!==undefined)values.slice(1).forEach(r=>{existing[String(r[pi])+'|'+String(r[oi]).trim().toUpperCase()]=true;});
    }
  }
  rows.forEach((r,n)=>{
    const rowNumber=n+2;if(r.length!==inputColumns.length){errors.push({row:rowNumber,error:'Jumlah kolom tidak sesuai'});return;}
    try{
      r.forEach((value,index)=>assertImportCellSafeV1_(value,inputColumns[index]));
      let out;
      if(contract){
        out=contract.columns.map(key=>{
          if(contract.derived.includes(key))return null;
          const raw=r[positions[key]];
          if(key==='periode')return normalizePeriod_(raw);
          if(key==='kantor_imigrasi')return String(raw||'').trim();
          return normalizeInteger_(raw,key);
        });
        if(!out[contract.columns.indexOf('kantor_imigrasi')])throw new Error('kantor_imigrasi wajib diisi.');
        const derivedTotalKey=contract.derived.find(k=>k==='total'||k==='total_permohonan'||k==='total_layanan')||'',measureKeys=contract.measures||contract.columns.filter(k=>!contract.businessKey.includes(k)&&!contract.derived.includes(k));
        const total=measureKeys.reduce((sum,key)=>sum+Number(out[contract.columns.indexOf(key)]||0),0);
        if(derivedTotalKey){
          const totalPosition=positions[derivedTotalKey],provided=totalPosition===undefined||String(r[totalPosition]||'').trim()===''?null:normalizeInteger_(r[totalPosition],derivedTotalKey);
          if(provided!==null&&provided!==total)throw new Error('total tidak cocok; expected '+total+', received '+provided+'.');
          out[contract.columns.indexOf(derivedTotalKey)]=total;
        }
        const key=out[0]+'|'+out[1].trim().toUpperCase();
        if(seen[key]||existing[key]){duplicateRows.push(rowNumber);errors.push({row:rowNumber,error:'Duplikat business key: '+key});return;}
        seen[key]=true;
      }else out=r;
      valid.push(out);
    }catch(e){errors.push({row:rowNumber,error:String(e.message||e)});}
  });
  return {valid,errors,duplicates:duplicateRows.length};
}
function previewImport(pastedText){
  const user=requirePermission_('dataset.import'),matrix=parseDelimited_(pastedText);if(matrix.length<2)throw new Error('Header dan minimal satu baris data diperlukan.');
  const schema=detectSchema_(matrix[0]),check=validateRows_(schema,matrix.slice(1)),dataset=getDatasetBySignature_(schema.signature);
  return {ok:true,dataset:dataset||{datasetKey:schema.datasetKey,sheetName:APP.SHEET_PREFIX+schema.datasetKey,columns:schema.columns,rowCount:0},schema,preview:check.valid.slice(0,20),validRows:check.valid.length,rejectedRows:check.errors.length,duplicates:check.duplicates,errors:check.errors.slice(0,50),actor:user.email};
}
function rollbackImportRowsV1_(sheet,start,expectedRows){
  const rows=Array.isArray(expectedRows)?expectedRows:[];
  if(!sheet||!Number.isInteger(start)||start<2||!rows.length||!Array.isArray(rows[0])||!rows[0].length)
    throw new Error('IMPORT_ROLLBACK_INPUT_INVALID');
  const lastRow=sheet.getLastRow();
  if(lastRow<start)return {ok:true,removedRows:0};
  if(lastRow>start+rows.length-1)throw new Error('IMPORT_ROLLBACK_RANGE_CHANGED');
  const actualCount=lastRow-start+1;
  const actual=sheet.getRange(start,1,actualCount,rows[0].length).getValues();
  const expected=rows.slice(0,actualCount);
  if(JSON.stringify(actual)!==JSON.stringify(expected))throw new Error('IMPORT_ROLLBACK_DATA_MISMATCH');
  sheet.deleteRows(start,actualCount);
  SpreadsheetApp.flush();
  return {ok:true,removedRows:actualCount};
}

function assertImportAppendSlotV1_(sheet,start,expectedRows,phase){
  if(!sheet||!Number.isInteger(start)||start<2||!Array.isArray(expectedRows)||!expectedRows.length||!Array.isArray(expectedRows[0])||!expectedRows[0].length)
    throw new Error('IMPORT_APPEND_CHECK_INPUT_INVALID');
  const expectedLastRow=start+expectedRows.length-1;
  const lastRow=sheet.getLastRow();
  if(phase==='BEFORE_WRITE'){
    if(lastRow!==start-1)throw new Error('IMPORT_APPEND_CONCURRENT_MODIFICATION: expected last row '+(start-1)+', received '+lastRow);
    const target=sheet.getRange(start,1,expectedRows.length,expectedRows[0].length).getValues();
    if(target.some(row=>row.some(value=>value!==''&&value!==null)))
      throw new Error('IMPORT_APPEND_TARGET_NOT_EMPTY');
    return {ok:true,expectedLastRow};
  }
  if(phase==='AFTER_WRITE'){
    if(lastRow!==expectedLastRow)throw new Error('IMPORT_APPEND_POSTCONDITION_FAILED: expected last row '+expectedLastRow+', received '+lastRow);
    const actual=sheet.getRange(start,1,expectedRows.length,expectedRows[0].length).getValues();
    if(JSON.stringify(actual)!==JSON.stringify(expectedRows))throw new Error('IMPORT_APPEND_POSTCONDITION_DATA_MISMATCH');
    return {ok:true,expectedLastRow};
  }
  throw new Error('IMPORT_APPEND_CHECK_PHASE_INVALID');
}

function assertImportJournalReadyV1_(spreadsheet){
  const importLog=spreadsheet.getSheetByName(SHEETS.IMPORT_LOG);
  const auditLog=spreadsheet.getSheetByName(SHEETS.AUDIT_LOG);
  if(!importLog||importLog.getLastRow()<1||importLog.getLastColumn()<1)throw new Error('IMPORT_LOG_NOT_READY');
  if(!auditLog||auditLog.getLastRow()<1||auditLog.getLastColumn()<1)throw new Error('AUDIT_LOG_NOT_READY');
  const importHeaders=importLog.getRange(1,1,1,importLog.getLastColumn()).getValues()[0].map(String);
  const auditHeaders=auditLog.getRange(1,1,1,auditLog.getLastColumn()).getValues()[0].map(String);
  const requiredImport=['batch_id','timestamp','actor','dataset_key','schema_version','row_count','accepted','rejected','duplicates','status','error_summary'];
  const requiredAudit=['event_id','timestamp','actor','action','dataset_key','batch_id','affected_rows','status','details'];
  if(JSON.stringify(importHeaders)!==JSON.stringify(requiredImport))throw new Error('IMPORT_LOG_SCHEMA_INVALID');
  if(JSON.stringify(auditHeaders)!==JSON.stringify(requiredAudit))throw new Error('AUDIT_LOG_SCHEMA_INVALID');
  return {importLog,statusIndex:importHeaders.indexOf('status'),errorIndex:importHeaders.indexOf('error_summary')};
}

function commitImport(pastedText){return commitImportInternalV1_(pastedText,null);}

function commitImportInternalV1_(pastedText,sourceProvenance){
  requirePermission_('dataset.import');
  const matrix=parseDelimited_(pastedText);if(matrix.length<2)throw new Error('Header dan minimal satu baris data diperlukan.');
  const schema=detectSchema_(matrix[0]),lock=LockService.getScriptLock();lock.waitLock(30000);
  try{
    // Reauthorize after waiting. All transaction state is evaluated under one lock.
    const user=requirePermission_('dataset.import');
    const check=validateRows_(schema,matrix.slice(1));if(!check.valid.length)throw new Error('Tidak ada baris valid untuk diimpor.');
    if(DATASET_CONTRACTS[schema.contractKey||''])assertPeriodsOpenForImport_(schema.contractKey,check.valid);
    // Validate both journals before dataset provisioning to avoid orphan metadata
    // when the import/audit schema is absent or malformed.
    const journal=assertImportJournalReadyV1_(getDb_());
    const dataset=ensureDatasetLockedV1_(schema,user.email),sh=getDb_().getSheetByName(dataset.sheetName),batchId=Utilities.getUuid();
    const start=sh.getLastRow()+1,importLog=journal.importLog;
    const statusIndex=journal.statusIndex,errorIndex=journal.errorIndex;
    // Script Lock does not serialize manual edits or writes from other Apps Script projects.
    // Check the append slot immediately before writing and verify the exact persisted range.
    assertImportAppendSlotV1_(sh,start,check.valid,'BEFORE_WRITE');
    let logRow=0,writeAttempted=false,auditCommitted=false,cacheGeneration=null;
    try{
      logRow=importLog.getLastRow()+1;
      importLog.appendRow([batchId,nowIso_(),user.email,dataset.datasetKey,schema.contractVersion||'1',matrix.length-1,check.valid.length,check.errors.length,check.duplicates,'PENDING',check.errors.slice(0,10).map(x=>x.error).join('; ')]);
      writeAttempted=true;
      sh.getRange(start,1,check.valid.length,schema.columns.length).setValues(check.valid);
      assertImportAppendSlotV1_(sh,start,check.valid,'AFTER_WRITE');
      dataset.rowCount=sh.getLastRow()-1;updateDatasetRowCount_(dataset);
      // Recheck after registry update to detect an external append before journal commit.
      assertImportAppendSlotV1_(sh,start,check.valid,'AFTER_WRITE');
      cacheGeneration=bumpReadCacheGeneration_();
      appendAudit_('IMPORT_COMMIT',dataset.datasetKey,batchId,check.valid.length,'SUCCESS',JSON.stringify({rejected:check.errors.length,duplicates:check.duplicates,contractVersion:schema.contractVersion,cacheGeneration,sourceProvenance:sourceProvenance||null}));
      auditCommitted=true;
      importLog.getRange(logRow,statusIndex+1).setValue('SUCCESS');
      SpreadsheetApp.flush();
      return {ok:true,batchId,datasetKey:dataset.datasetKey,inserted:check.valid.length,rejected:check.errors.length,duplicates:check.duplicates,rowCount:dataset.rowCount,cacheGeneration};
    }catch(commitError){
      const recovery=[];
      let rollbackComplete=true;
      if(writeAttempted){
        try{rollbackImportRowsV1_(sh,start,check.valid);}
        catch(rollbackError){rollbackComplete=false;recovery.push('DATA_ROLLBACK:'+String(rollbackError&&rollbackError.message||rollbackError));}
        try{dataset.rowCount=Math.max(0,sh.getLastRow()-1);updateDatasetRowCount_(dataset);}
        catch(registryError){rollbackComplete=false;recovery.push('REGISTRY_RECONCILIATION:'+String(registryError&&registryError.message||registryError));}
        try{bumpReadCacheGeneration_();}
        catch(cacheError){rollbackComplete=false;recovery.push('CACHE_INVALIDATION:'+String(cacheError&&cacheError.message||cacheError));}
      }
      try{
        appendAudit_(auditCommitted?'IMPORT_ROLLBACK':'IMPORT_COMMIT_FAILED',dataset.datasetKey,batchId,check.valid.length,rollbackComplete?'SUCCESS':'FAILED',
          JSON.stringify({reason:String(commitError&&commitError.message||commitError),auditCommitted,rollbackComplete,recovery}));
      }catch(auditError){rollbackComplete=false;recovery.push('FAILURE_AUDIT:'+String(auditError&&auditError.message||auditError));}
      if(logRow&&importLog.getLastRow()>=logRow){
        try{
          importLog.getRange(logRow,statusIndex+1).setValue(rollbackComplete?'FAILED':'RECONCILIATION_REQUIRED');
          importLog.getRange(logRow,errorIndex+1).setValue([String(commitError&&commitError.message||commitError)].concat(recovery).join('; ').slice(0,2000));
          SpreadsheetApp.flush();
        }catch(logError){rollbackComplete=false;recovery.push('IMPORT_LOG_RECONCILIATION:'+String(logError&&logError.message||logError));}
      }
      if(!rollbackComplete)throw new Error('IMPORT_COMMIT_RECONCILIATION_REQUIRED:'+batchId+':'+recovery.join('|'));
      throw new Error('IMPORT_COMMIT_FAILED_ROLLED_BACK:'+batchId+':'+String(commitError&&commitError.message||commitError));
    }
  }finally{lock.releaseLock();}
}
