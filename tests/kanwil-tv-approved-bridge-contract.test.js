const assert = require('node:assert/strict');
const bridge = require('../kanwil-monitoring/integration/intal-tv-approved-readonly-v1');

const approved = {
  report_id: 'kanwil-report-bekasi-2026-11-r2',
  office_id: 'OFFICE_BEKASI',
  office_name_snapshot: 'Kantor Imigrasi Bekasi',
  reporting_period: '2026-11',
  revision: 2,
  status: 'APPROVED',
  approved_at: '2026-12-08T10:00:00+07:00',
  source_document_id: 'restricted-file-001',
  source_sha256: 'a'.repeat(64),
  extractor_version: 'manual-review-v1',
  contract_version: 'KANWIL_MONTHLY_SCREENSHOT_MONITORING_V1',
  metrics: {
    TOTAL_INTAL: { value: 8464, observedState: 'PRESENT' },
    TOTAL_PENERBITAN: { value: 5991, observedState: 'PRESENT' },
    TOTAL_PERPANJANGAN: { value: 1074, observedState: 'PRESENT' },
    TOTAL_ALIH_STATUS: { value: 209, observedState: 'PRESENT' },
    TOTAL_LAIN_LAIN: { value: 1190, observedState: 'PRESENT' },
    PNBP_CURRENT: { value: 3958000000, observedState: 'PRESENT' },
    INTERNAL_REVIEW_NOTE: { value: 1, observedState: 'PRESENT' },
    TOTAL_GEO_UNMATCHED: { value: 5, observedState: 'PRESENT' },
    UNREADABLE_METRIC: { value: 99, observedState: 'UNREADABLE' }
  }
};
const payload = bridge.buildKanwilTvOfficePayloadV1(approved, {
  officeId: 'OFFICE_BEKASI',
  reportingPeriod: '2026-11'
});
assert.equal(payload.ok, true);
assert.equal(payload.report.status, 'APPROVED');
assert.equal(payload.access_mode, 'READ_ONLY');
assert.equal(payload.metrics.TOTAL_INTAL.value, 8464);
assert.equal(payload.metrics.INTERNAL_REVIEW_NOTE, undefined);
assert.equal(payload.metrics.TOTAL_GEO_UNMATCHED, undefined);
assert.equal(payload.metrics.UNREADABLE_METRIC, undefined);
assert.equal(bridge.buildKanwilTvOfficePayloadV1(approved, { officeId: 'OFFICE_BOGOR' }).reason, 'KANWIL_TV_OFFICE_SCOPE_MISMATCH');

assert.equal(bridge.buildKanwilTvOfficePayloadV1({ ...approved, status: 'NEEDS_REVIEW' }).ok, false);
assert.equal(bridge.buildKanwilTvOfficePayloadV1({ ...approved, source_sha256: null }).ok, false);
assert.equal(bridge.buildKanwilTvOfficePayloadV1({ ...approved, approved_at: null }).ok, false);

const selected = bridge.selectKanwilTvApprovedOfficeReportV1([
  { ...approved, revision: 1 },
  { ...approved, revision: 2 },
  { ...approved, status: 'NEEDS_REVIEW', revision: 3 }
], 'OFFICE_BEKASI', '2026-11');
assert.equal(selected.ok, true);
assert.equal(selected.found, true);
assert.equal(selected.report.revision, 2);

assert.equal(bridge.selectKanwilTvApprovedOfficeReportV1([], 'OFFICE_BEKASI', '2026-11').found, false);
const conflict = bridge.selectKanwilTvApprovedOfficeReportV1([
  approved, { ...approved, report_id: 'duplicate-approved-revision' }
], 'OFFICE_BEKASI', '2026-11');
assert.equal(conflict.ok, false);
assert.equal(conflict.reason, 'APPROVED_REVISION_CONFLICT');


const hybrid = bridge.buildKanwilHybridProjectionV1([
  { ...approved, status: 'NEEDS_REVIEW', revision: 3, report_id: 'review-r3' },
  { ...approved, status: 'VERIFIED', revision: 4, report_id: 'verified-r4' },
  { ...approved, status: 'APPROVED', revision: 2 }
], 'OFFICE_BEKASI', '2026-11');
assert.equal(hybrid.ok, true);
assert.equal(hybrid.internal_monitoring.visibility, 'BACKOFFICE_ONLY');
assert.equal(hybrid.internal_monitoring.reports.length, 2);
assert.ok(hybrid.internal_monitoring.reports.every(row => row.provisional === true));
assert.ok(hybrid.internal_monitoring.reports.every(row => row.label.includes('BUKAN KPI RESMI')));
assert.equal(hybrid.intal_tv_official.report.status, 'APPROVED');
assert.equal(hybrid.intal_tv_official.report.revision, 2);
assert.equal(JSON.stringify(hybrid.intal_tv_official).includes('review-r3'), false);
assert.equal(JSON.stringify(hybrid.intal_tv_official).includes('verified-r4'), false);

const hybridNoApproval = bridge.buildKanwilHybridProjectionV1([
  { ...approved, status: 'NEEDS_REVIEW', revision: 3 }
], 'OFFICE_BEKASI', '2026-11');
assert.equal(hybridNoApproval.internal_monitoring.reports.length, 1);
assert.equal(hybridNoApproval.intal_tv_official.found, false);

console.log('Kanwil hybrid boundary and approved-only INTAL TV bridge contract: PASS');
