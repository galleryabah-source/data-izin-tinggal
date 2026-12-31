/**
 * Versioned argument contracts for dispatchable RPCs.
 * Every dispatchable manifest entry must have an explicit case below; unknown
 * RPC names fail closed. Update the manifest coverage test with each change.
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
  const isoCalendarDate = (v) => {
    str(v,10,10,false);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) fail();
    const parsed = new Date(v + 'T00:00:00.000Z');
    if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0,10) !== v) fail();
  };
  const payload = (v) => {
    obj(v,dailyKeys,12000,false);
    if (!v.measures || typeof v.measures !== 'object' || Array.isArray(v.measures)) fail();
    if (Object.keys(v.measures).some(k => !measureKeys.includes(k))) fail();
    if (Object.keys(v.measures).length > 17) fail();
    Object.keys(v.measures).forEach(k => {
      const n = v.measures[k];
      if (!((typeof n === 'number' && Number.isSafeInteger(n) && n >= 0) ||
            (typeof n === 'string' && n.length <= 16 && /^\d+$/.test(n) && Number.isSafeInteger(Number(n))))) fail();
    });
    str(v.submissionId,36,36,false);
    str(v.serviceFamily,1,32,false);
    isoCalendarDate(v.operationalDate);
    str(v.officeKey,1,128,false);
    str(v.contractVersion,1,64,false);
    if (v.lateEntryReason !== undefined) str(v.lateEntryReason,0,2000,false);
  };
  const sourcePayload = (v,requireSheet) => {
    obj(v,['datasetKey','spreadsheetId','sheetName','sourcePeriod','maxRows','maxColumns'],2048,false);
    if (!['RESIDENCE_PERMIT_SERVICE_MONTHLY','PASSPORT_SERVICE_MONTHLY'].includes(v.datasetKey)) fail();
    const configuredSourceIds = {
      RESIDENCE_PERMIT_SERVICE_MONTHLY: '1JEGcYrfWRoCyWXXqN_TBGC4fLsF-Y10bOVZPUlkkB4',
      PASSPORT_SERVICE_MONTHLY: '1-eEQBLa_FK4S9uD05SGHDUnjJuN7rEEhOCE1MC3S-84'
    };
    if (v.spreadsheetId !== undefined && v.spreadsheetId !== null) {
      str(v.spreadsheetId,20,120,false);
      if (v.spreadsheetId !== configuredSourceIds[v.datasetKey]) fail();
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
  const kanwilId = (v) => str(v,16,80,false);
  const kanwilReason = (v) => str(v,1,2000,false);
  const kanwilFilters = (v,allowed,maxBytes) => {
    obj(v,allowed,maxBytes,true);
    if (v) Object.keys(v).forEach(k => {
      if (['limit','page'].includes(k) && (!Number.isSafeInteger(v[k]) || v[k] < 1 || v[k] > 200)) fail();
      if (typeof v[k] === 'string' && v[k].length > 500) fail();
    });
  };
  const kanwilValuesPayload = (v) => {
    obj(v,['values','tanggal_pembayaran','tanggal_mulai_verifikasi','tanggal_auto_terbit','layanan','kategori_produk','nomor_permohonan','tanggal_permohonan','penjamin','nama','jenis_kelamin','tanggal_lahir','kebangsaan','no_passport','jenis_produk','tujuan','posisi_permohonan','status_permohonan'],14000,false);
    if (v.values !== undefined) obj(v.values,['tanggal_pembayaran','tanggal_mulai_verifikasi','tanggal_auto_terbit','layanan','kategori_produk','nomor_permohonan','tanggal_permohonan','penjamin','nama','jenis_kelamin','tanggal_lahir','kebangsaan','no_passport','jenis_produk','tujuan','posisi_permohonan','status_permohonan'],12000,false);
  };
  const kanwilApplicationPayload = (v) => {
    obj(v,['submissionId','sourceReason','values','tanggal_pembayaran','tanggal_mulai_verifikasi','tanggal_auto_terbit','layanan','kategori_produk','nomor_permohonan','tanggal_permohonan','penjamin','nama','jenis_kelamin','tanggal_lahir','kebangsaan','no_passport','jenis_produk','tujuan','posisi_permohonan','status_permohonan'],16000,false);
    if (v.values !== undefined) obj(v.values,['tanggal_pembayaran','tanggal_mulai_verifikasi','tanggal_auto_terbit','layanan','kategori_produk','nomor_permohonan','tanggal_permohonan','penjamin','nama','jenis_kelamin','tanggal_lahir','kebangsaan','no_passport','jenis_produk','tujuan','posisi_permohonan','status_permohonan'],12000,false);
    str(v.submissionId,16,80,false);
    if (v.sourceReason !== undefined) str(v.sourceReason,0,250,false);
  };

  const kanwilImportFields = ['tanggal_pembayaran','tanggal_mulai_verifikasi','tanggal_auto_terbit','layanan','kategori_produk','nomor_permohonan','tanggal_permohonan','penjamin','nama','jenis_kelamin','tanggal_lahir','kebangsaan','no_passport','jenis_produk','tujuan','posisi_permohonan','status_permohonan'];
  const kanwilImportRecord = (v) => {
    obj(v,['sourceRowNumber','rawValues','normalizedValues','values','warnings','fieldEvidence','validationErrors','validationWarnings','rowGeometry'],100000,false);
    if (v.sourceRowNumber !== undefined && v.sourceRowNumber !== null &&
        (!Number.isSafeInteger(v.sourceRowNumber) || v.sourceRowNumber < 1 || v.sourceRowNumber > 1000000)) fail();
    ['rawValues','normalizedValues','values'].forEach(key => {
      if (v[key] === undefined || v[key] === null) return;
      obj(v[key],kanwilImportFields,12000,false);
      Object.keys(v[key]).forEach(field => {
        const value=v[key][field];
        if (value !== null && value !== undefined &&
            !((typeof value === 'string' && value.length <= 500) ||
              (typeof value === 'number' && Number.isFinite(value)))) fail();
      });
    });
    if (v.fieldEvidence !== undefined && v.fieldEvidence !== null) {
      obj(v.fieldEvidence,kanwilImportFields,250000,false);
      Object.keys(v.fieldEvidence).forEach(field => {
        const cell=v.fieldEvidence[field];
        obj(cell,['cellStatus','bbox','columnBounds','wordCount','words','meanConfidence','reviewFlags'],240000,false);
        if (cell.columnBounds !== undefined && cell.columnBounds !== null) {
          obj(cell.columnBounds,['left','right'],256,false);
          ['left','right'].forEach(k => { if (cell.columnBounds[k] !== undefined && !Number.isFinite(cell.columnBounds[k])) fail(); });
        }
        if (cell.bbox !== undefined && cell.bbox !== null) {
          obj(cell.bbox,['x0','y0','x1','y1'],256,false);
          ['x0','y0','x1','y1'].forEach(k => { if (cell.bbox[k] !== undefined && !Number.isFinite(cell.bbox[k])) fail(); });
        }
        if (cell.wordCount !== undefined && (!Number.isSafeInteger(cell.wordCount) || cell.wordCount < 0 || cell.wordCount > 2000)) fail();
        if (cell.words !== undefined && (!Array.isArray(cell.words) || cell.words.length > 2000)) fail();
        if (cell.reviewFlags !== undefined && (!Array.isArray(cell.reviewFlags) || cell.reviewFlags.length > 100 || cell.reviewFlags.some(x => typeof x !== 'string' || x.length > 120))) fail();
        if (cell.cellStatus !== undefined && !['CAPTURED','EMPTY','REVIEW'].includes(cell.cellStatus)) fail();
        if (cell.meanConfidence !== undefined && cell.meanConfidence !== null && (!Number.isFinite(cell.meanConfidence) || cell.meanConfidence < 0 || cell.meanConfidence > 100)) fail();
        if (cell.words !== undefined) cell.words.forEach(word => {
          obj(word,['text','confidence','bbox'],2048,false);
          str(word.text,0,500,false);
          if (word.confidence !== undefined && word.confidence !== null && (!Number.isFinite(word.confidence) || word.confidence < 0 || word.confidence > 100)) fail();
          if (word.bbox !== undefined && word.bbox !== null) {
            obj(word.bbox,['x0','y0','x1','y1'],256,false);
            ['x0','y0','x1','y1'].forEach(k => { if (word.bbox[k] !== undefined && !Number.isFinite(word.bbox[k])) fail(); });
          }
        });
      });
    }
    ['warnings','validationErrors','validationWarnings'].forEach(key => {
      if (v[key] === undefined || v[key] === null) return;
      if (!Array.isArray(v[key]) || v[key].length > 100 || JSON.stringify(v[key]).length > 20000) fail();
      v[key].forEach(item => {
        if (typeof item === 'string') { if (item.length > 500) fail(); return; }
        obj(item,['field','code'],1024,false);
        if (item.field !== undefined) str(item.field,1,80,false);
        if (item.code !== undefined) str(item.code,1,160,false);
      });
    });
    if (v.rowGeometry !== undefined && v.rowGeometry !== null) {
      obj(v.rowGeometry,['yStart','yEnd','lineCount','gapBefore','boundaryReason','hasAnyDateAnchor','hasPaymentDateAnchor','dateAnchorFields','lineYCoordinates','segmentationMethod','confidence'],16000,false);
      ['yStart','yEnd','gapBefore'].forEach(k => { if (v.rowGeometry[k] !== undefined && !Number.isFinite(v.rowGeometry[k])) fail(); });
      ['lineCount'].forEach(k => { if (v.rowGeometry[k] !== undefined && (!Number.isSafeInteger(v.rowGeometry[k]) || v.rowGeometry[k] < 0 || v.rowGeometry[k] > 10000)) fail(); });
      ['hasAnyDateAnchor','hasPaymentDateAnchor'].forEach(k => { if (v.rowGeometry[k] !== undefined && typeof v.rowGeometry[k] !== 'boolean') fail(); });
      ['dateAnchorFields','lineYCoordinates'].forEach(k => { if (v.rowGeometry[k] !== undefined && (!Array.isArray(v.rowGeometry[k]) || v.rowGeometry[k].length > 2000)) fail(); });
      if (v.rowGeometry.dateAnchorFields && v.rowGeometry.dateAnchorFields.some(x => typeof x !== 'string' || !kanwilImportFields.includes(x))) fail();
      if (v.rowGeometry.lineYCoordinates && v.rowGeometry.lineYCoordinates.some(x => !Number.isFinite(x))) fail();
      if (v.rowGeometry.boundaryReason !== undefined) str(v.rowGeometry.boundaryReason,0,160,false);
      if (v.rowGeometry.segmentationMethod !== undefined) str(v.rowGeometry.segmentationMethod,0,160,false);
      if (v.rowGeometry.confidence !== undefined && !['HIGH','MEDIUM','LOW','AMBIGUOUS'].includes(v.rowGeometry.confidence)) fail();
    }
  };

  const adminEmail = (v) => {
    str(v,3,254,false);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) fail();
  };
  const auditFilters = (v) => {
    obj(v,['actor','action','datasetKey','status','from','to','limit'],2048,true);
    if (!v) return;
    ['actor','action','datasetKey','status','from','to'].forEach(k => {
      if (v[k] !== undefined && v[k] !== null) str(v[k],0,k==='actor'?254:64,false);
    });
    if (v.limit !== undefined && (!Number.isSafeInteger(v.limit) || v.limit < 1 || v.limit > 200)) fail();
    ['from','to'].forEach(k => {
      if (v[k]) isoCalendarDate(v[k]);
    });
  };
  const runningTextPayload = (v) => {
    obj(v,['contentId','content','status','priority','startAt','endAt'],4096,false);
    str(v.content,1,1000,false);
    if (v.contentId !== undefined && v.contentId !== null) str(v.contentId,0,80,false);
    if (v.status !== undefined && !['ACTIVE','INACTIVE'].includes(String(v.status).toUpperCase())) fail();
    if (v.priority !== undefined && (!Number.isSafeInteger(v.priority) || v.priority < 0)) fail();
    ['startAt','endAt'].forEach(k => {
      if (v[k] !== undefined && v[k] !== null) str(v[k],0,64,false);
    });
  };

  const datasetKey = (v) => {
    str(v,1,64,false);
    if (!['RESIDENCE_PERMIT_SERVICE_MONTHLY','PASSPORT_SERVICE_MONTHLY','PASSPORT_SERVICE_MONTHLY_2025'].includes(v)) fail();
  };
  const period = (v) => {
    str(v,7,7,false);
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(v)) fail();
  };
  const dashboardFilters = (v,allowYear) => {
    obj(v,allowYear?['tahun','periode','kantor_imigrasi','metric']:['periode','kantor_imigrasi','metric'],2048,true);
    if (!v) return;
    if (v.periode !== undefined && v.periode !== '') period(v.periode);
    if (v.kantor_imigrasi !== undefined) str(v.kantor_imigrasi,0,200,false);
    if (v.tahun !== undefined && allowYear && !['2025','2026'].includes(String(v.tahun))) fail();
    if (v.metric !== undefined) str(v.metric,1,64,false);
  };
  const publicTvFilters = (v) => {
    obj(v,['periode','kantor_imigrasi','metric'],1024,true);
    if (!v) return;
    if (v.periode !== undefined && v.periode !== '') period(v.periode);
    if (v.kantor_imigrasi !== undefined) str(v.kantor_imigrasi,0,200,false);
    if (v.metric !== undefined) str(v.metric,1,64,false);
  };
  const publicTvOfficeYoyFilters = (v) => {
    obj(v,['kantor_imigrasi','periodEnd'],512,false);
    str(v.kantor_imigrasi,1,200,false);
    if (v.periodEnd !== undefined && v.periodEnd !== '') period(v.periodEnd);
  };
  const drilldownFilters = (v) => {
    obj(v,['periode','kantor_imigrasi','search','sortBy','sortDir','page','pageSize'],4096,true);
    if (!v) return;
    ['periode','kantor_imigrasi','search','sortBy','sortDir'].forEach(k => {
      if (v[k] !== undefined && v[k] !== null) str(v[k],0,k==='kantor_imigrasi'?200:128,false);
    });
    if (v.periode) period(v.periode);
    if (v.page !== undefined && (!Number.isSafeInteger(v.page) || v.page < 1 || v.page > 100000)) fail();
    if (v.pageSize !== undefined && (!Number.isSafeInteger(v.pageSize) || v.pageSize < 10 || v.pageSize > 100)) fail();
    if (v.sortDir !== undefined && !['asc','desc'].includes(String(v.sortDir).toLowerCase())) fail();
  };
  const exportFilters = (v) => {
    obj(v,['periode','kantor_imigrasi'],1024,true);
    if (!v) return;
    if (v.periode !== undefined && v.periode !== '') period(v.periode);
    if (v.kantor_imigrasi !== undefined) str(v.kantor_imigrasi,0,200,false);
  };
  switch (rpcName) {



    case 'getGoogleIdentityClientConfigV1':
    case 'identityGatewayLogoutV1':
    case 'getBootstrap':
    case 'getDailyBootstrap':
    case 'provisionDailyInputStorageV1':
    case 'getMpasporQuotaDashboard':
    case 'ensureOfficeReferenceSheet':
    case 'getWorkspaceIdentityUatProbeV1':
    case 'verifyResidencePermitMonthlyIntegrity':
    case 'runDashboardRegressionSmokeV1':
    case 'runProductionSmokeTestV1':
      exact(0); return;
    case 'beginGoogleIdentitySignInV1':
      exact(1); str(args[0],32,256,false); return;
    case 'hasPermission':
      exact(1); str(args[0],1,128,false); return;
    case 'getMyPermissions':
      exact(0); return;
    case 'redeemGoogleInvitationV1':
      exact(3); str(args[0],32,256,false); str(args[1],100,12000,false); str(args[2],20,256,false); return;
    case 'verifyDatasetIntegrityV1':
      exact(1); datasetKey(args[0]); return;
    case 'verifyResidencePermitExportV1':
      if (args.length > 1) fail(); exportFilters(args[0]); return;
    case 'getDashboardSummary':
    case 'getDatasetHealthCenterV1':
    case 'verifyDatasetRegistryIntegrityV1':
    case 'getProductionEvidenceCenterV1':
    case 'verifyPassportServiceMonthly':
    case 'verifyPassportServiceMonthly2026Ytd':
    case 'verifyPassportServiceMonthly2025':
    case 'verifyPassportYearOverYearForensic':
    case 'verifyOfficeReferenceCoordinatesV1':
    case 'getOfficeReferenceStatus':
    case 'seedOfficeReferenceDraft':
    case 'prepareOfficeReferenceDraftMetadata':
    case 'previewOfficeReferenceGeocoding':
      exact(0); return;
    case 'getResidencePermitDashboard':
    case 'getResidencePermitMap':
    case 'getCrossServiceReporting':
      exact(1); dashboardFilters(args[0],false); return;
    case 'getPassportDashboard':
    case 'getPassportMap':
      exact(1); dashboardFilters(args[0],true); return;
    case 'getPublicTvResidenceDashboard':
    case 'getPublicTvPassportDashboard':
    case 'getPublicTvResidenceMap':
    case 'getPublicTvPassportMap':
      exact(1); publicTvFilters(args[0]); return;
    case 'getPublicTvPassportOfficeYoYContext':
      exact(1); publicTvOfficeYoyFilters(args[0]); return;
    case 'getResidencePermitDrilldown':
    case 'getPassportDrilldown':
      exact(1); drilldownFilters(args[0]); return;
    case 'exportResidencePermitMonthly':
    case 'exportPassportServiceMonthly':
    case 'verifyPassportServiceExportV1':
      if (args.length > 1) fail(); exportFilters(args[0]); return;
    case 'listDatasets':
    case 'listPeriodClosures':
    case 'getPublicTvRunningTexts':
    case 'getPublicTvAnalyticalRunningTexts':
    case 'getPublicTvPassportYoYContext':
    case 'getPublicTvPassportServiceYoYContext':
    case 'getPublicTvServicePoints':
    case 'getPublicTvMpasporQuota':
      exact(0); return;
    case 'closePeriod':
    case 'reopenPeriod':
      exact(3); datasetKey(args[0]); period(args[1]); str(args[2],1,2000,false); return;
    case 'createPassportServiceSnapshot':
    case 'createPassportServiceMonthly2025Snapshot':
      exact(0); return;
    case 'verifyPassportServiceSnapshot':
    case 'verifyPassportServiceMonthly2025Snapshot':
      exact(1); str(args[0],20,120,false);
      if (!/^[A-Za-z0-9_-]{20,120}$/.test(args[0])) fail(); return;
    case 'repairPassportServiceMonthly2025DerivedTotal':
      exact(0); return;
    case 'getPassportYearOverYearAnalytics':
      exact(1);
      obj(args[0],['baseYear','compareYear','periodEnd'],256,true);
      if (args[0]) {
        if (args[0].baseYear !== undefined && args[0].baseYear !== '2025') fail();
        if (args[0].compareYear !== undefined && args[0].compareYear !== '2026') fail();
        if (args[0].periodEnd !== undefined && args[0].periodEnd !== '') period(args[0].periodEnd);
      }
      return;
    case 'adminCreateUser':
      exact(3); adminEmail(args[0]); str(args[1],1,120,false);
      if (!['ADMIN','SUPERVISOR','OPERATOR','VIEWER','AUDITOR'].includes(String(args[2]).toUpperCase())) fail();
      return;
    case 'adminCreateInvitationV1':
      exact(3); adminEmail(args[0]); str(args[1],1,120,false);
      if (!['ADMIN','SUPERVISOR','OPERATOR','VIEWER','AUDITOR'].includes(String(args[2]).toUpperCase())) fail();
      return;
    case 'listAuditEventsAdmin':
      if (args.length > 1) fail(); auditFilters(args[0]); return;
    case 'getBackupRecoveryCenterV1':
    case 'getBackupConfig':
    case 'createResidencePermitSnapshot':
    case 'listRunningTextsAdmin':
    case 'getActiveRunningTexts':
      exact(0); return;
    case 'setBackupFolder':
      exact(1); str(args[0],1,256,false); return;
    case 'verifyResidencePermitSnapshot':
      exact(1); str(args[0],20,120,false);
      if (!/^[A-Za-z0-9_-]{20,120}$/.test(args[0])) fail(); return;
    case 'saveRunningText':
      exact(1); runningTextPayload(args[0]); return;
    case 'deleteRunningText':
      exact(1); str(args[0],1,80,false); return;
    case 'getKanwilEntryStatus':
    case 'verifyKanwilStorageTargetsV1':
    case 'provisionKanwilStagingFromConfiguredId':
      exact(0); return;
    case 'saveKanwilApplication':
      exact(1); kanwilApplicationPayload(args[0]); return;
    case 'saveKanwilImportBatch':
      exact(1);
      obj(args[0],['sourceChannel','sourceFile','records','sourceEvidence','sourceExportedAt','sourceAuthorizationRef','contractVersion','parserVersion'],15000000,false);
      if (!['CSV','EXCEL','SCREENSHOT','CAMERA_PHOTO'].includes(String(args[0].sourceChannel||'').toUpperCase())) fail();
      obj(args[0].sourceFile,['name','sha256','size','mime','base64Data'],14000000,false);
      str(args[0].sourceFile.name,1,255,false); str(args[0].sourceFile.sha256,64,64,false);
      if (!/^[a-f0-9]{64}$/i.test(args[0].sourceFile.sha256)) fail();
      if (!Number.isSafeInteger(args[0].sourceFile.size) || args[0].sourceFile.size < 1 || args[0].sourceFile.size > 10485760) fail();
      str(args[0].sourceFile.base64Data,1,14000000,false);
      if (!Array.isArray(args[0].records) || args[0].records.length < 1 || args[0].records.length > 500) fail();
      if (JSON.stringify(args[0].records).length > 12000000) fail();
      args[0].records.forEach(kanwilImportRecord);
      const channel = String(args[0].sourceChannel || '').toUpperCase();
      const evidence = args[0].sourceEvidence;
      if (['CSV','EXCEL'].includes(channel)) {
        obj(evidence,['version','sourceDataRowCount','parsedRecordCount','sourceRowNumbers','measurement','sheetName','headerRowNumber'],2000000,false);
        if (evidence.version !== 'KANWIL_SOURCE_ROW_EVIDENCE_V1') fail();
        if (!Number.isSafeInteger(evidence.sourceDataRowCount) || evidence.sourceDataRowCount !== args[0].records.length) fail();
        if (!Number.isSafeInteger(evidence.parsedRecordCount) || evidence.parsedRecordCount !== args[0].records.length) fail();
        if (!Array.isArray(evidence.sourceRowNumbers) || evidence.sourceRowNumbers.length !== args[0].records.length) fail();
        evidence.sourceRowNumbers.forEach((rowNumber,index) => {
          if (!Number.isSafeInteger(rowNumber) || rowNumber < 1) fail();
          if (Number(args[0].records[index] && args[0].records[index].sourceRowNumber) !== rowNumber) fail();
        });
        if (evidence.measurement !== undefined) str(evidence.measurement,1,120,false);
        if (evidence.sheetName !== undefined) str(evidence.sheetName,1,120,false);
        if (evidence.headerRowNumber !== undefined && (!Number.isSafeInteger(evidence.headerRowNumber) || evidence.headerRowNumber < 1)) fail();
      } else if (evidence !== undefined && evidence !== null) {
        obj(evidence,['version','sourceDataRowCount','parsedRecordCount','sourceRowNumbers','measurement','sheetName','headerRowNumber'],2000000,false);
      }
      return;
    case 'listKanwilApplications':
      exact(1); kanwilFilters(args[0],['state','limit'],1024); return;
    case 'getKanwilWorkspaceDataV1':
      exact(1); kanwilFilters(args[0],['periodMode','periodMonth','periodYear','fromDate','toDate','search','layanan','kategori_produk','jenis_produk','kebangsaan','tujuan','posisi_permohonan','status_permohonan','limit','page'],4096); return;
    case 'reconcileKanwilBatch':
    case 'inspectKanwilRecovery':
      exact(1); str(args[0],1,80,false); return;
    case 'requestKanwilRecoveryPlanApproval':
      exact(2); str(args[0],1,80,false); kanwilReason(args[1]); return;
    case 'approveKanwilRecoveryPlan':
      exact(4); str(args[0],1,80,false); str(args[1],1,120,false);
      str(args[2],64,64,false); if(!/^[a-f0-9]{64}$/i.test(args[2])) fail();
      kanwilReason(args[3]); return;
    case 'cancelKanwilIncompleteEntriesV1':
      exact(1); kanwilReason(args[0]); return;
    case 'permanentlyDeleteKanwilUatSampleV1':
      exact(2); str(args[0],1,80,false); kanwilReason(args[1]); return;
    case 'reviseKanwilApplication':
      exact(5); str(args[0],1,80,false);
      if (!Number.isSafeInteger(args[1]) || args[1] < 1) fail();
      kanwilValuesPayload(args[2]); kanwilReason(args[3]); str(args[4],0,80,true); return;
    case 'reviewKanwilApplication':
      exact(3); str(args[0],1,80,false); if (!['APPROVE','REJECT'].includes(String(args[1]).toUpperCase())) fail(); kanwilReason(args[2]); return;
    case 'commitKanwilApplication':
      exact(2); str(args[0],1,80,false); kanwilReason(args[1]); return;
    case 'resolveKanwilDuplicateV1':
      exact(3); str(args[0],1,80,false);
      if (!['CONFIRMED_DUPLICATE','POSSIBLE_REVISION','ESCALATE'].includes(String(args[1]).toUpperCase())) fail();
      str(args[2],8,2000,false); return;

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
      fail();
  }
}
