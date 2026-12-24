import { CATS, CONTENT_LANGS, intentCount } from "./content-model.js";
import { intentIdAt, intentIdxOfId, intentIsAway } from "./intent-id.js";
import { findCard, rewordAwaited, rewordHand, rewordHeld } from "./card-model.js";
import { applyCut, cutSides } from "./cut-text.js";
import { ICON_TAB_X, ICON_TAB_ADD } from "./icons.js";
import { mgReduceMotion, E_EASE, dismissNode } from "./motion.js";
import { esc } from "./esc.js";
import { sxIcon } from "./sx-icons.js";
import { formatActionChord, tabAddTitle } from "./shortcuts.js";
import { lsGet, ssGet, ssSet, eLayer } from "./storage.js";
import { t, toast, TOAST_MS, toastSerial, dismissStandingUndo } from "./ui-lang.js";
import { catSlot } from "./cat-identity.js";
import { pageScrollY, pageScroller, scrollPageTop } from "./page-scroll.js";
import { cssEsc } from "./css-esc.js";
import { paxFirstName } from "./pax-name.js";
import { syncIntentClearBtns } from "./intent-clear.js";
import { intentEscapeStep } from "./escape-ladder.js";
import { syncRoleDrum, soleRole } from "./role-drum.js";
import { getHandGender, putHandGender, syncGenderGlyph } from "./gender-drum.js";
import { pax, intentEl, roleSel, modalEl, $, focusRingOn } from "./dom.js";
import { hangBubble } from "./bubble.js";
import { lang, intentIdxs, intentText, cats, entrySel, putLang, setIntentIdxs, setIntentText, setCats, putEntrySel, setPickRun } from "./app-state.js";
import { hooks } from "./hooks.js";
import { screens, screenOn, frontScreenTab, closeScreenTab, clearScreenOn, setPrevTabId, wireScreenTabsChange, wireScreenTabsReturn, getScreenDef, screenFind } from "./screen-tabs.js";

// ---- booking tabs (shared settings; per-tab language / PAX / intent / ROLE / cats / search) --
const TAB_KEY="eSessionTabs";
let tabs=[], activeTabId=null;
let tabSaveTimer=null;
/* One array for the life of the page, changed in place and never reassigned: the bundled page reads the binding it
   took at load, so a reassignment would leave it on the old order (split-guard's bridge). */
const tabOrder=[];
let editingTabId=null;
let barScreen="";

/* The strip is redrawn, then the rail is measured. Leaving a screen gives the pill bar
   back in this same turn, and the rail's top is still the short header's. The resize
   observer does not run before the first frame, so the write is here. */
wireScreenTabsChange(() => {
  if (screenOn) {
    /* Only a chat is snapshotted: from one screen to another the fields hold the screen's words, not the chat's. */
    if (!barScreen) snapshotActiveTab(true);
    if (intentEl) {
      const f = screenFind();
      intentEl.value = f ? String(f.query() || "") : "";
      intentEl.classList.toggle("set", !!intentEl.value.trim());
      syncIntentClearBtns();
    }
    if (pax) {
      pax.value = "";
      const paxClear = $("#paxClear");
      if (paxClear) paxClear.disabled = true;
    }
    if (typeof hooks.updateIntentPlaceholder === "function") hooks.updateIntentPlaceholder();
  }
  barScreen = screenOn;
  syncScreenOff();
  drawTabs();
  if (typeof hooks.syncRailGeometry === "function") hooks.syncRailGeometry();
  if (typeof hooks.syncAddFab === "function") hooks.syncAddFab();
});
/* What acts on a chat alone stands faded in a screen tab, out of reach of the pointer and the keyboard, and is never
   removed. */
function syncScreenOff(){
  try{
    document.querySelectorAll(".fills .paxrole, #seg").forEach(el=>{
      if(screenOn) el.setAttribute("inert",""); else el.removeAttribute("inert");
    });
  }catch(_){}
}
/* A closed screen hands the keyboard to the search box, so typing lands there at once. */
wireScreenTabsReturn(id => {
  if (id && tabs.some(x => x.id === id)) switchTab(id, true);
  else if (tabs[0]) switchTab(tabs[0].id, true);
  try{ intentEl&&intentEl.focus({preventScroll:true}); }catch(_){}
});

function newConv(){ return "c"+Date.now().toString(36)+Math.random().toString(36).slice(2,8); }
/* A tab opens with the role given, the tab in front's, else the catalog's one role where it has exactly one. */
function blankTab(who){
  return {
    id:"t"+Date.now().toString(36)+Math.random().toString(36).slice(2,6),
    /* The conversation itself: a cleared tab keeps its id and starts another, and one brought back keeps its own. */
    conv:newConv(),
    title:"",
    customName:"",
    /* Seeded from the language on screen, which at boot is the one restored from storage and
       thereafter is the active tab's. So a new tab opens in the language you are already working
       in, and a fresh launch resumes where you left off - neither snaps back to English. */
    lang:lang,
    pax:"",
    paxNamed:false,
    intentIdxs:[],
    intentText:"",
    intentBox:"",
    who:String(who||"")||soleRole(), /* plant:sole-role-fill */
    gender:null,
    cats:[],
    entrySel:null,
    scrollY:0,
    path:[],
    log:[]
  };
}
/* THE REPLIES SENT IN THIS CONVERSATION, one card id per step, oldest first, the last TAB_PATH_MAX
   kept. A card copied again straight after itself (another block, the other language) is the same
   step. Answers the card before this one, or null where there is none. */
const TAB_PATH_MAX=40;
/* THE LAST STEP'S RECORD, `log` of one entry: when it was sent, its language and its block, never its words,
   which the lanes read back from the card. The same step copied again replaces it. */
function tabLogEntry(e){
  return !!e && typeof e.id==="string" && !!e.id && Number.isFinite(e.at) && typeof e.l==="string" && Number.isInteger(e.b) && e.b>=0;
}
/* `how.tab` names the conversation the copy was made in; without it, the tab in front. */
function tabPathStep(id, how){
  const tabId=how && how.tab!=null ? how.tab : activeTabId;
  const tb=tabs.find(x=>x.id===tabId), at=String(id==null?"":id);
  if(!tb||!at) return null;
  endPaxConversation(tb);
  const path=Array.isArray(tb.path) ? tb.path : [], prev=path.length ? path[path.length-1] : null;
  tb.log=[{id:at, at:Date.now(), l:String(how&&how.l||""), b:Math.max(0,(how&&how.b)|0)}];
  if(prev===at){
    // The same step copied again renewed its record: kept and drawn as a step is, and told as no step.
    clearTimeout(tabSaveTimer);
    tabSaveTimer=setTimeout(saveTabSession, 250);
    if(tabPathWatch) tabPathWatch(false);
    return null;
  }
  tb.path=path.concat(at).slice(-TAB_PATH_MAX);
  clearTimeout(tabSaveTimer);
  tabSaveTimer=setTimeout(saveTabSession, 250);
  if(tabPathWatch) tabPathWatch();
  return prev;
}
/* One listener, the dock: told when the tab in front takes a step, which is what a new batch of next
   replies is, and told false when it copies its last step again. A switch of tab is a render, never a step. */
let tabPathWatch=null;
function watchTabPath(fn){ tabPathWatch=fn||null; }
/* THE PATH'S BEADS are drawn here and decided by the action button (next-dock.js), which knows what a chain is:
   it answers a tab with {sent, more, open}, or null for a tab with no chain. */
let tabBeadsFn=null;
function setTabBeads(fn){ tabBeadsFn=fn||null; }
function tabBeadsHtml(b){
  if(!b) return "";
  let h=b.more ? '<i class="bd-more"></i>' : "";
  for(let i=0;i<b.sent;i++) h+='<i class="bd"></i>';
  return h+(b.open ? '<i class="bd bd-open"></i>' : "");
}
function fillTabBeads(el, tb){
  const h=tabBeadsHtml(tabBeadsFn && tb ? tabBeadsFn(tb) : null);
  if(el.innerHTML===h && el.hidden===!h) return false;
  el.innerHTML=h; el.hidden=!h;
  return true;
}
/** Every drawn tab's beads, between its name and its close button, after a redraw of the strip, a step or a
 *  sync of the button. They share the tab's width with its name, so the names are fitted again whenever a
 *  tab's beads changed. */
function syncTabBeads(){
  const bar=$("#tabsBar");
  if(!bar) return;
  let moved=false;
  bar.querySelectorAll(".tab").forEach(el=>{
    let bd=el.querySelector(".tab-beads");
    if(!bd){
      bd=document.createElement("span");
      bd.className="tab-beads";
      bd.setAttribute("aria-hidden","true");
      bd.hidden=true;
      el.insertBefore(bd, el.querySelector(".tab-x"));
    }
    if(fillTabBeads(bd, tabs.find(x=>x.id===el.dataset.tid))) moved=true;
  });
  if(moved) fitTabLabels();
}
// The tab in front's path as it stands, read without adding to it.
function tabPathNow(){
  const tb=tabs.find(x=>x.id===activeTabId);
  return {tab:tb ? tb.id : "", path:tb&&Array.isArray(tb.path) ? tb.path.slice() : [], log:tb&&Array.isArray(tb.log) ? tb.log.slice() : []};
}
/* The customer's first name as a reply's {NAME_VOCATIVE} writes it (Jan, not the JAN or anna the chat gave), the name the tab and
   the tab goes by; "" for none. */
function tabCustomerName(tb){ return tb ? paxFirstName(tb.pax) : ""; } /* plant:tab-pax-form */
function tabLabel(tb){
  if(tb){
    /* Only a rename made since names returned counts as manual. A session saved while renaming was retired
       may still carry a title; it stays inert, so it never beats the customer's name or New chat.
       */
    const manual = typeof tb.customName === "string" && tb.customName.trim() ? tb.customName.trim() : "";
    if(manual) return manual;
    const who=tabCustomerName(tb);
    if(who) return who;
  }
  return t("New chat");
}
function beginTabRename(id){
  editingTabId = id;
  drawTabs();
  const el = $("#tabsBar") && $("#tabsBar").querySelector('.tab[data-tid="'+id+'"] .tab-rename-input');
  if(el){
    try{ el.focus(); el.select(); }catch(_){}
  }
}
function finishTabRename(id, val){
  editingTabId = null;
  const tb = tabs.find(x => x.id === id);
  if(tb){
    const trimmed = String(val != null ? val : "").trim();
    tb.customName = trimmed;
    tb.title = trimmed;
    saveTabSession();
  }
  drawTabs();
  const lab = $("#tabsBar") && $("#tabsBar").querySelector('.tab[data-tid="'+id+'"] .tab-label');
  if(lab){
    try{ lab.focus({preventScroll:true}); }catch(_){}
  }
}
function cancelTabRename(id){
  editingTabId = null;
  drawTabs();
  const lab = $("#tabsBar") && $("#tabsBar").querySelector('.tab[data-tid="'+id+'"] .tab-label');
  if(lab){
    try{ lab.focus({preventScroll:true}); }catch(_){}
  }
}
function clearTabRename(id){
  editingTabId = null;
  const tb = tabs.find(x => x.id === id);
  if(tb){
    tb.customName = "";
    tb.title = "";
    saveTabSession();
  }
  drawTabs();
}
function getTabOrder(){
  const screenList = typeof screens !== "undefined" && Array.isArray(screens) ? screens : [];
  const known = new Set();
  const out = [];
  tabOrder.forEach(id => {
    if((tabs.some(t => t.id === id) || screenList.includes(id)) && !known.has(id)){
      known.add(id);
      out.push(id);
    }
  });
  tabs.forEach(t => {
    if(!known.has(t.id)){
      known.add(t.id);
      out.push(t.id);
    }
  });
  screenList.forEach(s => {
    if(!known.has(s)){
      known.add(s);
      out.push(s);
    }
  });
  tabOrder.splice(0, tabOrder.length, ...out);
  return tabOrder;
}
/* The conversation in front as its tab is named, from the name typed in it now. */
function getActiveTabId(){ return activeTabId; }
// The conversation in front, which a cleared tab replaces.
function activeConv(){ const tb=tabs.find(x=>x.id===activeTabId); return tb ? String(tb.conv||"") : ""; }
function activeTabName(){
  const i=tabs.findIndex(x=>x.id===activeTabId);
  if(i<0) return "";
  return tabLabel(Object.assign({}, tabs[i], {pax:pax ? pax.value : tabs[i].pax}), i);
}
/* A SCREEN TAB IN FRONT IS NOT A CONVERSATION: it empties the name box and holds its own words in the search box. What acts for the
   conversation from elsewhere runs in here, with the boxes filled and the reply language set from its record, and what it changed kept there. */
