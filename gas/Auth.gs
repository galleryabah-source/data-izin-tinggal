function workspaceIdentityEnforcementEnabledV1_(){
  if(typeof PropertiesService==='undefined')return false;
  return PropertiesService.getScriptProperties().getProperty('INTAL_WORKSPACE_IDENTITY_ENFORCEMENT')==='true';
}
function getWorkspaceIdentityV1_(){
  const email=String(Session.getActiveUser().getEmail()||'').trim().toLowerCase();
  if(!email)throw new Error('UNAUTHENTICATED');
  const rawDomains=String(PropertiesService.getScriptProperties().getProperty('INTAL_WORKSPACE_ALLOWED_DOMAINS')||'').trim();
  const domains=rawDomains.split(/[;,\s]+/).map(x=>x.trim().toLowerCase().replace(/^@/,'')).filter(Boolean);
  if(!domains.length)throw new Error('WORKSPACE_DOMAIN_POLICY_MISSING');
  const at=email.lastIndexOf('@');
  const domain=at>0?email.slice(at+1):'';
  if(!domain||!domains.includes(domain))throw new Error('UNAUTHENTICATED');
  return {email,domain,provider:'GOOGLE_WORKSPACE'};
}
function getCurrentIdentity_(){
  if(workspaceIdentityEnforcementEnabledV1_())return getWorkspaceIdentityV1_().email;
  // Transitional compatibility only until an isolated USER_ACCESSING deployment
  // has passed identity and storage-access tests.
  return String(Session.getActiveUser().getEmail()||'').trim().toLowerCase();
}
function ensureDailyPermissionMigration_(){
  if(typeof PropertiesService==='undefined'||typeof LockService==='undefined'||typeof DEFAULT_ROLES==='undefined')return;
  const props=PropertiesService.getScriptProperties(),flag='INTAL_DAILY_PERMISSIONS_MIGRATED_V1';
  if(props.getProperty(flag)==='true')return;
  const lock=LockService.getScriptLock();lock.waitLock(30000);
  try{
    if(props.getProperty(flag)==='true')return;
    const storageContext = typeof identityGatewayStorageContextV1_ === 'function' ? identityGatewayStorageContextV1_() : {environment:'PRODUCTION'};
    if (storageContext.environment === 'UAT') return;
    const identityStorage = typeof identityGatewayGetStorageV1_ === 'function' ? identityGatewayGetStorageV1_() : getDb_();
    const sh=identityStorage.getSheetByName(SHEETS.PERMISSIONS);
    const values=sh.getDataRange().getValues(),existing=new Set(values.slice(1).map(r=>String(r[0]||'').trim().toUpperCase()+'|'+String(r[1]||'').trim()));
    const missing=[];
    Object.keys(DEFAULT_ROLES).forEach(role=>DEFAULT_ROLES[role].filter(p=>p.indexOf('daily.')===0).forEach(permission=>{
      const key=role+'|'+permission;if(!existing.has(key))missing.push([role,permission]);
    }));
    if(missing.length)sh.getRange(sh.getLastRow()+1,1,missing.length,2).setValues(missing);
    props.setProperty(flag,'true');
  }finally{lock.releaseLock();}
}
function ensureBackOfficePermissionMigration_(){
  if(typeof PropertiesService==='undefined'||typeof LockService==='undefined')return;
  const props=PropertiesService.getScriptProperties(),flag='INTAL_BACKOFFICE_ACCESS_PERMISSION_MIGRATED_V1';
  if(props.getProperty(flag)==='true')return;
  const lock=LockService.getScriptLock();lock.waitLock(30000);
  try{
    if(props.getProperty(flag)==='true')return;
    const storageContext = typeof identityGatewayStorageContextV1_ === 'function' ? identityGatewayStorageContextV1_() : {environment:'PRODUCTION'};
    if (storageContext.environment === 'UAT') return;
    const identityStorage = typeof identityGatewayGetStorageV1_ === 'function' ? identityGatewayGetStorageV1_() : getDb_();
    const sh=identityStorage.getSheetByName(SHEETS.PERMISSIONS);
    if(!sh)throw new Error('PERMISSIONS_STORAGE_NOT_INITIALIZED');
    const values=sh.getDataRange().getValues();
    if(!values.length||String(values[0][0]||'').trim().toLowerCase()!=='role'||String(values[0][1]||'').trim().toLowerCase()!=='permission')throw new Error('PERMISSIONS_SCHEMA_INVALID');
    const existing=new Set(values.slice(1).map(r=>String(r[0]||'').trim().toUpperCase()+'|'+String(r[1]||'').trim()));
    const missing=['ADMIN','SUPERVISOR'].filter(role=>!existing.has(role+'|backoffice.access'));
    if(missing.length)sh.getRange(sh.getLastRow()+1,1,missing.length,2).setValues(missing.map(role=>[role,'backoffice.access']));
    props.setProperty(flag,'true');
  }finally{lock.releaseLock();}
}
function getRolePermissions_(role){
  const normalized=String(role||'').trim().toUpperCase();
  if(!normalized) return [];
  // The Gateway reader owns environment selection and reads the selected store.
  if(typeof identityGatewayReadRolePermissionsV1_ === 'function') {
    return identityGatewayReadRolePermissionsV1_(normalized);
  }
  // Legacy production fallback only when the Gateway module is not loaded.
  ensureDailyPermissionMigration_();
  ensureBackOfficePermissionMigration_();
  const sh=getDb_().getSheetByName(SHEETS.PERMISSIONS),v=sh.getDataRange().getValues();
  const assigned=v.slice(1).filter(r=>String(r[0]).trim().toUpperCase()===normalized).map(r=>String(r[1]).trim());
  return Array.from(new Set(assigned));
}
// Server-only context set by the static RPC dispatcher after validating
// the opaque Identity Gateway session. Browser arguments cannot set this value.
if (typeof INTAL_RPC_IDENTITY_CONTEXT_V1_ === 'undefined') INTAL_RPC_IDENTITY_CONTEXT_V1_ = null;
function getCurrentUser_(){
  const rpcContext = INTAL_RPC_IDENTITY_CONTEXT_V1_;
  if (rpcContext && rpcContext.user && rpcContext.rpcName) {
    const user = rpcContext.user;
    if (!user.userId || !user.email || !user.role || !Array.isArray(user.permissions)) {
      throw new Error('RPC_IDENTITY_CONTEXT_INVALID');
    }
    return {
      authenticated:true,
      email:String(user.email).trim().toLowerCase(),
      userId:String(user.userId),
      displayName:String(user.displayName || user.email),
      role:String(user.role).trim().toUpperCase(),
      permissions:user.permissions.slice()
    };
  }
  // No direct Session.getActiveUser() fallback is permitted for protected
  // RPCs. Apps Script exposes top-level functions to google.script.run;
  // therefore every protected handler must execute inside the trusted
  // Identity Gateway dispatcher context.
  throw new Error('GATEWAY_SESSION_REQUIRED');
}
const BACKOFFICE_ROLES_ = Object.freeze(['ADMIN','SUPERVISOR']);
function requirePermission_(permission){const u=getCurrentUser_();if(!u.authenticated)throw new Error('UNAUTHENTICATED');if(!u.permissions.includes(permission))throw new Error('FORBIDDEN: '+permission);return u;}
function requireBackOfficeAccess_(){const u=getCurrentUser_();if(!u.authenticated)throw new Error('BACKOFFICE_AUTH_REQUIRED');if(!BACKOFFICE_ROLES_.includes(u.role))throw new Error('BACKOFFICE_ACCESS_DENIED');return u;}
function adminCreateUser(email,displayName,role){
  requirePermission_('admin.users');
  const normalized=String(email||'').trim().toLowerCase();
  const normalizedRole=String(role||'').trim().toUpperCase();
  const name=String(displayName||normalized).trim();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)||!['SUPERVISOR','OPERATOR','VIEWER','AUDITOR'].includes(normalizedRole)||!name){
    throw new Error('Email/nama/role tidak valid.');
  }
  if(name.length>120)throw new Error('Nama pengguna maksimal 120 karakter.');

  const lock=LockService.getScriptLock();
  lock.waitLock(30000);
  try{
    requirePermission_('admin.users');
    if(workspaceIdentityEnforcementEnabledV1_()){
      const identity=getWorkspaceIdentityV1_();
      const rawDomains=String(PropertiesService.getScriptProperties().getProperty('INTAL_WORKSPACE_ALLOWED_DOMAINS')||'').trim();
      const domains=rawDomains.split(/[;,\s]+/).map(x=>x.trim().toLowerCase().replace(/^@/,'')).filter(Boolean);
      const targetDomain=normalized.slice(normalized.lastIndexOf('@')+1);
      if(!identity.domain||!domains.includes(targetDomain))throw new Error('WORKSPACE_DOMAIN_NOT_ALLOWED');
    }

    const identityStorage=typeof identityGatewayGetStorageV1_==='function'?identityGatewayGetStorageV1_():getDb_();
    const userSheet=identityStorage.getSheetByName(SHEETS.USERS);
    const auditSheet=identityStorage.getSheetByName(SHEETS.AUDIT_LOG);
    if(!userSheet||!auditSheet)throw new Error('USER_CREATE_STORAGE_NOT_INITIALIZED');
    const values=userSheet.getDataRange().getValues();
    const headers=(values[0]||[]).map(String);
    const emailIndex=headers.indexOf('email');
    const userIdIndex=headers.indexOf('user_id');
    const roleIndex=headers.indexOf('role'),statusIndex=headers.indexOf('status');
    if(emailIndex<0||userIdIndex<0||roleIndex<0||statusIndex<0)throw new Error('USERS_SCHEMA_INVALID');
    if(values.slice(1).some(row=>String(row[emailIndex]||'').trim().toLowerCase()===normalized)){
      throw new Error('USER_EMAIL_ALREADY_EXISTS');
    }

    const userId=Utilities.getUuid(),now=nowIso_();
    const auditEventId=Utilities.getUuid();
    const auditDetails=JSON.stringify({email:normalized,role:normalizedRole});
    let userWriteAttempted=false;
    let auditOutcome='not_attempted';
    try{
      userWriteAttempted=true;
      userSheet.appendRow([userId,normalized,name,normalizedRole,'ACTIVE','','',now,now]);
      const persistedUsers=userSheet.getDataRange().getValues();
      const userMatches=persistedUsers.slice(1).filter(row=>
        String(row[userIdIndex]||'')===userId&&
        String(row[emailIndex]||'').trim().toLowerCase()===normalized&&
        String(row[roleIndex]||'').toUpperCase()===normalizedRole&&
        String(row[statusIndex]||'').toUpperCase()==='ACTIVE'
      );
      if(userMatches.length!==1)throw new Error('USER_CREATE_WRITE_NOT_CONFIRMED');

      let auditAppendError=null;
      try{
        appendAudit_('USER_CREATE','', '',1,'SUCCESS',auditDetails,auditEventId);
      }catch(error){
        auditAppendError=error;
      }
      try{
        const auditValues=auditSheet.getDataRange().getValues();
        const auditHeaders=(auditValues[0]||[]).map(String);
        const eventIndex=auditHeaders.indexOf('event_id');
        const actionIndex=auditHeaders.indexOf('action');
        const statusIndex=auditHeaders.indexOf('status');
        const detailsIndex=auditHeaders.indexOf('details');
        if([eventIndex,actionIndex,statusIndex,detailsIndex].some(index=>index<0)){
          throw new Error('AUDIT_SCHEMA_INVALID');
        }
        const auditMatches=auditValues.slice(1).filter(row=>String(row[eventIndex]||'')===auditEventId);
        if(auditMatches.length===1&&String(auditMatches[0][actionIndex]||'')==='USER_CREATE'&&
           String(auditMatches[0][statusIndex]||'')==='SUCCESS'&&String(auditMatches[0][detailsIndex]||'')===auditDetails){
          auditOutcome='verified';
        }else if(auditMatches.length===0){
          auditOutcome='absent';
        }else{
          auditOutcome='unknown';
        }
      }catch(auditReadError){
        auditOutcome='unknown';
      }
      if(auditOutcome==='unknown'){
        throw new Error('USER_CREATE_AUDIT_STATE_UNCONFIRMED');
      }
      if(auditOutcome==='absent'){
        throw new Error('USER_CREATE_AUDIT_NOT_PERSISTED'+(auditAppendError?':'+String(auditAppendError.message||auditAppendError):''));
      }
      return {ok:true,userId};
    }catch(error){
      if(auditOutcome==='verified')throw error;
      if(auditOutcome==='unknown'){
        throw new Error('USER_CREATE_RECOVERY_REQUIRED:AUDIT_STATE_UNCONFIRMED:'+String(error&&error.message||error));
      }
      if(userWriteAttempted){
        const failures=[];
        try{
          const current=userSheet.getDataRange().getValues();
          const matches=[];
          current.slice(1).forEach((row,index)=>{if(String(row[userIdIndex]||'')===userId)matches.push(index+2);});
          if(matches.length>1)throw new Error('USER_ROLLBACK_TARGET_AMBIGUOUS');
          if(matches.length===1)userSheet.deleteRow(matches[0]);
        }catch(rollbackError){
          failures.push('user_delete:'+String(rollbackError&&rollbackError.message||rollbackError));
        }
        try{
          const current=userSheet.getDataRange().getValues();
          if(current.slice(1).some(row=>String(row[userIdIndex]||'')===userId))throw new Error('USER_ROLLBACK_NOT_CONFIRMED');
        }catch(verifyError){
          failures.push('user_delete_verify:'+String(verifyError&&verifyError.message||verifyError));
        }
        if(failures.length)throw new Error('USER_CREATE_RECOVERY_REQUIRED:'+failures.join('|'));
      }
      throw error;
    }
  }finally{
    lock.releaseLock();
  }
}
function bootstrapAdmin_(email,displayName){
  const normalized=String(email||'').trim().toLowerCase();
  const name=String(displayName||'Administrator').trim();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)||!name||name.length>120)throw new Error('Email admin/nama tidak valid.');
  const lock=LockService.getScriptLock();
  lock.waitLock(30000);
  try{
    const ss=typeof identityGatewayGetStorageV1_ === 'function' ? identityGatewayGetStorageV1_() : getDb_();
    const sh=ss.getSheetByName(SHEETS.USERS);
    if(!sh)throw new Error('USERS_SCHEMA_INVALID');
    const values=sh.getDataRange().getValues();
    if(values.length>1)throw new Error('Bootstrap admin hanya boleh dijalankan pada USERS yang masih kosong.');
    const id=Utilities.getUuid(),now=nowIso_();
    sh.appendRow([id,normalized,name,'ADMIN','ACTIVE','','',now,now]);
    const persisted=sh.getDataRange().getValues();
    const matches=persisted.slice(1).filter(row=>String(row[0]||'')===id&&String(row[1]||'').trim().toLowerCase()===normalized&&String(row[3]||'').toUpperCase()==='ADMIN'&&String(row[4]||'').toUpperCase()==='ACTIVE');
    if(matches.length!==1)throw new Error('BOOTSTRAP_ADMIN_WRITE_NOT_CONFIRMED');
    return {ok:true,email:normalized,role:'ADMIN',userId:id};
  }finally{
    lock.releaseLock();
  }
}
