'use strict';
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const vm=require('node:vm');

const root=path.join(__dirname,'..');
const yoy=fs.readFileSync(path.join(root,'gas/PassportYearOverYearService.gs'),'utf8');
const publicTv=fs.readFileSync(path.join(root,'gas/PublicTvService.gs'),'utf8');

assert.ok(yoy.includes('function normalizePassportYoyPeriodEnd_(value,compareYear)'));
assert.ok(yoy.includes("new RegExp('^'+compareYear+'-(0[1-9]|1[0-2])$')"));
assert.ok(yoy.includes("readCacheKey_('passport-yoy'"));
assert.ok(yoy.includes('readCacheGet_(cacheKey)'));
assert.ok(yoy.includes('readCachePut_(cacheKey,result,READ_CACHE_TTL_SEC)'));
assert.ok(yoy.indexOf('readCacheGet_(cacheKey)')<yoy.indexOf('getPassportYoyDataset_(PASSPORT_YOY_V1.baseDataset)'),
  'YoY cache is checked before canonical dataset reads');
assert.ok(publicTv.includes("const requestedEnd=String(f.periodEnd||'').trim();"));
assert.ok(!publicTv.includes("const requestedEnd=String(f.periodEnd||'').trim().slice(0,7);"));
const sandbox={};
vm.runInNewContext(yoy+'\\nthis.__normalizePeriodEnd=normalizePassportYoyPeriodEnd_;',sandbox);
assert.equal(sandbox.__normalizePeriodEnd('2026-01','2026'),'2026-01');
assert.equal(sandbox.__normalizePeriodEnd('','2026'),'');
for(const invalid of ['2025-01','2026-00','2026-13','2026-1','2026-01-extra','garbage']){
  assert.throws(()=>sandbox.__normalizePeriodEnd(invalid,'2026'),/PASSPORT_YOY_PERIOD_END_INVALID/);
}
console.log('Public Passport YoY input and cache contract passed.');
