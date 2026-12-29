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
console.log('Identity Gateway staged Daily RPC argument contracts: PASS');
