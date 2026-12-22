'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=(p)=>fs.readFileSync(path.join(__dirname,p),'utf8');

const appsscript=JSON.parse(read('../gas/appsscript.json'));
const entry=read('../gas/Code.gs');
const manifestSource=read('../gas/RpcManifest.js');
const publicService=read('../gas/PublicTvService.gs');
const quotaService=read('../gas/MpasporQuotaService.gs');
const tv=read('../gas/tv.html');
const mobile=read('../gas/tv-mobile.html');
const manifest=new Function(manifestSource+'\nreturn RPC_MANIFEST_V1;')();

const expectedPublic=[
  'getPublicTvResidenceDashboard',
  'getPublicTvPassportDashboard',
  'getPublicTvResidenceMap',
  'getPublicTvPassportMap',
  'getPublicTvRunningTexts',
  'getPublicTvAnalyticalRunningTexts',
  'getPublicTvPassportYoYContext',
  'getPublicTvPassportServiceYoYContext',
  'getPublicTvPassportOfficeYoYContext',
  'getPublicTvServicePoints',
  'getPublicTvMpasporQuota'
].sort();
const actualPublic=Object.entries(manifest)
  .filter(([,policy])=>policy.access==='public_read_only')
  .map(([name])=>name).sort();

assert.deepEqual(actualPublic,expectedPublic,
  'Anonymous RPC surface must remain explicit, enumerated, and reviewable');
assert.equal(appsscript.webapp.access,'ANYONE_ANONYMOUS',
  'Apps Script deployment is intentionally anonymous; public RPCs require explicit review');
assert.equal(appsscript.webapp.executeAs,'USER_DEPLOYING',
  'Public TV backend execution identity must remain explicit');

assert.match(entry,/view!=='tv'&&view!=='tv-mobile'/,
  'Only the two declared TV views bypass the normal authenticated route guard');
assert.match(entry,/else if\(view==='kanwil'\)requireBackOfficeAccess_\(\)/,
  'Kanwil entry remains guarded');
assert.match(entry,/else requireBackOfficeAccess_\(\)/,
  'Default application entry remains guarded');
assert.match(entry,/setXFrameOptionsMode\(HtmlService\.XFrameOptionsMode\.ALLOWALL\)/,
  'Global ALLOWALL framing policy is a tracked review item, not an implicit behavior');

const calledByTv=new Set([...tv,...mobile].join('\n').match(/call\(['"]([A-Za-z0-9_]+)['"]/g)||[]);
const calledNames=[...calledByTv].map(x=>x.match(/call\(['"]([^'"]+)['"]/)[1]);
for(const name of calledNames){
  assert.equal(manifest[name]?.access,'public_read_only',
    'TV pages may invoke only explicitly public RPCs: '+name);
}
assert(calledNames.length>0,'TV pages must declare their RPC calls explicitly');

for(const [label,source] of [['PublicTvService.gs',publicService],['MpasporQuotaService.gs',quotaService]]){
  assert.doesNotMatch(source,/\.(?:setValue|setValues|appendRow|deleteRow|insertRow|setFormula|setFormulas|clearContent|clearContents|deleteSheet)\s*\(/,
    label+' must remain read-only; mutation APIs require a separate protected workflow');
}
console.log('Public TV anonymous exposure boundary passed: deployment identity, entry-route exemptions, exact public RPC inventory, TV call classification, and read-only service sources.');
