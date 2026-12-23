/* The document's own keydown, in two listeners: the capture pass that belongs to the
   shortcuts screen while a chord is being rebound, and the pass every other key goes
   through. */
import { dismissModal, edF6, edKeys, edOpenNow, modalFront, modalTabTarget, openCover, tabTargetIn } from "./dialog.js";
import { ctxEditorAct } from "./context-menu.js";
import { closeFactsPanel, factsPanelOpen } from "./facts.js";
import { openMaintenance } from "./maintenance.js";
import { openSettings, shortcutSaved } from "./settings.js";
import { SC_DEFS, chordFromEvent, chordsEqual, cloneChord, eventMatchesAction,
  fieldKeyRefusal, formatChord, isRefusedChord, saveShortcuts, scChord, scGive, scTake } from "./shortcuts.js";
import { scCaptureId, scRepaint, scStopCapture, scListShown } from "./shortcuts-list.js";
import { activateTourFocus, endTour, moveTourFocus, tourActive, tourHasFocus } from "./tour.js";
import { dismissStandingUndo, hideToast, noteUndoTyping, offerUndo, t, takeStandingUndo, toast, toastRefusal } from "./ui-lang.js";
import { pageKeyScroll } from "./page-scroll.js";
import { lanesKeyFree, lanesPageScroller } from "./lanes.js";
import { $, focusRingOn, intentEl } from "./dom.js";
import { closeNotePane } from "./note-pane.js";
import { eHost } from "./host.js";
import { closeMoreMenu, closeSettingsMenu } from "./header-menus.js";
import { closeTabList, escapeHoldBegins } from "./tabs.js";
import { doorAsk, firstSigninOpenNow } from "./signin.js";
import { hooks } from "./hooks.js";

/* Reaching for the search box dismisses the loose overlays: quick facts and the settings
   menu hang off the header directly over the box and the first cards, and neither is a mode
   you leave deliberately - a keystroke aimed somewhere else says you are done with them.
   DIALOGS ARE NOT INCLUDED, deliberately: they are modal, they hold unsaved work, and the
   global keydown returns before ever reaching here while one is open. */
function closeLooseOverlays(){
  if($("#settingsMenu") && !$("#settingsMenu").hidden){
    closeSettingsMenu();
  }
  // The chevron's menu hangs off the same row and is the same kind of loose overlay.
  if($("#moreMenu") && !$("#moreMenu").hidden){
    closeMoreMenu();
  }
  if($("#tabsListMenu") && !$("#tabsListMenu").hidden){
    closeTabList(false);
  }
  if(factsPanelOpen()){
    closeFactsPanel();
  }
  closeNotePane();
}
function typingInField(){
  const a=document.activeElement;
  if(!a) return false;
  if(a.isContentEditable) return true;
  const tag=(a.tagName||"").toLowerCase();
  return tag==="input"||tag==="textarea"||tag==="select";
}

/* A saved recording: a key taken from another command names that command, with the way back to both. An offer still standing
   from an earlier recording is withdrawn, since the rows it remembers have changed. */
let scOffer=null;
function sayShortcutSaved(id,chord,taken,said){
  if(scOffer && document.getElementById("eUndo")===scOffer) dismissStandingUndo();
  scOffer=null;
  if(!taken){ toast(said); return; }
  const left=scChord(taken.from), command=()=>t(SC_DEFS.find(d=>d.id===taken.from).label);
  const words=(left.code||left.key) ? "Saved {KEYS}. {COMMAND} is back to {KEY}." : "Saved {KEYS}. {COMMAND} has no shortcut now.";
  hideToast();
  offerUndo(()=>t(words).split("{KEYS}").join(formatChord(chord)).split("{KEY}").join(formatChord(left)).split("{COMMAND}").join(command()), ()=>{
    scGive(taken.was);
    const held=saveShortcuts();
    if(scRepaint) scRepaint();
    shortcutSaved(id,held);
  });
  scOffer=document.getElementById("eUndo");
}

