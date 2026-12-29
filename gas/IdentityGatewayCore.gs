/**
 * Personal Gmail Identity Gateway — server-side Google ID token verification.
 *
 * Foundation only: public challenge/exchange RPCs and per-RPC session transport
 * are deliberately not enabled until the complete cutover is ready.
 * Never log ID tokens, nonces, or session credentials.
 */
const IDENTITY_GATEWAY_V1_ = Object.freeze({
  CLIENT_ID_PROPERTY: 'INTAL_GOOGLE_OAUTH_WEB_CLIENT_ID',
  NONCE_PREFIX: 'INTAL_GID_NONCE_V1_',
  NONCE_TTL_SECONDS: 300,
  TOKENINFO_URL: 'https://oauth2.googleapis.com/tokeninfo'
});

function identityGatewayDigestV1_(value) {
  const bytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    String(value),
    Utilities.Charset.UTF_8
  );
  return Utilities.base64EncodeWebSafe(bytes).replace(/=+$/g, '');
}

function issueGoogleIdentityNonceV1_() {
  const nonce = Utilities.getUuid() + '.' + Utilities.getUuid();
  const key = IDENTITY_GATEWAY_V1_.NONCE_PREFIX + identityGatewayDigestV1_(nonce);
  CacheService.getScriptCache().put(key, '1', IDENTITY_GATEWAY_V1_.NONCE_TTL_SECONDS);
  return { nonce, expiresIn: IDENTITY_GATEWAY_V1_.NONCE_TTL_SECONDS };
}

function consumeGoogleIdentityNonceV1_(nonce) {
  const value = String(nonce || '');
  if (!value || value.length > 256) throw new Error('IDENTITY_NONCE_INVALID');
  const cache = CacheService.getScriptCache();
  const key = IDENTITY_GATEWAY_V1_.NONCE_PREFIX + identityGatewayDigestV1_(value);
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    if (cache.get(key) !== '1') throw new Error('IDENTITY_NONCE_EXPIRED_OR_REPLAYED');
    cache.remove(key);
  } finally {
    lock.releaseLock();
  }
}

function verifyGoogleIdTokenV1_(idToken, expectedNonce) {
  const token = String(idToken || '');
  if (!token || token.length > 12000) throw new Error('GOOGLE_ID_TOKEN_INVALID');
  const clientId = String(PropertiesService.getScriptProperties()
    .getProperty(IDENTITY_GATEWAY_V1_.CLIENT_ID_PROPERTY) || '').trim();
  if (!clientId) throw new Error('GOOGLE_OAUTH_WEB_CLIENT_ID_NOT_CONFIGURED');

  let response;
  try {
    response = UrlFetchApp.fetch(
      IDENTITY_GATEWAY_V1_.TOKENINFO_URL + '?id_token=' + encodeURIComponent(token),
      { method: 'get', muteHttpExceptions: true }
    );
  } catch (error) {
    throw new Error('GOOGLE_ID_TOKEN_VERIFICATION_UNAVAILABLE');
  }
  if (response.getResponseCode() !== 200) throw new Error('GOOGLE_ID_TOKEN_INVALID');

  let claims;
  try { claims = JSON.parse(response.getContentText()); }
  catch (error) { throw new Error('GOOGLE_ID_TOKEN_CLAIMS_INVALID'); }

  const issuer = String(claims.iss || '');
  const audience = String(claims.aud || '');
  const expiresAt = Number(claims.exp || 0);
  const issuedAt = Number(claims.iat || 0);
  const now = Math.floor(Date.now() / 1000);
  const email = String(claims.email || '').trim().toLowerCase();
  const emailVerified = claims.email_verified === true || claims.email_verified === 'true';

  if (audience !== clientId) throw new Error('GOOGLE_ID_TOKEN_AUDIENCE_MISMATCH');
  if (issuer !== 'https://accounts.google.com' && issuer !== 'accounts.google.com') {
    throw new Error('GOOGLE_ID_TOKEN_ISSUER_INVALID');
  }
  if (!expiresAt || expiresAt <= now || (issuedAt && issuedAt > now + 60)) {
    throw new Error('GOOGLE_ID_TOKEN_EXPIRED_OR_NOT_YET_VALID');
  }
  if (!emailVerified || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('GOOGLE_EMAIL_NOT_VERIFIED');
  }
  if (!expectedNonce || String(claims.nonce || '') !== String(expectedNonce)) {
    throw new Error('GOOGLE_ID_TOKEN_NONCE_MISMATCH');
  }

  // Consume only after every signed claim has passed validation.
  consumeGoogleIdentityNonceV1_(expectedNonce);
  return Object.freeze({
    provider: 'GOOGLE',
    subject: String(claims.sub || ''),
    email,
    emailVerified: true
  });
}

const IDENTITY_SESSION_V1_ = Object.freeze({
  SESSION_SHEET: 'IDENTITY_SESSIONS',
  INVITE_SHEET: 'IDENTITY_INVITATIONS',
  SESSION_TTL_SECONDS: 8 * 60 * 60,
  INVITE_TTL_SECONDS: 48 * 60 * 60,
  TOKEN_BYTES: 32
});

function identityGatewayRandomTokenV1_() {
  // UUID entropy is generated server-side; hash at rest and never return stored digests.
  return Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
}

