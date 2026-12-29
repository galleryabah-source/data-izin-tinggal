'use strict';
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const manifest=fs.readFileSync(path.join(__dirname,'RpcManifest.js'),'utf8');
const publicTv=fs.readFileSync(path.join(__dirname,'PublicTvService.gs'),'utf8');
const quota=fs.readFileSync(path.join(__dirname,'MpasporQuotaService.gs'),'utf8');
const gateway=fs.readFileSync(path.join(__dirname,'IdentityGatewayCore.gs'),'utf8');
const expected=['getPublicTvMpasporQuota','getPublicTvResidenceDashboard','getPublicTvPassportDashboard','getPublicTvResidenceMap','getPublicTvPassportMap','getPublicTvRunningTexts','getPublicTvAnalyticalRunningTexts','getPublicTvPassportYoYContext','getPublicTvPassportServiceYoYContext','getPublicTvPassportOfficeYoYContext','getPublicTvServicePoints'];
for(const name of expected){
  assert(manifest.includes(name+":{access:'public_read_only',permission:null}"),name+' is explicitly public read-only in the RPC manifest');
  assert(gateway.includes(name+':function('),name+' is registered in the static Gateway dispatcher');
}
function sourceBlock(source,name){
  const start=source.indexOf('function '+name+'(');
  assert(start>=0,'Missing endpoint source: '+name);
  const next=source.indexOf('\\nfunction ',start+10);
  return source.slice(start,next<0?source.length:next);
}
const mutationPrimitives=['.appendRow(','.setValue(','.setValues(','.deleteRow(','.insertRow(','.deleteRows(','.insertRows(','.clearContent(','.clearContents(','.remove(','.trash(','MailApp.sendEmail(','GmailApp.sendEmail(','DriveApp.createFile(','DriveApp.createFolder('];

for(const name of expected){
  const block=sourceBlock(name==='getPublicTvMpasporQuota'?quota:publicTv,name);
  assert(!mutationPrimitives.some(token=>block.includes(token)),name+' has no direct sheet, mail, or Drive mutation');
  assert(!/getCurrentUser_|requirePermission_|identityGatewayResolveSession/.test(block),name+' does not masquerade as a protected back-office endpoint');
}
assert(sourceBlock(publicTv,'getPublicTvRunningTexts').includes('return [];'),'Unapproved manual running text remains private by default');
assert(sourceBlock(publicTv,'getPublicTvAnalyticalRunningTexts').includes('getCrossServiceReporting_'),'Public analytics derive from aggregate cross-service reporting');
assert(sourceBlock(quota,'getPublicTvMpasporQuota').includes('buildMpasporQuotaDashboard_'),'Public quota derives from canonical quota dashboard');
console.log('Identity Gateway public endpoint policy contract passed: 11 public read-only endpoints.');
