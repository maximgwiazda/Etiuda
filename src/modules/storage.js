import { hooks } from "./hooks.js";

/* ---- storage namespace: Chrome gives EVERY file:// page one localStorage. The engine keeps
   the bare prefix; a catalog's layer appends a hash of its id. */
/* THE SHAPE IS THE FILTER, NEVER THE LETTER. Every key is "e" plus a capitalised name, or
   "e<hash>~" plus one for a catalog's layer, and every sweep matches THAT: on file:// a bare "e" would
   take a neighbouring page's keys with it. The boot script in the template carries the same
   shape as a literal, because it shares nothing with this file. */
const E_KEY_RE=/^e(?:[A-Z]|[0-9a-z]+~)/;
/* The catalogs kept on this desk that no folder file holds (catalog-file.js keepOutgoing): a Reset leaves them, as it leaves a folder's files. */
const E_KEPT_KEY="eKeptCatalogs";
/* Whether a Reset clears this key. */
function eResetKey(k){ return E_KEY_RE.test(k) && k!==E_KEPT_KEY; } /* plant:kept-survives-reset */
/* THE CATALOG'S ID, NEVER ITS SHAPE. Seeding this on the
   card/intent/category counts meant every edition that added a single card moved every agent
   to a fresh namespace, and their own cards, stars and ordering went with it - invisibly,
   because preferences are NOT namespaced and so looked untouched. Two different catalogs
   still separate; successive editions of one stop looking like strangers to each other. */
/* One function for a catalog's layer prefix. */
function eNsFor(seed){
  const s=String(seed);
  let h=5381;
  for(let i=0;i<s.length;i++) h=(((h<<5)+h)^s.charCodeAt(i))>>>0;
  return "e"+h.toString(36)+"~";         // base36, so E_KEY_RE's second arm finds it
}
const E_NS="e";
/* ---- storage that cannot brick the app -----------------------------------------------------
   Firefox can leave a file:// origin's localStorage database corrupt, and then EVERY access
   throws NS_ERROR_FILE_CORRUPTED - reads, writes and deletes alike. A single bare
   `localStorage.eTheme` is therefore enough to kill the boot, and a "reset" button is useless
   because clearing is exactly the operation that fails. Chrome has its own ways to make storage
   unavailable: private windows, quota, enterprise policy.

   So nothing touches localStorage directly. This probes it once with a real write, and on
   failure everything falls back to an in-memory store: Etiuda runs completely normally for
   the session and simply forgets when the tab closes. That is a far better failure than a page
   that will not start, and it degrades identically in every browser. */
const E_MEM=Object.create(null), E_MEM_S=Object.create(null);
/* The probe takes a thunk: reading window.localStorage is ITSELF the throwing operation
   when Firefox finds the origin's DB corrupt - the property getter fails, not just the
   methods - so the property access has to happen inside the try as well. */
function probeStore(get){
  try{ const s=get(), k="__eprobe"; s.setItem(k,"1"); s.removeItem(k); return true; }
  catch(e){ return false; }
}
/* ---- the desk in a file, where the host offers one -----------------------------------------
   A shell hands the whole desk over at load and takes it back after the writes, so only the four
   functions below change: a JSON file with a schema and its own backups, which a person can
   copy, read and keep, instead of a leveldb inside a browser profile that only Chromium opens.
   window.E_HOST is absent in a browser, E_DESK is null there, and every line below then behaves
   exactly as it did. Text across the bridge, never an object: see the preload's catalog. */
