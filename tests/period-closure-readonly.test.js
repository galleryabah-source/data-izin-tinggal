'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const source = fs.readFileSync(path.join(__dirname, '..', 'gas', 'PeriodClosingService.gs'), 'utf8');
function body(name) {
  const start = source.indexOf('function ' + name + '(');
  assert.notEqual(start, -1, 'function exists: ' + name);
  const next = source.indexOf('\nfunction ', start + 1);
  return source.slice(start, next < 0 ? source.length : next);
}
const readRows = body('getPeriodClosureRows_');
assert.match(readRows, /getSheetByName\(SHEETS\.PERIOD_CLOSURES\)/,
  'period closure read resolves an existing sheet');
assert.match(readRows, /if\(!sh\|\|sh\.getLastRow\(\)<1\)return \[\]/,
  'missing period closure sheet returns an empty read result');
assert.doesNotMatch(readRows, /ensurePeriodClosureSheet_|insertSheet|setValues|setValue|setFrozenRows|appendRow/,
  'period closure reads never provision or mutate storage');
const list = body('listPeriodClosures');
assert.match(list, /requirePermission_\('audit\.read'\)/,
  'period closure list remains protected by audit.read');
assert.match(list, /getPeriodClosureRows_\(\)/,
  'period closure list uses the read-only getter');
for (const name of ['closePeriod', 'reopenPeriod']) {
  const rpc = body(name);
  assert.match(rpc, /requirePermission_\('admin\.config'\)/,
    name + ' has an authorization guard before lock acquisition');
  assert.match(rpc, /waitLock\(30000\)/,
    name + ' serializes closure mutations');
  assert.match(rpc, /finally\{lock\.releaseLock\(\);\}/,
    name + ' always releases its lock');
}
for (const name of ['closePeriodLocked_', 'reopenPeriodLocked_']) {
  const locked = body(name);
  assert.match(locked, /requirePermission_\('admin\.config'\)/,
    name + ' reauthorizes after lock acquisition');
  assert.match(locked, /ensurePeriodClosureSheet_\(\)/,
    name + ' owns explicit storage initialization');
}
assert.match(body('getClosedPeriods_'), /getPeriodClosureRows_\(\)/,
  'import period checks use the same read-only closure lookup');
console.log('Period closure safety contract passed.');
