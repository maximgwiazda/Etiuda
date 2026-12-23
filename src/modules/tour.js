import { closeAllDialogs, modalOpen } from "./dialog.js";
import { closeFactsPanel, factsPanelOpen } from "./facts.js";
import { fillProseIcons } from "./icons.js";
import { focusFirstEntryOnOpen } from "./on-open.js";
import { drawIntentRail } from "./rail-list.js";
import { chordChips } from "./shortcuts.js";
import { lsGet, lsSet, lsDel, ssGet, ssSet, ssDel, nsGet } from "./storage.js";
import { drawPills } from "./tabs.js";
import { t, tc, toast } from "./ui-lang.js";
import { railActive, railWanted, scheduleRailGeometry, syncRailLayout } from "./rail-panel.js";
import { scrollPageTop } from "./page-scroll.js";
import { list, $ } from "./dom.js";
import { cssEsc } from "./css-esc.js";
import { whenLaunchLanded } from "./launch-mark.js";
import { setEntrySel } from "./mark.js";
import { syncLayoutPrefs, pillsWanted, schedulePillsCollapse } from "./pills-box.js";
import { closeSettingsMenu, openSettingsMenu } from "./header-menus.js";
import { entrySel, wholeThingEmpty } from "./app-state.js";
import { placeBubble } from "./bubble.js";
import { eHost, eCatalogFolderShort, eCatalogFiles, eFolderCatalogPick, eOnFolderPick, noteCatalogFolderHold, eHotkey, eHotkeyLabel, eOpenPicker } from "./host.js";
import { hooks } from "./hooks.js";
import { agentName, typeAgentName, keepAgentName, keepTypedName, nameAnswered, nameFieldHtml, wireNameField } from "./agent.js";
import { esc } from "./esc.js";
import { cutLeaves, dismissCopy, mgReduceMotion } from "./motion.js";
import { joinStands, onJoinPainted } from "./team-join.js";
import { firstSigninStands, onFirstSigninClosed } from "./signin.js";
import { closeScreenTab, screenOn } from "./screen-tabs.js";

/* ---------- Guided tour ----------------------------------------------------
   Bubbles over the live page, which stays usable under them: nothing is darkened, and a click
   anywhere never takes a step down. It starts by itself on a first run and from Menu, Show tour.
   Bump TOUR_VER to re-offer after a major layout change. */
const TOUR_VER=3;
let tourIdx=-1, tourRunning=false, tourRaf=0, tourGlideEl=null, tourReturnId="";
function tourActive(){ return !!tourRunning; }
function tourStorageKey(){ return "eTourDone_v"+TOUR_VER; }
function tourInviteKey(){ return "eTourInvite_v"+TOUR_VER; }
function markTourDone(){
  lsSet(tourStorageKey(),"1"); lsSet(tourInviteKey(),"1"); lsDel(TOUR_AT); lsDel(TOUR_TRAIL);
}
function markTourInviteDismissed(){
  lsSet(tourInviteKey(),"1");
}
function tourSeen(){
  return lsGet(tourStorageKey())==="1";
}
function tourInviteDismissed(){
  return lsGet(tourInviteKey())==="1";
}

/* Armed by a prep that borrows app state for its showcase; drained by showTourStep before
   the next prep, and by endTour. One slot, not a stack - a step borrows at most once. */
let tourStepUndo=null;
function runTourStepUndo(){
  const u=tourStepUndo; tourStepUndo=null;
  if(typeof u==="function"){ try{ u(); }catch(_){} }
}
function tourEnsureRail(){
  /* Both branches below WRITE PREFERENCES to make the panel visible for one step. That is a
     loan, not a gift: the previous values are recorded here and handed to tourStepUndo, or
     an auto-hidden panel comes out of the tour locked open for good. */
  const prev={rail:lsGet("eRail"), lock:lsGet("eRailLock")};
  let borrowed=false;
  if(!railWanted()){
    lsSet("eRail","1"); borrowed=true;
    syncRailLayout();
    drawIntentRail();
    syncLayoutPrefs();
  }
  if(!railActive()){
    // Narrow window may auto-hide; pin lock so the step can highlight the panel
    lsSet("eRailLock","1"); lsSet("eRail","1"); borrowed=true;
    syncRailLayout();
    drawIntentRail();
    syncLayoutPrefs();
  }
  if(borrowed) tourStepUndo=()=>{
    if(prev.rail==null) lsDel("eRail"); else lsSet("eRail",prev.rail);
    if(prev.lock==null) lsDel("eRailLock"); else lsSet("eRailLock",prev.lock);
    syncRailLayout();
    syncLayoutPrefs();
  };
}
function tourEnsurePills(){
  // Same loan-and-return contract as tourEnsureRail above.
  if(!pillsWanted()){
    const prev=lsGet("ePills");
    lsSet("ePills","1");
    syncLayoutPrefs();
    drawPills();
    schedulePillsCollapse();
    scheduleRailGeometry();
    tourStepUndo=()=>{
      if(prev==null) lsDel("ePills"); else lsSet("ePills",prev);
      syncLayoutPrefs();
      drawPills();
      schedulePillsCollapse();
    };
  }
}

/* Steps that point at the first card must start from the top of the list. Without
   this, opening the tour while scrolled down leaves the first card above the viewport;
   scrollIntoView({block:"nearest"}) then parks it under the sticky header and the
   spotlight lands on the header instead of the card. Instant, not smooth, so the tour has
   settled geometry to measure. */
function tourScrollListTop(){ scrollPageTop(true); }
function tourPickFirstCard(){
  const txt=list&&list.querySelector(".card[data-id] .txt[data-v]");
  if(txt){
    const card=txt.closest(".card[data-id]");
    if(card) setEntrySel(card.dataset.id, +txt.dataset.v);
    return card||txt;
  }
  return list&&list.querySelector(".card[data-id]");
}

/* Points at one control on the first card. Falls back to the card, then to the list, so a step
   still has something to spotlight on an empty Etiuda. */
function cardBtn(sel){
  const c=tourPickFirstCard();
  return (c&&c.querySelector&&c.querySelector(sel))||c||$("#list");
}
/* The caption hides its controls until the card is hovered and a tour never hovers, so the step
   about them would ring buttons at opacity 0. Borrowed on the same loan-and-return contract as the
   rail and the pills above, and put on the BODY: a class on the card itself lasted about a second,
   because patchCard() rewrites a card's className whole and erases anything the render did not put
   there. */
function tourRevealCardActions(){
  tourScrollListTop();
  tourPickFirstCard();
  document.body.classList.add("tour-cacts");
  tourStepUndo=()=>{ document.body.classList.remove("tour-cacts"); };
}

/* The desk's own words for the folder a Load opens, or none in a browser, which has no folder. */
function sampleLoaded(){
  return typeof nsGet==="function" && nsGet("Sample")==="1";
}
function loadStepPick(){
  if(typeof eHost==="function" && !eHost()) return null;
  if(!eCatalogFolderShort()) return null;
  return typeof eFolderCatalogPick==="function" ? eFolderCatalogPick() : null;
}
function loadStepBody(){
  const dir=eCatalogFolderShort();
  if(!dir) return t("Replies are stored in a catalog. Select <b>Load catalog file</b> and choose the file. <b>Next</b> is available once a catalog is loaded. The catalog stays in this browser for the next visit.");
  const pick=typeof eFolderCatalogPick==="function" ? eFolderCatalogPick() : null;
  if(pick && pick.kind==="sample"){
    return t("Replies come in a catalog. Click <b>Next</b> to open the practice catalog in {FOLDER} and try Etiuda Desk before your team's own arrives, or <b>Load catalog file</b> to choose another.")
      .split("{FOLDER}").join(esc(dir));
  }
  if(pick && pick.file){
    return t("Replies come in a catalog. Click <b>Next</b> to open {FILE} in {FOLDER}, or <b>Load catalog file</b> to choose another.")
      .split("{FILE}").join(esc(pick.file))
      .split("{FOLDER}").join(esc(dir));
  }
  return t("Replies are stored in a catalog. Select <b>Load catalog file</b> and choose a catalog file. <b>Next</b> is available once a catalog is loaded.");
}
/* THE MENU AS IT STANDS: the button while it is shut, and once the person opens it, the row a step
   is about (or the whole menu), with the bubble beside it rather than over the rows below. */
