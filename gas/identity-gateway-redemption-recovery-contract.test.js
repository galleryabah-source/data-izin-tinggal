'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

const source=fs.readFileSync(path.join(__dirname,'IdentityGatewayCore.gs'),'utf8');
const start=source.indexOf('function identityGatewayRedeemInvitationV1_(');
assert(start>=0,'Invitation redemption function exists');
const catchAt=source.indexOf('} catch (error) {',start);
const finallyAt=source.indexOf('} finally {',catchAt);
assert(catchAt>start&&finallyAt>catchAt,'Invitation redemption compensation block exists');
const body=source.slice(catchAt,finallyAt);
assert(body.includes('const compensationFailures = []'),'Compensation failures are accumulated');
assert(body.includes('const attemptCompensation = (label, action)'),'Each rollback action is isolated so one failure cannot skip later cleanup');
for(const key of ['invitation_reset','invitation_reset_verify','session_delete','session_delete_verify','user_restore','user_restore_verify']){
 assert(body.includes("'"+key+"'"),'Compensation has an explicit action and verification for '+key);
}
assert(source.includes('createdUserId = userId'),'User identity is retained before the first user write');
assert(body.includes('USER_ROLLBACK_NOT_CONFIRMED'),'User restoration/removal is verified against persisted state');
assert(body.includes('SESSION_ROLLBACK_NOT_CONFIRMED'),'Session deletion is verified against persisted state');
assert(body.includes('INVITATION_REDEEMED_STATE_NOT_RESTORED'),'Invitation redemption marker is verified after rollback');
assert(body.includes('INVITATION_REDEMPTION_COMPENSATION_REQUIRED:'),'Unverified compensation fails closed with a recovery-required error');
assert(body.indexOf("throw new Error('INVITATION_REDEMPTION_COMPENSATION_REQUIRED:")>body.indexOf("'user_restore_verify'"),'Original redemption error is rethrown only after every rollback verification succeeds');
console.log('Identity Gateway invitation redemption compensation contract: PASS');
