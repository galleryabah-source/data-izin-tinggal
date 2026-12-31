'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');

const now = Date.now();
const token = 'session-token-for-runtime-contract';
const digest = crypto.createHash('sha256').update(token,'utf8').digest('base64url');
let onLockWait = null;
let auditFailureMode = null;
let sessionFailureMode = null;
let userRestoreFailureMode = null;
let userSetValuesCalls = 0;
const sheets = {
  IDENTITY_SESSIONS: { values: [
    ['session_digest','user_id','email','google_subject','issued_at','expires_at','revoked_at','last_seen_at'],
    [digest,'user-1','operator@gmail.com','google-subject-1',new Date(now-60*60*1000).toISOString(),new Date(now+3600000).toISOString(),'',new Date(now-60*1000).toISOString()]
  ]},
  IDENTITY_INVITATIONS: { values: [['invitation_digest','email','role','display_name','invited_by','created_at','expires_at','redeemed_at','revoked_at']] },
  PERMISSIONS: { values: [ ['role','permission'], ['OPERATOR','daily.read'], ['OPERATOR','daily.draft'] ] },
  USERS: { values: [
    ['user_id','email','display_name','role','status','password_hash','salt','created_at','updated_at'],
    ['user-1','operator@gmail.com','Operator','OPERATOR','ACTIVE','','','','']
  ]},
  AUDIT_LOG: { values: [['event_id','timestamp','actor','action','dataset_key','batch_id','affected_rows','status','details']] }
};
function sheet(name){const x=sheets[name];if(!x)return null;return {
 getLastRow:()=>x.values.length,
 getLastColumn:()=>x.values[0]?x.values[0].length:0,
 appendRow:row=>x.values.push(row.slice()),
 getRange:(r,c,nr,nc)=>({
  getValues:()=>x.values.slice(r-1,r-1+nr).map(row=>row.slice(c-1,c-1+nc)),
  setValue:value=>{if(!x.values[r-1])throw new Error('RANGE_NOT_FOUND');x.values[r-1][c-1]=value;if(sessionFailureMode==='write_then_throw'&&name==='IDENTITY_SESSIONS'&&c===7&&value){sessionFailureMode=null;throw new Error('SIMULATED_SESSION_ACK_FAILURE');}},
  setValues:matrix=>{if(name==='USERS'){userSetValuesCalls++;if(userRestoreFailureMode==='restore_second_write'&&userSetValuesCalls===2)throw new Error('SIMULATED_USER_RESTORE_FAILURE');}matrix.forEach((row,ri)=>{if(!x.values[r-1+ri])throw new Error('RANGE_NOT_FOUND');row.forEach((value,ci)=>{x.values[r-1+ri][c-1+ci]=value;});});}
 }),
 getDataRange:()=>({getValues:()=>x.values.map(row=>row.slice())})
};}
const context={
 Date,Math,Object,String,Number,Error,JSON,
 PropertiesService:{getScriptProperties:()=>({getProperty:key=>({
  INTAL_PRODUCTION_SCRIPT_ID:'production-script-project-id-123456789',
  INTAL_UAT_SCRIPT_ID:'uat-script-project-id-123456789',
  INTAL_UAT_SPREADSHEET_ID:'synthetic-spreadsheet-id-1234567890',
  SPREADSHEET_ID:'canonical-spreadsheet-id-1234567890'
 }[key]||null)})},
 ScriptApp:{getScriptId:()=>'production-script-project-id-123456789'},
 SHEETS:{USERS:'USERS',PERMISSIONS:'PERMISSIONS',AUDIT_LOG:'AUDIT_LOG'},
 getDb_:()=>({getSheetByName:sheet}),
 appendAudit_:(action,dataset,batch,affected,status,details,eventId)=>{if(auditFailureMode==='throw_before_write')throw new Error('SIMULATED_AUDIT_WRITE_FAILURE');sheets.AUDIT_LOG.values.push([eventId,new Date().toISOString(),'admin@example.gov.id',action,dataset,batch,affected,status,details]);if(auditFailureMode==='write_then_throw')throw new Error('SIMULATED_AUDIT_ACK_FAILURE');},
 ensureDailyPermissionMigration_:()=>{},
 ensureBackOfficePermissionMigration_:()=>{},
 getRolePermissions_:()=>{throw new Error('LEGACY_PERMISSION_MIGRATION_MUST_NOT_RUN');},
 Utilities:{
  DigestAlgorithm:{SHA_256:'SHA_256'},Charset:{UTF_8:'UTF_8'},
  computeDigest:(_alg,value)=>[...crypto.createHash('sha256').update(String(value),'utf8').digest()],
  base64EncodeWebSafe:bytes=>Buffer.from(bytes).toString('base64url'),
  getUuid:()=>crypto.randomUUID()
 },
 getRpcManifestEntryV1:name=>({
  'getDailyBootstrap':{access:'protected',permission:'daily.read'},
  'getBootstrap':{access:'protected',permission:'backoffice.access'},
  'getDailyDraft':{access:'protected',permission:'daily.draft'},
  'adminCreateUser':{access:'protected',permission:'admin.users'},
  'getPublicTvPassportDashboard':{access:'public_read_only',permission:null},
  'getGoogleIdentityClientConfigV1':{access:'public_onboarding',permission:null},
  'beginGoogleIdentitySignInV1':{access:'public_onboarding',permission:null},
  'redeemGoogleInvitationV1':{access:'public_onboarding',permission:null},
  'validateDailyInputPayloadV1':{access:'stateless_validation',permission:null},
  'doGet':{access:'web_entrypoint',permission:null},
  'getMyPermissions':{access:'self_scope',permission:null},
  'getWorkspaceIdentityUatProbeV1':{access:'uat_protected',permission:'workspace.uat.probe'}
 })[name]||null,
 LockService:{getScriptLock:()=>({waitLock(){if(onLockWait)onLockWait();},releaseLock(){}})}
};
vm.createContext(context);
context.getGoogleIdentityClientConfigV1=()=>({configured:true});
context.beginGoogleIdentitySignInV1=()=>({nonce:'n'});
context.redeemGoogleInvitationV1=()=>({ok:true});
context.getBootstrap=()=>({user:vm.runInContext('requireBackOfficeAccess_()',context)});
context.getDailyBootstrap=()=>({user:vm.runInContext("requirePermission_('daily.read')",context)});
vm.runInContext(fs.readFileSync(path.join(__dirname,'Auth.gs'),'utf8'),context);
context.ensureDailyPermissionMigration_=()=>{};
context.ensureBackOfficePermissionMigration_=()=>{};
vm.runInContext(fs.readFileSync(path.join(__dirname,'IdentityGatewayArgumentContracts.gs'),'utf8'),context);
vm.runInContext(fs.readFileSync(path.join(__dirname,'IdentityGatewayCore.gs'),'utf8'),context);
const gatewayCoreSource=fs.readFileSync(path.join(__dirname,'IdentityGatewayCore.gs'),'utf8');
assert.equal((gatewayCoreSource.match(/identityGatewayLogoutV1:function\(\)/g)||[]).length,1,'logout handler is registered exactly once in the static dispatcher');
assert(gatewayCoreSource.includes("if (!handler) throw new Error('RPC_DISPATCH_NOT_IMPLEMENTED');"),'dispatcher rejects any handler not present in the static registry');

