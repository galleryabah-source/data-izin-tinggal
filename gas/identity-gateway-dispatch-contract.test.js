'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = __dirname;
const core = fs.readFileSync(path.join(root, 'IdentityGatewayCore.gs'), 'utf8');
const manifest = fs.readFileSync(path.join(root, 'RpcManifest.js'), 'utf8');
const ui = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

const entries = [...manifest.matchAll(/^\s{2}([A-Za-z0-9_]+):\{access:'([^']+)'(?:,permission:([^}]+))?\}/gm)]
  .map(match => ({ name: match[1], access: match[2] }));
assert(entries.length > 0, 'RPC manifest entries are parsed');

const dispatchStart = core.indexOf('const handlers = Object.freeze({');
const dispatchEnd = core.indexOf('\n  });', dispatchStart);
assert(dispatchStart >= 0 && dispatchEnd > dispatchStart, 'Static handler registry exists');
const dispatchSource = core.slice(dispatchStart, dispatchEnd);
const handlers = new Set([...dispatchSource.matchAll(/^\s{4}([A-Za-z0-9_]+):function/gm)].map(match => match[1]));

const intentionallyNotDispatched = new Set([
  'doGet',
  'getWorkspaceIdentityUatProbeV1',
  'identityGatewayDispatchRpcV1'
]);
const expectedHandlers = entries.filter(entry => !intentionallyNotDispatched.has(entry.name));
const missing = expectedHandlers.filter(entry => !handlers.has(entry.name)).map(entry => entry.name);
const extra = [...handlers].filter(name => !entries.some(entry => entry.name === name));
assert.deepEqual(missing, [], 'Every dispatchable manifest RPC has a static handler');
assert.deepEqual(extra, [], 'Static handler registry contains no unclassified RPC');

const publicStart = ui.indexOf('const INTAL_GATEWAY_PUBLIC_RPC_V1=Object.freeze(new Set([');
const publicEnd = ui.indexOf(']));', publicStart);
assert(publicStart >= 0 && publicEnd > publicStart, 'Browser public RPC allowlist exists');
const publicSource = ui.slice(publicStart, publicEnd);
const publicNames = new Set([...publicSource.matchAll(/'([A-Za-z0-9_]+)'/g)].map(match => match[1]));
const expectedPublic = entries
  .filter(entry => ['public_read_only', 'public_onboarding', 'stateless_validation'].includes(entry.access))
  .map(entry => entry.name)
  .sort();
assert.deepEqual([...publicNames].sort(), expectedPublic, 'Browser direct-call allowlist exactly matches manifest public/stateless RPCs');

const callStart = ui.indexOf('function call(fn,...args){');
const callEnd = ui.indexOf('\nlet INTAL_GATEWAY_NONCE_V1', callStart);
assert(callStart >= 0 && callEnd > callStart, 'Central browser RPC helper exists');
const callSource = ui.slice(callStart, callEnd);
assert(callSource.includes('if(token)return callGatewayV1(fn,...args);'), 'Authenticated browser calls always use the gateway');
assert(callSource.includes('if(INTAL_GATEWAY_PUBLIC_RPC_V1.has(String(fn)))return callPublicRpcV1(fn,...args);'), 'Unauthenticated browser calls are restricted to the public allowlist');
assert(callSource.includes("return Promise.reject(new Error('GATEWAY_SESSION_REQUIRED'));"), 'Unauthenticated protected calls fail closed');

const authorizeAt = core.indexOf('function identityGatewayAuthorizeRpcV1_(');
const dispatchAt = core.indexOf('function identityGatewayDispatchRpcV1(');
const dispatchBody = core.slice(dispatchAt, core.indexOf('\nfunction adminCreateInvitationV1(', dispatchAt));
assert(authorizeAt >= 0 && dispatchAt > authorizeAt, 'Server authorization and dispatcher exist');
assert(dispatchBody.indexOf('identityGatewayAuthorizeRpcV1_(sessionToken,name)') >= 0, 'Dispatcher authorizes each RPC using its manifest policy');
assert(dispatchBody.indexOf('identityGatewayAuthorizeRpcV1_(sessionToken,name)') < dispatchBody.indexOf('return handler.apply(null,argv);'), 'Authorization happens before handler invocation');
assert(dispatchBody.includes('Object.prototype.hasOwnProperty.call(handlers,name)'), 'Dispatcher resolves handlers only from its static own-property registry');
assert(dispatchBody.indexOf('identityGatewayValidateRpcArgumentsV1_(name,argv)') > dispatchBody.indexOf('identityGatewayAuthorizeRpcV1_(sessionToken,name)'), 'Argument contracts run after authorization');
assert(dispatchBody.indexOf('identityGatewayValidateRpcArgumentsV1_(name,argv)') < dispatchBody.indexOf('return handler.apply(null,argv);'), 'Argument contracts run before handler invocation');


const publicTv = fs.readFileSync(path.join(root, 'PublicTvService.gs'), 'utf8');
const mpasporQuota = fs.readFileSync(path.join(root, 'MpasporQuotaService.gs'), 'utf8');
const publicEndpoints = [
  'getPublicTvResidenceDashboard',
  'getPublicTvPassportDashboard',
  'getPublicTvResidenceMap',
  'getPublicTvPassportMap',
  'getPublicTvRunningTexts',
  'getPublicTvAnalyticalRunningTexts',
  'getPublicTvPassportYoYContext',
  'getPublicTvPassportServiceYoYContext',
  'getPublicTvPassportOfficeYoYContext',
  'getPublicTvServicePoints'
];
function extractFunction(source, name) {
  const start = source.indexOf('function ' + name + '(');
  assert(start >= 0, 'Public endpoint exists: ' + name);
  const open = source.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < source.length; i++) {
    if (source[i] === '{') depth++;
    else if (source[i] === '}' && --depth === 0) return source.slice(start, i + 1);
  }
  assert.fail('Unclosed public endpoint: ' + name);
}
for (const name of publicEndpoints) {
  const body = extractFunction(publicTv, name);
  const mutationMethods = ['.setValue(','.setValues(','.appendRow(','.insertRow(','.deleteRow(','.insertSheet(','.deleteSheet(','.clearContent(','.clear(','.deleteCells('];
  for (const method of mutationMethods) {
    assert.equal(body.includes(method), false, name + ' must not call spreadsheet mutation method ' + method);
  }
  const protectedMutations = ['adminCreateUser(','adminCreateInvitationV1(','commitImport(','submitDailyInput(','saveDailyDraft(','closePeriod(','reopenPeriod('];
  for (const method of protectedMutations) {
    assert.equal(body.includes(method), false, name + ' must not invoke protected mutation RPC ' + method);
  }
}

