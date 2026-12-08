const fs=require('fs');
const path=require('path');
const assert=(condition,message)=>{if(!condition)throw new Error('TEST FAILED: '+message);};
const source=fs.readFileSync(path.join(__dirname,'..','gas','SchemaService.gs'),'utf8');
const contract={
  datasetKey:'RESIDENCE_PERMIT_SERVICE_MONTHLY',
  version:'1',
  columns:['periode','kantor_imigrasi','bvk','voa','itk','itk_peralihan','itas','itap','itkt','alih_status_itk_ke_itas','alih_status_itas_ke_itap','abg','epo','imk','skim','total'],
  required:['periode','kantor_imigrasi','bvk','voa','itk','itk_peralihan','itas','itap','itkt','alih_status_itk_ke_itas','alih_status_itas_ke_itap','abg','epo','imk','skim'],
  ignored:['no']
};
const dictionaryRows=[
  ['canonical_key','display_name','aliases','data_type','required','transform'],
  ['nama','Nama','','TEXT','TRUE','trim'],
  ['jenis_izin_tinggal','Jenis Izin Tinggal','','TEXT','TRUE','trim'],
  ['tanggal_berakhir','Tanggal Berakhir','','DATE','TRUE','trim']
];
const db=()=>({getSheetByName:()=>({getDataRange:()=>({getValues:()=>dictionaryRows})})});
const schemaApi=new Function('getDb_','SHEETS','DATASET_CONTRACTS','Utilities',source+'\\nreturn {canonicalizeHeaders_,getContractForColumns_,detectSchema_};')(
  db,
  {DATA_DICTIONARY:'DATA_DICTIONARY'},
  {RESIDENCE_PERMIT_SERVICE_MONTHLY:contract},
  {DigestAlgorithm:{SHA_256:'SHA_256'},Charset:{UTF_8:'UTF_8'},computeDigest:()=>[1,2,3],base64EncodeWebSafe:()=> 'test-signature'}
);
const headers=['Periode','No','Kantor Imigrasi','BVK','VOA','ITK','ITK Peralihan','ITAS','ITAP','ITKT','ITK ke ITAS','ITAS ke ITAP','ABG','EPO','IMK','SKIM','Total'];
const canonical=schemaApi.canonicalizeHeaders_(headers);
assert(canonical[0]==='periode','period header maps to canonical period');
assert(canonical[1]==='no','source row number maps to ignored no field');
assert(canonical[2]==='kantor_imigrasi','office label maps to canonical office key');
assert(canonical[9]==='itkt','ITKT maps to canonical service measure');
assert(canonical[10]==='alih_status_itk_ke_itas','ITK to ITAS maps to canonical transition measure');
assert(canonical[11]==='alih_status_itas_ke_itap','ITAS to ITAP maps to canonical transition measure');
assert(canonical[16]==='total','total maps to derived total');
const detected=schemaApi.detectSchema_(headers);
assert(detected.contractKey==='RESIDENCE_PERMIT_SERVICE_MONTHLY','monthly residence contract is selected instead of generic dictionary validation');
assert(detected.datasetKey==='RESIDENCE_PERMIT_SERVICE_MONTHLY','canonical monthly dataset identity is preserved');
assert(detected.columns.join('|')===contract.columns.join('|'),'canonical monthly column order is enforced');
assert(detected.sourceColumns.length===headers.length,'source columns retain ignored sequence number for row alignment');
console.log('PASS: residence monthly aggregate header detection');
