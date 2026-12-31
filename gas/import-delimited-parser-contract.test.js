'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'..','gas','ImportService.gs'),'utf8');
const start=source.indexOf('function parseDelimitedLine_(');
const open=source.indexOf('{',start);
let depth=0,end=-1;
for(let i=open;i<source.length;i++){
  if(source[i]==='{')depth++;
  else if(source[i]==='}'&&--depth===0){end=i+1;break;}
}
assert(start>=0&&end>start,'parser function exists');
const context={};
vm.createContext(context);
vm.runInContext(source.slice(start,end)+';this.parse=parseDelimitedLine_;',context);
assert.deepEqual(Array.from(context.parse('alpha,"bravo,charlie",delta',',')),['alpha','bravo,charlie','delta']);
assert.deepEqual(Array.from(context.parse('alpha,"bravo ""quoted""",delta',',')),['alpha','bravo "quoted"','delta']);
assert.throws(()=>context.parse('alpha,"unterminated',','),/IMPORT_DELIMITED_QUOTE_UNCLOSED/);
assert.throws(()=>context.parse('"unterminated,alpha',','),/IMPORT_DELIMITED_QUOTE_UNCLOSED/);
console.log('Delimited import parser contract: PASS');
