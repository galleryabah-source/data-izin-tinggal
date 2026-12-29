/**
 * Read-only Workspace identity probe for controlled UAT.
 *
 * Safety boundary:
 * - Uses only UAT-specific Script Properties and a synthetic UAT spreadsheet.
 * - Never calls canonical getDb_(), getCurrentUser_(), or production services.
 * - Does not mutate Sheets, Script Properties, Drive, or application data.
 * - Production enforcement and canonical deployment settings are untouched.
 */
function getWorkspaceIdentityUatProbeV1(){
  const storageContext=identityGatewayStorageContextV1_();
  if(storageContext.environment!=='UAT')throw new Error('WORKSPACE_IDENTITY_PROBE_UAT_ONLY');
  const identity=resolveWorkspaceIdentityUatPrincipalV1_();
  const spreadsheetId=resolveWorkspaceIdentityUatSpreadsheetIdV1_();
  let spreadsheet;
  try{
    spreadsheet=SpreadsheetApp.openById(spreadsheetId);
  }catch(error){
    throw new Error('UAT_STORAGE_UNAVAILABLE');
  }
  if(!spreadsheet)throw new Error('UAT_STORAGE_UNAVAILABLE');

  let role='';
  try{
  const usersSheet=spreadsheet.getSheetByName('USERS');
  const permissionsSheet=spreadsheet.getSheetByName('PERMISSIONS');
  if(!usersSheet||!permissionsSheet)throw new Error('UAT_FIXTURE_SCHEMA_INVALID');

  const users=usersSheet.getDataRange().getValues();
  const userHeaders=users[0]||[];
  const userIndex=Object.fromEntries(userHeaders.map((value,index)=>[String(value).trim(),index]));
  ['email','status','role'].forEach(key=>{
    if(!Object.prototype.hasOwnProperty.call(userIndex,key))throw new Error('UAT_FIXTURE_SCHEMA_INVALID');
  });
  const matches=users.slice(1).filter(row=>
    String(row[userIndex.email]||'').trim().toLowerCase()===identity.email
  );
  if(matches.length!==1)throw new Error('UNAUTHENTICATED');
  const user=matches[0];
  if(String(user[userIndex.status]||'').trim().toUpperCase()!=='ACTIVE')throw new Error('UNAUTHENTICATED');
  role=String(user[userIndex.role]||'').trim().toUpperCase();
  if(!role)throw new Error('UNAUTHENTICATED');

  const permissions=permissionsSheet.getDataRange().getValues();
  const permissionHeaders=permissions[0]||[];
  const permissionIndex=Object.fromEntries(permissionHeaders.map((value,index)=>[String(value).trim(),index]));
  if(!Object.prototype.hasOwnProperty.call(permissionIndex,'role')||
     !Object.prototype.hasOwnProperty.call(permissionIndex,'permission')){
    throw new Error('UAT_FIXTURE_SCHEMA_INVALID');
  }
  const permitted=permissions.slice(1).some(row=>
    String(row[permissionIndex.role]||'').trim().toUpperCase()===role&&
    String(row[permissionIndex.permission]||'').trim()==='workspace.uat.probe'
  );
  if(!permitted)throw new Error('FORBIDDEN');
  }catch(error){
    const code=String(error&&error.message||'');
    if(['UNAUTHENTICATED','FORBIDDEN','UAT_FIXTURE_SCHEMA_INVALID'].includes(code))throw error;
    throw new Error('UAT_STORAGE_UNAVAILABLE');
  }

  return {
    authenticated:true,
    principal:maskWorkspaceUatEmailV1_(identity.email),
    role:role,
    domain:identity.domain,
    storageAccessible:true,
    correlationId:Utilities.getUuid(),
    checkedAt:Utilities.formatDate(new Date(),'Asia/Jakarta',"yyyy-MM-dd'T'HH:mm:ssXXX")
  };
}
function resolveWorkspaceIdentityUatPrincipalV1_(){
  const email=String(Session.getActiveUser().getEmail()||'').trim().toLowerCase();
  if(!email||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw new Error('UNAUTHENTICATED');
  const properties=PropertiesService.getScriptProperties();
  const rawDomains=String(properties.getProperty('INTAL_WORKSPACE_UAT_ALLOWED_DOMAINS')||'').trim();
  const domains=rawDomains.split(/[;,\s]+/).map(value=>value.trim().toLowerCase().replace(/^@/,'')).filter(Boolean);
  if(!domains.length)throw new Error('WORKSPACE_UAT_DOMAIN_POLICY_MISSING');
  const domain=email.slice(email.lastIndexOf('@')+1);
  if(!domains.includes(domain))throw new Error('UNAUTHENTICATED');
  return {email:email,domain:domain};
}
function resolveWorkspaceIdentityUatSpreadsheetIdV1_(){
  const storageContext=identityGatewayStorageContextV1_();
  if(storageContext.environment!=='UAT'||!storageContext.spreadsheetId){
    throw new Error('WORKSPACE_IDENTITY_PROBE_UAT_ONLY');
  }
  return String(storageContext.spreadsheetId);
}
function maskWorkspaceUatEmailV1_(email){
  const parts=String(email||'').split('@');
  if(parts.length!==2)return '';
  const local=parts[0];
  return (local?local.charAt(0)+'***':'***')+'@'+parts[1];
}