function withConversation(go){
  const tb=screenOn && tabs.find(x=>x.id===activeTabId);
  if(!tb || !pax) return go();
  const find=intentEl ? intentEl.value : "", scroll=tb.scrollY, was=String(tb.pax||"").trim();
  const before=lang, own=CONTENT_LANGS.indexOf(tb.lang)>-1 ? tb.lang : before;
  putLang(own);
  pax.value=tb.pax||"";
  putHandGender(tb.gender);
  if(intentEl) intentEl.value=tb.intentBox||"";
  try{ return go(); }
  finally{
    snapshotActiveTab(true);
    tb.scrollY=scroll;
    if(String(tb.pax||"").trim()) tb.paxNamed=true; else if(was) endPaxConversation(tb);
    // A language chosen inside stays on: it is the conversation's now.
    if(lang===own) putLang(before);
    pax.value="";
    if(intentEl){ intentEl.value=find; intentEl.classList.toggle("set", !!find.trim()); syncIntentClearBtns(); }
    drawTabs();
    saveTabSession();
  }
}
/* `go` held for the conversation in hand now: run later, it brings that conversation back in front first, and does nothing once it has gone. */
function forThisConversation(go){
  const asked=tabs.find(x=>x.id===activeTabId);
  if(!asked) return go;
  endPaxConversation(asked); // as a copy would, so a name already gone does not end it under the question
  const conv=asked.conv;
  return ()=>{
    const tb=tabs.find(x=>x.conv===conv);
    if(!tb) return;
    if(screenOn || tb.id!==activeTabId) switchTab(tb.id, true);
    go();
  };
}
/* The conversation in hand brought in front of the desk, where a screen tab is. */
function frontConversation(){ if(screenOn) switchTab(activeTabId, true); }
/* The tab keys of Quick replies walk the conversations alone, from the one in hand. */
function stepConversation(dir){
  const ids=getTabOrder().filter(id=>tabs.some(x=>x.id===id));
  if(ids.length>1) switchTab(ids[(ids.indexOf(activeTabId)+dir+ids.length)%ids.length]);
}
function snapshotActiveTab(force){
  if((screenOn && !force) || !activeTabId) return;
  const t=tabs.find(x=>x.id===activeTabId);
  if(!t) return;
  t.lang=lang;
  t.pax=pax?pax.value:"";
  t.intentIdxs=intentIdxs.slice();
  t.intentText=intentText;
  t.intentBox=intentEl?intentEl.value:"";
  t.who=roleSel?roleSel.value:"";
  t.gender=getHandGender();
  t.cats=cats.slice();
  t.entrySel=entrySel?{id:entrySel.id, vi:entrySel.vi}:null;
  t.scrollY=pageScrollY();
}
function tabSessionPayload(){
  snapshotActiveTab();
  /* plant:screen-tabs-session-exclusion */
  const convTabs=tabs.filter(t=>!t.id.startsWith("screen-") && t.id!=="maintenance");
  const curScreens = typeof screens !== "undefined" && Array.isArray(screens) ? screens.slice() : [];
  const out={v:1, tabs:convTabs, activeTabId:activeTabId, order:getTabOrder().slice(), screens:curScreens};
  const typing=heldTypingNow();
  if(typing) out.typing=typing;
  return out;
}
/* WHAT THE PERSON HAS TYPED AND NOT SAVED rides in the session beside the conversations, so it goes aside sealed with them when another
   account takes the desk (shell/main.js storeTabsAside) and comes back to its person alone: the editors' typing and the Quick facts drafts
   (hooks.heldTyping), and what was handed back at this page's load and not yet given (typingDue). Read from the session at the page's
   first load only; put down for good at the word of another account (dropTyping), before this page goes. */
let typingDue=null, typingRead=false, typingDropped=false;
function heldTypingNow(){
  if(typingDropped) return null;
  let now=null;
  try{ now=typeof hooks.heldTyping==="function" ? hooks.heldTyping() : null; }catch(e){ now=null; }
  const due=typingDue||{}, eds=(now && Array.isArray(now.editors) ? now.editors : []).concat(Array.isArray(due.editors) ? due.editors : []);
  const facts=Object.assign({}, due.facts && typeof due.facts==="object" ? due.facts : {}, now && now.facts && typeof now.facts==="object" ? now.facts : {});
  const flag=now && now.flag || due.flag;
  return eds.length || Object.keys(facts).length || flag ? Object.assign({editors:eds, facts:facts}, flag ? {flag:flag} : {}) : null;
}
/* Handed to `back` once, then the session says what stands. What it returns waits for its catalog, and is handed again at a switch
   (restart.js), with no `back` named: nothing is given before the first call has named one. */
let typingGive=null;
function giveTypingDue(back){
  typingGive=back||typingGive;
  if(typingDue && typeof typingGive==="function"){
    const t=typingDue;
    typingDue=null;
    typingDue=typingGive(t)||null;
  }
  clearTimeout(tabSaveTimer);
  tabSaveTimer=setTimeout(saveTabSession, 250);
}
function dropTyping(){ typingDropped=true; typingDue=null; }
/* Typing in an editor or in Quick facts, and a press there, is said to the session soon. */
let typingWired=false;
function wireTypingSave(){
  if(typingWired || typeof document==="undefined" || typeof document.addEventListener!=="function") return;
  typingWired=true;
  const soon=e=>{
    const tg=e.target;
    if(!tg || typeof tg.closest!=="function" || !tg.closest("#modal, #factsPanel, .e-flag-bub")) return;
    clearTimeout(tabSaveTimer);
    tabSaveTimer=setTimeout(saveTabSession, 250);
  };
  // keyup too: the caret's place is kept with the typing.
  ["input","change","click","keyup"].forEach(n=>document.addEventListener(n, soon, true));
}
function saveTabSession(){
  try{
    const payload=tabSessionPayload();
    ssSet(TAB_KEY, JSON.stringify(payload));
  }catch(e){}
  noteActive();
}
/* WHAT IS ACTIVE, SAID WHEN IT CHANGES. The tab, the language, the intents and the filter change
   by a class a screen reader cannot see, so every tab save compares them with what was last said
   and, once the keys rest, speaks the difference into the mark's live region (sayMark). A tab
   switched to is said whole: its name, its language, and its intents and filter where it has any. */
let activeSaid=null, activeSayT=0;
function activeNow(){
  return {tab:activeTabId||"", lang:lang||"", intents:intentIdxs.map(intentIdAt).join("\n"), cats:cats.join("\n")};
}
// The pair keeps its words and any other set is named by its codes, as syncShortcutTitles does.
function activeLangWords(l){
  if(CONTENT_LANGS.length===2 && CONTENT_LANGS.indexOf("en")>-1 && CONTENT_LANGS.indexOf("pl")>-1)
    return l==="pl" ? t("Polish replies") : t("English replies");
  return t("{LANG} replies").replace("{LANG}",String(l||"").toUpperCase());
}
function activeWords(was,now){
  const newTab=now.tab!==was.tab, out=[];
  const intentsSaid=()=>intentIdxs.length ? hooks.intentPickedLine() : t("No scenario chosen");
  const catsSaid=()=>cats.length ? cats.map(k=>CATS[k]||k).join(", ") : t("All categories");
  if(newTab){
    const tb=tabs.find(x=>x.id===now.tab);
    if(tb) out.push(tabLabel(tb));
    out.push(activeLangWords(now.lang));
    if(intentIdxs.length) out.push(intentsSaid());
    if(cats.length) out.push(catsSaid());
  }else{
    if(now.lang!==was.lang) out.push(activeLangWords(now.lang));
    if(now.intents!==was.intents) out.push(intentsSaid());
    if(now.cats!==was.cats) out.push(catsSaid());
  }
  return out.join(". ");
}
function sayActive(){
  activeSayT=0;
  if(!activeSaid) return;
  const now=activeNow(), words=activeWords(activeSaid,now);
  activeSaid=now;
  sayLive(words);
}
// Words into the polite region. It speaks only a change, and the same words again are still news: two customers of one name.
function sayLive(words){
  if(typeof document==="undefined" || !document || typeof document.getElementById!=="function") return;
  const out=document.getElementById("eSay");
  if(!words||!out) return;
  if(out.textContent===words){ out.textContent=""; setTimeout(()=>{ out.textContent=words; },60); }
  else out.textContent=words;
}
function noteActive(){
  syncTabLang();
  if(!activeSaid) return;
  clearTimeout(activeSayT);
  activeSayT=setTimeout(sayActive,200);
}
/* Where a toast has already said a change, the field is marked said; with no field, everything
   as it stands, which is how boot begins. */
function activeHeard(field){
  const now=activeNow();
  if(!field) activeSaid=now;
  else if(activeSaid) activeSaid[field]=now[field];
}
/* Called on every keystroke and every arrow, so it forces no layout: the strip draws only a
   tab's name and its filter's accent, and the rest of the snapshot, the scroll read included,
   waits for the save, which takes it anyway. */
let paxBlurWired=null, paxTabId=null;
/* A NAMED CONVERSATION ENDS WHEN ITS NAME BOX IS LEFT EMPTY: left, cleared by its x, or empty at a copy or a switch of tab. Emptied and
   retyped without leaving the box is one name set right. What was sent goes, and the paraphrases with the old conversation's mark. */
function endPaxConversation(tb){
  if(!tb || !tb.paxNamed || String(tb.pax||"").trim()) return;
  const sent=Array.isArray(tb.path) && tb.path.length, held=rewordHeld(tb.conv);
  tb.paxNamed=false;
  tb.conv=newConv();
  if(tb.id===activeTabId) rewordHand(tb.conv);
  if(sent){ tb.path=[]; tb.log=[]; hooks.syncNextDock(); }
  if(held) hooks.render();
}
function wirePaxBlur(){
  if(!pax || paxBlurWired===pax || typeof pax.addEventListener!=="function") return;
  paxBlurWired=pax;
  pax.addEventListener("focus", ()=>{ paxTabId=activeTabId; });
  pax.addEventListener("blur", ()=>{
    if(document.activeElement===pax || (typeof document.hasFocus==="function" && !document.hasFocus())) return;
    const targetId=paxTabId||activeTabId;
    paxTabId=null;
    const tb=tabs.find(x=>x.id===targetId);
    if(tb){
      endPaxConversation(tb);
      clearTimeout(tabSaveTimer);
      tabSaveTimer=setTimeout(saveTabSession, 250);
    }
  });
}
function scheduleTabSave(){
  if(screenOn) return;
  wirePaxBlur();
  paxTabId=activeTabId;
  const tb=tabs.find(x=>x.id===activeTabId);
  if(tb){
    const was=tabLabel(tb);
    tb.pax=pax?pax.value:"";
    if(tb.pax.trim()) tb.paxNamed=true;
    const inPax=typeof document!=="undefined" && document.activeElement===pax;
    if(!inPax) endPaxConversation(tb);
    if(tabLabel(tb)!==was) drawTabs(); else syncTabAccent();
  }
  clearTimeout(tabSaveTimer);
  tabSaveTimer=setTimeout(saveTabSession, 250);
  noteActive();
}
/* A chat's language as a code: two or three letters, then any regional parts, in lower case; anything else is no language. */
function tabLangCode(v){
  return typeof v==="string" && /^[a-z]{2,3}(-[a-z0-9]{2,8})*$/i.test(v) ? v.toLowerCase() : "";
}
/* The tag a tab wears: its chat's language in capitals. The tab in front reads the language on screen, which is
   the one its record takes up at the next snapshot. */
function tabLangText(tb){
  const own=tb && tb.id===activeTabId ? lang : tb && tb.lang;
  return (tabLangCode(own)||tabLangCode(lang)).toUpperCase();
}
/** Every drawn tab's language tag, after a change of the language on screen. */
function syncTabLang(){
  const bar=$("#tabsBar");
  if(!bar||typeof bar.querySelectorAll!=="function") return;
  bar.querySelectorAll(".tab[data-tid]").forEach(el=>{
    const tag=el.querySelector(".tab-lang");
    const txt=tabLangText(tabs.find(x=>x.id===el.dataset.tid));
    if(tag && tag.textContent!==txt) tag.textContent=txt;
  });
}
function loadTabSession(){
  try{
    const data=JSON.parse(ssGet(TAB_KEY)||"null");
    if(!typingRead){ typingRead=true; typingDue=data && data.typing && typeof data.typing==="object" ? data.typing : null; }
    if(!data||!Array.isArray(data.tabs)||!data.tabs.length) return false;
    /* Restored state is validated against the catalog that is loaded NOW - sessionStorage
       is per origin, and on file:// that means per folder, so a standalone build picks up
       whatever a previous Etiuda left in that tab.
       An unknown category filter is the dangerous one: cardInActiveCats() matches nothing,
       drawPills() draws no pill to un-click, and the empty screen survives reloads.
       Out-of-range intent indices go the same way: they point into a shorter SW_* array. */
    /* A tab saved against the retired Favourites pill fails this and drops its filter, so the
       tab opens on All - where its favourites now lead the list anyway. */
    const catOk=k=>!!CATS[k];
    const intentOk=i=>Number.isInteger(i)&&i>=0&&i<intentCount()&&!intentIsAway(i);
    tabs=data.tabs.map(t=>Object.assign(blankTab(), t, {
      // Honour a stored language code (a catalog may hold any pair, so the shape is checked, not a list of two); a record
      // from before tabs carried a language falls back to the restored last-used one rather than being forced to English.
      // plant:tab-lang-keep (the line below)
      lang:tabLangCode(t.lang)||lang,
      // A tab given back by Bring back names its scenarios by id (local-memory.js heldWithIds); the id is read once and not kept.
      intentIdxs:(Array.isArray(t.intentIds)?t.intentIds.map(intentIdxOfId):Array.isArray(t.intentIdxs)?t.intentIdxs:[]).filter(intentOk),
      cats:Array.isArray(t.cats)?t.cats.filter(catOk):[],
      path:Array.isArray(t.path)?t.path.filter(x=>typeof x==="string"&&x).slice(-TAB_PATH_MAX):[],
      log:Array.isArray(t.log)?t.log.filter(tabLogEntry).slice(-1):[],
      paxNamed:Boolean(t.paxNamed||String(t.pax||"").trim()),
      customName:typeof t.customName === "string" ? t.customName : "",
      who:String(t.who||"")||soleRole(), /* plant:sole-role-restore */
      title:typeof t["title"] === "string" ? t["title"] : (typeof t.customName === "string" ? t.customName : "")
    }));
    tabs.forEach(t=>{ delete t.intentIds; }); // no tab holds the key, as none from a fresh start does
    activeTabId=data.activeTabId;
    if(!tabs.some(t=>t.id===activeTabId)) activeTabId=tabs[0].id;
    if(Array.isArray(data.screens) && typeof screens !== "undefined" && Array.isArray(screens)){
      data.screens.forEach(s => {
        if(typeof s === "string" && s && !screens.includes(s)) screens.push(s);
      });
    }
    if(Array.isArray(data.order)){
      tabOrder.splice(0, tabOrder.length, ...data.order.filter(id => typeof id === "string" && (tabs.some(t => t.id === id) || (typeof screens !== "undefined" && screens.includes(id)))));
    } else {
      tabOrder.splice(0, tabOrder.length, ...tabs.map(t => t.id).concat(typeof screens !== "undefined" && Array.isArray(screens) ? screens : []));
    }
    return true;
  }catch(e){ return false; }
}
/* The mark moves in place only while the strip holds exactly what drawTabsCore would draw, screen tabs
   included, in its order; anything else is a redraw. */
