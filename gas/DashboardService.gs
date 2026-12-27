function normalizeReadFiltersV1_(filters,options){
  const input=filters&&typeof filters==='object'&&!Array.isArray(filters)?filters:{};
  const opts=options&&typeof options==='object'?options:{};
  const output={};
  const text=(key,max,pattern,code)=>{
    const value=String(input[key]===null||input[key]===undefined?'':input[key]).trim();
    if(value.length>max)throw new Error(code+'_TOO_LONG');
    if(value&&pattern&&!pattern.test(value))throw new Error(code+'_INVALID');
    output[key]=value;
  };
  if(opts.year!==false){
    text('tahun',4,/^[0-9]{4}$/,'READ_FILTER_YEAR');
  }
  text('periode',7,/^[0-9]{4}-(0[1-9]|1[0-2])$/,'READ_FILTER_PERIOD');
  text('kantor_imigrasi',160,null,'READ_FILTER_OFFICE');
  text('metric',64,/^[a-zA-Z0-9_]*$/,'READ_FILTER_METRIC');
  if(opts.search)text('search',120,null,'READ_FILTER_SEARCH');
  if(opts.sort){
    text('sortBy',64,/^[a-zA-Z0-9_]*$/,'READ_FILTER_SORT');
    const direction=String(input.sortDir||'asc').trim().toLowerCase();
    if(direction!=='asc'&&direction!=='desc')throw new Error('READ_FILTER_SORT_DIRECTION_INVALID');
    output.sortDir=direction;
    const pageRaw=input.page===undefined||input.page===null||input.page===''?1:Number(input.page);
    const sizeRaw=input.pageSize===undefined||input.pageSize===null||input.pageSize===''?20:Number(input.pageSize);
    if(!Number.isSafeInteger(pageRaw)||pageRaw<1||pageRaw>100000)throw new Error('READ_FILTER_PAGE_INVALID');
    if(!Number.isSafeInteger(sizeRaw)||sizeRaw<1||sizeRaw>100)throw new Error('READ_FILTER_PAGE_SIZE_INVALID');
    output.page=pageRaw;
    output.pageSize=Math.max(10,sizeRaw);
  }
  return output;
}

function getDashboardSummary(){
  requirePermission_('dashboard.read');
  const datasets=listDatasets();
  let total=0;
  datasets.forEach(d=>total+=d.rowCount);
  return {totalRecords:total,datasets:datasets.map(d=>({datasetKey:d.datasetKey,rowCount:d.rowCount,columns:d.columns}))};
}

function getResidencePermitDashboard(filters){
  requirePermission_('dashboard.read');
  return getResidencePermitDashboard_(filters);
}