function menuOpen(){ const m=$("#settingsMenu"); return !!m && !m.hidden; }
function menuTarget(act){
  const m=$("#settingsMenu");
  if(!menuOpen()) return $("#settingsBtn");
  return (act && m.querySelector('[data-act="'+act+'"]')) || m;
}
const menuSide=()=>menuOpen() ? "left" : null;
/* THE TAB A STEP NEEDS (`tab`): a conversation's ("chat"), or the Library's or Settings' own. A conversation step met
   while another tab is in front gives way to the step that asks for one (chatDetour); a step of the Library or Settings
   stands only while its tab is in front (stepOn). */
function tabInFront(tab){ return tab==="chat" ? !screenOn : screenOn===tab; }
function chatDetour(s){
  if(!s || s.tab!=="chat" || tabInFront("chat")) return false;
  const ct=TOUR_STEPS.findIndex(x=>x.id==="chatTab");
  if(ct<0) return false;
  tourReturnId=s.id;
  showTourStep(ct);
  return true;
}
function hasChatTab(){
  if(typeof document==="undefined" || typeof document.querySelectorAll!=="function") return false;
  const all=document.querySelectorAll("#tabsBar .tab[data-tid]");
  for(let i=0;i<all.length;i++){
    const el=all[i];
    if(!el.getClientRects || el.getClientRects().length) return true;
  }
  return false;
}
function chatTabTarget(){
  if(typeof document==="undefined" || typeof document.querySelectorAll!=="function") return null;
  const all=document.querySelectorAll("#tabsBar .tab[data-tid]");
  for(let i=0;i<all.length;i++){
    const el=all[i];
    if(!el.getClientRects || el.getClientRects().length) return el;
  }
  return document.querySelector("#tabsWrap .tab-add");
}
function openChatTab(){
  const el=chatTabTarget();
  if(el && typeof el.click==="function") el.click();
}
// The window each inside step stands in.
const cardEditorOpen=()=>modalOpen() && !!document.getElementById("meCancel");
/* THE SECTION A STEP IS SHOWN ON (`sec`), pressed in its tab's rail as a person presses it, where another is showing. */
function tourSection(s){
  const row=s && s.sec && document.querySelector('#screenHost .sx-sec[data-lm="'+s.sec+'"]');
  if(row && !row.classList.contains("on")) row.click();
}
// The first row of the Library's list as it stands, its section's heading row passed over.
function libraryFirstRow(){
  const rows=document.querySelectorAll("#libPage .mg-tree > *");
  for(let i=0;i<rows.length;i++) if(rows[i].getClientRects().length && !rows[i].classList.contains("lw-head")) return rows[i];
  return null;
}
/* NEXT PRESSES THE STEP'S OWN CONTROL for the person, and only where it stands on screen: never the
   card or the list a step falls back to ringing. */
function tourPress(el, sel){ if(el && el.matches && el.matches(sel) && el.getClientRects().length) el.click(); }
// A Menu row, with the Menu opened first where it is shut.
function tourPressRow(act){ if(!menuOpen()) openSettingsMenu(); tourPress(menuTarget(act), '[data-act="'+act+'"]'); }
/* The window an inside step stands in, closed as the person would close it (and nothing else). A tab is left open on
   Next, the steps after it being there from any tab, and closed only by Back from the step that went into it. */
function shutTourWindow(step, back){
  const id=step && step.id;
  if(id==="editor" || id==="addIn"){ if(modalOpen()) closeAllDialogs(); }
  else if(id==="factsIn"){ if(factsPanelOpen()) closeFactsPanel(); }
  else if(back && (step.tab==="library" || step.tab==="settings")){ if(screenOn===step.tab) closeScreenTab(step.tab); }
}
/* THE PICKER'S STEP, where the shell holds a combination: done once the picker opens while this step
   is shown (pick.js says when it does); Next simply moves on without opening the picker. */
let tourPicks=0, tourStepPicks=0;
let tourPickerOpened=false;
function tourHeardPick(){
  tourPicks++;
  if(tourRunning && TOUR_STEPS[tourIdx] && TOUR_STEPS[tourIdx].id==="picker"){
    tourPickerOpened=true;
    tourActSoon();
  }
}
/* What the Quick replies window shows of the tour as it opens on the picker's step: the window's own step and the
   tour's three buttons, or null on any other step. */
function tourPickBubble(){
  const s=TOUR_STEPS[tourIdx], p=TOUR_STEPS.find(x=>x.id==="pickerIn");
  if(!tourRunning || !s || !p || (s.id!=="picker" && s.id!=="pickerIn")) return null;
  const i=TOUR_STEPS.indexOf(p), c=tourCountOf(tourTrailTo(tourTrail,i),i);
  return {title:t(p.title), body:t(p.body), count:c.count, said:c.said, skip:t("Skip tour"), back:t("Back"), next:t("Next")};
}
/* The window closed while it carried the step: by its Next, Esc or a click away (`next`), its Back, or Skip tour. It
   may close before the opening's act has moved the tour into the step, which is where it is then. */
