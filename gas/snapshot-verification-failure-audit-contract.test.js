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


// Runtime exceptions after authorization must be persisted as the latest failed attempt.
const failureStart=source.indexOf('function runSnapshotVerificationWithFailureAuditV1_(');
const failureEnd=source.indexOf('function getLatestSnapshotVerificationEvidenceV1_(',failureStart);
if(failureStart<0||failureEnd<0)throw new Error('Missing failure-audit wrapper');
const failureHelper=source.slice(failureStart,failureEnd);
let recorded=[];
const failureRunner=new Function('appendSnapshotVerificationAuditV1_','getCurrentUser_','Utilities','nowIso_',failureHelper+'\nreturn runSnapshotVerificationWithFailureAuditV1_;')(
  value=>recorded.push(value),
  ()=>({email:'operator@example.test'}),
  {getUuid:()=>'failure-event-1'},
  ()=>'2026-12-28T00:00:00+07:00'
);
let originalPropagated=false;
try{failureRunner('PASSPORT_SERVICE_MONTHLY','snapshot-1',()=>{throw new Error('SNAPSHOT_NOT_FOUND');});}
catch(error){originalPropagated=error.message==='SNAPSHOT_NOT_FOUND';}
if(!originalPropagated)throw new Error('Original verification exception must be propagated');
if(recorded.length!==1||recorded[0].ok!==false||recorded[0].auditEventId!=='failure-event-1'||recorded[0].issues[0]!=='VERIFICATION_EXCEPTION:SNAPSHOT_NOT_FOUND')throw new Error('Verification exception must append a correlated FAILED audit event');
recorded=[];
try{failureRunner('PASSPORT_SERVICE_MONTHLY','snapshot-1',()=>{throw new Error('ACCESS_DENIED');});}catch(error){}
if(recorded.length!==1||recorded[0].actor!=='operator@example.test')throw new Error('Failure event must preserve the authorized actor');
console.log('Snapshot verification failure-audit contract passed.');