function getResidencePermitDashboard_(filters){
  filters=normalizeReadFiltersV1_(filters);
  const cacheKey=readCacheKey_('dashboard',{dataset:'RESIDENCE_PERMIT_SERVICE_MONTHLY',filters:filters||{}});
  const cached=readCacheGet_(cacheKey);if(cached)return cached;
  const datasetKey='RESIDENCE_PERMIT_SERVICE_MONTHLY';
  const contract=DATASET_CONTRACTS[datasetKey];
  if(!contract)throw new Error('DATASET_CONTRACT_NOT_FOUND: '+datasetKey);
  const ss=getDb_();
  const registry=ss.getSheetByName(SHEETS.DATASET_REGISTRY);
  const rv=registry.getDataRange().getValues();
  const rh=rv[0]||[];
  const ri=Object.fromEntries(rh.map((x,n)=>[x,n]));
  const reg=rv.slice(1).find(r=>String(r[ri.dataset_key]||'')===datasetKey&&String(r[ri.status]||'').toUpperCase()==='ACTIVE');
  if(!reg)throw new Error('DATASET_NOT_REGISTERED');
  const sheetName=String(reg[ri.sheet_name]||APP.SHEET_PREFIX+datasetKey);
  const sh=ss.getSheetByName(sheetName);
  if(!sh)throw new Error('DATASET_SHEET_NOT_FOUND: '+sheetName);
  const values=sh.getDataRange().getValues();
  if(values.length<2)return {datasetKey,rowCount:0,grandTotal:0,monthly:[],offices:[],services:[]};
  const header=values[0];
  const hi=Object.fromEntries(header.map((x,n)=>[x,n]));
  const requestedPeriod=String((filters&&filters.periode)||'').trim();
  const requestedOffice=String((filters&&filters.kantor_imigrasi)||'').trim();
  const requestedMetric=String((filters&&filters.metric)||'total').trim()||'total';
  const allRows=values.slice(1).filter(r=>r.some(v=>String(v)!==''));
  const periodOf_=r=>{
    const raw=r[hi.periode];
    return raw instanceof Date ? Utilities.formatDate(raw,APP.TZ,'yyyy-MM') : String(raw||'').trim();
  };
  const officeOf_=r=>String(r[hi.kantor_imigrasi]||'').trim();
  const availablePeriods=[...new Set(allRows.map(periodOf_).filter(Boolean))].sort();
  const availableOffices=[...new Set(allRows.map(officeOf_).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'id'));
  const rows=allRows.filter(r=>
    (!requestedPeriod || periodOf_(r)===requestedPeriod) &&
    (!requestedOffice || officeOf_(r)===requestedOffice)
  );
  const serviceColumns=contract.measures.slice();
  const supportedMetrics=['total'].concat(serviceColumns);
  if(supportedMetrics.indexOf(requestedMetric)===-1)throw new Error('DASHBOARD_METRIC_NOT_SUPPORTED: '+requestedMetric);
  const metricIndex=requestedMetric==='total'?hi.total:hi[requestedMetric];
  if(metricIndex===undefined)throw new Error('DASHBOARD_METRIC_COLUMN_NOT_FOUND: '+requestedMetric);
  const monthly={},offices={},services={};
  serviceColumns.forEach(c=>services[c]=0);
  let grandTotal=0;
  rows.forEach(r=>{
    const period=periodOf_(r);
    const office=officeOf_(r);
    const total=Number(r[hi.total]||0),metricValue=Number(r[metricIndex]||0);
    grandTotal+=metricValue;
    if(!monthly[period])monthly[period]={periode:period,total:0,rows:0};
    monthly[period].total+=metricValue;
    monthly[period].rows++;
    if(!offices[office])offices[office]={kantor_imigrasi:office,total:0,rows:0};
    offices[office].total+=metricValue;
    offices[office].rows++;
    serviceColumns.forEach(c=>services[c]+=Number(r[hi[c]]||0));
  });
  return readCachePut_(cacheKey,{datasetKey,rowCount:rows.length,filters:{periode:requestedPeriod,kantor_imigrasi:requestedOffice,metric:requestedMetric,availablePeriods,availableOffices},metric:requestedMetric,grandTotal,monthly:Object.values(monthly).sort((a,b)=>a.periode.localeCompare(b.periode)),offices:Object.values(offices).sort((a,b)=>b.total-a.total),services:serviceColumns.map(c=>({key:c,total:services[c]}))},READ_CACHE_TTL_SEC);
}




function getPassportDashboard(filters){
  requirePermission_('dashboard.read');
  const f=normalizeReadFiltersV1_(filters);
  const year=String(f.tahun||'2026').trim();
  if(year==='2025')return getServiceDashboard_('PASSPORT_SERVICE_MONTHLY_2025',['m_paspor','walk_in','prioritas','percepatan','eazy','inovasi','bap'],f,'total_permohonan');
  return getServiceDashboard_('PASSPORT_SERVICE_MONTHLY',['biasa_24','biasa_48','elektronik_48','e_polikarbonat'],f,'total');
}

