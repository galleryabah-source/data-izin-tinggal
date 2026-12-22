'use strict';
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');

const source=fs.readFileSync(path.join(__dirname,'PublicTvService.gs'),'utf8');
const api=new Function(source+'\nreturn {sanitizePublicTvFilters_,sanitizePublicTvDashboard_,sanitizePublicTvMap_,getPublicTvRunningTexts,getPublicTvAnalyticalRunningTexts,getPublicTvPassportYoYContext,getPublicTvServicePoints};')();

const filters=api.sanitizePublicTvFilters_({
  periode:'2026-11-EXTRA',
  kantor_imigrasi:'X'.repeat(250),
  metric:'Y'.repeat(100),
  email:'attacker@example.com',
  spreadsheetId:'private-sheet'
});
assert.deepEqual(filters,{
  periode:'2026-11',
  kantor_imigrasi:'X'.repeat(200),
  metric:'Y'.repeat(80)
},'Public TV filters are bounded and only supported fields survive');

const dashboard=api.sanitizePublicTvDashboard_({
  datasetKey:'PASSPORT_SERVICE_MONTHLY',
  rowCount:'80',
  metric:'total',
  grandTotal:'327088',
  monthly:[{periode:'2026-01',total:'10',rows:'2',email:'private@example.com',rawRow:['private']}],
  offices:[{kantor_imigrasi:'KANIM TEST',total:'10',rows:'2',password_hash:'secret'}],
  services:[{key:'elektronik_48',total:'10',no_paspor:'X1234567'}],
  filters:{periode:'2026-01',kantor_imigrasi:'KANIM TEST',metric:'total',availablePeriods:['2026-01'],availableOffices:['KANIM TEST'],userEmail:'private@example.com'},
  users:[{email:'private@example.com'}],
  spreadsheetId:'private-sheet',
  rawRows:[['private']]
});
assert.deepEqual(dashboard,{
  datasetKey:'PASSPORT_SERVICE_MONTHLY',
  rowCount:80,
  metric:'total',
  grandTotal:327088,
  monthly:[{periode:'2026-01',total:10,rows:2}],
  offices:[{kantor_imigrasi:'KANIM TEST',total:10,rows:2}],
  services:[{key:'elektronik_48',total:10}],
  filters:{periode:'2026-01',kantor_imigrasi:'KANIM TEST',metric:'total',availablePeriods:['2026-01'],availableOffices:['KANIM TEST']}
},'Public dashboard projection is an explicit aggregate-only allowlist');

const map=api.sanitizePublicTvMap_({
  datasetKey:'RESIDENCE_PERMIT_SERVICE_MONTHLY',
  rowCount:1,metric:'total',
  filters:{periode:'2026-01',kantor_imigrasi:'KANIM TEST',metric:'total',userEmail:'private@example.com'},
  markers:[{kantor_imigrasi:'KANIM TEST',latitude:-6.9,longitude:107.6,total:12,metricValue:12,rows:1,address:'private address',email:'private@example.com',rawRow:['x']},{kantor_imigrasi:'KANIM NO COORD',latitude:null,longitude:'',total:0,metricValue:0,rows:0}],
  rawRows:[['x']]
});
assert.deepEqual(map,{
  datasetKey:'RESIDENCE_PERMIT_SERVICE_MONTHLY',
  rowCount:1,metric:'total',
  filters:{periode:'2026-01',kantor_imigrasi:'KANIM TEST',metric:'total'},
  markers:[{kantor_imigrasi:'KANIM TEST',latitude:-6.9,longitude:107.6,total:12,metricValue:12,rows:1},{kantor_imigrasi:'KANIM NO COORD',latitude:null,longitude:null,total:0,metricValue:0,rows:0}]
},'Public map projection strips unapproved marker and identity fields');

assert.deepEqual(api.getPublicTvRunningTexts(),[],
  'Administrator-authored manual running text remains private by default');

const mockReport={
  totals:{combined:100,residence:40,passport:60,privateIdentity:'must-not-escape'},
  monthly:[{periode:'2026-01',residenceTotal:40,passportTotal:60,combinedTotal:100,rawRows:['private']}],
  offices:[{kantor_imigrasi:'KANIM TEST',residenceTotal:40,passportTotal:60,combinedTotal:100,residenceRows:1,passportRows:1,email:'private@example.com'}]
};
const analyticalApi=new Function('getCrossServiceReporting_',source+
  '\nreturn getPublicTvAnalyticalRunningTexts;')(()=>mockReport);