function syncTabActive(id){
  const bar=$("#tabsBar");
  if(!bar) return false;
  const tabEls=bar.querySelectorAll(".tab");
  const screenList=typeof screens !== "undefined" && Array.isArray(screens) ? screens : [];
  const order=(typeof getTabOrder === "function" ? getTabOrder() : tabs.map(tb=>tb.id).concat(screenList))
    .filter(k=>screenList.includes(k) || tabs.some(tb=>tb.id===k));
  if(tabEls.length!==order.length) return false;
  for(let i=0;i<tabEls.length;i++){
    if((tabEls[i].classList.contains("screen") ? tabEls[i].dataset.sid : tabEls[i].dataset.tid)!==order[i]) return false;
  }
  const curScreen=typeof screenOn !== "undefined" ? screenOn : null;
  tabEls.forEach(el=>{
    const on=el.classList.contains("screen") ? el.dataset.sid===curScreen : !curScreen && el.dataset.tid===id;
    el.classList.toggle("on",on);
    const lab=el.querySelector(".tab-label");
    if(lab) lab.setAttribute("aria-selected",on?"true":"false");
  });
  syncTabAccent();
  syncTabBeads();
  fitTabLabels();   // the room the front tab takes moves with it
  return true;
}
function applyTab(tb){
  if(!tb) return;
  if(screenOn) clearScreenOn(false);
  activeTabId=tb.id;
  rewordHand(tb.conv);
  setPrevTabId(tb.id);
  if(pax) pax.value=tb.pax||"";
  if(roleSel) roleSel.value=tb.who||"";
  putHandGender(tb.gender);
  setIntentIdxs(Array.isArray(tb.intentIdxs)?tb.intentIdxs.slice().filter(i=>Number.isInteger(i)&&i>=0&&i<intentCount()&&!intentIsAway(i)):[]);
  setIntentText(tb.intentText||"");
  /* A category removed while this tab sat behind a screen matches nothing and draws no pill.
     loadTabSession drops the same key when a session is read back. */
  const keptCats=Array.isArray(tb.cats)?tb.cats.filter(k=>CATS[k]):[];
  tb.cats=keptCats;
  setCats(keptCats.slice());
  if(tb.entrySel&&tb.entrySel.id!=null){
    putEntrySel({id:String(tb.entrySel.id), vi:+tb.entrySel.vi||0});
  } else {
    putEntrySel(null);
  }
  setPickRun(false);   // a run does not span tabs

  // Before the intent sync below: the placeholder, the dropdown and {INTENT} are all per-language.
  const langChanged=!!(tb.lang && tb.lang!==lang);
  if(langChanged) hooks.applyLangUI(tb.lang);
  else hooks.applyLangUI(tb.lang, "tail");
  hooks.updateIntentPlaceholder();
  if(intentEl){
    intentEl.value=tb.intentBox||"";
    intentEl.classList.toggle("set", !!(tb.intentBox&&String(tb.intentBox).trim())||intentIdxs.length>0);
  }
  syncIntentClearBtns();
  syncRoleDrum();   // the drum shows the tab's own role
  syncGenderGlyph();

  // Refresh clear-button disabled states without firing oninput (avoids re-entrant tab save)
  const paxClear=$("#paxClear"); if(paxClear) paxClear.disabled=!String(pax&&pax.value||"").length;

  drawPills();
  if(!langChanged) hooks.drawIntentRail();
  hooks.render();
  if(!syncTabActive(tb.id)) drawTabs();
  requestAnimationFrame(()=>{
    try{ pageScroller().scrollTop=tb.scrollY||0; }catch(_){}
    hooks.scheduleRailGeometry();
    /* After drawTabs, so the element measured is the one now on screen. A tab you switch to
       must be visible even when it sits off the end of a scrolled strip - otherwise the
       selection moves somewhere you cannot see, which is the one thing a scrolling strip can
       get badly wrong. */
    scrollTabIntoView(tb.id);
  });
}
function switchTab(id, force){
  const fromScreen = Boolean(screenOn) || Boolean(force);
  /* Leaving a screen redraws the strip, and the strip marks activeTabId. Named after the clear, it marks the tab used
     before the screen first, and the in-place move to the chosen one then fades from that (board 1019: the old tab
     showed as selected for a fraction of a second). Named before it, the one redraw is already right. */
  if(screenOn && id && tabs.some(x=>x.id===id)) activeTabId=id;
  if(screenOn) clearScreenOn(false);
  if(!id||(id===activeTabId && !fromScreen)) return;
  if(!fromScreen){
    snapshotActiveTab();
    endPaxConversation(tabs.find(x=>x.id===activeTabId));
  }
  const t=tabs.find(x=>x.id===id);
  if(!t) return;
  applyTab(t);
  saveTabSession();
}
/* Wraps, and a lone tab is a handled no-op rather than a fall-through: the key must never
   walk focus on one tab and switch on two. */
function stepTab(dir){
  const order=typeof getTabOrder === "function" ? getTabOrder() : tabs.map(t=>t.id);
  const total=order.length;
  if(total<2) return;
  let cur=-1;
  if(screenOn){
    cur=order.indexOf(screenOn);
  } else {
    cur=order.indexOf(activeTabId);
  }
  if(cur<0) cur=0;
  const next=(cur+dir+total)%total;
  const nextId=order[next];
  const allScreens=typeof screens !== "undefined" && Array.isArray(screens) ? screens : [];
  if(allScreens.includes(nextId)){
    frontScreenTab(nextId);
  } else {
    switchTab(nextId);
  }
}
/* A new tab GROWS into place - WIDTH, not transform. The tabs do not merely move, they
   RESIZE: applyTabWidths divides the strip evenly, and scaling a tab horizontally would
   squash its label. Animating a layout property is normally forbidden - it is why the card
   list uses transforms - but the exception is bounded: only tabs ABOVE the width floor
   resize, roughly available width over TAB_FLOOR_W of them, and once the strip is at the
   floor and scrolling, opening a tab resizes nothing and only the newcomer animates. If
   the insert ever reads heavy on a wide window with many tabs, this is the line to
   revisit.
   The strip's own width is animated too: applyTabWidths sets it explicitly, and left to
   jump it would put the + button in its final place a fifth of a second before the tab
   that pushed it there had arrived.
   Targets are READ OFF the elements rather than recomputed: applyTabWidths has already
   written the finished geometry inline by the time mutate() returns, so there is one
   formula for a tab's width and not two that can drift apart. */
// Set while the strip is mid-animation, so fitTabLabels leaves the labels alone - see there.
let tabInsertAnimating=false;
function tabGrow(){
  return ["width","max-width","min-width","flex-basis"].map(k=>k+" var(--m-move) "+E_EASE).join(",")
    +",opacity var(--m-move) ease";
}
function animateTabInsert(mutate){
  const bar=$("#tabsBar");
  if(!bar || mgReduceMotion()){ mutate(); return; }
  const was={}, barWas=bar.getBoundingClientRect().width;
  bar.querySelectorAll(".tab[data-tid]").forEach(el=>{
    was[el.dataset.tid]=el.getBoundingClientRect().width;
  });
  /* THE HEADER MOVES WITH THE STRIP, NOT BESIDE IT. A tab that takes the wordmark rebuilds
     the row inside mutate(), and the strip's left edge jumped 58px in a single frame while
     the grow began 20ms later - two events where the eye wants one. Staged at the mutation
     rather than in the grow's rAF, because by then the jump has already been painted; a
     glide is a transform and needs none of the wait a width animation does. Same curve. */
  const shedBefore=hooks.shedSnap();
  hooks.shedHold(mutate);
  const shedGo=shedBefore?hooks.shedStage(shedBefore):null;
  const els=[].slice.call(bar.querySelectorAll(".tab[data-tid]"));
  if(!els.length) return;
  const to=els.map(el=>({fl:el.style.flex, w:el.style.width,
                         mx:el.style.maxWidth, mn:el.style.minWidth}));
  const barTo={fl:bar.style.flex, w:bar.style.width,
               mx:bar.style.maxWidth, mn:bar.style.minWidth};
  /* Read on the settled FINAL geometry mutate() just wrote, before the from-state rewinds
     it: will the finished strip overflow? If so, the new tab's home is past the aperture's
     right edge, and without help the whole grow plays off-screen - the strip snaps to it
     at completion and the tab simply appears. So PIN the right edge for the duration: the
     newcomer unfurls out of the right wall while the older tabs slide left to make room,
     which is also how Firefox's own strip stages an insert. Pinning is per-frame because
     scrollWidth grows every frame of the transition, and the assignment clamps itself. */
  const pinEnd=bar.scrollWidth-bar.clientWidth>TAB_SCROLL_EPS;
  const set=(el,fl,w)=>{ el.style.flex="0 0 "+fl; el.style.width=w;
                         el.style.maxWidth=w; el.style.minWidth=w; };
  tabInsertAnimating=true;
  els.forEach(el=>{
    const w0=was[el.dataset.tid];
    el.style.transition="none";
    if(w0==null){
      /* The new one. min-width goes to 0 as well or the tab's own floor holds it open, and
         overflow is clipped so the label does not spill out of a box that is not there yet. */
      set(el,"0px","0px");
      el.style.opacity="0";
      el.style.overflow="hidden";
    } else {
      set(el,w0+"px",w0+"px");
    }
  });
  bar.style.transition="none";
  set(bar, barWas+"px", barWas+"px");
  // Commit the start before attaching the transition - see the note in flipPills().
  void bar.offsetHeight;
  if(pinEnd){ cancelTabScroll(); bar.scrollLeft=bar.scrollWidth; }   // staged before first paint
  /* ATTACHED AFTER THE REBUILT FRAME HAS PAINTED, two frames on. Width is a main-thread
     animation: attached in this task it starts at the style flush, and the first paint of the
     new tab's list, a full render, eats its opening third - Firefox drew seven widths of a
     grow. Transform glides ride the compositor and need no such wait. */
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
  els.forEach((el,i)=>{
    el.style.transition=tabGrow();
    el.style.flex=to[i].fl; el.style.width=to[i].w;
    el.style.maxWidth=to[i].mx; el.style.minWidth=to[i].mn;
    el.style.opacity="";
  });
  bar.style.transition=tabGrow();
  bar.style.flex=barTo.fl; bar.style.width=barTo.w;
  bar.style.maxWidth=barTo.mx; bar.style.minWidth=barTo.mn;
  if(shedGo) shedGo();          // the header lets go in this frame, not the one it was staged in
  if(pinEnd){
    (function pin(){                   // an in-flight arrow press would fight the pin frame by frame
      if(!tabInsertAnimating) return;
      bar.scrollLeft=bar.scrollWidth;
      requestAnimationFrame(pin);
    })();
  }
  // Hand the inline styles back afterwards, then fit the labels once, to boxes that have stopped.
  setTimeout(()=>{
    els.forEach(el=>{ el.style.transition=""; el.style.opacity=""; el.style.overflow=""; });
    bar.style.transition="";
    tabInsertAnimating=false;
    fitTabLabels();
    /* Everything that declined to run mid-animation settles here, against boxes that have
       stopped moving: the overflow measurement (arrows, class, disabled states) and the reveal
       of the tab that was just opened - which, on a strip already scrolled elsewhere, is the
       one moment the reveal genuinely matters. */
    updateTabOverflow();
    if(activeTabId) scrollTabIntoView(activeTabId);
    /* The header shed sync deferred itself while the grow ran - adding a tab can change the
       shed step, and a class toggle mid-animation re-lays the row under the moving tabs.
       Nothing that moves the row runs until the boxes stop. */
    if(typeof scheduleHeaderSync==="function") scheduleHeaderSync();
  },230);
  }));
}
function addTab(){
  const fromScreen = Boolean(screenOn);
  if(screenOn) clearScreenOn(false);
  if(!fromScreen) snapshotActiveTab();
  const t=blankTab(roleSel ? roleSel.value : ""); /* plant:new-tab-front-role */
  if(typeof getTabOrder === "function") getTabOrder();
  tabs.push(t);
  if(!tabOrder.includes(t.id)) tabOrder.push(t.id);
  // applyTab() redraws the strip, so the whole insert happens inside the one capture
  animateTabInsert(()=>{ applyTab(t); });
  saveTabSession();
  try{ intentEl&&intentEl.focus({preventScroll:true}); }catch(_){}
  activeHeard();
}
/* A CLOSED CONVERSATION COMES BACK with Ctrl+Shift+T for the last few while the window is open, the way a browser
   reopens a tab, and shows nothing when it closes. Kept in memory and nowhere else. A cleared last tab comes back into
   itself, and every conversation Escape closed comes back at once, with anything begun since kept after them.
   EACH IS ITS CATALOG'S: one closed over a catalog comes back over that one alone, and its scenarios are held by id, since a later
   edition may have moved, or lost, what stood at a position. */