function getServiceDashboard_(datasetKey,serviceColumns,filters,totalColumn){
  filters=normalizeReadFiltersV1_(filters);
  const cacheKey=readCacheKey_('dashboard',{dataset:datasetKey,filters:filters||{}});
  const cached=readCacheGet_(cacheKey);if(cached)return cached;
  const d=getActiveDatasetContract_(datasetKey);
  const values=d.sheet.getDataRange().getValues();
  const emptyFilters={tahun:String((filters&&filters.tahun)||''),periode:'',kantor_imigrasi:'',metric:'total',availableYears:['2025','2026'],availablePeriods:[],availableOffices:[]};
  if(values.length<2)return {datasetKey,rowCount:0,metric:'total',grandTotal:0,monthly:[],offices:[],services:[],filters:emptyFilters};
  const header=values[0],hi=Object.fromEntries(header.map((x,n)=>[x,n]));
  const requestedYear=String((filters&&filters.tahun)||'').trim();
  const requestedPeriod=String((filters&&filters.periode)||'').trim();
  const requestedOffice=String((filters&&filters.kantor_imigrasi)||'').trim();
  const requestedMetric=String((filters&&filters.metric)||'total').trim()||'total';
  const totalKey=totalColumn||'total';
  const supportedMetrics=['total'].concat(serviceColumns);
  if(supportedMetrics.indexOf(requestedMetric)===-1)throw new Error('DASHBOARD_METRIC_NOT_SUPPORTED: '+requestedMetric);
  const metricIndex=requestedMetric==='total'?hi[totalKey]:hi[requestedMetric];
  if(requestedMetric==='total'&&metricIndex===undefined&&serviceColumns.length===0)throw new Error('DASHBOARD_METRIC_COLUMN_NOT_FOUND: total');
  if(requestedMetric!=='total'&&metricIndex===undefined)throw new Error('DASHBOARD_METRIC_COLUMN_NOT_FOUND: '+requestedMetric);
  const totalValueOf_=r=>{
    const raw=metricIndex===undefined?'':r[metricIndex];
    if(raw!==null&&raw!==undefined&&String(raw).trim()!=='')return Number(raw)||0;
    return serviceColumns.reduce((sum,col)=>sum+Number(r[hi[col]]||0),0);
  };
  const allRows=values.slice(1).filter(r=>r.some(v=>String(v)!==''));
  const periodOf_=r=>{const raw=r[hi.periode];return raw instanceof Date?Utilities.formatDate(raw,APP.TZ,'yyyy-MM'):String(raw||'').trim();};
  const officeOf_=r=>String(r[hi.kantor_imigrasi]||'').trim();
  const availablePeriods=[...new Set(allRows.map(periodOf_).filter(Boolean))].sort();
  const availableOffices=[...new Set(allRows.map(officeOf_).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'id'));
  const availableYears=['2025','2026'];
  const rows=allRows.filter(r=>
    (!requestedYear||periodOf_(r).slice(0,4)===requestedYear)&&
    (!requestedPeriod||periodOf_(r)===requestedPeriod)&&
    (!requestedOffice||officeOf_(r)===requestedOffice)
  );
  const monthly={},offices={},services={};serviceColumns.forEach(c=>services[c]=0);
  let grandTotal=0;
  rows.forEach(r=>{
    const period=periodOf_(r),office=officeOf_(r),metricValue=requestedMetric==='total'?totalValueOf_(r):Number(r[metricIndex]||0);
    grandTotal+=metricValue;
    if(!monthly[period])monthly[period]={periode:period,total:0,rows:0};
    monthly[period].total+=metricValue;monthly[period].rows++;
    if(!offices[office])offices[office]={kantor_imigrasi:office,total:0,rows:0};
    offices[office].total+=metricValue;offices[office].rows++;
    serviceColumns.forEach(col=>services[col]+=Number(r[hi[col]]||0));
  });
  const selectedYear=requestedYear||((availablePeriods[0]||'').slice(0,4));
  return readCachePut_(cacheKey,{datasetKey,rowCount:rows.length,metric:requestedMetric,grandTotal,monthly:Object.values(monthly).sort((x,y)=>x.periode.localeCompare(y.periode)),offices:Object.values(offices).sort((x,y)=>y.total-x.total),services:serviceColumns.map(col=>({key:col,total:services[col]})),filters:{tahun:selectedYear,periode:requestedPeriod,kantor_imigrasi:requestedOffice,metric:requestedMetric,availableYears,availablePeriods,availableOffices}},READ_CACHE_TTL_SEC);
}

function getPassportMap(filters){
  requirePermission_('map.read');
  const f=normalizeReadFiltersV1_(filters),year=String(f.tahun||'2026').trim();
  return year==='2025'?getServiceMap_('PASSPORT_SERVICE_MONTHLY_2025',f,'total_permohonan'):getServiceMap_('PASSPORT_SERVICE_MONTHLY',f,'total');
}

