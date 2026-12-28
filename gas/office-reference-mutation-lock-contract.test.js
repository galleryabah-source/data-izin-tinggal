'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const source = fs.readFileSync(path.join(__dirname, 'OfficeReferenceService.gs'), 'utf8');
function body(name){
  const re=new RegExp('function '+name+'\\s*\\([^)]*\\)\\s*\\{([\\s\\S]*?)\\n\\}');
  const m=source.match(re);assert.ok(m,name+' exists');return m[1];
}
for(const [name,lockError] of [
  ['ensureOfficeReferenceSheet','OFFICE_REFERENCE_SETUP_LOCK_TIMEOUT'],
  ['seedOfficeReferenceDraft','OFFICE_REFERENCE_SEED_LOCK_TIMEOUT'],
  ['prepareOfficeReferenceDraftMetadata','OFFICE_REFERENCE_METADATA_LOCK_TIMEOUT']
]){
  const b=body(name);
  const pre=b.indexOf("requirePermission_('admin.config')");
  const lock=b.indexOf('lock.tryLock(30000)');
  const tryAt=b.indexOf('try{',lock);
  const post=b.indexOf("requirePermission_('admin.config')",tryAt);
  assert.ok(pre>=0&&pre<lock,name+' checks permission before lock');
  assert.ok(lock>=0&&tryAt>lock,name+' acquires lock');
  assert.ok(post>tryAt,name+' reauthorizes inside lock');
  assert.ok(b.includes(lockError),name+' has explicit lock timeout');
  assert.ok(b.includes('finally{')&&b.includes('lock.releaseLock()'),name+' releases lock in finally');
}
assert.ok(body('seedOfficeReferenceDraft').includes('ensureOfficeReferenceSheetLocked_()'),'seed uses non-locking internal setup helper');
assert.ok(body('prepareOfficeReferenceDraftMetadata').includes('ensureOfficeReferenceSheetLocked_()'),'metadata uses non-locking internal setup helper');
assert.match(body('ensureOfficeReferenceSheetLocked_'),/OFFICE_REFERENCE_SCHEMA_MISMATCH/,'schema drift remains fail-closed');
console.log('Office reference mutation lock contract passed.');
