'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'WorkspaceUatService.gs'),'utf8');
function makeApi({email='operator@example.gov.id',domains='example.gov.id',uatId='uat-sheet',canonicalId='prod-sheet',users,permissions,openError=false}={}){
  const state={opens:0,writes:0};
  const userRows=users||[['email','status','role'],['operator@example.gov.id','ACTIVE','OPERATOR']];
  const permissionRows=permissions||[['role','permission'],['OPERATOR','workspace.uat.probe']];
  const sheets={USERS:{getDataRange:()=>({getValues:()=>userRows})},PERMISSIONS:{getDataRange:()=>({getValues:()=>permissionRows})}};
  const api=new Function('Session','PropertiesService','SpreadsheetApp','Utilities',source+'\nreturn {getWorkspaceUatIdentityProbeV1};')(
    {getActiveUser:()=>({getEmail:()=>email})},
    {getScriptProperties:()=>({getProperty:key=>({INTAL_WORKSPACE_UAT_ALLOWED_DOMAINS:domains,INTAL_WORKSPACE_UAT_SPREADSHEET_ID:uatId,SPREADSHEET_ID:canonicalId}[key]||'')})},
    {openById:id=>{state.opens++;assert.equal(id,uatId);if(openError)throw Error('denied');return {getSheetByName:name=>sheets[name]||null};}},
    {getUuid:()=> 'uat-correlation-test'}
  );
  return {api,state};
}
const good=makeApi(),result=good.api.getWorkspaceUatIdentityProbeV1();
assert.deepEqual(result,{authenticated:true,principal:'o***@example.gov.id',role:'OPERATOR',domain:'example.gov.id',uatSpreadsheetAccessible:true,correlationId:'uat-correlation-test'});
assert.equal(good.state.opens,1,'Only the configured UAT spreadsheet is opened');
assert.equal(good.state.writes,0,'Probe performs no writes');
assert.throws(()=>makeApi({email:'person@external.invalid'}).api.getWorkspaceUatIdentityProbeV1(),/UNAUTHENTICATED/);
assert.throws(()=>makeApi({domains:''}).api.getWorkspaceUatIdentityProbeV1(),/WORKSPACE_UAT_DOMAIN_POLICY_MISSING/);
assert.throws(()=>makeApi({users:[['email','status','role'],['operator@example.gov.id','ACTIVE','OPERATOR'],['operator@example.gov.id','INACTIVE','VIEWER']]}).api.getWorkspaceUatIdentityProbeV1(),/UNAUTHENTICATED/);
assert.throws(()=>makeApi({users:[['email','status','role'],['operator@example.gov.id','INACTIVE','OPERATOR']]}).api.getWorkspaceUatIdentityProbeV1(),/UNAUTHENTICATED/);
assert.throws(()=>makeApi({permissions:[['role','permission'],['OPERATOR','dashboard.read']]}).api.getWorkspaceUatIdentityProbeV1(),/FORBIDDEN/);
assert.throws(()=>makeApi({uatId:'prod-sheet'}).api.getWorkspaceUatIdentityProbeV1(),/WORKSPACE_UAT_STORAGE_NOT_CONFIGURED/);
assert.throws(()=>makeApi({openError:true}).api.getWorkspaceUatIdentityProbeV1(),/WORKSPACE_UAT_STORAGE_UNAVAILABLE/);
const unauth=makeApi({email:''});
assert.throws(()=>unauth.api.getWorkspaceUatIdentityProbeV1(),/UNAUTHENTICATED/);
assert.equal(unauth.state.opens,0,'Unauthenticated caller is rejected before spreadsheet access');
console.log('Workspace UAT identity contract passed: domain gate, synthetic UAT storage boundary, unique active mapping, dedicated permission, and read-only projection.');
