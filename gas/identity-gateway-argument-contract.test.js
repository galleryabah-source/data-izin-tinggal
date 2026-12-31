'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, 'IdentityGatewayArgumentContracts.gs'), 'utf8');
const context = {};
vm.runInNewContext(source + '\nthis.validate = identityGatewayValidateRpcArgumentsV1_;', context);
const validate = context.validate;
const goodPayload = {
  submissionId: '123e4567-e89b-42d3-a456-426614174000',
  serviceFamily: 'PASSPORT',
  operationalDate: '2026-12-29',
  officeKey: 'KANIM-BDG',
  contractVersion: 'v1',
  measures: { biasa_48: 12, elektronik_48: 3 },
  lateEntryReason: ''
};
const accepted = (name,args) => assert.doesNotThrow(() => validate(name,args), name + ' valid contract');
const rejected = (name,args) => assert.throws(() => validate(name,args), /RPC_ARGUMENT_CONTRACT_INVALID/, name + ' rejects invalid contract');

accepted('getDailyInputPolicyV1', []);
rejected('getDailyInputPolicyV1', ['unexpected']);
accepted('getDailyServiceContractV1', ['PASSPORT']);
rejected('getDailyServiceContractV1', []);
accepted('parseDailyNarrativeReportV1', ['laporan harian']);
rejected('parseDailyNarrativeReportV1', ['x'.repeat(20001)]);
accepted('validateDailyInputPayloadV1', [goodPayload]);
rejected('validateDailyInputPayloadV1', [Object.assign({}, goodPayload, { admin: true })]);
rejected('validateDailyInputPayloadV1', [Object.assign({}, goodPayload, { measures: { injected: 1 } })]);
rejected('validateDailyInputPayloadV1', [Object.assign({}, goodPayload, { measures: { biasa_48: -1 } })]);
rejected('validateDailyInputPayloadV1', [Object.assign({}, goodPayload, { operationalDate: '2026-02-30' })]);
rejected('validateDailyInputPayloadV1', [Object.assign({}, goodPayload, { operationalDate: '2026-2-03' })]);
accepted('validateDailyInputPayloadV1', [Object.assign({}, goodPayload, { operationalDate: '2024-02-29', measures: { biasa_48: '9007199254740991' } })]);
rejected('validateDailyInputPayloadV1', [Object.assign({}, goodPayload, { measures: { biasa_48: '9007199254740992' } })]);
rejected('validateDailyInputPayloadV1', [Object.assign({}, goodPayload, { measures: { biasa_48: '99999999999999999999' } })]);
rejected('submitDailyInput', [goodPayload, 'extra']);
accepted('listDailySubmissions', [{ status: 'SUBMITTED' }]);
rejected('listDailySubmissions', [{ status: 'ANY' }]);
rejected('listDailySubmissions', [{ status: 'SUBMITTED', userId: 'spoofed' }]);
accepted('saveDailyDraft', [goodPayload, 'source text', { totalIssuance: 15 }, { productKey: 'biasa_48', quantity: 15 }]);
rejected('saveDailyDraft', [goodPayload, 'x'.repeat(20001)]);
rejected('saveDailyDraft', [goodPayload, '', { untrustedFact: 1 }]);
rejected('saveDailyDraft', [goodPayload, '', {}, { productQuantities: { unknown: 1 } }]);
rejected('saveDailyDraft', [goodPayload, '', { totalIssuance: '15' }, {}]);
rejected('saveDailyDraft', [goodPayload, '', {}, { productQuantities: { issuanceBiasa48: -1 } }]);
accepted('reviewDailySubmission', ['record-1', 'APPROVE', 'checked']);
rejected('reviewDailySubmission', ['record-1', 'DELETE', 'checked']);
rejected('reviewDailySubmission', ['record-1', 'APPROVE']);
accepted('correctDailySubmission', ['record-1', goodPayload, 'correction reason']);
rejected('correctDailySubmission', ['record-1', goodPayload, '']);
accepted('voidDailySubmission', ['record-1', 'reason']);
rejected('voidDailySubmission', ['record-1', '']);
const sourcePayload = { datasetKey: 'PASSPORT_SERVICE_MONTHLY', sheetName: 'Data 2026' };
accepted('listGoogleSourceSheets', [{ datasetKey: 'PASSPORT_SERVICE_MONTHLY' }]);
rejected('listGoogleSourceSheets', [{ datasetKey: 'PASSPORT_SERVICE_MONTHLY', spreadsheetId: 'attacker-controlled-spreadsheet-id-000' }]);
accepted('previewGoogleSourceImport', [sourcePayload]);
accepted('commitGoogleSourceImport', [sourcePayload]);
rejected('previewGoogleSourceImport', [Object.assign({}, sourcePayload, { extra: true })]);
rejected('commitGoogleSourceImport', [Object.assign({}, sourcePayload, { datasetKey: 'UNREGISTERED_DATASET' })]);
accepted('previewImport', ['periode\\tkantor_imigrasi\\tbiasa_48\\n2026-12\\tKanim Bandung\\t2']);
rejected('commitImport', ['']);
accepted('getBackupSnapshotReconciliationPreviewV1', []);
rejected('getBackupSnapshotReconciliationPreviewV1', ['mutate']);
accepted('verifyBackupRecoverySnapshotV1', ['PASSPORT_SERVICE_MONTHLY', '1'.repeat(30)]);
rejected('verifyBackupRecoverySnapshotV1', ['UNKNOWN_DATASET', '1'.repeat(30)]);
rejected('verifyBackupRecoverySnapshotV1', ['PASSPORT_SERVICE_MONTHLY', 'short']);
const kanwilPayload = { submissionId: 'submission-1234567890', values: { nomor_permohonan: 'KW-001', nama: 'Pemohon Uji' } };
accepted('getKanwilEntryStatus', []);
accepted('saveKanwilApplication', [kanwilPayload]);

