'use strict';
const fs = require('fs');
const source = fs.readFileSync('gas/BackupService.gs', 'utf8');
const start = source.indexOf('function setBackupFolder(');
const end = source.indexOf('\nfunction ', start + 10);
if (start < 0) throw new Error('Missing setBackupFolder');
const body = source.slice(start, end < 0 ? source.length : end);
const checks = [
  ["initial permission check", "requirePermission_('admin.config')"],
  ["shared lock", "LockService.getScriptLock()"],
  ["lock wait", "waitLock(30000)"],
  ["post-lock permission check", "Reauthorize after waiting"],
  ["folder validation inside lock", "DriveApp.getFolderById(id)"],
  ["configuration write", "setProperty('BACKUP_FOLDER_ID',id)"],
  ["finally release", "finally{"],
  ["release lock", "lock.releaseLock()"]
];
for (const [label, token] of checks) {
  if (!body.includes(token)) throw new Error('Missing ' + label);
}
if (body.indexOf("requirePermission_('admin.config')", body.indexOf('waitLock(30000)')) < 0) {
  throw new Error('admin.config must be rechecked after lock acquisition');
}
if (body.indexOf('DriveApp.getFolderById(id)') < body.indexOf('waitLock(30000)')) {
  throw new Error('Drive folder lookup must occur inside the serialized section');
}
console.log('Backup folder configuration lock contract passed: post-lock authorization, serialized validation/write, and finally release.');