function getServiceMap_(datasetKey,filters,totalColumn){
  filters=normalizeReadFiltersV1_(filters);
  const cacheKey=readCacheKey_('map',{dataset:datasetKey,filters:filters||{}});
  const cached=readCacheGet_(cacheKey);if(cached)return cached;
  const readiness=getOfficeReferenceStatus_();
  if(!readiness.ready)throw new Error('OFFICE_REFERENCE_NOT_READY');
  const d=getActiveDatasetContract_(datasetKey),values=d.sheet.getDataRange().getValues();
  if(values.length<2)return {datasetKey,rowCount:0,markers:[],metric:'total',filters:{tahun:String((filters&&filters.tahun)||''),periode:'',kantor_imigrasi:'',metric:'total'}};
  const header=values[0],hi=Object.fromEntries(header.map((x,n)=>[x,n]));
  const requestedYear=String((filters&&filters.tahun)||'').trim();
  const requestedPeriod=String((filters&&filters.periode)||'').trim();
  const requestedOffice=String((filters&&filters.kantor_imigrasi)||'').trim();
  const requestedMetric=String((filters&&filters.metric)||'total').trim()||'total';
  const totalKey=totalColumn||'total';
  const supportedMetrics=['total'].concat(d.contract.measures||[]);
  if(supportedMetrics.indexOf(requestedMetric)===-1)throw new Error('MAP_METRIC_NOT_SUPPORTED: '+requestedMetric);
  const metricIndex=requestedMetric==='total'?hi[totalKey]:hi[requestedMetric];
  if(requestedMetric==='total'&&metricIndex===undefined&&!(d.contract.measures||[]).length)throw new Error('MAP_METRIC_COLUMN_NOT_FOUND: total');
  if(requestedMetric!=='total'&&metricIndex===undefined)throw new Error('MAP_METRIC_COLUMN_NOT_FOUND: '+requestedMetric);
  const totalValueOf_=r=>{
    const raw=metricIndex===undefined?'':r[metricIndex];
    if(raw!==null&&raw!==undefined&&String(raw).trim()!=='')return Number(raw)||0;
    return (d.contract.measures||[]).reduce((sum,col)=>sum+Number(r[hi[col]]||0),0);
  };
  const periodOf_=r=>{const raw=r[hi.periode];return raw instanceof Date?Utilities.formatDate(raw,APP.TZ,'yyyy-MM'):String(raw||'').trim();};
  const officeOf_=r=>String(r[hi.kantor_imigrasi]||'').trim();
  const rows=values.slice(1).filter(r=>r.some(v=>String(v)!=='')).filter(r=>(!requestedYear||periodOf_(r).slice(0,4)===requestedYear)&&(!requestedPeriod||periodOf_(r)===requestedPeriod)&&(!requestedOffice||officeOf_(r)===requestedOffice));
  const byOffice=getVerifiedOfficeReferenceIndex_().byOffice;
  const markers={};
  rows.forEach(r=>{
    const office=officeOf_(r),reference=byOffice[office];if(!reference)throw new Error('OFFICE_REFERENCE_MISSING_FOR_DATASET: '+office);
    if(!markers[office])markers[office]={office_key:reference.office_key,kantor_imigrasi:office,address:reference.address,latitude:reference.latitude,longitude:reference.longitude,source_url:reference.source_url,total:0,metricValue:0,rows:0};
    markers[office].total+=totalValueOf_(r);
    markers[office].metricValue+=Number(r[metricIndex]||0);
    markers[office].rows++;
  });
  return readCachePut_(cacheKey,{datasetKey,rowCount:rows.length,metric:requestedMetric,filters:{tahun:requestedYear,periode:requestedPeriod,kantor_imigrasi:requestedOffice,metric:requestedMetric},markers:Object.values(markers).sort((x,y)=>y.metricValue-x.metricValue)},READ_CACHE_TTL_SEC);
}

function csvEscape_(value){
  const s=String(value===null||value===undefined?'':value);
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g,'""') + '"' : s;
}

