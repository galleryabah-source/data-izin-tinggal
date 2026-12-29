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
assert.equal(cache.get('INTAL_GID_NONCE_V1_'+vm.runInContext('identityGatewayDigestV1_('+JSON.stringify(transportFailureNonce)+')',context)),'1',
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
