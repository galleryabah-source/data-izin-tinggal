function ensurePeriodClosureSheet_(){
  const ss=getDb_();
  let sh=ss.getSheetByName(SHEETS.PERIOD_CLOSURES);
  const headers=['closure_id','dataset_key','periode','status','closed_by','closed_at','reason','reopened_by','reopened_at','reopen_reason'];
  if(!sh)sh=ss.insertSheet(SHEETS.PERIOD_CLOSURES);
  if(sh.getLastRow()===0)sh.getRange(1,1,1,headers.length).setValues([headers]);
  else {
    const current=sh.getRange(1,1,1,sh.getLastColumn()).getValues()[0].map(x=>String(x||'').trim());
    if(!current.includes('reopen_reason'))sh.getRange(1,sh.getLastColumn()+1).setValue('reopen_reason');
  }
  sh.setFrozenRows(1);
  return sh;
}

function restorePeriodClosureRowV1_(sheet,closureId,priorRow){
  if(!sheet||!closureId)throw new Error('PERIOD_CLOSURE_ROLLBACK_INPUT_INVALID');
  const lastColumn=sheet.getLastColumn(),lastRow=sheet.getLastRow();
  if(lastColumn<1||lastRow<2)throw new Error('PERIOD_CLOSURE_ROLLBACK_SCHEMA_MISSING');
  const headers=sheet.getRange(1,1,1,lastColumn).getValues()[0].map(value=>String(value||'').trim());
  const matches=headers.reduce((found,value,index)=>value==='closure_id'?found.concat(index):found,[]);
  if(matches.length!==1)throw new Error('PERIOD_CLOSURE_ROLLBACK_SCHEMA_INVALID');
  const idIndex=matches[0],rows=sheet.getRange(2,1,lastRow-1,lastColumn).getValues();
  const found=[];
  rows.forEach((row,index)=>{if(String(row[idIndex]||'')===String(closureId))found.push(index+2);});
  if(priorRow===null){
    if(found.length===0)return {ok:true,restored:true,removed:false};
    if(found.length!==1)throw new Error('PERIOD_CLOSURE_ROLLBACK_ID_NOT_UNIQUE');
    sheet.deleteRow(found[0]);
    SpreadsheetApp.flush();
    const afterLast=sheet.getLastRow();
    if(afterLast>=2&&sheet.getRange(2,1,afterLast-1,lastColumn).getValues().some(row=>String(row[idIndex]||'')===String(closureId)))
      throw new Error('PERIOD_CLOSURE_ROLLBACK_VERIFY_FAILED');
    return {ok:true,restored:true,removed:true};
  }
  if(found.length!==1)throw new Error(found.length?'PERIOD_CLOSURE_ROLLBACK_ID_NOT_UNIQUE':'PERIOD_CLOSURE_ROLLBACK_ROW_MISSING');
  if(priorRow.length!==lastColumn)throw new Error('PERIOD_CLOSURE_ROLLBACK_WIDTH_MISMATCH');
  sheet.getRange(found[0],1,1,lastColumn).setValues([priorRow]);
  SpreadsheetApp.flush();
  const restored=sheet.getRange(found[0],1,1,lastColumn).getValues()[0];
  if(JSON.stringify(restored)!==JSON.stringify(priorRow))throw new Error('PERIOD_CLOSURE_ROLLBACK_VERIFY_FAILED');
  return {ok:true,restored:true,removed:false};
}
function periodClosureAuditFailureV1_(closureId,auditError,rollbackError){
  throw new Error('PERIOD_CLOSURE_RECONCILIATION_REQUIRED: '+String(closureId||'')+
    ': audit='+String(auditError&&auditError.message||auditError)+
    '; rollback='+String(rollbackError&&rollbackError.message||rollbackError));
}
function getPeriodClosureRows_(){
  const sh=ensurePeriodClosureSheet_(),v=sh.getDataRange().getValues();
  if(v.length<2)return [];
  const h=v[0],i=Object.fromEntries(h.map((x,n)=>[x,n]));
  return v.slice(1).filter(r=>String(r[i.closure_id]||'').trim()).map(r=>({
    closureId:String(r[i.closure_id]||''),
    datasetKey:String(r[i.dataset_key]||''),
    periode:String(r[i.periode]||''),
    status:String(r[i.status]||'OPEN').toUpperCase(),
    closedBy:String(r[i.closed_by]||''),
    closedAt:String(r[i.closed_at]||''),
    reason:String(r[i.reason]||''),
    reopenReason:i.reopen_reason===undefined?'':String(r[i.reopen_reason]||''),
    reopenedBy:String(r[i.reopened_by]||''),
    reopenedAt:String(r[i.reopened_at]||'')
  }));
}

