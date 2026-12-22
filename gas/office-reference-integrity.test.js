'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

const source=fs.readFileSync(path.join(__dirname,'OfficeReferenceService.gs'),'utf8');
function extract(name){
  const start=source.indexOf('function '+name+'(');
  assert(start>=0,'Source function exists: '+name);
  const end=source.indexOf('\n}',start);
  assert(end>start,'Source function has a closing boundary: '+name);
  return source.slice(start,end+2);
}
const statusSource=extract('getOfficeReferenceStatus_');
assert(statusSource.includes('READ_CACHE_TTL_SEC'),'Office reference readiness uses the shared cache TTL, not a longer independent TTL');
const verifySource=extract('verifyOfficeReferenceCoordinatesV1');
const parseCoordinate=value=>{
  if(value===null||value===undefined||(typeof value!=='number'&&typeof value!=='string'))return null;
  if(typeof value==='string'&&value.trim()==='')return null;
  const number=Number(value);
  return Number.isFinite(number)?number:null;
};
const referenceHeaders=['office_key','kantor_imigrasi','address','latitude','longitude','source_url','verified_at','status'];
function statusHarness(referenceRows,sourceRows=[['kantor_imigrasi'],['OFFICE A']]){
  const sheets={
    'RESIDENCE_PERMIT_SERVICE_MONTHLY':{getDataRange:()=>({getValues:()=>sourceRows})},
    OFFICE_REFERENCE:{getDataRange:()=>({getValues:()=>referenceRows})}
  };
  const fn=new Function('readCacheKey_','readCacheGet_','readCachePut_','getDb_','APP','parseOfficeCoordinate_','READ_CACHE_TTL_SEC',statusSource+
    '\nreturn getOfficeReferenceStatus_;')(
      ()=> 'cache-key',()=>null,(_key,value,ttl)=>{assert.equal(ttl,10,'Office reference readiness uses the shared 10-second cache TTL');return value;},
      ()=>({getSheetByName:name=>sheets[name]||null}),
      {SHEET_PREFIX:''},parseCoordinate,10
    );
  return fn();
}
const validRow=['OFFICE_A','OFFICE A','Address',-6.2,107.1,'https://example.invalid','2026-01-01','VERIFIED'];
{
  const result=statusHarness([referenceHeaders,validRow]);
  assert.equal(result.ready,true,'A unique, valid office reference is ready');
}
{
  const result=statusHarness([referenceHeaders,validRow,validRow.slice()]);
  assert.deepEqual(result.invalidOffices,['OFFICE A'],'Duplicate office names fail closed');
  assert.equal(result.ready,false,'Duplicate office names prevent readiness');
}
{
  const second=['OFFICE_A','OFFICE B','Address',-6.3,107.2,'https://example.invalid','2026-01-01','VERIFIED'];
  const result=statusHarness([referenceHeaders,validRow,second],[['kantor_imigrasi'],['OFFICE A'],['OFFICE B']]);
  assert.deepEqual(result.invalidOffices,['OFFICE A','OFFICE B'],'Duplicate office keys invalidate both mapped offices');
  assert.equal(result.ready,false);
}
{
  const duplicateHeader=referenceHeaders.concat('status');
  assert.throws(()=>statusHarness([duplicateHeader,validRow]),/OFFICE_REFERENCE_SCHEMA_MISMATCH/,
    'Duplicate required reference headers are rejected');
}
{
  assert.throws(()=>statusHarness([referenceHeaders,validRow],[['office_name'],['OFFICE A']]),/RESIDENCE_DATASET_SCHEMA_MISMATCH/,
    'Missing source office identity header is rejected');
}
function verificationHarness(rows){
  const calls={writes:0,audits:0};
  const sheet={
    getDataRange:()=>({getValues:()=>rows}),
    getRange:()=>({setValues:()=>{calls.writes++;}})
  };
  const lock={tryLock:()=>true,releaseLock:()=>{}};
  const fn=new Function('requirePermission_','LockService','getDb_','nowIso_','appendAudit_',verifySource+
    '\nreturn verifyOfficeReferenceCoordinatesV1;')(
      ()=>{}, {getScriptLock:()=>lock},
      ()=>({getSheetByName:()=>sheet}),
      ()=> '2026-12-22T00:00:00.000Z',
      ()=>{calls.audits++;}
    );
  return {run:fn,calls};
}
const expected=[
  ['KANIM_KELAS_I_NON_TPI_BEKASI','KANIM KELAS I NON TPI BEKASI'],
  ['KANIM_KELAS_I_NON_TPI_BOGOR','KANIM KELAS I NON TPI BOGOR'],
  ['KANIM_KELAS_I_NON_TPI_DEPOK','KANIM KELAS I NON TPI DEPOK'],
  ['KANIM_KELAS_I_NON_TPI_KARAWANG','KANIM KELAS I NON TPI KARAWANG'],
  ['KANIM_KELAS_I_NON_TPI_TASIKMALAYA','KANIM KELAS I NON TPI TASIKMALAYA'],
  ['KANIM_KELAS_I_TPI_BANDUNG','KANIM KELAS I TPI BANDUNG'],
  ['KANIM_KELAS_I_TPI_CIREBON','KANIM KELAS I TPI CIREBON'],
  ['KANIM_KELAS_II_NON_TPI_GARUT','KANIM KELAS II NON TPI GARUT'],
  ['KANIM_KELAS_II_NON_TPI_SUKABUMI','KANIM KELAS II NON TPI SUKABUMI'],
  ['KANIM_KELAS_III_NON_TPI_CIANJUR','KANIM KELAS III NON TPI CIANJUR']
];
const verificationRows=[referenceHeaders];
expected.forEach(([key,name])=>verificationRows.push([key,name,'Address',-6.2,107.1,'https://example.invalid','','PENDING']));
{
  const duplicate=verificationRows.map(row=>row.slice());
  duplicate.push(duplicate[1].slice());
  const h=verificationHarness(duplicate);
  assert.throws(()=>h.run(),/DUPLICATE_KEY|DUPLICATE_OFFICE/,
    'Coordinate verification rejects duplicate reference identities');
  assert.equal(h.calls.writes,0,'Duplicate identity rejection happens before any sheet write');
  assert.equal(h.calls.audits,0,'Rejected verification does not append a success audit');
}
{
  const duplicateHeader=referenceHeaders.concat('office_key');
  const h=verificationHarness([duplicateHeader,...verificationRows.slice(1)]);
  assert.throws(()=>h.run(),/OFFICE_REFERENCE_SCHEMA_MISMATCH/,
    'Coordinate verification rejects duplicate required headers');
  assert.equal(h.calls.writes,0);
}