const kanwilImportFile = { name: 'kanwil.csv', sha256: 'a'.repeat(64), size: 10, mime: 'text/csv', base64Data: 'YWJjZGVmZ2hpamts' };
const kanwilImportRecords = [{ sourceRowNumber: 2, values: { nomor_permohonan: 'KW-001' } }, { sourceRowNumber: 4, values: { nomor_permohonan: 'KW-002' } }];
const kanwilImportEvidence = {
  version: 'KANWIL_SOURCE_ROW_EVIDENCE_V1',
  sourceDataRowCount: 2,
  parsedRecordCount: 2,
  sourceRowNumbers: [2, 4],
  measurement: 'NON_EMPTY_LOGICAL_DATA_ROWS_AFTER_HEADER'
};
accepted('saveKanwilImportBatch', [{ sourceChannel: 'CSV', sourceFile: kanwilImportFile, records: kanwilImportRecords, sourceEvidence: kanwilImportEvidence }]);
accepted('saveKanwilImportBatch', [{ sourceChannel: 'EXCEL', sourceFile: Object.assign({}, kanwilImportFile, { name: 'kanwil.xlsx', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), records: kanwilImportRecords, sourceEvidence: Object.assign({}, kanwilImportEvidence, { sheetName: 'Data', headerRowNumber: 1, measurement: 'NON_EMPTY_WORKSHEET_ROWS_AFTER_HEADER' }) }]);
accepted('saveKanwilImportBatch', [{ sourceChannel: 'SCREENSHOT', sourceFile: Object.assign({}, kanwilImportFile, { name: 'kanwil.png', mime: 'image/png' }), records: kanwilImportRecords }]);
const screenshotCellEvidence = { cellStatus: 'CAPTURED', bbox: { x0: 1, y0: 2, x1: 3, y1: 4 }, columnBounds: { left: 0, right: 10 }, wordCount: 1, words: [{ text: 'KW-001', confidence: 0.99, bbox: { x0: 1, y0: 2, x1: 3, y1: 4 } }], meanConfidence: 0.99, reviewFlags: [] };
const screenshotRowGeometry = { yStart: 10, yEnd: 40, lineCount: 2, gapBefore: 3, boundaryReason: 'VERTICAL_GAP', hasPaymentDateAnchor: true, hasAnyDateAnchor: true, dateAnchorFields: ['tanggal_pembayaran'], lineYCoordinates: [15, 30], segmentationMethod: 'VERTICAL_GAP_CLUSTERING_WITH_DATE_ANCHORS', confidence: 'HIGH' };
accepted('saveKanwilImportBatch', [{ sourceChannel: 'SCREENSHOT', sourceFile: Object.assign({}, kanwilImportFile, { name: 'kanwil.png', mime: 'image/png' }), records: [{ sourceRowNumber: 1, values: { nomor_permohonan: 'KW-001' }, fieldEvidence: { nomor_permohonan: screenshotCellEvidence }, rowGeometry: screenshotRowGeometry }] }]);
const tesseractConfidenceEvidence = Object.assign({}, screenshotCellEvidence, { words: [{ text: 'KW-002', confidence: 87.5, bbox: { x0: 1, y0: 2, x1: 3, y1: 4 } }], meanConfidence: 87.5 });
accepted('saveKanwilImportBatch', [{ sourceChannel: 'SCREENSHOT', sourceFile: Object.assign({}, kanwilImportFile, { name: 'kanwil.png', mime: 'image/png' }), records: [{ sourceRowNumber: 2, values: { nomor_permohonan: 'KW-002' }, fieldEvidence: { nomor_permohonan: tesseractConfidenceEvidence }, rowGeometry: screenshotRowGeometry }] }]);
rejected('saveKanwilImportBatch', [{ sourceChannel: 'SCREENSHOT', sourceFile: Object.assign({}, kanwilImportFile, { name: 'kanwil.png', mime: 'image/png' }), records: [{ sourceRowNumber: 1, fieldEvidence: { nomor_permohonan: Object.assign({}, screenshotCellEvidence, { unexpected: true }) } }] }]);
rejected('saveKanwilImportBatch', [{ sourceChannel: 'SCREENSHOT', sourceFile: Object.assign({}, kanwilImportFile, { name: 'kanwil.png', mime: 'image/png' }), records: [{ sourceRowNumber: 1, rowGeometry: Object.assign({}, screenshotRowGeometry, { injected: true }) }] }]);
rejected('saveKanwilImportBatch', [{ sourceChannel: 'CSV', sourceFile: kanwilImportFile, records: kanwilImportRecords, sourceEvidence: Object.assign({}, kanwilImportEvidence, { sourceRowNumbers: [2, 3] }) }]);
rejected('saveKanwilImportBatch', [{ sourceChannel: 'CSV', sourceFile: kanwilImportFile, records: [{ sourceRowNumber: 2, values: { nomor_permohonan: 'KW-001' }, injectedTenantId: 'other-scope' }], sourceEvidence: Object.assign({}, kanwilImportEvidence, { sourceDataRowCount: 1, parsedRecordCount: 1, sourceRowNumbers: [2] }) }]);
rejected('saveKanwilImportBatch', [{ sourceChannel: 'CSV', sourceFile: kanwilImportFile, records: [{ sourceRowNumber: 2, normalizedValues: { nomor_permohonan: 'KW-001', admin: true } }], sourceEvidence: Object.assign({}, kanwilImportEvidence, { sourceDataRowCount: 1, parsedRecordCount: 1, sourceRowNumbers: [2] }) }]);
rejected('saveKanwilImportBatch', [{ sourceChannel: 'SCREENSHOT', sourceFile: Object.assign({}, kanwilImportFile, { name: 'kanwil.png', mime: 'image/png' }), records: [{ sourceRowNumber: 0, values: { nomor_permohonan: 'KW-001' } }] }]);
rejected('saveKanwilImportBatch', [{ sourceChannel: 'SCREENSHOT', sourceFile: Object.assign({}, kanwilImportFile, { name: 'kanwil.png', mime: 'image/png' }), records: [{ sourceRowNumber: 1, values: { nomor_permohonan: 'KW-001' }, warnings: Array(101).fill('warning') }] }]);

rejected('saveKanwilImportBatch', [{ sourceChannel: 'CSV', sourceFile: kanwilImportFile, records: kanwilImportRecords, sourceEvidence: Object.assign({}, kanwilImportEvidence, { sourceDataRowCount: 3 }) }]);
rejected('saveKanwilImportBatch', [{ sourceChannel: 'CSV', sourceFile: kanwilImportFile, records: kanwilImportRecords, sourceEvidence: { version: 'KANWIL_SOURCE_ROW_EVIDENCE_V1', sourceDataRowCount: 2, parsedRecordCount: 2, sourceRowManifestSha256: 'b'.repeat(64), rows: [] } }]);

rejected('saveKanwilApplication', [Object.assign({}, kanwilPayload, { injected: true })]);
accepted('listKanwilApplications', [{ state: 'REVIEW_REQUIRED', limit: 50 }]);
rejected('listKanwilApplications', [{ state: 'REVIEW_REQUIRED', userId: 'spoofed' }]);
accepted('getKanwilWorkspaceDataV1', [{ periodMode: 'MONTH', periodMonth: '2026-12', page: 1, limit: 50 }]);
rejected('getKanwilWorkspaceDataV1', [{ periodMode: 'ALL', tenantId: 'other-tenant' }]);
accepted('reconcileKanwilBatch', ['batch-123']);
accepted('inspectKanwilRecovery', ['batch-123']);
accepted('requestKanwilRecoveryPlanApproval', ['batch-123', 'Perlu rekonsiliasi bukti']);
rejected('requestKanwilRecoveryPlanApproval', ['batch-123', '']);
rejected('requestKanwilRecoveryPlanApproval', ['batch-123', 'x'.repeat(2001)]);
accepted('approveKanwilRecoveryPlan', ['batch-123', 'correlation-123', 'a'.repeat(64), 'Disetujui setelah pemeriksaan']);
rejected('approveKanwilRecoveryPlan', ['batch-123', 'correlation-123', 'bad-hash', 'Disetujui']);
rejected('approveKanwilRecoveryPlan', ['batch-123', 'correlation-123', 'a'.repeat(64), '']);
accepted('reviewKanwilApplication', ['stage-123', 'APPROVE', 'Sudah diverifikasi']);
rejected('reviewKanwilApplication', ['stage-123', 'DELETE', 'reason']);
accepted('reviseKanwilApplication', ['stage-123', 2, { values: { nama: 'Nama baru' } }, 'Perbaikan data', '']);
rejected('reviseKanwilApplication', ['stage-123', 0, { values: {} }, 'Perbaikan', '']);
accepted('commitKanwilApplication', ['stage-123', 'Disetujui']);
accepted('resolveKanwilDuplicateV1', ['stage-123', 'ESCALATE', 'Perlu pemeriksaan lebih lanjut']);
rejected('resolveKanwilDuplicateV1', ['stage-123', 'DELETE', 'reason']);
accepted('cancelKanwilIncompleteEntriesV1', ['Alasan pembatalan']);
rejected('cancelKanwilIncompleteEntriesV1', ['']);
accepted('permanentlyDeleteKanwilUatSampleV1', ['stage-123', 'Hapus sampel UAT yang sudah diverifikasi']);
rejected('permanentlyDeleteKanwilUatSampleV1', ['stage-123', '']);

accepted('adminCreateUser', ['admin@example.org', 'Admin Uji', 'ADMIN']);
accepted('adminCreateUser', ['operator@example.org', 'Operator Uji', 'OPERATOR']);
rejected('adminCreateUser', ['not-an-email', 'Admin Uji', 'ADMIN']);
rejected('adminCreateUser', ['admin@example.org', 'Admin Uji', 'ROOT']);
rejected('adminCreateUser', ['admin@example.org', 'x'.repeat(121), 'ADMIN']);
accepted('adminCreateInvitationV1', ['invite@example.org', 'Petugas Uji', 'SUPERVISOR']);
rejected('adminCreateInvitationV1', ['invite@example.org', 'Petugas Uji', 'ROOT']);
accepted('listAuditEventsAdmin', [{ actor: 'admin@example.org', action: 'USER_CREATE', datasetKey: 'PASSPORT_SERVICE_MONTHLY', status: 'SUCCESS', limit: 100 }]);
accepted('listAuditEventsAdmin', []);
rejected('listAuditEventsAdmin', [{ actor: 'x', injectedUserId: 'spoofed' }]);
rejected('listAuditEventsAdmin', [{ limit: 201 }]);
rejected('listAuditEventsAdmin', [{ from: '29-12-2026' }]);
accepted('listAuditEventsAdmin', [{ from: '2024-02-29', to: '2024-03-01' }]);
rejected('listAuditEventsAdmin', [{ from: '2026-02-30' }]);
rejected('listAuditEventsAdmin', [{ to: '2026-13-01' }]);
accepted('getBackupRecoveryCenterV1', []);
rejected('getBackupRecoveryCenterV1', ['forceRestore']);
accepted('getBackupConfig', []);
accepted('setBackupFolder', ['1'.repeat(30)]);
rejected('setBackupFolder', ['']);
accepted('createResidencePermitSnapshot', []);
rejected('createResidencePermitSnapshot', ['unexpected']);
accepted('verifyResidencePermitSnapshot', ['1'.repeat(30)]);
rejected('verifyResidencePermitSnapshot', ['bad-id']);
accepted('listRunningTextsAdmin', []);
accepted('saveRunningText', [{ contentId: 'text-1', content: 'Informasi layanan', status: 'ACTIVE', priority: 2, startAt: '', endAt: '' }]);
accepted('saveRunningText', [{ contentId: '', content: 'Informasi baru' }]);
accepted('saveRunningText', [{ content: 'Informasi baru' }]);
rejected('saveRunningText', [{ content: 'x'.repeat(1001) }]);
rejected('saveRunningText', [{ content: 'Informasi', status: 'DELETED' }]);
rejected('saveRunningText', [{ content: 'Informasi', priority: -1 }]);
rejected('saveRunningText', [{ content: 'Informasi', injected: true }]);
accepted('deleteRunningText', ['text-1']);
rejected('deleteRunningText', ['']);
accepted('getActiveRunningTexts', []);

rejected('rpcNameNotInManifest', []);
accepted('getDashboardSummary', []);
rejected('getDashboardSummary', ['unexpected']);
accepted('getResidencePermitDashboard', [{ periode: '2026-12', kantor_imigrasi: 'Kanim Bandung', metric: 'total' }]);
rejected('getResidencePermitDashboard', [{ periode: '2026-13' }]);
rejected('getResidencePermitDashboard', [{ tenantId: 'spoofed' }]);
accepted('getPassportDashboard', [{ tahun: '2025', metric: 'm_paspor' }]);
rejected('getPassportDashboard', [{ tahun: '2024' }]);
accepted('getPassportMap', [{ tahun: '2026', metric: 'total' }]);
accepted('getResidencePermitMap', [{ periode: '2026-12' }]);
accepted('getResidencePermitDrilldown', [{ periode: '2026-12', page: 1, pageSize: 20, sortDir: 'desc' }]);
rejected('getResidencePermitDrilldown', [{ page: 0 }]);
rejected('getPassportDrilldown', [{ pageSize: 500 }]);
accepted('exportResidencePermitMonthly', [{ periode: '2026-12', kantor_imigrasi: 'Kanim Bandung' }]);
rejected('exportPassportServiceMonthly', [{ injected: true }]);
accepted('verifyPassportServiceExportV1', []);
rejected('verifyPassportServiceExportV1', [{ periode: '2026-99' }]);
accepted('getCrossServiceReporting', [{ periode: '2026-12', kantor_imigrasi: 'Kanim Bandung' }]);
rejected('getCrossServiceReporting', [{ admin: true }]);
accepted('getDatasetHealthCenterV1', []);
accepted('verifyDatasetRegistryIntegrityV1', []);
accepted('listDatasets', []);
accepted('listPeriodClosures', []);
accepted('closePeriod', ['PASSPORT_SERVICE_MONTHLY', '2026-12', 'Penutupan periode setelah rekonsiliasi']);
rejected('closePeriod', ['UNKNOWN_DATASET', '2026-12', 'reason']);
rejected('closePeriod', ['PASSPORT_SERVICE_MONTHLY', '2026-13', 'reason']);
rejected('reopenPeriod', ['PASSPORT_SERVICE_MONTHLY', '2026-12', '']);
accepted('getProductionEvidenceCenterV1', []);
accepted('verifyPassportServiceMonthly', []);
accepted('verifyPassportServiceMonthly2026Ytd', []);
accepted('exportPassportServiceMonthly', [{ periode: '2026-12' }]);
accepted('createPassportServiceSnapshot', []);
accepted('verifyPassportServiceSnapshot', ['1'.repeat(30)]);
rejected('verifyPassportServiceSnapshot', ['invalid']);
accepted('verifyPassportServiceMonthly2025', []);
accepted('createPassportServiceMonthly2025Snapshot', []);
accepted('verifyPassportServiceMonthly2025Snapshot', ['1'.repeat(30)]);
accepted('repairPassportServiceMonthly2025DerivedTotal', []);
accepted('verifyPassportYearOverYearForensic', []);
accepted('getPassportYearOverYearAnalytics', [{ baseYear: '2025', compareYear: '2026', periodEnd: '2026-09' }]);
rejected('getPassportYearOverYearAnalytics', [{ baseYear: '2024' }]);
accepted('getOfficeReferenceStatus', []);
accepted('seedOfficeReferenceDraft', []);
accepted('prepareOfficeReferenceDraftMetadata', []);
accepted('previewOfficeReferenceGeocoding', []);
accepted('verifyOfficeReferenceCoordinatesV1', []);
accepted('getPublicTvResidenceDashboard', [{ periode: '2026-12' }]);
accepted('getPublicTvPassportDashboard', [{}]);
accepted('getPublicTvResidenceMap', [{ metric: 'total' }]);
accepted('getPublicTvPassportMap', [{ metric: 'total' }]);
accepted('getPublicTvRunningTexts', []);
accepted('getPublicTvAnalyticalRunningTexts', []);
accepted('getPublicTvPassportYoYContext', []);
accepted('getPublicTvPassportServiceYoYContext', []);
accepted('getPublicTvServicePoints', []);
accepted('getPublicTvMpasporQuota', []);


accepted('getGoogleIdentityClientConfigV1', []);
accepted('beginGoogleIdentitySignInV1', ['i'.repeat(64)]);
rejected('beginGoogleIdentitySignInV1', []);
rejected('beginGoogleIdentitySignInV1', ['short']);
accepted('identityGatewayLogoutV1', []);
accepted('redeemGoogleInvitationV1', ['i'.repeat(40), 't'.repeat(200), 'n'.repeat(32)]);
rejected('redeemGoogleInvitationV1', ['short', 't'.repeat(200), 'n'.repeat(32)]);
accepted('getBootstrap', []);
accepted('getDailyBootstrap', []);
accepted('provisionDailyInputStorageV1', []);
accepted('getMpasporQuotaDashboard', []);
accepted('ensureOfficeReferenceSheet', []);
accepted('getWorkspaceIdentityUatProbeV1', []);
accepted('hasPermission', ['dataset.read']);
rejected('hasPermission', ['']);
accepted('getMyPermissions', []);
accepted('verifyDatasetIntegrityV1', ['PASSPORT_SERVICE_MONTHLY']);
rejected('verifyDatasetIntegrityV1', ['UNREGISTERED_DATASET']);
accepted('verifyResidencePermitMonthlyIntegrity', []);
accepted('verifyResidencePermitExportV1', [{ periode: '2026-12' }]);
rejected('verifyResidencePermitExportV1', [{ admin: true }]);
accepted('runDashboardRegressionSmokeV1', []);
accepted('runProductionSmokeTestV1', []);


const manifestSource = fs.readFileSync(path.join(__dirname, 'RpcManifest.js'), 'utf8');
const manifestRpcNames = [...manifestSource.matchAll(/^\s{2}([A-Za-z0-9_]+):\{access:/gm)].map(match => match[1]);
const contractRpcNames = [...source.matchAll(/case '([^']+)'/g)].map(match => match[1]);
const intentionallyOutsideDispatcher = new Set(['doGet', 'identityGatewayDispatchRpcV1']);
const dispatchableManifestNames = manifestRpcNames.filter(name => !intentionallyOutsideDispatcher.has(name));
const missingContracts = dispatchableManifestNames.filter(name => !contractRpcNames.includes(name));
const extraContracts = contractRpcNames.filter(name => !dispatchableManifestNames.includes(name));
const duplicateManifestNames = manifestRpcNames.filter((name,index) => manifestRpcNames.indexOf(name) !== index);
const duplicateContractNames = contractRpcNames.filter((name,index) => contractRpcNames.indexOf(name) !== index);
assert.deepEqual(missingContracts, [], 'every dispatchable manifest RPC must have an explicit argument contract');
assert.deepEqual(extraContracts, [], 'every argument contract must correspond to a dispatchable manifest RPC');
assert.deepEqual(duplicateManifestNames, [], 'RPC manifest entries must be unique');
assert.deepEqual(duplicateContractNames, [], 'each RPC must have exactly one explicit argument contract');
assert.throws(() => validate('__unknown_rpc__', []), /RPC_ARGUMENT_CONTRACT_INVALID/,
  'unknown RPC names must fail closed');

console.log('Identity Gateway RPC argument contract coverage and exact parity: PASS');

