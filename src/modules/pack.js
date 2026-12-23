import { CATS } from "./content-model.js";
import { M, WHO_BASE, normWhoList } from "./stock.js";
import { lsGet, lyGet, lySet,
  eSaveTrouble, eDeskNewer, eDeskRefused, eDeskRefusedSeen, eHomeless, eDeskHome, eDeskHolds } from "./storage.js";
import { t, dateWords } from "./ui-lang.js";
import { statusEvent, statusProblem } from "./status-text.js";
import { hooks } from "./hooks.js";
import { hangBubble } from "./bubble.js";
import { statsOlderTouched } from "./desk-stats.js";

// Personal cards: stock built-ins in M, and the applied catalog replaces them;
// edits/hides/customs in pack.overrides / .custom / .hidden. PAX and ROLE are
// per-tab session state, seeded in initTabs() from legacy localStorage if needed.
const BASE_CATS=Object.assign({},CATS);
let BASE_M=[];
/* The one place a card id is derived. A catalog FILE carries none, so anything comparing a
   stored id against an incoming catalog has to derive them the way the loader will.
   AN EXISTING id WINS: the importer disambiguates two cards sharing a category and title by
   suffixing the second, and re-deriving would hand both the first one's id - dropping the
   second card's star, hide and position on every activation. */
function catalogCardId(m){
  if(m && m.id) return m.id;
  return "b:"+((m&&m.c)||"open")+":"+((m&&m.t)||"Untitled");
}
function snapshotStockBaseCards(){
  return M.map(m=>{
    const o=Object.assign({},m);
    o.id=catalogCardId(m);
    o._base=1;
    return o;
  });
}
/** Rebuild BASE_M from stock M, which a catalog replaces when one is applied. */
function rebuildBaseCards(){
  BASE_M=snapshotStockBaseCards();
}
/* A retired card sleeps: out of the list and every search, still the card its star, edit and counts
   belong to. The card as the list would have shown it; one this desk removed stays removed. */
function retiredCards(){
  const removed=new Set(pack.removed||[]), ov=pack.overrides||{};
  return BASE_M.filter(b=>b.retired && !removed.has(b.id))
    .map(b=>ov[b.id] ? Object.assign({},b,ov[b.id],{id:b.id,_base:1,_overridden:1}) : Object.assign({},b));
}
function emptyPack(){
  return {v:1,hidden:[],removed:[],removedCats:[],overrides:{},custom:[],catLabels:{},catLabelsPl:{},customCats:{},
    catRoles:{},catIcons:{},catColors:{},useCounts:{},useAt:{},intentCounts:{},searchMisses:0,langs:{en:0,pl:0},
    days:{},dayIds:[],daysSince:"",favourites:[],intentFavourites:[],cardOrder:[],facts:null,intentHidden:[],intentRemoved:[],
    intentOverrides:{},intentCustom:[],
    baseCards:null,editBases:{},unanswered:{}};
}
let pack=emptyPack();
// Nothing of the layer put down stays in memory before the next is read.
function resetPack(){ pack=emptyPack(); BASE_M=[]; }
/* THE LASTING NOTICES, in the rescue's dress (the family's bubble), each hung from the control of what it concerns:
   the catalog's name for a catalog's matter, the Menu where Settings hold its equal, else Etiuda's name at the band's
   left. Two from one control hang one from the other. Built from text nodes, so a path is never read as markup. */