const closedTabs=[], CLOSED_KEEP=10;
const entryTabs=e=>e.all || (e.many ? e.many.map(x=>x.tab) : [e.tab]);
function keepClosed(entry){
  const kept=JSON.parse(JSON.stringify(entry));
  kept.at=eLayer();
  entryTabs(kept).forEach(tb=>{ tb.intentIdxs=(Array.isArray(tb.intentIdxs)?tb.intentIdxs:[]).map(i=>intentIdAt(i)); });
  closedTabs.push(kept);
  if(closedTabs.length>CLOSED_KEEP) closedTabs.shift();
  return closedTabs[closedTabs.length-1];
}
const closedHere=e=>e.at===eLayer(); /* plant:closed-tabs-layer */
function reopenClosedTab(entry){
  const last=closedTabs.filter(e=>closedHere(e) && (!entry || e===entry)).pop();
  if(!last) return false;
  closedTabs.splice(closedTabs.indexOf(last),1);
  entryTabs(last).forEach(tb=>{
    tb.intentIdxs=tb.intentIdxs.map(id=>intentIdxOfId(id)).filter(i=>i>=0); /* plant:closed-tabs-ids */
    if(Array.isArray(tb.path)) tb.path=tb.path.filter(id=>findCard(id));
    if(Array.isArray(tb.log)) tb.log=tb.log.filter(x=>x && findCard(x.id));
    if(tb.entrySel && !findCard(tb.entrySel.id)) tb.entrySel=null;
  });
  snapshotActiveTab();
  const free=tb=>{ if(tabs.some(x=>x.id===tb.id)) tb.id=blankTab().id; return tb; };
  if(last.all){
    const begun=tabs.filter(tabHasWork);
    tabs=last.all.slice();
    begun.forEach(tb=>tabs.push(free(tb)));
    applyTab(tabs.find(x=>x.id===last.active)||tabs[0]);
  } else if(last.many){
    /* The others, each back in its place around the one kept; the one in front stays in front. */
    last.many.forEach(x=>tabs.splice(Math.min(Math.max(x.idx,0), tabs.length),0,free(x.tab)));
    drawTabs();
  } else if(last.cleared && tabs.length===1 && !tabHasWork(tabs[0])){
    tabs[0]=Object.assign(last.tab,{id:tabs[0].id});
    applyTab(tabs[0]);
  } else {
    const tb=free(last.tab);
    tabs.splice(Math.min(Math.max(last.idx,0), tabs.length),0,tb);
    applyTab(tb);
  }
  saveTabSession();
  activeHeard();
  return true;
}
function closeTab(id, ev){
  if(ev){ ev.preventDefault(); ev.stopPropagation(); }
  const idx=tabs.findIndex(x=>x.id===id);
  if(idx<0) return;
  if(id===activeTabId) snapshotActiveTab();
  if(tabs.length===1){
    const keepId=tabs[0].id;
    if(tabHasWork(tabs[0]) || rewordHeld(tabs[0].conv)) keepClosed({ tab:tabs[0], idx:0, cleared:true });
    tabs[0]=Object.assign(blankTab(),{id:keepId});
    applyTab(tabs[0]);
    saveTabSession();
    toast("Tab cleared");
    activeHeard();
    return;
  }
  keepClosed({ tab:tabs[idx], idx, cleared:false });
  const wasActive=id===activeTabId;
  tabs.splice(idx,1);
  if(wasActive){
    applyTab(tabs[Math.max(0, idx-1)]);
  } else {
    drawTabs();
  }
  saveTabSession();
}
/* A tab's menu (context-menu.js): close one by its id, close every other, and how many can come back. */
function closeTabById(id){ closeTab(id); }
function closeOtherTabs(id){
  const keep=tabs.find(x=>x.id===id);
  if(!keep || tabs.length<2) return;
  snapshotActiveTab();
  keepClosed({ many:tabs.map((tab,idx)=>({ tab, idx })).filter(x=>x.tab.id!==id) });
  tabs=[keep];
  applyTab(keep);
  saveTabSession();
  activeHeard();
}
function closedTabCount(){ return closedTabs.filter(closedHere).length; }
/* What the tab's own x does, for the key that means the same thing everywhere else. The last
   tab is cleared rather than removed, which is closeTab's rule and not a second one. */
function closeActiveTab(){
  if(screenOn){
    closeScreenTab(screenOn);
    return;
  }
  if(activeTabId) closeTab(activeTabId);
}
/* THE LAST THING ESCAPE CAN SHED IS THE DESK, AND IT ASKS FIRST. Every rung above this one
   gives back something a keystroke rebuilds - a panel, a mode, a selection. This one drops
   every open conversation's PAX, ROLE, filter and box at once and only its Undo brings them back,
   so a stray press must not reach it. The second press has to land while the toast that
   asked for it is still up, so the window is the toast's own life. */
let tabWipeArmedAt=0, tabWipeToast=-1;
/* A name given and a history of replies copied are work too; the shell judges the same (shell/main.js tabsWork). */
function tabHasWork(tb){
  if(!tb) return false;
  return !!(String(tb.pax||"").trim() || String(tb.intentBox||"").trim()
    || String(tb.intentText||"").trim() /* plant:role-not-work */
    || (tb.cats&&tb.cats.length) || (tb.intentIdxs&&tb.intentIdxs.length)
    || String(tb.customName||"").trim() || (Array.isArray(tb.path)&&tb.path.length) || (Array.isArray(tb.log)&&tb.log.length));
}
/* BETWEEN CONVERSATIONS, for a change the desk makes on its own: no conversation holds work (tabHasWork, the test closing the
   window asks by) or a paraphrase still to be used, no screen is in front, and no dialog or editor is open, a minimised one included. */
function betweenConversations(){
  if(screenOn) return false;
  if(modalEl && !modalEl.hidden) return false; /* plant:gap-no-editor */
  // A tab's name being typed, or the list of open tabs standing, is lost to the strip drawn again.
  const list=$("#tabsListMenu");
  if(editingTabId!=null || (list && !list.hidden)) return false; /* plant:gap-no-rename */
  snapshotActiveTab();
  return !tabs.some(tb=>tabHasWork(tb) || rewordAwaited(tb.conv)); /* plant:gap-no-work */
}
/* One blank tab is what "all closed" means - the same end state closing the last tab
   already produces, and it keeps that tab's id so the strip does not blink. */
function closeAllTabs(){
  snapshotActiveTab();
  if(tabs.some(tb=>tabHasWork(tb) || rewordHeld(tb.conv))) keepClosed({ all:tabs, active:activeTabId });
  const keepId=tabs[0]?tabs[0].id:null;
  tabs=[keepId?Object.assign(blankTab(),{id:keepId}):blankTab()];
  applyTab(tabs[0]);
  saveTabSession();
  toast("All tabs closed");
  activeHeard();
}
/* Every conversation put down, the closed ones Ctrl+Shift+T keeps too, with nothing offered back: one blank tab stands. The screen tabs go
   with them unless `screensStay`, since an open editor can hold other work. */
function dropConversations(screensStay){
  if(screensStay!==true) closeAllScreenTabs();
  closedTabs.length=0;
  tabs=[blankTab()];
  applyTab(tabs[0]);
  clearTimeout(tabSaveTimer);
  saveTabSession();
}
/* CLOSING THE WINDOW ASKS ONCE WHILE SOMETHING WOULD BE LOST (desk-chrome-close-quits-forgets): the shell holds a close that
   ends the program (the X, Alt+F4, the taskbar, Quit) and asks here, and the answer
   goes back at once: "none" where nothing would be lost, else "asked", then the person's "close" or "stay". Cancel is
   the focused button, so Enter and Escape both keep the window. It hangs from the band's close button however the close
   was asked, and a standing Undo waits hidden until it is answered. */
let askSealed=false;
function askClose(answer, how){
  snapshotActiveTab();
  /* The shell asks only where the window will really close. Where it has sealed the conversations ("quit-sealed", "close-saved") the
     editors alone are named; "close-sealed", where the sign-in has ended and the shell keeps the conversations and the typing sealed
     for whoever left, names neither; where it could not seal ("quit", "close") both are named. */
  const quit=how==="quit"||how==="quit-sealed";
  const sealed=how==="quit-sealed"||how==="close-saved";
  const n=sealed||how==="close-sealed" ? 0 : tabs.filter(tabHasWork).length;
  const m=how==="close-sealed" ? 0 : typeof hooks.unsavedEditors==="function" ? hooks.unsavedEditors() : 0;
  askSealed=sealed;
  if(!n && !m){ if(sealed) saveTabSession(); answer("none"); return; }
  answer("asked");
  const body=()=>(n ? '<p>'+esc(n===1 ? t("A conversation in progress will be lost.")
      : t("Conversations in progress will be lost: {N}.").replace("{N}",String(n)))+'</p>' : "")
    +(m ? '<p>'+esc(m===1 ? t("Unsaved changes in the open editor will be lost.")
      : t("Unsaved changes in {N} editors will be lost.").replace("{N}",String(m)))+'</p>' : "");
  const up=document.getElementById("eCloseAsk");
  /* A question already up keeps its one bubble and takes the words of whichever asked last. */
  if(up){
    up.querySelector("#eCloseAskT").textContent=t(quit?"Quit Etiuda Desk?":"Close Etiuda Desk?");
    up.querySelector("#eCloseAskBody").innerHTML=body();
    up.querySelector("#eCloseGo").textContent=t(quit?"Quit ##button":"Confirm");
    return;
  }
  const undo=$("#eUndo");
  if(undo) undo.hidden=true;
  const el=document.createElement("div");
  el.className="bub bub-ask e-undo e-close-ask";
  el.id="eCloseAsk";
  el.setAttribute("role","alertdialog");
  el.setAttribute("data-side","none");
  el.setAttribute("aria-labelledby","eCloseAskT");
  el.innerHTML='<h3 id="eCloseAskT">'+esc(t(quit?"Quit Etiuda Desk?":"Close Etiuda Desk?"))+'</h3>'
    +'<div id="eCloseAskBody">'+body()+'</div>'
    +'<div class="tour-actions"><button type="button" class="btn" id="eCloseGo">'+esc(t(quit?"Quit ##button":"Confirm"))+'</button>'
    +'<button type="button" class="btn primary" id="eCloseStay">'+esc(t("Cancel"))+'</button></div>';
  document.body.appendChild(el);
  hangBubble(el, ()=>document.getElementById("winClose"));
  const done=a=>{
    /* The shell seals the session again as it ends, so what the page holds is handed over first. */
    if(a==="close" && askSealed) saveTabSession();
    dismissNode(el); if(undo && a==="stay") undo.hidden=false; answer(a);
  };
  el.querySelector("#eCloseGo").onclick=()=>done("close");
  el.querySelector("#eCloseStay").onclick=()=>done("stay");
  el.addEventListener("keydown",e=>{
    if(e.key!=="Escape") return;
    e.preventDefault(); e.stopPropagation(); done("stay");
  });
  try{ el.querySelector("#eCloseStay").focus({preventScroll:true}); }catch(_){}
}
/* A HELD ESCAPE CLOSES EVERY TAB AT ONCE and asks nothing, down to one cleared tab; Ctrl+Shift+T brings them back. The two
   doors to the ladder say whether the press is a repeat (escapeHeld) before they climb. */
let escHeldNow=false, holdYielded=false;
function escapeHeld(on){ escHeldNow=!!on; }
/* One hold does one thing: a hold that began with an editor open has closed the editors, and its repeats go no further. */
function escapeHoldBegins(editorsOpen){ holdYielded=!!editorsOpen; }
function escapeHoldYielded(){ return holdYielded; }
/* Every screen tab goes, those behind the one in front first so that only the front one returns to a conversation. */
function closeAllScreenTabs(){
  if(!screens.length) return false;
  screens.filter(id=>id!==screenOn).forEach(closeScreenTab);
  if(screenOn) closeScreenTab(screenOn);
  return true;
}
function wipeAllTabsNow(){
  tabWipeArmedAt=0;
  closeAllTabs();
  /* The desk this was showing is gone, so the cards begin at the top and that is where the view
     belongs: left where it was, the press that cleared everything ends staring at the middle of
     a list nothing is selecting from any more. */
  scrollPageTop();
}
function escCloseAllTabsStep(){
  snapshotActiveTab();
  if(tabs.length<=1 && !tabHasWork(tabs[0])){ tabWipeArmedAt=0; return false; }
  if(escHeldNow){ wipeAllTabsNow(); return true; } /* plant:held-wipes-tabs */
  const now=Date.now();
  /* THE ASKING TOAST IS THE WINDOW. Time alone let a second Escape land on a message that
     had already been replaced by another, wiping every tab with nothing on screen asking. */
  if(now-tabWipeArmedAt>TOAST_MS || toastSerial!==tabWipeToast){
    toast("Press Esc again to close all tabs");
    tabWipeArmedAt=now; tabWipeToast=toastSerial;
    return true;
  }
  wipeAllTabsNow();
  return true;
}
/* THE LADDER ITSELF. Two doors reach it - the shortcut and the intent box's own key
   handler - and they must climb the same rungs or a press means different things
   depending on where the caret happens to be. */