function tourPickGo(go){
  const s=TOUR_STEPS[tourIdx];
  if(!tourRunning || !s) return;
  if(s.id==="picker" && tourPickerOpened) tourIdx=TOUR_STEPS.findIndex(x=>x.id==="pickerIn");
  if(!TOUR_STEPS[tourIdx] || TOUR_STEPS[tourIdx].id!=="pickerIn") return;
  clearTimeout(tourActT);
  if(go==="skip") endTour(false);
  else if(go==="back") tourPrev();
  else tourOn();
}
function hotkeyHeld(){ const hk=eHotkey(); return hk && hk.held ? hk.accel : ""; }
function hotkeyChips(){ return eHotkeyLabel(hotkeyHeld()).split("+").map(k=>'<kbd>'+esc(k)+'</kbd>').join("+"); }
// The wheel waits on the sample until a reply names somebody (agent.js), and the step says so.
function wheelShown(){ return !document.body.classList.contains("role-waits"); }
const TOUR_STEPS=[
  /* THE NAME FIRST, in the bubble itself: it is the one thing on the desk with no control of its
     own to point at, and a reply that introduces the person needs it. */
  {
    id:"name",
    sel:".brand",
    title:"Welcome to Etiuda Desk",
    body:"First, the name customers see. Replies that introduce you use it. It can be changed at any time in Settings, under Account.",
    name:true,
    pad:10
  },
  {
    id:"chatTab",
    sel:()=>chatTabTarget(),
    title:"A conversation",
    body:"The next steps are about a conversation. Click a conversation's tab to carry on.",
    when:()=>!tabInFront("chat"),
    done:()=>tabInFront("chat"),
    open:()=>openChatTab(),
    pad:8
  },
  /* ONLY WHILE THE DESK IS EMPTY: the step is done by loading, and the tour carries on from the
     step after it (tourAfterRestart). A card made by hand ends it too. */
  {
    id:"load",
    sel:"#emptyLoad",
    title:"A catalog of replies",
    body:loadStepBody,
    tab:"chat",
    when:()=>wholeThingEmpty(),
    waits:true,
    pad:6
  },
  {
    id:"pax",
    sel:".field-wrap.paxrole",
    tab:"chat",
    title:()=>wheelShown() ? "Customer name and role" : "The customer's name",
    body:()=>wheelShown()
      ? "The customer's name goes here as the chat gives it, surname and capitals included, and every reply greets them by first name, in Polish in the vocative (ANNA KOWALSKA becomes <b>Anno</b>). The wheel beside it sets the role of the person on the chat, for internal comments."
      : "The customer's name goes here as the chat gives it, surname and capitals included, and every reply greets them by first name, in Polish in the vocative (ANNA KOWALSKA becomes <b>Anno</b>).",
    pad:6
  },
  {
    id:"search",
    sel:"#intentComboWrap",
    tab:"chat",
    title:"Search",
    body:"A word near what the customer means, such as 'refund', is enough: the scenarios on the left rank themselves and the replies narrow to match, in every language. <kbd>Enter</kbd> picks the marked scenario, and <kbd>Esc</kbd> clears the box.",
    pad:6
  },
  {
    id:"rail",
    sel:"#intentRail",
    tab:"chat",
    title:"Scenario panel",
    body:"A scenario names what the customer has come about. A click on one brings its replies forward, ringed <b class=\"t-go\">green</b>, with its words filling <span class=\"fillmiss\">scenario</span> wherever a reply uses it. <kbd>Ctrl</kbd>+click picks several, and the star keeps the ones used most at the top.",
    pad:8,
    prep:tourEnsureRail
  },
  {
    id:"cards",
    sel:()=>tourPickFirstCard()||$("#list"),
    tab:"chat",
    title:"Replies",
    body:()=>{
      const base=t("A click on a reply copies the whole of it, greeting, name and signature filled in, ready to paste into the chat. A reply marked <b>1/2</b> or <b>STEP 1/3</b> holds several alternatives or steps, each copied on its own. <kbd>↑</kbd> <kbd>↓</kbd> and <kbd>Enter</kbd> do the same from the keyboard.");
      return sampleLoaded()
        ? base+" "+t("These replies are examples to practise with, not for a live chat.")
        : base;
    },
    pad:6,
    prep:()=>{ tourScrollListTop(); tourPickFirstCard(); }
  },
  {
    id:"pills",
    sel:"#pills",
    tab:"chat",
    title:"The category bar",
    body:"A click on a category shows only its replies, and <kbd>Ctrl</kbd>+click keeps several. A <b class=\"t-go\">green</b> ring marks one holding a reply for the chosen scenario, and a <b class=\"t-acc\">blue</b> one a supporting category, useful for any question.",
    pad:8,
    prep:tourEnsurePills
  },
  {
    id:"tabs",
    sel:"#tabsWrap",
    title:"Conversations",
    body:()=>t("Each customer on the chat gets a tab of their own here, with their name, scenario and language, so a reply never carries the wrong name. <b>+</b> or {NEW} opens another conversation, {KEY} moves to the next and {PREV} to the one before.")
            .replace("{KEY}",chordChips("tabNext")).replace("{NEW}",chordChips("tabNew")).replace("{PREV}",chordChips("tabPrev")),
    pad:6
  },
  {
    id:"seg",
    sel:"#seg",
    tab:"chat",
    title:"English / Polish",
    // A function, not a string: the key it names is rebindable, so it is read at show time
    body:()=>t("Replies in this conversation follow the language chosen here, so each customer is answered in their own. {KEY} switches it from anywhere.")
            .replace("{KEY}",chordChips("langToggle")),
    pad:6
  },
  /* A STEP THAT OPENS A WINDOW (`opens`) moves on when the person opens it or when Next opens it for
     them (`open`); the step inside (`inside`) stands while its window does. Its Back closes the window,
     and so does its Next, but for a tab, which stays for the steps hung from it (shutTourWindow). */
  {
    id:"buttons",
    sel:()=>cardBtn(".cacts"),
    tab:"chat",
    prep:tourRevealCardActions,
    title:"A reply's buttons",
    body:"The star lifts a reply to the top of its category, and under <span class=\"t-pill\"><span data-icon=\"all\"></span>All</span> into <b class=\"t-fav\"><span data-icon=\"star\"></span>Favourites</b>.<br>The chevron folds it to its title and unfolds it again.<br>The pencil opens it for editing, and <b>Reset</b> in the editor brings back the catalog's own words.<br>Click the pencil on this reply.",
    opens:"editor",
    open:()=>tourPress(cardBtn('[data-act="edit"]'), '[data-act="edit"]'),
    pad:8
  },
  {
    id:"editor",
    sel:"#modalCard",
    modal:true,
    inside:true,
    when:cardEditorOpen,
    pad:4,
    title:"The reply editor",
    body:()=>t("<span class=\"t-sec\">Content</span> holds the text in every language and the internal note; the folds below hold the keywords, the category, the linked scenarios, the next replies and the advanced settings. <b>Cancel</b> leaves everything as it was.")
      +" "+t("The tour carries on once this window is closed.")
  },
  /* AFTER the editor, not before it: the step above acts on a card that already exists, and this
     is the one that makes the one that does not - into the screen just shown. */
  {
    id:"add",
    sel:"#addCardFab",
    tab:"chat",
    title:"A reply of your own",
    body:()=>t("Click <b>+</b> to write a reply of your own, in the category open now or in any other chosen in the editor.")
      +" "+t("Once the window is open, the tour goes inside with it."),
    opens:"addIn",
    open:()=>tourPress($("#addCardFab"), "#addCardFab"),
    pad:10
  },
  {
    id:"addIn",
    sel:"#modalCard",
    modal:true,
    inside:true,
    when:cardEditorOpen,
    pad:4,
    title:"A new reply",
    body:()=>t("A blank reply: the text in every language, a title and a category. <b>Create</b> keeps it, and <b>Cancel</b> leaves nothing behind.")
      +" "+t("The tour carries on once this window is closed.")
  },
  {
    id:"facts",
    sel:"#factsBtn",
    title:"Quick facts",
    body:"Click <b>Quick facts</b> to open the links and figures worth having to hand.",
    opens:"factsIn",
    open:()=>tourPress($("#factsBtn"), "#factsBtn"),
    pad:8
  },
  {
    id:"factsIn",
    sel:"#factsPanel",
    inside:true,
    when:factsPanelOpen,
    pad:4,
    title:"Quick facts",
    body:()=>(eHost()
      ? t("A click on a link copies it whole. The text can be edited and stays on this computer.")
      : t("A click on a link copies it whole. The text can be edited and stays in this browser."))
      +" "+t("Close them when ready, with the same button or a click outside, and the tour carries on.")
  },
  {
    id:"theme",
    sel:"#theme",
    title:"Light and dark",
    body:"This switches between light and dark. Etiuda Desk follows the system until the first click, and keeps the choice from then on.",
    pad:8
  },
  {
    /* Done once the Menu is open (`done`), by the person or by Next; the steps after this one
       (`menu`, kept open) ring the row they are about. */
    id:"menu",
    sel:()=>menuTarget(""),
    side:menuSide,
    title:"Menu",
    body:"Click <b>Menu</b>: the rest of Etiuda Desk opens from there.",
    done:()=>menuOpen(),
    open:()=>openSettingsMenu(),
    pad:8
  },
  {
    id:"picker",
    sel:()=>menuTarget("picker"),
    side:menuSide,
    title:"Quick replies",
    body:()=>t("{KEY} opens Quick replies over any program, beside the pointer. To try it, press {KEY} or click <b>Quick replies</b> here.")
      .split("{KEY}").join(hotkeyChips()),
    when:()=>!!hotkeyHeld(),
    done:()=>tourPickerOpened,
    menu:true,
    pad:8
  },
  /* THE QUICK REPLIES WINDOW'S OWN PAGE CARRIES THIS STEP (`elsewhere`, tourPickBubble): the desk's bubble stands
     aside while it does, and the window's Next or Esc, Back and Skip tour come back through tourPickGo. */
  {
    id:"pickerIn",
    title:"Quick replies",
    body:"A word finds the reply. <kbd>Enter</kbd> copies it, and pastes it into the window you were in wherever Windows allows. <kbd>Esc</kbd> closes Quick replies.",
    when:()=>tourPickerOpened,
    elsewhere:true,
    menu:true
  },
  {
    id:"library",
    sel:()=>menuTarget("manage"),
    side:menuSide,
    title:"Library",
    body:()=>t("Everything that is not a reply: the Library, Settings, the panels' switches, and this tour again under <b>Show tour…</b>.")
      +" "+t("Click <b>Library</b> in the Menu: the whole catalog is there.")
      +" "+t("It opens in a tab of its own, and the tour goes there with it."),
    opens:"libraryIn",
    open:()=>tourPressRow("manage"),
    menu:true,
    pad:8
  },
  /* THE LIBRARY AND SETTINGS, EACH FROM WHAT IS ON SCREEN: the tab in the tab bar, its section rail, and (the Library's)
     the first row of its list. Next leaves the tab open. */
  {
    id:"libraryIn",
    sel:'#tabsBar .tab.screen[data-sid="library"]',
    tab:"library",
    inside:true,
    pad:4,
    title:"Library",
    body:"The Library has a tab of its own, beside the conversations. The whole catalog is here."
  },
  {
    id:"libraryRail",
    sel:"#libSecs",
    tab:"library",
    side:"right",
    pad:6,
    title:"Library",
    body:"Its parts are on the left: <b>Categories & replies</b>, <b>Scenarios</b>, <b>Roles</b> and <b>Catalog & data</b>, where a catalog is loaded and your own improvements go out as a file for whoever keeps the wording."
  },
  {
    id:"libraryList",
    sel:()=>libraryFirstRow(),
    tab:"library",
    sec:"catmac",
    pad:4,
    title:"Library",
    body:"A click on a row opens it, to edit, hide or move."
  },
  {
    id:"settings",
    sel:()=>menuTarget("settings"),
    side:menuSide,
    title:"Settings",
    body:()=>t("One more tab: open the <span data-icon=\"settings\"></span> Menu again and click <b>Settings</b>.")
      +" "+t("It opens in a tab of its own, and the tour goes there with it."),
    opens:"settingsIn",
    open:()=>tourPressRow("settings"),
    menu:true,
    pad:8
  },
  {
    id:"settingsIn",
    sel:'#tabsBar .tab.screen[data-sid="settings"]',
    tab:"settings",
    inside:true,
    pad:4,
    title:"Settings",
    body:"Settings has a tab of its own too. Nothing here touches a reply."
  },
  {
    id:"settingsRail",
    sel:"#sxSecs",
    tab:"settings",
    side:"right",
    pad:6,
    title:"Settings",
    body:"The parts are on the left: your name is under <b>Account</b>, the language under <b>General</b>, the look under <b>Appearance</b>, and every shortcut, Quick replies' included, under <b>Keyboard shortcuts</b>."
  },
  {
    id:"done",
    sel:".brand",
    title:()=>t(sampleLoaded() ? "Ready to practise" : "Ready for the first customer"),
    body:()=>{
      const base=t("That is the whole tour. <b>Show tour…</b> in the <span data-icon=\"settings\"></span> Menu brings it back, and <b>Settings</b> lists every shortcut.");
      return sampleLoaded()
        ? base+" "+t("Before the first customer, load your team's catalog.")
        : base;
    },
    pad:10
  }
];
// A step is on when its condition holds now, and a step of the Library or Settings while its tab is in front.
function stepOn(i){ const s=TOUR_STEPS[i]; return !!s && (!s.when || s.when()) && (!s.tab || s.tab==="chat" || tabInFront(s.tab)); }
function onFrom(i,dir){ for(let j=i; j>=0 && j<TOUR_STEPS.length; j+=dir) if(stepOn(j)) return j; return -1; }
/* THE COUNT ON THE BUBBLE: the number is the steps shown on the way here, the total those and the steps still to come that
   would be shown now. The shown ones are kept beside TOUR_AT, so a reload or a resume counts on. */