// Capture rebinds while the shortcuts list is on screen (capture phase)
function wireCaptureKeydown(){
  addEventListener("keydown",e=>{
    /* A capture whose list has left the screen ends here, or every key after it would be swallowed. */
    if(scCaptureId && !modalFront() && !scListShown()) scStopCapture();
    if(!scCaptureId){
      let capLock=false;
      if(firstSigninOpenNow() && !openCover()) capLock=true; /* plant:door-capture-lock */
      if(capLock){
        const fs=$("#firstSignin"), act=document.activeElement;
        const targetOutside=!!(e.target && e.target!==window && e.target!==document && e.target!==document.body && e.target!==document.documentElement
          && (!fs || typeof fs.contains!=="function" || !fs.contains(e.target)));
        const inDoor=!targetOutside && !!(fs && act && typeof fs.contains==="function" && fs.contains(act));
        const doorTab=e.key==="Tab" && !e.ctrlKey && !e.altKey && !e.metaKey;
        const doorPress=inDoor && !e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey && (e.key==="Enter" || e.key===" ");
        const doorEsc=e.key==="Escape" || eventMatchesAction(e,"escape");
        const doorCopy=inDoor && (e.ctrlKey||e.metaKey) && !e.altKey && !e.shiftKey && (act.tagName||"").toLowerCase()==="input" && (e.key==="c"||e.key==="C"||e.key==="a"||e.key==="A");
        const doorQuit=e.altKey && e.key==="F4";
        let asked=false;
        if(targetOutside && doorAsk(e.target)) asked=true; /* plant:door-ask-typed */
        if(!doorTab && !doorPress && !doorEsc && !doorCopy && !doorQuit && (e.key==="Control" || e.key==="Meta" || (targetOutside && !asked))){
          e.preventDefault();
          if(typeof e.stopImmediatePropagation==="function") e.stopImmediatePropagation();
          else e.stopPropagation();
        }
      }
      return;
    }
    if(e.key==="Escape"){
      e.preventDefault(); e.stopPropagation();
      scStopCapture();
      if(scRepaint) scRepaint();
      return;
    }
    const id=scCaptureId;
    const chord=chordFromEvent(e);
    if(!chord) return;
    e.preventDefault(); e.stopPropagation();
    /* A key a field needs for typing is not taken. The row, its owner and the store stay,
       and the line says so where the recording happens. */
    if(isRefusedChord(chord)){
      scStopCapture();
      if(scRepaint) scRepaint();
      toastRefusal(fieldKeyRefusal(chord));
      return;
    }
    /* Unmodified Backspace and Delete are refused above. A modified one still clears the row. */
    if(e.key==="Backspace"||e.key==="Delete"){
      e.preventDefault(); e.stopPropagation();
      const d=SC_DEFS.find(x=>x.id===id);
      const taken=scTake(id,cloneChord(d.def));
      scStopCapture();
      const back=saveShortcuts(); if(scRepaint) scRepaint();
      if(shortcutSaved(id,back)) sayShortcutSaved(id,d.def,taken,"Back to the default");
      return;
    }
    /* THE FIXED KEYS ARE NOT ON OFFER: the list says they keep their own meanings, and the sweep
       below cannot take a chord back off one - it skips them. Refusing the capture is what keeps
       that promise; the row stays open for another key. */
    const fixedOwner=SC_DEFS.find(d=>d.fixed && chordsEqual(d.def,chord));
    if(fixedOwner){
      toast(t("{KEY} is fixed and keeps its own meaning").replace("{KEY}",formatChord(chord)));
      return;
    }
    const taken=scTake(id,chord);
    scStopCapture();
    const held=saveShortcuts();
    if(scRepaint) scRepaint();
    if(shortcutSaved(id,held)) sayShortcutSaved(id,chord,taken,t("Saved {KEY}").replace("{KEY}",formatChord(chord)));
  }, true);
}

