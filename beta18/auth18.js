'use strict';
(() => {
const PROJECT='https://ziedpfbziuworraegvyv.supabase.co';
const KEY='sb_publishable_mSCSIgoj9Inc4DxMg6mM-g_5OObsSlf';
const URL18=new URL('./index.html',location.href).href;
const PRIVACY_VERSION='1.0';
const MARK='bib18-diary-v1', PROBE='bib-cloud-probe-v1-20261215';
const $=id=>document.getElementById(id), hidden=(id,b=true)=>$(id).hidden=b;
const check=r=>{if(r.error)throw r.error;return r.data};
let client, user, member, started=false, busy=false, syncing=false, conflict=false, cloud=false, recovery=false, accessDenied=false, changedElsewhere=false, accountPrefix=null, currentRow=null, timer=null, lockRelease=null;
const nativeStore=window.localStorage;
function key(k){if(!accountPrefix)throw Error('Account non inizializzato');return accountPrefix+k;}
const get=k=>nativeStore.getItem(key(k));
const put=(k,v)=>nativeStore.setItem(key(k),v);
const remove=k=>nativeStore.removeItem(key(k));
window.bibStore18={getItem:get,setItem:(k,v)=>{if(accessDenied||changedElsewhere)throw Error('Accesso non disponibile: ricarica');put(k,v);if(k==='sarafit1')schedule();},removeItem:remove};
window.bibOpenDB18=(name,version)=>indexedDB.open(key(name),version);
const gateMsg=t=>$('bibNotice18').textContent=t;
function msg(t){$('bibAccountNotice18').textContent=t;$('bibSync18').textContent=t;}
function show(which,title,text){$('bibCheck18').textContent=title==='Connessione da verificare'?'Riprova accesso':'Verifica stato';for(const id of ['bibGuest18','bibPending18','bibRecover18','bibSetup18'])hidden(id,id!==which);$('bibGateTitle18').textContent=title;gateMsg(text);hidden('bibGate18',false);hidden('bibApp18');hidden('bibAccount18');}
function fail(e){const t=e?.message||String(e);if(started)msg('Operazione non riuscita: '+t);else gateMsg('Operazione non riuscita: '+t);}
async function task(fn){if(busy)return;busy=true;try{await fn()}catch(e){fail(e)}finally{busy=false}}
const authFields='user_id,email,role,status,email_verified';
const fields='user_id,payload,revision,updated_at';
const valid=d=>!!(d&&typeof d==='object'&&!Array.isArray(d)&&d.days&&typeof d.days==='object'&&Array.isArray(d.logs));
function isProbe(r){return !!(r&&r.payload?.bib_probe===PROBE&&Object.keys(r.payload).sort().join(',')==='bib_probe,counter,label')}
function isDiary(r){return !!(r&&r.payload?.format===MARK&&valid(r.payload.data))}
function localRaw(){return get('sarafit1')}
function localData(){let raw=localRaw();if(!raw)return null;let d=JSON.parse(raw);if(!valid(d))throw Error('Archivio locale non valido. Non sovrascrivo nulla.');return d;}
function canonical(x){if(x===null||typeof x!=='object')return JSON.stringify(x);if(Array.isArray(x))return '['+x.map(canonical).join(',')+']';return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}';}
async function hash(x){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonical(x))))).map(b=>b.toString(16).padStart(2,'0')).join('')}
function meta(){try{return JSON.parse(get('cloudMeta')||'null')}catch{return null}}
function setMeta(r,h){put('cloudMeta',JSON.stringify({revision:String(r.revision),hash:h,updated:r.updated_at}));}
function approved(m){return !!(m?.email_verified&&m.status==='approved');}
async function refreshMember(){const u=check(await client.auth.getUser()).user;if(!u)throw Error('Accedi di nuovo.');if(user&&u.id!==user.id)throw Error('Account cambiato. Ricarica la pagina.');user=u;accountPrefix='bib18:'+u.id+':';member=check(await client.from('bib_memberships').select(authFields).eq('user_id',u.id).maybeSingle());return member;}
async function consentStatus(){const r=check(await client.from('bib_privacy_consents').select('privacy_version,granted,recorded_at').eq('user_id',user.id).order('id',{ascending:false}).limit(1).maybeSingle());return r;}
function granted(r){return r?.privacy_version===PRIVACY_VERSION&&r.granted===true;}
async function recordConsent(value){const r=check(await client.from('bib_privacy_consents').insert({granted:value}).select('privacy_version,granted,recorded_at').single());if(r.privacy_version!==PRIVACY_VERSION||r.granted!==value)throw Error('Registrazione del consenso non verificata.');return r;}
async function requireConsent(){if(!granted(await consentStatus()))throw Error('Consenso cloud assente o revocato.');}
async function fetchRow(){await requireConsent();currentRow=check(await client.from('bib_user_data').select(fields).eq('user_id',user.id).maybeSingle());return currentRow;}
function download(data,name){if(!data)throw Error('Nessun diario disponibile');let url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);}
let conflictReason1831='',syncJob1831=null,syncAgain1831=false;
function block(reason){conflict=true;conflictReason1831=reason;const t='Sincronizzazione in pausa — '+reason+' Esporta le copie e non cancellare nulla.';if(started)msg(t);else gateMsg(t);return false;}
async function writeDiary(data,expected){await requireConsent();const h=await hash(data), payload={format:MARK,data};let result=expected?await client.from('bib_user_data').update({payload}).eq('user_id',user.id).eq('revision',expected.revision).select(fields).maybeSingle():await client.from('bib_user_data').insert({payload}).select(fields).single();const row=check(result);if(!row)throw Error('Conflitto: nessuna scrittura effettuata.');if(!isDiary(row)||await hash(row.payload.data)!==h)throw Error('Scrittura non verificata.');setMeta(row,h);currentRow=row;return row;}
async function reconcile({initial=false,replaceProbe=false}={}){if(!cloud||conflict||changedElsewhere)return false;if(!navigator.onLine){msg('Offline · dati locali, sincronizzazione in attesa');return false;}if(!approved(await refreshMember())){deny();return false;}const row=await fetchRow(),d=localData(),m=meta();const lh=d?await hash(d):null;
if(row&&!isDiary(row)&&!isProbe(row))return block('Formato cloud sconosciuto.');
if(isProbe(row)){if(!replaceProbe)return block('Archivio fittizio presente. Riavvia per confermarne la sostituzione.');if(!d){msg('Cloud pronto · nessun diario reale');return true;}await writeDiary(d,row);}
else if(!row){if(m)return block('Archivio cloud non trovato dopo una sincronizzazione precedente.');if(d)await writeDiary(d,null);else{msg('Cloud pronto · nessun dato ancora registrato');return true;}}
else{const rh=await hash(row.payload.data);if(!d){if(!initial)return block('Archivio locale mancante. Riapri l’app per ripristinarlo.');put('sarafit1',JSON.stringify(row.payload.data));setMeta(row,rh);}
else if(lh===rh){setMeta(row,rh);}
else if(m&&lh===m.hash){if(!initial)return block('Dati aggiornati da un altro dispositivo. Esporta il locale e ricarica per recuperare il cloud.');put('sarafit1',JSON.stringify(row.payload.data));setMeta(row,rh);}
else if(m&&String(row.revision)===String(m.revision)&&rh===m.hash){await writeDiary(d,row);}
else return block('Due archivi diversi. Nessuna sovrascrittura automatica.');}
const a=meta();msg(a?'Cloud sincronizzato · verifica '+new Date().toLocaleString('it-IT'):'Cloud pronto');return true;}
async function sync(){if(syncing||!started||!cloud||conflict||changedElsewhere||accessDenied)return;syncing=true;try{await reconcile()}catch(e){msg('Cloud non confermato · '+(e.message||'errore')+' · dati conservati in locale')}finally{syncing=false;}}
function schedule(){if(!started||!cloud||accessDenied||conflict)return;syncAgain1831=true;clearTimeout(timer);timer=setTimeout(()=>{timer=null;void sync()},1300);msg('Modifiche locali · sincronizzazione in attesa');}
function deny(){accessDenied=true;clearTimeout(timer);hidden('bibApp18');hidden('bibAccount18');show('bibPending18','Accesso non autorizzato','La tua iscrizione non è approvata. I dati locali restano sul dispositivo. Esci e accedi di nuovo dopo la riattivazione.');}
async function lease(){if(!navigator.locks||lockRelease)return;let ready;const p=new Promise(r=>ready=r);navigator.locks.request(key('active-tab'),{ifAvailable:true},async lock=>{if(!lock){ready(false);return;}ready(true);await new Promise(r=>lockRelease=r)}).catch(()=>ready(false));if(!await p)throw Error('Chiudi l’altra scheda di questa beta per evitare conflitti.');}
async function start(useCloud,{automatic=false}={}){
if(!approved(await refreshMember())){deny();return;}if(started)return;
if(useCloud&&!automatic&&!$('bibConsent18').checked)throw Error('Seleziona il consenso prima di attivare il cloud.');
try{
if(useCloud){const consent=await consentStatus();if(!granted(consent)){if(automatic){$('bibConsent18').checked=false;throw Error('Consenso non attivo. Scegli come proseguire.');}await recordConsent(true);}
let r=await fetchRow();if(isProbe(r)&&!confirm('Questo account contiene solo il record fittizio del Cloud Test. Vuoi consentirne la sostituzione quando registri dati nella beta?'))return;
await lease();cloud=true;put('cloudConsent','yes');if(isProbe(r)&&!localData()){put('probeOK','yes');msg('Cloud pronto · record fittizio da sostituire al primo salvataggio');}else if(!await reconcile({initial:true,replaceProbe:isProbe(r)})){cloud=false;if(lockRelease){lockRelease();lockRelease=null;}return;}
}else{await lease();cloud=false;put('cloudConsent','no');msg('Solo locale · nessuna sincronizzazione');}
}catch(e){cloud=false;if(lockRelease){lockRelease();lockRelease=null;}throw e;}
started=true;hidden('bibGate18');hidden('bibApp18',false);$('bibIdentity18').textContent=user.email+' · '+member.role;hidden('bibAdmin18',member.role!=='admin');$('bibExportCloud18').disabled=!cloud; $('bibSyncNow18').disabled=!cloud;
$('bibCatalog18').hidden=member.role!=='admin';try{await catalogLoad183()}catch{}
const script=document.createElement('script');script.src='./app18.js?v=19.0.4';script.onerror=()=>{msg('App non caricata. Riapri con internet.');};document.body.appendChild(script);
}
// Special case: a test probe may be replaced only after explicit user confirmation.
// Personal Garmin bridge; no Garmin secrets or bearer tokens exposed to the UI.
const garminOwner=()=>user?.id==='0195315c-e18c-4017-ba5f-6a6625d9a8cd';
const garminReady=()=>!!(garminOwner()&&started&&cloud&&!accessDenied&&!changedElsewhere&&!conflict);
async function garminValidate(){if(!garminReady()||!approved(await refreshMember()))throw Error('Accesso Garmin non disponibile');await requireConsent();if(!garminReady())throw Error('Sincronizzazione cloud non disponibile');}
// 18.4.2: retain only safe HTTP codes and a known error classification.
function garminHttp1842(value){return Number.isInteger(value)&&value>=100&&value<=599?value:null;}
// Select a documented Supabase EU execution region; no new service receives the personal API key.
const garminRegions1861=['eu-central-1','eu-west-3'];
function garminError1842(http,body,kind){
 const e=new Error('Garmin non disponibile');
 e.bibGarminDiag={http:garminHttp1842(http),garmin:garminHttp1842(body?.garmin_status),kind:kind||({'Garmin key missing':'key_missing','Garmin token missing':'token_missing','Connection failed':'upstream_connection'})[body?.error]||'response'};
 return e;
}
function garminPreferred1861(name){try{let v=get('garminRegion1861:'+name);return garminRegions1861.includes(v)?v:garminRegions1861[0]}catch{return garminRegions1861[0]}}
function garminRemember1861(name,region){try{put('garminRegion1861:'+name,region)}catch{}}
async function garminRequest1861(name,region,session,attempts){
 const detail={requested:region,actual:null,http:null,garmin:null};attempts.push(detail);
 // Query parameter is the documented alternative to the x-region header; no CORS changes.
 const url=PROJECT+'/functions/v1/'+name+'?forceFunctionRegion='+encodeURIComponent(region);
 let res;
 try{res=await fetch(url,{method:'POST',headers:{Authorization:'Bearer '+session.access_token,apikey:KEY,'Content-Type':'application/json'},body:'{}',cache:'no-store',signal:AbortSignal.timeout(60000)});}
 catch(e){throw garminError1842(null,null,e?.name==='TimeoutError'||e?.name==='AbortError'?'timeout':'network')}
 const actual=res.headers?.get?.('x-sb-edge-region');if(typeof actual==='string'&&/^[a-z]{2}-[a-z]+-\d$/.test(actual))detail.actual=actual;
 detail.http=garminHttp1842(res.status);
 let result;try{result=await res.json()}catch{throw garminError1842(res.status,null,'invalid_response')}
 detail.garmin=garminHttp1842(result?.garmin_status);
 if(!res.ok||result?.connected!==true)throw garminError1842(res.status,result);
 if(!garminReady())throw Error('Sincronizzazione non disponibile');
 return result;
}
window.BIBGarmin182={owner:garminOwner,ready:garminReady,validate:garminValidate,async call(name){
 if(!['garmin-health','garmin-sync'].includes(name))throw Error('Funzione non consentita');
 await garminValidate();const session=check(await client.auth.getSession()).session;if(!session?.access_token)throw Error('Accedi di nuovo');
 const first=garminPreferred1861(name),regions=[first,...garminRegions1861.filter(r=>r!==first)],attempts=[];
 for(let i=0;i<regions.length;i++){
  try{const result=await garminRequest1861(name,regions[i],session,attempts);garminRemember1861(name,regions[i]);return {...result,bibGarminAttempts1861:attempts}}
  catch(e){
   if(e?.bibGarminDiag)e.bibGarminDiag.attempts=attempts.map(a=>({...a}));
   // Exactly one alternate EU region on a confirmed upstream 5xx.
   // Never retry invalid credentials, permission/consent failures, throttling or ambiguous gateway errors.
   const d=e?.bibGarminDiag;
   if(i===regions.length-1||!d||d.http!==502||!(d.garmin>=500&&d.garmin<=599))throw e;
   await garminValidate();
  }
 }
 throw Error('Garmin non disponibile');
}};

