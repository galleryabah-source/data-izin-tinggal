/**
 * Canonical Kanwil product-category normalization for OCR and CSV imports.
 * Only exact ITAP OCR confusions are rewritten; unrelated values are preserved.
 */
function normalizeKanwilProductCategoryV1(value){
 const raw=String(value==null?'':value).normalize('NFKC').trim();
 const compact=raw.toUpperCase().replace(/[\s\p{P}\p{S}]+/gu,'');
 const aliases=new Set(['ITAP','TAP','LTAP','1TAP']);
 if(aliases.has(compact))return {value:'ITAP',changed:raw!=='ITAP',code:raw==='ITAP'?'CANONICAL_ITAP':'OCR_VARIANT_TO_ITAP',raw};
 return {value:raw,changed:false,code:null,raw};
}
if(typeof module!=='undefined'&&module.exports)module.exports={normalizeKanwilProductCategoryV1};
