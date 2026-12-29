'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const service=fs.readFileSync(path.join(__dirname,'..','gas','DailyInputService.gs'),'utf8');
const manifest=fs.readFileSync(path.join(__dirname,'..','gas','RpcManifest.js'),'utf8');
const ui=fs.readFileSync(path.join(__dirname,'..','gas','index.html'),'utf8');
function body(name){
 const start=service.indexOf('function '+name+'(');
 assert.notEqual(start,-1,'function exists: '+name);
 const next=service.indexOf('\nfunction ',start+10);
 return service.slice(start,next<0?undefined:next);
}
const parserRpc=body('parseDailyNarrativeReportV1');
assert(parserRpc.includes("requirePermission_('daily.read')"),'parser RPC is permission protected');
assert(manifest.includes("parseDailyNarrativeReportV1:{access:'protected',permission:'daily.read'}"),'parser RPC is explicitly classified');
const append=body('dailyAppendSourceEvidence_');
for(const token of [
 'parseDailyNarrativeReportCoreV1_','parsed.operationalDate!==p.operationalDate',
 'parsed.serviceFamily!==p.serviceFamily','dailyNarrativeNormalizeV1_(office.name)',
 'DAILY_INPUT_SOURCE','DAILY_INPUT_SOURCE_HEADERS_V1','SHA_256','reviewedFacts','corrections','JSON.stringify(evidence)','setNumberFormat(\'@\')'
])assert(append.includes(token),'source evidence enforces '+token);
const save=body('saveDailyDraft');
assert(service.includes('function saveDailyDraft(payload,sourceText,sourceReviewFacts,sourceMapping)'),'draft save accepts original pasted source separately from validated payload');
assert(save.includes('dailyAppendSourceEvidence_(user,existing.recordId,p,sourceText,sourceReviewFacts,sourceMapping)'),'existing draft stores source evidence');
assert(save.includes('dailyAppendSourceEvidence_(user,rec[0],p,sourceText,sourceReviewFacts,sourceMapping)'),'new draft stores reviewed source facts');
assert(save.includes('dailyAppendSourceEvidence_(user,existing.recordId,p,sourceText,sourceReviewFacts,sourceMapping)'),'updated draft stores reviewed source facts');
assert(save.includes('sourceCorrections:evidence?evidence.corrections:{}'),'audit captures source correction deltas');
assert(save.includes('dailyDeleteSourceEvidenceRow_(evidence.row)'),'source evidence is compensated when audit/write fails');
assert(save.includes('waitLock(30000)'),'source evidence and draft writes are serialized');
assert(ui.includes('id="dailySourcePaste"')&&ui.includes('onclick="parseDailySourceUi()"'),'UI provides direct clipboard paste and parse action');
assert(ui.includes("callWithTimeout('parseDailyNarrativeReportV1',20000,raw)"),'UI calls protected server parser');
assert(ui.includes("callWithTimeout('saveDailyDraft',30000,p,dailyParsedSourceText||'',dailySourceReviewFacts,dailyIssuanceMapping)"),'UI persists original source and reviewed facts with draft');
assert(ui.includes('data-source-fact')&&ui.includes('dailySourceFactChanged()'),'UI exposes editable source fact corrections');
assert(ui.includes('updateDailySourceReconciliation()'),'UI recalculates source channel reconciliation after correction');
assert(ui.includes('id="dailyIssuanceProduct"')&&ui.includes('dailyApplyIssuanceMapping()'),'UI requires explicit product confirmation for total-only issuance mapping');
assert(ui.includes('dailyAutoMapIssuanceBreakdown()'),'UI automatically maps complete product breakdown');
assert(ui.includes("issuanceEPolikarbonat:'Penerbitan Paspor Elektronik Polikarbonat'"),'UI renders each extracted product category');
assert(ui.includes('dailyIssuanceMapping'),'UI retains selected issuance mapping');
assert(append.includes('DAILY_SOURCE_ISSUANCE_PRODUCT_REQUIRED'),'server requires product selection when issuance is positive');
assert(append.includes('DAILY_SOURCE_ISSUANCE_MAPPING_VALUE_MISMATCH'),'server checks mapped issuance quantity matches daily product measure');
assert(append.includes('DAILY_SOURCE_ISSUANCE_BREAKDOWN_INCOMPLETE'),'server rejects partial product breakdown');
assert(append.includes('sourceMapping.productQuantities'),'server supports multi-product issuance mapping');
assert(append.includes('mappedSum!==issuanceQuantity'),'server reconciles product breakdown to total issuance');
assert(append.includes('Number(sourceMapping.quantity)!==issuanceQuantity'),'server checks selected mapping quantity matches reviewed source total');
assert(append.includes('serviceActivity:{mPaspor:reviewed.mPaspor'),'evidence preserves service activity independently');
assert(append.includes('passportIssuance:{total:issuanceQuantity,productKey:productKey||null,productQuantities:mappedProductQuantities,mapped:!!mappedProductQuantities||!!productKey&&issuanceQuantity!==null}'),'evidence records issuance product mapping separately');
assert(append.includes('passportIssuance:{total:issuanceQuantity,productKey:productKey||null,mapped:!!productKey&&issuanceQuantity!==null}'),'evidence separates issuance from service channels');
assert(ui.includes('Simpan Draft terlebih dahulu agar teks sumber asli tercatat sebagai bukti.'),'submission requires source evidence to be saved first');
console.log('Daily Input source evidence and clipboard workflow contract: PASS');
