/**
 * Personal Gmail Identity Gateway — server-side Google ID token verification,
 * invitation redemption, session lifecycle, and per-RPC authorization.
 *
 * Production cutover remains governed by the documented audit gates; code
 * presence or passing source contracts do not establish runtime readiness.
 * Never log ID tokens, nonces, or session credentials.
 */
const IDENTITY_GATEWAY_V1_ = Object.freeze({
  CLIENT_ID_PROPERTY: 'INTAL_GOOGLE_OAUTH_WEB_CLIENT_ID',
  NONCE_PREFIX: 'INTAL_GID_NONCE_V1_',
  NONCE_TTL_SECONDS: 300,
  TOKENINFO_URL: 'https://oauth2.googleapis.com/tokeninfo'
});

/**
 * Public onboarding endpoints. They accept only a one-time invitation flow;
 * they do not expose general user/session administration.
 */
function getGoogleIdentityClientConfigV1() {
  const clientId = String(PropertiesService.getScriptProperties()
    .getProperty(IDENTITY_GATEWAY_V1_.CLIENT_ID_PROPERTY) || '').trim();
  // OAuth Web Client ID is a public identifier, never a client secret.
  return {configured:!!clientId, clientId:clientId || null, provider:'google'};
}

function beginGoogleIdentitySignInV1(invitationToken) {
  const invitationDigest = identityGatewayFindPendingInvitationDigestV1_(invitationToken);
  return issueGoogleIdentityNonceV1_(invitationDigest);
}

function redeemGoogleInvitationV1(invitationToken, idToken, nonce) {
  return identityGatewayRedeemInvitationV1_(invitationToken, idToken, nonce);
}

function identityGatewayDigestV1_(value) {
  const bytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    String(value),
    Utilities.Charset.UTF_8
  );
  return Utilities.base64EncodeWebSafe(bytes).replace(/=+$/g, '');
}

function identityGatewayFindPendingInvitationDigestV1_(invitationToken) {
  const token = String(invitationToken || '');
  if (!token || token.length < 32 || token.length > 256) {
    throw new Error('INVITATION_TOKEN_INVALID_OR_UNAVAILABLE');
  }
  const digest = identityGatewayDigestV1_(token);
  identityGatewayEnsureStorageV1_(false);
  const sheet = identityGatewayGetStorageV1_().getSheetByName(IDENTITY_SESSION_V1_.INVITE_SHEET);
  if (!sheet) throw new Error('INVITATION_TOKEN_INVALID_OR_UNAVAILABLE');
  const rows = sheet.getDataRange().getValues();
  const matches = [];
  rows.slice(1).forEach((row,index) => {
    if (String(row[0] || '') === digest) matches.push(row);
  });
  if (matches.length !== 1) throw new Error('INVITATION_TOKEN_INVALID_OR_UNAVAILABLE');
  const invite = matches[0];
  const expiresAt = Date.parse(String(invite[6] || ''));
  if (invite[7] || invite[8] || !Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
    throw new Error('INVITATION_TOKEN_INVALID_OR_UNAVAILABLE');
  }
  return digest;
}

function issueGoogleIdentityNonceV1_(invitationDigest) {
  const boundDigest = String(invitationDigest || '');
  if (!/^[A-Za-z0-9_-]{43}$/.test(boundDigest)) throw new Error('IDENTITY_NONCE_INVITATION_REQUIRED');
  const nonce = Utilities.getUuid() + '.' + Utilities.getUuid();
  // One outstanding nonce slot per invitation prevents repeated calls with a
  // leaked invitation from filling ScriptCache with unbounded nonce entries.
  const key = IDENTITY_GATEWAY_V1_.NONCE_PREFIX + boundDigest;
  CacheService.getScriptCache().put(key, identityGatewayDigestV1_(nonce), IDENTITY_GATEWAY_V1_.NONCE_TTL_SECONDS);
  return { nonce, expiresIn: IDENTITY_GATEWAY_V1_.NONCE_TTL_SECONDS };
}

function consumeGoogleIdentityNonceV1_(nonce, expectedInvitationDigest) {
  const value = String(nonce || '');
  const boundDigest = String(expectedInvitationDigest || '');
  if (!value || value.length > 256) throw new Error('IDENTITY_NONCE_INVALID');
  if (!/^[A-Za-z0-9_-]{43}$/.test(boundDigest)) throw new Error('IDENTITY_NONCE_INVITATION_REQUIRED');
  const cache = CacheService.getScriptCache();
  const key = IDENTITY_GATEWAY_V1_.NONCE_PREFIX + boundDigest;
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const cachedNonceDigest = cache.get(key);
    if (!cachedNonceDigest) throw new Error('IDENTITY_NONCE_EXPIRED_OR_REPLAYED');
    if (cachedNonceDigest !== identityGatewayDigestV1_(value)) throw new Error('IDENTITY_NONCE_REPLACED_OR_MISMATCHED');
    cache.remove(key);
  } finally {
    lock.releaseLock();
  }
}

function verifyGoogleIdTokenV1_(idToken, expectedNonce, expectedInvitationDigest) {
  const token = String(idToken || '');
  if (!token || token.length > 12000) throw new Error('GOOGLE_ID_TOKEN_INVALID');
  const clientId = String(PropertiesService.getScriptProperties()
    .getProperty(IDENTITY_GATEWAY_V1_.CLIENT_ID_PROPERTY) || '').trim();
  if (!clientId) throw new Error('GOOGLE_OAUTH_WEB_CLIENT_ID_NOT_CONFIGURED');

  let responseCode, responseText;
  try {
    const response = UrlFetchApp.fetch(
      IDENTITY_GATEWAY_V1_.TOKENINFO_URL + '?id_token=' + encodeURIComponent(token),
      { method: 'get', muteHttpExceptions: true }
    );
    responseCode = response.getResponseCode();
    if (responseCode === 200) responseText = response.getContentText();
  } catch (error) {
    // Never propagate transport/HTTPResponse internals into browser-visible errors.
    throw new Error('GOOGLE_ID_TOKEN_VERIFICATION_UNAVAILABLE');
  }
  if (responseCode !== 200) throw new Error('GOOGLE_ID_TOKEN_INVALID');

  let claims;
  try {
    claims = JSON.parse(responseText);
    if (!claims || typeof claims !== 'object' || Array.isArray(claims)) {
      throw new Error('CLAIMS_OBJECT_REQUIRED');
    }
  } catch (error) {
    throw new Error('GOOGLE_ID_TOKEN_CLAIMS_INVALID');
  }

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
  if (!expiresAt || !issuedAt || expiresAt <= now || issuedAt > now + 60 || issuedAt > expiresAt || (expiresAt - issuedAt) > 7200) {
    throw new Error('GOOGLE_ID_TOKEN_EXPIRED_OR_NOT_YET_VALID');
  }
  if (!emailVerified || !String(claims.sub || '').trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('GOOGLE_EMAIL_NOT_VERIFIED');
  }
  if (!expectedNonce || String(claims.nonce || '') !== String(expectedNonce)) {
    throw new Error('GOOGLE_ID_TOKEN_NONCE_MISMATCH');
  }

  // Consume only after every signed claim has passed validation.
  consumeGoogleIdentityNonceV1_(expectedNonce, expectedInvitationDigest);
  return Object.freeze({
    provider: 'GOOGLE',
    subject: String(claims.sub || ''),
    email,
    emailVerified: true
  });
}

const IDENTITY_STORAGE_V1_ = Object.freeze({
  PRODUCTION_SCRIPT_ID_PROPERTY: 'INTAL_PRODUCTION_SCRIPT_ID',
  UAT_SCRIPT_ID_PROPERTY: 'INTAL_UAT_SCRIPT_ID',
  UAT_SPREADSHEET_PROPERTY: 'INTAL_UAT_SPREADSHEET_ID'
});

/**
 * Select identity storage by immutable Apps Script project identity.
 * UAT must be a separate Apps Script project, not another deployment of
 * the production project. No browser argument can select an environment.
 */
function identityGatewayStorageContextV1_() {
  const props = PropertiesService.getScriptProperties();
  const productionScriptId = String(props.getProperty(IDENTITY_STORAGE_V1_.PRODUCTION_SCRIPT_ID_PROPERTY) || '').trim();
  const uatScriptId = String(props.getProperty(IDENTITY_STORAGE_V1_.UAT_SCRIPT_ID_PROPERTY) || '').trim();
  const uatSpreadsheetId = String(props.getProperty(IDENTITY_STORAGE_V1_.UAT_SPREADSHEET_PROPERTY) || '').trim();
  let currentScriptId = '';
  try {
    currentScriptId = String(ScriptApp.getScriptId() || '').trim();
  } catch (error) {
    throw new Error('IDENTITY_SCRIPT_CONTEXT_UNAVAILABLE');
  }
  if (!currentScriptId) throw new Error('IDENTITY_SCRIPT_CONTEXT_UNAVAILABLE');
  if (!productionScriptId || !uatScriptId) throw new Error('IDENTITY_SCRIPT_CONTEXT_NOT_CONFIGURED');
  if (productionScriptId === uatScriptId) throw new Error('IDENTITY_SCRIPT_CONTEXT_AMBIGUOUS');
  if (currentScriptId === uatScriptId) {
    const canonicalId = String(props.getProperty('SPREADSHEET_ID') || '').trim();
    if (!uatSpreadsheetId || !/^[a-zA-Z0-9_-]{20,}$/.test(uatSpreadsheetId) ||
        !canonicalId || uatSpreadsheetId === canonicalId) {
      throw new Error('IDENTITY_UAT_STORAGE_NOT_ISOLATED');
    }
    return {environment:'UAT', spreadsheetId:uatSpreadsheetId, scriptId:currentScriptId};
  }
  if (currentScriptId === productionScriptId) {
    return {environment:'PRODUCTION', spreadsheetId:null, scriptId:currentScriptId};
  }
  throw new Error('IDENTITY_SCRIPT_CONTEXT_UNKNOWN');
}

