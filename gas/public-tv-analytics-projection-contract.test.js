'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'PublicTvService.gs'),'utf8');

function extractFunction(name){
  const start=source.indexOf('function '+name+'(');
  assert(start>=0,'public endpoint exists: '+name);
  const open=source.indexOf('{',start);
  let depth=0,state='code',quote='',escaped=false;
  for(let i=open;i<source.length;i++){
    const ch=source[i],next=source[i+1];
    if(state==='line-comment'){if(ch==='\n')state='code';continue;}
    if(state==='block-comment'){if(ch==='*'&&next==='/'){state='code';i++;}continue;}
    if(state==='string'){
      if(escaped){escaped=false;continue;}
      if(ch==='\\'){escaped=true;continue;}
      if(ch===quote)state='code';
      continue;
    }
    if(state==='code'){
      if(ch==='/'&&next==='/'){state='line-comment';i++;continue;}
      if(ch==='/'&&next==='*'){state='block-comment';i++;continue;}
      if(ch==="'"||ch==='"'||ch==='`'){state='string';quote=ch;continue;}
      if(ch==='{')depth++;
      if(ch==='}'&&--depth===0)return source.slice(start,i+1);
    }
  }
  throw new Error('Unclosed function: '+name);
}
const endpointNames=[
 'getPublicTvAnalyticalRunningTexts',
 'getPublicTvPassportYoYContext',
 'getPublicTvPassportServiceYoYContext',
 'getPublicTvPassportOfficeYoYContext',
 'getPublicTvServicePoints'
];
const blocks=endpointNames.map(extractFunction);
const malicious={email:'private@example.invalid',userId:'user-secret',role:'ADMIN',sessionToken:'must-not-leak',token:'must-not-leak',rawRow:['private'],permissions:['admin.users'],passwordHash:'secret'};
const report={
 contract:'PASSPORT_YOY_V1',secret:malicious,
 period:{monthCount:1,comparePeriodsAvailable:['2026-01'],secret:'period-secret'},
 totals:{base2025:10,compare2026:12,delta:2,growthPct:20,comparableOfficeDelta:1,newOfficeContribution2026:1,secret:'totals-secret'},
 monthly:[{periode2026:'2026-01',periode2025:'2025-01',base2025:10,compare2026:12,delta:2,growthPct:20,...malicious}],
 offices:{rows:[{kantor_imigrasi:'KANIM UJI',base2025:10,compare2026:12,delta:2,growthPct:20,status:'COMPARABLE',...malicious}],comparableCount:1,new2026:[{...malicious}]}
};
const context={
  Math,Number,String,Object,Array,Date,JSON,
  getCrossServiceReporting_:()=>({
    offices:[{kantor_imigrasi:'KANIM UJI',residenceTotal:3,passportTotal:4,combinedTotal:7,residenceRows:2,passportRows:3,...malicious}],
    monthly:[{periode:'2026-01',residenceTotal:3,passportTotal:4,combinedTotal:7,...malicious}],
    totals:{combined:7,residence:3,passport:4,...malicious},...malicious
  }),
  getPassportYearOverYearAnalytics_:()=>report,
  getServiceDashboard_:(dataset)=>dataset==='PASSPORT_SERVICE_MONTHLY_2025'
    ? {monthly:[{periode:'2025-01',total:10,...malicious}],services:[{key:'m_paspor',total:10,...malicious}],grandTotal:10,...malicious}
    : {monthly:[{periode:'2026-01',total:12,...malicious}],services:[{key:'biasa_24',total:12,...malicious}],grandTotal:12,...malicious}
};
vm.createContext(context);
vm.runInContext(blocks.join('\n'),context);

const analytical=vm.runInContext('getPublicTvAnalyticalRunningTexts()',context);
assert(Array.isArray(analytical)&&analytical.length>0);
const analyticalAllowed=new Set(['type','periode','rank','kantor_imigrasi','text']);
for(const item of analytical)for(const key of Object.keys(item))assert(analyticalAllowed.has(key),'analytical output field allowlisted: '+key);
assert(!JSON.stringify(analytical).includes('private@example.invalid'));

