'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'..','gas','DailyInputService.gs'),'utf8');
function body(name){
  const start=source.indexOf('function '+name+'(');
  assert.notEqual(start,-1,'function exists: '+name);
  const next=source.indexOf('\nfunction ',start+10);
  return source.slice(start,next<0?undefined:next);
}
function assertDailyPostLock(name,permission,needsGate){
  const text=body(name),lock=text.indexOf('waitLock(');
  assert.notEqual(lock,-1,'Script Lock exists: '+name);
  const tail=text.slice(lock),tryIndex=tail.search(/\btry\s*\{/);
  assert.notEqual(tryIndex,-1,'lock is protected by try/finally: '+name);
  const protectedWork=tail.slice(tryIndex);
  const auth=new RegExp('requirePermission_\\s*\\(\\s*[\\'"]'+permission.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'[\\'"]\\s*\\)');
  assert(auth.test(protectedWork),'permission is rechecked after lock: '+name);
  if(needsGate)assert(/assertDailyInputEnabled_\s*\(/.test(protectedWork),'Gate 9.1 is rechecked after lock: '+name);
  assert(/finally\s*\{[\s\S]*?releaseLock\s*\(/.test(tail),'lock released on denial: '+name);
}
assertDailyPostLock('provisionDailyInputStorageV1','admin.config',false);
for(const [name,permission] of Object.entries({
  saveDailyDraft:'daily.draft',
  submitDailyInput:'daily.submit',
  reviewDailySubmission:'daily.review',
  correctDailySubmission:'daily.correct',
  voidDailySubmission:'daily.void',
  reopenDailySubmission:'daily.void'
}))assertDailyPostLock(name,permission,true);
const review=body('reviewDailySubmission');
const reviewLock=review.indexOf('waitLock('),reviewTry=review.indexOf('try{',reviewLock);
assert(review.indexOf("user.permissions.includes('daily.approve')",reviewTry)>reviewTry,
  'daily.approve is rechecked inside the lock before approval');
const reopen=body('reopenDailySubmission');
const reopenLock=reopen.indexOf('waitLock('),reopenTry=reopen.indexOf('try{',reopenLock);
assert(reopen.indexOf("['ADMIN','SUPERVISOR'].includes(user.role)",reopenTry)>reopenTry,
  'reopen role restriction is rechecked inside the lock');
console.log('Daily Input post-lock authorization contract passed.');
