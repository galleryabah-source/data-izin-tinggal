'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, 'KanwilPersistenceService.gs'), 'utf8');
const start = source.indexOf('function kanwilRollbackV1_(');
const end = source.indexOf('\nfunction kanwilAppendEventV1_', start);
assert.ok(start >= 0 && end > start, 'rollback helper must exist');
const context = {};
vm.runInNewContext(source.slice(start, end) + '\nthis.rollback = kanwilRollbackV1_;', context);

const makeSheet = (rows, failDelete = false) => ({
  rows,
  getLastRow() { return this.rows; },
  deleteRows(first, count) {
    if (failDelete) throw new Error('simulated delete failure');
    this.rows -= count;
  }
});
const sheets = { batches: makeSheet(4), files: makeSheet(3), staging: makeSheet(8) };
const result = context.rollback(sheets, { batches: 2, files: 2, staging: 5 });
assert.equal(result.ok, true);
assert.equal(sheets.batches.rows, 2);
assert.equal(sheets.files.rows, 2);
assert.equal(sheets.staging.rows, 5);

const failed = { batches: makeSheet(4, true), files: makeSheet(3), staging: makeSheet(5) };
assert.throws(() => context.rollback(failed, { batches: 2, files: 2, staging: 5 }), /KANWIL_ROLLBACK_INCOMPLETE/);
assert.equal(failed.files.rows, 2, 'rollback continues after one sheet fails');
assert.equal(failed.batches.rows, 4, 'failed sheet is reported, not silently treated as restored');

const noOpDelete = { batches: {
  rows: 4,
  getLastRow() { return this.rows; },
  deleteRows() { /* simulate a silent/no-op spreadsheet rollback */ }
} };
assert.throws(() => context.rollback(noOpDelete, { batches: 2 }), /KANWIL_ROLLBACK_INCOMPLETE/,
  'rollback must verify the resulting row count and reject a silent/no-op delete');
assert.equal(noOpDelete.batches.rows, 4, 'no-op rollback must not be reported as restored');

const importStart = source.indexOf('function saveKanwilImportBatch(');
const importEnd = source.indexOf('\nfunction kanwilLoosePayloadV1_', importStart);
const importBody = source.slice(importStart, importEnd);
assert.match(importBody, /KANWIL_IMPORT_RECOVERY_REQUIRED/);
assert.match(importBody, /KANWIL_IMPORT_WRITE_FAILED_ROLLED_BACK/);
assert.match(importBody, /driveFile\.isTrashed\(\)/);
console.log('Kanwil rollback verification and recovery reporting: PASS');
