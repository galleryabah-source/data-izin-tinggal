const assert = require('node:assert/strict');
const contract = require('../kanwil-monitoring/domain/monitoring-contract-v1');

const validInput = {
  reportId: 'report-nov-2026-bekasi-r1',
  kanwilScopeId: 'JAWA_BARAT',
  officeId: 'office-ref-bekasi',
  officeNameSnapshot: 'Kanim Kelas I Non TPI Bekasi',
  sourceOfficeLabel: 'KANIM KELAS I NON TPI BEKASI',
  reportingPeriod: '2026-11',
  sourceDocumentId: 'drive-file-verified-001',
  sourceSha256: 'a'.repeat(64),
  extractorVersion: 'manual-review-v1',
  revision: 1,
  createdBy: 'reviewer@example.test',
  createdAt: '2026-12-08T10:00:00+07:00',
  metrics: {
    TOTAL_INTAL: { value: 8464, observedState: 'PRESENT' },
    TOTAL_PENERBITAN: { value: 5991, observedState: 'PRESENT' },
    TOTAL_PERPANJANGAN: { value: 1074, observedState: 'PRESENT' },
    TOTAL_ALIH_STATUS: { value: 209, observedState: 'PRESENT' },
    TOTAL_LAIN_LAIN: { value: 1190, observedState: 'PRESENT' },
    PNBP_CURRENT: { value: 3958000000, observedState: 'PRESENT' },
    PNBP_PREVIOUS: { value: 2934100000, observedState: 'PRESENT' },
    PNBP_DISPLAYED_DIFFERENCE: { value: 1023900000, observedState: 'PRESENT' },
    PNBP_DISPLAYED_GROWTH_PERCENT: { value: 25.87, observedState: 'PRESENT' }
  },
  geographicRows: [
    { rawAreaLabel: 'Cikarang Barat', normalizedAreaName: 'Cikarang Barat', officialAreaCode: null, displayedRank: 1, numericValue: 3729, rowType: 'RANKED' },
    { rawAreaLabel: 'LAIN-LAIN', normalizedAreaName: 'LAIN-LAIN', officialAreaCode: null, displayedRank: null, numericValue: 691, rowType: 'RESIDUAL' }
  ]
};

assert.ok(contract.KANWIL_MONTHLY_METRIC_REGISTRY_V1.some(metric => metric.code === 'ISSUE_BVK'));
assert.ok(contract.KANWIL_MONTHLY_METRIC_REGISTRY_V1.some(metric => metric.code === 'EXTENSION_ITAS'));
assert.ok(contract.KANWIL_MONTHLY_METRIC_REGISTRY_V1.some(metric => metric.code === 'STATUS_CHANGE_ITAS_KE_ITAP'));
assert.ok(contract.KANWIL_MONTHLY_METRIC_REGISTRY_V1.some(metric => metric.code === 'OTHER_IMK'));

const candidate = contract.buildKanwilMonthlyReportCandidateV1(validInput);
assert.equal(candidate.status, 'EXTRACTED');
assert.equal(candidate.contractVersion, 'KANWIL_MONTHLY_SCREENSHOT_MONITORING_V1');
assert.equal(candidate.metrics.PNBP_CALCULATED_DIFFERENCE.value, 1023900000);
assert.equal(candidate.metrics.PNBP_CALCULATED_GROWTH_PERCENT.value, 34.9);

const valid = contract.validateKanwilMonthlyReportV1(candidate, {
  requireSourceEvidence: true,
  approvedOfficeIds: ['office-ref-bekasi']
});
assert.equal(valid.ok, true, JSON.stringify(valid.errors));
assert.equal(valid.canVerify, true);
assert.ok(valid.warnings.some(w => w.code === 'PNBP_DISPLAYED_GROWTH_MISMATCH'));
assert.ok(valid.warnings.some(w => w.code === 'TOTAL_INTAL_RECONCILIATION_MISMATCH') === false);

const noEvidence = { ...candidate, sourceDocumentId: null, sourceSha256: null };
const evidenceResult = contract.validateKanwilMonthlyReportV1(noEvidence, { requireSourceEvidence: true });
assert.ok(evidenceResult.errors.includes('SOURCE_DOCUMENT_ID_REQUIRED'));
assert.ok(evidenceResult.errors.includes('SOURCE_SHA256_REQUIRED_OR_INVALID'));

const unknownOffice = contract.validateKanwilMonthlyReportV1(candidate, {
  requireSourceEvidence: true,
  approvedOfficeIds: ['office-ref-bogor']
});
assert.ok(unknownOffice.errors.includes('OFFICE_ID_NOT_IN_APPROVED_REFERENCE'));

const missingMetric = {
  ...candidate,
  metrics: {
    ...candidate.metrics,
    TOTAL_PERPANJANGAN: { value: null, observedState: 'NOT_SHOWN' }
  }
};
const missingResult = contract.validateKanwilMonthlyReportV1(missingMetric);
assert.ok(missingResult.errors.includes('REQUIRED_METRIC_MISSING:TOTAL_PERPANJANGAN'));

const mismatch = {
  ...candidate,
  metrics: {
    ...candidate.metrics,
    TOTAL_INTAL: { value: 8465, observedState: 'PRESENT' }
  }
};
const mismatchResult = contract.validateKanwilMonthlyReportV1(mismatch);
assert.equal(mismatchResult.ok, true);
assert.ok(mismatchResult.warnings.some(w => w.code === 'TOTAL_INTAL_RECONCILIATION_MISMATCH'));

const zeroBaseline = contract.calculateKanwilMonthlyPnbpComparisonV1_(169700000, 0);
assert.deepEqual(zeroBaseline, {
  ok: true,
  difference: 169700000,
  growthPercent: null,
  calculationState: 'BASELINE_ZERO'
});

assert.deepEqual(
  contract.transitionKanwilMonthlyReportV1('VERIFIED', 'APPROVED'),
  { ok: true, from: 'VERIFIED', to: 'APPROVED', reason: null }
);
assert.equal(contract.transitionKanwilMonthlyReportV1('EXTRACTED', 'APPROVED').ok, false);
assert.equal(contract.transitionKanwilMonthlyReportV1('APPROVED', 'SUPERSEDED').ok, true);
assert.equal(contract.transitionKanwilMonthlyReportV1('REJECTED', 'APPROVED').ok, false);

const reports = [
  { status: 'APPROVED', reportingPeriod: '2026-11', officeId: 'office-a' },
  { status: 'NEEDS_REVIEW', reportingPeriod: '2026-11', officeId: 'office-b' },
  { status: 'APPROVED', reportingPeriod: '2026-10', officeId: 'office-c' }
];
assert.deepEqual(contract.kanwilMonthlyApprovedOnlyV1(reports, '2026-11'), [reports[0]]);

console.log('Standalone Kanwil monthly monitoring domain contract: PASS');