function escapeLadderStep(){
  if(escHeldNow && holdYielded) return true;
  if(intentEscapeStep()) return true;
  /* A standing Undo bubble is dismissed before Escape arms the wipe: nothing above wanted this press. */
  if(dismissStandingUndo()) return true;
  if(escCloseAllTabsStep()) return true;
  /* THE LAST RUNG, and where a held Escape comes to rest. Once nothing is left to shed, how far
     down the cards you are is the only thing still between you and the beginning, and every
     other way of arriving there already uses scrollPageTop. At the top it sheds nothing and
     answers false, so a press with no work left falls through exactly as it did. */
  if(pageScrollY()>0){ scrollPageTop(); return true; }
  return false;
}
let tabDrag=null, tabSwapLock=0, tabSuppressClick=false;
function animateTabReorder(mutate){
  const bar=$("#tabsBar");
  if(!bar || mgReduceMotion()){ mutate(); drawTabs(); return; }
  const before={};
  bar.querySelectorAll(".tab[data-tid], .tab[data-sid]").forEach(el=>{
    const id=el.dataset.tid || el.dataset.sid;
    if(id) before[id]=el.getBoundingClientRect();
  });
  mutate();
  drawTabs();
  const moved=[];
  bar.querySelectorAll(".tab[data-tid], .tab[data-sid]").forEach(el=>{
    const id=el.dataset.tid || el.dataset.sid, b=id&&before[id];
    if(!b) return;
    const a=el.getBoundingClientRect();
    const dx=Math.round(b.left-a.left), dy=Math.round(b.top-a.top);
    if(!dx && !dy) return;
    el.style.transition="none";
    el.style.willChange="transform";    // see the note in flipPills
    el.style.transform="translate("+dx+"px,"+dy+"px)";
    moved.push(el);
  });
  if(!moved.length) return;
  /* Commit the invert before attaching the transition - see the note at flipPills():
     without a computed start value Firefox shows the end state. Same-task attach also
     avoids the background-tab rAF pause. */
  void bar.offsetHeight;
  moved.forEach(el=>{
    el.style.transition="transform var(--m-move) "+E_EASE;
    el.style.transform="";
    setTimeout(()=>moved.forEach(el=>{ el.style.transition=""; el.style.transform=""; el.style.willChange=""; }),200);
  });
}
function moveTab(from,to){
  const order=typeof getTabOrder === "function" ? getTabOrder() : tabs.map(t=>t.id);
  if(from===to||from<0||to<0||from>=order.length||to>=order.length) return;
  animateTabReorder(()=>{
    const [moved]=order.splice(from,1);
    order.splice(to,0,moved);
    tabOrder.splice(0, tabOrder.length, ...order);
    tabs.sort((a,b)=>tabOrder.indexOf(a.id)-tabOrder.indexOf(b.id));
    if(typeof screens !== "undefined" && Array.isArray(screens)){
      screens.sort((a,b)=>tabOrder.indexOf(a)-tabOrder.indexOf(b));
    }
  });
}
function endTabDrag(){
  if(!tabDrag) return;
  const didMove=!!tabDrag.moved;
  tabDrag=null;
  document.documentElement.classList.remove("tabdrag");
  const bar=$("#tabsBar");
  if(bar) bar.querySelectorAll(".tab").forEach(el=>el.classList.remove("dragging"));
  if(didMove){
    tabSuppressClick=true;
    saveTabSession();
  }
}
/** Equal tab widths (clamped 52-210). Bar width tracks the tab strip so + (sibling) never
 *  slides left over tab outlines when the window keeps shrinking past min tab width.
 *  Wordmark collapse: below 560px only the Etiuda tile remains, so reserve the wordmark's whole
 *  width plus its flex gap - tab widths stay stable while the strip moves toward the tile. */
/* THE FLOOR - how narrow a tab may get before the strip scrolls instead. Above it, tabs
   shrink with the window - the behaviour worth keeping; below it the row scrolls and tabs
   hold their size. 100 is where a tab fits whole beside its close chip and the
   category dot's 12px inset: a default title is always said in full. Keep .tab's
   min-width in step. */
let TAB_FLOOR_W=100;
/* A tab narrower than this drops its language tag and keeps its close button for the pointer, see .tab-lang. */
const TAB_TAG_W=140;
/* Scroll state is a MEASUREMENT, never a tab count: four tabs overflow in a narrow window and
   not in a wide one, so asking the pixels is the only version of this that is right at every
   size. EPS absorbs sub-pixel layout, which otherwise leaves an arrow enabled at a hard edge
   that cannot move - Firefox's own widget carries the same guard for the same reason. */
const TAB_SCROLL_EPS=1;
function updateTabOverflow(){
  const bar=$("#tabsBar"), wrap=$("#tabsWrap");
  if(!bar||!wrap) return;
  /* NOTHING here runs while the insert grow is in flight - not the reflow, not the class
     toggle, not the disabled states. The new tab's inter-tab margin lands instantly while
     the widths animate, so for the first frames the strip measures overflowing by a
     transient sliver; the ResizeObserver sees every animated frame, and flipping
     .tabs-over mid-grow pops the arrows in and shoves the whole row sideways, then undoes
     it as the animation catches up. The settle this skips runs when the animation hands
     its inline styles back, against boxes that have stopped moving. */
  if(typeof tabInsertAnimating!=="undefined" && tabInsertAnimating) return;
  const over=bar.scrollWidth-bar.clientWidth>TAB_SCROLL_EPS;
  const changed=wrap.classList.contains("tabs-over")!==over;
  wrap.classList.toggle("tabs-over", over);
  /* Crossing the threshold changes how much room the row has, because the arrows appear or go.
     One more pass settles it - the guard stops at one, because a layout that does not converge
     in a single step is a bug to see rather than to mask, which is the rule applyTabWidths'
     own fixpoint already follows. */
  if(changed && !updateTabOverflow._reflow){
    updateTabOverflow._reflow=true;
    try{ applyTabWidths(); } finally { updateTabOverflow._reflow=false; }
  }
  if(!over) syncTabList();
  const prev=$("#tabsPrev"), next=$("#tabsNext");
  if(prev) prev.disabled=!over || bar.scrollLeft<=TAB_SCROLL_EPS;
  if(next) next.disabled=!over || bar.scrollLeft>=bar.scrollWidth-bar.clientWidth-TAB_SCROLL_EPS;
}
/* Bring a tab fully into view. `nearest` on both axes deliberately: it scrolls the minimum
   needed and does nothing when the tab is already visible, so switching between two tabs that
   both fit never slides the strip - the same restraint the card list's auto-scroll learned. */
function scrollTabIntoView(id){
  const bar=$("#tabsBar"); if(!bar) return;
  /* Not mid-grow. Fired from applyTab's rAF, the reveal measures the strip in its FROM
     state, scrolls by the transient overhang, and unwinds frame by frame as the bar
     outgrows the content. The grow's completion re-runs this against settled boxes. */
  if(typeof tabInsertAnimating!=="undefined" && tabInsertAnimating) return;
  // data-tid, not data-id - drawTabs names it that, and the card list's data-id is a different thing
  const el=bar.querySelector('.tab[data-tid="'+cssEsc(id)+'"]');
  if(!el) return;
  /* Arithmetic on the container rather than scrollIntoView(). drawTabs writes the tab
     widths in a rAF of its own, so the DOM call resolved against unsettled geometry and
     landed one switch LATE - and its behaviour across engines is one more thing to be sure
     of. Two rect reads and a delta are deterministic, force the layout they depend on, and
     do nothing when the tab is already fully visible - the property that keeps switching
     between two visible tabs from sliding the strip. */
  cancelTabScroll();   // a reveal outranks an in-flight arrow press; letting both run tears the strip
  const er=el.getBoundingClientRect(), br=bar.getBoundingClientRect();
  if(er.left<br.left)        bar.scrollLeft-=(br.left-er.left);
  else if(er.right>br.right) bar.scrollLeft+=(er.right-br.right);
  updateTabOverflow();
}
/* ONE rAF ANIMATOR drives every deliberate strip scroll, instead of scrollBy({behavior:
   "smooth"}). Three reasons, each carrying its own scar:
     - the platform smooth scroll is a black box that some Firefox profiles never paint - the
       paint-pump problem, and a scroll animation fires neither transitionrun nor animationstart,
       so the engine's pump never engages for it. An rAF loop IS its own pump.
     - consecutive presses must accumulate from the PENDING target: restarting from the current
       position makes the second press spend itself re-covering the first one's remaining
       distance, which reads as the button going soft.
     - it is cancellable at a defined point, so the reveal-on-switch and the trackpad can take
       over without fighting an in-flight animation - the exact class of race that made
       scrollIntoView land one switch late.
   Ease-out cubic, the app easing's family: all of the speed at the start, so the press
   answers the finger, and the landing is what gets the time. */
let eTabScrollAnim=null;
function cancelTabScroll(){
  if(eTabScrollAnim){ cancelAnimationFrame(eTabScrollAnim.raf); eTabScrollAnim=null; }
}
function animateTabScroll(target){
  const bar=$("#tabsBar"); if(!bar) return;
  target=Math.max(0, Math.min(bar.scrollWidth-bar.clientWidth, target));
  cancelTabScroll();
  const from=bar.scrollLeft, dist=target-from;
  if(Math.abs(dist)<1 || mgReduceMotion()){ bar.scrollLeft=target; return; }
  const DUR=220, ease=x=>1-Math.pow(1-x,3);
  const anim={target, raf:0};
  let t0=null;
  function step(now){
    if(t0===null) t0=now;
    const p=Math.min(1,(now-t0)/DUR);
    bar.scrollLeft=from+dist*ease(p);
    if(p<1 && eTabScrollAnim===anim) anim.raf=requestAnimationFrame(step);
    else if(eTabScrollAnim===anim) eTabScrollAnim=null;
  }
  anim.raf=requestAnimationFrame(step);
  eTabScrollAnim=anim;
}
/* One button press moves by most of a strip, not by a fixed pixel step: the strip is the unit
   the eye reads, and a 20px nudge on a 400px row needs twenty presses. The overlap keeps one
   tab of context across the jump so nothing is skipped unseen. */
function scrollTabsBy(dir){
  const bar=$("#tabsBar"); if(!bar) return;
  const base=eTabScrollAnim ? eTabScrollAnim.target : bar.scrollLeft;
  animateTabScroll(base + dir*Math.max(80, bar.clientWidth-60));
}
function bindTabScroll(){
  const bar=$("#tabsBar"), prev=$("#tabsPrev"), next=$("#tabsNext");
  if(!bar||bindTabScroll._done) return;
  bindTabScroll._done=true;
  if(prev) prev.onclick=()=>scrollTabsBy(-1);
  if(next) next.onclick=()=>scrollTabsBy(1);
  bar.addEventListener("scroll", updateTabOverflow, {passive:true});
  /* A vertical wheel over a horizontal strip scrolls it sideways - the gesture people already
     have for this, and what every browser's own tab bar does. Only when the strip actually
     overflows, so a wheel over a short row still scrolls the page underneath. */
  bar.addEventListener("wheel", e=>{
    if(bar.scrollWidth-bar.clientWidth<=TAB_SCROLL_EPS) return;
    if(Math.abs(e.deltaY)<=Math.abs(e.deltaX)) return;
    e.preventDefault();
    /* deltaMode is not decoration. Firefox notched wheels report LINES (deltaY = ±3,
       mode 1), so the raw value that scrolls a whole notch's worth in Chrome moves this
       strip three pixels there. Pages (mode 2) get the visible strip. */
    let d=e.deltaY;
    if(e.deltaMode===1) d*=24; else if(e.deltaMode===2) d*=bar.clientWidth;
    /* Notch-sized packets ride the animator, and accumulate exactly as the arrows do - three
       quick clicks of a wheel are three steps of one journey, not three restarts. Continuous
       pixel-mode packets (trackpads) write directly: the gesture is already an animation, and
       easing every 2px parcel would put lag between finger and strip. */
    if(Math.abs(d)>=50){
      const base=eTabScrollAnim ? eTabScrollAnim.target : bar.scrollLeft;
      animateTabScroll(base+d);
    } else {
      cancelTabScroll();
      bar.scrollLeft+=d;
    }
  }, {passive:false});
  if(typeof ResizeObserver==="function"){
    const ro=new ResizeObserver(()=>{
      if(typeof tabInsertAnimating!=="undefined" && tabInsertAnimating) return;
      /* The wrap's width changes UNDER the strip with no window resize - the rail docking,
         the wordmark leaving, the Ctrl overlap rung - and a bar holding the width
         computed for the OLD room pushes the + into the row's tools. Re-fit whenever the
         wrap is not the width the last pass produced; the ringing guard is exact:
         applyTabWidths records the wrap width it made, an unchanged re-fit records the
         same number, and the observer goes quiet. */
      const w=$("#tabsWrap");
      if(w && Math.abs(w.clientWidth-(applyTabWidths._wrapW||0))>1) applyTabWidths();
      else updateTabOverflow();
    });
    ro.observe(bar);
    const wrap=$("#tabsWrap"); if(wrap) ro.observe(wrap);
  }
}
/* One measured step, then the staircase's later steps in arithmetic. Flex hands most of a
   shrink back to the other children, and the probe reads that ratio, so the width returned
   is the one the ten-step loop would have stopped on. `from` is the width before the probe. */
function settleBarWidth(from, o0, probed, o1, floor){
  if(!(o0>0.5)) return from;
  const moved=from-probed;
  if(!(moved>0)) return from;
  if(!(o1>0.5)) return probed;
  const alpha=(o0-o1)/moved;
  if(!(alpha>0)) return probed;
  let bw=probed, o=o1;
  for(let i=1;i<10 && o>0.5 && bw>floor;i++){
    const step=Math.ceil(o*1.5);
    const next=Math.max(floor, bw-step);
    if(next===bw) break;
    o-=alpha*(bw-next);
    bw=next;
  }
  return bw;
}
/* The width at which the tab in front reads its whole name beside its X, up to the cap a tab has on a wide window; 0 where
   nothing is laid out. Its tag goes where the equal share `w` is too small for one, as on every tab. */
function frontTabNeed(front, w){
  const span=front && front.querySelector && front.querySelector(".tab-label>span");
  if(!span || typeof document.createRange!=="function") return 0;
  if(w<TAB_TAG_W) front.dataset.narrow=""; else delete front.dataset.narrow;
  const words=document.createRange();
  if(!words || typeof words.selectNodeContents!=="function") return 0;
  words.selectNodeContents(span);
  const text=words.getBoundingClientRect().width;
  return text ? Math.min(210, Math.ceil(front.getBoundingClientRect().width-span.clientWidth+text)+1) : 0;
}
/* What the front tab and each other one get of `room`, `w` being the equal share. A strip that fits takes the front's extra from
   the others, down to what a tab without an X can spare, and never starts to scroll for it; one that scrolls already grows. */
