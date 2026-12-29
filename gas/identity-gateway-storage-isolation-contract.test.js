'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'IdentityGatewayCore.gs'),'utf8');
const start=source.indexOf('const IDENTITY_STORAGE_V1_');
const end=source.indexOf('const IDENTITY_SESSION_V1_',start);
assert.ok(start>=0&&end>start,'Trusted storage provider is declared before session services');
const providerSource=source.slice(start,end);
function makeContext({runtimeUrl,properties,spreadsheetId='synthetic-spreadsheet-id-1234567890'}={}){
  let canonicalCalls=0,openCalls=[];
  const props=Object.assign({},properties||{});
  const spreadsheet={getId:()=>spreadsheetId};
  const context={
    PropertiesService:{getScriptProperties:()=>({getProperty:key=>props[key]||null})},
    ScriptApp:{getService:()=>({getUrl:()=>runtimeUrl})},
    SpreadsheetApp:{openById:id=>{openCalls.push(id);return spreadsheet;}},
    getDb_:()=>{canonicalCalls++;return {canonical:true};},
    String, Object, Error
  };
  vm.createContext(context);
  vm.runInContext(providerSource,context);
  return {context,stats:()=>({canonicalCalls,openCalls})};
}
const props={
  INTAL_PRODUCTION_WEBAPP_URL:'https://script.google.com/macros/s/PROD_DEPLOYMENT/exec',
  INTAL_UAT_WEBAPP_URL:'https://script.google.com/macros/s/UAT_DEPLOYMENT/exec',
  INTAL_UAT_SPREADSHEET_ID:'synthetic-spreadsheet-id-1234567890',
  SPREADSHEET_ID:'canonical-spreadsheet-id-1234567890'
};
{
 const c=makeContext({runtimeUrl:props.INTAL_UAT_WEBAPP_URL+'?x=browser-controlled',properties:props});
 const store=c.context.identityGatewayGetStorageV1_();
 assert.equal(store.getId(),props.INTAL_UAT_SPREADSHEET_ID);
 assert.deepEqual(c.stats(),{canonicalCalls:0,openCalls:[props.INTAL_UAT_SPREADSHEET_ID]});
}
{
 const c=makeContext({runtimeUrl:props.INTAL_PRODUCTION_WEBAPP_URL,properties:props});
 assert.equal(c.context.identityGatewayGetStorageV1_().canonical,true);
 assert.equal(c.stats().canonicalCalls,1);
 assert.deepEqual(c.stats().openCalls,[]);
}
for(const scenario of [
 {runtimeUrl:'https://script.google.com/macros/s/UNKNOWN/exec',properties:props,code:'IDENTITY_DEPLOYMENT_CONTEXT_UNKNOWN'},
 {runtimeUrl:props.INTAL_UAT_WEBAPP_URL,properties:{...props,INTAL_UAT_SPREADSHEET_ID:props.SPREADSHEET_ID},code:'IDENTITY_UAT_STORAGE_NOT_ISOLATED'},
 {runtimeUrl:'',properties:props,code:'IDENTITY_DEPLOYMENT_CONTEXT_UNAVAILABLE'},
 {runtimeUrl:props.INTAL_UAT_WEBAPP_URL,properties:{...props,INTAL_PRODUCTION_WEBAPP_URL:props.INTAL_UAT_WEBAPP_URL},code:'IDENTITY_DEPLOYMENT_CONTEXT_AMBIGUOUS'},
 {runtimeUrl:props.INTAL_UAT_WEBAPP_URL,properties:{...props,INTAL_UAT_WEBAPP_URL:''},code:'IDENTITY_DEPLOYMENT_CONTEXT_NOT_CONFIGURED'}
]){
 const c=makeContext(scenario);
 assert.throws(()=>c.context.identityGatewayGetStorageV1_(),new RegExp(scenario.code));
 assert.equal(c.stats().canonicalCalls,0,'Fail-closed context must never fall back to canonical storage');
}
assert.ok(!/getDb_\(\)/.test(source.slice(source.indexOf('function identityGatewayEnsureStorageV1_'),source.length).replace('return getDb_();','')),
 'Identity Gateway services must not bypass the storage provider');
assert.match(source,/storageContext\.environment === 'UAT'[\s\S]*IDENTITY_UAT_FIXTURES_NOT_INITIALIZED/);
assert.ok(source.includes("if (storageContext.environment === 'PRODUCTION')") && source.includes('ensureDailyPermissionMigration_'),
 'Permission migrations must be production-only');
const authSource=fs.readFileSync(require('node:path').join(__dirname,'Auth.gs'),'utf8');
const auditSource=fs.readFileSync(require('node:path').join(__dirname,'AuditService.gs'),'utf8');
assert.match(authSource,/identityStorage = typeof identityGatewayGetStorageV1_ === 'function' \? identityGatewayGetStorageV1_\(\) : getDb_\(\)/,
 'Gateway admin user writes must use the selected identity store');
assert.match(authSource,/storageContext\.environment === 'UAT'\) return;/,
 'Legacy permission migrations must be skipped in UAT');
assert.match(authSource,/identityGatewayReadRolePermissionsV1_\(normalized\)/,
 'Role permission reads must delegate to the deployment-bound identity store');
assert.match(authSource,/const ss=typeof identityGatewayGetStorageV1_ === 'function' \? identityGatewayGetStorageV1_\(\) : getDb_\(\)/,
 'Admin bootstrap must use the deployment-bound identity store');
assert.match(auditSource,/identityGatewayGetStorageV1_\(\)/,
 'Gateway audit events must use the selected identity store');
assert.ok(auditSource.includes("typeof identityGatewayGetStorageV1_ === 'function' ? identityGatewayGetStorageV1_() : getDb_()"),
 'Audit append must use the selected identity store in gateway context');
console.log('Identity storage isolation contract passed.');