function wireGlobalKeydown(){
  // Typing a person did, for the Undo key's rule.
  addEventListener("input",e=>{ if(e.isTrusted) noteUndoTyping(); },true);
  addEventListener("keydown",e=>{ if(e.key==="Escape" && !e.repeat) escapeHoldBegins(edOpenNow()); },true); /* plant:hold-yields-to-editors */
  addEventListener("keyup",e=>{ if(e.key==="Escape") escapeHoldBegins(false); },true);
  addEventListener("keydown",e=>{
    if(scCaptureId) return;

    /* THE DOOR HOLDS THE KEYBOARD: Tab walks #firstSignin's controls and Enter/Space reach a focused one as the
       browser gives them; Escape, Ctrl+Z's standing undo and every action key or chord are held back here. A question standing
       over the door has its own keys, Tab staying within it, and Tab past the door's last control reaches one. */
    let doorLock=false;
    if(firstSigninOpenNow() && !openCover()) doorLock=true; /* plant:door-key-lock */
    if(doorLock){
      let ask=null;
      ask=doorAsk(e.target||null); /* plant:door-ask-keys */
      if(e.key==="Tab" && !e.ctrlKey && !e.altKey && !e.metaKey){
        const door=$("#firstSignin"), next=ask ? null : doorAsk();
        let to=tabTargetIn(ask||door, e.shiftKey);
        if(to && next && door.contains(document.activeElement)) to=tabTargetIn(next, e.shiftKey)||to; /* plant:door-ask-reached */
        if(to){ e.preventDefault(); try{ to.focus({preventScroll:true}); }catch(x){ to.focus(); } }
        return;
      }
      if(ask) return;
      const fs=$("#firstSignin"), act=document.activeElement;
      const targetOutside=!!(e.target && e.target!==window && e.target!==document && e.target!==document.body && e.target!==document.documentElement
        && (!fs || typeof fs.contains!=="function" || !fs.contains(e.target)));
      const inDoor=!targetOutside && !!(fs && act && typeof fs.contains==="function" && fs.contains(act));
      const doorPress=inDoor && !e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey && (e.key==="Enter" || e.key===" ");
      const doorCopy=inDoor && (e.ctrlKey||e.metaKey) && !e.altKey && !e.shiftKey && (act.tagName||"").toLowerCase()==="input" && (e.key==="c"||e.key==="C"||e.key==="a"||e.key==="A");
      const doorQuit=e.altKey && e.key==="F4";
      if(!doorPress && !doorCopy && !doorQuit){ e.preventDefault(); e.stopPropagation(); }
      return; /* plant:door-no-escape */
    }

    /* THE TOUR'S KEYS ARE ITS OWN only while the keyboard is inside its bubble; everywhere else the
       page keeps every key, since the page stays usable under the tour. Its name field keeps the
       arrows and Enter. */
    if(tourActive() && tourHasFocus()){
      if(e.target && e.target.id==="tourName" && e.key!=="Escape") return;
      if(e.key==="Escape" || eventMatchesAction(e,"escape")){
        e.preventDefault();
        endTour(false);
      }

      // ←/→ move the selection across the tour buttons; Enter presses the selected one.
      if(e.key==="ArrowRight"){
        e.preventDefault();
        moveTourFocus(1);
      } else if(e.key==="ArrowLeft"){
        e.preventDefault();
        moveTourFocus(-1);
      } else if(e.key==="Enter"){
        e.preventDefault();
        activateTourFocus();
      }
      return;
    }

    /* CTRL+Z TAKES THE STANDING UNDO, over a dialog or a cover too, since the bubble stands above them; a field typed
       in since it came keeps the key (ui-lang.js). A held key takes it once. */
    if(eventMatchesAction(e,"undo") && !e.repeat && takeStandingUndo(typingInField())){ e.preventDefault(); return; }

    /* A COVER HOLDS THE KEYBOARD: Tab walks its own controls and a focused one's Enter and Space
       reach it, as the browser gives them; nothing reaches the screen underneath. Its Escape
       and Enter are its own, captured before this listener runs. */
    const cover=openCover();
    if(cover){
      /* A modified Tab is not this walk. Ctrl+Tab still means the next conversation, and a
         cover holds the screen, so the chord is swallowed here rather than switching underneath. */
      if(e.key==="Tab" && !e.ctrlKey && !e.altKey && !e.metaKey){
        const to=tabTargetIn(cover.querySelector(".modal-card"), e.shiftKey);
        if(to){ e.preventDefault(); try{ to.focus({preventScroll:true}); }catch(x){ to.focus(); } }
      }
      return;
    }

    /* Esc held closes every editor, the minimised among them, and the showcase holds the keyboard (dialog.js, edKeys). */
    if(edKeys(e)) return;

    /* A minimised editor holds no key: the desk in front has them all. */
    if(modalFront()){
      // Escape is the keyboard's X, and goes where the X goes - back one screen, then out.
      if(e.key==="Escape"){ e.preventDefault(); dismissModal(); }
      /* A rescue must be reachable from anywhere - including from inside a dialog, where a
         misbehaving Etiuda is often being poked. It swaps into the modal the way the
         Library's sub-dialogs do, and closing RETURNS to the swapped-out screen: the
         Library and the shortcuts list are recognised by their own furniture and reopened;
         anything else closes outright. */
      else if(eventMatchesAction(e,"maintenance")){
        e.preventDefault();
        const back=$("#mgCatList")?(()=>hooks.openManage())
          :$("#setBody")?(()=>openSettings("keys"))
          :null;
        if(dismissModal()!==false){
          openMaintenance(back);
        }
      }
      /* AND THE EDITORS KEEP THEIR OWN ARROWS. Everything else stays suppressed - a dialog
         holds unsaved work and the main screen's keys have no meaning over it - but walking
         to the next card is what these two are FOR, and they exist nowhere else. */
      else if(eventMatchesAction(e,"edPrevEntry")){ e.preventDefault(); hooks.runShortcut("edPrevEntry"); }
      else if(eventMatchesAction(e,"edNextEntry")){ e.preventDefault(); hooks.runShortcut("edNextEntry"); }
      /* Swallowed whether or not it lands, unlike on the main screen: at the last tab the key
         has nothing to do, and letting it through would be the browser leaving the editor. */
      else if(eventMatchesAction(e,"edPrevLang")){ e.preventDefault(); hooks.runShortcut("edPrevLang"); }
      else if(eventMatchesAction(e,"edNextLang")){ e.preventDefault(); hooks.runShortcut("edNextLang"); }
      else if(eventMatchesAction(e,"edSwitch")){ e.preventDefault(); edF6(); }
      else if(eventMatchesAction(e,"rename") && ctxEditorAct(document.activeElement)) e.preventDefault();
      else if(e.key==="Tab" && !e.ctrlKey && !e.altKey && !e.metaKey){
        const to=modalTabTarget(e.shiftKey);
        if(to){ e.preventDefault(); try{ to.focus({preventScroll:true}); }catch(x){ to.focus(); } }
      }
      return;
    }


    if(eventMatchesAction(e,"escape")){
      if($("#settingsMenu")&&!$("#settingsMenu").hidden){
        e.preventDefault(); closeSettingsMenu(); return;
      }
      if($("#moreMenu")&&!$("#moreMenu").hidden){
        e.preventDefault(); closeMoreMenu(); return;
      }
      if($("#tabsListMenu")&&!$("#tabsListMenu").hidden){
        e.preventDefault(); closeTabList(true); return;
      }
      if(factsPanelOpen()){ e.preventDefault(); closeFactsPanel(); return; }
    }

    const inField=typingInField();
    for(let i=0;i<SC_DEFS.length;i++){
      const d=SC_DEFS[i];
      if(d.fixed) continue;
      if(!eventMatchesAction(e,d.id)) continue;
      if(inField&&!d.inField) continue;
      if(d.id==="lanes"){
        if(!lanesKeyFree(document.activeElement, intentEl, document.body)) continue;
        if(e.repeat){ e.preventDefault(); return; }
      }
      // runShortcut may return false to decline (an editor arrow with no editor open)
      if(hooks.runShortcut(d.id)!==false){
        e.preventDefault();
        return;
      }
    }

    /* Ctrl+W closes a tab, and only under the desktop host. In a browser the chord is the
       browser's and never reaches a page, so it is not a row in the shortcuts list: an action
       that works in one build of two would make that screen a liar. The host's menu is null,
       which is what lets the key arrive here rather than close the window. A synthesised press
       carries no e.code, hence the key test beside it. */
    if(eHost() && e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey
       && (e.code==="KeyW" || e.key==="w" || e.key==="W")){
      e.preventDefault();
      hooks.runShortcut("tabClose");
      return;
    }
    /* Ctrl+Shift+T brings the last closed conversation back, under the desktop host for Ctrl+W's reason. */
    if(eHost() && e.ctrlKey && e.shiftKey && !e.altKey && !e.metaKey && (e.code==="KeyT" || e.key==="t" || e.key==="T")){
      e.preventDefault();
      hooks.runShortcut("tabReopen");
      return;
    }
    const isScreen = typeof document!=="undefined" && document.body && document.body.classList && document.body.classList.contains("screen-on");
    if(!isScreen){
      /* CTRL+C COPIES THE MARKED REPLY, as Enter does, where nothing is selected and nothing is being typed; a selection or
         a field keeps the key's own meaning, and with no reply marked the key is left alone. The search box has its own. */
      if(!inField && e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey && (e.code==="KeyC" || e.key==="c" || e.key==="C")
         && !String((window.getSelection && window.getSelection()) || "")){
        if(hooks.runShortcut("copyMarked")!==false){ e.preventDefault(); return; }
      }

      /* After the rebindable pass, so a binding placed on one of these still wins. Page up and
         down run from inside the search box too - a caret in a single-line field has no use for
         them - while Home and End keep their meaning there, behind the guard below. While the lanes
         show, the four scroll the lanes and the list underneath keeps its place. */
      const plain=!e.ctrlKey && !e.altKey && !e.metaKey;
      if(plain && (e.key==="PageDown"||e.key==="PageUp") && pageKeyScroll(e.key, lanesPageScroller())){ e.preventDefault(); return; }
    }
    if(inField) return;
    /* A FOCUSED CONTROL KEEPS ITS OWN TWO KEYS. Enter is the copy key and Space is an ordinary
       character, so both were taken from whatever the keyboard had just walked to: the Menu
       could be reached with Tab and not opened, and Space typed a space into the search box.
       Returning WITHOUT preventDefault hands the press back to the browser, which is what
       activates a control - nothing here decides what the control then does. Modifiers are
       excluded, so Shift+Enter is still the other language's copy. */
    const plain=!e.ctrlKey && !e.altKey && !e.metaKey;
    const onControl=document.activeElement;
    if(plain && !e.shiftKey && (e.key==="Enter"||e.key===" ") && onControl
       && typeof onControl.matches==="function"
       && (onControl.matches("button:not([disabled]),summary,a[href],[role=menuitem],[role=switch],[role=checkbox]")
           || onControl.matches("input[type=checkbox],input[type=radio],input[type=button],input[type=submit],input[type=reset]")
           || onControl.matches("[role=button]:not([aria-disabled='true']),[role=tab]:not([aria-disabled='true'])"))){
      if(e.key===" " && !focusRingOn(onControl)){
        e.preventDefault();
        return;
      }
      if(e.key===" " && !e.defaultPrevented
         && onControl.matches("[role=button]:not(button):not(input):not(summary):not([aria-disabled='true'])")){
        e.preventDefault();
        if(!e.repeat && typeof onControl.click==="function") onControl.click();
      }
      return;
    }

    if(!isScreen){
      if(plain && (e.key==="Home"||e.key==="End") && pageKeyScroll(e.key, lanesPageScroller())){ e.preventDefault(); return; }
      if(eventMatchesAction(e,"navUp")){ e.preventDefault(); hooks.runShortcut("navUp"); return; }
      if(eventMatchesAction(e,"navDown")){ e.preventDefault(); hooks.runShortcut("navDown"); return; }
      if(eventMatchesAction(e,"markTop")){ e.preventDefault(); hooks.runShortcut("markTop"); return; }
      if(eventMatchesAction(e,"markBottom")){ e.preventDefault(); hooks.runShortcut("markBottom"); return; }
      if(eventMatchesAction(e,"navPillFirst")){ e.preventDefault(); hooks.runShortcut("navPillFirst"); return; }
      if(eventMatchesAction(e,"navPillLast")){ e.preventDefault(); hooks.runShortcut("navPillLast"); return; }
      if(eventMatchesAction(e,"navPillLeft")){ e.preventDefault(); hooks.runShortcut("navPillLeft"); return; }
      if(eventMatchesAction(e,"navPillRight")){ e.preventDefault(); hooks.runShortcut("navPillRight"); return; }
      if(eventMatchesAction(e,"copyOther")){ e.preventDefault(); hooks.runShortcut("copyOther"); return; }
      if(eventMatchesAction(e,"copy")){ e.preventDefault(); hooks.runShortcut("copy"); return; }
      if(eventMatchesAction(e,"escape")){ e.preventDefault(); hooks.runShortcut(e.repeat ? "escapeHeld" : "escape"); return; }
    } else {
      if(eventMatchesAction(e,"escape")){ e.preventDefault(); hooks.runShortcut(e.repeat ? "escapeHeld" : "escape"); return; }
    }

    // Nothing focused (e.g. clicked empty space): printable keys go straight into INTENT.
    // First character is inserted manually because focus alone would swallow this keydown.
    if(e.ctrlKey||e.altKey||e.metaKey||e.defaultPrevented) return;
    if(e.key.length!==1) return;
    if(!intentEl) return;
    e.preventDefault();
    closeLooseOverlays();
    try{ intentEl.focus({preventScroll:true}); }catch(_){ try{ intentEl.focus(); }catch(__){} }
    /* No special case for any bound printable key here: the dispatch loop above owns every
       binding and returns before this point. A hardcoded key here survives rebinds and makes the
       shortcuts screen a liar - a key that reaches this line is an ordinary character and
       gets typed. */
    const v=String(intentEl.value||"");
    const start=intentEl.selectionStart==null?v.length:intentEl.selectionStart;
    const end=intentEl.selectionEnd==null?v.length:intentEl.selectionEnd;
    noteUndoTyping();
    intentEl.value=v.slice(0,start)+e.key+v.slice(end);
    const caret=start+e.key.length;
    try{ intentEl.setSelectionRange(caret,caret); }catch(_){}
    intentEl.dispatchEvent(new Event("input",{bubbles:true}));
  });
}

export {
  closeLooseOverlays,
  wireCaptureKeydown,
  wireGlobalKeydown
};
