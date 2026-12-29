'use strict';
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');

const manifest=fs.readFileSync(path.join(__dirname,'RpcManifest.js'),'utf8');
const publicTv=fs.readFileSync(path.join(__dirname,'PublicTvService.gs'),'utf8');
const quota=fs.readFileSync(path.join(__dirname,'MpasporQuotaService.gs'),'utf8');
const gateway=fs.readFileSync(path.join(__dirname,'IdentityGatewayCore.gs'),'utf8');

const expected=[
  'getPublicTvMpasporQuota',
  'getPublicTvResidenceDashboard',
  'getPublicTvPassportDashboard',
  'getPublicTvResidenceMap',
  'getPublicTvPassportMap',
  'getPublicTvRunningTexts',
  'getPublicTvAnalyticalRunningTexts',
  'getPublicTvPassportYoYContext',
  'getPublicTvPassportServiceYoYContext',
  'getPublicTvPassportOfficeYoYContext',
  'getPublicTvServicePoints'
];
for(const name of expected){
  assert(new RegExp('\\b'+name+':\\{access:\\'public_read_only\\',permission:null\\}').test(manifest),
    name+' must be explicitly classified public_read_only');
  assert(new RegExp('\\b'+name+':function\\(').test(gateway),
    name+' must be present in the static Gateway dispatcher');
}

function body(source,name){
  const start=source.indexOf('function '+name+'(');
  assert(start>=0,'Missing public endpoint '+name);
  const brace=source.indexOf('{',start);
  let depth=0,quote='',escape=false;
  for(let i=brace;i<source.length;i++){
    const ch=source[i];
    if(quote){if(escape)escape=false;else if(ch==='\\\\')escape=true;else if(ch===quote)quote='';continue;}
    if(ch==='\\''||ch==='"'||ch==='\\x60'){quote=ch;continue;}
    if(ch==='{')depth++;
    else if(ch==='}'&&--depth===0)return source.slice(start,i+1);
  }
  throw new Error('Unbalanced function '+name);
}
const mutators=/\\.(?:appendRow|setValue|setValues|deleteRow|insertRow|deleteRows|insertRows|clear|clearContent|clearContents|remove|trash)\\s*\\(|\\b(?:MailApp|GmailApp|DriveApp)\\.(?:createFile|createFolder|sendEmail|setSharing|removeFile)\\s*\\(/;
for(const name of expected){
  const source=name==='getPublicTvMpasporQuota'?quota:publicTv;
  const fn=body(source,name);
  assert(!mutators.test(fn),name+' must not perform direct write, mail, or Drive mutations');
  assert(!/getCurrentUser_|requirePermission_|identityGatewayResolveSession/.test(fn),
    name+' must remain an aggregate public presentation adapter, not a back-office permission bypass');
}
assert(body(publicTv,'getPublicTvRunningTexts').includes('return [];'),
  'Unapproved administrator-authored running text remains fail-closed');
assert(body(publicTv,'getPublicTvAnalyticalRunningTexts').includes('getCrossServiceReporting_'),
  'Public analytical text must derive from aggregate cross-service reporting');
assert(body(quota,'getPublicTvMpasporQuota').includes('buildMpasporQuotaDashboard_'),
  'Public M-Paspor endpoint must derive from the canonical quota dashboard builder');
console.log('Identity Gateway public endpoint policy contract passed: 11 read-only endpoints, static dispatch registration, and no direct mutation primitives.');
