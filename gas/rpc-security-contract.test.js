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
    assert(/INTAL_WORKSPACE_UAT_SPREADSHEET_ID/.test(code),'UAT RPC uses dedicated UAT storage property: '+name);
    assert(/INTAL_WORKSPACE_UAT_ALLOWED_DOMAINS/.test(code),'UAT RPC uses dedicated UAT domain property: '+name);
    assert(!/\b(?:getDb_|getCurrentUser_|requirePermission_|commitImport|adminCreateUser|saveRunningText|deleteRunningText|closePeriod|reopenPeriod|setupApp_)\s*\(/.test(executableCode),'UAT RPC does not reach canonical auth or mutation services: '+name);
    assert(!/\.(?:appendRow|setValue|setValues|deleteRow|insertRow|insertSheet|deleteSheet|clear|clearContent|clearContents|setFormula|setFormulas|copyTo|moveTo)\s*\(/.test(executableCode),'UAT RPC has no write operations: '+name);
  }
}
/* Guard dominance at the RPC boundary: auth must precede direct storage/service effects. */
const directEffectPattern = /\b(?:getDb_|appendAudit_|commitImport|ensureRunningTextSheet_|ensureDailyPermissionMigration_)\s*\(|\b(?:SpreadsheetApp|DriveApp|LockService|PropertiesService|CacheService|UrlFetchApp|GmailApp|MailApp|ScriptApp)\s*\.\s*[A-Za-z_$][\w$]*\s*\(|\.(?:getDataRange|getRange|getSheetByName|getLastRow|getLastColumn|appendRow|setValue|setValues|deleteRow|insertRow|insertSheet|deleteSheet|clear|clearContent|clearContents|setFormula|setFormulas|copyTo|moveTo)\s*\(/g;
const serviceNamespaces=['SpreadsheetApp','DriveApp','LockService','PropertiesService','CacheService','UrlFetchApp','GmailApp','MailApp','ScriptApp'];
function directEffectPatternFor(body){
  const executable=stripStrings(body);
  const aliases=new Set();
  let changed=true;
  while(changed){
    changed=false;
    const known=[...serviceNamespaces,...aliases].join('|');
    const aliasDeclaration=new RegExp('\\b(?:const|let|var)\\s+([A-Za-z_$][\\w$]*)\\s*=\\s*(?:globalThis\\s*\\.\\s*)?(?:'+known+')\\b','g');
    for(const match of executable.matchAll(aliasDeclaration)){
      if(!aliases.has(match[1])){aliases.add(match[1]);changed=true;}
    }
    const destructured=new RegExp('\\b(?:const|let|var)\\s*\\{([^}]+)\\}\\s*=\\s*(?:globalThis\\s*\\.\\s*)?(?:'+known+')\\b','g');
    for(const match of executable.matchAll(destructured)){
      for(const entry of match[1].split(',')){
        const parts=entry.trim().split(/\s*:\s*/);
        const alias=parts.length>1?parts[1]:parts[0];
        if(/^[A-Za-z_$][\w$]*$/.test(alias)&&!aliases.has(alias)){aliases.add(alias);changed=true;}
      }
    }
    const methodAlias=new RegExp('\\b(?:const|let|var)\\s+([A-Za-z_$][\\w$]*)\\s*=\\s*(?:'+known+')\\s*\\.\\s*[A-Za-z_$][\\w$]*','g');
    for(const match of executable.matchAll(methodAlias)){
      if(!aliases.has(match[1])){aliases.add(match[1]);changed=true;}
    }
  }
  const aliasNames=[...aliases];
  const aliasSource=aliasNames.length?'|\\b(?:'+aliasNames.join('|')+')\\s*\\(|\\b(?:'+aliasNames.join('|')+')\\s*\\.\\s*[A-Za-z_$][\\w$]*\\s*\\(':'';
  // Computed service access is treated as an effect, even when the property name
  // is dynamic. This intentionally fails closed for reflective Apps Script access.
  const computedNames=[...new Set([...serviceNamespaces,...aliasNames])].join('|');
  const computedAccessSource='|\\b(?:'+computedNames+')\\s*\\[[^\\]]+\\]|\\bglobalThis\\s*\\[[^\\]]+\\]';
  return new RegExp(directEffectPattern.source+aliasSource+computedAccessSource,'g');
}
for (const [name, policy] of Object.entries(manifest)) {
  if (policy.access !== 'protected') continue;
  const root = funcs.get(name).body;
  const executableRoot = stripStrings(root);
  const guard = policy.permission === 'backoffice.access'
    ? /\brequireBackOfficeAccess_\s*\(\s*\)/.exec(root)
    : [...root.matchAll(/\brequirePermission_\s*\(\s*(['"])([^'"]+)\1\s*\)/g)]
        .find(match => match[2] === policy.permission);
  const effects = [...executableRoot.matchAll(directEffectPatternFor(root))];
  if (guard) {
    const firstEffect = effects[0];
    assert(!firstEffect || guard.index < firstEffect.index,
      'RPC authorization precedes direct storage/service side effects: ' + name);
  } else {
    assert.equal(effects.length, 0,
      'RPC without an inline guard delegates before performing direct storage/service effects: ' + name);
  }
}
/* Transitive guard dominance: reject protected RPCs that invoke data-access helpers
 * before authorization, even when a guard exists later in the reachable call graph. */
const effectMemo=new Map();

function hasDirectEffectBefore(body,position){
  const executable=stripStrings(body);
  const pattern=directEffectPatternFor(body);
  return [...executable.matchAll(pattern)].some(match=>match.index<position);
}
const effectBeforeGuardFixture="sheet.getDataRange(); requirePermission_('admin.config');";
const effectBeforeGuardIndex=effectBeforeGuardFixture.indexOf('requirePermission_');
const guardBeforeEffectFixture="requirePermission_('admin.config'); sheet.getDataRange();";
const guardBeforeEffectIndex=guardBeforeEffectFixture.indexOf('requirePermission_');
assert.equal(hasDirectEffectBefore(effectBeforeGuardFixture,effectBeforeGuardIndex),true,
  'Delegated authorization rejects direct storage effects before the guard');
assert.equal(hasDirectEffectBefore(guardBeforeEffectFixture,guardBeforeEffectIndex),false,
  'Delegated authorization permits direct storage effects after the guard');
const namespaceEffectFixture="SpreadsheetApp.openById('sheet-id'); requirePermission_('admin.config');";
const namespaceGuardIndex=namespaceEffectFixture.indexOf('requirePermission_');
assert.equal(hasDirectEffectBefore(namespaceEffectFixture,namespaceGuardIndex),true,
  'Delegated authorization rejects direct Apps Script service access before the guard');
const externalEffectFixture="UrlFetchApp.fetch('https://example.invalid'); requirePermission_('admin.config');";
const externalGuardIndex=externalEffectFixture.indexOf('requirePermission_');
assert.equal(hasDirectEffectBefore(externalEffectFixture,externalGuardIndex),true,
  'Delegated authorization rejects external service calls before the guard');
const aliasedServiceEffectFixture="const sheets = SpreadsheetApp; sheets.openById('sheet-id'); requirePermission_('admin.config');";
const aliasedServiceGuardIndex=aliasedServiceEffectFixture.indexOf('requirePermission_');
assert.equal(hasDirectEffectBefore(aliasedServiceEffectFixture,aliasedServiceGuardIndex),true,
  'Delegated authorization rejects aliased Apps Script service access before the guard');
const destructuredServiceEffectFixture="const {openById: openSheet} = SpreadsheetApp; openSheet('sheet-id'); requirePermission_('admin.config');";
const destructuredServiceGuardIndex=destructuredServiceEffectFixture.indexOf('requirePermission_');
assert.equal(hasDirectEffectBefore(destructuredServiceEffectFixture,destructuredServiceGuardIndex),true,
  'Delegated authorization rejects destructured Apps Script service access before the guard');
const methodAliasEffectFixture="const openSheet = SpreadsheetApp.openById; openSheet('sheet-id'); requirePermission_('admin.config');";
const methodAliasGuardIndex=methodAliasEffectFixture.indexOf('requirePermission_');
assert.equal(hasDirectEffectBefore(methodAliasEffectFixture,methodAliasGuardIndex),true,
  'Delegated authorization rejects aliased Apps Script service methods before the guard');
const chainedAliasEffectFixture="const sheets = SpreadsheetApp; const openSheet = sheets.openById; const openAgain = openSheet; openAgain('sheet-id'); requirePermission_('admin.config');";
const chainedAliasGuardIndex=chainedAliasEffectFixture.indexOf('requirePermission_');
assert.equal(hasDirectEffectBefore(chainedAliasEffectFixture,chainedAliasGuardIndex),true,
  'Delegated authorization rejects chained Apps Script service aliases before the guard');
const chainedDestructureEffectFixture="const services = SpreadsheetApp; const {openById: openSheet} = services; openSheet('sheet-id'); requirePermission_('admin.config');";
const chainedDestructureGuardIndex=chainedDestructureEffectFixture.indexOf('requirePermission_');
assert.equal(hasDirectEffectBefore(chainedDestructureEffectFixture,chainedDestructureGuardIndex),true,
  'Delegated authorization rejects destructured aliases from service aliases before the guard');
const computedNamespaceEffectFixture="SpreadsheetApp['openById']('sheet-id'); requirePermission_('admin.config');";
const computedNamespaceGuardIndex=computedNamespaceEffectFixture.indexOf('requirePermission_');
assert.equal(hasDirectEffectBefore(computedNamespaceEffectFixture,computedNamespaceGuardIndex),true,
  'Delegated authorization rejects computed Apps Script namespace access before the guard');
const dynamicNamespaceEffectFixture="SpreadsheetApp[methodName]('sheet-id'); requirePermission_('admin.config');";
const dynamicNamespaceGuardIndex=dynamicNamespaceEffectFixture.indexOf('requirePermission_');
assert.equal(hasDirectEffectBefore(dynamicNamespaceEffectFixture,dynamicNamespaceGuardIndex),true,
  'Delegated authorization rejects reflective Apps Script namespace access before the guard');
const computedAliasEffectFixture="const services = SpreadsheetApp; services['openById']('sheet-id'); requirePermission_('admin.config');";
const computedAliasGuardIndex=computedAliasEffectFixture.indexOf('requirePermission_');
assert.equal(hasDirectEffectBefore(computedAliasEffectFixture,computedAliasGuardIndex),true,
  'Delegated authorization rejects computed service alias access before the guard');
const computedGlobalEffectFixture="globalThis['SpreadsheetApp'].openById('sheet-id'); requirePermission_('admin.config');";
const computedGlobalGuardIndex=computedGlobalEffectFixture.indexOf('requirePermission_');
assert.equal(hasDirectEffectBefore(computedGlobalEffectFixture,computedGlobalGuardIndex),true,
  'Delegated authorization rejects computed global service access before the guard');
function reachesDataEffect(name,stack=new Set()){
  if(effectMemo.has(name))return effectMemo.get(name);
  if(stack.has(name)||!funcs.has(name))return false;
  const next=new Set(stack);next.add(name);
  const body=stripStrings(funcs.get(name).body);
  if(directEffectPatternFor(body).test(body)){effectMemo.set(name,true);return true;}
  for(const match of body.matchAll(/\b([A-Za-z_$][\w$]*)\s*\(/g)){
    if(funcs.has(match[1])&&reachesDataEffect(match[1],next)){effectMemo.set(name,true);return true;}
  }
  effectMemo.set(name,false);return false;
}
function isAuthGuardDelegator(name,permission,stack=new Set()){
  if(stack.has(name)||!funcs.has(name))return false;
  const source=funcs.get(name).body;
  const body=stripStrings(source);
  const guard=permission==='backoffice.access'
    ?/\brequireBackOfficeAccess_\s*\(/.exec(source)
    :[...source.matchAll(/\brequirePermission_\s*\(\s*(['"])([^'"]+)\1\s*\)/g)].find(match=>match[2]===permission);
  if(!guard)return false;
  if(hasDirectEffectBefore(source,guard.index))return false;
  const next=new Set(stack);next.add(name);
  for(const match of body.matchAll(/\b([A-Za-z_$][\w$]*)\s*\(/g)){
    if(match.index>=guard.index)break;
    if(match[1]==='requirePermission_'||match[1]==='requireBackOfficeAccess_')continue;
    if(funcs.has(match[1])&&reachesDataEffect(match[1])&&!isAuthGuardDelegator(match[1],permission,next))return false;
  }
  return true;
}
for(const [name,policy] of Object.entries(manifest)){
  if(policy.access!=='protected')continue;
  const guardSource=funcs.get(name).body;
  const root=stripStrings(guardSource);
  const inlineGuard=policy.permission==='backoffice.access'
    ?/\brequireBackOfficeAccess_\s*\(/.exec(guardSource)
    :[...guardSource.matchAll(/\brequirePermission_\s*\(\s*(['"])([^'"]+)\1\s*\)/g)].find(match=>match[2]===policy.permission);
  for(const match of root.matchAll(/\b([A-Za-z_$][\w$]*)\s*\(/g)){
    const called=match[1];
    if(!funcs.has(called))continue;
    if(inlineGuard&&match.index>=inlineGuard.index)break;
    if(!inlineGuard&&isAuthGuardDelegator(called,policy.permission))break;
    if(called==='requirePermission_'||called==='requireBackOfficeAccess_')continue;
    if(reachesDataEffect(called)){
      assert.fail('Protected RPC reaches storage/service helper before authorization guard: '+name+' -> '+called);
    }
  }
}
/* Anonymous stateless validators must remain pure across their entire call graph. */
const statelessEntries=Object.entries(manifest).filter(([,policy])=>policy.access==='stateless_validation');
assert.deepEqual(statelessEntries.map(([name])=>name),['validateDailyInputPayloadV1'],
  'The stateless-validation surface is explicit and narrowly scoped');
for(const [name] of statelessEntries){
  assert.equal(reachesDataEffect(name),false,
    'Stateless validation RPC does not reach storage, external services, or mutation helpers: '+name);
  const graph=reachable(name);
  const executable=graph.map(item=>stripStrings(item.body)).join('\\n');
  assert(!/\\b(?:getCurrentUser_|requirePermission_|requireBackOfficeAccess_|getDb_|SpreadsheetApp|DriveApp|UrlFetchApp|PropertiesService|LockService|CacheService)\\s*\\(/.test(executable),
    'Stateless validation RPC does not depend on identity or Apps Script service gateways: '+name);
}
console.log('RPC security contract passed: '+declared.size+' callable functions, '+Object.keys(manifest).length+' manifest entries.');
