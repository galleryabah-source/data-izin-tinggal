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
  const creationAt = helper.indexOf('backup=SpreadsheetApp.create(filename);');
  const guardAt = helper.indexOf('try{', helper.indexOf('let backup=null'));
  const idAt = helper.indexOf('backupId=backup.getId();', guardAt);
  const sheetsAt = helper.indexOf('dataSheet=backup.getSheets()[0];', guardAt);
  if (creationAt < 0 || guardAt < 0 || creationAt < guardAt || idAt < creationAt || sheetsAt < idAt) throw new Error(name + ': snapshot handle setup must be inside cleanup guard');
  if (!/let backup=null,backupId='',dataSheet=null,manifest=null,finalizationStarted=false;/.test(helper) || !helper.includes('try{') || !helper.includes('catch(error)')) throw new Error(name + ': pre-finalization artifact cleanup guard missing');
  if (!helper.includes('invalidateSnapshotArtifactV1_({manifest,backupId,filename,folderId:cfg.folderId,datasetKey,snapshotId,rowCount}')) throw new Error(name + ': pre-finalization failure must attempt artifact invalidation');
  if (!helper.includes("SNAPSHOT_CREATION_FAILED_RECONCILIATION_REQUIRED:'+(backupId||filename)")) throw new Error(name + ': cleanup failure must expose snapshot ID for reconciliation');
  if (!helper.includes('finalizationStarted=false;') || !helper.includes('finalizationStarted=true;') || !helper.includes('if(finalizationStarted)throw error;')) throw new Error(name + ': finalizer ownership must be tracked explicitly');
  if (helper.includes('_ROLLED_BACK|_RECONCILIATION_REQUIRED')) throw new Error(name + ': message-based finalizer ownership detection must not be used');
}
for (const [source,name] of cases) {
  const helper=body(source,name+'Locked_');
  if (!helper.includes("SNAPSHOT_CREATION_FAILED_ROLLED_BACK:'+(backupId||filename)")) throw new Error(name+': successful cleanup must expose the Drive ID or unique filename');
}
console.log('Snapshot creation serialization contract passed: all supported snapshot creators lock, reauthorize, and release in finally.');
