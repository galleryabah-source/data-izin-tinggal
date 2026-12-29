(function identityGatewayPublicEndpointContract(){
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
  const publicEndpointNextBoundary=source.indexOf('\nfunction ',start+10);
  assert(start>=0,'Missing endpoint source: '+name);
  const next=source.indexOf('\\nfunction ',start+10);
  return source.slice(start,publicEndpointNextBoundary<0?source.length:publicEndpointNextBoundary);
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

/* Every protected manifest permission must be assignable to at least one role.
 * The main back-office bootstrap is restricted to ADMIN/SUPERVISOR.
const roleBlock=(config.match(/const DEFAULT_ROLES = \{([\s\S]*?)\n\};/)||[])[1];
const config=fs.readFileSync(path.join(__dirname,'Config.gs'),'utf8');
const roleBlock=(config.match(/const DEFAULT_ROLES = \\{([\\s\\S]*?)\\n\\};/)||[])[1];
for(const match of roleBlock.matchAll(/(ADMIN|SUPERVISOR|OPERATOR|VIEWER|AUDITOR):\[([^\]]*)\]/g)){
const rolePermissions={};
for(const match of roleBlock.matchAll(/(ADMIN|SUPERVISOR|OPERATOR|VIEWER|AUDITOR):\\[([^\\]]*)\\]/g)){
  rolePermissions[match[1]]=[...match[2].matchAll(/'([^']+)'/g)].map(x=>x[1]);
}
for(const permission of expectedPermissionsFromManifest(manifest)){
  assert(Object.values(rolePermissions).some(items=>items.includes(permission)),
    'Manifest permission must be assignable to at least one role: '+permission);
}
assert(rolePermissions.ADMIN.includes('backoffice.access'),'ADMIN can enter the protected back-office shell');
assert(rolePermissions.SUPERVISOR.includes('backoffice.access'),'SUPERVISOR can enter the protected back-office shell');
assert(!rolePermissions.OPERATOR.includes('backoffice.access'),'OPERATOR remains outside the ADMIN/SUPERVISOR back-office shell');
assert(!rolePermissions.VIEWER.includes('backoffice.access'),'VIEWER remains outside the ADMIN/SUPERVISOR back-office shell');
assert(!rolePermissions.AUDITOR.includes('backoffice.access'),'AUDITOR remains outside the ADMIN/SUPERVISOR back-office shell');
const authSource=fs.readFileSync(path.join(__dirname,'Auth.gs'),'utf8');
const gatewaySource=fs.readFileSync(path.join(__dirname,'IdentityGatewayCore.gs'),'utf8');
assert(authSource.includes("INTAL_BACKOFFICE_ACCESS_PERMISSION_MIGRATED_V1"),'Existing installations receive a versioned one-time back-office permission migration');
assert(authSource.includes("missing.map(role=>[role,'backoffice.access'])"),'Permission migration adds only missing ADMIN/SUPERVISOR entries');
assert(authSource.includes("lock.waitLock(30000)"),'Permission migration is serialized by the Apps Script lock');
assert(gatewaySource.includes("ensureBackOfficePermissionMigration_();"),'Gateway resolves migrated permissions before authorizing a session');

function expectedPermissionsFromManifest(source){
  return [...new Set([...source.matchAll(/access:'protected',permission:'([^']+)'/g)].map(x=>x[1]))];
}

})();
