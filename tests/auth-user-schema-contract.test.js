'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const auth=fs.readFileSync(path.join(__dirname,'..','gas','Auth.gs'),'utf8');
const start=auth.indexOf('function getCurrentUser_(){');
const end=auth.indexOf('\nconst BACKOFFICE_ROLES_',start);
assert(start>=0&&end>start,'getCurrentUser_ source exists');
const source=auth.slice(start,end);
const headers=['user_id','email','display_name','role','status'];
const user=['u-1','operator@agency.go.id','Operator','OPERATOR','ACTIVE'];
function harness(rows){
  const fn=new Function('getCurrentIdentity_','getDb_','SHEETS','getRolePermissions_',source+
    '\nreturn getCurrentUser_;')(
      ()=> 'operator@agency.go.id',
      ()=>({getSheetByName:name=>({getDataRange:()=>({getValues:()=>rows})})}),
      {USERS:'USERS'},
      role=>role==='OPERATOR'?['dashboard.read']:[]
    );
  return fn;
}
{
  const result=harness([headers,user])();
  assert.equal(result.authenticated,true);
  assert.equal(result.userId,'u-1');
  assert.equal(result.displayName,'Operator');
  assert.deepEqual(result.permissions,['dashboard.read']);
}
{
  const duplicate=headers.concat('email');
  assert.throws(()=>harness([duplicate,user.concat(user[1])])(),/USERS_SCHEMA_INVALID/,
    'Duplicate email header must fail closed');
}
{
  const missing=headers.filter(value=>value!=='status');
  assert.throws(()=>harness([missing,user.slice(0,4)])(),/USERS_SCHEMA_INVALID/,
    'Missing required USERS header must fail closed');
}
{
  assert.throws(()=>harness([headers,user,user.slice()])(),/UNAUTHENTICATED/,
    'Duplicate matching user rows must fail closed');
}
{
  const inactive=user.slice();inactive[4]='INACTIVE';
  assert.equal(harness([headers,inactive])().authenticated,false,
    'Inactive users are not authenticated');
}

const permissionHelperStart=auth.indexOf('function getPermissionHeaderIndex_(headers){');
const permissionReaderStart=auth.indexOf('function getRolePermissions_(role){');
const permissionReaderEnd=auth.indexOf('\nfunction ',permissionReaderStart+10);
assert(permissionHelperStart>=0&&permissionReaderStart>permissionHelperStart&&permissionReaderEnd>permissionReaderStart,
  'Permission schema helper and reader exist');
const permissionSource=auth.slice(permissionHelperStart,permissionReaderEnd);
function permissionHarness(rows){
  return new Function('ensureDailyPermissionMigration_','getDb_','SHEETS',permissionSource+
    '\nreturn getRolePermissions_;')(
      ()=>{},
      ()=>({getSheetByName:name=>({getDataRange:()=>({getValues:()=>rows})})}),
      {PERMISSIONS:'PERMISSIONS'}
    );
}
{
  const permissions=permissionHarness([
    ['role','permission'],
    ['OPERATOR','dashboard.read'],
    ['OPERATOR','map.read'],
    ['OPERATOR','dashboard.read']
  ])('OPERATOR');
  assert.deepEqual(permissions,['dashboard.read','map.read'],
    'Permission mapping uses canonical columns and removes duplicates');
}
for(const invalidHeaders of [
  ['role','role'],
  ['permission','role'],
  ['role','permission','extra'],
  ['role']
]){
  assert.throws(()=>permissionHarness([invalidHeaders])('OPERATOR'),/PERMISSIONS_SCHEMA_INVALID/,
    'Ambiguous or noncanonical PERMISSIONS schema fails closed');
}

console.log('Auth user schema contract passed: USERS and PERMISSIONS schema integrity, duplicate identity rejection, and active-user mapping.');
