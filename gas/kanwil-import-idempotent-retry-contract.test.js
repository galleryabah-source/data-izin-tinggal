'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, 'KanwilPersistenceService.gs'), 'utf8');
const start = source.indexOf('function saveKanwilImportBatch(');
const end = source.indexOf('\nfunction kanwilLoosePayloadV1_', start);
assert.ok(start >= 0 && end > start, 'Kanwil import handler must exist');
const body = source.slice(start, end);
[
  'KANWIL_FILE_ARCHIVE_EVIDENCE_INCOMPLETE',
  'KANWIL_FILE_MANIFEST_COUNT_MISMATCH',
  'KANWIL_FILE_STAGING_MANIFEST_MISMATCH',
  'KANWIL_FILE_ROW_EVIDENCE_MISMATCH',
  'archived.isTrashed()',
  'DriveApp.getFileById(String(previous[fh.drive_file_id]))',
  'kanwilSha256BytesV1_(archivedBytes)!==sha',
  'archiveVerified:true',
  'stagingRowsVerified:persistedRows.length'
].forEach(fragment => assert.ok(body.includes(fragment), 'missing retry integrity guard: ' + fragment));
assert.ok(!body.includes('return {ok:true,batchId:String(previous[fh.batch_id]),fileId:String(previous[fh.file_id]),idempotent:true};'), 'unverified prior-file success must not remain');
console.log('Kanwil import idempotent retry archive and manifest contract: PASS');
