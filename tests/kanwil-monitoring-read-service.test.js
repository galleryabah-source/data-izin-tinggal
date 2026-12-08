const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require('node:path').join(__dirname, '../gas/KanwilMonitoringReadService.gs'), 'utf8');
const context = { module: { exports: {} }, Number, String, Object, Array, Math };
vm.runInNewContext(source + '\nmodule.exports = { kanwilMonitoringBuildProjectionV1_ };', context);
const build = context.module.exports.kanwilMonitoringBuildProjectionV1_;

const reports = [
  { report_id:'r-review', kanwil_scope_id:'JAWA_BARAT', office_id:'BEKASI', office_name_snapshot:'Bekasi', reporting_period:'2026-11', report_revision:3, status:'NEEDS_REVIEW' },
  { report_id:'r-verified', kanwil_scope_id:'JAWA_BARAT', office_id:'BOGOR', office_name_snapshot:'Bogor', reporting_period:'2026-11', report_revision:1, status:'VERIFIED' },
  { report_id:'r-approved-1', kanwil_scope_id:'JAWA_BARAT', office_id:'DEPOK', office_name_snapshot:'Depok', reporting_period:'2026-11', report_revision:1, status:'APPROVED', approved_at:'2026-12-08T10:00:00+07:00' },
  { report_id:'r-approved-2', kanwil_scope_id:'JAWA_BARAT', office_id:'DEPOK', office_name_snapshot:'Depok', reporting_period:'2026-11', report_revision:2, status:'APPROVED', approved_at:'2026-12-08T11:00:00+07:00' },
  { report_id:'r-review-outscope', kanwil_scope_id:'OTHER', office_id:'BANDUNG', reporting_period:'2026-11', report_revision:1, status:'NEEDS_REVIEW' },
  { report_id:'r-rejected', kanwil_scope_id:'JAWA_BARAT', office_id:'CIANJUR', reporting_period:'2026-11', report_revision:1, status:'REJECTED' }
];
const metrics = [
  { report_id:'r-review', metric_code:'TOTAL_INTAL', numeric_value:100, observed_state:'PRESENT' },
  { report_id:'r-verified', metric_code:'TOTAL_INTAL', numeric_value:200, observed_state:'PRESENT' },
  { report_id:'r-approved-1', metric_code:'TOTAL_INTAL', numeric_value:300, observed_state:'PRESENT' },
  { report_id:'r-approved-2', metric_code:'TOTAL_INTAL', numeric_value:350, observed_state:'PRESENT' },
  { report_id:'r-review', metric_code:'UNREADABLE', numeric_value:999, observed_state:'UNREADABLE' }
];
const result = build(reports, metrics, 'JAWA_BARAT', '2026-11');
assert.equal(result.internal_monitoring.reports.length, 2);
assert.ok(result.internal_monitoring.reports.every(x => x.provisional && x.label === 'DATA SEMENTARA — BUKAN KPI RESMI'));
assert.equal(result.internal_monitoring.reports[0].metrics.TOTAL_INTAL.value, 100);
assert.equal(result.internal_monitoring.reports[0].metrics.UNREADABLE, undefined);
assert.equal(result.official_kpi.approved_offices.length, 1);
assert.equal(result.official_kpi.approved_offices[0].status, 'APPROVED');
assert.equal(result.official_kpi.approved_offices[0].report.revision, 2);
assert.equal(result.official_kpi.approved_offices[0].report.metrics.TOTAL_INTAL.value, 350);
assert.equal(result.official_kpi.missing_or_pending_count, 9);
assert.equal(JSON.stringify(result.official_kpi).includes('r-review'), false);
assert.equal(JSON.stringify(result.official_kpi).includes('r-verified'), false);
assert.equal(JSON.stringify(result.official_kpi).includes('r-approved-1'), false);

const conflict = build([
  { ...reports[2], report_id:'a', report_revision:2 },
  { ...reports[2], report_id:'b', report_revision:2 }
], metrics, 'JAWA_BARAT', '2026-11');
assert.equal(conflict.official_kpi.approved_offices[0].status, 'BLOCKED_REVISION_CONFLICT');
console.log('Kanwil Monitoring back-office read projection: PASS');
