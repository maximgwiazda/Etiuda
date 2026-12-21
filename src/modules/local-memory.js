import { E_CATALOG_KEY, E_CATALOG_STORE, catalogStoreRefusal, storedCatalog } from "./catalog.js";
import { heldOff, keepOutgoing, tellTaken } from "./catalog-file.js";
import { eCatalogEject, eHasBranch } from "./host.js";
import { esc } from "./esc.js";
import { dismissNode } from "./motion.js";
import { hangBubble } from "./bubble.js";
import { originOf } from "./dom.js";
import { flushStats } from "./pack.js";
import { E_NS, LAYER_KEYS, eDeskFileShown, eLayer, eLayers, lsDel, lsGet, lsSet, nsKey, ssDel, ssGet, ssSet } from "./storage.js";
import { intentIdAt } from "./intent-id.js";
import { TAB_KEY, saveTabSession, tabSaveTimer } from "./tabs.js";
import { offerUndo, t, toastRefusal } from "./ui-lang.js";
import { hooks } from "./hooks.js";
import { syncClearKind } from "./signin.js";
import { edCatalogTaken } from "./dialog.js";

/* Clearing opens from the Library, the eject from Maintenance. FORGETTING WHAT YOU MADE AND
   PUTTING THE CATALOG DOWN ARE TWO ACTS: one button doing both charged the common one the
   price of the rare one. */
/* Asked for, not held: read at the top level this would take the two catalog keys while
   catalog.js is still being evaluated, which bundled reads undefined in silence. */
function catalogKeep(){ return [E_CATALOG_STORE,E_CATALOG_KEY,nsKey("Sample"),nsKey("DeskMark"),nsKey("CatalogTrust"),nsKey("CatalogSigner"),nsKey("CatalogSignerPub"),nsKey("CatalogLed"),nsKey("CatalogFrom")]; }
/* CLEAR TAKES EVERY LOCAL CHANGE TO WHAT THE CATALOG SHOWS, in every personal layer this desk has written,
   and the catalog reads as delivered. A layer is all it touches: the catalog, its file and folder, the name,
   the settings, the team and the licence live outside one. Of a layer it keeps what is not a change to the
   content: the counts, and the keys that name the desk's own file in the share. A field or key moves to the
   kept side by being added here. */
const CLEAR_KEEP_LAYER=["Stats","Days","Exported","LooseId","Shared","SharedOwn","SharedFile","EditionMarks","LeadNotes"];
const CLEAR_KEEP_PACK=["v","baseCards","useCounts","useAt","intentCounts","searchMisses","langs","days","dayIds","daysSince"];
function packKept(raw,keep){
  let p=null;
  try{ p=JSON.parse(raw); }catch(e){ p=null; }
  if(!p || typeof p!=="object" || Array.isArray(p)) return null;
  const o={};
  keep.forEach(k=>{ if(k in p) o[k]=p[k]; });
  return JSON.stringify(o);
}
/* WHETHER A CLEAR WOULD TAKE ANYTHING, read from the same keys it takes: a value that is empty, or a pack holding only what a clear
   keeps, is no change. Stars and hidden entries are changes, though an export would not carry them. The two order lists are written
   whole at every start, so they say nothing of a change. */
function localChangesHeld(){
  const filled=v=>v!=null && v!=="" && !(Array.isArray(v) && !v.length) && !(typeof v==="object" && !Array.isArray(v) && !Object.keys(v).length);
  const holds=(raw,keep)=>{
    if(raw==null) return false;
    let v=null;
    try{ v=JSON.parse(raw); }catch(e){ return true; }
    if(keep && v && typeof v==="object" && !Array.isArray(v)) return Object.keys(v).some(k=>keep.indexOf(k)<0 && filled(v[k]));
    return filled(v);
  };
  return [E_NS].concat(eLayers()).some(ns=>LAYER_KEYS.some(n=>CLEAR_KEEP_LAYER.indexOf(n)<0 && n!=="CatOrder" && n!=="IntentOrder" && holds(lsGet(ns+n), n==="Pack" ? CLEAR_KEEP_PACK : null)));
}
/* WHAT AN ACT PUTS DOWN IS KEPT UNTIL ITS UNDO GOES: every key it touches as it stood, and the
   tabs. In memory, since the desk starts again in place and nothing has to cross a reload. What
   the layer in view still owes its keys is written first, so the copy is the whole of it. */
