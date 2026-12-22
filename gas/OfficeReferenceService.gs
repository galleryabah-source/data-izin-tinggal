function ensureOfficeReferenceSheet(){
  requirePermission_('admin.config');
  const ss=getDb_();
  let sh=ss.getSheetByName('OFFICE_REFERENCE');
  const header=['office_key','kantor_imigrasi','address','latitude','longitude','source_url','verified_at','status'];
  if(!sh){
    sh=ss.insertSheet('OFFICE_REFERENCE');
    sh.getRange(1,1,1,header.length).setValues([header]);
    sh.setFrozenRows(1);
    bumpReadCacheGeneration_();
  }else{
    const current=sh.getRange(1,1,1,header.length).getValues()[0];
    if(header.join('|')!==current.join('|'))throw new Error('OFFICE_REFERENCE_SCHEMA_MISMATCH');
  }
  return {ok:true,sheetName:sh.getName(),columns:header,rowCount:Math.max(0,sh.getLastRow()-1)};
}

/**
 * Shared read-only identity index for verified office map projections.
 * Deliberately uncached: reference identity changes must not be hidden by a
 * second cache layer. Callers may cache their final projection under its
 * existing bounded TTL.
 */
function getVerifiedOfficeReferenceIndex_(){
  const ss=getDb_(),sh=ss.getSheetByName('OFFICE_REFERENCE');
  if(!sh)throw new Error('OFFICE_REFERENCE_NOT_READY');
  const values=sh.getDataRange().getValues();
  const headers=(values[0]||[]).map(value=>String(value||'').trim());
  const required=['office_key','kantor_imigrasi','address','latitude','longitude','source_url','verified_at','status'];
  const index={};
  required.forEach(key=>{
    const matches=headers.reduce((found,value,position)=>value===key?found.concat(position):found,[]);
    if(matches.length!==1)throw new Error('OFFICE_REFERENCE_SCHEMA_MISMATCH');
    index[key]=matches[0];
  });
  const seenNames={},seenKeys={},byOffice={};
  values.slice(1).forEach((row,offset)=>{
    if(!row.some(value=>String(value)!==''))return;
    const rowNumber=offset+2;
    const name=String(row[index.kantor_imigrasi]||'').trim();
    const key=String(row[index.office_key]||'').trim();
    if(!name||!key)throw new Error('OFFICE_REFERENCE_IDENTITY_MISSING: row '+rowNumber);
    if(Object.prototype.hasOwnProperty.call(seenNames,name))throw new Error('OFFICE_REFERENCE_DUPLICATE_OFFICE: '+name);
    if(Object.prototype.hasOwnProperty.call(seenKeys,key))throw new Error('OFFICE_REFERENCE_DUPLICATE_KEY: '+key);
    seenNames[name]=true;
    seenKeys[key]=true;
    const status=String(row[index.status]||'').trim().toUpperCase();
    if(status!=='VERIFIED')return;
    const latitude=parseOfficeCoordinate_(row[index.latitude],-90,90);
    const longitude=parseOfficeCoordinate_(row[index.longitude],-180,180);
    const address=String(row[index.address]||'').trim();
    const sourceUrl=String(row[index.source_url]||'').trim();
    if(!address||!sourceUrl||latitude===null||longitude===null){
      throw new Error('OFFICE_REFERENCE_VERIFIED_ROW_INVALID: '+name);
    }
    byOffice[name]={
      office_key:key,
      kantor_imigrasi:name,
      address,
      latitude,
      longitude,
      source_url:sourceUrl
    };
  });
  return {byOffice,officeCount:Object.keys(seenNames).length,verifiedCount:Object.keys(byOffice).length};
}

function getOfficeReferenceStatus(){
  requirePermission_('map.read');
  return getOfficeReferenceStatus_();
}

function parseOfficeCoordinate_(value,min,max){
  if(value===null||value===undefined||(typeof value!=='number'&&typeof value!=='string'))return null;
  if(typeof value==='string'&&value.trim()==='')return null;
  const number=Number(value);
  if(!Number.isFinite(number)||number<min||number>max)return null;
  return number;
}

