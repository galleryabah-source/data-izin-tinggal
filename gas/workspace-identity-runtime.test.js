'use strict';

const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

const source=fs.readFileSync(path.join(__dirname,'Auth.gs'),'utf8');

function makeContext({enforcement='true',email='operator@example.gov.id',domains='example.gov.id'}={}){
  const values={
    INTAL_WORKSPACE_IDENTITY_ENFORCEMENT:enforcement,
    INTAL_WORKSPACE_ALLOWED_DOMAINS:domains
  };
  const context={
    Session:{getActiveUser:()=>({getEmail:()=>email})},
    PropertiesService:{getScriptProperties:()=>({getProperty:key=>Object.hasOwn(values,key)?values[key]:null})}
  };
  vm.runInNewContext(source,context);
  return context;
}

const valid=makeContext();
assert.equal(valid.workspaceIdentityEnforcementEnabledV1_(),true,
  'Workspace identity enforcement is enabled only by the explicit true property');
assert.equal(valid.getCurrentIdentity_(),'operator@example.gov.id',
  'An active principal in the explicitly allowed Workspace domain is accepted');
assert.deepEqual(
  JSON.parse(JSON.stringify(valid.getWorkspaceIdentityV1_())),
  {email:'operator@example.gov.id',domain:'example.gov.id',provider:'GOOGLE_WORKSPACE'},
  'Resolved Workspace identity contains normalized principal and validated domain'
);

const mixedCase=makeContext({email:'Operator@EXAMPLE.GOV.ID'});
assert.equal(mixedCase.getCurrentIdentity_(),'operator@example.gov.id',
  'Workspace principal and domain are normalized before policy comparison');

const blank=makeContext({email:''});
assert.throws(()=>blank.getCurrentIdentity_(),e=>e&&e.message==='UNAUTHENTICATED',
  'Missing active-user email fails closed while Workspace enforcement is enabled');

const external=makeContext({email:'operator@outside.invalid'});
assert.throws(()=>external.getCurrentIdentity_(),e=>e&&e.message==='UNAUTHENTICATED',
  'An identity outside the allowlisted Workspace domains fails closed');

const missingPolicy=makeContext({domains:'  '});
assert.throws(()=>missingPolicy.getCurrentIdentity_(),e=>e&&e.message==='WORKSPACE_DOMAIN_POLICY_MISSING',
  'An empty Workspace domain policy fails closed');

const disabled=makeContext({enforcement:'false',email:'legacy@example.gov.id'});
assert.equal(disabled.getCurrentIdentity_(),'legacy@example.gov.id',
  'Transitional compatibility path remains explicit while enforcement is disabled');

const unexpectedValue=makeContext({enforcement:'TRUE',email:'legacy@example.gov.id'});
assert.equal(unexpectedValue.workspaceIdentityEnforcementEnabledV1_(),false,
  'Unexpected truthy spellings do not activate enforcement');

console.log('Workspace identity runtime contract passed: explicit flag, domain allowlist, normalization, and fail-closed rejection.');