function frontShare(need, w, n, room, margin){
  if(!(need>w)) return [w, w];
  if(n*w+(n-1)*margin>room) return [need, w];
  const rest=n>1 ? Math.min(w, Math.max(TAB_FLOOR_W-16, Math.floor((room-(n-1)*margin-need)/(n-1)))) : w;
  return [Math.max(w, Math.min(need, room-(n-1)*(margin+rest))), rest];
}
function applyTabWidths(){
  const bar=$("#tabsBar");
  const wrap=$("#tabsWrap")||(bar&&bar.parentElement);
  if(!bar||!wrap) return;
  const tabEls=[].slice.call(bar.querySelectorAll(".tab"));
  const n=tabEls.length;
  if(!n) return;
  const shown=applyTabWidths._front;   // read before a nested pass can move it on
  const tabMargin=3;   // .tab margin-right (last tab 0 - see CSS)
  const barPadX=0;     // .tabs-bar has no padding (folder look)
  const add=wrap.querySelector(".tab-add");
  const addW=add?(add.getBoundingClientRect().width+(parseFloat(getComputedStyle(add).marginLeft)||0)):24;   // the rect stops at the border; the margin is the strip's too
  // Space for tabs = wrap minus + (bar no longer flex-shrinks under the +).
  /* The inter-tab margins are NOT subtracted here: every comparison below puts them on
     the other side of the inequality (n*w+margins vs hardAvail), and subtracting them up
     front as "chrome" counts them twice. */
  const margins=(n>0? (n-1)*tabMargin : 0); // last tab margin-right is 0
  /* The ARROWS are chrome too, and cost the row their width exactly as the + does. The
     + must never leave, so its space is reserved always; the arrows' whenever they show.
     Reading the class rather than predicting it keeps this one-directional:
     updateTabOverflow sets it from a measurement at the END of this function, and a
     change there asks for one more pass, which settles - the space is already there. */
  const NAV_W=60;   // 2 x .tabs-nav (20) + .tabs-list-wrap (20) - keep in step with the stylesheet
  /* MEASURE UNDER ZERO PRESSURE. The wrap is flex-basis:auto - content-sized - so reading
     it cold returns an ECHO of whatever bar this function wrote last time; and probing
     with a GIANT bar squeezes every sibling in proportion to what it currently holds, so
     the grant depends on the layout the pass STARTED from - two fixed points per shed
     state, and every decision rule reading the strip flipped between them at rAF speed.
     So ask with NOTHING instead: bar at zero width. No sibling is squeezed - everyone sits
     at natural size - and the zero-pressure layout is UNIQUE, so the measurement cannot
     depend on history. The ceiling is then simply the wrap plus the row's leftover free
     space, both read directly; gaps and paddings are implicit in the geometry rather than
     hand-modelled. Floored, so sub-pixel noise cannot flip a knife edge. One extra reflow
     inside one synchronous pass; nothing paints. */
  /* The CAP breathes with the window: 15% is 210 exactly at the app's own 1400px ceiling,
     so wide screens see no change and narrowing ones watch the tabs ease down in step
     rather than resist and snap. */
  const winW=typeof innerWidth!=="undefined"?innerWidth:(typeof window!=="undefined"&&window.innerWidth)||1280;
  const wCap=Math.min(210, Math.floor(winW*0.15));
  /* THE CAP MAY NEVER UNDERCUT THE FLOOR. Below ~667px the 15% cap falls under TAB_FLOOR_W,
     and a min() applied last let it win: tabs sank beneath the floor and labels truncated
     where the floor promises they never do. Cap first, floor last, and only here - the three
     shares below all pass through this. */
  const boundW=share=>Math.max(TAB_FLOOR_W, Math.min(wCap, share));
  bar.style.transition="";
  /* The probe has a side effect the layout alone does not show: while the bar is momentarily
     at zero width its scroll range is zero, and the browser CLAMPS scrollLeft to 0 -
     permanently, because a later legal range does not restore a clamped position. Every
     drawTabs was therefore silently resetting a scrolled strip (found when drag auto-scroll
     could not hold a position: each swap redrew, each redraw zeroed). The position is STATE,
     not layout; save it across the probe and put it back once the real width is in place. */
  const stash=(typeof drawTabs!=="undefined" && drawTabs._keepScroll!=null)?drawTabs._keepScroll:null;
  const stashEnd=(typeof drawTabs!=="undefined" && drawTabs._keepAtEnd===true);
  if(typeof drawTabs!=="undefined"){ drawTabs._keepScroll=null; drawTabs._keepAtEnd=null; }
  const sl0=(stash!=null)?stash:bar.scrollLeft;   // the pre-wipe reading outranks a possibly-clamped live one
  /* End-anchoring: computed from the stash when there is one, else from the live geometry
     BEFORE the probe distorts it. Not-overflowing counts as NOT at the end - otherwise a
     fitting strip that grows into overflow would leap to the far side instead of letting the
     insert pin stage the reveal. */
  const wasAtEnd=(stash!=null)?stashEnd
    :((bar.scrollWidth-bar.clientWidth>1)&&(sl0>=bar.scrollWidth-bar.clientWidth-1));
  bar.style.flex="0 0 0px"; bar.style.width="0px";
  bar.style.minWidth="0px"; bar.style.maxWidth="0px";
  /* Asked twice when the wordmark moves, so the second answer is the settled one. Valid to
     repeat only because the bar is still at zero: the zero-pressure layout is unique. */
  const askGrant=()=>{
    const rowEl=$(".row")||(wrap&&wrap.parentElement);
    if(!rowEl||typeof rowEl.getBoundingClientRect!=="function") return wrap ? (wrap.clientWidth||800) : 800;
    const rowRect=rowEl.getBoundingClientRect();
    const rowPadR=parseFloat(getComputedStyle(rowEl).paddingRight)||0;
    let lastRight=0;
    const kids=rowEl.children||rowEl.kids||[];
    for(const c of kids){ const r=c.getBoundingClientRect(); if(r.right>lastRight) lastRight=r.right; }
    return Math.floor(wrap.clientWidth+Math.max(0,(rowRect.right-rowPadR)-lastRight));
  };
  let grantW=askGrant();
  /* THE WORDMARK GOES WHEN THE STRIP RUNS OUT OF ROOM, AND IT IS DECIDED HERE, beside the
     arrows rather than in the shed a second later. Deciding the arrows first published a
     scrolling strip on a grant about to grow by the wordmark: the arrows appeared, the shed
     took the name when the insert animation ended, and the arrows left again - 56 frames of
     it. ASKED WITH THE WORDMARK SHOWN whatever is on screen, since its own width is what the
     strip would gain; a live reading fits, hands it back, stops fitting, and rings. */
  const wmW=typeof hooks.shedWordmarkW==="function" ? hooks.shedWordmarkW() : 0;
  const wasTight=document.body.classList.contains("strip-tight");
  let shedOwn=null;
  if(wmW>0){
    const floorNeed=n*TAB_FLOOR_W+(n>0?(n-1)*tabMargin:0)+barPadX;
    const shown=(grantW-(wasTight?wmW:0))-addW;
    const tight=wasTight ? shown<floorNeed+8 : shown<floorNeed;   // 8px back, as the rungs use
    if(tight!==wasTight){
      /* Taken BEFORE the toggle and played at the foot, once the arrows have been decided too:
         the two are one movement or they are two events. */
      if(!hooks.shedHolding()) shedOwn=hooks.shedSnap();
      document.body.classList.toggle("strip-tight",tight);
      grantW=askGrant();
    }
  }
  /* Published for the shed algorithm: the GRANT is the strip's potential room, and it is
     the only honest thing to hold against the covenant. The wrap's clientWidth is merely
     current CONTENT - two capped tabs in a maximized window measure ~294px while the row
     would grant 500+ - and holding content against the covenant vetoes legitimate returns
     whenever few tabs keep the content small. Room available, not room used. */
  applyTabWidths._grantW=grantW;
  /* TWO-PHASE, ARROWS DECIDED BY ARITHMETIC ALONE. Phase one assumes no arrows and asks
     whether the content fits the room; only if it cannot is the room recomputed with the
     arrow slots reserved. The decision consults content versus grant - both pure functions
     of (viewport, shed state, tab count) - and never the arrows' current visibility, which
     is a RESULT of this computation and must not be an input to it. */
  const availNoNav=Math.max(0, grantW-addW);
  const wNoNav=boundW(Math.floor((availNoNav-margins)/n));
  const fitsNoNav=(n*wNoNav+margins+barPadX)<=availNoNav;
  const hardAvail=fitsNoNav ? availNoNav : Math.max(0, availNoNav-NAV_W);
  const preferAvail=hardAvail;
  /* THE FLOOR IS WHERE SHRINKING STOPS AND SCROLLING STARTS. Tabs still narrow as the
     window narrows - that part stays. At the floor, everything that does not fit is
     reached by scrolling, instead of being squeezed unreadable or clipped off the end. */
  /* The margins come out of the share, not off the total: nothing squeezes any more, so a
     share computed from the raw width overflows by exactly the margin total and the
     arrows appear a whole tab before they are needed. */
  const w=boundW(Math.floor((preferAvail-margins)/n));
  /* Content first, then the row's own limit. When the content is wider than the row the bar
     takes the full available width and scrolls inside it; when it is narrower the bar shrinks
     to the content so the + button still sits immediately after the last tab rather than
     floating at the end of an empty strip. */
  const front=tabEls.find(el=>el.classList && el.classList.contains("on"));
  const need=frontTabNeed(front, w);
  const widths=(el, x)=>{
    el.style.flex="0 0 "+x+"px";
    el.style.width=x+"px";
    el.style.maxWidth=x+"px";
    el.style.minWidth=x+"px";
  };
  const [lead, rest]=frontShare(need, w, n, preferAvail, tabMargin);
  const contentW=lead+(n-1)*rest+margins+barPadX;
  const barW=Math.min(contentW, hardAvail);
  bar.style.flex="0 0 "+barW+"px";
  bar.style.width=barW+"px";
  bar.style.minWidth=barW+"px";
  bar.style.maxWidth=barW+"px";
  tabEls.forEach(el=>widths(el, el===front ? lead : rest));
  bar.scrollLeft=sl0;   /* first restore - the staircase below reads geometry and must not read
                           it at the probe's clamped zero; the FINAL restore comes after
                           the staircase, because shrinking the bar grows the scroll range
                           and a position restored before that lands short of the end by
                           exactly the correction. */
  updateTabOverflow();
  /* THE PROBE'S GRANT IS OPTIMISTIC BY A HAIR; the settled geometry gets the last word.
     Flex distributes shortage in proportion to basis, so the ceiling ask pulls slightly
     more out of the siblings than the real, smaller request will hold - the + ends a few
     px outside the wrap. After the real write, read where the LAST piece of chrome
     landed and take any overhang straight off the bar. Tabs keep their widths (a
     narrower bar is simply more scrolling); _wrapW records the corrected state, which
     keeps the ResizeObserver quiet. */
  const listWrap=typeof wrap.querySelector==="function"?wrap.querySelector("#tabsListWrap"):null;
  const lastChrome=(listWrap && wrap.classList.contains("tabs-over") && listWrap.getBoundingClientRect().width>0)?listWrap:add;
  if(lastChrome){
    let bw=barW;
    const o0=lastChrome.getBoundingClientRect().right-wrap.getBoundingClientRect().right;
    if(o0>0.5){
      const probed=Math.max(40, bw-Math.ceil(o0*1.5));
      if(probed<bw){
        bw=probed;
        bar.style.flex="0 0 "+bw+"px"; bar.style.width=bw+"px";
        bar.style.minWidth=bw+"px";    bar.style.maxWidth=bw+"px";
        const o1=lastChrome.getBoundingClientRect().right-wrap.getBoundingClientRect().right;
        const settled=settleBarWidth(barW, o0, probed, o1, 40);
        if(settled!==bw){
          bw=settled;
          bar.style.flex="0 0 "+bw+"px"; bar.style.width=bw+"px";
          bar.style.minWidth=bw+"px";    bar.style.maxWidth=bw+"px";
        }
      }
    }
    if(bw!==barW) updateTabOverflow();
    /* THE SHARE ANSWERS TO THE SETTLED BAR. The tab widths above were computed against the
       probe's optimistic grant; when the staircase takes the bar down to the room the row
       actually kept, tabs sized for the bigger room leave the strip scrolling a handful of
       oversized tabs. One corrective re-share against the final bar: floor-bounded, so it
       either fits outright or sits honestly at the floor and scrolls only the floor's own
       overflow. */
    if(bw<contentW-1){
      const w2=boundW(Math.floor((bw-margins-barPadX)/n));
      const [lead2, rest2]=frontShare(need, w2, n, bw-barPadX, tabMargin);
      if(lead2<lead || rest2<rest){
        tabEls.forEach(el=>widths(el, el===front ? lead2 : rest2));
        updateTabOverflow();
      }
    }
  }
  /* The last word on the scroll position, against the FINAL geometry. A strip that was at its
     end goes to the NEW end - scrollWidth self-clamps to the maximum, wherever the redraw and
     the staircase moved it. Anything else restores the number, clamped by the browser. */
  bar.scrollLeft=wasAtEnd ? bar.scrollWidth : sl0;
  /* A tab newly in front, or one the widening pushed past the strip's edge, is brought into view with its X. */
  if(need){
    const key=front.dataset.tid||front.dataset.sid||"", f=front.getBoundingClientRect(), b=bar.getBoundingClientRect();
    const come=key!==shown;
    if(f.right>b.right+0.5 && (come || f.left<b.right)) bar.scrollLeft+=Math.ceil(f.right-b.right);
    else if(come && f.left<b.left-0.5) bar.scrollLeft-=Math.ceil(b.left-f.left);
    applyTabWidths._front=key;
  }
  updateTabOverflow();
  // What this pass made of the wrap - the ResizeObserver in bindTabScroll compares against it.
  applyTabWidths._wrapW=wrap.clientWidth;
  if(shedOwn) hooks.shedAnimate(shedOwn);
}

/** Tab labels: the whole name, always. What will not fit is faded off by the sweep that
 *  cuts every other line in the app, and the tooltip carries what the fade took. */
