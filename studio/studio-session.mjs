// Dashboard-only time-box. Supabase access tokens keep their normal short lifetime.
export const STUDIO_SESSION_MS=4*60*60*1000;
const REFRESH_MARGIN=60*1000;
export function createStudioSession({renew,onExpired,clock=Date.now,schedule=setTimeout,cancel=clearTimeout}){
 let access='',refresh='',accessUntil=0,deadline=0,timer=null,generation=0,pending=null;
 function clear(){generation++;if(timer!==null)cancel(timer);timer=null;access='';refresh='';accessUntil=0;deadline=0;pending=null;}
 function expire(){if(!access&&!refresh)return;clear();onExpired();}
 function active(){if(access&&clock()>=deadline)expire();return !!access;}
 function apply(data){
  if(typeof data?.access_token!=='string'||!data.access_token||typeof data.refresh_token!=='string'||!data.refresh_token)throw Error('Invalid sign-in response. Sign in again.');
  const seconds=Number(data.expires_in);if(!Number.isFinite(seconds)||seconds<=0)throw Error('Invalid session lifetime. Sign in again.');
  access=data.access_token;refresh=data.refresh_token;accessUntil=clock()+seconds*1000;
 }
 function start(data){
  clear();apply(data);deadline=clock()+STUDIO_SESSION_MS;
  const tick=()=>{if(access&&clock()>=deadline)expire();else if(access)timer=schedule(tick,deadline-clock());};
  timer=schedule(tick,STUDIO_SESSION_MS);
 }
 async function token(){
  if(!active())throw Error('Session expired. Sign in again.');
  if(accessUntil-clock()>REFRESH_MARGIN)return access;
  if(pending)return pending;
  const mine=generation,key=refresh;
  pending=(async()=>{
   try{
    const next=await renew(key);
    if(mine!==generation||!active())throw Error('Session expired. Sign in again.');
    apply(next);return access;
   }catch(error){
    if(mine!==generation||!active())throw Error('Session expired. Sign in again.');
    // Revoked/invalid refresh tokens require fresh authentication. Temporary
    // network outages may be retried without discarding unsaved dashboard work.
    if([400,401,403].includes(error?.status)){expire();throw Error('Session expired. Sign in again.');}
    if(accessUntil-clock()>35000)return access;
    throw Error('Unable to renew your session. Check your connection and retry.');
   }finally{if(mine===generation)pending=null;}
  })();
  return pending;
 }
 return {start,clear,active,token};
}
