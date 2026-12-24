import { colMode, colCount } from "./columns.js";
import { loadShortcuts, formatActionChord } from "./shortcuts.js";
import { scStopCapture, wireShortcutsList, shortcutsShown, scFold, scCaptureId } from "./shortcuts-list.js";
import { lsGet, lsPut, nsGet, nsKey, eDeskFileShown, eSaveWhy, eLayer, eNsFor, E_NS } from "./storage.js";
import { findCard, baseCard, cardTitle } from "./card-model.js";
import { cardCounts } from "./app-state.js";
import { intentIdxOfId } from "./intent-id.js";
import { intentNavName } from "./intent-text.js";
import { CATS, CONTENT_LANGS, intentFieldKey } from "./content-model.js";
import { CAT_LABELS_PL } from "./icons.js";
import { markCut } from "./cut-text.js";
import { listKept, catalogShownName } from "./catalog-file.js";
import { catalogStoreRefusal } from "./catalog.js";
import { drawPills, drawTabs } from "./tabs.js";
import { UI_LANGS, uiLang, offerUndo, t, toast, toastRefusal, unsavedWords, dateWords, editionDay, counted, translateTree, hugDottedGround } from "./ui-lang.js";
import { setUiLang } from "./repaint.js";
import { applyDefaultRailWidth, applyStoredRailWidth, railLocked, rebuildRailMQ, syncRailLayout, toggleRailLock } from "./rail-panel.js";
import { esc } from "./esc.js";
import { themeChoice, applyTheme } from "./theme.js";
import { syncStill } from "./motion.js";
import { render } from "./render.js";
import { applyUiLang } from "./repaint.js";
import { syncLayoutPrefs } from "./pills-box.js";
import { rereadCollapsed } from "./collapse.js";
import { applyStoredFactsSize } from "./facts.js";
import { agentName, accountAddress, typeAgentName, agentNameNote, markAgentNameNoteSeen } from "./agent.js";
import { eHost, eCatalogFiles, eAskOnce, eSizeState, eSizeSet, eSizeShow, E_AI_OFF_KEY, eAiOn, eAiSet, eAiRelease, eAiModel, eAiFacts, eAiBroken, eTellAi } from "./host.js";
import { armSearch, clearSearchMeaning } from "./search-meaning.js";
import { hooks } from "./hooks.js";
import { lapseNote, moveHeldNote, keptApartNotes, relayElsewhereNote, heldOffTeam, teamLeads, teamNameOf, teamTitle, teamPolicySaid, relayDesk, forgetTeamLead, onJoinPainted, keepsOwnCatalog } from "./team-join.js";
import { pack, BASE_CATS } from "./pack.js";
import { openScreenTab, registerScreen, screenFindChanged, screenOn, screens } from "./screen-tabs.js";
import { aboutPageHtml } from "./about.js";
import { openUpdatePage, updateAbout } from "./update-offer.js";
import { accOpen } from "./dialog.js";
import { E_VERSION } from "./env.js";
import { sxIcon } from "./sx-icons.js";
import { flowColumns, focusKey, focusSame, originOf } from "./dom.js";
import { orgModel, orgRanks, orgWhy, syncOrgMark } from "./org-model.js";
import { rewordState, rewordSwitchSet } from "./card-reword.js";
import { SIGNIN_NAMES, signinCheckWords, signinNow, signinShown, signinParts, signinSay, signinNoSeat, signinTold, signinActsHtml, signinWhen, signinProvidersHtml, signinIdentHtml, signinInvitedLine, signinLeavesSaid, signinInviteJoinHtml, signinOwnHeading, signinOwnLine, signinOwnJoinHtml, signinAgainLine, signinAgainHtml, signinOwnHtml, signinInviteHeading, signinJoinRefusedNow, signinJoinRefusedHtml, signinJoinWaitWords, signinChoosingNow, signinDoorsHtml, signinDoorRefusedNow,
  signinAct, signinStart, signinOnChange, signinPreviewHtml, signinLinkHtml, signinLinkSelect, signinManaged, signinKeepsAccount, signoutTabsWords,
  signinCapHolds, signinStranded, signinStrandedWords, signinWaiting, signinWaitingWords, signinUnread, syncNow, syncLine, syncState, syncStateWords, syncSet, syncOnChange, syncOpened, syncWantsSignin,
  firstSigninOpenNow, deskDoorState, deskDoorLines, deskSeatShort, buyOffered, doorDay, signinPaid, paidOverWords, signinCopy, signinCopied } from "./signin.js";
import { hangBubble } from "./bubble.js";

/* THE SETTINGS SCREEN, a screen tab. Opening it shows every section on one page, under its name,
   in columns that fill the width. Choosing a section shows that section alone: Appearance and Layout
   keep their rows beside a small desk drawn from this page's own tokens, and every other section lays
   its rows out side by side. One test decides what belongs: would you set it once and forget it?
   Anything touched weekly is a Menu item or a header control. The locks live here, hide/show does not.
   A section is listed only while it holds a row, so no page is ever empty. */
/* THE HOTKEY THAT BRINGS THE REPLIES OVER ANY WINDOW, where the host has one. The shell holds it,
   so the row asks the shell what is held, and a new combination is tried there before the desk
   stores it: absent is the shell's default, empty is off. */
const E_HOTKEY_KEY="eHotkey";
let hkListening=false;
function hotkeyHost(){
  const h=eHost();
  return (h && typeof h.hotkeyState==="function" && typeof h.setHotkey==="function") ? h : null;
}
function hotkeyState(){
  const h=hotkeyHost();
  let st=null;
  try{ st=h && h.hotkeyState(); }catch(e){ st=null; }
  return {accel:String(st&&st.accel||""), taken:!!(st&&st.taken), desktop:!!(st&&st.desktop), def:String(st&&st.def||""), door:String(st&&st.door||HOTKEY_DOOR)};
}
/* The command a shortcut of the system's own calls where the desktop lets no program set one, as the shell hands it with the
   state (an AppImage's own path), else this; a command, never translated. */
const HOTKEY_DOOR="etiuda --pick";
/* The row's note: where the desktop refused, how to set the shortcut in the system, over the command (shown with it);
   where another program holds the combination, to choose another; else what the row does. */
function hotkeyNoteSay(st){
  if(st.desktop) return t("This desktop does not let programs set their own shortcuts, so {KEYS} could not be set. A shortcut can be set in the system Settings, under Keyboard, View and Customize Shortcuts, Custom Shortcuts, then Add Shortcut, with this command:").split("{KEYS}").join(hotkeyLabel(st.accel)); /* plant:hotkey-desktop-say */
  return st.taken ? t("Another program uses this combination. Choose another.") : t("Opens Quick replies over any program");
}
function hotkeyLabel(accel){ return accel ? String(accel).split("+").map(k=>k==="Control"?"Ctrl":k).join("+") : t("none"); }
/* The combination a keydown names, in the host's own spelling, or null for a modifier alone or a key
   the host does not take. The Windows key is named so that the host can refuse it by name. */
function hotkeyFromEvent(e){
  const c=String(e.code||"");
  const key=/^Key[A-Z]$/.test(c) ? c.slice(3) : /^Digit[0-9]$/.test(c) ? c.slice(5)
    : /^F([1-9]|1[0-9]|2[0-4])$/.test(c) ? c : c==="Space" ? "Space" : "";
  if(!key) return null;
  return [e.metaKey&&"Super", e.ctrlKey&&"Control", e.altKey&&"Alt", e.shiftKey&&"Shift", key].filter(Boolean).join("+");
}
function hotkeyWhy(why,accel){
  const k=hotkeyLabel(accel);
  const says=why==="taken" ? t("{KEYS} is used by another program. Choose another combination.")
    : why==="used" ? t("Browsers and chat tools use most combinations like {KEYS}. Ctrl+Shift with Space or a function key is free.")
    : why==="altgr" ? t("{KEYS} types accented letters on many keyboards. Ctrl+Shift with Space or a function key is free.")
    : why==="bare" ? t("{KEYS} alone is needed for typing. Add Ctrl or Alt.")
    : why==="system" ? t("Windows reserves {KEYS}. Ctrl+Shift with Space or a function key is free.")
    : t("Etiuda Desk takes a letter, a digit, Space or a function key, with Ctrl, Alt or Shift.");
  return says.split("{KEYS}").join(k);
}
function hotkeyRowHtml(){
  if(!hotkeyHost()) return "";
  const st=hotkeyState();
  return '<div class="sc-list sc-two"><div class="sc-row" id="setHotkeyRow" data-row="hotkey"><div class="sc-label">'
    +esc(t("Quick replies"))
    +'<small id="setHotkeyNote">'+esc(hotkeyNoteSay(st))+'</small>'
    +'<div class="sgn-code" id="setHotkeyDoor"'+(st.desktop?'':' hidden')+'><code>'+esc(st.door)+'</code>'
    +'<button type="button" class="btn sgn-copy" id="setHotkeyCopy"><span>'+esc(t("Copy"))+'</span><span>'+esc(t("Copied"))+'</span></button></div>'
    +'</div><div class="sc-binds"><button type="button" class="sc-bind sc-long'+(st.accel?"":" sc-empty")+'" id="setHotkey"'
    +' style="flex-basis:100%" title="'+esc(t("Click, then press the new combination"))+'">'
    +esc(hotkeyLabel(st.accel))+'</button></div></div></div>';
}
/* `now` is a combination just held, which the desk may not have finished storing yet. */
function syncHotkeyRow(box,now){
  if(!box) return;
  const b=box.querySelector("#setHotkey"), note=box.querySelector("#setHotkeyNote"), door=box.querySelector("#setHotkeyDoor");
  if(!b) return;
  const st=typeof now==="string" ? {accel:now, taken:false, desktop:false} : hotkeyState();
  b.classList.toggle("listening",hkListening);
  b.classList.toggle("sc-empty",!hkListening && !st.accel);
  b.textContent=hkListening ? t("Press keys…") : hotkeyLabel(st.accel);
  if(note) note.textContent=hotkeyNoteSay(st);
  if(door) door.hidden=!st.desktop;
  hugDottedGround(box);
}
function hotkeyListen(box,on,now){
  hkListening=!!on;
  const h=hotkeyHost();
  try{ if(h && typeof h.pauseHotkey==="function") h.pauseHotkey(hkListening); }catch(e){}
  syncHotkeyRow(box,now);
}
/* Tried in the host first, stored only once it is held: `accel` absent is the default, "" is off. */
function hotkeyTry(box,accel,said){
  const h=hotkeyHost();
  const want=accel==null ? hotkeyState().def : accel;
  if(want==="Control+Shift+M" || accel==="Control+Shift+M"){
    toast(hotkeyWhy("used",want));
    hotkeyListen(box,false);
    return;
  }
  const was=hotkeyState().accel;
  Promise.resolve(h.setHotkey(want)).then(r=>{
    /* The desktop's refusal is said by the row itself, with the command beside it. */
    if(!(r && r.ok)){ if(!(r && r.why==="desktop")) toast(hotkeyWhy(r&&r.why,want)); return undefined; }
    /* Held and not saved, the combination that was saved is held again. */
    if(!rowSaved("hotkey", lsPut({[E_HOTKEY_KEY]: accel==null ? null : accel}))) return Promise.resolve(h.setHotkey(was)).then(()=>undefined);
    toast(said);
    return want;
  }).catch(()=>undefined).then(now=>hotkeyListen(box,false,now));
}
function wireHotkeyRow(box){
  const b=box.querySelector("#setHotkey"), c=box.querySelector("#setHotkeyCopy");
  if(!b || !hotkeyHost()) return;
  if(c) c.onclick=()=>signinCopy(hotkeyState().door).then(ok=>{ if(ok) signinCopied(c); });
  b.onclick=()=>{
    hotkeyListen(box,true);
    toast(t("Press the new combination (Esc to cancel, Backspace for the default, Delete for none)"));
  };
  b.onblur=()=>{ if(hkListening) hotkeyListen(box,false); };
  /* The row's own keys, stopped here so the dialog's Escape and every shortcut stay out of it. */
  b.addEventListener("keydown",e=>{
    if(!hkListening) return;
    e.preventDefault(); e.stopPropagation();
    if(e.key==="Escape"){ hotkeyListen(box,false); return; }
    if(e.key==="Backspace"){ hotkeyTry(box,null,t("Back to the default")); return; }
    if(e.key==="Delete"){ hotkeyTry(box,"",t("The hotkey is off")); return; }
    const accel=hotkeyFromEvent(e);
    if(!accel) return;
    hotkeyTry(box,accel,t("Saved {KEY}").replace("{KEY}",hotkeyLabel(accel)));
  });
}
/* What the lead's head says of when, shown as a day where it is one: an edition stamp, an ISO date or time, or "20 September 2026"; any other text as it is. */
function headDay(s){
  const d=editionDay(s);
  if(d!==String(s) || !/^(\d{4}-\d\d-\d\d[T ]\d\d:\d\d|\d{1,2} \p{L}+ \d{4})/u.test(String(s))) return d;
  return dateWords(String(s)) || String(s);
}
function teamHeadNote(h){
  const said=t("Newest revision {E}, published {WHEN}. Team message: {AGE}.")
    .split("{E}").join(headDay(h.edition)).split("{WHEN}").join(headDay(h.published)).split("{AGE}").join(dateWords(h.t,{time:true}));
  let others=(h.editions||[]).filter(e=>e.catalog!==h.catalog);
  others=others.filter(e=>e.newer); /* plant:head-newer */
  if(!others.length) return said;
  /* The copywriter's words: one other in a sentence of its own, more after a colon, so Polish needs no plural forms. */
  return said+" "+(others.length===1?t("Another catalog of the team has a newer revision."):t("Other catalogs of the team with a newer revision: {N}.").split("{N}").join(String(others.length)));
}
/* A team as Settings shows it: the lead's name and Leave this team.
   Machine policy would undo a leave, so the button is not offered where it names the lead. The button wears danger, the same class as Delete: the leave destroys the pin, the
   sealed keys and bars the team once its Undo has lapsed. The head, where the shell has one, is a note under the
   name: the newest edition, when it was published, how old the news is, and how many of the team's other catalogs
   have an edition newer than this desk has loaded. It never disables a control. A listed catalog with no edition yet says that this desk waits for the lead's first edition. */