let tourTrail=[];
const tourStepNo=id=>TOUR_STEPS.findIndex(x=>x.id===id);
// The way to step `i`: what was shown before it in the table, then itself, so only a step back takes a number off.
function tourTrailTo(trail,i){ return trail.filter(id=>{ const k=tourStepNo(id); return k>=0 && k<i; }).concat(TOUR_STEPS[i].id); }
function tourKeptTrail(){ return String(ssGet(TOUR_TRAIL)||lsGet(TOUR_TRAIL)||"").split(","); }
// A step past `i` that will be shown as things stand: a window's step, and a tab's, follow the step that opens them.
function tourToCome(j,i){
  const s=TOUR_STEPS[j];
  if(s.tab && s.tab!=="chat") return tabInFront(s.tab) || TOUR_STEPS.some((o,k)=>k>=i && !!o.opens && TOUR_STEPS[tourStepNo(o.opens)].tab===s.tab);
  return !!s.inside || !s.when || !!s.when();
}
function tourCountOf(trail,i){
  const n=trail.length, of=n+TOUR_STEPS.filter((s,j)=>j>i && tourToCome(j,i)).length;
  const fill=words=>words.replace("{N}",n).replace("{OF}",of);
  return {n, of, count:fill(tc("tour","{N} of {OF}")), said:fill(t("Step {N} of {OF}"))};
}
/* The detour to a conversation is not a step of its own: it wears the number of the step it gave way to. */
function tourStandsFor(){
  const r=tourReturnId && TOUR_STEPS[tourIdx] && TOUR_STEPS[tourIdx].id==="chatTab" ? tourStepNo(tourReturnId) : -1;
  return r>=0 ? r : tourIdx;
}
function syncTourCount(){
  const els=tourEls(), i=tourStandsFor();
  if(!els.count || !TOUR_STEPS[i]) return;
  const c=tourCountOf(tourTrail,i);
  els.count.textContent=c.count;
  els.said.textContent=c.said;
}
/* NEXT ON EVERY STEP, held back only where the steps after need the person's own act (`waits`) and
   its control is on screen. */
function nextHeld(s){
  if(!s || !s.waits) return false;
  if(s.id==="load" && loadStepPick()) return false;
  return !!resolveTourTarget(s);
}
function refreshLoadStep(){
  if(!tourRunning) return;
  const step=TOUR_STEPS[tourIdx];
  if(!step || step.id!=="load") return;
  const els=tourEls();
  if(els.body){ els.body.innerHTML=t(loadStepBody()); fillProseIcons(els.body); }
  syncTourNext();
  scheduleTourPlace();
}
function syncTourNext(){
  const els=tourEls(), step=TOUR_STEPS[tourIdx];
  if(!els.next || !step) return;
  els.next.disabled=nextHeld(step);
  els.next.textContent=t(onFrom(tourIdx+1,1)<0 ? "Finish" : "Next");
}
/* THE PERSON'S ACT MOVES A STEP ON, read once it has settled: a step whose window or condition has
   gone is done, one that `opens` a window follows the person into it, and one with `done` asks it. */
const TOUR_ACT_MS=350;
let tourActT=0;
function tourActSoon(){
  if(!tourRunning) return;
  clearTimeout(tourActT);
  const at=tourIdx;
  tourActT=setTimeout(()=>{ tourActT=0; if(tourRunning && tourIdx===at) tourActCheck(); }, TOUR_ACT_MS);
}
function tourActCheck(){
  const step=TOUR_STEPS[tourIdx];
  if(!step) return;
  if(chatDetour(step)) return;
  if(step.done && step.done()){ tourOn(); return; }
  if(!stepOn(tourIdx)){ showTourStep(onFrom(tourIdx+1,1)); return; }
  if(step.opens){ tourFollowWindow(); return; }
}


