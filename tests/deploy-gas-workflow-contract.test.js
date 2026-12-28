'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const workflow = fs.readFileSync(
  path.join(__dirname, '../.github/workflows/deploy-gas.yml'),
  'utf8'
);

// Production deployments must be explicit, manual actions on main.
assert.match(workflow, /workflow_dispatch:\s*\n\s+inputs:\s*\n\s+confirm_production_deploy:/,
  'Manual production dispatch requires an explicit confirmation input');
assert.match(workflow, /confirm_production_deploy:[\s\S]*?required:\s*true[\s\S]*?type:\s*boolean[\s\S]*?default:\s*false/,
  'Production confirmation must be required, boolean, and default false');

const deployMatch = workflow.match(/\n  deploy:\n([\s\S]*?)(?=\n  [A-Za-z0-9_-]+:\n|$)/);
assert.ok(deployMatch, 'Deployment job exists');
const deployJob = deployMatch[1];
assert.match(deployJob, /if:\s*github\.event_name\s*==\s*'workflow_dispatch'/,
  'Deployment job only runs from manual dispatch');
assert.match(deployJob, /github\.ref\s*==\s*'refs\/heads\/main'/,
  'Deployment job is restricted to main');
assert.match(deployJob, /inputs\.confirm_production_deploy\s*==\s*true/,
  'Deployment requires explicit true confirmation');
assert.doesNotMatch(deployJob, /github\.event_name\s*==\s*'push'/,
  'A push event must never directly deploy production');
assert.match(deployJob, /environment:\s*production/,
  'Production environment protection remains attached to deployment');

console.log('Production deployment manual-confirmation contract: PASS');