function eHostDesk(){
  let h=null;
  try{ h=(typeof window!=="undefined") ? window.E_HOST : null; }catch(e){ return null; }
  if(!h || typeof h.deskRead!=="function" || typeof h.deskSave!=="function") return null;
  try{
    // The template's head script has read the file for the first paint; its copy is taken once.
    const first=window.eDeskAtBoot;
    delete window.eDeskAtBoot;
    const map=Object.create(null);
    if(first && typeof first==="object") Object.keys(first).forEach(k=>{ map[k]=String(first[k]); });
    else{
      const text=h.deskRead();
      if(text){ const o=JSON.parse(text); Object.keys(o).forEach(k=>{ map[k]=String(o[k]); }); }
    }
    return {map:map,save:h.deskSave,write:(typeof h.deskWrite==="function")?h.deskWrite:null,
            patch:(typeof h.deskPatch==="function")?h.deskPatch:null,host:h};
  }catch(e){
    /* A host whose desk could not be read: this session writes nothing anywhere, said as unsaved (noteSave), and never falls back to the
       browser's storage, which neither desk.json nor the sync would ever see. */
    return {map:Object.create(null),save:h.deskSave,write:null,patch:null,host:h,unread:true}; /* plant:desk-unread */
  }
}
const E_DESK=eHostDesk();
/* ONE SEND PER TASK, AND NONE THAT WAITS ON THE DISK: the last send of a burst carries the rest.
   Synchronous only for a caller that must know (`own`) and for a page leaving or hiding, where a
   pending send may never run; a host with neither deskWrite nor deskPatch is always so. */
let eDeskDue=false, eDeskSent=0, eDeskHeard=0, eDeskArmed=false;
/* A HOST THAT TAKES A PATCH IS SENT ONLY THE KEYS THAT CHANGED, null for one deleted, so a count or
   a width does not carry the catalog with it. A key is owed from its change until a send carrying
   it is answered true: a refusal is carried by the next send, never settled by another key's. */
const eDeskOwed=new Set(), eDeskCarried=new Map();   // key -> the latest send carrying it, unanswered
/* Each send names, per key, the last of the host's tells this copy holds (eDeskTake): the latest heard, or for a key owed when a tell
   came, the one before, so the host knows a write from a copy that never held what its sync put there (shell/main.js patchDesk). */
let eDeskSeen=0;
const eDeskBehind=new Map();                         // key -> the tell its copy holds, while behind
/* A key written by lsTry, until a send settles it: {held: what the disk holds, null for nothing, refused}. A refusal takes it back. */
const eDeskTrying=new Map();
/* `mine`: keys whose refusal the caller takes back and speaks of, so they are neither owed nor counted as lost. */
function deskPatchSend(all,mine){
  const n=++eDeskSent, keys=new Set(eDeskOwed), out={}, took={};
  if(all) eDeskCarried.forEach((m,k)=>keys.add(k));
  eDeskOwed.clear();
  keys.forEach(k=>{ eDeskCarried.set(k,n); out[k]=(k in E_DESK.map)?E_DESK.map[k]:null; took[k]=eDeskBehind.has(k)?eDeskBehind.get(k):eDeskSeen; });
  let p;
  try{ p=keys.size ? E_DESK.patch(JSON.stringify(out),all,JSON.stringify(took)) : true; }catch(e){ p=false; }
  const heard=ok=>keys.forEach(k=>{
    const tried=eDeskTrying.get(k);
    if(tried && ok) tried.held=out[k];
    if(eDeskCarried.get(k)!==n) return;           // a later send carries it
    eDeskCarried.delete(k);
    if(!ok && mine && mine.has(k)) return;
    if(tried && !ok){
      if(eDeskOwed.has(k)) return;                // a newer value is on its way
      eDeskTrying.delete(k);
      if(tried.held===null) delete E_DESK.map[k]; else E_DESK.map[k]=tried.held;
      storedHeard(n,k,false);
      tried.refused();
      return;
    }
    if(tried && !eDeskOwed.has(k)) eDeskTrying.delete(k);
    if(!ok) eDeskOwed.add(k);
    noteSave(ok,k);
    storedHeard(n,k,ok);
  });
  if(all){ heard(p!==false); return p!==false; }
  Promise.resolve(p).then(ok=>heard(ok!==false),()=>heard(false));
  return true;
}
function deskSave(mine){
  eDeskDue=false;
  if(E_DESK.unread) return false;
  if(E_DESK.patch) return deskPatchSend(true,mine);
  const n=++eDeskSent;
  let ok;
  try{ ok=E_DESK.save(JSON.stringify(E_DESK.map))!==false; }catch(e){ ok=false; }
  if(ok || !mine) deskHeard(n,ok);
  return ok;
}
/* Main can answer an earlier send after a later one; only the latest answer speaks. */
function deskHeard(n,ok){
  if(n<eDeskHeard) return;
  eDeskHeard=n;
  noteSave(ok,"");
  storedHeard(n,"",ok);
}
/* A SAVE SAYS SAVED ONCE THE DISK HAS IT: `cb(true)` once every write owed when it was asked has landed, `cb(false)` at the host's
   first refusal of one. `ok` is the caller's write as answered here; false, or a write that was already answered, is told at once. */