function getOfficeReferenceStatus_(){
  const cacheKey=readCacheKey_('office-reference-status');
  const cached=readCacheGet_(cacheKey);if(cached)return cached;
  const ss=getDb_();
  const source=ss.getSheetByName(APP.SHEET_PREFIX+'RESIDENCE_PERMIT_SERVICE_MONTHLY');
  if(!source)throw new Error('DATASET_SHEET_NOT_FOUND: '+APP.SHEET_PREFIX+'RESIDENCE_PERMIT_SERVICE_MONTHLY');
  const values=source.getDataRange().getValues();
  if(values.length<2)return {ok:true,expectedOffices:[],referenceRows:0,missingOffices:[],invalidOffices:[],ready:false};
  const h=(values[0]||[]).map(value=>String(value||'').trim());
  const sourceOfficeHeaders=h.reduce((found,value,index)=>value==='kantor_imigrasi'?found.concat(index):found,[]);
  if(sourceOfficeHeaders.length!==1)throw new Error('RESIDENCE_DATASET_SCHEMA_MISMATCH');
  const officeNameIndex=sourceOfficeHeaders[0];
  const expected=[...new Set(values.slice(1).filter(r=>r.some(v=>String(v)!=='')).map(r=>String(r[officeNameIndex]||'').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'id'));
  const ref=ss.getSheetByName('OFFICE_REFERENCE');
  if(!ref)return {ok:true,expectedOffices:expected,referenceRows:0,missingOffices:expected,invalidOffices:[],ready:false};
  const rv=ref.getDataRange().getValues(),rh=(rv[0]||[]).map(value=>String(value||'').trim()),expectedHeader=['office_key','kantor_imigrasi','address','latitude','longitude','source_url','verified_at','status'];
  const ri={};
  expectedHeader.forEach(key=>{
    const matches=rh.reduce((found,value,index)=>value===key?found.concat(index):found,[]);
    if(matches.length!==1)throw new Error('OFFICE_REFERENCE_SCHEMA_MISMATCH');
    ri[key]=matches[0];
  });
  const byOffice={},officeKeys={},duplicateOffices=new Set();
  rv.slice(1).filter(r=>r.some(v=>String(v)!=='')).forEach(r=>{
    const name=String(r[ri.kantor_imigrasi]||'').trim(),key=String(r[ri.office_key]||'').trim();
    if(!name)return;
    if(!key){duplicateOffices.add(name);return;}
    if(Object.prototype.hasOwnProperty.call(byOffice,name))duplicateOffices.add(name);
    else byOffice[name]=r;
    if(Object.prototype.hasOwnProperty.call(officeKeys,key)){
      duplicateOffices.add(name);
      if(officeKeys[key])duplicateOffices.add(officeKeys[key]);
    }else officeKeys[key]=name;
  });
  const invalidOffices=[...duplicateOffices].sort((a,b)=>a.localeCompare(b,'id')),missingOffices=[];
  expected.forEach(name=>{
    if(duplicateOffices.has(name)){return;}
    const r=byOffice[name];
    if(!r){missingOffices.push(name);return;}
    const lat=parseOfficeCoordinate_(r[ri.latitude],-90,90),lng=parseOfficeCoordinate_(r[ri.longitude],-180,180),address=String(r[ri.address]||'').trim(),sourceUrl=String(r[ri.source_url]||'').trim(),status=String(r[ri.status]||'').trim().toUpperCase();
    if(!address||lat===null||lng===null||!sourceUrl||status!=='VERIFIED')invalidOffices.push(name);
  });
  const uniqueInvalidOffices=[...new Set(invalidOffices)].sort((a,b)=>a.localeCompare(b,'id'));
  return readCachePut_(cacheKey,{ok:true,expectedOffices:expected,referenceRows:Math.max(0,rv.length-1),missingOffices,invalidOffices:uniqueInvalidOffices,ready:missingOffices.length===0&&uniqueInvalidOffices.length===0},READ_CACHE_TTL_SEC);
}


function seedOfficeReferenceDraft(){
  requirePermission_('admin.config');
  ensureOfficeReferenceSheet();
  const ss=getDb_();
  const sh=ss.getSheetByName('OFFICE_REFERENCE');
  const values=sh.getDataRange().getValues();
  const header=values[0]||[];
  const hi=Object.fromEntries(header.map((x,n)=>[x,n]));
  const existing=new Set(values.slice(1).map(r=>String(r[hi.kantor_imigrasi]||'').trim()).filter(Boolean));

  const draftRows=[
    ['KANIM_KELAS_I_NON_TPI_BEKASI','KANIM KELAS I NON TPI BEKASI','Jl. Perjuangan No.100, RT.2/RW.1, Teluk Pucung, Kec. Bekasi Utara, Kota Bekasi, Jawa Barat','','','https://bekasi.imigrasi.go.id/ticker/running-text/','','PENDING'],
    ['KANIM_KELAS_I_NON_TPI_BOGOR','KANIM KELAS I NON TPI BOGOR','Jl. A. Yani No.19, Tanah Sareal, Kec. Tanah Sareal, Kota Bogor, Jawa Barat','','','https://bogor.imigrasi.go.id/','','PENDING'],
    ['KANIM_KELAS_I_NON_TPI_DEPOK','KANIM KELAS I NON TPI DEPOK','Jl. Boulevard Grand Depok City, Kalimulya, Kec. Cilodong, Kota Depok, Jawa Barat 16413','','','https://depok.imigrasi.go.id/informasi/','','PENDING'],
    ['KANIM_KELAS_I_NON_TPI_KARAWANG','KANIM KELAS I NON TPI KARAWANG','Jalan Jenderal Ahmad Yani No. 18, Karawang, Jawa Barat 41312','','','https://karawang.imigrasi.go.id/kontak-kami/','','PENDING'],
    ['KANIM_KELAS_I_NON_TPI_TASIKMALAYA','KANIM KELAS I NON TPI TASIKMALAYA','Jl. Letnan Harun, Sukarindik, Kec. Bungursari, Tasikmalaya','','','https://kanimtasik.kemenkumham.go.id/','','PENDING'],
    ['KANIM_KELAS_I_TPI_BANDUNG','KANIM KELAS I TPI BANDUNG','Jl. Surapati No.82, Cihaur Geulis, Kec. Cibeunying Kaler, Kota Bandung, Jawa Barat 40122','','','https://mpp.bandung.go.id/portfolio/view/2','','PENDING'],
    ['KANIM_KELAS_I_TPI_CIREBON','KANIM KELAS I TPI CIREBON','Jl. Sultan Ageng Tirtayasa No.51, Kedungdawa, Kec. Kedawung, Kabupaten Cirebon, Jawa Barat 45153','','','https://cirebon.imigrasi.go.id/','','PENDING'],
    ['KANIM_KELAS_II_NON_TPI_GARUT','KANIM KELAS II NON TPI GARUT','','','','https://garut.imigrasi.go.id/','','PENDING'],
    ['KANIM_KELAS_II_NON_TPI_SUKABUMI','KANIM KELAS II NON TPI SUKABUMI','Jl. Lingkar Selatan No.7, Sudajaya Hilir, Kec. Baros, Kota Sukabumi, Jawa Barat 43161','','','https://sukabumi.imigrasi.go.id/','','PENDING'],
    ['KANIM_KELAS_III_NON_TPI_CIANJUR','KANIM KELAS III NON TPI CIANJUR','Jl. Raya Bandung No.61, Sabandar, Kec. Karangtengah, Kabupaten Cianjur, Jawa Barat 43281','','','https://kanimcianjur.kemenkumham.go.id/index.php','','PENDING']
  ];

  const rows=draftRows.filter(r=>!existing.has(r[1]));
  if(rows.length){
    sh.getRange(sh.getLastRow()+1,1,rows.length,rows[0].length).setValues(rows);
    bumpReadCacheGeneration_();
  }
  appendAudit_('OFFICE_REFERENCE_DRAFT_SEED','', '',rows.length,'SUCCESS',JSON.stringify({inserted:rows.length,skipped:draftRows.length-rows.length,status:'PENDING'}));
  return {ok:true,inserted:rows.length,skipped:draftRows.length-rows.length,status:'PENDING'};
}


function prepareOfficeReferenceDraftMetadata(){
  requirePermission_('admin.config');
  ensureOfficeReferenceSheet();
  const ss=getDb_();
  const sh=ss.getSheetByName('OFFICE_REFERENCE');
  const values=sh.getDataRange().getValues();
  const h=values[0]||[],i=Object.fromEntries(h.map((x,n)=>[x,n]));
  let updated=0;
  values.slice(1).forEach((r,n)=>{
    const name=String(r[i.kantor_imigrasi]||'').trim();
    if(name==='KANIM KELAS II NON TPI GARUT' && !String(r[i.address]||'').trim()){
      sh.getRange(n+2,i.address+1).setValue('Jalan Patriot No.10, Kecamatan Tarogong Kidul, Kabupaten Garut, Jawa Barat');
      if(!String(r[i.source_url]||'').trim()) sh.getRange(n+2,i.source_url+1).setValue('https://www.garutkab.go.id/berita/kantor-imigrasi-kelas-ii-non-tpi-garut-resmi-dibuka-permudah-warga-urus-keimigrasian');
      updated++;
    }
  });
  if(updated){
    bumpReadCacheGeneration_();
    appendAudit_('OFFICE_REFERENCE_DRAFT_REPAIR','', '',updated,'SUCCESS',JSON.stringify({updated,status:'PENDING'}));
  }
  return {ok:true,updated,status:'PENDING'};
}

function previewOfficeReferenceGeocoding(){
  requirePermission_('admin.config');
  const ss=getDb_(),sh=ss.getSheetByName('OFFICE_REFERENCE');
  if(!sh)throw new Error('OFFICE_REFERENCE_NOT_FOUND');
  const values=sh.getDataRange().getValues(),h=values[0]||[],i=Object.fromEntries(h.map((x,n)=>[x,n]));
  const candidates=[];
  values.slice(1).forEach((r,n)=>{
    const name=String(r[i.kantor_imigrasi]||'').trim();
    const address=String(r[i.address]||'').trim();
    const status=String(r[i.status]||'').trim().toUpperCase();
    if(!name||!address||status==='VERIFIED')return;
    const response=Maps.newGeocoder().setLanguage('id').setRegion('id').geocode(address);
    const results=(response.results||[]).slice(0,3).map(x=>({
      office:name,
      row:n+2,
      address,
      formattedAddress:String(x.formatted_address||''),
      latitude:x.geometry&&x.geometry.location?Number(x.geometry.location.lat):null,
      longitude:x.geometry&&x.geometry.location?Number(x.geometry.location.lng):null
    }));
    candidates.push(...results);
  });
  return {ok:true,count:candidates.length,candidates};
}


function verifyOfficeReferenceCoordinatesV1(){
  requirePermission_('admin.config');
  const lock=LockService.getScriptLock();
  if(!lock.tryLock(30000))throw new Error('OFFICE_REFERENCE_VERIFICATION_LOCK_TIMEOUT');
  try{
    const verifiedCoordinates=[
      ['KANIM_KELAS_I_NON_TPI_BEKASI',-6.2201929,107.0306817],
      ['KANIM_KELAS_I_NON_TPI_BOGOR',-6.5754346,106.8002155],
      ['KANIM_KELAS_I_NON_TPI_DEPOK',-6.4283573,106.8270248],
      ['KANIM_KELAS_I_NON_TPI_KARAWANG',-6.3010447,107.3028125],
      ['KANIM_KELAS_I_NON_TPI_TASIKMALAYA',-7.3046503,108.1944095],
      ['KANIM_KELAS_I_TPI_BANDUNG',-6.8990496,107.6316499],
      ['KANIM_KELAS_I_TPI_CIREBON',-6.7247456,108.5209941],
      ['KANIM_KELAS_II_NON_TPI_GARUT',-7.1995327,107.8867769],
      ['KANIM_KELAS_II_NON_TPI_SUKABUMI',-6.9510196,106.9263034],
      ['KANIM_KELAS_III_NON_TPI_CIANJUR',-6.8074116,107.158253]
    ];
    const ss=getDb_(),sh=ss.getSheetByName('OFFICE_REFERENCE');
    if(!sh)throw new Error('OFFICE_REFERENCE_NOT_FOUND');
    const values=sh.getDataRange().getValues(),h=(values[0]||[]).map(value=>String(value||'').trim()),i={};
    const required=['office_key','kantor_imigrasi','address','latitude','longitude','source_url','verified_at','status'];
    required.forEach(key=>{
      const matches=h.reduce((found,value,index)=>value===key?found.concat(index):found,[]);
      if(matches.length!==1)throw new Error('OFFICE_REFERENCE_SCHEMA_MISMATCH');
      i[key]=matches[0];
    });
    const rowsByKey={},rowsByOffice={},duplicateErrors=[];
    values.slice(1).forEach((r,n)=>{
      if(!r.some(value=>String(value)!==''))return;
      const key=String(r[i.office_key]||'').trim(),name=String(r[i.kantor_imigrasi]||'').trim();
      if(!key||!name){duplicateErrors.push('ROW_'+(n+2)+':IDENTITY_MISSING');return;}
      if(Object.prototype.hasOwnProperty.call(rowsByKey,key))duplicateErrors.push(key+':DUPLICATE_KEY');
      else rowsByKey[key]={row:r,rowNumber:n+2};
      if(Object.prototype.hasOwnProperty.call(rowsByOffice,name))duplicateErrors.push(name+':DUPLICATE_OFFICE');
      else rowsByOffice[name]=key;
    });
    const errors=duplicateErrors,now=nowIso_();
    verifiedCoordinates.forEach(([key,lat,lng])=>{
      const entry=rowsByKey[key];
      if(!entry){errors.push(key+':MISSING');return;}
      const row=entry.row,status=String(row[i.status]||'').trim().toUpperCase(),address=String(row[i.address]||'').trim(),sourceUrl=String(row[i.source_url]||'').trim();
      if(!address)errors.push(key+':ADDRESS_MISSING');
      if(!sourceUrl)errors.push(key+':SOURCE_URL_MISSING');
      if(!Number.isFinite(lat)||lat<-90||lat>90)errors.push(key+':LATITUDE_INVALID');
      if(!Number.isFinite(lng)||lng<-180||lng>180)errors.push(key+':LONGITUDE_INVALID');
      if(status!=='PENDING'&&status!=='VERIFIED')errors.push(key+':STATUS_INVALID:'+status);
      if(status==='VERIFIED'&&(Number(row[i.latitude])!==lat||Number(row[i.longitude])!==lng))errors.push(key+':VERIFIED_COORDINATE_MISMATCH');
    });
    const expectedKeys=verifiedCoordinates.map(r=>r[0]);
    Object.keys(rowsByKey).filter(key=>expectedKeys.indexOf(key)<0).forEach(key=>errors.push(key+':UNEXPECTED_KEY'));
    if(errors.length)throw new Error('OFFICE_REFERENCE_VERIFICATION_REJECTED: '+errors.join('; '));

    const changed=[];
    verifiedCoordinates.forEach(([key,lat,lng])=>{
      const entry=rowsByKey[key],row=entry.row,status=String(row[i.status]||'').trim().toUpperCase();
      const same=status==='VERIFIED'&&Number(row[i.latitude])===lat&&Number(row[i.longitude])===lng;
      if(!same){
        row[i.latitude]=lat;
        row[i.longitude]=lng;
        row[i.verified_at]=now;
        row[i.status]='VERIFIED';
        changed.push(key);
      }
    });
    if(changed.length){
      sh.getRange(2,1,values.length-1,h.length).setValues(values.slice(1));
      bumpReadCacheGeneration_();
    }
    appendAudit_('OFFICE_REFERENCE_CANONICAL_VERIFY','', '',changed.length,'SUCCESS',JSON.stringify({
      version:'1',
      changedOffices:changed,
      verifiedAt:now,
      coordinates:verifiedCoordinates.map(([key,lat,lng])=>({office_key:key,latitude:lat,longitude:lng}))
    }));
    return {ok:true,version:'1',changed:changed.length,changedOffices:changed,verifiedAt:now,status:'VERIFIED'};
  }finally{
    lock.releaseLock();
  }
}
