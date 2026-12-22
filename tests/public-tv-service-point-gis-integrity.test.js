'use strict';
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');

const source=fs.readFileSync(path.join(__dirname,'..','gas','PublicTvService.gs'),'utf8');
const api=new Function(source+'\\nreturn getPublicTvServicePoints;')();
const result=api();

assert.equal(result.contract,'SERVICE_POINT_REFERENCE_V1');
assert.equal(result.readOnly,true);
assert(Array.isArray(result.points)&&result.points.length>0,
  'Public service-point contract must provide a non-empty point collection');

const ids=new Set();
for(const point of result.points){
  assert.equal(typeof point.pointId,'string','Every GIS point must have a stable pointId');
  assert(point.pointId.trim().length>0,'GIS pointId must not be blank');
  assert(!ids.has(point.pointId),'GIS pointId must be unique: '+point.pointId);
  ids.add(point.pointId);

  const hasLatitude=point.latitude!==null&&point.latitude!==undefined;
  const hasLongitude=point.longitude!==null&&point.longitude!==undefined;
  assert.equal(hasLatitude,hasLongitude,
    'Latitude and longitude must be supplied together: '+point.pointId);

  if(hasLatitude){
    assert.equal(typeof point.latitude,'number','Latitude must be numeric: '+point.pointId);
    assert.equal(typeof point.longitude,'number','Longitude must be numeric: '+point.pointId);
    assert(Number.isFinite(point.latitude)&&point.latitude>=-90&&point.latitude<=90,
      'Latitude must be within [-90, 90]: '+point.pointId);
    assert(Number.isFinite(point.longitude)&&point.longitude>=-180&&point.longitude<=180,
      'Longitude must be within [-180, 180]: '+point.pointId);
  }

  for(const field of ['dailyCapacity','boothCount']){
    const value=point[field];
    assert(value===null||value===undefined||
      (typeof value==='number'&&Number.isFinite(value)&&value>=0),
      field+' must be null or a non-negative finite number: '+point.pointId);
  }

  if(point.coordinateStatus==='VERIFIED_LOCATION'){
    assert(hasLatitude&&hasLongitude,
      'VERIFIED_LOCATION requires a complete coordinate pair: '+point.pointId);
  }
}
console.log('Public TV service-point GIS integrity contract passed: unique IDs, paired coordinates, valid ranges, and non-negative capacity metadata.');