const eStoredWait=[];
function eWhenStored(ok,cb){
  if(ok===false || !E_DESK || E_DESK.unread || (!E_DESK.write && !E_DESK.patch)){ cb(ok!==false); return; }
  const keys=E_DESK.patch ? new Set(eDeskOwed) : null;
  if(keys ? !keys.size : (!eDeskDue && eDeskHeard>=eDeskSent)){ cb(keys ? true : !eUnsaved); return; }
  eStoredWait.push({min:eDeskDue ? eDeskSent+1 : eDeskSent, keys:keys, cb:cb});
}
function storedHeard(n,k,ok){
  for(let i=0;i<eStoredWait.length;){
    const w=eStoredWait[i];
    if(n<w.min || (w.keys && !w.keys.has(k))){ i++; continue; }
    if(ok && w.keys){ w.keys.delete(k); if(w.keys.size){ i++; continue; } }
    eStoredWait.splice(i,1);
    try{ w.cb(!!ok); }catch(e){}
  }
}
function deskSend(){
  if(!eDeskDue) return;
  eDeskDue=false;
  if(E_DESK.patch){ deskPatchSend(false); return; }
  const n=++eDeskSent;
  let p;
  try{ p=E_DESK.write(JSON.stringify(E_DESK.map)); }catch(e){ p=false; }
  Promise.resolve(p).then(ok=>deskHeard(n,ok!==false),()=>deskHeard(n,false));
}
function deskSoon(){
  if(!E_DESK.write && !E_DESK.patch) return deskSave();
  deskArm();
  if(eDeskDue) return true;
  eDeskDue=true;
  /* A hidden page's timers wait for its next wake-up; there the send waits only for the task. */
  if(typeof document!=="undefined" && document.visibilityState==="hidden") queueMicrotask(deskSend);
  else setTimeout(deskSend,0);
  return true;
}
/* A send main has not answered counts as pending: it is sent again rather than trusted to the pipe.
   So does one it answered false, since the desk is still not on the disk. */
function deskFlush(){
  if(E_DESK && E_DESK.unread) return;
  const pending=E_DESK.patch ? (eDeskOwed.size>0 || eDeskCarried.size>0) : eDeskHeard<eDeskSent;
  if(eDeskDue || pending || eUnsaved) deskSave();
}
/* Every write this copy owes, on the disk before the caller goes on: an answer that sets the desk aside sets aside what it holds. */
function eDeskFlush(){
  eDeskLate.forEach(l=>{ if(l.send) l.send(); }); /* plant:stop-counts-first */
  if(E_DESK) deskFlush();
}
/* A write a module holds back for a moment: `send` makes it now, where one is held, and `drop` forgets it. */
const eDeskLate=[];
function eDeskHolds(send, drop){ eDeskLate.push({send:send, drop:drop}); }
/* ANOTHER ACCOUNT HAS THE DESK: whatever this page still holds or owes is the last person's, and the shell has set theirs aside. Nothing of
   it is written from here on, by a timer or by the page as it goes; `own`, the key that names the new owner, alone is sent. */
function eDeskHandOver(own){
  eDeskLate.forEach(l=>l.drop());
  [...eDeskOwed].forEach(k=>{ if(k!==own) eDeskOwed.delete(k); });
  [...eDeskCarried.keys()].forEach(k=>{ if(k!==own) eDeskCarried.delete(k); });
  if(E_DESK) deskFlush();
  eWiping=eHandedOver=true;
}
function deskArm(){
  if(eDeskArmed) return;
  eDeskArmed=true;
  try{
    window.addEventListener("pagehide",deskFlush);
    document.addEventListener("visibilitychange",()=>{ if(document.visibilityState==="hidden") deskFlush(); });
  }catch(e){}
}
/* WHAT THE HOST PUT ON THE DESK BEHIND THIS PAGE, taken into the page's copy: a key this page still owes keeps the page's value,
   which its own send carries. Returns the keys taken; `n` the tell's number. */
