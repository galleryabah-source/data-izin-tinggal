'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const ui=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const manifest=fs.readFileSync(path.join(__dirname,'RpcManifest.js'),'utf8');
const gateway=fs.readFileSync(path.join(__dirname,'IdentityGatewayCore.gs'),'utf8');
const literalCalls=new Set([
  ...[...ui.matchAll(/\bcall\(\s*['"]([^'"]+)['"]/g)].map(m=>m[1]),
  ...[...ui.matchAll(/\bcallWithTimeout\(\s*['"]([^'"]+)['"]/g)].map(m=>m[1])
]);
const manifestEntries=new Set([...manifest.matchAll(/^\s{2}([A-Za-z0-9_]+):\{/gm)].map(m=>m[1]));
const dispatcherEntries=new Set([...gateway.matchAll(/^\s{4}([A-Za-z0-9_]+):function\(/gm)].map(m=>m[1]));
for(const rpc of literalCalls){
  assert(manifestEntries.has(rpc),'UI RPC must exist in RPC manifest: '+rpc);
  assert(dispatcherEntries.has(rpc),'UI RPC must exist in static Gateway dispatcher: '+rpc);
}
const routeStart=ui.indexOf('function loadBackOfficeRouteDataV1_(');
const routeEnd=ui.indexOf('\nfunction navigateTo(',routeStart);
assert(routeStart>=0&&routeEnd>routeStart,'central route loader exists');
const route=ui.slice(routeStart,routeEnd);
for(const permission of [...route.matchAll(/permission:'([^']+)'/g)].map(m=>m[1])){
  const assignable=manifest.includes("permission:'"+permission+"'");
  assert(assignable,'route permission is represented by at least one protected RPC: '+permission);
}
console.log('Navigation-to-RPC integration contract: PASS ('+literalCalls.size+' literal RPCs)');