const NOTICE_FROM={
  eTeamLapse:"#catNow", eTeamFork:"#catNow", eTeamStranded:"#catNow", eTeamElsewhere:"#catNow", eTeamNewer:"#catNow",
  eHotkeyNote:"#settingsBtn"
};
const NOTICE_ETIUDA=".row .brand";
function dropNotice(d){
  if(d) d.remove();
}
/* `act`, where given, is {label, run, open}: a button before Dismiss that takes the notice down and does its act. */
function eNotice(id,lead,body,onDismiss,act){
  const from=NOTICE_FROM[id]||NOTICE_ETIUDA;
  const d=document.createElement("div");
  d.id=id;
  d.className="bub bub-ask e-notice";
  d.setAttribute("role","status");
  d.setAttribute("data-side","none");
  const say=document.createElement("p");
  const b=document.createElement("b");
  b.textContent=lead;
  say.appendChild(b);
  say.appendChild(document.createTextNode(" "+body));
  d.appendChild(say);
  const row=document.createElement("div");
  row.className="tour-actions";
  if(act){
    const go=document.createElement("button");
    go.type="button";
    go.className="btn primary";
    go.textContent=act.label;
    /* `open` names to the shell what a trusted click on this button may open. */
    if(act.open) go.setAttribute("data-e-open",act.open);
    go.onclick=()=>{ dropNotice(d); act.run(); };
    row.appendChild(go);
  }
  const x=document.createElement("button");
  x.type="button";
  x.className="btn";
  x.textContent=t("Close");
  x.onclick=()=>{ dropNotice(d); if(onDismiss) onDismiss(); };
  row.appendChild(x);
  d.appendChild(row);
  hangNotice(d,from);
  return d;
}
/* A notice put on the page under the control `from` names, or under the notice already hanging there. */
function hangNotice(d,from,opts){
  d.setAttribute("data-from",from);
  (document.body||document.documentElement).appendChild(d);
  hangBubble(d, ()=>{
    const all=[...document.querySelectorAll(".e-notice[data-from]")].filter(n=>n.getAttribute("data-from")===from && !n.closest(".e-gone"));
    const i=all.indexOf(d);
    return i>0 ? all[i-1] : document.querySelector(from);
  }, opts);
}
/* Shown the moment a write fails and taken down by the write that settles it. A dismissal holds
   until then, and the person who saw the notice is told when the changes are safe again. The bubble is the first telling;
   once it is dismissed the same words stand as a problem in the status text, until the write that settles it. */
let saveNoticeSeen=false, saveNoticeHeld=false;
const saveStamp=ms=>dateWords(ms,{time:true});
const saveLine=tr=>t("Changes since {TIME} are not saved.").split("{TIME}").join(saveStamp(tr.since));
function syncSaveNotice(){
  if(typeof document==="undefined") return;
  const tr=eSaveTrouble(), el=document.getElementById("eSaveWarn");
  if(!tr){
    if(el) dropNotice(el);
    statusProblem("save","");
    if(saveNoticeSeen) statusEvent(t("Your changes are saved again."));
    saveNoticeSeen=saveNoticeHeld=false;
    return;
  }
  if(el || saveNoticeHeld || !document.body) return;
  saveNoticeSeen=true;
  const body=tr.file
    ? t("Etiuda Desk cannot write {FILE}, so they last only until it closes. The next save that succeeds writes them all.")
    : t("This browser is refusing to store them, perhaps because its storage is full, so they last only until this tab closes.");
  eNotice("eSaveWarn",saveLine(tr),
    body.split("{FILE}").join(tr.file),()=>{ saveNoticeHeld=true; const now=eSaveTrouble(); if(now) statusProblem("save",saveLine(now),"bubble"); });
}
/* A desk file the host could not read was copied aside rather than lost, and this says where.
   It stays until dismissed, across launches, because the host keeps the record in the desk.
   A restore's mark kept aside left the desk as it was, so neither a copy nor a fresh start is said. */
function showDeskRefused(){
  const r=eDeskRefused()[0];
  if(!r || document.getElementById("eDeskWarn")) return;
  let body=r.restored
    ? t("The file is kept unchanged at {FILE}, and Etiuda Desk has opened the copy saved {TIME}.")
    : t("The file is kept unchanged at {FILE}, and Etiuda Desk has started afresh.");
  if(r.restore===true) body=t("Only the note of what to bring back from last time could not be read; everything else opened as it was. The unreadable copy is kept at {FILE}."); /* plant:restored-unread-page */
  // The dismissal names the entry shown, so an entry not shown stays to be said at the next start.
  let shown="";
  shown=r.kept; /* plant:refused-seen-shown */
  eNotice("eDeskWarn",t("Etiuda Desk could not read its saved file."),
    body.split("{FILE}").join(eHomeless(r.kept,eDeskHome())).split("{TIME}").join(dateWords(Date.parse(r.restored)||0,{time:true})),
    ()=>eDeskRefusedSeen(shown));
}
/* A desk a later Etiuda saved is left as it is, and this says which Etiuda opens it. The number is the release that
   saved it, where the file names one. */