function teamOtherLeadNote(){
  const v=signinNow(), c=v && v.managed ? v.managed.contact : "";
  return c ? t("Your organisation has assigned this computer to a different team leader. Contact: {CONTACT}.").split("{CONTACT}").join(c)
    : t("Your organisation has assigned this computer to a different team leader. Contact your IT department.");
}
function teamRowHtml(l,status){
  const notes=[l.removed?(heldOffTeam()===l.team?"":t("This team no longer includes this desk.")):status,
    l.otherLead?teamOtherLeadNote() /* plant:other-lead-words */
    :l.policy?t("The organisation's IT sets this desk's team."):""];
  if(l.head) notes.push(teamHeadNote(l.head)); /* plant:head-show */
  if(l.awaitsEdition) notes.push(keepsOwnCatalog() ? t("No revision is published for this team yet. When the first one is published, Etiuda Desk will ask whether to load it.")
    : t("No revision is published for this team yet. The first opens here automatically."));
  if(l.lapse) notes.push(lapseNote(l.lapse)); /* plant:lapse-row */
  if(l.moveHeld) notes.push(moveHeldNote(l.moveHeld)); /* plant:move-held-words */
  notes.push(...keptApartNotes(l)); /* plant:kept-apart-shown */
  /* The shell's push socket is down on this network while its asks are answered. */
  if(l.asking) notes.push({text:t("On this network the team's updates arrive about once a minute, not live."),
    tip:t("This network blocks the live connection. Etiuda Desk checks for updates about once a minute instead.")});
  if(l.relayElsewhere) notes.push(relayElsewhereNote(l)); /* plant:elsewhere-row */
  /* A team with its own name carries its lead beside it; one never renamed is named "{LEAD}'s team". */
  const named=teamNameOf(l);
  if(named && l.lead) notes.unshift(t("Led by {LEAD}").split("{LEAD}").join(l.lead)); /* plant:team-name-lead */
  return '<div class="set-row"><div class="set-label">'+(named?'<span data-i18n-skip>'+esc(named)+'</span>':esc(teamTitle(l)))
    +notes.filter(Boolean).map(n=>typeof n==="object"?'<small title="'+esc(n.tip)+'">'+esc(n.text)+'</small>':'<small>'+esc(n)+'</small>').join("")+'</div><div class="set-ctl" data-team-row>'
    +(l.policy||l.waiting?'':'<button type="button" class="btn danger" data-leave-team="'+esc(l.team)+'">'+esc(t("Leave this team"))+'</button>')
    +'</div></div>';
}
/* Leave this team is one click, the person's own. The pin, the sealed keys and the bar stay until the
   offer lapses; Undo leaves the desk as it still is. The shell's leave, the one it is today, runs when
   the offer ends without Undo, and the screen is drawn again where it is open. Where the shell tells the service of it
   (`leavesAll`), the account leaves on all its computers, and the offer says so. A second click while the
   offer stands does not start another: the offer already on screen is the way back. */
let leaveHold="";
function leaveThisTeam(team, from){
  team=String(team||"");
  if(!team || leaveHold) return;
  leaveHold=team;
  const drop=()=>{ if(leaveHold===team) leaveHold=""; };
  const repaint=()=>{ if(document.getElementById("setBody")) paintSettings(); };
  const l=teamLeads().find(x=>x.team===team);
  offerUndo(l && l.leavesAll ? "This account will leave the team on all its computers. The team's catalogs stay on them, with no new revisions."
    : "This desk will leave the team. Its catalogs stay here, with no new revisions.", ()=>{ drop(); repaint(); }, ()=>{
    if(leaveHold!==team) return;
    leaveHold="";
    /* The shell leaves no team whose catalog it could not keep, and a leave it never answered is not done either. */
    forgetTeamLead(team, repaint).then(v=>{
      if(v && !v.refused) return;
      const why=v && v.refused==="kept" ? catalogStoreRefusal(eDeskFileShown())+" " : "";
      toastRefusal(why+t("This desk has not left the team."));
    });
  }, from);
}
function wireTeamRows(box){
  box.querySelectorAll("[data-leave-team]").forEach(b=>{
    b.onclick=()=>leaveThisTeam(b.getAttribute("data-leave-team"), originOf(b));
  });
}
/* The row hint says what the setting IS; the option tip says what THIS choice DOES, which is the half a
   two-word button cannot carry. */
/* `fixed` draws every choice disabled, for a setting machine policy holds. */
function seg(name,opts,cur,fixed){
  return '<div class="seg set-seg" data-seg="'+name+'" data-n="'+opts.length+'">'+
    opts.map(o=>'<button type="button" data-val="'+esc(o.v)+'"'+(fixed?' disabled':'')+
      (o.tip?' title="'+esc(o.tip)+'"':'')+(o.v===cur||o.cls?' class="'+[o.v===cur?'on':'',o.cls||''].filter(Boolean).join(' ')+'"':'')+'>'+esc(o.t)+'</button>').join("")+
    '</div>';
}
function onoff(name,on,tipOn,tipOff,fixed){
  return seg(name,[{v:"off",t:t("Off"),tip:tipOff},{v:"on",t:t("On"),tip:tipOn}],on?"on":"off",fixed);
}
/* A row is {key, icon, title, hint, ctl}, or {key, html} where its markup is drawn elsewhere; the search
   reads a row's title and hint, or the words of its markup. */
/* `off` marks a row that only works on a team, drawn greyed and inert on a desk with none: the row keeps its box and its stored
   value, and its title says why. */