const resolved=vm.runInContext('identityGatewayResolveSessionV1_('+JSON.stringify(token)+')',context);
assert.equal(resolved.userId,'user-1');
const validUserRow=sheets.USERS.values[1].slice();
const findUser=()=>vm.runInContext("identityGatewayFindUserByEmailV1_('operator@gmail.com')",context);
sheets.USERS.values.push(['user-1','other@example.gov.id','Duplicate ID','VIEWER','ACTIVE','','','','']);
assert.throws(findUser,/USER_IDENTITY_ID_AMBIGUOUS/,'Duplicate stable user IDs across different emails fail closed');
sheets.USERS.values.pop();
sheets.USERS.values[1][4]='SUSPENDED';
assert.throws(findUser,/USER_IDENTITY_RECORD_INVALID/,'Unknown account status values fail closed');
sheets.USERS.values[1]=validUserRow.slice();
sheets.USERS.values[1][0]='';
assert.throws(findUser,/USER_IDENTITY_RECORD_INVALID/,'Blank stable user IDs fail closed');
sheets.USERS.values[1]=validUserRow.slice();
const validSessionRow=sheets.IDENTITY_SESSIONS.values[1].slice();
const resolveSession=()=>vm.runInContext('identityGatewayResolveSessionV1_('+JSON.stringify(token)+',{skipTouch:true})',context);
sheets.IDENTITY_SESSIONS.values[1][4]=new Date(now+2*60*1000).toISOString();
sheets.IDENTITY_SESSIONS.values[1][5]=new Date(now+3*60*1000).toISOString();
sheets.IDENTITY_SESSIONS.values[1][7]=new Date(now+2*60*1000).toISOString();
assert.throws(resolveSession,/SESSION_ACTIVITY_INVALID/,'session issued materially in the future is rejected');
sheets.IDENTITY_SESSIONS.values[1]=validSessionRow.slice();
sheets.IDENTITY_SESSIONS.values[1][5]=new Date(now+30*60*1000).toISOString();
sheets.IDENTITY_SESSIONS.values[1][4]=new Date(now-60*1000).toISOString();
sheets.IDENTITY_SESSIONS.values[1][7]=new Date(now-2*60*1000).toISOString();
assert.throws(resolveSession,/SESSION_ACTIVITY_INVALID/,'last_seen_at before issued_at is rejected');
sheets.IDENTITY_SESSIONS.values[1]=validSessionRow.slice();
sheets.IDENTITY_SESSIONS.values[1][4]=new Date(now-60*1000).toISOString();
sheets.IDENTITY_SESSIONS.values[1][5]=new Date(now-30*1000).toISOString();
sheets.IDENTITY_SESSIONS.values[1][7]=new Date(now-60*1000).toISOString();
assert.throws(resolveSession,/SESSION_EXPIRED/,'expired session is rejected before timeline evaluation');
sheets.IDENTITY_SESSIONS.values[1]=validSessionRow.slice();

