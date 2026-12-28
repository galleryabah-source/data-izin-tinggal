'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

const source=fs.readFileSync(path.join(__dirname,'..','gas','Auth.gs'),'utf8');
const start=source.lastIndexOf('function bootstrapAdmin_(');
assert.notEqual(start,-1,'bootstrapAdmin_ exists');
const implementation=source.slice(start);

function harness(options={}){
  const users=[['user_id','email','display_name','role','status']];
  const state={waits:0,releases:0,appends:0};
  const sheet={
    getLastRow:()=>users.length,
    appendRow:row=>{state.appends++;users.push(row.slice());}
  };
  const bootstrap=new Function(
    'LockService','getDb_','SHEETS','Utilities','nowIso_',
    implementation+'\nreturn bootstrapAdmin_;'
  )(
    {getScriptLock:()=>({
      waitLock:()=>{state.waits++;if(options.onWait)options.onWait(users);},
      releaseLock:()=>{state.releases++;}
    })},
    ()=>({getSheetByName:name=>name==='USERS'?sheet:null}),
    {USERS:'USERS'},
    {getUuid:()=> 'bootstrap-user-id'},
    ()=> '2026-12-28T00:00:00.000Z'
  );
  return {bootstrap,users,state};
}

// First bootstrap succeeds and releases the lock.
{
  const {bootstrap,users,state}=harness();
  const result=bootstrap(' ADMIN@AGENCY.GO.ID ','Administrator');
  assert.deepEqual(result,{ok:true,email:'admin@agency.go.id',role:'ADMIN',userId:'bootstrap-user-id'});
  assert.equal(users.length,2);
  assert.equal(users[1][1],'admin@agency.go.id');
  assert.equal(state.waits,1);
  assert.equal(state.releases,1);
  assert.equal(state.appends,1);
}

// A concurrent bootstrap that wins while this request waits blocks this request.
{
  const {bootstrap,users,state}=harness({
    onWait:rows=>rows.push(['existing-id','first@agency.go.id','First','ADMIN','ACTIVE'])
  });
  assert.throws(()=>bootstrap('second@agency.go.id','Second'),/USERS yang masih kosong/);
  assert.equal(users.length,2);
  assert.equal(state.waits,1);
  assert.equal(state.releases,1);
  assert.equal(state.appends,0);
}

// Malformed email is rejected before acquiring the lock.
{
  const {bootstrap,state}=harness();
  assert.throws(()=>bootstrap('not-an-email','Admin'),/Email admin tidak valid/);
  assert.equal(state.waits,0);
  assert.equal(state.appends,0);
}

// Missing USERS sheet fails closed and still releases the lock.
{
  const state={waits:0,releases:0};
  const bootstrap=new Function(
    'LockService','getDb_','SHEETS','Utilities','nowIso_',
    implementation+'\nreturn bootstrapAdmin_;'
  )(
    {getScriptLock:()=>({waitLock:()=>state.waits++,releaseLock:()=>state.releases++})},
    ()=>({getSheetByName:()=>null}),
    {USERS:'USERS'},
    {getUuid:()=> 'unused'},
    ()=> 'unused'
  );
  assert.throws(()=>bootstrap('admin@agency.go.id','Admin'),/USERS_SHEET_MISSING/);
  assert.equal(state.waits,1);
  assert.equal(state.releases,1);
}

console.log('Bootstrap atomicity contract passed: validated identity, serialized first-admin creation, concurrent empty-table recheck, and lock release.');
