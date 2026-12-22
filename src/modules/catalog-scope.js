import { intentFieldKey, CONTENT_LANGS } from "./content-model.js";
import { resetAppState } from "./app-state.js";
import { resetIntentIds, intentIdAt } from "./intent-id.js";
import { keepBasesFrom, pack, resetPack, savePack } from "./pack.js";
import { dropCardPool } from "./card-pool.js";
import { forgetRowNaturals } from "./shed.js";
import { eForgetRecency } from "./recency.js";
import { forgetLookEdits } from "./desk-look.js";
import { rearmTrustRecheck } from "./catalog-trust.js";
import { forgetEditionMarks } from "./edition-marks.js";
import { forgetFlagOffered } from "./card-flag-desk.js";
import { settleFlags } from "./card-flag.js";
import { catalogDocOf } from "./catalog.js";
import { carryCardLayer } from "./card-carry.js";
import { cardOrderTouched } from "./card-order.js";
import { layerNsOf, ssGet, ssSet, ssDel } from "./storage.js";
import { TAB_KEY, tabSaveTimer, saveTabSession, tabs } from "./tabs.js";

/* WHAT BELONGS TO A CATALOG, AND WHAT BECOMES OF IT WHEN THE CATALOG IN USE CHANGES. Whatever is kept by a catalog's card, scenario,
   category or position is named here, or names its own catalog where it is kept: an entry that does neither stays behind over the next.
   Three places, one for each kind: what is stored, what the page remembers, and the tables the catalog itself fills, the last in
   catalog-tables.js, since catalog.js drops them and an import of this module from there closes an import ring.
   Two things hold their own catalog's layer, because a person made them and they are there when that catalog is loaded again: the Quick
   facts draft (facts.js) and the closed conversations (tabs.js). */

/* STORED, at a load, once the catalog is in (activateCatalog). `same` is another edition of the catalog in use. The layer in view is
   still the one before, so a key of the arriving catalog is named by its own layer. The empty desk's layer is left as it stands: the
   replies made with no catalog are there again when the catalog is ejected. */
function carryCatalogState(c,same){
  /* Ended flags leave the layer before the restart asks for the file, so the next write omits them. */
  try{ settleFlags(c, catalogDocOf(c), layerNsOf(c)); }catch(e){} /* plant:scope-flags-layer */
  if(same) carryEdition(c);
  clearTimeout(tabSaveTimer);
  if(!same) ssDel(TAB_KEY);
}
/* The personal layer over a new edition of its own catalog, and the open conversations with it, each scenario found again by its id. */
function carryEdition(c){
  if(tabSaveTimer || (tabs && tabs.length)){
    clearTimeout(tabSaveTimer);
    saveTabSession();
  }
  const alive=carryCardLayer(c);
  pack.baseCards=null;
  pack.hidden=(pack.hidden||[]).filter(id=>alive.has(id));
  pack.favourites=(pack.favourites||[]).filter(id=>alive.has(id));
  pack.cardOrder=(pack.cardOrder||[]).filter(id=>alive.has(id));
  cardOrderTouched();
  savePack();
  keepBasesFrom((c && c.cards)||[]);
  const mapIntent=oldIdx=>{
    const id=intentIdAt(oldIdx);
    if(!id) return -1;
    if(id.startsWith("t:")){
      const tag=id.slice(2);
      return (c && Array.isArray(c.intentIds)) ? c.intentIds.indexOf(tag) : -1;
    }
    const custom=pack.intentCustom||[];
    const ix=custom.findIndex(x=>x && (x.id===id || ("ui:"+oldIdx)===id));
    if(ix>=0){
      const baseN=(c && Array.isArray(c.intentIds)) ? c.intentIds.length
        : ((c && c.intents && c.intents[intentFieldKey("clause", CONTENT_LANGS[0])]) || []).length;
      return baseN+ix;
    }
    return -1;
  };
  let tabSession=null;
  try{ tabSession=JSON.parse(ssGet(TAB_KEY)||"null"); }catch(e){}
  if(tabSession && Array.isArray(tabSession.tabs)){
    tabSession.tabs.forEach(tb=>{
      if(Array.isArray(tb.path)) tb.path=tb.path.filter(id=>alive.has(id));
      if(Array.isArray(tb.log)) tb.log=tb.log.filter(e=>e && alive.has(e.id));
      if(tb.entrySel && !alive.has(tb.entrySel.id)) tb.entrySel=null;
      if(Array.isArray(tb.intentIdxs)) tb.intentIdxs=tb.intentIdxs.map(mapIntent).filter(i=>i>=0);
    });
    ssSet(TAB_KEY, JSON.stringify(tabSession));
  }
}
/* REMEMBERED BY THE PAGE, at every start in place (restartDesk): a load, an edition, an Eject, a Clear and their Undos. */
function dropCatalogMemory(){
  resetPack();
  resetAppState();
  resetIntentIds();
  dropCardPool();
  forgetRowNaturals();
  eForgetRecency();
  forgetEditionMarks();
  forgetFlagOffered();
  forgetLookEdits();
  rearmTrustRecheck();
}

export {
  carryCatalogState,
  dropCatalogMemory
};
