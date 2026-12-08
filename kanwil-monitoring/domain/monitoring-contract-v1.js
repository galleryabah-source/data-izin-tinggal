/**
 * Standalone Kanwil Jawa Barat monthly screenshot monitoring domain contract.
 * Pure JavaScript only: no Apps Script globals, storage, RPC, OCR, or INTAL TV.
 * This module is deliberately outside /gas so the existing INTAL web app
 * deployment cannot bundle or deploy this application.
 */
const KANWIL_MONTHLY_CONTRACT_VERSION_V1 = 'KANWIL_MONTHLY_SCREENSHOT_MONITORING_V1';
const KANWIL_MONTHLY_REPORT_STATES_V1 = Object.freeze([
  'RECEIVED', 'EXTRACTED', 'NEEDS_REVIEW', 'VERIFIED', 'APPROVED', 'REJECTED', 'SUPERSEDED'
]);
const KANWIL_MONTHLY_OBSERVED_STATES_V1 = Object.freeze([
  'PRESENT', 'ZERO_EXPLICIT', 'NOT_SHOWN', 'UNREADABLE'
]);
const KANWIL_MONTHLY_TRANSITIONS_V1 = Object.freeze({
  RECEIVED: ['EXTRACTED', 'REJECTED'],
  EXTRACTED: ['NEEDS_REVIEW', 'REJECTED'],
  NEEDS_REVIEW: ['EXTRACTED', 'VERIFIED', 'REJECTED'],
  VERIFIED: ['APPROVED', 'NEEDS_REVIEW', 'REJECTED'],
  APPROVED: ['SUPERSEDED'],
  REJECTED: [],
  SUPERSEDED: []
});
const KANWIL_MONTHLY_REQUIRED_METRICS_V1 = Object.freeze([
  'TOTAL_INTAL', 'TOTAL_PENERBITAN', 'TOTAL_PERPANJANGAN',
  'TOTAL_ALIH_STATUS', 'TOTAL_LAIN_LAIN', 'PNBP_CURRENT'
]);
const KANWIL_MONTHLY_METRIC_REGISTRY_V1 = Object.freeze([
  { code: 'TOTAL_INTAL', label: 'Total INTAL', group: 'SUMMARY', unit: 'COUNT', valueType: 'INTEGER', required: true, additive: true },
  { code: 'TOTAL_PENERBITAN', label: 'Penerbitan', group: 'SERVICE_GROUP', unit: 'COUNT', valueType: 'INTEGER', required: true, additive: true },
  { code: 'TOTAL_PERPANJANGAN', label: 'Perpanjangan', group: 'SERVICE_GROUP', unit: 'COUNT', valueType: 'INTEGER', required: true, additive: true },
  { code: 'TOTAL_ALIH_STATUS', label: 'Alih Status', group: 'SERVICE_GROUP', unit: 'COUNT', valueType: 'INTEGER', required: true, additive: true },
  { code: 'TOTAL_LAIN_LAIN', label: 'Lain-lain', group: 'SERVICE_GROUP', unit: 'COUNT', valueType: 'INTEGER', required: true, additive: true },
  { code: 'PNBP_CURRENT', label: 'PNBP Periode Berjalan', group: 'PNBP', unit: 'IDR', valueType: 'INTEGER', required: true, additive: true },
  { code: 'TOTAL_INTAL_PREVIOUS', label: 'Total INTAL Periode Pembanding', group: 'COMPARISON', unit: 'COUNT', valueType: 'INTEGER', required: false, additive: true },
  { code: 'PNBP_PREVIOUS', label: 'PNBP Periode Pembanding', group: 'COMPARISON', unit: 'IDR', valueType: 'INTEGER', required: false, additive: true },
  { code: 'PNBP_DISPLAYED_DIFFERENCE', label: 'Selisih PNBP pada sumber', group: 'COMPARISON', unit: 'IDR', valueType: 'INTEGER', required: false, additive: false },
  { code: 'PNBP_DISPLAYED_GROWTH_PERCENT', label: 'Persentase PNBP pada sumber', group: 'COMPARISON', unit: 'PERCENT', valueType: 'DECIMAL', required: false, additive: false },
  { code: 'PNBP_CALCULATED_DIFFERENCE', label: 'Selisih PNBP hasil hitung', group: 'COMPARISON', unit: 'IDR', valueType: 'DERIVED_INTEGER', required: false, additive: false },
  { code: 'PNBP_CALCULATED_GROWTH_PERCENT', label: 'Persentase PNBP hasil hitung', group: 'COMPARISON', unit: 'PERCENT', valueType: 'DERIVED_DECIMAL', required: false, additive: false },
  { code: 'ISSUE_BVK', label: 'BVK', group: 'ISSUE_TYPE', unit: 'COUNT', valueType: 'INTEGER', required: false, additive: true },
  { code: 'ISSUE_VOA', label: 'VOA', group: 'ISSUE_TYPE', unit: 'COUNT', valueType: 'INTEGER', required: false, additive: true },
  { code: 'ISSUE_ITK', label: 'ITK', group: 'ISSUE_TYPE', unit: 'COUNT', valueType: 'INTEGER', required: false, additive: true },
  { code: 'ISSUE_ITK_PERALIHAN', label: 'ITK Peralihan', group: 'ISSUE_TYPE', unit: 'COUNT', valueType: 'INTEGER', required: false, additive: true },
  { code: 'ISSUE_ITAS', label: 'ITAS', group: 'ISSUE_TYPE', unit: 'COUNT', valueType: 'INTEGER', required: false, additive: true },
  { code: 'ISSUE_ITAP', label: 'ITAP', group: 'ISSUE_TYPE', unit: 'COUNT', valueType: 'INTEGER', required: false, additive: true },
  { code: 'ISSUE_ITKT', label: 'ITKT', group: 'ISSUE_TYPE', unit: 'COUNT', valueType: 'INTEGER', required: false, additive: true },
  { code: 'EXTENSION_ITK', label: 'Perpanjangan ITK', group: 'EXTENSION_TYPE', unit: 'COUNT', valueType: 'INTEGER', required: false, additive: true },
  { code: 'EXTENSION_ITAS', label: 'Perpanjangan ITAS', group: 'EXTENSION_TYPE', unit: 'COUNT', valueType: 'INTEGER', required: false, additive: true },
  { code: 'EXTENSION_ITAP', label: 'Perpanjangan ITAP', group: 'EXTENSION_TYPE', unit: 'COUNT', valueType: 'INTEGER', required: false, additive: true },
  { code: 'STATUS_CHANGE_ITK_KE_ITAS', label: 'ITK ke ITAS', group: 'STATUS_CHANGE', unit: 'COUNT', valueType: 'INTEGER', required: false, additive: true },
  { code: 'STATUS_CHANGE_ITAS_KE_ITAP', label: 'ITAS ke ITAP', group: 'STATUS_CHANGE', unit: 'COUNT', valueType: 'INTEGER', required: false, additive: true },
  { code: 'OTHER_EPO', label: 'EPO', group: 'OTHER_SERVICE', unit: 'COUNT', valueType: 'INTEGER', required: false, additive: true },
  { code: 'OTHER_IMK', label: 'IMK', group: 'OTHER_SERVICE', unit: 'COUNT', valueType: 'INTEGER', required: false, additive: true }
]);
function kanwilMonthlyIsPeriodV1_(value) {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(String(value || ''));
  return !!match;
}
function kanwilMonthlyMetricEntryV1_(entry) {
  if (entry && typeof entry === 'object' && !Array.isArray(entry)) return { ...entry };
  return { value: entry, observedState: entry === 0 ? 'ZERO_EXPLICIT' : 'PRESENT' };
}
function kanwilMonthlyNumberV1_(entry) {
  const value = kanwilMonthlyMetricEntryV1_(entry).value;
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}
function calculateKanwilMonthlyPnbpComparisonV1_(currentValue, previousValue) {
  if (!Number.isFinite(currentValue) || currentValue < 0 ||
      !Number.isFinite(previousValue) || previousValue < 0) {
    return { ok: false, reason: 'PNBP_COMPARISON_VALUE_INVALID' };
  }
  const difference = currentValue - previousValue;
  if (previousValue === 0) {
    return { ok: true, difference, growthPercent: null, calculationState: 'BASELINE_ZERO' };
  }
  return {
    ok: true,
    difference,
    growthPercent: Math.round((difference / previousValue) * 10000) / 100,
    calculationState: 'CALCULATED'
  };
}
function buildKanwilMonthlyReportCandidateV1(input) {
  const x = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const metrics = {};
  const sourceMetrics = x.metrics && typeof x.metrics === 'object' && !Array.isArray(x.metrics) ? x.metrics : {};
  Object.keys(sourceMetrics).forEach(code => { metrics[code] = kanwilMonthlyMetricEntryV1_(sourceMetrics[code]); });
  const currentPnbp = kanwilMonthlyNumberV1_(metrics.PNBP_CURRENT);
  const previousPnbp = kanwilMonthlyNumberV1_(metrics.PNBP_PREVIOUS);
  if (currentPnbp !== null && previousPnbp !== null) {
    const comparison = calculateKanwilMonthlyPnbpComparisonV1_(currentPnbp, previousPnbp);
    if (comparison.ok) {
      metrics.PNBP_CALCULATED_DIFFERENCE = {
        value: comparison.difference, observedState: 'PRESENT',
        calculationState: comparison.calculationState, derived: true
      };
      metrics.PNBP_CALCULATED_GROWTH_PERCENT = {
        value: comparison.growthPercent, observedState: comparison.growthPercent === null ? 'NOT_SHOWN' : 'PRESENT',
        calculationState: comparison.calculationState, derived: true
      };
    }
  }
  return {
    contractVersion: KANWIL_MONTHLY_CONTRACT_VERSION_V1,
    reportId: String(x.reportId || ''),
    kanwilScopeId: String(x.kanwilScopeId || ''),
    officeId: String(x.officeId || ''),
    officeNameSnapshot: String(x.officeNameSnapshot || ''),
    sourceOfficeLabel: String(x.sourceOfficeLabel || ''),
    reportingPeriod: String(x.reportingPeriod || ''),
    sourceDocumentId: x.sourceDocumentId || null,
    sourceSha256: x.sourceSha256 || null,
    extractorVersion: String(x.extractorVersion || ''),
    revision: Number.isInteger(x.revision) && x.revision > 0 ? x.revision : 1,
    status: 'EXTRACTED',
    metrics,
    geographicRows: Array.isArray(x.geographicRows) ? x.geographicRows.map(row => ({ ...row })) : [],
    createdBy: String(x.createdBy || ''),
    createdAt: x.createdAt || null
  };
}
function validateKanwilMonthlyReportV1(report, options) {
  const x = report && typeof report === 'object' ? report : {};
  const opts = options && typeof options === 'object' ? options : {};
  const errors = [];
  const warnings = [];
  if (x.contractVersion !== KANWIL_MONTHLY_CONTRACT_VERSION_V1) errors.push('CONTRACT_VERSION_INVALID');
  for (const key of ['reportId', 'kanwilScopeId', 'officeId', 'officeNameSnapshot', 'extractorVersion', 'createdBy']) {
    if (!String(x[key] || '').trim()) errors.push('REPORT_FIELD_REQUIRED:' + key);
  }
  if (!kanwilMonthlyIsPeriodV1_(x.reportingPeriod)) errors.push('REPORTING_PERIOD_INVALID');
  if (!Number.isInteger(x.revision) || x.revision < 1) errors.push('REPORT_REVISION_INVALID');
  if (opts.approvedOfficeIds && !opts.approvedOfficeIds.includes(String(x.officeId || ''))) errors.push('OFFICE_ID_NOT_IN_APPROVED_REFERENCE');
  if (opts.requireSourceEvidence) {
    if (!String(x.sourceDocumentId || '').trim()) errors.push('SOURCE_DOCUMENT_ID_REQUIRED');
    if (!/^[a-f0-9]{64}$/i.test(String(x.sourceSha256 || ''))) errors.push('SOURCE_SHA256_REQUIRED_OR_INVALID');
  }
  const metrics = x.metrics && typeof x.metrics === 'object' ? x.metrics : {};
  for (const code of KANWIL_MONTHLY_REQUIRED_METRICS_V1) {
    const entry = metrics[code];
    if (!entry || !KANWIL_MONTHLY_OBSERVED_STATES_V1.includes(entry.observedState)) {
      errors.push('REQUIRED_METRIC_STATE_INVALID:' + code);
      continue;
    }
    if (!['PRESENT', 'ZERO_EXPLICIT'].includes(entry.observedState)) {
      errors.push('REQUIRED_METRIC_MISSING:' + code);
      continue;
    }
    const value = kanwilMonthlyNumberV1_(entry);
    if (value === null || value < 0 || !Number.isInteger(value)) errors.push('REQUIRED_METRIC_VALUE_INVALID:' + code);
  }
  const pnbp = metrics.PNBP_CURRENT ? kanwilMonthlyNumberV1_(metrics.PNBP_CURRENT) : null;
  if (pnbp !== null && (!Number.isInteger(pnbp) || pnbp < 0)) errors.push('PNBP_CURRENT_INVALID');
  ['PNBP_PREVIOUS', 'PNBP_DISPLAYED_DIFFERENCE'].forEach(code => {
    if (metrics[code]) {
      const value = kanwilMonthlyNumberV1_(metrics[code]);
      if (value === null || !Number.isInteger(value)) errors.push('METRIC_VALUE_INVALID:' + code);
    }
  });
  if (metrics.PNBP_DISPLAYED_GROWTH_PERCENT) {
    const value = kanwilMonthlyNumberV1_(metrics.PNBP_DISPLAYED_GROWTH_PERCENT);
    if (value === null) errors.push('METRIC_VALUE_INVALID:PNBP_DISPLAYED_GROWTH_PERCENT');
  }
  const summaryCodes = ['TOTAL_PENERBITAN', 'TOTAL_PERPANJANGAN', 'TOTAL_ALIH_STATUS', 'TOTAL_LAIN_LAIN'];
  if (summaryCodes.every(code => metrics[code] && kanwilMonthlyNumberV1_(metrics[code]) !== null) &&
      metrics.TOTAL_INTAL && kanwilMonthlyNumberV1_(metrics.TOTAL_INTAL) !== null) {
    const groupTotal = summaryCodes.reduce((sum, code) => sum + kanwilMonthlyNumberV1_(metrics[code]), 0);
    if (groupTotal !== kanwilMonthlyNumberV1_(metrics.TOTAL_INTAL)) {
      warnings.push({ code: 'TOTAL_INTAL_RECONCILIATION_MISMATCH', expected: kanwilMonthlyNumberV1_(metrics.TOTAL_INTAL), observed: groupTotal });
    }
  }
  if (metrics.PNBP_CURRENT && metrics.PNBP_PREVIOUS) {
    const calculated = calculateKanwilMonthlyPnbpComparisonV1_(kanwilMonthlyNumberV1_(metrics.PNBP_CURRENT), kanwilMonthlyNumberV1_(metrics.PNBP_PREVIOUS));
    if (calculated.ok && metrics.PNBP_DISPLAYED_DIFFERENCE &&
        kanwilMonthlyNumberV1_(metrics.PNBP_DISPLAYED_DIFFERENCE) !== calculated.difference) {
      warnings.push({ code: 'PNBP_DISPLAYED_DIFFERENCE_MISMATCH', displayed: kanwilMonthlyNumberV1_(metrics.PNBP_DISPLAYED_DIFFERENCE), calculated: calculated.difference });
    }
    if (calculated.ok && calculated.calculationState === 'BASELINE_ZERO' && metrics.PNBP_DISPLAYED_GROWTH_PERCENT) {
      warnings.push({ code: 'PNBP_BASELINE_ZERO_DISPLAYED_PERCENT_REQUIRES_REVIEW', displayed: kanwilMonthlyNumberV1_(metrics.PNBP_DISPLAYED_GROWTH_PERCENT), calculated: null });
    } else if (calculated.ok && calculated.growthPercent !== null && metrics.PNBP_DISPLAYED_GROWTH_PERCENT &&
        Math.abs(kanwilMonthlyNumberV1_(metrics.PNBP_DISPLAYED_GROWTH_PERCENT) - calculated.growthPercent) > 0.01) {
      warnings.push({ code: 'PNBP_DISPLAYED_GROWTH_MISMATCH', displayed: kanwilMonthlyNumberV1_(metrics.PNBP_DISPLAYED_GROWTH_PERCENT), calculated: calculated.growthPercent });
    }
  }
  if (Array.isArray(x.geographicRows)) {
    x.geographicRows.forEach((row, index) => {
      if (!row || !String(row.rawAreaLabel || '').trim()) errors.push('GEOGRAPHIC_LABEL_REQUIRED:' + index);
      if (row && row.rowType === 'RESIDUAL' && row.officialAreaCode) errors.push('RESIDUAL_ROW_CANNOT_HAVE_OFFICIAL_AREA_CODE:' + index);
      if (row && row.numericValue !== null && row.numericValue !== undefined &&
          (!Number.isInteger(row.numericValue) || row.numericValue < 0)) errors.push('GEOGRAPHIC_VALUE_INVALID:' + index);
    });
  }
  return { ok: errors.length === 0, errors, warnings, canVerify: errors.length === 0 && !!opts.requireSourceEvidence };
}
function transitionKanwilMonthlyReportV1(currentState, nextState, reason) {
  if (!KANWIL_MONTHLY_REPORT_STATES_V1.includes(currentState) || !KANWIL_MONTHLY_REPORT_STATES_V1.includes(nextState)) {
    return { ok: false, reason: 'REPORT_STATE_UNKNOWN' };
  }
  if (!(KANWIL_MONTHLY_TRANSITIONS_V1[currentState] || []).includes(nextState)) {
    return { ok: false, reason: 'REPORT_TRANSITION_NOT_ALLOWED' };
  }
  if (['REJECTED', 'NEEDS_REVIEW'].includes(nextState) && !String(reason || '').trim()) {
    return { ok: false, reason: 'REPORT_DECISION_REASON_REQUIRED' };
  }
  return { ok: true, from: currentState, to: nextState, reason: String(reason || '').trim() || null };
}
function kanwilMonthlyApprovedOnlyV1(reports, period) {
  return (Array.isArray(reports) ? reports : []).filter(report =>
    report && report.status === 'APPROVED' && report.reportingPeriod === String(period || '')
  );
}
if (typeof module !== 'undefined' && module.exports) module.exports = {
  KANWIL_MONTHLY_CONTRACT_VERSION_V1,
  KANWIL_MONTHLY_REPORT_STATES_V1,
  KANWIL_MONTHLY_OBSERVED_STATES_V1,
  KANWIL_MONTHLY_TRANSITIONS_V1,
  KANWIL_MONTHLY_REQUIRED_METRICS_V1,
  KANWIL_MONTHLY_METRIC_REGISTRY_V1,
  calculateKanwilMonthlyPnbpComparisonV1_,
  buildKanwilMonthlyReportCandidateV1,
  validateKanwilMonthlyReportV1,
  transitionKanwilMonthlyReportV1,
  kanwilMonthlyApprovedOnlyV1
};
