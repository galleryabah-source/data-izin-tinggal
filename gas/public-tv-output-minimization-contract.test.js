'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = __dirname;
function extractFunction(source, name) {
  const start = source.indexOf('function ' + name + '(');
  assert(start >= 0, 'function exists: ' + name);
  const open = source.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < source.length; i++) {
    if (source[i] === '{') depth++;
    else if (source[i] === '}' && --depth === 0) return source.slice(start, i + 1);
  }
  assert.fail('unclosed function: ' + name);
}

const source = fs.readFileSync(path.join(root, 'PublicTvService.gs'), 'utf8');
const sandbox = {};
for (const name of ['sanitizePublicTvDashboard_', 'sanitizePublicTvMap_']) {
  vm.runInNewContext(extractFunction(source, name) + '\nthis.__fn = ' + name + ';', sandbox);
  const fn = sandbox.__fn;
  const hostile = {
    datasetKey: 'PASSPORT_SERVICE_MONTHLY', rowCount: 2, metric: 'total', grandTotal: 10,
    userEmail: 'private@example.invalid', userId: 'private-user', role: 'ADMIN',
    sessionToken: 'secret', permissions: ['admin.users'],
    monthly: [{ periode: '2026-12', total: 10, rows: 2, email: 'private@example.invalid', rawRow: ['secret'] }],
    offices: [{ kantor_imigrasi: 'KANTOR UJI', total: 10, rows: 2, email: 'private@example.invalid', rawRow: ['secret'] }],
    services: [{ key: 'biasa_24', total: 10, token: 'secret' }],
    filters: { periode: '2026-12', kantor_imigrasi: '', metric: 'total', availablePeriods: ['2026-12'], availableOffices: ['KANTOR UJI'], userEmail: 'private@example.invalid' },
    markers: [{ kantor_imigrasi: 'KANTOR UJI', latitude: -6.9, longitude: 107.6, total: 10, metricValue: 10, rows: 2, email: 'private@example.invalid', source_url: 'https://internal.invalid' }]
  };
  const result = fn(hostile);
  for (const key of ['userEmail','userId','role','sessionToken','permissions','rawRow','token']) {
    assert.equal(Object.prototype.hasOwnProperty.call(result, key), false, name + ' strips top-level ' + key);
  }
  for (const collection of ['monthly','offices','services','markers']) {
    for (const item of result[collection] || []) {
      for (const key of ['email','userEmail','userId','role','sessionToken','permissions','rawRow','token']) {
        assert.equal(Object.prototype.hasOwnProperty.call(item, key), false, name + ' strips nested ' + collection + '.' + key);
      }
    }
  }
  sandbox.__fn = null;
}
console.log('Public TV output minimization projection contract: PASS');