function tourEls(){
  return {
    root:$("#tourRoot"),
    hole:$("#tourHole"),
    field:$("#tourField"),
    card:$("#tourCard"),
    title:$("#tourTitle"),
    count:$("#tourCount"),
    said:$("#tourStepSaid"),
    body:$("#tourBody"),
    next:$("#tourNext"),
    prev:$("#tourPrev"),
    skip:$("#tourSkip")
  };
}
function resolveTourTarget(step){
  if(!step) return null;
  let el=null;
  if(typeof step.sel==="function"){
    try{ el=step.sel(); }catch(_){ el=null; }
  } else if(step.sel){
    el=document.querySelector(step.sel);
  }
  if(!el) return null;
  if(el.getClientRects && el.getClientRects().length===0) return null;
  /* What a screen covers is no target; the corner's buttons stand over every screen, and one put away has no box above. */
  if(screenOn && el.closest && el.closest(".stage > .scroller > .shell, .dotfield, .pills-slot, .pills-probe, #railHit, #lanes")) return null;
  if(typeof el.checkVisibility==="function" && !el.checkVisibility({contentVisibilityAuto:true, visibilityProperty:true})) return null;
  return el;
}
/* A length from computed style: a percentage of `rel`, a keyword of the axis, or pixels. */
function tourPx(tok, rel){
  if(tok==null) return 0;
  const s=String(tok).trim();
  if(s==="" || s==="none") return 0;
  if(s==="center" || s==="centre") return (rel||0)/2;
  if(s==="left" || s==="top") return 0;
  if(s==="right" || s==="bottom") return rel||0;
  if(s.endsWith("%")) return (parseFloat(s)||0)/100*(rel||0);
  return parseFloat(s)||0;
}
/** The box the ring has to cover: where the target settles, not the painted box.
 *  A dialog arrives on transform, and a section switch glides the height on scale,
 *  with translate free to move it. Layout size is offsetWidth and offsetHeight;
 *  the transform origin puts that size back where the glide ends. Identity leaves
 *  the rect as it is. */
function tourTargetRect(el){
  if(!el||!el.getBoundingClientRect) return null;
  const r=el.getBoundingClientRect();
  const w=el.offsetWidth||r.width, h=el.offsetHeight||r.height;
  let sx=1, sy=1, tx=0, ty=0, a=1, d=1, e=0, f=0, rotated=false;
  try{
    const cs=getComputedStyle(el);
    const sc=cs.scale;
    if(sc && sc!=="none"){
      const p=sc.trim().split(/\s+/);
      sx=parseFloat(p[0]);
      if(Number.isNaN(sx)) sx=1;
      sy=p.length>1?parseFloat(p[1]):sx;
      if(Number.isNaN(sy)) sy=sx;
    }
    const tr=cs.translate;
    if(tr && tr!=="none"){
      const p=tr.trim().split(/\s+/);
      tx=tourPx(p[0], w);
      ty=p.length>1?tourPx(p[1], h):0;
    }
    const t=cs.transform;
    if(t && t!=="none" && typeof DOMMatrixReadOnly==="function"){
      const m=new DOMMatrixReadOnly(t);
      if(!m.isIdentity){
        a=m.a; d=m.d; e=m.e; f=m.f;
        rotated=Math.abs(m.b)>0.001 || Math.abs(m.c)>0.001;
      }
    }
    if(rotated){
      const cx=r.left+r.width/2-e, cy=r.top+r.height/2-f;
      return {top:cy-h/2, left:cx-w/2, width:w, height:h};
    }
    const bare=Math.abs(sx-1)<0.001 && Math.abs(sy-1)<0.001 && Math.abs(tx)<0.5 && Math.abs(ty)<0.5
      && Math.abs(a-1)<0.001 && Math.abs(d-1)<0.001 && Math.abs(e)<0.5 && Math.abs(f)<0.5;
    if(bare) return {top:r.top, left:r.left, width:r.width, height:r.height};
    const o=(cs.transformOrigin||"").trim().split(/\s+/);
    let ox=w/2, oy=h/2;
    if(o[0]) ox=tourPx(o[0], w);
    if(o[1]) oy=tourPx(o[1], h);
    return {
      top:r.top-oy+sy*d*oy-sy*f-ty,
      left:r.left-ox+sx*a*ox-sx*e-tx,
      width:w, height:h
    };
  }catch(_){
    return {top:r.top, left:r.left, width:r.width, height:r.height};
  }
}
/* A dialog step's bubble never covers that dialog's action row. Where it already
   misses the row it stays. Where it would lie on the row, it sits above the dialog,
   or below it, or in the body with its foot clear of the row, and it is not pushed
   back onto the row to stay on screen. */