function identityGatewayGetStorageV1_() {
  const context = identityGatewayStorageContextV1_();
  if (context.environment === 'UAT') {
    const spreadsheet = SpreadsheetApp.openById(context.spreadsheetId);
    if (!spreadsheet || String(spreadsheet.getId()) !== context.spreadsheetId) {
      throw new Error('IDENTITY_UAT_STORAGE_UNAVAILABLE');
    }
    return spreadsheet;
  }
  return getDb_();
}

const IDENTITY_SESSION_V1_ = Object.freeze({
  SESSION_SHEET: 'IDENTITY_SESSIONS',
  INVITE_SHEET: 'IDENTITY_INVITATIONS',
  SESSION_TTL_SECONDS: 8 * 60 * 60,
  SESSION_IDLE_TTL_SECONDS: 30 * 60,
  SESSION_TOUCH_INTERVAL_SECONDS: 5 * 60,
  INVITE_TTL_SECONDS: 48 * 60 * 60,
  TOKEN_BYTES: 32
});

function identityGatewayRandomTokenV1_() {
  // UUID entropy is generated server-side; hash at rest and never return stored digests.
  return Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
}

function identityGatewayEnsureStorageV1_(createIfMissing) {
  const allowCreate = createIfMissing !== false;
  const storageContext = identityGatewayStorageContextV1_();
  const ss = identityGatewayGetStorageV1_();
  if (storageContext.environment === 'UAT') {
    // UAT is fixture-only: never create or migrate user/permission authority.
    const users = ss.getSheetByName(SHEETS.USERS);
    const permissions = ss.getSheetByName(SHEETS.PERMISSIONS);
    if (!users || !permissions || users.getLastRow() < 1 || permissions.getLastRow() < 1) {
      throw new Error('IDENTITY_UAT_FIXTURES_NOT_INITIALIZED');
    }
    const userHeaders = users.getRange(1,1,1,users.getLastColumn()).getValues()[0].map(String);
    const permissionHeaders = permissions.getRange(1,1,1,permissions.getLastColumn()).getValues()[0].map(String);
    if (['user_id','email','display_name','role','status'].some(key => userHeaders.indexOf(key) < 0) ||
        ['role','permission'].some(key => permissionHeaders.indexOf(key) < 0)) {
      throw new Error('IDENTITY_UAT_FIXTURE_SCHEMA_INVALID');
    }
  }
  const schemas = {
    IDENTITY_SESSIONS: ['session_digest','user_id','email','google_subject','issued_at','expires_at','revoked_at','last_seen_at'],
    IDENTITY_INVITATIONS: ['invitation_digest','email','role','display_name','invited_by','created_at','expires_at','redeemed_at','revoked_at']
  };
  Object.keys(schemas).forEach(name => {
    let sh = ss.getSheetByName(name);
    if (!sh && !allowCreate) throw new Error('IDENTITY_STORAGE_NOT_INITIALIZED:' + name);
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
  const sh = identityGatewayGetStorageV1_().getSheetByName(SHEETS.USERS);
  if (!sh) throw new Error('USERS_SCHEMA_INVALID');
  const values = sh.getDataRange().getValues();
  if (!values.length) throw new Error('USERS_SCHEMA_INVALID');
  const headers = values[0].map(String);
  const required = ['user_id','email','display_name','role','status'];
  if (required.some(column => headers.indexOf(column) < 0)) throw new Error('USERS_SCHEMA_INVALID');
  const userIdIndex = headers.indexOf('user_id');
  const emailIndex = headers.indexOf('email');
  const displayNameIndex = headers.indexOf('display_name');
  const roleIndex = headers.indexOf('role');
  const statusIndex = headers.indexOf('status');
  const matches = values.slice(1).filter(row => String(row[emailIndex] || '').trim().toLowerCase() === email);
  if (matches.length > 1) throw new Error('USER_EMAIL_AMBIGUOUS');
  if (!matches.length) return null;
  const row = matches[0];
  const userId = String(row[userIdIndex] || '').trim();
  const role = String(row[roleIndex] || '').trim().toUpperCase();
  const status = String(row[statusIndex] || '').trim().toUpperCase();
  if (!userId || !role || !['ACTIVE','INACTIVE','DISABLED'].includes(status)) {
    throw new Error('USER_IDENTITY_RECORD_INVALID');
  }
  const userIdMatches = values.slice(1).filter(candidate => String(candidate[userIdIndex] || '').trim() === userId);
  if (userIdMatches.length !== 1) throw new Error('USER_IDENTITY_ID_AMBIGUOUS');
  return {
    userId,
    email,
    displayName: String(row[displayNameIndex] || ''),
    role,
    status
  };
}

function identityGatewayIssueSessionV1_(identity) {
  if (!identity || !identity.email || !identity.subject) throw new Error('IDENTITY_REQUIRED');
  const user = identityGatewayFindUserByEmailV1_(identity.email);
  if (!user || user.status !== 'ACTIVE') throw new Error('USER_NOT_ACTIVE');
  const rawToken = identityGatewayRandomTokenV1_();
  const digest = identityGatewayDigestV1_(rawToken);
  let expires;
  let currentUser;
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    identityGatewayEnsureStorageV1_();
    currentUser = identityGatewayFindUserByEmailV1_(identity.email);
    if (!currentUser || currentUser.status !== 'ACTIVE' || currentUser.userId !== user.userId) throw new Error('USER_NOT_ACTIVE');
    const now = new Date();
    expires = new Date(now.getTime() + IDENTITY_SESSION_V1_.SESSION_TTL_SECONDS * 1000);
    const sh = identityGatewayGetStorageV1_().getSheetByName(IDENTITY_SESSION_V1_.SESSION_SHEET);
    sh.appendRow([digest,currentUser.userId,currentUser.email,String(identity.subject),now.toISOString(),expires.toISOString(),'',now.toISOString()]);
  } finally {
    lock.releaseLock();
  }
  return { token: rawToken, expiresAt: expires.toISOString(), user: {userId:currentUser.userId,email:currentUser.email,displayName:currentUser.displayName,role:currentUser.role} };
}

function identityGatewayReadRolePermissionsV1_(role) {
  const storageContext = identityGatewayStorageContextV1_();
  // Production retains the established permission migrations. UAT must use
  // pre-seeded synthetic permission rows and must never mutate canonical setup.
  if (storageContext.environment === 'PRODUCTION') {
    if (typeof ensureDailyPermissionMigration_ === 'function') ensureDailyPermissionMigration_();
    if (typeof ensureBackOfficePermissionMigration_ === 'function') ensureBackOfficePermissionMigration_();
  }
  const normalized = String(role || '').trim().toUpperCase();
  if (!normalized) throw new Error('SESSION_ROLE_INVALID');
  const sh = identityGatewayGetStorageV1_().getSheetByName(SHEETS.PERMISSIONS);
  if (!sh) throw new Error('PERMISSIONS_STORAGE_NOT_INITIALIZED');
  const values = sh.getDataRange().getValues();
  if (!values.length) throw new Error('PERMISSIONS_SCHEMA_INVALID');
  const headers = values[0].map(String);
  const roleIndex = headers.indexOf('role');
  const permissionIndex = headers.indexOf('permission');
  if (roleIndex < 0 || permissionIndex < 0) throw new Error('PERMISSIONS_SCHEMA_INVALID');
  return Array.from(new Set(values.slice(1)
    .filter(row => String(row[roleIndex] || '').trim().toUpperCase() === normalized)
    .map(row => String(row[permissionIndex] || '').trim())
    .filter(Boolean)));
}

function identityGatewayAssertSessionTimelineV1_(issuedAt, expiresAt, lastSeenAt, now) {
  const currentTime = Number(now);
  if (!Number.isFinite(issuedAt) || !Number.isFinite(expiresAt) ||
      !Number.isFinite(lastSeenAt) || !Number.isFinite(currentTime) ||
      issuedAt > currentTime + 60000 || expiresAt <= issuedAt ||
      lastSeenAt < issuedAt || lastSeenAt > currentTime + 60000) {
    throw new Error('SESSION_ACTIVITY_INVALID');
  }
  return true;
}

function identityGatewayTouchSessionV1_(sheet, digest, now) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    // Re-read under the lock: concurrent requests must never write an older
    // activity timestamp over a newer one observed by another request.
    const values = sheet.getDataRange().getValues();
    const matches = [];
    values.slice(1).forEach((row,index) => {
      if (String(row[0]) === digest) matches.push({row,rowNumber:index+2});
    });
    if (matches.length !== 1) throw new Error('SESSION_INVALID');
    const current = matches[0];
    const row = current.row;
    if (row[6]) throw new Error('SESSION_REVOKED');
    const expiresAt = Date.parse(String(row[5] || ''));
    if (!Number.isFinite(expiresAt) || expiresAt <= now) throw new Error('SESSION_EXPIRED');
    const issuedAt = Date.parse(String(row[4] || ''));
    const lastSeenAt = Date.parse(String(row[7] || row[4] || ''));
    identityGatewayAssertSessionTimelineV1_(issuedAt,expiresAt,lastSeenAt,now);
    if (now - lastSeenAt >= IDENTITY_SESSION_V1_.SESSION_IDLE_TTL_SECONDS * 1000) {
      throw new Error('SESSION_IDLE_EXPIRED');
    }
    if (now - lastSeenAt >= IDENTITY_SESSION_V1_.SESSION_TOUCH_INTERVAL_SECONDS * 1000) {
      sheet.getRange(current.rowNumber,8).setValue(new Date(now).toISOString());
    }
  } finally {
    lock.releaseLock();
  }
}

