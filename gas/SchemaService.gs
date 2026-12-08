function normalizeHeader_(value){return String(value||'').trim().toUpperCase().replace(/[^A-Z0-9]+/g,'_').replace(/^_+|_+$/g,'');}
function getDictionary_(){
  const v=getDb_().getSheetByName(SHEETS.DATA_DICTIONARY).getDataRange().getValues(),h=v.shift(),i=Object.fromEntries(h.map((x,n)=>[x,n]));
  return v.filter(r=>r[i.canonical_key]).map(r=>({key:String(r[i.canonical_key]),label:String(r[i.display_name]),aliases:String(r[i.aliases]||'').split(';').map(normalizeHeader_).filter(Boolean),type:String(r[i.data_type]).toUpperCase(),required:String(r[i.required]).toUpperCase()==='TRUE',transform:String(r[i.transform]||'trim')}));
}
function canonicalizeHeaders_(headers){
  const map={};getDictionary_().forEach(d=>{map[normalizeHeader_(d.key)]=d.key;map[normalizeHeader_(d.label)]=d.key;d.aliases.forEach(a=>map[a]=d.key);});
  // Stable source aliases for monthly aggregate contracts. These are deliberately
  // resolved before dictionary-based inference so summary sheets never inherit
  // individual-record requirements from DATA_DICTIONARY.
  // independent of DATA_DICTIONARY's individual-record required fields.
  const monthlyAliases={
    PERIODE:'periode',PERIOD:'periode',BULAN:'periode',NO:'no',NOMOR:'no',
    KANTOR:'kantor_imigrasi',KANTOR_IMIGRASI:'kantor_imigrasi',
    BVK:'bvk',VOA:'voa',ITK:'itk',ITK_PERALIHAN:'itk_peralihan',
    ITAS:'itas',ITAP:'itap',ITKT:'itkt',
    ITK_KE_ITAS:'alih_status_itk_ke_itas',ALIH_STATUS_ITK_KE_ITAS:'alih_status_itk_ke_itas',
    ITAS_KE_ITAP:'alih_status_itas_ke_itap',ALIH_STATUS_ITAS_KE_ITAP:'alih_status_itas_ke_itap',
    ABG:'abg',EPO:'epo',IMK:'imk',SKIM:'skim',TOTAL:'total',JUMLAH:'total'
  };
  Object.keys(monthlyAliases).forEach(alias=>{map[alias]=monthlyAliases[alias];});
  return headers.map(h=>map[normalizeHeader_(h)]||normalizeHeader_(h).toLowerCase());
}
function schemaSignature_(columns){return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,columns.join('|'),Utilities.Charset.UTF_8)).replace(/=+$/,'');}
function getContractForColumns_(columns){
  return Object.keys(DATASET_CONTRACTS).map(k=>DATASET_CONTRACTS[k]).find(c=>{
    const set={};columns.forEach(x=>set[x]=true);
    return c.required.every(x=>set[x]) && columns.every(x=>c.columns.includes(x)||c.ignored.includes(x));
  })||null;
}
function detectSchema_(headers){
  const inputColumns=canonicalizeHeaders_(headers).filter(Boolean),dup=inputColumns.filter((c,i)=>inputColumns.indexOf(c)!==i);
  if(dup.length)throw new Error('Kolom duplikat: '+[...new Set(dup)].join(', '));
  const contract=getContractForColumns_(inputColumns),columns=contract?contract.columns:inputColumns;
  const sig=schemaSignature_(columns),base=contract?contract.datasetKey:columns.slice(0,8).join('_').toUpperCase().replace(/[^A-Z0-9_]/g,'_').replace(/_+/g,'_').slice(0,70)||'IMPORT';
  return {columns,sourceColumns:inputColumns,signature:sig,datasetKey:base,contractKey:contract?contract.datasetKey:null,contractVersion:contract?contract.version:null};
}