function row(key,icon,title,hint,ctl,off,tip){ return {key, icon, title, hint:hint||"", ctl, off:!!off, tip:tip||""}; }
function rowHtml(r){
  if(r.html!=null) return r.html;
  return '<div class="set-row'+(r.off?' team-off':'')+'" data-row="'+esc(r.key)+'"'+(r.off?teamOffTitle():r.tip?' title="'+esc(r.tip)+'"':'')+'>'+sxIcon(r.icon)+'<div class="set-label">'
    +(r.dot?'<span class="door-seat-dot" aria-hidden="true"></span>':'')+esc(r.title)
    +(r.hintHtml!=null?'<small>'+r.hintHtml+'</small>':r.hint?'<small>'+esc(r.hint)+'</small>':'')+'</div><div class="set-ctl">'+r.ctl+'</div></div>';
}
function rowWords(r){
  if(r.html!=null) return String(r.html).replace(/<[^>]*>/g," ").replace(/&#39;/g,"'").replace(/&quot;/g,'"').replace(/&amp;/g,"&");
  return r.title+" "+r.hint;
}

/* The starting and closing rows exist only where the shell can apply them. A browser, and a host
   stub that only knows the hotkey, keeps General as the name and the language. */
function closeHost(){
  const h=eHost();
  return (h && typeof h.setClosePolicy==="function" && typeof h.setLoginItem==="function" && typeof h.loginItemState==="function") ? h : null;
}
/* ACCOUNT (board 980): the person's own name, and the sign-in where a provider is offered. The identity card is not a row; the rows
   after it are Settings' own, so search finds them by their labels. With no provider offered and nobody signed in, the name alone. */
/* A MANAGED COMPUTER'S LINE (decision 49): who decides, the seat it gave where one is held, and on a shared computer that another may sign in. */
function accountManagedHtml(v, inCard){
  if(!signinManaged(v) || signinUnread(v)) return "";
  /* Signed in, who gave the seat is said on the first tile, so the card keeps only what a shared computer adds. */
  const held=v.signedIn && v.seat==="held" && !inCard, shared=v.managed.shared, c=v.managed.contact;
  if(inCard && !shared) return "";
  const closed=!v.signedIn && !v.offered.length; /* plant:managed-closed-line */
  const line=[held ? t("Your organisation gave this account its seat on this desk. Its IT department decides who uses Etiuda here, and with which account.") : "",
    closed ? (c ? t("Sign-in is not available on this computer. Contact: {CONTACT}.").split("{CONTACT}").join(c)
      : t("Sign-in is not available on this computer. The organisation's IT department decides this.")) : "",
    shared ? t("A shared computer: another person may sign in here, with an account of your organisation.") : ""].filter(Boolean).join(" ");
  return '<p class="sgn-say" data-signin-managed><b>'+esc(t("Managed by your organisation."))+'</b>'+(line?'<span>'+esc(line)+'</span>':'')+'</p>';
}
const ICON_LOCK='<svg class="ic" viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path class="tt-a" stroke-width="1.92" d="M7.26 8.43V6.09A2.74 2.74 0 0 1 12.74 6.09V8.43"/><rect x="4.14" y="8.83" width="11.73" height="7.82" rx="1.17"/></svg>';
/* Whose accounts the pinned provider takes, one of three that hold: the tenant's, any work account, or those the organisation allows. */
function signinHeldTo(m){
  const line=m.tenant ? t("{PROVIDER} · work accounts of the organisation") : !m.personal ? t("{PROVIDER} · work accounts") /* plant:held-to */
    : t("{PROVIDER} · accounts the organisation allows");
  return line.split("{PROVIDER}").join(SIGNIN_NAMES[m.provider]);
}
/* A value machine policy holds: the value as text and the lock, with no control, so nothing looks pressable. */
function lockedHtml(value){
  return '<span class="sgn-val">'+esc(value)+'</span><span class="sgn-lock">'+ICON_LOCK+esc(t("Set by your organisation"))+'</span>';
}
function accountCardHtml(v, you){
  /* Machine policy has not answered: the card says the desk waits for it, and offers nothing to sign in with. */
  if(signinWaiting(v)){ const s=signinWaitingWords(v); return '<div class="sgn-top col"><p class="sgn-say" data-signin-waiting><b>'+esc(s[0])+'</b><span>'+esc(s[1])+'</span></p></div>'; } /* plant:card-waiting */
  /* The desk's key not kept by a non-persistent profile (section 12): the card says so and offers nothing that would make a new desk. */
  if(signinStranded(v)){ const s=signinStrandedWords(v); return '<div class="sgn-top col"><p class="sgn-say" data-signin-stranded><b>'+esc(s[0])+'</b><span>'+esc(s[1])+'</span></p></div>'; }
  const p=signinParts(v), choosing=signinChoosingNow();
  if(v.signedIn && !choosing){
    const keeps=signinKeepsAccount(v), managed=signinManaged(v), address=accountAddress();
    /* The address and the provider on one line under the name. A managed computer offers no other account. */
    let h='<div class="sgn-top"><div class="sgn-top-row">'+signinIdentHtml({initial:p.initial, picture:p.picture, name:p.name, sub:(address && p.sub ? address+" · " : "")+p.sub, off:p.off})
      +(keeps ? '' : '<span class="sgn-acts">'+(managed ? '' : '<button type="button" class="btn" data-signin-act="another">'+esc(t("Use another account"))+'</button>') /* plant:card-keeps */ /* plant:card-managed-another */
      +'<button type="button" class="btn" data-signin-act="out">'+esc(signinCheckWords("out", t("Sign out")))+'</button></span>')+'</div>'+accountManagedHtml(v, true);
    /* A press that failed is said first, as the door says it; a renewal's refusal where no fresh sign-in is asked. */
    const told=signinTold(v), say=s=>'<p class="sgn-say"><b>'+esc(s[0])+'</b><span>'+esc(s[1])+'</span></p>';
    if(told && told.kind==="pressed") h+=say(told.say)+signinActsHtml(told.acts);
    if(v.refused==="replaced") h+=say(signinSay("replaced", v))+signinProvidersHtml(v.offered, true);
    else if(v.ask) h+=say(signinSay("ask", v))+signinProvidersHtml(v.offered, true);
    else if(told && told.kind!=="pressed") h+=say(told.say)+(told.providers ? signinProvidersHtml(v.offered, true) : "");
    /* Linux with no keyring: the sign-in holds for this run and each renewal asks again (shell/main.js keyringAbsent). */
    if(v.noKeyring) h+='<p class="sgn-cap" data-signin-unkept>'+esc(t("No keyring is open on this computer, so the sign-in is not kept and each renewal asks for it again.")+" "+t("Installing or unlocking GNOME Keyring or KDE Wallet, then reopening Etiuda Desk, keeps it."))+'</p>'; /* plant:account-unkept */
    const tabsLine=keeps ? "" : signoutTabsWords();
    if(tabsLine) h+='<p class="sgn-cap sgn-under" data-signout-tabs>'+esc(tabsLine)+'</p>';
    if(you) h+='<div class="sgn-you">'+you+'</div>';
    return h+'</div>';
  }
  let h='<div class="sgn-top col">';
  if(v.busy){
    const prov=SIGNIN_NAMES[v.busy]||"Microsoft";
    h+=signinIdentHtml({initial:"", name:t("Finish signing in in the browser"),
      sub:t("The {PROVIDER} sign-in page is open in the browser. Etiuda Desk completes the sign-in once the account is chosen there.").split("{PROVIDER}").join(prov)})
      +'<span class="sgn-acts">'
      +(v.link ? '<button type="button" class="btn" data-signin-act="again">'+esc(t("Open the browser again"))+'</button>' : '') /* plant:card-waiting-again */
      +'<button type="button" class="btn" data-signin-act="stop">'+esc(t("Cancel"))+'</button></span>'+signinPreviewHtml(v)+signinLinkHtml(v.link);
    return h+'</div>';
  }
  const failed=v.said && v.said!=="signin-done" && v.said!=="signin-cancelled" && !v.signedIn;
  if(failed){ const s=signinSay(v.said, v); h+=signinIdentHtml({initial:"", name:s[0], sub:s[1]}); }
  else h+=signinIdentHtml({initial:"", name:t("Not signed in"), sub:""});
  h+=accountManagedHtml(v);
  if(v.outOwed) h+='<p class="sgn-cap" data-signin-out-owed>'+esc(v.outStale ? t("Signed out. This computer's clock is more than five minutes wrong. Correcting it completes the sign-out.") /* plant:out-stale */
    : t("Signed out."))+'</p>';
  if(v.offered.length) h+='<div>'+(v.said==="signin-preview" ? "" : signinPreviewHtml(v))+signinProvidersHtml(v.offered, true)
    +(signinCapHolds(v) ? '<p class="sgn-cap">'+esc(t("Microsoft: a work, school or personal account. Google: a Workspace or personal account."))+'</p>' : '') /* plant:card-cap */
    +'<p class="sgn-cap">'+esc(t("This desk signs in with a Microsoft or Google account to hold its seat. The sign-in is checked at etiuda.dev. The licence service keeps the account's name, address and picture. The licence's owner and administrators, and the leader of a team this account joins or asks to join, see all three. Other team leaders and people on the same team see the name only."))+'</p></div>'; /* plant:account-privacy-full */
  if(choosing && v.signedIn) h+='<span class="sgn-acts"><button type="button" class="btn" data-signin-act="keep">'+esc(t("Cancel"))+'</button></span>';
  return h+'</div>';
}
/* Buy, where the shell names an order page (shell/main.js orderAddress); the shell builds the address, so the page names none. */
/* The service's word that the account's licence is paid by a subscription (board 1020): Buy is then the subscription's portal, never a second
   order. The shell builds the address and names it only where the provider gave one; the page learns a yes or no (shell/main.js signinViewOf). */
function buyPays(v){ return !!(v && v.signedIn && v.buy && v.buy.pays); }
const PAY_NAMES={stripe:"Stripe", paddle:"Paddle"};
function payName(p){ return PAY_NAMES[p] || ""; }
function buyPaysRow(v){
  const p=v.buy.pays, who=payName(p.provider);
  if(p.previousOwner){
    const now=v.now||Date.now(), d=signinPaid(p, p.until, now), ds=deskDoorState(v);
    if(d.grace && ds.state==="working" && ds.seatOn==="own" && ds.grace) return null; /* the seat's own tile says it */
    return row("buy","forward",t("This account's licence"),d.grace ? paidOverWords(p.until, now)
      : t("The licence is paid until {DATE}, on the previous owner's account.").split("{DATE}").join(doorDay(d.paid, now)),""); /* words: the designer's */
  }
  return p.portal
    ? row("buy","forward",t("This account's licence"),t("This account already pays for a licence, so this opens its subscription at {PROVIDER}, where seats for team members are added.").split("{PROVIDER}").join(who), /* words: the copywriter's */
      '<button type="button" class="btn" data-e-open="buy">'+esc(t("Add seats…"))+'</button>')
    : row("buy","forward",t("This account's licence"),t("This account already pays for a licence, so a second one cannot be bought."),"");
}
/* A payment the service holds naming the account, newest, one line by its kind. The title is a placeholder (the copywriter gave the lines only). */
const PAY_HELD_LINES={
  "already-pays":"A second payment from this account, of {DATE}, is held: the licence it already pays for takes more seats at {PROVIDER} instead, and the second payment is refunded.",
  "managed":"A payment from this account, of {DATE}, is under manual review, because its organisation already holds a licence. It will be refunded or attached to that licence.",
  "review":"A payment from this account, of {DATE}, is under manual review. It will be refunded or attached to a licence.",
  "pending":"{PROVIDER} has not yet confirmed the payment of {DATE}. The licence starts once it does."
};
function payHeldRow(h){
  const line=PAY_HELD_LINES[h.kind];
  if(!line) return null;
  return row("payment","forward",t("Payment") /* words: placeholder */,t(line).split("{DATE}").join(dateWords(h.at)).split("{PROVIDER}").join(payName(h.provider)),"");
}
function buyRow(v){
  if(buyPays(v)) return buyPaysRow(v);
  return row("buy","forward",t("This account's licence"),v.signedIn ? t("The order page opens in the browser, and the licence bought there is this account's.")
    : t("A licence is bought for the signed-in account. Sign in first."),
    '<button type="button" class="btn" data-e-open="buy">'+esc(t("Buy"))+'</button>');
}
const acctFill=(s,k,v)=>String(s).split(k).join(v);
/* WHAT THIS ACCOUNT GIVES: three tiles, each a glyph, a label and a value: Etiuda on this computer (the licence or the trial and its date, or
   who gave it on a managed computer), Computers (how many of the account's three, where the service counts them, else the rule) and Team. */
function accountGivesTile(v, ds){
  const val=x=>'<span class="sgn-val">'+esc(x)+'</span>', day=at=>at ? doorDay(at, ds.now) : "", join=pair=>pair.filter(Boolean).join(" ");
  const label=t("Etiuda Desk on this computer");
  const managed=(signinManaged(v) && !signinUnread(v)) || v.licenceManaged;
  if(v.refused==="trial-full") return row("seat","app",label,join(signinSay("trial-full", v)),""); /* plant:gives-trial-full */
  if(signinNoSeat(v)) return row("seat","app",label,managed
    ? t("Signed in. No seat is free on the organisation's licence. Access begins automatically when one is free.")
    : t("Signed in. Access begins automatically when a seat on the licence is free."),"");
  if(ds.state==="ended"){ const r=row("seat","app",label,join(deskDoorLines(ds)),""); r.dot=true; return r; } /* plant:account-seat-dot */
  if(ds.state==="working"){ /* plant:account-seat-state */
    if(ds.grace) return row("seat","app",label,join(managed ? [t("Your organisation gave this account its licence and decides who uses Etiuda on this computer."),deskDoorLines(ds)[1]] : deskDoorLines(ds)),
      !managed && deskSeatShort(ds) ? val(deskSeatShort(ds)) : ""); /* the paid time over, the licence's end still ahead */
    if(managed) return row("seat","app",label,t("Your organisation gave this account its licence and decides who uses Etiuda on this computer."),""); /* plant:gives-managed */
    const lines=deskDoorLines(ds), asks=ds.waitingOnLead ? lines[1] : "";
    if(ds.seatOn==="trial") return row("seat","app",label,asks,val(acctFill(t("Trial, until {DATE}"),"{DATE}",day(ds.deskEnd)))); /* plant:gives-trial */
    if(ds.seatOn==="team") return row("seat","app",label,asks,val(acctFill(t("Team's licence, until {ENDS}"),"{ENDS}",day(ds.paid)))); /* plant:gives-team */
    if(ds.seatOn==="own" && !ds.ends) return row("seat","app",label,asks,val(t("Licence")));
    if(ds.seatOn==="own") return row("seat","app",label,asks,val(acctFill(t("Licence paid until {ENDS}"),"{ENDS}",day(ds.paid)))); /* plant:gives-own */
    const short=deskSeatShort(ds);
    return row("seat","app",label,short ? lines[1] : join(lines),short ? val(short) : "");
  }
  if(v.seat==="none") return row("seat","app",label,join(signinSay("nolicence", v)),"");
  if(v.seat==="lapsed") return row("seat","app",label,join(signinSay("lapsed", v)),"");
  return row("seat","app",label,"","");
}
function accountComputersTile(v){
  const c=v.computers;
  return row("computers","computers",t("Computers with Desk"),"",'<span class="sgn-val">'+esc(c ? acctFill(acctFill(t("{N} of {OF}"),"{N}",String(c.held)),"{OF}",String(c.of)) : t("Up to three"))+'</span>',false,t("A fourth computer takes the place of the one unused longest.")); /* plant:computers-tile */
}
function accountTeamTile(v, p){
  const val=x=>'<span class="sgn-val">'+esc(x)+'</span>';
  /* A press at a door the shell refused is said on the team's tile, where it was pressed. */
  const doorSaid=signinDoorRefusedNow() ? signinSay(signinDoorRefusedNow()==="keyring" ? "keyring-team" : "door", v).join(" ").trim() : "";
  /* A team's own name is the lead's text, never a key of the words table, so a language switch leaves it as typed. */
  /* A team with no name of its own is already named by its lead ("{LEAD}'s team"), so the lead is not said again. */
  if(p.team) return row("team","people",t("Team"),doorSaid,
    p.team.name ? '<span class="sgn-val">'+(p.team.lead ? t("{TEAM}, led by {LEAD}") : "{TEAM}").split("{TEAM}").map(x=>esc(acctFill(x,"{LEAD}",p.team.lead))).join('<span data-i18n-skip>'+esc(p.teamName)+'</span>')+'</span>' /* plant:account-name-skip */
      : val(p.teamName));
  if(v.doors.length && v.seat==="held") return row("team","people",t("Team"),doorSaid||t("This licence has a team. If the team leader has accepted this account before, a request to join adds this computer as soon as the team leader's Studio receives it. Otherwise the team leader can send an invitation."),signinDoorsHtml(v.doors));
  if(v.joinWait) return row("team","people",t("Team"),signinJoinWaitWords(v).join(" "),"");
  /* A managed computer is told how its organisation admits it, whether or not it holds a seat. */
  if(signinManaged(v) && !signinUnread(v)) return row("team","people",t("Team"),doorSaid||(keepsOwnCatalog() ? t("No team has accepted this account yet. Once a team leader accepts it, Etiuda Desk asks whether to load the team's catalog.")
    : t("No team has accepted this account yet. The catalog opens automatically once a team leader accepts it.")) /* plant:no-team-managed */,"");
  if(v.seat==="held") return row("team","people",t("Team"),doorSaid||t("No team yet. Etiuda Desk works with the catalogs on this computer."),""); /* plant:account-desk-only */
  return row("team","people",t("Team"),doorSaid||t("A team leader can invite this account by its email address. The invitation appears here."),"");
}
function accountGroups(){
  /* NO LINE UNDER THE NAME: the placeholder names the field and the cards show what the name does. */
  const name=row("name","user",t("Name customers see"),"",'<input type="text" id="setAgentName" autocomplete="off" spellcheck="false"'
    +' placeholder="'+esc(t("first name"))+'" value="'+esc(agentName())+'">');
  const v=signinNow(), groups=[];
  const stranded=signinStranded(v) && !signinWaiting(v);
  const card=signinShown(v) || signinManaged(v); /* plant:account-managed-closed */
  /* Signed in, the name stands inside the identity card, under who is signed in. */
  const named=card && !stranded && v.signedIn && !signinChoosingNow(); /* plant:account-name-card */
  if(card) groups.push(named ? {rows:[name], within:inner=>accountCardHtml(v, inner)} : {rows:[], after:accountCardHtml(v)});
  let checked=null;
  const rows=named ? [] : [name], status=[], more=[], buying=[], buy=!stranded && (buyOffered() || buyPays(v)) && !v.busy && !signinManaged(v) /* plant:buy-page-managed */
    && !v.licenceManaged; /* plant:account-buy-managed */
  /* A managed tenant's account on a computer of its own: nothing to buy, and who holds the licence instead (the copywriter's placeholder words).
     A managed computer draws no Buying at all. */
  const held=!stranded && v.licenceManaged && !signinManaged(v) ? row("buy","forward",t("This account's licence"),t("The organisation holds the Etiuda licence for this account."),"") : null;
  const cause=v.cause==="own-licence" ? t("Your organisation's licence follows the roles its IT department assigns, and this account has none, so it keeps its seat on the licence bought before.")
    : v.cause==="assigned" ? t("The organisation has given this account a role, so it takes a seat on the organisation's licence as soon as one is free. The licence bought before is not used meanwhile.") : "";
  if(!stranded && v.signedIn && !signinChoosingNow()){ /* plant:account-stranded-rows */
    const p=signinParts(v), val=x=>'<span class="sgn-val">'+esc(x)+'</span>';
    const ds=deskDoorState(v);
    /* A team this account left takes the place of the line that it has none. */
    const again=p.team ? [] : v.again.map(x=>row("team","people",t("Team"),signinAgainLine(x),signinAgainHtml(x)));
    status.push(accountGivesTile(v, ds), accountComputersTile(v), ...(again.length && !v.doors.length && !v.joinWait && !signinDoorRefusedNow() ? [] : [accountTeamTile(v, p)]), ...again);
    /* A managed computer shows the provider it is held to. */
    if(v.managed && v.managed.provider) status.push(row("signin","user",t("Sign-in"),"",lockedHtml(signinHeldTo(v.managed))));
    /* The invitations waiting, each with its Join (board 1017). */
    v.invited.forEach(x=>status.push(row("invited","people",signinInviteHeading([x]),[signinInvitedLine(x),signinLeavesSaid(x)].filter(Boolean).join(" "),signinInviteJoinHtml(x))));
    /* The teams this account leads and this desk is not on, one line and one Join each. */
    if(v.own.length===1) status.push(row("own","people",signinOwnHeading(v.own),signinOwnLine(v.own[0]),signinOwnJoinHtml(v.own[0])));
    else if(v.own.length) status.push(row("own","people",signinOwnHeading(v.own),"",signinOwnHtml(v.own)));
    if(signinJoinRefusedNow()) status.push({key:"joinno", html:signinJoinRefusedHtml()});
    if(cause) status.push(row("cause","check",t("Licence"),cause,""));
    const buyR=buy ? buyRow(v) : null;
    if(buyR) buying.push(buyR);
    else if(held && !buy) buying.push(held);
    const payHeld=v.buy && v.buy.held ? payHeldRow(v.buy.held) : null;
    if(payHeld) buying.push(payHeld);
    checked=row("checked","clock",t("Last checked"),v.reached ? "" : t("Cannot reach the sign-in service."),
      (v.at ? val(signinWhen(v.at)) : "")+'<button type="button" class="btn" data-signin-act="check">'+esc(signinCheckWords("check", t("Check now")))+'</button>');
  } else if(buy && !v.signedIn) rows.push(buyRow(v));
  else if(held && !v.signedIn) rows.push(held);
  if(rows.length) groups.push({rows});
  const s=!stranded && v.signedIn && !signinChoosingNow() ? syncNow() : null; /* plant:account-stranded-sync */
  if(s && s.shown) more.push(syncRow(s, v.signedIn));
  if(checked) more.push(checked);
  /* Sync and Last checked follow the tiles as rows of one card. */
  const statusHead=t("This account's licence"); /* plant:account-status */
  if(status.length) groups.push({head:statusHead, rows:status, cls:"sx-tri", more:more});
  else if(more.length) groups.push({rows:more});
  if(buying.length) groups.push({head:t("Buying"), rows:buying});
  return groups;
}
/* SYNC ACROSS COMPUTERS, a card of its own: the line says in three words how it stands (syncState), the reason where there is one sits
   behind a press, and the switch is drawn only where it can act; one policy holds is drawn fixed, with the lock. Off is this computer and
   acts at once; the one rare act, deleting the synced copy, is a quiet text act under the state line with one confirmation. */
function syncRow(s, provider){
  const state=syncState(s), reason=syncLine(s, provider);
  const noSwitch=s.line==="unavailable" || s.line==="org-off" || s.line==="ask";
  /* The synced copy exists to delete only where sync is on and has made it here; policy holding the switch holds this too. */
  const canDelete=s.on===true && !s.held && s.line!=="unavailable" && s.line!=="first" && s.line!=="unconnected";
  let sw=noSwitch ? ""
    : seg("sync",[{v:"off",t:t("Off")},{v:"on",t:t("On")}], s.on?"on":"off", s.held)
      +(s.held ? '<span class="sgn-lock">'+ICON_LOCK+esc(t("Set by your organisation"))+'</span>' : "");
  const words=syncStateWords(state), r=row("sync","teams",t("Sync across computers"),words,sw);
  r.hintHtml='<span class="sx-state" data-sync-state="'+state+'">'+esc(words)+'</span>'
    +(reason ? ' <button type="button" class="sx-why" data-sync-act="why" aria-expanded="false">'+esc(t("Details"))+'</button>' : "")
    /* Only the person's sign-in in the browser brings the account's keys, or lets them be ended: the account's own button, here too, on the
       reason's line, as the reason's bubble opens under that line and would cover it below. */
    +(syncWantsSignin(s) ? ' <button type="button" class="sx-why" data-e-open="signin" data-e-provider="'+esc(provider)+'">'+esc(t("Sign in again"))+'</button>' : "")
    +(canDelete ? '<span class="sx-line"><button type="button" class="sx-why" data-sync-act="delete">'+esc(t("Delete the synced copy"))+'</button></span>' : "");
  return r;
}
/* THE REASON BEHIND THE PRESS: a bubble hung from the button, the row's reason as the shell last said it. A repaint of the row draws it
   again from the new button, or takes it away where the state no longer has a reason. */
let syncWhyShut=null;
/* `again`: the caller draws it once more, so the person has not closed it. */
function syncWhyClose(again){ if(syncWhyShut){ const f=syncWhyShut; syncWhyShut=null; f(again); } }
/* A layer's catalog as the Library names it, "" where this page holds no name for it. */
function syncCatalogName(ns, files){
  if(ns===E_NS) return t("Your own replies");
  const r=listKept().find(x=>eNsFor(x.id)===ns), f=(files||[]).find(x=>x && x.id && eNsFor(x.id)===ns);
  const name=r ? r.from : f ? f.name : null;
  return name===null ? "" : catalogShownName(name) || t("Unnamed catalog");
}
/* A card or scenario of a catalog not loaded: from the kept version, else the layer's own on this desk, else the desk's copy of the catalog. */
function syncAwayName(ns, id, scenario, own){
  let mine=null, copy=null;
  try{
    const p=JSON.parse(lsGet(ns+"Pack")||"{}");
    mine=(scenario ? p.intentCustom : p.custom || []).find(x=>x && x.id===id) || (scenario ? p.intentOverrides : p.overrides)[id] || null;
  }catch(e){}
  const r=listKept().find(x=>eNsFor(x.id)===ns);
  if(r) copy=r.catalog;
  const langs=[uiLang()].concat(CONTENT_LANGS);
  if(scenario){
    const at=copy ? (copy.intentIds||[]).indexOf(id) : -1;
    const word=k=>(own && own[k]) || (mine && mine[k]) || (at>-1 && ((copy.intents||{})[k]||[])[at]) || "";
    return langs.map(l=>word(intentFieldKey("topic",l)) || word(intentFieldKey("clause",l))).find(Boolean) || "";
  }
  return [own, mine, copy && (copy.cards||[]).find(c=>c && c.id===id)].map(c=>(c ? cardTitle(c) : "")).find(Boolean) || "";
}
/* The catalog's own entry for category k of layer ns, undefined where that catalog has none or this desk holds no copy of it. */
function syncCategoryBase(ns, k){
  if(ns===eLayer()) return BASE_CATS[k];
  const r=listKept().find(x=>eNsFor(x.id)===ns);
  return r ? (r.catalog.categories||{})[k] : undefined;
}
/* A category's name: the one in use, else the kept version's, the layer's own on this desk, the catalog's. */
function syncCategoryName(ns, k, v){
  if(ns===eLayer() && CATS[k]) return CATS[k];
  let mine="";
  try{ const p=JSON.parse(lsGet(ns+"Pack")||"{}"); mine=(p.customCats||{})[k] || (p.catLabels||{})[k]; }catch(e){}
  const base=ns===eLayer() && uiLang()==="pl" && CAT_LABELS_PL[k] || syncCategoryBase(ns, k);
  return [v[uiLang()==="pl" ? "catLabelsPl" : "catLabels:"+uiLang()], v.catLabels, v.customCats, mine, base].find(x=>typeof x==="string" && x) || "";
}
/* Whether any reply stands in category k of layer ns, so a removal would leave it under no category. A catalog's category this desk
   holds no copy of counts as used: nothing here can tell. */
function syncCategoryUsed(ns, k){
  if(ns===eLayer()) return !!cardCounts[k];
  let p={};
  try{ p=JSON.parse(lsGet(ns+"Pack")||"{}"); }catch(e){}
  const r=listKept().find(x=>eNsFor(x.id)===ns), gone=new Set(p.removed||[]);
  if(!r && !(p.customCats||{})[k]) return true;
  return (p.custom||[]).filter(m=>m && !gone.has(m.id)).concat(Object.values(p.overrides||{}), r ? r.catalog.cards : []).some(m=>m && m.c===k);
}
/* What a kept version is of: {key, name, ns, removes}; `name` "" where this item alone names nothing; null where it is of nothing known.
   `removes` is what using it would take away. */
function syncKeptName(v){
  const item=String(v.item);
  if(item.startsWith("f:")) return {key:item, name:item.slice(2).replace(/\.ec$/i,""), removes:v.removed ? "catalog" : ""};
  const at=item.indexOf("#"), rest=at<0 ? "" : item.slice(at+1);
  const k=/^(e(?:[0-9a-z]+~)?)(Pack|CatOrder|IntentOrder|LinksAside)$/.exec(item.slice(2, at<0 ? item.length : at));
  if(!k) return null;
  const ns=k[1], away=ns!==eLayer();
  const got=(key, name, removes)=>({key:ns+key, name:name||"", ns:away ? ns : "", removes:removes||""});
  if(k[2]==="CatOrder") return got("cats", t("The order of categories"));
  if(k[2]==="IntentOrder") return got("scenarios", t("The order of scenarios"));
  let val=null;
  try{ val=JSON.parse(v.value); }catch(e){}
  const own=id=>(val && typeof val==="object" && (val.id===undefined || val.id===id) ? val : null);
  const reply=id=>{
    const card=away ? null : findCard(id) || baseCard(id) || own(id);
    return away ? syncAwayName(ns, id, false, own(id)) : card ? cardTitle(card) : "";
  };
  if(k[2]==="LinksAside") return rest ? got("c:"+rest, reply(rest)) : null;
  if(rest==="facts") return got("facts", t("Quick facts"));
  if(rest==="cardOrder") return got("order", t("The order of replies"));
  if(rest.startsWith("cat/")){
    const cat=rest.slice(4), mine=val && typeof val==="object" ? val : {};
    const gone=mine.removedCats===true || (v.removed && syncCategoryBase(ns, cat)===undefined), used=gone && syncCategoryUsed(ns, cat);
    return Object.assign(got("cat:"+cat, syncCategoryName(ns, cat, mine), gone && !used ? "category" : ""), {blocked:used}); /* plant:category-used */
  }
  const m=/^(overrides\/|editBases\/|unanswered\/|custom\[\]|hidden\[\]|favourites\[\]|removed\[\]|intentOverrides\/|intentCustom\[\]|intentHidden\[\]|intentFavourites\[\]|intentRemoved\[\])(.+)$/.exec(rest);
  if(!m) return null;
  const id=m[2], scenario=m[1].startsWith("intent");
  const gone=/removed\[\]$/i.test(m[1]) ? !v.removed : /custom\[\]$/i.test(m[1]) && v.removed;
  let name="";
  if(!scenario) name=reply(id);
  else if(away) name=syncAwayName(ns, id, true, own(id));
  else {
    const i=intentIdxOfId(id), mine=own(id);
    name=i>=0 ? intentNavName(i) : mine ? [uiLang()].concat(CONTENT_LANGS).map(l=>mine[intentFieldKey("topic",l)] || mine[intentFieldKey("clause",l)]).find(Boolean) : "";
  }
  return got((scenario ? "s:" : "c:")+id, name, gone ? (scenario ? "scenario" : "reply") : "");
}
/* The versions the sync kept, one line for each thing they are of: {key, name, ns, removes, of}. What nothing names shares one line,
   which offers no press: it would write over what it does not say. */
function syncKeptLines(){
  const h=eHost(), lines=new Map(), named=[], unnamed=[];
  let list=[];
  try{ list=(h && typeof h.storeKept==="function" && h.storeKept()) || []; }catch(e){ /* the shell has gone */ }
  list.forEach(v=>{
    const got=syncKeptName(v) || {key:"other", name:""};
    let line=lines.get(got.key);
    if(!line) lines.set(got.key, line={key:got.key, name:"", ns:got.ns||"", removes:"", of:[]});
    line.name=line.name || got.name;
    line.removes=line.removes || got.removes || "";
    line.blocked=line.blocked || got.blocked;
    line.of.push(v);
  });
  lines.forEach(line=>{ if(line.name) named.push(line); else unnamed.push(...line.of); });
  if(unnamed.length) named.push({key:"other", name:t("Other changes"), ns:"", removes:"", of:unnamed, other:true});
  return named;
}
/* What the notice has drawn since the person last closed it, and the line whose press was refused: both last over a repaint. */
let syncDrawn=[], syncRefused=null;
/* A line for each, its button taking the version offered: after a press that is the next one, the version just replaced where there is no
   other. The heading claims the newer change is in use only where no line says otherwise. */
function syncKeptDraw(el, head, reason){
  const all=syncKeptLines();
  if(syncRefused && !all.some(x=>x.key===syncRefused.key)) all.push(Object.assign({}, syncRefused, {removes:"", of:[]}));
  if(!all.length) return;
  const ul=document.createElement("ul"), files=[];
  ul.className="e-sync-kept";
  const older=line=>line.of.some(v=>v.older);
  const heading=()=>{ head.textContent=syncKeptLines().some(line=>line.of.some(v=>v.older || v.elsewhere)) ? t("Changed on two computers.") : reason; };
  const fade=()=>ul.classList.toggle("eh-more", ul.scrollTop+ul.clientHeight<ul.scrollHeight-1);
  const paint=(li, line)=>{
    const what=document.createElement("div"), name=document.createElement("span");
    what.className="e-sync-what";
    name.className="e-sync-name";
    name.textContent=line.name;
    what.appendChild(name);
    const catalog=line.ns ? syncCatalogName(line.ns, files) : "";
    [catalog ? t("Catalog: {CATALOG}").split("{CATALOG}").join(catalog) : "",
      older(line) ? t("Older version in use") : "",
      line.removes==="reply" ? t("Using it removes the reply.") : line.removes==="scenario" ? t("Using it removes the scenario.")
        : line.removes==="category" ? t("Using it removes the category.") : line.removes==="catalog" ? t("Using it removes the catalog.") : "",
      syncRefused && syncRefused.key===line.key ? t("The other version could not be used.") : ""].forEach(words=>{
      if(!words) return;
      const note=document.createElement("span");
      note.className="e-sync-note";
      note.textContent=words;
      what.appendChild(note);
    });
    li.replaceChildren(what);
    syncDrawn.push(...line.of);
    if(line.of.length && !line.other && !line.blocked){
      const b=document.createElement("button");
      b.type="button";
      b.className="btn";
      /* Both labels stand in the one place, so the button keeps the longer one's width. */
      const newest=line.of.some(v=>v.newer);
      [[t("Use the other version"), !newest], [t("Use the newer version"), newest]].forEach(([words, on])=>{
        const s=document.createElement("span");
        s.textContent=words;
        if(!on) s.className="e-sync-off";
        b.appendChild(s);
      });
      b.onclick=ev=>{
        if(ev.detail>1) return; /* the second click of a double click would swap back what the first did */
        /* A reply may have come into a category since the line was drawn. */
        const fresh=syncKeptLines().find(x=>x.key===line.key);
        if(fresh && fresh.blocked){ paint(li, fresh); heading(); fade(); return; }
        const h=eHost();
        let took=true;
        try{ line.of.forEach(v=>{ if(!h.storeOther(v.item, v.by, v.t)) took=false; }); }catch(e){ took=false; }
        const now=syncKeptLines().find(x=>x.key===line.key);
        if(!took) syncRefused={key:line.key, name:line.name, ns:line.ns};
        else if(syncRefused && syncRefused.key===line.key) syncRefused=null;
        paint(li, now || Object.assign({}, line, {removes:"", of:[]}));
        heading();
        const again=li.querySelector("button");
        if(again) again.focus({preventScroll:true});
        fade();
      };
      li.appendChild(b);
    }
    markCut(name);
  };
  const rows=all.map(line=>{
    const li=document.createElement("li");
    li.className="tour-actions";
    ul.appendChild(li);
    return [li, line];
  });
  el.appendChild(ul);
  rows.forEach(([li, line])=>paint(li, line));
  heading();
  ul.addEventListener("scroll", fade, {passive:true});
  fade();
  /* The folder's files arrive later: they name the catalogs the desk holds no copy of. */
  if(all.some(line=>line.ns && !syncCatalogName(line.ns, files))) eCatalogFiles().then(list=>{
    if(!ul.isConnected) return;
    files.push(...(list||[]));
    rows.forEach(([li, line])=>{ if(line.ns) paint(li, syncKeptLines().find(x=>x.key===line.key) || Object.assign({}, line, {of:[]})); });
    fade();
  });
}
function syncWhyOpen(btn){
  syncWhyClose(true);
  const v=signinNow(), s=syncNow(), reason=s.shown ? syncLine(s, v.signedIn) : "";
  if(!btn || !reason) return;
  const el=document.createElement("div");
  el.className="bub bub-ask e-sync-why";
  el.id="eSyncWhy";
  el.setAttribute("role","status");
  const p=document.createElement("p");
  p.textContent=reason;
  el.appendChild(p);
  document.body.appendChild(el);
  if(s.line==="conflict") syncKeptDraw(el, p, reason); /* in the page first: a name's cut and the list's scroll are measured */
  btn.setAttribute("aria-expanded","true");
  const drop=hangBubble(el, ()=>document.querySelector('#setBody [data-sync-act="why"]'), {leave:()=>syncWhyClose()});
  /* A press elsewhere or Escape takes it away; the press on the button itself toggles it. */
  const onDown=e=>{ if(!el.contains(e.target) && !(e.target.closest && e.target.closest('[data-sync-act="why"]'))) syncWhyClose(); };
  const onEsc=e=>{ if(e.key==="Escape" && el.isConnected){ e.preventDefault(); e.stopPropagation(); syncWhyClose(); } };
  addEventListener("pointerdown", onDown, true);
  addEventListener("keydown", onEsc, true);
  syncWhyShut=again=>{
    removeEventListener("pointerdown", onDown, true); removeEventListener("keydown", onEsc, true);
    drop(); el.remove();
    const b=document.querySelector('#setBody [data-sync-act="why"]'); if(b) b.setAttribute("aria-expanded","false");
    /* The conflict's notice ends once the person closes it (signin.js syncOpened). */
    if(s.line==="conflict" && again!==true){ syncOpened(syncDrawn); syncDrawn=[]; syncRefused=null; }
  };
}
/* DELETING THE SYNCED COPY ASKS ONCE, from its button: it cannot be undone. Delete is quiet, Cancel filled and last, as the desk's other
   questions stand; Cancel and Escape leave everything as it was. */
function askSyncDelete(){
  const was=document.getElementById("eSyncDelete");
  if(was) was.remove();
  const el=document.createElement("div");
  el.className="bub bub-ask e-sync-delete";
  el.id="eSyncDelete";
  el.setAttribute("role","alertdialog");
  el.setAttribute("aria-labelledby","eSyncDeleteT");
  el.innerHTML='<h3 id="eSyncDeleteT">'+esc(t("Delete the synced copy?"))+'</h3>'
    +'<p>'+esc(t("The synced copy on our service is deleted, and so is its key. Each computer keeps what it has. A computer signed in later starts without it, unless another computer still syncs. A reply deleted while sync is off may come back once sync is on again. If it does, delete it once more."))+'</p>'
    +'<div class="tour-actions"><button type="button" class="btn" id="eSyncDel">'+esc(t("Confirm"))+'</button>'
    +'<button type="button" class="btn primary" id="eSyncStay">'+esc(t("Cancel"))+'</button></div>';
  document.body.appendChild(el);
  hangBubble(el, ()=>document.querySelector('#setBody [data-sync-act="delete"]'), {leave:()=>shut()});
  /* Escape is taken on the window, ahead of the section's own Escape on the document, while the question stands. */
  const shut=()=>{ el.remove(); removeEventListener("keydown", onEsc, true); };
  const onEsc=e=>{
    if(e.key!=="Escape" || !el.isConnected) return;
    e.preventDefault(); e.stopPropagation(); shut();
  };
  addEventListener("keydown", onEsc, true);
  el.querySelector("#eSyncDel").onclick=()=>{ shut(); syncSet("everywhere").then(s=>syncStored(s,false)); };
  el.querySelector("#eSyncStay").onclick=shut;
  try{ el.querySelector("#eSyncStay").focus({preventScroll:true}); }catch(_){}
}
/* The card's and the rows' buttons: a provider's goes to the shell as the person's trusted click; the rest are the door's own acts. */
let accountHeard=false;
function wireAccountRows(box){
  if(!accountHeard){
    accountHeard=true;
    const again=()=>{ if(document.getElementById("setBody") && !document.getElementById("eSyncDelete")) paintSettings(); };
    signinOnChange(again); syncOnChange(again);
  }
  box.querySelectorAll('[data-e-open="signin"]').forEach(b=>{ b.onclick=()=>signinStart(b.getAttribute("data-e-provider"), "account"); });
  box.querySelectorAll("[data-signin-act]").forEach(b=>{ b.onclick=()=>signinAct(b.getAttribute("data-signin-act"), b); });
  box.querySelectorAll('[data-sync-act="delete"]').forEach(b=>{ b.onclick=()=>askSyncDelete(); });
  box.querySelectorAll('[data-sync-act="why"]').forEach(b=>{ b.onclick=()=>{ if(syncWhyShut) syncWhyClose(); else syncWhyOpen(b); }; });
  box.querySelectorAll(".sgn-link-f").forEach(f=>{ f.onclick=()=>signinLinkSelect(f); });
  box.querySelectorAll('[data-e-open="buy"]').forEach(b=>{ b.onclick=()=>{
    const h=eHost();
    try{ if(h && typeof h.openBuyPage==="function") Promise.resolve(h.openBuyPage()).catch(()=>{}); }catch(e){ /* the shell has gone */ }
  }; });
}
function generalGroups(){
  const langSel='<select id="setUiLang" aria-label="'+esc(t("Interface language"))+'"'+
    ' title="'+esc(t("Changes every label in Etiuda Desk, never the replies themselves"))+'">'+
    UI_LANGS.map(l=>'<option value="'+esc(l.code)+'"'+(l.code===uiLang()?" selected":"")+'>'+esc(l.label)+'</option>').join("")+
    '</select>';
  const groups=[{rows:[
    row("uilang","translate",t("Interface language"),
      t("The language of the buttons and menus, not of the replies: those follow EN|PL in the header"),langSel)
  ]}];
  const host=closeHost();
  if(host){
    const plat=(host && host.platform) || (typeof process!=="undefined" && process.platform) || "";
    const quit=lsGet("eQuitOnClose")==="1" || host.trayShown===false;
    const rows=[];
    if(plat==="win32" || plat==="linux"){
      let startOn=false;
      try{ const s=host.loginItemState(); startOn=!!(s && s.openAtLogin); }catch(e){ startOn=false; }
      rows.push(plat==="win32"
        ? row("startwin","forward",t("Start with Windows"),
            t("Etiuda Desk starts in the tray when this Windows account signs in."),
            onoff("startwin", startOn, "", ""))
        : row("startwin","forward",t("Start on signing in"),
            t("Etiuda Desk opens each time this account signs in to the desktop."),
            onoff("startwin", startOn, "", "")));
    }
    rows.push(row("closehow","desks",t("When the window closes"),
      t("In the tray, Etiuda Desk still answers its shortcut and shows notifications."),
      seg("closehow",[{v:"stay",t:t("Stay in the tray")},{v:"quit",t:t("Quit")}], quit?"quit":"stay")));
    groups.push({head:t("Starting and closing"), rows:rows});
  }
  return groups;
}
/* The size of everything in the shell's own steps, named in percent as a browser names them; 100 is the way back and carries the dot.
   Drawn only where a shell holds the size. */
function sizeRow(){
  const st=eSizeState();
  if(!st) return null;
  return row("size","expand",t("Size"),t("The size of everything in Etiuda Desk."),
    seg("size",st.steps.map(p=>({v:String(p),t:p+"%",cls:p===100?"sz-def":"",tip:p===100?t("Default (Ctrl+0)"):""})),String(st.percent)));
}
function appearanceGroups(){
  return [{rows:[
    sizeRow(),
    row("theme","appearance",t("Theme"),t("System follows your computer's own setting."),
      seg("theme",[{v:"light",t:t("Light"),tip:t("Always the light palette, whatever the computer asks for")},
                   {v:"dark",t:t("Dark"),tip:t("Always the dark palette, whatever the computer asks for")},
                   {v:"system",t:t("System"),tip:t("Follows your computer's light or dark setting, and changes with it")}],
        themeChoice() || "system")),
    /* Reads as what it GIVES; the stored key still reads as what it takes away, so an existing choice survives. */
    row("motion","refresh",t("Animations"),
      t("Transitions, slides, and the replies re-sorting themselves. Switches itself off when your system asks for reduced motion."),
      onoff("motion", lsGet("eMotionOff")!=="1",
        t("All animations"),
        t("Every change appears at once, without animation"))),
    row("cols","layout",t("Columns"),t("How many columns of replies to show. Auto fits as many as the window has room for."),
      seg("cols",[{v:"1",t:t("1"),tip:t("Always a single column")},
                  {v:"2",t:t("2"),tip:t("Always two columns, however wide the window is")},
                  {v:"auto",t:t("Auto"),tip:t("As many as fit without making a column too narrow to read")}], colMode())),
    row("raillock","intents",t("Lock the scenario panel"),
      t("Keep it docked even when the window is narrow, instead of letting it hide itself."),
      onoff("raillock", railLocked(),
        t("The panel is docked at any window width"),
        t("The panel hides itself when the window gets narrow")))
  ].filter(Boolean)}];
}
function keysGroups(){
  const hk=hotkeyRowHtml();
  return [
    hk ? {head:t("From any program"), rows:[{key:"hotkey", html:hk}]} : null,
    {rows:[{key:"shortcuts", html:'<div class="sc-list sc-groups" id="scListInline"></div>'}]},
    {after:'<div class="sx-note"><span>'+esc(t("A shortcut can be an F key or a combination with Ctrl or Alt. Keys used for typing cannot be shortcuts, and the keys Etiuda Desk needs are marked as fixed."))+'</span></div>', rows:[]}
  ].filter(Boolean);
}
/* Whether this desk is on a team now: a lead row that is not removed. What only works on a team is drawn greyed without one. */
function deskInTeam(){ return teamLeads().some(l=>l && !l.removed); }
function teamOffTitle(){ return ' title="'+esc(t("Needs a team"))+'"'; }
function teamsGroups(){
  /* One row per team this desk trusts a lead for; the way back after leaving once, on the first row that offers Leave. */
  const rows=teamLeads().map(l=>({key:"team", html:teamRowHtml(l, "")}));
  /* What machine policy set and this desk cannot use, in the shell's own words, first in the section. */
  const policySaid=teamPolicySaid();
  if(policySaid.length) rows.unshift({key:"teampolicy", html:'<div class="set-row" data-row="teampolicy">'+sxIcon("desks")+'<div class="set-label">'+esc(t("Team"))
    +policySaid.map(l=>'<small>'+esc(l)+'</small>').join("")+'</div></div>'});
  return rows.length ? [{rows}] : [];
}
/* THE ONE LINE UNDER THE SWITCH: where the text goes, with what became of the last ask where it failed. A failed ask was still sent,
   so the sending sentence stays. */
function aiUseLine(st){
  if(!eAiOn()) return t("Suggestions and search by meaning are off.");
  if(!orgRanks(st)) return t("Suggestions and search work on this computer.");
  const why=orgWhy(), built=aiBuiltinWorks();
  const sent=t("Suggestions and search send text to {HOST}, as the organisation has set.");
  const failed=why==="unreached" ? (built ? t("{HOST} cannot be reached, so the built-in model ranks on this computer.") : t("{HOST} cannot be reached, so search and suggestions match words only."))
    : why==="refused" ? (built ? t("{HOST} is refusing the requests, so the built-in model ranks on this computer.") : t("{HOST} is refusing the requests, so search and suggestions match words only."))
    : "";
  return (failed ? sent+" "+failed : sent).split("{HOST}").join(String(st.host||""));
}
/* What the organisation's policy set and this desk cannot use, said under the line, the only place that says it. */
function aiUsePolicy(st){
  const more=[];
  if(!st) return more;
  if(st.keyNoService) more.push(t("The organisation has set an AI service key without naming the service, so it cannot be used. Its IT department can name it."));
  (st.ignored||[]).forEach(n=>more.push(t("Group Policy names an AI service setting Etiuda Desk cannot use, so it is ignored: {NAME}").split("{NAME}").join(String(n))));
  return more;
}
function aiUseHtml(st){ return [aiUseLine(st)].concat(aiUsePolicy(st)).map(esc).join("<br>"); }
/* The AI section's lede. */
function aiLede(){
  return eAiModel() && !orgRanks(orgModel()) ? t("The model that suggests scenarios and searches by meaning, and what it does on this computer.") : t("The model that ranks search and suggestions");
}
/* After the switch moves, or an ask is answered: the lede, the switch's line and the card's pill, on the page already drawn, say
   what is sent now. */
function syncAiWords(){
  const box=settingsHost();
  if(!box) return;
  const lede=sxOn==="ai" && !sxQuery ? box.querySelector("p.lede") : null;
  if(lede) lede.textContent=aiLede();
  const st=orgModel(), line=box.querySelector('[data-row="aiuse"] .set-label small:not(.set-unsaved)');
  if(line) line.innerHTML=aiUseHtml(st);
  const pill=box.querySelector(".ai-state");
  if(pill){ pill.textContent=aiStateText(st); pill.classList.toggle("off", !eAiOn()); pill.hidden=aiStateUnknown(st); }
  hugDottedGround(box);
}
/* THE MODEL'S CARD: what the desk carries, as the shell's facts give it, or while the organisation's model ranks, that service and its model
   and where it is reached. Nothing here is typed beside the shell's word: no facts, no card. */
function orgServiceName(id){
  const name={openai:"OpenAI", anthropic:"Anthropic", google:"Google Gemini", azure:"Azure OpenAI", compatible:t("Another OpenAI-compatible service")};
  return name[id]||String(id||"");
}
function aiStateText(st){
  if(!eAiOn()) return t("Switched off");
  if(orgRanks(st)) return t("Ready, at {HOST}").split("{HOST}").join(String(st.host||""));
  return t("Ready, on this computer");
}
/* No pill while the last ask to the organisation's model failed: neither Ready nor off would be true. */
function aiStateUnknown(st){ return eAiOn() && orgRanks(st) && !!orgWhy(); }
/* The built-in model works only where the shell says it is there and has not failed; a card with a size and a Ready for a model that is not there would lie. */
function aiBuiltinWorks(){ return eAiModel() && !eAiBroken(); }
function aiCardHtml(st){
  const org=orgRanks(st), f=org || !aiBuiltinWorks() ? null : eAiFacts();
  if(!org && !aiBuiltinWorks()) return st ? '<div class="ai-model ai-gone" data-row="aimodel"><span class="ai-mark">'+sxIcon("ai")+'</span><div class="ai-name">'+esc(t("The built-in model is not available on this computer."))+'</div></div>' : "";
  if(!org && !f) return "";
  const host=String(st && st.host || "");
  const part=(k,v)=>'<div><dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd></div>';
  let name, small, by="", state, facts;
  if(org){
    name=String(st.model||"");
    small=t("{SERVICE}, the organisation's own service").split("{SERVICE}").join(orgServiceName(st.provider));
    state=aiStateText(st);
    facts=part(t("Runs"), t("At {HOST}, not on this computer.").split("{HOST}").join(host)); /* what is sent is said once, under the switch */
  }
  else {
    const n=parseInt(f.parameters, 10), at=String(f.converted||"").split("-").map(Number);
    const params=t("{N} million").split("{N}").join(String(n||""));
    const when=at.length===3 ? dateWords(Date.UTC(at[0], at[1]-1, at[2]),{utc:true}) : "";
    name=String(f.name||"");
    small=t("{BITS}-bit, {PARAMS} parameters, built into Etiuda Desk").split("{BITS}").join(String(f.bits)).split("{PARAMS}").join(params);
    by=t("{MAKER}. Converted for Etiuda Desk on {DATE}.").split("{MAKER}").join(String(f.maker||"")).split("{DATE}").join(when);
    state=aiStateText(st);
    facts=part(t("Runs"), t("The model runs on this computer's processor."))
      +part(t("Size"), t("{SIZE}, inside the installer").split("{SIZE}").join(Math.round(f.bytes/1e6)+" MB"))
      +part(t("Languages"), t("{N}+ languages, English and Polish among them").split("{N}").join(parseInt(f.languages, 10)||""))
      +part(t("Licence"), String(f.licence||""))
      +part(t("Does"), t("Ranks by meaning. Writes no text."));
  }
  return '<div class="ai-model" data-row="aimodel"><span class="ai-mark">'+sxIcon("ai")+'</span><div class="ai-name">'+esc(name)+'<small>'+esc(small)+'</small></div>'
    +'<span class="ai-state'+(eAiOn()?'':' off')+'"'+(aiStateUnknown(st)?' hidden':'')+'>'+esc(state)+'</span>'+(by?'<div class="ai-by">'+esc(by)+'</div>':'')+'</div>'
    +'<dl class="ai-facts">'+facts+'</dl>';
}
/* The AI page: the model's card, then what the model is used for. The uses are drawn where one can rank: the built-in model
   this desk carries, or the organisation's while machine policy has it on and ready. */
function aiGroups(){
  const st=orgModel(), rw=rewordState(), groups=[];
  const card=aiCardHtml(st);
  if(card) groups.push({head:t("Model"), cls:"ai-card", rows:[{key:"aimodel", html:card}]});
  if(!eAiModel() && !orgRanks(st)) return groups;
  const use=row("aiuse","ai",t("Suggestions and search by meaning"), [aiUseLine(st)].concat(aiUsePolicy(st)).join(" "),
    onoff("aiuse", eAiOn(), aiUseLine(st), t("Off, it matches words only.")));
  use.hintHtml=aiUseHtml(st);
  return groups.concat([{head:t("Uses"), rows:[use].concat(rw.at ? [
    /* The person's own switch for rewording: a row only where the organisation's model is in force, since it would turn nothing on or off
       elsewhere; its sentence names the address a reword goes to, the shell's one reading of it. */
    row("aireword","ai",t("Paraphrasing and translation"),
      t("Paraphrase on a reply and Your own words? in Quick replies send the text and the instruction to the organisation's model at {ADDRESS}, only when pressed. Turned off, they are hidden and nothing is sent.").split("{ADDRESS}").join(rw.at),
      onoff("aireword", rw.on))
  ] : [])}]);
}
function resetGroups(){
  return [{rows:[
    row("reset","refresh",t("Reset defaults"),t("Restores every setting to its default."),
      '<button type="button" class="btn" id="setReset">'+esc(t("Reset defaults"))+'</button>')
  ]}];
}
function aboutGroups(){
  /* Under a host, the running release over what the latest look found, and the release page's button while an offer stands. */
  return [{rows:[{key:"about", html:aboutPageHtml(updateAbout(E_VERSION))}]}]; /* plant:about-in-settings */
}
function notificationsGroups(){
  const h=eHost();
  const noTeam=!deskInTeam(); /* plant:team-off-notes */
  let masterOn=true;
  if(h && typeof h.trayNotesState==="function"){
    try{ const s=h.trayNotesState(); masterOn=!(s && s.on===false); }catch(e){}
  }
  return [
    {rows:[
      row("notesmaster","notifications",t("Notifications"),
        t("Notifications from Etiuda Desk, also while its window is closed."),
        onoff("notesmaster", masterOn, "", "")),
      row("notecatalog","desks",t("A new catalog arrives from the team"),"",
        onoff("notecatalog", lsGet("eNotifyCatalogOff")!=="1", "", "", noTeam), noTeam)
    ]}
  ];
}
/* ONE DRAW OF THE SCREEN, the rail and the page together: the sections are built once for both and the shell is asked each question
   once (host.js eAskOnce). Nothing is kept past `fn`, so the next draw shows what the shell says then. */
let sxDrawn=null;
function settingsDraw(fn){
  if(sxDrawn) return fn();
  sxDrawn={secs:null};
  try{ return eAskOnce(fn); }finally{ sxDrawn=null; }
}
function settingsSections(){
  if(!sxDrawn) return settingsSectionsNow();
  return sxDrawn.secs || (sxDrawn.secs=settingsSectionsNow()); /* plant:settings-one-build */
}
/* Every section in its order, each with the groups it holds now; a section without a row is left out. */
function settingsSectionsNow(){
  const teamsG=teamsGroups();
  return [
    {id:"account", icon:"user", name:t("Account"), lede:t("The signed-in account and its licence."), groups:accountGroups()},
    {id:"general", icon:"general", name:t("General"), lede:t("The language, and how Etiuda Desk starts and closes."), groups:generalGroups()},
    {id:"appearance", icon:"appearance", name:t("Appearance"), lede:t("The app's appearance and animations."), groups:appearanceGroups()},
    {id:"keys", icon:"keys", name:t("Keyboard shortcuts"), lede:t("Every shortcut, and how to change it."), groups:keysGroups()},
    {id:"notifications", icon:"notifications", name:t("Notifications"), lede:t("What the app tells you, also while its window is closed."), groups:notificationsGroups()},
    {id:"ai", icon:"ai", name:t("AI"), lede:aiLede(), groups:aiGroups()},
    {id:"teams", icon:"teams", name:t("Teams"), lede:t("The team this desk is on, and how its changes reach the team."), groups:teamsG, off:!teamsG.some(g=>g.rows.length) /* plant:team-off-section */},
    {id:"reset", icon:"data", name:t("Reset defaults"), lede:t("Every setting at its default."), groups:resetGroups()},
    {id:"about", icon:"about", name:t("About"), lede:t("The version, what is new in it, and the licence."), groups:aboutGroups()}
  ].filter(s=>s.off || s.groups.some(g=>g.rows.length));
}
/* A group may draw its own card around its rows (`within`, given the rows' markup), and may name a class for the plain one. */
function groupHtml(g){
  const inner=g.rows.map(rowHtml).join("");
  return '<div class="sx-group">'+(g.head?'<h3>'+esc(g.head)+'</h3>':'')
    +(g.rows.length?(g.within?g.within(inner):'<div class="sx-card'+(g.cls?' '+g.cls:'')+'">'+inner+'</div>'):'')
    +(g.more && g.more.length?'<div class="sx-card sx-more">'+g.more.map(rowHtml).join("")+'</div>':'')+(g.after||"")+'</div>';
}
/* Every row of every section, the whole screen's controls in one reading. */
function settingsBodyHtml(){
  return settingsSections().map(s=>s.groups.map(groupHtml).join("")).join("");
}

/* Empty is the one page. A section id is that section alone. A search narrows the rows and keeps the headings. */
let sxOn="", sxQuery="";
const SX_ALIAS={personal:"account", data:"reset"};
/* The rows whose title or hint holds the search, section by section, and the shortcuts whose name or hint does. A
   section whose own name holds it comes whole. */
function settingsFound(query){
  const q=scFold(query).trim();
  if(!q) return [];
  return settingsSections().map(s=>{
    const rows=[].concat(...s.groups.map(g=>g.rows.concat(g.more||[])));
    if(!s.off && scFold(s.name).indexOf(q)>=0) return {sec:s, rows};
    return {sec:s, rows:rows.filter(r=>r.key==="shortcuts" ? shortcutsShown(q)>0 : scFold(rowWords(r)).indexOf(q)>=0)};
  }).filter(x=>x.rows.length);
}
function navOn(){
  if(sxQuery.trim()) return "";
  return (!sxOn || sxOn==="all") ? "all" : sxOn;
}
function settingsNavHtml(on){
  const btn=(id,icon,name,off)=>{
    const onThis=id===on;
    /* A section only a team fills stands greyed in the rail on a desk with none, and opens nothing: no data-sx to open it by, out of the tab order. */
    if(off) return '<button type="button" class="sx-sec team-off" aria-disabled="true" tabindex="-1"'+teamOffTitle()+'>'+sxIcon(icon)+'<span>'+esc(name)+'</span></button>';
    return '<button type="button" class="sx-sec'+(onThis?" on":"")+'" data-sx="'+esc(id)+'"'
      +(onThis?' aria-current="page"':'')+'>'+sxIcon(icon)+'<span>'+esc(name)+'</span></button>';
  };
  return btn("all","all",t("All settings"))+settingsSections().map(s=>btn(s.id, s.icon, s.name, s.off)).join("");
}
function sectionBlockHtml(s, link){
  if(s.off) return '<section class="sx-block team-off" data-sec="'+esc(s.id)+'"><h3'+teamOffTitle()+'>'+esc(s.name)+'</h3></section>';
  const h=link
    ? '<h3><button type="button" data-open="'+esc(s.id)+'" title="'+esc(t("Opens this section alone"))+'">'+esc(s.name)+'</button></h3>'
    : '<h3>'+esc(s.name)+'</h3>';
  return '<section class="sx-block" data-sec="'+esc(s.id)+'">'+h+s.groups.map(groupHtml).join("")+'</section>';
}
function allColumnsHtml(secs, link){
  return '<div class="sx-all">'+secs.map(s=>sectionBlockHtml(s, link)).join("")+'</div>';
}
function onePageHtml(){
  return '<h2>'+esc(t("Settings"))+'</h2>'
    +'<p class="lede">'+esc(t("Every setting Etiuda Desk has, on one page."))+'</p>'
    +allColumnsHtml(settingsSections(), true);
}
/* How many columns the desk itself is showing, so the picture can follow. A fixed 1 or 2 is that
   number; Auto asks the same count the cards use. Anything the harness cannot measure stays at 3. */
function lookCols(){
  try{
    const m=colMode();
    if(m==="1" || m==="2") return +m;
    const n=colCount();
    if(n>=1 && n<=4) return n;
  }catch(e){}
  return 3;
}
function miniCard(){ return '<b><u></u><s></s><s></s><s style="width:60%"></s></b>'; }
function miniCols(n){
  const one='<span>'+miniCard()+miniCard()+miniCard()+'</span>';
  let html="", i;
  for(i=0;i<n;i++) html+=one;
  return html;
}
function deskLookHtml(){
  const n=lookCols(), sz=eSizeState();
  return '<div class="sx-lookside"><h3>'+esc(t("As the desk will look"))+'</h3>'
    +'<div class="sx-mini" aria-hidden="true" inert'+(sz?' style="--sz:'+sz.percent/100+'"':'')+'>'
    +'<div class="bar"><i></i><i></i></div>'
    +'<div class="hdr"><i></i><i class="w"></i><i></i></div>'
    +'<div class="pills">'+'<i></i>'.repeat(11)+'</div>'
    +'<div class="body"><div class="rail">'+'<s></s>'.repeat(9)+'</div>'
    +'<div class="cols" data-n="'+n+'">'+miniCols(n)+'</div></div></div>'
    +'<p>'+esc(t("A drawing that follows these settings as they change."))+'</p></div>';
}
function settingsPageHtml(on,query){
  const q=String(query||"").trim();
  if(q){
    const found=settingsFound(q), head='<h2 class="sx-found" data-i18n-skip>'+esc(q)+'</h2>';
    if(!found.length) return head+'<p class="sx-none">'+esc(t("No setting matches this search."))+'</p>';
    const secs=found.map(f=>({id:f.sec.id, name:f.sec.name, groups:[{rows:f.rows}]}));
    return head+allColumnsHtml(secs, false);
  }
  if(!on || on==="all") return onePageHtml();
  const secs=settingsSections(), s=secs.find(x=>x.id===on)||secs[0];
  if(s.off) return '<h2 class="team-off"'+teamOffTitle()+'>'+esc(s.name)+'</h2>'
    +'<p class="lede team-off"'+teamOffTitle()+'>'+esc(s.lede)+'</p>';
  const rows=s.groups.map(groupHtml).join("");
  const body=s.id==="appearance"
    ? '<div class="sx-look"><div class="sx-lookrows">'+rows+'</div>'+deskLookHtml()+'</div>'
    : s.id==="ai" ? rows : '<div class="sx-tiles">'+rows+'</div>';
  return '<h2>'+esc(s.name)+'</h2>'
    +'<p class="lede">'+esc(s.lede)+'</p>'+body;
}
function settingsHost(){
  if(screenOn!=="settings" || typeof document==="undefined") return null;
  return document.getElementById("screenHost");
}
function settingsScreenHtml(){
  return '<div class="sx"><nav class="sx-nav" aria-label="'+esc(t("Settings"))+'">'
    +'<h1>'+esc(t("Settings"))+'</h1>'
    +'<div class="sx-secs" id="sxSecs">'+settingsNavHtml(navOn())+'</div>'
    +'<div class="sx-foot"><button type="button" class="sx-maint" id="sxLibrary">'+sxIcon("cards")+esc(t("Library"))+'</button></div></nav>'
    +'<div class="sx-page" id="setBody"></div></div>';
}
let sxEscWired=false;
function onSectionEscape(e){
  if(e.key!=="Escape" || e.defaultPrevented) return;
  if(firstSigninOpenNow()) return; /* plant:door-over-section */
  if(screenOn!=="settings" || !sxOn || sxOn==="all" || String(sxQuery||"").trim()) return;
  if(scCaptureId || hkListening) return;
  const target=e.target, tag=target && target.tagName;
  /* The Undo toast's own Escape puts it away; the section stays. */
  if(target && typeof target.closest==="function" && target.closest("#eUndo")) return;
  /* A field typed into keeps Escape; a slider, a box and a list do not take it. */
  if(tag==="TEXTAREA" || (target && target.isContentEditable)) return;
  if(tag==="INPUT" && !/^(range|checkbox|radio|button|color|submit|reset|image|file)$/i.test(String(target.type||"text"))) return;
  e.preventDefault();
  e.stopPropagation();
  showAll();
}
function wireSectionEscape(){
  if(sxEscWired || typeof document==="undefined" || typeof document.addEventListener!=="function") return;
  sxEscWired=true;
  try{ document.addEventListener("keydown", onSectionEscape, true); }
  catch(err){ sxEscWired=false; }
}
function renderSettings(host){
  wireSectionEscape();
  scStopCapture();
  if(hkListening) hotkeyListen(null,false);
  settingsDraw(()=>drawSettings(host));
}
function drawSettings(host){
  host.innerHTML=settingsScreenHtml();
  const secs=host.querySelector("#sxSecs");
  if(secs) secs.onclick=e=>{
    const b=e.target && e.target.closest && e.target.closest("[data-sx]");
    if(!b) return;
    showSection(b.getAttribute("data-sx"));
  };
  const lib=host.querySelector("#sxLibrary");
  if(lib) lib.onclick=()=>hooks.openManage();  /* plant:sx-library-open */
  paintSettings();
}
function paintNavAndPage(){ settingsDraw(()=>{ paintNav(); paintSettings(); }); }
function paintNav(){
  const host=settingsHost(), secs=host && host.querySelector("#sxSecs");
  if(secs) secs.innerHTML=settingsNavHtml(navOn());
}
function showAll(){
  const was=sxOn, had=!!sxQuery;
  sxOn=""; sxQuery=""; forgetUnsaved();
  const host=settingsHost();
  if(had) screenFindChanged();
  const fk=focusKey(document.activeElement,host);
  paintNavAndPage();
  const page=host && host.querySelector("#setBody");
  if(page) page.scrollTop=0;
  sxRefocus(host,fk,was?'[data-open="'+was+'"]':"");
}
function showSection(id){
  if(!id || id==="all"){ showAll(); return; }
  const had=!!sxQuery;
  sxOn=id; sxQuery=""; forgetUnsaved();
  const host=settingsHost();
  if(had) screenFindChanged();
  const fk=focusKey(document.activeElement,host);
  paintNavAndPage();
  const page=host && host.querySelector("#setBody");
  if(page) page.scrollTop=0;
  sxRefocus(host,fk,'#sxSecs [aria-current="page"]');
}
/* Where the keyboard was in Settings it stays: a rail row keeps its own place, and a control on the page that the
   page took away hands focus to the way back, the section's row in the rail into a section and its heading out of one. */
function sxRefocus(host,fk,want){
  if(!host || !fk) return;
  const nav=host.querySelector("#sxSecs");
  if(nav && fk.k && fk.k.a==="data-sx"){ focusSame(nav,fk); return; }
  const to=want && host.querySelector(want);
  if(to) try{ to.focus({preventScroll:true}); }catch(e){ to.focus(); }
}
let agentNoteDrop=null, agentNoteObs=null, agentNoteEsc=null;
function closeAgentNameBubble(){
  if(agentNoteDrop){ agentNoteDrop(); agentNoteDrop=null; }
  if(agentNoteObs){ agentNoteObs.disconnect(); agentNoteObs=null; }
  if(agentNoteEsc){ removeEventListener("keydown",agentNoteEsc,true); agentNoteEsc=null; }
  const old=typeof document!=="undefined" ? document.getElementById("eAgentNote") : null;
  if(old) old.remove();
}
function syncAgentNameBubble(box){
  if(typeof document==="undefined" || !document.body) return;
  const field=box && box.querySelector ? box.querySelector("#setAgentName") : null;
  if(!field){ closeAgentNameBubble(); return; }
  const note=agentNameNote();
  if(!note) return;
  if(document.getElementById("eAgentNote")) return;
  markAgentNameNoteSeen(); /* plant:agent-note-once */
  let tpl=t("{NAME} comes from your account: the first name and the first letter of the surname. Replies that sign with your name use it. It can be changed here at any time.");
  if(note.form==="whole") tpl=t("{NAME} is the name on your account. Replies that sign with your name use it. It can be changed here at any time."); /* plant:agent-note-form */
  const el=document.createElement("div");
  el.className="bub bub-ask";
  el.id="eAgentNote";
  el.setAttribute("role","dialog");
  el.setAttribute("aria-labelledby","eAgentNoteTitle");
  const h3=document.createElement("h3");
  h3.id="eAgentNoteTitle";
  h3.textContent=t("The name on this desk");
  const p=document.createElement("p");
  p.textContent=tpl.split("{NAME}").join(note.name);
  const acts=document.createElement("div");
  acts.className="tour-actions";
  const btn=document.createElement("button");
  btn.type="button";
  btn.className="btn primary";
  btn.id="eAgentNoteDone";
  btn.textContent=t("Done");
  btn.onclick=closeAgentNameBubble;
  acts.appendChild(btn);
  el.appendChild(h3);
  el.appendChild(p);
  el.appendChild(acts);
  document.body.appendChild(el);
  agentNoteEsc=e=>{
    if(e.key!=="Escape" || !el.isConnected) return;
    e.preventDefault(); e.stopPropagation(); closeAgentNameBubble();
  };
  addEventListener("keydown",agentNoteEsc,true);
  agentNoteDrop=hangBubble(el,()=>document.getElementById("setAgentName"));
  const sh=document.getElementById("screenHost");
  if(sh && typeof MutationObserver==="function"){
    agentNoteObs=new MutationObserver(()=>{
      if(sh.hidden || !document.getElementById("setAgentName")) closeAgentNameBubble();
    });
    agentNoteObs.observe(sh,{childList:true,subtree:true,attributes:true,attributeFilter:["hidden"]});
  }
}
function paintSettings(){ settingsDraw(paintPage); }
function paintPage(){
  const host=settingsHost(), box=host && host.querySelector("#setBody");
  if(!box) return;
  const whyWas=!!syncWhyShut;
  syncWhyClose(true);
  box.innerHTML=settingsPageHtml(sxOn,sxQuery);
  paintKeysInline();
  wireHotkeyRow(box);
  wirePage(box);
  translateTree(box);
  syncAgentNameBubble(box); /* plant:agent-note-show */
  sayUnsaved();
  if (whyWas) syncWhyOpen(box.querySelector('[data-sync-act="why"]'));
  flowColumns(box.querySelector(".sx-all"));
}
function syncDeskLook(){
  const host=settingsHost(), cols=host && host.querySelector(".sx-mini .cols");
  if(!cols) return;
  let n=3;
  try{ n=lookCols(); }catch(e){ n=3; }
  if(String(cols.getAttribute("data-n"))!==String(n)){
    cols.innerHTML=miniCols(n);
    cols.setAttribute("data-n", String(n));
  }
}
function wirePage(box){
  box.querySelectorAll("[data-open]").forEach(b=>{
    b.onclick=()=>showSection(b.getAttribute("data-open"));
  });
  wireTeamRows(box);
  wireAccountRows(box);
  /* Stored on the keystroke, like every other row here: there is no Save on this screen. */
  const nameBox=box.querySelector("#setAgentName");
  if(nameBox) nameBox.oninput=()=>{ rowSaved("name",true); typeAgentName(nameBox.value); };
  const act=(id,fn)=>{ const b=box.querySelector(id); if(b) b.onclick=fn; };
  act("#setReset",resetAllSettings);
  act("#setUpdateSee",()=>openUpdatePage());
  box.querySelectorAll("details.acc[data-acc^=about-]").forEach(d=>d.addEventListener("toggle",()=>{
    const k=d.getAttribute("data-acc");
    if(d.open) accOpen.add(k); else accOpen.delete(k);
  }));
  box.querySelectorAll(".set-seg").forEach(sbox=>{
    sbox.querySelectorAll("button").forEach(b=>{
      b.onclick=()=>{
        const seg=sbox.getAttribute("data-seg"), v=b.getAttribute("data-val"), on=(v==="on");
        /* Sync's Off is this computer, at once; the class moves only once the shell has acted. */
        if(seg==="sync"){
          if(b.classList.contains("on")) return;
          syncSet(on ? "on" : "here").then(s=>syncStored(s,on));
          return;
        }
        /* THE CLASS MOVES, THE ELEMENT STAYS: a rebuilt seg arrives with .on already on the right button, so
           the thumb would be born at its destination with nothing to travel from. */
        if(b.classList.contains("on")) return;
        const now=sbox.querySelector("button.on"), was=now ? now.getAttribute("data-val") : "";
        sbox.querySelectorAll("button").forEach(x=>x.classList.remove("on"));
        b.classList.add("on");
        /* A desk key is on the disk, or the switch goes back and nothing follows it. */
        const keep=changes=>{ const held=lsPut(changes); segStored(sbox, held ? v : was, v); return held; };
        if(seg==="theme"){
          /* "System" is the state eTheme is in before anyone touches the header toggle; deleting the key restores it. */
          if(!keep({eTheme: v==="system" ? null : v})) return;
          applyTheme();
          if(v==="system") toast(t("Theme follows the system"));
        }
        else if(seg==="size"){ const z=eSizeSet(+v); if(z){ eSizeShow(z.percent); segStored(sbox, String(z.percent), v); } } /* plant:size-seg */
        else if(seg==="cols"){
          if(!keep({[nsKey("Cols")]:v})) return;
          rebuildRailMQ(); syncRailLayout();   // single column asks the panel for less room
          render();
          syncDeskLook();
          toast(v==="auto"?t("Columns fit the window"):(v==="1"?t("Single column"):t("Two columns")));
        }
        else if(seg==="motion"){
          if(!keep({eMotionOff: on ? null : "1"})) return;
          syncStill();
          toast(on?t("Animations on"):t("Animations reduced"));
        }
        /* The lock calls the app's own toggler rather than writing its key, so the panel and the pin button follow
           exactly as they do from the Menu. */
        else if(seg==="aiuse"){
          const held=eAiSet(on);
          segStored(sbox, eAiOn()?"on":"off", v, held);
          /* A refused on changes nothing; a refused off has taken effect and everything follows it. */
          if(!held && on) return;
          syncOrgMark();
          syncAiWords();
          if(eAiOn()) armSearch(); else clearSearchMeaning();
          try{ render(); }catch(e){}
          try{ hooks.drawIntentRail(); }catch(e){}
          if(held) toast(aiUseLine(orgModel()));
        }
        else if(seg==="aireword"){
          const held=rewordSwitchSet(on);
          segStored(sbox, rewordState().on ? "on" : "off", v, held);
          syncOrgMark();
          syncAiWords();
          try{ render(); }catch(e){}
        }
        else if(seg==="raillock"){ if(railLocked()!==on) segStored(sbox, toggleRailLock() ? v : was, v); }
        else if(seg==="startwin"){
          const host=closeHost();
          if(host){
            try{ host.setLoginItem(on); }catch(e){}
            let now=null;
            try{ now=host.loginItemState(); }catch(e){}
            if(now) segStored(sbox, now.openAtLogin ? "on" : "off", v);
          }
        }
        else if(seg==="closehow"){
          const quit=v==="quit";
          if(!keep({eQuitOnClose: quit ? "1" : null})) return;
          const host=closeHost();
          if(host){ try{ host.setClosePolicy(quit); }catch(e){} }
          toast(quit?t("Closing the window will quit Etiuda Desk."):t("Stay in the tray"));
        }
        else if(seg==="notesmaster"){
          const host=eHost();
          if(host && typeof host.setTrayNotes==="function"){
            try{ host.setTrayNotes(on); }catch(e){}
            let now=null;
            try{ now=host.trayNotesState(); }catch(e){}
            if(now) segStored(sbox, now.on===false ? "off" : "on", v);
          }
        }
        else if(seg==="notecatalog"){
          keep({eNotifyCatalogOff: on ? null : "1"});
        }
        /* No repaint: the class above is the whole visual change, and rebuilding would undo the slide it started. */
      };
    });
  });
  /* The language list is a select, not a switch: it is meant to hold more than two. Every label on the screen
     changes, the tab's name with them, so the whole screen is drawn again. */
  const ls=box.querySelector("#setUiLang");
  if(ls) ls.onchange=()=>{
    if(!rowSaved("uilang", lsPut({eUiLang:ls.value}))){ ls.value=uiLang(); return; }
    setUiLang(ls.value);
    const name=(UI_LANGS.filter(l=>l.code===uiLang())[0]||{}).label||ls.value;
    const host=settingsHost();
    if(host){ renderSettings(host); const again=host.querySelector("#setUiLang"); if(again) again.focus(); }
    drawTabs();
    toast(t("Interface language")+": "+name);
  };
  syncDeskLook();
}
/* A switch the shell could not record stands where it was; only then is there a cause to say. */
function syncStored(s, on){
  const why=s && s.on===on ? "" : eSaveWhy();
  rowSaved("sync", !why, why);
  if(document.getElementById("setBody")) paintSettings();
}
/* A SETTING IS READ BACK: where it was not taken the row shows what holds and says why. `held` false is the shell's own word that it
   was not written. */
function segStored(sbox, holds, asked, held){
  const ok=holds===asked && held!==false, row=sbox.getAttribute("data-seg");
  if(!ok) sbox.querySelectorAll("button").forEach(x=>x.classList.toggle("on", x.getAttribute("data-val")===holds));
  /* An off that holds but was not written lasts until the program closes, and the row says so, through a refused on too. */
  rowSaved(row, ok, undefined, !ok && holds==="off" && (asked==="off" || !!(sxUnsaved.get(row)||[])[1]));
}
/* The settings the last press could not save, {row or shortcut: its cause and whether it holds until a restart}: said on each row
   through every repaint until it saves or the section is left, and spoken where the row is not on screen. One that holds until a
   restart outlasts the section. */
const sxUnsaved=new Map();
function forgetUnsaved(){ sxUnsaved.forEach(([,untilRestart],row)=>{ if(!untilRestart) sxUnsaved.delete(row); }); }
function sayUnsaved(){
  const host=settingsHost(), box=host && host.querySelector("#setBody");
  if(!box) return;
  box.querySelectorAll(".set-unsaved").forEach(x=>x.remove());
  sxUnsaved.forEach(([why,untilRestart],row)=>{
    const label=box.querySelector('[data-row="'+row+'"] .set-label, [data-row="'+row+'"] .sc-label, [data-sc="'+row+'"] .sc-label');
    if(label) label.insertAdjacentHTML("beforeend",'<small class="set-unsaved" role="alert">'+esc(unsavedWords(why,untilRestart))+'</small>');
  });
}
/* `why` is the shell's cause where the caller has already asked for it. Answers `held`. */
function rowSaved(row, held, why, untilRestart){
  if(held){ if(sxUnsaved.delete(row)) sayUnsaved(); return true; }
  const cause=why===undefined ? eSaveWhy() : why;
  sxUnsaved.set(row, [cause, !!untilRestart]);
  sayUnsaved();
  const host=settingsHost();
  if(!(host && host.querySelector("#setBody .set-unsaved"))) toastRefusal(unsavedWords(cause,untilRestart));
  return false;
}
function shortcutSaved(id, held){ return rowSaved(id, held); }
/* The name the field shows is the stored one again (agent.js setAgentName). */
function nameRefused(){
  const field=typeof document!=="undefined" ? document.getElementById("setAgentName") : null;
  if(field) field.value=agentName();
  rowSaved("name",false);
}
function paintKeysInline(){
  const host=settingsHost(), box=host && host.querySelector("#scListInline");
  const q=scFold(sxQuery).trim();
  /* The section's own name brings every shortcut, as settingsFound brings the section whole. */
  if(box) wireShortcutsList(box, paintKeysInline, q && scFold(t("Keyboard shortcuts")).indexOf(q)>=0 ? "" : q);
  sayUnsaved();
}

/* EVERY SETTING, and nothing that is not one: a card edit, a favourite, a hidden entry or a hand-sorted order is
   WORK and none of it is touched here, which is what lets this be one button that acts at once with an Undo. A
   name typed into a field and the language a tab is worked in are not settings. Every key this clears is named
   HERE, where both a reader and tests/storage-keys.js look for the list. */
function resetAllSettings(){
  const from=originOf(document.getElementById("setReset"));
  const was={}, gone={};
  ["eTheme","eMotionOff","eUiLang","eRailLock","ePills","eRail",
   "eShortcuts","eHdrPills","eRailW","eFactsW","eFactsH","eEdPlace","eCollapsed",E_HOTKEY_KEY,"eQuitOnClose",
   "eNotifyCatalogOff",E_AI_OFF_KEY]
    .forEach(k=>{ was[k]=lsGet(k); gone[k]=null; });
  was[nsKey("Cols")]=nsGet("Cols");
  gone[nsKey("Cols")]=null;
  /* The desk's keys go together or not at all: refused, nothing is reset and no Undo is offered. */
  const aiWas=eAiOn();
  if(!rowSaved("reset", lsPut(gone))) return;
  eAiRelease();
  sxUnsaved.clear();
  /* Start with Windows is not a desk key. Reset turns the login item off, and tray notices back on. */
  const host=eHost();
  let loginWas=false, notesWere=true, bubbleWas=true;
  if(host && typeof host.loginItemState==="function"){
    try{ const s=host.loginItemState(); loginWas=!!(s && s.openAtLogin); }catch(e){}
  }
  if(host && typeof host.trayNotesState==="function"){
    try{ const s=host.trayNotesState(); notesWere=!(s && s.on===false); }catch(e){}
  }
  if(host && typeof host.trayBubbleState==="function"){
    try{ const s=host.trayBubbleState(); bubbleWas=!(s && s.on===false); }catch(e){}
  }
  if(host && typeof host.setLoginItem==="function"){ try{ host.setLoginItem(false); }catch(e){} }
  if(host && typeof host.setTrayBubble==="function"){ try{ host.setTrayBubble(true); }catch(e){} }
  if(host && typeof host.setTrayNotes==="function"){ try{ host.setTrayNotes(true); }catch(e){} }
  /* Rewording lives in the shell. */
  const rewordWas=rewordState().on;
  let rewordHeld=true;
  if(!rewordWas) rewordHeld=rewordSwitchSet(true); /* plant:reset-reword */
  /* The size of everything goes back to 100 in every open window at once, and Undo gives it back. */
  const sizeWas=eSizeState();
  eSizeShow((eSizeSet(100) || { percent:100 }).percent); /* plant:size-reset */
  applyPrefs();
  repaintScreen();
  shellKept({login:false, notes:true, bubble:true, size:100}, {loginWas, notesWere, bubbleWas, sizeWas}, rewordHeld);
  offerUndo("Settings reset", ()=>{
    if(!rowSaved("reset", lsPut(was))) return;
    if(!aiWas && eAiOn() && !eAiSet(false)) rowSaved("aiuse", false, undefined, true);
    if(host && typeof host.setLoginItem==="function"){ try{ host.setLoginItem(loginWas); }catch(e){} }
    if(host && typeof host.setTrayNotes==="function"){ try{ host.setTrayNotes(notesWere); }catch(e){} }
    if(host && typeof host.setTrayBubble==="function"){ try{ host.setTrayBubble(bubbleWas); }catch(e){} }
    if(sizeWas){ const z=eSizeSet(sizeWas.percent); if(z) eSizeShow(z.percent); }
    let held=true;
    if(!rewordWas) held=rewordSwitchSet(false);
    applyPrefs();
    repaintScreen();
    shellKept({login:loginWas, notes:notesWere, bubble:bubbleWas, size:sizeWas ? sizeWas.percent : null}, null, held);
  }, null, from);
}
/* What Reset or its Undo asked of the shell, read back: anything it did not take is said on the Reset row. `before`, at a reset, leaves
   out what already stood as asked. */
function shellKept(want, before, rewordHeld){
  const host=eHost(), missed=[];
  const read=(fn,pick)=>{ try{ return host && typeof host[fn]==="function" ? pick(host[fn]()) : undefined; }catch(e){ return undefined; } };
  const is=(held,asked)=>{ if(held!==undefined && asked!==null && held!==asked) missed.push(true); };
  if(!before || before.loginWas!==want.login) is(read("loginItemState",s=>!!(s && s.openAtLogin)), want.login);
  if(!before || before.notesWere!==want.notes) is(read("trayNotesState",s=>!(s && s.on===false)), want.notes);
  if(!before || before.bubbleWas!==want.bubble) is(read("trayBubbleState",s=>!(s && s.on===false)), want.bubble);
  if(!before || (before.sizeWas && before.sizeWas.percent!==want.size)){ const z=eSizeState(); is(z ? z.percent : undefined, want.size); }
  if(!rewordHeld) missed.push(true);
  if(missed.length) rowSaved("reset",false);
}
// The language may have changed with the keys, so the whole screen and the tab's name are drawn again.
/* The page keeps its place through the repaint, so a control pressed low on it, Reset defaults among them, is still
   where its Undo hangs. */
function repaintScreen(){
  const host=settingsHost();
  const was=host && host.querySelector("#setBody"), top=was ? was.scrollTop : 0;
  if(host) renderSettings(host);
  const now=host && host.querySelector("#setBody");
  if(now && top) now.scrollTop=top; /* plant:settings-keep-scroll */
  try{ drawTabs(); }catch(e){}
}
/* EVERY PREFERENCE PUT ON SCREEN FROM WHAT IS STORED, whatever changed the keys: Reset, its Undo,
   and a desk started again in place. */
function applyPrefs(){
  try{ applyDefaultRailWidth(); applyStoredRailWidth(); }catch(e){}
  try{ applyStoredFactsSize(); }catch(e){}
  try{ rereadCollapsed(); }catch(e){}
  syncStill();
  try{ loadShortcuts(); }catch(e){}
  try{ applyTheme(); }catch(e){}
  try{ applyUiLang(); }catch(e){}
  try{ syncLayoutPrefs(); }catch(e){}
  try{ syncRailLayout(); }catch(e){}
  try{ drawPills(); }catch(e){}
  try{ render(); }catch(e){}
  try{
    const host=eHost();
    if(host && typeof host.setClosePolicy==="function") host.setClosePolicy(lsGet("eQuitOnClose")==="1");
  }catch(e){}
  eTellAi();
}
registerScreen("settings", {
  title: () => t("Settings"),
  render: host => renderSettings(host),
  find: {
    words: () => t("Search settings"),
    query: () => sxQuery,
    set: q => { sxQuery=String(q||""); paintNavAndPage(); },
    forget: () => { sxQuery=""; }
  }
});
/* Opened at a section when something sends you there, and on the one page when nothing is named.
   A second open fronts the one tab there is. */
function openSettings(section){
  const id=SX_ALIAS[section]||section;
  /* One tab is one place: a road that names no section shows an open Settings as it was left, its words kept; a road
     that names one clears the words to show it. */
  const had=!!sxQuery;
  if(id && id!=="all"){ sxOn=id; sxQuery=""; }
  else if(!screens.includes("settings")){ sxOn=""; sxQuery=""; }
  if(!screens.includes("settings")) forgetUnsaved();
  else if(id==="all"){ sxOn=""; sxQuery=""; }
  openScreenTab("settings");
  if(had && !sxQuery) screenFindChanged();
  const host=settingsHost(), on=host && host.querySelector(".sx-sec.on");
  if(on) try{ on.focus({preventScroll:true}); }catch(e){}
}
/* The head last drawn on Teams. A later join paint draws the page again only when that head changed, and only while Teams is the open section. */
let headDrawn="";
function headDrawSig(){
  return (relayDesk()?"1":"0")+"\n"+teamLeads().map(l=>l.team+"\t"+(l.head?l.head.edition+"\t"+l.head.published+"\t"+String(l.head.t)+(l.head.catalog?"\t"+l.head.catalog:""):"")).join("\n");
}
onJoinPainted(()=>{
  const next=headDrawSig();
  if(next===headDrawn) return;
  headDrawn=next;
  if(sxOn!=="teams" || sxQuery) return;
  try{ if(typeof document==="undefined" || !document.getElementById("setBody")) return; }catch(e){ return; }
  paintSettings();
});

export {
  openSettings,
  syncAiWords,
  applyPrefs,
  repaintScreen,
  hotkeyFromEvent,
  hotkeyNoteSay,
  wireHotkeyRow,
  shortcutSaved,
  nameRefused,
  settingsBodyHtml,
  settingsSections,
  settingsNavHtml,
  settingsPageHtml,
  settingsFound,
  resetAllSettings,
  wireTeamRows
};
