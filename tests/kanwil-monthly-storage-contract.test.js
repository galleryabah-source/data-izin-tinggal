const assert = require('node:assert/strict');
const storage = require('../kanwil-monitoring/domain/storage-contract-v1');

const separated = storage.validateKanwilMonitoringStoreIdentityV1({
  monitoringSpreadsheetId: 'monitoring-sheet-id',
  canonicalSpreadsheetId: 'canonical-sheet-id',
  kanwilEntryStagingSpreadsheetId: 'kanwil-entry-staging-id'
});
assert.equal(separated.ok, true);
assert.equal(separated.store.propertyKey, 'KANWIL_MONITORING_SPREADSHEET_ID');

const sameCanonical = storage.validateKanwilMonitoringStoreIdentityV1({
  monitoringSpreadsheetId: 'same',
  canonicalSpreadsheetId: 'same',
  kanwilEntryStagingSpreadsheetId: 'entry'
});
assert.ok(sameCanonical.errors.includes('MONITORING_STORE_MUST_NOT_EQUAL_CANONICAL_STORE'));

const sameEntry = storage.validateKanwilMonitoringStoreIdentityV1({
  monitoringSpreadsheetId: 'monitoring',
  canonicalSpreadsheetId: 'canonical',
  kanwilEntryStagingSpreadsheetId: 'monitoring'
});
assert.ok(sameEntry.errors.includes('MONITORING_STORE_MUST_NOT_EQUAL_KANWIL_ENTRY_STAGING_STORE'));

const missing = storage.validateKanwilMonitoringStoreIdentityV1({});
assert.equal(missing.ok, false);
assert.equal(missing.store, null);

const validSnapshot = {};
for (const [name, headers] of Object.entries(storage.KANWIL_MONITORING_STORE_SCHEMAS_V1)) {
  validSnapshot[name] = { headers: [...headers], frozenRows: 1 };
}
assert.equal(storage.validateKanwilMonitoringStoreSchemaV1(validSnapshot).ok, true);

const brokenSnapshot = { ...validSnapshot, KANWIL_MON_REPORTS: {
  headers: [...storage.KANWIL_MONITORING_STORE_SCHEMAS_V1.KANWIL_MON_REPORTS].reverse(),
  frozenRows: 0
}};
const broken = storage.validateKanwilMonitoringStoreSchemaV1(brokenSnapshot);
assert.equal(broken.ok, false);
assert.ok(broken.errors.includes('STORE_SCHEMA_MISMATCH:KANWIL_MON_REPORTS'));
assert.ok(broken.errors.includes('STORE_HEADER_NOT_FROZEN:KANWIL_MON_REPORTS'));

console.log('Kanwil monitoring dedicated storage contract: PASS');