function showDeskNewer(){
  const n=eDeskNewer();
  if(!n || document.getElementById("eDeskNewer")) return;
  const v=n.app;
  if(v) eNotice("eDeskNewer",
    t("This desk's settings were saved by Etiuda Desk {VERSION} or newer, so this version leaves them untouched and does not start over.").split("{VERSION}").join(v),
    t("Installing Etiuda Desk {VERSION} or newer opens them as they were.").split("{VERSION}").join(v));
  else eNotice("eDeskNewer",
    t("This desk's settings were saved by a newer Etiuda Desk, so this version leaves them untouched and does not start over."),
    t("Installing the newest Etiuda Desk opens them as they were."));
}
function showDeskNotices(){
  showDeskNewer();
  showDeskRefused();
  syncSaveNotice();
}
const STATS_FIELDS=["useCounts","useAt","intentCounts","searchMisses","langs","dayIds","daysSince","suggestTaken","suggestOpen"];
/* The counts from their own keys (see writePack); the pack the layer holds carries none. */
function withCounts(p,get){
  const map=v=>!!v && typeof v==="object" && !Array.isArray(v);
  let st=null, closed=null;
  try{ st=JSON.parse(get("Stats")||"null"); closed=JSON.parse(get("Days")||"null"); }catch(e){}
  const out=map(p) ? p : {};
  STATS_FIELDS.forEach(k=>{ if(map(st) && k in st) out[k]=st[k]; else delete out[k]; });
  out.days=Object.assign({}, map(closed) ? closed : {}, map(st) && map(st.days) ? st.days : {});
  return out;
}
/** The counts of the layer under namespace `ns`, read where they lie: no layer is loaded or changed. */
function countsAt(ns){ return withCounts({}, name=>lsGet(ns+name)); }
function loadPack(){
  let p=null;
  try{ const raw=lyGet("Pack"); if(raw) p=JSON.parse(raw); }catch(e){}
  if(!p||typeof p!=="object"||Array.isArray(p)) p=null;
  p=withCounts(p,lyGet);
  pack=Object.assign(emptyPack(), p||{});
  if(!Array.isArray(pack.hidden)) pack.hidden=[];
  if(!pack.overrides||typeof pack.overrides!=="object"||Array.isArray(pack.overrides)) pack.overrides={};
  else Object.keys(pack.overrides).forEach(k=>{ if(!pack.overrides[k]||typeof pack.overrides[k]!=="object"||Array.isArray(pack.overrides[k])) delete pack.overrides[k]; });
  if(!Array.isArray(pack.custom)) pack.custom=[];
  else pack.custom=pack.custom.filter(m=>m&&typeof m==="object"&&!Array.isArray(m));
  if(!pack.catLabels||typeof pack.catLabels!=="object"||Array.isArray(pack.catLabels)) pack.catLabels={};
  /* The user's Polish name for a category, beside their English one. Absent in every pack
     written before this, which is why it is normalised here rather than assumed. */
  if(!pack.catLabelsPl||typeof pack.catLabelsPl!=="object"||Array.isArray(pack.catLabelsPl)) pack.catLabelsPl={};
  /* Absent in older packs; both fall back to a name guess, so an upgrade shows icons at
     once and stores nothing until the user actually picks one. */
  if(!pack.catIcons||typeof pack.catIcons!=="object"||Array.isArray(pack.catIcons)) pack.catIcons={};
  if(!pack.catColors||typeof pack.catColors!=="object"||Array.isArray(pack.catColors)) pack.catColors={};
  if(!pack.customCats||typeof pack.customCats!=="object"||Array.isArray(pack.customCats)) pack.customCats={};
  if(!Array.isArray(pack.intentHidden)) pack.intentHidden=[];
  if(!pack.intentOverrides||typeof pack.intentOverrides!=="object"||Array.isArray(pack.intentOverrides)) pack.intentOverrides={};
  if(!Array.isArray(pack.intentCustom)) pack.intentCustom=[];
  if(!Array.isArray(pack.favourites)) pack.favourites=[];
  if(!Array.isArray(pack.intentFavourites)) pack.intentFavourites=[];
  if(!Array.isArray(pack.cardOrder)) pack.cardOrder=[];
  if(!pack.useCounts||typeof pack.useCounts!=="object"||Array.isArray(pack.useCounts)) pack.useCounts={};
  if(!pack.useAt||typeof pack.useAt!=="object"||Array.isArray(pack.useAt)) pack.useAt={};
  if(!pack.intentCounts||typeof pack.intentCounts!=="object"||Array.isArray(pack.intentCounts)) pack.intentCounts={};
  pack.searchMisses=pack.searchMisses|0;
  /* One counter per language this desk has actually copied in, keyed by code. Open, because
     the languages are the catalog's; a key that is not a usable code is dropped rather than
     carried into the statistics document. */
  if(!pack.langs||typeof pack.langs!=="object"||Array.isArray(pack.langs)) pack.langs={};
  else {
    const was=pack.langs; pack.langs={};
    Object.keys(was).forEach(code=>{ if(code&&!/[\s:]/.test(code)) pack.langs[code]=was[code]|0; });
  }
  // The day buckets a span's answer is summed from (desk-stats.js); absent in every older pack.
  if(!pack.days||typeof pack.days!=="object"||Array.isArray(pack.days)) pack.days={};
  if(!Array.isArray(pack.dayIds)) pack.dayIds=[];
  if(!/^\d{4}-\d{2}-\d{2}$/.test(String(pack.daysSince||""))) pack.daysSince="";
  /* Present only once a suggestion has been counted, so an older pack keeps the keys it had. */
  if(Object.prototype.hasOwnProperty.call(pack,"suggestTaken")) pack.suggestTaken=pack.suggestTaken|0;
  if(Object.prototype.hasOwnProperty.call(pack,"suggestOpen")) pack.suggestOpen=pack.suggestOpen|0;
  if(pack.facts!=null && typeof pack.facts!=="string") pack.facts=null;
  // null = follow the catalog; an array = the user has edited the list, [] included
  if(pack.who!=null){ if(!Array.isArray(pack.who)) pack.who=null; else pack.who=normWhoList(pack.who); }
  // The field is a list or nothing.
  if(pack.baseCards!=null && !Array.isArray(pack.baseCards)) pack.baseCards=null;
  if(Array.isArray(pack.baseCards)&&!pack.baseCards.length) pack.baseCards=null;
  if(!pack.unanswered||typeof pack.unanswered!=="object"||Array.isArray(pack.unanswered)) pack.unanswered={};
  else Object.keys(pack.unanswered).forEach(k=>{ const v=pack.unanswered[k]; if(!v||typeof v!=="object"||!v.was||typeof v.was!=="object") delete pack.unanswered[k]; });
  if(!pack.editBases||typeof pack.editBases!=="object"||Array.isArray(pack.editBases)) pack.editBases={};
  else Object.keys(pack.editBases).forEach(k=>{ if(!pack.editBases[k]||typeof pack.editBases[k]!=="object"||Array.isArray(pack.editBases[k])) delete pack.editBases[k]; });
}

