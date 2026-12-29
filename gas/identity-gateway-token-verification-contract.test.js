'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');

const cache = new Map();
let claims = {};
let fetchStatus = 200;
let fetchThrows = false;
let responseThrows = false;
let claimsTextOverride = null;
const context = {
  Date,
  Object,
  String,
  Number,
  Error,
  Math,
  JSON,
  encodeURIComponent,
  PropertiesService: { getScriptProperties: () => ({ getProperty: key => key === 'INTAL_GOOGLE_OAUTH_WEB_CLIENT_ID' ? 'test-client-id' : null }) },
  CacheService: { getScriptCache: () => ({
    put: (k,v) => cache.set(k,v),
    get: k => cache.get(k) || null,
    remove: k => cache.delete(k)
  }) },
  LockService: { getScriptLock: () => ({ waitLock(){}, releaseLock(){} }) },
  Utilities: {
    DigestAlgorithm: { SHA_256: 'SHA_256' },
    Charset: { UTF_8: 'UTF_8' },
    computeDigest: (_alg, value) => [...crypto.createHash('sha256').update(String(value)).digest()],
    base64EncodeWebSafe: bytes => Buffer.from(bytes).toString('base64url'),
    getUuid: (() => { let i=0; return () => 'uuid-'+(++i); })()
  },
  UrlFetchApp: { fetch: () => {
    if(fetchThrows)throw new Error('private transport detail');
    return {
      getResponseCode: () => {if(responseThrows)throw new Error('private response detail');return fetchStatus;},
      getContentText: () => claimsTextOverride===null?JSON.stringify(claims):claimsTextOverride
    };
  } }
};
vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(__dirname,'IdentityGatewayCore.gs'),'utf8'),context);

const TEST_INVITATION_DIGEST = 'A'.repeat(43);
const originalIssueNonce = context.issueGoogleIdentityNonceV1_;
const originalVerifyGoogleIdToken = context.verifyGoogleIdTokenV1_;
context.issueGoogleIdentityNonceV1_ = (digest = TEST_INVITATION_DIGEST) => originalIssueNonce(digest);
context.verifyGoogleIdTokenV1_ = (idToken, nonce, digest = TEST_INVITATION_DIGEST) => originalVerifyGoogleIdToken(idToken, nonce, digest);

// Public nonce issuance requires a real, pending invitation and binds the
// nonce cache record to that invitation's SHA-256 digest.
const invitationToken = 'invitation-token-'.padEnd(64,'x');
const invitationDigest = vm.runInContext('identityGatewayDigestV1_('+JSON.stringify(invitationToken)+')',context);
let invitationRows = [[
  'invitation_digest','email','role','display_name','invited_by','created_at','expires_at','redeemed_at','revoked_at'
],[
  invitationDigest,'operator@gmail.com','OPERATOR','Operator','admin-1',
  new Date().toISOString(),new Date(Date.now()+3600000).toISOString(),'',''
]];
context.identityGatewayEnsureStorageV1_ = createIfMissing => {
  assert.equal(createIfMissing,false,'Public sign-in validation must not create or migrate identity storage');
};
context.identityGatewayGetStorageV1_ = () => ({
  getSheetByName: name => name === 'IDENTITY_INVITATIONS'
    ? {getDataRange:()=>({getValues:()=>invitationRows})}
    : null
});
assert.throws(
  () => vm.runInContext('beginGoogleIdentitySignInV1("invalid")',context),
  /INVITATION_TOKEN_INVALID_OR_UNAVAILABLE/
);
const boundNonce = vm.runInContext('beginGoogleIdentitySignInV1('+JSON.stringify(invitationToken)+')',context);
const boundNonceKey = 'INTAL_GID_NONCE_V1_'+invitationDigest;
assert.equal(cache.get(boundNonceKey),vm.runInContext('identityGatewayDigestV1_('+JSON.stringify(boundNonce.nonce)+')',context),'Nonce cache stores a digest in the invitation-specific slot');
assert.equal(cache.size,1,'Only one nonce cache entry is created for this invitation');
const replacementNonce = vm.runInContext('beginGoogleIdentitySignInV1('+JSON.stringify(invitationToken)+')',context);
assert.equal(cache.size,1,'Repeated nonce issuance replaces the invitation slot instead of growing cache entries');
assert.equal(cache.get(boundNonceKey),vm.runInContext('identityGatewayDigestV1_('+JSON.stringify(replacementNonce.nonce)+')',context),'Latest nonce replaces the prior nonce digest');
assert.throws(
  () => vm.runInContext('consumeGoogleIdentityNonceV1_('+JSON.stringify(boundNonce.nonce)+','+JSON.stringify(invitationDigest)+')',context),
  /IDENTITY_NONCE_REPLACED_OR_MISMATCHED/
);
assert.equal(cache.get(boundNonceKey),vm.runInContext('identityGatewayDigestV1_('+JSON.stringify(replacementNonce.nonce)+')',context),'A replaced nonce cannot consume the current invitation slot');
vm.runInContext('consumeGoogleIdentityNonceV1_('+JSON.stringify(replacementNonce.nonce)+','+JSON.stringify(invitationDigest)+')',context);
assert.equal(cache.has(boundNonceKey),false,'Correct invitation-bound nonce consumes the single slot exactly once');