assert.equal(resolved.email,'operator@gmail.com');
assert.equal(vm.runInContext('IDENTITY_SESSION_V1_.SESSION_IDLE_TTL_SECONDS',context),30*60);
assert.equal(vm.runInContext('IDENTITY_SESSION_V1_.SESSION_TOUCH_INTERVAL_SECONDS',context),5*60);

// Activity older than the touch interval is refreshed on successful resolution.
sheets.IDENTITY_SESSIONS.values[1][7]=new Date(now-6*60*1000).toISOString();
vm.runInContext('identityGatewayResolveSessionV1_('+JSON.stringify(token)+')',context);
assert(Date.parse(sheets.IDENTITY_SESSIONS.values[1][7])>=now-1000,'successful resolution refreshes last_seen_at after the touch interval');

// A concurrent request may refresh activity after this request's initial read.
// The locked re-read must preserve that newer timestamp instead of overwriting it.
const concurrentLastSeen=new Date(now-60*1000).toISOString();
sheets.IDENTITY_SESSIONS.values[1][7]=new Date(now-6*60*1000).toISOString();
onLockWait=()=>{sheets.IDENTITY_SESSIONS.values[1][7]=concurrentLastSeen;};
vm.runInContext('identityGatewayResolveSessionV1_('+JSON.stringify(token)+')',context);
onLockWait=null;
assert.equal(sheets.IDENTITY_SESSIONS.values[1][7],concurrentLastSeen,'concurrent activity refresh is never overwritten by a stale timestamp');

// The touch lock revalidates revocation, absolute expiry, and idle expiry against
// the latest persisted row before writing activity.
sheets.IDENTITY_SESSIONS.values[1][7]=new Date(now-6*60*1000).toISOString();
vm.runInContext('identityGatewayResolveSessionV1_('+JSON.stringify(token)+')',context);
assert(Date.parse(sheets.IDENTITY_SESSIONS.values[1][7])>=now-1000,'normal touch still refreshes after the locked re-read');

// Internal callers that already hold ScriptLock explicitly skip nested touch locking.
sheets.IDENTITY_SESSIONS.values[1][7]=new Date(now-6*60*1000).toISOString();
let nestedLockAttempted=false;
onLockWait=()=>{nestedLockAttempted=true;};
vm.runInContext('identityGatewayResolveSessionV1_('+JSON.stringify(token)+',{skipTouch:true})',context);
onLockWait=null;
assert.equal(nestedLockAttempted,false,'skipTouch avoids nested ScriptLock acquisition for locked administrative revalidation');
assert.equal(Date.parse(sheets.IDENTITY_SESSIONS.values[1][7]),now-6*60*1000,'skipTouch does not mutate session activity');
sheets.IDENTITY_SESSIONS.values[1][7]=new Date(now-1*60*1000).toISOString();

