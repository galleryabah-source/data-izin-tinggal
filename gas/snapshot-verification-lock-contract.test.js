'use strict';
const fs=require('fs');
const source=fs.readFileSync('gas/BackupService.gs','utf8');
const start=source.indexOf('function withSnapshotVerificationLockV1_(');
const end=source.indexOf('\nfunction ',start+10);
if(start<0||end<0)throw new Error('Missing shared snapshot verification lock helper');
const helper=source.slice(start,end);
function fixture(options){
  const events=[];
  let permissionCalls=0,lockAcquired=0,lockReleased=0;
  const lock={
    waitLock(ms){events.push(['waitLock',ms]);lockAcquired++;},
    releaseLock(){events.push(['releaseLock']);lockReleased++;}
  };
  const api=new Function('requirePermission_','LockService',helper+'\nreturn withSnapshotVerificationLockV1_;')(
    ()=>{permissionCalls++;if(options&&options.failSecondAuthorization&&permissionCalls===2)throw new Error('AUTH_REVOKED');},
    {getScriptLock:()=>lock}
  );
  return {api,events,get permissionCalls(){return permissionCalls;},get lockAcquired(){return lockAcquired;},get lockReleased(){return lockReleased;}};
}
const ok=fixture();
let workCalls=0;
const result=ok.api(()=>{workCalls++;return 'verified';});
if(result!=='verified'||workCalls!==1)throw new Error('Verification work must return its result under the lock');
if(ok.permissionCalls!==2||ok.lockAcquired!==1||ok.lockReleased!==1)throw new Error('Verification must authorize before/after lock and release it');
const failedWork=fixture();
let propagated=false;
try{failedWork.api(()=>{throw new Error('VERIFY_FAILED');});}catch(e){propagated=e.message==='VERIFY_FAILED';}
if(!propagated||failedWork.lockReleased!==1)throw new Error('Lock must release when verification throws');
const revoked=fixture({failSecondAuthorization:true});
let denied=false,revokedWorkCalls=0;
try{revoked.api(()=>{revokedWorkCalls++;});}catch(e){denied=e.message==='AUTH_REVOKED';}
if(!denied||revokedWorkCalls!==0||revoked.lockReleased!==1)throw new Error('Post-lock authorization must deny work and still release lock');
const readerStart=source.indexOf('function getLatestSnapshotVerificationEvidenceV1_(');
const readerEnd=source.indexOf('function getLatestSnapshotVerificationEvidenceLockedV1_(',readerStart);
if(readerStart<0||readerEnd<0)throw new Error('Evidence reader must expose a lock-protected public wrapper');
const readerWrapper=source.slice(readerStart,readerEnd);
if(!readerWrapper.includes('withSnapshotVerificationLockV1_(')||!readerWrapper.includes('getLatestSnapshotVerificationEvidenceLockedV1_('))throw new Error('Live evidence revalidation must use the shared Script Lock');
console.log('Snapshot verification lock contract passed.');