function eDeskTake(text,n){
  if(!E_DESK || eWiping) return [];
  let o=null;
  try{ o=JSON.parse(text); }catch(e){ return []; }
  if(!o || typeof o!=="object" || Array.isArray(o)) return [];
  const taken=[], told=Number.isSafeInteger(n) && n>0;
  if(told){ eDeskOwed.forEach(k=>{ if(!eDeskBehind.has(k)) eDeskBehind.set(k,eDeskSeen); }); eDeskCarried.forEach((m,k)=>{ if(!eDeskBehind.has(k)) eDeskBehind.set(k,eDeskSeen); }); } /* plant:desk-behind */
  Object.keys(o).forEach(k=>{
    const v=o[k];
    if((v!==null && typeof v!=="string") || eDeskOwed.has(k) || eDeskCarried.has(k)) return; /* plant:desk-take-owed */
    eDeskBehind.delete(k);
    if(v===null ? !(k in E_DESK.map) : E_DESK.map[k]===v) return;
    if(v===null) delete E_DESK.map[k]; else E_DESK.map[k]=v;
    taken.push(k);
  });
  if(told) eDeskSeen=n;
  /* A layer another computer sent for a catalog never opened here is this desk's too: noted, so a Clear and the export of own work reach it. */
  taken.forEach(noteLayerOf); /* plant:taken-layer-noted */
  return taken;
}
/* The same for a layer the sync wrote into the desk while no page was open, which reaches the page at boot and never through eDeskTake. */
function noteDeskLayers(){
  if(!E_DESK || E_DESK.unread) return;
  Object.keys(E_DESK.map).forEach(noteLayerOf); /* plant:boot-layers-noted */
}
/* WHETHER WHAT THE PERSON DID IS ON THE DISK. A desk sending its whole map settles every earlier
   failure with one good write; a browser, and a desk sending patches, write key by key, so each
   failed key is settled only by its own next write. The notice that reads this is syncSaveNotice
   in pack.js. */
let eUnsaved=null, eSavedAt=0;
function noteSave(ok,k){
  const was=!!eUnsaved;
  if(ok){
    eSavedAt=Date.now();
    if(eUnsaved && ((E_DESK && !E_DESK.patch) || (eUnsaved.delete(k) && !eUnsaved.size))) eUnsaved=null;
  } else {
    if(!eUnsaved) eUnsaved=new Map();
    if(!eUnsaved.has(k)) eUnsaved.set(k,Date.now());
  }
  if(was!==!!eUnsaved){ try{ hooks.syncSaveNotice(); }catch(e){} }
}
/** {since, file} while something the person did is not stored, else null. `file` is the desk's
 *  path, "" in a browser. */
function eSaveTrouble(){
  if(!eUnsaved) return null;
  let since=0;
  eUnsaved.forEach(at=>{ if(!since || at<since) since=at; });
  return {since:since, file:eHomeless(eDeskFile(),eDeskHome())};
}
function eLastSaved(){ return eSavedAt; }
/* The desk's path and the files the host refused to read, both asked of the host, which alone
   can see its folder. Empty in a browser and from a host that does not answer. */
function eDeskFile(){
  try{ return E_DESK ? String(E_DESK.host.deskFile||"") : ""; }catch(e){ return ""; }
}
function eDeskHome(){
  try{ return E_DESK ? String(E_DESK.host.home||"") : ""; }catch(e){ return ""; }
}
/* A PATH SHOWN TO A PERSON CARRIES NO ACCOUNT NAME: the copied report is sent to whoever helps,
   so the home folder is written %USERPROFILE%, which Explorer still opens. Case-blind, and only
   at a separator, so C:\Users\Ann does not swallow C:\Users\Anna. */
