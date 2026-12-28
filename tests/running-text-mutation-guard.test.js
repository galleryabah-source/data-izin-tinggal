'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'..','gas','Code.gs'),'utf8');
function body(name){
  const start=src.indexOf('function '+name+'(');
  assert.notEqual(start,-1,'function exists: '+name);
  const next=src.indexOf('\nfunction ',start+10);
  return src.slice(start,next<0?undefined:next);
}
for(const name of ['saveRunningText','deleteRunningText']){
  const text=body(name),lock=text.indexOf('LockService.getScriptLock()'),first=text.indexOf("requirePermission_('admin.config')");
  assert(first>=0&&first<lock,'RPC boundary permission check precedes lock: '+name);
  const tryAt=text.indexOf('try{',lock),recheck=text.indexOf("requirePermission_('admin.config')",tryAt);
  assert(tryAt>=0&&recheck>tryAt,'permission is rechecked inside lock-protected try: '+name);
  assert(/finally\s*\{[\s\S]*?releaseLock\s*\(/.test(text.slice(lock)),'lock is released after reauthorization failure: '+name);
}
const list=body('listRunningTextsAdmin');
assert(/requirePermission_\('admin\.config'\)/.test(list),'admin read permission remains required');
assert(!/ensureRunningTextSheet_\s*\(/.test(list),'read-only list does not create or mutate the sheet');
assert(/getRunningTextSheet_\s*\(/.test(list),'read-only list returns empty if the sheet does not exist');
console.log('Running-text RPC contract passed: boundary guard, post-lock reauthorization, lock release, and read-only listing.');