function placeTourBubble(card, dialog){
  if(!card||!dialog) return;
  const row=dialog.querySelector(":scope > .modal-actions");
  if(!row) return;
  const w=card.offsetWidth, h=card.offsetHeight;
  const left0=parseFloat(card.style.left)||0, top0=parseFloat(card.style.top)||0;
  const bub={left:left0, top:top0, right:left0+w, bottom:top0+h};
  const rr=row.getBoundingClientRect();
  const gapW=Math.min(bub.right, rr.right)-Math.max(bub.left, rr.left);
  const gapH=Math.min(bub.bottom, rr.bottom)-Math.max(bub.top, rr.top);
  if(!(gapW>0.5 && gapH>0.5)) return;
  const m=12, gap=12, vw=window.innerWidth, vh=window.innerHeight;
  const dr=dialog.getBoundingClientRect();
  const above=dr.top-gap-h, below=dr.bottom+gap;
  let top, side;
  if(above>=m){ top=above; side="above"; }
  else if(below+h<=vh-m){ top=below; side="below"; }
  else { top=rr.top-gap-h; side="none"; }
  card.style.top=top+"px";
  const tip=card.querySelector(":scope > .bub-tip");
  if(side==="above" || side==="below"){
    const cx=dr.left+dr.width/2;
    const left=Math.max(m, Math.min(cx-w/2, Math.max(m, vw-w-m)));
    card.style.left=left+"px";
    card.setAttribute("data-side", side);
    if(tip){
      const corner=Math.min(22, w/2);
      const tx=Math.max(corner, Math.min(cx-left, Math.max(corner, w-corner)));
      tip.style.left=(tx-6)+"px";
      tip.style.top="";
    }
  } else {
    card.setAttribute("data-side", "none");
    if(tip){ tip.style.left=""; tip.style.top=""; }
  }
}
function placeTourUI(){
  if(!tourRunning) return;
  const step=TOUR_STEPS[tourIdx];
  if(!step) return;
  // A step whose condition has lapsed while it stood (the desk is no longer empty) is done, the detour by going back to its step.
  if(!stepOn(tourIdx)){ tourOn(); return; }
  syncTourCount();
  const els=tourEls();
  if(!els.root||!els.card) return;
  const pad=step.pad!=null?step.pad:8;
  const target=resolveTourTarget(step);
  const vw=window.innerWidth, vh=window.innerHeight;
  /* A step showing a whole dialog gets a narrower card and a tighter gap. The dialog is
     560px and centred, and it must stay so, the step shows the real thing, leaving about
     350px a side: 360+34 does not fit, 320+14 does. Under about 1240px nothing fits either
     side. Width is written before the height is read: a narrower card is a taller one.
     Where the bubble would then lie on the dialog's action row, placeTourBubble moves it. */
  const modalStep=!!step.modal;
  const cardW=Math.min(modalStep?320:360, vw-28);

  let holeRect=null;
  const targetRect=tourTargetRect(target);
  if(targetRect){
    const r=targetRect;
    /* Flush to the viewport, not inset 6px from it. The inset kept the ring on screen, and it
       cost the tabs row - 4px from the top of the window - two of its 32 rows outside its own
       spotlight and under the scrim. A target that close to an edge has no room for a ring
       anyway, and the element being shown matters more than the ring drawn round it. */
    holeRect={
      top:Math.max(0, r.top-pad),
      left:Math.max(0, r.left-pad),
      width:Math.min(vw, r.width+pad*2),
      height:Math.min(vh, r.height+pad*2)
    };
    // Clamp into viewport
    if(holeRect.left+holeRect.width>vw) holeRect.width=Math.max(40, vw-holeRect.left);
    if(holeRect.top+holeRect.height>vh) holeRect.height=Math.max(32, vh-holeRect.top);
  }

  if(holeRect && els.hole){
    els.hole.style.display="block";
    els.hole.style.top=holeRect.top+"px";
    els.hole.style.left=holeRect.left+"px";
    els.hole.style.width=holeRect.width+"px";
    els.hole.style.height=holeRect.height+"px";
  } else if(els.hole){
    els.hole.style.display="none";
  }

  /* THE BUBBLE GOES BELOW ITS TARGET WHERE IT CAN, and the routine decides the rest. A notice
     under a control leaves the control readable, which is the point of pointing at it; a dialog
     step's spotlight fills the middle of the screen, so that one lands beside; and a window too
     narrow for either would leave the bubble over the dialog. A dialog step does not leave it
     over that dialog's Save and Cancel: it sits above the dialog, below it, or in the body
     clear of the row. */
  if(holeRect){
    const side=typeof step.side==="function" ? step.side() : step.side;
    placeBubble(els.card, holeRect, {width:cardW, gap:12, prefer:side||undefined});
  } else {
    els.card.style.width=cardW+"px";
    els.card.style.top=Math.max(24, (vh-(els.card.offsetHeight||220))/2)+"px";
    els.card.style.left=Math.max(14, (vw-cardW)/2)+"px";
    els.card.setAttribute("data-side","none");
  }
  if(modalStep && target) placeTourBubble(els.card, target);
  syncTourNext();
}
function scheduleTourPlace(){
  if(tourRaf) cancelAnimationFrame(tourRaf);
  tourRaf=requestAnimationFrame(()=>{
    tourRaf=0;
    placeTourUI();
    // Second frame after fonts/layout
    requestAnimationFrame(placeTourUI);
  });
}
function showTourStep(i){
  if(i<0||i>=TOUR_STEPS.length){ endTour(true); return; }
  const next=TOUR_STEPS[i];
  if(chatDetour(next)) return;
  // Whether the keyboard is driving the tour: only then does a new step take the focus.
  const keyed=tourHasFocus();
  tourIdx=i;
  tourStepPicks=tourPicks;
  const step=TOUR_STEPS[i];
  if(step.id!=="pickerIn") tourPickerOpened=false;
  const els=tourEls();
  /* Where the tour stands survives a reload, the shell's recovery of a stopped page included; on the detour that is the
     step it stands for. */
  const at=tourStandsFor(), kept=TOUR_STEPS[at].id;
  tourTrail=tourTrailTo(tourTrail,at);
  ssSet(TOUR_AT,kept); ssSet(TOUR_TRAIL,tourTrail.join());
  lsSet(TOUR_TRAIL,tourTrail.join());
  if(at>onFrom(0,1)) lsSet(TOUR_AT,kept); else lsDel(TOUR_AT); /* plant:tour-save-step */
  if(typeof syncTourMenu==="function") syncTourMenu();
  // Only a step about the Menu's rows (`menu`) leaves it open.
  if(!step.menu) closeSettingsMenu();
  /* A showcase must not outlive its step: whatever the PREVIOUS step's prep borrowed is given
     back before this step's prep takes anything - in either direction, and endTour gives it
     back too. The rail step taught the lesson: it locked the auto-hidden panel open to be
     pointed at, and without this the lock persisted past the step, past the tour, and past
     the session - the panel sat over the cards of every later step and stayed. */
  runTourStepUndo();
  tourSection(step);
  if(step.prep){
    try{ step.prep(); }catch(_){}
  }
  if(els.title) els.title.textContent=t((typeof step.title==="function"?step.title():step.title)||"");
  // A step body may be a function (copy naming a rebindable key is read at show time)
  /* A step body is authored markup, so it is translated whole and injected raw - the same
     rule the shortcut hints follow. A function body has already composed its key. */
  if(els.body){ els.body.innerHTML=t((typeof step.body==="function"?step.body():step.body)||""); fillProseIcons(els.body); }
  if(els.prev) els.prev.hidden=onFrom(i-1,-1)<0;
  syncTourNext();
  syncTourCount();
  if(step.id==="load" && !loadStepPick() && typeof eCatalogFiles==="function" && typeof noteCatalogFolderHold==="function"){
    Promise.resolve(eCatalogFiles()).then(rows=>noteCatalogFolderHold(rows)).catch(()=>{});
  }
  let nameInp=null;
  if(els.field){
    els.field.hidden=!step.name;
    els.field.innerHTML=step.name ? nameFieldHtml("tourName","tourNamePrev") : "";
    if(step.name){
      nameInp=wireNameField(els.field,"");
      if(nameInp){
        nameInp.onkeydown=e=>{
          if(e.key==="Enter"){ e.preventDefault(); e.stopPropagation(); tourNext(); }
        };
        nameInp.addEventListener("input",()=>keepTypedName(nameInp.value,tourNameWas));
      }
    }
  }
  // Scroll target into view before measuring
  /* Not `t`: that name belongs to the translation function, and a const of the same name
     shadows it across this entire scope - the copy above would throw before it ran. */
  const tgt=resolveTourTarget(step);
  observeTourTarget(tgt);
  if(tgt && tgt.scrollIntoView){
    try{ tgt.scrollIntoView({block:"nearest", inline:"nearest", behavior:mgReduceMotion()?"auto":"smooth"}); }catch(_){
      try{ tgt.scrollIntoView(true); }catch(__){}
    }
  }
  /* Twice: once now, and once after the step's own showcase has settled - a dialog opening or
     a panel unfolding changes the target's box, and the bubble is placed against the box. */
  scheduleTourPlace();
  setTimeout(scheduleTourPlace, 300);
  syncTourBehind();
  /* THE PAGE KEEPS ITS KEYBOARD: a step takes the focus only where it asks for typing, or where
     the keyboard was already walking the tour's own buttons and there is a Next to land on. */
  if(nameInp){ try{ nameInp.focus({preventScroll:true}); }catch(_){} }
  else if(keyed && els.next && !els.next.disabled) selectTourNext();
  else clearTourFocus();
}
// Whether the name had an answer when this tour began, which emptying the first step's field keeps.
let tourNameWas=false;
/* The reply marked when the tour began, which its steps move to the first one, given back as the tour ends. */
let tourMarkWas=null;
function tourMarkPutBack(){
  const was=tourMarkWas; tourMarkWas=null;
  if(!was || !list || !list.querySelector('.card[data-id="'+cssEsc(was.id)+'"] .txt[data-v="'+was.vi+'"]')) return;
  setEntrySel(was.id, was.vi, {scroll:false, smooth:false});
}
/** From the Menu, or by itself (`auto`): a first run, or a reload in the middle of one, which
 *  finds whatever the person had open still open, and leaves it so. */