function eHomeless(p,home){
  const s=String(p||""), h=String(home||"").replace(/[\\/]+$/,"");
  if(!h || s.length<=h.length || s.slice(0,h.length).toLowerCase()!==h.toLowerCase()) return s;
  return /[\\/]/.test(s.charAt(h.length)) ? "%USERPROFILE%"+s.slice(h.length) : s;
}
function eDeskFileShown(){ return eHomeless(eDeskFile(),eDeskHome()); }
function eDeskRefused(){
  try{
    const v=(E_DESK && typeof E_DESK.host.deskRefused==="function") ? JSON.parse(E_DESK.host.deskRefused()||"[]") : [];
    return Array.isArray(v) ? v.filter(x=>x && typeof x.kept==="string" && x.kept) : [];
  }catch(e){ return []; }
}
/* {app, schema} of a desk a later Etiuda saved, which the host leaves alone, or null. */
function eDeskNewer(){
  try{
    const v=(E_DESK && typeof E_DESK.host.deskNewer==="function") ? JSON.parse(E_DESK.host.deskNewer()||"null") : null;
    return (v && typeof v==="object" && Number.isInteger(v.schema)) ? { app:String(v.app||""), schema:v.schema } : null;
  }catch(e){ return null; }
}
/* True where the desk's file could not be read, or a later Etiuda saved it: what the person chose is then not known. */
function eDeskShut(){ return !!(E_DESK && E_DESK.unread) || !!eDeskNewer(); }
function eDeskRefusedSeen(kept){
  try{ if(E_DESK && typeof E_DESK.host.deskRefusedSeen==="function") E_DESK.host.deskRefusedSeen(String(kept||"")); }catch(e){}
}
/* A desk IS working storage, so the question storeCatalog asks - can anything be kept here -
   is answered yes without probing a localStorage the desk is not using. */
const E_LS_OK=!!E_DESK||probeStore(()=>window.localStorage);
/* Under the shell the tabs are kept by the app in memory, so nothing a tab held reaches the profile. */
const E_SS_HOST=(E_DESK && typeof E_DESK.host.session==="function") ? E_DESK.host.session : null;
const E_SS_OK=!!E_SS_HOST||probeStore(()=>window.sessionStorage);
function lsGet(k){
  if(E_DESK) return (k in E_DESK.map)?E_DESK.map[k]:null;
  if(!E_LS_OK) return (k in E_MEM)?E_MEM[k]:null;
  try{ return localStorage.getItem(k); }catch(e){ return null; }
}
/* ONCE THE RESCUE'S WIPE IS DECIDED, NOTHING MAY PERSIST AGAIN. location.reload() does not stop
   the page - timers and handlers run until the navigation commits, far longer than any debounce,
   so a pending save writes its key straight back after the delete. The latch guards the two
   functions that WRITE, and it never comes down: the page is on its way to a reload. */
let eWiping=false, eHandedOver=false;
/* THE RESCUE'S RESET, from the boot guard, which finds this on window when the app loaded before it
   failed: a write this map still owes is sent from it on pagehide, so the map is emptied and written
   here, where that send reads it. True when the desk was written. */
function eResetClear(){
  eWiping=true;
  if(!E_DESK) return false;
  /* The person's own layer of a catalog (e<ns>~Pack, their cards and stars) stays: a Reset clears settings (board D7b). */
  Object.keys(E_DESK.map).forEach(k=>{ if(eResetKey(k) && !/^e[0-9a-z]+~Pack$/.test(k)){ delete E_DESK.map[k]; eDeskOwed.add(k); } });
  return deskSave();
}
/* Returns whether the value actually landed. Swallowing the quota throw is right for the
   hundred small writes that would rather forget than interrupt, but a caller holding
   something it cannot rebuild needs to be told - see storeCatalog. `own` is a caller that
   speaks about its own failure: a browser does not count it as lost, and A DESK ANSWERS IT
   FROM THE DISK, synchronously, since a write reported before the bytes land would turn
   storeCatalog's read-back into a formality. Any other desk write answers true once queued. */
