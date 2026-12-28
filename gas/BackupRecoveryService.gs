function getBackupRecoveryCenterV1(){
  const user=requirePermission_('audit.read');
  const health=getDatasetHealthCenterV1();
  const datasets=(health.datasets||[]).map(d=>{
    const evidence=d.snapshot&&d.snapshot.spreadsheetId
      ?getLatestSnapshotVerificationEvidenceV1_(d.datasetKey,d.snapshot.spreadsheetId)
      :{available:false,valid:false,integrityVerified:false,status:'NO_SNAPSHOT'};
    const integrityVerified=evidence.integrityVerified===true;
    const unresolvedHealthIssues=(d.issues||[]).filter(issue=>issue!=='snapshot_integrity_not_verified');
    const datasetReady=unresolvedHealthIssues.length===0&&Boolean(d.snapshot&&d.snapshot.configured&&d.snapshot.fresh&&d.snapshot.manifestStatus==='COMPLETE')&&integrityVerified;
    return {
      datasetKey:d.datasetKey,
      rowCount:d.rowCount,
      periodRange:d.periodRange,
      readiness:{ok:datasetReady,issues:unresolvedHealthIssues},
      snapshot:{
        configured:Boolean(d.snapshot&&d.snapshot.configured),
        fresh:Boolean(d.snapshot&&d.snapshot.fresh),
        name:d.snapshot&&d.snapshot.name||'',
        spreadsheetId:d.snapshot&&d.snapshot.spreadsheetId||'',
        rowCount:Number(d.snapshot&&d.snapshot.rowCount||0),
        manifestStatus:d.snapshot&&d.snapshot.manifestStatus||'',
        freshnessBasis:d.snapshot&&d.snapshot.freshnessBasis||'UNKNOWN',
        integrityVerified,
        integrityStatus:integrityVerified?'LIVE_REVALIDATION_PASSED':evidence.status||'NOT_VERIFIED',
        verificationEvidence:evidence,
        lastUpdated:d.snapshot&&d.snapshot.lastUpdated||''
      }
    };
  });
  return {
    ok:datasets.length>0&&datasets.every(d=>d.readiness.ok===true),
    verifiedAt:nowIso_(),
    actor:user.email,
    restoreEnabled:false,
    restorePolicy:'RESTORE_DISABLED_P0_3_READ_ONLY',
    backupFolderConfigured:datasets.some(d=>d.snapshot.configured),
    datasets
  };
}

function verifyBackupRecoverySnapshotV1(datasetKey,snapshotSpreadsheetId){
  requirePermission_('audit.read');
  const key=String(datasetKey||'').trim();
  const id=String(snapshotSpreadsheetId||'').trim();
  if(key==='RESIDENCE_PERMIT_SERVICE_MONTHLY')return verifyResidencePermitSnapshot(id);
  if(key==='PASSPORT_SERVICE_MONTHLY')return verifyPassportServiceSnapshot(id);
  if(key==='PASSPORT_SERVICE_MONTHLY_2025')return verifyPassportServiceMonthly2025Snapshot(id);
  throw new Error('UNSUPPORTED_BACKUP_DATASET: '+key);
}
