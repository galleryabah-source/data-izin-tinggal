'use strict';
const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const fs=require('node:fs');
const workflow=fs.readFileSync('.github/workflows/deploy-gas.yml','utf8');
const rollbackWorkflow=fs.readFileSync('.github/workflows/rollback-gas.yml','utf8');
const match=workflow.match(/sed -nE '([^']+)'/);
const rollbackMatch=rollbackWorkflow.match(/sed -nE '([^']+)'/);
assert(match,'deployment workflow must expose a single-quoted sed expression for version parsing');
assert(rollbackMatch,'rollback workflow must expose a single-quoted sed expression for version parsing');
assert.equal(rollbackMatch[1],match[1],'deployment and rollback must use the same version parser');
const expression=match[1];
function parse(line){
  const result=spawnSync('sed',['-nE',expression],{input:line,encoding:'utf8'});
  assert.equal(result.status,0,result.stderr);
  return result.stdout.trim();
}
assert.equal(parse('- AKfycbProductionDeployment @123'), '123','numeric immutable version is extracted from a clasp deployment mapping');
assert.equal(parse('AKfycbProductionDeployment @7 '), '7','version extraction accepts trailing whitespace');
assert.equal(parse('AKfycbProductionDeployment @abc'), '','non-numeric version is rejected');
assert.equal(parse('AKfycbProductionDeployment'), '','mapping without a version is rejected');
assert.equal(parse('other-deployment @123'), '123','version parser extracts a numeric version from a prefiltered exact-ID line');
const exactIdMatcher = "$2 == id { print }";
assert(workflow.includes(`awk -v id="$APPS_SCRIPT_DEPLOYMENT_ID" '$2 == id { print }'`),'deployment must match the complete deployment ID field');
assert(rollbackWorkflow.includes(`awk -v id="$APPS_SCRIPT_DEPLOYMENT_ID" '$2 == id { print }'`),'rollback must match the complete deployment ID field');
function matchingRows(input,id){
  const result=spawnSync('awk',['-v',`id=${id}`,exactIdMatcher],{input,encoding:'utf8'});
  assert.equal(result.status,0,result.stderr);
  return result.stdout.trim().split('\n').filter(Boolean);
}
const sample=[
  '- AKfycbProductionDeployment @123',
  '- AKfycbProductionDeploymentExtra @124',
  '- OtherDeploymentAKfycbProductionDeployment @125'
].join('\n')+'\n';
assert.deepEqual(matchingRows(sample,'AKfycbProductionDeployment'),['- AKfycbProductionDeployment @123'],'deployment ID prefix/suffix collisions must not match');
assert.deepEqual(matchingRows(sample,'MissingDeployment'),[],'missing deployment ID must produce no match');
const versionOne=parse('- AKfycbProductionDeployment @1');
assert.equal(versionOne,'1');
assert.notEqual(parse('- AKfycbProductionDeployment @12'),versionOne,'numeric version comparison must not accept @12 for target 1');
assert(workflow.includes('[ "$deployed_version" = "$APPS_SCRIPT_VERSION" ]'),'post-deploy retry accepts only the exact numeric version');
assert(workflow.includes('printf \'%s\\n\' "$versions" > ../artifacts/versions-before.txt'),'deployment preflight retains the full Apps Script version inventory for owner review');
assert(workflow.includes('versions-before.txt'),'preflight evidence includes version inventory before any capacity failure');
assert(workflow.includes('for attempt in 1 2 3 4 5 6; do') && workflow.includes('sleep 2'),'post-deploy mapping verification retries bounded propagation delay without weakening identity checks');
const parseShellVersion=(mapping)=>{
  const script=String.raw`line="$MAPPING"; printf '%s\n' "$line" | sed -nE 's/.*@([0-9]+)([[:space:]]|$).*/\1/p'`;
  const run=spawnSync('bash',['-c',script],{encoding:'utf8',env:{...process.env,MAPPING:mapping}});
  assert.equal(run.status,0,run.stderr);
  return run.stdout.trim();
};
assert.equal(parseShellVersion('- DeploymentABC @1'),'1','shell parser must extract version 1');
assert.equal(parseShellVersion('- DeploymentABC @12'),'12','shell parser must extract version 12 exactly');
assert.equal(parseShellVersion('- DeploymentABC @123'),'123','shell parser must extract version 123 exactly');
assert.equal(parseShellVersion('- DeploymentABC @1 extra'),'1','shell parser must accept trailing deployment metadata');
assert.equal(parseShellVersion('- DeploymentABC @abc'),'','shell parser must reject nonnumeric versions');
assert(workflow.includes(String.raw`printf '%s\\n'`)===false,'deploy workflow must not contain double-escaped printf format');
assert(rollbackWorkflow.includes(String.raw`printf '%s\\n'`)===false,'rollback workflow must not contain double-escaped printf format');
assert(workflow.includes(String.raw`printf '%s\n'`),'deploy workflow uses a real newline format');
assert.equal(match[1],String.raw`s/.*@([0-9]+)([[:space:]]|$).*/\1/p`,'deploy and rollback use the exact single-backslash sed capture group');
assert(rollbackWorkflow.includes(String.raw`printf '%s\n'`),'rollback workflow uses a real newline format');

assert(rollbackWorkflow.includes('[ "$deployed_version" != "$TARGET_VERSION" ]'),'post-rollback check compares the exact numeric version');
console.log('Apps Script deployment version parsing contract: PASS');
