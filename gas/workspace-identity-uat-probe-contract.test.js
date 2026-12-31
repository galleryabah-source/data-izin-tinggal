'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'WorkspaceIdentityUat.gs'),'utf8');
const helperStart=source.indexOf('function resolveWorkspaceIdentityUatSpreadsheetIdV1_');
const helperEnd=source.indexOf('\nfunction maskWorkspaceUatEmailV1_',helperStart);
assert(helperStart>=0&&helperEnd>helperStart,'UAT spreadsheet resolver exists');
const helper=source.slice(helperStart,helperEnd);
function run(context){
  vm.createContext(context);
  vm.runInContext(helper,context);
  return context.resolveWorkspaceIdentityUatSpreadsheetIdV1_();
}
{
  const context={identityGatewayStorageContextV1_:()=>({environment:'UAT',spreadsheetId:'trusted-uat-sheet-id-1234567890'}),String};
  assert.equal(run(context),'trusted-uat-sheet-id-1234567890');
}
for(const environment of ['PRODUCTION','UNKNOWN']){
  const context={identityGatewayStorageContextV1_:()=>({environment,spreadsheetId:'canonical-or-unknown-id-1234567890'}),String};
  assert.throws(()=>run(context),/WORKSPACE_IDENTITY_PROBE_UAT_ONLY/);
}
{
  const context={identityGatewayStorageContextV1_:()=>({environment:'UAT',spreadsheetId:''}),String};
  assert.throws(()=>run(context),/WORKSPACE_IDENTITY_PROBE_UAT_ONLY/);
}
assert.match(source,/function getWorkspaceIdentityUatProbeV1\(\)\{\s*const storageContext=identityGatewayStorageContextV1_\(\);\s*if\(storageContext\.environment!=='UAT'\)throw new Error\('WORKSPACE_IDENTITY_PROBE_UAT_ONLY'\)/,
  'The public Apps Script probe entrypoint rejects non-UAT projects before reading identity or storage');
const probeStart=source.indexOf('function getWorkspaceIdentityUatProbeV1(){');
const probeEnd=source.indexOf('\nfunction resolveWorkspaceIdentityUatPrincipalV1_',probeStart);
assert(probeStart>=0&&probeEnd>probeStart,'UAT probe entrypoint can be isolated for runtime contract testing');
{
  let principalReads=0,spreadsheetOpens=0;
  const context={
    identityGatewayStorageContextV1_:()=>({environment:'PRODUCTION',spreadsheetId:null}),
    resolveWorkspaceIdentityUatPrincipalV1_:()=>{principalReads++;return {email:'operator@example.invalid',domain:'example.invalid'};},
    resolveWorkspaceIdentityUatSpreadsheetIdV1_:()=>{throw new Error('SHOULD_NOT_READ_UAT_STORAGE');},
    SpreadsheetApp:{openById:()=>{spreadsheetOpens++;throw new Error('SHOULD_NOT_OPEN_STORAGE');}},
    String,Error
  };
  vm.createContext(context);
  vm.runInContext(source.slice(probeStart,probeEnd),context);
  assert.throws(()=>context.getWorkspaceIdentityUatProbeV1(),/WORKSPACE_IDENTITY_PROBE_UAT_ONLY/);
  assert.equal(principalReads,0,'production invocation is rejected before resolving Workspace principal');
  assert.equal(spreadsheetOpens,0,'production invocation never opens UAT or canonical spreadsheet');
}
assert.doesNotMatch(helper,/INTAL_WORKSPACE_UAT_SPREADSHEET_ID/,
  'The probe must not maintain a second, divergent UAT spreadsheet selector');
console.log('Workspace identity UAT storage binding contract: PASS');
