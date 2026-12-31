'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'IdentityGatewayCore.gs'),'utf8');
const start=source.indexOf('const IDENTITY_STORAGE_V1_');
const end=source.indexOf('const IDENTITY_SESSION_V1_',start);
assert.ok(start>=0&&end>start,'Trusted storage provider is declared before session services');
const providerSource=source.slice(start,end);
function makeContext({scriptId,properties,spreadsheetId='synthetic-spreadsheet-id-1234567890'}={}){
  let canonicalCalls=0,openCalls=[];
  const props=Object.assign({},properties||{});
  const spreadsheet={getId:()=>spreadsheetId};
  const context={
    PropertiesService:{getScriptProperties:()=>({getProperty:key=>props[key]||null})},
    ScriptApp:{getScriptId:()=>scriptId},
    SpreadsheetApp:{openById:id=>{openCalls.push(id);return spreadsheet;}},
    getDb_:()=>{canonicalCalls++;return {canonical:true};},
    String, Object, Error
  };
  vm.createContext(context);
  vm.runInContext(providerSource,context);
  return {context,stats:()=>({canonicalCalls,openCalls})};
}
const props={
  INTAL_PRODUCTION_SCRIPT_ID:'production-script-project-id-123456789',
  INTAL_UAT_SCRIPT_ID:'uat-script-project-id-123456789',
  INTAL_UAT_SPREADSHEET_ID:'synthetic-spreadsheet-id-1234567890',
  SPREADSHEET_ID:'canonical-spreadsheet-id-1234567890'
};
{
 const c=makeContext({scriptId:props.INTAL_UAT_SCRIPT_ID,properties:props});
 const store=c.context.identityGatewayGetStorageV1_();
 assert.equal(store.getId(),props.INTAL_UAT_SPREADSHEET_ID);
 assert.deepEqual(c.stats(),{canonicalCalls:0,openCalls:[props.INTAL_UAT_SPREADSHEET_ID]});
 const configSource=fs.readFileSync(require('node:path').join(__dirname,'Config.gs'),'utf8');
 const getDbMatch=configSource.match(/function getDb_\(\)\{[\s\S]*?return SpreadsheetApp\.openById\(id\);\s*\}/);
 assert.ok(getDbMatch,'Central getDb_ must be available for runtime contract evaluation');
 vm.runInContext(getDbMatch[0],c.context);
 assert.throws(()=>c.context.getDb_(),/IDENTITY_UAT_BUSINESS_STORAGE_BLOCKED/,
  'Legacy business services must be denied access to canonical storage in UAT');
 assert.deepEqual(c.stats(),{canonicalCalls:0,openCalls:[props.INTAL_UAT_SPREADSHEET_ID]},
  'Direct business storage denial must not open canonical spreadsheet');
}
{
 const c=makeContext({scriptId:props.INTAL_PRODUCTION_SCRIPT_ID,properties:props});
 assert.equal(c.context.identityGatewayGetStorageV1_().canonical,true);
 assert.equal(c.stats().canonicalCalls,1);
 assert.deepEqual(c.stats().openCalls,[]);
}
for(const scenario of [
 {scriptId:'unknown-script-project-id-123456789',properties:props,code:'IDENTITY_SCRIPT_CONTEXT_UNKNOWN'},
 {scriptId:props.INTAL_UAT_SCRIPT_ID,properties:{...props,INTAL_UAT_SPREADSHEET_ID:props.SPREADSHEET_ID},code:'IDENTITY_UAT_STORAGE_NOT_ISOLATED'},
 {scriptId:'',properties:props,code:'IDENTITY_SCRIPT_CONTEXT_UNAVAILABLE'},
 {scriptId:props.INTAL_UAT_SCRIPT_ID,properties:{...props,INTAL_PRODUCTION_SCRIPT_ID:props.INTAL_UAT_SCRIPT_ID},code:'IDENTITY_SCRIPT_CONTEXT_AMBIGUOUS'},
 {scriptId:props.INTAL_UAT_SCRIPT_ID,properties:{...props,INTAL_UAT_SCRIPT_ID:''},code:'IDENTITY_SCRIPT_CONTEXT_NOT_CONFIGURED'}
]){
 const c=makeContext(scenario);
 assert.throws(()=>c.context.identityGatewayGetStorageV1_(),new RegExp(scenario.code));
 assert.equal(c.stats().canonicalCalls,0,'Fail-closed context must never fall back to canonical storage');
}
assert.ok(!/getDb_\(\)/.test(source.slice(source.indexOf('function identityGatewayEnsureStorageV1_'),source.length).replace('return getDb_();','')),
 'Identity Gateway services must not bypass the storage provider');
