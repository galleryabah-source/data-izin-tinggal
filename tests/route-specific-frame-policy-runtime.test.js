'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

const source=fs.readFileSync(path.join(__dirname,'..','gas','Code.gs'),'utf8');
const match=source.match(/function doGet\\(e\\)\\{[\\s\\S]*?\\n(?=function setupApp_\\()/);
assert(match,'doGet entrypoint source exists');
const entrypoint=match[0];

function harness(options={}){
  const calls={permission:[],backoffice:0,currentUser:0,rendered:[],frame:[]};
  const context={
    requirePermission_:permission=>{calls.permission.push(permission);if(options.denyPermission)throw new Error('FORBIDDEN');return {authenticated:true};},
    requireBackOfficeAccess_:()=>{calls.backoffice++;if(options.denyBackoffice)throw new Error('BACKOFFICE_ACCESS_DENIED');return {authenticated:true};},
    getCurrentUser_:()=>{calls.currentUser++;return options.currentUser||{authenticated:false,role:null,permissions:[]};},
    HtmlService:{
      XFrameOptionsMode:{ALLOWALL:'ALLOWALL',DEFAULT:'DEFAULT'},
      createTemplateFromFile:file=>({
        WEB_APP_URL:'',
        evaluate:()=>({
          setTitle(title){calls.title=title;return this;},
          setXFrameOptionsMode(mode){calls.frame.push(mode);return this;}
        })
      })
    },
    ScriptApp:{getService:()=>({getUrl:()=>'https://example.invalid/exec'})},
    APP:{NAME:'INTAL',VERSION:'test',TZ:'Asia/Jakarta'}
  };
  const doGet=new Function(...Object.keys(context),entrypoint+'\\nreturn doGet;')(...Object.values(context));
  return {doGet,calls};
}
function route(view,options={}){
  const {doGet,calls}=harness(options);
  doGet({parameter:view===undefined?{}:{view}});
  return calls;
}
for(const view of ['tv','TV','tv-mobile','TV-MOBILE']){
  const calls=route(view);
  assert.deepEqual(calls.permission,[],'Public TV route does not call permission guard');
  assert.equal(calls.backoffice,0,'Public TV route does not call backoffice guard');
  assert.deepEqual(calls.frame,['ALLOWALL'],'Only public TV route permits embedding');
}
{
  const calls=route('daily');
  assert.deepEqual(calls.permission,['daily.read']);
  assert.deepEqual(calls.frame,['DEFAULT']);
}
{
  const calls=route('kanwil');
  assert.equal(calls.backoffice,1);
  assert.deepEqual(calls.frame,['DEFAULT']);
}
{
  const calls=route(undefined,{currentUser:{authenticated:true,role:'OPERATOR',permissions:['daily.read']}});
  assert.equal(calls.currentUser,1);
  assert.deepEqual(calls.frame,['DEFAULT'],'Authenticated daily user remains anti-framing protected');
  assert.equal(calls.title,'Input Harian · Data Izin Tinggal');
}
{
  const calls=route(undefined,{currentUser:{authenticated:true,role:'ADMIN',permissions:['backoffice.access']}});
  assert.equal(calls.backoffice,1);
  assert.deepEqual(calls.frame,['DEFAULT'],'Backoffice default route remains anti-framing protected');
}
{
  const {doGet,calls}=harness({denyPermission:true});
  assert.throws(()=>doGet({parameter:{view:'daily'}}),/FORBIDDEN/);
  assert.deepEqual(calls.frame,[],'Denied route must not render a frameable page');
  assert.deepEqual(calls.rendered,[]);
}
{
  const {doGet,calls}=harness({denyBackoffice:true});
  assert.throws(()=>doGet({parameter:{view:'kanwil'}}),/BACKOFFICE_ACCESS_DENIED/);
  assert.deepEqual(calls.frame,[],'Denied backoffice route must not render');
}
console.log('Route-specific frame policy runtime contract passed: public TV embedding only; protected routes retain DEFAULT and authorization precedes rendering.');
