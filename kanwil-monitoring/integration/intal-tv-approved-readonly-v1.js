/**
 * Read-only bridge contract from approved Kanwil monthly reports to INTAL TV.
 * This module defines payload and filtering only. It does not call TV RPCs,
 * write TV stores, mutate canonical datasets, or change TV presentation/runtime.
 */
const KANWIL_TV_BRIDGE_CONTRACT_V1 = Object.freeze({
  version: 'KANWIL_TV_READONLY_BRIDGE_V1',
  sourceDomain: 'KANWIL_MONTHLY_SCREENSHOT_MONITORING',
  targetDomain: 'INTAL_TV_OFFICE_VIEW',
  accessMode: 'READ_ONLY',
  eligibleStatus: 'APPROVED',
  grain: ['office_id', 'reporting_period'],
  requiredIdentity: ['report_id', 'office_id', 'reporting_period', 'revision', 'approved_at'],
  sourceEvidenceRequired: true
});
function kanwilTvBridgePeriodValidV1_(period) {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(String(period || ''));
}
function kanwilTvBridgeEligibleReportV1_(report) {
  const x = report && typeof report === 'object' ? report : {};
  return x.status === 'APPROVED' &&
    !!String(x.report_id || '').trim() &&
    !!String(x.office_id || '').trim() &&
    kanwilTvBridgePeriodValidV1_(x.reporting_period) &&
    Number.isInteger(x.revision) && x.revision > 0 &&
    !!String(x.approved_at || '').trim() &&
    !!String(x.source_document_id || '').trim() &&
    /^[a-f0-9]{64}$/i.test(String(x.source_sha256 || ''));
}
function buildKanwilTvOfficePayloadV1(report, context) {
  const x = report && typeof report === 'object' ? report : {};
  const ctx = context && typeof context === 'object' ? context : {};
  if (!kanwilTvBridgeEligibleReportV1_(x)) {
    return { ok: false, reason: 'KANWIL_REPORT_NOT_ELIGIBLE_FOR_TV' };
  }
  if (ctx.officeId && String(ctx.officeId) !== String(x.office_id)) {
    return { ok: false, reason: 'KANWIL_TV_OFFICE_SCOPE_MISMATCH' };
  }
  if (ctx.reportingPeriod && String(ctx.reportingPeriod) !== String(x.reporting_period)) {
    return { ok: false, reason: 'KANWIL_TV_PERIOD_SCOPE_MISMATCH' };
  }
  const metrics = x.metrics && typeof x.metrics === 'object' ? x.metrics : {};
  const allowedMetricCodes = [
    'TOTAL_INTAL', 'TOTAL_PENERBITAN', 'TOTAL_PERPANJANGAN',
    'TOTAL_ALIH_STATUS', 'TOTAL_LAIN_LAIN', 'PNBP_CURRENT',
    'TOTAL_INTAL_PREVIOUS', 'PNBP_PREVIOUS',
    'PNBP_CALCULATED_DIFFERENCE', 'PNBP_CALCULATED_GROWTH_PERCENT'
  ];
  const safeMetrics = {};
  allowedMetricCodes.forEach(code => {
    const entry = metrics[code];
    if (!entry || !['PRESENT', 'ZERO_EXPLICIT'].includes(entry.observedState)) return;
    if (typeof entry.value !== 'number' || !Number.isFinite(entry.value)) return;
    safeMetrics[code] = { value: entry.value, observed_state: entry.observedState };
  });
  return {
    ok: true,
    contract_version: KANWIL_TV_BRIDGE_CONTRACT_V1.version,
    source_domain: KANWIL_TV_BRIDGE_CONTRACT_V1.sourceDomain,
    access_mode: 'READ_ONLY',
    report: {
      report_id: String(x.report_id),
      office_id: String(x.office_id),
      office_name: String(x.office_name_snapshot || ''),
      reporting_period: String(x.reporting_period),
      revision: x.revision,
      status: 'APPROVED',
      approved_at: String(x.approved_at),
      source_document_id: String(x.source_document_id),
      source_sha256: String(x.source_sha256).toLowerCase()
    },
    metrics: safeMetrics,
    provenance: {
      source_type: 'MONTHLY_SCREENSHOT_REPORT',
      extractor_version: String(x.extractor_version || ''),
      contract_version: String(x.contract_version || ''),
      approved_only: true
    }
  };
}
function selectKanwilTvApprovedOfficeReportV1(reports, officeId, reportingPeriod) {
  const eligible = (Array.isArray(reports) ? reports : []).filter(report =>
    kanwilTvBridgeEligibleReportV1_(report) &&
    String(report.office_id) === String(officeId) &&
    String(report.reporting_period) === String(reportingPeriod)
  );
  if (!eligible.length) return { ok: true, found: false, reason: 'APPROVED_REPORT_NOT_FOUND', report: null };
  eligible.sort((a, b) => b.revision - a.revision);
  const highest = eligible[0];
  const sameRevision = eligible.filter(x => x.revision === highest.revision);
  if (sameRevision.length !== 1) return { ok: false, reason: 'APPROVED_REVISION_CONFLICT' };
  return { ok: true, found: true, report: highest };
}

/**
 * Hybrid boundary:
 * - back-office monitoring may inspect non-terminal and approved report states.
 * - official INTAL TV KPI projection contains APPROVED reports only.
 * REVIEW data is never serialized into the TV payload.
 */
function buildKanwilHybridProjectionV1(reports, officeId, reportingPeriod) {
  const scoped = (Array.isArray(reports) ? reports : []).filter(report =>
    report && String(report.office_id) === String(officeId) &&
    String(report.reporting_period) === String(reportingPeriod) &&
    !['REJECTED', 'SUPERSEDED'].includes(String(report.status || ''))
  );
  const reviewStates = ['RECEIVED', 'EXTRACTED', 'NEEDS_REVIEW', 'VERIFIED'];
  const internal = scoped.filter(report => reviewStates.includes(String(report.status || '')));
  const approved = selectKanwilTvApprovedOfficeReportV1(scoped, officeId, reportingPeriod);
  const internalRows = internal.map(report => ({
    report_id: String(report.report_id || ''),
    office_id: String(report.office_id),
    reporting_period: String(report.reporting_period),
    revision: Number(report.revision || 0),
    status: String(report.status),
    provisional: true,
    label: 'DATA SEMENTARA — BUKAN KPI RESMI'
  }));
  return {
    ok: approved.ok,
    internal_monitoring: {
      visibility: 'BACKOFFICE_ONLY',
      provisional: true,
      reports: internalRows
    },
    intal_tv_official: approved.ok && approved.found
      ? buildKanwilTvOfficePayloadV1(approved.report, { officeId, reportingPeriod })
      : { ok: approved.ok, found: false, reason: approved.reason || 'APPROVED_REPORT_NOT_FOUND' }
  };
}

if (typeof module !== 'undefined' && module.exports) module.exports = {
  KANWIL_TV_BRIDGE_CONTRACT_V1,
  kanwilTvBridgeEligibleReportV1_,
  buildKanwilTvOfficePayloadV1,
  selectKanwilTvApprovedOfficeReportV1,
  buildKanwilHybridProjectionV1
};