/** Persistent index where a manually opened tour resumes, or -1 if none kept. */
function tourResumeAt(){
  const id=lsGet(TOUR_AT);
  if(!id) return -1;
  let i=TOUR_STEPS.findIndex(x=>x.id===id);
  if(i<0) return -1;
  if(TOUR_STEPS[i].id==="editor"||TOUR_STEPS[i].id==="addIn"||TOUR_STEPS[i].id==="factsIn") i++;
  i=onFrom(i,1);
  const L=TOUR_STEPS.findIndex(x=>x.id==="load");
  if(i>L && stepOn(L)) i=L;
  return i;
}
/** The two numbers the Menu row says, the bubble's own on the kept step, or null when no step is kept. */
function tourMenuState(){
  const i=tourResumeAt();
  if(i<0 || !TOUR_STEPS[i]) return null;
  const c=tourCountOf(tourTrailTo(tourKeptTrail(),i),i);
  return {id:TOUR_STEPS[i].id, n:c.n, of:c.of};
}
function syncTourMenu(){
  if(typeof hooks!=="undefined" && typeof hooks.syncSettingsMenu==="function") hooks.syncSettingsMenu();
}
function startTour(from,auto){
  if(!auto){
    closeSettingsMenu();
    closeFactsPanel();
    if(modalOpen()) closeAllDialogs();
  }
  const els=tourEls();
  if(!els.root) return;
  const r=from==null ? tourResumeAt() : Math.max(0,from|0);
  let i=onFrom(r>=0 ? r : 0,1);
  // Back on an empty desk after the load step, the load step is where the tour stands.
  const L=TOUR_STEPS.findIndex(x=>x.id==="load");
  if(i>L && stepOn(L)) i=L;
  if(i<0){ ssDel(TOUR_AT); ssDel(TOUR_TRAIL); return; }
  if(!tourRunning) tourMarkWas=entrySel ? {id:entrySel.id, vi:entrySel.vi} : null;
  tourRunning=true;
  tourReturnId="";
  tourIdx=i;
  tourTrail=tourKeptTrail();
  tourNameWas=nameAnswered();
  cutLeaves();
  els.root.hidden=false;
  els.root.setAttribute("aria-hidden","false");
  els.root.classList.toggle("still", mgReduceMotion());
  // Force reflow then animate in
  void els.root.offsetWidth;
  els.root.classList.add("on");
  showTourStep(i);
}
/* THE TOUR starts once the logo has gathered on the empty desk and TOUR_BREATH_MS after it, so
   nothing covers the mark while it forms: a first run never sooner than TOUR_AUTO_MS, a reload in
   the middle of one never sooner than TOUR_RESUME_MS. */
const TOUR_AUTO_MS=1300, TOUR_BREATH_MS=200, TOUR_RESUME_MS=300;
const TOUR_AT="eTourAt", TOUR_TRAIL="eTourTrail";
/** Whether this launch belongs to the tour: a first run, or a reload in the middle of one. */
function tourDueAtBoot(){ return !!ssGet(TOUR_AT) || (!tourSeen() && !tourInviteDismissed()); }
/* AN INVITATION HELD, OR THE TEAM'S JOIN ON SCREEN, COMES FIRST: the tour that would start by itself waits until it is gone,
   and one already running steps behind it (syncTourBehind). Told by team-join.js after each paint. */
let tourAfterJoin=null, joinHeeded=false;
function heedJoin(){
  if(joinHeeded) return;
  joinHeeded=true;
  onJoinPainted(()=>{
    if(tourRunning){ syncTourBehind(); return; }
    if(tourAfterJoin && !joinStands()){ const go=tourAfterJoin; tourAfterJoin=null; go(); }
  });
}
let tourAfterSignin=null, signinHeeded=false;
function heedFirstSignin(){
  if(signinHeeded) return;
  signinHeeded=true;
  onFirstSigninClosed(()=>{
    if(tourAfterSignin && !firstSigninStands()){ const go=tourAfterSignin; tourAfterSignin=null; go(); }
  });
}
function maybeStartTour(){
  const at=ssGet(TOUR_AT);
  if(!at && (tourSeen()||tourInviteDismissed())) return;
  const i=at ? Math.max(0,TOUR_STEPS.findIndex(x=>x.id===at)) : 0;
  const due=()=>!tourRunning && (!!at || (!tourSeen() && !tourInviteDismissed()));
  let floor=false, formed=false;
  const go=()=>{
    if(!(floor && formed && due())) return;
    if(typeof firstSigninStands==="function" && firstSigninStands()){ heedFirstSignin(); tourAfterSignin=go; return; } /* plant:first-signin-order */
    if(joinStands()){ heedJoin(); tourAfterJoin=go; return; } /* plant:tour-waits-join */
    startTour(i,true);
  };
  setTimeout(()=>{ floor=true; go(); },at ? TOUR_RESUME_MS : TOUR_AUTO_MS);
  whenLaunchLanded(()=>setTimeout(()=>{ formed=true; go(); },TOUR_BREATH_MS)); /* plant:tour-waits-landing */
}
/* THE DESK STARTED AGAIN UNDER A RUNNING TOUR: a step the new desk no longer offers, the load step
   once a catalog is in, gives way to the next one that it does. */
function tourAfterRestart(){
  if(typeof syncTourMenu==="function") syncTourMenu();
  if(!tourRunning || tourIdx<0) return;
  const i=onFrom(tourIdx,1);
  if(i<0) endTour(true); else showTourStep(i);
}
// What waits for the tour to end: the catalog offer a first run holds back (catalog-offer.js).
let tourAfter=[];
function afterTour(fn){ tourAfter.push(fn); }
function endTour(completed){
  if(!tourRunning && tourIdx<0) return;
  tourRunning=false;
  tourReturnId="";
  tourPickerOpened=false;
  tourIdx=-1;
  const els=tourEls();
  /* The bubble and its ring leave on the dismiss tier as copies, lifted out of the root that hides
     now, at the root's own height and wearing what its `.on` gave them. */
  if(els.root && !els.root.hidden){
    const z="z-index:"+getComputedStyle(els.root).zIndex;
    dismissCopy(els.card, z+";opacity:1;transform:none;transition:none", document.body);
    if(els.hole && els.hole.style.display!=="none") dismissCopy(els.hole, z+";opacity:1;transition:none", document.body);
  }
  if(els.root){
    els.root.classList.remove("on");
    els.root.hidden=true;
    els.root.setAttribute("aria-hidden","true");
  }
  if(els.hole){ els.hole.classList.remove("pulse"); els.hole.style.display="none"; }
  // The name field goes with the tour, so the question at the first signed copy is not held back.
  if(els.field){ els.field.innerHTML=""; els.field.hidden=true; }
  if(els.arrow){ els.arrow.classList.remove("show"); els.arrow.style.display="none"; }
  // Leaving mid-tour keeps nothing a step's prep borrowed - the rail lock, the pill bar.
  runTourStepUndo();
  closeSettingsMenu();
  clearTourFocus();
  if(tourTargetRO){ try{ tourTargetRO.disconnect(); }catch(_){} }
  /* The leaving-copy leg runs this function on its own. A helper it does not slice is
     called only where this module actually has it; a bare name there throws. */
  if(typeof clearTourGlide==="function") clearTourGlide();
  if(completed) markTourDone();
  else markTourInviteDismissed();
  ssDel(TOUR_AT); ssDel(TOUR_TRAIL);
  if(typeof syncTourMenu==="function") syncTourMenu();
  if(els.root){ els.root.classList.remove("behind"); els.root.classList.remove("away"); }
  if(!completed) toast("The tour waits in the Menu, under Show tour…");
  focusFirstEntryOnOpen();
  if(typeof tourMarkPutBack==="function") tourMarkPutBack();
  const later=tourAfter; tourAfter=[];
  later.forEach(fn=>{ try{ fn(); }catch(_){} });
}
/* The window a step says how to open, once it is open: the tour goes in with it. */
function tourFollowWindow(){
  const step=TOUR_STEPS[tourIdx];
  if(!tourRunning || !step || !step.opens) return false;
  const i=TOUR_STEPS.findIndex(x=>x.id===step.opens);
  if(i<0 || !stepOn(i)) return false;
  showTourStep(i);
  return true;
}
/* WHEN A WINDOW OPENS OVER THE PAGE, the bubble steps back behind it and waits: it comes forward
   again when the window closes. An inside step's window is the one it points at. A question
   bubble (the signing name, a catalog offer) is waited for the same way. */
function syncTourBehind(){
  const els=tourEls();
  if(!els.root) return;
  const step=TOUR_STEPS[tourIdx];
  const covered=!!document.querySelector("body > .modal:not([hidden]):not(.e-gone):not(.ed-rest)");
  const asked=!!document.querySelector("body > .bub-ask:not(.e-gone)");
  els.root.classList.toggle("behind", tourRunning && (asked || (covered && !(step && step.modal))));
  let away=false;
  away=tourRunning && joinStands(); /* plant:tour-away-join */
  if(tourRunning && step && step.elsewhere) away=true;
  els.root.classList.toggle("away", away);
}
function tourHasFocus(){
  const card=$("#tourCard");
  return !!(tourRunning && card && document.activeElement && card.contains(document.activeElement));
}
/* Arrow keys move a selection ring across the tour's own buttons instead of changing step
   (stepping is Enter, or clicking). Order follows the DOM - Skip, Back, Next - and wraps,
   so → from Next lands back on Skip. Back is skipped on step 1 where it is hidden. */
