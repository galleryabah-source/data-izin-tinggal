'use strict';
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const assert=require('node:assert/strict');

const source=fs.readFileSync(path.join(__dirname,'..','gas','MpasporQuotaService.gs'),'utf8');
const start=source.indexOf('function getPublicTvMpasporQuota(){');
const end=source.indexOf('\n}\n',start);
assert.ok(start>=0&&end>start,'public M-Paspor quota adapter exists');
const functionSource=source.slice(start,end+3);
const cache=new Map();
let dbReads=0,projectionBuilds=0;
const sheet={
  getDataRange(){return {getValues(){return [
    ['office_key','kantor_imigrasi','address','latitude','longitude','source_url','status'],
    ['A','KANIM A','Jl. A',-6.2,106.8,'https://example.test/a','VERIFIED']
  ];}};}
};
const sandbox={
  READ_CACHE_TTL_SEC:10,
  readCacheKey_(namespace,key){return namespace+':'+JSON.stringify(key);},
  readCacheGet_(key){return cache.get(key)||null;},
  readCachePut_(key,value,ttl){cache.set(key,value);return value;},
  buildMpasporQuotaDashboard_(){
    projectionBuilds++;
    return {datasetKey:'MPASPOR_QUOTA',period:'2026-12',periodLabel:'Desember 2026',
      totals:{mpaspor:20,overall:30,ratio:2/3},officeCount:1,
      offices:[{rank:1,kantor_imigrasi:'KANIM A',mpaspor:20,overall:30,ratio:2/3}]};
  },
  getDb_(){dbReads++;return {getSheetByName(){return sheet;}};},
  parseOfficeCoordinate_(value){const n=Number(value);return Number.isFinite(n)?n:null;}
};
vm.runInNewContext(functionSource+'\nthis.__quota=getPublicTvMpasporQuota;',sandbox);
const first=sandbox.__quota();
assert.equal(first.officeCount,1);
assert.equal(first.markers[0].office_key,'A');
assert.equal(first.markers[0].total,20);
assert.equal(dbReads,1);
assert.equal(projectionBuilds,1);
const second=sandbox.__quota();
assert.deepEqual(JSON.parse(JSON.stringify(second)),JSON.parse(JSON.stringify(first)));
assert.equal(dbReads,1,'cache hit must avoid another OFFICE_REFERENCE read');
assert.equal(projectionBuilds,1,'cache hit must avoid rebuilding the quota projection');
assert.ok(!functionSource.includes('.setValue(')&&!functionSource.includes('.appendRow('),
  'public quota adapter must remain read-only');
console.log('Public M-Paspor quota cache contract passed.');
