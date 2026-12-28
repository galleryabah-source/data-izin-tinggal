'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

const source=fs.readFileSync(path.join(__dirname,'..','gas','Auth.gs'),'utf8');
const userHeaders=['user_id','email','display_name','role','status'];
const permissionHeaders=['role','permission'];

function harness(options={}){
  const properties=Object.assign({
    INTAL_WORKSPACE_IDENTITY_ENFORCEMENT:'true',
    INTAL_WORKSPACE_ALLOWED_DOMAINS:'agency.go.id'
  },options.properties||{});
  const users=options.users||[
    userHeaders,
    ['u-1','operator@agency.go.id','Operator','OPERATOR','ACTIVE']
  ];
  const permissions=options.permissions||[
    permissionHeaders,
    ['OPERATOR','dashboard.read']
  ];
  const sheets={
    USERS:{getDataRange:()=>({getValues:()=>users})},
    PERMISSIONS:{getDataRange:()=>({getValues:()=>permissions})}
  };
  const context={
    Session:{getActiveUser:()=>({getEmail:()=>options.email===undefined?'OPERATOR@AGENCY.GO.ID':options.email})},
    PropertiesService:{getScriptProperties:()=>({getProperty:key=>properties[key]||''})},
    SHEETS:{USERS:'USERS',PERMISSIONS:'PERMISSIONS'},
    getDb_:()=>({getSheetByName:name=>sheets[name]||null})
  };
  const api=new Function(...Object.keys(context),source+'\nreturn {getWorkspaceIdentityV1_,getCurrentIdentity_,getCurrentUser_,requirePermission_};')(...Object.values(context));
  return api;
}

{
  const identity=harness().getWorkspaceIdentityV1_();
  assert.deepEqual(identity,{email:'operator@agency.go.id',domain:'agency.go.id',provider:'GOOGLE_WORKSPACE'});
}
assert.throws(()=>harness({email:''}).getWorkspaceIdentityV1_(),/UNAUTHENTICATED/);
assert.throws(()=>harness({email:'not-an-email'}).getWorkspaceIdentityV1_(),/UNAUTHENTICATED/);
assert.throws(()=>harness({email:'operator@outside.example'}).getWorkspaceIdentityV1_(),/UNAUTHENTICATED/);
assert.throws(()=>harness({properties:{INTAL_WORKSPACE_ALLOWED_DOMAINS:''}}).getWorkspaceIdentityV1_(),/WORKSPACE_DOMAIN_POLICY_MISSING/);
assert.equal(harness({properties:{INTAL_WORKSPACE_ALLOWED_DOMAINS:'@agency.go.id; partner.go.id'}}).getWorkspaceIdentityV1_().domain,'agency.go.id');

{
  const api=harness();
  assert.equal(api.getCurrentIdentity_(),'operator@agency.go.id');
}
{
  const api=harness({properties:{INTAL_WORKSPACE_IDENTITY_ENFORCEMENT:'false',INTAL_WORKSPACE_ALLOWED_DOMAINS:''}});
  assert.equal(api.getCurrentIdentity_(),'operator@agency.go.id',
    'Transitional compatibility path remains available only while enforcement is explicitly off');
}
{
  const api=harness();
  const user=api.getCurrentUser_();
  assert.equal(user.authenticated,true);
  assert.equal(user.email,'operator@agency.go.id');
  assert.equal(user.role,'OPERATOR');
  assert.deepEqual(user.permissions,['dashboard.read']);
}
assert.throws(()=>harness({users:[userHeaders,['u-1','operator@agency.go.id','One','OPERATOR','ACTIVE'],['u-2','operator@agency.go.id','Two','ADMIN','ACTIVE']]}).getCurrentUser_(),/UNAUTHENTICATED/);
{
  const api=harness({users:[userHeaders,['u-1','operator@agency.go.id','Operator','OPERATOR','INACTIVE']]});
  const user=api.getCurrentUser_();
  assert.equal(user.authenticated,false);
  assert.deepEqual(user.permissions,[]);
}
assert.throws(()=>harness({permissions:[permissionHeaders,['OPERATOR','dataset.read']]}).requirePermission_('dashboard.read'),/FORBIDDEN/);
assert.equal(harness().requirePermission_('dashboard.read').authenticated,true);

console.log('Workspace Auth unit contract passed: domain policy, fail-closed identity, transitional flag, unique active user mapping, and permission enforcement.');
