'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const blocks=[...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
  .filter(match=>!/\bsrc\s*=/.test(match[1])&&match[2].trim());
assert(blocks.length>0,'At least one inline browser script is present');
for(let i=0;i<blocks.length;i++){
  try{new vm.Script(blocks[i][2],{filename:'index.html:inline-script-'+(i+1)});}
  catch(error){console.error(error.stack);throw new Error('Inline browser script '+(i+1)+' has invalid JavaScript syntax: '+error.message);}
}
assert.match(html,/async function logoutGatewayV1\s*\(/,'Logout handler must be async because it awaits server revocation');
console.log('Inline browser JavaScript syntax contract passed ('+blocks.length+' inline scripts).');
