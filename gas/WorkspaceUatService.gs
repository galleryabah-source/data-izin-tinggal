/**
 * Narrow, read-only Workspace identity probe for the dedicated UAT deployment.
 * Never uses canonical getDb_(), SPREADSHEET_ID, or production identity flags.
 */
function resolveWorkspaceUatPrincipal_(){
  let email='';
  try{email=String(Session.getActiveUser().getEmail()||'').trim().toLowerCase();}catch(e){}
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw new Error('UNAUTHENTICATED');
  const props=PropertiesService.getScriptProperties();
  const raw=String(props.getProperty('INTAL_WORKSPACE_UAT_ALLOWED_DOMAINS')||'').trim();
  const domains=raw.split(/[;,\s]+/).map(x=>x.trim().toLowerCase().replace(/^@/,'')).filter(Boolean);
  if(!domains.length)throw new Error('WORKSPACE_UAT_DOMAIN_POLICY_MISSING');
  const domain=email.slice(email.lastIndexOf('@')+1);
  if(!domains.includes(domain))throw new Error('UNAUTHENTICATED');
  return {email,domain};
}
function getWorkspaceUatSpreadsheet_(){
  const props=PropertiesService.getScriptProperties();
  const id=String(props.getProperty('INTAL_WORKSPACE_UAT_SPREADSHEET_ID')||'').trim();
  const canonicalId=String(props.getProperty('SPREADSHEET_ID')||'').trim();
  if(!id||id===canonicalId)throw new Error('WORKSPACE_UAT_STORAGE_NOT_CONFIGURED');
  try{return SpreadsheetApp.openById(id);}catch(e){throw new Error('WORKSPACE_UAT_STORAGE_UNAVAILABLE');}
}
function resolveWorkspaceUatUser_(ss,email){
  const usersSheet=ss.getSheetByName('USERS');
  const permissionsSheet=ss.getSheetByName('PERMISSIONS');
  if(!usersSheet||!permissionsSheet)throw new Error('WORKSPACE_UAT_SCHEMA_INVALID');
  const users=usersSheet.getDataRange().getValues();
  if(!users.length)throw new Error('UNAUTHENTICATED');
  const uh=Object.fromEntries(users[0].map((v,i)=>[String(v).trim(),i]));
  if(!['email','status','role'].every(k=>Number.isInteger(uh[k])))throw new Error('WORKSPACE_UAT_SCHEMA_INVALID');
  const matches=users.slice(1).filter(r=>String(r[uh.email]||'').trim().toLowerCase()===email);
  if(matches.length!==1||String(matches[0][uh.status]||'').trim().toUpperCase()!=='ACTIVE')throw new Error('UNAUTHENTICATED');
  const role=String(matches[0][uh.role]||'').trim().toUpperCase();
  if(!role)throw new Error('UNAUTHENTICATED');
  const permissions=permissionsSheet.getDataRange().getValues();
  if(!permissions.length)throw new Error('FORBIDDEN');
  const allowed=permissions.slice(1).some(r=>String(r[0]||'').trim().toUpperCase()===role&&String(r[1]||'').trim()==='workspace.uat.probe');
  if(!allowed)throw new Error('FORBIDDEN');
  return {role};
}
function maskWorkspaceUatPrincipal_(email){
  const parts=String(email||'').split('@');
  if(parts.length!==2)return '';
  return (parts[0].slice(0,1)||'*')+'***@'+parts[1];
}
function getWorkspaceUatIdentityProbeV1(){
  const identity=resolveWorkspaceUatPrincipal_();
  const ss=getWorkspaceUatSpreadsheet_();
  const user=resolveWorkspaceUatUser_(ss,identity.email);
  return {authenticated:true,principal:maskWorkspaceUatPrincipal_(identity.email),role:user.role,domain:identity.domain,uatSpreadsheetAccessible:true,correlationId:Utilities.getUuid()};
}