function fitTabLabels(){
  const bar=$("#tabsBar");
  if(!bar) return;
  /* Not while a tab is growing in. drawTabs() schedules one of these on the next frame, which
     lands mid-animation and measures boxes still moving, fitting every label to a half-width
     tab. The fit is already done for the FINISHED widths by the synchronous call inside
     drawTabs; nothing changes until the boxes stop. animateTabInsert() clears the flag and
     calls this once at the end. */
  if(tabInsertAnimating) return;
  const tabEls=[].slice.call(bar.querySelectorAll(".tab"));
  if(!tabEls.length) return;

  const rows=[];
  tabEls.forEach((el,i)=>{
    const idx=tabs.findIndex(x=>x.id===el.dataset.tid);
    const ti=idx>=0?idx:i;
    /* `tb`, not `t`: t() is the translation function, and a local of that name breaks
       every translated string in the same scope rather than the line that declares it. */
    const tb=idx>=0?tabs[idx]:null;
    /* A screen tab has data-sid and no conversation row. tabLabel would number it. */
    let name;
    if(el.dataset&&el.dataset.sid){
      const def=getScreenDef(el.dataset.sid);
      name=def&&typeof def.title==="function"?def.title()
        :(el.dataset.sid==="maintenance"?t("Maintenance"):el.dataset.sid);
    }else name=tabLabel(tb, ti);
    const span=el.querySelector(".tab-label>span");
    if(!span) return;
    if(span.textContent!==name) span.textContent=name;
    rows.push({el:el,span:span,name:name});
  });
  // The names stand first: the front tab is sized by its own.
  applyTabWidths();

  /* Below 140px a tab has no room for a tag and a close button together: CSS reads this mark, and every width is
     read before any mark is written. The front tab's mark is applyTabWidths' own: it is wider than the share it is judged by. */
  const others=tabEls.filter(el=>!(el.classList && el.classList.contains("on")));
  const wides=others.map(el=>el.getBoundingClientRect().width);
  others.forEach((el,i)=>{
    if(wides[i]<TAB_TAG_W) el.dataset.narrow=""; else delete el.dataset.narrow;
  });
  /* Every name written before any is measured: a read between two writes lays the strip out
     again for each tab, which is the rule writePillCounts follows for the same reason. */
  for(let i=0;i<rows.length;i++){
    const r=rows[i];
    markTabName(r.el,r.span,r.name);
    watchTabName(r.el);
  }
}
/* The name's fade and, for a conversation, the tooltip that says a faded name whole: it has nowhere else to be read. */
function markTabName(el,span,name){
  const c=cutSides(span);
  applyCut(span,c);
  el.title=el.dataset && el.dataset.sid ? name
    : (c.l||c.r ? name+" · " : "")+t("Click to switch, or drag to reorder");
}
/* A narrow tab's close button comes and goes with the pointer and the keyboard, and takes its room from the name, which
   no strip pass sees: the name is measured again, a frame on, once the button stands or has gone. */
function watchTabName(el){
  if(el.eCutSeen || !el.addEventListener || typeof requestAnimationFrame!=="function") return;
  el.eCutSeen=true;
  const again=()=>requestAnimationFrame(()=>{
    const span=el.querySelector(".tab-label>span");
    if(el.dataset.narrow!==undefined && span) markTabName(el,span,span.textContent);
  });
  ["pointerenter","pointerleave","focusin","focusout"].forEach(type=>el.addEventListener(type,again));
}
/* One swatch per filtered category, in the order they were picked: one paints the dot its
   own hue flat, several blend across it. No filter at all returns nothing - the dot falls
   back to white, because the tab is showing everything and no hue is truer than any other. */
function tabAccentSlots(list){
  const c=(list||[]).filter(Boolean);
  return c.map(id=>catSlot(id)).filter(n=>n>=0);
}
/* The first category travels as data-ec, through the same [data-ec] -> --ecat plumbing
   the pills and cards already use, so nothing here knows what colour it is. The rest can't:
   a gradient is one value built from many, so it is composed here - still out of the same
   --e-c* tokens, so the themes keep control of the actual colours. */
function paintTabAccent(el,list){
  const n=tabAccentSlots(list);
  delete el.dataset.ec;
  el.style.removeProperty("--tab-accent-img");
  if(n.length>=1) el.dataset.ec=String(n[0]);
  if(n.length>1){
    el.style.setProperty("--tab-accent-img",
      "linear-gradient(90deg,"+n.map(i=>"var(--e-c"+i+")").join(",")+")");
  }
}
function syncTabAccent(){
  document.querySelectorAll(".tab").forEach(el=>{
    /* The SELECTED tab's filter lives in `cats`, not in its stored object: that copy is only
       written back when the tab is saved, so reading it here would show the previous state
       until something else triggered a save. Every other tab has nothing live to read and
       its stored cats are exactly right. */
    let list;
    if(el.classList.contains("on")){
      list=(typeof cats!=="undefined"&&cats)?cats:[];
    }else{
      const tb=(typeof tabs!=="undefined"&&tabs)?tabs.find(x=>x.id===el.dataset.tid):null;
      list=(tb&&Array.isArray(tb.cats))?tb.cats:[];
    }
    paintTabAccent(el,list);
  });
}
/* drawPills and drawTabs are wrappers and the Core functions do the drawing, which is
   drawIntentRail's shape: an accent follows every redraw of either bar, and an early return
   inside a Core must not skip it. The wrapping is a declaration rather than an assignment to
   the name, because an imported binding cannot be assigned. */
function drawPills(){ const r=hooks.drawPillsCore.apply(this,arguments); syncTabAccent(); return r; }
function drawTabs(){ const r=drawTabsCore.apply(this,arguments); syncTabAccent(); syncTabBeads(); return r; }
function drawTabsCore(){
  const bar=$("#tabsBar");
  if(!bar) return;
  /* Stash the scroll BEFORE the wipe. The innerHTML rebuild leaves the bar briefly holding
     children at their stylesheet widths, and if those happen to fit inside the bar's stale
     inline width, the first layout in that window clamps scrollLeft to 0 - before
     applyTabWidths' own preservation can read it. With the stash, closing the last tab
     from the far end restores the old maximum, the browser clamps it to the NEW maximum,
     and the strip lands scrolled all the way right with the new last tab whole. */
  drawTabs._keepScroll=bar.scrollLeft;
  /* AND whether that position meant "at the end" - because the end is a PLACE, not a
     number. A redraw can legitimately move the maximum (closing a tab shrinks content; a
     shed step returning the wordmark narrows the wrap), and a preserved NUMBER then
     lands short of the moved end by exactly the delta. A strip that was at its end stays
     at its end. */
  drawTabs._keepAtEnd=(bar.scrollWidth-bar.clientWidth>1)&&(bar.scrollLeft>=bar.scrollWidth-bar.clientWidth-1);
  bar.innerHTML="";
  const curScreen = typeof screenOn !== "undefined" ? screenOn : null;
  const screenList = typeof screens !== "undefined" && Array.isArray(screens) ? screens : [];
  const order = typeof getTabOrder === "function" ? getTabOrder() : (tabs || []).map(tb => tb.id).concat(screenList);
  const onLabKey = (e, lab, fn) => {
    if(e.target && e.target.tagName==="INPUT") return;
    if(e.ctrlKey||e.altKey||e.metaKey||e.shiftKey) return;
    if(e.key!=="Enter" && e.key!==" ") return;
    if(e.key===" " && !focusRingOn(lab)) return;
    e.preventDefault(); e.stopPropagation();
    if(e.repeat) return;
    fn();
  };
  order.forEach(id => {
    if (screenList.includes(id)) {
      const sid = id;
      const b=document.createElement("div"), on=sid===curScreen;
      b.className="tab screen"
        +(on?" on":"")
        +(tabDrag&&tabDrag.moved&&tabDrag.key===sid?" dragging":"");
      b.dataset.sid=sid;
      const def=typeof getScreenDef === "function" ? getScreenDef(sid) : null;
      const name=def&&typeof def.title==="function"?def.title():(sid==="maintenance"?t("Maintenance"):sid);
      b.title=name;
      const lab=document.createElement("span");
      lab.className="tab-label";
      lab.setAttribute("role","tab");
      lab.setAttribute("aria-selected",on?"true":"false");
      lab.tabIndex=0;
      lab.setAttribute("aria-label",name);
      lab.onkeydown=e=>onLabKey(e,lab,()=>{ if(typeof frontScreenTab === "function") frontScreenTab(sid); });
      const labViz=document.createElement("span");
      labViz.textContent=name;
      lab.appendChild(labViz);
      const x=document.createElement("button");
      x.type="button";
      x.className="tab-x";
      x.title=t("Close tab");
      x.setAttribute("aria-label", t("Close tab"));
      x.innerHTML=ICON_TAB_X;
      x.onclick=e=>{
        e.stopPropagation();
        if(typeof closeScreenTab === "function") closeScreenTab(sid);
      };
      b.appendChild(lab);
      b.appendChild(x);
      b.onpointerdown=e=>{
        if(e.pointerType==="touch") return;
        if(e.button!==0) return;
        if(e.target.closest && e.target.closest(".tab-x")) return;
        tabSuppressClick=false;
        tabDrag={key:sid,x:e.clientX,y:e.clientY,moved:false};
      };
      b.onmousedown=e=>{ if(e.button===1) e.preventDefault(); };
      b.onauxclick=e=>{
        if(e.button===1){
          e.preventDefault();
          if(typeof closeScreenTab === "function") closeScreenTab(sid);
        }
      };
      b.onclick=e=>{
        if(tabSuppressClick){ tabSuppressClick=false; return; }
        if(e.target.closest && e.target.closest(".tab-x")) return;
        if(typeof frontScreenTab === "function") frontScreenTab(sid);
      };
      bar.appendChild(b);
    } else {
      const tb = (tabs || []).find(x => x.id === id);
      if (!tb) return;
      const on=!curScreen && tb.id===activeTabId;
      const b=document.createElement("div");
      b.className="tab"
        +(on?" on":"")
        +(tabDrag&&tabDrag.moved&&tabDrag.key===tb.id?" dragging":"");
      b.dataset.tid=tb.id;
      b.title=t("Click to switch, or drag to reorder");
      const lab=document.createElement("span");
      lab.className="tab-label";
      lab.setAttribute("role","tab");
      lab.setAttribute("aria-selected",on?"true":"false");
      const name=tabLabel(tb);
      lab.tabIndex=0;
      lab.setAttribute("aria-label",name);
      lab.onkeydown=e=>onLabKey(e,lab,()=>switchTab(tb.id));
      lab.onfocus=()=>scrollTabIntoView(tb.id);
      if (typeof editingTabId !== "undefined" && editingTabId === tb.id) {
        const inp = document.createElement("input");
        inp.type = "text";
        inp.className = "tab-rename-input";
        inp.value = (tb.customName != null && tb.customName !== "") ? tb.customName : "";
        inp.placeholder = t("Tab name");
        inp.setAttribute("aria-label", t("Tab name"));
        inp.autocomplete = "off";
        inp.spellcheck = false;
        inp.onkeydown = e => {
          if (e.key === "Enter") {
            e.preventDefault();
            e.stopPropagation();
            if (typeof finishTabRename === "function") finishTabRename(tb.id, inp.value);
          } else if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            if (typeof cancelTabRename === "function") cancelTabRename(tb.id);
          }
        };
        inp.onblur = () => {
          if (typeof editingTabId !== "undefined" && editingTabId === tb.id) {
            if (typeof finishTabRename === "function") finishTabRename(tb.id, inp.value);
          }
        };
        inp.onpointerdown = e => e.stopPropagation();
        inp.onmousedown = e => e.stopPropagation();
        inp.onclick = e => e.stopPropagation();
        lab.appendChild(inp);
        if (typeof requestAnimationFrame === "function") {
          requestAnimationFrame(() => {
            try { inp.focus(); inp.select(); } catch(_) {}
          });
        }
      } else {
        const labViz=document.createElement("span");
        labViz.textContent=name;
        lab.appendChild(labViz);
      }
      const x=document.createElement("button");
      x.type="button";
      x.className="tab-x";
      x.title=t(tabs.length===1?"Clear tab fields":"Close tab");
      x.setAttribute("aria-label", t(tabs.length===1?"Clear tab":"Close tab"));
      x.innerHTML=ICON_TAB_X;
      x.onclick=e=>closeTab(tb.id,e);
      const tl=document.createElement("span");
      tl.className="tab-lang";
      tl.setAttribute("aria-hidden","true");
      tl.textContent=tabLangText(tb);
      [lab,
        tl, /* plant:tab-lang-tag (this line draws it) */
        x].forEach(c=>b.appendChild(c));
      b.onpointerdown=e=>{
        if(e.pointerType==="touch") return;   // taps are taps - see the rail rows for the story
        if(e.button!==0) return;
        if(e.target.closest && e.target.closest(".tab-x")) return;
        tabSuppressClick=false;
        tabDrag={key:tb.id,x:e.clientX,y:e.clientY,moved:false};
      };
      b.onclick=e=>{
        if(tabSuppressClick){ tabSuppressClick=false; return; }
        if(e.target.closest && e.target.closest(".tab-x")) return;
        switchTab(tb.id);
      };
      /* The middle button closes the conversation as its x does; its press is kept from starting the
         page's own scrolling by drag. */
      b.onmousedown=e=>{ if(e.button===1) e.preventDefault(); };
      b.onauxclick=e=>{ if(e.button===1) closeTab(tb.id,e); };
      bar.appendChild(b);
    }
  });
  const wrap=$("#tabsWrap")||bar.parentElement;
  // Rebuild + outside .tabs-bar so overflow:hidden never clips it when tabs are at min-width
  if(wrap){
    wrap.querySelectorAll(".tab-add").forEach(el=>el.remove());
    const add=document.createElement("button");
    add.type="button";
    add.className="tab-add";
    add.title=tabAddTitle();
    add.setAttribute("aria-label",t("Add tab"));
    add.innerHTML='<span class="tab-add-mark">'+ICON_TAB_ADD+'</span>';
    /* Never disabled: the + is the one control that must always work - see addTab(). */
    add.onclick=()=>addTab();
    const listWrap=typeof wrap.querySelector==="function"?wrap.querySelector("#tabsListWrap"):null;
    if(listWrap && typeof wrap.insertBefore==="function") wrap.insertBefore(add,listWrap);
    else wrap.appendChild(add);
  }
  bindTabScroll();
  // Measure after layout; rAF covers first paint / flex settling
  fitTabLabels();
  requestAnimationFrame(fitTabLabels);
  // NOT because tab count decides anything - the covenant is a constant, and opening a tab
  // must never move header furniture. This re-ask exists because a redraw can land after a
  // width change the debounced resize pass has not yet absorbed; on unchanged inputs the
  // sync is a pure no-op. Coalesced, so a burst of redraws costs one pass.
  if(typeof scheduleHeaderSync==="function") scheduleHeaderSync();
  if(typeof syncTabList==="function") syncTabList();
}
let beforeTabListOpen=null;
/** Register callback run before the tab-list menu opens (closes sibling popovers). */
function wireTabListBeforeOpen(fn){ beforeTabListOpen=fn; }
function screenRowIcon(sid){
  return sxIcon(sid==="settings"?"general":sid==="manage"?"cards":"data");
}
/** Render open screen and conversation tabs into #tabsListMenu in strip order. */
function drawTabList(preserveFocus){
  const menu=$("#tabsListMenu"), rowsBox=$("#tabsListRows"), head=$("#tabsListHead");
  if(!menu||!rowsBox) return;
  if(head) head.textContent=t("Open tabs");
  const cur=typeof document!=="undefined"?document.activeElement:null;
  const hadFocus=!menu.hidden && cur && (menu.contains(cur)||cur===menu);
  const prevRow=hadFocus && cur.closest?cur.closest(".tabs-list-row"):null;
  const oldRows=[].slice.call(rowsBox.querySelectorAll(".tabs-list-row"));
  const prevIdx=prevRow?oldRows.indexOf(prevRow):-1;
  rowsBox.innerHTML="";
  const curScreen=typeof screenOn!=="undefined"?screenOn:null;
  const screenList=typeof screens!=="undefined"&&Array.isArray(screens)?screens:[];
  const order=typeof getTabOrder==="function"?getTabOrder():(tabs||[]).map(tb=>tb.id).concat(screenList);
  const checkSvg='<svg class="ic tabs-list-check" viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path d="M4.8 10.4 8.3 13.9 15.2 6.6"/></svg>';
  order.forEach(id=>{
    const isScr=screenList.includes(id);
    const tb=isScr?null:(tabs||[]).find(x=>x.id===id);
    if(!isScr && !tb) return;
    const ti=isScr?-1:tabs.findIndex(x=>x.id===id);
    const on=isScr?(id===curScreen):(!curScreen && tb.id===activeTabId);
    const def=isScr?(typeof getScreenDef==="function"?getScreenDef(id):null):null;
    const name=isScr?(def&&typeof def.title==="function"?def.title():(id==="maintenance"?t("Maintenance"):id)):tabLabel(tb,ti>=0?ti:0);
    const row=document.createElement("div");
    row.className="tabs-list-row"+(on?" on":"");
    row.setAttribute("role","none");
    const item=document.createElement("button");
    item.type="button";
    item.className="tabs-list-item";
    item.setAttribute("role","menuitem");
    if(isScr) item.dataset.sid=id; else item.dataset.tid=tb.id;
    if(on) item.setAttribute("aria-current","true");
    if(isScr){
      const hold=document.createElement("span");
      hold.innerHTML=screenRowIcon(id);
      if(hold.firstChild) item.appendChild(hold.firstChild);
    }else{
      const dot=document.createElement("span");
      dot.className="tabs-list-dot";
      dot.setAttribute("aria-hidden","true");
      paintTabAccent(dot, on?(typeof cats!=="undefined"&&cats?cats:[]):(tb.cats||[]));
      item.appendChild(dot);
    }
    const label=document.createElement("span");
    label.className="tabs-list-name";
    if(!isScr) label.setAttribute("data-i18n-skip","");
    label.textContent=name;
    item.appendChild(label);
    if(!isScr){
      // The same tag as the strip's, after the name, so a row says its chat's language too.
      const tl=document.createElement("span");
      tl.className="tab-lang";
      tl.setAttribute("aria-hidden","true");
      tl.textContent=tabLangText(tb);
      item.appendChild(tl);
    }
    if(on){
      const hold=document.createElement("span");
      hold.innerHTML=checkSvg;
      if(hold.firstChild) item.appendChild(hold.firstChild);
    }
    item.onclick=()=>{
      closeTabList(false);
      if(isScr){ if(typeof frontScreenTab==="function") frontScreenTab(id); }
      else switchTab(tb.id);
    };
    row.appendChild(item);
    if(!isScr){
      const x=document.createElement("button");
      x.type="button";
      x.className="tabs-list-x";
      x.title=t(tabs.length===1?"Clear tab fields":"Close tab");
      x.setAttribute("aria-label",t(tabs.length===1?"Clear tab":"Close tab")+": "+name);
      x.innerHTML=ICON_TAB_X;
      x.onclick=ev=>{ ev.stopPropagation(); ev.preventDefault(); closeTab(tb.id,ev); };
      row.appendChild(x);
    }
    rowsBox.appendChild(row);
  });
  if(preserveFocus && hadFocus && !menu.hidden){
    const keysMode=typeof document!=="undefined" && document.documentElement && document.documentElement.dataset
      && document.documentElement.dataset.hand==="keys";
    const items=[].slice.call(rowsBox.querySelectorAll(".tabs-list-item"));
    const target=(keysMode && items.length)
      ?(prevIdx>=0?items[Math.min(prevIdx,items.length-1)]:(rowsBox.querySelector(".tabs-list-row.on .tabs-list-item")||items[0]))
      :menu;
    if(target && typeof target.focus==="function") try{ target.focus({preventScroll:true}); }catch(_){ target.focus(); }
  }
}
// The menu hangs from its button's right edge: where the button stands too far left, it moves right by what the window would cut.
function placeTabList(m){
  m.style.right="";
  const over=8-m.getBoundingClientRect().left;
  if(over>0) m.style.right=-Math.ceil(over)+"px";
}
/** Keep #tabsListMenu synchronised with strip overflow and open tabs. */
function syncTabList(){
  const m=$("#tabsListMenu"), wrap=$("#tabsWrap");
  if(!m||m.hidden) return;
  if(!wrap||!wrap.classList.contains("tabs-over")){ closeTabList(false); return; } // plant:tab-list-overflow
  drawTabList(true);
  placeTabList(m);
}
/** Open the all-open-tabs menu; keyboard opens with focus on the active tab row. */
function openTabList(byKey){
  const m=$("#tabsListMenu"), b=$("#tabsListBtn"), wrap=$("#tabsWrap");
  if(!m||!b||!wrap||!wrap.classList.contains("tabs-over")) return;
  if(beforeTabListOpen) beforeTabListOpen();
  drawTabList(false);
  m.hidden=false;
  placeTabList(m);
  b.classList.add("on");
  b.setAttribute("aria-expanded","true");
  const activeItem=m.querySelector(".tabs-list-row.on .tabs-list-item");
  const target=activeItem||m.querySelector(".tabs-list-item");
  if(target && typeof target.scrollIntoView==="function") try{ target.scrollIntoView({block:"nearest"}); }catch(_){}
  const f=byKey?(target||m):m;
  if(f && typeof f.focus==="function") try{ f.focus({preventScroll:true}); }catch(_){ f.focus(); }
}
/** Shut the all-open-tabs menu, returning focus to #tabsListBtn when asked. */
function closeTabList(giveFocus){
  const m=$("#tabsListMenu"), b=$("#tabsListBtn"), wrap=$("#tabsWrap");
  if(!m||m.hidden) return;
  const cur=typeof document!=="undefined"?document.activeElement:null;
  const had=cur && (m.contains(cur)||cur===m);
  m.hidden=true;
  if(b){ b.classList.remove("on"); b.setAttribute("aria-expanded","false"); }
  if(giveFocus){
    if(b && wrap && wrap.classList.contains("tabs-over") && typeof b.focus==="function"){
      try{ b.focus({preventScroll:true}); }catch(_){ b.focus(); }
    }
  }else if(had && cur && typeof cur.blur==="function"){
    cur.blur();
  }
}
// Re-fit tab labels when the window (or bar) width changes - names and their stubs
// Document-level listeners: drawTabs rebuilds nodes mid-drag
/* The swap test, shared by the pointermove handler and the edge auto-scroll loop below. Client
   coordinates against live layout throughout, which is what lets it keep working while the
   strip scrolls under the pointer. */