function exportResidencePermitMonthly(filters){
  const user=requirePermission_('dataset.export');
  filters=normalizeReadFiltersV1_(filters);
  const datasetKey='RESIDENCE_PERMIT_SERVICE_MONTHLY';
  const ss=getDb_();
  const registry=ss.getSheetByName(SHEETS.DATASET_REGISTRY);
  const rv=registry.getDataRange().getValues(),rh=rv[0]||[],ri=Object.fromEntries(rh.map((x,n)=>[x,n]));
  const reg=rv.slice(1).find(r=>String(r[ri.dataset_key]||'')===datasetKey&&String(r[ri.status]||'').toUpperCase()==='ACTIVE');
  if(!reg)throw new Error('DATASET_NOT_REGISTERED');
  const sheetName=String(reg[ri.sheet_name]||APP.SHEET_PREFIX+datasetKey),sh=ss.getSheetByName(sheetName);
  if(!sh)throw new Error('DATASET_SHEET_NOT_FOUND: '+sheetName);
  const values=sh.getDataRange().getValues();
  if(values.length<2)throw new Error('DATASET_EMPTY');
  const header=values[0],hi=Object.fromEntries(header.map((x,n)=>[x,n]));
  const requestedPeriod=String((filters&&filters.periode)||'').trim();
  const requestedOffice=String((filters&&filters.kantor_imigrasi)||'').trim();
  const periodOf_=r=>{const raw=r[hi.periode];return raw instanceof Date?Utilities.formatDate(raw,APP.TZ,'yyyy-MM'):String(raw||'').trim();};
  const officeOf_=r=>String(r[hi.kantor_imigrasi]||'').trim();
  const rows=values.slice(1).filter(r=>r.some(v=>String(v)!=='')).filter(r=>
    (!requestedPeriod||periodOf_(r)===requestedPeriod)&&(!requestedOffice||officeOf_(r)===requestedOffice)
  );
  const csv=[header.map(csvEscape_).join(',')];
  rows.forEach(r=>csv.push(header.map((_,idx)=>{
    const value=r[idx];
    return value instanceof Date ? Utilities.formatDate(value,APP.TZ,'yyyy-MM') : value;
  }).map(csvEscape_).join(',')));
  const suffix=requestedPeriod||requestedOffice?'_filtered':'_all';
  const filename=datasetKey.toLowerCase()+suffix+'_'+Utilities.formatDate(new Date(),APP.TZ,'yyyyMMdd_HHmmss')+'.csv';
  appendAudit_('DATASET_EXPORT',datasetKey,'',rows.length,'SUCCESS',JSON.stringify({format:'csv',periode:requestedPeriod,kantor_imigrasi:requestedOffice,filename}));
  return {ok:true,filename,rowCount:rows.length,content:csv.join('\n')};
}

function getResidencePermitDrilldown(filters){
  return getServiceDrilldown_('RESIDENCE_PERMIT_SERVICE_MONTHLY',filters,'month');
}

function getPassportDrilldown(filters){
  const f=filters||{},year=String(f.tahun||'2026').trim();
  return getServiceDrilldown_(year==='2025'?'PASSPORT_SERVICE_MONTHLY_2025':'PASSPORT_SERVICE_MONTHLY',f,'month');
}

function getServiceDrilldown_(datasetKey,filters,periodMode){
  requirePermission_('dataset.read');
  filters=normalizeReadFiltersV1_(filters,{search:true,sort:true});
  const d=getActiveDatasetContract_(datasetKey),values=d.sheet.getDataRange().getValues();
  if(values.length<2)return {datasetKey,columns:[],rows:[],rowCount:0,totalRows:0,totalPages:0,page:1,pageSize:0};
  const header=values[0],hi=Object.fromEntries(header.map((x,n)=>[x,n]));
  const f=filters||{};
  const requestedPeriod=String(f.periode||'').trim();
  const requestedOffice=String(f.kantor_imigrasi||'').trim();
  const search=String(f.search||'').trim().toLowerCase();
  const requestedSort=String(f.sortBy||'').trim();
  const sortIndex=Object.prototype.hasOwnProperty.call(hi,requestedSort)?hi[requestedSort]:hi.periode;
  const sortDir=String(f.sortDir||'asc').toLowerCase()==='desc'?-1:1;
  const page=Math.max(1,Number(f.page)||1);
  const pageSize=Math.min(100,Math.max(10,Number(f.pageSize)||20));
  const periodOf_=r=>{const raw=r[hi.periode];return raw instanceof Date?Utilities.formatDate(raw,APP.TZ,periodMode==='month'?'yyyy-MM':'yyyy-MM-dd'):String(raw||'').trim();};
  const officeOf_=r=>String(r[hi.kantor_imigrasi]||'').trim();
  let rows=values.slice(1).filter(r=>r.some(v=>String(v)!=='')).filter(r=>
    (!requestedPeriod||periodOf_(r)===requestedPeriod)&&
    (!requestedOffice||officeOf_(r)===requestedOffice)&&
    (!search||r.some(v=>String(v==null?'':v).toLowerCase().includes(search)))
  );
  rows.sort((a,b)=>{
    const av=a[sortIndex],bv=b[sortIndex];
    const an=Number(av),bn=Number(bv);
    if(String(av??'')!==''&&String(bv??'')!==''&&Number.isFinite(an)&&Number.isFinite(bn))return (an-bn)*sortDir;
    return String(av??'').localeCompare(String(bv??''),'id',{numeric:true,sensitivity:'base'})*sortDir;
  });
  const totalRows=rows.length,totalPages=Math.max(1,Math.ceil(totalRows/pageSize));
  const safePage=Math.min(page,totalPages);
  const offset=(safePage-1)*pageSize;
  const pageRows=rows.slice(offset,offset+pageSize);
  const output=pageRows.map(r=>header.map((_,idx)=>{
    const v=r[idx];
    return v instanceof Date?Utilities.formatDate(v,APP.TZ,periodMode==='month'&&header[idx]==='periode'?'yyyy-MM':'yyyy-MM-dd'):v;
  }));
  appendAudit_('DATASET_DRILLDOWN',datasetKey,'',output.length,'SUCCESS',JSON.stringify({
    periode:requestedPeriod,kantor_imigrasi:requestedOffice,search,page:safePage,pageSize,sortBy:header[sortIndex],sortDir
  }));
  return {
    datasetKey,columns:header,rowCount:output.length,totalRows,totalPages,page:safePage,pageSize,rows:output,
    filters:{periode:requestedPeriod,kantor_imigrasi:requestedOffice,search,sortBy:header[sortIndex],sortDir}
  };
}

