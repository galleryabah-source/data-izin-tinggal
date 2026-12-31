const fs=require('fs');
const path=require('path');
const vm=require('vm');

const files=fs.readdirSync(__dirname).filter(x=>/\.(gs|js)$/.test(x));
for(const name of files){new Function(fs.readFileSync(path.join(__dirname,name),'utf8'));}

const assert=(condition,message)=>{if(!condition)throw new Error('TEST FAILED: '+message);};
assert(!fs.existsSync(path.join(__dirname,'KanwilOcrRegression.test.js')) && fs.existsSync(path.join(__dirname,'..','tests','KanwilOcrRegression.test.js')), 'Node-only Kanwil OCR regression test stays outside the Apps Script source directory');
const read=(name)=>fs.readFileSync(path.join(__dirname,name),'utf8');
const mobileHtml=fs.readFileSync(path.join(__dirname,'tv-mobile.html'),'utf8');
assert(mobileHtml.includes('INTAL TV MOBILE'),'Dedicated INTAL TV Mobile page exists');
assert(mobileHtml.includes('getPublicTvResidenceDashboard')&&mobileHtml.includes('getPublicTvPassportDashboard'),'Mobile uses canonical read-only dashboard services');
assert(mobileHtml.includes('getPublicTvResidenceMap')&&mobileHtml.includes('getPublicTvPassportMap'),'Mobile uses existing canonical GIS services');
assert(mobileHtml.includes('viewport-fit=cover')&&mobileHtml.includes('@media(min-width:600px)'),'Mobile layout supports safe areas and larger screens');
assert(mobileHtml.includes('setInterval(()=>refresh(true),300000)'),'Mobile refresh cadence is bounded to five minutes');
const mobileScriptStart=mobileHtml.indexOf('<script>')+'<script>'.length;
const mobileScriptEnd=mobileHtml.indexOf('</script>',mobileScriptStart);
const mobileScriptMatch=mobileScriptStart>='<script>'.length&&mobileScriptEnd>mobileScriptStart?{1:mobileHtml.slice(mobileScriptStart,mobileScriptEnd)}:null;
assert(!!mobileScriptMatch,'INTAL TV Mobile contains a script block');
try{new Function(mobileScriptMatch[1]);}catch(e){throw new Error('TEST FAILED: INTAL TV Mobile script syntax: '+e.message);}
const dailyInputCode=read('DailyInputService.gs');
assert(dailyInputCode.includes("if(dailyId===canonicalId)throw new Error('DAILY_INPUT_MUST_BE_SEPARATE_FROM_CANONICAL')"),'Daily input fails closed when staging and canonical IDs match');
assert(!dailyInputCode.includes("SpreadsheetApp.create('INTAL Daily Input Staging')"),'Daily input request path never auto-creates a replacement staging spreadsheet');
const readinessStart=dailyInputCode.indexOf('function dailyStagingReadinessV1_()');
const readinessEnd=dailyInputCode.indexOf('function provisionDailyInputStorageV1()',readinessStart);
const readinessCode=dailyInputCode.slice(readinessStart,readinessEnd);
assert(!readinessCode.includes('insertSheet(')&&!readinessCode.includes('setValues(')&&!readinessCode.includes('setFrozenRows('),'Daily staging readiness check is read-only');
assert(dailyInputCode.includes("function provisionDailyInputStorageV1()")&&dailyInputCode.includes("requirePermission_('admin.config')"),'Daily staging provisioning is explicit and admin-authorized');
const routeCode=read('Code.gs');
assert(routeCode.includes("const allowedViews=['daily','tv','tv-mobile','kanwil']"),'TV Mobile remains an explicitly allowlisted shell route');
assert(routeCode.includes("'tv-mobile'")&&routeCode.includes('createTemplateFromFile(file)'),'doGet allowlists and resolves the TV mobile template');
assert(mobileHtml.includes('data-nav="menu"')&&mobileHtml.includes('data-nav="services"'),'Mobile has persistent bottom navigation');
assert(mobileHtml.includes('body[data-screen="home"] .status')&&mobileHtml.includes("document.body.dataset.screen='home';"),'Mobile initializes and scopes app chrome by active screen');
assert(mobileHtml.includes('max-width:560px')&&mobileHtml.includes('min-height:70px')&&mobileHtml.includes('safe-area-inset-top'),'Mobile uses app-like viewport, touch targets, and safe-area layout');
assert(mobileHtml.includes('.bottom-nav{width:100%;max-width:none;left:0;right:0;margin:0}'),'Bottom navigation is edge-to-edge and not capped to a desktop shell width');
assert(mobileHtml.includes('.shell{width:100%;max-width:none;min-width:0;margin:0;')&&mobileHtml.includes('@media(min-width:600px)')&&mobileHtml.includes('.office-list{grid-template-columns:1fr}'),'Mobile shell stays edge-to-edge and preserves phone-first layout even when iframe viewport is wide');
assert(mobileHtml.includes('html,body{width:100%;min-width:0;max-width:100%;margin:0}')&&mobileHtml.includes('.shell{display:block;width:100%;max-width:none;min-width:0;margin:0}'),'Final shell rule explicitly removes the max-width cap');
assert(mobileHtml.includes('.bottom-nav{width:100%;max-width:none;left:0;right:0;margin:0;padding-left:max(8px,env(safe-area-inset-left));padding-right:max(8px,env(safe-area-inset-right))}'),'Final bottom navigation rule removes the max-width cap');
assert(mobileHtml.includes('.bottom-nav{width:100%;max-width:none;left:0;right:0;margin:0;padding-left:max(8px,env(safe-area-inset-left));padding-right:max(8px,env(safe-area-inset-right))}')&&mobileHtml.includes('env(safe-area-inset-left)'),'Bottom navigation spans the app viewport and respects horizontal safe areas');
assert(mobileHtml.includes('@media(max-width:359px)')&&mobileHtml.includes('@media(orientation:landscape) and (max-height:500px)'),'Mobile supports narrow portrait and short landscape viewports');
assert(mobileHtml.includes('body[data-screen="map"] #mapSection .map-wrap{height:calc(100dvh - 176px);min-height:280px}'),'Map height adapts to dynamic viewport and compact app chrome');

assert(mobileHtml.includes('body:not([data-screen="home"]) .kpis{display:none}'),'Global dashboard KPIs do not persist on every app screen');
assert(mobileHtml.includes('function renderDistribution')&&mobileHtml.includes('function renderServicePoints'),'Mobile includes service distribution and service-point views');
assert(mobileHtml.includes('id="mapSection"')&&mobileHtml.includes('id="officesSection"')&&mobileHtml.includes('id="trendSection"'),'Mobile content is separated into dedicated app screens');
assert(mobileHtml.includes("activeScreen=nav")&&mobileHtml.includes("window.scrollTo({top:0,behavior:'smooth'})"),'Bottom navigation switches screens instead of scrolling through a long page');
assert(mobileHtml.includes('serviceTabDistribution')&&mobileHtml.includes('serviceTabPoints'),'Service distribution and service points have separate subviews');
assert(mobileHtml.includes("if(nav==='points'){serviceSubscreen='points';nav='services';}"),'Menu deep link opens the service-points subview');
assert(mobileHtml.includes("$('offices').addEventListener('click'"),'Office selection retains a delegated click handler');
assert(mobileHtml.includes('.app-map .map-wrap{height:calc(100dvh - 265px)'),'Map screen expands to the available mobile viewport');
const workspaceHtml=read('index.html');
assert(workspaceHtml.includes('Input Layanan Kanwil')&&workspaceHtml.includes('>STAGING</span>')&&!workspaceHtml.includes('REVIEW ONLY</span>'),'Kanwil navigation no longer advertises review-only mode and does not falsely claim live activation');
assert(workspaceHtml.includes('href="<?= WEB_APP_URL ?>?view=kanwil" target="_top"')&&!workspaceHtml.includes('href="?view=kanwil" target="_blank"'),'Kanwil navigation opens the deployed web app in the current top-level tab using its canonical URL');
assert(workspaceHtml.includes('INTAL TV Smartphone')&&workspaceHtml.includes("WEB_APP_URL+'?view=tv-mobile'"),'Workspace provides a dedicated INTAL TV Smartphone menu entry');
const tvHtml=fs.readFileSync(path.join(__dirname,'tv.html'),'utf8');
const tvScriptMatch=tvHtml.match(/<script[^>]*>([\s\S]*?)<\/script>/i);
assert(!!tvScriptMatch,'INTAL TV HTML contains a script block');
try{new Function(tvScriptMatch[1]);}catch(e){throw new Error('TEST FAILED: INTAL TV script syntax: '+e.message);}
const workspaceStatusDoc=fs.readFileSync(path.join(__dirname,'..','docs','INTAL-FULL-HARDENING-STATUS-AND-WORKSPACE-UAT-2026-12-03.md'),'utf8');
const workspaceSameProjectDoc=fs.readFileSync(path.join(__dirname,'..','docs','INTAL-WORKSPACE-IDENTITY-UAT-SAME-PROJECT.md'),'utf8');
assert(workspaceStatusDoc.includes('existing Apps Script project with a second, non-production web-app deployment'),'Workspace UAT uses the existing project and a separate deployment');
assert(!workspaceStatusDoc.includes('Runtime testing must use a separate Apps Script project'),'Workspace UAT documentation does not mandate a conflicting second project');
assert(workspaceStatusDoc.includes('INTAL_WORKSPACE_UAT_SPREADSHEET_ID')&&workspaceStatusDoc.includes('INTAL_WORKSPACE_UAT_ALLOWED_DOMAINS')&&workspaceStatusDoc.includes('Do not toggle'),'UAT storage, domain policy, and global enforcement properties are explicitly isolated');
assert(workspaceSameProjectDoc.includes('must not call canonical `getDb_()`')&&workspaceSameProjectDoc.includes('Do not toggle the project-wide')&&workspaceSameProjectDoc.includes('`workspace.uat.probe`'),'Same-project UAT probe cannot reuse canonical storage, change global enforcement, or omit its dedicated permission');
const authCode=read('Auth.gs');
assert(authCode.includes('function bootstrapAdmin_(')&&!authCode.includes('function bootstrapAdmin('),'bootstrap admin bootstrap is private to Apps Script editor and not callable from google.script.run');
const bootstrapBody=authCode.slice(authCode.indexOf('function bootstrapAdmin_('));
assert(bootstrapBody.includes('lock.waitLock(30000)')&&bootstrapBody.includes('lock.releaseLock()'),'Editor-only admin bootstrap serializes the empty-users check and write');
assert(bootstrapBody.includes("if(values.length>1)throw new Error('Bootstrap admin")&&bootstrapBody.includes('BOOTSTRAP_ADMIN_WRITE_NOT_CONFIRMED'),'Admin bootstrap rechecks empty storage under lock and verifies the persisted ADMIN row');
assert(bootstrapBody.includes("String(row[3]||'').toUpperCase()==='ADMIN'")&&bootstrapBody.includes("String(row[4]||'').toUpperCase()==='ACTIVE'")&&bootstrapBody.includes('matches.length!==1'),'Bootstrap verifies exactly one persisted active ADMIN identity before success');

const SHEETS={USERS:'USERS',PERMISSIONS:'PERMISSIONS'};
const makeSheet=(values)=>({getDataRange:()=>({getValues:()=>values})});
const makeDb=(users,permissions)=>({getSheetByName:(name)=>name==='USERS'?makeSheet(users):makeSheet(permissions)});
const unauthSession={getActiveUser:()=>({getEmail:()=>''})};
const authUnauth=new Function('Session','getDb_','SHEETS',authCode+'\nreturn {requirePermission_,getCurrentUser_};')(unauthSession,()=>makeDb([['user_id','email','display_name','role','status']],[]),SHEETS);
let unauthRejected=false;
try{authUnauth.requirePermission_('dashboard.read');}catch(e){unauthRejected=String(e&&e.message||e)==='GATEWAY_SESSION_REQUIRED';}
assert(unauthRejected,'RBAC rejects unauthenticated identity');
const authSession={getActiveUser:()=>({getEmail:()=> 'viewer@example.com'})};
const users=[['user_id','email','display_name','role','status'],['u1','viewer@example.com','Viewer','VIEWER','ACTIVE']];
const permissions=[['role','permission'],['VIEWER','dashboard.read'],['VIEWER','dataset.read']];
const authViewer=new Function('Session','getDb_','SHEETS',authCode+'\nreturn {requirePermission_,getCurrentUser_};')(authSession,()=>makeDb(users,permissions),SHEETS);
let forbiddenRejected=false;
try{authViewer.requirePermission_('admin.config');}catch(e){forbiddenRejected=String(e&&e.message||e)==='GATEWAY_SESSION_REQUIRED';}
assert(forbiddenRejected,'RBAC rejects unauthorized permission');
let directViewerRejected=false;
try{authViewer.requirePermission_('dataset.read');}catch(e){directViewerRejected=String(e&&e.message||e)==='GATEWAY_SESSION_REQUIRED';}
assert(directViewerRejected,'Even an active legacy Gmail user cannot invoke protected RPCs without Gateway context');
const gatewayUser={authenticated:true,userId:'gateway-u1',email:'gateway@gmail.com',displayName:'Gateway User',role:'OPERATOR',permissions:['daily.read','daily.draft']};
const authGateway=new Function('INTAL_RPC_IDENTITY_CONTEXT_V1_','Session','getDb_','SHEETS',authCode+'\nreturn {requirePermission_,requireBackOfficeAccess_,getCurrentUser_};')(
  {rpcName:'getDailyBootstrap',user:gatewayUser},null,()=>{throw new Error('LEGACY_USER_LOOKUP_MUST_NOT_RUN');},SHEETS
);
assert(authGateway.getCurrentUser_().email==='gateway@gmail.com','Trusted server RPC context supplies the authenticated Gmail principal');
assert(authGateway.requirePermission_('daily.read').role==='OPERATOR','Legacy permission guards accept the trusted Gateway context');
let gatewayDenied=false;
try{authGateway.requirePermission_('admin.config');}catch(e){gatewayDenied=String(e&&e.message||e)==='FORBIDDEN: admin.config';}
assert(gatewayDenied,'Legacy permission guards enforce the Gateway user permissions');
let gatewayBackOfficeDenied=false;
try{authGateway.requireBackOfficeAccess_();}catch(e){gatewayBackOfficeDenied=String(e&&e.message||e)==='BACKOFFICE_ACCESS_DENIED';}
assert(gatewayBackOfficeDenied,'Gateway context does not elevate an operator to back-office role');

const duplicateUsers=[['user_id','email','display_name','role','status'],['u1','viewer@example.com','Viewer','VIEWER','ACTIVE'],['u2','viewer@example.com','Duplicate','ADMIN','ACTIVE']];
const authDuplicate=new Function('Session','getDb_','SHEETS',authCode+'\nreturn {getCurrentUser_};')(authSession,()=>makeDb(duplicateUsers,permissions),SHEETS);
let duplicatePrincipalRejected=false;
try{authDuplicate.getCurrentUser_();}catch(e){duplicatePrincipalRejected=String(e&&e.message||e)==='GATEWAY_SESSION_REQUIRED';}
assert(duplicatePrincipalRejected,'Legacy duplicate-user lookup is no longer an authentication path; Gateway context is mandatory');


// User provisioning is serialized and rejects duplicate email identities before mutation.
const adminUsers=[['user_id','email','display_name','role','status','password_hash','salt','created_at','updated_at'],['admin-1','admin@example.gov.id','Admin','ADMIN','ACTIVE','','','','']];
const adminUserSheet={
  getDataRange:()=>({getValues:()=>adminUsers.map(row=>row.slice())}),
  appendRow:(row)=>adminUsers.push(row.slice())
};
const adminPermissionRows=[['role','permission'],['ADMIN','admin.users']];
const adminAuditRows=[['event_id','timestamp','actor','action','dataset_key','batch_id','affected_rows','status','details']];
const adminAuditSheet={
  getDataRange:()=>({getValues:()=>adminAuditRows.map(row=>row.slice())}),
  appendRow:(row)=>adminAuditRows.push(row.slice())
};
const adminDb=()=>({getSheetByName:(name)=>name==='USERS'?adminUserSheet:name==='AUDIT_LOG'?adminAuditSheet:makeSheet(adminPermissionRows)});
let adminLockAcquired=0,adminLockReleased=0,adminAuditCount=0;
const adminLock={waitLock:()=>{adminLockAcquired++;},releaseLock:()=>{adminLockReleased++;}};
const adminAuth=new Function('INTAL_RPC_IDENTITY_CONTEXT_V1_','Session','getDb_','SHEETS','DEFAULT_ROLES','LockService','Utilities','nowIso_','appendAudit_',authCode+'\nreturn {adminCreateUser};')(
  {rpcName:'adminCreateUser',user:{authenticated:true,userId:'admin-1',email:'admin@example.gov.id',displayName:'Admin',role:'ADMIN',permissions:['admin.users']}},
  {getActiveUser:()=>({getEmail:()=>'admin@example.gov.id'})},
  adminDb,
  {USERS:'USERS',PERMISSIONS:'PERMISSIONS',AUDIT_LOG:'AUDIT_LOG'},
  {ADMIN:['admin.users'],VIEWER:['dashboard.read']},
  {getScriptLock:()=>adminLock},
  {getUuid:()=>'new-user-id'},
  ()=>'2026-11-28T10:00:00+07:00',
  (action,dataset,batch,affected,status,details,eventId)=>{adminAuditCount++;adminAuditRows.push([eventId,'2026-11-28T10:00:00+07:00','admin@example.gov.id',action,dataset,batch,affected,status,details]);}
);
const createdAdminUser=adminAuth.adminCreateUser('New.User@example.gov.id','New User','VIEWER');
assert(createdAdminUser.ok&&adminUsers.length===3&&adminUsers[2][1]==='new.user@example.gov.id','User provisioning normalizes email and creates a valid account');
assert(adminLockAcquired===1&&adminLockReleased===1&&adminAuditCount===1,'User provisioning serializes writes and records audit evidence');
assert(adminAuditRows.length===2&&adminAuditRows[1][3]==='USER_CREATE'&&adminAuditRows[1][7]==='SUCCESS','User provisioning verifies the persisted success audit event by its unique event ID');
let duplicateAdminEmailRejected=false;
try{adminAuth.adminCreateUser('NEW.USER@example.gov.id','Duplicate','VIEWER');}catch(e){duplicateAdminEmailRejected=String(e.message)==='USER_EMAIL_ALREADY_EXISTS';}
assert(duplicateAdminEmailRejected&&adminUsers.length===3,'User provisioning rejects duplicate email regardless of case without writing a row');
let malformedAdminEmailRejected=false;
try{adminAuth.adminCreateUser('not-an-email','Bad','VIEWER');}catch(e){malformedAdminEmailRejected=/Email\/nama\/role tidak valid/.test(e.message);}
assert(malformedAdminEmailRejected&&adminUsers.length===3,'User provisioning rejects malformed email before acquiring write lock');
let routineAdminRoleRejected=false;
try{adminAuth.adminCreateUser('new.admin@example.gov.id','New Admin','ADMIN');}catch(e){routineAdminRoleRejected=String(e.message)==='Email/nama/role tidak valid.';}
assert(routineAdminRoleRejected&&adminUsers.length===3&&adminAuditCount===1,'Routine user provisioning cannot grant ADMIN; privileged bootstrap remains a separate editor-only operation');


// Partial USERS append and missing audit writes must be compensated and verified.
const makeFaultAdminHarness=(userAppendMode,auditMode)=>{
  const users=[['user_id','email','display_name','role','status','password_hash','salt','created_at','updated_at'],['admin-1','admin@example.gov.id','Admin','ADMIN','ACTIVE','','','','']];
  const audits=[['event_id','timestamp','actor','action','dataset_key','batch_id','affected_rows','status','details']];
  const userSheet={
    getDataRange:()=>({getValues:()=>users.map(row=>row.slice())}),
    appendRow:(row)=>{users.push(row.slice());if(userAppendMode==='write_then_throw')throw new Error('simulated append acknowledgement loss');},
    deleteRow:(row)=>users.splice(row-1,1)
  };
  const auditSheet={getDataRange:()=>({getValues:()=>audits.map(row=>row.slice())})};
  const db=()=>({getSheetByName:(name)=>name==='USERS'?userSheet:name==='AUDIT_LOG'?auditSheet:makeSheet(adminPermissionRows)});
  let id=0;
  const fn=new Function('INTAL_RPC_IDENTITY_CONTEXT_V1_','Session','getDb_','SHEETS','DEFAULT_ROLES','LockService','Utilities','nowIso_','appendAudit_',authCode+'\nreturn {adminCreateUser};')(
    {rpcName:'adminCreateUser',user:{authenticated:true,userId:'admin-1',email:'admin@example.gov.id',displayName:'Admin',role:'ADMIN',permissions:['admin.users']}},
    {getActiveUser:()=>({getEmail:()=>'admin@example.gov.id'})},db,
    {USERS:'USERS',PERMISSIONS:'PERMISSIONS',AUDIT_LOG:'AUDIT_LOG'},
    {ADMIN:['admin.users'],VIEWER:['dashboard.read']},
    {getScriptLock:()=>({waitLock:()=>{},releaseLock:()=>{}})},
    {getUuid:()=> 'fault-id-'+(++id)},()=> '2026-11-28T10:00:00+07:00',
    (action,dataset,batch,affected,status,details,eventId)=>{
      if(auditMode==='throw_before_write')throw new Error('simulated audit write failure');
      audits.push([eventId,'2026-11-28T10:00:00+07:00','admin@example.gov.id',action,dataset,batch,affected,status,details]);
    }
  );
  return {fn,users,audits};
};
const partialAppend=makeFaultAdminHarness('write_then_throw','ok');
let partialAppendRecovery=false,partialAppendError='';
try{partialAppend.fn.adminCreateUser('partial@example.gov.id','Partial','VIEWER');}catch(e){partialAppendError=String(e&&e.message||e);partialAppendRecovery=partialAppendError.includes('simulated append acknowledgement loss');}
assert(partialAppendRecovery&&partialAppend.users.length===2,'A USERS append that persists and then throws is located, removed, and verified; error='+partialAppendError+'; rows='+partialAppend.users.length);
const auditFailure=makeFaultAdminHarness('ok','throw_before_write');
let auditFailureRecovery=false;
try{auditFailure.fn.adminCreateUser('audit-fail@example.gov.id','Audit Fail','VIEWER');}catch(e){auditFailureRecovery=String(e.message).includes('USER_CREATE_AUDIT_NOT_PERSISTED');}
assert(auditFailureRecovery&&auditFailure.users.length===2&&auditFailure.audits.length===1,'A conclusively missing audit event causes verified removal of the newly created user');


const emptyMappedUsers=[['user_id','email','display_name','role','status'],['u0','','Empty principal','ADMIN','ACTIVE']];
const authEmptyMapping=new Function('Session','getDb_','SHEETS',authCode+'\nreturn {getCurrentUser_};')(unauthSession,()=>makeDb(emptyMappedUsers,permissions),SHEETS);
let emptyPrincipalRejected=false;
try{authEmptyMapping.getCurrentUser_();}catch(e){emptyPrincipalRejected=String(e&&e.message||e)==='GATEWAY_SESSION_REQUIRED';}
assert(emptyPrincipalRejected,'Blank legacy user rows cannot authenticate a direct protected RPC');
 
// Workspace identity guard remains staged OFF and fails closed when explicitly enabled.
const makeWorkspaceProps=(values)=>({getScriptProperties:()=>({getProperty:(key)=>values[key]||''})});
const workspaceIdentity=(email,values)=>{
  const session={getActiveUser:()=>({getEmail:()=>email})};
  const fn=new Function('Session','PropertiesService',authCode+'\nreturn {getWorkspaceIdentityV1_,getCurrentIdentity_};');
  return fn(session,makeWorkspaceProps(values));
};
const validWorkspace=workspaceIdentity('Admin@EXAMPLE.GOV.ID',{INTAL_WORKSPACE_IDENTITY_ENFORCEMENT:'true',INTAL_WORKSPACE_ALLOWED_DOMAINS:'example.gov.id'});
assert(validWorkspace.getWorkspaceIdentityV1_().email==='admin@example.gov.id','Workspace identity normalizes email');
assert(validWorkspace.getWorkspaceIdentityV1_().domain==='example.gov.id','Workspace identity checks exact domain');
let missingWorkspaceIdentity=false;
try{workspaceIdentity('',{INTAL_WORKSPACE_IDENTITY_ENFORCEMENT:'true',INTAL_WORKSPACE_ALLOWED_DOMAINS:'example.gov.id'}).getWorkspaceIdentityV1_();}catch(e){missingWorkspaceIdentity=String(e.message)==='UNAUTHENTICATED';}
assert(missingWorkspaceIdentity,'Workspace identity rejects missing active-user email');
let missingWorkspacePolicy=false;
try{workspaceIdentity('admin@example.gov.id',{INTAL_WORKSPACE_IDENTITY_ENFORCEMENT:'true'}).getWorkspaceIdentityV1_();}catch(e){missingWorkspacePolicy=String(e.message)==='WORKSPACE_DOMAIN_POLICY_MISSING';}
assert(missingWorkspacePolicy,'Workspace identity rejects missing domain policy');
let wrongWorkspaceDomain=false;
try{workspaceIdentity('admin@gmail.com',{INTAL_WORKSPACE_IDENTITY_ENFORCEMENT:'true',INTAL_WORKSPACE_ALLOWED_DOMAINS:'example.gov.id'}).getWorkspaceIdentityV1_();}catch(e){wrongWorkspaceDomain=String(e.message)==='UNAUTHENTICATED';}
assert(wrongWorkspaceDomain,'Workspace identity rejects non-allowlisted domain');


const periodClosingCode=read('PeriodClosingService.gs');
assert(periodClosingCode.includes('if(!/^\\d{4}-(0[1-9]|1[0-2])$/.test(period))'),'Period closing accepts only valid YYYY-MM calendar months');
assert(periodClosingCode.includes('function closePeriod(datasetKey,periode,reason)')&&periodClosingCode.includes('function reopenPeriod(datasetKey,periode,reason)'),'Period close/reopen public entrypoints remain available');
assert(periodClosingCode.includes("if(i.reopen_reason!==undefined)sh.getRange(row,i.reopen_reason+1).clearContent();"),'Re-closing a period clears stale reopen reason from the previous closure cycle');
assert(periodClosingCode.includes('LockService.getScriptLock()')&&periodClosingCode.includes('function closePeriodLocked_')&&periodClosingCode.includes('function reopenPeriodLocked_'),'Period close/reopen serialize with canonical import lock');
assert(periodClosingCode.includes("sh.getRange(row,i.status+1,1,7).setValues([['CLOSED',user.email,now,why,'','','']])"), 'Reclosing a reopened period clears all three reopen metadata fields and resets the full closure state');
const sourceConnector=read('SourceConnectorService.gs');
const sourcePure=new Function('canonicalizeHeaders_',sourceConnector+'\nreturn {normalizeGoogleSpreadsheetId_,normalizeSourceHeader_,canonicalizeSourceHeaders_,canonicalizeHeaders_};')((headers)=>headers.map(h=>normalizeSourceHeaderForTest_(h)));
function normalizeSourceHeaderForTest_(value){return String(value||'').trim().toUpperCase().replace(/[^A-Z0-9]+/g,'_').replace(/^_+|_+$/g,'').toLowerCase();}
assert(sourcePure.normalizeGoogleSpreadsheetId_('1-eEQBLa_FK4S9uD05SGHDUnjJuN7rEEhOCE1MC3S-84')==='1-eEQBLa_FK4S9uD05SGHDUnjJuN7rEEhOCE1MC3S-84','Google source raw spreadsheet ID');
assert(sourcePure.normalizeGoogleSpreadsheetId_('https://docs.google.com/spreadsheets/d/1JEGcYrfWRoCyWXXqN_TBGC4fLsF-Y10bOVZPUlkkB4/edit?gid=0#gid=0')==='1JEGcYrfWRoCyWXXqN_TBGC4fLsF-Y10bOVZPUlkkB4','Google source URL normalization');
assert(sourcePure.normalizeSourceHeader_('E-Polikarbonat')==='E_POLIKARBONAT','Source header normalization');
const sourceHeaderPure=new Function('canonicalizeHeaders_','getContractForColumns_','DATASET_CONTRACTS',sourceConnector+String.fromCharCode(10)+'return {findSourceHeader_,isSourceSummaryRow_};')(
  sourcePure.canonicalizeHeaders_,
  (headers)=>headers.map(h=>{
    const n=String(h||'').trim().toUpperCase().replace(/[^A-Z0-9]+/g,'_').replace(/^_+|_+$/g,'');
    return ({NO:'no','KANTOR_IMIGRASI':'kantor_imigrasi','KANTOR':'kantor_imigrasi','BIASA_24':'biasa_24','BIASA_48':'biasa_48','ELEKTRONIK_48':'elektronik_48','E_POLIKARBONAT':'e_polikarbonat','JUMLAH':'total'}[n]||n.toLowerCase());
  }),
  (columns)=>columns.includes('kantor_imigrasi')&&columns.includes('biasa_24')&&columns.includes('biasa_48')&&columns.includes('elektronik_48')&&columns.includes('e_polikarbonat')?{datasetKey:'PASSPORT_SERVICE_MONTHLY'}:null,
  {PASSPORT_SERVICE_MONTHLY:{columns:['periode','kantor_imigrasi','biasa_24','biasa_48','elektronik_48','e_polikarbonat','total'],ignored:['no']}}
);
const detected=sourceHeaderPure.findSourceHeader_([
  ['Table9','','','','','','',''],
  ['', 'No','Kantor Imigrasi','Biasa 24','Biasa 48','Elektronik 48','E-Polikarbonat','Jumlah'],
  ['',1,'KANIM A',0,1,2,0,3]
],'PASSPORT_SERVICE_MONTHLY');
assert(detected.rowIndex===1,'Google source detects the actual header row below source metadata');
assert(detected.headers[1]==='Kantor Imigrasi'&&detected.headers[6]==='Jumlah','Google source preserves canonical source header range');
assert(sourceHeaderPure.isSourceSummaryRow_(['JUMLAH WILAYAH',2,3,4,5,6],['kantor_imigrasi','biasa_24','biasa_48','elektronik_48','e_polikarbonat','total']),'Google source skips summary/footer rows');

const passportMapped=sourcePure.canonicalizeSourceHeaders_(['Periode','Kantor Imigrasi','Biasa 24 Jam','Biasa 48 Jam','Elektronik 48 Jam','E-Polikarbonat','Total']);
assert(JSON.stringify(passportMapped)===JSON.stringify(['periode','kantor_imigrasi','biasa_24','biasa_48','elektronik_48','e_polikarbonat','total']),'Passport source headers map to canonical contract');
const residenceMapped=sourcePure.canonicalizeSourceHeaders_(['Periode','Kantor','BVK','VOA','ITK','ITK Peralihan','ITAS','ITAP','ITKT','ITK ke ITAS','ITAS ke ITAP','ABG','EPO','IMK','SKIM','Total']);
assert(residenceMapped[0]==='periode'&&residenceMapped[1]==='kantor_imigrasi'&&residenceMapped[3]==='voa'&&residenceMapped[9]==='alih_status_itk_ke_itas'&&residenceMapped[10]==='alih_status_itas_ke_itap','Residence source headers map to canonical contract');
assert(sourceConnector.includes('identityGatewayOpenBusinessSpreadsheetByIdV1_(spreadsheetId)'),'Google source connector reads by spreadsheet ID through the guarded storage helper');
assert(sourceConnector.includes('function resolveConfiguredGoogleSourceSpreadsheetId_'), 'Google source connector has a server-side spreadsheet allowlist resolver');
assert(sourceConnector.includes("throw new Error('SOURCE_SPREADSHEET_NOT_ALLOWLISTED')"), 'Google source connector rejects caller-supplied spreadsheet IDs outside the configured source registry');
assert((sourceConnector.match(/resolveConfiguredGoogleSourceSpreadsheetId_\(p,configured\)/g)||[]).length===2, 'Both source sheet listing and source matrix reads enforce the spreadsheet allowlist');
assert(sourceConnector.includes("requirePermission_('dataset.import')"),'Google source connector is import-RBAC protected');
assert(sourceConnector.includes('function previewGoogleSourceImport'), 'Google source preview endpoint exists');
assert(sourceConnector.includes('function commitGoogleSourceImport'), 'Google source commit endpoint exists');
assert(sourceConnector.includes('commitImportInternalV1_(sourceMatrixToTsv_'), 'Google source connector delegates to the canonical import lifecycle with provenance');
assert(sourceConnector.includes('commitImportInternalV1_(sourceMatrixToTsv_'), 'Google source import commits through the canonical import lifecycle with provenance');
assert(!sourceConnector.includes("appendAudit_('IMPORT_SOURCE_COMMIT'"), 'Google source import does not append a fallible post-commit provenance audit');
assert(read('ImportService.gs').includes('sourceProvenance:sourceProvenance||null'), 'Canonical import audit captures optional source provenance inside the batch lifecycle');
assert(sourceConnector.includes('spreadsheetId:adapted.spreadsheetId'), 'Source provenance records spreadsheet identity');
assert(!sourceConnector.includes('setValues(')&&!sourceConnector.includes('appendRow(')&&!sourceConnector.includes('deleteRow(')&&!sourceConnector.includes('insertSheet('), 'Google source connector never mutates the external source spreadsheet');

const importCode=read('ImportService.gs');
const pureImport=new Function('Utilities','APP',importCode+'\nreturn {normalizePeriod_,normalizePeriodCell_,normalizeInteger_};')(
  {formatDate:(date,tz,pattern)=>'2026-09'},
  {TZ:'Asia/Jakarta'}
);
assert(pureImport.normalizePeriod_('2026-01')==='2026-01','YYYY-MM period');
assert(pureImport.normalizePeriod_('Januari 2026')==='2026-01','Indonesian month period');
assert(pureImport.normalizePeriod_('8/2026')==='2026-08','numeric month period');
assert(pureImport.normalizePeriodCell_('2026-09')==='2026-09','string canonical period cell');
assert(pureImport.normalizePeriodCell_(new Date('2026-08-31T17:00:00.000Z'))==='2026-09','Date-valued period cell normalizes to canonical YYYY-MM');
assert(pureImport.normalizePeriodCell_('')==='','blank period cell remains blank for integrity reporting');
assert(pureImport.normalizeInteger_('1,234','bvk')===1234,'integer comma normalization');

const backupCode=read('BackupService.gs');
const pureBackup=new Function(backupCode+'\nreturn {normalizeDriveFolderId_};')();
assert(pureBackup.normalizeDriveFolderId_('1b6GMIv-zc10m4YTAqJRRD9tLBJu2VIVg')==='1b6GMIv-zc10m4YTAqJRRD9tLBJu2VIVg','raw Drive folder ID');
assert(pureBackup.normalizeDriveFolderId_('https://drive.google.com/drive/folders/1b6GMIv-zc10m4YTAqJRRD9tLBJu2VIVg?usp=sharing')==='1b6GMIv-zc10m4YTAqJRRD9tLBJu2VIVg','Drive folder URL normalization');
assert(backupCode.includes('function verifyResidencePermitSnapshot(snapshotSpreadsheetId)'), 'snapshot verification endpoint exists');
assert(backupCode.includes('SNAPSHOT_NOT_FOUND'), 'snapshot verification handles missing snapshot');
assert(backupCode.includes('content_sha256'), 'snapshot verification checks manifest checksum');
assert(backupCode.includes('inConfiguredFolder'), 'snapshot verification checks configured backup folder');
assert(backupCode.includes('function assertSnapshotInConfiguredFolderV1_'), 'Snapshot verifier has a shared configured-folder preflight');
assert(backupCode.includes('if(manifestMap.backup_spreadsheet_id!==snapshotId)'), 'Residence snapshot verifier binds manifest file ID to requested Drive file ID');
assert(backupCode.includes("['backup_spreadsheet_id',backupId]"), 'New Residence snapshots persist their actual Drive file ID in the manifest');
const backupVerifyAt=backupCode.indexOf('function verifyResidencePermitSnapshotLocked_');
const backupVerifyBlock=backupCode.slice(backupVerifyAt,backupCode.indexOf('\nfunction ',backupVerifyAt+10));
assert(backupVerifyAt>=0&&backupVerifyBlock.indexOf('assertSnapshotInConfiguredFolderV1_')>=0&&backupVerifyBlock.indexOf('assertSnapshotInConfiguredFolderV1_')<backupVerifyBlock.indexOf('identityGatewayOpenBusinessSpreadsheetByIdV1_'), 'Residence verifier checks Drive folder membership before opening a supplied spreadsheet');
assert(backupCode.includes("function verifyResidencePermitSnapshot(snapshotSpreadsheetId){")&&backupCode.includes("withSnapshotVerificationLockV1_(()=>runSnapshotVerificationWithFailureAuditV1_('RESIDENCE_PERMIT_SERVICE_MONTHLY',snapshotId,()=>verifyResidencePermitSnapshotLocked_(snapshotId)))"), 'Residence verifier public entrypoint serializes verification with the shared Script Lock');
const passportBackupSource=read('PassportGovernanceService.gs');
assert(passportBackupSource.includes('if(mm.backup_spreadsheet_id!==snapshotId)'), 'Passport snapshot verifiers bind manifest file ID to requested Drive file ID');
assert((passportBackupSource.match(/\['backup_spreadsheet_id',backupId\]/g)||[]).length===2, 'Passport monthly and 2025 snapshots persist their actual Drive file IDs');
const passport2025VerifyAt=passportBackupSource.indexOf('function verifyPassportServiceMonthly2025SnapshotLocked_');
const passport2025VerifyEnd=passportBackupSource.indexOf('\nfunction ',passport2025VerifyAt+10);
const passport2025VerifyBlock=passportBackupSource.slice(passport2025VerifyAt,passport2025VerifyEnd);
assert(passport2025VerifyBlock.includes('if(mm.backup_spreadsheet_id!==snapshotId)'), 'Passport 2025 snapshot verifier binds manifest identity to requested file ID');
for(const fn of ['verifyPassportServiceSnapshot','verifyPassportServiceMonthly2025Snapshot']){
  const lockedFn=fn+'Locked_';
  const at=passportBackupSource.indexOf('function '+lockedFn);
  const end=passportBackupSource.indexOf('\nfunction ',at+10);
  const block=passportBackupSource.slice(at,end);
  assert(at>=0&&block.indexOf('assertSnapshotInConfiguredFolderV1_')>=0&&block.indexOf('assertSnapshotInConfiguredFolderV1_')<block.indexOf('identityGatewayOpenBusinessSpreadsheetByIdV1_'), fn+' checks folder membership before opening supplied spreadsheet');
  assert(passportBackupSource.includes("withSnapshotVerificationLockV1_(()=>runSnapshotVerificationWithFailureAuditV1_('"+(fn==='verifyPassportServiceSnapshot'?'PASSPORT_SERVICE_MONTHLY':'PASSPORT_SERVICE_MONTHLY_2025')+"',snapshotId,()=>"+lockedFn+"(snapshotId)))"),fn+' public entrypoint serializes verification with the shared Script Lock');
}
assert(backupCode.includes('const manifestMap={},manifestKeys=new Set();let duplicateManifestKeys=false;'), 'Residence snapshot verifier detects duplicate manifest keys');
assert(backupCode.includes("if(duplicateManifestKeys)issues.push('Manifest memiliki key duplikat.');"), 'Residence snapshot verifier fails closed on duplicate manifest keys');
assert((passportBackupSource.match(/let duplicateManifestKeys=false/g)||[]).length===2, 'Both Passport snapshot verifiers detect duplicate manifest keys');
assert((passportBackupSource.match(/if\(duplicateManifestKeys\)issues\.push\('Manifest memiliki key duplikat\.'\)/g)||[]).length===2, 'Both Passport snapshot verifiers fail closed on duplicate manifest keys');
for(const fn of ['verifyPassportServiceSnapshot','verifyPassportServiceMonthly2025Snapshot']){const start=passportBackupSource.indexOf('function '+fn+'Locked_'),end=passportBackupSource.indexOf('\nfunction ',start+10);const block=passportBackupSource.slice(start,end);assert(block.includes("if(duplicateManifestKeys)issues.push('Manifest memiliki key duplikat.');"),fn+' rejects duplicate manifest keys exactly once');assert((block.match(/Manifest memiliki key duplikat/g)||[]).length===1,fn+' emits one duplicate-key issue');}
assert(backupCode.includes('function getSnapshotSourceFingerprintV1_(sheet,rowSeparator){'), 'Snapshot verification has a reusable source fingerprint recheck');
assert(backupCode.includes("getSnapshotSourceFingerprintV1_(sourceSheet,'\\n')"), 'Residence verifier rechecks source using canonical newline serialization');
assert(passportBackupSource.includes("getSnapshotSourceFingerprintV1_(d.sheet,'\\n')"), 'Passport verifier rechecks source using canonical newline serialization');
assert(passportBackupSource.includes("getSnapshotSourceFingerprintV1_(d.sheet,'\\\\n')"), 'Passport 2025 verifier preserves its historical literal backslash-n checksum serialization');
assert((backupCode.match(/sourceStableDuringVerification/g)||[]).length===5, 'Residence source stability and evidence-reader guard are present');
assert((passportBackupSource.match(/sourceStableDuringVerification/g)||[]).length===6, 'Both Passport verifiers report and guard source stability');
const recoveryCode=read('BackupRecoveryService.gs');
assert(recoveryCode.includes("if(key==='PASSPORT_SERVICE_MONTHLY_2025')return verifyPassportServiceMonthly2025Snapshot(id);"), 'Recovery dispatcher routes Passport 2025 snapshot verification');