// The locked touch must honor revocation that lands after the initial read.
sheets.IDENTITY_SESSIONS.values[1][7]=new Date(now-6*60*1000).toISOString();
onLockWait=()=>{sheets.IDENTITY_SESSIONS.values[1][6]=new Date(now).toISOString();};
assert.throws(()=>vm.runInContext('identityGatewayResolveSessionV1_('+JSON.stringify(token)+')',context),/SESSION_REVOKED/,'revocation during the touch wait is rechecked under lock');
onLockWait=null;
sheets.IDENTITY_SESSIONS.values[1][6]='';

// The locked touch must also honor idle expiry that crosses while waiting.
sheets.IDENTITY_SESSIONS.values[1][7]=new Date(now-6*60*1000).toISOString();
onLockWait=()=>{sheets.IDENTITY_SESSIONS.values[1][7]=new Date(now-31*60*1000).toISOString();};
assert.throws(()=>vm.runInContext('identityGatewayResolveSessionV1_('+JSON.stringify(token)+')',context),/SESSION_IDLE_EXPIRED/,'idle expiry is rechecked against the latest timestamp under lock');
onLockWait=null;
sheets.IDENTITY_SESSIONS.values[1][7]=new Date(now-1*60*1000).toISOString();

// Idle expiry is independent from the absolute eight-hour expiry.
sheets.IDENTITY_SESSIONS.values[1][7]=new Date(now-31*60*1000).toISOString();
assert.throws(()=>vm.runInContext('identityGatewayResolveSessionV1_('+JSON.stringify(token)+')',context),/SESSION_IDLE_EXPIRED/);
sheets.IDENTITY_SESSIONS.values[1][7]=new Date(now-1*60*1000).toISOString();

assert.equal(vm.runInContext("identityGatewayAuthorizeRpcV1_("+JSON.stringify(token)+",'getDailyBootstrap').permission",context),'daily.read');
assert.throws(()=>vm.runInContext('getCurrentUser_()',context),/GATEWAY_SESSION_REQUIRED/,'direct protected identity resolution is denied without trusted dispatcher context');
assert.throws(()=>context.getDailyBootstrap(),/GATEWAY_SESSION_REQUIRED/,'direct protected RPC invocation is denied even when an active user record exists');

const dispatched=vm.runInContext("identityGatewayDispatchRpcV1("+JSON.stringify(token)+",'getDailyBootstrap',[])",context);
assert.equal(dispatched.user.email,'operator@gmail.com');
assert.equal(dispatched.user.authenticated,true);
assert.equal(vm.runInContext('INTAL_RPC_IDENTITY_CONTEXT_V1_ === null',context),true,'Dispatcher clears trusted identity context after handler execution');

// Permission changes are re-read from the canonical role-permission table on
// every request; an existing session must not retain a stale permission set.
const dailyReadIndex=sheets.PERMISSIONS.values.findIndex(row=>row[0]==='OPERATOR'&&row[1]==='daily.read');
const revokedDailyPermission=sheets.PERMISSIONS.values.splice(dailyReadIndex,1)[0];
assert.throws(()=>vm.runInContext("identityGatewayDispatchRpcV1("+JSON.stringify(token)+",'getDailyBootstrap',[])",context),/FORBIDDEN/,'permission revocation takes effect for an existing session');
sheets.PERMISSIONS.values.splice(dailyReadIndex,0,revokedDailyPermission);

// Role changes are also live: the same session resolves the new role and
// permission set rather than retaining the role from session issuance.
sheets.PERMISSIONS.values.push(['SUPERVISOR','backoffice.access']);
sheets.IDENTITY_SESSIONS.values[1][7]=new Date(now-60*1000).toISOString();
sheets.USERS.values[1][3]='SUPERVISOR';
const promoted=vm.runInContext("identityGatewayDispatchRpcV1("+JSON.stringify(token)+",'getBootstrap',[])",context);
assert.equal(promoted.user.role,'SUPERVISOR','role changes are reloaded for an existing session');
sheets.USERS.values[1][3]='OPERATOR';
sheets.PERMISSIONS.values.pop();