assert.match(source,/storageContext\.environment === 'UAT'[\s\S]*IDENTITY_UAT_FIXTURES_NOT_INITIALIZED/);
assert.match(source,/const IDENTITY_UAT_RPC_ALLOWLIST_V1_ = Object\.freeze\(\[/,
 'UAT must have an explicit RPC allowlist');
assert.match(source,/identityGatewayAssertRpcEnvironmentV1_\(name\);[\s\S]*identityGatewayAuthorizeRpcV1_\(sessionToken,name\)/,
 'UAT environment restrictions must run before RPC handler authorization and invocation');
assert.ok(source.includes("'redeemGoogleInvitationV1'") && source.includes("'identityGatewayLogoutV1'"),
 'UAT allowlist must include required identity lifecycle operations');
const uatAllowlistMatch=source.match(/const IDENTITY_UAT_RPC_ALLOWLIST_V1_ = Object\.freeze\(\[([\s\S]*?)\]\);/);
assert.ok(uatAllowlistMatch,'UAT RPC allowlist must be statically declared');
const uatAllowlist=Array.from(uatAllowlistMatch[1].matchAll(/'([^']+)'/g),match=>match[1]);
assert.deepEqual(uatAllowlist,[
 'adminCreateInvitationV1',
 'identityGatewayLogoutV1',
 'getGoogleIdentityClientConfigV1',
 'beginGoogleIdentitySignInV1',
 'redeemGoogleInvitationV1',
 'listAuditEventsAdmin'
],'UAT must expose only the explicitly approved identity onboarding, logout, and audit RPC surface');
assert.ok(source.includes("if (storageContext.environment === 'PRODUCTION')") && source.includes('ensureDailyPermissionMigration_'),
 'Permission migrations must be production-only');
const configSource=fs.readFileSync(require('node:path').join(__dirname,'Config.gs'),'utf8');
assert.ok(configSource.includes('IDENTITY_UAT_BUSINESS_STORAGE_BLOCKED'), 'Central getDb_ must block business storage in identity-only UAT');
const businessStorageFiles=[
 'DailyInputService.gs','KanwilPersistenceService.gs','KanwilStagingService.gs',
 'SourceConnectorService.gs','BackupService.gs','BackupRecoveryService.gs','PassportGovernanceService.gs','Code.gs'
];
for(const file of businessStorageFiles){
 const content=fs.readFileSync(require('node:path').join(__dirname,file),'utf8');
 assert.equal(content.includes('SpreadsheetApp.openById('),false,
  file+' must route direct spreadsheet opens through the guarded business storage helper');
}
assert.ok(configSource.includes('function identityGatewayOpenBusinessSpreadsheetByIdV1_(spreadsheetId)') && configSource.includes('identityGatewayAssertBusinessStorageAllowedV1_();') && configSource.includes('return SpreadsheetApp.openById(id);'),
 'Direct business spreadsheet opens must pass through the UAT storage guard');
assert.ok(fs.readFileSync(require('node:path').join(__dirname,'Code.gs'),'utf8').includes('function setupApp_(){\n  identityGatewayAssertBusinessStorageAllowedV1_();'),
 'setupApp_ must reject identity-only UAT before active spreadsheet fallback');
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

function makeIdentitySheet(headers){
  return {
    values:[headers],
    getLastRow(){return this.values.length;},
    getLastColumn(){return headers.length;},
    getRange(row,column,numRows,numColumns){
      return {getValues:()=>this.values.slice(row-1,row-1+numRows).map(values=>values.slice(column-1,column-1+numColumns))};
    }
  };
}
function runUatEnsureStorage(sheetNames){
  let insertCalls=0;
  const sheets=Object.assign({
    USERS:makeIdentitySheet(['user_id','email','display_name','role','status']),
    PERMISSIONS:makeIdentitySheet(['role','permission'])
  },sheetNames||{});
  const storage={
    getSheetByName:name=>sheets[name]||null,
    insertSheet:name=>{insertCalls++;sheets[name]=makeIdentitySheet([]);return sheets[name];}
  };
  const start=source.indexOf('const IDENTITY_SESSION_V1_');
  const end=source.indexOf('function identityGatewayFindUserByEmailV1_',start);
  const lifecycle=source.slice(start,end);
  const context={
    SHEETS:{USERS:'USERS',PERMISSIONS:'PERMISSIONS'},
    identityGatewayStorageContextV1_:()=>({environment:'UAT'}),
    identityGatewayGetStorageV1_:()=>storage,
    Object, String, Error
  };
  vm.createContext(context);
  vm.runInContext(lifecycle,context);
  return {context,stats:()=>({insertCalls,sheetNames:Object.keys(sheets).sort()})};
}
{
  const uat=runUatEnsureStorage({
    IDENTITY_SESSIONS:makeIdentitySheet(['session_digest','user_id','email','google_subject','issued_at','expires_at','revoked_at','last_seen_at'])
  });
  assert.throws(()=>uat.context.identityGatewayEnsureStorageV1_(false),/IDENTITY_STORAGE_NOT_INITIALIZED:IDENTITY_INVITATIONS/,
    'UAT read-only identity validation rejects a missing invitation sheet');
  assert.equal(uat.stats().insertCalls,0,'UAT read-only validation never creates missing identity sheets');
}
{
  const uat=runUatEnsureStorage({
    IDENTITY_SESSIONS:makeIdentitySheet(['session_digest','user_id','email','google_subject','issued_at','expires_at','revoked_at','last_seen_at']),
    IDENTITY_INVITATIONS:makeIdentitySheet(['invitation_digest','email','role','display_name','invited_by','created_at','expires_at','redeemed_at','revoked_at'])
  });
  uat.context.identityGatewayEnsureStorageV1_(false);
  assert.equal(uat.stats().insertCalls,0,'UAT read-only validation accepts prepared schemas without mutation');
}

console.log('Identity storage isolation contract passed.');
