/* THE DESK STARTED AGAIN IN PLACE, for a catalog loaded or put down and for local memory cleared or
   given back: every step of boot() that reads the catalog, the personal layer or a preference, in
   boot's order, over module state put back to what a fresh page holds. The listeners boot laid
   stay. Reached through hooks; tests/swap.mjs holds the result to a fresh start from the same
   storage, so a step added to boot() that reads any of the three belongs here too. */
import { hooks } from "./hooks.js";
import { closeNotePane } from "./note-pane.js";
import { loadPack, takePack } from "./pack.js";
import { putLang, lang, intentIdxs, setIntentIdxs } from "./app-state.js";
import { snapshotBaseIntents, setIntentOrderLoaded, intentOrder, setIntentOrder, intentIdAt, intentIdxFromId } from "./intent-id.js";
import { dropCatalogMemory } from "./catalog-scope.js";
import { lsGet, eLayer, eDeskHandOver, LAYER_KEYS, E_KEPT_KEY } from "./storage.js";
import { DESK_OWNER_KEY } from "./desk-owner.js";
import { uiLang, translateChrome, t } from "./ui-lang.js";
import { statusEvent } from "./status-text.js";
import { applyBootCatalog } from "./catalog-boot.js";
import { syncLangSeg, applyLangUI } from "./lang-seg.js";
import { carryAtBoot } from "./card-carry.js";
import { roleSel } from "./dom.js";
import { loadCatOrder } from "./cat-set.js";
import { renderFacts } from "./facts.js";
import { updateIntentPlaceholder } from "./search-box.js";
import { rebuildCards } from "./rebuild.js";
import { rebuildRailMQ, syncRailLayout, placeRailNow } from "./rail-panel.js";
import { syncPillsCollapse } from "./pills-box.js";
import { drawIntentRail } from "./rail-list.js";
import { initTabs, drawPills, tabs, saveTabSession, dropConversations, dropTyping, giveTypingDue } from "./tabs.js";
import { syncSampleMark } from "./catalog-file.js";
import { paintCatNow, paintCatPrivate, paintCatWaiting } from "./catalog-offer.js";
import { syncRoleWheel } from "./agent.js";
import { applyPrefs, repaintScreen } from "./settings.js";
import { focusFirstEntryOnOpen } from "./on-open.js";
import { screenOn, screens, frontScreenTab } from "./screen-tabs.js";
import { mtRefreshLive } from "./maintenance.js";
import { tourAfterRestart, maybeStartTour } from "./tour.js";
import { syncOrderKnown, paintJoin, teamJoinShown } from "./team-join.js";
import { render } from "./render.js";
import { E_CATALOG_STORE } from "./catalog.js";
import { mgRefreshAround } from "./manage.js";
import { forgetAnswers } from "./card-share.js";

function restartDesk(){
  const wasScreen=screenOn;
  const u=document.getElementById("eUndo");
  closeNotePane();
  dropCatalogMemory();
  putLang(lsGet("eLang") || uiLang());
  applyBootCatalog();
  /* The Undo of an act before this one has nothing left to undo, save one holding typing: it stays while its catalog is in
     use, and with another one in use its typing is set aside as it goes. */
  if(u && !(u.eRestart && u.eRestart())) u.remove();
  syncLangSeg();
  snapshotBaseIntents();
  loadPack();
  carryAtBoot();
  roleSel.value="";
  loadCatOrder();
  renderFacts();
  updateIntentPlaceholder();
  rebuildCards();
  applyLangUI(lang);
  rebuildRailMQ();
  syncRailLayout();
  syncPillsCollapse();
  drawIntentRail();
  initTabs();
  syncSampleMark();
  paintCatNow();
  paintCatPrivate();
  paintCatWaiting();
  syncRoleWheel();
  applyPrefs();
  translateChrome();
  placeRailNow();
  focusFirstEntryOnOpen();
  // The screen tab that was in front comes back in front over the new catalog: initTabs fronted a conversation.
  if(wasScreen && screens.includes(wasScreen)) frontScreenTab(wasScreen); /* plant:restart-keeps-screen */
  mtRefreshLive();
  tourAfterRestart();
  maybeStartTour();
  // The catalog a team let this desk in to has just landed: its lead's key, not yet shown, hangs from its name now.
  if(teamJoinShown()) paintJoin();
  // What is said at the catalog's name of the team it came from goes with that catalog.
  syncOrderKnown();
  // Typing that waited for this catalog, once the switch's own work is done.
  setTimeout(()=>{ giveTypingDue(); hooks.typingParked(); },0);
}