function identityGatewayResolveSessionV1_(rawToken, options) {
  const token = String(rawToken || '');
  if (!token || token.length > 256) throw new Error('SESSION_INVALID');
  identityGatewayEnsureStorageV1_(false);
  const digest = identityGatewayDigestV1_(token);
  const sh = identityGatewayGetStorageV1_().getSheetByName(IDENTITY_SESSION_V1_.SESSION_SHEET);
  const values = sh.getDataRange().getValues();
  const matches = values.slice(1).filter(row => String(row[0]) === digest);
  if (matches.length !== 1) throw new Error('SESSION_INVALID');
  const row = matches[0];
  const now = Date.now();
  if (row[6]) throw new Error('SESSION_REVOKED');
  const expiresAt = Date.parse(String(row[5] || ''));
  if (!Number.isFinite(expiresAt) || expiresAt <= now) throw new Error('SESSION_EXPIRED');
  const issuedAt = Date.parse(String(row[4] || ''));
  const lastSeenAt = Date.parse(String(row[7] || row[4] || ''));
  identityGatewayAssertSessionTimelineV1_(issuedAt,expiresAt,lastSeenAt,now);
  if (now - lastSeenAt >= IDENTITY_SESSION_V1_.SESSION_IDLE_TTL_SECONDS * 1000) {
    throw new Error('SESSION_IDLE_EXPIRED');
  }
  const user = identityGatewayFindUserByEmailV1_(String(row[2] || '').toLowerCase());
  if (!user || user.status !== 'ACTIVE' || user.userId !== String(row[1])) throw new Error('SESSION_USER_INACTIVE');
  // Internal revalidation paths already holding ScriptLock must not nest it.
  if (!(options && options.skipTouch) &&
      now - lastSeenAt >= IDENTITY_SESSION_V1_.SESSION_TOUCH_INTERVAL_SECONDS * 1000) {
    identityGatewayTouchSessionV1_(sh,digest,now);
  }
  return {userId:user.userId,email:user.email,role:user.role,permissions:identityGatewayReadRolePermissionsV1_(user.role),googleSubject:String(row[3] || '')};
}

function identityGatewayRequirePermissionV1_(sessionToken, permission) {
  const user = identityGatewayResolveSessionV1_(sessionToken);
  const requested = String(permission || '').trim();
  if (!requested || !user.permissions.includes(requested)) throw new Error('FORBIDDEN');
  return user;
}

function identityGatewayAuthorizeRpcV1_(sessionToken, rpcName) {
  const name = String(rpcName || '').trim();
  if (!name || name.length > 128 || typeof getRpcManifestEntryV1 !== 'function') {
    throw new Error('RPC_MANIFEST_UNAVAILABLE');
  }
  const entry = getRpcManifestEntryV1(name);
  if (!entry) throw new Error('RPC_NOT_ALLOWLISTED');
  if (entry.access === 'public_read_only' || entry.access === 'stateless_validation' || entry.access === 'public_onboarding') {
    return {publicAccess:true, rpc:name, permission:null, user:null};
  }
  if (entry.access === 'web_entrypoint') throw new Error('RPC_ENTRYPOINT_NOT_DISPATCHABLE');
  if (entry.access === 'self_scope') {
    const user = identityGatewayResolveSessionV1_(sessionToken);
    return {publicAccess:false, rpc:name, permission:null, user};
  }
  if (entry.access === 'uat_protected') throw new Error('RPC_UAT_ONLY');
  if (entry.access !== 'protected' || !entry.permission) throw new Error('RPC_POLICY_INVALID');
  const user = identityGatewayResolveSessionV1_(sessionToken);
  if (!user.permissions.includes(String(entry.permission))) throw new Error('FORBIDDEN');
  return {publicAccess:false, rpc:name, permission:entry.permission, user};
}

function identityGatewayRequireBackOfficeV1_(sessionToken) {
  const user = identityGatewayResolveSessionV1_(sessionToken);
  if (!['ADMIN','SUPERVISOR'].includes(user.role)) throw new Error('BACKOFFICE_ACCESS_DENIED');
  return user;
}

/**
 * Initial static RPC dispatcher slice. Only listed handlers are reachable here.
 * This is not a full frontend cutover; all other RPCs remain on their existing
 * guarded legacy path until added with an explicit argument contract.
 */
const IDENTITY_UAT_RPC_ALLOWLIST_V1_ = Object.freeze([
  'adminCreateInvitationV1',
  'identityGatewayLogoutV1',
  'getGoogleIdentityClientConfigV1',
  'beginGoogleIdentitySignInV1',
  'redeemGoogleInvitationV1',
  'listAuditEventsAdmin'
]);

function identityGatewayAssertRpcEnvironmentV1_(rpcName) {
  const context = identityGatewayStorageContextV1_();
  if (context.environment === 'UAT' &&
      IDENTITY_UAT_RPC_ALLOWLIST_V1_.indexOf(String(rpcName || '').trim()) < 0) {
    throw new Error('IDENTITY_UAT_BUSINESS_RPC_BLOCKED');
  }
}

