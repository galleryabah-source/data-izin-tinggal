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
 'DAILY_INPUT_SOURCE','DAILY_INPUT_SOURCE_HEADERS_V1','SHA_256','JSON.stringify(parsed)'
])assert(append.includes(token),'source evidence enforces '+token);
const save=body('saveDailyDraft');
assert(save.includes('function')===false,'function body extraction excludes declaration');
assert(service.includes('function saveDailyDraft(payload,sourceText)'),'draft save accepts original pasted source separately from validated payload');
assert(save.includes('dailyAppendSourceEvidence_(user,existing.recordId,p,sourceText)'),'existing draft stores source evidence');
assert(save.includes('dailyAppendSourceEvidence_(user,rec[0],p,sourceText)'),'new draft stores source evidence');
assert(save.includes('dailyDeleteSourceEvidenceRow_(evidence.row)'),'source evidence is compensated when audit/write fails');
assert(save.includes('waitLock(30000)'),'source evidence and draft writes are serialized');
assert(ui.includes('id="dailySourcePaste"')&&ui.includes('onclick="parseDailySourceUi()"'),'UI provides direct clipboard paste and parse action');
assert(ui.includes("callWithTimeout('parseDailyNarrativeReportV1',20000,raw)"),'UI calls protected server parser');
assert(ui.includes("callWithTimeout('saveDailyDraft',30000,p,dailyParsedSourceText||'')"),'UI persists original source with draft');
assert(ui.includes('Simpan Draft terlebih dahulu agar teks sumber asli tercatat sebagai bukti.'),'submission requires source evidence to be saved first');
console.log('Daily Input source evidence and clipboard workflow contract: PASS');
