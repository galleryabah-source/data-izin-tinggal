'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, 'KanwilPersistenceService.gs'), 'utf8');
const start = source.indexOf('function saveKanwilImportBatch(');
const end = source.indexOf('\\nfunction kanwilLoosePayloadV1_', start);
assert.ok(start >= 0 && end > start, 'Kanwil import handler must exist');
const body = source.slice(start, end);
assert.match(body, /KANWIL_FILE_ARCHIVE_EVIDENCE_INCOMPLETE/);
assert.match(body, /KANWIL_FILE_MANIFEST_COUNT_MISMATCH/);
assert.match(body, /KANWIL_FILE_STAGING_MANIFEST_MISMATCH/);
assert.match(body, /DriveApp\\.getFileById\\(String\\(previous\\[fh\\.drive_file_id\\]\\)\\)/);
assert.match(body, /kanwilSha256BytesV1_\\(archivedBytes\\)!==sha/);
assert.match(body, /archiveVerified:true/);
assert.match(body, /stagingRowsVerified:persistedRows\\.length/);
assert.doesNotMatch(body, /return \\{ok:true,batchId:String\\(previous\\[fh\\.batch_id\\]\\),fileId:String\\(previous\\[fh\\.file_id\\]\\),idempotent:true\\}/);
console.log('Kanwil import idempotent retry archive and manifest contract: PASS');
