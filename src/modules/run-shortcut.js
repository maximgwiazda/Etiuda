import { setLang } from "./lang-seg.js";
import { stepTab, addTab, closeActiveTab, closeAllScreenTabs, escapeHoldYielded, drawPills, escapeLadderStep, activeHeard, reopenClosedTab, escapeHeld } from "./tabs.js";
import { closeLooseOverlays } from "./keydown.js";
import { openMaintenance } from "./maintenance.js";
import { toggleFactsPanel, factsPanelOpen, closeFactsPanel } from "./facts.js";
import { $, intentEl, pax } from "./dom.js";
import { toggleRail } from "./rail-panel.js";
import { togglePills } from "./pills-box.js";
import { edF6, edResting, edStepLang } from "./dialog.js";
import { clearIntents, pickIntent } from "./intent-pick.js";
import { captureRail, railRelKeys, railEchoRedraw, railDecorate } from "./rail-list.js";
import { render } from "./render.js";
import { toast } from "./ui-lang.js";
import { CONTENT_LANGS, nextContentLang } from "./content-model.js";
import { kbdNav, railStep, markEnd, markSurface } from "./mark.js";
import { navEntry } from "./entry-walk.js";
import { navPill, navPillEnd } from "./pill-walk.js";
import { copyEntrySel } from "./copy-entry.js";
import { copyNextReply, foldNextDock, nextDockOpen } from "./next-dock.js";
import { lanesKey, lanesOpen, lanesShortcut, toggleLanes } from "./lanes.js";
import { notePaneOpen, closeNotePane } from "./note-pane.js";
import { closeSettingsMenu, openSettingsMenu } from "./header-menus.js";
import { lang, setCats, semiKind, railMarkUsed, railSel, railMarkIdx, railOrder, setRailSel, setRailMarkIdx, setSemiKind, pickRun, intentIdxs, setRailMarkUsed, setPickRun, entrySel } from "./app-state.js";
import { hooks } from "./hooks.js";
// One dispatcher for every bound key: it reaches the whole app, so every surface it touches
// imports into this file rather than the other way about.

