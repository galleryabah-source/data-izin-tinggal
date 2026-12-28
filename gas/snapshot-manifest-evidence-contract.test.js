const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const backup=fs.readFileSync(path.join(__dirname,'BackupService.gs'),'utf8');
const passport=fs.readFileSync(path.join(__dirname,'PassportGovernanceService.gs'),'utf8');
const api=new Function('APP','Utilities','sha256Hex_',backup+'\nreturn {getSnapshotManifestFingerprintV1_};')(
  {TZ:'Asia/Jakarta'},
  {
    formatDate:value=>value.toISOString(),
    DigestAlgorithm:{SHA_256:'SHA_256'},
    Charset:{UTF_8:'UTF-8'},
    computeDigest:(algorithm,value,charset)=>{let h=2166136261;for(const ch of String(value)){h^=ch.charCodeAt(0);h=Math.imul(h,16777619);}return [h|0,(h>>>8)|0,(h>>>16)|0,(h>>>24)|0];}
  },
  value=>'sha256:'+value
);
const manifest=[['key','value'],['dataset_key','PASSPORT_SERVICE_MONTHLY'],['status','COMPLETE']];
const first=api.getSnapshotManifestFingerprintV1_(manifest);
assert.equal(first,api.getSnapshotManifestFingerprintV1_(manifest),'same manifest produces stable fingerprint');
assert.notEqual(first,api.getSnapshotManifestFingerprintV1_([...manifest,['tampered','yes']]),'added manifest row changes fingerprint');
assert.notEqual(first,api.getSnapshotManifestFingerprintV1_([manifest[0],manifest[2],manifest[1]]),'manifest row order is integrity relevant');
assert.notEqual(first,api.getSnapshotManifestFingerprintV1_([manifest[0],manifest[1],['status','AUDIT_PENDING']]),'manifest status change changes fingerprint');
assert(backup.includes('manifestFingerprint=getSnapshotManifestFingerprintV1_(manifestValues)'),'Residence verifier fingerprints complete manifest');
assert(backup.includes('result.auditEventId=eventId') && backup.includes('JSON.stringify(result),eventId'),'Residence verifier returns persisted audit event ID');
assert(passport.includes('manifestFingerprint=getSnapshotManifestFingerprintV1_(mv)') && passport.includes('appendSnapshotVerificationAuditV1_(result)'),'Passport verifiers fingerprint complete manifest');
assert((passport.match(/appendSnapshotVerificationAuditV1_\(result\)/g)||[]).length===2,'Both Passport verifiers append correlated persisted audit event IDs');
console.log('Snapshot manifest evidence fingerprint contract: PASS');
