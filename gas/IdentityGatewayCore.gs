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