// Three layers, same shape as roles and facts: engine (nothing) -> catalog -> user edit.
// It lives with the top layer so that stock.js, which owns the bottom two, reads nothing here.
function whoOptions(){
  return Array.isArray(pack&&pack.who) ? pack.who : WHO_BASE;
}

// Two questions about the pack's own lists, asked from the sort, the rail and Manage.
function isFavourite(id){
  return !!(id && Array.isArray(pack.favourites) && pack.favourites.indexOf(id)>-1);
}
function isIntentFavourite(id){
  return !!(id && Array.isArray(pack.intentFavourites) && pack.intentFavourites.indexOf(id)>-1);
}

/* Bumped by the one hook every pack mutation already passes through, so a card's signature
   notices an edit, a star, a hide or a reorder without enumerating them. */
let ePackEpoch=0;
/* THE CARD EACH EDIT WAS WRITTEN AGAINST, kept beside it while the card is here to read, so an
   edition that retires the card with no catalog put down first can still make the edit an own card
   (carryAtBoot). One the catalog no longer holds keeps the copy it last had. */
function keepEditBases(){
  const was=pack.editBases||{}, keep={}, ids=Object.keys(pack.overrides||{});
  const byId=ids.length ? new Map(BASE_M.map(m=>[m.id,m])) : null;
  ids.forEach(id=>{
    const m=byId.get(id);
    if(!m){ if(was[id]) keep[id]=was[id]; return; }
    const b={};
    Object.keys(m).forEach(k=>{ if(k.charAt(0)!=="_") b[k]=m[k]; });
    keep[id]=b;
  });
  pack.editBases=keep;
}
/* The edits have been read against `list`, a catalog's cards as they arrive: a start that reads them again finds nothing moved. */
function keepBasesFrom(list){
  const byId=new Map(list.map(m=>[catalogCardId(m),m]));
  Object.keys(pack.overrides||{}).forEach(id=>{
    const m=byId.get(id);
    if(!m) return;
    const b={};
    Object.keys(m).forEach(k=>{ if(k.charAt(0)!=="_") b[k]=m[k]; });
    pack.editBases[id]=b;
  });
  writePack();
}
function savePack(dirtyIds){
  const was=ePackEpoch;
  ePackEpoch++;
  keepEditBases();
  if(eStatsT){ clearTimeout(eStatsT); eStatsT=0; }
  const ok=writePack();
  /* Every pack mutation lands here, so this is the one hook that cannot be forgotten. Wiring
     the watermark to each individual edit path instead would mean the next new one silently
     leaves a "sample" mark over content somebody has already started rewriting. */
  hooks.syncSampleMark();
  if(Array.isArray(dirtyIds) && typeof hooks.keepPoolAcross==="function"){
    hooks.keepPoolAcross(was,dirtyIds);
  }
  return ok;
}
/* The layer as the desk now holds it, read again in place: counts not yet written go first, since loadPack reads them back from
   their own keys, and every card's pool signature moves. A layer taken away whole goes with the counts made over it, as counts not
   yet written go where the desk's own have been put there (`counted`), which they would otherwise write over. */
