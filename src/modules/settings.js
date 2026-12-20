import { colMode, colFloor, colCount, remPx, COL_FLOOR_MIN, COL_FLOOR_MAX, COL_FLOOR_STEP } from "./columns.js";
import { loadShortcuts, formatActionChord } from "./shortcuts.js";
import { scStopCapture, wireShortcutsList, shortcutsShown, scFold, scCaptureId } from "./shortcuts-list.js";
import { lsGet, lsSet, lsDel, nsGet, nsSet, nsDel, nsKey } from "./storage.js";
import { drawPills, drawTabs } from "./tabs.js";
import { UI_LANGS, uiLang, offerUndo, t, toast, toastRefusal, fileStamp, counted, translateTree, hugDottedGround } from "./ui-lang.js";
import { setUiLang } from "./repaint.js";
import { applyDefaultRailWidth, applyStoredRailWidth, railLocked, rebuildRailMQ, syncRailLayout, toggleRailLock } from "./rail-panel.js";
import { esc } from "./esc.js";
import { themeChoice, applyTheme } from "./theme.js";
import { syncStill } from "./motion.js";
import { render } from "./render.js";
import { closeNotePane } from "./note-pane.js";
import { deckOn, syncDeck } from "./deck.js";
import { applyUiLang } from "./repaint.js";
import { pillsLocked, togglePillsLock, syncLayoutPrefs } from "./pills-box.js";
import { rereadCollapsed } from "./collapse.js";
import { applyStoredFactsSize } from "./facts.js";
import { agentName, accountAddress, typeAgentName, agentNameNote, markAgentNameNoteSeen } from "./agent.js";
import { eHost, eAskOnce, eSizeState, eSizeSet, eSizeShow, E_AI_OFF_KEY, eAiOn, eAiModel, eAiFacts, eAiBroken, eTellAi, E_SEARCH_AI_OFF_KEY, eSearchOn, eTellSearch } from "./host.js";
import { armSearch, clearSearchMeaning } from "./search-meaning.js";
import { hooks } from "./hooks.js";
import { lapseNote, moveHeldNote, keptApartNotes, relayElsewhereNote, teamLeads, teamNameOf, teamTitle, teamPolicySaid, relayDesk, forgetTeamLead, onJoinPainted } from "./team-join.js";
import { pack } from "./pack.js";
import { openScreenTab, registerScreen, screenFindChanged, screenOn, screens } from "./screen-tabs.js";
import { aboutPageHtml } from "./about.js";
import { openUpdatePage, updateAbout } from "./update-offer.js";
import { accOpen } from "./dialog.js";
import { E_VERSION } from "./env.js";
import { sxIcon } from "./sx-icons.js";
import { flowColumns, focusKey, focusSame, originOf } from "./dom.js";
import { orgModel, orgRanks, orgSaid, rewordSent, syncOrgMark } from "./org-model.js";
import { rewordState, rewordSwitchSet } from "./card-reword.js";
import { SIGNIN_NAMES, signinCheckWords, signinNow, signinShown, signinParts, signinSay, signinNoSeat, signinTold, signinActsHtml, signinWhen, signinProvidersHtml, signinIdentHtml, signinInvitedLine, signinInviteJoinHtml, signinInviteHeading, signinJoinRefusedNow, signinJoinRefusedHtml, signinJoinWaitWords, signinChoosingNow, signinDoorsHtml, signinDoorRefusedNow,
  signinAct, signinStart, signinOnChange, signinPreviewHtml, signinLinkHtml, signinLinkSelect, signinManaged, signinKeepsAccount, signoutTabsWords,
  signinCapHolds, signinStranded, signinStrandedWords, signinWaiting, signinWaitingWords, syncNow, syncLine, syncState, syncStateWords, syncSet, syncOnChange, syncOpened, syncConsent,
  firstSigninOpenNow, deskDoorState, deskDoorLines, deskSeatShort, buyOffered, doorDay, signinCopy, signinCopied } from "./signin.js";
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
  return '<div class="sc-list sc-two"><div class="sc-row" id="setHotkeyRow"><div class="sc-label">'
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
  Promise.resolve(h.setHotkey(want)).then(r=>{
    /* The desktop's refusal is said by the row itself, with the command beside it. */
    if(!(r && r.ok)){ if(!(r && r.why==="desktop")) toast(hotkeyWhy(r&&r.why,want)); return undefined; }
    if(accel==null) lsDel(E_HOTKEY_KEY); else lsSet(E_HOTKEY_KEY,accel,true);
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
/* How old the team's news is, in the words the rest of the page already uses for a short age, and as a date once it is
   old enough that a stopped relay should be visible. */
function headAgeWords(at){
  const min=Math.floor(Math.max(0, Date.now()-at)/60000);
  if(min<1) return t("just now");
  if(min<60) return t("{N} min ago").split("{N}").join(String(min));
  return fileStamp(at);
}
function teamHeadNote(h){
  const said=t("Newest revision {E}, published {WHEN}. Team message: {AGE}.")
    .split("{E}").join(h.edition).split("{WHEN}").join(h.published).split("{AGE}").join(headAgeWords(h.t));
  let others=(h.editions||[]).filter(e=>e.catalog!==h.catalog);
  others=others.filter(e=>e.newer); /* plant:head-newer */
  if(!others.length) return said;
  /* The copywriter's words: one other in a sentence of its own, more after a colon, so Polish needs no plural forms. */
  return said+" "+(others.length===1?t("Another catalog of the team has a newer revision."):t("Other catalogs of the team with a newer revision: {N}.").split("{N}").join(String(others.length)));
}
/* A team as Settings shows it: the lead's name and Leave this team.
   Machine policy would undo a leave, so the button is not offered where it names the lead. `bar` says the way
   back, before the press. The button wears danger, the same class as Delete: the leave destroys the pin, the
   sealed keys and bars the team once its Undo has lapsed. The head, where the shell has one, is a note under the
   name: the newest edition, when it was published, how old the news is, and how many of the team's other catalogs
   have an edition newer than this desk has loaded. It never disables a control. A listed catalog with no edition yet says that this desk waits for the lead's first edition. */
function teamOtherLeadNote(){
  const v=signinNow(), c=v && v.managed ? v.managed.contact : "";
  return c ? t("Your organisation has assigned this computer to a different team leader. Contact: {CONTACT}.").split("{CONTACT}").join(c)
    : t("Your organisation has assigned this computer to a different team leader. Contact your IT department.");
}
function teamRowHtml(l,status,bar){
  const notes=[l.removed?t("This team no longer includes this desk."):status,
    l.otherLead?teamOtherLeadNote() /* plant:other-lead-words */
    :l.policy?t("The organisation's IT sets this desk's team."):bar?t("After leaving a team, this desk can join it again with a new invitation from its team leader."):""];
  if(l.head) notes.push(teamHeadNote(l.head)); /* plant:head-show */
  if(l.awaitsEdition) notes.push(t("No revision is published for this team yet. The first opens here automatically."));
  if(l.lapse) notes.push(lapseNote(l.lapse)); /* plant:lapse-row */
  if(l.moveHeld) notes.push(moveHeldNote(l.moveHeld)); /* plant:move-held-words */
  notes.push(...keptApartNotes(l)); /* plant:kept-apart-shown */
  /* The shell's push socket is down on this network while its asks are answered. */
  if(l.asking) notes.push({text:t("On this network the team's updates arrive about once a minute, not live."),
    tip:t("This network blocks the live connection. Etiuda Desk checks for updates about once a minute instead.")});
  if(l.relayElsewhere) notes.push(relayElsewhereNote(l)); /* plant:elsewhere-row */
  /* A team with its own name carries its lead beside it; one never renamed is named "{FIRST}'s team" from its lead. */
  const named=teamNameOf(l);
  if(named && l.lead) notes.unshift(t("Led by {LEAD}").split("{LEAD}").join(l.lead)); /* plant:team-name-lead */
  return '<div class="set-row"><div class="set-label">'+(named?'<span data-i18n-skip>'+esc(named)+'</span>':esc(teamTitle(l)))
    +notes.filter(Boolean).map(n=>typeof n==="object"?'<small title="'+esc(n.tip)+'">'+esc(n.text)+'</small>':'<small>'+esc(n)+'</small>').join("")+'</div><div class="set-ctl">'
    +(l.policy||l.waiting?'':'<button type="button" class="btn danger" data-leave-team="'+esc(l.team)+'">'+esc(t("Leave this team"))+'</button>')
    +'</div></div>';
}
/* Leave this team is one click, the person's own. The pin, the sealed keys and the bar stay until the
   offer lapses; Undo leaves the desk as it still is. The shell's leave, the one it is today, runs when
   the offer ends without Undo, and the screen is drawn again where it is open. A second click while the
   offer stands does not start another: the offer already on screen is the way back. */
let leaveHold="";
function leaveThisTeam(team, from){
  team=String(team||"");
  if(!team || leaveHold) return;
  leaveHold=team;
  const drop=()=>{ if(leaveHold===team) leaveHold=""; };
  const repaint=()=>{ if(document.getElementById("setBody")) paintSettings(); };
  offerUndo("This desk will leave this team.", ()=>{ drop(); repaint(); }, ()=>{
    if(leaveHold!==team) return;
    leaveHold="";
    forgetTeamLead(team, repaint);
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
function keysHtml(chord){
  return '<span class="sx-keys">'+String(chord||"").split("+").filter(Boolean).map(k=>'<kbd>'+esc(k)+'</kbd>').join("")+'</span>';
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
  if(!signinManaged(v) || signinWaiting(v)) return "";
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
  if(signinWaiting(v)){ const s=signinWaitingWords(); return '<div class="sgn-top col"><p class="sgn-say" data-signin-waiting><b>'+esc(s[0])+'</b><span>'+esc(s[1])+'</span></p></div>'; } /* plant:card-waiting */
  /* The desk's key not kept by a non-persistent profile (section 12): the card says so and offers nothing that would make a new desk. */
  if(signinStranded(v)){ const s=signinStrandedWords(v); return '<div class="sgn-top col"><p class="sgn-say" data-signin-stranded><b>'+esc(s[0])+'</b><span>'+esc(s[1])+'</span></p></div>'; }
  const p=signinParts(v), choosing=signinChoosingNow();
  if(v.signedIn && !choosing){
    const keeps=signinKeepsAccount(v), managed=signinManaged(v), address=accountAddress();
    /* The address and the provider on one line under the name. A managed computer offers no other account. */
    let h='<div class="sgn-top"><div class="sgn-top-row">'+signinIdentHtml({initial:p.initial, picture:p.picture, name:p.name, sub:(address && p.sub ? address+" · " : "")+p.sub, off:p.off})
      +(keeps ? '' : '<span class="sgn-acts">'+(managed ? '' : '<button type="button" class="btn" data-signin-act="another">'+esc(t("Use another account"))+'</button>') /* plant:card-keeps */ /* plant:card-managed-another */
      +'<button type="button" class="btn" data-signin-act="out">'+esc(t("Sign out"))+'</button></span>')+'</div>'+accountManagedHtml(v, true);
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
    +'<p class="sgn-cap">'+esc(t("This desk signs in with a Microsoft or Google account to hold its seat. The sign-in is checked at etiuda.dev. The licence service keeps the account's name and address and shows them only to the team leaders and administrator of the licence it asks to join."))+'</p></div>'; /* plant:account-privacy-full */
  if(choosing && v.signedIn) h+='<span class="sgn-acts"><button type="button" class="btn" data-signin-act="keep">'+esc(t("Cancel"))+'</button></span>';
  return h+'</div>';
}
/* Buy, where the shell names an order page (shell/main.js orderAddress); the shell builds the address, so the page names none. */
/* The service's word that the account's licence is paid by a subscription (board 1020): Buy is then the subscription's portal, never a second
   order. The shell builds the address and names it only where the provider gave one; the page learns a yes or no (shell/main.js signinViewOf). */
function buyPays(v){ return !!(v && v.signedIn && v.buy && v.buy.pays); }
const PAY_NAMES={stripe:"Stripe", paddle:"Paddle"};
function payName(p){ return PAY_NAMES[p] || ""; }
function payDay(at){ return new Date(at).toLocaleDateString(uiLang()==="pl" ? "pl-PL" : "en-GB",{day:"numeric", month:"short", year:"numeric"}); }
function buyPaysRow(v){
  const p=v.buy.pays, who=payName(p.provider);
  if(p.previousOwner) return row("buy","forward",t("This account's licence"),t("The licence is paid until {DATE}, on the previous owner's account.").split("{DATE}").join(payDay(p.until)),""); /* words: the designer's */
  return p.portal
    ? row("buy","forward",t("This account's licence"),t("This account already pays for a licence, so this opens its subscription at {PROVIDER}, where seats for team members are added.").split("{PROVIDER}").join(who), /* words: the copywriter's */
      '<button type="button" class="btn" data-e-open="buy">'+esc(t("Add seats…"))+'</button>')
    : row("buy","forward",t("This account's licence"),t("This account already pays for a licence, so a second one cannot be bought."),"");
}
/* A payment the service holds naming the account, newest, one line by its kind. The title is a placeholder (the copywriter gave the lines only). */
const PAY_HELD_LINES={
  "already-pays":"A second payment from this account, of {DATE}, is held: the licence it already pays for takes more seats at {PROVIDER} instead, and the second payment is refunded.",
  "managed":"A payment from this account, of {DATE}, is held, because this account's organisation holds its Etiuda licence. It is refunded or attached by hand, and this line then goes by itself.",
  "review":"A payment from this account, of {DATE}, is held for a look by hand. It is refunded or attached to a licence, and this line then goes by itself.",
  "pending":"{PROVIDER} has not yet confirmed this account's payment of {DATE}. The licence comes by itself once it does."
};
function payHeldRow(h){
  const line=PAY_HELD_LINES[h.kind];
  if(!line) return null;
  return row("payment","forward",t("Payment") /* words: placeholder */,t(line).split("{DATE}").join(payDay(h.at)).split("{PROVIDER}").join(payName(h.provider)),"");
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
  const managed=signinManaged(v) || v.licenceManaged;
  if(v.refused==="trial-full") return row("seat","app",label,join(signinSay("trial-full", v)),""); /* plant:gives-trial-full */
  if(signinNoSeat(v)) return row("seat","app",label,managed
    ? t("Signed in. No seat is free on the organisation's licence. Access begins automatically when one is free.")
    : t("Signed in. Access begins automatically when a seat on the licence is free."),"");
  if(ds.state==="ended"){ const r=row("seat","app",label,join(deskDoorLines(ds)),""); r.dot=true; return r; } /* plant:account-seat-dot */
  if(ds.state==="working"){ /* plant:account-seat-state */
    if(managed) return row("seat","app",label,t("Your organisation gave this account its licence and decides who uses Etiuda on this computer."),""); /* plant:gives-managed */
    const lines=deskDoorLines(ds), asks=ds.waitingOnLead ? lines[1] : "";
    if(ds.seatOn==="trial") return row("seat","app",label,asks,val(acctFill(t("Trial, until {DATE}"),"{DATE}",day(ds.deskEnd)))); /* plant:gives-trial */
    if(ds.seatOn==="team") return row("seat","app",label,asks,val(acctFill(t("Team's licence, until {ENDS}"),"{ENDS}",day(ds.ends)))); /* plant:gives-team */
    if(ds.seatOn==="own") return row("seat","app",label,asks,val(acctFill(t("Own licence, paid until {ENDS}"),"{ENDS}",day(ds.ends)))); /* plant:gives-own */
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
  /* A team with no name of its own is already named by its lead ("{FIRST}'s team"), so the lead is not said again. */
  if(p.team) return row("team","people",t("Team"),doorSaid,
    p.team.name ? '<span class="sgn-val">'+(p.team.lead ? t("{TEAM}, led by {LEAD}") : "{TEAM}").split("{TEAM}").map(x=>esc(acctFill(x,"{LEAD}",p.team.lead))).join('<span data-i18n-skip>'+esc(p.teamName)+'</span>')+'</span>' /* plant:account-name-skip */
      : val(p.teamName));
  if(v.doors.length && v.seat==="held") return row("team","people",t("Team"),doorSaid||t("This licence has a team. If the team leader has accepted this account before, a request to join adds this computer as soon as the team leader's Studio receives it. Otherwise the team leader can send an invitation."),signinDoorsHtml(v.doors));
  if(v.joinWait) return row("team","people",t("Team"),signinJoinWaitWords(v).join(" "),"");
  /* A managed computer is told how its organisation admits it, whether or not it holds a seat. */
  if(signinManaged(v)) return row("team","people",t("Team"),doorSaid||t("No team has accepted this account yet. The catalog opens automatically once a team leader accepts it.") /* plant:no-team-managed */,"");
  if(v.seat==="held") return row("team","people",t("Team"),doorSaid||t("This computer holds a seat. Etiuda Desk works with its own catalog."),""); /* plant:account-desk-only */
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
    status.push(accountGivesTile(v, ds), accountComputersTile(v), accountTeamTile(v, p));
    /* A managed computer shows the provider it is held to. */
    if(v.managed && v.managed.provider) status.push(row("signin","user",t("Sign-in"),"",lockedHtml(signinHeldTo(v.managed))));
    /* The invitations waiting, each with its Join (board 1017). */
    v.invited.forEach(x=>status.push(row("invited","people",signinInviteHeading([x]),signinInvitedLine(x),signinInviteJoinHtml(x))));
    if(signinJoinRefusedNow()) status.push({key:"joinno", html:signinJoinRefusedHtml()});
    if(cause) status.push(row("cause","check",t("Licence"),cause,""));
    if(buy) buying.push(buyRow(v));
    else if(held) buying.push(held);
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
    /* Policy holds sync on and the folder was never allowed: the button asks the provider at the person's press alone (syncConsent). */
    : s.line==="ungiven-held" ? '<button type="button" class="btn" data-e-open="store-on" data-sync-act="allow">'+esc(t("Allow\u2026"))+'</button>'
    : seg("sync",[{v:"off",t:t("Off")},{v:"on",t:t("On")}], s.on?"on":"off", s.held)
      +(s.held ? '<span class="sgn-lock">'+ICON_LOCK+esc(t("Set by your organisation"))+'</span>' : "");
  /* Where the folder's consent was never given, On is the person's trusted click that opens the provider's page (syncConsent). */
  if(s.line==="ungiven") sw=sw.replace('<button type="button" data-val="on"','<button type="button" data-e-open="store-on" data-val="on"');
  const words=syncStateWords(state), r=row("sync","teams",t("Sync across computers"),words,sw);
  r.hintHtml='<span class="sx-state" data-sync-state="'+state+'">'+esc(words)+'</span>'
    +(reason ? ' <button type="button" class="sx-why" data-sync-act="why" aria-expanded="false">'+esc(t("Details"))+'</button>' : "")
    +(canDelete ? '<span class="sx-line"><button type="button" class="sx-why" data-sync-act="delete">'+esc(t("Delete the synced copy"))+'</button></span>' : "");
  return r;
}
/* THE REASON BEHIND THE PRESS: a bubble hung from the button, the row's reason as the shell last said it. A repaint of the row draws it
   again from the new button, or takes it away where the state no longer has a reason. */
let syncWhyShut=null;
function syncWhyClose(){ if(syncWhyShut){ const f=syncWhyShut; syncWhyShut=null; f(); } }
function syncWhyOpen(btn){
  syncWhyClose();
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
  btn.setAttribute("aria-expanded","true");
  const drop=hangBubble(el, ()=>document.querySelector('#setBody [data-sync-act="why"]'), {leave:syncWhyClose});
  /* A press elsewhere or Escape takes it away; the press on the button itself toggles it. */
  const onDown=e=>{ if(!el.contains(e.target) && !(e.target.closest && e.target.closest('[data-sync-act="why"]'))) syncWhyClose(); };
  const onEsc=e=>{ if(e.key==="Escape" && el.isConnected){ e.preventDefault(); e.stopPropagation(); syncWhyClose(); } };
  addEventListener("pointerdown", onDown, true);
  addEventListener("keydown", onEsc, true);
  syncWhyShut=()=>{
    removeEventListener("pointerdown", onDown, true); removeEventListener("keydown", onEsc, true);
    drop(); el.remove();
    const b=document.querySelector('#setBody [data-sync-act="why"]'); if(b) b.setAttribute("aria-expanded","false");
  };
  /* The conflict's notice ends once its reason has been on the page (signin.js syncOpened). */
  if(s.line==="conflict") syncOpened();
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
    +'<p>'+esc(t("The synced copy on our service is deleted, and so is the key to it in your account. Each computer keeps what it has. A computer signed in later starts without it, unless another computer still syncs. A reply deleted while sync is off may come back once sync is on again. If it does, delete it once more."))+'</p>'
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
  el.querySelector("#eSyncDel").onclick=()=>{ shut(); syncSet("everywhere").then(()=>{ if(document.getElementById("setBody")) paintSettings(); }); };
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
  box.querySelectorAll('[data-sync-act="allow"]').forEach(b=>{ b.onclick=()=>syncConsent().then(()=>{ if(document.getElementById("setBody")) paintSettings(); }); });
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
    row("glass","expand",t("Blur effects"),
      t("Blurred panel backgrounds and the blur behind dialogs. Turn off if text reads less clearly, or the machine struggles."),
      onoff("glass", !document.body.classList.contains("glass-off"),
        t("Panels and the dialog backdrop are blurred"),
        t("Panels are flat and opaque, and a dialog only darkens what is behind it"))),
    /* Reads as what it GIVES; the stored key still reads as what it takes away, so an existing choice survives. */
    row("motion","refresh",t("Animations"),
      t("Transitions, slides, and the replies re-sorting themselves. Switches itself off when your system asks for reduced motion."),
      onoff("motion", lsGet("eMotionOff")!=="1",
        t("All animations"),
        t("Every change appears at once, without animation")))
  ].filter(Boolean)}];
}
function layoutGroups(){
  return [
    {head:t("Columns"), rows:[
      row("cols","layout",t("Columns"),t("How many columns of replies to show. Auto fits as many as the window has room for."),
        seg("cols",[{v:"1",t:t("1"),tip:t("Always a single column")},
                    {v:"2",t:t("2"),tip:t("Always two columns, however wide the window is")},
                    {v:"auto",t:t("Auto"),tip:t("As many as fit without making a column too narrow to read")}], colMode())),
      row("colfloor","expand",t("Narrowest column"),
        t("How narrow a column may get before Auto drops one. Wider means fewer, roomier columns."),
        '<div class="set-slider"><input type="range" id="setColFloor" min="'+COL_FLOOR_MIN+
          '" max="'+COL_FLOOR_MAX+'" step="'+COL_FLOOR_STEP+'" value="'+colFloor()+
          '" aria-label="'+esc(t("Narrowest column"))+'">'+
          '<output id="setColFloorOut">'+Math.round(colFloor()*remPx())+'px</output></div>')
    ]},
    {head:t("What stays docked"), rows:[
      row("raillock","intents",t("Lock the scenario panel"),
        t("Keep it docked even when the window is narrow, instead of letting it hide itself."),
        onoff("raillock", railLocked(),
          t("The panel is docked at any window width"),
          t("The panel hides itself when the window gets narrow"))),
      row("pillslock","categories",t("Lock the category bar"),
        t("Keep every category row visible, instead of collapsing to two lines."),
        onoff("pillslock", pillsLocked(),
          t("Every category row is visible"),
          t("The bar keeps two rows, and Ctrl shows the others")))
    ]},
    {head:t("Replies"), rows:[
      row("notehover","note",t("Notes on hover"),
        t("Open a reply's internal note when the pointer rests on the reply."),
        onoff("notehover", document.body.classList.contains("note-hover"),
          t("The note opens automatically, and the reply shows no i"),
          t("The i on the reply opens the note"))),
      row("deck","cards",t("Stack a reply's alternatives and steps"),
        t("A reply with several alternatives or steps shows the first, with the others behind it until the pointer rests on the reply or the arrow keys reach it."),
        onoff("deck", deckOn(),
          t("The first alternative or step in front, the others laid out under the pointer"),
          t("Every alternative and step laid out on the reply, one below the other")))
    ]}
  ];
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
  const rows=teamLeads().map((l,i,all)=>({key:"team", html:teamRowHtml(l, "", i===all.findIndex(x=>!x.policy))}));
  /* What machine policy set and this desk cannot use, in the shell's own words, first in the section. */
  const policySaid=teamPolicySaid();
  if(policySaid.length) rows.unshift({key:"teampolicy", html:'<div class="set-row" data-row="teampolicy">'+sxIcon("desks")+'<div class="set-label">'+esc(t("Team"))
    +policySaid.map(l=>'<small>'+esc(l)+'</small>').join("")+'</div></div>'});
  return rows.length ? [{rows}] : [];
}
/* THE AI SECTION'S WORDS, the built-in model's while it ranks and the organisation's while that one does, so the lines that say
   nothing leaves this computer are drawn only while it is true; {HOST} in the second is filled from `st`, the shell's answer. */
function aiWords(st, builtin, organisation){
  return orgRanks(st) ? organisation.split("{HOST}").join(String(st.host||"")) : builtin;
}
/* The AI section's lede: the built-in model's, or while the organisation's ranks, the mark's sentence by the two switches. */
function aiLede(){
  const st=orgModel();
  if(orgRanks(st)) return orgSaid(eSearchOn(), eAiOn()).split("{HOST}").join(String(st.host||""));
  return eAiModel() ? t("The model that suggests scenarios and searches by meaning, and what it does on this computer.") : t("The model that ranks search and suggestions");
}
/* After either switch moves: the lede, the model row and its note on the selected text, on the page already drawn, say what is sent now. */
function syncAiWords(){
  const box=settingsHost();
  if(!box) return;
  const lede=sxOn==="ai" && !sxQuery ? box.querySelector("p.lede") : null;
  if(lede) lede.textContent=aiLede();
  /* The model row's line says what is sent, with or without the Rewording sentence, so it follows the same switches. */
  const st=orgModel(), rowLine=orgRanks(st) ? box.querySelector('[data-row="orgmodel"] .set-label small') : null;
  if(rowLine) rowLine.textContent=orgModelSentLine(st);
  const note=box.querySelector("#setSuggestNote");
  if(note) note.textContent=suggestNoteText(st);
  const pill=box.querySelector(".ai-state");
  if(pill){ pill.textContent=aiStateText(st); pill.classList.toggle("off", aiSwitchedOff(st)); }
  hugDottedGround(box);
}
/* THE MODEL'S CARD: what the desk carries, as the shell's facts give it, or while the organisation's model ranks, that service and its model
   and where it is reached. Nothing here is typed beside the shell's word: no facts, no card. */
function orgServiceName(id){
  const name={openai:"OpenAI", anthropic:"Anthropic", google:"Google Gemini", azure:"Azure OpenAI", compatible:t("Another OpenAI-compatible service")};
  return name[id]||String(id||"");
}
function aiSwitchedOff(st){ return !orgRanks(st) && !eAiOn() && !eSearchOn(); }
function aiStateText(st){
  if(orgRanks(st)) return t("Ready, at {HOST}").split("{HOST}").join(String(st.host||""));
  return aiSwitchedOff(st) ? t("Switched off") : t("Ready, on this computer");
}
/* The built-in model works only where the shell says it is there and has not failed; a card with a size and a Ready for a model that is not there would lie. */
function aiBuiltinWorks(){ return eAiModel() && !eAiBroken(); }
function aiCardHtml(st){
  const org=orgRanks(st), f=org || !aiBuiltinWorks() ? null : eAiFacts();
  if(!org && !aiBuiltinWorks()) return st ? '<div class="ai-model ai-gone" data-row="aimodel"><span class="ai-mark">'+sxIcon("ai")+'</span><div class="ai-name">'+esc(t("The built-in model is not available on this computer."))+'</div></div>' : "";
  if(!org && !f) return "";
  const pl=uiLang()==="pl", host=String(st && st.host || "");
  const lang=pl ? "pl-PL" : "en-GB", part=(k,v)=>'<div><dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd></div>';
  let name, small, by="", state, facts;
  if(org){
    name=String(st.model||"");
    small=t("{SERVICE}, the organisation's own service").split("{SERVICE}").join(orgServiceName(st.provider));
    state=aiStateText(st);
    facts=part(t("Runs"), t("At {HOST}, not on this computer.").split("{HOST}").join(host)); /* what is sent is said once, on the model row beneath */
  }
  else {
    const n=parseInt(f.parameters, 10), at=String(f.converted||"").split("-").map(Number);
    const params=t("{N} million").split("{N}").join(String(n||""));
    const when=at.length===3 ? new Date(Date.UTC(at[0], at[1]-1, at[2])).toLocaleDateString(lang,{day:"numeric", month:"long", year:"numeric", timeZone:"UTC"}) : "";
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
    +'<span class="ai-state'+(aiSwitchedOff(st)?' off':'')+'">'+esc(state)+'</span>'+(by?'<div class="ai-by">'+esc(by)+'</div>':'')+'</div>'
    +'<dl class="ai-facts">'+facts+'</dl>';
}
/* The AI page: the model's card with the choice of which model ranks inside it, then what the model is used for. The card is drawn wherever a model
   can rank or the shell offers the choice; the uses where one can rank: the built-in model this desk carries, or the organisation's while it is on and ready. */
function aiGroups(){
  const st=orgModel(), rw=rewordState(), groups=[];
  const card=aiCardHtml(st), choice=orgModelRows();
  if(card || choice.length) groups.push({head:t("Model"), cls:"ai-card", rows:(card ? [{key:"aimodel", html:card}] : []).concat(choice)});
  if(!eAiModel() && !orgRanks(st)) return groups;
  return groups.concat([{head:t("Uses"), rows:[
    row("aisuggest","ai",t("Suggest scenarios"),
      aiWords(st,t("Reads the selected message on this computer and suggests the scenarios it is closest to. Off, suggestions come from matching words."),
        t("Sends the selected message, with up to 12 short pieces of the replies being ranked, to the organisation's model at {HOST} and suggests the scenarios it is closest to. Off, suggestions come from matching words.")),
      onoff("aisuggest", eAiOn(),
        aiWords(st,t("The model ranks the suggestions on this computer"),t("The organisation's model ranks the suggestions. The selected message and up to 12 short pieces of the replies are sent to {HOST}.")),
        t("Suggestions come from matching words, without the model"))),
    row("aisearch","ai",t("Search by meaning"),
      aiWords(st,t("From the third letter typed, the main search adds the replies and scenarios closest in meaning after those that match the words, ranked by the model on this computer. Off, it matches words only."),
        t("From the third letter typed, the main search adds the replies and scenarios closest in meaning after those that match the words, ranked by the organisation's model at {HOST}, to which the search text is sent with up to 12 short pieces of the replies being ranked. Off, it matches words only.")),
      onoff("aisearch", eSearchOn(),
        aiSearchOnLine(st),
        t("Off, it matches words only.")))
  ].concat(rw.at ? [
    /* The person's own switch for rewording: a row only where the organisation's model is in force, since it would turn nothing on or off
       elsewhere; its sentence names the address a reword goes to, the shell's one reading of it. */
    row("aireword","ai",t("Paraphrasing and translation"),
      t("Paraphrase on a reply and Your own words? in Quick replies send the text and the instruction to the organisation's model at {ADDRESS}, only when pressed. Turned off, they are hidden and nothing is sent.").split("{ADDRESS}").join(rw.at),
      onoff("aireword", rw.on))
  ] : [])}]);
}
function aiSearchOnLine(st){
  return aiWords(st, t("The model ranks the search beside word matches, on this computer"),
    t("The organisation's model ranks the search beside word matches. The search text and up to 12 short pieces of the replies are sent to {HOST}."));
}
/* THE MODEL THAT RANKS SEARCH AND SUGGESTIONS, where the host can say: built-in, or the organisation's own service, whose
   fields open under the row. What machine policy set is shown as set and takes no change. The key is never drawn back. */
function orgModelSentLine(st){
  return (rewordSent() ? t("The search text, the selected message the suggestions come from, and up to 12 short pieces of the replies being ranked are sent to {HOST} and nowhere else. So are the text to paraphrase, correct or translate and the instruction, when pressed.") : t("The search text, the selected message the suggestions are made from and up to 12 short pieces of the replies being ranked are sent to {HOST}, and nowhere else.")).split("{HOST}").join(String(st.host||""));
}
/* What becomes of the text selected for Quick replies, said beside the model it may go to, where the host holds the hotkey:
   while the organisation's model ranks the suggestions, it goes to that model at {HOST}. */
function suggestNoteText(st){
  return orgRanks(st) && eAiOn()
    ? t("Suggests up to five scenarios from text selected in another program. Its first 1,500 characters are sent to {HOST} for this, with up to 12 short pieces of the replies, and not kept here.").split("{HOST}").join(String(st.host||""))
    : t("Suggests up to five scenarios from text selected in another program. The text is not kept or sent.");
}
function orgModelRows(){
  const st=orgModel();
  if(!st) return [];
  const m=st.managed||{}, org=st.choice==="organisation", set=t("Set by the organisation");
  const lines=[];
  if(!org) lines.push(t("The built-in model works on this computer only."));
  else if(orgRanks(st)) lines.push(orgModelSentLine(st));
  else if(!st.keyNoService) lines.push(t("Until the service, its address, the model and the key are filled in, the built-in model ranks on this computer."));
  if(st.keyNoService) lines.push(t("The organisation has set an AI service key without naming the service, so it cannot be used. Its IT department can name it."));
  if(m.choice) lines.push(set, t("Whoever manages Etiuda for the organisation can change this."));
  (st.ignored||[]).forEach(n=>lines.push(t("Group Policy names an AI service setting Etiuda Desk cannot use, so it is ignored: {NAME}").split("{NAME}").join(String(n))));
  const choice=seg("orgmodel",[{v:"builtin",t:t("Built-in, on this computer")},{v:"organisation",t:t("The organisation's")}], org?"organisation":"builtin", !!m.choice);
  const html='<div class="set-row" data-row="orgmodel">'+sxIcon("ai")+'<div class="set-label">'+esc(t("The model that ranks search and suggestions"))
    +lines.map(l=>'<small>'+esc(l)+'</small>').join("")
    +(hotkeyHost()?'<small id="setSuggestNote">'+esc(suggestNoteText(st))+'</small>':'')+'</div><div class="set-ctl">'+choice+'</div>'
    +(org?orgModelFieldsHtml(st, set):"")+'</div>';
  return [{key:"orgmodel", html}];
}
function orgModelFieldsHtml(st, set){
  const m=st.managed||{};
  const services=Array.isArray(st.services) ? st.services : [];
  const own=(services.filter(s=>s.id===st.provider)[0]||{}).endpoint||"";
  const opts=(st.provider?"":'<option value="" selected></option>')
    +services.map(s=>'<option value="'+esc(s.id)+'"'+(s.id===st.provider?" selected":"")+'>'+esc(orgServiceName(s.id))+'</option>').join("");
  const tip=(fixed,words)=>' title="'+esc(fixed?set:words)+'"'+(fixed?" disabled":"");
  const field=(id,label,ctl)=>'<label for="'+id+'">'+esc(label)+'</label>'+ctl;
  let h='<div class="om-fields" data-row="orgmodel-fields">'
    +field("omService",t("Service"),'<select id="omService"'+(m.provider?tip(true,""):"")+'>'+opts+'</select>');
  /* The address only where the service has none of its own, or one was given in its place. */
  if(st.provider && (!own || st.endpoint)) h+=field("omAddress",t("Address"),'<input type="text" id="omAddress" autocomplete="off" spellcheck="false"'
    +' placeholder="'+esc(own||"https://")+'" value="'+esc(st.endpoint||"")+'"'
    +tip(m.endpoint, own ? t("Left empty, the service's own address is used: {URL}").split("{URL}").join(own)
      : t("Needed for this service: the full https address the organisation gives for it."))+'>');
  h+=field("omModel",t("Model"),'<input type="text" id="omModel" autocomplete="off" spellcheck="false" value="'+esc(st.model||"")+'"'
    +tip(m.model, t("The model's name exactly as the service lists it."))+'>');
  h+=field("omKey",t("Key"),'<input type="password" id="omKey" autocomplete="off" spellcheck="false" value=""'
    +tip(m.key, t("Kept on this computer, sealed by the system for this account, and never written to a log."))
    +(m.key ? ' placeholder="'+esc(set)+'"' : st.keyKept ? ' placeholder="'+esc(t("A key is saved. A new one replaces it."))+'"' : "")+'>');
  h+='<div class="om-test"><button type="button" class="btn" id="omTest" title="'+esc(t("Asks the model for a one-word answer. Nothing from the catalog or a conversation is sent."))+'">'
    +esc(t("Test the connection"))+'</button><span id="omTestLine" role="status"></span></div></div>';
  return h;
}
/* A refusal from the shell, in words; `fields` is what the save tried, for the frames that name it. */
function orgModelWhy(why, fields){
  const f=fields||{};
  return why==="managed" ? t("The AI service is set by the organisation's Group Policy, so this setting cannot be changed here.")
    : why==="provider" ? t("Not sent. Etiuda Desk does not know the AI service named in the settings: {NAME}").split("{NAME}").join(String(f.provider||""))
    : why==="endpoint" ? t("Not sent. The AI service's address must be a full https address with no user name, query or fragment: {URL}").split("{URL}").join(String(f.endpoint||""))
    : why==="unsealed" ? t("The key was not saved. This computer has no open keyring to store it for this account.")
    : why==="keyring" ? t("The AI service's key needs a keyring to be kept, and none is open on this computer, so it was not saved.")+" "+t("Installing or unlocking GNOME Keyring or KDE Wallet, then reopening Etiuda Desk, makes it available.") /* plant:ai-keyring */
    : why==="model" ? t("That model name could not be kept, so the one before stands.")
    : why==="key" ? t("The new key could not be saved. The previous key is still in use.")
    : t("The setting could not be saved.");
}
/* What the connection test came back with, in words: what is missing before anything was sent, or what the service said. */
function orgTestLine(r){
  const host=String(r && r.host || ""), model=String(r && r.model || ""), why=r && r.why;
  const at=s=>s.split("{HOST}").join(host).split("{MODEL}").join(model);
  /* The wait to one decimal place, with the decimal sign of the interface's language. */
  if(r && r.ok && Number.isFinite(r.ms)) return at(t("Connected: {HOST} answered in {SECONDS} s, model {MODEL}."))
    .split("{SECONDS}").join((r.ms/1000).toFixed(1).replace(".", uiLang()==="pl" ? "," : "."));
  if(r && r.ok) return at(t("Connected: {HOST} answered, model {MODEL}."));
  return why==="provider" ? t("No AI service is set up yet. One is chosen from the Menu, under Settings, then AI.")
    : why==="endpoint" ? t("Needed for this service: the full https address the organisation gives for it.")
    : why==="model" ? t("Not sent. No model is named for the AI service. Name it in Settings, under AI.")
    : why==="key" ? t("Not sent. No key is saved for this address.")
    : why==="keyNoService" ? t("Not sent: the organisation set a key without naming its service.")
    : why==="waiting" ? t("Not sent: Etiuda Desk could not yet read what the organisation's IT set for this computer.")
    : why==="keyAway" ? t("Not sent. The key set in Group Policy is used only with the address the policy sets or the service's own, not an address typed here.")
    : why==="late" ? t("The AI service did not answer in time, so the request was given up.")
    : why==="busy" ? t("The AI service is busy. Try again later.")
    : why==="unreached" ? at(t("{HOST} could not be reached, so the connection is not confirmed."))
    : at(t("{HOST} answered with an error, so the connection is not confirmed."));
}
function orgModelHostCall(){
  const h=eHost();
  return h && typeof h.deskAiSave==="function" ? h : null;
}
/* One field saved as it changes, as every row here is, then the screen and the mark drawn again from what the shell keeps. */
function orgModelSave(fields){
  const h=orgModelHostCall();
  if(!h) return;
  const was=document.activeElement && document.activeElement.id;
  Promise.resolve().then(()=>h.deskAiSave(fields)).then(r=>{
    if(!r || r.ok!==true) toastRefusal(orgModelWhy(r && r.why, fields));
    /* A key never follows a changed address: the shell forgot the one kept for the old one, so the key is asked for again. */
    else if(r.keyDropped===true) toast(t("The saved key belonged to the previous service or address and was removed. Enter a key for this one in the Key field."));
    paintSettings();
    syncOrgMark();
    const host=settingsHost(), back=was && host && host.querySelector("#"+was);
    if(back) try{ back.focus({preventScroll:true}); }catch(e){ back.focus(); }
  }, ()=>toastRefusal(orgModelWhy("")));
}
function wireOrgModelRow(box){
  const on=(id,ev,fn)=>{ const el=box.querySelector(id); if(el) el["on"+ev]=fn; };
  on("#omService","change",e=>orgModelSave({provider:String(e.target.value||"")}));
  on("#omAddress","change",e=>orgModelSave({endpoint:String(e.target.value||"")}));
  on("#omModel","change",e=>orgModelSave({model:String(e.target.value||"")}));
  on("#omKey","change",e=>{ const v=String(e.target.value||""); e.target.value=""; if(v.trim()) orgModelSave({key:v}); });
  const test=box.querySelector("#omTest"), line=box.querySelector("#omTestLine"), h=eHost();
  if(test && h && typeof h.deskAiTest==="function") test.onclick=()=>{
    if(line) line.textContent=t("Testing…");
    test.disabled=true;
    Promise.resolve().then(()=>h.deskAiTest()).then(r=>{
      test.disabled=false;
      if(line) line.textContent=orgTestLine(r);
    }, ()=>{ test.disabled=false; if(line) line.textContent=orgTestLine({}); });
  };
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
    {id:"appearance", icon:"appearance", name:t("Appearance"), lede:t("How the app looks and moves."), groups:appearanceGroups()},
    {id:"layout", icon:"layout", name:t("Layout"), lede:t("How the screen is laid out."), groups:layoutGroups()},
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
  const body=(s.id==="appearance" || s.id==="layout")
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
  sxOn=""; sxQuery="";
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
  sxOn=id; sxQuery="";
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
  let tpl=t("{NAME} comes from your account: the first name and the first letter of the surname. Replies that sign with your name use it, and the team leader sees this desk by it. It can be changed here at any time.");
  if(note.form==="whole") tpl=t("{NAME} is the name on your account. Replies that sign with your name use it, and the team leader sees this desk by it. It can be changed here at any time."); /* plant:agent-note-form */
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
  syncWhyClose();
  box.innerHTML=settingsPageHtml(sxOn,sxQuery);
  paintKeysInline();
  wireHotkeyRow(box);
  wirePage(box);
  translateTree(box);
  syncAgentNameBubble(box); /* plant:agent-note-show */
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
  let floor=22.5;
  try{ floor=colFloor(); }catch(e){}
  cols.style.setProperty("--sx-floor", Math.round(28+((floor-12.5)/37.5)*36)+"px");
}
function wirePage(box){
  box.querySelectorAll("[data-open]").forEach(b=>{
    b.onclick=()=>showSection(b.getAttribute("data-open"));
  });
  /* Live while dragging: the whole point is watching the columns re-form. */
  syncColFloorRow();
  const cf=box.querySelector("#setColFloor"), cfo=box.querySelector("#setColFloorOut");
  if(cf){
    cf.oninput=()=>{
      const v=+cf.value;
      if(cfo) cfo.textContent=Math.round(v*remPx())+"px";
      nsSet("Floor",String(v));
      /* The floor is a term of the dock threshold, so the panel answers the new setting without a reload. */
      rebuildRailMQ(); syncRailLayout();
      render();
      syncDeskLook();
    };
  }
  wireTeamRows(box);
  wireOrgModelRow(box);
  wireAccountRows(box);
  /* Stored on the keystroke, like every other row here: there is no Save on this screen. */
  const nameBox=box.querySelector("#setAgentName");
  if(nameBox) nameBox.oninput=()=>typeAgentName(nameBox.value);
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
          if(on && syncNow().line==="ungiven") syncConsent().then(()=>{ if(document.getElementById("setBody")) paintSettings(); });
          else syncSet(on ? "on" : "here").then(()=>{ if(document.getElementById("setBody")) paintSettings(); });
          return;
        }
        /* THE CLASS MOVES, THE ELEMENT STAYS: a rebuilt seg arrives with .on already on the right button, so
           the thumb would be born at its destination with nothing to travel from. */
        if(b.classList.contains("on")) return;
        sbox.querySelectorAll("button").forEach(x=>x.classList.remove("on"));
        b.classList.add("on");
        if(seg==="theme"){
          /* "System" is the state eTheme is in before anyone touches the header toggle; deleting the key restores it. */
          if(v==="system") lsDel("eTheme"); else lsSet("eTheme",v);
          applyTheme();
          if(v==="system") toast(t("Theme follows the system"));
        }
        else if(seg==="size"){ const z=eSizeSet(+v); if(z) eSizeShow(z.percent); } /* plant:size-seg */
        else if(seg==="cols"){
          nsSet("Cols",v);
          rebuildRailMQ(); syncRailLayout();   // single column asks the panel for less room
          render();
          syncColFloorRow();
          syncDeskLook();
          toast(v==="auto"?t("Columns fit the window"):(v==="1"?t("Single column"):t("Two columns")));
        }
        else if(seg==="glass"){
          document.body.classList.toggle("glass-off",!on);
          if(!on) lsSet("eGlassOff","1"); else lsDel("eGlassOff");
          toast(on?t("Blur effects on"):t("Blur effects off"));
        }
        else if(seg==="motion"){
          if(on) lsDel("eMotionOff"); else lsSet("eMotionOff","1");
          syncStill();
          toast(on?t("Animations on"):t("Animations reduced"));
        }
        /* The locks call the app's own togglers rather than writing their keys, so the Menu label, the panel and
           the pin button follow exactly as they do from the Menu. */
        else if(seg==="notehover"){
          document.body.classList.toggle("note-hover",on);
          if(on) lsDel("eNoteHover"); else lsSet("eNoteHover","0");
          closeNotePane();
          toast(on?t("Notes open on hover"):t("Notes open from the i"));
        }
        else if(seg==="deck"){
          if(on) lsDel("eDeckOff"); else lsSet("eDeckOff","1");
          syncDeck();
          toast(on?t("Alternatives and steps stack behind the first"):t("Alternatives and steps laid out one below the other"));
        }
        else if(seg==="aisuggest"){
          if(on) lsDel(E_AI_OFF_KEY); else lsSet(E_AI_OFF_KEY,"1");
          eTellAi();
          syncOrgMark();
          syncAiWords();
          toast(on?aiWords(orgModel(),t("Suggestions from the built-in model"),t("Suggestions from the organisation's model")):t("Suggestions from matching words"));
        }
        else if(seg==="aireword"){
          rewordSwitchSet(on);
          syncOrgMark();
          syncAiWords();
          try{ render(); }catch(e){}
        }
        else if(seg==="aisearch"){
          if(on) lsDel(E_SEARCH_AI_OFF_KEY); else lsSet(E_SEARCH_AI_OFF_KEY,"1");
          eTellSearch();
          syncOrgMark();
          syncAiWords();
          if(on) armSearch(); else clearSearchMeaning();
          try{ render(); }catch(e){}
          try{ hooks.drawIntentRail(); }catch(e){}
          toast(on?aiSearchOnLine(orgModel()):t("Off, it matches words only."));
        }
        else if(seg==="orgmodel") orgModelSave({choice:v==="organisation"?"organisation":"builtin"});
        else if(seg==="raillock"){ if(railLocked()!==on) toggleRailLock(); }
        else if(seg==="pillslock"){ if(pillsLocked()!==on) togglePillsLock(); }
        else if(seg==="startwin"){
          const host=closeHost();
          if(host){ try{ host.setLoginItem(on); }catch(e){} }
        }
        else if(seg==="closehow"){
          const quit=v==="quit";
          if(quit) lsSet("eQuitOnClose","1"); else lsDel("eQuitOnClose");
          const host=closeHost();
          if(host){ try{ host.setClosePolicy(quit); }catch(e){} }
          toast(quit?t("Closing the window will quit Etiuda Desk."):t("Stay in the tray"));
        }
        else if(seg==="notesmaster"){
          const host=eHost();
          if(host && typeof host.setTrayNotes==="function"){ try{ host.setTrayNotes(on); }catch(e){} }
        }
        else if(seg==="notecatalog"){
          if(on) lsDel("eNotifyCatalogOff"); else lsSet("eNotifyCatalogOff","1");
        }
        /* No repaint: the class above is the whole visual change, and rebuilding would undo the slide it started. */
      };
    });
  });
  /* The language list is a select, not a switch: it is meant to hold more than two. Every label on the screen
     changes, the tab's name with them, so the whole screen is drawn again. */
  const ls=box.querySelector("#setUiLang");
  if(ls) ls.onchange=()=>{
    setUiLang(ls.value);
    const name=(UI_LANGS.filter(l=>l.code===uiLang())[0]||{}).label||ls.value;
    const host=settingsHost();
    if(host){ renderSettings(host); const again=host.querySelector("#setUiLang"); if(again) again.focus(); }
    drawTabs();
    toast(t("Interface language")+": "+name);
  };
  syncDeskLook();
}
function paintKeysInline(){
  const host=settingsHost(), box=host && host.querySelector("#scListInline");
  const q=scFold(sxQuery).trim();
  /* The section's own name brings every shortcut, as settingsFound brings the section whole. */
  if(box) wireShortcutsList(box, paintKeysInline, q && scFold(t("Keyboard shortcuts")).indexOf(q)>=0 ? "" : q);
}

