// A fixed, owner-verified alternate transport for resumable document actions.
// Never forward a token to a URL supplied by a user or server response.
export const CONCORDANCE_ADMIN='https://rise-concordance.risecitynow.workers.dev/api/admin';
export const DOCUMENT_TIMEOUT_MS=90_000;
export const isDocumentAction=action=>['doc_save','doc_publish','doc_get','doc_list'].includes(action);
const transient=e=>!e.status||[408,500,502,503,504].includes(e.status);
export function createDocumentTransport(){
 let preferDirect=false;
 return {
  reset(){preferDirect=false;},
  async request(action,relay,direct,onSwitch=()=>{}){
   if(!isDocumentAction(action))return relay();
   const first=preferDirect?direct:relay,second=preferDirect?relay:direct;
   try{return await first();}
   catch(e){
    if(!transient(e))throw e;
    // Every document action in this allowlist is read-only or idempotent.
    // A lost response can be replayed without duplicating document content.
    onSwitch();const result=await second();preferDirect=!preferDirect;return result;
   }
  }
 };
}