const yoy=vm.runInContext('getPublicTvPassportYoYContext()',context);
assert.deepEqual(Object.keys(yoy).sort(),['contract','readOnly','baseYear','compareYear','monthCount','latestPeriod','base2025','compare2026','delta','growthPct','comparableOfficeDelta','newOfficeContribution2026','monthly','offices','comparableCount','new2026Count'].sort());
assert.deepEqual(Object.keys(yoy.monthly[0]).sort(),['periode2025','periode2026','base2025','compare2026','delta','growthPct'].sort());
assert.deepEqual(Object.keys(yoy.offices[0]).sort(),['kantor_imigrasi','base2025','compare2026','delta','growthPct','status'].sort());

const service=vm.runInContext('getPublicTvPassportServiceYoYContext()',context);
assert.deepEqual(Object.keys(service).sort(),['contract','readOnly','baseYear','compareYear','comparisonStatus','comparisonReason','base2025','compare2026','delta','growthPct','services'].sort());
assert.deepEqual(Object.keys(service.services[0]).sort(),['key','label','base2025','compare2026','delta','growthPct'].sort());

const office=vm.runInContext("getPublicTvPassportOfficeYoYContext({kantor_imigrasi:'KANIM UJI'})",context);
assert.deepEqual(Object.keys(office).sort(),['contract','readOnly','kantor_imigrasi','baseYear','compareYear','status','monthCount','latestPeriod','base2025','compare2026','delta','growthPct','monthly'].sort());
assert.deepEqual(Object.keys(office.monthly[0]).sort(),['periode2025','periode2026','base2025','compare2026','delta','growthPct'].sort());

const points=vm.runInContext('getPublicTvServicePoints()',context);
assert.deepEqual(Object.keys(points).sort(),['contract','readOnly','points'].sort());
assert(points.points.length>0);
const pointAllowed=new Set(['pointId','parentOffice','pointType','pointTypeLabel','name','location','latitude','longitude','dailyCapacity','boothCount','mapsUrl','hours','status','statusLabel','coordinateStatus','coordinateStatusLabel']);
for(const point of points.points)for(const key of Object.keys(point))assert(pointAllowed.has(key),'service point field allowlisted: '+key);
const pointIds=points.points.map(point=>point.pointId);
assert.equal(new Set(pointIds).size,pointIds.length,'service point identifiers are unique');
for(const point of points.points){
  const hasLat=point.latitude!==null&&point.latitude!==undefined;
  const hasLng=point.longitude!==null&&point.longitude!==undefined;
  assert.equal(hasLat,hasLng,'GIS coordinates are supplied as a complete pair: '+point.pointId);
  if(hasLat){
    assert(Number.isFinite(point.latitude)&&point.latitude>=-90&&point.latitude<=90,'latitude is within geographic range: '+point.pointId);
    assert(Number.isFinite(point.longitude)&&point.longitude>=-180&&point.longitude<=180,'longitude is within geographic range: '+point.pointId);
  }
  if(point.coordinateStatus==='PENDING_COORDINATE')assert.equal(hasLat,false,'pending GIS reference must not invent coordinates: '+point.pointId);
  if(point.mapsUrl)assert.match(point.mapsUrl,/^https:\/\//,'service point map links must use HTTPS: '+point.pointId);
  if(point.dailyCapacity!==null)assert(Number.isFinite(point.dailyCapacity)&&point.dailyCapacity>=0,'capacity is a nonnegative numeric reference: '+point.pointId);
  if(point.boothCount!==null)assert(Number.isInteger(point.boothCount)&&point.boothCount>=0,'booth count is a nonnegative integer reference: '+point.pointId);
}
assert(!JSON.stringify([yoy,service,office,points]).includes('private@example.invalid'));
assert(!JSON.stringify([yoy,service,office,points]).includes('must-not-leak'));
console.log('Public TV analytics and GIS response projection contract: PASS');
