/**
 * Dedicated monthly-monitoring spreadsheet contract.
 * Pure definitions/validators only; no Apps Script or Google Sheets writes.
 * This store must be distinct from canonical INTAL data and 17-column Kanwil entry staging.
 */
const KANWIL_MONITORING_STORE_VERSION_V1 = 'KANWIL_MONITORING_STORE_V1';
const KANWIL_MONITORING_STORE_PROPERTY_V1 = 'KANWIL_MONITORING_SPREADSHEET_ID';
const KANWIL_MONITORING_STORE_SCHEMAS_V1 = Object.freeze({
  KANWIL_MON_IMPORT_BATCHES: ['import_batch_id','kanwil_scope_id','reporting_period','source_channel','contract_version','extractor_version','created_by','created_at','status','office_count_expected','office_count_received','correlation_id'],
  KANWIL_MON_SOURCE_FILES: ['source_document_id','import_batch_id','office_id','reporting_period','source_filename','source_mime_type','source_byte_size','source_sha256','archive_file_id','archive_readback_sha256','verification_status','created_by','created_at'],
  KANWIL_MON_REPORTS: ['report_id','kanwil_scope_id','office_id','office_name_snapshot','reporting_period','period_start','period_end','source_document_id','import_batch_id','contract_version','extractor_version','report_revision','status','created_by','created_at','verified_by','verified_at','approved_by','approved_at'],
  KANWIL_MON_METRIC_CATALOG: ['metric_code','label','group_code','unit','value_type','definition','source_aliases_json','required_policy','active_from','active_to','additive'],
  KANWIL_MON_METRIC_VALUES: ['report_id','metric_code','numeric_value','text_value','displayed_value','calculated_value','observed_state','source_section','source_bbox_json','extraction_confidence','review_status'],
  KANWIL_MON_GEOGRAPHIC_VALUES: ['report_id','office_id','reporting_period','raw_area_label','normalized_area_name','official_area_code','displayed_rank','numeric_value','row_type','observed_state','source_bbox_json','review_status'],
  KANWIL_MON_VALIDATION_RESULTS: ['validation_id','report_id','report_revision','severity','rule_code','message','expected_value','observed_value','disposition','disposition_reason','checked_by','checked_at'],
  KANWIL_MON_REVISIONS: ['revision_id','report_id','report_revision','prior_payload_sha256','payload_sha256','payload_json','reason','actor_id','created_at','correlation_id'],
  KANWIL_MON_APPROVAL_EVENTS: ['approval_event_id','report_id','report_revision','from_status','to_status','actor_id','reason','occurred_at','correlation_id'],
  KANWIL_MON_AUDIT_EVENTS: ['audit_event_id','actor_id','action','report_id','report_revision','before_ref','after_ref','reason','correlation_id','occurred_at']
});
function validateKanwilMonitoringStoreIdentityV1(input) {
  const x = input && typeof input === 'object' ? input : {};
  const monitoring = String(x.monitoringSpreadsheetId || '').trim();
  const canonical = String(x.canonicalSpreadsheetId || '').trim();
  const entryStaging = String(x.kanwilEntryStagingSpreadsheetId || '').trim();
  const errors = [];
  if (!monitoring) errors.push('MONITORING_SPREADSHEET_ID_REQUIRED');
  if (!canonical) errors.push('CANONICAL_SPREADSHEET_ID_REQUIRED_FOR_SEPARATION_CHECK');
  if (!entryStaging) errors.push('KANWIL_ENTRY_STAGING_SPREADSHEET_ID_REQUIRED_FOR_SEPARATION_CHECK');
  if (monitoring && canonical && monitoring === canonical) errors.push('MONITORING_STORE_MUST_NOT_EQUAL_CANONICAL_STORE');
  if (monitoring && entryStaging && monitoring === entryStaging) errors.push('MONITORING_STORE_MUST_NOT_EQUAL_KANWIL_ENTRY_STAGING_STORE');
  if (canonical && entryStaging && canonical === entryStaging) errors.push('CANONICAL_AND_KANWIL_ENTRY_STAGING_STORES_MUST_REMAIN_DISTINCT');
  return { ok: errors.length === 0, errors, store: errors.length ? null : {
    propertyKey: KANWIL_MONITORING_STORE_PROPERTY_V1,
    monitoringSpreadsheetId: monitoring,
    canonicalSpreadsheetId: canonical,
    kanwilEntryStagingSpreadsheetId: entryStaging
  }};
}
function validateKanwilMonitoringStoreSchemaV1(snapshot) {
  const x = snapshot && typeof snapshot === 'object' ? snapshot : {};
  const errors = [];
  Object.entries(KANWIL_MONITORING_STORE_SCHEMAS_V1).forEach(([sheetName, expectedHeaders]) => {
    const actual = x[sheetName];
    if (!actual || !Array.isArray(actual.headers)) {
      errors.push('STORE_SHEET_MISSING:' + sheetName);
      return;
    }
    if (actual.headers.length !== expectedHeaders.length ||
        actual.headers.map(String).join('|') !== expectedHeaders.join('|')) {
      errors.push('STORE_SCHEMA_MISMATCH:' + sheetName);
    }
    if (Number(actual.frozenRows) !== 1) errors.push('STORE_HEADER_NOT_FROZEN:' + sheetName);
  });
  return { ok: errors.length === 0, errors, schemaVersion: KANWIL_MONITORING_STORE_VERSION_V1 };
}
if (typeof module !== 'undefined' && module.exports) module.exports = {
  KANWIL_MONITORING_STORE_VERSION_V1,
  KANWIL_MONITORING_STORE_PROPERTY_V1,
  KANWIL_MONITORING_STORE_SCHEMAS_V1,
  validateKanwilMonitoringStoreIdentityV1,
  validateKanwilMonitoringStoreSchemaV1
};