function getResidencePermitMap(filters){
  requirePermission_('map.read');
  return getServiceMap_('RESIDENCE_PERMIT_SERVICE_MONTHLY',filters);
}


/**
 * Phase 10.1 — Cross-Service Reporting Contract.
 * Read-only semantic adapter above the two canonical monthly datasets.
 * It does not merge schemas or create a persistent dataset.
 */
function getCrossServiceReporting(filters){
  requirePermission_('dashboard.read');
  return getCrossServiceReporting_(filters);
}
function getCrossServiceReporting_(filters){
  const f=normalizeReadFiltersV1_(filters),periode=f.periode,kantor=f.kantor_imigrasi;
  const residence=getResidencePermitDashboard_({periode,kantor_imigrasi:kantor,metric:'total'});
  const passport=getServiceDashboard_('PASSPORT_SERVICE_MONTHLY',['biasa_24','biasa_48','elektronik_48','e_polikarbonat'],{periode,kantor_imigrasi:kantor,metric:'total'});
  return buildCrossServiceReport_(residence,passport,{periode,kantor_imigrasi:kantor});
}
function buildCrossServiceReport_(residence,passport,filters){
  const rm=indexCrossServiceRows_(residence.monthly,'periode'),pm=indexCrossServiceRows_(passport.monthly,'periode'),ro=indexCrossServiceRows_(residence.offices,'kantor_imigrasi'),po=indexCrossServiceRows_(passport.offices,'kantor_imigrasi');
  const monthly=uniqueSortedKeys_(Object.keys(rm).concat(Object.keys(pm))).map(k=>crossServiceRow_(k,rm[k],pm[k],'periode'));
  const offices=uniqueSortedKeys_(Object.keys(ro).concat(Object.keys(po))).map(k=>crossServiceRow_(k,ro[k],po[k],'kantor_imigrasi')).sort((a,b)=>b.combinedTotal-a.combinedTotal||a.key.localeCompare(b.key,'id'));
  const residenceTotal=Number(residence.grandTotal||0),passportTotal=Number(passport.grandTotal||0);
  return {contract:'CROSS_SERVICE_REPORTING_V1',grain:'periode × kantor_imigrasi',measure:'total',readOnly:true,datasets:[
    {datasetKey:'RESIDENCE_PERMIT_SERVICE_MONTHLY',rowCount:Number(residence.rowCount||0),grandTotal:residenceTotal},
    {datasetKey:'PASSPORT_SERVICE_MONTHLY',rowCount:Number(passport.rowCount||0),grandTotal:passportTotal}
  ],totals:{residence:residenceTotal,passport:passportTotal,combined:residenceTotal+passportTotal},monthly,offices,filters:{periode:String(filters?.periode||''),kantor_imigrasi:String(filters?.kantor_imigrasi||'')}};
}
function indexCrossServiceRows_(rows,keyField){const index={};(rows||[]).forEach(row=>{const key=String(row?.[keyField]||'').trim();if(key)index[key]={key,total:Number(row.total||0),rows:Number(row.rows||0)};});return index;}
function uniqueSortedKeys_(keys){return [...new Set((keys||[]).map(String).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'id'));}
function crossServiceRow_(key,residence,passport,keyField){const r=residence||{total:0,rows:0},p=passport||{total:0,rows:0};return {[keyField]:String(key),key:String(key),residenceTotal:Number(r.total||0),passportTotal:Number(p.total||0),combinedTotal:Number(r.total||0)+Number(p.total||0),residenceRows:Number(r.rows||0),passportRows:Number(p.rows||0)};}