function identityGatewayEnsureStorageV1_() {
  const ss = getDb_();
  const schemas = {
    IDENTITY_SESSIONS: ['session_digest','user_id','email','google_subject','issued_at','expires_at','revoked_at','last_seen_at'],
    IDENTITY_INVITATIONS: ['invitation_digest','email','role','display_name','invited_by','created_at','expires_at','redeemed_at','revoked_at']
  };
  Object.keys(schemas).forEach(name => {
    let sh = ss.getSheetByName(name);
    if (!sh) sh = ss.insertSheet(name);
    if (sh.getLastRow() === 0) {
      sh.getRange(1,1,1,schemas[name].length).setValues([schemas[name]]);
      sh.setFrozenRows(1);
    }
    const header = sh.getRange(1,1,1,schemas[name].length).getValues()[0].map(String);
    if (header.join('|') !== schemas[name].join('|')) throw new Error('IDENTITY_STORAGE_SCHEMA_INVALID:' + name);
  });
  return schemas;
}

function identityGatewayFindUserByEmailV1_(email) {
  const sh = getDb_().getSheetByName(SHEETS.USERS);
  const values = sh.getDataRange().getValues();
  if (!values.length) throw new Error('USERS_SCHEMA_INVALID');
  const headers = values[0].map(String);
  const emailIndex = headers.indexOf('email');
  const statusIndex = headers.indexOf('status');
  const matches = values.slice(1).filter(row => String(row[emailIndex] || '').trim().toLowerCase() === email);
  if (matches.length > 1) throw new Error('USER_EMAIL_AMBIGUOUS');
  if (!matches.length) return null;
  const row = matches[0];
  return {
    userId: String(row[headers.indexOf('user_id')] || ''),
    email,
    displayName: String(row[headers.indexOf('display_name')] || ''),
    role: String(row[headers.indexOf('role')] || '').toUpperCase(),
    status: String(row[statusIndex] || '').toUpperCase()
  };
}

function identityGatewayIssueSessionV1_(identity) {
  if (!identity || !identity.email || !identity.subject) throw new Error('IDENTITY_REQUIRED');
  const user = identityGatewayFindUserByEmailV1_(identity.email);
  if (!user || user.status !== 'ACTIVE') throw new Error('USER_NOT_ACTIVE');
  const rawToken = identityGatewayRandomTokenV1_();
  const digest = identityGatewayDigestV1_(rawToken);
  const now = new Date();
  const expires = new Date(now.getTime() + IDENTITY_SESSION_V1_.SESSION_TTL_SECONDS * 1000);
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    identityGatewayEnsureStorageV1_();
    const sh = getDb_().getSheetByName(IDENTITY_SESSION_V1_.SESSION_SHEET);
    sh.appendRow([digest,user.userId,user.email,String(identity.subject),now.toISOString(),expires.toISOString(),'',now.toISOString()]);
  } finally {
    lock.releaseLock();
  }
  return { token: rawToken, expiresAt: expires.toISOString(), user: {userId:user.userId,email:user.email,displayName:user.displayName,role:user.role} };
}

function identityGatewayResolveSessionV1_(rawToken) {
  const token = String(rawToken || '');
  if (!token || token.length > 256) throw new Error('SESSION_INVALID');
  identityGatewayEnsureStorageV1_();
  const digest = identityGatewayDigestV1_(token);
  const sh = getDb_().getSheetByName(IDENTITY_SESSION_V1_.SESSION_SHEET);
  const values = sh.getDataRange().getValues();
  const matches = values.slice(1).filter(row => String(row[0]) === digest);
  if (matches.length !== 1) throw new Error('SESSION_INVALID');
  const row = matches[0];
  const now = Date.now();
  if (row[6]) throw new Error('SESSION_REVOKED');
  const expiresAt = Date.parse(String(row[5] || ''));
  if (!Number.isFinite(expiresAt) || expiresAt <= now) throw new Error('SESSION_EXPIRED');
  const user = identityGatewayFindUserByEmailV1_(String(row[2] || '').toLowerCase());
  if (!user || user.status !== 'ACTIVE' || user.userId !== String(row[1])) throw new Error('SESSION_USER_INACTIVE');
  return {userId:user.userId,email:user.email,role:user.role,permissions:getRolePermissions_(user.role),googleSubject:String(row[3] || '')};
}

function identityGatewayRevokeSessionV1_(rawToken, actorUserId) {
  const token = String(rawToken || '');
  if (!token || token.length > 256) throw new Error('SESSION_INVALID');
  const digest = identityGatewayDigestV1_(token);
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    identityGatewayEnsureStorageV1_();
    const sh = getDb_().getSheetByName(IDENTITY_SESSION_V1_.SESSION_SHEET);
    const values = sh.getDataRange().getValues();
    const matches = [];
    values.slice(1).forEach((row,index) => { if (String(row[0]) === digest) matches.push(index + 2); });
    if (matches.length !== 1) throw new Error('SESSION_INVALID');
    const now = new Date().toISOString();
    sh.getRange(matches[0],7).setValue(now);
    return {ok:true,revokedAt:now};
  } finally {
    lock.releaseLock();
  }
}
