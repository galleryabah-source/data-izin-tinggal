'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

const source=fs.readFileSync(path.join(__dirname,'..','gas','Auth.gs'),'utf8');
const userHeaders=['user_id','email','display_name','role','status'];
const permissionHeaders=['role','permission'];

function harness(options={}){
  const properties=Object.assign({INTAL_WORKSPACE_IDENTITY_ENFORCEMENT:'true',INTAL_WORKSPACE_ALLOWED_DOMAINS:'agency.go.id'},options.properties||{});
  const users=options.users||[
    userHeaders,
    ['admin-1','admin@agency.go.id','Admin','ADMIN','ACTIVE']
  ];
  const permissions=options.permissions||[
    permissionHeaders,
    ['ADMIN','admin.config']
  ];
  const sheets={
    USERS:{getDataRange:()=>({getValues:()=>users.map(row=>row.slice())})},
    PERMISSIONS:{
      getDataRange:()=>({getValues:()=>permissions.map(row=>row.slice())}),
      getLastRow:()=>permissions.length,
      getRange:(row,column,numRows,numColumns)=>({
        setValues:values=>{
          assert.equal(row,permissions.length+1);
          assert.equal(column,1);
          assert.equal(numRows,values.length);
          assert.equal(numColumns,2);
          values.forEach(value=>permissions.push(value.slice()));
        }
      })
    }
  };
  const state={lockWaits:0,releases:0};
  const context={
    Session:{getActiveUser:()=>({getEmail:()=>options.email||'admin@agency.go.id'})},
    PropertiesService:{getScriptProperties:()=>({
      getProperty:key=>properties[key]||'',
      setProperty:(key,value)=>{properties[key]=value;}
    })},
    LockService:{getScriptLock:()=>({
      waitLock:()=>{state.lockWaits++;if(options.onWait)options.onWait(permissions);},
      releaseLock:()=>{state.releases++;}
    })},
    DEFAULT_ROLES:options.defaultRoles||{
      ADMIN:['admin.config','daily.read','daily.submit'],
      OPERATOR:['daily.read','daily.draft']
    },
    SHEETS:{USERS:'USERS',PERMISSIONS:'PERMISSIONS'},
    getDb_:()=>({getSheetByName:name=>sheets[name]||null})
  };
  const api=new Function(...Object.keys(context),source+'\nreturn {getCurrentUser_,requirePermission_,migrateDailyPermissionsV1};')(...Object.values(context));
  return {api,state,permissions,properties};
}

// Merely resolving a user must not acquire a migration lock or mutate PERMISSIONS.
{
  const {api,state,permissions}=harness();
  const user=api.getCurrentUser_();
  assert.equal(user.authenticated,true);
  assert.deepEqual(user.permissions,['admin.config']);
  assert.equal(state.lockWaits,0);
  assert.equal(state.releases,0);
  assert.equal(permissions.length,2);
}

// The explicit admin operation performs an idempotent migration under lock.
{
  const {api,state,permissions,properties}=harness();
  const first=api.migrateDailyPermissionsV1();
  assert.deepEqual(first,{ok:true,migrated:true,added:4});
  assert.equal(state.lockWaits,1);
  assert.equal(state.releases,1);
  assert.equal(properties.INTAL_DAILY_PERMISSIONS_MIGRATED_V1,'true');
  assert.deepEqual(permissions.slice(2),[
    ['ADMIN','daily.read'],
    ['ADMIN','daily.submit'],
    ['OPERATOR','daily.read'],
    ['OPERATOR','daily.draft']
  ]);
  const second=api.migrateDailyPermissionsV1();
  assert.deepEqual(second,{ok:true,migrated:false,added:0});
  assert.equal(state.lockWaits,1);
  assert.equal(permissions.length,6);
}

// A caller without admin.config cannot start the migration.
{
  const {api,state,permissions,properties}=harness({permissions:[permissionHeaders,['ADMIN','dashboard.read']]});
  assert.throws(()=>api.migrateDailyPermissionsV1(),/FORBIDDEN/);
  assert.equal(state.lockWaits,0);
  assert.equal(permissions.length,2);
  assert.equal(properties.INTAL_DAILY_PERMISSIONS_MIGRATED_V1,undefined);
}

// A permission revoked while the request waits for the lock is rechecked before writes.
{
  const {api,state,permissions,properties}=harness({
    onWait:rows=>{rows.splice(1,1);}
  });
  assert.throws(()=>api.migrateDailyPermissionsV1(),/FORBIDDEN/);
  assert.equal(state.lockWaits,1);
  assert.equal(state.releases,1);
  assert.equal(permissions.length,1);
  assert.equal(properties.INTAL_DAILY_PERMISSIONS_MIGRATED_V1,undefined);
}

console.log('Daily permission migration contract passed: read-only authentication, explicit admin migration, idempotence, and authorization recheck after lock.');