function keepKeys(keys){
  try{ hooks.flushPillState(); }catch(e){}
  flushStats();
  clearTimeout(tabSaveTimer);
  try{ saveTabSession(); }catch(e){}
  const was={keys:{}, tabs:ssGet(TAB_KEY)};
  keys.forEach(k=>{ was.keys[k]=lsGet(k); });
  return was;
}
function putBack(was){
  Object.keys(was.keys).forEach(k=>{ const v=was.keys[k]; if(v==null) lsDel(k); else lsSet(k,v); });
  if(was.tabs!=null) ssSet(TAB_KEY,was.tabs); else ssDel(TAB_KEY);
  edCatalogTaken(false);
  hooks.restartDesk();
}
/* THE CLEARED LAYER STAYS ON THIS PAGE until it is brought back or the page closes. The toast's
   Undo is the short way; this hold is what the Library row keeps, and a later act does not drop
   it. Nothing here is written, so a restart forgets it. It names the layer it was cleared over, and
   each held conversation's scenarios by id, read while those positions still meant them. */
let clearedHold=null;
function heldIntentIds(tabsText){
  const out={};
  try{
    const s=JSON.parse(tabsText);
    (s && Array.isArray(s.tabs) ? s.tabs : []).forEach(tb=>{ if(tb && tb.id && Array.isArray(tb.intentIdxs)) out[tb.id]=tb.intentIdxs.map(intentIdAt); });
  }catch(e){}
  return out;
}
/* Conversations held at a clear and brought back while another catalog was in use, by the layer they were held over: offered again,
   and given back, only once that catalog is in use. */
const tabsAside=new Map();
function clearedHeld(){ return !!clearedHold || tabsAside.has(eLayer()); }
/* THE CLEAR ITSELF, at once once asked, and its Undo puts every key back. */
function clearLocalMemory(){
  const from=originOf(document.getElementById("mgWipe"), ()=>document.getElementById("mgBring"));
  let keep={layer:[], pack:[]};
  keep={layer:CLEAR_KEEP_LAYER, pack:CLEAR_KEEP_PACK}; /* plant:clear-keep-list */
  const spaces=[E_NS].concat(eLayers());
  const keys=[];
  spaces.forEach(ns=>LAYER_KEYS.forEach(n=>{ if(keep.layer.indexOf(n)<0 && lsGet(ns+n)!=null) keys.push(ns+n); }));
  const was=keepKeys(keys);
  const hold=Object.assign({at:eLayer(), intentIds:heldIntentIds(was.tabs)}, was);
  keys.forEach(k=>{ const half=/Pack$/.test(k) ? packKept(was.keys[k],keep.pack) : null; if(half!=null) lsSet(k,half); else lsDel(k); });
  if(!clearedHold) clearedHold=hold;
  edCatalogTaken(false);
  hooks.restartDesk();
  offerUndo(syncClearKind() ? "Content changes cleared" : "Local changes cleared", ()=>{ if(clearedHold===hold) clearedHold=null; putBack(was); }, null, from);
}
/* BRING BACK PUTS THE HELD LAYER INTO WHAT STANDS NOW, BY ID: a card, entry or member made since the clear stays beside what comes
   back, and where both hold the same id the one made since stands. A list keeps the held order, then what is new. A field a later save wrote as none does not stand over the held text. */
function mergeById(held,now){
  if(now==null) return held; /* plant:bring-back-null */
  const plain=v=>!!v && typeof v==="object" && !Array.isArray(v);
  if(Array.isArray(held) && Array.isArray(now)){
    const idOf=x=>plain(x) && typeof x.id==="string" ? "o:"+x.id : typeof x==="string" ? "s:"+x : "j:"+JSON.stringify(x);
    const byId=new Map(now.map(x=>[idOf(x),x]));
    const out=held.map(x=>byId.has(idOf(x)) ? byId.get(idOf(x)) : x), ids=new Set(held.map(idOf));
    now.forEach(x=>{ if(!ids.has(idOf(x))) out.push(x); });
    return out;
  }
  if(plain(held) && plain(now)) return Object.assign({},held,now);
  return now;
}
function heldInto(key,held,now){
  if(held==null || now==null) return held==null ? now : held;
  let h, n;
  try{ h=JSON.parse(held); n=JSON.parse(now); }catch(e){ return held; }
  if(!/Pack$/.test(key) || !h || typeof h!=="object" || Array.isArray(h) || !n || typeof n!=="object" || Array.isArray(n)) return JSON.stringify(mergeById(h,n));
  const out=Object.assign({},h);
  Object.keys(n).forEach(f=>{ out[f]=f in h ? mergeById(h[f],n[f]) : n[f]; });
  return JSON.stringify(out);
}
/* The tabs open now stay as they are, the one in front included; a tab saved at the clear and not open now is added after them.
   Only over the catalog the clear was made over: another's tabs are its own, and its scenarios at the same positions are others. */