// Deactivation invalidates all subsequent use of the user's existing session.
sheets.USERS.values[1][4]='INACTIVE';
assert.throws(()=>vm.runInContext("identityGatewayDispatchRpcV1("+JSON.stringify(token)+",'getDailyBootstrap',[])",context),/SESSION_USER_INACTIVE/,'inactive account cannot reuse an existing session');
sheets.USERS.values[1][4]='ACTIVE';
assert.throws(()=>vm.runInContext("identityGatewayDispatchRpcV1("+JSON.stringify(token)+",'adminCreateUser',[])",context),/FORBIDDEN/);
assert.equal(vm.runInContext('INTAL_RPC_IDENTITY_CONTEXT_V1_ === null',context),true,'trusted RPC context is cleared even when the handler throws');

// A nested trusted context must be restored exactly, not replaced or leaked.
vm.runInContext("INTAL_RPC_IDENTITY_CONTEXT_V1_={rpcName:'outer-test',user:{userId:'outer-user',email:'outer@example.com',role:'ADMIN',permissions:[]}}",context);
vm.runInContext("identityGatewayDispatchRpcV1("+JSON.stringify(token)+",'getDailyBootstrap',[])",context);
assert.equal(vm.runInContext("INTAL_RPC_IDENTITY_CONTEXT_V1_.rpcName",context),'outer-test','dispatcher restores a pre-existing trusted context after nested dispatch');
vm.runInContext('INTAL_RPC_IDENTITY_CONTEXT_V1_=null',context);
assert.throws(()=>vm.runInContext('identityGatewayLogoutV1()',context),/GATEWAY_SESSION_REQUIRED/,'logout endpoint cannot be invoked directly outside the gateway dispatcher');
assert.throws(()=>vm.runInContext("identityGatewayDispatchRpcV1("+JSON.stringify(token)+",'getDailyBootstrap','not-an-array')",context),/RPC_ARGUMENTS_INVALID/);
assert.throws(()=>vm.runInContext("identityGatewayAuthorizeRpcV1_("+JSON.stringify(token)+",'adminCreateUser')",context),/FORBIDDEN/);
assert.equal(vm.runInContext("identityGatewayAuthorizeRpcV1_('', 'getPublicTvPassportDashboard').publicAccess",context),true);
assert.equal(vm.runInContext("identityGatewayAuthorizeRpcV1_('', 'getGoogleIdentityClientConfigV1').publicAccess",context),true);
assert.equal(vm.runInContext("identityGatewayAuthorizeRpcV1_('', 'beginGoogleIdentitySignInV1').publicAccess",context),true);
assert.equal(vm.runInContext("identityGatewayAuthorizeRpcV1_('', 'redeemGoogleInvitationV1').publicAccess",context),true);
assert.equal(vm.runInContext("identityGatewayAuthorizeRpcV1_('', 'validateDailyInputPayloadV1').publicAccess",context),true);
assert.throws(()=>vm.runInContext("identityGatewayAuthorizeRpcV1_('', 'doGet')",context),/RPC_ENTRYPOINT_NOT_DISPATCHABLE/);
context.getRpcManifestEntryV1 = name => name === 'malformedRpc' ? {access:'protected',permission:null} : null;
assert.throws(()=>vm.runInContext("identityGatewayAuthorizeRpcV1_("+JSON.stringify(token)+",'malformedRpc')",context),/RPC_POLICY_INVALID/);
context.getRpcManifestEntryV1 = name => name === 'badAccessRpc' ? {access:'unclassified',permission:null} : null;
assert.throws(()=>vm.runInContext("identityGatewayAuthorizeRpcV1_("+JSON.stringify(token)+",'badAccessRpc')",context),/RPC_POLICY_INVALID/);
context.getRpcManifestEntryV1 = name => ({
  'getDailyBootstrap':{access:'protected',permission:'daily.read'},
  'getDailyDraft':{access:'protected',permission:'daily.draft'},
  'adminCreateUser':{access:'protected',permission:'admin.users'},
  'getPublicTvPassportDashboard':{access:'public_read_only',permission:null},
  'validateDailyInputPayloadV1':{access:'stateless_validation',permission:null},
  'doGet':{access:'web_entrypoint',permission:null},
  'getMyPermissions':{access:'self_scope',permission:null},
  'getWorkspaceIdentityUatProbeV1':{access:'uat_protected',permission:'workspace.uat.probe'}
})[name]||null;
assert.throws(()=>vm.runInContext("identityGatewayAuthorizeRpcV1_("+JSON.stringify(token)+",'getWorkspaceIdentityUatProbeV1')",context),/RPC_UAT_ONLY/);
assert.throws(()=>vm.runInContext("identityGatewayAuthorizeRpcV1_("+JSON.stringify(token)+",'unknownRpc')",context),/RPC_NOT_ALLOWLISTED/);
assert.deepEqual(Array.from(resolved.permissions),['daily.read','daily.draft']);
assert.equal(vm.runInContext("identityGatewayReadRolePermissionsV1_('OPERATOR').join(',')",context),'daily.read,daily.draft');
assert.throws(()=>vm.runInContext('identityGatewayResolveSessionV1_("wrong-token")',context),/SESSION_INVALID/);