function tabDragCheck(cx,cy){
  if(!tabDrag||!tabDrag.moved) return;
  if(Date.now()-tabSwapLock<120) return;
  const under=document.elementFromPoint(cx,cy);
  const t=under&&under.closest?under.closest(".tab[data-tid], .tab[data-sid]"):null;
  if(!t) return;
  const targetKey=t.dataset.tid || t.dataset.sid;
  if(!targetKey||targetKey===tabDrag.key) return;
  const order=typeof getTabOrder === "function" ? getTabOrder() : tabs.map(x=>x.id);
  const from=order.indexOf(tabDrag.key);
  const to=order.indexOf(targetKey);
  if(from<0||to<0||from===to) return;
  // Swap once the pointer reaches ~1/4 into the other tab (not the far edge alone).
  const rect=t.getBoundingClientRect();
  const q=rect.width*0.25;
  if(from<to && cx<rect.left+q) return;          // dragging right: past left quarter
  if(from>to && cx>rect.right-q) return;         // dragging left: past right quarter
  tabSwapLock=Date.now();
  moveTab(from,to);
}
/* EDGE AUTO-SCROLL. Once the strip scrolls, a drag target can be BEHIND the aperture -
   elementFromPoint at the edge returns the arrow or the wall, and the drag stalls with no
   way to reach a hidden tab. So a drag held near either edge of the bar scrolls it, faster
   the deeper into the zone, exactly as every browser's own strip does.
   The loop re-runs the swap test with the pointer's LAST position each frame: the strip
   moving under a stationary pointer changes what is under it, and without the re-test
   autoscroll carries the drag past its target until the hand moves again. */
function tabDragAutoScroll(){
  if(!tabDrag||!tabDrag.moved) return;
  const bar=$("#tabsBar");
  if(bar && tabDrag.cx!=null){
    const br=bar.getBoundingClientRect(), ZONE=28;
    let v=0;
    if(tabDrag.cx<br.left+ZONE)       v=-Math.min(12, 3+(br.left+ZONE-tabDrag.cx)/4);
    else if(tabDrag.cx>br.right-ZONE) v= Math.min(12, 3+(tabDrag.cx-(br.right-ZONE))/4);
    if(v){
      cancelTabScroll();               // an arrow press must not fight the drag
      bar.scrollLeft+=v;
      /* Check even when the strip is pinned at its end and the assignment moved nothing: the
         pointer is parked over a real target there, and gating the check on scroll
         movement leaves the drag stalled one tab short of the far edge. The swap lock
         already bounds the rate. */
      tabDragCheck(tabDrag.cx, tabDrag.cy);
    }
  }
  requestAnimationFrame(tabDragAutoScroll);
}
function wireTabDrag(){
  addEventListener("pointermove",e=>{
    if(!tabDrag) return;
    if(!tabDrag.moved){
      if(Math.abs(e.clientX-tabDrag.x)+Math.abs(e.clientY-tabDrag.y)<5) return;
      tabDrag.moved=true;
      document.documentElement.classList.add("tabdrag");
      const bar=$("#tabsBar");
      const el=bar && (bar.querySelector('.tab[data-tid="'+tabDrag.key+'"]') || bar.querySelector('.tab[data-sid="'+tabDrag.key+'"]'));
      if(el) el.classList.add("dragging");
      requestAnimationFrame(tabDragAutoScroll);
    }
    tabDrag.cx=e.clientX; tabDrag.cy=e.clientY;
    tabDragCheck(e.clientX,e.clientY);
  },{passive:true});
  addEventListener("pointerup",endTabDrag);
  addEventListener("pointercancel",endTabDrag);
}
function initTabs(){
  if(!loadTabSession()){
    const t=blankTab();
    // Seed first tab from legacy single-session storage (one-time migration)
    try{
      if(lsGet("ePax")) t.pax=lsGet("ePax");
      if(lsGet("eWho")) t.who=lsGet("eWho");
    }catch(_){}
    tabs=[t];
    activeTabId=t.id;
  }
  wirePaxBlur();
  const cur=tabs.find(x=>x.id===activeTabId)||tabs[0];
  applyTab(cur);
  saveTabSession();
  activeHeard();
  // Once per page: the desk may start again in place, and a second listener would save twice.
  if(!tabSaveWired){ tabSaveWired=true; addEventListener("beforeunload", saveTabSession); }
  wireTypingSave();
}
let tabSaveWired=false;

export {
  saveTabSession,
  giveTypingDue,
  dropTyping,
  tabSessionPayload,
  scheduleTabSave,
  noteActive,
  activeHeard,
  activeWords,
  sayLive,
  stepTab,
  switchTab,
  addTab,
  closeActiveTab,
  escCloseAllTabsStep,
  escapeLadderStep,
  applyTabWidths,
  settleBarWidth,
  fitTabLabels,
  drawPills,
  drawTabs,
  wireTabDrag,
  initTabs,
  tabPathStep,
  setTabBeads,
  tabBeadsHtml,
  syncTabBeads,
  tabPathNow,
  watchTabPath,
  TAB_KEY,
  tabs,
  snapshotActiveTab,
  tabHasWork,
  getActiveTabId,
  tabSaveTimer,
  tabInsertAnimating,
  tabLabel, TAB_FLOOR_W, reopenClosedTab, closeAllTabs, dropConversations, closeAllScreenTabs, escapeHeld, escapeHoldBegins, escapeHoldYielded, askClose, betweenConversations, closeTabById, closeOtherTabs, closedTabCount, activeConv, activeTabName, withConversation, forThisConversation, frontConversation, stepConversation,
  beginTabRename, finishTabRename, cancelTabRename, clearTabRename, moveTab, getTabOrder, tabOrder,
  drawTabList, syncTabList, openTabList, closeTabList, wireTabListBeforeOpen
};