/* Shared verified-office index contract used by Dashboard GIS and M-Paspor. */
const officeIndexSource=source.slice(source.indexOf('function getVerifiedOfficeReferenceIndex_('),
  source.indexOf('\nfunction getOfficeReferenceStatus()',source.indexOf('function getVerifiedOfficeReferenceIndex_(')));
assert(officeIndexSource.includes('function getVerifiedOfficeReferenceIndex_()'),'Shared office index source exists');
function sharedIndexHarness(rows){
  const fn=new Function('getDb_','parseOfficeCoordinate_',officeIndexSource+
    '\nreturn getVerifiedOfficeReferenceIndex_;')(
      ()=>({getSheetByName:()=>({getDataRange:()=>({getValues:()=>rows})})}),
      (value,min,max)=>{
        if(value===null||value===undefined||(typeof value!=='number'&&typeof value!=='string'))return null;
        if(typeof value==='string'&&value.trim()==='')return null;
        const number=Number(value);
        return Number.isFinite(number)&&number>=min&&number<=max?number:null;
      }
    );
  return fn();
}
{
  const result=sharedIndexHarness([referenceHeaders,validRow]);
  assert.equal(result.verifiedCount,1);
  assert.equal(result.byOffice['OFFICE A'].office_key,'OFFICE_A');
  assert.equal(result.byOffice['OFFICE A'].latitude,-6.2);
}
{
  assert.throws(()=>sharedIndexHarness([referenceHeaders,validRow,validRow.slice()]),/OFFICE_REFERENCE_DUPLICATE_OFFICE/,
    'Shared index rejects duplicate office names');
}
{
  const second=['OFFICE_A','OFFICE B','Address',-6.3,107.2,'https://example.invalid','2026-01-01','VERIFIED'];
  assert.throws(()=>sharedIndexHarness([referenceHeaders,validRow,second]),/OFFICE_REFERENCE_DUPLICATE_KEY/,
    'Shared index rejects duplicate office keys');
}
{
  const pending=validRow.slice();pending[7]='PENDING';
  const missingKey=pending.slice();missingKey[0]='';
  assert.throws(()=>sharedIndexHarness([referenceHeaders,missingKey]),/OFFICE_REFERENCE_IDENTITY_MISSING/,
    'Shared index rejects rows with incomplete identity');
}
{
  const invalid=validRow.slice();invalid[3]='91';
  assert.throws(()=>sharedIndexHarness([referenceHeaders,invalid]),/OFFICE_REFERENCE_VERIFIED_ROW_INVALID/,
    'Shared index rejects invalid coordinates on VERIFIED rows');
}
const dashboardSource=fs.readFileSync(path.join(__dirname,'DashboardService.gs'),'utf8');
const quotaSource=fs.readFileSync(path.join(__dirname,'MpasporQuotaService.gs'),'utf8');
const mapFunction=dashboardSource.slice(dashboardSource.indexOf('function getServiceMap_('),dashboardSource.indexOf('\nfunction csvEscape_'));
const quotaFunction=quotaSource.slice(quotaSource.indexOf('function getPublicTvMpasporQuota('),quotaSource.indexOf('\nfunction ',quotaSource.indexOf('function getPublicTvMpasporQuota(')+10));
assert(mapFunction.includes('getVerifiedOfficeReferenceIndex_()'),
  'Dashboard GIS uses the shared office identity index');
