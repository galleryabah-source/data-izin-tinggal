'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'..','gas','WorkspaceIdentityUat.gs'),'utf8');
const executableSource=source.replace(new RegExp('\\/\\*[\\s\\S]*?\\*\\/','g'),'').replace(new RegExp('^\\s*\\/\\/.*

// Static isolation guard: the UAT probe must remain a read-only leaf and must
// never acquire a call path into canonical storage, production services, or writes.
assert.match(executableSource,/function getWorkspaceIdentityUatProbeV1\s*\(\s*\)/);
assert.match(executableSource,/SpreadsheetApp\.openById\(spreadsheetId\)/);
assert.doesNotMatch(executableSource,/\b(?:getDb_|getCurrentUser_|commitImportInternalV1_|appendAudit_|setBackupFolder|createResidencePermitSnapshot|verifyResidencePermitSnapshot)\s*\(/);
assert.doesNotMatch(executableSource,/\b(?:DriveApp|LockService|CacheService)\s*\./);
assert.doesNotMatch(executableSource,/\.(?:setValue|setValues|appendRow|deleteRow|deleteRows|insertRow|insertRows|insertSheet|deleteSheet|setProperty|deleteProperty)\s*\(/);
const forbiddenSheetsMutation=/\.(?:setFormula|setFormulas|setNote|setNotes|setBackground|setBackgrounds|setNumberFormat|setNumberFormats|clear|clearContent|clearContents|copyTo|moveTo|sort|protect|unprotect|hideSheet|showSheet|setName|setTabColor|setFrozenRows|setFrozenColumns|setColumnWidth|setRowHeight|appendCells|deleteCells|insertCells)\s*\(/;
assert.doesNotMatch(executableSource,forbiddenSheetsMutation,'Workspace UAT probe cannot call additional Sheets mutation APIs');
const forbiddenExternalService=/\b(?:UrlFetchApp|ScriptApp|MailApp|GmailApp|DriveApp|LockService|CacheService|AdminDirectory|GroupsApp|CalendarApp|FormApp|DocumentApp|SlidesApp|Jdbc)\s*\./;
assert.doesNotMatch(executableSource,forbiddenExternalService,'Workspace UAT probe cannot access external or stateful Apps Script services');
assert.match('sheet.setFormula("=NOW()")',forbiddenSheetsMutation,'Negative fixture detects a prohibited Sheets mutation');
assert.match('UrlFetchApp.fetch("https://example.invalid")',forbiddenExternalService,'Negative fixture detects a prohibited external Apps Script service');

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
    INTAL_WORKSPACE_UAT_SPREADSHEET_ID:'uat-sheet-id',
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
assert.deepEqual(rejects({properties:{INTAL_WORKSPACE_UAT_SPREADSHEET_ID:''}},'UAT_STORAGE_NOT_CONFIGURED').opened,[]);
assert.deepEqual(rejects({properties:{INTAL_WORKSPACE_UAT_SPREADSHEET_ID:'canonical-production-id'}},'UAT_STORAGE_NOT_CONFIGURED').opened,[]);
assert.deepEqual(rejects({users:[...baseUsers,...[baseUsers[1]]]},'UNAUTHENTICATED').opened,['uat-sheet-id']);
assert.deepEqual(rejects({users:[...baseUsers,['u-2','test@agency.go.id','Inactive Duplicate','VIEWER','INACTIVE']]},'UNAUTHENTICATED').opened,['uat-sheet-id']);
assert.deepEqual(rejects({users:[baseUsers[0],['u-1','test@agency.go.id','Synthetic Admin','ADMIN','INACTIVE']]},'UNAUTHENTICATED').opened,['uat-sheet-id']);
assert.deepEqual(rejects({permissions:[['role','permission']]},'FORBIDDEN').opened,['uat-sheet-id']);
assert.deepEqual(rejects({storageError:true},'UAT_STORAGE_UNAVAILABLE').opened,['uat-sheet-id']);
assert.deepEqual(rejects({readError:'USERS'},'UAT_STORAGE_UNAVAILABLE').opened,['uat-sheet-id']);
assert.deepEqual(rejects({readError:'PERMISSIONS'},'UAT_STORAGE_UNAVAILABLE').opened,['uat-sheet-id']);
assert.throws(()=>createProbe({email:'not-an-email'}).probe(),/UNAUTHENTICATED/);
console.log('Workspace identity UAT probe contract passed: UAT-only storage, domain and identity fail-closed behavior, exact mapping, dedicated permission, and read-only response.');

assert.deepEqual(rejects({users:[['user_id','display_name','role','status'],['u-1','Synthetic Admin','ADMIN','ACTIVE']]},'UAT_FIXTURE_SCHEMA_INVALID').opened,['uat-sheet-id']);
assert.deepEqual(rejects({permissions:[['role'],['ADMIN']]},'UAT_FIXTURE_SCHEMA_INVALID').opened,['uat-sheet-id']);
assert.deepEqual(rejects({users:[baseUsers[0],['u-1','test@agency.go.id','Synthetic Admin','','ACTIVE']]},'UNAUTHENTICATED').opened,['uat-sheet-id']);

const forbiddenCoreSheetsMutation=/\.(?:setValue|setValues|appendRow|deleteRow|deleteRows|insertRow|insertRows|insertSheet|deleteSheet|setProperty|deleteProperty)\s*\(/;
for (const fixture of [
  ['sheet.setValues([[1]])',forbiddenCoreSheetsMutation],
  ['sheet.clearContent()',forbiddenSheetsMutation],
  ['sheet.copyTo(target)',forbiddenSheetsMutation],
  ['sheet.protect()',forbiddenSheetsMutation],
  ['UrlFetchApp.fetch("https://example.invalid")',forbiddenExternalService],
  ['ScriptApp.newTrigger("handler")',forbiddenExternalService],
  ['DriveApp.getRootFolder()',forbiddenExternalService],
  ['LockService.getScriptLock()',forbiddenExternalService],
  ['CacheService.getScriptCache()',forbiddenExternalService],
  ['MailApp.sendEmail("x@example.invalid","subject","body")',forbiddenExternalService],
  ['Jdbc.getConnection("jdbc:test")',forbiddenExternalService]
]) {
  assert.match(fixture[0], fixture[1], 'Negative isolation fixture is rejected: ' + fixture[0]);
}
,'gm'),'');

// Static isolation guard: the UAT probe must remain a read-only leaf and must
// never acquire a call path into canonical storage, production services, or writes.
assert.match(executableSource,/function getWorkspaceIdentityUatProbeV1\s*\(\s*\)/);
assert.match(executableSource,/SpreadsheetApp\.openById\(spreadsheetId\)/);
assert.doesNotMatch(executableSource,/\b(?:getDb_|getCurrentUser_|commitImportInternalV1_|appendAudit_|setBackupFolder|createResidencePermitSnapshot|verifyResidencePermitSnapshot)\s*\(/);
assert.doesNotMatch(executableSource,/\b(?:DriveApp|LockService|CacheService)\s*\./);
assert.doesNotMatch(executableSource,/\.(?:setValue|setValues|appendRow|deleteRow|deleteRows|insertRow|insertRows|insertSheet|deleteSheet|setProperty|deleteProperty)\s*\(/);
const forbiddenSheetsMutation=/\.(?:setFormula|setFormulas|setNote|setNotes|setBackground|setBackgrounds|setNumberFormat|setNumberFormats|clear|clearContent|clearContents|copyTo|moveTo|sort|protect|unprotect|hideSheet|showSheet|setName|setTabColor|setFrozenRows|setFrozenColumns|setColumnWidth|setRowHeight|appendCells|deleteCells|insertCells)\s*\(/;
assert.doesNotMatch(executableSource,forbiddenSheetsMutation,'Workspace UAT probe cannot call additional Sheets mutation APIs');
const forbiddenExternalService=/\b(?:UrlFetchApp|ScriptApp|MailApp|GmailApp|DriveApp|LockService|CacheService|AdminDirectory|GroupsApp|CalendarApp|FormApp|DocumentApp|SlidesApp|Jdbc)\s*\./;
assert.doesNotMatch(executableSource,forbiddenExternalService,'Workspace UAT probe cannot access external or stateful Apps Script services');
assert.match('sheet.setFormula("=NOW()")',forbiddenSheetsMutation,'Negative fixture detects a prohibited Sheets mutation');
assert.match('UrlFetchApp.fetch("https://example.invalid")',forbiddenExternalService,'Negative fixture detects a prohibited external Apps Script service');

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
    INTAL_WORKSPACE_UAT_SPREADSHEET_ID:'uat-sheet-id',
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
assert.deepEqual(rejects({properties:{INTAL_WORKSPACE_UAT_SPREADSHEET_ID:''}},'UAT_STORAGE_NOT_CONFIGURED').opened,[]);
assert.deepEqual(rejects({properties:{INTAL_WORKSPACE_UAT_SPREADSHEET_ID:'canonical-production-id'}},'UAT_STORAGE_NOT_CONFIGURED').opened,[]);
assert.deepEqual(rejects({users:[...baseUsers,...[baseUsers[1]]]},'UNAUTHENTICATED').opened,['uat-sheet-id']);
assert.deepEqual(rejects({users:[...baseUsers,['u-2','test@agency.go.id','Inactive Duplicate','VIEWER','INACTIVE']]},'UNAUTHENTICATED').opened,['uat-sheet-id']);
assert.deepEqual(rejects({users:[baseUsers[0],['u-1','test@agency.go.id','Synthetic Admin','ADMIN','INACTIVE']]},'UNAUTHENTICATED').opened,['uat-sheet-id']);
assert.deepEqual(rejects({permissions:[['role','permission']]},'FORBIDDEN').opened,['uat-sheet-id']);
assert.deepEqual(rejects({storageError:true},'UAT_STORAGE_UNAVAILABLE').opened,['uat-sheet-id']);
assert.deepEqual(rejects({readError:'USERS'},'UAT_STORAGE_UNAVAILABLE').opened,['uat-sheet-id']);
assert.deepEqual(rejects({readError:'PERMISSIONS'},'UAT_STORAGE_UNAVAILABLE').opened,['uat-sheet-id']);
assert.throws(()=>createProbe({email:'not-an-email'}).probe(),/UNAUTHENTICATED/);
console.log('Workspace identity UAT probe contract passed: UAT-only storage, domain and identity fail-closed behavior, exact mapping, dedicated permission, and read-only response.');

assert.deepEqual(rejects({users:[['user_id','display_name','role','status'],['u-1','Synthetic Admin','ADMIN','ACTIVE']]},'UAT_FIXTURE_SCHEMA_INVALID').opened,['uat-sheet-id']);
assert.deepEqual(rejects({permissions:[['role'],['ADMIN']]},'UAT_FIXTURE_SCHEMA_INVALID').opened,['uat-sheet-id']);
assert.deepEqual(rejects({users:[baseUsers[0],['u-1','test@agency.go.id','Synthetic Admin','','ACTIVE']]},'UNAUTHENTICATED').opened,['uat-sheet-id']);

const forbiddenCoreSheetsMutation=/\.(?:setValue|setValues|appendRow|deleteRow|deleteRows|insertRow|insertRows|insertSheet|deleteSheet|setProperty|deleteProperty)\s*\(/;
for (const fixture of [
  ['sheet.setValues([[1]])',forbiddenCoreSheetsMutation],
  ['sheet.clearContent()',forbiddenSheetsMutation],
  ['sheet.copyTo(target)',forbiddenSheetsMutation],
  ['sheet.protect()',forbiddenSheetsMutation],
  ['UrlFetchApp.fetch("https://example.invalid")',forbiddenExternalService],
  ['ScriptApp.newTrigger("handler")',forbiddenExternalService],
  ['DriveApp.getRootFolder()',forbiddenExternalService],
  ['LockService.getScriptLock()',forbiddenExternalService],
  ['CacheService.getScriptCache()',forbiddenExternalService],
  ['MailApp.sendEmail("x@example.invalid","subject","body")',forbiddenExternalService],
  ['Jdbc.getConnection("jdbc:test")',forbiddenExternalService]
]) {
  assert.match(fixture[0], fixture[1], 'Negative isolation fixture is rejected: ' + fixture[0]);
}
