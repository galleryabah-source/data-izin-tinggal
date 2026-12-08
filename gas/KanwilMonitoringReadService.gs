/**
 * Read-only Monitoring Kanwil back-office RPC.
 * Deny-by-default: requires a dedicated permission, explicit Kanwil scope,
 * a separate configured spreadsheet, and exact schema/readiness checks.
 * This file does not expose a public TV endpoint and performs no writes.
 */
const KANWIL_MONITORING_READ_SCHEMAS_V1 = Object.freeze({
  KANWIL_MON_REPORTS: ['report_id','kanwil_scope_id','office_id','office_name_snapshot','reporting_period','period_start','period_end','source_document_id','import_batch_id','contract_version','extractor_version','report_revision','status','created_by','created_at','verified_by','verified_at','approved_by','approved_at'],
  KANWIL_MON_METRIC_VALUES: ['report_id','metric_code','numeric_value','text_value','displayed_value','calculated_value','observed_state','source_section','source_bbox_json','extraction_confidence','review_status']
});
function kanwilMonitoringPeriodValidV1_(period) {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(String(period || ''));
}
function kanwilMonitoringRowsV1_(sheet) {
  const values = sheet.getDataRange().getValues();
  if (!values.length) return [];
  const headers = values[0].map(String);
  return values.slice(1).filter(row => row.some(value => value !== '' && value !== null))
    .map(row => Object.fromEntries(headers.map((header, index) => [header, row[index]])));
}
function kanwilMonitoringBuildProjectionV1_(reports, metricRows, scopeId, period) {
  const scoped = (Array.isArray(reports) ? reports : []).filter(report =>
    String(report.kanwil_scope_id || '').trim() === scopeId &&
    String(report.reporting_period || '') === period &&
    !['REJECTED', 'SUPERSEDED'].includes(String(report.status || ''))
  );
  const metricsByReport = {};
  (Array.isArray(metricRows) ? metricRows : []).forEach(row => {
    const id = String(row.report_id || '');
    if (!id) return;
    if (!metricsByReport[id]) metricsByReport[id] = {};
    const code = String(row.metric_code || '');
    if (!code || !['PRESENT', 'ZERO_EXPLICIT'].includes(String(row.observed_state || ''))) return;
    const value = row.numeric_value;
    if (value === '' || value === null || value === undefined || !Number.isFinite(Number(value))) return;
    metricsByReport[id][code] = { value: Number(value), observed_state: String(row.observed_state) };
  });
  const internalStates = ['RECEIVED', 'EXTRACTED', 'NEEDS_REVIEW', 'VERIFIED'];
  const internal = scoped.filter(report => internalStates.includes(String(report.status || '')))
    .map(report => ({
      report_id: String(report.report_id),
      office_id: String(report.office_id),
      office_name: String(report.office_name_snapshot || ''),
      reporting_period: period,
      revision: Number(report.report_revision || 0),
      status: String(report.status),
      label: 'DATA SEMENTARA — BUKAN KPI RESMI',
      provisional: true,
      metrics: metricsByReport[String(report.report_id)] || {}
    }));
  const approved = scoped.filter(report => report.status === 'APPROVED');
  const approvedByOffice = {};
  approved.forEach(report => {
    const officeId = String(report.office_id || '');
    if (!officeId) return;
    if (!approvedByOffice[officeId]) approvedByOffice[officeId] = [];
    approvedByOffice[officeId].push(report);
  });
  const official = [];
  Object.keys(approvedByOffice).sort().forEach(officeId => {
    const versions = approvedByOffice[officeId].sort((a,b) => Number(b.report_revision || 0) - Number(a.report_revision || 0));
    const highestRevision = Number(versions[0].report_revision || 0);
    const highest = versions.filter(x => Number(x.report_revision || 0) === highestRevision);
    if (highest.length !== 1) {
      official.push({ office_id: officeId, status: 'BLOCKED_REVISION_CONFLICT', report: null });
      return;
    }
    const report = highest[0];
    official.push({
      office_id: officeId,
      status: 'APPROVED',
      report: {
        report_id: String(report.report_id),
        office_name: String(report.office_name_snapshot || ''),
        reporting_period: period,
        revision: highestRevision,
        approved_at: String(report.approved_at || ''),
        metrics: metricsByReport[String(report.report_id)] || {}
      }
    });
  });
  return {
    ok: true,
    reporting_period: period,
    kanwil_scope_id: scopeId,
    internal_monitoring: { visibility: 'BACKOFFICE_ONLY', provisional: true, reports: internal },
    official_kpi: { source_policy: 'APPROVED_ONLY', approved_offices: official, missing_or_pending_count: Math.max(0, 10 - official.filter(x => x.status === 'APPROVED').length) }
  };
}
function getKanwilMonitoringDashboardV1(period) {
  requirePermission_('kanwil.monitoring.read');
  const reportingPeriod = String(period || '').trim();
  if (!kanwilMonitoringPeriodValidV1_(reportingPeriod)) throw new Error('KANWIL_MONITORING_PERIOD_INVALID');
  const props = PropertiesService.getScriptProperties();
  const monitoringId = String(props.getProperty('KANWIL_MONITORING_SPREADSHEET_ID') || '').trim();
  const canonicalId = String(props.getProperty('SPREADSHEET_ID') || '').trim();
  const entryId = String(props.getProperty('KANWIL_STAGING_SPREADSHEET_ID') || '').trim();
  const scopeId = String(props.getProperty('KANWIL_MONITORING_SCOPE_ID') || '').trim();
  if (!monitoringId || !canonicalId || !entryId || !scopeId) throw new Error('KANWIL_MONITORING_CONFIGURATION_INCOMPLETE');
  if (monitoringId === canonicalId || monitoringId === entryId || canonicalId === entryId)
    throw new Error('KANWIL_MONITORING_STORAGE_IDENTITY_COLLISION');
  const ss = SpreadsheetApp.openById(monitoringId);
  if (!ss || String(ss.getId()) !== monitoringId) throw new Error('KANWIL_MONITORING_STORAGE_IDENTITY_MISMATCH');
  Object.keys(KANWIL_MONITORING_READ_SCHEMAS_V1).forEach(name => {
    const sheet = ss.getSheetByName(name);
    const expected = KANWIL_MONITORING_READ_SCHEMAS_V1[name];
    if (!sheet || sheet.getLastRow() < 1 || sheet.getLastColumn() !== expected.length ||
        sheet.getFrozenRows() !== 1 ||
        sheet.getRange(1,1,1,expected.length).getValues()[0].map(String).join('|') !== expected.join('|'))
      throw new Error('KANWIL_MONITORING_SCHEMA_NOT_READY:' + name);
  });
  const reports = kanwilMonitoringRowsV1_(ss.getSheetByName('KANWIL_MON_REPORTS'));
  const metricRows = kanwilMonitoringRowsV1_(ss.getSheetByName('KANWIL_MON_METRIC_VALUES'));
  return kanwilMonitoringBuildProjectionV1_(reports, metricRows, scopeId, reportingPeriod);
}