function tabsInto(held,now){
  if(held==null || now==null) return held==null ? now : held;
  let h, n;
  try{ h=JSON.parse(held); n=JSON.parse(now); }catch(e){ return now; }
  if(!h || !Array.isArray(h.tabs) || !n || !Array.isArray(n.tabs)) return now;
  const open=new Set(n.tabs.map(x=>x && x.id)), back=h.tabs.filter(x=>x && !open.has(x.id)), order=Array.isArray(n.order) ? n.order.slice() : n.tabs.map(x=>x.id);
  back.forEach(x=>{ if(order.indexOf(x.id)<0) order.push(x.id); });
  return JSON.stringify(Object.assign({},n,{tabs:n.tabs.concat(back), order:order}));
}
/* Each held tab carries its scenarios by id, which the restore reads in place of the positions (tabs.js loadTabSession). */
function heldWithIds(held,ids){
  if(held==null || !ids) return held;
  try{
    const h=JSON.parse(held);
    if(!h || !Array.isArray(h.tabs)) return held;
    h.tabs.forEach(x=>{ if(x && Array.isArray(ids[x.id])) x.intentIds=ids[x.id]; });
    return JSON.stringify(h);
  }catch(e){ return held; }
}
function bringBackCleared(){
  const was=clearedHold, here=eLayer(), aside=tabsAside.get(here);
  if(!was && !aside) return false;
  clearedHold=null;
  tabsAside.delete(here);
  try{ hooks.flushPillState(); }catch(e){}
  flushStats();
  clearTimeout(tabSaveTimer);
  try{ saveTabSession(); }catch(e){}
  if(was && was.at!==here && was.tabs!=null && !tabsAside.has(was.at)) tabsAside.set(was.at,{tabs:was.tabs, intentIds:was.intentIds});
  let tabs=ssGet(TAB_KEY);
  if(aside) tabs=tabsInto(heldWithIds(aside.tabs,aside.intentIds),tabs);
  const held=was && was.at===here ? heldWithIds(was.tabs,was.intentIds) : null;
  const into={keys:{}, tabs:tabsInto(held,tabs)}; /* plant:bring-back-tabs */
  if(was) Object.keys(was.keys).forEach(k=>{ into.keys[k]=heldInto(k,was.keys[k],lsGet(k)); }); /* plant:bring-back-into */
  putBack(into);
  return true;
}
/* THE QUESTION BEFORE THE CLEAR: Cancel holds the focus, so Enter and Escape both keep the changes. */
function askClearLocal(){
  const was=document.getElementById("eClearAsk");
  if(was) was.remove();
  const el=document.createElement("div");
  el.className="bub bub-ask e-undo e-clear-ask";
  el.id="eClearAsk";
  el.setAttribute("role","alertdialog");
  el.setAttribute("data-side","none");
  el.setAttribute("aria-labelledby","eClearAskT");
  const kind=syncClearKind();
  el.innerHTML='<h3 id="eClearAskT">'+esc(t(kind ? "Clear content changes?" : "Clear local changes?"))+'</h3>'
    +'<p>'+esc(t(kind==="on" ? "Every change made to the content is removed from all your computers that sync: your edits to replies, your own replies and scenarios, changes to categories, roles and variables, and stars, hidden replies and the order of replies. A computer now offline clears them when it next connects. Flags you raised are cleared on this computer only. The catalog returns to its delivered state."
    : kind==="off" ? "Every change made to the content is removed here now, and from your other computers when sync is turned on again: your edits to replies, your own replies and scenarios, changes to categories, roles and variables, and stars, hidden replies and the order of replies. Flags you raised are cleared on this computer only. The catalog returns to its delivered state."
    : "Every change made to the content on this computer is removed: your edits to replies, your own replies and scenarios, changes to categories, roles and variables, and stars, hidden replies and the order of replies. The catalog returns to its delivered state."))+'</p>'
    +(eHasBranch() ? '<p>'+esc(t("In a team, the changes this desk shared with the team leader are removed too, including any not yet reviewed."))+'</p>' : '')
    +'<p>'+esc(t(kind==="on" ? "The catalog file, team, licence, folder setting and agent's name stay on every computer. Undo brings the changes back everywhere until Etiuda Desk closes here; after that, they cannot be restored."
    : kind==="off" ? "The catalog file, team, licence, folder setting and agent's name stay on every computer. Undo brings the changes back until Etiuda Desk closes here; after that, they cannot be restored."
    : "The catalog file, team, licence, folder setting and agent's name are kept. Undo restores the changes until Etiuda Desk closes. After a restart, they cannot be restored."))+'</p>'
    +'<div class="tour-actions"><button type="button" class="btn" id="eClearGo">'+esc(t("Confirm"))+'</button>'
    +'<button type="button" class="btn primary" id="eClearStay">'+esc(t("Cancel"))+'</button></div>';
  document.body.appendChild(el);
  hangBubble(el, ()=>document.getElementById("mgWipe"), {leave:()=>dismissNode(el)});
  el.querySelector("#eClearGo").onclick=()=>{ dismissNode(el); clearLocalMemory(); };
  el.querySelector("#eClearStay").onclick=()=>dismissNode(el);
  el.addEventListener("keydown",e=>{
    if(e.key!=="Escape") return;
    e.preventDefault(); e.stopPropagation(); dismissNode(el);
  });
  try{ el.querySelector("#eClearStay").focus({preventScroll:true}); }catch(_){}
}
/* EJECT HAPPENS AT ONCE, and its Undo loads the same catalog straight back. The personal layer
   stays where it is, with the catalog it orbits, and the empty desk shows its own. */