const narratives=analyticalApi();
assert(narratives.length>0,'Aggregate analytical public narratives are generated');
for(const item of narratives){
  assert.equal(typeof item.text,'string','Narrative exposes text only as content');
  assert.equal(Object.hasOwn(item,'email'),false,'Narrative does not expose identity fields');
  assert.equal(Object.hasOwn(item,'rawRows'),false,'Narrative does not expose raw source rows');
  assert.equal(Object.hasOwn(item,'privateIdentity'),false,'Narrative does not expose private report properties');
}
const officeNarrative=narratives.find(x=>x.type==='office');
assert(officeNarrative&&officeNarrative.rank===1,'Office narrative is ranked from aggregate reporting');
assert.equal(officeNarrative.combined,undefined,'Office narrative does not duplicate internal aggregate objects');

const points=api.getPublicTvServicePoints();
assert.equal(points.readOnly,true);
assert(Array.isArray(points.points)&&points.points.length>0,'Public service-point layer exists');
const allowedPointKeys=new Set(['pointId','parentOffice','pointType','pointTypeLabel','name','location','latitude','longitude','dailyCapacity','boothCount','mapsUrl','hours','status','statusLabel','coordinateStatus','coordinateStatusLabel']);
for(const point of points.points){
  for(const key of Object.keys(point))assert(allowedPointKeys.has(key),'Public service-point projection allowlists '+key);
  assert.equal(Object.hasOwn(point,'email'),false);
  assert.equal(Object.hasOwn(point,'userId'),false);
}