function takePack(counted){
  if(counted || lyGet("Pack")==null) dropStats(); else flushStats();
  loadPack(); ePackEpoch++;
}
/* A COUNT CHANGES NO CARD'S MARKUP, and ePackEpoch heads every card's pool signature, so a count
   saved through savePack rebuilt every shown card on the next render. Counts are written here,
   after the act that counted them; a savePack in between carries them. */
const STATS_SAVE_MS=1500;
let eStatsT=0, eStatsWired=false, statsFlush=null;
/* The shell hears a count when the debounced save lands. host.js registers the callback; this file does not import it. */
function setStatsFlush(fn){ statsFlush=typeof fn==="function"?fn:null; }
function saveStats(){
  if(eStatsT) return;
  eStatsT=setTimeout(flushStats, STATS_SAVE_MS);
  if(!eStatsWired && typeof addEventListener==="function"){
    eStatsWired=true;
    addEventListener("beforeunload", flushStats);
  }
}
function dropStats(){ clearTimeout(eStatsT); eStatsT=0; }
eDeskHolds(flushStats, dropStats);
function flushStats(){
  if(!eStatsT) return false;
  clearTimeout(eStatsT); eStatsT=0;
  const ok=writePack(true);
  if(statsFlush){ try{ statsFlush(); }catch(e){} }
  return ok;
}
/* THE COUNTS ARE KEPT BESIDE THE PACK, NOT IN IT: Stats holds the tallies and the newest day,
   Days every day before it. A count rewrites Stats alone, and Days only once a day has closed, so
   what a copy costs does not grow with the days a desk has kept. loadPack puts the three together. */
