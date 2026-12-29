'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'..','gas','DailyInputService.gs'),'utf8');
const ledgerHeaders=[
'record_id','submission_id','service_family','operational_date','office_key','office_name',
'contract_version','revision','status','measures_json','total','source_record_id',
'source_submission_id','created_by','created_at','updated_by','updated_at',
'submitted_by','submitted_at','reviewed_by','reviewed_at','decision_reason',
'correction_reason','payload_hash','late_entry_reason'
];
const auditHeaders=['event_id','timestamp','actor','action','dataset_key','correlation_id','affected_rows','status','details'];
const sourceHeaders=['source_id','record_id','submission_id','source_type','parser_version','raw_text','parsed_json','source_sha256','created_by','created_at'];
function sheet(headers){return {
 getLastRow:()=>1,getLastColumn:()=>headers.length,getFrozenRows:()=>1,
 getRange:()=>({getValues:()=>[headers]})
};}
function context(config,opts={}){
 const rows=[['key','value'],...Object.entries(config)];
 const ctx={
  SHEETS:{CONFIG:'CONFIG'},
  requirePermission_:()=>({role:'ADMIN',email:'admin@example.test',permissions:['daily.read','daily.draft']}),
  getDb_:()=>({getSheetByName:name=>name==='CONFIG'?{getDataRange:()=>({getValues:()=>rows})}:null}),
  PropertiesService:{getScriptProperties:()=>({getProperty:key=>({
   SPREADSHEET_ID:opts.canonicalId||'canonical-id',
   DAILY_INPUT_SPREADSHEET_ID:opts.dailyId||'daily-staging-id'
  })[key]||''})},
  identityGatewayOpenBusinessSpreadsheetByIdV1_:id=>({
   getId:()=>id,
   getSheetByName:name=>name==='DAILY_INPUT_LEDGER'?sheet(ledgerHeaders):name==='DAILY_INPUT_AUDIT'?sheet(auditHeaders):name==='DAILY_INPUT_SOURCE'?sheet(sourceHeaders):null
  }),
  SpreadsheetApp:{openById:id=>({
   getId:()=>id,
   getSheetByName:name=>name==='DAILY_INPUT_LEDGER'?sheet(ledgerHeaders):name==='DAILY_INPUT_AUDIT'?sheet(auditHeaders):name==='DAILY_INPUT_SOURCE'?sheet(sourceHeaders):null
  })}
 };
 vm.createContext(ctx);vm.runInContext(source,ctx);return ctx;
}
const approved=context({
 DAILY_INPUT_ENABLED:'true',
 DAILY_INPUT_GATE_9_1:'BLOCKED',
 DAILY_INPUT_OWNER_OVERRIDE:'APPROVED_WITH_EXCEPTIONS'
});
const policy=approved.getDailyInputPolicyV1();
assert.equal(policy.enabled,true,'Exact owner-approved exception plus feature flag, code release and isolated staging enables daily input');
assert.equal(policy.ownerOverride,true);
assert.equal(policy.ownerOverrideSource,'CONFIG');
assert.equal(policy.activationMode,'OWNER_APPROVED_WITH_EXCEPTIONS');
assert.equal(policy.gateStatus,'BLOCKED','Exception does not falsify or rewrite Gate 9.1 status');
assert.deepEqual(Array.from(policy.exceptions),['GATE_9_1_REMAINING_DECISIONS']);
assert.equal(approved.assertDailyInputEnabled_().enabled,true);
const standard=context({DAILY_INPUT_ENABLED:'true',DAILY_INPUT_GATE_9_1:'PASS'});
assert.equal(standard.getDailyInputPolicyV1().enabled,true,'Formal Gate 9.1 PASS retains standard activation');
assert.equal(standard.getDailyInputPolicyV1().activationMode,'STANDARD_GATE');
assert.equal(standard.getDailyInputPolicyV1().ownerOverride,false);
const invalid=context({
 DAILY_INPUT_ENABLED:'true',
 DAILY_INPUT_GATE_9_1:'BLOCKED',
 DAILY_INPUT_OWNER_OVERRIDE:'TRUE'
});
assert.equal(invalid.getDailyInputPolicyV1().enabled,false,'Truthy or approximate override values are not accepted');
assert.ok(invalid.getDailyInputPolicyV1().blockers.includes('DAILY_INPUT_OWNER_OVERRIDE_INVALID'));
const missingFlag=context({
 DAILY_INPUT_GATE_9_1:'BLOCKED',
 DAILY_INPUT_OWNER_OVERRIDE:'APPROVED_WITH_EXCEPTIONS'
});
assert.equal(missingFlag.getDailyInputPolicyV1().enabled,false,'Owner exception cannot bypass the independent feature flag');
assert.ok(missingFlag.getDailyInputPolicyV1().blockers.includes('DAILY_INPUT_FEATURE_FLAG_DISABLED'));
const aliased=context({
 DAILY_INPUT_ENABLED:'true',
 DAILY_INPUT_GATE_9_1:'BLOCKED',
 DAILY_INPUT_OWNER_OVERRIDE:'APPROVED_WITH_EXCEPTIONS'
},{dailyId:'canonical-id'});
assert.equal(aliased.getDailyInputPolicyV1().enabled,false,'Owner exception cannot bypass canonical/staging separation');
assert.ok(aliased.getDailyInputPolicyV1().blockers.includes('DAILY_INPUT_MUST_BE_SEPARATE_FROM_CANONICAL'));
console.log('Daily Input owner-approved exception policy contract passed.');
