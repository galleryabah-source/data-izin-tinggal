/**
 * Narrative report parser for daily Izin Tinggal / Passport clipboard imports.
 * Extraction is advisory: no official measures are inferred across incompatible taxonomies.
 */
const DAILY_NARRATIVE_MONTHS_V1=Object.freeze({
 januari:1,februari:2,maret:3,april:4,mei:5,juni:6,juli:7,agustus:8,
 september:9,oktober:10,november:11,desember:12
});
function dailyNarrativeCleanV1_(text){
 return String(text==null?'':text)
  .replace(/\\\r?\n/g,'\n').replace(/\\/g,'\n')
  .replace(/&#x20;/gi,' ').replace(/&nbsp;/gi,' ').replace(/&amp;/gi,'&')
  .replace(/\u00a0/g,' ').replace(/[\t ]+/g,' ')
  .replace(/\r/g,'\n').replace(/\n{3,}/g,'\n\n').trim();
}
function dailyNarrativeNormalizeV1_(text){
 return String(text||'').normalize('NFKC').toLowerCase()
  .replace(/[^a-z0-9]+/g,' ').trim().replace(/\s+/g,' ');
}
function dailyNarrativeFindNumberV1_(lines,labels){
 const aliases=labels.map(dailyNarrativeNormalizeV1_);
 for(const line of lines){
  const clean=line.replace(/^\s*[+•-]\s*/,'').trim();
  const match=clean.match(/^(.{2,100}?)\s*[:=]\s*([0-9][0-9.,]*)\s*$/);
  if(!match)continue;
  if(!aliases.includes(dailyNarrativeNormalizeV1_(match[1])))continue;
  const raw=match[2].replace(/[.,](?=\d{3}(?:\D|$))/g,'');
  if(!/^\d+$/.test(raw))return {found:true,valid:false,raw:match[2]};
  const value=Number(raw);
  return {found:true,valid:Number.isSafeInteger(value)&&value>=0,value,raw:match[2]};
 }
 return {found:false,valid:false,value:null};
}
function parseDailyNarrativeReportCoreV1_(rawText){
 const source=String(rawText==null?'':rawText);
 if(!source.trim())return {ok:false,code:'DAILY_REPORT_SOURCE_EMPTY',errors:['Tempel teks laporan terlebih dahulu.'],reviewRequired:true,autoCommit:false};
 if(source.length>20000)return {ok:false,code:'DAILY_REPORT_SOURCE_TOO_LARGE',errors:['Teks sumber melebihi 20.000 karakter.'],reviewRequired:true,autoCommit:false};
 const text=dailyNarrativeCleanV1_(source),lines=text.split('\n').map(x=>x.trim()).filter(Boolean);
 const errors=[],warnings=[];
 const dateMatch=text.match(/\b(\d{1,2})\s+(Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Desember)\s+(20\d{2})\b/i);
 let operationalDate=null;
 if(dateMatch){
  const month=DAILY_NARRATIVE_MONTHS_V1[dateMatch[2].toLowerCase()],day=Number(dateMatch[1]),year=Number(dateMatch[3]);
  const d=new Date(Date.UTC(year,month-1,day));
  if(d.getUTCFullYear()===year&&d.getUTCMonth()===month-1&&d.getUTCDate()===day)
   operationalDate=[year,String(month).padStart(2,'0'),String(day).padStart(2,'0')].join('-');
  else errors.push('Tanggal operasional tidak valid.');
 }else errors.push('Tanggal laporan tidak ditemukan.');
 let officeName=null;
 const officeMatch=text.match(/pada\s+(?:kantor\s+)?(kantor\s+imigrasi\s+.+?)(?=\s+pada\s+hari\b|[,.])/i);
 if(officeMatch)officeName=officeMatch[1].replace(/[,.]+$/,'').trim();
 if(!officeName){
  const fallback=lines.find(x=>/kantor imigrasi/i.test(x)&&!/kuota|permohonan|penerbitan/i.test(x));
  if(fallback)officeName=fallback.replace(/^.*?(Kantor Imigrasi)/i,'$1').replace(/[,.]+$/,'').trim();
 }
 if(!officeName)errors.push('Nama Kantor Imigrasi tidak ditemukan.');
 const fieldDefs=[
  ['quotaMPaspor',['Kuota M-Paspor','Kuota M Paspor']],
  ['mPaspor',['M-Paspor','M Paspor']],
  ['walkIn',['Walk in','Walk-in','Walkin']],
  ['priorityHumanRights',['Prioritas/Ramah HAM','Prioritas / Ramah HAM','Prioritas Ramah HAM']],
  ['acceleration',['Percepatan']],
  ['bapService',['Layanan BAP','BAP']],
  ['totalApplications',['TOTAL PERMOHONAN','Total Permohonan','Jumlah Permohonan']],
  ['totalIssuance',['TOTAL PENERBITAN','Total Penerbitan','Jumlah Penerbitan']],
  ['issuanceBiasa24',['Penerbitan Paspor Biasa 24','Paspor Biasa 24','Biasa 24']],
  ['issuanceBiasa48',['Penerbitan Paspor Biasa 48','Paspor Biasa 48','Biasa 48']],
  ['issuanceElektronik48',['Penerbitan Paspor Elektronik 48','Paspor Elektronik 48','Elektronik 48']],
  ['issuanceEPolikarbonat',['Penerbitan Paspor Elektronik Polikarbonat','Paspor Elektronik Polikarbonat','E-Polikarbonat','Elektronik Polikarbonat']]
 ];
 const facts={},missing=[];
 fieldDefs.forEach(([key,aliases])=>{
  const found=dailyNarrativeFindNumberV1_(lines,aliases);
  if(!found.found){facts[key]=null;missing.push(key);}
  else if(!found.valid){facts[key]=null;errors.push('Angka tidak valid untuk '+aliases[0]+'.');}
  else facts[key]=found.value;
 });
 const issuanceKeys=['issuanceBiasa24','issuanceBiasa48','issuanceElektronik48','issuanceEPolikarbonat'];
 const issuanceBreakdownComplete=issuanceKeys.every(k=>Number.isSafeInteger(facts[k]));
 const issuanceBreakdownSum=issuanceBreakdownComplete?issuanceKeys.reduce((n,k)=>n+facts[k],0):null;
 if(issuanceBreakdownComplete&&facts.totalIssuance===null){
  facts.totalIssuance=issuanceBreakdownSum;
  missing.splice(missing.indexOf('totalIssuance'),1);
 }
 if(issuanceBreakdownComplete&&facts.totalIssuance!==null&&issuanceBreakdownSum!==facts.totalIssuance)
  warnings.push('Jumlah rincian penerbitan produk ('+issuanceBreakdownSum+') tidak sama dengan TOTAL PENERBITAN ('+facts.totalIssuance+'). Periksa sumber.');
 const channelKeys=['mPaspor','walkIn','priorityHumanRights','acceleration','bapService'];
 const channelComplete=channelKeys.every(k=>Number.isSafeInteger(facts[k]));
 const channelSum=channelComplete?channelKeys.reduce((sum,k)=>sum+facts[k],0):null;
 const arithmeticMatch=Number.isSafeInteger(facts.totalApplications)&&channelComplete&&channelSum===facts.totalApplications;
 if(channelComplete&&Number.isSafeInteger(facts.totalApplications)&&!arithmeticMatch)
  warnings.push('Jumlah kanal permohonan ('+channelSum+') tidak sama dengan TOTAL PERMOHONAN ('+facts.totalApplications+'). Periksa sumber.');
 const requiredMissing=missing.filter(k=>!['issuanceBiasa24','issuanceBiasa48','issuanceElektronik48','issuanceEPolikarbonat'].includes(k));
 if(requiredMissing.length)warnings.push('Sebagian indikator sumber tidak ditemukan: '+requiredMissing.join(', ')+'.');
 if(facts.quotaMPaspor!==null&&facts.mPaspor!==null&&facts.mPaspor>facts.quotaMPaspor)
  warnings.push('M-Paspor melebihi kuota yang dilaporkan; perlu pemeriksaan.');
 const ok=errors.length===0&&!!officeName&&!!operationalDate;
 return {
  ok,code:ok?'DAILY_REPORT_PARSED_REVIEW_REQUIRED':'DAILY_REPORT_PARSE_INCOMPLETE',
  serviceFamily:'PASSPORT',officeName,operationalDate,sourceFacts:facts,
  reconciliation:{channelSum,reportedApplications:facts.totalApplications,arithmeticMatch},
  mapping:{status:'SERVICE_AND_ISSUANCE_SEPARATED',serviceActivityKeys:['mPaspor','walkIn','priorityHumanRights','acceleration','bapService','totalApplications'],issuance:{sourceKey:'totalIssuance',productSourceKeys:issuanceKeys,targetFamily:'PASSPORT',targetMeasures:['biasa_24','biasa_48','elektronik_48','e_polikarbonat'],breakdownComplete:issuanceBreakdownComplete,breakdownSum:issuanceBreakdownSum,requiresOperatorProductConfirmation:!issuanceBreakdownComplete},reason:'Kanal permohonan/pelayanan disimpan sebagai aktivitas layanan. Total penerbitan dipetakan terpisah ke satu kategori produk Paspor setelah petugas memilih dan mengonfirmasi jenis produk.'},
  missingFields:missing,errors,warnings,reviewRequired:true,autoCommit:false,
  parserVersion:'daily-narrative-v1',sourceLength:source.length
 };
}
if(typeof module!=='undefined'&&module.exports)module.exports={parseDailyNarrativeReportV1:parseDailyNarrativeReportCoreV1_,dailyNarrativeCleanV1_,dailyNarrativeNormalizeV1_};