const configPerf=read('Config.gs');
assert(configPerf.includes('CacheService.getScriptCache()'),'Backend read cache uses Apps Script CacheService');
assert(configPerf.includes('raw.length>90000'),'Backend cache bounds payload size');
assert(configPerf.includes('READ_CACHE_TTL_SEC=10'),'Backend read cache TTL is explicit and bounded');
assert(configPerf.includes('function readCacheKey_'),'Backend read cache keys are namespaced');
assert(configPerf.includes("const READ_CACHE_GENERATION_KEY='INTAL_READ_CACHE_GENERATION'"),'Read cache has explicit data generation namespace');
assert(configPerf.includes("function bumpReadCacheGeneration_()"),'Read cache generation can be advanced after canonical writes');
assert(read('ImportService.gs').includes('cacheGeneration=bumpReadCacheGeneration_();'),'Canonical import advances read cache generation');
assert(read('ImportService.gs').includes('SpreadsheetApp.flush();'),'Canonical import flushes spreadsheet writes before release');
const verification=read('VerificationService.gs');
const passportGovernance=read('PassportGovernanceService.gs');
assert(verification.includes('function verifyDatasetIntegrityV1(datasetKey)'), 'Dataset integrity uses a shared contract-driven verifier');
assert(!verification.includes('rowCount!==80')&&!verification.includes('expectedObservedTotal:258094')&&!verification.includes('grandTotal)!==258094'), 'Residence verification/smoke is not pinned to the original 80-row/258094 baseline');
assert(!verification.includes('rowCount!==80')&&!verification.includes('grandTotal)!==327088')&&!verification.includes('combinedServiceVolume)!==585182'), 'Regression smoke is not pinned to the original fixed totals');
assert(verification.includes('normalizePeriodCell_(r[hi.periode])'), 'Dataset integrity normalizes Date-valued period cells');
assert(passportGovernance.includes('function verifyPassportServiceExportV1(filters)'), 'Passport export verification endpoint exists');
assert(passportGovernance.includes('normalizePeriodCell_(r[hi.periode])'), 'Passport export normalizes Date-valued period filters');
assert(passportGovernance.includes('i===hi.periode?periodOf_(r):v'), 'Passport CSV serializes canonical YYYY-MM period values');
assert(passportGovernance.includes('function findLatestPassportServiceSnapshot_()'), 'Passport production smoke can discover latest backup snapshot');
assert(passportGovernance.includes("return verifyDatasetIntegrityV1('PASSPORT_SERVICE_MONTHLY');"), 'Passport governance delegates to shared growth-safe integrity verifier');
assert(!passportGovernance.includes('const expectedRows=80,expectedTotal=327088'), 'Passport integrity is not pinned to the original 80-row/327088 baseline');
assert(read('DashboardService.gs').includes('const serviceColumns=contract.measures.slice();'), 'Residence dashboard measures derive from canonical contract');
assert(verification.includes("smokeVersion:'2-growth-safe'"), 'Regression and production smoke use growth-safe version');


const dashboard=read('DashboardService.gs');
const officeRef=read('OfficeReferenceService.gs');
assert(officeRef.includes("readCacheKey_('office-reference-status')") && officeRef.includes('readCachePut_(cacheKey'), 'Office reference readiness uses bounded cache');
assert(officeRef.includes('function getOfficeReferenceStatus()'), 'office reference readiness endpoint exists');
assert(officeRef.includes("requirePermission_('map.read')"), 'map readiness is RBAC protected');
assert(officeRef.includes("status!=='VERIFIED'"), 'map readiness requires verified reference rows');
assert(officeRef.includes('function prepareOfficeReferenceDraftMetadata()'), 'office reference draft metadata repair exists');
assert(officeRef.includes('function previewOfficeReferenceGeocoding()'), 'office reference geocoding preview exists');
assert(officeRef.includes('Maps.newGeocoder()'), 'office reference geocoding uses Apps Script Maps service');
assert(officeRef.includes("status==='VERIFIED'"), 'geocoding preview skips verified rows');
assert(officeRef.includes('function seedOfficeReferenceDraft()'), 'office reference draft seeding endpoint exists');
assert(officeRef.includes("requirePermission_('admin.config')"), 'office reference draft seeding is admin protected');
assert(officeRef.includes("status:'PENDING'"), 'office reference draft seed never marks rows VERIFIED');
assert(officeRef.includes('if(rows.length)sh.getRange'), 'office reference draft seed writes only missing offices');

