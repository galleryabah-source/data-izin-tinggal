'use strict';
const fs = require('fs');
const source = fs.readFileSync('gas/PeriodClosingService.gs', 'utf8');
function body(name) {
  const start = source.indexOf('function ' + name + '(');
  if (start < 0) throw new Error('Missing function: ' + name);
  const next = source.indexOf('\nfunction ', start + 10);
  return source.slice(start, next < 0 ? source.length : next);
}
const read = body('getPeriodClosureRows_');
if (!read.includes("getDb_().getSheetByName(SHEETS.PERIOD_CLOSURES)")) {
  throw new Error('Period closure reads must access an existing sheet only.');
}
if (read.includes('ensurePeriodClosureSheet_') || read.includes('insertSheet') || read.includes('setValue') || read.includes('setValues')) {
  throw new Error('Period closure read path must not create or mutate storage.');
}
if (!read.includes('if(!sh||sh.getLastRow()<2)return []')) {
  throw new Error('Missing empty/missing-sheet read behavior.');
}
for (const name of ['closePeriod', 'reopenPeriod']) {
  const fn = body(name);
  if (!fn.includes('waitLock(30000)') || !fn.includes('finally') || !fn.includes('releaseLock()')) {
    throw new Error(name + ' must retain shared lock acquisition and finally release.');
  }
}
for (const name of ['closePeriodLocked_', 'reopenPeriodLocked_']) {
  const fn = body(name);
  if (!fn.includes("requirePermission_('admin.config')")) {
    throw new Error(name + ' must reauthorize after lock acquisition.');
  }
  if (!fn.includes('ensurePeriodClosureSheet_()')) {
    throw new Error(name + ' must provision storage only in the locked mutation path.');
  }
}
console.log('Period closure read-only contract passed: reads are side-effect free; mutations remain locked and reauthorized.');
