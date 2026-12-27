'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {RPC_MANIFEST_V1}=require('../gas/RpcManifest.js');
const gasDir=path.join(__dirname,'..','gas');
const htmlFiles=fs.readdirSync(gasDir).filter(name=>name.endsWith('.html'));
const declared=new Set(Object.keys(RPC_MANIFEST_V1));
const referenced=new Map();
function record(name,file,kind){
  assert(declared.has(name),'Frontend RPC '+name+' in '+file+' must be declared in RpcManifest.js ('+kind+')');
  const policy=RPC_MANIFEST_V1[name];
  assert(policy&&typeof policy.access==='string','Frontend RPC '+name+' in '+file+' must have an explicit access policy');
  if(!referenced.has(name))referenced.set(name,new Set());
  referenced.get(name).add(file+':'+kind);
}
function skipSpace(source,index){while(index<source.length&&/\s/.test(source[index]))index++;return index;}
function skipCallArguments(source,index){
  if(source[index]!=='(')return index;
  let depth=0,quote='',state='code',inClass=false;
  for(let i=index;i<source.length;i++){
    const c=source[i],n=source[i+1];
    if(state==='line'){if(c==='\n')state='code';continue;}
    if(state==='block'){if(c==='*'&&n==='/'){i++;state='code';}continue;}
    if(state==='string'){if(c==='\\'){i++;continue;}if(c===quote)state='code';continue;}
    if(state==='regex'){
      if(c==='\\'){i++;continue;}
      if(c==='[')inClass=true;else if(c===']')inClass=false;else if(c==='/'&&!inClass)state='code';
      continue;
    }
    if(c==='/'&&n==='/'){i++;state='line';continue;}
    if(c==='/'&&n==='*'){i++;state='block';continue;}
    if(c==="'"||c==='"'||c.charCodeAt(0)===96){quote=c;state='string';continue;}
    if(c==='/'){
      const prefix=source.slice(0,i).trimEnd(),previous=prefix.slice(-1);
      const canStart="=(:,;!?{[|&".includes(previous)||['return','throw','case','delete','void','typeof','instanceof','in','of','yield','await'].some(word=>prefix.endsWith(word));
      if(canStart){state='regex';inClass=false;continue;}
    }
    if(c==='(')depth++;
    if(c===')'&&--depth===0)return i+1;
  }
  throw new Error('Unbalanced call expression while parsing frontend RPC');
}
for(const file of htmlFiles){
  const source=fs.readFileSync(path.join(gasDir,file),'utf8');
  let cursor=0;
  while((cursor=source.indexOf('google.script.run',cursor))!==-1){
    let i=skipSpace(source,cursor+'google.script.run'.length);
    while(source[i]==='.'){
      i=skipSpace(source,i+1);
      const property=/^[A-Za-z_$][\w$]*/.exec(source.slice(i));
      if(!property)break;
      const method=property[0];
      i=skipSpace(source,i+method.length);
      if(source[i]!=='(')break;
      if(method==='withSuccessHandler'||method==='withFailureHandler'||method==='withUserObject'){
        i=skipSpace(source,skipCallArguments(source,i));
        continue;
      }
      record(method,file,'google.script.run');
      break;
    }
    cursor+=('google.script.run').length;
  }
  for(const match of source.matchAll(/\bcall(?:WithTimeout)?\(\s*['"]([A-Za-z_$][\w$]*)['"]/g)){
    record(match[1],file,'call wrapper');
  }
  for(const name of declared){
    const token=new RegExp("['\\\"]"+name+"['\\\"]");
    if(token.test(source))record(name,file,'indirect RPC target');
  }
}
assert(referenced.size>0,'Frontend RPC inventory must not be empty');
const publicCalls=[...referenced.keys()].filter(name=>RPC_MANIFEST_V1[name].access==='public_read_only');
for(const name of publicCalls)assert(name.startsWith('getPublicTv'),'Only public TV projection methods may be public: '+name);
console.log('Frontend RPC manifest parity passed: '+referenced.size+' referenced RPCs classified across '+htmlFiles.length+' HTML entrypoints; '+publicCalls.length+' public TV reads.');
