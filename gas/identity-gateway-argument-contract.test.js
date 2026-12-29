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
rejected('saveKanwilApplication', [Object.assign({}, kanwilPayload, { injected: true })]);
accepted('listKanwilApplications', [{ state: 'REVIEW_REQUIRED', limit: 50 }]);
rejected('listKanwilApplications', [{ state: 'REVIEW_REQUIRED', userId: 'spoofed' }]);
accepted('getKanwilWorkspaceDataV1', [{ periodMode: 'MONTH', periodMonth: '2026-12', page: 1, limit: 50 }]);
rejected('getKanwilWorkspaceDataV1', [{ periodMode: 'ALL', tenantId: 'other-tenant' }]);
accepted('reconcileKanwilBatch', ['batch-123']);
accepted('inspectKanwilRecovery', ['batch-123']);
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
accepted('saveRunningText', [{ content: 'Informasi baru' }]);
rejected('saveRunningText', [{ content: 'x'.repeat(1001) }]);
rejected('saveRunningText', [{ content: 'Informasi', status: 'DELETED' }]);
rejected('saveRunningText', [{ content: 'Informasi', priority: -1 }]);
rejected('saveRunningText', [{ content: 'Informasi', injected: true }]);
accepted('deleteRunningText', ['text-1']);
rejected('deleteRunningText', ['']);
accepted('getActiveRunningTexts', []);
console.log('Identity Gateway staged Daily + Admin RPC argument contracts: PASS');