const validInvitationRow = invitationRows[1];
const redeemedInvitationRow = validInvitationRow.slice();
redeemedInvitationRow[7] = new Date().toISOString();
invitationRows = [invitationRows[0], redeemedInvitationRow];
assert.throws(
  () => vm.runInContext('beginGoogleIdentitySignInV1('+JSON.stringify(invitationToken)+')',context),
  /INVITATION_TOKEN_INVALID_OR_UNAVAILABLE/
);
const revokedInvitationRow = validInvitationRow.slice();
revokedInvitationRow[8] = new Date().toISOString();
invitationRows = [invitationRows[0], revokedInvitationRow];
assert.throws(
  () => vm.runInContext('beginGoogleIdentitySignInV1('+JSON.stringify(invitationToken)+')',context),
  /INVITATION_TOKEN_INVALID_OR_UNAVAILABLE/
);
const expiredInvitationRow = validInvitationRow.slice();
expiredInvitationRow[6] = new Date(Date.now()-1000).toISOString();
invitationRows = [invitationRows[0], expiredInvitationRow];
assert.throws(
  () => vm.runInContext('beginGoogleIdentitySignInV1('+JSON.stringify(invitationToken)+')',context),
  /INVITATION_TOKEN_INVALID_OR_UNAVAILABLE/
);
invitationRows = [invitationRows[0], validInvitationRow, validInvitationRow];
assert.throws(
  () => vm.runInContext('beginGoogleIdentitySignInV1('+JSON.stringify(invitationToken)+')',context),
  /INVITATION_TOKEN_INVALID_OR_UNAVAILABLE/
);
invitationRows = [invitationRows[0], validInvitationRow];

const nonceResult = vm.runInContext('issueGoogleIdentityNonceV1_()',context);
assert.equal(nonceResult.expiresIn,300);
const nonce = nonceResult.nonce;
const now = Math.floor(Date.now()/1000);
claims = {iss:'https://accounts.google.com',aud:'test-client-id',exp:String(now+300),iat:String(now),email:'Operator@gmail.com',email_verified:'true',sub:'google-subject-1',nonce};
const identity = vm.runInContext('verifyGoogleIdTokenV1_("opaque-id-token", '+JSON.stringify(nonce)+')',context);
assert.equal(identity.email,'operator@gmail.com');
assert.equal(identity.provider,'GOOGLE');
assert.equal(identity.emailVerified,true);
assert.throws(() => vm.runInContext('verifyGoogleIdTokenV1_("opaque-id-token", '+JSON.stringify(nonce)+')',context),/IDENTITY_NONCE_EXPIRED_OR_REPLAYED/);

const wrongAudience = vm.runInContext('issueGoogleIdentityNonceV1_()',context).nonce;
claims = {...claims,aud:'wrong-client',nonce:wrongAudience};
assert.throws(() => vm.runInContext('verifyGoogleIdTokenV1_("opaque-id-token", '+JSON.stringify(wrongAudience)+')',context),/GOOGLE_ID_TOKEN_AUDIENCE_MISMATCH/);

const wrongNonce = vm.runInContext('issueGoogleIdentityNonceV1_()',context).nonce;
claims = {...claims,aud:'test-client-id',nonce:'not-the-issued-nonce'};
assert.throws(() => vm.runInContext('verifyGoogleIdTokenV1_("opaque-id-token", '+JSON.stringify(wrongNonce)+')',context),/GOOGLE_ID_TOKEN_NONCE_MISMATCH/);

const missingIssuedAtNonce = vm.runInContext('issueGoogleIdentityNonceV1_()',context).nonce;
claims = {iss:'https://accounts.google.com',aud:'test-client-id',exp:String(now+300),email:'operator@gmail.com',email_verified:'true',sub:'google-subject-1',nonce:missingIssuedAtNonce};
assert.throws(() => vm.runInContext('verifyGoogleIdTokenV1_("opaque-id-token", '+JSON.stringify(missingIssuedAtNonce)+')',context),/GOOGLE_ID_TOKEN_EXPIRED_OR_NOT_YET_VALID/);

const missingSubjectNonce = vm.runInContext('issueGoogleIdentityNonceV1_()',context).nonce;
claims = {iss:'https://accounts.google.com',aud:'test-client-id',exp:String(now+300),iat:String(now),email:'operator@gmail.com',email_verified:'true',sub:'',nonce:missingSubjectNonce};
assert.throws(() => vm.runInContext('verifyGoogleIdTokenV1_("opaque-id-token", '+JSON.stringify(missingSubjectNonce)+')',context),/GOOGLE_EMAIL_NOT_VERIFIED/);