function lsSet(k,v,own){
  if(eWiping) return false;
  if(E_DESK && E_DESK.unread){ noteSave(false,k); return false; }
  if(E_DESK){
    const s=String(v), had=(k in E_DESK.map), was=E_DESK.map[k];
    if(!own && was===s && !eUnsaved) return true;
    E_DESK.map[k]=s;
    eDeskOwed.add(k);
    if(!own) return deskSoon();
    // Taken back when refused, or the next write that lands stores what its caller was told had failed.
    if(deskSave()) return true;
    if(had) E_DESK.map[k]=was; else delete E_DESK.map[k];
    return false;
  }
  if(!E_LS_OK){ E_MEM[k]=String(v); return true; }
  let ok=true;
  try{ localStorage.setItem(k,String(v)); }catch(e){ ok=false; }
  if(ok || !own) noteSave(ok,k);
  return ok;
}
/* A SETTING IS ON THE DISK OR IT DID NOT CHANGE: {key: value, or null to delete}, all of them or none, answered before it returns.
   False leaves the copy as it was, with nothing owed and no lasting notice: the caller says it beside its own control. */
function lsPut(changes){
  if(eWiping) return false;
  /* Deleting what is not there is no change to send, unless an earlier write is still owed. */
  const keys=Object.keys(changes).filter(k=>changes[k]!==null || eUnsaved || lsGet(k)!==null), was={};
  if(!keys.length) return true;
  keys.forEach(k=>{ was[k]=lsGet(k); });
  const put=(to,set,del)=>keys.forEach(k=>{ if(to[k]===null) del(k); else set(k,String(to[k])); });
  if(E_DESK){
    if(E_DESK.unread) return false;
    const mine=new Set(keys.filter(k=>!eDeskOwed.has(k) && !eDeskCarried.has(k) && !(eUnsaved && eUnsaved.has(k))));
    const set=(k,v)=>{ E_DESK.map[k]=v; }, del=k=>{ delete E_DESK.map[k]; };
    put(changes,set,del);
    keys.forEach(k=>eDeskOwed.add(k));
    if(deskSave(mine)) return true;
    put(was,set,del);
    return false;
  }
  if(!E_LS_OK){ put(changes,(k,v)=>{ E_MEM[k]=v; },k=>{ delete E_MEM[k]; }); return true; }
  const set=(k,v)=>localStorage.setItem(k,v), del=k=>localStorage.removeItem(k);
  try{ put(changes,set,del); return true; }
  catch(e){ try{ put(was,set,del); }catch(x){} return false; }
}
/* lsPut for a value typed letter by letter, which must not hold the keys: sent as any write is, and `refused` once it was taken back. */
function lsTry(k,v,refused){
  if(eWiping) return;
  if(E_DESK && !E_DESK.unread && E_DESK.patch){
    const t=eDeskTrying.get(k) || {held:(k in E_DESK.map)?E_DESK.map[k]:null};
    t.refused=refused;
    eDeskTrying.set(k,t);
    E_DESK.map[k]=String(v);
    eDeskOwed.add(k);
    deskSoon();
    return;
  }
  if(!lsPut({[k]:v})) refused();
}
/* Why the shell's last refused write was refused, "full", "denied", "held" or "other", taken as it is read; "" where it said none. */
function eSaveWhy(){
  try{ return E_DESK && typeof E_DESK.host.saveWhy==="function" ? String(E_DESK.host.saveWhy()||"") : ""; }catch(e){ return ""; }
}
function lsDel(k){
  if(eHandedOver) return;
  if(E_DESK && E_DESK.unread){ noteSave(false,k); return; }
  if(E_DESK){ if((k in E_DESK.map) || eUnsaved){ delete E_DESK.map[k]; eDeskOwed.add(k); deskSoon(); } return; }
  if(!E_LS_OK){ delete E_MEM[k]; return; }
  try{ localStorage.removeItem(k); noteSave(true,k); }catch(e){}
}
function lsKeys(){
  if(E_DESK) return Object.keys(E_DESK.map);
  if(!E_LS_OK) return Object.keys(E_MEM);
  try{ return Object.keys(localStorage); }catch(e){ return []; }
}
function ssGet(k){
  if(E_SS_HOST){ try{ const v=E_SS_HOST("get",k); return (typeof v==="string")?v:null; }catch(e){ return null; } }
  if(!E_SS_OK) return (k in E_MEM_S)?E_MEM_S[k]:null;
  try{ return sessionStorage.getItem(k); }catch(e){ return null; }
}
function ssSet(k,v){
  if(eWiping) return;                      // see the latch above lsSet
  if(E_SS_HOST){ try{ E_SS_HOST("set",k,String(v)); }catch(e){} return; }
  if(!E_SS_OK){ E_MEM_S[k]=String(v); return; }
  try{ sessionStorage.setItem(k,String(v)); }catch(e){}
}
function ssDel(k){
  if(E_SS_HOST){ try{ E_SS_HOST("del",k); }catch(e){} return; }
  if(!E_SS_OK){ delete E_MEM_S[k]; return; }
  try{ sessionStorage.removeItem(k); }catch(e){}
}
/** Namespaced key for anything belonging to one catalog. Preferences do not use this. */
function nsKey(name){ return E_NS+name; }
function nsGet(name){ return lsGet(nsKey(name)); }
function nsSet(name,v){ return lsSet(nsKey(name),v); }
function nsDel(name){ lsDel(nsKey(name)); }
/* THE PERSONAL LAYER ORBITS ITS CATALOG: what a person makes over a catalog is kept under that
   catalog's own id and shows only while it is loaded, and what is made on the empty desk is loose,
   under this build's namespace. LAYER_KEYS is the whole layer; the rest of a namespace is the desk's. Shared and SharedOwn are
   read by nothing; a desk that holds them keeps them with the layer and clears them with it. */
