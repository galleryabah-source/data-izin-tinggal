'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'..','gas','WorkspaceIdentityUat.gs'),'utf8');

const baseUsers=[
  ['user_id','email','display_name','role','status'],
  ['u-1','test@agency.go.id','Synthetic Admin','ADMIN','ACTIVE']
];
const basePermissions=[
  ['role','permission'],
  ['ADMIN','workspace.uat.probe']
];
function createProbe(options={}){
  const properties=Object.assign({
    INTAL_PRODUCTION_SCRIPT_ID:'production-script-id-123456789',
    INTAL_UAT_SCRIPT_ID:'uat-script-id-123456789',
    INTAL_UAT_SPREADSHEET_ID:'uat-sheet-id',
    SPREADSHEET_ID:'canonical-production-id',
    INTAL_WORKSPACE_UAT_ALLOWED_DOMAINS:'agency.go.id'
  },options.properties||{});
  const state={opened:[],writes:0};
  const sheets={
    USERS:{getDataRange:()=>{if(options.readError==='USERS')throw new Error('private read detail');return {getValues:()=>options.users||baseUsers};}},
    PERMISSIONS:{getDataRange:()=>{if(options.readError==='PERMISSIONS')throw new Error('private read detail');return {getValues:()=>options.permissions||basePermissions};}}
  };
  const spreadsheet={getSheetByName:name=>sheets[name]||null};
  const context={
    Session:{getActiveUser:()=>({getEmail:()=>options.email===undefined?'TEST@agency.go.id':options.email})},
    PropertiesService:{getScriptProperties:()=>({getProperty:key=>properties[key]||''})},
    identityGatewayStorageContextV1_:()=>{
      const environment=options.environment||(options.scriptId==='production-script-id-123456789'?'PRODUCTION':'UAT');
      if(environment!=='UAT')return {environment,spreadsheetId:null};
      return {environment,spreadsheetId:properties.INTAL_UAT_SPREADSHEET_ID||''};
    },
    SpreadsheetApp:{openById:id=>{state.opened.push(id);if(options.storageError)throw new Error('private storage detail');return spreadsheet;}},
    Utilities:{getUuid:()=> 'correlation-test-id',formatDate:()=> '2026-12-03T10:00:00+07:00'},
    Date
  };
  const probe=new Function(...Object.keys(context),source+'\nreturn getWorkspaceIdentityUatProbeV1;')(...Object.values(context));
  return {probe,state};
}
function rejects(options,code){
  const {probe,state}=createProbe(options);
  assert.throws(()=>probe(),new RegExp(code));
  return state;
}
{
  const {probe,state}=createProbe();
  const result=probe();
  assert.deepEqual(result,{
    authenticated:true,
    principal:'t***@agency.go.id',
    role:'ADMIN',
    domain:'agency.go.id',
    storageAccessible:true,
    correlationId:'correlation-test-id',
    checkedAt:'2026-12-03T10:00:00+07:00'
  });
  assert.deepEqual(state.opened,['uat-sheet-id']);
  assert.equal(state.writes,0);
}
assert.deepEqual(rejects({email:''},'UNAUTHENTICATED').opened,[]);
assert.deepEqual(rejects({email:'test@outside.example'},'UNAUTHENTICATED').opened,[]);
assert.deepEqual(rejects({properties:{INTAL_WORKSPACE_UAT_ALLOWED_DOMAINS:''}},'WORKSPACE_UAT_DOMAIN_POLICY_MISSING').opened,[]);
assert.deepEqual(rejects({properties:{INTAL_UAT_SPREADSHEET_ID:''}},'WORKSPACE_IDENTITY_PROBE_UAT_ONLY').opened,[]);
assert.deepEqual(rejects({environment:'PRODUCTION'},'WORKSPACE_IDENTITY_PROBE_UAT_ONLY').opened,[]);
assert.deepEqual(rejects({scriptId:'production-script-id-123456789'},'WORKSPACE_IDENTITY_PROBE_UAT_ONLY').opened,[]);
assert.deepEqual(rejects({users:[...baseUsers,...[baseUsers[1]]]},'UNAUTHENTICATED').opened,['uat-sheet-id']);
assert.deepEqual(rejects({users:[baseUsers[0],['u-1','test@agency.go.id','Synthetic Admin','ADMIN','INACTIVE']]},'UNAUTHENTICATED').opened,['uat-sheet-id']);
assert.deepEqual(rejects({permissions:[['role','permission']]},'FORBIDDEN').opened,['uat-sheet-id']);
assert.deepEqual(rejects({storageError:true},'UAT_STORAGE_UNAVAILABLE').opened,['uat-sheet-id']);
assert.deepEqual(rejects({readError:'USERS'},'UAT_STORAGE_UNAVAILABLE').opened,['uat-sheet-id']);
assert.deepEqual(rejects({readError:'PERMISSIONS'},'UAT_STORAGE_UNAVAILABLE').opened,['uat-sheet-id']);
assert.throws(()=>createProbe({email:'not-an-email'}).probe(),/UNAUTHENTICATED/);
console.log('Workspace identity UAT probe contract passed: UAT-only storage, domain and identity fail-closed behavior, exact mapping, dedicated permission, and read-only response.');
