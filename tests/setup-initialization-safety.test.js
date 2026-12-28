'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'..','gas','Code.gs'),'utf8');
function functionSource(name){
  const start=source.indexOf('function '+name+'(');
  assert.notEqual(start,-1,'function exists: '+name);
  const next=source.indexOf('\nfunction ',start+10);
  return source.slice(start,next<0?undefined:next);
}

// setupApp_ must use only the explicitly configured canonical ID, never the
// active spreadsheet, and must always release its lock.
{
  const state={waits:0,releases:0,opened:[],activeCalls:0,initialized:0,seededSecurity:0,seededDictionary:0};
  let configuredId='';
  const props={
    getProperty:key=>key==='SPREADSHEET_ID'?configuredId:null,
    setProperty:()=>{throw new Error('setup must not silently rewrite Script Properties');}
  };
  const setup=new Function(
    'PropertiesService','LockService','SpreadsheetApp','initializeSchema_','seedSecurity_','seedDictionary_',
    functionSource('setupApp_')+'\nreturn setupApp_;'
  )(
    {getScriptProperties:()=>props},
    {getScriptLock:()=>({waitLock:()=>state.waits++,releaseLock:()=>state.releases++})},
    {
      getActiveSpreadsheet:()=>{state.activeCalls++;return {getId:()=> 'wrong-active-sheet'};},
      openById:id=>{state.opened.push(id);return {getId:()=>id};}
    },
    ()=>state.initialized++,
    ()=>state.seededSecurity++,
    ()=>state.seededDictionary++
  );
  assert.throws(()=>setup(),/SPREADSHEET_ID_REQUIRED/);
  assert.equal(state.activeCalls,0);
  assert.equal(state.opened.length,0);
  assert.equal(state.waits,1);
  assert.equal(state.releases,1);

  configuredId='canonical-db-id';
  const result=setup();
  assert.deepEqual(result,{ok:true,spreadsheetId:'canonical-db-id'});
  assert.deepEqual(state.opened,['canonical-db-id']);
  assert.equal(state.activeCalls,0);
  assert.equal(state.waits,2);
  assert.equal(state.releases,2);
  assert.equal(state.initialized,1);
  assert.equal(state.seededSecurity,1);
  assert.equal(state.seededDictionary,1);
}

// Re-running dictionary seed must preserve existing administrator-maintained
// aliases/classifications and append only missing canonical keys.
{
  const headers=['canonical_key','display_name','aliases','data_type','required','enum_values','transform','pii_classification','searchable','aggregatable','map_role','version'];
  const custom=['nama','Nama Resmi','ALIAS LOKAL YANG DISETUJUI','TEXT','TRUE','','trim','RESTRICTED','TRUE','FALSE','','CUSTOM'];
  const rows=[headers,custom.slice()];
  const sheet={
    getRange:(row,col,numRows,numCols)=>({
      getValues:()=>row===1&&col===1&&numRows===1&&numCols===12?[headers]:[],
      setValues:()=>{throw new Error('Existing dictionary rows must never be overwritten by seed.');}
    }),
    getDataRange:()=>({getValues:()=>rows.map(r=>r.slice())}),
    appendRow:row=>rows.push(row.slice())
  };
  const seed=new Function('getDb_','SHEETS',functionSource('seedDictionary_')+'\nreturn seedDictionary_;')(
    ()=>({getSheetByName:name=>name==='DATA_DICTIONARY'?sheet:null}),
    {DATA_DICTIONARY:'DATA_DICTIONARY'}
  );
  seed();
  assert.deepEqual(rows[1],custom);
  assert(rows.length>2,'missing default keys are seeded');
  const firstCount=rows.length;
  seed();
  assert.equal(rows.length,firstCount,'seeding is idempotent');
  assert.deepEqual(rows[1],custom);
}

console.log('Setup initialization safety contract passed: explicit database identity, no active-sheet fallback, lock release, and non-destructive idempotent dictionary seeding.');
