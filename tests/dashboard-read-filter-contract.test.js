'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const source=fs.readFileSync(require('node:path').join(__dirname,'..','gas','DashboardService.gs'),'utf8');
const start=source.indexOf('function normalizeReadFiltersV1_(filters,options){');
const end=source.indexOf('\nfunction getDashboardSummary(',start);
assert(start>=0&&end>start,'Read filter normalization helper exists');
const normalize=new Function(source.slice(start,end)+'\nreturn normalizeReadFiltersV1_;')();
{
  const result=normalize({
    tahun:'2026',periode:'2026-12',kantor_imigrasi:'KANTOR IMIGRASI BANDUNG',
    metric:'itas',search:' izin tinggal ',sortBy:'periode',sortDir:'DESC',page:'2',pageSize:'25'
  },{search:true,sort:true});
  assert.deepEqual(result,{
    tahun:'2026',periode:'2026-12',kantor_imigrasi:'KANTOR IMIGRASI BANDUNG',
    metric:'itas',search:'izin tinggal',sortBy:'periode',sortDir:'desc',page:2,pageSize:25
  });
}
{
  const result=normalize({tahun:'2026',periode:'2026-12',kantor_imigrasi:'Bandung'});
  assert.equal(result.tahun,'2026');
  assert.equal(result.periode,'2026-12');
  assert.equal(result.kantor_imigrasi,'Bandung');
  assert.equal(result.search,undefined);
}
const invalid=[
  [{periode:'2026-13'},/READ_FILTER_PERIOD_INVALID/],
  [{periode:'2026-1'},/READ_FILTER_PERIOD_INVALID/],
  [{tahun:'26'},/READ_FILTER_YEAR_INVALID/],
  [{tahun:'20260'},/READ_FILTER_YEAR_TOO_LONG/],
  [{kantor_imigrasi:'x'.repeat(161)},/READ_FILTER_OFFICE_TOO_LONG/],
  [{metric:'total;drop'},/READ_FILTER_METRIC_INVALID/],
  [{search:'x'.repeat(121)},{search:true},/READ_FILTER_SEARCH_TOO_LONG/],
  [{sortBy:'periode',sortDir:'sideways'},{sort:true},/READ_FILTER_SORT_DIRECTION_INVALID/],
  [{page:0},{sort:true},/READ_FILTER_PAGE_INVALID/],
  [{page:1.5},{sort:true},/READ_FILTER_PAGE_INVALID/],
  [{pageSize:101},{sort:true},/READ_FILTER_PAGE_SIZE_INVALID/]
];
for(const [input,options,expected] of invalid){
  if(expected===undefined){
    assert.throws(()=>normalize(input,options),options);
  }else{
    assert.throws(()=>normalize(input,options),expected);
  }
}
assert(/filters=normalizeReadFiltersV1_\(filters\)/.test(source.slice(source.indexOf('function getResidencePermitDashboard_('))),
  'Residence dashboard normalizes filters before cache-key construction');
assert(/filters=normalizeReadFiltersV1_\(filters\)/.test(source.slice(source.indexOf('function getServiceDashboard_('))),
  'Passport dashboard normalizes filters before cache-key construction');
assert(/filters=normalizeReadFiltersV1_\(filters,\{search:true,sort:true\}\)/.test(source),
  'Drilldown bounds search, sorting, and pagination');
assert(/filters=normalizeReadFiltersV1_\(filters\)/.test(source.slice(source.indexOf('function getServiceMap_('))),
  'GIS map normalizes filters before cache-key construction');
console.log('Dashboard read-filter contract passed: bounded period, office, metric, search, sort, and pagination inputs.');
