'use strict';
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const assert=require('node:assert/strict');

const source=fs.readFileSync(path.join(__dirname,'..','gas','PublicTvService.gs'),'utf8');
const start=source.indexOf('function getPublicTvPassportOfficeYoYContext(filters){');
const end=source.indexOf('\n}\n',start);
assert.ok(start>=0&&end>start,'office YoY adapter exists');
const functionSource=source.slice(start,end+3);

const cache=new Map();
let reportCalls=0,dashboardCalls=0;
const sandbox={
  READ_CACHE_TTL_SEC:10,
  normalizePassportYoyPeriodEnd_(value,year){
    const requested=String(value||'').trim();
    if(requested&&!new RegExp('^'+year+'-(0[1-9]|1[0-2])$').test(requested))throw new Error('PASSPORT_YOY_PERIOD_END_INVALID');
    return requested;
  },
  readCacheKey_(namespace,key){return namespace+':'+JSON.stringify(key);},
  readCacheGet_(key){return cache.get(key)||null;},
  readCachePut_(key,value,ttl){cache.set(key,value);return value;},
  getPassportYearOverYearAnalytics_(filters){
    reportCalls++;
    assert.equal(filters.periodEnd,'2026-02');
    return {
      contract:'PASSPORT_YOY_ANALYTICS_V1',
      offices:{rows:[{kantor_imigrasi:'KANIM BANDUNG',status:'COMPARABLE',base2025:10,compare2026:12,delta:2,growthPct:20}]},
      monthly:[{periode2025:'2025-01',periode2026:'2026-01'}],
      period:{monthCount:1,comparePeriodsAvailable:['2026-01']}
    };
  },
  getServiceDashboard_(datasetKey){
    dashboardCalls++;
    return {monthly:[{periode:datasetKey.includes('2025')?'2025-01':'2026-01',total:datasetKey.includes('2025')?10:12}]};
  }
};
vm.runInNewContext(functionSource+'\nthis.__officeYoY=getPublicTvPassportOfficeYoYContext;',sandbox);
const first=sandbox.__officeYoY({kantor_imigrasi:'KANIM BANDUNG',periodEnd:'2026-02'});
assert.equal(first.compare2026,12);
assert.equal(dashboardCalls,2);
const second=sandbox.__officeYoY({kantor_imigrasi:'KANIM BANDUNG',periodEnd:'2026-02'});
assert.deepEqual(JSON.parse(JSON.stringify(second)),JSON.parse(JSON.stringify(first)));
assert.equal(reportCalls,1,'repeat request must use cached result');
assert.equal(dashboardCalls,2,'repeat request must not reload either office dashboard');
assert.throws(()=>sandbox.__officeYoY({kantor_imigrasi:'KANIM BANDUNG',periodEnd:'2026-2'}),/PASSPORT_YOY_PERIOD_END_INVALID/);
assert.throws(()=>sandbox.__officeYoY({kantor_imigrasi:'   '}),/PASSPORT_YOY_OFFICE_REQUIRED/);
assert.throws(()=>sandbox.__officeYoY({kantor_imigrasi:'UNKNOWN OFFICE',periodEnd:'2026-02'}),/PASSPORT_YOY_OFFICE_NOT_FOUND/);
assert.equal(dashboardCalls,2,'unknown office must be rejected before extra dashboard reads');
console.log('Public Passport office YoY cache and input contract passed.');