/* ANOTHER ACCOUNT TAKES THE DESK (signin.js deskChangedHands): the page starts again whole, so nothing the last person left open or
   typed, in an editor, a bubble or a conversation, is in front of this one or can be called back. The shell has set the last person's work
   aside by now, so nothing this page still holds of it is written to the desk. */
function startForAnother(){
  try{ dropTyping(); }catch(e){}
  forgetAnswers();
  try{ dropConversations(); }catch(e){} /* plant:another-drops-conversations */
  eDeskHandOver(DESK_OWNER_KEY); /* plant:handed-over-silent */
  location.reload();
}

/* WHAT ANOTHER COMPUTER PUT ON THIS DESK, through the store's sync, shown where the person is with nothing started again: the layer
   in view read again and drawn, the preferences applied, the screen in front drawn again unless a field on it holds the keyboard,
   then once it lets go. An editor open over an entry that changed keeps its typing and says so (dialog.js edSubjectCheck). */
function takeSyncedDesk(keys){
  /* The list of kept catalogs is this desk's own shell's doing, never another computer's: the Library repaints and nothing is said. */
  keys=keys.filter(k=>k!==E_KEPT_KEY);
  if(!keys.length){ drawScreenSynced(); return; }
  /* The catalog itself taken away behind the page (Start from my account): the desk starts again in place, without it. */
  if(keys.indexOf(E_CATALOG_STORE)>-1){ restartDesk(); return; } /* plant:synced-catalog-restart */
  const layer=eLayer(), mine=n=>keys.indexOf(layer+n)>-1;
  const packed=mine("Pack"), counted=mine("Stats") || mine("Days"), ordered=mine("CatOrder"), intents=mine("IntentOrder");
  const heldAgain=packed ? intentsHeldById() : null;
  if(packed || counted) takePack(counted);
  if(heldAgain) heldAgain();
  if(intents) setIntentOrderLoaded(false);
  if(packed || ordered) loadCatOrder();
  if(packed || ordered || intents){ rebuildCards(); drawPills(); drawIntentRail(); }
  if(keys.some(k=>!LAYER_KEYS.some(n=>k===layer+n))) applyPrefs(); else render();
  drawScreenSynced();
  statusEvent(t("Changes made on another computer have arrived."));
}
/* A custom intent is held by its position, which another computer's pack moves: the selection, the order and every tab's intents are
   read as ids before the pack is taken and found again after, an id gone dropped (favourites.js shiftIntentIdxAfterRemoval). */
function intentsHeldById(){
  const ids=a=>a.map(i=>intentIdAt(i)), back=a=>a.map(id=>intentIdxFromId(id)).filter(i=>i>=0);
  const sel=ids(intentIdxs), order=ids(intentOrder), perTab=tabs.map(tb=>tb && Array.isArray(tb.intentIdxs) ? ids(tb.intentIdxs) : null);
  return ()=>{
    setIntentIdxs(back(sel)); /* plant:synced-intents-by-id */
    setIntentOrder(back(order));
    tabs.forEach((tb,n)=>{ if(perTab[n]) tb.intentIdxs=back(perTab[n]); });
    saveTabSession();
  };
}
let screenSyncedOwed=false;
function drawScreenSynced(){
  const sh=document.getElementById("screenHost"), a=document.activeElement;
  if(!screenOn || !sh) return;
  const tag=a ? String(a.tagName||"").toLowerCase() : "";
  const typing=!!a && sh.contains(a) && (a.isContentEditable || tag==="textarea" || tag==="select"
    || (tag==="input" && !/^(checkbox|radio|range|button|submit|reset|color)$/i.test(a.type||"")));
  if(typing){
    if(!screenSyncedOwed){
      screenSyncedOwed=true;
      sh.addEventListener("focusout",()=>{ screenSyncedOwed=false; setTimeout(drawScreenSynced,0); },{once:true});
    }
    return;
  }
  if(screenOn==="settings") repaintScreen(); /* plant:synced-screen */
  else if(screenOn==="library") mgRefreshAround(()=>{});
}

export {
  restartDesk,
  startForAnother,
  takeSyncedDesk
};