assert(dashboard.includes("readCacheKey_('dashboard'"), 'Dashboard read path uses bounded cache');
assert(dashboard.includes("readCacheKey_('map'"), 'GIS read path uses bounded cache');
assert(dashboard.includes('readCachePut_(cacheKey'), 'Dashboard and GIS responses are cached after computation');
assert(dashboard.includes('function getResidencePermitDrilldown(filters)'), 'drill-down endpoint exists');
assert(dashboard.includes('function getResidencePermitMap(filters)'), 'map endpoint exists');
assert(dashboard.includes("requirePermission_('map.read')"), 'map endpoint is RBAC protected');
assert(dashboard.includes("const requestedMetric=String((filters&&filters.metric)||'total').trim()||'total';"), 'GIS metric defaults to total');
assert(dashboard.includes("const supportedMetrics=['total'].concat(serviceColumns);"), 'Dashboard metric filter derives from canonical service measures');
assert(dashboard.includes('DASHBOARD_METRIC_NOT_SUPPORTED'), 'Dashboard metric filter rejects unsupported values');
assert(dashboard.includes("metricIndex=requestedMetric==='total'?hi[totalKey]:hi[requestedMetric]"), 'Dashboard metric filter resolves the configured canonical total column');
assert(dashboard.includes('MAP_METRIC_NOT_SUPPORTED'), 'GIS metric rejects unsupported values');
assert(dashboard.includes("const supportedMetrics=['total'].concat(d.contract.measures||[]);"), 'GIS metric derives from active dataset measures');
assert(dashboard.includes('metricValue'), 'GIS map exposes selected metric value separately from canonical total');
assert(dashboard.includes("function getServiceMap_(datasetKey,filters,totalColumn)"), 'GIS metric runtime logic is in shared map seam');
assert(dashboard.includes("function getResidencePermitMap(filters){\n  requirePermission_('map.read');\n  return getServiceMap_('RESIDENCE_PERMIT_SERVICE_MONTHLY',filters);\n}"), 'Residence map delegates to shared GIS map seam with RBAC protection');
assert(!dashboard.match(/function exportResidencePermitMonthly\(filters\)\{[\s\S]*?d\.contract\.measures/), 'Residence export does not reference map-only metric contract');
assert(dashboard.match(/function getServiceMap_\(datasetKey,filters,totalColumn\)\{[\s\S]*?const metricIndex=requestedMetric==='total'\?hi\[totalKey\]:hi\[requestedMetric\];/), 'GIS map declares metric index inside map seam');
assert(dashboard.includes('const readiness=getOfficeReferenceStatus_();'), 'map core enforces office reference readiness through the private seam');
assert(dashboard.includes("status==='VERIFIED'"), 'map endpoint reads verified office references only');
assert(dashboard.includes('OFFICE_REFERENCE_MISSING_FOR_DATASET'), 'map endpoint rejects missing office reference');
assert(dashboard.includes("requirePermission_('dataset.read')"), 'drill-down is RBAC protected');
const ui=read('index.html');
assert(ui.includes('getResidencePermitDrilldown'), 'UI invokes drill-down endpoint');
assert(ui.includes('read-only'), 'UI marks drill-down read-only');
assert(ui.includes('leaflet@1.9.4'), 'Map v1 pins Leaflet version');
assert(ui.includes('getResidencePermitMap'), 'UI invokes map endpoint');
assert(ui.includes('tile.openstreetmap.org'), 'Map v1 uses OpenStreetMap tiles');
assert(ui.includes('Peta Layanan Izin Tinggal'), 'Map v1 section exists');
assert(ui.includes('id="gisMetricFilter"'), 'GIS metric selector exists');
assert(ui.includes('function getMapFilters()'), 'GIS map sends metric filter separately');
assert(ui.includes('function populateMapMetrics(r)'), 'GIS metric selector follows active dataset measures');
assert(ui.includes('metricValue'), 'GIS UI renders selected metric value');

const config=read('Config.gs');
assert(config.includes("const OFFICE_REFERENCE_CONTRACT = Object.freeze"), 'Office Reference v1 contract exists');
assert(config.includes("DEPLOYMENT_ID:'AKfycbzwhcpZWp8LhyidPFsvqwBQ6ZrgXjEB60NkyNmaQYsiewsvm9uZ_pwPdrG5xZINF2NK'"), 'canonical Apps Script deployment ID is pinned');
assert(config.includes("RELEASE_EVIDENCE_VERSION:'1'"), 'release evidence contract version is pinned');
assert(config.includes("'office_key','kantor_imigrasi','address','latitude','longitude','source_url','verified_at','status'"), 'Office Reference v1 columns are defined');
const contractColumns=['periode','kantor_imigrasi','bvk','voa','itk','itk_peralihan','itas','itap','itkt','alih_status_itk_ke_itas','alih_status_itas_ke_itap','abg','epo','imk','skim','total'];
for(const key of ['RESIDENCE_PERMIT_SERVICE_MONTHLY',...contractColumns])assert(config.includes(key),'contract contains '+key);

const fixture=[
['2026-01','A',100,200,300,4,5,6,7,8,9,10,11,12,13],
['2026-01','B',10,20,30,1,2,3,4,5,6,7,8,9,10],
['2026-02','A',50,60,70,1,2,3,4,5,6,7,8,9,10]
];
const serviceIndexes=Array.from({length:13},(_,i)=>i+2);
const rowTotal=r=>serviceIndexes.reduce((sum,i)=>sum+Number(r[i]||0),0);
assert(rowTotal(fixture[0])===685,'fixture row total');
assert(rowTotal(fixture[1])===115,'fixture row total B');
assert(rowTotal(fixture[2])===235,'fixture row total A Feb');
const allTotal=fixture.reduce((sum,r)=>sum+rowTotal(r),0);
assert(allTotal===1035,'fixture grand total');

const periodRows=fixture.filter(r=>r[0]==='2026-01');
assert(periodRows.length===2,'period filter row count');
assert(periodRows.reduce((sum,r)=>sum+rowTotal(r),0)===800,'period filter total');

const officeRows=fixture.filter(r=>r[1]==='A');
assert(officeRows.length===2,'office filter row count');
assert(officeRows.reduce((sum,r)=>sum+rowTotal(r),0)===920,'office filter total');

const combined=fixture.filter(r=>r[0]==='2026-01'&&r[1]==='B');
assert(combined.length===1,'combined filter row count');
assert(rowTotal(combined[0])===115,'combined filter total');

const csvEscape=(value)=>{const s=String(value??'');return /[",\n\r]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;};
const header=contractColumns;
const csv=[header.map(csvEscape).join(',')].concat(combined.map(r=>r.map(csvEscape).concat([rowTotal(r)]).join(','))).join('\n');
assert(csv.split('\n').length===2,'CSV header + one data row');
assert(csv.split('\n')[0].split(',').length===16,'CSV column count');

const uiCode=read('index.html');
const tvUi=read('tv.html');
assert(tvUi.includes('class="tv"'), 'INTAL TV presentation root exists');
assert(tvUi.includes('const SERVICES='), 'INTAL TV supports Residence and Passport service views');
assert(tvUi.includes('LIVE SYSTEM'), 'INTAL TV exposes live system status');
assert(tvUi.includes('LAST READ'), 'INTAL TV exposes client read timestamp status');
assert(!tvUi.includes('RUNNING TEXT'), 'INTAL TV does not display technical running-text label');
assert(tvUi.includes('getPublicTvPassportDashboard') && tvUi.includes('getPublicTvResidenceDashboard'), 'INTAL TV routes both services through public dashboard adapters');
assert(tvUi.includes('getPublicTvPassportMap') && tvUi.includes('getPublicTvResidenceMap'), 'INTAL TV routes both services through public GIS adapters');
assert(!tvUi.includes("'getPassportDashboard'") && !tvUi.includes("'getResidencePermitDashboard'"), 'INTAL TV never calls protected dashboard endpoints');
assert(!tvUi.includes("'getPassportMap'") && !tvUi.includes("'getResidencePermitMap'"), 'INTAL TV never calls protected GIS endpoints');
assert(tvUi.includes("metric:'total'"), 'INTAL TV GIS defaults to canonical total metric');
assert(!tvUi.includes('id="tvPeriodFilter"') && !tvUi.includes('id="tvMetricFilter"') && !tvUi.includes('id="tvRegionFilter"'), 'INTAL TV removes the filter bar from command display');
assert(!tvUi.includes('populateTvFilters(d)'), 'INTAL TV no longer calls removed filter initializer');
assert(tvUi.includes('function loadServiceView('), 'INTAL TV loads filtered service views');
assert(tvUi.includes('metric:TV_FILTERS.metric'), 'INTAL TV passes selected metric to canonical endpoints');
assert(tvUi.includes('periode:TV_FILTERS.periode'), 'INTAL TV passes selected period to canonical endpoints');
assert(uiCode.includes('onclick="openTv(event)"') && uiCode.includes('>INTAL TV</a>'), 'workspace sidebar exposes INTAL TV navigation');
assert(uiCode.includes('function openTv(event)'), 'INTAL TV navigation handler exists');
assert(uiCode.includes('function exitTv()'), 'INTAL TV provides workspace return handler');
assert(uiCode.includes('class="tv-workspace-btn"'), 'INTAL TV provides visible workspace return control');
assert(uiCode.includes('Konten TV') && uiCode.includes('id="tvContentSection"'), 'Admin workspace exposes Konten TV management section');
assert(uiCode.includes('admin-only') && uiCode.includes("admin.config"), 'Konten TV UI is restricted to admin.config');
assert(uiCode.includes('loadRunningTextFile') && uiCode.includes('saveRunningTextForm') && uiCode.includes('removeRunningText'), 'Konten TV provides upload, save, and delete controls');

assert(uiCode.includes("test(String(window.location.search||''))"), 'TV mode detection does not depend on URLSearchParams');
assert(uiCode.includes("tv.classList.remove('hidden')"), 'TV shell is revealed before runtime data loading');
assert(uiCode.includes('BOOT ERROR'), 'TV bootstrap failure is surfaced instead of blank screen');

assert(uiCode.includes('leaflet.js" crossorigin="" defer'), 'Leaflet script is non-blocking');
assert(uiCode.includes("GIS_LIBRARY_LOADING") || uiCode.includes("GIS LOADING"), 'TV handles deferred GIS library loading');

const codeGs=read('Code.gs');
assert(codeGs.includes('template.WEB_APP_URL=ScriptApp.getService().getUrl()'),'doGet injects the canonical deployed web app URL into HTML templates');
const configRunningText=read('Config.gs');
assert(configRunningText.includes("RUNNING_TEXTS:'RUNNING_TEXTS'"), 'Running text sheet is registered in canonical sheet configuration');
assert(codeGs.includes('function ensureRunningTextSheet_()') && codeGs.includes('function saveRunningText(payload)'), 'Running text server endpoints exist');
assert(codeGs.includes("requirePermission_('admin.config')"), 'Running text write endpoints are RBAC protected');
assert(codeGs.includes("function getActiveRunningTexts()") && codeGs.includes("requirePermission_('dashboard.read')"), 'Back-office running text read path is RBAC protected');
const publicTv=read('PublicTvService.gs');
assert(publicTv.includes('function getPublicTvPassportYoYContext'), 'Public TV exposes read-only Passport 2025 historical context');
assert(publicTv.includes('function getPublicTvPassportOfficeYoYContext'), 'Public TV exposes read-only Passport YoY context per office');
assert(publicTv.includes('function getPublicTvPassportServiceYoYContext'), 'Public TV exposes read-only Passport service-level YoY context');
assert(publicTv.includes("comparisonStatus:'NOT_COMPARABLE'"), 'Passport service intelligence blocks unverified 2025/2026 taxonomy comparison');
assert(publicTv.includes('comparisonReason'), 'Passport service intelligence exposes an explicit comparability reason');
assert(publicTv.includes("getServiceDashboard_('PASSPORT_SERVICE_MONTHLY'"), 'Passport service intelligence reads only the verified 2026 canonical service taxonomy until a mapping contract exists');
assert(publicTv.includes("getServiceDashboard_('PASSPORT_SERVICE_MONTHLY_2025'") && publicTv.includes("getServiceDashboard_('PASSPORT_SERVICE_MONTHLY'"), 'Office YoY adapter reads both canonical Passport datasets through read-only dashboard cores');
assert(publicTv.includes('status:String(row.status||\'\')') && publicTv.includes('monthly'), 'Office YoY adapter exposes office status and matched monthly comparison');
assert(publicTv.includes("getPassportYearOverYearAnalytics_({baseYear:'2025',compareYear:'2026'})"), 'Passport historical TV context reuses the verified YoY semantic adapter');
assert(publicTv.includes('base2025') && publicTv.includes('compare2026') && publicTv.includes('growthPct'), 'Passport historical TV context exposes only aggregate year-over-year metrics');
assert(publicTv.includes('function getPublicTvServicePoints'), 'Public TV exposes read-only service point reference layer');
assert(publicTv.includes('DEP-SAWANGAN-001') && publicTv.includes('BRANCH_SERVICE_POINT'), 'Depok Sawangan service point contract exists');
assert(publicTv.includes('DEP-DETOS-001') && publicTv.includes('DEP-PESONA-001') && publicTv.includes('DEP-MPP-001'), 'Depok service point reference layer includes Detos, Pesona Square, and MPP');
assert(publicTv.includes('BEK-CIBUBUR-001') && publicTv.includes('BEK-GRANDMETRO-001') && publicTv.includes('BDG-MIKO-001'), 'Jabar service point reference layer includes verified Bekasi and Bandung service points');
assert(publicTv.includes('BDG-MPP-KOTA-001') && publicTv.includes('BDG-MPP-KAB-001') && publicTv.includes('BDG-MPP-KBB-001') && publicTv.includes('BDG-MPP-CIMAHI-001'), 'Bandung MPP service points are represented');
assert(publicTv.includes('CRB-IRON-001') && publicTv.includes('CRB-MAJALENGKA-001') && publicTv.includes('CRB-INDA-001'), 'Cirebon service points are represented');
assert(publicTv.includes('BOG-MPP-KOTA-001') && publicTv.includes('BOG-MPP-KAB-001'), 'Bogor service points are represented');
assert(publicTv.includes('KRG-MPP-001') && publicTv.includes('KRG-LTSP-001'), 'Karawang service points are represented');
assert(publicTv.includes('SKB-MPP-001') && publicTv.includes('GAR-MPP-SMD-001') && publicTv.includes('GAR-UNPAD-001'), 'Sukabumi and Garut service points are represented');
assert(publicTv.includes('coordinateStatus:\'PENDING_COORDINATE\''), 'Unverified GIS points are explicitly held as pending coordinate rather than plotted');
assert(publicTv.includes("parentOffice:'KANIM KELAS I NON TPI BEKASI'") && publicTv.includes("parentOffice:'KANIM KELAS I TPI BANDUNG'"), 'Service point reference layer preserves office parent identity');
assert(publicTv.includes('dailyCapacity:45') && publicTv.includes('dailyCapacity:100') && publicTv.includes('dailyCapacity:20') && publicTv.includes('dailyCapacity:120'), 'Depok service point capacities are represented as reference metadata');
assert(publicTv.includes('boothCount:2') && publicTv.includes('boothCount:3') && publicTv.includes('boothCount:1'), 'Depok service point booth counts are represented as reference metadata');
assert(tvUi.includes('point.dailyCapacity') && tvUi.includes('point.boothCount'), 'Service point detail exposes capacity and booth metadata');

assert(publicTv.includes('SERVICE_POINT_REFERENCE_V1') && publicTv.includes('readOnly:true'), 'Service point layer is explicitly read-only');
assert(tvUi.includes('function showServicePointsForOffice'), 'GIS has an explicit service point focus/orbit handler');
assert(tvUi.includes('hideServicePointFocus') && tvUi.includes("map.on('click'"), 'Map click clears the service point orbit');
assert(tvUi.includes('function showLayer') && tvUi.includes('function showLayer(key){if(!map||!layers[key])return;hideServicePointFocus();'), 'Service point layer is cleared whenever the primary GIS layer is shown');
assert(tvUi.includes("if(!map)return;\n  hideServicePointFocus();\n  const L=await ensureMap();"), 'Service point orbit is cleared before loading a new office focus');
assert(tvUi.includes('servicePointConnectorLayer') && tvUi.includes('L.polyline'), 'Service point orbit uses non-blocking connector lines');
assert(tvUi.includes('servicePointFocusOffice') && tvUi.includes('children=servicePoints.filter(point=>String(point.parentOffice||\'\').trim()===parent)'), 'Service point orbit is scoped dynamically to the clicked office parent');
assert(tvUi.includes('display:none;position:absolute') && tvUi.includes('.service-point-marker:hover .service-point-label'), 'Service point labels remain hidden until hover');
assert(tvUi.includes('zIndexOffset:850'), 'Service point marker remains visually subordinate to the Kanim marker');
assert(tvUi.includes('function closeServicePointDetail'), 'Service point modal has an explicit close handler');
assert(tvUi.includes("'service-point':closeServicePointDetail"), 'Service point close button is wired into modal close routing');
assert(tvUi.includes("e.key==='Escape'") && tvUi.includes('closeServicePointDetail()'), 'Escape closes the service point modal');
assert(tvUi.includes('getPublicTvServicePoints') && tvUi.includes('openServicePointDetail'), 'INTAL TV renders service point reference marker');
assert(tvUi.includes('service-point-marker') && tvUi.includes('point.pointTypeLabel'), 'Service point marker has distinct visual identity');
assert(publicTv.includes('maps.app.goo.gl/sxyHQwNwzs3i75fY8'), 'Depok service point preserves supplied Google Maps source');
assert(publicTv.includes('function getPublicTvResidenceDashboard') && publicTv.includes('function getPublicTvPassportDashboard'), 'Public TV dashboard adapters exist');
assert(publicTv.includes('function getPublicTvResidenceMap') && publicTv.includes('function getPublicTvPassportMap'), 'Public TV GIS adapters exist');
assert(publicTv.includes('function getPublicTvRunningTexts') && publicTv.includes('return [];') && publicTv.includes('no explicit public-approval field or review'), 'Public TV manual running text fails closed without approval');
assert(publicTv.includes('function getPublicTvAnalyticalRunningTexts'), 'Public TV exposes canonical analytical running-text adapter');
assert(publicTv.includes('const monthly=(report.monthly||[]).map'), 'Analytical running text derives monthly trend from canonical cross-service monthly data');
assert(publicTv.includes('signedPct(x.combined-prev.combined,prev.combined)'), 'Analytical running text calculates month-to-month combined change');
assert(publicTv.includes('averageCombined=avg(monthly.map(x=>x.combined))'), 'Analytical running text calculates overall monthly average');
assert(publicTv.includes('averagePassport=avg(monthly.map(x=>x.passport))'), 'Analytical running text calculates Passport monthly average');
assert(publicTv.includes('averageResidence=avg(monthly.map(x=>x.residence))'), 'Analytical running text calculates Residence monthly average');
assert(publicTv.includes("type:'average'"), 'Analytical running text emits an overall average narrative');
assert(publicTv.includes("type:'trend-summary'"), 'Analytical running text emits a trend summary narrative');
assert(publicTv.includes("type:'passport'"), 'Analytical running text emits Passport analytics narrative');
assert(publicTv.includes("type:'residence'"), 'Analytical running text emits Residence Permit analytics narrative');
assert(publicTv.includes('dataset PASSPORT_SERVICE_MONTHLY'), 'Passport narrative identifies its canonical dataset');
assert(publicTv.includes('dataset RESIDENCE_PERMIT_SERVICE_MONTHLY'), 'Residence narrative identifies its canonical dataset');
assert(publicTv.includes('getCrossServiceReporting_({})'), 'Analytical running text reads the single canonical Phase 10.1 seam');
assert(publicTv.includes('residenceTotal') && publicTv.includes('passportTotal') && publicTv.includes('combinedTotal'), 'Analytical running text includes real cross-service office totals');
assert(!publicTv.includes('appendRow(') && !publicTv.includes('setValues('), 'Analytical running text has no write path');
assert(!publicTv.includes('requirePermission_('), 'Public TV adapter contains no RBAC bypass or mutation hook');
assert(publicTv.includes('kantor_imigrasi') && publicTv.includes('latitude') && publicTv.includes('longitude'), 'Public TV GIS exposes only presentation marker fields');
assert(!publicTv.includes('source_url') && !publicTv.includes('office_key') && !publicTv.includes('address'), 'Public TV GIS does not expose office reference metadata');
assert(codeGs.includes("readCacheKey_('running-text-active')") && codeGs.includes('readCachePut_(cacheKey,result,10)'), 'TV running text read path uses bounded cache');
assert(codeGs.includes("const allowedViews=['daily','tv','tv-mobile','kanwil']") && codeGs.includes("const file=resolvedView==='tv'?'tv':resolvedView==='tv-mobile'?'tv-mobile':resolvedView==='kanwil'?'KanwilEntry':'index'") && codeGs.includes('createTemplateFromFile(file)'), 'doGet allowlists views, preserves TV templates, and serves the Kanwil entry template separately');
const doGetStart=codeGs.indexOf('function doGet(e){');
const doGetEnd=codeGs.indexOf('function setupApp_()',doGetStart);
const doGetSource=codeGs.slice(doGetStart,doGetEnd);
assert(doGetSource.includes("const allowedViews=['daily','tv','tv-mobile','kanwil']") && !doGetSource.includes("requirePermission_('daily.read')") && codeGs.includes("function getDailyBootstrap(){const u=requirePermission_('daily.read');") && codeGs.includes("function getBootstrap(){const u=requireBackOfficeAccess_();"), 'Daily route renders a public shell while data bootstraps remain server-authorized');
assert(codeGs.includes('function getBootstrap(){const u=requireBackOfficeAccess_();'), 'Back-office bootstrap is server-gated');
assert(codeGs.includes("function getDailyBootstrap(){const u=requirePermission_('daily.read');") && codeGs.includes("scope:'DAILY_INPUT_ONLY'"), 'Daily-only bootstrap exposes identity and permissions only after daily.read authorization');
assert(read('Config.gs').includes("'daily.correct'"), 'Operator role has the narrow permission required to correct rejected daily reports');
const authSource=read('Auth.gs');
assert(authSource.includes("const BACKOFFICE_ROLES_ = Object.freeze(['ADMIN','SUPERVISOR'])"), 'Back-office roles map to Owner/Editor without USERS migration');
assert(authSource.includes('function requireBackOfficeAccess_()'), 'Back-office authorization seam exists');
assert(read('tv.html').includes('KANTOR WILAYAH DIREKTORAT JENDERAL IMIGRASI') && read('tv.html').includes('JAWA BARAT'), 'Dedicated TV document exists');
assert(!/<script[^>]+src=["'][^"']*leaflet\.js/i.test(read('tv.html')), 'Dedicated TV entry does not block on Leaflet CDN');
const tv=read('tv.html');
assert(tv.includes("call('getPublicTvRunningTexts')"), 'INTAL TV retains manual running-text source');
assert(tv.includes('const yoyText=buildPassportYoYText();'), 'INTAL TV builds a Passport historical narrative from the verified context');
assert(tv.includes('runningTexts=[...(yoyText?[yoyText]:[]),...(analytical||[]).map(x=>x.text),...(manual||[])];'), 'Passport historical narrative is additive and does not replace managed running text');
assert(tv.includes('runningTexts=[];') && tv.includes('showTicker();'), 'INTAL TV keeps an empty-content fallback when manual and analytical text are unavailable');
assert(!/<link[^>]+rel=["']stylesheet["'][^>]+href=["'][^"']*leaflet\.css/i.test(tv), 'Dedicated TV entry does not block on Leaflet CSS CDN');
assert(tv.includes('function loadLeafletCss()') && tv.includes("document.createElement('link')"), 'INTAL TV loads Leaflet CSS lazily after shell render');
assert(tv.includes('const [L]=await Promise.all([loadLeaflet(),loadLeafletCss()])'), 'INTAL TV waits for Leaflet assets only at GIS initialization');
assert(tv.includes('function loadLeaflet()') && tv.includes('document.createElement(\'script\')'), 'INTAL TV loads GIS library lazily after shell render');
assert(!tv.match(/<script[^>]*>([\s\S]*?)<\/script>/i)[1].includes('//'), 'INTAL TV client script contains no literal double-slash sequences that Apps Script HTML injection can truncate');
assert(tv.includes("window.addEventListener('error'") && tv.includes("window.addEventListener('unhandledrejection'"), 'INTAL TV surfaces runtime script errors instead of remaining silently in PREPARING');
assert(tv.includes('function startRuntime()') && tv.includes('function scheduleRuntimeStart()') && tv.includes("if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',startRuntime,{once:true});") && tv.includes("else window.setTimeout(startRuntime,0);"), 'INTAL TV starts runtime without depending on the HTML load event');
assert(tv.includes('runtimeStarted:false') && tv.includes('if(TV_STATE.runtimeStarted)return;'), 'INTAL TV prevents duplicate runtime bootstrap');
assert(tv.includes("getPublicTvPassportMap") && tv.includes("getPublicTvResidenceMap"), 'INTAL TV routes GIS through public adapters');
assert(tv.includes("metric:'total'"), 'INTAL TV preserves total-service map metric default');
assert(tv.includes('getElementById') || tv.includes("$('map')"), 'INTAL TV renders GIS into dedicated map container');

const tvNav=read('tv.html');
assert(tvNav.includes("ScriptApp.getService().getUrl()"), 'TV workspace navigation uses canonical Apps Script Web App URL');
assert(tvNav.includes('function goWorkspace()'), 'TV workspace return handler exists');
assert(tvNav.includes('window.top.location.href=WORKSPACE_URL'), 'TV workspace return targets top-level Web App');
assert(!tvNav.includes('location.href=location.pathname'), 'TV workspace navigation does not rely on sandbox pathname');

const workspaceUi=read('index.html');
assert(workspaceUi.includes("ScriptApp.getService().getUrl()"), 'Workspace TV navigation uses canonical Apps Script Web App URL');
assert(workspaceUi.includes("window.top.location.href=WEB_APP_URL+'?view=tv'"), 'Workspace TV navigation targets top-level TV URL');
assert(!workspaceUi.includes("window.location.pathname+'?view=tv'"), 'Workspace TV navigation does not rely on sandbox pathname');
assert(workspaceUi.includes('href="#" onclick="openTv(event)"'), 'INTAL TV menu uses explicit navigation handler');

const tvCharts=read('tv.html');
assert(tvCharts.includes('function renderTrend'), 'INTAL TV renders visual trend chart');
assert(tvCharts.includes('function loadPassportYoYContext'), 'INTAL TV loads Passport 2025 historical context through a bounded read-only adapter');
assert(tvCharts.includes("call('getPublicTvPassportYoYContext')"), 'INTAL TV calls the public Passport historical context adapter');
assert(tvCharts.includes('id="tvPassYoY"') && tvCharts.includes('id="tvPassYoYBadge"') && tvCharts.includes('id="tvPassYoYDelta"'), 'INTAL TV Passport KPI exposes YoY context and delta');
assert(tvCharts.includes('function renderPassportYoY'), 'INTAL TV renders Passport YoY KPI context');
assert(tvCharts.includes('function renderOfficeYoYPanel'), 'INTAL TV renders office-level Passport YoY intelligence inside the existing office modal');
assert(tvCharts.includes("call('getPublicTvPassportOfficeYoYContext'"), 'INTAL TV loads office YoY through the read-only public adapter');
assert(tvCharts.includes('Perbandingan Kinerja Kantor') && tvCharts.includes('2025 YTD') && tvCharts.includes('2026 YTD'), 'Office YoY modal exposes YTD comparison KPIs');
assert(tvCharts.includes('office-yoy-row') && tvCharts.includes('YoY'), 'Office YoY modal exposes matched monthly delta and growth rows');
assert(tvCharts.includes('function openTop10Modal') && tvCharts.includes('Performance Insight · YoY'), 'INTAL TV Top 10 modal includes Passport YoY performance insight');
assert(tvCharts.includes('Penyumbang kenaikan') && tvCharts.includes('Penyumbang penurunan'), 'Passport performance insight separates positive and negative contributors');
assert(tvCharts.includes('Service Intelligence · Current') && tvCharts.includes('Comparability guard'), 'INTAL TV guards non-comparable Passport service taxonomy instead of showing false YoY');
assert(tvCharts.includes('EXECUTIVE INSIGHT · APA YANG BERUBAH?'), 'INTAL TV exposes Executive Insight layer');
assert(tvCharts.includes('Pendorong utama') && tvCharts.includes('Penahan pertumbuhan'), 'Executive Insight separates verified positive and negative Passport office contributors');
assert(tvCharts.includes('passportYoyContext') && tvCharts.includes('getPublicTvPassportYoYContext'), 'Executive Insight derives Passport insight from verified YoY adapter');
assert(tvCharts.includes('executiveInsight') && tvCharts.includes('canonical'), 'Executive Insight is embedded in the canonical TV presentation surface');
assert(tvCharts.includes('id="executiveInsightModal"') && tvCharts.includes('80vw') && tvCharts.includes('80vh'), 'Executive Insight opens in an 80% viewport modal');
assert(tvCharts.includes('data-executive-insight') && tvCharts.includes('openExecutiveInsight'), 'Total Layanan panel opens Executive Insight');
assert(tvCharts.includes('Total layanan keseluruhan') && tvCharts.includes('Izin Tinggal') && tvCharts.includes('Paspor'), 'Executive Insight modal includes overall total and both service totals');
assert(!tvCharts.includes('id="executiveInsight" class="executive-insight"'), 'Executive Insight is not rendered as a permanent left-column panel');
assert(tvCharts.includes('passport-service-yoy-row') && tvCharts.includes('Rekonsiliasi service'), 'Passport service intelligence renders comparison rows and reconciliation status');
assert(tvCharts.includes("call('getPublicTvPassportServiceYoYContext')"), 'INTAL TV loads service YoY through the read-only public adapter');
assert(tvCharts.includes('comparableOfficeDelta') && tvCharts.includes('newOfficeContribution2026'), 'Passport performance insight reconciles comparable and NEW 2026 contribution');
assert(publicTv.includes('offices:(report.offices?.rows||[])') && publicTv.includes('comparableCount'), 'Public Passport YoY context exposes sanitized office-level performance rows');
assert(tvCharts.includes('font-size:clamp(10px,.68vw,13px)') && tvCharts.includes('font-size:clamp(11px,.78vw,14px)'), 'Office YoY typography uses responsive readable font sizes');
assert(tvCharts.includes('@media(max-width:620px)') && tvCharts.includes('min-width:440px'), 'Office YoY table remains horizontally usable on narrow screens');
assert(tvCharts.includes('comparison.length&&currentService===SERVICES[1]'), 'INTAL TV enables historical comparison only for Passport');
assert(tvCharts.includes('trend-yoy-base') && tvCharts.includes('trend-yoy-point'), 'INTAL TV renders a dedicated 2025 historical trend series');
assert(tvCharts.includes('2026') && tvCharts.includes('2025'), 'INTAL TV labels the Passport comparison series by year');
assert(tvCharts.includes('function dashboardForKpi') && tvCharts.includes('function combinedMonthlyValue'), 'INTAL TV contextual total KPI has canonical dashboard helpers');
assert(tvCharts.includes('id="tvCombinedContext"') && tvCharts.includes('id="tvCombinedResidence"') && tvCharts.includes('id="tvCombinedPassport"') && tvCharts.includes('id="tvCombinedMom"'), 'INTAL TV total KPI exposes period context, service split, and MoM');
assert(tvCharts.includes("if(next||previous)await Promise.all([loadServiceView(SERVICES[0],true),loadServiceView(SERVICES[1],true)])"), 'INTAL TV period selection loads both canonical service views for combined KPI context');
assert(tvCharts.includes("context.textContent=selected+' · DIPILIH'"), 'INTAL TV total KPI labels the selected period');
assert(tvCharts.includes("context.textContent=unique.length?(unique[0]+'–'+latest+' · '+unique.length+' PERIODE')"), 'INTAL TV total KPI labels the aggregate period range');
assert(tvCharts.includes('class="point-hit"') && tvCharts.includes('r="11"'), 'INTAL TV trend points expose a generous clickable hit area');
assert(tvCharts.includes('period-label') && tvCharts.includes('data-period'), 'INTAL TV trend period labels expose clickable period targets');
assert(tvCharts.includes("document.querySelectorAll('#trend .point')")===false, 'INTAL TV trend interaction uses container delegation instead of fragile per-point binding');
assert(tvCharts.includes("$('trend').addEventListener('click'") && tvCharts.includes("closest('[data-period]')"), 'INTAL TV trend uses delegated click handling for dynamic period targets');
assert(tvCharts.includes("$('trend').addEventListener('keydown'") && tvCharts.includes("e.key!=='Enter'&&e.key!==' '"), 'INTAL TV trend period targets support keyboard activation');
assert(tvCharts.includes('function renderDistribution'), 'INTAL TV renders visual service distribution');
assert(tvCharts.includes('class="donut"'), 'INTAL TV has donut visualization');
assert(tvCharts.includes('TOP 10 KANTOR'), 'INTAL TV ranking shows Top 10 offices');
assert(tvCharts.includes("slice(0,10)"), 'INTAL TV renders up to 10 ranked offices');
assert(tvCharts.includes('grid-template-columns:minmax(150px,1.08fr) minmax(120px,.92fr)'), 'INTAL TV distribution uses bounded responsive grid layout');
assert(tvCharts.includes('function renderOfficeButtons(d)'), 'INTAL TV renders interactive office buttons');
assert(tvCharts.includes('function openServiceBreakdown(datasetKey)'), 'INTAL TV metric panels open service breakdown modal');
assert(tvCharts.includes('id="serviceBreakdownModal"'), 'INTAL TV service breakdown modal exists');
assert(tvCharts.includes('width:80vw;height:80vh'), 'INTAL TV service breakdown modal targets 80 percent viewport');
assert(tvCharts.includes('grid-template-columns:repeat(2,minmax(0,1fr))'), 'INTAL TV service breakdown uses responsive service grid');
assert(tvCharts.includes('canonical · seluruh 10 kantor · read-only'), 'INTAL TV service breakdown is aggregated across offices');
assert(tvCharts.includes("call(serviceFn(datasetKey),{periode:'',kantor_imigrasi:'',metric:'total'})"), 'INTAL TV service breakdown requests unfiltered canonical service data');
assert(tvCharts.includes('services.map(x=>'), 'INTAL TV service breakdown renders service categories');
const tvShell=tvCharts.slice(0,tvCharts.indexOf('<script>'));
assert(tvCharts.includes('function bindStaticInteractions()'), 'INTAL TV binds static HTML interactions through client listeners');
assert(tvCharts.includes('data-action="workspace"'), 'INTAL TV workspace control uses a data hook');
assert(tvCharts.includes('data-service-breakdown="RESIDENCE_PERMIT_SERVICE_MONTHLY"') && tvCharts.includes('data-service-breakdown="PASSPORT_SERVICE_MONTHLY"'), 'INTAL TV metric panels use data hooks');
assert(!/\son[a-z]+="/i.test(tvShell), 'INTAL TV static HTML contains no inline event-handler attributes');
assert(tvCharts.includes('class="office-list"'), 'INTAL TV office list container exists');
assert(tvCharts.includes('width:clamp(150px,15vw,300px)'), 'INTAL TV distribution donut scales responsively');
assert(!tvCharts.includes('transform:perspective(520px)'), 'INTAL TV distribution is 2D');
assert(tvCharts.includes('--donut-bg'), 'INTAL TV donut segments are driven by responsive CSS variables');
assert(tvCharts.includes('.donut:before{content:none}'), 'INTAL TV donut has no 3D extrusion layer');
assert(tvCharts.includes('width:75vw;height:75vh'), 'INTAL TV office detail modal targets 75 percent viewport');
assert(tvCharts.includes('function openOfficeDetail(office)'), 'INTAL TV office detail handler exists');
assert(tvCharts.includes('kantor_imigrasi:office'), 'INTAL TV office detail uses canonical office filter');
assert(tvCharts.includes('grid-template-columns:minmax(70px,.84fr) minmax(90px,1fr) 52px'), 'INTAL TV service rows fit the readable compact service panel');
assert(tvCharts.includes('all.slice(0,8)'), 'INTAL TV service list caps visible rows to prevent clipping');
assert(tvCharts.includes('service-more'), 'INTAL TV service list exposes hidden-row count');
assert(tvCharts.includes('class="rank-fill"'), 'INTAL TV has visual ranking bars');
const perfTv=read('tv.html');
assert(perfTv.includes('async function preload('), 'INTAL TV preloads service data');
assert(perfTv.includes('const CACHE={},BASE_CACHE={}'), 'INTAL TV has client-side service cache with an unfiltered canonical trend baseline');
assert(perfTv.includes('function showLayer'), 'INTAL TV swaps cached GIS layers');
assert(perfTv.includes('async function rotateServiceSafely()'), 'INTAL TV rotates service presentation through guarded runtime seam');
assert(perfTv.includes('Promise.all([stageServiceSnapshot(SERVICES[0]),stageServiceSnapshot(SERVICES[1])])'), 'INTAL TV stages dashboard and GIS snapshots in parallel');
const tvNew=read('tv.html');
assert(tvNew.includes('function serviceDrillLabel(){return metricLabel(SERVICE_DRILL.key);}'), 'INTAL TV service drilldown defines its metric label before chart rendering');
assert(tvNew.includes('getPublicTvRunningTexts'), 'INTAL TV loads managed running text through public adapter');
assert(!tvNew.includes('>RUNNING TEXT</'), 'INTAL TV does not display technical RUNNING TEXT label');
assert(tvNew.includes('function renderDistribution'), 'INTAL TV has visual service distribution');
assert(tvNew.includes('function renderTrend'), 'INTAL TV has visual trend chart');
assert(tvNew.includes('function buildLayer'), 'INTAL TV has visual GIS marker layer');
// GIS office combined detail regression invariants
assert(tvCharts.includes('function openGisOfficeDetail(office)'), 'INTAL TV GIS office markers open combined office detail');
assert(tvCharts.includes('id="gisOfficeModal"'), 'INTAL TV GIS office combined modal exists');
assert(tvCharts.includes('width:80vw;height:80vh'), 'INTAL TV GIS office combined modal targets 80 percent viewport');
assert(tvCharts.includes('grid-template-columns:repeat(2,minmax(0,1fr))'), 'INTAL TV GIS office combined modal uses two-domain responsive layout');
assert(tvCharts.includes('serviceFn(SERVICES[0])') && tvCharts.includes('serviceFn(SERVICES[1])'), 'INTAL TV GIS office detail loads Residence and Passport through canonical dashboard endpoints');
assert(tvCharts.includes('kantor_imigrasi:name') && tvCharts.includes("metric:'total'"), 'INTAL TV GIS office detail filters both domains to the clicked office');
assert(tvCharts.includes('Promise.allSettled([call(serviceFn(SERVICES[0]),filters),call(serviceFn(SERVICES[1]),filters)])'), 'INTAL TV GIS office detail requests both domains in parallel');
assert(tvCharts.includes('gisOfficeResidenceBody') && tvCharts.includes('gisOfficePassportBody'), 'INTAL TV GIS office detail renders separate Residence and Passport sections');
assert(tvCharts.includes('Total Gabungan'), 'INTAL TV GIS office detail exposes combined office total');
assert(tvCharts.includes('GIS_OFFICE_DETAIL_CACHE'), 'INTAL TV GIS office detail uses bounded client cache');
assert(tvCharts.includes('openGisOfficeDetail(office)') && tvCharts.includes('showServicePointsForOffice(office'), 'INTAL TV GIS markers open office detail and service-point orbit');
assert(!tvCharts.includes(".bindPopup('<b>'+esc(m.kantor_imigrasi)"), 'INTAL TV GIS markers no longer use separate total-only popup');
assert(tvCharts.includes('function closeGisOfficeDetail()'), 'INTAL TV GIS office combined modal has explicit close handler');
assert(tvCharts.includes("if(!$('gisOfficeModal').classList.contains('hidden'))closeGisOfficeDetail()"), 'INTAL TV GIS office combined modal closes with Escape');

assert(tvNew.includes('Promise.all([stageServiceSnapshot(SERVICES[0]),stageServiceSnapshot(SERVICES[1])])'), 'INTAL TV stages dashboard and GIS snapshots in parallel');

// INTAL TV readable/compact visual regression invariants
assert(tvCharts.includes('font-size:10px;font-weight:1000'), 'INTAL TV office totals retain compact responsive typography');
assert(tvCharts.includes('font-size:clamp(12px,1vw,17px)'), 'INTAL TV running text typography scales responsively');
assert(tvCharts.includes('background:#d62f3f'), 'INTAL TV running text LIVE badge remains red');
assert(tvCharts.includes('overflow-y:auto;overflow-x:hidden'), 'INTAL TV office list prevents vertical panel clipping');

// Summary grid overflow regression
assert(tvCharts.includes('grid-template-columns:1fr'), 'INTAL TV office list keeps one office button per row');
assert(tvCharts.includes('min-height:0;min-width:0;overflow-y:auto'), 'INTAL TV office list remains shrink-safe and scrollable');
assert(tvCharts.includes('.office-btn{width:100%'), 'INTAL TV office controls fill the bounded panel width');

// INTAL TV summary overflow and continuous running-text regression invariants
assert(tvCharts.includes('grid-template-rows:auto minmax(0,1fr)'), 'INTAL TV office panel reserves header before scroll content');
assert(tvCharts.includes('.summary{grid-column:3;grid-row:2;display:grid;grid-template-rows:auto minmax(0,1fr)'), 'INTAL TV office panel is a bounded grid so the office list can scroll');
assert(tvCharts.includes('grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:12px'), 'INTAL TV office detail service values align horizontally with their labels');
assert(tvCharts.includes('font-size:12px;font-weight:900;line-height:1.15'), 'INTAL TV office detail service labels are enlarged');
assert(tvCharts.includes('font-size:22px;font-weight:1000;line-height:1'), 'INTAL TV office detail service values are enlarged');
assert(tvCharts.includes('class="office-btn"'), 'INTAL TV office entries use dedicated interactive controls');
assert(tvCharts.includes('animation:tickerLoop 45s linear infinite'), 'INTAL TV running text uses continuous linear animation');
assert(tvCharts.includes('ticker-item::after'), 'INTAL TV running text has blue separator bullets');
assert(tvCharts.includes('getPublicTvRunningTexts'), 'INTAL TV running text reads active database content through public adapter');
const codeSource=read('Code.gs');
assert(codeSource.includes('function getRunningTextSheet_(){return getDb_().getSheetByName(SHEETS.RUNNING_TEXTS)||null;}'), 'Running text read path has non-mutating sheet lookup');
const activeStart=codeSource.indexOf('function getActiveRunningTexts()');
const activeFn=codeSource.slice(activeStart,activeStart+1400);
assert(activeFn.includes('getRunningTextSheet_()')&&!activeFn.includes('ensureRunningTextSheet_()'), 'Running text read endpoint cannot create storage');
assert(codeSource.includes("if(startAt&&!Number.isFinite(startMs))throw new Error('Waktu mulai tidak valid.')"), 'Running text validates start date');
assert(codeSource.includes("if(endAt&&!Number.isFinite(endMs))throw new Error('Waktu selesai tidak valid.')"), 'Running text validates end date');

assert(!tvCharts.includes('tickerIndex'), 'INTAL TV running text no longer rotates by timed index');
assert(tvCharts.includes("Math.max(100,Math.min(360,chars*.64+items.length*8))+'s'"), 'INTAL TV running text speed is reduced to half of the previous rate');

// Service distribution readability regression
assert(tvCharts.includes('font-size:clamp(8.5px,.68vw,10px)'), 'INTAL TV service labels scale for readability');
assert(tvCharts.includes('height:10px;background:#102e4b'), 'INTAL TV service bars remain compact but readable');
assert(tvCharts.includes('align-content:start'), 'INTAL TV service distribution remains bounded within panel');

// Distribution responsive centered visual regression
assert(tvCharts.includes('width:clamp(150px,15vw,300px)'), 'INTAL TV donut scales responsively without circular container sizing');
assert(tvCharts.includes('padding:clamp(8px,1.2vw,16px) clamp(10px,1.5vw,20px) clamp(14px,1.8vw,22px)'), 'INTAL TV distribution group has safe vertical centering space');
assert(tvCharts.includes('font-size:clamp(9px,.75vw,14px)'), 'INTAL TV distribution legend scales responsively');

// INTAL TV office list interaction invariants
assert(tvCharts.includes('overflow-y:auto;overflow-x:hidden'), 'INTAL TV office list is a vertical scroll container');
assert(tvCharts.includes('overscroll-behavior:contain'), 'INTAL TV office list contains scroll chaining');
assert(tvCharts.includes('-webkit-overflow-scrolling:touch'), 'INTAL TV office list supports touch momentum scrolling');
assert(tvCharts.includes('touch-action:pan-y'), 'INTAL TV office list permits vertical touch gestures');
assert(tvCharts.includes('cursor:grab'), 'INTAL TV office list exposes drag affordance');
assert(tvCharts.includes('function enableOfficeListInteraction()'), 'INTAL TV office list has explicit pointer interaction');
assert(tvCharts.includes("tabindex=\"0\""), 'INTAL TV office list can receive keyboard focus');
assert(tvCharts.includes("e.key==='ArrowDown'"), 'INTAL TV office list supports ArrowDown keyboard scrolling');
assert(tvCharts.includes("e.key==='PageDown'"), 'INTAL TV office list supports PageDown keyboard scrolling');
assert(tvCharts.includes("if(el.setPointerCapture&&!el.hasPointerCapture(e.pointerId))el.setPointerCapture(e.pointerId)"), 'INTAL TV office drag captures pointer only after movement so click remains available');

// INTAL TV expandable analytics panel invariants
assert(tvCharts.includes('.expandable-card{cursor:pointer'), 'Top 10 and distribution cards are explicitly interactive');
assert(tvCharts.includes('.expand-dialog{width:80vw;height:80vh'), 'Expanded analytics dialogs use the 80% viewport baseline');
assert(tvCharts.includes('function openTop10Modal()'), 'Top 10 has a dedicated large-view modal');
assert(tvCharts.includes('function openDistributionModal()'), 'Distribution has a dedicated large-view modal');
assert(tvCharts.includes('id="top10Modal"'), 'Top 10 modal exists');
assert(tvCharts.includes('id="distributionModal"'), 'Distribution modal exists');
assert(tvCharts.includes('CACHE[currentService]?.dashboard'), 'Expanded views reuse the canonical active dashboard snapshot');
assert(tvCharts.includes('closeTop10Modal()')&&tvCharts.includes('closeDistributionModal()'), 'Expanded analytics modals have explicit close paths');
assert(tvCharts.includes("if(!$('top10Modal').classList.contains('hidden'))closeTop10Modal()"), 'Escape closes the Top 10 modal');
assert(tvCharts.includes("if(!$('distributionModal').classList.contains('hidden'))closeDistributionModal()"), 'Escape closes the distribution modal');

// Interactive distribution modal invariants
assert(tvCharts.includes('.expand-donut-segment{cursor:pointer'), 'Distribution donut segments are interactive');
assert(tvCharts.includes('function setDistributionActive(index)'), 'Distribution selection state is centralized');
assert(tvCharts.includes('onmouseenter="setDistributionActive('), 'Distribution supports pointer hover');
assert(tvCharts.includes('onfocus="setDistributionActive('), 'Distribution supports keyboard focus');
assert(tvCharts.includes('role="button"'), 'Distribution legend items are keyboard-actionable');
assert(tvCharts.includes('grid-template-columns:14px minmax(110px,1fr) auto'), 'Distribution legend keeps labels and percentages visually compact');
assert(tvCharts.includes('window.__distributionData=data'), 'Interactive distribution retains canonical category data');
assert(tvCharts.includes('window.__distributionGrandTotal'), 'Interactive distribution retains canonical grand total');
// Interactive service drilldown invariants
assert(tvCharts.includes('function openServiceDrilldown(key)'), 'Service bars open a dedicated drilldown');
assert(tvCharts.includes('.service-drill-dialog{width:80vw;height:80vh'), 'Service drilldown uses the 80% viewport baseline');
assert(tvCharts.includes('role="button" data-service-key'), 'Service rows are keyboard/click actionable');
assert(tvCharts.includes('metric:String(key)'), 'Service drilldown reads the selected canonical service metric');
assert(tvCharts.includes('function selectServiceDrillPeriod(period)'), 'Service drilldown supports period selection');
assert(tvCharts.includes('function selectServiceDrillOffice(office)'), 'Service drilldown supports office selection');
assert(tvCharts.includes('function resetServiceDrillOffice()'), 'Service drilldown can return to all offices');
assert(tvCharts.includes('SERVICE_DRILL.baseDashboard'), 'Service drilldown preserves its canonical base snapshot');
assert(tvCharts.includes('serviceDrillChart'), 'Service drilldown renders a period trend chart');
assert(tvCharts.includes('serviceDrillOffices'), 'Service drilldown renders office distribution');
assert(tvCharts.includes("if(!$('serviceDrillModal').classList.contains('hidden'))closeServiceDrilldown()"), 'Escape closes service drilldown');
// Runtime data/GIS isolation invariants
assert(tvCharts.includes('const dashboardPromise=withTimeout(call(serviceFn(key),filters),TV_RUNTIME.requestTimeoutMs)'), 'INTAL TV starts canonical dashboard request as the primary runtime path');
assert(tvCharts.includes('const mapPromise=withTimeout(call(mapFn(key),filters),TV_RUNTIME.requestTimeoutMs)'), 'INTAL TV starts GIS request in parallel without making it a boot dependency');
assert(tvCharts.includes("if(!validDashboard(dashboard))throw new Error('TV_RUNTIME_INVALID_DASHBOARD')"), 'Dashboard remains the required runtime dependency');
assert(tvCharts.includes('return {dashboard,mapData:null,mapPromise'), 'INTAL TV can commit dashboard data before GIS completes');
assert(tvCharts.includes('if(!mapData&&snapshot.mapPromise)mapData=await snapshot.mapPromise'), 'GIS completion is handled after canonical dashboard commit');
assert(tvCharts.includes('function ensureSnapshotMap(key,snapshot)'), 'GIS rendering is best-effort after canonical data commit');
assert(tvCharts.includes("if(!active||!validDashboard(active.dashboard))"), 'Boot validity requires canonical dashboard data, not GIS availability');
// INTAL TV P0 runtime hardening invariants

assert(tvUi.includes('data-service="RESIDENCE_PERMIT_SERVICE_MONTHLY"') && tvUi.includes('data-service="PASSPORT_SERVICE_MONTHLY"'), 'INTAL TV service switch uses data-service hooks instead of inline handlers');
assert(!tvUi.includes('id="switchResidence" class="switch active" onclick=' ) && !tvUi.includes('id="switchPassport" class="switch" onclick='), 'INTAL TV service switch has no inline onclick attributes');
assert(tvNew.includes('function bindServiceSwitches()') && tvNew.includes("button.addEventListener('click',()=>activateService(button.dataset.service))"), 'INTAL TV binds service switching through client event listeners');
assert(tvNew.includes("window.__INTAL_TV_CLIENT_EXECUTED=true"), 'INTAL TV exposes an early client execution marker');
assert(tvNew.includes("if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',startRuntime,{once:true});") && tvNew.includes("else window.setTimeout(startRuntime,0);"), 'INTAL TV starts runtime without depending on the window load event');
assert(tvNew.includes('const TV_RUNTIME=Object.freeze'), 'INTAL TV runtime hardening contract exists');
assert(tvNew.includes("refreshMs:60000") && tvNew.includes("rotationMs:30000"), 'INTAL TV refresh and rotation cadence are explicit');
assert(tvNew.includes("staleAfterMs:180000"), 'INTAL TV stale threshold is explicit');
assert(tvNew.includes("requestTimeoutMs:20000"), 'INTAL TV request timeout is bounded');
assert(tvNew.includes("function validDashboard(d)"), 'INTAL TV validates dashboard snapshots before commit');
assert(tvNew.includes("function validMapData(d)"), 'INTAL TV validates GIS snapshots before commit');
assert(tvNew.includes("async function fetchVerifiedSnapshot(key)"), 'INTAL TV has verified snapshot fetch seam');
assert(tvNew.includes("const dashboardPromise=withTimeout(call(serviceFn(key),filters),TV_RUNTIME.requestTimeoutMs)") && tvNew.includes("const mapPromise=withTimeout(call(mapFn(key),filters),TV_RUNTIME.requestTimeoutMs)"), 'INTAL TV starts dashboard and GIS requests in parallel');
assert(tvNew.includes("async function refreshAllRuntimeData()"), 'INTAL TV has atomic all-service refresh cycle');
assert(tvNew.includes("async function stageServiceSnapshot(key)"), 'INTAL TV stages snapshots before commit');
assert(tvNew.includes("function commitServiceSnapshot(key,snapshot,L)"), 'INTAL TV commits staged snapshots through one seam');
assert(tvNew.includes("const [res,pass]=await Promise.all([stageServiceSnapshot(SERVICES[0]),stageServiceSnapshot(SERVICES[1])])"), 'INTAL TV stages both services before commit');
assert(tvNew.includes("commitServiceSnapshot(SERVICES[0],res,null);") && tvNew.includes("commitServiceSnapshot(SERVICES[1],pass,null);"), 'INTAL TV commits both valid dashboard snapshots before optional GIS rendering');
assert(tvNew.includes("await refreshAllRuntimeData();"), 'INTAL TV bootstrap uses atomic runtime refresh');
assert(tvNew.includes('async function preload(key){if(BASE_CACHE[key]?.dashboard)'), 'INTAL TV preload reuses the unfiltered canonical baseline when available');
assert(!tvNew.includes("const [res,pass]=await Promise.all([refreshService(SERVICES[0]),refreshService(SERVICES[1])])"), 'INTAL TV no longer mutates cache independently during atomic refresh');

assert(tvNew.includes("await loadRunningTexts();\n    renderKpis();"), 'INTAL TV refresh cycle refreshes managed running text content');
assert(tvNew.includes("TV_STATE.refreshing"), 'INTAL TV prevents overlapping refresh cycles');
assert(tvNew.includes("LIVE SYSTEM · REFRESHING"), 'INTAL TV exposes refreshing runtime state');
assert(tvNew.includes("LIVE SYSTEM · STALE"), 'INTAL TV exposes stale runtime state');
assert(tvNew.includes("LIVE SYSTEM · OFFLINE"), 'INTAL TV exposes offline runtime state');
assert(tvNew.includes("LIVE SYSTEM · DEGRADED"), 'INTAL TV exposes degraded runtime state');
assert(tvNew.includes("Menampilkan data terakhir yang valid"), 'INTAL TV preserves last-known-good data on refresh failure');
assert(tvNew.includes("async function rotateServiceSafely()"), 'INTAL TV has guarded service rotation');
assert(tvNew.includes("TV_STATE.rotationBusy"), 'INTAL TV prevents overlapping rotation cycles');
assert(tvNew.includes("setInterval(rotateServiceSafely,TV_RUNTIME.rotationMs)"), 'INTAL TV uses hardened rotation scheduler');
assert(tvNew.includes("function scheduleRuntimeStart()"), 'INTAL TV uses an explicit runtime load scheduler');
assert(tvNew.includes("if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',startRuntime,{once:true});") && tvNew.includes("else window.setTimeout(startRuntime,0);"), 'INTAL TV starts runtime without depending on the Apps Script HTML load event');
assert(tvNew.includes("runtimeStarted:false"), 'INTAL TV prevents duplicate runtime bootstrap');
assert(tvNew.includes("setInterval(refreshAllRuntimeData,TV_RUNTIME.refreshMs)"), 'INTAL TV uses hardened refresh scheduler');
assert(tvNew.includes("document.addEventListener('visibilitychange'"), 'INTAL TV refreshes after returning to visible state');
assert(!tvNew.includes("setInterval(()=>{currentService=currentService===SERVICES[0]?SERVICES[1]:SERVICES[0];activateService(currentService);},30000)"), 'INTAL TV no longer uses unguarded rotation scheduler');
assert(!tvNew.includes("setInterval(()=>{preload(SERVICES[0]).catch(()=>{});preload(SERVICES[1]).catch(()=>{});loadRunningTexts();},60000)"), 'INTAL TV no longer uses blind background refresh scheduler');


// Service-switch lifecycle regression invariants
assert(!tvNew.includes("$('map').innerHTML"), 'INTAL TV never mutates the Leaflet map container directly during service switching');
assert(tvNew.includes('function restoreServiceChrome()'), 'INTAL TV restores service chrome without rebuilding the Leaflet map DOM');
const switchFnStart=tvNew.indexOf('async function activateService');
const switchFnEnd=tvNew.indexOf('async function fetchVerifiedSnapshot',switchFnStart);
const switchFn=switchFnStart>=0&&switchFnEnd>switchFnStart?tvNew.slice(switchFnStart,switchFnEnd):'';
assert(switchFn.includes('TV_STATE.switching=true') && switchFn.includes('finally{\n    TV_STATE.switching=false;'), 'INTAL TV serializes manual service switching');
assert(switchFn.indexOf('await ensureSnapshotMap(key,result)')>=0 && switchFn.indexOf('await ensureSnapshotMap(key,result)')<switchFn.indexOf('currentService=key;'), 'INTAL TV validates canonical GIS before committing the new active service');
assert(switchFn.includes('const previous=currentService;') && switchFn.includes('currentService=previous;'), 'INTAL TV restores the previous service after a failed switch');
assert(tvNew.includes("if(TV_STATE.refreshing||TV_STATE.switching)return;"), 'INTAL TV pauses periodic refresh while a manual switch is active');
assert(tvNew.includes('if(TV_STATE.rotationBusy||TV_STATE.switching)return;'), 'INTAL TV pauses automatic rotation while a manual switch is active');
assert(tvNew.includes('const activated=await activateService(next);') && tvNew.includes("TV_RUNTIME_ROTATION_ACTIVATION_FAILED"), 'INTAL TV routes automatic rotation through the same service activation seam as manual switching');
assert(tvNew.includes("const next=currentService==='MPASPOR_QUOTA'\n    ?SERVICES[0]\n    :(currentService===SERVICES[0]?SERVICES[1]:'MPASPOR_QUOTA');"), 'INTAL TV rotation includes M-Paspor in the three-service cycle');
assert(!tvNew.includes("currentService==='MPASPOR_QUOTA')return"), 'INTAL TV does not permanently exclude M-Paspor from automatic rotation');
assert(tvNew.includes('if(TV_STATE.switching)return currentService===\'MPASPOR_QUOTA\';'), 'INTAL TV serializes M-Paspor switching with the same runtime lock');

// INTAL TV office-detail readability invariants
assert(tvNew.includes('.office-dialog-title{font-size:22px'), 'INTAL TV office detail title is readable on the operational modal');
assert(tvNew.includes('.office-detail-status{font-size:14px'), 'INTAL TV office detail status/content is readable');
assert(tvNew.includes('.office-service-card span{font-size:15px'), 'INTAL TV office detail service labels are readable');
assert(tvNew.includes('.office-service-card b{font-size:28px'), 'INTAL TV office detail service values are prominent');
// Back Office multi-format import invariants
assert(uiCode.includes('value="FILE"'), 'Back Office import exposes Excel/CSV file source');
assert(uiCode.includes('accept=".xlsx,.xls,.csv,.tsv'), 'Back Office import accepts XLSX/XLS/CSV/TSV files');
assert(uiCode.includes('function handleImportFile(file)'), 'Back Office import parses uploaded files before server validation');
assert(uiCode.includes("XLSX.read(buffer,{type:'array',cellDates:true,raw:false})"), 'Back Office Excel import uses a workbook parser');
assert(uiCode.includes('XLSX.utils.sheet_to_csv') && uiCode.includes('XLSX.utils.aoa_to_sheet(rows)'), 'Back Office file import normalizes the selected workbook sheet to the existing TSV validation seam');
assert(uiCode.includes("importSourceMode==='FILE'?importFileText"), 'Back Office file import reuses the canonical preview and commit pipeline');
assert(uiCode.includes('Pilih file sumber terlebih dahulu.'), 'Back Office file import blocks preview until a source file exists');

// Passport YoY September 2026 analytics invariants
const yoyCode=read('PassportYearOverYearService.gs');
assert(yoyCode.includes("contract:'PASSPORT_YOY_ANALYTICS_V1'"), 'Passport YoY analytics contract is explicit');
assert(yoyCode.includes("baseDataset:'PASSPORT_SERVICE_MONTHLY_2025'"), 'Passport YoY uses isolated 2025 canonical dataset');
assert(yoyCode.includes("compareDataset:'PASSPORT_SERVICE_MONTHLY'"), 'Passport YoY uses canonical 2026 dataset');
assert(yoyCode.includes('readOnly:true'), 'Passport YoY analytics is explicitly read-only');
assert(yoyCode.includes('commonPeriods'), 'Passport YoY matches only common periods');
assert(yoyCode.includes('new2026'), 'Passport YoY classifies offices introduced in 2026');
assert(yoyCode.includes('base2025') && yoyCode.includes('compare2026'), 'Passport YoY output separates year totals');
assert(yoyCode.includes('services={'), 'Passport YoY preserves year-specific service definitions');
assert(yoyCode.includes('avgMonthlyBase2025'), 'Passport YoY exposes average monthly baseline');
assert(yoyCode.includes('comparableOfficeGrowthPct'), 'Passport YoY exposes comparable-office growth');
assert(yoyCode.includes('newOfficeContributionPct'), 'Passport YoY exposes new-office contribution');
assert(yoyCode.includes('comparableDeltaContributionPct'), 'Passport YoY exposes comparable-office contribution to total delta');
assert(yoyCode.includes('newOfficeDeltaContributionPct'), 'Passport YoY exposes new-office contribution to total delta');

assert(yoyCode.includes('peakGrowth') && yoyCode.includes('lowestGrowth'), 'Passport YoY exposes peak and lowest monthly growth');

const governance2026=read('PassportGovernanceService.gs');
assert(governance2026.includes('verifyPassportServiceMonthly2026Ytd'), 'Passport 2026 September YTD verification gate exists');
assert(governance2026.includes("latestPeriod!=='2026-09'"), 'Passport 2026 gate requires September 2026 as latest period');
assert(governance2026.includes('periods2026.length!==9'), 'Passport 2026 gate requires nine monthly periods');
assert(governance2026.includes('offices.length!==10'), 'Passport 2026 gate requires ten offices');
assert(governance2026.includes('GARUT'), 'Passport 2026 gate explicitly checks Garut');
const yoyUi=read('index.html');
assert(yoyUi.includes('id="passportYoyInsights"'), 'Passport YoY UI exposes analytical insight cards');
assert(yoyUi.includes('id="passportYoyContribution"'), 'Passport YoY UI exposes contribution analysis');
assert(yoyUi.includes('Tren Bulanan'), 'Passport YoY UI exposes monthly trend visualization');

assert((yoyUi.match(/value="2026-0[1-9]"/g)||[]).length===9, 'Passport YoY period selector exposes January-September 2026');
assert(yoyUi.includes('id="annualAnalyticsSection"'), 'Back Office exposes isolated annual analytics section');
assert(yoyUi.includes('getPassportYearOverYearAnalytics'), 'Annual analytics UI calls canonical YoY adapter');
assert(yoyUi.includes('YTD'), 'Annual analytics UI is explicit about YTD comparison');
assert(yoyUi.includes('Kategori ditampilkan terpisah sampai kesetaraan definisi terbukti'), 'Annual analytics UI prevents invalid cross-year service category comparison');

// Passport 2025 historical dataset invariants
const configCode=read('Config.gs');
assert(configCode.includes("datasetKey:'PASSPORT_SERVICE_MONTHLY_2025'"), 'Passport 2025 historical dataset contract exists');
assert(configCode.includes("columns:['periode','kantor_imigrasi','m_paspor','walk_in','prioritas','percepatan','eazy','inovasi','bap','total_permohonan','penerbitan']"), 'Passport 2025 historical contract preserves source measures and publication output');
assert(configCode.includes("businessKey:['periode','kantor_imigrasi']"), 'Passport 2025 historical contract uses period + office business key');
assert(configCode.includes("derived:['total_permohonan']"), 'Passport 2025 historical contract derives total from source service measures');
const dashboardService=read('DashboardService.gs');
assert(dashboardService.includes("year==='2025'"), 'Passport dashboard selects the historical dataset only when year 2025 is requested');
assert(dashboardService.includes("PASSPORT_SERVICE_MONTHLY_2025"), 'Passport dashboard has an explicit 2025 historical read path');
assert(dashboardService.includes("getServiceMap_('PASSPORT_SERVICE_MONTHLY_2025'"), 'Passport map follows the selected 2025 historical dataset');
assert(dashboardService.includes('const totalValueOf_=r=>'), 'Dashboard total has a fallback calculation from canonical service measures');
assert(dashboardService.includes("requestedMetric==='total'?totalValueOf_(r):Number(r[metricIndex]||0)"), 'Dashboard monthly total uses the derived total calculation');
assert(dashboardService.includes('markers[office].total+=totalValueOf_(r);'), 'GIS total uses the same derived total calculation');
assert(uiCode.includes('id="yearFilter"'), 'Passport dashboard exposes a year selector');
assert(uiCode.includes("tahun:document.getElementById('yearFilter')?.value||''"), 'Dashboard requests carry the selected year');
const governanceCode=read('PassportGovernanceService.gs');
assert(governanceCode.includes("verifyPassportServiceMonthly2025"), 'Passport 2025 forensic verification seam exists');
assert(governanceCode.includes("createPassportServiceMonthly2025Snapshot"), 'Passport 2025 snapshot seam exists');
assert(governanceCode.includes("verifyPassportServiceMonthly2025Snapshot"), 'Passport 2025 snapshot verification seam exists');
assert(governanceCode.includes("repairPassportServiceMonthly2025DerivedTotal"), 'Passport 2025 derived total repair seam exists');
assert(governanceCode.includes('let beforeTotal=0,afterTotal=0'), 'Passport 2025 repair totals are mutable accumulators');
const verificationCode=read('VerificationService.gs');
assert(verificationCode.includes("const totalKey=contract.derived.find"), 'Integrity verification resolves derived total by contract');
assert(uiCode.includes('repairPassport2025Total()'), 'Governance UI exposes audited Passport 2025 total repair');
assert(uiCode.includes('verifyPassport2025()'), 'Governance UI exposes Passport 2025 verification');
assert(uiCode.includes('createPassport2025Snapshot()'), 'Governance UI exposes Passport 2025 snapshot');

const backupRecoveryContract=read('BackupRecoveryService.gs');
assert(backupRecoveryContract.includes("if(key==='RESIDENCE_PERMIT_SERVICE_MONTHLY')return verifyResidencePermitSnapshot(id);"), 'Residence backup recovery keeps its canonical verifier route');
assert(backupRecoveryContract.includes("if(key==='PASSPORT_SERVICE_MONTHLY')return verifyPassportServiceSnapshot(id);"), 'Passport monthly backup recovery keeps its canonical verifier route');
assert(backupRecoveryContract.includes("if(key==='PASSPORT_SERVICE_MONTHLY_2025')return verifyPassportServiceMonthly2025Snapshot(id);"), 'Passport 2025 historical snapshots use an explicit isolated verifier route');
assert(backupRecoveryContract.includes("throw new Error('UNSUPPORTED_BACKUP_DATASET: '+key);"), 'Backup recovery rejects unknown dataset keys without fallback');
assert(uiCode.includes('function importMonthPeriodFromSheetName_'), 'Passport 2025 import infers period from monthly sheet name');
assert(uiCode.includes('function isPassport2025HeaderPair_'), 'Passport 2025 import recognizes the two-row source header');
assert(uiCode.includes('function normalizePassport2025Sheet_'), 'Passport 2025 import normalizes monthly source sheets');
assert(uiCode.includes('importFileWorkbook.SheetNames.filter(name=>importMonthPeriodFromSheetName_(name))'), 'Passport 2025 import discovers all monthly sheets');
assert(uiCode.includes('Gabungkan seluruh sheet bulanan 2025'), 'Passport 2025 import exposes explicit batch mode');
assert(uiCode.includes('PASSPORT_2025_PERIOD_REQUIRED'), 'Passport 2025 import rejects the partial TOTAL REKAP sheet as a monthly source');
assert(uiCode.includes('PASSPORT_2025_SCHEMA_DRIFT'), 'Passport 2025 batch import blocks cross-sheet schema drift');
assert(uiCode.includes('function passport2025RowsToTsv_'), 'Passport 2025 normalization uses an explicit TSV serializer');
assert(uiCode.includes("importFileText=passport2025RowsToTsv_(header,rows)"), 'Passport 2025 batch import serializes all canonical columns including PENERBITAN');
assert(uiCode.includes("importFileText=passport2025RowsToTsv_(normalized.header,normalized.rows)"), 'Passport 2025 single-sheet import uses the same canonical TSV serializer');
assert(uiCode.includes("XLSX.utils.encode_cell({r:i,c})"), 'Passport 2025 import reads source cells directly by worksheet coordinate');
assert(uiCode.includes("cell(11)"), 'Passport 2025 import reads the L-column PENERBITAN cell directly');
// Multi-sheet / header-row file import invariants
assert(uiCode.includes('id="importFileSheet"'), 'Back Office file import exposes workbook sheet selection');
assert(uiCode.includes('function detectImportFileHeaderRow_(ws)'), 'Back Office file import detects header rows beyond row 1');
assert(uiCode.includes('function prepareImportFileSheet()'), 'Back Office file import prepares the selected workbook sheet');
assert(uiCode.includes('importFileWorkbook.SheetNames[importFileSheetIndex]') && uiCode.includes("document.getElementById('fileSourceInfo').innerHTML"), 'Back Office file import source UI reports selected sheet');
// Phase 10.1 — Cross-Service Reporting Contract invariants
const crossService=read('DashboardService.gs');
assert(crossService.includes('function getCrossServiceReporting(filters)'), 'Phase 10.1 cross-service reporting adapter exists');
assert(crossService.includes("requirePermission_('dashboard.read')"), 'Cross-service reporting is back-office RBAC protected');
assert(crossService.includes("contract:'CROSS_SERVICE_REPORTING_V1'"), 'Cross-service reporting contract version is explicit');
assert(crossService.includes("grain:'periode × kantor_imigrasi'"), 'Cross-service reporting grain is explicit');
assert(crossService.includes("measure:'total'"), 'Cross-service reporting exposes only the shared total measure');
assert(crossService.includes('readOnly:true'), 'Cross-service reporting contract is explicitly read-only');
assert(crossService.includes("getResidencePermitDashboard_({periode,kantor_imigrasi:kantor,metric:'total'})"), 'Cross-service adapter reads Residence through private canonical core');
assert(crossService.includes("getServiceDashboard_('PASSPORT_SERVICE_MONTHLY'"), 'Cross-service adapter reads Passport through private canonical core');
assert(!crossService.includes('getCrossServiceReport('), 'Legacy duplicate cross-service function is not present in DashboardService');
assert(!fs.existsSync(path.join(__dirname,'CrossServiceReportingService.gs')), 'Phase 10.1 has exactly one canonical reporting implementation');
assert(!crossService.includes('appendRow('), 'Cross-service adapter has no write path');
assert(!crossService.includes('setValues('), 'Cross-service adapter has no spreadsheet write path');


const backupRecovery=read('BackupRecoveryService.gs');
assert(backupRecovery.includes('function getBackupRecoveryCenterV1()'), 'P0.3 backup recovery center service exists');
assert(backupRecovery.includes("requirePermission_('audit.read')"), 'P0.3 backup recovery center is audit.read protected');
assert(backupRecovery.includes("restoreEnabled:false"), 'P0.3 restore is explicitly disabled');
assert(backupRecovery.includes("RESTORE_DISABLED_P0_3_READ_ONLY"), 'P0.3 restore policy is explicit');
assert(backupRecovery.includes('function verifyBackupRecoverySnapshotV1(datasetKey,snapshotSpreadsheetId)'), 'P0.3 snapshot verification seam exists');
assert(backupRecovery.includes('verifyResidencePermitSnapshot(id)'), 'P0.3 residence verification delegates to canonical backup verifier');
assert(backupRecovery.includes('verifyPassportServiceSnapshot(id)'), 'P0.3 passport verification delegates to canonical backup verifier');
assert(!backupRecovery.includes('createResidencePermitSnapshot('), 'P0.3 service has no residence snapshot creation path');
assert(!backupRecovery.includes('createPassportServiceSnapshot('), 'P0.3 service has no passport snapshot creation path');

const backupRecoveryUi=read('index.html');
assert(backupRecoveryUi.includes('id="backupRecoverySection"'), 'P0.3 backup recovery UI section exists');
assert(backupRecoveryUi.includes('getBackupRecoveryCenterV1'), 'P0.3 UI reads backup recovery center');
assert(backupRecoveryUi.includes('verifyBackupRecoverySnapshotV1'), 'P0.3 UI exposes explicit verification action');
assert(backupRecoveryUi.includes('Restore DISABLED'), 'P0.3 UI states restore is disabled');

const productionEvidence=read('ProductionEvidenceService.gs');
assert(productionEvidence.includes('function getProductionEvidenceCenterV1()'), 'P0.4 production evidence center exists');
assert(productionEvidence.includes("requirePermission_('audit.read')"), 'P0.4 production evidence is audit.read protected');
assert(productionEvidence.includes('APP.DEPLOYMENT_ID'), 'P0.4 evidence binds canonical deployment ID');
assert(productionEvidence.includes('APP.RELEASE_EVIDENCE_VERSION'), 'P0.4 evidence binds release evidence contract');
assert(productionEvidence.includes('getDatasetHealthCenterV1()'), 'P0.4 evidence includes dataset health');
assert(productionEvidence.includes("latestAction('PRODUCTION_SMOKE_TEST')"), 'P0.4 evidence reads latest production smoke audit');
assert(productionEvidence.includes("latestAction('DASHBOARD_REGRESSION_SMOKE')"), 'P0.4 evidence reads latest regression smoke audit');
assert(!productionEvidence.includes('setValues(')&&!productionEvidence.includes('appendRow(')&&!productionEvidence.includes('deleteRow('), 'P0.4 evidence center is read-only');


const pageNavigationUi=read('index.html');
assert(pageNavigationUi.includes('function setBackOfficePage(targetId)'), 'Back office navigation uses explicit page-view controller');
assert(pageNavigationUi.includes('class="page-analytics-hidden"'), 'Analytics wrapper has isolated page-view boundary');
assert(pageNavigationUi.includes("targetId==='mapSection'"), 'Map is an isolated page target');
assert(pageNavigationUi.includes("targetId==='analytics'"), 'Analytics is an isolated page target');
assert(pageNavigationUi.includes("targetId==='dashboard'"), 'Dashboard is an isolated page target');
assert(pageNavigationUi.includes('window.scrollTo({top:0,behavior:\'smooth\'})'), 'Navigation resets viewport to page top');


const crossReportUi=read('index.html');
assert(crossReportUi.includes("callWithTimeout('getCrossServiceReporting'"), 'Cross-service report UI calls canonical reporting seam');
assert(crossReportUi.includes('CROSS_SERVICE_REPORTING_V1'), 'Cross-service report UI renders canonical contract');
assert(!crossReportUi.includes("callWithTimeout('getCrossServiceReport'"), 'Cross-service report UI does not call obsolete reporting seam');



// Period Closing & Controlled Correction v1
const periodClosing=read('PeriodClosingService.gs');
assert(periodClosing.includes('function ensurePeriodClosureSheet_()'), 'Period closing governance sheet seam exists');
assert(periodClosing.includes('function closePeriod(datasetKey,periode,reason)'), 'Period close action exists');
assert(periodClosing.includes("requirePermission_('admin.config')"), 'Period close/reopen is ADMIN configuration protected');
assert(periodClosing.includes('function reopenPeriod(datasetKey,periode,reason)'), 'Controlled correction reopen action exists');
assert(periodClosing.includes("appendAudit_('PERIOD_CLOSE'"), 'Period close writes audit evidence');
assert(periodClosing.includes("appendAudit_('PERIOD_REOPEN'"), 'Controlled correction reopen writes audit evidence');
assert(periodClosing.includes("correction:true"), 'Controlled correction is explicitly marked');
assert(periodClosing.includes("reopenReason:i.reopen_reason===undefined?'':String(r[i.reopen_reason]||'')"), 'Reopen reason is exposed separately from the original closing reason');
assert(periodClosing.includes("sh.getRange(rowIndex,i.reopen_reason+1).setValue(why)"), 'Controlled correction preserves the original closing reason');
assert(periodClosing.includes('PERIOD_EMPTY'), 'Empty periods cannot be closed');
assert(periodClosing.includes('status'), 'Period closure state is explicit');

const importService=read('ImportService.gs');
assert(importService.includes("if(/^[0-9]{4}-(0[1-9]|1[0-2])$/.test(s))return s;"), 'Import period normalization rejects impossible calendar months');
assert(importService.includes('assertPeriodsOpenForImport_(schema.contractKey,check.valid)'), 'Canonical import enforces period closing guard');
assert(periodClosing.includes('PERIOD_CLOSED'), 'Closed-period rejection is explicit in governance seam');

const periodConfig=read('Config.gs');
assert(periodConfig.includes("PERIOD_CLOSURES:'PERIOD_CLOSURES'"), 'Period closure sheet identity is explicit');

const code=read('Code.gs');
assert(code.includes("PERIOD_CLOSURES:['closure_id','dataset_key','periode','status','closed_by','closed_at','reason','reopened_by','reopened_at','reopen_reason']"), 'Period closure schema is initialized');

// Passport YoY forensic closure invariants
const forensicGov=read('PassportGovernanceService.gs');
assert(forensicGov.includes('verifyPassportYearOverYearForensic'), 'Passport YoY forensic closure function exists');
assert(forensicGov.includes('PASSPORT_YOY_FORENSIC_CLOSURE_V1'), 'Passport YoY forensic closure contract is explicit');
assert(forensicGov.includes('monthlyDelta'), 'Passport YoY forensic closure reconciles monthly deltas');
assert(forensicGov.includes('officeDelta'), 'Passport YoY forensic closure reconciles office deltas');
assert(forensicGov.includes('contribution'), 'Passport YoY forensic closure reconciles comparable plus new-office contribution');
const forensicUi=read('index.html');
assert(forensicUi.includes('runPassportYoyForensic'), 'Back Office exposes Passport YoY forensic closure control');


const mobileAppShell=read('tv-mobile.html');
assert(mobileAppShell.includes('id="homeActions"')&&mobileAppShell.includes('data-jump="map"')&&mobileAppShell.includes('data-jump="offices"')&&mobileAppShell.includes('data-jump="services"')&&mobileAppShell.includes('data-jump="points"'),'Mobile home exposes dedicated quick actions for each primary screen');
assert(mobileAppShell.includes('body:not([data-screen="home"]) #homeActions{display:none}'),'Home quick actions are isolated to the home screen');
assert(mobileAppShell.includes('grid-template-columns:repeat(2,minmax(0,1fr))')&&mobileAppShell.includes('@media(max-width:359px){.home-actions{gap:7px}'),'Quick action grid adapts to narrow smartphone widths');
assert(mobileAppShell.includes("if(activeScreen==='map')renderMap(d)"),'Mobile dashboard requests GIS data only when the map screen is active');
assert(mobileAppShell.includes("if(nav==='map'){if(snapshots[active])renderMap(snapshots[active]);")&&mobileAppShell.includes("else mapRenderRequest++;"),'Mobile map data loads on entry and stale map renders are invalidated on navigation');
assert(mobileAppShell.includes("if(request!==mapRenderRequest||activeScreen!=='map')return"),'Mobile GIS async results cannot repaint a screen after the user navigates away');
assert(mobileAppShell.includes('mapPromise=mapPromise.catch(e=>{mapPromise=null;throw e;})'),'Mobile GIS library load failure clears cached rejected promise so retry can work');
assert(mobileAppShell.includes('ketuk Peta untuk mencoba lagi')&&mobileAppShell.includes("$('map').textContent='Peta gagal dimuat."),'Mobile GIS failure provides visible retry guidance without injecting HTML');

const gisTv=read('tv.html');
assert(gisTv.includes('JABAR_BOUNDARY_TOPO'),'INTAL TV embeds lightweight West Java boundary dataset');
assert(gisTv.includes('buildJabarBoundaryGeoJSON'),'INTAL TV converts boundary TopoJSON without adding topojson-client runtime');
assert(gisTv.includes("typeof JABAR_BOUNDARY_TOPO==='string'?JSON.parse(JABAR_BOUNDARY_TOPO):JABAR_BOUNDARY_TOPO"),"GIS boundary parses the embedded TopoJSON string before accessing topology objects");
assert(gisTv.includes("if(g.type==='Polygon')return {type:'Polygon',coordinates:arcs.map(ring=>topoRing(topo,ring))}"),'GIS boundary converts Polygon TopoJSON rings correctly');
assert(gisTv.includes("if(g.type==='MultiPolygon')return {type:'MultiPolygon',coordinates:arcs.map(poly=>poly.map(ring=>topoRing(topo,ring)))}"),'GIS boundary conversion retains MultiPolygon support');
assert(gisTv.includes('id="gisBoundaryStatus"'),'INTAL TV exposes GIS boundary status indicator');
assert(gisTv.includes("color:'#ffffff',weight:1.35,opacity:0.72"),'GIS boundary uses readable white administrative lines');
assert(gisTv.includes("map.createPane('gisBoundaryPane')"),'GIS boundary uses a dedicated Leaflet pane');
assert(gisTv.includes("pane.style.zIndex='450'"),'GIS boundary pane sits above satellite tiles and below markers');
assert(gisTv.includes("L.polygon(rings,{pane:'gisBoundaryPane',renderer:L.svg()"),'GIS boundary renders each administrative polygon deterministically');
assert(gisTv.includes("fillOpacity:0.008"),'GIS boundary default fill remains nearly transparent');
assert(gisTv.includes('requestIdleCallback||function(fn){return setTimeout(fn,0)}'),'GIS boundary initialization is deferred until idle');
assert(gisTv.includes("String(g.id||'')!=='32-88'"),'GIS boundary excludes non-administrative Waduk Cira geometry');
assert(gisTv.includes("'Batas kab/kota · '+layers.length+' wilayah · aktif'"),'GIS boundary reports active rendered region state');
assert(gisTv.includes('layer.bindTooltip(name'), 'GIS boundary exposes district/city name on hover');
assert(gisTv.includes("weight:2.4,opacity:1,fillOpacity:0.045"),'GIS boundary hover state becomes clearly readable');

// Service-point GIS registry: pending coordinates are intentionally excluded from plotted orbit.\n

/* Phase 9 daily-input contract validator: pure tests only; no Apps Script writes. */
const appCode=read('Code.gs');
assert(appCode.includes('function setupApp_()') && !appCode.includes('function setupApp(){'), 'Setup schema/security seeding is private to the Apps Script editor and not callable as a browser RPC');
const bootstrapCode=read('Bootstrap.gs');
assert(bootstrapCode.includes('function bootstrapCurrentUser_()') && !bootstrapCode.includes('function bootstrapCurrentUser(){'), 'Current-user bootstrap helper is private to the Apps Script editor and not callable as a browser RPC');
assert(bootstrapCode.includes("return bootstrapAdmin_(email,'Administrator')"), 'Editor-only bootstrap delegates to the guarded private admin bootstrap helper');
const dailyService=read('DailyInputService.gs');
assert(dailyService.includes('enabled:true') && dailyService.includes("gateKey:'DAILY_INPUT_GATE_9_1'") && dailyService.includes("featureFlagKey:'DAILY_INPUT_ENABLED'"), 'Daily input code-level guard is opened only in this separately reviewed release');
assert(dailyService.includes("c[DAILY_INPUT_GUARD_V1.featureFlagKey]||'false'") && dailyService.includes('DAILY_INPUT_OWNER_OVERRIDE'), 'Daily input uses its feature flag and exact owner-approved exception key');
assert(dailyService.includes("const gateAllows=gateStatus==='PASS'") && dailyService.includes("overrideValue==='APPROVED_WITH_EXCEPTIONS'") && dailyService.includes("blockers.push('GATE_9_1_NOT_PASSED')"), 'Formal Gate 9.1 PASS or the exact owner-approved exception is required');
assert(dailyService.includes("const dailyId=configuredDailyId") && !dailyService.includes('DAILY_INPUT_SPREADSHEET_ID_V1') && dailyService.includes('DAILY_INPUT_MUST_BE_SEPARATE_FROM_CANONICAL'), 'Daily staging requires an explicit Script Property and rejects canonical database reuse');
assert(dailyService.includes("name='DAILY_INPUT_AUDIT'") && dailyService.includes("insertSheet('DAILY_INPUT_LEDGER')"), 'Daily input creates only dedicated ledger and audit tabs');
assert(dailyService.includes('function getDailyInputPolicyV1()'), 'Daily input exposes a policy read endpoint');
assert(dailyService.includes('function getDailyServiceContractV1(serviceFamily)'), 'Daily input fields are server-contract-owned');
assert(dailyService.includes("insertSheet('DAILY_INPUT_LEDGER')") && dailyService.includes('DAILY_INPUT_HEADERS_V1'), 'Daily writes are isolated to a dedicated ledger with a fixed schema');
assert(dailyService.includes('DAILY_SERVICE_CONTRACTS_V1') && !read('Config.gs').includes('DAILY_SERVICE_CONTRACTS_V1'), 'Daily contracts remain isolated from the monthly importer registry');
const dailyContext={};
vm.runInNewContext(dailyService+';this.validateDailyInputPayloadV1=validateDailyInputPayloadV1;',dailyContext);
const passportDailyMeasures={biasa_24:0,biasa_48:'0',elektronik_48:3,e_polikarbonat:2};
const validDailyResult=dailyContext.validateDailyInputPayloadV1({
  submissionId:'123e4567-e89b-42d3-a456-426614174000',
  serviceFamily:'PASSPORT',
  operationalDate:'2026-10-14',
  officeKey:'KANIM-TEST',
  contractVersion:'candidate-v1',
  measures:passportDailyMeasures
});
assert(validDailyResult.ok && validDailyResult.normalized.total===5, 'Daily passport validator accepts explicit zeros and derives the total');
const missingDailyResult=dailyContext.validateDailyInputPayloadV1({
  submissionId:'123e4567-e89b-42d3-a456-426614174000',
  serviceFamily:'PASSPORT',
  operationalDate:'2026-10-14',
  officeKey:'KANIM-TEST',
  contractVersion:'candidate-v1',
  measures:{biasa_24:0,biasa_48:0,elektronik_48:0}
});
assert(!missingDailyResult.ok && missingDailyResult.errors['measures.e_polikarbonat'], 'Daily validator distinguishes a missing value from zero');
const injectedDailyResult=dailyContext.validateDailyInputPayloadV1({
  submissionId:'123e4567-e89b-42d3-a456-426614174000',
  serviceFamily:'PASSPORT',
  operationalDate:'2026-10-14',
  officeKey:'KANIM-TEST',
  contractVersion:'candidate-v1',
  measures:{...passportDailyMeasures,total:999}
});
assert(!injectedDailyResult.ok && injectedDailyResult.errors['measures.total'], 'Daily validator rejects uncontracted or client-supplied total fields');
const injectedTopLevelTotalResult=dailyContext.validateDailyInputPayloadV1({
  submissionId:'123e4567-e89b-42d3-a456-426614174000',
  serviceFamily:'PASSPORT',
  operationalDate:'2026-10-14',
  officeKey:'KANIM-TEST',
  contractVersion:'candidate-v1',
  total:999,
  measures:passportDailyMeasures
});
assert(!injectedTopLevelTotalResult.ok && injectedTopLevelTotalResult.errors.total, 'Daily validator rejects a client-supplied top-level total');
const injectedTopLevelFieldResult=dailyContext.validateDailyInputPayloadV1({
  submissionId:'123e4567-e89b-42d3-a456-426614174000',
  serviceFamily:'PASSPORT',
  operationalDate:'2026-10-14',
  officeKey:'KANIM-TEST',
  contractVersion:'candidate-v1',
  clientOfficeName:'KANIM PALSU',
  measures:passportDailyMeasures
});
assert(!injectedTopLevelFieldResult.ok && injectedTopLevelFieldResult.errors.clientOfficeName, 'Daily validator rejects uncontracted top-level client fields');

const inheritedTopLevelFieldKeys=['constructor','toString','__proto__'];
inheritedTopLevelFieldKeys.forEach(key=>{
  const payload={
    submissionId:'123e4567-e89b-42d3-a456-426614174000',
    serviceFamily:'PASSPORT',
    operationalDate:'2026-10-14',
    officeKey:'KANIM-TEST',
    contractVersion:'candidate-v1',
    measures:passportDailyMeasures
  };
  Object.defineProperty(payload,key,{value:'injected',enumerable:true,configurable:true});
  const result=dailyContext.validateDailyInputPayloadV1(payload);
  assert(!result.ok && Object.prototype.hasOwnProperty.call(result.errors,key),
    'Daily validator rejects inherited-name top-level field: '+key);
});
const inheritedMeasurePayload={
  submissionId:'123e4567-e89b-42d3-a456-426614174000',
  serviceFamily:'PASSPORT',
  operationalDate:'2026-10-14',
  officeKey:'KANIM-TEST',
  contractVersion:'candidate-v1',
  measures:Object.create({biasa_24:0,biasa_48:0,elektronik_48:0,e_polikarbonat:0})
};
const inheritedMeasureResult=dailyContext.validateDailyInputPayloadV1(inheritedMeasurePayload);
assert(!inheritedMeasureResult.ok && inheritedMeasureResult.errors['measures.biasa_24'], 'Daily validator requires own properties for every contracted measure');
const malformedOfficeKeyResult=dailyContext.validateDailyInputPayloadV1({
  submissionId:'123e4567-e89b-42d3-a456-426614174000',
  serviceFamily:'PASSPORT',
  operationalDate:'2026-10-14',
  officeKey:{office_key:'KANIM-TEST'},
  contractVersion:'candidate-v1',
  measures:passportDailyMeasures
});
assert(!malformedOfficeKeyResult.ok && malformedOfficeKeyResult.errors.officeKey, 'Daily validator rejects non-string office keys');
const invalidDailyDate=dailyContext.validateDailyInputPayloadV1({
  submissionId:'123e4567-e89b-42d3-a456-426614174000',
  serviceFamily:'PASSPORT',
  operationalDate:'2026-02-30',
  officeKey:'KANIM-TEST',
  contractVersion:'candidate-v1',
  measures:passportDailyMeasures
});
assert(!invalidDailyDate.ok && invalidDailyDate.errors.operationalDate, 'Daily validator rejects impossible calendar dates');
const yearZeroDailyDate=dailyContext.validateDailyInputPayloadV1({
  submissionId:'123e4567-e89b-42d3-a456-426614174000',
  serviceFamily:'PASSPORT',
  operationalDate:'0000-01-01',
  officeKey:'KANIM-TEST',
  contractVersion:'candidate-v1',
  measures:passportDailyMeasures
});
assert(!yearZeroDailyDate.ok && yearZeroDailyDate.errors.operationalDate,
  'Daily validator rejects year zero as an operational date');

const residenceDailyMeasures={
  bvk:1,voa:2,itk:3,itk_peralihan:4,itas:5,itap:6,itkt:7,
  alih_status_itk_ke_itas:8,alih_status_itas_ke_itap:9,abg:10,epo:11,imk:12,skim:13
};
const validResidenceDailyResult=dailyContext.validateDailyInputPayloadV1({
  submissionId:'123e4567-e89b-42d3-a456-426614174000',
  serviceFamily:'RESIDENCE_PERMIT',
  operationalDate:'2026-10-14',
  officeKey:'KANIM-TEST',
  contractVersion:'candidate-v1',
  measures:residenceDailyMeasures
});
assert(validResidenceDailyResult.ok && validResidenceDailyResult.normalized.total===91, 'Residence Permit daily validator accepts all candidate measures and derives total');
const negativeDailyResult=dailyContext.validateDailyInputPayloadV1({
  submissionId:'123e4567-e89b-42d3-a456-426614174000',
  serviceFamily:'PASSPORT',
  operationalDate:'2026-10-14',
  officeKey:'KANIM-TEST',
  contractVersion:'candidate-v1',
  measures:{...passportDailyMeasures,biasa_24:-1}
});
assert(!negativeDailyResult.ok && negativeDailyResult.errors['measures.biasa_24'], 'Daily validator rejects negative service counts');
const decimalDailyResult=dailyContext.validateDailyInputPayloadV1({
  submissionId:'123e4567-e89b-42d3-a456-426614174000',
  serviceFamily:'PASSPORT',
  operationalDate:'2026-10-14',
  officeKey:'KANIM-TEST',
  contractVersion:'candidate-v1',
  measures:{...passportDailyMeasures,biasa_24:1.5}
});
assert(!decimalDailyResult.ok && decimalDailyResult.errors['measures.biasa_24'], 'Daily validator rejects fractional service counts');


/* Phase 9 policy/read-endpoint guard tests: fail closed unless feature flag AND Gate 9.1 PASS. */
const dailyPolicyPermissions=[];
const dailyPolicyContext={
  SHEETS:{CONFIG:'CONFIG'},
  requirePermission_:(permission)=>{dailyPolicyPermissions.push(permission);return {role:'TEST'};},
  getDb_:()=>({
    getSheetByName:(name)=>name==='CONFIG'?{
      getDataRange:()=>({getValues:()=>[
        ['key','value'],
        ['DAILY_INPUT_ENABLED','true']
      ]})
    }:null
  })
};
vm.runInNewContext(dailyService,dailyPolicyContext);
const dailyPolicy=dailyPolicyContext.getDailyInputPolicyV1();
assert(dailyPolicy.enabled===false,'Daily input remains disabled even when the configuration feature flag is true');
assert(dailyPolicy.timezone==='Asia/Jakarta','Daily input policy declares the approved application timezone');
assert(dailyPolicy.countingBasis==='SERVICE_COMPLETED_OR_DOCUMENT_ISSUED','Daily input policy exposes the owner-approved completed-service/document-issuance counting basis');
assert(dailyPolicy.lateEntryPolicy==='ALLOW_WITH_ORIGINAL_OPERATIONAL_DATE_REASON_AND_AUDIT','Daily input policy exposes the owner-approved audited late-entry rule');
assert(dailyPolicy.serviceFamilies.length===2,'Daily policy advertises only the two candidate service families');
const dailyGatePassContext={
  SHEETS:{CONFIG:'CONFIG'},
  requirePermission_:(permission)=>({role:'TEST',email:'test@example.com',permissions:['daily.approve']}),
  getDb_:()=>({getSheetByName:(name)=>name==='CONFIG'?{getDataRange:()=>({getValues:()=>[
    ['key','value'],['DAILY_INPUT_ENABLED','true'],['DAILY_INPUT_GATE_9_1','PASS']
  ]})}:null})
};
vm.runInNewContext(dailyService,dailyGatePassContext);
assert(dailyGatePassContext.getDailyInputPolicyV1().enabled===false,'Daily input remains blocked when the dedicated spreadsheet is not configured in the runtime test context');
const stagingAliasContext={
  SHEETS:{CONFIG:'CONFIG'},
  requirePermission_:()=>({role:'TEST'}),
  getDb_:()=>({getSheetByName:()=>({getDataRange:()=>({getValues:()=>[['key','value'],['DAILY_INPUT_ENABLED','true'],['DAILY_INPUT_GATE_9_1','PASS']]})})}),
  PropertiesService:{getScriptProperties:()=>({getProperty:(key)=>key==='SPREADSHEET_ID'?'SAME-ID':key==='DAILY_INPUT_SPREADSHEET_ID'?'SAME-ID':''})}
};
vm.runInNewContext(dailyService,stagingAliasContext);
assert(stagingAliasContext.getDailyInputPolicyV1().stagingReady===false,'Daily input refuses a dedicated spreadsheet ID that aliases the canonical spreadsheet');
assert(stagingAliasContext.getDailyInputPolicyV1().enabled===false,'Owner-approved exception cannot bypass isolated staging identity checks');
const blockedWriteContext={
  SHEETS:{CONFIG:'CONFIG'},
  requirePermission_:(permission)=>({role:'TEST',email:'test@example.com',permissions:['daily.draft','daily.read']}),
  getDb_:()=>({getSheetByName:(name)=>name==='CONFIG'?{getDataRange:()=>({getValues:()=>[
    ['key','value'],['DAILY_INPUT_ENABLED','true']
  ]})}:null})
};
vm.runInNewContext(dailyService,blockedWriteContext);
let blockedWrite=false;
try{blockedWriteContext.saveDailyDraft({});}catch(e){blockedWrite=String(e&&e.message||e).includes('DAILY_INPUT_GATE_BLOCKED');}
assert(blockedWrite,'Daily mutation fails closed before touching the ledger when Gate 9.1 is not PASS');
const partialDraft=dailyContext.dailyValidateDraft_({
  submissionId:'123e4567-e89b-42d3-a456-426614174000',serviceFamily:'PASSPORT',
  operationalDate:'2026-10-14',officeKey:'KANIM-TEST',contractVersion:'candidate-v1',
  measures:{biasa_24:0,biasa_48:2}
});
assert(partialDraft.normalized.total===null && Object.keys(partialDraft.normalized.measures).length===2,
  'Draft validation preserves missing measures as missing instead of coercing them to zero');
assert(dailyPolicyPermissions[0]==='daily.read','Daily input policy read endpoint requires daily.read');
const passportPolicy=dailyPolicyContext.getDailyServiceContractV1('PASSPORT');
assert(passportPolicy.enabled===false&&passportPolicy.measures.length===4,'Passport contract read endpoint stays disabled and returns its four candidate fields');
assert(dailyPolicyPermissions.filter(permission=>permission==='daily.read').length>=2,'Daily contract read endpoint and its policy projection require daily.read');
let invalidDailyFamilyRejected=false;
try{dailyPolicyContext.getDailyServiceContractV1('UNKNOWN');}catch(e){invalidDailyFamilyRejected=String(e&&e.message||e)==='DAILY_SERVICE_FAMILY_INVALID';}
assert(invalidDailyFamilyRejected,'Daily contract endpoint rejects unknown service families');
['CONSTRUCTOR','TOSTRING','__PROTO__'].forEach(family=>{
  let rejected=false;
  try{dailyPolicyContext.getDailyServiceContractV1(family);}catch(e){rejected=String(e&&e.message||e)==='DAILY_SERVICE_FAMILY_INVALID';}
  assert(rejected,'Daily contract endpoint rejects inherited service-family name: '+family);
});

/* Phase 9 read endpoint negative authorization tests: deny before touching configuration. */
let dailyDeniedDbReads=0;
const dailyDeniedContext={
  SHEETS:{CONFIG:'CONFIG'},
  requirePermission_:(permission)=>{throw new Error('FORBIDDEN: '+permission);},
  getDb_:()=>{dailyDeniedDbReads++;throw new Error('DB_ACCESS_BEFORE_AUTH');}
};
vm.runInNewContext(dailyService,dailyDeniedContext);
[
  ['getDailyInputPolicyV1',()=>dailyDeniedContext.getDailyInputPolicyV1()],
  ['getDailyServiceContractV1',()=>dailyDeniedContext.getDailyServiceContractV1('PASSPORT')]
].forEach(([endpoint,invoke])=>{
  let denied=false;
  try{invoke();}catch(e){denied=String(e&&e.message||e)==='FORBIDDEN: daily.read';}
  assert(denied,'Daily read endpoint denies unauthorized access: '+endpoint);
});
assert(dailyDeniedDbReads===0,'Daily read endpoints enforce permission before reading configuration or database state');



/* Phase 9 validator boundary matrix: overflow, malformed containers, and contract drift. */
const unsafeMeasureResult=dailyContext.validateDailyInputPayloadV1({
  submissionId:'123e4567-e89b-42d3-a456-426614174000',
  serviceFamily:'PASSPORT',
  operationalDate:'2026-10-14',
  officeKey:'KANIM-TEST',
  contractVersion:'candidate-v1',
  measures:{...passportDailyMeasures,biasa_24:Number.MAX_SAFE_INTEGER+1}
});
assert(!unsafeMeasureResult.ok && unsafeMeasureResult.errors['measures.biasa_24'], 'Daily validator rejects a single measure above the safe-integer boundary');

const overflowTotalResult=dailyContext.validateDailyInputPayloadV1({
  submissionId:'123e4567-e89b-42d3-a456-426614174000',
  serviceFamily:'PASSPORT',
  operationalDate:'2026-10-14',
  officeKey:'KANIM-TEST',
  contractVersion:'candidate-v1',
  measures:{biasa_24:Number.MAX_SAFE_INTEGER,biasa_48:1,elektronik_48:0,e_polikarbonat:0}
});
assert(!overflowTotalResult.ok && overflowTotalResult.errors.measures, 'Daily validator rejects a derived total above the safe-integer boundary');

const malformedMeasuresArrayResult=dailyContext.validateDailyInputPayloadV1({
  submissionId:'123e4567-e89b-42d3-a456-426614174000',
  serviceFamily:'PASSPORT',
  operationalDate:'2026-10-14',
  officeKey:'KANIM-TEST',
  contractVersion:'candidate-v1',
  measures:[0,0,0,0]
});
assert(!malformedMeasuresArrayResult.ok && malformedMeasuresArrayResult.errors['measures.biasa_24'], 'Daily validator rejects array-shaped measures by treating required keys as missing');

const nullMeasuresResult=dailyContext.validateDailyInputPayloadV1({
  submissionId:'123e4567-e89b-42d3-a456-426614174000',
  serviceFamily:'PASSPORT',
  operationalDate:'2026-10-14',
  officeKey:'KANIM-TEST',
  contractVersion:'candidate-v1',
  measures:null
});
assert(!nullMeasuresResult.ok && nullMeasuresResult.errors['measures.biasa_24'], 'Daily validator rejects null measures as incomplete input');

const unknownMeasureResult=dailyContext.validateDailyInputPayloadV1({
  submissionId:'123e4567-e89b-42d3-a456-426614174000',
  serviceFamily:'PASSPORT',
  operationalDate:'2026-10-14',
  officeKey:'KANIM-TEST',
  contractVersion:'candidate-v1',
  measures:{...passportDailyMeasures,not_in_contract:1}
});
assert(!unknownMeasureResult.ok && unknownMeasureResult.errors['measures.not_in_contract'], 'Daily validator rejects unknown nested measure keys');

const malformedUuidResult=dailyContext.validateDailyInputPayloadV1({
  submissionId:'not-a-uuid',
  serviceFamily:'PASSPORT',
  operationalDate:'2026-10-14',
  officeKey:'KANIM-TEST',
  contractVersion:'candidate-v1',
  measures:passportDailyMeasures
});
assert(!malformedUuidResult.ok && malformedUuidResult.errors.submissionId, 'Daily validator rejects malformed idempotency identifiers');

const contractDriftResult=dailyContext.validateDailyInputPayloadV1({
  submissionId:'123e4567-e89b-42d3-a456-426614174000',
  serviceFamily:'PASSPORT',
  operationalDate:'2026-10-14',
  officeKey:'KANIM-TEST',
  contractVersion:'candidate-v0',
  measures:passportDailyMeasures
});
assert(!contractDriftResult.ok && contractDriftResult.errors.contractVersion, 'Daily validator rejects stale contract versions');

const explicitZeroResult=dailyContext.validateDailyInputPayloadV1({
  submissionId:'123e4567-e89b-42d3-a456-426614174000',
  serviceFamily:'PASSPORT',
  operationalDate:'2026-10-14',
  officeKey:'KANIM-TEST',
  contractVersion:'candidate-v1',
  measures:{biasa_24:0,biasa_48:0,elektronik_48:0,e_polikarbonat:0}
});
assert(explicitZeroResult.ok && explicitZeroResult.normalized.total===0, 'Daily validator preserves explicit zero values and derives a zero total');


/* Phase 9 malformed envelope and identity-shape regression cases. */
const invalidFamilyPayloadResult=dailyContext.validateDailyInputPayloadV1({
  submissionId:'123e4567-e89b-42d3-a456-426614174000',
  serviceFamily:'OTHER_SERVICE',
  operationalDate:'2026-10-14',
  officeKey:'KANIM-TEST',
  contractVersion:'candidate-v1',
  measures:passportDailyMeasures
});
assert(!invalidFamilyPayloadResult.ok && invalidFamilyPayloadResult.errors.serviceFamily, 'Pure validator rejects uncontracted service families');
['constructor','toString','__proto__'].forEach(family=>{
  const result=dailyContext.validateDailyInputPayloadV1({
    submissionId:'123e4567-e89b-42d3-a456-426614174000',
    serviceFamily:family,
    operationalDate:'2026-10-14',
    officeKey:'KANIM-TEST',
    contractVersion:'candidate-v1',
    measures:passportDailyMeasures
  });
  assert(!result.ok && result.errors.serviceFamily,
    'Daily validator rejects inherited-name service family: '+family);
});

const malformedDateFormatResult=dailyContext.validateDailyInputPayloadV1({
  submissionId:'123e4567-e89b-42d3-a456-426614174000',
  serviceFamily:'PASSPORT',
  operationalDate:'14-10-2026',
  officeKey:'KANIM-TEST',
  contractVersion:'candidate-v1',
  measures:passportDailyMeasures
});
assert(!malformedDateFormatResult.ok && malformedDateFormatResult.errors.operationalDate, 'Pure validator rejects non-ISO operational date formats');

const blankOfficeKeyResult=dailyContext.validateDailyInputPayloadV1({
  submissionId:'123e4567-e89b-42d3-a456-426614174000',
  serviceFamily:'PASSPORT',
  operationalDate:'2026-10-14',
  officeKey:'   ',
  contractVersion:'candidate-v1',
  measures:passportDailyMeasures
});
assert(!blankOfficeKeyResult.ok && blankOfficeKeyResult.errors.officeKey, 'Pure validator rejects blank office identity keys');

const overlongOfficeKeyResult=dailyContext.validateDailyInputPayloadV1({
  submissionId:'123e4567-e89b-42d3-a456-426614174000',
  serviceFamily:'PASSPORT',
  operationalDate:'2026-10-14',
  officeKey:'K'.repeat(129),
  contractVersion:'candidate-v1',
  measures:passportDailyMeasures
});
assert(!overlongOfficeKeyResult.ok && overlongOfficeKeyResult.errors.officeKey, 'Pure validator rejects office keys exceeding the contract boundary');

const arrayEnvelopeResult=dailyContext.validateDailyInputPayloadV1([
  '123e4567-e89b-42d3-a456-426614174000',
  'PASSPORT',
  '2026-10-14'
]);
assert(!arrayEnvelopeResult.ok && arrayEnvelopeResult.errors.serviceFamily && arrayEnvelopeResult.errors.submissionId, 'Pure validator rejects an array-shaped top-level payload');


/* Phase 9 numeric representation matrix: reject ambiguous and non-count inputs. */
[
  ['scientific-notation-string', '1e3'],
  ['locale-separated-string', '1,000'],
  ['boolean-value', true],
  ['positive-infinity', Infinity],
  ['not-a-number', NaN],
  ['whitespace-string', '   ']
].forEach(([caseName, value]) => {
  const result = dailyContext.validateDailyInputPayloadV1({
    submissionId:'123e4567-e89b-42d3-a456-426614174000',
    serviceFamily:'PASSPORT',
    operationalDate:'2026-10-14',
    officeKey:'KANIM-TEST',
    contractVersion:'candidate-v1',
    measures:{...passportDailyMeasures,biasa_24:value}
  });
  assert(!result.ok && result.errors['measures.biasa_24'],
    'Daily validator rejects ambiguous or non-count numeric representation: '+caseName);
});


/* Phase 9 write boundary: every mutating endpoint must fail closed before storage access. */
const dailyWriteGuards = [
  ['saveDailyDraft', 'daily.draft'],
  ['submitDailyInput', 'daily.submit'],
  ['reviewDailySubmission', 'daily.review'],
  ['correctDailySubmission', 'daily.correct'],
  ['voidDailySubmission', 'daily.void']
];
dailyWriteGuards.forEach(([endpoint, permission]) => {
  const start = dailyService.indexOf('function ' + endpoint + '(');
  const next = dailyService.indexOf('\nfunction ', start + 1);
  const body = start >= 0 ? dailyService.slice(start, next < 0 ? dailyService.length : next) : '';
  const authAt = body.indexOf("requirePermission_('" + permission + "')");
  const gateAt = body.indexOf('assertDailyInputEnabled_();');
  const lockAt = body.indexOf('LockService.getScriptLock()');
  assert(start >= 0 && authAt >= 0 && gateAt > authAt && lockAt > gateAt,
    'Daily write endpoint authorizes, checks the hard gate, then acquires the lock: ' + endpoint);
});
assert(
  dailyService.includes("getSheetByName('DAILY_INPUT_LEDGER')") &&
  dailyService.includes("insertSheet('DAILY_INPUT_LEDGER')") &&
  dailyService.includes('function ensureDailyInputSheet_(){\n  assertDailyInputEnabled_();'),
  'Daily persistence is confined to the named ledger and its creation is gate-protected'
);
assert(
  dailyService.includes('enabled:true') &&
  dailyService.includes("const gateAllows=gateStatus==='PASS'") &&
  dailyService.includes("DAILY_INPUT_GATE_9_1") &&
  dailyService.includes("DAILY_INPUT_ENABLED") &&
  dailyService.includes("DAILY_INPUT_OWNER_OVERRIDE") && dailyService.includes("APPROVED_WITH_EXCEPTIONS"),
  'Daily input code release supports only the explicit owner-approved exception mode'
);

/* Lifecycle retry semantics: clients can safely retry after network timeouts. */
const reviewBody=dailyService.slice(dailyService.indexOf('function reviewDailySubmission('),dailyService.indexOf('function correctDailySubmission('));
const correctionBody=dailyService.slice(dailyService.indexOf('function correctDailySubmission('),dailyService.indexOf('function voidDailySubmission('));
const voidBody=dailyService.slice(dailyService.indexOf('function voidDailySubmission('));
assert(reviewBody.includes('r.status===next&&r.reviewedBy===user.email&&r.decisionReason===why') &&
       reviewBody.includes('idempotent:true'),
  'Daily review retry returns the same outcome for the same reviewer, decision, and reason');
assert(correctionBody.includes("prior.sourceRecordId===String(recordId)") &&
       correctionBody.includes('prior.payloadHash===hash') &&
       correctionBody.includes('prior.correctionReason===why') &&
       correctionBody.includes('idempotent:true'),
  'Daily correction retry returns the original revision only when source, payload, and reason match');
assert(voidBody.includes("latest.status==='VOID'&&latest.sourceRecordId===source.recordId&&latest.decisionReason===why") &&
       voidBody.includes("if(source.status!=='APPROVED')throw new Error('DAILY_VOID_SOURCE_INVALID')"),
  'Daily void retry is idempotent and void cannot bypass review by targeting a merely submitted record');
const correctionEligibility=dailyService.slice(dailyService.indexOf('function correctDailySubmission('),dailyService.indexOf('function voidDailySubmission('));
assert(correctionEligibility.includes("source.status==='REJECTED'") && correctionEligibility.includes("source.createdBy===user.email") &&
       correctionEligibility.includes("['ADMIN','SUPERVISOR'].includes(user.role)"),
  'Operators may correct their own rejected report while approved-report corrections remain privileged');
const draftBody=dailyService.slice(dailyService.indexOf('function saveDailyDraft('),dailyService.indexOf('function submitDailyInput('));
const submitBody=dailyService.slice(dailyService.indexOf('function submitDailyInput('),dailyService.indexOf('function reviewDailySubmission('));
assert(draftBody.includes('DAILY_LOGICAL_DUPLICATE') && draftBody.includes('DAILY_CORRECTION_REQUIRED') &&
       draftBody.includes('DAILY_VOIDED_KEY_REQUIRES_REOPEN'),
  'Draft creation rejects duplicate logical reports and requires explicit correction/reopen for rejected or voided keys');
assert(submitBody.includes('DAILY_CORRECTION_REQUIRED') && submitBody.includes('DAILY_VOIDED_KEY_REQUIRES_REOPEN'),
  'Normal submission cannot bypass correction reasons or the audited reopen policy');
assert(read('index.html').includes("getDailyBootstrap") && read('index.html').includes("get('view')==='daily'") &&
       read('index.html').includes("setBackOfficePage('dailyInputSection')"),
  'Daily input has a dedicated role-scoped route within the single application shell');
assert(read('index.html').includes("x.status==='REJECTED'&&canCorrectRejected"),
  'Rejected submissions expose a permission-scoped correction path instead of becoming a dead end');


assert(
  dailyService.includes("total:r[i.total]===undefined||r[i.total]===null||r[i.total]===''?null:Number(r[i.total])") &&
  dailyService.includes("status==='DRAFT'?'':Number(p.total)") &&
  dailyService.includes("sh.getRange(existing.row,i.total+1).clearContent()"),
  'Incomplete daily drafts retain an empty total instead of being represented as zero'
);
assert(
  read('index.html').includes("x.total===null?'—':Number(x.total).toLocaleString('id-ID')"),
  'Daily review table distinguishes incomplete draft totals from a confirmed zero'
);


/* Phase 9 payload envelope: every required field must be an own property. */
const inheritedEnvelopeCases = [
  ['submissionId', '123e4567-e89b-42d3-a456-426614174000'],
  ['serviceFamily', 'PASSPORT'],
  ['operationalDate', '2026-10-14'],
  ['officeKey', 'KANIM-TEST'],
  ['contractVersion', 'candidate-v1'],
  ['measures', passportDailyMeasures]
];
inheritedEnvelopeCases.forEach(([field, inheritedValue]) => {
  const payload = {
    submissionId:'123e4567-e89b-42d3-a456-426614174000',
    serviceFamily:'PASSPORT',
    operationalDate:'2026-10-14',
    officeKey:'KANIM-TEST',
    contractVersion:'candidate-v1',
    measures:passportDailyMeasures
  };
  delete payload[field];
  const prototype = {};
  Object.defineProperty(prototype, field, {
    value: inheritedValue,
    enumerable: true,
    configurable: true
  });
  Object.setPrototypeOf(payload, prototype);
  const result = dailyContext.validateDailyInputPayloadV1(payload);
  assert(
    !result.ok && Object.prototype.hasOwnProperty.call(result.errors, field),
    'Daily validator rejects inherited required envelope field: '+field
  );
});


/* Phase 9 validator boundary matrix: malformed envelopes and arithmetic overflow. */
const dailyPayload = (overrides={}) => ({
  submissionId:'123e4567-e89b-42d3-a456-426614174000',
  serviceFamily:'PASSPORT',
  operationalDate:'2026-10-14',
  officeKey:'KANIM-TEST',
  contractVersion:'candidate-v1',
  measures:{biasa_24:0,biasa_48:0,elektronik_48:0,e_polikarbonat:0},
  ...overrides
});
const allZeroDaily = dailyContext.validateDailyInputPayloadV1(dailyPayload());
assert(allZeroDaily.ok && allZeroDaily.normalized.total===0,
  'Daily validator accepts explicit all-zero report and derives total zero');
const arrayMeasuresDaily = dailyContext.validateDailyInputPayloadV1(dailyPayload({measures:[0,0,0,0]}));
assert(!arrayMeasuresDaily.ok && arrayMeasuresDaily.errors['measures.biasa_24'],
  'Daily validator rejects array-shaped measures rather than treating indexes as service measures');
const nullMeasuresDaily = dailyContext.validateDailyInputPayloadV1(dailyPayload({measures:null}));
assert(!nullMeasuresDaily.ok && nullMeasuresDaily.errors['measures.biasa_24'],
  'Daily validator rejects null measures as missing required measures');
const invalidUuidDaily = dailyContext.validateDailyInputPayloadV1(dailyPayload({submissionId:'not-a-uuid'}));
assert(!invalidUuidDaily.ok && invalidUuidDaily.errors.submissionId,
  'Daily validator rejects malformed idempotency UUID');
const staleContractDaily = dailyContext.validateDailyInputPayloadV1(dailyPayload({contractVersion:'candidate-v0'}));
assert(!staleContractDaily.ok && staleContractDaily.errors.contractVersion,
  'Daily validator rejects stale contract versions');
const invalidFamilyDaily = dailyContext.validateDailyInputPayloadV1(dailyPayload({serviceFamily:'constructor'}));
assert(!invalidFamilyDaily.ok && invalidFamilyDaily.errors.serviceFamily,
  'Daily validator rejects prototype property names as service families');
const overflowDaily = dailyContext.validateDailyInputPayloadV1(dailyPayload({
  measures:{biasa_24:Number.MAX_SAFE_INTEGER,biasa_48:1,elektronik_48:0,e_polikarbonat:0}
}));
assert(!overflowDaily.ok && overflowDaily.errors.measures,
  'Daily validator rejects a derived total exceeding the safe integer range');
const leapDayDaily = dailyContext.validateDailyInputPayloadV1(dailyPayload({operationalDate:'2024-02-29'}));
assert(leapDayDaily.ok,
  'Daily validator accepts a real leap-day calendar date');

/* Phase 9 approved-policy documentation regression gate. */
const gate91Register = fs.readFileSync(path.join(__dirname,'..','docs','PHASE-9-GATE-9.1-DECISION-REGISTER.md'),'utf8');
const gate91Worksheet = fs.readFileSync(path.join(__dirname,'..','docs','PHASE-9-DAILY-MEASURE-APPROVAL-TEMPLATE.md'),'utf8');
const dailyBlueprint = fs.readFileSync(path.join(__dirname,'..','docs','DAILY-INPUT-BLUEPRINT.md'),'utf8');
const dailyDesign = fs.readFileSync(path.join(__dirname,'..','docs','PHASE-9-DAILY-OPERATIONAL-DATA.md'),'utf8');
const stagingDesign = fs.readFileSync(path.join(__dirname,'..','docs','PHASE-9-ISOLATED-STAGING-LIFECYCLE-DESIGN.md'),'utf8');
const gate91TestMatrix = fs.readFileSync(path.join(__dirname,'..','docs','PHASE-9-GATE-9.1-TEST-MATRIX.md'),'utf8');
const gate91OwnerWorksheet = fs.readFileSync(path.join(__dirname,'..','docs','PHASE-9-GATE-9.1-OWNER-DEFINITION-WORKSHEET.md'),'utf8');
const gate91ForensicReview = fs.readFileSync(path.join(__dirname,'..','docs','PHASE-9-PR-228-FORENSIC-REVIEW.md'),'utf8');
assert(gate91ForensicReview.includes('Gate 9.1: BLOCKED') &&
       gate91ForensicReview.includes('NO MERGE / NO DEPLOY') &&
       gate91ForensicReview.includes('self-review'),
  'PR 228 forensic review preserves the blocked gate, no-release decision, and self-review limitation');
assert(gate91OwnerWorksheet.includes('Status:** OPEN') &&
       gate91OwnerWorksheet.includes('not an approval record') &&
       gate91OwnerWorksheet.includes('Gate 9.1 remains BLOCKED'),
  'Gate 9.1 owner worksheet remains a pending decision aid, not an approval or gate pass');
const requiredOwnerMeasureKeys = [
  'bvk','voa','itk','itk_peralihan','itas','itap','itkt',
  'alih_status_itk_ke_itas','alih_status_itas_ke_itap','abg','epo','imk','skim',
  'biasa_24','biasa_48','elektronik_48','e_polikarbonat'
];
assert(requiredOwnerMeasureKeys.every(key => gate91OwnerWorksheet.includes('| '+key+' |')),
  'Gate 9.1 owner worksheet enumerates all 17 candidate measures');
assert(gate91OwnerWorksheet.includes('authoritative source') &&
       gate91OwnerWorksheet.includes('Required?') &&
       gate91OwnerWorksheet.includes('Zero vs missing/null') &&
       gate91OwnerWorksheet.includes('Sign-off record'),
  'Gate 9.1 owner worksheet requires source-backed event semantics, zero/missing rules, and accountable sign-off');
assert(gate91Register.includes('count services completed or documents issued'),
  'Gate 9.1 register records owner-approved completed-service/document-issuance counting basis');
assert(gate91Register.includes('late entry') && gate91Register.includes('original operational date'),
  'Gate 9.1 register records late-entry permission and original operational date');
assert(gate91Worksheet.includes('Owner-approved common counting basis (2026-10-15)') &&
       gate91Worksheet.includes('late-entry rule (2026-10-15)'),
  'Gate 9.1 worksheet records both explicit owner decisions');
assert(dailyBlueprint.includes('intake/receipt alone is not counted') &&
       dailyBlueprint.includes('late entry is allowed'),
  'Daily input blueprint reflects approved counting and late-entry rules');
assert(dailyDesign.includes('Late entry is allowed') &&
       dailyDesign.includes('late_entry_reason'),
  'Daily operational design specifies late-entry reason and immutable business date');
assert(stagingDesign.includes('late_entry_reason') &&
       stagingDesign.includes('Gate 9.1 passes'),
  'Staging design carries late-entry audit requirements but keeps implementation gated');
assert(gate91TestMatrix.includes('Receipt only') &&
       gate91TestMatrix.includes('Missing reason') &&
       gate91TestMatrix.includes('Audit failure'),
  'Gate 9.1 test matrix covers non-counting receipt, mandatory late-entry reason, and fail-closed audit cases');
assert(gate91TestMatrix.includes('bvk') && gate91TestMatrix.includes('e_polikarbonat') &&
       gate91TestMatrix.includes('17 candidate keys'),
  'Gate 9.1 test matrix covers both ends of the 17-measure inventory');
assert(gate91Register.includes('Gate result remains BLOCKED') &&
       gate91Register.includes('No daily sheet is created') &&
       dailyBlueprint.includes('Gate 9.1 NOT PASSED'),
  'Owner policy decisions do not accidentally open Gate 9.1 or authorize writes');

/* Phase 9 source-report normalization rule: blank/no-number => explicit zero.
 * This is limited to narrative report transcription; API payload validation still rejects missing/null required measures. */
assert(gate91Register.includes('Narrative-report normalization') &&
       gate91Register.includes('blank field or a field with no number') &&
       gate91Register.includes('does not authorize silently coercing missing/null fields'),
  'Gate 9.1 register records blank-to-zero only for source-report normalization and preserves API missing/null controls');
assert(gate91OwnerWorksheet.includes('blank field or field with no number is interpreted as explicit `0`') &&
       gate91OwnerWorksheet.includes('does not authorize the app API to coerce omitted/null measure fields'),
  'Owner worksheet scopes blank-to-zero to narrative transcription, not app API coercion');
assert(dailyBlueprint.includes('a blank/no-number field is normalized to explicit `0`') &&
       dailyBlueprint.includes('omitted/null fields are not silently coerced'),
  'Daily input blueprint separates source-report normalization from API payload validation');
const blankToZeroReport = dailyContext.validateDailyInputPayloadV1(dailyPayload({
  measures:{biasa_24:0,biasa_48:0,elektronik_48:0,e_polikarbonat:0}
}));
assert(blankToZeroReport.ok && blankToZeroReport.normalized.total===0,
  'Normalized narrative report with blank source fields represented as explicit zeros is valid');
const missingMeasureStillRejected = dailyContext.validateDailyInputPayloadV1(dailyPayload({
  measures:{biasa_24:0,biasa_48:0,elektronik_48:0}
}));
assert(!missingMeasureStillRejected.ok && missingMeasureStillRejected.errors['measures.e_polikarbonat'],
  'App payload validator still rejects an omitted measure rather than silently coercing it to zero');

/* Phase 9 narrative daily-report fixtures: source blanks normalize to explicit zero. */
const narrativeReportFixtures = JSON.parse(fs.readFileSync(
  path.join(__dirname,'test-fixtures','daily-report-normalization.json'),'utf8'
));
const narrativeFixtureDocumentation = fs.readFileSync(
  path.join(__dirname,'..','docs','PHASE-9-NARRATIVE-REPORT-NORMALIZATION-FIXTURES.md'),'utf8'
);
const historicalBandungEvidence = fs.readFileSync(
  path.join(__dirname,'..','docs','PHASE-9-SOURCE-EVIDENCE-2026-09-23-BANDUNG.md'),'utf8'
);
assert(narrativeReportFixtures.schemaVersion==='narrative-daily-report-normalization-fixture-v1' &&
       narrativeReportFixtures.fixtures.length===3,
  'Narrative normalization fixture set contains the three supplied reports');
const expectedNarrativeReports = {
  'karawang-2026-10-14': {office:'Kantor Imigrasi Kelas I Non TPI Karawang',count:33,nonZero:7,total:32},
  'bandung-2026-10-12': {office:'Kantor Imigrasi Kelas I TPI Bandung',count:28,nonZero:7,total:31},
  'bandung-2026-10-14': {office:'Kantor Imigrasi Kelas I TPI Bandung',count:28,nonZero:9,total:49}
};
narrativeReportFixtures.fixtures.forEach(report => {
  const expected = expectedNarrativeReports[report.id];
  assert(!!expected, 'Narrative report fixture has a recognized report identity: '+report.id);
  assert(report.office===expected.office && report.measures.length===expected.count &&
         report.sourceIndicatorCount===expected.count,
    'Narrative report preserves office and all source indicators: '+report.id);
  assert(report.measures.every(measure => Number.isSafeInteger(measure.count) && measure.count>=0),
    'Narrative report normalized counts are explicit non-negative integers: '+report.id);
  assert(report.measures.filter(measure => measure.count>0).length===expected.nonZero &&
         report.measures.reduce((sum,measure)=>sum+measure.count,0)===expected.total &&
         report.expectedArithmeticSum===expected.total &&
         report.expectedNonZeroIndicators===expected.nonZero,
    'Narrative report non-zero indicator count and arithmetic sum reconcile: '+report.id);
});
assert(narrativeReportFixtures.fixtures.reduce(
  (sum,report)=>sum+report.measures.reduce((subtotal,measure)=>subtotal+measure.count,0),0
)===112, 'Combined arithmetic sum of the three narrative reports is 112 after blank-to-zero normalization');
assert(narrativeReportFixtures.rule.includes('Do not infer mappings'),
  'Narrative report fixtures do not infer mappings to candidate application measures');
assert(narrativeFixtureDocumentation.includes('not 30') &&
       narrativeFixtureDocumentation.includes('not 111') &&
       narrativeFixtureDocumentation.includes('Gate 9.1 remains BLOCKED'),
  'Narrative fixture documentation records corrected arithmetic and preserves the release gate');
assert(historicalBandungEvidence.includes('Subsequent owner decision — 2026-10-15') &&
       historicalBandungEvidence.includes('blank or no-number service field is represented as explicit integer `0`') &&
       historicalBandungEvidence.includes('does **not** authorize coercing omitted/null fields'),
  'Historical source evidence records the later normalization decision without changing app API semantics');

/* Phase 9 daily contract inventory and controlled lifecycle regression gate. */
const dailyContractSource = read('DailyInputService.gs');
const dailyContracts = vm.runInNewContext('DAILY_SERVICE_CONTRACTS_V1', dailyContext);
assert(!!dailyContracts && Object.keys(dailyContracts).length===2,
  'Daily candidate contract contains exactly two service families');
assert(dailyContracts.RESIDENCE_PERMIT.measures.length===13,
  'Residence Permit candidate contract contains exactly 13 measures');
assert(dailyContracts.PASSPORT.measures.length===4,
  'Passport candidate contract contains exactly 4 measures');
const allDailyMeasureKeys = [
  ...dailyContracts.RESIDENCE_PERMIT.measures,
  ...dailyContracts.PASSPORT.measures
];
assert(allDailyMeasureKeys.length===17 && new Set(allDailyMeasureKeys).size===17,
  'All 17 daily candidate measure keys are unique');
assert(dailyContracts.RESIDENCE_PERMIT.datasetKey==='RESIDENCE_PERMIT_SERVICE_DAILY' &&
       dailyContracts.PASSPORT.datasetKey==='PASSPORT_SERVICE_DAILY',
  'Daily candidate dataset identifiers remain separate from canonical monthly identifiers');
assert(dailyContracts.RESIDENCE_PERMIT.sourceContractKey==='RESIDENCE_PERMIT_SERVICE_MONTHLY' &&
       dailyContracts.PASSPORT.sourceContractKey==='PASSPORT_SERVICE_MONTHLY',
  'Daily candidates explicitly identify their monthly reference contracts without replacing them');
assert(['saveDailyDraft','submitDailyInput','reviewDailySubmission','correctDailySubmission','voidDailySubmission'].every(name=>dailyContractSource.includes('function '+name+'(')),
  'Daily lifecycle includes draft, submit, review, correction, and void endpoints');
assert(dailyContractSource.includes("getSheetByName('DAILY_INPUT_LEDGER')") && !dailyContractSource.includes("getSheetByName('DATA_RESIDENCE_PERMIT_SERVICE_MONTHLY')") && !dailyContractSource.includes("getSheetByName('DATA_PASSPORT_SERVICE_MONTHLY')"),
  'Daily ledger is isolated and never opens canonical monthly sheets for writes');
assert(dailyContractSource.includes('DAILY_INPUT_GATE_9_1') && dailyContractSource.includes('DAILY_INPUT_ENABLED'),
  'Daily lifecycle cannot activate without both gate and feature configuration');


/* Phase 9 lifecycle behavior tests with an in-memory Apps Script spreadsheet shim.
 * The separately reviewed release opens the code guard; runtime writes still require
 * explicit Gate 9.1 PASS or the exact owner-approved exception plus isolated staging. */
{
  const nodeCrypto=require('crypto');
  class DailyFakeRange{
    constructor(sheet,row,col,numRows=1,numCols=1){this.sheet=sheet;this.row=row;this.col=col;this.numRows=numRows;this.numCols=numCols;}
    getValues(){const out=[];for(let r=0;r<this.numRows;r++){const row=[];for(let c=0;c<this.numCols;c++)row.push((this.sheet.rows[this.row-1+r]||[])[this.col-1+c]??'');out.push(row);}return out;}
    setValues(values){for(let r=0;r<values.length;r++){while(this.sheet.rows.length<this.row+r)this.sheet.rows.push([]);for(let c=0;c<values[r].length;c++)this.sheet.rows[this.row-1+r][this.col-1+c]=values[r][c];}return this;}
    setValue(value){return this.setValues([[value]]);}
    clearContent(){return this.setValue('');}
  }
  class DailyFakeSheet{
    constructor(name,rows=[]){this.name=name;this.rows=rows.map(r=>r.slice());}
    getDataRange(){return new DailyFakeRange(this,1,1,Math.max(1,this.getLastRow()),Math.max(1,this.getLastColumn()));}
    getRange(row,col,numRows=1,numCols=1){return new DailyFakeRange(this,row,col,numRows,numCols);}
    getLastRow(){return this.rows.length;}
    getLastColumn(){return this.rows.reduce((n,r)=>Math.max(n,r.length),0);}
    setFrozenRows(n){this.frozenRows=n;} getFrozenRows(){return this.frozenRows||0;}
    appendRow(row){this.rows.push(row.slice());return this;}
    deleteRow(row){this.rows.splice(row-1,1);return this;}
  }
  class DailyFakeSpreadsheet{
    constructor(id='PRODUCTION-ID'){this.id=id;this.sheets={};}
    getId(){return this.id;}
    getSheetByName(name){return this.sheets[name]||null;}
    insertSheet(name){if(this.sheets[name])throw new Error('SHEET_EXISTS');this.sheets[name]=new DailyFakeSheet(name);return this.sheets[name];}
    add(name,rows){this.sheets[name]=new DailyFakeSheet(name,rows);return this.sheets[name];}
  }
  const fakeDb=new DailyFakeSpreadsheet('PRODUCTION-ID');
  fakeDb.add('CONFIG',[['key','value','updated_at'],['DAILY_INPUT_ENABLED','true',''],['DAILY_INPUT_GATE_9_1','PASS','']]);
  fakeDb.add('OFFICE_REFERENCE',[['office_key','kantor_imigrasi','status'],['K-1','KANIM TEST','VERIFIED']]);
  fakeDb.add('AUDIT_LOG',[['event_id','timestamp','actor','action','dataset_key','batch_id','affected_rows','status','details']]);
  const dailyStagingDb=new DailyFakeSpreadsheet('STAGING-ID');
  const dailyLedgerHeaders=['record_id','submission_id','service_family','operational_date','office_key','office_name','contract_version','revision','status','measures_json','total','source_record_id','source_submission_id','created_by','created_at','updated_by','updated_at','submitted_by','submitted_at','reviewed_by','reviewed_at','decision_reason','correction_reason','payload_hash','late_entry_reason'];
  dailyStagingDb.add('DAILY_INPUT_LEDGER',[dailyLedgerHeaders]).setFrozenRows(1);
  const dailyStagingAudit=dailyStagingDb.add('DAILY_INPUT_AUDIT',[['event_id','timestamp','actor','action','dataset_key','correlation_id','affected_rows','status','details']]);
  dailyStagingAudit.setFrozenRows(1);
  const dailySourceHeaders=['source_id','record_id','submission_id','source_type','parser_version','raw_text','parsed_json','source_sha256','created_by','created_at'];
  dailyStagingDb.add('DAILY_INPUT_SOURCE',[dailySourceHeaders]).setFrozenRows(1);
  let dailyTestUser={email:'operator@example.com',role:'OPERATOR',permissions:['daily.read','daily.draft','daily.submit','daily.correct']};
  let dailyTestAuditFails=false,dailyTestUuid=0;
  const originalDailyStagingAuditAppend=dailyStagingAudit.appendRow.bind(dailyStagingAudit);
  dailyStagingAudit.appendRow=function(row){if(dailyTestAuditFails)throw new Error('SIMULATED_AUDIT_FAILURE');return originalDailyStagingAuditAppend(row);};
  const lifecycleContext={
    APP:{TZ:'Asia/Jakarta'},
    SHEETS:{CONFIG:'CONFIG'},
    PropertiesService:{getScriptProperties:()=>({getProperty:(key)=>key==='SPREADSHEET_ID'?'PRODUCTION-ID':key==='DAILY_INPUT_SPREADSHEET_ID'?'STAGING-ID':''})},
    SpreadsheetApp:{openById:(id)=>id==='STAGING-ID'?dailyStagingDb:fakeDb},
    identityGatewayOpenBusinessSpreadsheetByIdV1_:(id)=>id==='STAGING-ID'?dailyStagingDb:fakeDb,
    getDb_:()=>fakeDb,
    requirePermission_:(permission)=>{if(!dailyTestUser.permissions.includes(permission))throw new Error('FORBIDDEN: '+permission);return dailyTestUser;},
    nowIso_:()=> '2026-10-16T03:00:00.000Z',
    LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})},
    Utilities:{
      DigestAlgorithm:{SHA_256:'SHA_256'},Charset:{UTF_8:'UTF_8'},
      computeDigest:(algo,value)=>Array.from(nodeCrypto.createHash('sha256').update(String(value)).digest()),
      getUuid:()=>{dailyTestUuid++;return 'aaaaaaaa-aaaa-4aaa-8aaa-'+String(dailyTestUuid).padStart(12,'0');},
      formatDate:()=> '2026-10-16'
    }
  };
  const lifecycleSource=dailyService.replace('enabled:false,timezone:','enabled:true,timezone:');
  vm.runInNewContext(lifecycleSource,lifecycleContext);
  assert(lifecycleContext.getDailyInputPolicyV1().enabled===true && lifecycleContext.getDailyInputPolicyV1().stagingReady===true,'Lifecycle test enables writes only with a distinct configured staging spreadsheet: '+JSON.stringify(lifecycleContext.getDailyInputPolicyV1()));
  const passportMeasures={biasa_24:2,biasa_48:1,elektronik_48:0,e_polikarbonat:0};
  const payload=(id,date='2026-10-16',measures=passportMeasures,lateEntryReason='')=>({
    submissionId:id,serviceFamily:'PASSPORT',operationalDate:date,officeKey:'K-1',
    contractVersion:'candidate-v1',measures,lateEntryReason
  });
  const mustThrow=(fn,code)=>{let ok=false;try{fn();}catch(e){ok=String(e&&e.message||e).includes(code);}assert(ok,'Daily lifecycle throws expected guard: '+code);};
  const ledger=()=>dailyStagingDb.getSheetByName('DAILY_INPUT_LEDGER');
  const partialId='11111111-1111-4111-8111-111111111111';
  const partial=lifecycleContext.saveDailyDraft(payload(partialId,'2026-10-16',{biasa_24:2}));
  assert(!fakeDb.getSheetByName('DAILY_INPUT_LEDGER')&&!fakeDb.getSheetByName('DAILY_INPUT_AUDIT'),'Daily ledger and audit are never created in the canonical spreadsheet');
  assert(dailyStagingDb.getSheetByName('DAILY_INPUT_AUDIT').getLastRow()===2,'Daily audit event is written to isolated staging storage');
  assert(partial.status==='DRAFT'&&ledger().rows[1][10]==='','Incomplete draft stores a blank total, not zero');
  assert(JSON.parse(ledger().rows[1][9]).biasa_24===2&&Object.keys(JSON.parse(ledger().rows[1][9])).length===1,'Draft preserves only explicitly supplied measures');
  assert(lifecycleContext.saveDailyDraft(payload(partialId,'2026-10-16',{biasa_24:2})).idempotent===true,'Identical draft retry returns the same record');
  mustThrow(()=>lifecycleContext.saveDailyDraft(payload('22222222-2222-4222-8222-222222222222')),'DAILY_LOGICAL_DUPLICATE');
  dailyTestAuditFails=true;
  const beforeAuditFailure=ledger().getLastRow();
  mustThrow(()=>lifecycleContext.saveDailyDraft(payload('33333333-3333-4333-8333-333333333333','2026-10-15',passportMeasures,'uji audit rollback')),'DAILY_AUDIT_WRITE_FAILED');
  assert(ledger().getLastRow()===beforeAuditFailure,'Audit failure rolls back the appended draft');
  dailyTestAuditFails=false;
  lifecycleContext.saveDailyDraft(payload(partialId,'2026-10-16',passportMeasures));
  const submitted=lifecycleContext.submitDailyInput(payload(partialId));
  assert(submitted.status==='SUBMITTED'&&submitted.total===3,'Submit derives total on server and transitions draft to submitted');
  dailyTestUser={email:'supervisor@example.com',role:'SUPERVISOR',permissions:['daily.read','daily.draft','daily.submit','daily.review','daily.approve','daily.correct','daily.void']};
  const selfSubmitted=lifecycleContext.submitDailyInput(payload('99999999-9999-4999-8999-999999999999','2026-10-14',passportMeasures,'uji pemisahan tugas'));
  mustThrow(()=>lifecycleContext.reviewDailySubmission(selfSubmitted.recordId,'APPROVE',''),'DAILY_SEPARATION_OF_DUTIES');
  const approved=lifecycleContext.reviewDailySubmission(submitted.recordId,'APPROVE','');
  assert(approved.status==='APPROVED','Different reviewer can approve a submitted report');
  assert(lifecycleContext.reviewDailySubmission(submitted.recordId,'APPROVE','').idempotent===true,'Approval retry returns the original decision');
  const correctionId='44444444-4444-4444-8444-444444444444';
  const correctedMeasures={biasa_24:3,biasa_48:1,elektronik_48:0,e_polikarbonat:0};
  const correction=lifecycleContext.correctDailySubmission(approved.recordId,payload(correctionId,'2026-10-16',correctedMeasures),'Koreksi angka sumber');
  assert(correction.revision===2&&correction.status==='SUBMITTED','Approved report correction creates a linked new revision');
  assert(lifecycleContext.correctDailySubmission(approved.recordId,payload(correctionId,'2026-10-16',correctedMeasures),'Koreksi angka sumber').idempotent===true,'Correction retry returns the same revision');
  dailyTestUser={email:'admin@example.com',role:'ADMIN',permissions:['daily.read','daily.draft','daily.submit','daily.review','daily.approve','daily.correct','daily.void']};
  lifecycleContext.reviewDailySubmission(correction.recordId,'APPROVE','');
  const voided=lifecycleContext.voidDailySubmission(correction.recordId,'Laporan duplikat setelah verifikasi');
  assert(voided.status==='VOID'&&voided.revision===3,'Void creates an audited terminal revision instead of deleting evidence');
  assert(lifecycleContext.voidDailySubmission(correction.recordId,'Laporan duplikat setelah verifikasi').idempotent===true,'Void retry returns the existing void revision');
  mustThrow(()=>lifecycleContext.submitDailyInput(payload('55555555-5555-4555-8555-555555555555')),'DAILY_VOIDED_KEY_REQUIRES_REOPEN');
  mustThrow(()=>lifecycleContext.saveDailyDraft(payload('66666666-6666-4666-8666-666666666666')),'DAILY_VOIDED_KEY_REQUIRES_REOPEN');
  dailyTestUser={email:'operator@example.com',role:'OPERATOR',permissions:['daily.read','daily.draft','daily.submit','daily.correct']};
  const rejectedPayload=payload('77777777-7777-4777-8777-777777777777','2026-10-15',passportMeasures,'uji laporan terlambat');
  const rejectedSubmission=lifecycleContext.submitDailyInput(rejectedPayload);
  dailyTestUser={email:'supervisor@example.com',role:'SUPERVISOR',permissions:['daily.read','daily.draft','daily.submit','daily.review','daily.approve','daily.correct','daily.void']};
  lifecycleContext.reviewDailySubmission(rejectedSubmission.recordId,'REJECT','Jumlah tidak sesuai sumber');
  dailyTestUser={email:'operator@example.com',role:'OPERATOR',permissions:['daily.read','daily.draft','daily.submit','daily.correct']};
  const rejectedCorrection=lifecycleContext.correctDailySubmission(rejectedSubmission.recordId,payload('88888888-8888-4888-8888-888888888888','2026-10-15',{biasa_24:1,biasa_48:1,elektronik_48:0,e_polikarbonat:0},'uji laporan terlambat'),'Perbaikan sesuai bukti');
  assert(rejectedCorrection.revision===2&&rejectedCorrection.status==='SUBMITTED','Operator can correct own rejected report with a reason and linked revision');
}


/* Phase 9 staging readiness integrity regressions. */
const dailyReadinessSource = read('DailyInputService.gs');
assert(dailyReadinessSource.includes('DAILY_SPREADSHEET_IDENTITY_MISMATCH'), 'Daily staging checks opened spreadsheet identity');
assert(dailyReadinessSource.includes('DAILY_LEDGER_SCHEMA_MISMATCH') && dailyReadinessSource.includes('DAILY_AUDIT_SCHEMA_MISMATCH'), 'Daily staging verifies ledger and audit schema');
assert(dailyReadinessSource.includes('DAILY_AND_CANONICAL_IDS_MATCH'), 'Daily staging refuses canonical spreadsheet identity');

/* Phase 9 acceleration pack: keep the 17-measure decision and staging evidence requirements reviewable. */
const gate91AccelerationPack = fs.readFileSync(
  path.join(__dirname,'..','docs','PHASE-9-GATE-9.1-ACCELERATION-EVIDENCE-PACK.md'),'utf8'
);
const accelerationMeasureKeys = [
  'bvk','voa','itk','itk_peralihan','itas','itap','itkt',
  'alih_status_itk_ke_itas','alih_status_itas_ke_itap','abg','epo','imk','skim',
  'biasa_24','biasa_48','elektronik_48','e_polikarbonat'
];
assert(accelerationMeasureKeys.every(key => gate91AccelerationPack.includes('| `'+key+'` |')),
  'Acceleration evidence pack enumerates each of the 17 measure keys');
assert(gate91AccelerationPack.includes('NOT AN APPROVAL') &&
       gate91AccelerationPack.includes('Current status remains BLOCKED') &&
       gate91AccelerationPack.includes('No daily-to-monthly backfill'),
  'Acceleration pack cannot be mistaken for owner approval or permission to mutate canonical monthly data');
assert(gate91AccelerationPack.includes('Same-key concurrency') &&
       gate91AccelerationPack.includes('Audit write failure') &&
       gate91AccelerationPack.includes('Canonical isolation') &&
       gate91AccelerationPack.includes('Independent review'),
  'Acceleration pack preserves staging concurrency, audit recovery, canonical isolation, and independent release gates');

/* Phase 9 audit-remediation regressions. */
assert(read('Auth.gs').includes('PERMISSIONS') &&
       read('Auth.gs').includes('INTAL_DAILY_PERMISSIONS_MIGRATED_V1') &&
       !read('Auth.gs').includes('assigned.concat(dailyDefaults)'),
  'Daily permissions migrate once, then PERMISSIONS remains authoritative for revocation');
const seedSecuritySource=read('Code.gs');
const seedSecurityStart=seedSecuritySource.indexOf('function seedSecurity_(){');
const seedSecurityEnd=seedSecuritySource.indexOf('function seedDictionary_',seedSecurityStart);
const seedSecurityBody=seedSecuritySource.slice(seedSecurityStart,seedSecurityEnd);
assert(seedSecurityStart>=0&&seedSecurityEnd>seedSecurityStart,'Security seed function is present and bounded');
assert(!seedSecurityBody.includes('DEFAULT_ROLES')&&!seedSecurityBody.includes('getSheetByName(SHEETS.PERMISSIONS)')&&!seedSecurityBody.includes('missingPermissions'),
  'Re-running setup security seed cannot restore manually revoked permissions; one-time migration owns legacy permission seeding');
assert(read('DailyInputService.gs').includes("destinationLatest.recordId!==existing.recordId"),
  'Updating a draft cannot move it onto an occupied logical key');
assert(read('DailyInputService.gs').includes("i.late_entry_reason+1).setValue(p.lateEntryReason||'')"),
  'Submitting a draft persists the exact late-entry reason represented by its payload hash');
assert(read('DailyInputService.gs').includes('function reopenDailySubmission(recordId,reason)') &&
       read('DailyInputService.gs').includes('DAILY_REOPEN_REASON_REQUIRED'),
  'VOID report has an explicit reasoned and audited reopening path');

/* Deny-by-default RPC inventory drift gate. */
const rpcManifest=require('./RpcManifest.js');
const callableDeclarations=new Set();
for(const sourceFile of fs.readdirSync(__dirname).filter(name=>name.endsWith('.gs')||name==='DailyNarrativeReportParser.js')){
  const source=read(sourceFile);
  const declaration=/^function\s+([A-Za-z$][\w$]*)\s*\(/gm;
  let match;
  while((match=declaration.exec(source))!==null){
    const name=match[1];
    if(!name.endsWith('_'))callableDeclarations.add(name);
  }
}
const manifestNames=new Set(Object.keys(rpcManifest.RPC_MANIFEST_V1));
const unclassified=[...callableDeclarations].filter(name=>!manifestNames.has(name));
const stale=[...manifestNames].filter(name=>!callableDeclarations.has(name));
assert(unclassified.length===0,'RPC manifest blocks unclassified callable declarations: '+unclassified.join(', '));
assert(stale.length===0,'RPC manifest contains stale declarations: '+stale.join(', '));
assert(rpcManifest.getRpcManifestEntryV1('notARealRpc')===null,'Unknown RPC names fail closed in manifest lookup');
Object.entries(rpcManifest.RPC_MANIFEST_V1).forEach(([name,entry])=>{
  assert(['protected','public_read_only','self_scope','web_entrypoint','stateless_validation','uat_protected','public_onboarding','gateway_dispatch'].includes(entry.access),'RPC manifest access class is explicit: '+name);
  if(entry.access==='protected')assert(!!entry.permission,'Protected RPC has a required permission: '+name);
  else if(entry.access==='uat_protected')assert(entry.permission==='workspace.uat.probe','UAT-protected RPC has the dedicated UAT permission: '+name);
  else assert(entry.permission===null,'Non-protected RPC has no fabricated permission: '+name);
});

/* Manifest authorization metadata must agree with the endpoint's own server guard. */
function rpcDeclarationSegment_(source,name){
  const escaped=name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  const start=source.search(new RegExp('^function\\s+'+escaped+'\\s*\\(','m'));
  if(start<0)return '';
  const next=source.slice(start+1).search(/^function\s+[A-Za-z$][\w$]*\s*\(/m);
  return source.slice(start,next<0?source.length:start+1+next);
}
const rpcSources=new Map();
for(const sourceFile of fs.readdirSync(__dirname).filter(name=>name.endsWith('.gs')||name==='DailyNarrativeReportParser.js')){
  rpcSources.set(sourceFile,read(sourceFile));
}
for(const [name,entry] of Object.entries(rpcManifest.RPC_MANIFEST_V1)){
  const source=[...rpcSources.values()].find(text=>new RegExp('^function\\s+'+name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'\\s*\\(','m').test(text));
  assert(!!source,'RPC manifest declaration has source: '+name);
  const segment=rpcDeclarationSegment_(source,name);
  if(entry.access==='protected'){
    const guard=entry.permission==='backoffice.access'
      ? /requireBackOfficeAccess_\s*\(\s*\)/
      : new RegExp("requirePermission_\\s*\\(\\s*['\\\"]"+entry.permission.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+"['\\\"]\\s*\\)");
    const directGuard=guard.test(segment);
    const delegatedGuard=!directGuard&&[...segment.matchAll(/\b([A-Za-z$][\w$]*)\s*\(/g)].some(call=>{
      const helperName=call[1];
      if(helperName===name)return false;
      const helperSource=[...rpcSources.values()].find(text=>new RegExp('^function\\s+'+helperName+'\\s*\\(','m').test(text));
      return !!helperSource&&guard.test(rpcDeclarationSegment_(helperSource,helperName));
    });
    assert(directGuard||delegatedGuard,'RPC guard matches manifest permission '+entry.permission+' directly or through a guarded function: '+name);
  }else if(entry.access==='public_read_only'){
    assert(!/requirePermission_\s*\(/.test(segment),'Public read-only RPC has no permission guard: '+name);
  }else if(entry.access==='self_scope'){
    assert(/getCurrentUser_\s*\(/.test(segment),'Self-scope RPC resolves current user: '+name);
  }else if(entry.access==='uat_protected'){
    assert(/resolveWorkspaceIdentityUatPrincipalV1_\s*\(/.test(segment),'UAT RPC resolves its own Workspace principal: '+name);
    const uatSource=read('WorkspaceIdentityUat.gs');
    const identitySource=read('IdentityGatewayCore.gs');
    assert(/identityGatewayStorageContextV1_\s*\(/.test(uatSource)&&
      /UAT_SPREADSHEET_PROPERTY:\s*'INTAL_UAT_SPREADSHEET_ID'/.test(identitySource)&&
      /INTAL_WORKSPACE_UAT_ALLOWED_DOMAINS/.test(uatSource),
      'UAT RPC uses the trusted identity storage context and dedicated domain policy: '+name);
    assert(!/INTAL_WORKSPACE_UAT_SPREADSHEET_ID/.test(uatSource),
      'UAT RPC does not maintain a divergent spreadsheet selector: '+name);
    const uatExecutable=uatSource.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g,'');
    assert(!/\b(?:getDb_|getCurrentUser_|requirePermission_|commitImport|setupApp_)\s*\(/.test(uatExecutable),'UAT RPC does not depend on canonical auth or storage: '+name);
  }
}


/* Public manual running text is fail-closed until explicit approval exists. */
const publicRunningTextSource=read('PublicTvService.gs');
const publicRunningTextEndpoint=new Function(
  'getActiveRunningTexts_',
  publicRunningTextSource+'\nreturn getPublicTvRunningTexts;'
)(()=>['NAMA PEMOHON','NO PASPOR X1234567','konten administrasi internal']);
assert(JSON.stringify(publicRunningTextEndpoint())==='[]',
  'Public TV does not expose administrator-authored running text without explicit public approval');
assert(publicRunningTextSource.includes('no explicit public-approval field or review') &&
       publicRunningTextSource.includes('getPublicTvAnalyticalRunningTexts()'),
  'Public running text fail-closed policy preserves aggregate analytical narratives');

/* Public INTAL TV projection must be aggregate-only, even if private cores return extra fields. */
const publicTvSource=read('PublicTvService.gs');
const publicTvSanitizers=new Function(publicTvSource+'\nreturn {sanitizePublicTvDashboard_,sanitizePublicTvMap_};')();
const publicTvUnsafeDashboard={
  datasetKey:'PASSPORT_SERVICE_MONTHLY',rowCount:1,metric:'total',grandTotal:9,
  applicantName:'PRIVATE NAME',passportNumber:'X1234567',applicationNumber:'APP-001',
  rows:[{nama:'PRIVATE NAME',no_paspor:'X1234567'}],
  monthly:[{periode:'2026-01',total:9,rows:1,nama:'PRIVATE NAME'}],
  offices:[{kantor_imigrasi:'KANIM UJI',total:9,rows:1,no_paspor:'X1234567'}],
  services:[{key:'biasa_24',total:9,nama:'PRIVATE NAME'}],
  filters:{periode:'2026-01',kantor_imigrasi:'KANIM UJI',metric:'total',availablePeriods:['2026-01'],availableOffices:['KANIM UJI'],rawRows:[{nama:'PRIVATE NAME'}]},
  users:[{email:'private@example.gov.id'}]
};
const publicTvSafeDashboard=publicTvSanitizers.sanitizePublicTvDashboard_(publicTvUnsafeDashboard);
const publicTvSafeDashboardJson=JSON.stringify(publicTvSafeDashboard);
assert(!['PRIVATE NAME','X1234567','APP-001','private@example.gov.id','rawRows','applicantName'].some(x=>publicTvSafeDashboardJson.includes(x)),'Public TV dashboard projection strips PII and unapproved fields');
assert(publicTvSafeDashboard.monthly[0].total===9&&publicTvSafeDashboard.offices[0].kantor_imigrasi==='KANIM UJI','Public TV dashboard retains approved aggregate fields');
const publicTvSafeMap=publicTvSanitizers.sanitizePublicTvMap_({
  datasetKey:'PASSPORT_SERVICE_MONTHLY',rowCount:1,metric:'total',
  filters:{periode:'2026-01',kantor_imigrasi:'KANIM UJI',metric:'total',rawRows:[{nama:'PRIVATE NAME'}]},
  markers:[{kantor_imigrasi:'KANIM UJI',latitude:-6.9,longitude:107.6,total:9,metricValue:9,rows:1,nama:'PRIVATE NAME',no_paspor:'X1234567'}],
  rawRows:[{nama:'PRIVATE NAME'}]
});
const publicTvSafeMapJson=JSON.stringify(publicTvSafeMap);
assert(!['PRIVATE NAME','X1234567','rawRows'].some(x=>publicTvSafeMapJson.includes(x)),'Public TV map projection strips PII and raw rows');
assert(publicTvSafeMap.markers[0].total===9&&publicTvSafeMap.markers[0].latitude===-6.9,'Public TV map retains approved aggregate and coordinate fields');

/* Kanwil service entry route and review-only boundary. */
const kanwilRouteSource=read('Code.gs');
const kanwilDoGetStart=kanwilRouteSource.indexOf('function doGet(e){');
const kanwilDoGetEnd=kanwilRouteSource.indexOf('function setupApp_()',kanwilDoGetStart);
const kanwilDoGet=kanwilRouteSource.slice(kanwilDoGetStart,kanwilDoGetEnd);
assert(kanwilDoGet.includes("resolvedView==='kanwil'?'KanwilEntry'")&&!kanwilDoGet.includes('requireBackOfficeAccess_()'),'Kanwil entry shell renders before personal-Gmail authentication');
const kanwilShellGuardPersistence=read('KanwilPersistenceService.gs');
const kanwilSaveStart=kanwilShellGuardPersistence.indexOf('function saveKanwilApplication(payload){');
const kanwilSaveEnd=kanwilShellGuardPersistence.indexOf('function ',kanwilSaveStart+12);
const kanwilListStart=kanwilShellGuardPersistence.indexOf('function listKanwilApplications(filters){');
const kanwilListEnd=kanwilShellGuardPersistence.indexOf('function ',kanwilListStart+12);
assert(kanwilSaveStart>=0&&kanwilShellGuardPersistence.slice(kanwilSaveStart,kanwilSaveEnd).includes('requireBackOfficeAccess_()')&&kanwilListStart>=0&&kanwilShellGuardPersistence.slice(kanwilListStart,kanwilListEnd).includes('requireBackOfficeAccess_()'),'Kanwil data RPCs remain protected by server-side back-office authorization');
const kanwilRouteStart=kanwilRouteSource.indexOf('function doGet(e){');
const kanwilRouteEnd=kanwilRouteSource.indexOf('function setupApp_()',kanwilRouteStart);
const kanwilDoGetSource=kanwilRouteSource.slice(kanwilRouteStart,kanwilRouteEnd);
assert(kanwilDoGetSource.includes("resolvedView==='kanwil'?'KanwilEntry'")&&kanwilDoGetSource.includes("createTemplateFromFile(file)"),'Kanwil entry route serves the dedicated Kanwil workspace');
const kanwilNavSource=read('index.html');
assert(kanwilNavSource.includes('href="<?= WEB_APP_URL ?>?view=kanwil" target="_top"')&&kanwilNavSource.includes('Input Layanan Kanwil'),'Back-office navigation exposes the Kanwil entry workspace through the canonical same-tab route');
const kanwilPageSource=read('KanwilEntry.html');
assert(kanwilPageSource.includes('Kanwil staging')&&kanwilPageSource.includes('google.script.run'),'Kanwil manual entry is connected to isolated server-side staging');
assert(kanwilPageSource.split('google.script.run').length-1===1&&kanwilPageSource.includes('identityGatewayDispatchRpcV1(token,fn,args)'),'Every Kanwil server operation uses the single Identity Gateway transport; no direct protected RPC bypass remains');
assert(kanwilPageSource.includes('@4fe649c8b676623599a1c5eb546c81aeceb5620c/gas/'),'Kanwil browser parser modules are pinned to the latest reviewed immutable commit');
assert(!kanwilPageSource.includes('data-izin-tinggal@main/gas/'),'Kanwil browser parser never executes mutable main-branch code');
assert(kanwilPageSource.includes('id="kpePasteImage"')&&kanwilPageSource.includes("clipboardData.items")&&kanwilPageSource.includes("kpeProcessPastedImage"),'Kanwil screenshot intake accepts a directly pasted clipboard image');
assert(kanwilPageSource.includes('id="kpePasteText"')&&kanwilPageSource.includes('kpeParsePasteText')&&kanwilPageSource.includes("delimiter:'\\t'"),'Kanwil intake exposes a dedicated tabular-text paste field and parser action');
assert(!kanwilPageSource.includes("$('kpePasteText').value=String(best.result.data.text||'')"),'OCR evidence never overwrites the independent TSV clipboard input');
assert(kanwilPageSource.includes('function preprocessKanwilImage')&&kanwilPageSource.includes("psm:'11'")&&kanwilPageSource.includes("psm:'6'")&&kanwilPageSource.includes("psm:'4'")&&kanwilPageSource.includes('preserve_interword_spaces'),'Kanwil OCR preprocesses screenshot images and evaluates sparse-text, block, and column recognition modes');


const kanwilPermitContract=require('./KanwilPermitContract.js');
const kanwilXlsxAdapter=require('./KanwilXlsxAdapter.js');
const kanwilCsvHeader=['tanggal pembayaran','tanggal mulai verifikasi','tanggal auto terbit','layanan','kategori produk','nomor permohonan','tanggal permohonan','penjamin','nama','jenis kelamin','tanggal lahir','kebangsaan','no passport','jenis produk','tujuan','posisi permohonan','status permohonan'];
const kanwilCsvSource=kanwilCsvHeader.join(',')+'\n,,,,,APP-1,,,,,,,,,,,\n\n,,,,,APP-2,,,,,,,,,,,';
const kanwilCsvParsed=kanwilPermitContract.parseKanwilPermitCsvV1(kanwilCsvSource,{delimiter:','});
assert(kanwilCsvParsed.ok&&kanwilCsvParsed.sourceEvidence.sourceDataRowCount===2&&kanwilCsvParsed.sourceEvidence.parsedRecordCount===2,'CSV source evidence counts non-empty logical data rows before filtering');
assert(JSON.stringify(kanwilCsvParsed.sourceEvidence.sourceRowNumbers)==='[2,4]','CSV source evidence preserves original source row positions across blank rows');
const kanwilXlsxMatrix=[['cover','',''],kanwilCsvHeader,['','',''],['','','','', '', 'APP-1'],['','','','', '', 'APP-2']];
const kanwilXlsxParsed=kanwilXlsxAdapter.parseKanwilXlsxV1(new ArrayBuffer(0),{
 read:()=>({SheetNames:['Data'],Sheets:{Data:{}}}),
 utils:{sheet_to_json:()=>kanwilXlsxMatrix}
 },{},kanwilPermitContract.parseKanwilPermitCsvV1,kanwilPermitContract.kanwilMapHeadersV1_);
assert(kanwilXlsxParsed.ok&&kanwilXlsxParsed.sourceEvidence.sourceDataRowCount===2&&kanwilXlsxParsed.sourceEvidence.parsedRecordCount===2,'XLSX evidence counts non-empty worksheet data rows before parser filtering');
assert(JSON.stringify(kanwilXlsxParsed.sourceEvidence.sourceRowNumbers)==='[4,5]','XLSX parser preserves physical worksheet row numbers including blank-row gaps');
assert(kanwilXlsxParsed.sourceEvidence.measurement==='NON_EMPTY_WORKSHEET_ROWS_AFTER_HEADER','XLSX evidence identifies its source measurement method');

assert(kanwilPageSource.includes('sourceRowNumber:record.sourceRowNumber!==undefined?record.sourceRowNumber:(record.sourceRowIndex!==undefined?record.sourceRowIndex:null)'),'Kanwil UI preserves explicit invalid source row numbers for server-side rejection');

assert(kanwilPageSource.includes('saveKanwilApplication')&&kanwilPageSource.includes('saveKanwilImportBatch')&&kanwilPageSource.includes('listKanwilApplications'),'Kanwil UI persists manual and parsed file records and loads the staging queue');
assert(kanwilPageSource.includes('reviewKanwilApplication')&&kanwilPageSource.includes('commitKanwilApplication'),'Kanwil UI exposes guarded review and isolated finalization actions');
const kanwilReviewContract=require('./KanwilStagingContract.js');
assert(kanwilReviewContract.KANWIL_REVIEW_ONLY_V1===false,'Kanwil isolated staging workflow is no longer hardcoded review-only');
assert(!kanwilReviewContract.transitionKanwilStagingV1('REVIEW_REQUIRED','COMMITTED','').ok,'Kanwil staging contract still blocks commit without human approval');
assert(kanwilReviewContract.transitionKanwilStagingV1('APPROVED','COMMITTED','approved by independent reviewer').ok,'Kanwil staging contract permits commit only after approval');
assert(kanwilPageSource.includes('kpeManualForm') && kanwilPageSource.includes('Simpan ke staging Kanwil'),'Kanwil page exposes a manual application-entry form');
const kanwilManualKeys=['tanggal_pembayaran','tanggal_mulai_verifikasi','tanggal_auto_terbit','layanan','kategori_produk','nomor_permohonan','tanggal_permohonan','penjamin','nama','jenis_kelamin','tanggal_lahir','kebangsaan','no_passport','jenis_produk','tujuan','posisi_permohonan','status_permohonan'];
assert(kanwilManualKeys.every(key=>kanwilPageSource.includes("['"+key+"'")),'Manual Kanwil form enumerates all 17 source columns');
assert(kanwilPageSource.includes("input.type=type") && kanwilPageSource.includes("input.inputMode='text'"),'Kanwil manual fields preserve identifiers as text inputs');
assert(kanwilPageSource.includes('Data tidak masuk ke dataset bulanan kanonik'),'Manual Kanwil entry discloses isolated persistence boundary');
const kanwilServiceSource=read('KanwilStagingService.gs');
assert(kanwilServiceSource.includes("enabled:false") && kanwilServiceSource.includes("KANWIL_STAGING_SPREADSHEET_ID"),'Kanwil staging foundation requires explicit isolated storage configuration');
assert(kanwilServiceSource.includes("KANWIL_STAGING_SPREADSHEET_ID") && kanwilServiceSource.includes("KANWIL_STAGING_MUST_BE_SEPARATE_FROM_CANONICAL"),'Kanwil staging requires a separate spreadsheet identity');
assert(kanwilServiceSource.includes("requireBackOfficeAccess_()") && kanwilServiceSource.includes("function provisionKanwilStagingSchema_"),'Kanwil schema provisioning is a private back-office guarded helper');
assert(kanwilServiceSource.indexOf('Preflight every existing tab before creating or modifying any schema')>=0&&kanwilServiceSource.indexOf('Preflight every existing tab before creating or modifying any schema')<kanwilServiceSource.indexOf('if(!sh)sh=ss.insertSheet(name)'),'Kanwil provisioning preflights all existing schemas before creating missing tabs');
assert(kanwilServiceSource.includes("reviewOnlyScreenshot:true"),'Kanwil screenshot intake remains explicitly review-only');
assert(kanwilServiceSource.includes('source_data_row_count')&&kanwilServiceSource.includes('source_row_manifest_sha256')&&kanwilServiceSource.includes('source_evidence_status'),'Kanwil file schema stores source-row evidence and provenance status');
assert(kanwilServiceSource.includes("'review_state','state','revision'"),'Kanwil staging schema persists the lifecycle state used by queue and review RPCs');
const kanwilPersistenceSourceSource=read('KanwilPersistenceService.gs');
assert(kanwilPersistenceSourceSource.includes("getProperty('KANWIL_OWNER_EMAILS')")&&!kanwilPersistenceSourceSource.includes('codeOwners')&&kanwilPersistenceSourceSource.includes('function kanwilIsExplicitOwnerV1_(user)'),'Kanwil OWNER override uses only the Script Properties allowlist; no privileged identity is embedded in source');
const kanwilOwnerResolver=new Function('PropertiesService',kanwilPersistenceSourceSource+'\nreturn kanwilIsExplicitOwnerV1_;')({
 getScriptProperties:()=>({getProperty:()=> 'Owner@Example.gov.id; second.owner@example.gov.id'})
});
assert(kanwilOwnerResolver({email:'owner@example.gov.id'})&&kanwilOwnerResolver({email:'SECOND.OWNER@example.gov.id'}),'Kanwil owner allowlist normalizes configured addresses case-insensitively');
assert(!kanwilOwnerResolver({email:'unlisted@example.gov.id'})&&!kanwilOwnerResolver({email:''}),'Kanwil owner-only actions fail closed for unlisted or empty identities');
const kanwilSourceFileValidator=new Function(kanwilPersistenceSourceSource+'\nreturn kanwilValidateSourceFileEnvelopeV1_;')();
assert(kanwilSourceFileValidator('CSV','report.csv','text/csv',[65,44,66]).extension==='csv','Kanwil CSV intake accepts matching channel, extension, and MIME');
assert(kanwilSourceFileValidator('EXCEL','report.xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',[0x50,0x4b,0x03,0x04]).extension==='xlsx','Kanwil XLSX intake checks the ZIP signature');
assert(kanwilSourceFileValidator('SCREENSHOT','capture.png','image/png',[0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]).extension==='png','Kanwil screenshot intake checks the PNG signature');
let kanwilMimeMismatch=false;try{kanwilSourceFileValidator('SCREENSHOT','capture.png','image/jpeg',[0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]);}catch(e){kanwilMimeMismatch=/KANWIL_SOURCE_FILE_MIME_EXTENSION_MISMATCH/.test(e.message);}
assert(kanwilMimeMismatch,'Kanwil server rejects MIME and extension mismatches');
let kanwilSignatureMismatch=false;try{kanwilSourceFileValidator('EXCEL','report.xlsx','application/octet-stream',[0,1,2,3]);}catch(e){kanwilSignatureMismatch=/KANWIL_XLSX_SIGNATURE_INVALID/.test(e.message);}
assert(kanwilSignatureMismatch,'Kanwil server rejects file signatures that do not match the declared extension');
const kanwilCsvParity=new Function(kanwilPersistenceSourceSource+'\nreturn kanwilAssertCsvRowsMatchV1_;')();
assert(kanwilCsvParity([{sourceRowNumber:2,normalizedValues:{nomor_permohonan:'APP-1'}}],[{sourceRowNumber:2,normalizedValues:{nomor_permohonan:'APP-1'}}])===true,'Kanwil CSV server parser and browser parser must agree on normalized row content');
let kanwilCsvParityMismatch=false;try{kanwilCsvParity([{sourceRowNumber:2,normalizedValues:{nomor_permohonan:'APP-1'}}],[{sourceRowNumber:2,normalizedValues:{nomor_permohonan:'APP-2'}}]);}catch(e){kanwilCsvParityMismatch=/KANWIL_BROWSER_SERVER_ROW_CONTENT_MISMATCH/.test(e.message);}
assert(kanwilCsvParityMismatch,'Kanwil CSV intake blocks server/browser row-content drift');
assert(kanwilPersistenceSourceSource.includes("eventHeader.event_type]||'')==='OWNER_OVERRIDE_APPROVE'")&&kanwilPersistenceSourceSource.includes('const ownerOverrideCommit=kanwilIsExplicitOwnerV1_(user)'),'Kanwil OWNER self-approval evidence is explicitly required for commit guard exception');
assert(kanwilPersistenceSourceSource.includes('const ownerOverride=isOwner;')&&kanwilPersistenceSourceSource.includes("if(!isOwner&&revisionActor===String(user.email||'').trim().toLowerCase())throw new Error('KANWIL_SEPARATION_OF_DUTIES_REVISION_REVIEWER')")&&kanwilPersistenceSourceSource.includes("if(!isOwner&&String(row[h.created_by]||'').trim().toLowerCase()===String(user.email||'').trim().toLowerCase())throw new Error('KANWIL_SEPARATION_OF_DUTIES_ORIGINAL_SUBMITTER')"),'Explicit owner may approve own or others committed-record revisions; separation of duties remains enforced for non-owner reviewers');
assert(kanwilPersistenceSourceSource.includes("'OWNER_OVERRIDE_APPROVE'")&&kanwilPersistenceSourceSource.includes("'OWNER_OVERRIDE_COMMIT'")&&kanwilPersistenceSourceSource.includes("'[OWNER_OVERRIDE] '+why"),'Kanwil OWNER self-approval writes dedicated approval/commit events and reason marker to audit');
assert(kanwilPersistenceSourceSource.includes("else if(String(row[h.created_by]||'').trim().toLowerCase()===String(user.email||'').trim().toLowerCase()&&!ownerOverride)")&&kanwilPersistenceSourceSource.includes("throw new Error('KANWIL_SEPARATION_OF_DUTIES')"),'Kanwil separation of duties remains enforced for every non-allowlisted reviewer on new submissions');
const kanwilIdempotencyIndexBuilder=new Function(kanwilPersistenceSourceSource+'\nreturn kanwilBuildExistingIdempotencyIndexV1_;')();
const kanwilIndex=kanwilIdempotencyIndexBuilder([['KEY-A','HASH-A'],['KEY-B','HASH-B']],0,1);
assert(kanwilIndex.get('KEY-A')==='HASH-A','Kanwil persisted idempotency index preserves unique keys');
let duplicateKanwilKeyRejected=false;try{kanwilIdempotencyIndexBuilder([['KEY-A','HASH-A'],['KEY-A','HASH-B']],0,1);}catch(e){duplicateKanwilKeyRejected=/KANWIL_STAGING_IDEMPOTENCY_KEY_DUPLICATE/.test(e.message);}
assert(duplicateKanwilKeyRejected,'Kanwil import fails closed when persisted idempotency keys are duplicated');
assert(kanwilPersistenceSourceSource.includes('function kanwilSourceRowNumberV1_(record,index)')&&kanwilPersistenceSourceSource.includes("if(!Number.isSafeInteger(value)||value<1)throw new Error('KANWIL_SOURCE_ROW_NUMBER_INVALID')"),'Kanwil import uses one canonical source row normalizer and rejects explicitly supplied invalid row numbers');

assert(kanwilPersistenceSourceSource.includes("function saveKanwilApplication(payload)")&&kanwilPersistenceSourceSource.includes("function saveKanwilImportBatch(payload)")&&kanwilPersistenceSourceSource.includes("function commitKanwilApplication(stagingId,reason)"),'Kanwil isolated staging persistence and finalization endpoints exist');
assert(kanwilServiceSource.includes("revisions:['revision_id','staging_id','revision','prior_payload_sha256','payload_sha256','prior_payload_json','payload_json','reason','actor_id','created_at','correlation_id']"),'Kanwil storage provisions an append-only revision history sheet');
assert(kanwilPersistenceSourceSource.includes('function reviseKanwilApplication(stagingId,expectedRevision,payload,reason,sourceRecordId)'),'Kanwil revision endpoint requires expected revision, reason, and optional committed-record identity');
assert(kanwilPersistenceSourceSource.includes('KANWIL_COMMITTED_RECORD_REVISION_CONFLICT')&&kanwilPersistenceSourceSource.includes('KANWIL_COMMITTED_RECORD_NOT_FOUND_OR_AMBIGUOUS')&&kanwilPersistenceSourceSource.includes('KANWIL_SEPARATION_OF_DUTIES_REVISION_REVIEWER'),'Kanwil committed-record correction verifies record identity, rejects stale revisions, and requires an independent reviewer for the exact revision');
const kanwilReviewFunctionSource=kanwilPersistenceSourceSource.slice(kanwilPersistenceSourceSource.indexOf('function reviewKanwilApplication'),kanwilPersistenceSourceSource.indexOf('function commitKanwilApplication',kanwilPersistenceSourceSource.indexOf('function reviewKanwilApplication')));
assert(kanwilReviewFunctionSource.indexOf("let payload=null,recordRow=null,recordId='',scope='',existingRecordIndex=-1,previousRecordRow=null,records=null,rh=null;")<kanwilReviewFunctionSource.indexOf("if(existingRecordIndex>0){")&&kanwilReviewFunctionSource.indexOf("if(existingRecordIndex>0){")<kanwilReviewFunctionSource.indexOf('KANWIL_SEPARATION_OF_DUTIES_REVISION_REVIEWER'),'Kanwil approval resolves the committed record and current revision evidence before enforcing reviewer separation');
assert(kanwilPersistenceSourceSource.includes("KANWIL_REVISION_ACTOR_NOT_ORIGINAL_SUBMITTER"),'Only the original submitter may apply a correction revision');
assert(!kanwilPersistenceSourceSource.includes("if(latestReview&&String(latestReview[kanwilHeader_(sheets.events).actor_id]||'').toLowerCase()===String(user.email||'').toLowerCase())"),'A prior reviewer may submit a correction; separation of duties is enforced against the current revision actor at approval');
assert(kanwilPersistenceSourceSource.includes("revisionHeader.staging_id]||'')===id&&Number(r[revisionHeader.revision])===Number(row[h.revision])")&&kanwilPersistenceSourceSource.includes('KANWIL_SEPARATION_OF_DUTIES_REVISION_REVIEWER'),'Approval of a committed-record correction requires a different actor from the current revision submitter');
assert(kanwilPageSource.includes('Data final belum berubah sampai reviewer independen menyetujui revisi.')&&kanwilPageSource.includes('loadKanwilQueue();loadKanwilWorkspace();'),'Kanwil correction UI explains pending approval and refreshes queue and finalized workspace after save');
assert(kanwilPageSource.includes("kanwilRpcV1('reviseKanwilApplication',target.stagingId,target.revision,{values},reason.trim(),target.recordId||'')"),'Kanwil UI submits corrections against the exact expected revision and committed record identity through the gateway');
assert(kanwilPageSource.includes("function startKanwilRecordRevision(row)")&&kanwilPageSource.includes("edit.textContent='Edit Data'"),'Every finalized Kanwil workspace row exposes an Edit Data action');
assert(kanwilPageSource.includes("function startKanwilRevision(row)")&&kanwilPageSource.includes("Koreksi / revisi"),'Kanwil queue exposes correction mode for rejected or validation-required rows');
const kanwilCorrectionBranchAt=kanwilPageSource.indexOf("}else if(row.state==='REJECTED'||row.state==='VALIDATION_REQUIRED'){");
const kanwilValidationRejectBranchAt=kanwilPageSource.indexOf("if(row.state==='VALIDATION_REQUIRED'){",kanwilCorrectionBranchAt+1);
assert(kanwilCorrectionBranchAt>=0&&kanwilValidationRejectBranchAt>kanwilCorrectionBranchAt,'Kanwil validation-required rows expose correction before optional rejection action');
assert(kanwilPageSource.includes("Simpan revisi v"),'Kanwil UI labels the next revision number before submission');

assert(kanwilPersistenceSourceSource.includes("if(!['REJECTED','VALIDATION_REQUIRED'].includes(state)&&!correctableReviewRequired&&!committedCorrection)throw new Error('KANWIL_REVISION_STATE_NOT_ALLOWED')"),'Kanwil corrections allow any unreviewed request, rejected or validation-required records, and identity-verified committed records');
assert(kanwilPageSource.includes("edit.textContent='Edit Data'")&&kanwilPageSource.includes("if(row.state==='REVIEW_REQUIRED')"),'Active Kanwil review requests expose an Edit Data action without removing approval/rejection controls');
assert(kanwilPersistenceSourceSource.includes("existingRecordIndex>0?'REVISE_APPROVE'")&&kanwilPersistenceSourceSource.includes("existingRecordIndex>0?'REVISE_COMMIT'")&&kanwilPersistenceSourceSource.includes("'OWNER_OVERRIDE_APPROVE','REVISE_APPROVE'].includes(String(r[h.event_type]||''))"),'Committed-record corrections retain explicit revision approval and finalization events');
assert(kanwilPersistenceSourceSource.includes("throw new Error('KANWIL_REVISION_CONFLICT')"),'Kanwil revision endpoint rejects stale concurrent edits');
assert(kanwilPersistenceSourceSource.includes("kanwilAppendEventV1_(sheets,'',id,'REVISION_SUBMITTED'")&&kanwilPersistenceSourceSource.includes("user.email,'REVISION_SUBMITTED',why"),'Every Kanwil revision records a lifecycle event and audit entry');
assert(kanwilPersistenceSourceSource.includes("throw new Error('KANWIL_APPROVAL_EVIDENCE_MISSING')")&&kanwilPersistenceSourceSource.includes("latestReview[eventHeader.actor_id]"),'Kanwil finalization requires persisted approval evidence and a distinct reviewer');
assert(kanwilPersistenceSourceSource.includes('KANWIL_VALIDATION_ERRORS_BLOCK_APPROVAL')&&kanwilPersistenceSourceSource.includes('KANWIL_STAGED_PAYLOAD_HASH_MISMATCH'),'Kanwil approval revalidates server-side payload and blocks validation errors or altered payloads');
assert(kanwilPersistenceSourceSource.includes('KANWIL_VALIDATION_ERRORS_BLOCK_COMMIT')&&kanwilPersistenceSourceSource.includes('KANWIL_COMMIT_PAYLOAD_HASH_MISMATCH')&&kanwilPersistenceSourceSource.includes('KANWIL_APPROVAL_EVIDENCE_STALE'),'Kanwil finalization revalidates payload integrity, validation state, and approval revision evidence');
assert(kanwilPageSource.includes('Lihat 17 kolom dan bukti')&&kanwilPageSource.includes('Pastikan Anda telah membuka dan memeriksa seluruh 17 kolom'),'Kanwil reviewer can inspect all 17 stored fields and must confirm before approval');
const kanwilRevisionHelpers=new Function(kanwilPersistenceSourceSource+'\nreturn {kanwilLatestReviewEventV1_};')();
const kanwilEventHeaders=['event_id','record_id','staging_id','event_sequence','event_type','from_state','to_state','revision','payload_sha256','actor_id','reason','correlation_id','occurred_at'];
const kanwilEventRows=[kanwilEventHeaders,['E1','','S1',1,'REVIEW_REJECT','REVIEW_REQUIRED','REJECTED',1,'H1','reviewer@example.gov.id','','C1','T1'],['E2','','S1',2,'REVISION_SUBMITTED','REJECTED','REVIEW_REQUIRED',2,'H2','operator@example.gov.id','','C2','T2'],['E3','','S1',3,'REVIEW_APPROVE','REVIEW_REQUIRED','APPROVED',2,'H2','reviewer2@example.gov.id','','C3','T3']];
const kanwilLatestReview=kanwilRevisionHelpers.kanwilLatestReviewEventV1_({events:{getLastColumn:()=>kanwilEventHeaders.length,getRange:()=>({getValues:()=>[kanwilEventHeaders]}),getDataRange:()=>({getValues:()=>kanwilEventRows})}},'S1');
assert(kanwilLatestReview[3]===3&&kanwilLatestReview[9]==='reviewer2@example.gov.id','Kanwil reviewer identity resolves from the latest persisted review event');
assert(kanwilServiceSource.includes("reconciliations:['reconciliation_id','batch_id','status'"),'Kanwil staging schema includes append-only batch reconciliation snapshots');
assert(kanwilPersistenceSourceSource.includes('function reconcileKanwilBatch(batchId)'),'Kanwil exposes a batch reconciliation RPC');
assert(kanwilPersistenceSourceSource.includes("KANWIL_RECONCILIATION_WRITE_FAILED")&&kanwilPersistenceSourceSource.includes("'BATCH_RECONCILIATION'"),'Kanwil reconciliation snapshots and audit are written with rollback protection');
assert(read('RpcManifest.js').includes("reconcileKanwilBatch:{access:'protected',permission:'backoffice.access'}"),'Kanwil batch reconciliation RPC is protected by back-office permission');
const kanwilReconcileHelpers=new Function('Utilities','function kanwilNormalizeProductCategoryV1_(value){return {value:value||null};}\n'+kanwilPersistenceSourceSource+'\nreturn {kanwilBuildBatchReconciliationV1_,kanwilHashV1_,kanwilPayloadV1_};')({
  DigestAlgorithm:{SHA_256:'SHA_256'},Charset:{UTF_8:'UTF_8'},computeDigest:()=>[1,2,3]
});
const kanwilReconBatch={batch_id:'B1',file_count:1,record_count:2};
const kanwilReconFiles=[{batch_id:'B1',file_id:'F1',source_file_sha256:'a'.repeat(64),server_verified_sha256:'a'.repeat(64),parser_version:'parser-v1',parsed_record_count:2,source_row_count:2,storage_status:'STORED',drive_file_id:'D1'}];
const kanwilReconPayload=kanwilReconcileHelpers.kanwilPayloadV1_({values:{nomor_permohonan:'APP-2',nama:'Nama Pemohon'}});
const kanwilReconPayloadHash=kanwilReconcileHelpers.kanwilHashV1_(kanwilReconPayload);
const kanwilReconStage=[
 {batch_id:'B1',staging_id:'S1',file_id:'F1',state:'REVIEW_REQUIRED',revision:1,validation_errors_json:'[]'},
 {batch_id:'B1',staging_id:'S2',file_id:'F1',state:'COMMITTED',revision:1,payload_sha256:kanwilReconPayloadHash,validation_errors_json:'[]'}
];
const kanwilReconRecords=[{record_id:'R2',source_staging_id:'S2',application_number:'APP-2',current_revision:1,current_payload_sha256:kanwilReconPayloadHash,current_payload_json:JSON.stringify(kanwilReconPayload),correlation_id:'C2'}];
const kanwilReconEvents=[
 {staging_id:'S2',event_sequence:1,event_type:'REVIEW_APPROVE',to_state:'APPROVED',record_id:'R2',revision:1,payload_sha256:kanwilReconPayloadHash,correlation_id:'C2'},
 {staging_id:'S2',event_sequence:2,event_type:'COMMIT',record_id:'R2',revision:1,payload_sha256:kanwilReconPayloadHash,correlation_id:'C2'}
];
const kanwilReconAudit=[{staging_id:'S2',record_id:'R2',action:'COMMIT',correlation_id:'C2'}];
const kanwilDriveVerifyFactory=new Function('Utilities','DriveApp',kanwilPersistenceSourceSource+'\nreturn kanwilVerifyDriveArchiveV1_;');
const kanwilDriveMockFile=(access)=>({
 getId:()=> 'D1',isTrashed:()=>false,getSharingAccess:()=>access,
 getBlob:()=>({getBytes:()=>[1,2,3]}),
 getParents:()=>{let used=false;return {hasNext:()=>!used,next:()=>{used=true;return {getId:()=>'FOLDER-1'};}};}
});
const kanwilDriveUtilities={DigestAlgorithm:{SHA_256:'SHA_256'},computeDigest:()=>Array(32).fill(1)};
const kanwilDriveAccess={ANYONE:'ANYONE',ANYONE_WITH_LINK:'ANYONE_WITH_LINK'};
const kanwilDriveMockFolder={getId:()=>'FOLDER-1',isTrashed:()=>false,getSharingAccess:()=>'PRIVATE'};
const kanwilDriveMockApp={Access:kanwilDriveAccess,getFileById:()=>kanwilDriveMockFile('PRIVATE'),getFolderById:()=>kanwilDriveMockFolder};
const kanwilDriveExpectedHash='01'.repeat(32);
const kanwilDriveVerifyPrivate=kanwilDriveVerifyFactory(kanwilDriveUtilities,kanwilDriveMockApp);
assert(kanwilDriveVerifyPrivate({drive_file_id:'D1',source_file_sha256:kanwilDriveExpectedHash,server_verified_sha256:kanwilDriveExpectedHash,source_file_size:3},'FOLDER-1').verified===true,'Kanwil archive verifier accepts private, hash-verified archive in configured folder');
for(const publicAccess of ['ANYONE','ANYONE_WITH_LINK']){
 const kanwilDriveVerifyPublic=kanwilDriveVerifyFactory(kanwilDriveUtilities,{...kanwilDriveMockApp,getFileById:()=>kanwilDriveMockFile(publicAccess)});
 let publicArchiveRejected=false;
 try{kanwilDriveVerifyPublic({drive_file_id:'D1',source_file_sha256:kanwilDriveExpectedHash,server_verified_sha256:kanwilDriveExpectedHash,source_file_size:3},'FOLDER-1');}
 catch(error){publicArchiveRejected=/KANWIL_DRIVE_ARCHIVE_PUBLIC_SHARING_FORBIDDEN/.test(String(error&&error.message||error));}
 assert(publicArchiveRejected,'Kanwil archive verifier rejects public sharing mode '+publicAccess);
}
const kanwilDriveVerifyInheritedPublic=kanwilDriveVerifyFactory(kanwilDriveUtilities,{...kanwilDriveMockApp,
 getFolderById:()=>({...kanwilDriveMockFolder,getSharingAccess:()=> 'ANYONE'})});
let inheritedPublicRejected=false;
try{kanwilDriveVerifyInheritedPublic({drive_file_id:'D1',source_file_sha256:kanwilDriveExpectedHash,server_verified_sha256:kanwilDriveExpectedHash,source_file_size:3},'FOLDER-1');}
catch(error){inheritedPublicRejected=/KANWIL_DRIVE_ARCHIVE_INHERITED_PUBLIC_SHARING_FORBIDDEN/.test(String(error&&error.message||error));}
assert(inheritedPublicRejected,'Kanwil archive verifier rejects public sharing inherited from the configured folder');
const kanwilDriveVerifyTrashedFolder=kanwilDriveVerifyFactory(kanwilDriveUtilities,{...kanwilDriveMockApp,
 getFolderById:()=>({...kanwilDriveMockFolder,isTrashed:()=>true})});
let trashedFolderRejected=false;
try{kanwilDriveVerifyTrashedFolder({drive_file_id:'D1',source_file_sha256:kanwilDriveExpectedHash,server_verified_sha256:kanwilDriveExpectedHash,source_file_size:3},'FOLDER-1');}
catch(error){trashedFolderRejected=/KANWIL_DRIVE_ARCHIVE_FOLDER_TRASHED/.test(String(error&&error.message||error));}
assert(trashedFolderRejected,'Kanwil archive verifier rejects a trashed configured folder');
const kanwilDriveVerifyExtraParent=kanwilDriveVerifyFactory(kanwilDriveUtilities,{...kanwilDriveMockApp,
 getFileById:()=>({...kanwilDriveMockFile('PRIVATE'),getParents:()=>{let index=0;const ids=['FOLDER-1','EXTRA'];return {hasNext:()=>index<ids.length,next:()=>({getId:()=>ids[index++]})};}})});
let extraParentRejected=false;
try{kanwilDriveVerifyExtraParent({drive_file_id:'D1',source_file_sha256:kanwilDriveExpectedHash,server_verified_sha256:kanwilDriveExpectedHash,source_file_size:3},'FOLDER-1');}
catch(error){extraParentRejected=/KANWIL_DRIVE_ARCHIVE_PARENT_FOLDER_MISMATCH/.test(String(error&&error.message||error));}
assert(extraParentRejected,'Kanwil archive verifier rejects unexpected extra parent folders');

const kanwilReconPass=kanwilReconcileHelpers.kanwilBuildBatchReconciliationV1_(kanwilReconBatch,kanwilReconFiles,kanwilReconStage,kanwilReconRecords,kanwilReconEvents,[],kanwilReconAudit);
assert(kanwilReconPass.status==='PASS'&&kanwilReconPass.stagedRows===2&&kanwilReconPass.committedRows===1,'Kanwil batch reconciliation passes when source, staging, and committed records agree');
const kanwilDuplicateSourceRows=[{...kanwilReconStage[0],source_row_number:1},{...kanwilReconStage[1],source_row_number:1}];
const kanwilManifestForDuplicateRows=kanwilReconcileHelpers.kanwilHashV1_({fileSha256:'a'.repeat(64),parserVersion:'parser-v1',
 sourceDataRowCount:2,parsedRecordCount:2,sourceRowNumbers:[1,1]});
const kanwilDuplicateSourceRowRecon=kanwilReconcileHelpers.kanwilBuildBatchReconciliationV1_(
 {...kanwilReconBatch,source_channel:'CSV'},
 [{...kanwilReconFiles[0],source_data_row_count:2,source_evidence_status:'SERVER_VERIFIED_CSV',
   source_row_manifest_sha256:kanwilManifestForDuplicateRows}],
 kanwilDuplicateSourceRows,kanwilReconRecords,kanwilReconEvents,[],kanwilReconAudit);
assert(kanwilDuplicateSourceRowRecon.mismatches.some(x=>x.code==='SOURCE_ROW_IDENTITY_INVALID_OR_DUPLICATE'),
 'Kanwil reconciliation detects duplicate source row identities even when the manifest hash matches');
const kanwilReconMismatch=kanwilReconcileHelpers.kanwilBuildBatchReconciliationV1_(kanwilReconBatch,[{batch_id:'B1',file_id:'F1',source_row_count:3}],kanwilReconStage,kanwilReconRecords,kanwilReconEvents,[],kanwilReconAudit);
assert(kanwilReconMismatch.status==='MISMATCH'&&kanwilReconMismatch.mismatches.some(x=>x.code==='SOURCE_TO_STAGING_COUNT_MISMATCH'),'Kanwil batch reconciliation fails closed when source row counts diverge from staging');
const kanwilReconOrphan=kanwilReconcileHelpers.kanwilBuildBatchReconciliationV1_(kanwilReconBatch,kanwilReconFiles,
 [{...kanwilReconStage[0],file_id:''},kanwilReconStage[1]],kanwilReconRecords,kanwilReconEvents,[],kanwilReconAudit);
assert(kanwilReconOrphan.mismatches.some(x=>x.code==='STAGING_FILE_REFERENCE_ORPHAN'),'Kanwil batch reconciliation detects staged rows without a source file reference');
const kanwilDuplicateFileIdRecon=kanwilReconcileHelpers.kanwilBuildBatchReconciliationV1_(
 kanwilReconBatch,[...kanwilReconFiles,{batch_id:'B2',file_id:'F1',source_file_sha256:'b'.repeat(64),parser_version:'parser-v2'}],
 kanwilReconStage,kanwilReconRecords,kanwilReconEvents,[],kanwilReconAudit);
assert(kanwilDuplicateFileIdRecon.mismatches.some(x=>x.code==='FILE_ID_NOT_GLOBALLY_UNIQUE'),'Kanwil reconciliation detects file_id reuse across batches');
const kanwilDuplicateFileContentRecon=kanwilReconcileHelpers.kanwilBuildBatchReconciliationV1_(
 kanwilReconBatch,[...kanwilReconFiles,{batch_id:'B2',file_id:'F2',source_file_sha256:'a'.repeat(64),parser_version:'parser-v1'}],
 kanwilReconStage,kanwilReconRecords,kanwilReconEvents,[],kanwilReconAudit);
assert(kanwilDuplicateFileContentRecon.mismatches.some(x=>x.code==='DUPLICATE_SOURCE_FILE_IDENTITY'),'Kanwil reconciliation detects repeated source hash and parser identity across batches');
const kanwilDuplicateDriveIdRecon=kanwilReconcileHelpers.kanwilBuildBatchReconciliationV1_(
 kanwilReconBatch,[...kanwilReconFiles,{batch_id:'B2',file_id:'F2',drive_file_id:'D1',source_file_sha256:'b'.repeat(64),server_verified_sha256:'b'.repeat(64),parser_version:'parser-v2',storage_status:'STORED'}],
 kanwilReconStage,kanwilReconRecords,kanwilReconEvents,[],kanwilReconAudit);
assert(kanwilDuplicateDriveIdRecon.mismatches.some(x=>x.code==='DRIVE_FILE_ID_NOT_GLOBALLY_UNIQUE'),'Kanwil reconciliation detects Drive archive ID reuse across metadata rows');
const kanwilBadArchiveMetadataRecon=kanwilReconcileHelpers.kanwilBuildBatchReconciliationV1_(
 kanwilReconBatch,[{...kanwilReconFiles[0],storage_status:'PENDING',server_verified_sha256:'f'.repeat(64)}],
 kanwilReconStage,kanwilReconRecords,kanwilReconEvents,[],kanwilReconAudit);
assert(kanwilBadArchiveMetadataRecon.mismatches.some(x=>x.code==='DRIVE_ARCHIVE_METADATA_INCOMPLETE')&&
 kanwilBadArchiveMetadataRecon.mismatches.some(x=>x.code==='DRIVE_SERVER_HASH_METADATA_MISMATCH'),
 'Kanwil reconciliation rejects incomplete Drive storage and server hash metadata');



const kanwilEvidenceFile={batch_id:'B2',file_id:'F2',source_file_sha256:'a'.repeat(64),server_verified_sha256:'a'.repeat(64),parser_version:'parser-v2',
 storage_status:'STORED',drive_file_id:'D2',source_data_row_count:2,parsed_record_count:2,source_row_count:2,source_row_manifest_sha256:'010203',source_evidence_status:'CLIENT_ATTESTED'};
const kanwilEvidenceStage=[
 {batch_id:'B2',staging_id:'E1',file_id:'F2',source_row_number:5,state:'REVIEW_REQUIRED',validation_errors_json:'[]'},
 {batch_id:'B2',staging_id:'E2',file_id:'F2',source_row_number:7,state:'REVIEW_REQUIRED',validation_errors_json:'[]'}
];
const kanwilEvidenceRecon=kanwilReconcileHelpers.kanwilBuildBatchReconciliationV1_(
 {batch_id:'B2',file_count:1,record_count:2,source_channel:'EXCEL'},[kanwilEvidenceFile],kanwilEvidenceStage,[],[],[],[]);
assert(kanwilEvidenceRecon.status==='PASS'&&kanwilEvidenceRecon.sourceRowsExpected===2&&kanwilEvidenceRecon.parsedRows===2,'Kanwil reconciliation distinguishes source-data rows from parsed records');
const kanwilEvidenceMismatch=kanwilReconcileHelpers.kanwilBuildBatchReconciliationV1_(
 {batch_id:'B2',file_count:1,record_count:2,source_channel:'EXCEL'},
 [{...kanwilEvidenceFile,source_data_row_count:3}],kanwilEvidenceStage,[],[],[],[]);
assert(kanwilEvidenceMismatch.mismatches.some(x=>x.code==='SOURCE_TO_PARSER_COUNT_MISMATCH'),'Kanwil reconciliation flags source-to-parser row count drift');
const kanwilEvidenceStagingMismatch=kanwilReconcileHelpers.kanwilBuildBatchReconciliationV1_(
 {batch_id:'B2',file_count:1,record_count:1,source_channel:'EXCEL'},[kanwilEvidenceFile],kanwilEvidenceStage.slice(0,1),[],[],[],[]);
assert(kanwilEvidenceStagingMismatch.mismatches.some(x=>x.code==='PARSER_TO_STAGING_COUNT_MISMATCH'),'Kanwil reconciliation flags parser-to-staging row count drift');

const kanwilScreenshotRecon=kanwilReconcileHelpers.kanwilBuildBatchReconciliationV1_(
 {batch_id:'B3',file_count:1,record_count:1,source_channel:'SCREENSHOT'},
 [{batch_id:'B3',file_id:'F3',source_row_count:1,source_data_row_count:'',parsed_record_count:1,source_evidence_status:'UNAVAILABLE'}],
 [{batch_id:'B3',staging_id:'S3',file_id:'F3',source_row_number:1,state:'REVIEW_REQUIRED',revision:1,validation_errors_json:'[]'}],[],[],[],[]);
assert(!kanwilScreenshotRecon.mismatches.some(x=>x.code==='SOURCE_TO_PARSER_COUNT_MISMATCH'),'Screenshot/OCR intake does not claim unavailable physical source-row evidence');




assert(kanwilPersistenceSourceSource.includes("KANWIL_STAGING_ENABLED")&&kanwilPersistenceSourceSource.includes("KANWIL_SCOPE_ID_NOT_CONFIGURED"),'Kanwil persistence fails closed without explicit feature and scope configuration');
assert(kanwilPersistenceSourceSource.includes("requireBackOfficeAccess_()"),'Kanwil persistence endpoints require authenticated back-office access');
function assertKanwilGuardBeforeEffects(source,name){
  const start=source.indexOf('function '+name+'(');
  assert(start>=0,'Kanwil RPC source exists: '+name);
  const next=source.indexOf('\\nfunction ',start+1);
  const segment=source.slice(start,next<0?source.length:next);
  const guard=segment.indexOf('requireBackOfficeAccess_()');
  assert(guard>=0,'Kanwil RPC has direct back-office authorization: '+name);
  const effects=['getDb_()','SpreadsheetApp.','PropertiesService.','.getDataRange()','.getRange(','.appendRow(','.setValue(','.setValues(','.deleteRow(','insertSheet('];
  const firstEffect=Math.min(...effects.map(token=>{const at=segment.indexOf(token);return at<0?Infinity:at;}));
  assert(guard<firstEffect,'Kanwil RPC authorizes before direct storage effects: '+name);
}
['saveKanwilApplication','saveKanwilImportBatch','listKanwilApplications','reviewKanwilApplication','commitKanwilApplication','getKanwilEntryStatus'].forEach(name=>assertKanwilGuardBeforeEffects(kanwilPersistenceSourceSource,name));

const kanwilStagingServiceSource=read('KanwilStagingService.gs');
const kanwilDriveUploadSource=read('KanwilPersistenceService.gs');
const kanwilEntryHtml=read('KanwilEntry.html');
const kanwilInlineScripts=kanwilEntryHtml.split('<script>').slice(1).map(segment=>segment.split('</script>')[0]);
assert(kanwilInlineScripts.length>=2,'Kanwil entry retains its application and read-only workspace scripts');
kanwilInlineScripts.forEach((source,index)=>new vm.Script(source,{filename:'KanwilEntry.html:inline-script-'+(index+1)}));

assert(kanwilStagingServiceSource.includes("'drive_file_id','drive_file_url','storage_status','server_verified_sha256'"),'Kanwil file schema records Drive object identity and server verification');
assert(kanwilStagingServiceSource.includes("actual.length===15")&&kanwilStagingServiceSource.includes("'LEGACY_NOT_ARCHIVED'"),'Kanwil provisioning migrates legacy file metadata columns additively without misrepresenting historical files');
assert(kanwilDriveUploadSource.includes("getProperty('KANWIL_DRIVE_FOLDER_ID')")&&kanwilDriveUploadSource.includes('driveReady'),'Kanwil entry readiness requires an accessible configured Drive archive folder');
assert(kanwilDriveUploadSource.includes('DriveApp.getFolderById(folderId)')&&kanwilDriveUploadSource.includes('folder.createFile(blob)'),'Kanwil import persists original files to the configured Drive folder');
assert(kanwilDriveUploadSource.includes('KANWIL_SOURCE_FILE_HASH_MISMATCH')&&kanwilDriveUploadSource.includes('Utilities.base64Decode(base64)'),'Kanwil upload verifies uploaded bytes against the client SHA-256 before Drive storage');
assert(kanwilDriveUploadSource.includes('kanwilValidateSourceFileEnvelopeV1_(channel,fileName,mime,bytes)'),'Kanwil upload validates channel, extension, MIME type, and file signature on the server');
assert(kanwilDriveUploadSource.includes('kanwilVerifyCsvBlobV1_')&&kanwilDriveUploadSource.includes('kanwilAssertCsvRowsMatchV1_'),'CSV intake uses the server parser and blocks browser/server row-content mismatch');
assert(kanwilDriveUploadSource.includes('SERVER_VERIFIED_CSV')&&kanwilDriveUploadSource.includes('CLIENT_ATTESTED'),'Kanwil evidence distinguishes server-verified CSV from client-attested spreadsheet imports');
assert(kanwilDriveUploadSource.includes('driveFile.getBlob().getBytes()')&&kanwilDriveUploadSource.includes('KANWIL_DRIVE_ARCHIVE_READBACK_MISMATCH'),'Kanwil verifies archived Drive bytes by recomputing SHA-256 after storage');
assert(kanwilDriveUploadSource.includes('driveFile.setTrashed(true)'),'Kanwil import compensates by trashing the uploaded Drive file if staging persistence fails');
assert(kanwilDriveUploadSource.includes('KANWIL_DRIVE_FOLDER_ID'),'Kanwil Drive destination is read from a dedicated Script Property');
assert(kanwilEntryHtml.includes('base64Data')&&kanwilEntryHtml.includes('Mengunggah file asli ke Google Drive'),'Kanwil UI uploads original file bytes to the server');
assert(!kanwilEntryHtml.includes('Prototipe terisolasi.'),'Kanwil UI no longer labels the integrated upload path as an isolated prototype');

const kanwilRpcManifestSource=read('RpcManifest.js');
assert(kanwilStagingServiceSource.includes('function provisionKanwilStagingFromConfiguredId()')&&kanwilStagingServiceSource.includes('requireBackOfficeAccess_()')&&kanwilStagingServiceSource.includes("requirePermission_('admin.config')"),'Owner provisioning entrypoint is argument-free and guarded by back-office and admin.config authorization');
assert(kanwilStagingServiceSource.includes("getProperty(KANWIL_STAGING_GUARD_V1.spreadsheetProperty)"),'Owner provisioning reads the dedicated staging target from Script Properties');
assert(kanwilStagingServiceSource.includes('function verifyKanwilStorageTargetsV1()')&&kanwilStagingServiceSource.includes("getProperty('KANWIL_DRIVE_FOLDER_ID')")&&kanwilStagingServiceSource.includes('const enabled=kanwilEntryEnabled_()')&&!kanwilStagingServiceSource.includes("setProperty('KANWIL_STAGING_ENABLED'") ,'Storage preflight verifies configured targets without mutating the runtime feature flag');
assert(kanwilStagingServiceSource.includes('probe.setTrashed(true)')&&kanwilStagingServiceSource.includes('KANWIL_DRIVE_WRITE_PREFLIGHT_FAILED'),'Owner activation verifies actual Drive write permission and trashes its preflight file');
assert(kanwilRpcManifestSource.includes("provisionKanwilStagingFromConfiguredId:{access:'protected',permission:'admin.config'}"),'Owner provisioning RPC is explicitly classified as admin.config protected');
assert(kanwilRpcManifestSource.includes("verifyKanwilStorageTargetsV1:{access:'protected',permission:'admin.config'}"),'Kanwil storage preflight RPC is explicitly classified as admin.config protected');

assert(kanwilPersistenceSourceSource.includes('scopeConfigured')&&kanwilPersistenceSourceSource.includes('const enabled=kanwilEntryEnabled_()&&readiness.ready&&driveReady&&scopeConfigured'),'Kanwil status cannot report enabled when the stable scope is missing');
assert(kanwilPersistenceSourceSource.includes('KANWIL_RECORD_SCOPE_MISMATCH')&&kanwilPersistenceSourceSource.includes('kanwil_scope_id'),'Final Kanwil analytics fail closed if finalized records cross the configured scope');
assert(kanwilPersistenceSourceSource.includes('scopedBatchIds')&&kanwilPersistenceSourceSource.includes('KANWIL_SCOPE_ID_NOT_CONFIGURED'),'Kanwil staging queue exposes only batches belonging to the configured scope');
const kanwilBatchScopeResolver=new Function(kanwilPersistenceSourceSource+'\nreturn kanwilResolveBatchScopeV1_;')();
const kanwilBatchHeader={batch_id:0,kanwil_scope_id:1};
assert(kanwilBatchScopeResolver([['batch_id','kanwil_scope_id'],['BATCH-1','KANWIL-JABAR']],kanwilBatchHeader,'BATCH-1','KANWIL-JABAR')==='KANWIL-JABAR','Kanwil finalization resolves scope from the persisted intake batch');
let kanwilScopeMismatchRejected=false;try{kanwilBatchScopeResolver([['batch_id','kanwil_scope_id'],['BATCH-1','KANWIL-JABAR']],kanwilBatchHeader,'BATCH-1','KANWIL-BALI');}catch(e){kanwilScopeMismatchRejected=/KANWIL_BATCH_SCOPE_MISMATCH/.test(e.message);}
assert(kanwilScopeMismatchRejected,'Kanwil finalization rejects a batch if the configured scope changed after intake');
let kanwilMissingBatchRejected=false;try{kanwilBatchScopeResolver([['batch_id','kanwil_scope_id'],['OTHER','KANWIL-JABAR']],kanwilBatchHeader,'BATCH-1','KANWIL-JABAR');}catch(e){kanwilMissingBatchRejected=/KANWIL_BATCH_NOT_FOUND/.test(e.message);}
assert(kanwilMissingBatchRejected,'Kanwil finalization rejects staging rows without exactly one persisted parent batch');
assert(kanwilPersistenceSourceSource.includes('kanwilResolveBatchScopeV1_(batchValues,batchHeader,String(row[h.batch_id]),configuredScope)'),'Kanwil commit binds the finalized record to its original batch scope');
assert(kanwilPersistenceSourceSource.includes('kanwilResolveBatchScopeV1_(persistedBatches,persistedBatchHeader,String(existing[h.batch_id]),scope)'),'Manual intake idempotent retries remain bound to their original persisted scope');
assert(kanwilPersistenceSourceSource.includes("String(parent[batchHeader.kanwil_scope_id]||'').trim()!==scope||")&&kanwilPersistenceSourceSource.includes("String(parent[batchHeader.source_channel]||'').toUpperCase()!==channel"),'File-level idempotency is isolated by persisted Kanwil scope and source channel');
assert(kanwilPersistenceSourceSource.includes('if(priorFileMatches.length>1)throw new Error(\'KANWIL_FILE_IDENTITY_NOT_UNIQUE\')')&&kanwilPersistenceSourceSource.includes('if(parentMatches.length!==1)throw new Error(\'KANWIL_FILE_PARENT_BATCH_INVALID\')'),'File idempotency fails closed for duplicate file identities and orphan/missing parent batches');
assert(kanwilPersistenceSourceSource.includes('KANWIL_FILE_IDENTITY_SCOPE_OR_CHANNEL_CONFLICT'),'File idempotency rejects reuse across Kanwil scope or source channel');
assert(kanwilPersistenceSourceSource.includes("sheets.staging.getRange(index+1,h.updated_at+1).setValue(now)")&&kanwilPersistenceSourceSource.includes("kanwilRestoreCellV1_(sheets.staging,index+1,h.updated_at+1,previousUpdatedAt,'commit updated_at')"),'Kanwil finalization timestamps COMMITTED state and verifies timestamp restoration during rollback');


assert(kanwilPersistenceSourceSource.includes("review_state:'PENDING',state:intakeState")&&kanwilPersistenceSourceSource.includes("const intakeState=completenessErrors.length?'VALIDATION_REQUIRED':'REVIEW_REQUIRED'"),'Manual Kanwil intake persists an explicit review or validation-required lifecycle state');
assert(kanwilPersistenceSourceSource.includes("review_state:'PENDING',state,payload_sha256:hash"),'File imports persist validation/review state with the staged row');
assert(kanwilPersistenceSourceSource.includes('normalized=kanwilPayloadV1_({values:normalized})'),'File imports store server-canonicalized fields after validation');
assert(kanwilPersistenceSourceSource.includes('kanwilNormalizeProductCategoryV1_(normalized.kategori_produk,{layanan:normalized.layanan,jenis_produk:normalized.jenis_produk,tujuan:normalized.tujuan})'),'All Kanwil manual and file imports normalize ITAP category values on the server before persistence');
assert(kanwilPersistenceSourceSource.includes('kanwilNormalizeProductCategoryV1_(values.kategori_produk,{layanan:values.layanan,jenis_produk:values.jenis_produk,tujuan:values.tujuan})'),'Committed Kanwil workspace projection derives legacy ITAP categories from the authoritative service code');
assert(kanwilPersistenceSourceSource.includes('kategoriProdukBelumTerklasifikasi:filtered.filter(row=>!row.kategori_produk).length'),'Kanwil final workspace exposes unresolved product category count separately from the four official categories');
const kanwilImportNormalizeAt=kanwilPersistenceSourceSource.indexOf('normalized=kanwilPayloadV1_({values:normalized})');
const kanwilImportHashAt=kanwilPersistenceSourceSource.indexOf('const hash=kanwilHashV1_(normalized)',kanwilImportNormalizeAt);
assert(kanwilImportNormalizeAt>=0&&kanwilImportHashAt>kanwilImportNormalizeAt,'Kanwil import checksum is computed from the exact server-normalized payload that is persisted');

assert(kanwilPersistenceSourceSource.includes('seenSourceRows.has(sourceRow)'),'File import rejects duplicate physical source row numbers');
assert(kanwilPersistenceSourceSource.includes('KANWIL_SOURCE_EVIDENCE_REQUIRED')&&kanwilPersistenceSourceSource.includes('KANWIL_SOURCE_ROW_MANIFEST_MISMATCH'),'Server validates tabular parser source-row evidence before persistence');
assert(kanwilPersistenceSourceSource.includes('SOURCE_TO_PARSER_COUNT_MISMATCH')&&kanwilPersistenceSourceSource.includes('PARSER_TO_STAGING_COUNT_MISMATCH')&&kanwilPersistenceSourceSource.includes('SOURCE_ROW_MANIFEST_MISMATCH'),'Batch reconciliation compares source, parser, staging counts and row manifest');
assert(kanwilPersistenceSourceSource.includes('validationErrors:Array.from'),'Kanwil queue exposes server-side validation errors for operator review');
assert(kanwilPersistenceSourceSource.includes("correlationId,fileId)"),'Kanwil file-import audit event retains its source file identity');
const kanwilPayloadValidator=new Function('kanwilNormalizeProductCategoryV1_',kanwilPersistenceSourceSource+'\nreturn kanwilPayloadV1_;')(kanwilPermitContract.kanwilNormalizeProductCategoryV1_);
const validKanwilPayload=kanwilPayloadValidator({values:{nomor_permohonan:'001-ABC',nama:'UJI',jenis_kelamin:'MALE',tanggal_lahir:'1980-01-01'}});
assert(validKanwilPayload.nomor_permohonan==='001-ABC'&&validKanwilPayload.nama==='UJI','Kanwil server payload validator preserves application identifiers and required fields');
const normalizedItapPayload=kanwilPayloadValidator({values:{nomor_permohonan:'004',nama:'UJI',kategori_produk:'[TAP',jenis_produk:'ITASITAP5Y_GENINVEST'}});
assert(normalizedItapPayload.kategori_produk==='Alih status dari ITAS ke ITAP','Kanwil server payload validator canonicalizes OCR ITAP before persistence');
let kanwilDateRejected=false;try{kanwilPayloadValidator({values:{nomor_permohonan:'002',nama:'UJI',tanggal_lahir:'31/12/1980'}});}catch(e){kanwilDateRejected=/KANWIL_DATE_INVALID/.test(e.message);}
assert(kanwilDateRejected,'Kanwil server payload validator rejects ambiguous birth dates');
let impossibleKanwilDateRejected=false;try{kanwilPayloadValidator({values:{nomor_permohonan:'003',nama:'UJI',tanggal_lahir:'2026-99-99'}});}catch(e){impossibleKanwilDateRejected=/KANWIL_DATE_INVALID/.test(e.message);}
assert(impossibleKanwilDateRejected,'Kanwil server payload validator rejects impossible calendar dates');
let impossibleKanwilDateTimeRejected=false;try{kanwilPayloadValidator({values:{nomor_permohonan:'004',nama:'UJI',tanggal_permohonan:'2026-02-31T10:00'}});}catch(e){impossibleKanwilDateTimeRejected=/KANWIL_DATETIME_INVALID/.test(e.message);}
assert(impossibleKanwilDateTimeRejected,'Kanwil server payload validator rejects impossible calendar datetimes');
const kanwilCellSanitizer=new Function(kanwilPersistenceSourceSource+String.fromCharCode(10)+'return kanwilSafeCellTextV1_;')();
assert(kanwilCellSanitizer('=IMPORTXML(1)')==="'=IMPORTXML(1)",'Kanwil audit and file metadata cell text is protected from spreadsheet formula injection');
const serviceCodeCategoryCases=[
 {layanan:'CONVERSION',kategori_produk:'ITAP',expected:'Alih status dari ITAS ke ITAP'},
 {layanan:'EXTEND',kategori_produk:'ITAP',expected:'Perpanjangan ITAP'},
 {layanan:'CONVERSION',kategori_produk:'',expected:'Alih status dari ITAS ke ITAP'},
 {layanan:'EXTEND',kategori_produk:'',expected:'Perpanjangan ITAP'}
];
serviceCodeCategoryCases.forEach((test,index)=>{
 const actual=kanwilPermitContract.kanwilNormalizeProductCategoryV1_(test.kategori_produk,{layanan:test.layanan});
 assert(actual.value===test.expected,'Owner-approved service code classification case '+(index+1));
});
const kanwilAnalytics=require('./KanwilAnalyticsContract.js');
const itapCases=[
 {raw:'[TAP',context:{jenis_produk:'ITASITAP5Y_GENINVEST'},expected:'Alih status dari ITAS ke ITAP'},
 {raw:'|TAP',context:{jenis_produk:'ITAS ITAP CONVERSION'},expected:'Alih status dari ITAS ke ITAP'},
 {raw:'1TAP - PERPANJANGAN',context:{},expected:'Perpanjangan ITAP'},
 {raw:'ITAP EKS ABG',context:{},expected:'ITAP eks ABG'},
 {raw:'ITAP EKS WNI KEHILANGAN KEWARGANEGARAAN',context:{},expected:'ITAP eks WNI yang kehilangan kewarganegaraan'},
 {raw:'TAP',context:{jenis_produk:'ITAP'},expected:null}
];
itapCases.forEach((test,index)=>{const actual=kanwilPermitContract.kanwilNormalizeProductCategoryV1_(test.raw,test.context);assert(actual.value===test.expected,'ITAP OCR canonicalization case '+(index+1)+' maps correctly or remains unresolved');});
assert(JSON.stringify(kanwilPermitContract.KANWIL_ITAP_PRODUCT_CATEGORIES_V1)===JSON.stringify(['Alih status dari ITAS ke ITAP','Perpanjangan ITAP','ITAP eks ABG','ITAP eks WNI yang kehilangan kewarganegaraan']),'Kanwil ITAP product taxonomy contains exactly the four owner-approved categories');

const kanwilSampleRows=[
 {layanan:'CONVERSION',kategori_produk:'ITAP',jenis_produk:'ITASITAP5Y_GENINVEST',kebangsaan:'SAUDI ARABIA',tujuan:'INVESTMENT',posisi_permohonan:'Produk sudah Terbit',status_permohonan:'TERBIT',nama:'RAHASIA A',tanggal_lahir:'1980-01-01',no_passport:'P123',nomor_permohonan:'001',penjamin:'RAHASIA'},
 {layanan:'CONVERSION',kategori_produk:'ITAP',jenis_produk:'ITASITAP5Y_GENINVEST',kebangsaan:'SAUDI ARABIA',tujuan:'INVESTMENT',posisi_permohonan:'Produk sudah Terbit',status_permohonan:'TERBIT',nama:'RAHASIA B',tanggal_lahir:'1981-01-01',no_passport:'P456',nomor_permohonan:'002',penjamin:'RAHASIA'},
 {layanan:'EXTEND',kategori_produk:'ITAP',jenis_produk:'ITASITAP_RETIREMENT',kebangsaan:'KOREA SELATAN',tujuan:'FAMILY',posisi_permohonan:'Produk sudah Terbit',status_permohonan:'TERBIT',nama:'RAHASIA C',tanggal_lahir:'1982-01-01',no_passport:'P789',nomor_permohonan:'003',penjamin:'RAHASIA'}
];
const kanwilServiceVariantRows=[
 {layanan:'CONVERSION'}, {layanan:'CONVERSION —'}, {layanan:'CONVERSION -'},
 {layanan:'CONVERSION /'}, {layanan:'conversion (OCR)'}, {layanan:'EXTEND —'}
];
const kanwilServiceVariantCounts=kanwilAnalytics.buildKanwilAggregateV1_(kanwilServiceVariantRows).jumlahLayanan;
assert(kanwilServiceVariantCounts.length===2&&kanwilServiceVariantCounts.find(x=>x.label==='CONVERSION').count===5&&kanwilServiceVariantCounts.find(x=>x.label==='EXTEND').count===1,'Kanwil service analytics merges punctuation, separator, case, and OCR annotation variants into canonical service labels');
const kanwilProductTypeRows=[
 {jenis_produk:'V2-2D21-P)-E31'},{jenis_produk:'V2-2D21-PJ-E31'},
 {jenis_produk:'[TASITAP_SPOUSE'},{jenis_produk:'ITASITAP_SPOUSE'},
 {jenis_produk:'[TASITAP_SPOUSEIDN'},{jenis_produk:'ITASITAP_SPOUSEIDN'},
 {jenis_produk:'ITASITAPSY_CHILD'},{jenis_produk:'ITASITAPSY CHILD'},
 {jenis_produk:'ITASITAP_EMPLOYMENT ~~'},{jenis_produk:'ITASITAP_EMPLOYMENT'},
 {jenis_produk:'ITASITAP_RETIREMENT ~~'},{jenis_produk:'ITASITAP_RETIREMENT'}
];
const kanwilProductTypeCounts=kanwilAnalytics.buildKanwilAggregateV1_(kanwilProductTypeRows).jenisProduk;
assert(kanwilProductTypeCounts.length===6,'Kanwil product type aliases collapse into six canonical product types');
assert(kanwilProductTypeCounts.find(x=>x.label==='V2-2D21-PJ-E31').count===2,'Kanwil product type fixes V2-2D21-P)-E31 OCR typo');
assert(kanwilProductTypeCounts.find(x=>x.label==='ITASITAP_SPOUSE').count===2,'Kanwil product type removes erroneous leading bracket from spouse alias');
assert(kanwilProductTypeCounts.find(x=>x.label==='ITASITAP_SPOUSEIDN').count===2,'Kanwil product type removes erroneous leading bracket from spouse IDN alias');
assert(kanwilProductTypeCounts.find(x=>x.label==='ITASITAPSY CHILD').count===2,'Kanwil product type normalizes child separator');
assert(kanwilProductTypeCounts.find(x=>x.label==='ITASITAP_EMPLOYMENT').count===2,'Kanwil product type removes trailing OCR tildes from employment');
assert(kanwilProductTypeCounts.find(x=>x.label==='ITASITAP_RETIREMENT').count===2,'Kanwil product type removes trailing OCR tildes from retirement');
assert(kanwilPersistenceSourceSource.includes("key==='jenis_produk'?kanwilCanonicalProductTypeLabelV1_(row[key])"),'Kanwil workspace distribution uses canonical product type labels');
assert(kanwilPersistenceSourceSource.includes("key==='jenis_produk'?kanwilCanonicalProductTypeLabelV1_(f[key])"),'Kanwil workspace product type filters compare canonical labels');
const kanwilAggregate=kanwilAnalytics.buildKanwilAggregateV1_(kanwilSampleRows);
assert(kanwilAggregate.totalPermohonan===3,'Kanwil aggregate counts application records');
assert(kanwilAggregate.jumlahLayanan.find(x=>x.label==='CONVERSION').count===2,'Kanwil aggregate groups service counts');
assert(kanwilAggregate.kebangsaan.find(x=>x.label==='SAUDI ARABIA').count===2,'Kanwil aggregate groups nationality counts');
assert(kanwilAggregate.kategoriProduk.length===2&&kanwilAggregate.kategoriProduk.find(x=>x.label==='Alih status dari ITAS ke ITAP').count===2&&kanwilAggregate.kategoriProduk.find(x=>x.label==='Perpanjangan ITAP').count===1,'Kanwil aggregate maps CONVERSION and EXTEND service codes to their owner-approved ITAP categories');
const kanwilNationalityMatrix=kanwilAnalytics.buildKanwilNationalityItapMatrixV1_([
 {...kanwilSampleRows[0],kebangsaan:'SAUDI ARABIA',layanan:'CONVERSION'},
 {...kanwilSampleRows[1],kebangsaan:'SAUDI ARABIA',layanan:'CONVERSION'},
 {...kanwilSampleRows[2],kebangsaan:'MALAYSIA',layanan:'EXTEND'},
 {...kanwilSampleRows[2],kebangsaan:'MALAYSIA',layanan:'OTHER',kategori_produk:'UNCLASSIFIED',jenis_produk:'OTHER',tujuan:'OTHER'}
]);
assert(kanwilNationalityMatrix.rows.length===2,'Kanwil nationality matrix groups one row per normalized nationality');
assert(kanwilNationalityMatrix.rows.find(x=>x.kebangsaan==='SAUDI ARABIA').kategori['Alih status dari ITAS ke ITAP']===2,'Kanwil nationality matrix counts conversion by nationality');
assert(kanwilNationalityMatrix.rows.find(x=>x.kebangsaan==='MALAYSIA').kategori['Perpanjangan ITAP']===1,'Kanwil nationality matrix counts ITAP extension by nationality');
assert(kanwilNationalityMatrix.totals.jumlah===4&&kanwilNationalityMatrix.unclassifiedCount===1,'Kanwil nationality matrix totals include all records and report unclassified categories separately');
const kanwilTv=kanwilAnalytics.projectKanwilTvAggregateV1_(kanwilSampleRows);
const kanwilTvSerialized=JSON.stringify(kanwilTv);
assert(!['RAHASIA','P123','P456','P789','001','002','003','1980-01-01'].some(value=>kanwilTvSerialized.includes(value)),'Kanwil TV projection excludes names, passport/application numbers and dates of birth');
assert(!kanwilAnalytics.KANWIL_TV_FORBIDDEN_FIELDS_V1.some(key=>Object.prototype.hasOwnProperty.call(kanwilTv,key)),'Kanwil TV output has no forbidden personal-data fields');
assert(kanwilTv.jumlahLayanan.length===2&&kanwilTv.kategoriProduk.length===2&&kanwilTv.kebangsaan.length===2,'Kanwil TV projection includes aggregate dimensions only');
assert(kanwilAnalytics.KANWIL_TV_ALLOWED_DIMENSIONS_V1.includes('kebangsaan'),'Nationality is an approved aggregate dimension');
const kanwilWorkspaceRows=[
 {...kanwilSampleRows[0],record_state:'COMMITTED',tanggal_permohonan:'2026-11-04'},
 {...kanwilSampleRows[1],record_state:'COMMITTED',tanggal_permohonan:'2026-11-04'},
 {...kanwilSampleRows[2],record_state:'REVIEW_REQUIRED',tanggal_permohonan:'2026-11-05'},
 {...kanwilSampleRows[2],record_state:'COMMITTED',tanggal_permohonan:'2026-11-06',nomor_permohonan:''}
];
const kanwilWorkspace=kanwilAnalytics.buildKanwilWorkspaceAnalyticsV1_(kanwilWorkspaceRows,{});
assert(kanwilWorkspace.committedRecordCount===3,'Kanwil workspace analytics excludes pending and review-only records');
assert(kanwilWorkspace.harian.length===2&&kanwilWorkspace.harian[0].date==='2026-11-04','Kanwil workspace analytics builds daily trend on application date');
assert(kanwilWorkspace.bulanan.length===1&&kanwilWorkspace.bulanan[0].month==='2026-11','Kanwil workspace analytics builds monthly trend');
assert(kanwilWorkspace.kualitasData.missingRequiredFields.nomor_permohonan===1,'Kanwil workspace analytics detects missing application numbers');
assert(kanwilWorkspace.kategoriProduk.length===2&&kanwilWorkspace.kategoriProduk.find(x=>x.label==='Alih status dari ITAS ke ITAP').count===2&&kanwilWorkspace.kategoriProduk.find(x=>x.label==='Perpanjangan ITAP').count===1,'Kanwil workspace chart uses the four-category ITAP taxonomy for legacy committed records');
assert(kanwilWorkspace.kualitasData.kategoriProdukBelumTerklasifikasi===0,'Kanwil workspace quality counts unresolved ITAP categories separately');
assert(kanwilWorkspace.dateBasis==='tanggal_permohonan','Kanwil analytics declares the operational date basis');
assert(kanwilWorkspace.jumlahLayanan.find(x=>x.label==='CONVERSION').percentage===66.67,'Kanwil workspace distributions calculate percentages');
assert(kanwilWorkspace.analisisSilang.layananKebangsaan.some(x=>x.row==='CONVERSION'&&x.column==='SAUDI ARABIA'&&x.count===2),'Kanwil workspace computes service by nationality cross-tab');
assert(kanwilWorkspace.analisisSilang.layananStatus.some(x=>x.row==='CONVERSION'&&x.column==='TERBIT'&&x.count===2),'Kanwil workspace computes service by status cross-tab');
assert(kanwilWorkspace.analisisSilang.produkTujuan.some(x=>x.row==='ITASITAP5Y_GENINVEST'&&x.column==='INVESTMENT'&&x.count===2),'Kanwil workspace computes product by purpose cross-tab');

assert(!JSON.stringify(kanwilWorkspace).includes('RAHASIA A'),'Kanwil analytics response contains aggregates and quality metrics, not row-level PII');






assert(kanwilPersistenceSourceSource.includes('function inspectKanwilRecovery(batchId)'),'Kanwil exposes a protected read-only recovery inspection RPC');
assert(read('RpcManifest.js').includes("inspectKanwilRecovery:{access:'protected',permission:'backoffice.access'}"),'Kanwil recovery inspection RPC requires back-office permission');
assert(kanwilPersistenceSourceSource.includes("mode:'DRY_RUN'")&&kanwilPersistenceSourceSource.includes('mutationsApplied:false')&&kanwilPersistenceSourceSource.includes('canonicalWrites:false'),'Kanwil recovery inspection explicitly guarantees dry-run with no canonical writes');
const kanwilRecoveryBuilder=new Function('Utilities',kanwilPersistenceSourceSource+'\nreturn kanwilBuildRecoveryInspectionV1_;')({DigestAlgorithm:{SHA_256:'SHA_256'},Charset:{UTF_8:'UTF_8'},computeDigest:()=>[1,2,3]});
const recoveryBatch={batch_id:'RB1',file_count:1,record_count:2};
const recoveryFiles=[{batch_id:'RB1',file_id:'RF1'}];
const recoveryStage=[
 {batch_id:'RB1',staging_id:'RS1',file_id:'RF1',idempotency_key:'DUP',state:'COMMITTED',revision:2},
 {batch_id:'RB1',staging_id:'RS2',file_id:'MISSING-FILE',idempotency_key:'DUP',state:'REVIEW_REQUIRED',revision:1}
];
const recoveryRecords=[];
const recoveryEvents=[{event_id:'RE1',staging_id:'MISSING-STAGE',event_type:'REVIEW_APPROVE'}];
const recoveryRevisions=[{revision_id:'RV1',staging_id:'MISSING-STAGE',revision:2}];
const recoveryAudit=[{audit_id:'RA1',batch_id:'RB1',staging_id:'MISSING-STAGE'}];
const recoveryInspection=kanwilRecoveryBuilder(recoveryBatch,recoveryFiles,recoveryStage,recoveryRecords,recoveryEvents,recoveryRevisions,recoveryAudit);
assert(recoveryInspection.mode==='DRY_RUN'&&recoveryInspection.mutationsApplied===false&&recoveryInspection.canonicalWrites===false,'Kanwil recovery inspection is explicitly non-mutating');
assert(recoveryInspection.findings.some(x=>x.code==='STAGING_FILE_REFERENCE_ORPHAN'),'Kanwil recovery inspection detects orphan file references');

const recoveryEvidenceInspection=kanwilRecoveryBuilder(
 {batch_id:'RB2',file_count:1,record_count:1,source_channel:'CSV'},
 [{batch_id:'RB2',file_id:'RF2',source_file_sha256:'a'.repeat(64),parser_version:'p',source_data_row_count:2,parsed_record_count:1,source_evidence_status:'SERVER_VERIFIED_CSV',source_row_manifest_sha256:'wrong'}],
 [{batch_id:'RB2',staging_id:'RS3',file_id:'RF2',source_row_number:4,idempotency_key:'K3',state:'REVIEW_REQUIRED',revision:1}],
 [],[],[],[]);
assert(recoveryEvidenceInspection.findings.some(x=>x.code==='SOURCE_TO_PARSER_COUNT_DRIFT')&&recoveryEvidenceInspection.findings.some(x=>x.code==='SOURCE_ROW_MANIFEST_DRIFT'),'Kanwil recovery inspection detects source count and row manifest drift');

assert(recoveryInspection.findings.some(x=>x.code==='DUPLICATE_IDEMPOTENCY_KEY'),'Kanwil recovery inspection detects duplicate idempotency keys');
assert(recoveryInspection.findings.some(x=>x.code==='COMMITTED_RECORD_CARDINALITY'),'Kanwil recovery inspection detects committed staging/record inconsistency');
assert(recoveryInspection.findings.some(x=>x.code==='EVENT_STAGING_ORPHAN')&&recoveryInspection.findings.some(x=>x.code==='REVISION_STAGING_ORPHAN')&&recoveryInspection.findings.some(x=>x.code==='AUDIT_STAGING_ORPHAN'),'Kanwil recovery inspection detects orphan event, revision, and audit references');
assert(recoveryInspection.recoveryPlan.every(x=>x.automatic===false&&x.requiresOwnerApproval===true),'Kanwil recovery plan contains only owner-reviewed manual actions');


// Server-side CSV verification helper is private and is not an RPC or uploader.
const kanwilServerVerifierSource=read('KanwilServerCsvVerifier.gs');
assert(kanwilServerVerifierSource.includes('function kanwilVerifyCsvBlobV1_(')&&kanwilServerVerifierSource.includes('sourceBlob.getBytes()'),'Kanwil server verifier accepts original Blob bytes and is a private helper');
assert(!read('RpcManifest.js').includes('kanwilVerifyCsvBlobV1_:'),'Kanwil server CSV verifier is not exposed as a callable RPC');
const kanwilCrypto=require('crypto');
const kanwilServerUtilities={
  DigestAlgorithm:{SHA_256:'SHA_256'},
  computeDigest:(algorithm,bytes)=>Array.from(kanwilCrypto.createHash('sha256').update(Buffer.from(bytes.map(x=>x<0?x+256:x))).digest()).map(x=>x>127?x-256:x)
};
const kanwilServerVerify=new Function('Utilities','parseKanwilPermitCsvV1',kanwilServerVerifierSource+'\nreturn kanwilVerifyCsvBlobV1_;')(kanwilServerUtilities,kanwilPermitContract.parseKanwilPermitCsvV1);
const kanwilServerBytes=Array.from(Buffer.from(kanwilCsvSource,'utf8')).map(x=>x>127?x-256:x);
const kanwilServerBlob={getBytes:()=>kanwilServerBytes,getDataAsString:encoding=>{assert(encoding==='UTF-8','Kanwil server verifier decodes source as UTF-8');return kanwilCsvSource;}};
const kanwilServerSha=kanwilCrypto.createHash('sha256').update(Buffer.from(kanwilCsvSource,'utf8')).digest('hex');
const kanwilServerVerified=kanwilServerVerify(kanwilServerBlob,kanwilCsvParsed.sourceEvidence,kanwilServerSha);
assert(kanwilServerVerified.ok&&kanwilServerVerified.verificationStatus==='SERVER_VERIFIED_CSV','Kanwil private verifier parses original server Blob and returns server-verified CSV evidence');
assert(kanwilServerVerified.sourceFileSha256===kanwilServerSha&&kanwilServerVerified.sourceByteSize===kanwilServerBytes.length,'Kanwil server verifier computes digest and byte size from original Blob bytes');
assert(JSON.stringify(kanwilServerVerified.sourceEvidence.sourceRowNumbers)==='[2,4]','Kanwil server verifier preserves logical source row positions');
let kanwilServerHashMismatch=false;
try{kanwilServerVerify(kanwilServerBlob,kanwilCsvParsed.sourceEvidence,'0'.repeat(64));}catch(e){kanwilServerHashMismatch=/KANWIL_SOURCE_SHA256_MISMATCH/.test(e.message);}
assert(kanwilServerHashMismatch,'Kanwil server verifier rejects a browser/server source digest mismatch');
let kanwilServerParserMismatch=false;
try{kanwilServerVerify(kanwilServerBlob,{...kanwilCsvParsed.sourceEvidence,sourceDataRowCount:99},kanwilServerSha);}catch(e){kanwilServerParserMismatch=/KANWIL_BROWSER_SERVER_PARSER_MISMATCH/.test(e.message);}
assert(kanwilServerParserMismatch,'Kanwil server verifier rejects browser/server parser evidence drift');
let kanwilServerMalformedRejected=false;
try{kanwilServerVerify({getBytes:()=>[1],getDataAsString:()=>kanwilCsvSource+'\n"unterminated'},null,null);}catch(e){kanwilServerMalformedRejected=/KANWIL_SERVER_CSV_PARSE_FAILED/.test(e.message);}
assert(kanwilServerMalformedRejected,'Kanwil server verifier fails closed on malformed CSV source bytes');
const kanwilSemicolonCsvSource=kanwilCsvHeader.map((field,index)=>index===5?'APP-SEMICOLON':'').join(';');
const kanwilSemicolonParsed=kanwilPermitContract.parseKanwilPermitCsvV1(kanwilCsvHeader.join(';')+'\n'+kanwilSemicolonCsvSource,{delimiter:';'});
const kanwilSemicolonText=kanwilCsvHeader.join(';')+'\n'+kanwilSemicolonCsvSource;
const kanwilSemicolonBlob={getBytes:()=>Array.from(Buffer.from(kanwilSemicolonText,'utf8')).map(x=>x>127?x-256:x),getDataAsString:encoding=>{assert(encoding==='UTF-8','Semicolon CSV verifier decodes UTF-8');return kanwilSemicolonText;}};
const kanwilSemicolonSha=kanwilCrypto.createHash('sha256').update(Buffer.from(kanwilSemicolonText,'utf8')).digest('hex');
const kanwilSemicolonVerified=kanwilServerVerify(kanwilSemicolonBlob,kanwilSemicolonParsed.sourceEvidence,kanwilSemicolonSha);
assert(kanwilSemicolonVerified.ok&&kanwilSemicolonVerified.delimiter===';','Kanwil server CSV verifier detects the same semicolon delimiter as the browser parser');

// Kanwil OCR multiline header regression contract.
const kanwilOcrRegression=require('../tests/KanwilOcrRegression.test.js');
const kanwilRowGeometryRegression=require('../tests/KanwilRowGeometry.test.js');
assert(!!kanwilRowGeometryRegression,'Kanwil row geometry and cell integrity regression test loads');
const kanwilStagingSchema=read('KanwilStagingService.gs');
assert(kanwilStagingSchema.includes("'field_evidence_json'"),'Kanwil staging schema persists per-cell OCR evidence');
assert(kanwilStagingSchema.includes("actual.join('|')===headers.slice(0,-1).join('|')"),'Kanwil staging has an additive legacy schema migration for OCR evidence');
const kanwilPersistenceSource=read('KanwilPersistenceService.gs');
assert(kanwilPersistenceSource.includes('KANWIL_SCREENSHOT_CELL_EVIDENCE_REQUIRED'),'Screenshot staging rejects rows without complete per-cell evidence');
assert(kanwilPersistenceSource.includes('field_evidence_json:JSON.stringify({cells:fieldEvidence,rowGeometry:row.rowGeometry||null,duplicateTrace:duplicateTrace||null})'),'Screenshot staging persists per-cell evidence');
assert(kanwilEntryHtml.includes('Token OCR per kata'),'Kanwil review UI exposes each OCR token separately');
assert(kanwilEntryHtml.includes('word.confidence.toFixed(1)'),'Kanwil review UI displays per-token OCR confidence');
assert(kanwilEntryHtml.includes('word.bbox'),'Kanwil review UI displays per-token bounding boxes');
assert(kanwilEntryHtml.includes('Geometri: Y '),'Kanwil review UI displays vertical row band coordinates');
assert(kanwilEntryHtml.includes('hasPaymentDateAnchor'),'Kanwil review UI displays payment-date row anchor status');

const kanwilAnalyticsApi=kanwilPersistenceSource.includes('function getKanwilWorkspaceDataV1(filters)')&&kanwilPersistenceSource.includes("source:'KANWIL_RECORDS'")&&kanwilPersistenceSource.includes("record_state:'COMMITTED'");
assert(kanwilAnalyticsApi,'Kanwil workspace API reads finalized records and labels source/status');
const kanwilNationalityNormalizer=new Function(kanwilPersistenceSource+'\nreturn kanwilCanonicalNationalityLabelV1_;')();
assert(kanwilNationalityNormalizer('TURK')==='TURKI'&&kanwilNationalityNormalizer('Turki')==='TURKI','Kanwil OCR alias TURK merges with canonical TURKI');
assert(kanwilNationalityNormalizer(' Türkiye ')==='TURKI'&&kanwilNationalityNormalizer('TURKEY')==='TURKI','Kanwil common Turkish country-name variants merge into TURKI');
assert(kanwilNationalityNormalizer('TURKMENISTAN')==='TURKMENISTAN','Kanwil nationality normalization does not fuzzy-merge Turkmenistan into Turki');
assert(kanwilNationalityNormalizer('  TURK   REPUBLIC  ')==='TURK REPUBLIC','Kanwil server nationality normalization collapses repeated whitespace');
const kanwilNationalityAggregate=kanwilAnalytics.buildKanwilAggregateV1_([{kebangsaan:'TURK'},{kebangsaan:'TURKI'},{kebangsaan:'Türkiye'},{kebangsaan:'TURKMENISTAN'}]);
assert(kanwilNationalityAggregate.kebangsaan.length===2&&kanwilNationalityAggregate.kebangsaan.find(x=>x.label==='TURKI').count===3,'Kanwil aggregate merges OCR aliases and preserves other nationalities');
const kanwilNationalityAliasMatrix=kanwilAnalytics.buildKanwilNationalityItapMatrixV1_([{kebangsaan:'TURK'},{kebangsaan:'TURKI'}]);
assert(kanwilNationalityAliasMatrix.rows.length===1&&kanwilNationalityAliasMatrix.rows[0].kebangsaan==='TURKI'&&kanwilNationalityAliasMatrix.rows[0].jumlah===2,'Kanwil nationality matrix groups TURK and TURKI as one country');
const kanwilNationalityWorkspace=kanwilAnalytics.buildKanwilWorkspaceAnalyticsV1_([{record_state:'APPROVED',kebangsaan:'TURK'},{record_state:'COMMITTED',kebangsaan:'TURKI'}],{kebangsaan:'TURKI'});
assert(kanwilNationalityWorkspace.committedRecordCount===1,'Kanwil nationality filter includes only committed records');
assert(kanwilAnalytics.kanwilCommittedRowsV1_([{record_state:'APPROVED'},{record_state:'COMMITTED'},{record_state:'REVIEW_REQUIRED'}]).length===1,'Kanwil analytics excludes approved-but-not-committed and pending records');
assert(kanwilAnalytics.kanwilDateKey_('2026-11-04')==='2026-11-04','Kanwil analytics date parser recognizes ISO dates');
assert(kanwilAnalytics.kanwilDateKey_('not-a-date')===null,'Kanwil analytics date parser rejects invalid dates');
assert(kanwilAnalytics.kanwilCanonicalNationalityLabelV1_('  TURK   REPUBLIC  ')==='TURK REPUBLIC','Kanwil nationality canonicalizer collapses repeated whitespace');
assert(kanwilAnalytics.kanwilCanonicalNationalityLabelV1_('  TURK  ')==='TURKI','Kanwil nationality canonicalizer trims and maps OCR alias');
assert(kanwilAnalytics.kanwilSafeCsvCellV1_('=HYPERLINK("https://example.invalid")')===" '=HYPERLINK(\"https://example.invalid\")".trimStart(),'Kanwil CSV export neutralizes formula-leading text');
assert(kanwilAnalytics.kanwilSafeCsvCellV1_('  +SUM(1,1)')==="'  +SUM(1,1)",'Kanwil CSV export neutralizes whitespace-prefixed formulas');
assert(kanwilAnalytics.kanwilSafeCsvCellV1_('Indonesia')==='Indonesia'&&kanwilAnalytics.kanwilSafeCsvCellV1_(123)===123,'Kanwil CSV export preserves safe labels and numeric cells');
assert(kanwilPersistenceSource.includes("key==='layanan'?kanwilCanonicalServiceLabelV1_(row[key])"),'Kanwil workspace distribution canonicalizes service labels before counting finalized records');
assert(kanwilPersistenceSource.includes("key==='layanan'?kanwilCanonicalServiceLabelV1_(f[key])"),'Kanwil workspace service filters use the same canonical service-label contract');
const kanwilManifest=read('RpcManifest.js');
assert(kanwilManifest.includes("getKanwilWorkspaceDataV1:{access:'protected',permission:'backoffice.access'}"),'Kanwil workspace analytics RPC is explicitly protected in manifest');
assert(kanwilEntryHtml.includes('kpeFinalRecords')&&kanwilEntryHtml.includes('kpeWorkspaceKpis')&&kanwilEntryHtml.includes('<th>Aksi</th>'),'Kanwil workspace UI renders finalized records, KPI summary, and per-record actions');
assert(kanwilEntryHtml.includes('function syncKanwilPeriodControls()')&&kanwilEntryHtml.includes("kpeYearWrap:mode==='YEAR'")&&kanwilEntryHtml.includes("kpeFromWrap:mode==='CUSTOM'")&&kanwilEntryHtml.includes('syncKanwilPeriodControls();'),'Kanwil period selector synchronizes year, month, and custom date controls on change and initial render');
assert(kanwilEntryHtml.includes('.kpe [hidden]{display:none!important}'),'Kanwil period controls honor the hidden attribute despite host page CSS');
assert(kanwilEntryHtml.includes('Print/PDF output intentionally excludes the on-screen quality note and generated-attribution footer.')&&!kanwilEntryHtml.includes("html+='<p class=\"report-footnote\">Dicetak dari INTAL WEB APP"),'Kanwil PDF print output excludes quality note and generated-attribution footer');
assert(kanwilPersistenceSource.includes("!/^\\d{4}-\\d{2}$/.test(month)"),'Kanwil MONTH filter accepts canonical YYYY-MM input');
assert(kanwilPersistenceSource.includes("!/^\\d{4}$/.test(year)"),'Kanwil YEAR filter accepts four-digit year input');
assert(kanwilPersistenceSource.includes('record_revision:Number(record.current_revision||0)'),'Kanwil workspace exposes the current revision number for optimistic record correction');
assert(kanwilPersistenceSource.includes('if(existingRecordIndex>0)sheets.records.getRange(existingRecordIndex+1,1,1,recordRow.length).setValues([recordRow])'),'Approved Kanwil correction updates the existing finalized record instead of creating a duplicate');
assert(kanwilEntryHtml.includes("kanwilRpcV1('getKanwilWorkspaceDataV1',kanwilWorkspaceFilters())"),'Kanwil workspace UI calls protected finalized-record analytics API through Identity Gateway');

assert(kanwilStagingSchema.includes('function diagnoseKanwilStorageSchemaV1_()')&&kanwilStagingSchema.includes('headerMatches')&&kanwilStagingSchema.includes('canonicalWrites:false'),'Kanwil owner diagnostics report schema metadata without mutating canonical storage');

const kanwilCompleteness=new Function(kanwilPersistenceSource+'\nreturn kanwilOperationalCompletenessErrorsV1_;')();
const kanwilIncomplete=kanwilCompleteness({nomor_permohonan:'KW-1',nama:'UJI'});
assert(kanwilIncomplete.includes('REQUIRED_FIELD_MISSING: layanan')&&kanwilIncomplete.includes('REQUIRED_FIELD_MISSING: tanggal_permohonan'),'Kanwil operational completeness contract identifies missing required service and application date');
assert(kanwilCompleteness({nomor_permohonan:'KW-2',nama:'UJI',layanan:'ITAS',kategori_produk:'IZIN TINGGAL',tanggal_permohonan:'2026-12-01T09:00',kebangsaan:'TEST',jenis_produk:'ITAS',tujuan:'UJI',status_permohonan:'DIPROSES'}).length===0,'Kanwil operational completeness contract accepts a complete application payload');
assert(kanwilPersistenceSource.includes("state:intakeState")&&kanwilPersistenceSource.includes("validation_errors_json:JSON.stringify(completenessErrors)"),'Incomplete manual Kanwil intake is preserved in validation-required staging instead of silently reviewable');
assert(kanwilPersistenceSource.includes('KANWIL_REQUIRED_FIELDS_BLOCK_APPROVAL')&&kanwilPersistenceSource.includes('KANWIL_REQUIRED_FIELDS_BLOCK_COMMIT'),'Kanwil approval and commit independently block incomplete operational records');
assert(kanwilPersistenceSource.includes('correctableReviewRequired'),'Original submitter can correct any unreviewed Kanwil request without deleting or rejecting the real request');
assert(kanwilPersistenceSourceSource.includes('function cancelKanwilIncompleteEntriesV1(reason)')&&kanwilPersistenceSourceSource.includes("'OWNER_CANCEL_INCOMPLETE'")&&kanwilPersistenceSourceSource.includes("'CANCELLED'"),'Kanwil incomplete re-entry cancellation is owner-only, stateful, and audited rather than physically deleting staging evidence');
assert(kanwilPersistenceSourceSource.includes("!['REJECTED','CANCELLED'].includes(String(r[h.state]).toUpperCase())")&&kanwilPersistenceSourceSource.includes("!['REJECTED','CANCELLED'].includes(String(r[h.state]||''))"),'Cancelled Kanwil rows are excluded from active queue and duplicate blocking');
assert(kanwilRpcManifestSource.includes("cancelKanwilIncompleteEntriesV1:{access:'protected',permission:'backoffice.access'}"),'Kanwil incomplete cancellation RPC is protected');
assert(kanwilPageSource.includes('kpeCancelIncomplete')&&kanwilPageSource.includes("kanwilRpcV1('cancelKanwilIncompleteEntriesV1',reason.trim())"),'Kanwil UI exposes confirmed, reason-required incomplete cancellation through the gateway');
assert(kanwilPageSource.includes("if(type==='datetime-local')input.step='1'"),'Kanwil date-time inputs accept source timestamps containing seconds without browser step validation errors');
assert(kanwilPageSource.includes('Komposisi Jenis Kelamin')&&kanwilPageSource.includes('renderKanwilGenderChart(a.jenisKelamin)')&&kanwilPageSource.includes('kpeStatGender'),'Kanwil analytics show gender composition instead of status-permohonan split');
assert(kanwilPageSource.includes('Pilih kategori produk')&&kanwilPageSource.includes('Alih status dari ITAS ke ITAP')&&kanwilPageSource.includes('@4fe649c8b676623599a1c5eb546c81aeceb5620c/gas/')&&!kanwilPageSource.includes('@main/gas/'),'Kanwil manual form uses the four canonical ITAP categories and OCR module loader is pinned to immutable source');
assert(kanwilPageSource.includes('kanwilNormalizeProductCategoryV1_')&&kanwilPageSource.includes('ITAP_CATEGORY_NEEDS_CLASSIFICATION'),'Kanwil OCR intake normalizes ITAP variants and flags ambiguous category values for review');
assert(!kanwilPageSource.includes("renderKanwilDistribution('kpeStatProduct',a.kategoriProduk);\\n renderKanwilDistribution") ,'Kanwil workspace JavaScript contains real line breaks, not escaped literal newline tokens that break parsing');
assert(kanwilPageSource.includes('Kategori Produk')&&kanwilPageSource.includes('Jenis Produk')&&kanwilPageSource.includes('renderKanwilMonthlyChart(a.bulanan)'),'Kanwil analytics include product and monthly charts');
assert(kanwilPersistenceSourceSource.includes("status_permohonan:'TERBIT'")&&kanwilPersistenceSourceSource.includes("jenisKelamin:countBy('jenis_kelamin')")&&kanwilPersistenceSourceSource.includes("kategoriProduk:countBy('kategori_produk')"),'Kanwil analytics normalize issued status in read projection and aggregate gender/product categories');
assert(!kanwilPageSource.includes('Status Permohonan</h4><div id="kpeStatStatus"'),'Kanwil analytics no longer split counts by inconsistent status text');
assert(kanwilPersistenceSourceSource.includes('function permanentlyDeleteKanwilUatSampleV1(stagingId,reason)')&&kanwilPersistenceSourceSource.includes("'UAT-KW-2026-001'")&&kanwilPersistenceSourceSource.includes("'PEMOHON UJI KANWIL'"),'Permanent delete is restricted to the exact named UAT sample');
assert(kanwilPersistenceSourceSource.includes("'OWNER_PERMANENT_DELETE_UAT_SAMPLE'")&&kanwilPersistenceSourceSource.includes("sheets.staging.deleteRow(index+1)"),'Permanent UAT sample deletion writes an audit tombstone before deleting staging row');
assert(kanwilRpcManifestSource.includes("permanentlyDeleteKanwilUatSampleV1:{access:'protected',permission:'backoffice.access'}")&&kanwilPageSource.includes('Hapus permanen contoh UAT')&&kanwilPageSource.includes("kanwilRpcV1('permanentlyDeleteKanwilUatSampleV1',row.stagingId,reason.trim())"),'Permanent sample deletion is exposed only through protected owner action via gateway');
assert(kanwilPageSource.includes('kpe-queue-actions')&&kanwilPageSource.includes('position:sticky;top:0')&&kanwilPageSource.includes('id="kpeQueueTable"'),'Kanwil owner cancellation action is pinned visibly inside the scrollable queue header');

assert(kanwilPersistenceSource.includes('kanwilOperationalCompletenessErrorsV1_(JSON.parse(String(r[h.normalized_values_json]||\'{}\')))'),'Kanwil queue exposes required-field gaps for legacy pending rows');
assert(kanwilEntryHtml.includes("row.state==='REVIEW_REQUIRED'&&row.validationErrors&&row.validationErrors.length")&&kanwilEntryHtml.includes("textContent='Lengkapi data'"),'Legacy incomplete pending requests expose a correction action instead of approval');

assert(kanwilPersistenceSourceSource.includes("classification=match.samePayload?'IDENTICAL_PAYLOAD'")&&kanwilPersistenceSourceSource.includes("'POSSIBLE_DOCUMENT_REVISION'")&&kanwilPersistenceSourceSource.includes("'SAME_NUMBER_DIFFERENT_DATA'"),'Kanwil duplicate classifier distinguishes identical payload, possible document revision, and different data');
assert(kanwilPersistenceSourceSource.includes('duplicateTrace,'),'Kanwil duplicate queue exposes trace metadata from persisted evidence');
assert(kanwilPersistenceSourceSource.includes('function resolveKanwilDuplicateV1(stagingId,resolution,reason)')&&kanwilPersistenceSourceSource.includes("'DUPLICATE_RESOLUTION'"),'Kanwil duplicate resolution is audited with actor and reason without changing application state');
assert(kanwilRpcManifestSource.includes('resolveKanwilDuplicateV1:{access:\'protected\',permission:\'backoffice.access\'}'),'Kanwil duplicate resolution RPC is protected');
assert(kanwilPageSource.includes('function resolveKanwilDuplicate(stagingId)')&&kanwilPageSource.includes("kanwilRpcV1('resolveKanwilDuplicateV1',stagingId,resolution,reason.trim())"),'Kanwil UI provides audited duplicate resolution through gateway');

assert(kanwilPersistenceSourceSource.includes("if(!duplicateTrace&&storedErrors.includes('DUPLICATE_APPLICATION_NUMBER_EXISTING'))")&&kanwilPersistenceSourceSource.includes("const original=values.slice(1).find(candidate=>"),'Kanwil queue derives duplicate trace for pre-existing duplicate staging rows without mutating storage');

assert(kanwilPersistenceSourceSource.includes("existingRecordIndex>0?'REVISE_APPROVE'")&&kanwilPersistenceSourceSource.includes("existingRecordIndex>0?'REVISE_COMMIT'")&&kanwilPersistenceSourceSource.includes("kanwilAppendEventV1_(sheets,recordId,id,approvalEvent,state,'APPROVED'")&&kanwilPersistenceSourceSource.includes("kanwilAppendEventV1_(sheets,recordId,id,commitEvent,'APPROVED','COMMITTED'"),'Kanwil original approval and committed-record correction are finalized atomically with distinct audit events');
assert(kanwilPersistenceSourceSource.includes("!['REJECTED','CANCELLED'].includes(String(r[h.state]).toUpperCase())"),'Rejected and owner-cancelled Kanwil submissions are excluded from the active queue but retained in staging/audit');
assert(kanwilPageSource.includes('Lihat riwayat penolakan')&&kanwilPageSource.includes("state:kanwilShowRejected?'REJECTED':''"),'Kanwil UI separates active requests from retained rejection history');
assert(kanwilPageSource.includes('berhasil masuk KANWIL_RECORDS')&&kanwilPageSource.includes('loadKanwilWorkspace();'),'Kanwil approval confirms final record creation and refreshes final table and analytics');


/* P0 GIS coordinate validation: blank/null and out-of-range values never coerce to 0,0. */
const officeCoordinateSource=read('OfficeReferenceService.gs');
const officeCoordinateApi=new Function(officeCoordinateSource+'\nreturn {parseOfficeCoordinate_};')();
assert(officeCoordinateApi.parseOfficeCoordinate_(null,-90,90)===null,'Null latitude remains null');
assert(officeCoordinateApi.parseOfficeCoordinate_('',-180,180)===null,'Blank longitude remains null');
assert(officeCoordinateApi.parseOfficeCoordinate_('not-a-coordinate',-90,90)===null,'Malformed coordinate remains null');
assert(officeCoordinateApi.parseOfficeCoordinate_(91,-90,90)===null,'Out-of-range latitude is rejected');
assert(officeCoordinateApi.parseOfficeCoordinate_(181,-180,180)===null,'Out-of-range longitude is rejected');
assert(officeCoordinateApi.parseOfficeCoordinate_(-6.9,-90,90)===-6.9,'Valid latitude is preserved');
assert(officeCoordinateApi.parseOfficeCoordinate_(0,-180,180)===0,'Equator/prime-meridian zero remains a valid numeric coordinate');
assert(officeCoordinateApi.parseOfficeCoordinate_(false,-90,90)===null,'Boolean values cannot masquerade as zero coordinates');
const publicTvCoordinateSource=read('PublicTvService.gs');
const publicTvCoordinateApi=new Function(publicTvCoordinateSource+'\nreturn {sanitizePublicTvMap_};')();
const publicMapCoordinates=publicTvCoordinateApi.sanitizePublicTvMap_({markers:[
  {kantor_imigrasi:'NULL',latitude:null,longitude:'',total:0,metricValue:0,rows:0},
  {kantor_imigrasi:'INVALID',latitude:91,longitude:181,total:0,metricValue:0,rows:0},
  {kantor_imigrasi:'VALID',latitude:-6.9,longitude:107.6,total:1,metricValue:1,rows:1}
]});
assert(publicMapCoordinates.markers[0].latitude===null&&publicMapCoordinates.markers[0].longitude===null,'Public TV preserves missing coordinates as null');
assert(publicMapCoordinates.markers[1].latitude===null&&publicMapCoordinates.markers[1].longitude===null,'Public TV rejects out-of-range coordinates');
assert(publicMapCoordinates.markers[2].latitude===-6.9&&publicMapCoordinates.markers[2].longitude===107.6,'Public TV preserves valid coordinates');

/* P0 backup finalization: no snapshot is COMPLETE before durable final audit. */
const backupFinalizerSource=read('BackupService.gs');
const passportBackupFinalizerSource=read('PassportGovernanceService.gs');
assert(backupFinalizerSource.indexOf("appendAudit_('BACKUP_SNAPSHOT_FINALIZE'")<backupFinalizerSource.indexOf("setSnapshotManifestStatusV1_(x.manifest,'COMPLETE')"),'Snapshot manifest cannot become COMPLETE before final audit succeeds');
assert(backupFinalizerSource.includes("['status','AUDIT_PENDING']")&&backupFinalizerSource.includes('finalizeSnapshotCreationV1_({manifest,backupId'),'Residence snapshots remain unverified until audit finalization');
assert((passportBackupFinalizerSource.match(/\['status','AUDIT_PENDING'\]/g)||[]).length===2,'Both Passport snapshot creators start in AUDIT_PENDING');
assert((passportBackupFinalizerSource.match(/finalizeSnapshotCreationV1_\(/g)||[]).length===2,'Both Passport snapshot creators use the shared audit finalizer');
function snapshotFinalizeFixture(options){
  const state=[['key','value'],['status','AUDIT_PENDING']],auditEvents=[];
  let trashed=false;
  const manifest={
    getDataRange:()=>({getValues:()=>state}),
    getRange:(row,column)=>({setValue:value=>{
      if(options&&options.failComplete&&value==='COMPLETE')throw new Error('MANIFEST_FINALIZE_FAILED');
      state[row-1][column-1]=value;
    }})
  };
  const api=new Function('appendAudit_','DriveApp','SpreadsheetApp',backupFinalizerSource+'\nreturn finalizeSnapshotCreationV1_;')(
    (action,dataset,snapshot,count,status,details)=>{
      auditEvents.push({action,status,details,manifestStatus:state[1][1]});
      if(options&&options.failAudit&&action==='BACKUP_SNAPSHOT_CREATE')throw new Error('AUDIT_WRITE_FAILED');
      if(options&&options.failFinalAudit&&action==='BACKUP_SNAPSHOT_FINALIZE'&&status==='SUCCESS')throw new Error('FINAL_AUDIT_WRITE_FAILED');
    },
    {getFileById:()=>({setTrashed:()=>{if(options&&options.failTrash)throw new Error('TRASH_FAILED');trashed=true;}})},
    {flush:()=>{}}
  );
  return {run:()=>api({manifest,backupId:'snapshot-test-id',datasetKey:'TEST',snapshotId:'snapshot-id',rowCount:1,details:{}}),state,trashed:()=>trashed,auditEvents};
}
const snapshotFinalizeOk=snapshotFinalizeFixture({});
snapshotFinalizeOk.run();
assert(snapshotFinalizeOk.state[1][1]==='COMPLETE'&&!snapshotFinalizeOk.trashed(),'Snapshot completes only after creation and finalization audit events succeed');
assert(snapshotFinalizeOk.auditEvents[0].status==='PENDING_FINALIZATION'&&snapshotFinalizeOk.auditEvents[1].status==='SUCCESS','Snapshot audit distinguishes prepared creation from completed finalization');
assert(snapshotFinalizeOk.auditEvents[1].manifestStatus==='FINALIZING','Finalization audit is written while manifest remains non-COMPLETE');
const snapshotAuditFailure=snapshotFinalizeFixture({failAudit:true});
let snapshotAuditRollback=false;try{snapshotAuditFailure.run();}catch(e){snapshotAuditRollback=e.message==='SNAPSHOT_AUDIT_FAILED_ROLLED_BACK';}
assert(snapshotAuditRollback&&snapshotAuditFailure.trashed()&&snapshotAuditFailure.state[1][1]==='AUDIT_FAILED_RECONCILIATION_REQUIRED','Creation audit failure invalidates and trashes the artifact');
const snapshotAuditOrphan=snapshotFinalizeFixture({failAudit:true,failTrash:true});
let snapshotReconciliationRequired=false;try{snapshotAuditOrphan.run();}catch(e){snapshotReconciliationRequired=e.message==='SNAPSHOT_AUDIT_FAILED_RECONCILIATION_REQUIRED:snapshot-test-id';}
assert(snapshotReconciliationRequired&&!snapshotAuditOrphan.trashed()&&snapshotAuditOrphan.state[1][1]==='AUDIT_FAILED_RECONCILIATION_REQUIRED','Failed cleanup returns an explicit reconciliation identity');
const snapshotManifestFailure=snapshotFinalizeFixture({failComplete:true});
let snapshotFinalizeRollback=false;try{snapshotManifestFailure.run();}catch(e){snapshotFinalizeRollback=e.message==='SNAPSHOT_FINALIZE_FAILED_ROLLED_BACK';}
assert(snapshotFinalizeRollback&&snapshotManifestFailure.trashed()&&snapshotManifestFailure.state[1][1]==='FINALIZATION_FAILED_RECONCILIATION_REQUIRED','Manifest finalization failure invalidates and rolls back the artifact');
const snapshotFinalAuditFailure=snapshotFinalizeFixture({failFinalAudit:true});
let snapshotFinalAuditRollback=false;try{snapshotFinalAuditFailure.run();}catch(e){snapshotFinalAuditRollback=e.message==='SNAPSHOT_FINAL_AUDIT_FAILED_ROLLED_BACK';}
assert(snapshotFinalAuditRollback&&snapshotFinalAuditFailure.trashed()&&snapshotFinalAuditFailure.state[1][1]==='FINAL_AUDIT_FAILED_RECONCILIATION_REQUIRED','Final audit failure invalidates and rolls back the artifact');
const snapshotFinalAuditOrphan=snapshotFinalizeFixture({failFinalAudit:true,failTrash:true});
let snapshotFinalAuditReconciliation=false;try{snapshotFinalAuditOrphan.run();}catch(e){snapshotFinalAuditReconciliation=e.message==='SNAPSHOT_FINAL_AUDIT_FAILED_RECONCILIATION_REQUIRED:snapshot-test-id';}
assert(snapshotFinalAuditReconciliation&&!snapshotFinalAuditOrphan.trashed()&&snapshotFinalAuditOrphan.state[1][1]==='FINAL_AUDIT_FAILED_RECONCILIATION_REQUIRED','Final audit and cleanup failures expose a reconciliation identity');

/* Browser GIS renderers must not turn null coordinates back into 0,0. */
const tvMapClientSource=read('tv.html');
const tvMobileClientSource=read('tv-mobile.html');
const workspaceMapClientSource=read('index.html');
assert(tvMapClientSource.includes('function validMapCoordinate(value,min,max)')&&tvMapClientSource.includes('value===null||(typeof value===\'number\''),'INTAL TV accepts explicitly missing coordinates without numeric coercion');
assert(tvMapClientSource.includes("typeof m.latitude!=='number'")&&tvMapClientSource.includes('const lat=m.latitude,lng=m.longitude'),'INTAL TV skips invalid map markers without Number(null) coercion');
assert(tvMobileClientSource.includes("typeof p.latitude==='number'")&&tvMobileClientSource.includes("typeof p.longitude==='number'") ,'INTAL TV Mobile excludes service points without verified numeric coordinates');
assert(tvMobileClientSource.includes("const lat=p.latitude,lng=p.longitude;if(typeof lat!=='number'") ,'INTAL TV Mobile skips null GIS markers instead of placing them at 0,0');
assert(workspaceMapClientSource.includes("if(typeof m.latitude!=='number'")&&workspaceMapClientSource.includes("typeof m.longitude!=='number'"),'Back-office GIS skips null coordinates instead of coercing them to 0,0');

/* Canonical import rollback contract: remove only the exact tail rows owned by the failed batch. */
const importRollbackSource=read('ImportService.gs');
assert(importRollbackSource.includes(",'PENDING',check.errors.slice(0,10)")&&importRollbackSource.includes("auditCommitted?'IMPORT_ROLLBACK':'IMPORT_COMMIT_FAILED'"),'Canonical import records a pending batch and a compensating failure/rollback audit');
assert(importRollbackSource.includes('IMPORT_COMMIT_RECONCILIATION_REQUIRED:')&&importRollbackSource.includes('IMPORT_COMMIT_FAILED_ROLLED_BACK:'),'Canonical import distinguishes reconciled rollback from operator-required reconciliation');
const importRollbackApi=new Function('SpreadsheetApp',importRollbackSource+'\nreturn rollbackImportRowsV1_;')({flush:()=>{}});
function importRollbackSheet(initialRows){
  const state=initialRows.map(row=>row.slice());
  return {
    state,
    getLastRow:()=>state.length,
    getRange:(start,column,count,width)=>({getValues:()=>state.slice(start-1,start-1+count).map(row=>row.slice(column-1,column-1+width))}),
    deleteRows:(start,count)=>state.splice(start-1,count)
  };
}
const importRollbackExpected=[['2026-01','KANIM A',1,1],['2026-02','KANIM B',2,2]];
const importRollbackOkSheet=importRollbackSheet([['periode','kantor_imigrasi','measure','total'],...importRollbackExpected]);
const importRollbackResult=importRollbackApi(importRollbackOkSheet,2,importRollbackExpected);
assert(importRollbackResult.ok&&importRollbackResult.removedRows===2&&importRollbackOkSheet.state.length===1,'Failed import rollback removes the exact rows written by its batch');
const importRollbackMismatchSheet=importRollbackSheet([['periode','kantor_imigrasi','measure','total'],['2026-01','OTHER OFFICE',1,1]]);
let importRollbackMismatch=false;
try{importRollbackApi(importRollbackMismatchSheet,2,[importRollbackExpected[0]]);}catch(e){importRollbackMismatch=e.message==='IMPORT_ROLLBACK_DATA_MISMATCH';}
assert(importRollbackMismatch&&importRollbackMismatchSheet.state.length===2,'Rollback refuses to delete rows when the tail no longer matches the failed batch');
const importRollbackRangeSheet=importRollbackSheet([['periode','kantor_imigrasi','measure','total'],...importRollbackExpected,['2026-03','KANIM C',3,3]]);
let importRollbackRangeConflict=false;
try{importRollbackApi(importRollbackRangeSheet,2,importRollbackExpected);}catch(e){importRollbackRangeConflict=e.message==='IMPORT_ROLLBACK_RANGE_CHANGED';}
assert(importRollbackRangeConflict&&importRollbackRangeSheet.state.length===4,'Rollback refuses to delete rows beyond its exact batch range');

/* Imported text is denied when it can be interpreted as a spreadsheet formula. */
const importFormulaSource=read('ImportService.gs');
const importFormulaApi=new Function(importFormulaSource+'\nreturn {assertImportCellSafeV1_};')();
['=1+1',' +SUM(A1:A2)','-1+1','@IMPORTXML("x")','\uFEFF=HYPERLINK("x")'].forEach((value,index)=>{
  let rejected=false;
  try{importFormulaApi.assertImportCellSafeV1_(value,'field_'+index);}catch(e){rejected=String(e.message).indexOf('IMPORT_FORMULA_INJECTION_BLOCKED:')===0;}
  assert(rejected,'Import formula injection is rejected for payload '+index);
});
assert(importFormulaApi.assertImportCellSafeV1_('KANTOR IMIGRASI KELAS I TPI BANDUNG','kantor_imigrasi')===undefined,'Ordinary imported text remains unchanged');
assert(importFormulaApi.assertImportCellSafeV1_(-1,'numeric_value')===undefined,'Numeric values are not mistaken for formula text');

/* Sensitive Kanwil read audit records counts/filter presence, never raw PII or search terms. */
const kanwilSensitiveReadSource=read('KanwilPersistenceService.gs');
let kanwilReadAuditEvent=null;
const kanwilSensitiveReadApi=new Function('appendAudit_',kanwilSensitiveReadSource+'\nreturn kanwilAuditSensitiveReadV1_;')(
  (...args)=>{kanwilReadAuditEvent=args;}
);
kanwilSensitiveReadApi('KANWIL_RECORDS',10,30,{periodMode:'MONTH',periodMonth:'2026-11',search:'NAMA RAHASIA 123456789',nama:'NAMA RAHASIA',page:2,limit:10});
assert(kanwilReadAuditEvent&&kanwilReadAuditEvent[0]==='KANWIL_SENSITIVE_READ'&&kanwilReadAuditEvent[1]==='KANWIL_RECORDS','Kanwil sensitive read emits a central audit event');
assert(kanwilReadAuditEvent[3]===10&&kanwilReadAuditEvent[4]==='SUCCESS','Kanwil sensitive read audit records returned-row count and success');
const kanwilReadAuditDetails=JSON.parse(kanwilReadAuditEvent[5]);
assert(kanwilReadAuditDetails.returnedRows===10&&kanwilReadAuditDetails.totalRows===30&&kanwilReadAuditDetails.searchApplied===true,'Kanwil read audit records aggregate counts and search presence');
assert(!kanwilReadAuditEvent[5].includes('NAMA RAHASIA')&&!kanwilReadAuditEvent[5].includes('123456789'),'Kanwil read audit never stores raw names, passport values, or search terms');
assert(kanwilSensitiveReadSource.includes("kanwilAuditSensitiveReadV1_('KANWIL_STAGING',rows.length,rows.length,f)")&&kanwilSensitiveReadSource.includes("kanwilAuditSensitiveReadV1_('KANWIL_RECORDS',pageRows.length,filtered.length,f)"),'Both Kanwil staging and committed-record read endpoints audit PII access');
