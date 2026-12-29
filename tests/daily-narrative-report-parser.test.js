'use strict';
const assert=require('node:assert/strict');
const {parseDailyNarrativeReportV1}=require('../gas/DailyNarrativeReportParser');
const fs=require('node:fs');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'fixtures','daily-passport-narrative.txt'),'utf8');
const result=parseDailyNarrativeReportV1(source);
assert.equal(result.ok,true,JSON.stringify(result));
assert.equal(result.serviceFamily,'PASSPORT');
assert.equal(result.officeName,'Kantor Imigrasi Kelas I Non TPI Tasikmalaya');
assert.equal(result.operationalDate,'2026-11-30');
assert.deepEqual(result.sourceFacts,{
 quotaMPaspor:180,mPaspor:93,walkIn:0,priorityHumanRights:18,
 acceleration:2,bapService:1,totalApplications:114,totalIssuance:42,
 issuanceBiasa24:null,issuanceBiasa48:null,issuanceElektronik48:null,issuanceEPolikarbonat:null
});
assert.equal(result.reconciliation.channelSum,114);
assert.equal(result.reconciliation.arithmeticMatch,true);
assert.equal(result.mapping.status,'SERVICE_AND_ISSUANCE_SEPARATED');
assert.deepEqual(result.mapping.serviceActivityKeys,['mPaspor','walkIn','priorityHumanRights','acceleration','bapService','totalApplications']);
assert.equal(result.mapping.issuance.sourceKey,'totalIssuance');
assert.equal(result.mapping.issuance.requiresOperatorProductConfirmation,true);
assert.equal(result.reviewRequired,true);
assert.equal(result.autoCommit,false);
const mismatch=parseDailyNarrativeReportV1(source.replace('TOTAL PERMOHONAN : 114','TOTAL PERMOHONAN : 115'));
assert.equal(mismatch.ok,true);
assert.equal(mismatch.reconciliation.arithmeticMatch,false);
assert.equal(mismatch.warnings.length>0,true);

const detailedSource=source.replace('TOTAL PENERBITAN : 42',
 'Paspor Biasa 24 : 10\\n  Paspor Biasa 48 : 20\\n  Paspor Elektronik 48 : 7\\n  Paspor Elektronik Polikarbonat : 5\\n  TOTAL PENERBITAN : 42');
const detailed=parseDailyNarrativeReportV1(detailedSource);
assert.equal(detailed.ok,true,JSON.stringify(detailed));
assert.equal(detailed.sourceFacts.issuanceBiasa24,10);
assert.equal(detailed.sourceFacts.issuanceBiasa48,20);
assert.equal(detailed.sourceFacts.issuanceElektronik48,7);
assert.equal(detailed.sourceFacts.issuanceEPolikarbonat,5);
assert.equal(detailed.mapping.issuance.breakdownComplete,true);
assert.equal(detailed.mapping.issuance.breakdownSum,42);
const derived=parseDailyNarrativeReportV1(detailedSource.replace('  TOTAL PENERBITAN : 42',''));
assert.equal(derived.sourceFacts.totalIssuance,42,'derive total issuance from complete product breakdown');
const mismatchBreakdown=parseDailyNarrativeReportV1(detailedSource.replace('Paspor Elektronik Polikarbonat : 5','Paspor Elektronik Polikarbonat : 6'));
assert.equal(mismatchBreakdown.warnings.some(x=>x.includes('rincian penerbitan produk')),true);

const invalidDate=parseDailyNarrativeReportV1(source.replace('30 November 2026','31 Februari 2026'));
assert.equal(invalidDate.ok,false);
const tooLarge=parseDailyNarrativeReportV1('x'.repeat(20001));
assert.equal(tooLarge.code,'DAILY_REPORT_SOURCE_TOO_LARGE');
const missing=parseDailyNarrativeReportV1('laporan tanpa tanggal dan kantor');
assert.equal(missing.ok,false);
console.log('Daily narrative clipboard parser contract: PASS');
