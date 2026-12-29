'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const start=html.indexOf("const INTAL_GATEWAY_SESSION_KEY_V1=");
const end=html.indexOf("async function submitIdentityInvitationV1()",start);
assert(start>=0&&end>start,'Gateway browser credential block exists');
const block=html.slice(start,end);
assert.match(block,/window\.sessionStorage\.getItem\(INTAL_GATEWAY_SESSION_KEY_V1\)/,
  'Session credential is read from tab-scoped sessionStorage');
assert.match(block,/window\.sessionStorage\.setItem\(INTAL_GATEWAY_SESSION_KEY_V1,token\)/,
  'Session credential is stored in tab-scoped sessionStorage');
assert.match(block,/window\.sessionStorage\.removeItem\(INTAL_GATEWAY_SESSION_KEY_V1\)/,
  'Session credential is cleared from tab-scoped sessionStorage');
assert.doesNotMatch(block,/localStorage/,
  'Gateway credentials are never stored in persistent localStorage');
assert.doesNotMatch(block,/console\s*\.\s*(?:log|info|warn|error)\s*\(/,
  'Gateway block does not log credentials or authentication material');
assert.match(block,/google\.accounts\.id\.initialize\(\{client_id:config\.clientId,nonce:INTAL_GATEWAY_NONCE_V1/,
  'Google Identity Services receives the server-issued nonce');
assert.match(block,/call\('redeemGoogleInvitationV1',invitationToken,response\.credential,INTAL_GATEWAY_NONCE_V1\)/,
  'Google ID token, invitation token, and nonce are sent only to the redemption RPC');
assert.match(block,/INTAL_GATEWAY_NONCE_V1='';\s*if\(host\)host\.innerHTML='';\s*showGatewayLoginV1\('Memeriksa undangan/,
  'Changing an invitation clears any stale nonce and sign-in button before validation');
assert.match(block,/call\('beginGoogleIdentitySignInV1',invitationToken\)/,
  'A sign-in nonce is requested only after the browser supplies an invitation token');
assert.match(block,/Masukkan token undangan terlebih dahulu\. Nonce login hanya diterbitkan untuk undangan yang masih berlaku\./,
  'The login UI explains that a valid invitation is required before Google sign-in');
assert.match(block,/setGatewaySessionV1\(result\.session\)/,
  'Browser stores only the server-issued session after successful redemption');
assert.match(block,/INTAL_GATEWAY_NONCE_V1='';/,
  'Successful redemption clears the in-memory nonce');
assert.match(block,/channel\.postMessage\(\{type:'session-ended',reason:String\(reason\|\|'ended'\)\}\)/,
  'Cross-tab logout broadcasts only a termination signal, never a credential');
assert.doesNotMatch(block,/location\.(?:href|search|hash)\s*=.*(?:token|nonce|credential)/i,
  'Credentials are not placed in browser navigation URLs');
console.log('Identity Gateway browser credential handling contract: PASS');
