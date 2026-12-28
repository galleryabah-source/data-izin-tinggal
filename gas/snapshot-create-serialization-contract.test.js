'use strict';
const fs = require('fs');
const backup = fs.readFileSync('gas/BackupService.gs', 'utf8');
const passport = fs.readFileSync('gas/PassportGovernanceService.gs', 'utf8');
function body(source, name) {
  const start = source.indexOf('function ' + name + '(');
  if (start < 0) throw new Error('Missing ' + name);
  const end = source.indexOf('\nfunction ', start + 10);
  return source.slice(start, end < 0 ? source.length : end);
}
const cases = [
  [backup, 'createResidencePermitSnapshot'],
  [passport, 'createPassportServiceSnapshot'],
  [passport, 'createPassportServiceMonthly2025Snapshot']
];
for (const [source, name] of cases) {
  const wrapper = body(source, name);
  for (const [label, token] of [
    ['permission check', "requirePermission_('admin.config')"],
    ['shared Script Lock', 'LockService.getScriptLock()'],
    ['lock wait', 'waitLock(30000)'],
    ['post-lock reauthorization marker', 'Reauthorize after waiting'],
    ['locked implementation call', name + 'Locked_()'],
    ['finally release', 'finally{'],
    ['lock release', 'lock.releaseLock()']
  ]) {
    if (!wrapper.includes(token)) throw new Error(name + ': missing ' + label);
  }
  const secondCheck = wrapper.indexOf("requirePermission_('admin.config')", wrapper.indexOf('waitLock(30000)'));
  if (secondCheck < 0) throw new Error(name + ': missing post-lock permission check');
  const helper = body(source, name + 'Locked_');
  if (!helper.includes('finalizeSnapshotCreationV1_(')) throw new Error(name + ': finalization path missing');
}
console.log('Snapshot creation serialization contract passed: all supported snapshot creators lock, reauthorize, and release in finally.');