assert(quotaFunction.includes('getVerifiedOfficeReferenceIndex_()'),
  'M-Paspor public quota uses the shared office identity index');
assert(!/Object\.fromEntries\(rh\.map/.test(mapFunction),
  'Dashboard GIS no longer uses last-row-wins reference indexing');
assert(!/Object\.fromEntries\(rh\.map/.test(quotaFunction),
  'M-Paspor no longer builds an independent reference index');


/* Office-reference mutations must advance the shared cache generation. */
const ensureSource=extract('ensureOfficeReferenceSheet');
const seedSource=extract('seedOfficeReferenceDraft');
const repairSource=extract('prepareOfficeReferenceDraftMetadata');
assert(ensureSource.indexOf('setValues([header])')<ensureSource.indexOf('bumpReadCacheGeneration_()'),
  'Creating OFFICE_REFERENCE advances cache generation after sheet creation');
assert(seedSource.includes('if(rows.length){')&&
  seedSource.indexOf('setValues(rows)')<seedSource.indexOf('bumpReadCacheGeneration_()'),
  'Seeding draft office references advances cache generation only after inserted rows');
assert(repairSource.includes('if(updated){')&&repairSource.indexOf('bumpReadCacheGeneration_()')<repairSource.indexOf('appendAudit_'),
  'Repairing draft office metadata advances cache generation only when rows changed');
assert(verifySource.includes('if(changed.length){')&&
  verifySource.indexOf('setValues(values.slice(1))')<verifySource.indexOf('bumpReadCacheGeneration_()'),
  'Coordinate verification advances cache generation after canonical reference writes');

console.log('Office reference integrity contract passed: unique schemas, office names, office keys, and pre-write verification guards.');