function writePack(countsOnly){
  const layer={}, stats={}, days=pack.days||{}, open={}, closed={};
  let newest="";
  Object.keys(days).forEach(d=>{ if(d>newest) newest=d; });
  Object.keys(days).forEach(d=>{ (d===newest ? open : closed)[d]=days[d]; });
  Object.keys(pack).forEach(k=>{ if(k!=="days") (STATS_FIELDS.indexOf(k)>-1 ? stats : layer)[k]=pack[k]; });
  stats.days=open;
  const older=statsOlderTouched(pack,newest);
  /* A refused write raises the lasting notice from the storage layer; see syncSaveNotice. */
  let ok=true;
  try{
    if(!countsOnly) ok=lySet("Pack",JSON.stringify(layer)) && ok;
    ok=lySet("Stats",JSON.stringify(stats)) && ok;
    if(!countsOnly || older || lyGet("Days")==null) ok=lySet("Days",JSON.stringify(closed)) && ok;
  }catch(e){ ok=false; }
  return ok;
}
/* THE PERSONAL LAYER BEFORE AN ACT, and the way back from that act alone. packUndoFor is called
   once the act is done: each field it changed is compared key by key or item by item (an item by
   its id where it has one), and the Undo puts back only those into the pack as it stands then. A
   reply's or a scenario's record goes back field by field, so a star, an edit or a hide given in
   between survives it. */
function packSnapshot(){ return JSON.stringify(pack); }
function packUndoFor(was){
  const a=JSON.parse(was), b=JSON.parse(JSON.stringify(pack)), steps=[];
  const same=(x,y)=>JSON.stringify(x)===JSON.stringify(y);
  const key=v=>(v && typeof v==="object") ? (v.id!=null ? "#"+v.id : null) : JSON.stringify(v);
  const isMap=v=>!!v && typeof v==="object" && !Array.isArray(v);
  /* What one entry becomes: in a record only a field still reading as the act left it goes back, so one written since stands;
     anything else goes back whole. A record left holding only its date is none. */
  const undone=(now,x,y)=>{
    if(![now,x,y].every(v=>v===undefined || isMap(v))) return x;
    const out=Object.assign({},now);
    Object.keys(Object.assign({},x,y)).forEach(k=>{
      if(same((x||{})[k],(y||{})[k]) || !same((now||{})[k],(y||{})[k])) return;
      if(x && k in x) out[k]=x[k]; else delete out[k];
    });
    return Object.keys(out).some(k=>k!=="changedAt") ? out : undefined;
  };
  Object.keys(Object.assign({},a,b)).forEach(f=>{
    const x=a[f], y=b[f];
    if(same(x,y)) return;
    if(Array.isArray(x) && Array.isArray(y) && x.concat(y).every(v=>key(v)!==null)){
      const inY=new Set(y.map(key)), inX=new Set(x.map(key));
      const lost=x.map((v,i)=>({v,i})).filter(o=>!inY.has(key(o.v)));
      const added=new Set(y.filter(v=>!inX.has(key(v))).map(key));
      const before=new Map(x.map(v=>[key(v),v]));
      const changed=new Map(y.filter(v=>before.has(key(v)) && !same(before.get(key(v)),v)).map(v=>[key(v),v]));
      steps.push(()=>{
        const l=(Array.isArray(pack[f]) ? pack[f] : []).filter(v=>!added.has(key(v)))
          .map(v=>changed.has(key(v)) ? undone(v, before.get(key(v)), changed.get(key(v))) || before.get(key(v)) : v);
        lost.forEach(o=>{ if(!l.some(w=>key(w)===key(o.v))) l.splice(Math.min(o.i,l.length),0,o.v); });
        pack[f]=l;
      });
    } else if(isMap(x) && isMap(y)){
      const ks=Object.keys(Object.assign({},x,y)).filter(k=>!same(x[k],y[k]));
      steps.push(()=>{
        if(!isMap(pack[f])) pack[f]={};
        ks.forEach(k=>{ const v=undone(pack[f][k], x[k], y[k]); if(v===undefined) delete pack[f][k]; else pack[f][k]=v; });
      });
    } else steps.push(()=>{ if(f in a) pack[f]=x; else delete pack[f]; });
  });
  return ()=>{ steps.forEach(s=>s()); savePack(); };
}
export {
  ePackEpoch,
  savePack,
  countsAt, keepBasesFrom, saveStats, flushStats, setStatsFlush,
  packSnapshot,
  packUndoFor,
  BASE_CATS, BASE_M, catalogCardId, rebuildBaseCards, retiredCards, pack, loadPack, resetPack, takePack,
  syncSaveNotice, showDeskNotices, eNotice, hangNotice, dropNotice, whoOptions, isFavourite, isIntentFavourite,
};
