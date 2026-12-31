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
const keyStart = source.indexOf('function kanwilApplicationNumberKeyV1_(value){');
const keyEnd = source.indexOf('\nfunction kanwilPayloadV1_', keyStart);
assert.ok(keyStart >= 0 && keyEnd > keyStart, 'canonical application-number key helper must exist');
const keySource = source.slice(keyStart, keyEnd);
const applicationNumberKey = new Function(keySource + '\nreturn kanwilApplicationNumberKeyV1_;')();
assert.equal(applicationNumberKey(' kw-2026 / 001 '), 'KW-2026 / 001');
assert.equal(applicationNumberKey('ＫＷ-２０２６ / ００１'), 'KW-2026 / 001', 'NFKC must normalize full-width characters');
assert.equal(applicationNumberKey('kw-2026   / 001'), 'KW-2026 / 001', 'whitespace variants must share a duplicate key');
assert.ok(source.includes('kanwilApplicationNumberKeyV1_(saved.nomor_permohonan)===kanwilApplicationNumberKeyV1_(p.nomor_permohonan)'), 'manual intake must use the canonical duplicate key');
assert.ok(body.includes('kanwilApplicationNumberKeyV1_(saved.nomor_permohonan)!==appNo'), 'file import must use the canonical duplicate key');
assert.ok(source.includes('kanwilApplicationNumberKeyV1_(saved.nomor_permohonan)===appNo'), 'revision must use the canonical duplicate key');
assert.ok((source.match(/kanwilApplicationNumberKeyV1_\(r\[rh\.application_number\]\)/g) || []).length === 2, 'review and commit must guard finalized record duplicates using the canonical key');

assert.ok(source.includes("const linkedRecords=records.slice(1).filter(r=>String(r[rh.source_staging_id]||'')===id)"), 'commit must enforce a unique staging-to-final-record link');
assert.ok(source.includes("KANWIL_STAGING_ALREADY_HAS_FINAL_RECORD") && source.includes("KANWIL_COMMITTED_RECORD_NOT_UNIQUE"), 'commit must fail closed for existing or ambiguous final-record links');
console.log('Kanwil import idempotent retry archive and manifest contract: PASS');