const LAYER_KEYS=["Pack","Stats","Days","CatOrder","IntentOrder","LinksAside","RequestsAside","LooseId","Shared","SharedOwn","SharedFile","EditionMarks","News","LeadNotes","Flags","FlagEnds"];
function layerNsOf(c){
  const id=c ? String(c.id||"").trim() : "";
  return id ? eNsFor(id) : E_NS;
}
let E_LAYER=E_NS;
function eLayer(){ return E_LAYER; }
function setLayer(ns){ E_LAYER=ns; if(ns!==E_NS) noteLayer(ns); }
function lyGet(name){ return lsGet(E_LAYER+name); }
function lySet(name,v,own){ return lsSet(E_LAYER+name,v,own); }
function lyDel(name){ lsDel(E_LAYER+name); }
/* EVERY LAYER THIS DESK HAS WRITTEN, for a Clear to sweep: a hash alone cannot tell this copy's
   layer from a neighbour's on a file:// origin they share. */
const E_LAYERS="eLayers";
function eLayers(){
  try{ const v=JSON.parse(lsGet(E_LAYERS)||"[]"); return Array.isArray(v) ? v.filter(x=>typeof x==="string" && E_KEY_RE.test(x)) : []; }
  catch(e){ return []; }
}
function noteLayer(ns){
  const l=eLayers();
  if(l.indexOf(ns)<0){ l.push(ns); lsSet(E_LAYERS,JSON.stringify(l)); }
}
function noteLayerOf(k){
  const m=/^(e[0-9a-z]+~)(.+)$/.exec(k);
  if(m && LAYER_KEYS.indexOf(m[2])>-1) noteLayer(m[1]);
}
export {
  lsGet,
  eResetClear,
  lsSet,
  lsDel,
  lsPut,
  lsTry,
  eSaveWhy,
  lsKeys,
  ssGet,
  ssSet,
  ssDel,
  nsKey,
  nsGet,
  nsSet,
  nsDel,
  LAYER_KEYS,
  layerNsOf,
  eLayer,
  setLayer,
  lyGet,
  lySet,
  lyDel,
  eLayers,
  eSaveTrouble,
  eWhenStored,
  eDeskTake,
  noteDeskLayers,
  eDeskFlush,
  eDeskHolds,
  eDeskHandOver,
  eLastSaved,
  eDeskFile,
  eDeskFileShown,
  eDeskHome,
  eHomeless,
  eDeskNewer,
  eDeskShut,
  eDeskRefused,
  eDeskRefusedSeen,
  eNsFor,
  E_NS,
  E_KEY_RE,
  E_KEPT_KEY,
  eResetKey,
  E_LS_OK,
  E_SS_OK
};