function ejectKeys(){ return catalogKeep().concat([nsKey("CatalogNo"),nsKey("CatalogFile"),nsKey("CatalogFileAt")]); }
/* Wired as a click handler: the event names the Eject pressed. */
function ejectCatalog(e){
  const at=e && e.currentTarget && e.currentTarget.nodeType===1 ? e.currentTarget : null;
  const from=originOf(at, ()=>document.getElementById("catNow"));
  /* The catalog of a team this desk was taken off may be the only copy, and its Undo does not last: on the list first, or not ejected. */
  if(typeof heldOff==="function" && heldOff() && !keepOutgoing(true)){ toastRefusal(catalogStoreRefusal(eDeskFileShown())); return; }
  const was=putCatalogDown();
  offerUndo("Catalog ejected", ()=>undoEject(was), null, from);
}
/* The eject itself, with no Undo: Delete's, once the file is in the Recycle Bin. Answers what Undo would put back. */
function putCatalogDown(){
  const keys=ejectKeys();
  const was=keepKeys(keys);
  keys.forEach(k=>lsDel(k));
  ssDel(TAB_KEY);
  /* Told before the restart, so the shell drops its copy first. A browser, and a run of this
     function outside the module, has no binding and ejects as before. */
  if(typeof eCatalogEject==="function") eCatalogEject();
  edCatalogTaken(false);
  hooks.restartDesk();
  return was;
}
function undoEject(was){
  const put=was.keys[E_CATALOG_STORE];
  if(put!=null && (!lsSet(E_CATALOG_STORE,put,true) || lsGet(E_CATALOG_STORE)!==put)){
    toastRefusal(catalogStoreRefusal(eDeskFileShown()));
    return false;
  }
  putBack(was);
  /* Told after the keys are back, so the shell names this catalog again. A browser, and a run of
     this function outside the module, has no binding and undoes as before. */
  if(typeof tellTaken==="function" && typeof storedCatalog==="function") tellTaken(storedCatalog());
  return true;
}

export {
  askClearLocal,
  bringBackCleared,
  clearLocalMemory,
  clearedHeld,
  localChangesHeld,
  ejectCatalog,
  putCatalogDown
};