const invalidIssuerNonce = vm.runInContext('issueGoogleIdentityNonceV1_()',context).nonce;
claims = {iss:'accounts.google.com.evil.test',aud:'test-client-id',exp:String(now+300),iat:String(now),email:'operator@gmail.com',email_verified:'true',sub:'google-subject-1',nonce:invalidIssuerNonce};
assert.throws(() => vm.runInContext('verifyGoogleIdTokenV1_("opaque-id-token", '+JSON.stringify(invalidIssuerNonce)+')',context),/GOOGLE_ID_TOKEN_ISSUER_INVALID/);
const futureIssuedAtNonce = vm.runInContext('issueGoogleIdentityNonceV1_()',context).nonce;
claims = {iss:'https://accounts.google.com',aud:'test-client-id',exp:String(now+600),iat:String(now+120),email:'operator@gmail.com',email_verified:'true',sub:'google-subject-1',nonce:futureIssuedAtNonce};
assert.throws(() => vm.runInContext('verifyGoogleIdTokenV1_("opaque-id-token", '+JSON.stringify(futureIssuedAtNonce)+')',context),/GOOGLE_ID_TOKEN_EXPIRED_OR_NOT_YET_VALID/);
const unverifiedEmailNonce = vm.runInContext('issueGoogleIdentityNonceV1_()',context).nonce;
claims = {iss:'https://accounts.google.com',aud:'test-client-id',exp:String(now+300),iat:String(now),email:'operator@gmail.com',email_verified:'false',sub:'google-subject-1',nonce:unverifiedEmailNonce};
assert.throws(() => vm.runInContext('verifyGoogleIdTokenV1_("opaque-id-token", '+JSON.stringify(unverifiedEmailNonce)+')',context),/GOOGLE_EMAIL_NOT_VERIFIED/);
const retryAfterRejectedClaimsNonce = vm.runInContext('issueGoogleIdentityNonceV1_()',context).nonce;
claims = {iss:'https://accounts.google.com',aud:'wrong-client',exp:String(now+300),iat:String(now),email:'operator@gmail.com',email_verified:'true',sub:'google-subject-1',nonce:retryAfterRejectedClaimsNonce};
assert.throws(() => vm.runInContext('verifyGoogleIdTokenV1_("opaque-id-token", '+JSON.stringify(retryAfterRejectedClaimsNonce)+')',context),/GOOGLE_ID_TOKEN_AUDIENCE_MISMATCH/);
claims = {...claims,aud:'test-client-id'};
assert.equal(vm.runInContext('verifyGoogleIdTokenV1_("opaque-id-token", '+JSON.stringify(retryAfterRejectedClaimsNonce)+').email',context),'operator@gmail.com');
assert.throws(() => vm.runInContext('verifyGoogleIdTokenV1_('+JSON.stringify('x'.repeat(12001))+', '+JSON.stringify(retryAfterRejectedClaimsNonce)+')',context),/GOOGLE_ID_TOKEN_INVALID/);

fetchStatus = 401;
const invalidTokenNonce = vm.runInContext('issueGoogleIdentityNonceV1_()',context).nonce;
assert.throws(() => vm.runInContext('verifyGoogleIdTokenV1_("bad-token", '+JSON.stringify(invalidTokenNonce)+')',context),/GOOGLE_ID_TOKEN_INVALID/);

fetchThrows = true;
const transportFailureNonce = vm.runInContext('issueGoogleIdentityNonceV1_()',context).nonce;
assert.throws(
  () => vm.runInContext('verifyGoogleIdTokenV1_("opaque-id-token", '+JSON.stringify(transportFailureNonce)+')',context),
  error => error.message === 'GOOGLE_ID_TOKEN_VERIFICATION_UNAVAILABLE' && !error.message.includes('private')
);
assert.equal(cache.get('INTAL_GID_NONCE_V1_'+TEST_INVITATION_DIGEST),vm.runInContext('identityGatewayDigestV1_('+JSON.stringify(transportFailureNonce)+')',context),
  'A transient tokeninfo transport failure does not consume the one-time nonce');
fetchThrows = false;

responseThrows = true;
const responseFailureNonce = vm.runInContext('issueGoogleIdentityNonceV1_()',context).nonce;
assert.throws(
  () => vm.runInContext('verifyGoogleIdTokenV1_("opaque-id-token", '+JSON.stringify(responseFailureNonce)+')',context),
  /GOOGLE_ID_TOKEN_VERIFICATION_UNAVAILABLE/
);
responseThrows = false;

fetchStatus = 200;
claimsTextOverride = '<html>upstream error</html>';
const malformedClaimsNonce = vm.runInContext('issueGoogleIdentityNonceV1_()',context).nonce;
assert.throws(
  () => vm.runInContext('verifyGoogleIdTokenV1_("opaque-id-token", '+JSON.stringify(malformedClaimsNonce)+')',context),
  /GOOGLE_ID_TOKEN_CLAIMS_INVALID/
);
claimsTextOverride = null;
console.log('Identity Gateway token verification contract passed.');