function identityGatewayDispatchRpcV1(sessionToken, rpcName, args) {
  // Static registry generated from the reviewed RPC manifest. Every handler
  // is still authorized against its own manifest policy before invocation.
  const handlers = Object.freeze({
    adminCreateInvitationV1:function(email,displayName,role){return adminCreateInvitationV1_(sessionToken,email,displayName,role);},
    identityGatewayLogoutV1:function(){return identityGatewayLogoutV1_(sessionToken);},
    getGoogleIdentityClientConfigV1:function(){if(typeof getGoogleIdentityClientConfigV1!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return getGoogleIdentityClientConfigV1.apply(null,arguments);},
    beginGoogleIdentitySignInV1:function(){if(typeof beginGoogleIdentitySignInV1!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return beginGoogleIdentitySignInV1.apply(null,arguments);},
    redeemGoogleInvitationV1:function(){if(typeof redeemGoogleInvitationV1!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return redeemGoogleInvitationV1.apply(null,arguments);},
    listAuditEventsAdmin:function(){if(typeof listAuditEventsAdmin!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return listAuditEventsAdmin.apply(null,arguments);},
    adminCreateUser:function(){if(typeof adminCreateUser!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return adminCreateUser.apply(null,arguments);},
    getBackupRecoveryCenterV1:function(){if(typeof getBackupRecoveryCenterV1!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return getBackupRecoveryCenterV1.apply(null,arguments);},
    getBackupSnapshotReconciliationPreviewV1:function(){if(typeof getBackupSnapshotReconciliationPreviewV1!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return getBackupSnapshotReconciliationPreviewV1.apply(null,arguments);},
    verifyBackupRecoverySnapshotV1:function(){if(typeof verifyBackupRecoverySnapshotV1!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return verifyBackupRecoverySnapshotV1.apply(null,arguments);},
    setBackupFolder:function(){if(typeof setBackupFolder!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return setBackupFolder.apply(null,arguments);},
    getBackupConfig:function(){if(typeof getBackupConfig!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return getBackupConfig.apply(null,arguments);},
    createResidencePermitSnapshot:function(){if(typeof createResidencePermitSnapshot!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return createResidencePermitSnapshot.apply(null,arguments);},
    verifyResidencePermitSnapshot:function(){if(typeof verifyResidencePermitSnapshot!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return verifyResidencePermitSnapshot.apply(null,arguments);},
    getBootstrap:function(){if(typeof getBootstrap!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return getBootstrap.apply(null,arguments);},
    getDailyBootstrap:function(){if(typeof getDailyBootstrap!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return getDailyBootstrap.apply(null,arguments);},
    provisionKanwilStagingFromConfiguredId:function(){if(typeof provisionKanwilStagingFromConfiguredId!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return provisionKanwilStagingFromConfiguredId.apply(null,arguments);},
    verifyKanwilStorageTargetsV1:function(){if(typeof verifyKanwilStorageTargetsV1!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return verifyKanwilStorageTargetsV1.apply(null,arguments);},
    getKanwilEntryStatus:function(){if(typeof getKanwilEntryStatus!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return getKanwilEntryStatus.apply(null,arguments);},
    getKanwilWorkspaceDataV1:function(){if(typeof getKanwilWorkspaceDataV1!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return getKanwilWorkspaceDataV1.apply(null,arguments);},
    listKanwilApplications:function(){if(typeof listKanwilApplications!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return listKanwilApplications.apply(null,arguments);},
    saveKanwilApplication:function(){if(typeof saveKanwilApplication!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return saveKanwilApplication.apply(null,arguments);},
    saveKanwilImportBatch:function(){if(typeof saveKanwilImportBatch!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return saveKanwilImportBatch.apply(null,arguments);},
    reviewKanwilApplication:function(){if(typeof reviewKanwilApplication!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return reviewKanwilApplication.apply(null,arguments);},
    resolveKanwilDuplicateV1:function(){if(typeof resolveKanwilDuplicateV1!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return resolveKanwilDuplicateV1.apply(null,arguments);},
    cancelKanwilIncompleteEntriesV1:function(){if(typeof cancelKanwilIncompleteEntriesV1!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return cancelKanwilIncompleteEntriesV1.apply(null,arguments);},
    permanentlyDeleteKanwilUatSampleV1:function(){if(typeof permanentlyDeleteKanwilUatSampleV1!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return permanentlyDeleteKanwilUatSampleV1.apply(null,arguments);},
    reviseKanwilApplication:function(){if(typeof reviseKanwilApplication!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return reviseKanwilApplication.apply(null,arguments);},
    reconcileKanwilBatch:function(){if(typeof reconcileKanwilBatch!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return reconcileKanwilBatch.apply(null,arguments);},
    inspectKanwilRecovery:function(){if(typeof inspectKanwilRecovery!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return inspectKanwilRecovery.apply(null,arguments);},
    requestKanwilRecoveryPlanApproval:function(){if(typeof requestKanwilRecoveryPlanApproval!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return requestKanwilRecoveryPlanApproval.apply(null,arguments);},
    approveKanwilRecoveryPlan:function(){if(typeof approveKanwilRecoveryPlan!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return approveKanwilRecoveryPlan.apply(null,arguments);},
    commitKanwilApplication:function(){if(typeof commitKanwilApplication!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return commitKanwilApplication.apply(null,arguments);},
    listRunningTextsAdmin:function(){if(typeof listRunningTextsAdmin!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return listRunningTextsAdmin.apply(null,arguments);},
    saveRunningText:function(){if(typeof saveRunningText!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return saveRunningText.apply(null,arguments);},
    deleteRunningText:function(){if(typeof deleteRunningText!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return deleteRunningText.apply(null,arguments);},
    getActiveRunningTexts:function(){if(typeof getActiveRunningTexts!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return getActiveRunningTexts.apply(null,arguments);},
    provisionDailyInputStorageV1:function(){if(typeof provisionDailyInputStorageV1!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return provisionDailyInputStorageV1.apply(null,arguments);},
    getDailyInputPolicyV1:function(){if(typeof getDailyInputPolicyV1!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return getDailyInputPolicyV1.apply(null,arguments);},
    parseDailyNarrativeReportV1:function(){if(typeof parseDailyNarrativeReportV1!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return parseDailyNarrativeReportV1.apply(null,arguments);},
    getDailyServiceContractV1:function(){if(typeof getDailyServiceContractV1!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return getDailyServiceContractV1.apply(null,arguments);},
    validateDailyInputPayloadV1:function(){if(typeof validateDailyInputPayloadV1!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return validateDailyInputPayloadV1.apply(null,arguments);},
    listDailyInputOffices:function(){if(typeof listDailyInputOffices!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return listDailyInputOffices.apply(null,arguments);},
    listDailySubmissions:function(){if(typeof listDailySubmissions!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return listDailySubmissions.apply(null,arguments);},
    saveDailyDraft:function(){if(typeof saveDailyDraft!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return saveDailyDraft.apply(null,arguments);},
    submitDailyInput:function(){if(typeof submitDailyInput!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return submitDailyInput.apply(null,arguments);},
    reviewDailySubmission:function(){if(typeof reviewDailySubmission!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return reviewDailySubmission.apply(null,arguments);},
    correctDailySubmission:function(){if(typeof correctDailySubmission!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return correctDailySubmission.apply(null,arguments);},
    voidDailySubmission:function(){if(typeof voidDailySubmission!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return voidDailySubmission.apply(null,arguments);},
    reopenDailySubmission:function(){if(typeof reopenDailySubmission!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return reopenDailySubmission.apply(null,arguments);},
    getDashboardSummary:function(){if(typeof getDashboardSummary!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return getDashboardSummary.apply(null,arguments);},
    getResidencePermitDashboard:function(){if(typeof getResidencePermitDashboard!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return getResidencePermitDashboard.apply(null,arguments);},
    getPassportDashboard:function(){if(typeof getPassportDashboard!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return getPassportDashboard.apply(null,arguments);},
    getPassportMap:function(){if(typeof getPassportMap!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return getPassportMap.apply(null,arguments);},
    exportResidencePermitMonthly:function(){if(typeof exportResidencePermitMonthly!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return exportResidencePermitMonthly.apply(null,arguments);},
    getResidencePermitDrilldown:function(){if(typeof getResidencePermitDrilldown!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return getResidencePermitDrilldown.apply(null,arguments);},
    getPassportDrilldown:function(){if(typeof getPassportDrilldown!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return getPassportDrilldown.apply(null,arguments);},
    getResidencePermitMap:function(){if(typeof getResidencePermitMap!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return getResidencePermitMap.apply(null,arguments);},
    getCrossServiceReporting:function(){if(typeof getCrossServiceReporting!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return getCrossServiceReporting.apply(null,arguments);},
    getDatasetHealthCenterV1:function(){if(typeof getDatasetHealthCenterV1!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return getDatasetHealthCenterV1.apply(null,arguments);},
    verifyDatasetRegistryIntegrityV1:function(){if(typeof verifyDatasetRegistryIntegrityV1!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return verifyDatasetRegistryIntegrityV1.apply(null,arguments);},
    listDatasets:function(){if(typeof listDatasets!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return listDatasets.apply(null,arguments);},
    previewImport:function(){if(typeof previewImport!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return previewImport.apply(null,arguments);},
    commitImport:function(){if(typeof commitImport!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return commitImport.apply(null,arguments);},
    getMpasporQuotaDashboard:function(){if(typeof getMpasporQuotaDashboard!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return getMpasporQuotaDashboard.apply(null,arguments);},
    getPublicTvMpasporQuota:function(){if(typeof getPublicTvMpasporQuota!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return getPublicTvMpasporQuota.apply(null,arguments);},
    ensureOfficeReferenceSheet:function(){if(typeof ensureOfficeReferenceSheet!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return ensureOfficeReferenceSheet.apply(null,arguments);},
    getOfficeReferenceStatus:function(){if(typeof getOfficeReferenceStatus!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return getOfficeReferenceStatus.apply(null,arguments);},
    seedOfficeReferenceDraft:function(){if(typeof seedOfficeReferenceDraft!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return seedOfficeReferenceDraft.apply(null,arguments);},
    prepareOfficeReferenceDraftMetadata:function(){if(typeof prepareOfficeReferenceDraftMetadata!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return prepareOfficeReferenceDraftMetadata.apply(null,arguments);},
    previewOfficeReferenceGeocoding:function(){if(typeof previewOfficeReferenceGeocoding!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return previewOfficeReferenceGeocoding.apply(null,arguments);},
    verifyOfficeReferenceCoordinatesV1:function(){if(typeof verifyOfficeReferenceCoordinatesV1!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return verifyOfficeReferenceCoordinatesV1.apply(null,arguments);},
    verifyPassportServiceMonthly:function(){if(typeof verifyPassportServiceMonthly!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return verifyPassportServiceMonthly.apply(null,arguments);},
    verifyPassportServiceMonthly2026Ytd:function(){if(typeof verifyPassportServiceMonthly2026Ytd!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return verifyPassportServiceMonthly2026Ytd.apply(null,arguments);},
    exportPassportServiceMonthly:function(){if(typeof exportPassportServiceMonthly!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return exportPassportServiceMonthly.apply(null,arguments);},
    verifyPassportServiceExportV1:function(){if(typeof verifyPassportServiceExportV1!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return verifyPassportServiceExportV1.apply(null,arguments);},
    createPassportServiceSnapshot:function(){if(typeof createPassportServiceSnapshot!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return createPassportServiceSnapshot.apply(null,arguments);},
    verifyPassportServiceSnapshot:function(){if(typeof verifyPassportServiceSnapshot!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return verifyPassportServiceSnapshot.apply(null,arguments);},
    verifyPassportServiceMonthly2025:function(){if(typeof verifyPassportServiceMonthly2025!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return verifyPassportServiceMonthly2025.apply(null,arguments);},
    createPassportServiceMonthly2025Snapshot:function(){if(typeof createPassportServiceMonthly2025Snapshot!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return createPassportServiceMonthly2025Snapshot.apply(null,arguments);},
    verifyPassportServiceMonthly2025Snapshot:function(){if(typeof verifyPassportServiceMonthly2025Snapshot!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return verifyPassportServiceMonthly2025Snapshot.apply(null,arguments);},
    repairPassportServiceMonthly2025DerivedTotal:function(){if(typeof repairPassportServiceMonthly2025DerivedTotal!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return repairPassportServiceMonthly2025DerivedTotal.apply(null,arguments);},
    verifyPassportYearOverYearForensic:function(){if(typeof verifyPassportYearOverYearForensic!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return verifyPassportYearOverYearForensic.apply(null,arguments);},
    getPassportYearOverYearAnalytics:function(){if(typeof getPassportYearOverYearAnalytics!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return getPassportYearOverYearAnalytics.apply(null,arguments);},
    listPeriodClosures:function(){if(typeof listPeriodClosures!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return listPeriodClosures.apply(null,arguments);},
    closePeriod:function(){if(typeof closePeriod!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return closePeriod.apply(null,arguments);},
    reopenPeriod:function(){if(typeof reopenPeriod!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return reopenPeriod.apply(null,arguments);},
    getProductionEvidenceCenterV1:function(){if(typeof getProductionEvidenceCenterV1!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return getProductionEvidenceCenterV1.apply(null,arguments);},
    getPublicTvResidenceDashboard:function(){if(typeof getPublicTvResidenceDashboard!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return getPublicTvResidenceDashboard.apply(null,arguments);},
    getPublicTvPassportDashboard:function(){if(typeof getPublicTvPassportDashboard!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return getPublicTvPassportDashboard.apply(null,arguments);},
    getPublicTvResidenceMap:function(){if(typeof getPublicTvResidenceMap!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return getPublicTvResidenceMap.apply(null,arguments);},
    getPublicTvPassportMap:function(){if(typeof getPublicTvPassportMap!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return getPublicTvPassportMap.apply(null,arguments);},
    getPublicTvRunningTexts:function(){if(typeof getPublicTvRunningTexts!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return getPublicTvRunningTexts.apply(null,arguments);},
    getPublicTvAnalyticalRunningTexts:function(){if(typeof getPublicTvAnalyticalRunningTexts!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return getPublicTvAnalyticalRunningTexts.apply(null,arguments);},
    getPublicTvPassportYoYContext:function(){if(typeof getPublicTvPassportYoYContext!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return getPublicTvPassportYoYContext.apply(null,arguments);},
    getPublicTvPassportServiceYoYContext:function(){if(typeof getPublicTvPassportServiceYoYContext!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return getPublicTvPassportServiceYoYContext.apply(null,arguments);},
    getPublicTvPassportOfficeYoYContext:function(){if(typeof getPublicTvPassportOfficeYoYContext!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return getPublicTvPassportOfficeYoYContext.apply(null,arguments);},
    getPublicTvServicePoints:function(){if(typeof getPublicTvServicePoints!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return getPublicTvServicePoints.apply(null,arguments);},
    hasPermission:function(){if(typeof hasPermission!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return hasPermission.apply(null,arguments);},
    getMyPermissions:function(){if(typeof getMyPermissions!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return getMyPermissions.apply(null,arguments);},
    listGoogleSourceSheets:function(){if(typeof listGoogleSourceSheets!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return listGoogleSourceSheets.apply(null,arguments);},
    previewGoogleSourceImport:function(){if(typeof previewGoogleSourceImport!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return previewGoogleSourceImport.apply(null,arguments);},
    commitGoogleSourceImport:function(){if(typeof commitGoogleSourceImport!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return commitGoogleSourceImport.apply(null,arguments);},
    verifyDatasetIntegrityV1:function(){if(typeof verifyDatasetIntegrityV1!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return verifyDatasetIntegrityV1.apply(null,arguments);},
    verifyResidencePermitMonthlyIntegrity:function(){if(typeof verifyResidencePermitMonthlyIntegrity!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return verifyResidencePermitMonthlyIntegrity.apply(null,arguments);},
    verifyResidencePermitExportV1:function(){if(typeof verifyResidencePermitExportV1!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return verifyResidencePermitExportV1.apply(null,arguments);},
    runDashboardRegressionSmokeV1:function(){if(typeof runDashboardRegressionSmokeV1!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return runDashboardRegressionSmokeV1.apply(null,arguments);},
    runProductionSmokeTestV1:function(){if(typeof runProductionSmokeTestV1!=='function')throw new Error('RPC_HANDLER_UNAVAILABLE');return runProductionSmokeTestV1.apply(null,arguments);}
  });
  const name = String(rpcName || '').trim();
  const handler = Object.prototype.hasOwnProperty.call(handlers,name) ? handlers[name] : null;
  if (!handler) throw new Error('RPC_DISPATCH_NOT_IMPLEMENTED');
  const argv = args === undefined || args === null ? [] : args;
  if (!Array.isArray(argv) || argv.length > 12) throw new Error('RPC_ARGUMENTS_INVALID');
  identityGatewayAssertRpcEnvironmentV1_(name);
  const authorization = identityGatewayAuthorizeRpcV1_(sessionToken,name);
  identityGatewayValidateRpcArgumentsV1_(name,argv);
  const previousContext = typeof INTAL_RPC_IDENTITY_CONTEXT_V1_ === 'undefined'
    ? null : INTAL_RPC_IDENTITY_CONTEXT_V1_;
  try {
    if (!authorization.publicAccess) {
      INTAL_RPC_IDENTITY_CONTEXT_V1_ = {rpcName:name,user:authorization.user};
    }
    return handler.apply(null,argv);
  } finally {
    INTAL_RPC_IDENTITY_CONTEXT_V1_ = previousContext;
  }
}

function adminCreateInvitationV1(email, displayName, role) {
  requirePermission_('admin.users');
  throw new Error('RPC_REQUIRES_GATEWAY_DISPATCH');
}

function adminCreateInvitationV1_(sessionToken, email, displayName, role) {
  return identityGatewayCreateInvitationV1_(sessionToken,email,displayName,role);
}

function identityGatewayLogoutV1() {
  getCurrentUser_();
  throw new Error('RPC_REQUIRES_GATEWAY_DISPATCH');
}

function identityGatewayLogoutV1_(sessionToken) {
  const result = identityGatewayRevokeSessionV1_(sessionToken,sessionToken);
  return {ok:true,revokedAt:result.revokedAt || null,alreadyRevoked:!!result.alreadyRevoked};
}

function identityGatewayRevokeSessionV1_(actorSessionToken, targetSessionToken) {
  const actor = identityGatewayResolveSessionV1_(actorSessionToken);
  const token = String(targetSessionToken || '');
  if (!token || token.length > 256) throw new Error('SESSION_INVALID');
  const digest = identityGatewayDigestV1_(token);
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const currentActor = identityGatewayResolveSessionV1_(actorSessionToken,{skipTouch:true});
    identityGatewayEnsureStorageV1_();
    const sh = identityGatewayGetStorageV1_().getSheetByName(IDENTITY_SESSION_V1_.SESSION_SHEET);
    const values = sh.getDataRange().getValues();
    const matches = [];
    values.slice(1).forEach((row,index) => { if (String(row[0]) === digest) matches.push({row,index:index+2}); });
    if (matches.length !== 1) throw new Error('SESSION_INVALID');
    const target = matches[0];
    const isSelf = String(target.row[1]) === currentActor.userId;
    const isAdmin = currentActor.role === 'ADMIN' && currentActor.permissions.includes('admin.users');
    if (!isSelf && !isAdmin) throw new Error('SESSION_REVOKE_FORBIDDEN');
    if (target.row[6]) return {ok:true,alreadyRevoked:true,revokedAt:String(target.row[6])};
    const now = new Date().toISOString();
    sh.getRange(target.index,7).setValue(now);
    const verifiedRows = sh.getDataRange().getValues();
    const verifiedMatches = verifiedRows.slice(1).filter(row => String(row[0] || '') === digest);
    if (verifiedMatches.length !== 1 || String(verifiedMatches[0][6] || '') !== now) {
      throw new Error('SESSION_REVOCATION_NOT_CONFIRMED');
    }
    return {ok:true,revokedAt:now};
  } finally {
    lock.releaseLock();
  }
}


/**
 * Internal lifecycle primitive for a future reviewed admin status/role mutation.
 * Revokes every session for one stable user ID under the same ScriptLock used
 * by session issuance/revocation. This is intentionally not an RPC endpoint.
 */
function identityGatewayRevokeAllUserSessionsV1_(actorSessionToken, targetUserId) {
  const actor = identityGatewayResolveSessionV1_(actorSessionToken);
  if (actor.role !== 'ADMIN' || !actor.permissions.includes('admin.users')) {
    throw new Error('SESSION_REVOKE_FORBIDDEN');
  }
  const targetId = String(targetUserId || '').trim();
  if (!targetId || targetId.length > 128) throw new Error('USER_ID_INVALID');
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const currentActor = identityGatewayResolveSessionV1_(actorSessionToken,{skipTouch:true});
    if (currentActor.role !== 'ADMIN' || !currentActor.permissions.includes('admin.users')) {
      throw new Error('SESSION_REVOKE_FORBIDDEN');
    }
    const userSheet = identityGatewayGetStorageV1_().getSheetByName(SHEETS.USERS);
    const sessionSheet = identityGatewayGetStorageV1_().getSheetByName(IDENTITY_SESSION_V1_.SESSION_SHEET);
    if (!userSheet || !sessionSheet) throw new Error('SESSION_STORAGE_NOT_INITIALIZED');
    const users = userSheet.getDataRange().getValues();
    const userHeaders = (users[0] || []).map(String);
    const userIdIndex = userHeaders.indexOf('user_id');
    if (userIdIndex < 0) throw new Error('USERS_SCHEMA_INVALID');
    const userMatches = users.slice(1).filter(row => String(row[userIdIndex] || '').trim() === targetId);
    if (userMatches.length !== 1) throw new Error(userMatches.length ? 'USER_IDENTITY_ID_AMBIGUOUS' : 'USER_NOT_FOUND');

    const before = sessionSheet.getDataRange().getValues();
    const targets = [];
    before.slice(1).forEach((row,index) => {
      if (String(row[1] || '') === targetId && !row[6]) targets.push(index + 2);
    });
    const revokedAt = new Date().toISOString();
    const failures = [];
    targets.forEach(rowNumber => {
      try {
        sessionSheet.getRange(rowNumber,7).setValue(revokedAt);
      } catch (error) {
        failures.push(String(rowNumber) + ':' + String(error && error.message || error));
      }
    });
    const after = sessionSheet.getDataRange().getValues();
    const remaining = after.slice(1).filter(row => String(row[1] || '') === targetId && !row[6]).length;
    const matching = after.slice(1).filter(row => String(row[1] || '') === targetId);
    if (failures.length || remaining !== 0 || matching.some(row => !row[6])) {
      throw new Error('SESSION_REVOKE_ALL_RECOVERY_REQUIRED:remaining=' + remaining + ':failures=' + failures.join('|'));
    }
    return {ok:true,userId:targetId,revokedCount:targets.length,alreadyRevokedCount:matching.length-targets.length,revokedAt};
  } finally {
    lock.releaseLock();
  }
}


/**
 * Internal account lifecycle transaction primitive. Not an RPC endpoint.
 * Status/role mutation and session invalidation share one ScriptLock. If any
 * write or readback fails, both the user row and affected session markers are
 * restored and verified; ambiguous compensation fails closed.
 */
function identityGatewayMutateUserLifecycleV1_(actorSessionToken, targetUserId, nextStatus, nextRole) {
  const actor = identityGatewayResolveSessionV1_(actorSessionToken);
  if (actor.role !== 'ADMIN' || !actor.permissions.includes('admin.users')) throw new Error('USER_LIFECYCLE_FORBIDDEN');
  const targetId = String(targetUserId || '').trim();
  const status = String(nextStatus || '').trim().toUpperCase();
  const role = String(nextRole || '').trim().toUpperCase();
  if (!targetId || targetId.length > 128) throw new Error('USER_ID_INVALID');
  if (!['ACTIVE','INACTIVE','DISABLED'].includes(status)) throw new Error('USER_STATUS_INVALID');
  if (!['SUPERVISOR','OPERATOR','VIEWER','AUDITOR'].includes(role)) throw new Error('USER_ROLE_INVALID');
  if (targetId === actor.userId) throw new Error('USER_SELF_MUTATION_FORBIDDEN');

  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const currentActor = identityGatewayResolveSessionV1_(actorSessionToken,{skipTouch:true});
    if (currentActor.role !== 'ADMIN' || !currentActor.permissions.includes('admin.users')) throw new Error('USER_LIFECYCLE_FORBIDDEN');
    const storage = identityGatewayGetStorageV1_();
    const userSheet = storage.getSheetByName(SHEETS.USERS);
    const sessionSheet = storage.getSheetByName(IDENTITY_SESSION_V1_.SESSION_SHEET);
    const auditSheet = storage.getSheetByName(SHEETS.AUDIT_LOG);
    if (!userSheet || !sessionSheet || !auditSheet) throw new Error('USER_LIFECYCLE_STORAGE_NOT_INITIALIZED');
    const userValues = userSheet.getDataRange().getValues();
    const headers = (userValues[0] || []).map(String);
    const indexes = {id:headers.indexOf('user_id'),role:headers.indexOf('role'),status:headers.indexOf('status')};
    if (Object.values(indexes).some(index => index < 0)) throw new Error('USERS_SCHEMA_INVALID');
    const matches = [];
    userValues.slice(1).forEach((row,index) => {
      if (String(row[indexes.id] || '').trim() === targetId) matches.push({rowNumber:index+2,row});
    });
    if (matches.length !== 1) throw new Error(matches.length ? 'USER_IDENTITY_ID_AMBIGUOUS' : 'USER_NOT_FOUND');
    const target = matches[0];
    const priorRole = String(target.row[indexes.role] || '').trim().toUpperCase();
    const priorStatus = String(target.row[indexes.status] || '').trim().toUpperCase();
    if (priorRole === 'ADMIN') throw new Error('ADMIN_LIFECYCLE_REQUIRES_EDITOR_RECOVERY');
    if (!['SUPERVISOR','OPERATOR','VIEWER','AUDITOR'].includes(priorRole) || !['ACTIVE','INACTIVE','DISABLED'].includes(priorStatus)) {
      throw new Error('USER_LIFECYCLE_RECORD_INVALID');
    }
    const sessionBefore = sessionSheet.getDataRange().getValues();
    const sessionTargets = [];
    sessionBefore.slice(1).forEach((row,index) => {
      if (String(row[1] || '') === targetId && !row[6]) sessionTargets.push({rowNumber:index+2,priorValue:row[6] || ''});
    });
    const shouldRevoke = status !== 'ACTIVE' || role !== priorRole;
    const updatedRow = target.row.slice();
    updatedRow[indexes.role] = role;
    updatedRow[indexes.status] = status;
    let userWriteAttempted = false;
    let auditOutcome = 'not_attempted';
    let auditAppendError = null;
    const auditEventId = Utilities.getUuid();
    const auditDetails = JSON.stringify({userId:targetId,before:{role:priorRole,status:priorStatus},after:{role,status},revokedSessions:shouldRevoke?sessionTargets.length:0});
    const sessionWrites = [];
    try {
      userWriteAttempted = true;
      userSheet.getRange(target.rowNumber,1,1,updatedRow.length).setValues([updatedRow]);
      const userAfter = userSheet.getDataRange().getValues();
      const userAfterMatches = userAfter.slice(1).filter(row => String(row[indexes.id] || '').trim() === targetId);
      if (userAfterMatches.length !== 1 ||
          String(userAfterMatches[0][indexes.role] || '').toUpperCase() !== role ||
          String(userAfterMatches[0][indexes.status] || '').toUpperCase() !== status) {
        throw new Error('USER_LIFECYCLE_WRITE_NOT_CONFIRMED');
      }
      if (shouldRevoke) {
        const revokedAt = new Date().toISOString();
        sessionTargets.forEach(targetSession => {
          sessionWrites.push(targetSession);
          sessionSheet.getRange(targetSession.rowNumber,7).setValue(revokedAt);
        });
        const sessionAfter = sessionSheet.getDataRange().getValues();
        const remaining = sessionAfter.slice(1).filter(row => String(row[1] || '') === targetId && !row[6]).length;
        if (remaining) throw new Error('USER_LIFECYCLE_SESSION_REVOCATION_NOT_CONFIRMED');
      }
      try {
        appendAudit_('USER_LIFECYCLE_UPDATE','', '',1,'SUCCESS',auditDetails,auditEventId);
      } catch (error) {
        auditAppendError = error;
      }
      try {
        const auditValues = auditSheet.getDataRange().getValues();
        const auditHeaders = (auditValues[0] || []).map(String);
        const eventIndex = auditHeaders.indexOf('event_id');
        const actionIndex = auditHeaders.indexOf('action');
        const statusIndex = auditHeaders.indexOf('status');
        const detailsIndex = auditHeaders.indexOf('details');
        if ([eventIndex,actionIndex,statusIndex,detailsIndex].some(index => index < 0)) throw new Error('AUDIT_SCHEMA_INVALID');
        const auditMatches = auditValues.slice(1).filter(row => String(row[eventIndex] || '') === auditEventId);
        if (auditMatches.length === 1 &&
            String(auditMatches[0][actionIndex] || '') === 'USER_LIFECYCLE_UPDATE' &&
            String(auditMatches[0][statusIndex] || '') === 'SUCCESS' &&
            String(auditMatches[0][detailsIndex] || '') === auditDetails) {
          auditOutcome = 'verified';
        } else if (auditMatches.length === 0) {
          auditOutcome = 'absent';
        } else {
          auditOutcome = 'unknown';
        }
      } catch (auditReadError) {
        auditOutcome = 'unknown';
      }
      if (auditOutcome === 'unknown') throw new Error('USER_LIFECYCLE_AUDIT_STATE_UNCONFIRMED');
      if (auditOutcome === 'absent') throw new Error('USER_LIFECYCLE_AUDIT_NOT_PERSISTED' + (auditAppendError ? ':' + String(auditAppendError.message || auditAppendError) : ''));
      return {ok:true,userId:targetId,previousRole:priorRole,previousStatus:priorStatus,role,status,revokedSessions:shouldRevoke?sessionTargets.length:0,auditEventId};
    } catch (error) {
      if (auditOutcome === 'unknown') throw new Error('USER_LIFECYCLE_RECOVERY_REQUIRED:AUDIT_STATE_UNCONFIRMED:' + String(error && error.message || error));
      const failures = [];
      if (userWriteAttempted) {
        try {
          userSheet.getRange(target.rowNumber,1,1,target.row.length).setValues([target.row]);
          const restored = userSheet.getDataRange().getValues().slice(1).filter(row => String(row[indexes.id] || '').trim() === targetId);
          if (restored.length !== 1 ||
              String(restored[0][indexes.role] || '').toUpperCase() !== priorRole ||
              String(restored[0][indexes.status] || '').toUpperCase() !== priorStatus) {
            throw new Error('USER_ROW_RESTORE_NOT_CONFIRMED');
          }
        } catch (restoreError) {
          failures.push('user_restore:' + String(restoreError && restoreError.message || restoreError));
        }
      }
      sessionWrites.forEach(item => {
        try {
          sessionSheet.getRange(item.rowNumber,7).setValue(item.priorValue);
        } catch (restoreError) {
          failures.push('session_restore:' + item.rowNumber + ':' + String(restoreError && restoreError.message || restoreError));
        }
      });
      try {
        const restoredSessions = sessionSheet.getDataRange().getValues();
        sessionWrites.forEach(item => {
          const row = restoredSessions[item.rowNumber-1];
          if (!row || String(row[1] || '') !== targetId || String(row[6] || '') !== String(item.priorValue || '')) {
            failures.push('session_restore_verify:' + item.rowNumber);
          }
        });
      } catch (verifyError) {
        failures.push('session_restore_readback:' + String(verifyError && verifyError.message || verifyError));
      }
      if (failures.length) throw new Error('USER_LIFECYCLE_RECOVERY_REQUIRED:' + failures.join('|'));
      throw error;
    }
  } finally {
    lock.releaseLock();
  }
}

function identityGatewayCreateInvitationV1_(actorSessionToken, email, displayName, role) {
  const actor = identityGatewayResolveSessionV1_(actorSessionToken);
  if (actor.role !== 'ADMIN' || !actor.permissions.includes('admin.users')) throw new Error('INVITATION_ADMIN_REQUIRED');
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const normalizedRole = String(role || '').trim().toUpperCase();
  const name = String(displayName || normalizedEmail).trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) || !name || name.length > 120) {
    throw new Error('INVITATION_INPUT_INVALID');
  }
  // ADMIN bootstrap remains editor-only; routine invitations cannot grant ADMIN.
  const inviteableRoles = ['SUPERVISOR','OPERATOR','VIEWER','AUDITOR'];
  if (!inviteableRoles.includes(normalizedRole)) throw new Error('INVITATION_ROLE_NOT_ALLOWED');
  const rawToken = identityGatewayRandomTokenV1_();
  const digest = identityGatewayDigestV1_(rawToken);
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const currentActor = identityGatewayResolveSessionV1_(actorSessionToken,{skipTouch:true});
    if (currentActor.role !== 'ADMIN' || !currentActor.permissions.includes('admin.users')) throw new Error('INVITATION_ADMIN_REQUIRED');
    identityGatewayEnsureStorageV1_();
    const existing = identityGatewayFindUserByEmailV1_(normalizedEmail);
    if (existing && existing.status === 'ACTIVE') throw new Error('USER_EMAIL_ALREADY_ACTIVE');
    const sh = identityGatewayGetStorageV1_().getSheetByName(IDENTITY_SESSION_V1_.INVITE_SHEET);
    const values = sh.getDataRange().getValues();
    const now = new Date();
    // Bound invitation email volume per administrator. Count persisted attempts
    // (including redeemed/revoked invitations) so cache eviction cannot reset
    // this limit. The enclosing ScriptLock makes the check-and-append atomic.
    const invitationWindowMs = 15 * 60 * 1000;
    const invitationLimit = 5;
    const recentActorInvitations = values.slice(1).filter(row => {
      const createdAt = Date.parse(String(row[5] || ''));
      return String(row[4] || '') === currentActor.userId &&
        Number.isFinite(createdAt) && createdAt > now.getTime() - invitationWindowMs;
    }).length;
    if (recentActorInvitations >= invitationLimit) throw new Error('INVITATION_RATE_LIMITED');
    const activeDuplicate = values.slice(1).some(row =>
      String(row[1] || '').toLowerCase() === normalizedEmail &&
      !row[7] && !row[8] && Date.parse(String(row[6] || '')) > now.getTime()
    );
    if (activeDuplicate) throw new Error('INVITATION_ALREADY_PENDING');
    const expires = new Date(now.getTime() + IDENTITY_SESSION_V1_.INVITE_TTL_SECONDS * 1000);
    sh.appendRow([digest,normalizedEmail,normalizedRole,name,currentActor.userId,now.toISOString(),expires.toISOString(),'','']);
  } finally {
    lock.releaseLock();
  }
  // Deliver the one-time token only to the invited mailbox; never return it
  // to the browser/admin RPC response or write it to logs/audit records.
  try {
    MailApp.sendEmail({
      to: normalizedEmail,
      subject: 'Undangan akses INTAL',
      body: [
        'Anda menerima undangan untuk mengakses INTAL.',
        '',
        'Email akun: ' + normalizedEmail,
        'Peran: ' + normalizedRole,
        'Token undangan sekali pakai:',
        rawToken,
        '',
        'Token berlaku 48 jam dan hanya dapat digunakan oleh akun Google dengan alamat email di atas.',
        'Jika Anda tidak mengharapkan undangan ini, abaikan email ini atau hubungi administrator INTAL.',
        '',
        'Jangan teruskan token ini kepada orang lain.'
      ].join('\n')
    });
  } catch (deliveryError) {
    const digestToRevoke = identityGatewayDigestV1_(rawToken);
    let compensationLock = null;
    let compensationSucceeded = false;
    try {
      compensationLock = LockService.getScriptLock();
      compensationLock.waitLock(30000);
      const inviteSheet = identityGatewayGetStorageV1_().getSheetByName(IDENTITY_SESSION_V1_.INVITE_SHEET);
      if (!inviteSheet) throw new Error('INVITATION_STORAGE_NOT_INITIALIZED');
      const inviteRows = inviteSheet.getDataRange().getValues();
      const matches = [];
      inviteRows.slice(1).forEach((row,index) => {
        if (String(row[0]) === digestToRevoke) matches.push({row:row,index:index+2});
      });
      if (matches.length !== 1) throw new Error('INVITATION_COMPENSATION_TARGET_AMBIGUOUS');
      if (matches[0].row[7]) throw new Error('INVITATION_ALREADY_REDEEMED');
      if (!matches[0].row[8]) {
        inviteSheet.getRange(matches[0].index,9).setValue(new Date().toISOString());
      }
      compensationSucceeded = true;
    } catch (compensationError) {
      throw new Error('INVITATION_EMAIL_DELIVERY_COMPENSATION_REQUIRED');
    } finally {
      if (compensationLock) {
        try { compensationLock.releaseLock(); } catch (releaseError) {}
      }
    }
    if (!compensationSucceeded) throw new Error('INVITATION_EMAIL_DELIVERY_COMPENSATION_REQUIRED');
    throw new Error('INVITATION_EMAIL_DELIVERY_FAILED');
  }
  return {ok:true, email:normalizedEmail, role:normalizedRole,
    expiresInSeconds:IDENTITY_SESSION_V1_.INVITE_TTL_SECONDS};
}

function identityGatewayRedeemInvitationV1_(invitationToken, idToken, nonce) {
  const token = String(invitationToken || '');
  if (!token || token.length > 256) throw new Error('INVITATION_TOKEN_INVALID');
  const digest = identityGatewayDigestV1_(token);
  const identity = verifyGoogleIdTokenV1_(idToken, nonce, digest);
  const rawSessionToken = identityGatewayRandomTokenV1_();
  const sessionDigest = identityGatewayDigestV1_(rawSessionToken);
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  let sessionExpiresAt = '';
  let sessionUser = null;
  let userSheet = null, sessionSheet = null, inviteSheet = null;
  let createdUserRow = 0, sessionRow = 0, priorUserValues = null, invitationRedeemAttempted = false, invitationRow = 0, createdUserId = '', userWriteAttempted = false, sessionAppendAttempted = false, priorActiveUserSessions = [], sessionRevocationsAttempted = false;
  try {
    identityGatewayEnsureStorageV1_();
    const db = identityGatewayGetStorageV1_();
    inviteSheet = db.getSheetByName(IDENTITY_SESSION_V1_.INVITE_SHEET);
    const inviteValues = inviteSheet.getDataRange().getValues();
    const matches = [];
    inviteValues.slice(1).forEach((row,index) => { if (String(row[0]) === digest) matches.push({row,index:index+2}); });
    if (matches.length !== 1) throw new Error('INVITATION_TOKEN_INVALID');
    const match = matches[0], invite = match.row, now = new Date();
    invitationRow = match.index;
    if (invite[7] || invite[8]) throw new Error('INVITATION_ALREADY_USED_OR_REVOKED');
    const expiresAt = Date.parse(String(invite[6] || ''));
    if (!Number.isFinite(expiresAt) || expiresAt <= now.getTime()) throw new Error('INVITATION_EXPIRED');
    if (String(invite[1] || '').trim().toLowerCase() !== identity.email) throw new Error('INVITATION_EMAIL_MISMATCH');
    const role = String(invite[2] || '').toUpperCase();
    if (!['SUPERVISOR','OPERATOR','VIEWER','AUDITOR'].includes(role)) throw new Error('INVITATION_ROLE_NOT_ALLOWED');
    const existing = identityGatewayFindUserByEmailV1_(identity.email);
    if (existing && existing.status === 'ACTIVE') throw new Error('USER_EMAIL_ALREADY_ACTIVE');
    userSheet = db.getSheetByName(SHEETS.USERS);
    if (!userSheet) throw new Error('USERS_SCHEMA_INVALID');
    const userValues = userSheet.getDataRange().getValues();
    if (!userValues.length) throw new Error('USERS_SCHEMA_INVALID');
    const headers = userValues[0].map(String);
    const required = ['user_id','email','display_name','role','status','created_at','updated_at'];
    if (required.some(column => headers.indexOf(column) < 0)) throw new Error('USERS_SCHEMA_INVALID');
    const userId = existing ? existing.userId : Utilities.getUuid();
    createdUserId = userId;
    if (existing) {
      // Re-activating a disabled account must never revive sessions issued
      // before deactivation. Revoke every still-active session for this user
      // while holding ScriptLock and retain exact prior markers for rollback.
      sessionSheet = db.getSheetByName(IDENTITY_SESSION_V1_.SESSION_SHEET);
      if (!sessionSheet) throw new Error('IDENTITY_SESSION_STORAGE_NOT_INITIALIZED');
      const priorSessionRows = sessionSheet.getDataRange().getValues();
      priorSessionRows.slice(1).forEach((row,index) => {
        if (String(row[1] || '') === userId && !row[6]) {
          if (!String(row[0] || '')) throw new Error('USER_SESSION_DIGEST_INVALID');
          priorActiveUserSessions.push({digest:String(row[0]),revokedAt:String(row[6] || ''),row:index+2});
        }
      });
      if (priorActiveUserSessions.length) {
        sessionRevocationsAttempted = true;
        const revokedAt = now.toISOString();
        priorActiveUserSessions.forEach(item => sessionSheet.getRange(item.row,7).setValue(revokedAt));
        const verifyRows = sessionSheet.getDataRange().getValues();
        priorActiveUserSessions.forEach(item => {
          const matches = verifyRows.slice(1).filter(row => String(row[0] || '') === item.digest && String(row[1] || '') === userId);
          if (matches.length !== 1 || !matches[0][6]) throw new Error('USER_SESSION_REVOCATION_NOT_CONFIRMED');
        });
      }
      const matchIndex = userValues.findIndex((row,index) => index > 0 && String(row[headers.indexOf('user_id')]) === userId);
      if (matchIndex < 1) throw new Error('USER_RECORD_NOT_FOUND');
      createdUserRow = matchIndex + 1;
      priorUserValues = userValues[matchIndex].slice();
      const updated = priorUserValues.slice();
      updated[headers.indexOf('display_name')] = String(invite[3] || identity.email);
      updated[headers.indexOf('role')] = role;
      updated[headers.indexOf('status')] = 'ACTIVE';
      updated[headers.indexOf('updated_at')] = now.toISOString();
      userWriteAttempted = true;
      userSheet.getRange(createdUserRow,1,1,headers.length).setValues([updated]);
    } else {
      const newRow = headers.map(column => ({
        user_id:userId,email:identity.email,display_name:String(invite[3] || identity.email),
        role,status:'ACTIVE',password_hash:'',salt:'',
        created_at:now.toISOString(),updated_at:now.toISOString()
      })[column] !== undefined ? ({
        user_id:userId,email:identity.email,display_name:String(invite[3] || identity.email),
        role,status:'ACTIVE',password_hash:'',salt:'',
        created_at:now.toISOString(),updated_at:now.toISOString()
      })[column] : '');
      createdUserRow = userSheet.getLastRow() + 1;
      userWriteAttempted = true;
      userSheet.appendRow(newRow);
    }
    sessionExpiresAt = new Date(now.getTime() + IDENTITY_SESSION_V1_.SESSION_TTL_SECONDS * 1000).toISOString();
    sessionSheet = db.getSheetByName(IDENTITY_SESSION_V1_.SESSION_SHEET);
    sessionAppendAttempted = true;
    sessionSheet.appendRow([sessionDigest,userId,identity.email,identity.subject,now.toISOString(),sessionExpiresAt,'',now.toISOString()]);
    sessionRow = sessionSheet.getLastRow();
    invitationRedeemAttempted = true;
    inviteSheet.getRange(invitationRow,8).setValue(now.toISOString());
    sessionUser = {userId,email:identity.email,displayName:String(invite[3] || identity.email),role};
  } catch (error) {
    // Compensation is best-effort per resource, never stop after the first
    // failed rollback. Verify persisted state before claiming recovery.
    const compensationFailures = [];
    const attemptCompensation = (label, action) => {
      try { action(); }
      catch (compensationError) {
        compensationFailures.push(label + ':' + String(compensationError && compensationError.message || compensationError));
      }
    };
    if (invitationRedeemAttempted && inviteSheet) {
      attemptCompensation('invitation_reset',() => inviteSheet.getRange(invitationRow,8).setValue(''));
      attemptCompensation('invitation_reset_verify',() => {
        const rows = inviteSheet.getDataRange().getValues();
        const matching = rows.slice(1).filter(row => String(row[0] || '') === digest);
        if (matching.length !== 1 || matching[0][7]) throw new Error('INVITATION_REDEEMED_STATE_NOT_RESTORED');
      });
    }
    if (sessionRevocationsAttempted && sessionSheet) {
      attemptCompensation('prior_session_restore',() => {
        const rows = sessionSheet.getDataRange().getValues();
        priorActiveUserSessions.forEach(item => {
          const matches = [];
          rows.slice(1).forEach((row,index) => {
            if (String(row[0] || '') === item.digest && String(row[1] || '') === createdUserId) matches.push(index+2);
          });
          if (matches.length !== 1) throw new Error('PRIOR_SESSION_ROLLBACK_TARGET_AMBIGUOUS');
          sessionSheet.getRange(matches[0],7).setValue(item.revokedAt);
        });
      });
      attemptCompensation('prior_session_restore_verify',() => {
        const rows = sessionSheet.getDataRange().getValues();
        priorActiveUserSessions.forEach(item => {
          const matches = rows.slice(1).filter(row => String(row[0] || '') === item.digest && String(row[1] || '') === createdUserId);
          if (matches.length !== 1 || String(matches[0][6] || '') !== item.revokedAt) {
            throw new Error('PRIOR_SESSION_ROLLBACK_NOT_CONFIRMED');
          }
        });
      });
    }
    if (sessionAppendAttempted && sessionSheet) {
      attemptCompensation('session_delete',() => {
        const rows = sessionSheet.getDataRange().getValues();
        const matches = [];
        rows.slice(1).forEach((row,index) => { if (String(row[0] || '') === sessionDigest) matches.push(index+2); });
        if (matches.length > 1) throw new Error('SESSION_ROLLBACK_TARGET_AMBIGUOUS');
        if (matches.length === 1) sessionSheet.deleteRow(matches[0]);
      });
      attemptCompensation('session_delete_verify',() => {
        const rows = sessionSheet.getDataRange().getValues();
        if (rows.slice(1).some(row => String(row[0] || '') === sessionDigest)) {
          throw new Error('SESSION_ROLLBACK_NOT_CONFIRMED');
        }
      });
    }
    if (userWriteAttempted && userSheet) {
      attemptCompensation('user_restore',() => {
        const rows = userSheet.getDataRange().getValues();
        const headers = rows[0].map(String);
        const userIdIndex = headers.indexOf('user_id');
        if (userIdIndex < 0) throw new Error('USER_ROLLBACK_SCHEMA_INVALID');
        const matches = [];
        rows.slice(1).forEach((row,index) => {
          if (String(row[userIdIndex] || '') === String(createdUserId || (priorUserValues && priorUserValues[userIdIndex]) || '')) matches.push(index+2);
        });
        if (matches.length > 1) throw new Error('USER_ROLLBACK_TARGET_AMBIGUOUS');
        if (priorUserValues) {
          if (matches.length !== 1) throw new Error('USER_ROLLBACK_TARGET_MISSING');
          userSheet.getRange(matches[0],1,1,priorUserValues.length).setValues([priorUserValues]);
        } else if (matches.length === 1) {
          userSheet.deleteRow(matches[0]);
        }
      });
      attemptCompensation('user_restore_verify',() => {
        const rows = userSheet.getDataRange().getValues();
        const headers = rows[0].map(String);
        const userIdIndex = headers.indexOf('user_id');
        if (userIdIndex < 0) throw new Error('USER_ROLLBACK_SCHEMA_INVALID');
        const userId = String(priorUserValues ? priorUserValues[userIdIndex] : createdUserId);
        const matches = rows.slice(1).filter(row => String(row[userIdIndex] || '') === userId);
        if (priorUserValues) {
          if (matches.length !== 1 || JSON.stringify(matches[0]) !== JSON.stringify(priorUserValues)) {
            throw new Error('USER_ROLLBACK_NOT_CONFIRMED');
          }
        } else if (matches.length) {
          throw new Error('USER_ROLLBACK_NOT_CONFIRMED');
        }
      });
    }
    if (compensationFailures.length) {
      throw new Error('INVITATION_REDEMPTION_COMPENSATION_REQUIRED:' + compensationFailures.join('|'));
    }
    throw error;
  } finally {
    lock.releaseLock();
  }
  return {ok:true,session:rawSessionToken,expiresAt:sessionExpiresAt,user:sessionUser};
}

function identityGatewayRevokeInvitationV1_(actorSessionToken, invitationToken) {
  const actor = identityGatewayResolveSessionV1_(actorSessionToken);
  if (actor.role !== 'ADMIN' || !actor.permissions.includes('admin.users')) throw new Error('INVITATION_ADMIN_REQUIRED');
  const token = String(invitationToken || '');
  if (!token || token.length > 256) throw new Error('INVITATION_TOKEN_INVALID');
  const digest = identityGatewayDigestV1_(token);
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const currentActor = identityGatewayResolveSessionV1_(actorSessionToken,{skipTouch:true});
    if (currentActor.role !== 'ADMIN' || !currentActor.permissions.includes('admin.users')) throw new Error('INVITATION_ADMIN_REQUIRED');
    identityGatewayEnsureStorageV1_();
    const sh = identityGatewayGetStorageV1_().getSheetByName(IDENTITY_SESSION_V1_.INVITE_SHEET);
    const values = sh.getDataRange().getValues();
    const matches = [];
    values.slice(1).forEach((row,index) => { if (String(row[0]) === digest) matches.push(index+2); });
    if (matches.length !== 1) throw new Error('INVITATION_TOKEN_INVALID');
    if (values[matches[0]-1][7]) throw new Error('INVITATION_ALREADY_REDEEMED');
    const revokedAt = new Date().toISOString();
    sh.getRange(matches[0],9).setValue(revokedAt);
    const verifiedRows = sh.getDataRange().getValues();
    const verifiedMatches = verifiedRows.slice(1).filter(row => String(row[0] || '') === digest);
    if (verifiedMatches.length !== 1 || String(verifiedMatches[0][8] || '') !== revokedAt) {
      throw new Error('INVITATION_REVOCATION_NOT_CONFIRMED');
    }
    return {ok:true,revokedAt};
  } finally {
    lock.releaseLock();
  }
}
