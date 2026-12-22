'use strict';
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const assert=require('node:assert/strict');

const source=fs.readFileSync(path.join(__dirname,'..','gas','MpasporQuotaService.gs'),'utf8');
const officeReferenceSource=fs.readFileSync(path.join(__dirname,'..','gas','OfficeReferenceService.gs'),'utf8');
const helperStart=officeReferenceSource.indexOf('function getVerifiedOfficeReferenceIndex_(');
const helperEnd=officeReferenceSource.indexOf('\nfunction getOfficeReferenceStatus()',helperStart);
assert.ok(helperStart>=0&&helperEnd>helperStart,'shared office reference index exists');
const helperSource=officeReferenceSource.slice(helperStart,helperEnd);
const start=source.indexOf('function getPublicTvMpasporQuota(){');
assert.ok(start>=0,'public M-Paspor quota adapter exists');
const functionSource=source.slice(start);
const cache=new Map();
let dbReads=0,projectionBuilds=0;
const sheet={
  getDataRange(){return {getValues(){return [
    ['office_key','kantor_imigrasi','address','latitude','longitude','source_url','verified_at','status'],
    ['A','KANIM A','Jl. A',-6.2,106.8,'https://example.test/a','2026-12-22','VERIFIED']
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
vm.runInNewContext(helperSource+'\n'+functionSource+'\nthis.__quota=getPublicTvMpasporQuota;',sandbox);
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
