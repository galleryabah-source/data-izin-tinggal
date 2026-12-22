'use strict';
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {RPC_MANIFEST_V1}=require('../gas/RpcManifest.js');

const root=path.join(__dirname,'..');
const pages=['gas/tv.html','gas/tv-mobile.html'];
const invoked=new Map();
for(const page of pages){
  const source=fs.readFileSync(path.join(root,page),'utf8');
  const names=new Set([
    ...[...source.matchAll(/\\bgetPublicTv[A-Za-z0-9_]*/g)].map(match=>match[0]),
    ...[...source.matchAll(/(?:call|callWithTimeout)\\(\\s*['"]([A-Za-z_$][\\w$]*)['"]/g)].map(match=>match[1])
  ]);
  assert(names.size>0,'Public TV page declares public RPC references: '+page);
  for(const name of names){
    assert(Object.hasOwn(RPC_MANIFEST_V1,name),'Public TV page RPC exists in manifest: '+page+' -> '+name);
    assert.equal(RPC_MANIFEST_V1[name].access,'public_read_only','Public TV page invokes only public_read_only RPCs: '+page+' -> '+name);
    invoked.set(name,(invoked.get(name)||[]).concat(page));
  }
}
const expected=[
  'getPublicTvResidenceDashboard','getPublicTvPassportDashboard',
  'getPublicTvResidenceMap','getPublicTvPassportMap',
  'getPublicTvRunningTexts','getPublicTvAnalyticalRunningTexts',
  'getPublicTvPassportYoYContext','getPublicTvPassportServiceYoYContext',
  'getPublicTvPassportOfficeYoYContext','getPublicTvServicePoints',
  'getPublicTvMpasporQuota'
];
for(const name of expected){
  assert(Object.hasOwn(RPC_MANIFEST_V1,name),'Expected public TV RPC remains in manifest: '+name);
}
console.log('Public TV client RPC contract passed: '+invoked.size+' referenced RPCs are manifest-classified public_read_only; '+expected.length+' public TV endpoints remain registered.');