function getClosedPeriods_(datasetKey){
  return getPeriodClosureRows_().filter(x=>x.datasetKey===datasetKey&&x.status==='CLOSED').map(x=>x.periode);
}

function assertPeriodsOpenForImport_(datasetKey,rows){
  const periods=[...new Set((rows||[]).map(r=>String(r[0]||'').trim()).filter(Boolean))];
  const closed=new Set(getClosedPeriods_(datasetKey));
  const blocked=periods.filter(p=>closed.has(p));
  if(blocked.length)throw new Error('PERIOD_CLOSED: '+datasetKey+' '+blocked.join(', ')+'. Gunakan controlled correction dengan membuka periode secara resmi.');
  return true;
}

function listPeriodClosures(){
  requirePermission_('audit.read');
  return getPeriodClosureRows_().sort((a,b)=>a.datasetKey.localeCompare(b.datasetKey)||a.periode.localeCompare(b.periode));
}

function closePeriod(datasetKey,periode,reason){
  requirePermission_('admin.config');
  const lock=LockService.getScriptLock();
  lock.waitLock(30000);
  try{return closePeriodLocked_(datasetKey,periode,reason);}finally{lock.releaseLock();}
}

function closePeriodLocked_(datasetKey,periode,reason){
  const user=requirePermission_('admin.config');
  const key=String(datasetKey||'').trim(),period=String(periode||'').trim(),why=String(reason||'').trim();
  if(!DATASET_CONTRACTS[key])throw new Error('DATASET_CONTRACT_NOT_FOUND: '+key);
  if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(period))throw new Error('Periode harus YYYY-MM dengan bulan 01-12.');
  if(!why)throw new Error('Alasan closing wajib diisi.');
  const existing=getPeriodClosureRows_().find(x=>x.datasetKey===key&&x.periode===period);
  if(existing&&existing.status==='CLOSED')return {ok:true,alreadyClosed:true,closureId:existing.closureId,datasetKey:key,periode:period};
  const dashboard=key==='RESIDENCE_PERMIT_SERVICE_MONTHLY'
    ?getResidencePermitDashboard_({periode:period,metric:'total'})
    :getServiceDashboard_(key,DATASET_CONTRACTS[key].measures,{periode:period,metric:'total'});
  if(!Number(dashboard.rowCount||0))throw new Error('PERIOD_EMPTY: tidak ada data untuk periode '+period+'.');
  const sh=ensurePeriodClosureSheet_(),now=nowIso_(),id=existing?existing.closureId:Utilities.getUuid();
  let priorRow=null;
  if(existing){
    const v=sh.getDataRange().getValues(),h=v[0],i=Object.fromEntries(h.map((x,n)=>[x,n]));
    const matches=v.map((r,index)=>({r,index})).filter(x=>x.index>0&&String(x.r[i.closure_id]||'')===id);
    if(matches.length!==1)throw new Error('PERIOD_CLOSURE_ID_NOT_UNIQUE');
    const row=matches[0].index+1;
    priorRow=matches[0].r.slice();
    sh.getRange(row,i.status+1,1,7).setValues([['CLOSED',user.email,now,why,'','','']]);
    // A new close cycle must not retain the previous cycle's reopen reason.
    if(i.reopen_reason!==undefined)sh.getRange(row,i.reopen_reason+1).clearContent();
  }else{
    sh.appendRow([id,key,period,'CLOSED',user.email,now,why,'','']);
  }
  try{
    appendAudit_('PERIOD_CLOSE',key,id,Number(dashboard.rowCount||0),'SUCCESS',JSON.stringify({periode:period,reason:why,grandTotal:Number(dashboard.grandTotal||0)}));
  }catch(auditError){
    try{restorePeriodClosureRowV1_(sh,id,priorRow);}
    catch(rollbackError){periodClosureAuditFailureV1_(id,auditError,rollbackError);}
    throw new Error('PERIOD_CLOSURE_AUDIT_FAILED_ROLLED_BACK: '+id+': '+String(auditError&&auditError.message||auditError));
  }
  return {ok:true,closureId:id,datasetKey:key,periode:period,status:'CLOSED',rowCount:Number(dashboard.rowCount||0),grandTotal:Number(dashboard.grandTotal||0)};
}

