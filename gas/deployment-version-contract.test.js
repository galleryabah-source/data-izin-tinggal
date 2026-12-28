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
assert.equal(parse('other-deployment @123'), '123','parser extracts a numeric version; deployment ID identity is checked separately');
console.log('Apps Script deployment version parsing contract: PASS');
