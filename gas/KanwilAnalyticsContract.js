/**
 * Kanwil aggregate analytics and TV privacy contract.
 * Pure functions: no storage, RPC, or external services.
 */
const KANWIL_TV_FORBIDDEN_FIELDS_V1=Object.freeze([
  'nama','tanggal_lahir','no_passport','nomor_permohonan','penjamin'
]);
const KANWIL_TV_ALLOWED_DIMENSIONS_V1=Object.freeze([
  'layanan','kategori_produk','jenis_produk','kebangsaan','tujuan',
  'posisi_permohonan','status_permohonan'
]);
function kanwilCanonicalServiceLabelV1_(value){
 const raw=String(value==null?'':value).normalize('NFKC').toUpperCase().trim();
 if(!raw)return 'TIDAK DIKETAHUI';
 const token=raw.replace(/[^A-Z0-9]+/g,' ').trim().split(' ').filter(Boolean).join(' ');
 // Service labels are codes, not free-form categories. Punctuation, OCR-added
 // separators, and trailing annotations must not split the same service count.
 if(/(^| )CONVERSION( |$)/.test(token))return 'CONVERSION';
 if(/(^| )EXTEND( |$)/.test(token))return 'EXTEND';
 return token||'TIDAK DIKETAHUI';
}
function kanwilCanonicalNationalityLabelV1_(value){
 const raw=String(value==null?'':value).normalize('NFKC').trim().replace(/[’']/g,'').replace(/[._-]+/g,' ').replace(/\s+/g,' ').toLocaleUpperCase('id');
 if(!raw)return 'TIDAK DIKETAHUI';
 if(['TURK','TURKI','TURKEY','TÜRKIYE','TURKIYE','REPUBLIC OF TURKIYE','REPUBLIC OF TURKEY'].includes(raw))return 'TURKI';
 return raw;
}
function kanwilCanonicalProductTypeLabelV1_(value){
 const raw=String(value==null?'':value).normalize('NFKC').toUpperCase().trim();
 if(!raw)return 'TIDAK DIKETAHUI';
 const compact=raw.replace(/[^A-Z0-9]+/g,'');
 const aliases={
  'V22D21PE31':'V2-2D21-PJ-E31',
  'TASITAPSPOUSE':'ITASITAP_SPOUSE',
  'ITASITAPSPOUSE':'ITASITAP_SPOUSE',
  'TASITAPSPOUSEIDN':'ITASITAP_SPOUSEIDN',
  'ITASITAPSPOUSEIDN':'ITASITAP_SPOUSEIDN',
  'ITASITAPSYCHILD':'ITASITAPSY CHILD',
  'ITASITAPEMPLOYMENT':'ITASITAP_EMPLOYMENT',
  'ITASITAPRETIREMENT':'ITASITAP_RETIREMENT'
 };
 if(aliases[compact])return aliases[compact];
 return raw.replace(/^[\\[({]+/,'').replace(/[~\\s]+$/g,'').replace(/\\s+/g,' ').trim();
}
function kanwilCanonicalDimensionV1_(key,value){
 if(key==='kebangsaan')return kanwilCanonicalNationalityLabelV1_(value);
 if(key==='layanan')return kanwilCanonicalServiceLabelV1_(value);
 if(key==='jenis_produk')return kanwilCanonicalProductTypeLabelV1_(value);
 return value;
}
function kanwilSafeDimension_(value){
  const s=String(value==null?'':value).trim();
  return s||'TIDAK DIKETAHUI';
}
function kanwilSafeCsvCellV1_(value){
  if(typeof value!=='string')return value;
  return /^[\u0000-\u0020]*[=+\-@]/.test(value)?"'"+value:value;
}
function kanwilAnalyticsCanonicalItapCategoryV1_(row){
 const raw=String(row&&row.kategori_produk||'').normalize('NFKC').toUpperCase()
  .replace(/[|!]/g,'I').replace(/^[\[({]+(?=TAP\b)/,'I')
  .replace(/\b[1LI]\s*T\s*A\s*P\b/g,'ITAP').replace(/\bI\s*T\s*A\s*P\b/g,'ITAP')
  .replace(/\bA8G\b/g,'ABG').replace(/\bWN1\b|\bWNL\b/g,'WNI')
  .replace(/\bTAP\b/g,'ITAP')
  .replace(/[^A-Z0-9]+/g,' ').trim().replace(/\s+/g,' ');
 const context=[raw,String(row&&row.jenis_produk||''),String(row&&row.tujuan||'')].join(' ').normalize('NFKC').toUpperCase().replace(/[^A-Z0-9]+/g,' ').replace(/\s+/g,' ');
 const service=String(row&&row.layanan||'').normalize('NFKC').trim().toUpperCase().replace(/[^A-Z0-9]+/g,'_').replace(/^_+|_+$/g,'');
 if(/\bABG\b|ANAK BERKEWARGANEGARAAN GANDA|ANAK DWI KEWARGANEGARAAN/.test(context))return 'ITAP eks ABG';
 if(/EKS WNI|EX WNI|BEKAS WNI|FORMER INDONESIAN|KEHILANGAN KEWARGANEGARAAN|WNI KEHILANGAN/.test(context))return 'ITAP eks WNI yang kehilangan kewarganegaraan';
 if(service==='CONVERSION')return 'Alih status dari ITAS ke ITAP';
 if(service==='EXTEND')return 'Perpanjangan ITAP';
 if(/ALIH STATUS|PERUBAHAN STATUS|CONVERSION|ITAS ITAP|ITASITAP|FROM ITAS TO ITAP/.test(context))return 'Alih status dari ITAS ke ITAP';
 if(/PERPANJANG|EXTENSION|EXTEND|RENEW|RENEWAL/.test(context))return 'Perpanjangan ITAP';
 return null;
}
function kanwilGroupCountV1_(rows,key){
  const counts=new Map();
  (Array.isArray(rows)?rows:[]).forEach(row=>{
    let raw=row&&row[key];
    raw=kanwilCanonicalDimensionV1_(key,raw);
    if(key==='kategori_produk'){
      const normalized=kanwilAnalyticsCanonicalItapCategoryV1_(row);
      if(!normalized)return;
      raw=normalized;
    }
    const value=kanwilSafeDimension_(raw);
    counts.set(value,(counts.get(value)||0)+1);
  });
  return Array.from(counts.entries()).map(([label,count])=>({label,count}))
    .sort((a,b)=>b.count-a.count||a.label.localeCompare(b.label,'id'));
}
function buildKanwilAggregateV1_(rows){
  const source=Array.isArray(rows)?rows:[];
  return {
    contractVersion:'KANWIL_AGGREGATE_V1',
    totalPermohonan:source.length,
    jumlahLayanan:kanwilGroupCountV1_(source,'layanan'),
    kategoriProduk:kanwilGroupCountV1_(source,'kategori_produk'),
    jenisProduk:kanwilGroupCountV1_(source,'jenis_produk'),
    kebangsaan:kanwilGroupCountV1_(source,'kebangsaan'),
    tujuan:kanwilGroupCountV1_(source,'tujuan'),
    posisiPermohonan:kanwilGroupCountV1_(source,'posisi_permohonan'),
    statusPermohonan:kanwilGroupCountV1_(source,'status_permohonan')
  };
}
/**
 * Public TV projection is intentionally aggregate-only. Never spread source rows
 * or return any identifier, name, date of birth, passport, or sponsor field.
 */
function projectKanwilTvAggregateV1_(rows){
  const aggregate=buildKanwilAggregateV1_(rows);
  return Object.freeze({
    contractVersion:aggregate.contractVersion,
    totalPermohonan:aggregate.totalPermohonan,
    jumlahLayanan:aggregate.jumlahLayanan,
    kategoriProduk:aggregate.kategoriProduk,
    jenisProduk:aggregate.jenisProduk,
    kebangsaan:aggregate.kebangsaan,
    tujuan:aggregate.tujuan,
    statusPermohonan:aggregate.statusPermohonan
  });
}

function kanwilDistributionV1_(rows,key){
 const total=Array.isArray(rows)?rows.length:0;
 return kanwilGroupCountV1_(rows,key).map(x=>({label:x.label,count:x.count,percentage:total?Number((x.count*100/total).toFixed(2)):0}));
}
function kanwilCrossTabV1_(rows,rowKey,columnKey){
 const cells=new Map();
 (Array.isArray(rows)?rows:[]).forEach(r=>{const a=kanwilSafeDimension_(kanwilCanonicalDimensionV1_(rowKey,r&&r[rowKey])),b=kanwilSafeDimension_(kanwilCanonicalDimensionV1_(columnKey,r&&r[columnKey])),k=JSON.stringify([a,b]);cells.set(k,(cells.get(k)||0)+1);});
 return Array.from(cells.entries()).map(([k,count])=>{const p=JSON.parse(k);return {row:p[0],column:p[1],count};}).sort((a,b)=>a.row.localeCompare(b.row,'id')||a.column.localeCompare(b.column,'id'));
}
function kanwilDateKey_(value){
  const raw=String(value==null?'':value).trim();
  if(!raw)return null;
  const m=raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if(m)return m[1]+'-'+m[2]+'-'+m[3];
  const d=new Date(raw);
  return Number.isNaN(d.getTime())?null:d.toISOString().slice(0,10);
}
function kanwilCommittedRowsV1_(records){
  return (Array.isArray(records)?records:[]).filter(r=>
    r&&String(r.record_state||'').trim().toUpperCase()==='COMMITTED'
  );
}
function buildKanwilWorkspaceAnalyticsV1_(records,filters){
  const f=filters||{};
  const from=kanwilDateKey_(f.fromDate),to=kanwilDateKey_(f.toDate);
  const committed=kanwilCommittedRowsV1_(records);
  const rows=committed.filter(r=>{
    const d=kanwilDateKey_(r.tanggal_permohonan);
    if(from&&(!d||d<from))return false;
    if(to&&(!d||d>to))return false;
    return ['layanan','kategori_produk','jenis_produk','kebangsaan','tujuan','posisi_permohonan','status_permohonan']
      .every(k=>!f[k]||kanwilCanonicalDimensionV1_(k,r[k])===kanwilCanonicalDimensionV1_(k,f[k]));
  });
  const base=buildKanwilAggregateV1_(rows);
  const daily=new Map();
  rows.forEach(r=>{const d=kanwilDateKey_(r.tanggal_permohonan);if(d)daily.set(d,(daily.get(d)||0)+1);});
  const monthly=new Map();
  daily.forEach((count,date)=>{const month=date.slice(0,7);monthly.set(month,(monthly.get(month)||0)+count);});
  const required=['nomor_permohonan','nama','layanan','kategori_produk','tanggal_permohonan','kebangsaan','jenis_produk','tujuan','status_permohonan'];
  const missing={};required.forEach(k=>{missing[k]=rows.filter(r=>!String(r[k]||'').trim()).length;});
  const duplicateNumbers=new Map();
  rows.forEach(r=>{const key=String(r.nomor_permohonan||'').trim();if(key)duplicateNumbers.set(key,(duplicateNumbers.get(key)||0)+1);});
  const duplicateApplicationNumbers=Array.from(duplicateNumbers.values()).filter(n=>n>1).length;
  return {
    contractVersion:'KANWIL_WORKSPACE_ANALYTICS_V1',
    dateBasis:'tanggal_permohonan',
    committedRecordCount:rows.length,
    totalPermohonan:base.totalPermohonan,
    jumlahLayanan:kanwilDistributionV1_(rows,'layanan'),kategoriProduk:kanwilDistributionV1_(rows,'kategori_produk'),
    jenisProduk:kanwilDistributionV1_(rows,'jenis_produk'),kebangsaan:kanwilDistributionV1_(rows,'kebangsaan'),tujuan:kanwilDistributionV1_(rows,'tujuan'),
    posisiPermohonan:kanwilDistributionV1_(rows,'posisi_permohonan'),statusPermohonan:kanwilDistributionV1_(rows,'status_permohonan'),
    analisisSilang:{layananKebangsaan:kanwilCrossTabV1_(rows,'layanan','kebangsaan'),layananStatus:kanwilCrossTabV1_(rows,'layanan','status_permohonan'),produkTujuan:kanwilCrossTabV1_(rows,'jenis_produk','tujuan')},
    harian:Array.from(daily.entries()).sort((a,b)=>a[0].localeCompare(b[0])).map(([date,count])=>({date,count})),
    bulanan:Array.from(monthly.entries()).sort((a,b)=>a[0].localeCompare(b[0])).map(([month,count])=>({month,count})),
    kualitasData:{missingRequiredFields:missing,duplicateApplicationNumberGroups:duplicateApplicationNumbers, kategoriProdukBelumTerklasifikasi:rows.filter(r=>!kanwilAnalyticsCanonicalItapCategoryV1_(r)).length}
  };
}

function buildKanwilNationalityItapMatrixV1_(inputRows){
 const categories=['Alih status dari ITAS ke ITAP','Perpanjangan ITAP','ITAP eks ABG','ITAP eks WNI yang kehilangan kewarganegaraan'];
 const countries=new Map();let unclassifiedCount=0;
 (Array.isArray(inputRows)?inputRows:[]).forEach(row=>{
  const country=kanwilCanonicalNationalityLabelV1_(row&&row.kebangsaan);
  if(!countries.has(country))countries.set(country,{kebangsaan:country,kategori:Object.fromEntries(categories.map(label=>[label,0])),jumlah:0});
  const target=countries.get(country);target.jumlah++;
  const category=kanwilAnalyticsCanonicalItapCategoryV1_(row);
  if(category&&categories.includes(category))target.kategori[category]++;
  else unclassifiedCount++;
 });
 const rows=Array.from(countries.values()).sort((a,b)=>a.kebangsaan.localeCompare(b.kebangsaan,'id'));
 const totals={kategori:Object.fromEntries(categories.map(label=>[label,0])),jumlah:0};
 rows.forEach(row=>{categories.forEach(label=>totals.kategori[label]+=row.kategori[label]);totals.jumlah+=row.jumlah;});
 return {categories,rows,totals,totalPermohonan:totals.jumlah,unclassifiedCount};
}
if(typeof module!=='undefined'&&module.exports)module.exports={
 KANWIL_TV_FORBIDDEN_FIELDS_V1,KANWIL_TV_ALLOWED_DIMENSIONS_V1,
 buildKanwilAggregateV1_,projectKanwilTvAggregateV1_,kanwilCommittedRowsV1_,buildKanwilWorkspaceAnalyticsV1_,kanwilSafeCsvCellV1_,kanwilDateKey_,kanwilCanonicalNationalityLabelV1_,kanwilDistributionV1_,kanwilCrossTabV1_,buildKanwilNationalityItapMatrixV1_
};
