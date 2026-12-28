'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

function source(file){return fs.readFileSync(path.join(__dirname,'..','gas',file),'utf8');}
function body(file,name){
  const text=source(file),start=text.indexOf('function '+name+'(');
  assert.notEqual(start,-1,'function exists: '+file+'#'+name);
  const next=text.indexOf('\nfunction ',start+10);
  return text.slice(start,next<0?undefined:next);
}
function assertAfterLock(file,name,guard){
  const text=body(file,name),lock=Math.max(text.indexOf('waitLock('),text.indexOf('tryLock('));
  assert.notEqual(lock,-1,'lock exists: '+name);
  const tail=text.slice(lock),tryIndex=tail.search(/\btry\s*\{/);
  assert.notEqual(tryIndex,-1,'lock is protected by try/finally: '+name);
  assert(guard.test(tail.slice(tryIndex)), 'authorization is rechecked after lock inside try: '+name);
  assert(/finally\s*\{[\s\S]*?releaseLock\s*\(/.test(tail), 'lock is released when post-lock authorization fails: '+name);
}

const kanwil=[
  'saveKanwilApplication','saveKanwilImportBatch','reconcileKanwilBatch','inspectKanwilRecovery',
  'permanentlyDeleteKanwilUatSampleV1','cancelKanwilIncompleteEntriesV1','reviseKanwilApplication',
  'reviewKanwilApplication','commitKanwilApplication','resolveKanwilDuplicateV1'
];
for(const name of kanwil){
  assertAfterLock('KanwilPersistenceService.gs',name,/requireBackOfficeAccess_\s*\(/);
}
for(const name of ['permanentlyDeleteKanwilUatSampleV1','cancelKanwilIncompleteEntriesV1']){
  assertAfterLock('KanwilPersistenceService.gs',name,/kanwilIsExplicitOwnerV1_\s*\(/);
}

const daily={
  provisionDailyInputStorageV1:'admin.config',
  saveDailyDraft:'daily.draft',
  submitDailyInput:'daily.submit',
  reviewDailySubmission:'daily.review',
  correctDailySubmission:'daily.correct',
  voidDailySubmission:'daily.void',
  reopenDailySubmission:'daily.void'
};
for(const [name,permission] of Object.entries(daily)){
  const escaped=permission.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  assertAfterLock('DailyInputService.gs',name,new RegExp("requirePermission_\\s*\\(\\s*['\\\"]"+escaped+"['\\\"]"));
  if(name!=='provisionDailyInputStorageV1')
    assertAfterLock('DailyInputService.gs',name,/assertDailyInputEnabled_\s*\(/);
}
assertAfterLock('ImportService.gs','commitImportInternalV1_',/requirePermission_\s*\(\s*['"]dataset\.import['"]/);
assertAfterLock('OfficeReferenceService.gs','verifyOfficeReferenceCoordinatesV1',/requirePermission_\s*\(\s*['"]admin\.config['"]/);

// Period close/reopen delegate to locked helpers that perform their own permission check.
for(const [name,helper] of [['closePeriod','closePeriodLocked_'],['reopenPeriod','reopenPeriodLocked_']]){
  assert(body('PeriodClosingService.gs',name).includes(helper+'('),'locked authorization helper is called: '+name);
  assert(/requirePermission_\s*\(\s*['"]admin\.config['"]/.test(body('PeriodClosingService.gs',helper)),
    'period helper reauthorizes: '+helper);
}

console.log('Post-lock authorization contract passed for Kanwil, Daily Input, import, office-reference verification, and period closing.');