function reopenPeriod(datasetKey,periode,reason){
  requirePermission_('admin.config');
  const lock=LockService.getScriptLock();
  lock.waitLock(30000);
  try{return reopenPeriodLocked_(datasetKey,periode,reason);}finally{lock.releaseLock();}
}

function reopenPeriodLocked_(datasetKey,periode,reason){
  const user=requirePermission_('admin.config');
  const key=String(datasetKey||'').trim(),period=String(periode||'').trim(),why=String(reason||'').trim();
  if(!DATASET_CONTRACTS[key])throw new Error('DATASET_CONTRACT_NOT_FOUND: '+key);
  if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(period))throw new Error('Periode harus YYYY-MM dengan bulan 01-12.');
  if(!why)throw new Error('Alasan controlled correction wajib diisi.');
  const sh=ensurePeriodClosureSheet_(),v=sh.getDataRange().getValues(),h=v[0],i=Object.fromEntries(h.map((x,n)=>[x,n]));
  const rowIndex=v.findIndex(r=>String(r[i.dataset_key]||'')===key&&String(r[i.periode]||'')===period)+1;
  if(rowIndex<=0)throw new Error('PERIOD_NOT_CLOSED: '+key+' '+period);
  const current=String(v[rowIndex-1][i.status]||'OPEN').toUpperCase();
  if(current!=='CLOSED')throw new Error('PERIOD_NOT_CLOSED: '+key+' '+period);
  const now=nowIso_();
  if(i.reopen_reason===undefined)throw new Error('PERIOD_CLOSURE_SCHEMA_MISSING: reopen_reason');
  const closureId=String(v[rowIndex-1][i.closure_id]||''),priorRow=v[rowIndex-1].slice();
  sh.getRange(rowIndex,i.status+1,1,3).setValues([['OPEN',String(v[rowIndex-1][i.closed_by]||''),String(v[rowIndex-1][i.closed_at]||'')]]);
  sh.getRange(rowIndex,i.reopen_reason+1).setValue(why);
  sh.getRange(rowIndex,i.reopened_by+1,1,2).setValues([[user.email,now]]);
  try{
    appendAudit_('PERIOD_REOPEN',key,closureId,0,'SUCCESS',JSON.stringify({periode:period,reason:why,correction:true}));
  }catch(auditError){
    try{restorePeriodClosureRowV1_(sh,closureId,priorRow);}
    catch(rollbackError){periodClosureAuditFailureV1_(closureId,auditError,rollbackError);}
    throw new Error('PERIOD_CLOSURE_AUDIT_FAILED_ROLLED_BACK: '+closureId+': '+String(auditError&&auditError.message||auditError));
  }
  return {ok:true,datasetKey:key,periode:period,status:'OPEN',correctionRequired:true};
}
