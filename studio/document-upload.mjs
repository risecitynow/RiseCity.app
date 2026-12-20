// Studio-only multipart upload; neither source text nor model data ships to Android.
export const MAX_DOCUMENT=3_000_000;
export const PART_CHARS=16_000;
export const LEGACY_PART_CHARS=60_000;
export const MAX_PARTS=256;
const sha256=async text=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)))].map(v=>v.toString(16).padStart(2,'0')).join('');
export function splitDocument(raw,partChars=PART_CHARS){
 const text=String(raw||'').replace(/\u0000/g,'').replace(/\r\n?/g,'\n').trim();
 if(text.length<20||text.length>MAX_DOCUMENT)throw Error('Documents must contain 20 to 3,000,000 characters of readable text.');
 const sections=[];
 for(let start=0;start<text.length;){
  let end=Math.min(start+partChars,text.length);
  if(end<text.length){
   const cut=Math.max(text.lastIndexOf('\n',end-1),text.lastIndexOf(' ',end-1));
   if(cut>=start+(partChars===LEGACY_PART_CHARS?55_000:14_000))end=cut+1;
   // Never split an astral Unicode character between two requests.
   if(/[\uD800-\uDBFF]/.test(text[end-1]))end--;
  }
  sections.push(text.slice(start,end));start=end;
 }
 if(sections.length>MAX_PARTS)throw Error('Document has too many sections.');
 return {text,sections};
}
async function retry(fn){
 for(let attempt=0;;attempt++){
  try{return await fn();}catch(e){
   if(attempt>=2||(e.status&&!([408,429,500,502,503,504].includes(e.status))))throw e;
   await new Promise(r=>setTimeout(r,750*(attempt+1)));
  }
 }
}
export async function uploadDocument(call,draft,onProgress=()=>{}){
 const {id,title,language}=draft;
 const prepare=async partSize=>{
  const {text,sections}=splitDocument(draft.content,partSize);
  onProgress({stage:'preparing',done:0,total:sections.length});
  const hashes=await Promise.all(sections.map(sha256)),digest=await sha256(hashes.join(''));
  return {text,sections,hashes,digest};
 };
 // Older 60k manifests remain resumable after switching to 16k transfers.
 let {text,sections,hashes,digest}=await prepare(PART_CHARS);
 const begin=()=>retry(()=>call('doc_save',{upload:'begin',id,title,language,chars:text.length,parts:sections.length,digest}));
 let state;
 onProgress({stage:'connecting',done:0,total:sections.length});
 try{state=await begin();}
 catch(e){
  if(e.status!==409||!draft.resume||sections.length<=1)throw e;
  ({text,sections,hashes,digest}=await prepare(LEGACY_PART_CHARS));
  state=await begin();
 }
 if(state.id!==id||state.parts!==sections.length||!Number.isInteger(state.uploaded)||state.uploaded<0||state.uploaded>sections.length)throw Error('Studio upload service has not been upgraded yet. Refresh and retry shortly.');
 onProgress({stage:'uploading',done:state.uploaded,total:sections.length});
 for(let i=state.uploaded;i<sections.length;i++){
  onProgress({stage:'uploading',done:i,total:sections.length});
  try{state=await retry(()=>call('doc_save',{upload:'part',id,part:i,content:sections[i],partDigest:hashes[i]}));}catch(e){throw Object.assign(Error('Section '+(i+1)+' of '+sections.length+' could not be transferred. '+e.message),{status:e.status});}
  if(!Number.isInteger(state.uploaded)||state.uploaded<=i)throw Error('Section was not saved. Retry the upload.');
  onProgress({stage:'uploading',done:state.uploaded,total:sections.length});
  i=state.uploaded-1;
 }
 onProgress({stage:'verifying',done:sections.length,total:sections.length});
 const done=await retry(()=>call('doc_save',{upload:'finish',id}));
 if(!done.complete)throw Error('Upload is not complete. Retry to finish saving your draft.');
 onProgress({stage:'saved',done:sections.length,total:sections.length});
 return done;
}
export async function publishDocument(call,id,onProgress=()=>{}){
 for(let i=0;i<=MAX_PARTS+1;i++){
  const r=await retry(()=>call('doc_publish',{id,confirm:'PUBLISH'}));
  if(r.done===true||(r.ok&&r.done===undefined)){onProgress({done:r.parts||1,total:r.parts||1});return r;}
  if(!r.ok||!Number.isInteger(r.indexed)||!Number.isInteger(r.parts)||r.indexed<1||r.indexed>r.parts||r.parts>MAX_PARTS)throw Error('Indexing paused. Select Resume publishing to continue.');
  onProgress({done:r.indexed,total:r.parts});
 }
 throw Error('Indexing paused. Select Resume publishing to continue.');
}
