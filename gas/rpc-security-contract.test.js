'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const gasDir = __dirname;
const sources = new Map(fs.readdirSync(gasDir).filter(n => n.endsWith('.gs')).map(n => [n, fs.readFileSync(path.join(gasDir,n),'utf8')]));

function stripComments(s) {
  let o='', state='code', q='';
  for(let i=0;i<s.length;i++){
    const c=s[i],n=s[i+1];
    if(state==='line'){if(c==='\n'){state='code';o+='\n';}else o+=' ';continue;}
    if(state==='block'){if(c==='*'&&n==='/'){o+='  ';i++;state='code';}else o+=c==='\n'?'\n':' ';continue;}
    if(state==='str'){o+=c;if(c==='\\'){if(i+1<s.length)o+=s[++i];continue;}if(c===q)state='code';continue;}
    if(c==='/'&&n==='/'){o+='  ';i++;state='line';continue;}
    if(c==='/'&&n==='*'){o+='  ';i++;state='block';continue;}
    if(c==="'"||c==='"'||c.charCodeAt(0)===96){q=c;state='str';}
    o+=c;
  }
  return o;
}
function stripStrings(s){
  let out='',state='code',quote='',inClass=false;
  for(let i=0;i<s.length;i++){
    const c=s[i],n=s[i+1];
    if(state==='string'){
      if(c==='\\'){out+=' ';if(i+1<s.length){out+=s[i+1]==='\\n'?'\\n':' ';i++;}continue;}
      if(c===quote)state='code';
      out+=c==='\\n'?'\\n':' ';continue;
    }
    if(state==='regex'){
      if(c==='\\'){out+=' ';if(i+1<s.length){out+=s[i+1]==='\\n'?'\\n':' ';i++;}continue;}
      if(c==='[')inClass=true;else if(c===']')inClass=false;else if(c==='/'&&!inClass)state='code';
      out+=c==='\\n'?'\\n':' ';continue;
    }
    if(c==="'"||c==='"'||c.charCodeAt(0)===96){quote=c;state='string';out+=' ';continue;}
    if(c==='/'){
      const prefix=s.slice(0,i).trimEnd(),previous=prefix.slice(-1);
      const regexCanStart="=(:,;!?{[|&".includes(previous)||["return","throw","case","delete","void","typeof","instanceof","in","of","yield","await"].some(keyword=>prefix.endsWith(keyword));
      if(regexCanStart){state='regex';inClass=false;out+=' ';continue;}
    }
    out+=c;
  }
  return out;
}
function bodyAt(s,start){
  let d=0,state='code',q='',inClass=false;
  for(let i=start;i<s.length;i++){
    const c=s[i],n=s[i+1];
    if(state==='line'){if(c==='\n')state='code';continue;}
    if(state==='block'){if(c==='*'&&n==='/'){i++;state='code';}continue;}
    if(state==='str'){if(c==='\\'){i++;continue;}if(c===q)state='code';continue;}
    if(state==='regex'){
      if(c==='\\'){i++;continue;}
      if(c==='[')inClass=true;else if(c===']')inClass=false;else if(c==='/'&&!inClass)state='code';
      continue;
    }
    if(c==='/'&&n==='/'){i++;state='line';continue;}
    if(c==='/'&&n==='*'){i++;state='block';continue;}
    if(c==="'"||c==='"'||c.charCodeAt(0)===96){q=c;state='str';continue;}
    if(c==='/'){
      const prefix=s.slice(0,i).trimEnd();
      const previous=prefix.slice(-1);
      const regexCanStart="=(:,;!?{[|&".includes(previous)||["return","throw","case","delete","void","typeof","instanceof","in","of","yield","await"].some(keyword=>prefix.endsWith(keyword));
      if(regexCanStart){
        state='regex';inClass=false;continue;
      }
    }
    if(c==='{')d++;
    if(c==='}'&&--d===0)return s.slice(start+1,i);
  }
  throw new Error('Unbalanced function body');
}
function extract(s){
  const clean=stripComments(s),out=new Map(),re=/^function\s+([A-Za-z_$][\w$]*)\s*\(/gm;
  let m;
  while((m=re.exec(clean))!==null){
    let i=re.lastIndex,p=1,state='code',q='';
    for(;i<clean.length&&p>0;i++){
      const c=clean[i];
      if(state==='str'){if(c==='\\'){i++;continue;}if(c===q)state='code';continue;}
      if(c==="'"||c==='"'||c.charCodeAt(0)===96){q=c;state='str';continue;}
      if(c==='(')p++;if(c===')')p--;
    }
    const b=clean.indexOf('{',i);
    assert.notEqual(b,-1,'Function has opening brace: '+m[1]);
    try{out.set(m[1],bodyAt(s,b));}catch(error){throw new Error('Function body parser failed for '+m[1]+': '+error.message);}
  }
  return out;
}
const funcs=new Map();
for(const [file,src] of sources)for(const [name,body] of extract(src)){
  assert(!funcs.has(name),'Unique function declaration: '+name);
  funcs.set(name,{file,body:stripComments(body)});
}
const manifest=require('./RpcManifest.js').RPC_MANIFEST_V1;
const gatewaySource=sources.get('IdentityGatewayCore.gs')||'';
const dispatcherStart=gatewaySource.indexOf('function identityGatewayDispatchRpcV1(');
const handlerStart=gatewaySource.indexOf('const handlers = Object.freeze({',dispatcherStart);
const handlerEnd=gatewaySource.indexOf('  });',handlerStart);
assert(dispatcherStart>=0&&handlerStart>dispatcherStart&&handlerEnd>handlerStart,'Gateway dispatcher has a static handler registry');
const dispatcherSource=gatewaySource.slice(handlerStart,handlerEnd);
const dispatchedNames=[...dispatcherSource.matchAll(/^\s{4}([A-Za-z_$][\w$]*):function/gm)].map(match=>match[1]).sort();
const expectedDispatchedNames=Object.keys(manifest).filter(name=>!['gateway_dispatch','web_entrypoint','uat_protected'].includes(manifest[name].access)).sort();
assert.deepEqual(dispatchedNames,expectedDispatchedNames,'Static gateway handlers exactly cover every dispatchable manifest RPC');
const codeSource=fs.readFileSync(path.join(gasDir,'Code.gs'),'utf8');
assert(codeSource.includes('setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT)'),'Web app uses the default restrictive HtmlService frame policy');
assert(!codeSource.includes('XFrameOptionsMode.ALLOWALL'),'Web app does not permit arbitrary third-party iframe embedding');
const indexSource=fs.readFileSync(path.join(gasDir,'index.html'),'utf8');
const publicListStart=indexSource.indexOf('const INTAL_GATEWAY_PUBLIC_RPC_V1');
const publicListEnd=indexSource.indexOf('));',publicListStart);
assert(publicListStart>=0&&publicListEnd>publicListStart,'Frontend public RPC allowlist exists');
const frontendPublicNames=[...indexSource.slice(publicListStart,publicListEnd).matchAll(/'([A-Za-z_$][\w$]*)'/g)].map(match=>match[1]).sort();
const expectedPublicNames=Object.keys(manifest).filter(name=>['public_read_only','stateless_validation','public_onboarding'].includes(manifest[name].access)).sort();
assert.deepEqual(frontendPublicNames,expectedPublicNames,'Frontend unauthenticated RPC allowlist exactly matches manifest public policies');
const kanwilPage=fs.readFileSync(path.join(gasDir,'KanwilEntry.html'),'utf8');
assert.equal(kanwilPage.split('google.script.run').length-1,1,'Kanwil page has exactly one Apps Script transport, inside the gateway RPC wrapper');
assert(kanwilPage.includes('function kanwilRpcV1(')&&kanwilPage.includes('identityGatewayDispatchRpcV1(token,fn,args)'),'Kanwil RPC wrapper dispatches every protected operation through Identity Gateway');
assert(indexSource.includes("returnView==='kanwil'")&&indexSource.includes("WEB_APP_URL+'?view=kanwil'"),'Gateway login resumes the protected Kanwil route after authentication');
const declared=new Set([...funcs.keys()].filter(n=>!n.endsWith('_')));
assert.deepEqual([...declared].filter(n=>!Object.hasOwn(manifest,n)),[],'All callable functions are classified');
assert.deepEqual(Object.keys(manifest).filter(n=>!declared.has(n)),[],'Manifest has no stale functions');

function reachable(root){
  const seen=new Set(),queue=[root];
  while(queue.length){
    const n=queue.shift();if(seen.has(n)||!funcs.has(n))continue;seen.add(n);
    for(const m of stripStrings(funcs.get(n).body).matchAll(/\b([A-Za-z_$][\w$]*)\s*\(/g))
      if(funcs.has(m[1])&&!seen.has(m[1]))queue.push(m[1]);
  }
  return [...seen].map(n=>({name:n,...funcs.get(n)}));
}
for(const [name,policy] of Object.entries(manifest)){
  const graph=reachable(name);assert(graph.length,'RPC function body exists: '+name);
  const code=graph.map(x=>x.body).join('\n');
  const executableCode=graph.map(x=>stripStrings(x.body)).join('\n');
  if(policy.access==='protected'){
    const p=policy.permission.replace(/[-/\\^$*+?.()|[\]{}]/g,'\\$&');
    const re=policy.permission==='backoffice.access'?/\brequireBackOfficeAccess_\s*\(\s*\)/:new RegExp("\\brequirePermission_\\s*\\(\\s*(['\\\"])"+p+"\\1\\s*\\)");
    assert(re.test(code),'Reachable guard matches '+policy.permission+': '+name);
  }
  if(policy.access==='public_read_only'){
    const writePattern=/\.(?:appendRow|setValue|setValues|deleteRow|insertRow|insertSheet|deleteSheet|clear|clearContent|clearContents|setFormula|setFormulas|copyTo|moveTo)\s*\(/;
    const writeHits=graph.filter(item=>writePattern.test(stripStrings(item.body))).map(item=>item.name+': '+(stripStrings(item.body).match(writePattern)||[])[0]);
    assert(writeHits.length===0,'Public RPC call graph has no known Spreadsheet mutation: '+name+'; hits='+writeHits.join(', '));
    assert(!/\b(?:commitImport|appendAudit_|adminCreateUser|saveRunningText|deleteRunningText|closePeriod|reopenPeriod)\s*\(/.test(executableCode),'Public RPC does not reach known mutation services: '+name);
  }
  if(policy.access==='self_scope')assert(/\bgetCurrentUser_\s*\(/.test(executableCode),'Self-scope RPC resolves current principal: '+name);
  if(policy.access==='uat_protected'){
    assert(/\brequireWorkspaceIdentityUatPrincipalV1_\s*\(/.test(executableCode)||/\bresolveWorkspaceIdentityUatPrincipalV1_\s*\(/.test(executableCode),'UAT RPC resolves Workspace identity independently: '+name);
    const workspaceUatSource=sources.get('WorkspaceIdentityUat.gs')||'';
    const identityStorageSource=sources.get('IdentityGatewayCore.gs')||'';
    assert(/identityGatewayStorageContextV1_\s*\(/.test(code)&&
      /UAT_SPREADSHEET_PROPERTY:\s*'INTAL_UAT_SPREADSHEET_ID'/.test(identityStorageSource),
      'UAT RPC uses the trusted identity storage context: '+name);
    assert(/INTAL_WORKSPACE_UAT_ALLOWED_DOMAINS/.test(workspaceUatSource),
      'UAT RPC uses the dedicated Workspace domain policy: '+name);
    assert(!/INTAL_WORKSPACE_UAT_SPREADSHEET_ID/.test(workspaceUatSource),
      'UAT RPC does not use a divergent spreadsheet selector: '+name);
    assert(!/\b(?:getDb_|getCurrentUser_|requirePermission_|commitImport|adminCreateUser|saveRunningText|deleteRunningText|closePeriod|reopenPeriod|setupApp_)\s*\(/.test(executableCode),'UAT RPC does not reach canonical auth or mutation services: '+name);
    assert(!/\.(?:appendRow|setValue|setValues|deleteRow|insertRow|insertSheet|deleteSheet|clear|clearContent|clearContents|setFormula|setFormulas|copyTo|moveTo)\s*\(/.test(executableCode),'UAT RPC has no write operations: '+name);
  }
}
/* Guard dominance at the RPC boundary: auth must precede direct storage/service effects. */
const directEffectPattern = /\b(?:getDb_|SpreadsheetApp|DriveApp|LockService|PropertiesService|CacheService|appendAudit_|commitImport|ensureRunningTextSheet_|ensureDailyPermissionMigration_)\s*\(|\.(?:getDataRange|getRange|getSheetByName|getLastRow|getLastColumn|appendRow|setValue|setValues|deleteRow|insertRow|insertSheet|deleteSheet|clear|clearContent|clearContents|setFormula|setFormulas|copyTo|moveTo)\s*\(/g;
for (const [name, policy] of Object.entries(manifest)) {
  if (policy.access !== 'protected') continue;
  const root = funcs.get(name).body;
  const executableRoot = stripStrings(root);
  const guard = policy.permission === 'backoffice.access'
    ? /\brequireBackOfficeAccess_\s*\(\s*\)/.exec(root)
    : [...root.matchAll(/\brequirePermission_\s*\(\s*(['"])([^'"]+)\1\s*\)/g)]
        .find(match => match[2] === policy.permission);
  const effects = [...executableRoot.matchAll(directEffectPattern)];
  if (guard) {
    const firstEffect = effects[0];
    assert(!firstEffect || guard.index < firstEffect.index,
      'RPC authorization precedes direct storage/service side effects: ' + name);
  } else {
    assert.equal(effects.length, 0,
      'RPC without an inline guard delegates before performing direct storage/service effects: ' + name);
  }
}
console.log('RPC security contract passed: '+declared.size+' callable functions, '+Object.keys(manifest).length+' manifest entries.');