let tourFocusIdx=0;
function tourButtons(){
  const els=tourEls();
  return [els.skip, els.prev, els.next].filter(b=>b && !b.hidden && !b.disabled);
}
function markTourFocus(){
  const btns=tourButtons();
  if(!btns.length) return;
  if(tourFocusIdx<0 || tourFocusIdx>=btns.length) tourFocusIdx=btns.length-1;
  btns.forEach((b,i)=>b.classList.toggle("tour-sel", i===tourFocusIdx));
  try{ btns[tourFocusIdx].focus({preventScroll:true}); }catch(_){}
}
/** Each step starts with Next selected. */
function selectTourNext(){
  const btns=tourButtons(), els=tourEls();
  const i=btns.indexOf(els.next);
  tourFocusIdx = i<0 ? Math.max(0, btns.length-1) : i;
  markTourFocus();
}
function moveTourFocus(dir){
  const btns=tourButtons();
  if(!btns.length) return;
  tourFocusIdx = ((tourFocusIdx+dir) % btns.length + btns.length) % btns.length;
  markTourFocus();
}
function activateTourFocus(){
  const b=tourButtons()[tourFocusIdx];
  if(b) b.click();
  else tourNext();
}
function clearTourFocus(){
  tourButtons().forEach(b=>b.classList.remove("tour-sel"));
}
/* Watch the current target so the spotlight follows a resize, and place once more when a
   glide on that target ends: clearing the scale does not change the layout size, so the
   observer does not fire again. */
let tourTargetRO=null;
function clearTourGlide(){
  if(!tourGlideEl) return;
  tourGlideEl.removeEventListener("transitionend", tourOnGlideEnd);
  tourGlideEl.removeEventListener("animationend", tourOnGlideEnd);
  tourGlideEl=null;
}
function tourOnGlideEnd(e){
  if(!tourRunning || !tourGlideEl || e.target!==tourGlideEl) return;
  scheduleTourPlace();
}
function armTourGlide(el){
  clearTourGlide();
  if(!el || el.nodeType!==1) return;
  tourGlideEl=el;
  el.addEventListener("transitionend", tourOnGlideEnd);
  el.addEventListener("animationend", tourOnGlideEnd);
}
function observeTourTarget(tb){
  armTourGlide(tb && tb.nodeType===1 ? tb : null);
  if(typeof ResizeObserver!=="function") return;
  try{
    if(!tourTargetRO) tourTargetRO=new ResizeObserver(()=>{ if(tourRunning) scheduleTourPlace(); });
    tourTargetRO.disconnect();
    if(tb && tb.nodeType===1) tourTargetRO.observe(tb);
  }catch(_){}
}
/* NEXT DOES FOR THE PERSON WHAT THE STEP ASKS: it closes the pop-up a step stands inside, opens the
   window a step invites them to open and follows it in, and moves on. */
function tourNext(){
  if(!tourRunning) return;
  const step=TOUR_STEPS[tourIdx];
  if(!step || nextHeld(step)) return;
  const pick=step.id==="load" ? loadStepPick() : null;
  if(pick){
    const btn=tourEls().next;
    if(btn){ if(btn.disabled) return; btn.disabled=true; }
    Promise.resolve(hooks.loadCatalogFromFolder(pick.file, pick.mtime)).finally(()=>{
      if(tourRunning && TOUR_STEPS[tourIdx] && TOUR_STEPS[tourIdx].id==="load") syncTourNext();
    });
    return;
  }
  /* The name step's field is its answer: a name given is kept and the question is not asked again;
     left empty, the first signed copy asks, as it would without the tour. */
  if(step.name){
    const inp=$("#tourName"), v=inp ? inp.value.trim() : "";
    if(v) keepAgentName(v); else if(agentName()) typeAgentName("");
  }
  if(step.inside) shutTourWindow(step, false);
  if(step.open){
    try{ step.open(); }catch(_){}
    if(tourFollowWindow()) return;
  }
  tourOn();
}
// On to the next step that is on, or the end.
function tourOn(){
  if(TOUR_STEPS[tourIdx] && TOUR_STEPS[tourIdx].id==="chatTab" && tourReturnId){
    const rid=tourReturnId;
    tourReturnId="";
    const r=TOUR_STEPS.findIndex(x=>x.id===rid);
    if(r>=0 && stepOn(r)){ showTourStep(r); return; }
  }
  const n=onFrom(tourIdx+1,1);
  if(n<0) endTour(true);
  else showTourStep(n);
}
// Back from inside a window closes it, which lands on the step that opens it.
function tourPrev(){
  if(!tourRunning) return;
  const step=TOUR_STEPS[tourIdx];
  if(step && step.inside) shutTourWindow(step, true);
  // Back from the detour to a conversation goes to the step before the one it came from, not before the detour.
  const came=step && step.id==="chatTab" && tourReturnId ? TOUR_STEPS.findIndex(x=>x.id===tourReturnId) : -1;
  tourReturnId="";
  const n=onFrom((came>=0 ? came : tourIdx)-1,-1);
  if(n>=0) showTourStep(n);
}
function wireTourUi(){
  heedJoin();
  if(typeof eOnFolderPick==="function") eOnFolderPick(refreshLoadStep);
  const els=tourEls();
  if(els.next) els.next.onclick=()=>tourNext();
  if(els.prev) els.prev.onclick=()=>tourPrev();
  if(els.skip) els.skip.onclick=()=>endTour(false);
  /* Next and Back close or open a window themselves, so their press is not also a click outside the
     Menu or Quick facts, which would close it and move the tour on before the button lands. */
  [els.next, els.prev].forEach(b=>{ if(b) b.addEventListener("pointerdown",e=>e.stopPropagation()); });
  // What the person does on the page, read for the step's act (tourActSoon).
  ["click","input","change","keyup"].forEach(ev=>document.addEventListener(ev,tourActSoon,true));
  // A window opening or closing over the page moves the bubble behind it or back.
  if(typeof MutationObserver==="function"){
    try{
      const mo=new MutationObserver(()=>{ if(tourRunning){ if(chatDetour(TOUR_STEPS[tourIdx])) return; if(!tourFollowWindow()) syncTourBehind(); scheduleTourPlace(); } });
      mo.observe(document.body,{childList:true});
      const shared=$("#modal");
      if(shared) mo.observe(shared,{attributes:true, attributeFilter:["hidden","class"]});   // class: an editor resting or back in front
      const screen=$("#screenHost");
      if(screen) mo.observe(screen,{attributes:true, attributeFilter:["hidden"]});
      // The menu opening or shutting moves a Menu step's ring between the button and its rows.
      const menu=$("#settingsMenu");
      if(menu) mo.observe(menu,{attributes:true, attributeFilter:["hidden"]});
    }catch(_){}
  }
  // Reposition if sticky header / rail geometry changes
  if(typeof ResizeObserver==="function"){
    try{
      const ro=new ResizeObserver(()=>{ if(tourRunning) scheduleTourPlace(); });
      const header=document.querySelector("header");
      if(header) ro.observe(header);
      if(list) ro.observe(list);
    }catch(_){}
  }
}
export {
  tourAfterRestart,
  tourHeardPick,
  tourPickBubble,
  tourPickGo,
  tourActive,
  scheduleTourPlace,
  startTour,
  endTour,
  moveTourFocus,
  activateTourFocus,
  wireTourUi,
  tourHasFocus,
  tourDueAtBoot,
  tourMenuState,
  maybeStartTour,
  afterTour
};
