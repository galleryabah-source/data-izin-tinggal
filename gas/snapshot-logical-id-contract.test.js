const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const backup=fs.readFileSync(path.join(__dirname,'BackupService.gs'),'utf8');
const passport=fs.readFileSync(path.join(__dirname,'PassportGovernanceService.gs'),'utf8');
const recovery=fs.readFileSync(path.join(__dirname,'BackupRecoveryService.gs'),'utf8');
const api=new Function(backup+'\nreturn {isValidSnapshotLogicalIdV1_};')();
const valid='550e8400-e29b-41d4-a716-446655440000';
assert.equal(api.isValidSnapshotLogicalIdV1_(valid),true,'canonical UUID is accepted');
assert.equal(api.isValidSnapshotLogicalIdV1_(valid.toUpperCase()),true,'UUID matching is case-insensitive');
assert.equal(api.isValidSnapshotLogicalIdV1_('550e8400-e29b-41d4-a716-446655440000'),true,'RFC UUID v4 identity is accepted');
for(const invalid of ['',null,undefined,'snapshot-1','550e8400e29b41d4a716446655440000','550e8400-e29b-41d4-a716-44665544000Z','550e8400-e29b-41d4-a716-446655440000-extra','550e8400-e29b-01d4-a716-446655440000','550e8400-e29b-41d4-7716-446655440000','00000000-0000-0000-0000-000000000000']){
  assert.equal(api.isValidSnapshotLogicalIdV1_(invalid),false,'invalid logical snapshot ID is rejected: '+String(invalid));
}
assert(backup.includes("if(!isValidSnapshotLogicalIdV1_(manifestMap.snapshot_id))issues.push('Manifest snapshot_id tidak valid.')"),'Residence verifier rejects malformed logical snapshot ID');
assert((passport.match(/if\(!isValidSnapshotLogicalIdV1_\(mm\.snapshot_id\)\)issues\.push\('Manifest snapshot_id tidak valid\.'\);/g)||[]).length===2,'Both Passport verifiers reject malformed logical snapshot ID');
assert(backup.includes('live.manifestSnapshotIdMatches=isValidSnapshotLogicalIdV1_(currentManifestMap.snapshot_id);'),'Live evidence revalidation requires a valid logical snapshot ID');
assert(recovery.includes("if(!isValidSnapshotLogicalIdV1_(map.snapshot_id))return {valid:false,reason:'MANIFEST_SNAPSHOT_ID_INVALID'};"),'Reconciliation preview flags malformed logical snapshot ID');
console.log('Snapshot logical ID contract: PASS');
