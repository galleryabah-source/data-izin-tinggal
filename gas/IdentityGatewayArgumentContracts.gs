/**
 * Versioned argument contracts for the first high-risk daily-input RPC slice.
 * This registry is intentionally explicit. Unlisted RPCs remain outside this
 * staged coverage and must not be treated as G1-complete.
 */
function identityGatewayValidateRpcArgumentsV1_(rpcName,args) {
  const fail = () => { throw new Error('RPC_ARGUMENT_CONTRACT_INVALID'); };
  const exact = (n) => { if (args.length !== n) fail(); };
  const str = (v,min,max,optional) => {
    if (optional && (v === undefined || v === null)) return;
    if (typeof v !== 'string' || v.length < min || v.length > max) fail();
  };
  const obj = (v,allowed,maxBytes,optional) => {
    if (optional && (v === undefined || v === null)) return;
    if (!v || typeof v !== 'object' || Array.isArray(v)) fail();
    if (Object.keys(v).some(k => !allowed.includes(k))) fail();
    if (JSON.stringify(v).length > maxBytes) fail();
  };
  const dailyKeys = ['submissionId','serviceFamily','operationalDate','officeKey','contractVersion','measures','lateEntryReason'];
  const measureKeys = ['bvk','voa','itk','itk_peralihan','itas','itap','itkt','alih_status_itk_ke_itas','alih_status_itas_ke_itap','abg','epo','imk','skim','biasa_24','biasa_48','elektronik_48','e_polikarbonat'];
  const payload = (v) => {
    obj(v,dailyKeys,12000,false);
    if (!v.measures || typeof v.measures !== 'object' || Array.isArray(v.measures)) fail();
    if (Object.keys(v.measures).some(k => !measureKeys.includes(k))) fail();
    if (Object.keys(v.measures).length > 17) fail();
    Object.keys(v.measures).forEach(k => {
      const n = v.measures[k];
      if (!((typeof n === 'number' && Number.isSafeInteger(n) && n >= 0) ||
            (typeof n === 'string' && n.length <= 20 && /^\d+$/.test(n)))) fail();
    });
    str(v.submissionId,36,36,false);
    str(v.serviceFamily,1,32,false);
    str(v.operationalDate,10,10,false);
    str(v.officeKey,1,128,false);
    str(v.contractVersion,1,64,false);
    if (v.lateEntryReason !== undefined) str(v.lateEntryReason,0,2000,false);
  };
  const sourcePayload = (v,requireSheet) => {
    obj(v,['datasetKey','spreadsheetId','sheetName','sourcePeriod','maxRows','maxColumns'],2048,false);
    if (!['RESIDENCE_PERMIT_SERVICE_MONTHLY','PASSPORT_SERVICE_MONTHLY'].includes(v.datasetKey)) fail();
    if (v.spreadsheetId !== undefined && v.spreadsheetId !== null) {
      str(v.spreadsheetId,20,120,false);
      if (!/^[A-Za-z0-9_-]{20,120}$/.test(v.spreadsheetId)) fail();
    }
    if (requireSheet) str(v.sheetName,1,120,false);
    else str(v.sheetName,0,120,true);
    if (v.sourcePeriod !== undefined && v.sourcePeriod !== null) str(v.sourcePeriod,1,32,false);
    ['maxRows','maxColumns'].forEach(k => {
      if (v[k] !== undefined && (!Number.isSafeInteger(v[k]) || v[k] < 1 || v[k] > (k === 'maxRows' ? 10020 : 100))) fail();
    });
  };
  const sourceFactsKeys = ['quotaMPaspor','mPaspor','walkIn','priorityHumanRights','acceleration','bapService','totalApplications','totalIssuance','issuanceBiasa24','issuanceBiasa48','issuanceElektronik48','issuanceEPolikarbonat'];
  const sourceMapKeys = ['productKey','quantity','productQuantities'];
  const productQuantityKeys = ['issuanceBiasa24','issuanceBiasa48','issuanceElektronik48','issuanceEPolikarbonat'];
  switch (rpcName) {
    case 'previewImport':
    case 'commitImport':
      exact(1); str(args[0],1,1500000,false); return;
    case 'listGoogleSourceSheets':
      exact(1); sourcePayload(args[0],false); return;
    case 'previewGoogleSourceImport':
    case 'commitGoogleSourceImport':
      exact(1); sourcePayload(args[0],true); return;
    case 'getBackupSnapshotReconciliationPreviewV1':
      exact(0); return;
    case 'verifyBackupRecoverySnapshotV1':
      exact(2);
      if (!['RESIDENCE_PERMIT_SERVICE_MONTHLY','PASSPORT_SERVICE_MONTHLY','PASSPORT_SERVICE_MONTHLY_2025'].includes(args[0])) fail();
      str(args[1],20,120,false);
      if (!/^[A-Za-z0-9_-]{20,120}$/.test(args[1])) fail();
      return;
    case 'getDailyInputPolicyV1':
    case 'listDailyInputOffices':
      exact(0); return;
    case 'getDailyServiceContractV1':
      exact(1); str(args[0],1,32,false); return;
    case 'parseDailyNarrativeReportV1':
      exact(1); str(args[0],1,20000,false); return;
    case 'validateDailyInputPayloadV1':
    case 'submitDailyInput':
      exact(1); payload(args[0]); return;
    case 'listDailySubmissions':
      if (args.length > 1) fail();
      if (args.length === 1 && args[0] !== null && args[0] !== undefined) {
        obj(args[0],['status'],256,false);
        if (args[0].status !== undefined && !['DRAFT','SUBMITTED','APPROVED','REJECTED','VOID'].includes(String(args[0].status).toUpperCase())) fail();
      }
      return;
    case 'saveDailyDraft':
      if (args.length < 1 || args.length > 4) fail();
      payload(args[0]);
      str(args[1],0,20000,true);
      obj(args[2],sourceFactsKeys,2048,true);
      if (args[2]) Object.keys(args[2]).forEach(k => {
        const n = args[2][k];
        if (n !== null && !(typeof n === 'number' && Number.isSafeInteger(n) && n >= 0)) fail();
      });
      obj(args[3],sourceMapKeys,2048,true);
      if (args[3] && args[3].productKey !== undefined) str(args[3].productKey,1,64,false);
      if (args[3] && args[3].quantity !== undefined && !(typeof args[3].quantity === 'number' && Number.isSafeInteger(args[3].quantity) && args[3].quantity >= 0)) fail();
      if (args[3] && args[3].productQuantities !== undefined) {
        obj(args[3].productQuantities,productQuantityKeys,512,false);
        Object.keys(args[3].productQuantities).forEach(k => {
          const n = args[3].productQuantities[k];
          if (typeof n !== 'number' || !Number.isSafeInteger(n) || n < 0) fail();
        });
      }
      return;
    case 'reviewDailySubmission':
      exact(3); str(args[0],1,64,false); str(args[1],1,16,false); str(args[2],0,2000,false);
      if (!['APPROVE','REJECT'].includes(args[1].toUpperCase())) fail(); return;
    case 'correctDailySubmission':
      exact(3); str(args[0],1,64,false); payload(args[1]); str(args[2],1,2000,false); return;
    case 'voidDailySubmission':
    case 'reopenDailySubmission':
      exact(2); str(args[0],1,64,false); str(args[1],1,2000,false); return;
    default:
      return;
  }
}
