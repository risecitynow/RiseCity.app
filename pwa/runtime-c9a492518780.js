/* Rise City PWA: no third-party calls, no access to community text or tokens. */
(()=>{
'use strict';
const ID=23001, reminderKey='rise.prayer.extras.v1', lastKey='rise.pwa.lastReminder';
function getTime(){try{return JSON.parse(localStorage.getItem(reminderKey)||'{}').reminder?.time||null;}catch{return null;}}
const valid=t=>typeof t==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t);
const dateKey=d=>`${d.getFullYear()}-${d.getMonth()+1}-${d.getDate()}`;
let pending=[],lastMemory='',installEvent=null,registration=null,ready=false,updateReady=false,status='Preparing offline access…',applying=false,applyTimer,checking=false,checkNow,offlineStatus="Preparing offline library…";
const setLast=v=>{lastMemory=v;try{localStorage.setItem(lastKey,v);}catch{}};
function last(){try{return localStorage.getItem(lastKey)||lastMemory;}catch{return lastMemory;}}
window.RisePWA={reminderPlugin:{
 // This adapter is for foreground reminders only. No OS notification permission is requested.
 checkPermissions:async()=>({display:'granted'}),requestPermissions:async()=>({display:'granted'}),
 cancel:async()=>{pending=[];},schedule:async({notifications})=>{const n=notifications.find(n=>n.id===ID);if(!n)throw Error('Invalid reminder');pending=[{id:ID}];const now=new Date(),{hour,minute}=n.schedule.on;if(now.getHours()*60+now.getMinutes()>=hour*60+minute)setLast(dateKey(now));else setLast('');},getPending:async()=>({notifications:pending})
}};
function tick(){}
function calendar(){const time=document.querySelector('#extra-reminder input[type=time]')?.value||getTime();if(!valid(time))return;const [h,m]=time.split(':').map(Number),d=new Date();d.setHours(h,m,0,0);if(d<=new Date())d.setDate(d.getDate()+1);const pad=n=>String(n).padStart(2,'0'),local=d=>`${d.getFullYear()}${pad(d.getMonth()+1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;const end=new Date(+d+15*60000);const stamp=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');const ics=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Rise City//Prayer Reminder//EN','CALSCALE:GREGORIAN','BEGIN:VEVENT',`UID:rise-prayer-${Date.now()}@risecity.now`,`DTSTAMP:${stamp}`,`DTSTART:${local(d)}`,`DTEND:${local(end)}`,'RRULE:FREQ=DAILY','SUMMARY:Rise Prayer','DESCRIPTION:Make room for Jesus today. Open Rise City.','URL:https://app.risecity.now/','BEGIN:VALARM','ACTION:DISPLAY','TRIGGER:PT0M','DESCRIPTION:Time for prayer','END:VALARM','END:VEVENT','END:VCALENDAR',''].join('\r\n');const file=new File([ics],'rise-prayer.ics',{type:'text/calendar'});if(navigator.canShare?.({files:[file]})){navigator.share({files:[file],title:'Rise Prayer calendar reminder'}).catch(()=>{});return;}const url=URL.createObjectURL(file),a=document.createElement('a');a.href=url;a.download=file.name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
const installed=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
function updatePanel(){const main=document.querySelector('main[data-screen="more"]');if(!main)return;let panel=main.querySelector('#rise-pwa-tools');if(!panel){panel=document.createElement('section');panel.id='rise-pwa-tools';panel.className='panel';panel.innerHTML='<div class="kicker">RISE CITY / WEB APP</div><h2>Take Rise City with you.</h2><p data-install-help></p><button type="button" class="pill dark" data-rise-install hidden>Install Rise City</button><p data-offline-status role="status"></p><button type="button" class="bible-btn" data-rise-update hidden>Update now</button><button type="button" class="bible-btn" data-rise-check>Check for updates</button><p class="fine">Offline Scripture, journals and lessons stay on this browser/device. Clearing site data or using a different domain can remove or separate your progress. Online prayer requests require internet.</p>';main.prepend(panel);}
 const help=panel.querySelector('[data-install-help]');const message=installed()?'Rise City is installed.':installEvent?'Install Rise City on this device.':'On iPhone or iPad: open in Safari, tap Share, Add to Home Screen, enable Open as Web App if shown, then Add. On other browsers, look for Install or Add to Home Screen in the browser menu.';if(help.textContent!==message)help.textContent=message;panel.querySelector('[data-rise-install]').hidden=!installEvent||installed();const out=panel.querySelector('[data-offline-status]'),s=navigator.onLine?status:'Offline — reconnect to check for updates.';if(out.textContent!==s)out.textContent=s;const apply=panel.querySelector('[data-rise-update]');apply.hidden=!updateReady;apply.disabled=applying;
 const retry=panel.querySelector('[data-rise-check]');
 retry.hidden=updateReady;
 retry.disabled=!navigator.onLine||checking||!!registration?.installing;
}
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvent=e;updatePanel();});window.addEventListener('appinstalled',()=>{installEvent=null;updatePanel();});
window.addEventListener('online',updatePanel);window.addEventListener('offline',updatePanel);
document.addEventListener('click',async e=>{const b=e.target.closest?.('button');if(!b)return;if(b.hasAttribute('data-rise-calendar'))calendar();if(b.hasAttribute('data-rise-dismiss'))b.closest('aside')?.remove();if(b.hasAttribute('data-rise-open-prayer')){b.closest('aside')?.remove();document.querySelector('nav [data-tab="prayer"]')?.click();}if(b.hasAttribute('data-rise-install')&&installEvent){const p=installEvent;installEvent=null;try{await p.prompt();await p.userChoice;}catch{}updatePanel();}if(b.hasAttribute('data-rise-check')){if(checkNow)checkNow(true);else if(confirm('Reload to retry setup? Save unfinished work first.'))location.reload();}if(b.hasAttribute('data-rise-update'))applyUpdate();});
function applyUpdate(){
 if(!registration?.waiting||applying)return;
 const worker=registration.waiting;
 const es=globalThis.RiseLanguage?.get?.()==='es';
 applying=true;status=es?'Aplicando la actualización…':'Applying the update…';updatePanel();
 const retry=()=>{applying=false;status=es?'La actualización tarda más de lo previsto. Toca Actualizar ahora para reintentar.':'The update is taking longer than expected. Tap Update now to retry.';updatePanel();};
 applyTimer=setTimeout(retry,60000);
 try{worker.postMessage({type:'RISE_APPLY_UPDATE'});}catch{clearTimeout(applyTimer);retry();}
}
function init(){new MutationObserver(updatePanel).observe(document.querySelector('#app'),{childList:true,subtree:true});updatePanel();tick();setInterval(tick,15000);document.addEventListener('visibilitychange',tick);if(!('serviceWorker'in navigator)||!isSecureContext){status='Offline installation requires HTTPS.';updatePanel();return;}
 const sw=navigator.serviceWorker;
 const hadController=!!sw.controller;
 sw.addEventListener('controllerchange',()=>{
  if(applying||hadController){clearTimeout(applyTimer);location.reload();return;}
  sw.controller?.postMessage({type:'RISE_FILL_OFFLINE'});
 });
 sw.register('/sw.js',{scope:'/',updateViaCache:'none'}).then(reg=>{
  registration=reg;
  const watched=new WeakSet();
  let lastCheck=0,problem='',current=false;
  const fill=()=>reg.active?.postMessage({type:'RISE_FILL_OFFLINE'});
  function refresh(){
   const worker=reg.installing;
   if(worker&&!watched.has(worker)){
    watched.add(worker);
    worker.addEventListener('statechange',()=>{
     if(worker.state==='redundant')problem='Update failed. Check your connection and available storage, then retry.';
     refresh();
    });
   }
   updateReady=!!reg.waiting&&!!reg.active;
   ready=!!reg.active;
   status=applying?'Applying the update…':updateReady?'New version available. Save your work before applying.':
    worker?'Downloading app…':checking?'Checking for updates…':problem||
    (ready?(current?'App is up to date. ':'')+offlineStatus:'Preparing offline access…');
   updatePanel();
  }
  sw.addEventListener('message',e=>{
   if(e.data?.type!=='RISE_OFFLINE_RESULT'||e.source!==reg.active)return;
   offlineStatus=e.data.failures?'Some offline files are missing. Check for updates to retry.':'Offline library ready.';
   refresh();
  });
  reg.addEventListener('updatefound',()=>{problem='';refresh();});
  refresh();
  sw.ready.then(()=>{refresh();fill();});
  checkNow=async(manual=false)=>{
   refresh();
   if(!navigator.onLine||checking||reg.installing||reg.waiting||(!manual&&Date.now()-lastCheck<60000))return;
   lastCheck=Date.now();checking=true;problem='';refresh();
   try{await reg.update();current=!reg.installing&&!reg.waiting;if(manual)fill();}
   catch{problem='Could not check for updates. Try again when connected.';}
   finally{checking=false;refresh();}
  };
  window.addEventListener('online',()=>checkNow(true));
  window.addEventListener('focus',()=>checkNow());
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkNow();});
  setInterval(()=>{if(!document.hidden)checkNow();},30*60*1000);
  checkNow();
}).catch(()=>{status='Offline setup failed. Reopen the app online to retry.';updatePanel();});}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
/* Rise Web Push: independent per-device capability; no access to community credentials. */
(()=>{
'use strict';
const TOKEN='rise.push.device.v1', ID=23001;let api='',key=null,reg=null,prep=null,gesture=null,pending=false,notice='',busyTest=false;
const ios=()=>/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const installed=()=>navigator.standalone===true||matchMedia('(display-mode: standalone)').matches;
const capable=()=>isSecureContext&&'serviceWorker'in navigator&&'PushManager'in window&&'Notification'in window;
const timeoutSignal=ms=>{const c=new AbortController();setTimeout(()=>c.abort(),ms);return c.signal;};
const base64bytes=v=>Uint8Array.from(atob(v.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-v.length%4)%4)),c=>c.charCodeAt(0));
function token(create=false){let t=localStorage.getItem(TOKEN);if(!t&&create){t=Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');localStorage.setItem(TOKEN,t);}return t;}
function explain(){if(ios()&&!installed())return 'On iPhone or iPad, install Rise City from Safari using Add to Home Screen, then open its icon.';if(!capable())return 'This browser does not support background push. Use an installed iPhone web app or Chrome on Android.';if(Notification.permission==='denied')return 'Notifications are blocked. Enable Rise City notifications in device/browser settings.';return notice||(!key||!reg?'Preparing notification service…':'Choose a time and enable notifications. You can send a test after saving.');}
function update(){const el=document.querySelector('[data-rise-push-status]');if(el&&el.textContent!==explain())el.textContent=explain();const b=document.querySelector('[data-rise-push-test]');if(b)b.disabled=busyTest||!key||!reg||!tokenSafe();}
function tokenSafe(){try{return token(false);}catch{return null;}}
async function prepare(){if(!capable()||(ios()&&!installed()))return;if(prep)return prep;prep=(async()=>{try{const c=await fetch('/community-config.json',{cache:'no-store',signal:timeoutSignal(10000)}).then(r=>{if(!r.ok)throw Error();return r.json();});if(!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(c.url))throw Error();api=c.url.replace(/\/$/,'')+'/functions/v1/rise-push';const r=await fetch(api,{cache:'no-store',signal:timeoutSignal(10000)});if(!r.ok)throw Error();const j=await r.json();if(!/^B[A-Za-z0-9_-]{86}$/.test(j.publicKey))throw Error();key=base64bytes(j.publicKey);reg=await navigator.serviceWorker.ready;notice='';}catch{notice='Notification service is not ready. Check your connection or try again shortly.';prep=null;}finally{update();}})();return prep;}
async function request(action,extra={}){if(!api)throw Error('Notification service is not ready. Try again when online.');const t=token(action==='save');if(!t)throw Error('No notification device is registered. Enable a reminder first.');const r=await fetch(api,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,token:t,...extra}),cache:'no-store',signal:timeoutSignal(20000)});const j=await r.json().catch(()=>({}));if(!r.ok||!j.ok)throw Error(j.error||'Notification service unavailable.');return j;}
// Subscribe directly during the user gesture; no network fetch or timer before this call.
document.addEventListener('submit',e=>{if(e.target.id!=='extra-reminder')return;gesture=null;if(!capable()||(ios()&&!installed())||!key||!reg||Notification.permission==='denied'){notice=explain();prepare();return;}try{gesture=reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});gesture.catch(()=>{});}catch(e){gesture=Promise.reject(e);gesture.catch(()=>{});}},true);
window.RisePWA.reminderPlugin={
 checkPermissions:async()=>({display:gesture?'granted':'prompt'}),
 requestPermissions:async()=>{throw Error(explain());},
 schedule:async({notifications})=>{const n=notifications.find(n=>n.id===ID);if(!n||!gesture)throw Error(explain());let sub;try{sub=await gesture;}catch{throw Error('Notification permission or subscription failed. Check device settings and try again.');}finally{gesture=null;}const {hour,minute}=n.schedule.on;const time=[hour,minute].map(x=>String(x).padStart(2,'0')).join(':');await request('save',{subscription:sub.toJSON(),time,zone:Intl.DateTimeFormat().resolvedOptions().timeZone});pending=true;notice='Background reminder registered. Send a test to verify delivery.';update();},
 cancel:async()=>{if(token(false)){if(!api)await prepare();await request('remove');}const r=reg||await navigator.serviceWorker?.getRegistration('/');const s=await r?.pushManager?.getSubscription();if(s)await s.unsubscribe();pending=false;notice='Background reminder disabled.';update();},
 getPending:async()=>({notifications:pending?[{id:ID}]:[]})
};
function openPrayer(){const b=document.querySelector('nav [data-tab="prayer"]');if(b){b.click();return true;}return false;}
function init(){prepare();new MutationObserver(update).observe(document.querySelector('#app'),{subtree:true,childList:true});update();if(new URLSearchParams(location.search).get('rise')==='prayer'){if(openPrayer())history.replaceState(null,'','/');else setTimeout(()=>{if(openPrayer())history.replaceState(null,'','/');},250);}navigator.serviceWorker?.addEventListener('message',e=>{if(e.data?.type==='RISE_OPEN_PRAYER')openPrayer();});}
document.addEventListener('click',async e=>{if(!e.target.closest?.('[data-rise-push-test]')||busyTest)return;busyTest=true;notice='Sending test notification…';update();try{await request('test');notice='Push provider accepted the test. Check your notification center.';}catch(e){notice=e.message;}finally{busyTest=false;update();}});
window.addEventListener('online',()=>{prepare();update();});window.addEventListener('focus',()=>{prepare();update();});if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