/* The floor decides how many columns AUTO fits, and nothing at all when the count is fixed. Greyed and
   disabled rather than hidden: a dimmed control says "this belongs to Auto". */
function syncColFloorRow(){
  const sl=document.querySelector("#setColFloor");
  if(!sl) return;
  const auto=colMode()==="auto";
  sl.disabled=!auto;
  const r=sl.closest(".set-row");
  if(r) r.classList.toggle("set-row-off",!auto);
}

/* EVERY SETTING, and nothing that is not one: a card edit, a favourite, a hidden entry or a hand-sorted order is
   WORK and none of it is touched here, which is what lets this be one button that acts at once with an Undo. A
   name typed into a field and the language a tab is worked in are not settings. Every key this clears is named
   HERE, where both a reader and tests/storage-keys.js look for the list. */
function resetAllSettings(){
  const from=originOf(document.getElementById("setReset"));
  const was={};
  ["eTheme","eGlassOff","eMotionOff","eUiLang","ePillsLock","eRailLock","ePills","eRail",
   "eShortcuts","eHdrPills","eNoteHover","eDeckOff","eRailW","eFactsW","eFactsH","eEdPlace","eCollapsed",E_HOTKEY_KEY,"eQuitOnClose",
   "eNotifyCatalogOff",E_AI_OFF_KEY,E_SEARCH_AI_OFF_KEY]
    .forEach(k=>{ was[k]=lsGet(k); try{ lsDel(k); }catch(e){} });
  was[nsKey("Cols")]=nsGet("Cols"); was[nsKey("Floor")]=nsGet("Floor");
  nsDel("Cols"); nsDel("Floor");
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
  /* The AI page's two choices live in the shell: rewording on, and the built-in model ranking. A choice the organisation's policy holds stays. */
  const rewordWas=rewordState().on, ai=orgModel();
  const choiceWas=ai && ai.choice==="organisation" && !(ai.managed && ai.managed.choice) ? "organisation" : "";
  if(!rewordWas) rewordSwitchSet(true); /* plant:reset-reword */
  const setChoice=c=>{
    if(!host || typeof host.deskAiSave!=="function") return;
    Promise.resolve().then(()=>host.deskAiSave({choice:c})).then(()=>{ repaintScreen(); syncOrgMark(); }, ()=>{});
  };
  if(choiceWas) setChoice("builtin"); /* plant:reset-choice */
  /* The size of everything goes back to 100 in every open window at once, and Undo gives it back. */
  const sizeWas=eSizeState();
  eSizeShow((eSizeSet(100) || { percent:100 }).percent); /* plant:size-reset */
  applyPrefs();
  repaintScreen();
  offerUndo("Settings reset", ()=>{
    Object.keys(was).forEach(k=>{ const v=was[k]; if(v==null) lsDel(k); else lsSet(k,v); });
    if(host && typeof host.setLoginItem==="function"){ try{ host.setLoginItem(loginWas); }catch(e){} }
    if(host && typeof host.setTrayNotes==="function"){ try{ host.setTrayNotes(notesWere); }catch(e){} }
    if(host && typeof host.setTrayBubble==="function"){ try{ host.setTrayBubble(bubbleWas); }catch(e){} }
    if(sizeWas){ const z=eSizeSet(sizeWas.percent); if(z) eSizeShow(z.percent); }
    if(!rewordWas) rewordSwitchSet(false);
    if(choiceWas) setChoice(choiceWas);
    applyPrefs();
    repaintScreen();
  }, null, from);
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
  document.body.classList.toggle("note-hover", lsGet("eNoteHover")!=="0");
  document.body.classList.toggle("glass-off", lsGet("eGlassOff")==="1");
  syncStill();
  try{ syncDeck(); }catch(e){}
  try{ loadShortcuts(); }catch(e){}
  try{ applyTheme(); }catch(e){}
  try{ applyUiLang(); }catch(e){}
  try{ syncLayoutPrefs(); }catch(e){}
  try{ syncRailLayout(); }catch(e){}
  try{ drawPills(); }catch(e){}
  eTellSearch();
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
  orgModelWhy,
  applyPrefs,
  repaintScreen,
  hotkeyFromEvent,
  hotkeyNoteSay,
  wireHotkeyRow,
  settingsBodyHtml,
  settingsSections,
  settingsNavHtml,
  settingsPageHtml,
  settingsFound,
  resetAllSettings,
  wireTeamRows
};