// ---- running a shortcut: the dispatcher reaches the whole app, so it stays here -------
function runShortcut(id){
  /* Whichever screen is in front: a resting editor stands above them all. */
  if(id==="edSwitch") return edF6();
  if(typeof document!=="undefined" && document.body && document.body.classList && document.body.classList.contains("screen-on")){
    if(id==="tabNext"){ stepTab(1); return true; }
    if(id==="tabPrev"){ stepTab(-1); return true; }
    if(id==="tabNew"){ addTab(); return true; }
    if(id==="tabClose"){ closeActiveTab(); return true; }
    if(id==="maintenance"){ closeLooseOverlays(); openMaintenance(); return true; }
    if(id==="openMenu"){
      const m=$("#settingsMenu");
      if(!m) return false;
      if(m.hidden){ closeLooseOverlays(); openSettingsMenu(true); } else closeSettingsMenu();
      return true;
    }
    if(id==="rename"){
      const a=typeof document!=="undefined" ? document.activeElement : null;
      const row=a && a.closest ? a.closest(".mg-cat-row, .mg-cat") : null;
      if(row){
        const inp=row.querySelector(".mg-cat-lab2[data-rename], .mg-cat-lab2");
        if(inp && inp.focus){
          inp.focus();
          try{ inp.select(); }catch(_){}
          return true;
        }
      }
      return false;
    }
    if(id==="selectSearch"){
      if(!intentEl) return false;
      closeLooseOverlays();
      try{ intentEl.focus({preventScroll:true}); }catch(_){ try{ intentEl.focus(); }catch(__){} }
      try{ intentEl.select(); }catch(_){}
      return true;
    }
    if(id==="focusPax"){
      if(!pax) return false;
      pax.focus();
      try{ pax.select(); }catch(_){}
      return true;
    }
    if(id==="focusRole"){
      const d=$("#roleDrum");
      if(d) d.focus();
      return true;
    }
    // The language is the conversation's: with a screen in front its control is inert, and so is its key.
    if (id === "langToggle") return true;
    if(id==="quickFacts"){
      toggleFactsPanel();
      return true;
    }
    if(id==="escape" || id==="escapeHeld"){
      if(id==="escapeHeld" && !escapeHoldYielded() && closeAllScreenTabs()) return true; /* plant:held-closes-screens */
      if(notePaneOpen && notePaneOpen()){ closeNotePane(); return true; }
      if(factsPanelOpen && factsPanelOpen()){ closeFactsPanel(); return true; }
      if($("#settingsMenu")&&!$("#settingsMenu").hidden){ closeSettingsMenu(); return true; }
      const a=typeof document!=="undefined"?document.activeElement:null;
      if(a && (a.tagName==="INPUT" || a.tagName==="TEXTAREA" || a.isContentEditable)){
        try{ a.blur(); }catch(_){}
        return true;
      }
      return true;
    }
    return false;
  }
  if(id==="lanes") return lanesKey();
  // While the lanes show, the keys that walk and copy cards walk and copy the replies there.
  if(lanesOpen()){ const r=lanesShortcut(id); if(r!==undefined) return r; }
  /* THE NEXT DECLARED LANGUAGE, WRAPPING, which is the honest generalisation of a toggle and is
     exactly today's flip at two: the pair was written here as a literal, so at one declared
     language this switched the desk into a language with no text in it. Spec 2026-09-04 - it
     does nothing at all when there is one - and the key still reports handled, or it would fall
     through to the browser. */
  if(id==="langToggle"){
    if(CONTENT_LANGS.length>1) setLang(nextContentLang(lang));
    return true;
  }
  if(id==="tabNext"){ stepTab(1); return true; }
  if(id==="tabPrev"){ stepTab(-1); return true; }
  if(id==="tabNew"){ addTab(); return true; }
  /* No SC_DEFS row: keydown.js matches this one itself, for the reason written there. It is
     dispatched here all the same, so every bound key still leaves the app through one door. */
  if(id==="tabClose"){ closeActiveTab(); return true; }
  if(id==="tabReopen"){ reopenClosedTab(); return true; }
  /* A held Escape climbs as a press does, but closes every conversation at the last rung without asking (tabs.js). */
  if(id==="escapeHeld"){ escapeHeld(true); try { return runShortcut("escape"); } finally { escapeHeld(false); } }
  if(id==="maintenance"){ closeLooseOverlays(); openMaintenance(); return true; }
  if(id==="quickFacts"){ toggleFactsPanel(); return true; }
  if(id==="openMenu"){
    const m=$("#settingsMenu");
    if(!m) return false;
    if(m.hidden){ closeLooseOverlays(); openSettingsMenu(true); } else closeSettingsMenu();
    return true;
  }
  if(id==="newCard"){ const b=$("#addCardFab"); if(!b||b.hidden) return false; closeLooseOverlays(); b.click(); return true; }
  if(id==="rename"){
    const a=typeof document!=="undefined" ? document.activeElement : null;
    const card=a && a.closest ? a.closest("#list .card[data-id], .card[data-id]") : null;
    if(card && card.dataset && card.dataset.id){
      closeLooseOverlays();
      hooks.openCardEditor(card.dataset.id, null, false);
      return true;
    }
    const item=a && a.closest ? a.closest("#intentRail .rail-item[data-si], .rail-item[data-si]") : null;
    if(item && item.dataset && item.dataset.si!=null){
      closeLooseOverlays();
      hooks.openIntentEditor(+item.dataset.si);
      return true;
    }
    const pill=a && a.closest ? a.closest("#pills .pill[data-k], .pill[data-k]") : null;
    if(pill && pill.dataset && pill.dataset.k){
      closeLooseOverlays();
      hooks.openCategoryEditor(pill.dataset.k, true);
      return true;
    }
    if(markSurface()==="intent"){
      const idx = railSel>=0 && railSel<railOrder.length ? railOrder[railSel] : railMarkIdx;
      if(idx>=0){
        closeLooseOverlays();
        hooks.openIntentEditor(idx);
        return true;
      }
    }
    if(markSurface()==="card" || entrySel){
      if(entrySel && entrySel.id){
        closeLooseOverlays();
        hooks.openCardEditor(entrySel.id, null, false);
        return true;
      }
    }
    return false;
  }
  if(id==="selectSearch"){
    if(!intentEl) return false;
    closeLooseOverlays();
    try{ intentEl.focus({preventScroll:true}); }catch(_){ try{ intentEl.focus(); }catch(__){} }
    try{ intentEl.select(); }catch(_){}
    return true;
  }
  if(id==="focusPax"){ pax.focus(); pax.select(); return true; }
  if(id==="focusRole"){ const d=$("#roleDrum"); if(d) d.focus(); return true; }
  if(id==="toggleRail"){ toggleRail(); return true; }
  if(id==="togglePills"){ togglePills(); return true; }
  /* Unhandled when no editor is open, or when the arrow is at its end, so the key falls
     through instead of being silently swallowed. */
  if(id==="edPrevEntry"||id==="edNextEntry"){
    if(edResting()) return false;
    const b=$(id==="edPrevEntry"?"#edPrev":"#edNext");
    if(!b||b.disabled) return false;
    b.click();
    return true;
  }
  if(id==="edPrevLang") return edStepLang(-1);
  if(id==="edNextLang") return edStepLang(1);
  if(id==="clearIntent"){
    clearIntents();
    return true;
  }
  if(id==="allCats"){
    const railBefore=captureRail(), relBefore=railRelKeys();
    setCats([]); drawPills(); render();
    railEchoRedraw(railBefore, relBefore);
    toast("All categories");
    activeHeard("cats");
    return true;
  }
  if(id==="navUp"||id==="navDown"){
    kbdNav(true);
    if(semiKind==="intent" && !railMarkUsed && (railSel>=0 || railMarkIdx>=0)){
      const n=railOrder.length;
      if(n){
        const step=id==="navDown"?1:-1;
        const from=railSel>=0?railSel:railOrder.indexOf(railMarkIdx);
        const to=railStep(from<0 ? (step>0?-1:n) : from, step);
        if(to>=0){
          setRailSel(to);
          setRailMarkIdx(railOrder[railSel]);
          railDecorate(true);
          return true;
        }
      }
    }
    setSemiKind("card");
    navEntry(id==="navDown"?1:-1);
    return true;
  }
  if(id==="navPillLeft"||id==="navPillRight"){
    navPill(id==="navPillRight"?1:-1);
    return true;
  }
  if(id==="markTop"||id==="markBottom"){
    kbdNav(true);
    return markEnd(id==="markBottom"?1:-1);
  }
  if(id==="navPillFirst"||id==="navPillLast"){
    return navPillEnd(id==="navPillLast"?1:-1);
  }
  // Declined when the action button offers no reply at that place, so the key falls through.
  if(/^nextCopy[1-4]$/.test(id)) return copyNextReply(+id.slice(8)-1);
  /* Ctrl+C's: the marked reply, and nothing else. It never picks an intent or marks a first reply, as Enter may. */
  if(id==="copyMarked"){
    if(!entrySel) return false;
    kbdNav(true);
    return copyEntrySel(false);
  }
  if(id==="copy"||id==="copyOther"){
    kbdNav(true);
    // The mark's surface decides what Enter means: an intent mark is picked, a card copied.
    if(id==="copy" && semiKind==="intent" && railMarkIdx>=0 && !railMarkUsed){
      const idx = railSel>=0 && railSel<railOrder.length ? railOrder[railSel] : railMarkIdx;
      // Enter's alter ego: inside a run it ADDS and closes, exactly as the key does.
      const run = pickRun && intentIdxs.length>0;
      pickIntent(idx, run);
      if(run){ setRailMarkUsed(true); setSemiKind(null); setPickRun(false); }
      return true;
    }
    if(!entrySel){
      // Nothing focused yet - focus first block then copy (Enter after open)
      if(!navEntry(1)) return false;
    }
    return copyEntrySel(id==="copyOther");
  }
  if(id==="escape"){
    if(notePaneOpen()){ closeNotePane(); return true; }
    if(factsPanelOpen()){ closeFactsPanel(); return true; }
    if($("#settingsMenu")&&!$("#settingsMenu").hidden){ closeSettingsMenu(); return true; }
    // The lanes and then an unfolded dock are shed before the search is.
    if(lanesOpen()){ toggleLanes(false); return true; }
    if(nextDockOpen()){ foldNextDock(); return true; }
    escapeLadderStep();
    return true;
  }
  return false;
}
export {
  runShortcut,
};
