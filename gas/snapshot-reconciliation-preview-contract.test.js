'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const source=fs.readFileSync('gas/BackupRecoveryService.gs','utf8');
const ui=fs.readFileSync('gas/index.html','utf8');
const start=source.indexOf('function getBackupSnapshotReconciliationPreviewV1(');
const end=source.indexOf('\nfunction ',start+10);
assert(start>=0,'read-only reconciliation preview exists');
const body=source.slice(start,end<0?source.length:end);
for(const token of [
  "requirePermission_('audit.read')",
  'backupConfig_()',
  'DriveApp.getFolderById(cfg.folderId)',
  "getSheetByName('SNAPSHOT_MANIFEST')",
  'DUPLICATE_MANIFEST_KEYS',
  'DATASET_IDENTITY_MISMATCH',
  'SPREADSHEET_IDENTITY_MISMATCH',
  'INCOMPLETE_MANIFEST_STATUS',
  'COMPLETE_MANIFEST_REQUIRES_LIVE_EVIDENCE',
  'SNAPSHOT_INSPECTION_FAILED',
  'restoreEnabled:false',
  'PREVIEW_ONLY_NO_DELETE_NO_REPAIR'
])assert(body.includes(token),'reconciliation preview missing '+token);
for(const forbidden of ['setTrashed(','deleteFile(','setValue(','setValues(','appendRow(','deleteRow(','insertSheet(']){
  assert(!body.includes(forbidden),'reconciliation preview must not mutate data: '+forbidden);
}
assert(body.includes('items.length>=200'),'reconciliation preview must cap returned inventory');
assert(ui.includes("getBackupSnapshotReconciliationPreviewV1"),'Recovery Center invokes protected reconciliation preview RPC');
assert(ui.includes('refreshBackupReconciliation()'),'Recovery Center exposes explicit manual scan action');
assert(ui.includes('backupReconciliationItems'),'Recovery Center renders reconciliation findings');
assert(ui.includes('x.auditCorrelation'),'Recovery Center displays audit correlation summary');
console.log('Read-only snapshot reconciliation preview contract passed.');