// Role and permission changes are re-read from server-side records on each RPC.
sheets.PERMISSIONS.values.splice(1,2,['VIEWER','daily.read']);
sheets.USERS.values[1][3]='VIEWER';
assert.throws(()=>vm.runInContext("identityGatewayAuthorizeRpcV1_("+JSON.stringify(token)+",'getDailyDraft')",context),/FORBIDDEN/,'permission removal takes effect on the next protected RPC');
sheets.PERMISSIONS.values.push(['VIEWER','daily.draft']);
assert.equal(vm.runInContext("identityGatewayAuthorizeRpcV1_("+JSON.stringify(token)+",'getDailyDraft').permission",context),'daily.draft','current role and permission grants are re-read on the next protected RPC');

sheets.IDENTITY_SESSIONS.values[1][6]=new Date().toISOString();
assert.throws(()=>vm.runInContext('identityGatewayResolveSessionV1_('+JSON.stringify(token)+')',context),/SESSION_REVOKED/);
sheets.IDENTITY_SESSIONS.values[1][6]='';
sheets.IDENTITY_SESSIONS.values[1][5]=new Date(now-1000).toISOString();
assert.throws(()=>vm.runInContext('identityGatewayResolveSessionV1_('+JSON.stringify(token)+')',context),/SESSION_EXPIRED/);
sheets.IDENTITY_SESSIONS.values[1][5]=new Date(now+3600000).toISOString();
sheets.USERS.values[1][4]='DISABLED';
assert.throws(()=>vm.runInContext('identityGatewayResolveSessionV1_('+JSON.stringify(token)+')',context),/SESSION_USER_INACTIVE/);

 // Administrative lifecycle primitive revokes all active sessions for a target user.
 sheets.USERS.values[1][3]='ADMIN';
 sheets.USERS.values[1][4]='ACTIVE';
 sheets.PERMISSIONS.values.push(['ADMIN','admin.users']);
 sheets.USERS.values.push(['user-2','target@example.gov.id','Target','VIEWER','ACTIVE','','','','']);
 const targetDigest2=crypto.createHash('sha256').update('target-session-2','utf8').digest('base64url');
 sheets.IDENTITY_SESSIONS.values.push([targetDigest2,'user-2','target@example.gov.id','google-subject-2',new Date(now-60*1000).toISOString(),new Date(now+3600000).toISOString(),'','']);
 const revokeAll=()=>vm.runInContext('identityGatewayRevokeAllUserSessionsV1_('+JSON.stringify(token)+',"user-2")',context);
 const revokedResult=revokeAll();
 assert.equal(revokedResult.revokedCount,1,'all-session revocation reports the number of active sessions revoked');
 assert(sheets.IDENTITY_SESSIONS.values.slice(1).filter(row=>row[1]==='user-2').every(row=>Boolean(row[6])),'all target sessions are persisted as revoked');
 const revokedAgain=revokeAll();
 assert.equal(revokedAgain.revokedCount,0,'repeated all-session revocation is idempotent');
 assert.equal(revokedAgain.alreadyRevokedCount,1,'repeated revocation reports previously revoked sessions');


 // Status/role mutation updates the user and invalidates every existing session.
 sheets.USERS.values.push(['user-3','mutate@example.gov.id','Mutate Target','VIEWER','ACTIVE','','','','']);
 const mutationDigestA=crypto.createHash('sha256').update('mutation-session-a','utf8').digest('base64url');
 const mutationDigestB=crypto.createHash('sha256').update('mutation-session-b','utf8').digest('base64url');
 const issued=new Date(now-60*1000).toISOString(), expires=new Date(now+3600000).toISOString();
 sheets.IDENTITY_SESSIONS.values.push(
  [mutationDigestA,'user-3','mutate@example.gov.id','google-subject-a',issued,expires,'',''],
  [mutationDigestB,'user-3','mutate@example.gov.id','google-subject-b',issued,expires,'','']
 );
 const mutateUser=()=>vm.runInContext("identityGatewayMutateUserLifecycleV1_("+JSON.stringify(token)+",'user-3','DISABLED','AUDITOR')",context);
 const mutationResult=mutateUser();
 assert.equal(mutationResult.status,'DISABLED','lifecycle mutation persists the requested account status');
 assert.equal(mutationResult.role,'AUDITOR','lifecycle mutation persists the requested role');
 assert.equal(mutationResult.revokedSessions,2,'role/status mutation revokes every prior active session');
 assert.equal(sheets.USERS.values.filter(row=>row[0]==='user-3')[0][3],'AUDITOR','role mutation is persisted');
 assert.equal(sheets.USERS.values.filter(row=>row[0]==='user-3')[0][4],'DISABLED','status mutation is persisted');
 assert(sheets.IDENTITY_SESSIONS.values.filter(row=>row[1]==='user-3').every(row=>Boolean(row[6])),'all prior sessions are persisted as revoked');
 assert.equal(sheets.AUDIT_LOG.values.filter(row=>row[3]==='USER_LIFECYCLE_UPDATE'&&row[8].includes('user-3')).length,1,'successful lifecycle mutation persists exactly one audit event');
 assert.throws(()=>vm.runInContext("identityGatewayMutateUserLifecycleV1_("+JSON.stringify(token)+",'user-1','INACTIVE','VIEWER')",context),/USER_SELF_MUTATION_FORBIDDEN/,'administrator cannot mutate own account through routine lifecycle path');
 assert.throws(()=>vm.runInContext("identityGatewayMutateUserLifecycleV1_("+JSON.stringify(token)+",'user-3','ACTIVE','ADMIN')",context),/USER_ROLE_INVALID/,'routine lifecycle mutation cannot grant ADMIN');
 // A conclusively absent lifecycle audit event compensates both user and sessions.
 sheets.USERS.values.push(['user-4','audit-fail@example.gov.id','Audit Fail','VIEWER','ACTIVE','','','','']);
 const auditFailDigest=crypto.createHash('sha256').update('lifecycle-audit-fail','utf8').digest('base64url');
 sheets.IDENTITY_SESSIONS.values.push([auditFailDigest,'user-4','audit-fail@example.gov.id','google-subject-fail',issued,expires,'','']);
 const beforeAuditFailUsers=sheets.USERS.values.find(row=>row[0]==='user-4').slice();
 auditFailureMode='throw_before_write';
 assert.throws(()=>vm.runInContext("identityGatewayMutateUserLifecycleV1_("+JSON.stringify(token)+",'user-4','DISABLED','AUDITOR')",context),/USER_LIFECYCLE_AUDIT_NOT_PERSISTED/,'missing lifecycle audit event rejects the mutation');
 auditFailureMode=null;
 const restoredAuditFailUser=sheets.USERS.values.find(row=>row[0]==='user-4');
 assert.deepEqual(restoredAuditFailUser,beforeAuditFailUsers,'missing audit event restores original user row');
 assert.equal(sheets.IDENTITY_SESSIONS.values.find(row=>row[1]==='user-4')[6],'','missing audit event restores prior active session state');
 // If compensation itself fails, the lifecycle mutation must surface recovery-required.
 sheets.USERS.values.push(['user-8','restore-fail@example.gov.id','Restore Fail','VIEWER','ACTIVE','','','','']);
 const restoreFailDigest=crypto.createHash('sha256').update('lifecycle-restore-fail','utf8').digest('base64url');
 sheets.IDENTITY_SESSIONS.values.push([restoreFailDigest,'user-8','restore-fail@example.gov.id','google-subject-restore-fail',issued,expires,'','']);
 userSetValuesCalls=0;
 userRestoreFailureMode='restore_second_write';
 auditFailureMode='throw_before_write';
 assert.throws(()=>vm.runInContext("identityGatewayMutateUserLifecycleV1_("+JSON.stringify(token)+",'user-8','DISABLED','AUDITOR')",context),/USER_LIFECYCLE_RECOVERY_REQUIRED:user_restore:SIMULATED_USER_RESTORE_FAILURE/,'failed compensation is reported as recovery-required');
 auditFailureMode=null;
 userRestoreFailureMode=null;
 const unresolvedUser=sheets.USERS.values.find(row=>row[0]==='user-8');
 assert.equal(unresolvedUser[3],'AUDITOR','failed user compensation is not falsely reported as rolled back');
 assert.equal(unresolvedUser[4],'DISABLED','failed user compensation remains visible for operator recovery');
 assert.equal(sheets.IDENTITY_SESSIONS.values.find(row=>row[1]==='user-8')[6],'','session compensation still runs after user restore failure');
 // A session write that persists then throws is compensated and verified with the user row.
 sheets.USERS.values.push(['user-6','session-fail@example.gov.id','Session Fail','VIEWER','ACTIVE','','','','']);
 const sessionFailDigest=crypto.createHash('sha256').update('lifecycle-session-fail','utf8').digest('base64url');
 sheets.IDENTITY_SESSIONS.values.push([sessionFailDigest,'user-6','session-fail@example.gov.id','google-subject-session-fail',issued,expires,'','']);
 const beforeSessionFailUser=sheets.USERS.values.find(row=>row[0]==='user-6').slice();
 sessionFailureMode='write_then_throw';
 assert.throws(()=>vm.runInContext("identityGatewayMutateUserLifecycleV1_("+JSON.stringify(token)+",'user-6','DISABLED','AUDITOR')",context),/SIMULATED_SESSION_ACK_FAILURE/,'session acknowledgement failure rejects lifecycle mutation');
 assert.deepEqual(sheets.USERS.values.find(row=>row[0]==='user-6'),beforeSessionFailUser,'session write failure restores original user row');
 assert.equal(sheets.IDENTITY_SESSIONS.values.find(row=>row[1]==='user-6')[6],'','session write failure restores active session marker');
 // Session issuance returns the account identity re-read under the issuance lock.
 sheets.USERS.values.push(['user-7','issue-race@example.gov.id','Issue Race','VIEWER','ACTIVE','','','','']);
 onLockWait=()=>{sheets.USERS.values.find(row=>row[0]==='user-7')[3]='AUDITOR';onLockWait=null;};
 const issuedSession=vm.runInContext("identityGatewayIssueSessionV1_({email:'issue-race@example.gov.id',subject:'google-issue-race'})",context);
 assert.equal(issuedSession.user.role,'AUDITOR','session issuance returns the role revalidated inside ScriptLock, not the stale pre-lock role');
 const issuedSessionRow=sheets.IDENTITY_SESSIONS.values.find(row=>row[3]==='google-issue-race');
 assert(issuedSessionRow&&issuedSessionRow[1]==='user-7','session issuance persists the lock-revalidated account identity');
 // If append acknowledgement is lost after persistence, readback must recognize the event and retain the mutation.
 sheets.USERS.values.push(['user-5','audit-ack@example.gov.id','Audit Ack','VIEWER','ACTIVE','','','','']);
 auditFailureMode='write_then_throw';
 const ackResult=vm.runInContext("identityGatewayMutateUserLifecycleV1_("+JSON.stringify(token)+",'user-5','INACTIVE','AUDITOR')",context);
 auditFailureMode=null;
 assert.equal(ackResult.status,'INACTIVE','persisted audit event is verified despite append acknowledgement failure');
 assert.equal(sheets.AUDIT_LOG.values.filter(row=>row[3]==='USER_LIFECYCLE_UPDATE'&&row[8].includes('user-5')).length,1,'audit acknowledgement recovery preserves exactly one event');


console.log('Identity Gateway session runtime contract passed.');