const publicQuotaBody = extractFunction(mpasporQuota, 'getPublicTvMpasporQuota');
for (const method of ['.setValue(','.setValues(','.appendRow(','.insertRow(','.deleteRow(','.insertSheet(','.deleteSheet(','.clearContent(','.clear(','.deleteCells(']) {
  assert.equal(publicQuotaBody.includes(method), false, 'getPublicTvMpasporQuota must not call spreadsheet mutation method ' + method);
}
for (const method of ['adminCreateUser(','adminCreateInvitationV1(','commitImport(','submitDailyInput(','saveDailyDraft(','closePeriod(','reopenPeriod(']) {
  assert.equal(publicQuotaBody.includes(method), false, 'getPublicTvMpasporQuota must not invoke protected mutation RPC ' + method);
}
assert(publicQuotaBody.includes('offices:d.offices.map('), 'Public M-Paspor quota exposes an explicit office projection');
assert(publicQuotaBody.includes('markers'), 'Public M-Paspor quota returns its explicit marker projection');
assert.equal(publicQuotaBody.includes('return d;'), false, 'Public M-Paspor quota must not return the internal dashboard object');
assert.equal(publicQuotaBody.includes('office_key:'), false, 'Public M-Paspor markers must not expose internal office keys');
assert.equal(publicQuotaBody.includes('source_url:'), false, 'Public M-Paspor markers must not expose internal source metadata');
assert(publicQuotaBody.includes('address:String(r[ri.address]||\'\')'), 'Public M-Paspor markers retain the public office address needed for map context');

console.log('Identity Gateway dispatch and public read-only boundary contract: PASS');