const pointIds=new Set();
for(const point of points.points){
  assert.equal(typeof point.pointId,'string');
  assert(point.pointId.trim().length>0,'Every service point has a stable identifier');
  assert.equal(pointIds.has(point.pointId),false,'Service point identifiers are unique: '+point.pointId);
  pointIds.add(point.pointId);
  for(const key of ['parentOffice','pointType','pointTypeLabel','name','location','status','statusLabel','coordinateStatus','coordinateStatusLabel']){
    assert.equal(typeof point[key],'string','Service point '+point.pointId+' has string '+key);
    assert(point[key].trim().length>0,'Service point '+point.pointId+' has non-empty '+key);
  }
  const hasLatitude=typeof point.latitude==='number'&&Number.isFinite(point.latitude);
  const hasLongitude=typeof point.longitude==='number'&&Number.isFinite(point.longitude);
  assert.equal(hasLatitude,hasLongitude,'Latitude and longitude are either both valid or both absent: '+point.pointId);
  if(hasLatitude){
    assert(point.latitude>=-90&&point.latitude<=90,'Latitude is in range: '+point.pointId);
    assert(point.longitude>=-180&&point.longitude<=180,'Longitude is in range: '+point.pointId);
  }else{
    assert.equal(point.latitude,null,'Missing latitude is explicitly null: '+point.pointId);
    assert.equal(point.longitude,null,'Missing longitude is explicitly null: '+point.pointId);
    assert.equal(point.coordinateStatus,'PENDING_COORDINATE','Missing coordinates are marked pending: '+point.pointId);
  }
  for(const key of ['dailyCapacity','boothCount']){
    assert(point[key]===null||(Number.isInteger(point[key])&&point[key]>=0),
      'Service point '+point.pointId+' has non-negative integer or null '+key);
  }
  assert.equal(typeof point.mapsUrl,'string','mapsUrl is a string');
  assert.equal(typeof point.hours,'string','hours is a string');
}
const servicePointFunction=source.slice(source.indexOf('function getPublicTvServicePoints(){'));
const servicePointBody=servicePointFunction.slice(0,servicePointFunction.indexOf('\\nfunction ',1)>-1?servicePointFunction.indexOf('\\nfunction ',1):undefined);
assert(!/\\b(?:getDb_|SpreadsheetApp|DriveApp|UrlFetchApp|PropertiesService|LockService|CacheService)\\s*\\(/.test(servicePointBody),
  'Public service-point projection remains a static read-only adapter without storage or external service access');
console.log('Public TV projection contract passed: dashboard, map, narratives, manual running text, and GIS service points.');


/* Public M-Paspor quota endpoint is an explicit, aggregate-only projection. */
const quotaSource=fs.readFileSync(path.join(__dirname,'MpasporQuotaService.gs'),'utf8');
const officeReferenceSource=fs.readFileSync(path.join(__dirname,'OfficeReferenceService.gs'),'utf8');
const parseOfficeCoordinate=new Function(officeReferenceSource+'\nreturn parseOfficeCoordinate_;')();
function quotaApiWithReferences(overrides={},schemaOptions={}){
  const cache=new Map();
  const quotaApi=new Function('getDb_','parseOfficeCoordinate_','readCacheKey_','readCacheGet_','readCachePut_','READ_CACHE_TTL_SEC',quotaSource+
    '\nreturn {getPublicTvMpasporQuota,MPASPOR_QUOTA_SNAPSHOT};')(
    ()=>({getSheetByName:()=>({getDataRange:()=>({getValues:()=>{
      const rows=[(schemaOptions.headers||['office_key','kantor_imigrasi','address','latitude','longitude','source_url','status'])];
      quotaApiSnapshot.offices.forEach((office,index)=>{
        const patch=overrides[office.office]||{};
        const row=[
          'office-'+index,office.office,patch.address||'Test address',
          Object.hasOwn(patch,'latitude')?patch.latitude:-6.9,
          Object.hasOwn(patch,'longitude')?patch.longitude:107.6,
          'https://source.example.invalid/reference',
          patch.status||'VERIFIED'
        ];
        rows.push(row);
        if(schemaOptions.duplicateFirstOffice&&index===0)rows.push(row.slice());
      });
      return rows;
    }})})}),
    parseOfficeCoordinate,
    (namespace,key)=>namespace+':'+JSON.stringify(key),
    key=>cache.get(key)||null,
    (key,value)=>{cache.set(key,value);return value;},
    10
  );
  const quotaApiSnapshot=quotaApi.MPASPOR_QUOTA_SNAPSHOT;
  return quotaApi;
}
const quotaApi=quotaApiWithReferences();
const publicQuota=quotaApi.getPublicTvMpasporQuota();
assert.deepEqual(Object.keys(publicQuota).sort(),
  ['datasetKey','period','periodLabel','totals','officeCount','offices','markers'].sort(),
  'Public M-Paspor quota top-level response is an explicit allowlist');
assert.equal(publicQuota.datasetKey,'PASSPORT_MPASPOR_QUOTA');
assert.equal(publicQuota.period,'2026-10');
assert.equal(publicQuota.officeCount,publicQuota.offices.length);
assert.equal(publicQuota.officeCount,quotaApi.MPASPOR_QUOTA_SNAPSHOT.offices.length);
for(const office of publicQuota.offices){
  assert.deepEqual(Object.keys(office).sort(),['rank','kantor_imigrasi','mpaspor','overall','ratio'].sort(),
    'Public M-Paspor office projection contains only approved aggregate fields');
  assert.equal(Object.hasOwn(office,'email'),false);
  assert.equal(Object.hasOwn(office,'rawRows'),false);
}
for(const marker of publicQuota.markers){
  assert.deepEqual(Object.keys(marker).sort(),
    ['office_key','kantor_imigrasi','address','latitude','longitude','source_url','quotaIndex','total','metricValue','rows'].sort(),
    'Public M-Paspor marker projection has a stable, explicit field set');
  assert.equal(typeof marker.latitude,'number');
  assert.equal(typeof marker.longitude,'number');
  assert(marker.latitude>=-90&&marker.latitude<=90&&marker.longitude>=-180&&marker.longitude<=180,
    'Public M-Paspor markers contain only in-range coordinates');
  assert.equal(Object.hasOwn(marker,'email'),false);
  assert.equal(Object.hasOwn(marker,'userId'),false);
  assert.equal(Object.hasOwn(marker,'rawRow'),false);
}
const invalidQuotaApi=quotaApiWithReferences({[quotaApi.MPASPOR_QUOTA_SNAPSHOT.offices[0].office]:{latitude:null}});
assert.throws(()=>invalidQuotaApi.getPublicTvMpasporQuota(),/OFFICE_REFERENCE_MISSING_FOR_QUOTA/,
  'Public M-Paspor quota fails closed when an office coordinate is missing');
const missingQuotaHeaderApi=quotaApiWithReferences({},{
  headers:['office_key','kantor_imigrasi','address','latitude','longitude','status']
});
assert.throws(()=>missingQuotaHeaderApi.getPublicTvMpasporQuota(),/OFFICE_REFERENCE_SCHEMA_MISMATCH/,
  'Public M-Paspor quota fails closed when a required office reference header is missing');
const duplicateQuotaHeaderApi=quotaApiWithReferences({},{
  headers:['office_key','kantor_imigrasi','address','latitude','longitude','source_url','status','status']
});
assert.throws(()=>duplicateQuotaHeaderApi.getPublicTvMpasporQuota(),/OFFICE_REFERENCE_SCHEMA_MISMATCH/,
  'Public M-Paspor quota fails closed when a required office reference header is duplicated');
const duplicateQuotaOfficeApi=quotaApiWithReferences({}, {duplicateFirstOffice:true});
assert.throws(()=>duplicateQuotaOfficeApi.getPublicTvMpasporQuota(),/OFFICE_REFERENCE_DUPLICATE_OFFICE/,
  'Public M-Paspor quota fails closed when a verified office has ambiguous duplicate records');
console.log('Public M-Paspor quota projection contract passed: aggregate-only office and marker fields, coordinate validity, and fail-closed readiness.');
