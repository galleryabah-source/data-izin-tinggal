'use strict';
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const source=fs.readFileSync(path.join(__dirname,'..','gas','DatasetService.gs'),'utf8');
function fn(name){
  const start=source.indexOf('function '+name+'(');
  assert.notEqual(start,-1,'function exists: '+name);
  const end=source.indexOf('\nfunction ',start+1);
  return source.slice(start,end<0?source.length:end);
}
const cleanupSource=fn('cleanupUnregisteredDatasetSheetV1_');
const cleanup=new Function(cleanupSource+'\nreturn cleanupUnregisteredDatasetSheetV1_;')();
const schema={columns:['periode','kantor_imigrasi','total']};
function fixture(options){
  const state={exists:true,rows:options.rows||[['periode','kantor_imigrasi','total']],deleted:0};
  const sheet={
    getLastRow:()=>state.rows.length,
    getLastColumn:()=>state.rows.reduce((max,row)=>Math.max(max,row.length),0),
    getRange:()=>({getValues:()=>state.rows.map(row=>row.slice())})
  };
  const ss={
    getSheetByName:()=>state.exists?sheet:null,
    deleteSheet:()=>{state.deleted++;state.exists=false;}
  };
  return {state,ss,sheet};
}
const fresh=fixture({});
const removed=cleanup(fresh.ss,'DATA_TEST',schema,true);
assert.equal(removed.removed,true,'new unregistered header-only sheet is removed');
assert.equal(fresh.state.deleted,1,'cleanup deletes exactly one newly created sheet');
const existing=fixture({});
const preserved=cleanup(existing.ss,'DATA_TEST',schema,false);
assert.equal(preserved.reason,'PREEXISTING_SHEET_PRESERVED','pre-existing sheet is never deleted');
assert.equal(existing.state.deleted,0,'pre-existing sheet remains intact');
const populated=fixture({rows:[schema.columns,['2026-01','KANIM A',10]]});
assert.throws(()=>cleanup(populated.ss,'DATA_TEST',schema,true),/DATASET_PROVISIONING_CLEANUP_UNSAFE/);
assert.equal(populated.state.deleted,0,'sheet with data is never deleted');
const drifted=fixture({rows:[['wrong','header','shape']]});
assert.throws(()=>cleanup(drifted.ss,'DATA_TEST',schema,true),/DATASET_PROVISIONING_CLEANUP_UNSAFE/);
assert.equal(drifted.state.deleted,0,'sheet with mismatched header is never deleted');
const extraColumn=fixture({rows:[['periode','kantor_imigrasi','total','unexpected'] ]});
assert.throws(()=>cleanup(extraColumn.ss,'DATA_TEST',schema,true),/DATASET_PROVISIONING_CLEANUP_UNSAFE/);
assert.equal(extraColumn.state.deleted,0,'sheet with extra populated columns is never deleted');

const ensure=fn('ensureDatasetLockedV1_');
assert.ok(ensure.includes('createdSheet=!sh'),'provisioning records whether it created the sheet');
assert.ok(ensure.indexOf('getDatasetBySignature_(schema.signature)')<ensure.indexOf('cleanupUnregisteredDatasetSheetV1_'),
  'registry is checked before compensating cleanup');
assert.ok(ensure.includes('DATASET_PROVISIONING_RECONCILIATION_REQUIRED:'),'ambiguous registry or cleanup failure fails closed');
assert.ok(ensure.includes('DATASET_PROVISIONING_FAILED_ROLLED_BACK:'),'successful compensation is distinguished from unresolved failure');
console.log('Dataset provisioning compensation contract passed.');