async function firstProbeSync(){if(!started||!cloud||!get('probeOK')||conflict||syncing||!localData())return false;syncing=true;try{if(!approved(await refreshMember())){deny();return true;}let r=await fetchRow();if(isProbe(r)){await writeDiary(localData(),r);remove('probeOK');msg('Cloud sincronizzato · dato di prova sostituito');return true;}remove('probeOK');return false;}catch(e){msg('Cloud non confermato · '+e.message);return true;}finally{syncing=false;}}
const standardSync=sync;
sync=function(){
 if(syncJob1831)return syncJob1831;
 if(!started||!cloud||conflict||changedElsewhere||accessDenied)return Promise.resolve();
 syncJob1831=(async()=>{
  do{
   clearTimeout(timer);timer=null;syncAgain1831=false;
   if(!await firstProbeSync())await standardSync();
  }while(syncAgain1831&&started&&cloud&&!conflict&&!changedElsewhere&&!accessDenied);
 })().catch(e=>{msg('Cloud non confermato · '+(e.message||'errore')+' · dati conservati in locale');}).finally(()=>{syncJob1831=null;});
 return syncJob1831;
};
/* 18.4.1: verify a newly saved profile against the same cloud diary.
   Keep the existing revision checks, approval gate, consent and local copy. */
async function confirmProfileSaved1841(){
 if(!started||accessDenied||changedElsewhere)return 'pending';
 if(!cloud)return 'local';
 if(conflict||!navigator.onLine)return 'pending';
 let timeout;
 try{
  const finished=await Promise.race([sync().then(()=>true),new Promise(resolve=>timeout=setTimeout(()=>resolve(false),15000))]);
  if(!finished||!started||!cloud||conflict||changedElsewhere||accessDenied)return 'pending';
  const d=localData(),m=meta();
  if(!d?.journey178||!m||!isDiary(currentRow)||String(currentRow.revision)!==String(m.revision))return 'pending';
  const h=await hash(d);
  return m.hash===h&&await hash(currentRow.payload.data)===h?'cloud':'pending';
 }catch{return 'pending'}finally{clearTimeout(timeout)}
}
let manualBusy1831=false;
async function manualCloudSync1831(){
 if(manualBusy1831)return;
 if(!started||accessDenied){msg('Accesso non disponibile. Riapri e accedi.');return;}
 if(!cloud){msg('Sincronizzazione cloud disattivata. Verifica il consenso.');return;}
 if(changedElsewhere){msg('Archivio modificato da un’altra scheda. Ricarica prima di continuare.');return;}
 if(!navigator.onLine){msg('Offline · dati locali conservati. Riprova con internet.');return;}
 const b=$('bibSyncNow18');manualBusy1831=true;b.disabled=true;b.textContent='Sincronizzazione in corso…';
 try{
  if(!conflict){msg('Sincronizzazione cloud in corso…');await sync();}
  if(conflict){
   if(conflictReason1831.startsWith('Dati aggiornati da un altro dispositivo.')){
    msg('Il cloud contiene dati più recenti. Ricarica per recuperarli; eventuali modifiche locali saranno protette.');
    if(confirm('Sono disponibili dati più recenti sul cloud. Ricaricare il diario? Le copie divergenti non verranno sovrascritte.'))location.reload();
   }else msg('Sincronizzazione in pausa — '+conflictReason1831+' Esporta le copie e non cancellare nulla.');
  }
 }catch(e){msg('Cloud non confermato · '+(e.message||'errore')+' · dati conservati in locale');}
 finally{manualBusy1831=false;b.textContent='Sincronizza ora';b.disabled=!cloud||accessDenied;}
}
async function enter(){const session=check(await client.auth.getSession()).session;if(!session){show('bibGuest18','Accedi a Built in Balance','Inserisci le credenziali del tuo account.');return;}await refreshMember();if(recovery){show('bibRecover18','Scegli una nuova password','Imposta la password per il tuo account.');return;}if(!approved(member)){show('bibPending18','Iscrizione '+(member?.status==='suspended'?'sospesa':member?.status==='rejected'?'rifiutata':'in attesa'),'Email '+(member?.email_verified?'verificata':'da verificare')+'. Attendi l’approvazione dell’amministratrice.');return;}
if(started)return;let hasLocal=!!localRaw();$('bibSetupInfo18').textContent='Accesso approvato: '+user.email+'. '+(hasLocal?'Archivio beta locale presente.':'Nessun archivio beta locale. Il vecchio diario non viene importato automaticamente.');const consent=await consentStatus();$('bibConsent18').checked=granted(consent);show('bibSetup18','Il tuo archivio personale','Scegli come salvare i dati in questa beta.');
// Consent is account-wide. Respect a deliberate local-only choice on this device.
if(get('reviewCloudChoice')==='yes'){remove('reviewCloudChoice');gateMsg('Scegli come salvare il diario. I dati esistenti sono conservati.');return;}
if(get('cloudConsent')==='no'){
 gateMsg('Preferenza locale già registrata · apertura del diario…');
 try{await start(false,{automatic:true});}catch(e){if(!accessDenied)gateMsg('Apertura locale non riuscita: '+(e.message||'errore')+'. Riprova. Nessun dato cancellato.');}
}else if(granted(consent)){
 gateMsg('Consenso già registrato · apertura del diario cloud…');
 try{await start(true,{automatic:true});}catch(e){if(!accessDenied){$('bibConsent18').checked=granted(consent);gateMsg('Apertura cloud non riuscita: '+(e.message||'errore')+'. Verifica la connessione o ricarica. Nessun dato cancellato.');}}
}
}
async function members(){if(!started||!approved(await refreshMember())){deny();return;}if(member.role!=='admin')return;const arr=check(await client.from('bib_memberships').select(authFields).order('email'));const node=$('bibMembers18');node.replaceChildren();for(const m of arr){const el=document.createElement('div');el.className='bibMember18';const t=document.createElement('p');t.textContent=(m.email||'Email non disponibile')+' · '+m.role+' · '+m.status+' · '+(m.email_verified?'verificata':'non verificata');el.append(t);if(m.role==='member'){for(const [v,l] of [['approved','Approva'],['pending','Rimetti in attesa'],['suspended','Sospendi'],['rejected','Rifiuta']]){if(v===m.status||(v==='approved'&&!m.email_verified))continue;const b=document.createElement('button');b.textContent=l;b.onclick=()=>task(async()=>{if(!confirm(l+' '+m.email+'?'))return;const r=check(await client.from('bib_memberships').update({status:v}).eq('user_id',m.user_id).select('status').maybeSingle());if(!r)throw Error('Modifica non autorizzata');await members();});el.append(b);}}node.append(el);}}
async function logout(){if(started&&cloud){await sync();if(!confirm('Uscire? Le modifiche non sincronizzate restano solo su questo dispositivo.'))return;}check(await client.auth.signOut({scope:'local'}));location.reload();}
async function updatePrivacy(){const c=await consentStatus();$('bibConsentState18').textContent=c?'Ultima scelta: '+(granted(c)?'consenso attivo':'consenso non attivo')+' · '+new Date(c.recorded_at).toLocaleString('it-IT'):'Nessun consenso registrato';$('bibRevoke18').disabled=!granted(c);$('bibEnableCloud18').hidden=cloud;}
// Shared catalog is separate from all personal diary data.
let catalogRows183=[],catalogEdit183=null,catalogLoading183=null;
const catalogAdmin183=()=>!!(started&&!accessDenied&&!changedElsewhere&&approved(member)&&member.role==='admin');
async function catalogLoad183(){
 if(!started||accessDenied||changedElsewhere)return;
 if(catalogLoading183)return catalogLoading183;
 catalogLoading183=(async()=>{
  const r=await client.from('bib_catalog').select('id,kind,name,unit,portion,kcal,protein,carbs,fat,notes,published').order('name').limit(1000).abortSignal(AbortSignal.timeout(8000));
  if(r.error)throw r.error;
  if(!started||accessDenied||changedElsewhere)return;
  catalogRows183=r.data||[];
  window.BIBCatalog183.rows=catalogRows183.filter(x=>x.published);
  window.dispatchEvent(new Event('bib-catalog-183'));
 })();
 try{return await catalogLoading183;}finally{catalogLoading183=null;}
}
function catalogStatus183(t){$('catStatus183').textContent=t;}
function catalogForm183(row=null){
 catalogEdit183=row?.id||null;
 const f=$('catForm183');f.reset();
 for(const k of ['kind','name','unit','portion','kcal','protein','carbs','fat','notes'])if(row)f.elements.namedItem(k).value=row[k]??'';
 f.elements.namedItem('published').checked=row?row.published:true;
 $('catSave183').textContent=row?'Salva modifiche':'Pubblica / salva';
 $('catBasis183').textContent=f.elements.kind.value==='recipe'?'Valori nutrizionali per la porzione intera':'Valori nutrizionali per 100 g / 100 ml';
}
function catalogDraw183(){
 const host=$('catList183');host.replaceChildren();
 const q=$('catSearch183').value.trim().toLowerCase();
 for(const row of catalogRows183.filter(x=>x.name.toLowerCase().includes(q))){
  const el=document.createElement('div');el.className='bibMember18';
  const title=document.createElement('b');title.textContent=(row.kind==='recipe'?'Ricetta · ':'')+row.name;
  const meta=document.createElement('small');meta.textContent=`${row.published?'Pubblicato':'Bozza / archiviato'} · ${row.portion} ${row.unit} · ${Math.round(row.kind==='recipe'?row.kcal:row.kcal*row.portion/100)} kcal a porzione`;
  const b=document.createElement('button');b.type='button';b.textContent='Modifica';b.onclick=()=>{catalogForm183(row);$('catForm183').scrollIntoView({block:'start'});};
  const p=document.createElement('button');p.type='button';p.textContent=row.published?'Archivia':'Pubblica';p.onclick=async()=>{if(!confirm((row.published?'Archiviare ':'Pubblicare ')+row.name+'?'))return;await catalogWrite183({published:!row.published},row.id);};
  el.append(title,document.createElement('br'),meta,b,p);host.append(el);
 }
 if(!host.children.length)host.textContent='Nessun contenuto trovato.';
}
let catalogWriting183=false;
async function catalogWrite183(values,id){
 if(catalogWriting183)return;
 catalogWriting183=true; $('catSave183').disabled=true;
 try{
  if(!approved(await refreshMember())||!catalogAdmin183())throw Error('Modifica non autorizzata');
  const req=id?client.from('bib_catalog').update(values).eq('id',id):client.from('bib_catalog').insert(values);
  const r=await req.select('id').single();if(r.error||!r.data)throw Error(r.error?.message||'Salvataggio non confermato');
  await catalogLoad183();catalogDraw183();catalogForm183();catalogStatus183('Salvato. Le utenti vedranno i contenuti pubblicati al prossimo accesso.');
 }catch(e){catalogStatus183('Operazione non confermata: '+(e.message||'errore'));}
 finally{catalogWriting183=false;$('catSave183').disabled=false;}
}
async function catalogOpen183(){
 if(!catalogAdmin183())return;
 $('bibCatalog18').hidden=false;$('catDetails183').open=true;catalogStatus183('Caricamento…');
 try{await catalogLoad183();catalogDraw183();catalogStatus183('');}catch(e){catalogStatus183('Catalogo non disponibile: '+(e.message||'errore'));}
}
window.BIBCatalog183={rows:[],admin:catalogAdmin183,open(){if(!catalogAdmin183())return;window.BIB18.openAccount();catalogOpen183();$('bibCatalog18').scrollIntoView({block:'start'});}};
$('catSearch183').oninput=catalogDraw183;
$('catNew183').onclick=()=>catalogForm183();
$('catRefresh183').onclick=catalogOpen183;
$('catForm183').elements.kind.onchange=()=>{$('catBasis183').textContent=$('catForm183').elements.kind.value==='recipe'?'Valori nutrizionali per la porzione intera':'Valori nutrizionali per 100 g / 100 ml';};
$('catForm183').onsubmit=e=>{
 e.preventDefault();const f=e.currentTarget;if(!f.reportValidity())return;
 const v={};for(const k of ['kind','name','unit','notes'])v[k]=f.elements.namedItem(k).value.trim();
 for(const k of ['portion','kcal','protein','carbs','fat'])v[k]=Number(f.elements.namedItem(k).value);
 v.published=f.elements.published.checked;
 if(!v.name||!Number.isFinite(v.portion)||v.portion<=0||['kcal','protein','carbs','fat'].some(k=>!Number.isFinite(v[k])||v[k]<0)){catalogStatus183('Controlla nome, porzione e valori.');return;}
 if(v.kind==='food'&&(v.kcal>1000||['protein','carbs','fat'].some(k=>v[k]>100))){catalogStatus183('Per gli alimenti inserisci i valori per 100 g/ml.');return;}
 if(v.kind==='recipe'&&!v.notes){catalogStatus183('Inserisci ingredienti e preparazione.');return;}
 catalogWrite183(v,catalogEdit183);
};
// Refresh catalog when returning to the app; never overwrite a private diary.
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&started){catalogLoad183().catch(()=>{});if(cloud&&syncAgain1831&&navigator.onLine)void sync();}});
window.addEventListener('online',()=>{if(started)catalogLoad183().catch(()=>{});});

