'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

const source=fs.readFileSync(path.join(__dirname,'..','gas','Auth.gs'),'utf8');
const start=source.indexOf('function getCurrentUser_(){');
const end=source.indexOf('const BACKOFFICE_ROLES_',start);
assert(start>=0&&end>start,'getCurrentUser_ source boundaries exist');
const functionSource=source.slice(start,end);

const headers=['user_id','email','display_name','role','status'];
const validRow=['u-1','operator@agency.go.id','Operator','OPERATOR','ACTIVE'];
function invoke(rows,identity='operator@agency.go.id'){
  let permissionLookups=0;
  const sheet={getDataRange:()=>({getValues:()=>rows})};
  const getCurrentUser=new Function(
    'getCurrentIdentity_','getDb_','SHEETS','getRolePermissions_',
    functionSource+'\\nreturn getCurrentUser_;'
  )(
    ()=>identity,
    ()=>({getSheetByName:name=>{assert.equal(name,'USERS');return sheet;}}),
    {USERS:'USERS'},
    role=>{permissionLookups++;assert.equal(role,'OPERATOR');return ['dashboard.read'];}
  );
  return {result:getCurrentUser(),get permissionLookups(){return permissionLookups;}};
}
function rejects(rows,code='AUTH_USER_SCHEMA_INVALID'){
  let permissionLookups=0;
  const getCurrentUser=new Function(
    'getCurrentIdentity_','getDb_','SHEETS','getRolePermissions_',
    functionSource+'\\nreturn getCurrentUser_;'
  )(
    ()=>'operator@agency.go.id',
    ()=>({getSheetByName:()=>({getDataRange:()=>({getValues:()=>rows})})}),
    {USERS:'USERS'},
    ()=>{permissionLookups++;return ['dashboard.read'];}
  );
  assert.throws(()=>getCurrentUser(),new RegExp(code));
  assert.equal(permissionLookups,0,'Malformed or ambiguous principal must not reach permission lookup');
}

{
  const call=invoke([headers,validRow]);
  assert.deepEqual(call.result,{
    authenticated:true,email:'operator@agency.go.id',userId:'u-1',
    displayName:'Operator',role:'OPERATOR',permissions:['dashboard.read']
  });
  assert.equal(call.permissionLookups,1);
}
{
  const call=invoke([headers,['u-1','operator@agency.go.id','Operator',' OPERATOR ',' ACTIVE  ']]);
  assert.equal(call.result.authenticated,true,'Status and role values are normalized before authorization');
}
rejects([['user_id','display_name','role','status'],['u-1','Operator','OPERATOR','ACTIVE']]);
rejects([['user_id','email','display_name','role','status','email'],validRow.concat('operator@agency.go.id')]);
rejects([['email','display_name','role','status'],['operator@agency.go.id','Operator','OPERATOR','ACTIVE']]);
rejects([headers,['','operator@agency.go.id','Operator','OPERATOR','ACTIVE']],'UNAUTHENTICATED');
rejects([headers,['u-1','operator@agency.go.id','Operator','','ACTIVE']],'UNAUTHENTICATED');
rejects([headers,validRow,validRow],'UNAUTHENTICATED');
{
  const call=invoke([headers,['u-1','operator@agency.go.id','Operator','OPERATOR','INACTIVE']]);
  assert.equal(call.result.authenticated,false);
  assert.equal(call.permissionLookups,0);
}
{
  const call=invoke([headers,['u-2','other@agency.go.id','Other','VIEWER','ACTIVE']]);
  assert.equal(call.result.authenticated,false);
  assert.equal(call.permissionLookups,0);
}
console.log('Current-user principal contract passed: required unique schema columns, normalized status/role, duplicate rejection, and permission lookup only after a valid active principal.');
