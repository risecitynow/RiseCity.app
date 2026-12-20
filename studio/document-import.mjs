export const MAX_DOCUMENT=120000;
const MAX_FILE=10*1024*1024;
let mammothReady;
async function mammoth(){
 if(globalThis.mammoth)return globalThis.mammoth;
 if(!mammothReady)mammothReady=new Promise((resolve,reject)=>{
  const script=document.createElement('script');script.src=new URL('./vendor/mammoth.browser.min.js',import.meta.url).href;
  script.onload=()=>globalThis.mammoth?resolve(globalThis.mammoth):reject(Error('Word reader did not load.'));
  script.onerror=()=>reject(Error('Word reader could not load. Refresh Studio and retry.'));document.head.append(script);
 }).catch(e=>{mammothReady=null;throw e;});
 return mammothReady;
}
export async function extractDocument(file,onProgress=()=>{}){
 if(!file||!file.size)throw Error('Choose a non-empty document.');
 if(file.size>MAX_FILE)throw Error('Choose a file under 10 MB. Split larger documents into sections.');
 const ext=file.name.split('.').at(-1).toLowerCase();
 let text='';
 if(ext==='pdf'){
  const pdfjs=await import('./vendor/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc=new URL('./vendor/pdf.worker.min.mjs',import.meta.url).href;
  const task=pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,useWasm:false,disableFontFace:true,cMapUrl:new URL('./vendor/cmaps/',import.meta.url).href,cMapPacked:true,standardFontDataUrl:new URL('./vendor/standard_fonts/',import.meta.url).href});
  try{
   const pdf=await task.promise;if(pdf.numPages>300)throw Error('Split PDFs longer than 300 pages into smaller documents.');
   for(let n=1;n<=pdf.numPages;n++){
    onProgress('Reading PDF page '+n+' of '+pdf.numPages+'…');
    const page=await pdf.getPage(n),content=await page.getTextContent();
    text+=content.items.filter(x=>typeof x.str==='string').map(x=>x.str+(x.hasEOL?'\n':' ')).join('')+'\n\n';
    page.cleanup();if(text.length>MAX_DOCUMENT)throw Error('The extracted text exceeds 120,000 characters. Split the document; nothing has been saved.');
   }
  }finally{await task.destroy();}
 }else if(ext==='docx'){
  onProgress('Reading Word document…');
  const lib=await mammoth();const result=await lib.extractRawText({arrayBuffer:await file.arrayBuffer()});text=result.value;
 }else if(['txt','md'].includes(ext))text=await file.text();
 else throw Error('Use PDF, Word (.docx), TXT or Markdown. Save legacy .doc files as .docx first.');
 text=text.replace(/\u0000/g,'').replace(/\r\n?/g,'\n').trim();
 if(text.length<20)throw Error('No readable text found. Scanned PDFs need OCR first, or paste their text into the draft.');
 if(text.length>MAX_DOCUMENT)throw Error('The extracted text exceeds 120,000 characters. Split the document; nothing has been saved.');
 return {title:file.name.replace(/\.[^.]+$/,'').slice(0,160),content:text};
}