// 19.0.4: verify the current diary before a web reload, without requiring a personal-journey profile.
async function confirmUpdateSaved1904(){
 if(!started||accessDenied||changedElsewhere)return 'pending';
 if(!cloud)return 'local';
 if(conflict||!navigator.onLine)return 'pending';
 let timer1904;
 try{const done=await Promise.race([sync().then(()=>true),new Promise(resolve=>timer1904=setTimeout(()=>resolve(false),15000))]);
 if(!done||!started||!cloud||conflict||changedElsewhere||accessDenied)return 'pending';
 const d=localData(),m=meta();if(!d||!m||!isDiary(currentRow)||String(currentRow.revision)!==String(m.revision))return 'pending';
 const h=await hash(d);return m.hash===h&&await hash(currentRow.payload.data)===h?'cloud':'pending';
 }catch{return 'pending'}finally{clearTimeout(timer1904)}
}
window.BIB18={version:'19.0.4',confirmProfileSaved:confirmProfileSaved1841,confirmUpdateSaved:confirmUpdateSaved1904,openAccount(){if(!started||accessDenied)return;hidden('bibAccount18',false);task(async()=>{await updatePrivacy();if(member.role==='admin'){await members();$('bibCatalog18').hidden=false;if($('catDetails183').open)await catalogOpen183();}else $('bibCatalog18').hidden=true;});}};
$('bibLogin18').onclick=()=>task(async()=>{check(await client.auth.signInWithPassword({email:$('bibEmail18').value.trim(),password:$('bibPass18').value}));$('bibPass18').value='';await enter()});
function passwordOK(p){if(p.length<12||!/[A-Z]/.test(p)||!/[a-z]/.test(p)||!/[0-9]/.test(p)||!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>/?`~]/.test(p))throw Error('Usa almeno 12 caratteri, con maiuscola, minuscola, numero e simbolo.');}
$('bibSignup18').onclick=()=>task(async()=>{const p=$('bibPass18').value;passwordOK(p);if(!$('bibAdult18').checked)throw Error('Conferma di essere maggiorenne e di aver letto l’informativa.');check(await client.auth.signUp({email:$('bibEmail18').value.trim(),password:p,options:{emailRedirectTo:URL18}}));$('bibPass18').value='';gateMsg('Se l’iscrizione è disponibile, riceverai una email di conferma. Controlla anche lo spam.')});
$('bibReset18').onclick=()=>task(async()=>{check(await client.auth.resetPasswordForEmail($('bibEmail18').value.trim(),{redirectTo:URL18}));gateMsg('Se l’account esiste, riceverai un link per reimpostare la password.')});
$('bibSavePass18').onclick=()=>task(async()=>{let p=$('bibNewPass18').value;passwordOK(p);check(await client.auth.updateUser({password:p}));$('bibNewPass18').value='';recovery=false;await enter();gateMsg('Password aggiornata. '+$('bibNotice18').textContent)});
$('bibCheck18').onclick=()=>task(async()=>{if(started){location.reload();return;}await enter()});
for(const id of ['bibExit18','bibExitRecovery18','bibExitSetup18','bibLogout18'])$(id).onclick=()=>task(logout);
$('bibStart18').onclick=()=>task(()=>start(true));$('bibLocal18').onclick=()=>task(()=>start(false));
$('bibImportBtn18').onclick=()=>task(async()=>{if(started||!approved(await refreshMember()))throw Error('Accesso non autorizzato');let f=$('bibImport18').files[0];if(!f)throw Error('Seleziona un file JSON');if(localRaw())throw Error('Archivio locale beta già presente: importazione bloccata.');let row=check(await client.from('bib_user_data').select('revision').eq('user_id',user.id).maybeSingle());if(row)throw Error('Archivio cloud presente: ripristinalo, non importare sopra.');let d=JSON.parse(await f.text());if(!valid(d))throw Error('Backup non valido');if(!confirm('Confermi che il file appartiene a '+user.email+'? Verrà copiato soltanto nell’archivio locale della beta.'))return;put('sarafit1',JSON.stringify(d));gateMsg('Copia importata in locale. Nessun dato cloud modificato.');});
$('bibGateLocalExport18').onclick=()=>task(async()=>download(localData(),'BIB-beta-locale.json'));
$('bibGateCloudExport18').onclick=()=>task(async()=>{if(!approved(await refreshMember()))throw Error('Accesso non autorizzato');let r=await fetchRow();if(!isDiary(r))throw Error('Nessun diario cloud disponibile.');download(r.payload.data,'BIB-beta-cloud.json')});
$('bibClose18').onclick=()=>hidden('bibAccount18');$('bibSyncNow18').onclick=()=>{void manualCloudSync1831()};
$('bibExport18').onclick=()=>task(async()=>download(localData(),'BIB-beta-locale.json'));
$('bibExportCloud18').onclick=()=>task(async()=>{if(!approved(await refreshMember())){deny();return;}let r=await fetchRow();if(!isDiary(r))throw Error('Nessun diario cloud disponibile.');download(r.payload.data,'BIB-beta-cloud.json')});
$('bibEnableCloud18').onclick=()=>task(async()=>{if(!started||accessDenied||cloud)return;if(!confirm('Rivedere la scelta di sincronizzazione? Il diario locale resta sul dispositivo.'))return;put('reviewCloudChoice','yes');location.reload();});
$('bibRevoke18').onclick=()=>task(async()=>{if(!confirm('Revocare il consenso cloud? La sincronizzazione si fermerà su questa versione. Il diario locale resterà sul dispositivo. Per cancellare la copia cloud contatta il titolare; il blocco lato server è ancora da collaudare.'))return;if(syncing)throw Error('Sincronizzazione in corso: riprova al termine.');cloud=false;clearTimeout(timer);await recordConsent(false);put('cloudConsent','no');$('bibSyncNow18').disabled=true;$('bibExportCloud18').disabled=true;await updatePrivacy();msg('Consenso revocato · sincronizzazione disattivata. Il diario locale è conservato.');});
$('bibChange18').onclick=()=>task(async()=>{check(await client.auth.resetPasswordForEmail(user.email,{redirectTo:URL18}));msg('Link di cambio password richiesto. Controlla la tua email.');});
window.addEventListener('online',()=>{if(started)sync()});
window.addEventListener('storage',e=>{if(started&&e.key===key('sarafit1')){changedElsewhere=true;block('Archivio modificato da un’altra scheda. Ricarica prima di continuare.');hidden('bibApp18');hidden('bibAccount18',false);}});
setInterval(async()=>{if(!started||accessDenied||!navigator.onLine||busy||syncing)return;try{if(!approved(await refreshMember())){deny();return;}if(cloud)await sync();}catch(e){msg('Verifica non riuscita · dati locali conservati');}},20000);
if(!window.supabase){show('bibGuest18','Connessione non disponibile','Riapri con Internet. La beta non avvia il diario senza verifica online.');return;}
const linkType=new URLSearchParams(location.hash.slice(1)).get('type');recovery=['recovery','invite'].includes(linkType);
client=window.supabase.createClient(PROJECT,KEY,{auth:{storageKey:'bib18-session-v1',storage:nativeStore,persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,flowType:'implicit'}});
client.auth.onAuthStateChange((event,session)=>{if(event==='PASSWORD_RECOVERY')recovery=true;if(event==='SIGNED_OUT'&&started){accessDenied=true;hidden('bibApp18');hidden('bibAccount18');location.reload();}});
(async()=>{busy=true;try{await enter()}catch(e){show('bibPending18','Connessione da verificare','La verifica dell’accesso non è riuscita. Riprova con internet; non serve reinserire i dati finché la sessione è ancora disponibile. '+(e.message||''))}finally{busy=false}})();
})();
