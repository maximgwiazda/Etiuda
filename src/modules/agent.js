import { lsSet, lsGet, lsDel, lsTry, nsGet } from "./storage.js";
import { pax, roleSel } from "./dom.js";
import { cardTitle } from "./card-model.js";
import { syncGenderGlyph } from "./gender-drum.js";
import { t, translateTree, toast, TOAST_HAND_MS } from "./ui-lang.js";
import { esc } from "./esc.js";
import { lang } from "./app-state.js";
import { forThisConversation, scheduleTabSave } from "./tabs.js";
import { hooks } from "./hooks.js";
import { placeBubble } from "./bubble.js";
import { cutLeaves, dismissNode } from "./motion.js";
// The agent's own name: one stored value feeding two tokens, the burst that fills the cards
// with them, and the question asked once at the first run.

// ---- agent identity ------------------------------------------------------------
// One value feeding two tokens: {AGENT} is the text verbatim, /{INIT} the lowercase initials.
// "John Smith" gives display "John Smith" and init "js"; "John S." gives "John S." and "js".
/* {AGENT} reproduces exactly what was typed: abbreviating the surname is one employer's
   policy, not a fact about support work, and a licensed engine must not bake it in.
   Whitespace still collapses - a double space is a typo, not a style. {INIT} is a
   different token doing a different job. */
function agentParts(raw){
  const s=String(raw||"").trim().replace(/\s+/g," ");
  if(!s) return {display:"",init:""};
  const w=s.split(" ").filter(Boolean);
  const first=w[0];
  const last=(w.length>1 ? w[w.length-1] : "").replace(/\.+$/,"");  // "G." -> "G" for the initial
  return {
    display: s,
    init: (first.charAt(0)+(last.charAt(0)||"")).toLowerCase()
  };
}
/* THE NAME IS A STORED VALUE, NOT A FIELD. The box it lived in left the header with the rest of
   the tools, so it is read at the call rather than off an element: the two screens that write
   it, the first-run question and Settings, then have nothing to tell each other. Starts empty
   and is never seeded - a de-branded engine must not ship carrying its author's identity. */
const E_AGENT_KEY="eAgent";
const E_AGENT_AUTO_KEY="eAgentAuto";
const E_AGENT_NOTE_SEEN="eAgentNoteSeen";
function agentName(){ const v=lsGet(E_AGENT_KEY); return v!=null?String(v):""; }
/* The signed-in account's own name in full, kept by the shell beside the reply name and gone with the account. */
function accountName(){ const v=lsGet("eAccountName"); return v!=null?String(v).trim():""; }
function accountAddress(){ const v=lsGet("eAccountAddress"); return v!=null?String(v).trim():""; }
/* A name the desk could not save is taken back, and the replies and the field that asked follow. */
function setAgentName(v){ lsTry(E_AGENT_KEY,String(v||""),()=>{ renderFillsSoon(); hooks.nameRefused(); }); renderFillsSoon(); }
function readAgentAuto(){
  const raw=lsGet(E_AGENT_AUTO_KEY);
  if(!raw || raw==="typed") return null;
  try{
    const o=JSON.parse(raw);
    return o && typeof o==="object" && typeof o.name==="string" && o.name && (o.form==="initial" || o.form==="whole")
      ? {name:o.name, form:o.form} : null;
  }catch(e){ return null; }
}
/* Typing or clearing the field makes it the agent's own, so neither renewal nor another sign-in replaces it. */
function typeAgentName(v){
  lsTry(E_AGENT_AUTO_KEY,"typed",()=>{}); /* plant:agent-type-mark */
  setAgentName(v);
}
function agentNameNote(){
  if(lsGet(E_AGENT_NOTE_SEEN)==="1") return null;
  const auto=readAgentAuto();
  if(!auto || agentName().trim()!==auto.name) return null;
  return auto;
}
function markAgentNameNoteSeen(){
  lsSet(E_AGENT_NOTE_SEEN,"1",true);
}
/* A FILL IS A BURST, NOT AN EVENT. {AGENT}, {NAME_VOCATIVE} and {ROLE} are substituted while the cards
   are built, so a keystroke in one of those boxes used to rebuild all of them - 40ms of
   Firefox per letter, and a pasted name arrived visibly behind the hand. The value is stored
   on the keystroke; only the card text waits for the pause. Nothing racy hides in the wait:
   a copy re-runs fill() from the source, so the clipboard never reads the screen. */
let eFillT=0;
function renderFillsSoon(){
  if(eFillT) clearTimeout(eFillT);
  eFillT=setTimeout(()=>{ eFillT=0; hooks.render(); },110);
}
// The other field that fills the cards: re-rendered on the same pause, so the value
// appears in every card as it is typed rather than only when one is copied.
function wirePaxFill(){
  pax.oninput=()=>{
    syncGenderGlyph();
    renderFillsSoon();
    scheduleTabSave();
  };
}

// ---- asked for when the first signed reply is copied ------------------------------
const E_NAME_ASKED="eNameAsked";
const E_SIGN_RE=/\x7b(?:AGENT|INIT)\x7d/;
/* ASKED AT THE MOMENT IT IS NEEDED: the first copy of a reply that signs with the name, never at
   boot, when nothing on screen has shown what a name is for. Once for good: Later is an answer and
   the copy is then refused as any empty place is. */
function wantsAgentName(raw){
  return E_SIGN_RE.test(String(raw||"")) && !agentName() && lsGet(E_NAME_ASKED)!=="1";
}
function roleHeld(){ return !!(roleSel && String(roleSel.value||"").trim()); }
/* A reply naming a role while none is chosen, which the desk's own copy refuses (withAgentName). */
function wantsRole(raw){ return /\x7bROLE\x7d/.test(String(raw||"")) && !roleHeld(); }
/* The wheel's first appearance on the sample, said with its own line; false where it is already out. */
function bringOutRoleWheel(){
  if(!document.body.classList.contains("role-waits")) return false;
  document.body.classList.remove("role-waits");
  lsSet("eRoleSeen","1");
  toast(t("Beside the customer's name there is now a wheel: it sets the role of the person on the chat, for internal comments."),TOAST_HAND_MS);
  return true;
}
/** Runs `go` now, or once the question is answered, for the conversation it was asked in. Escape answers nothing and copies nothing,
 *  so the click can simply be made again. `anchor` is the reply the question hangs from. `card`, given where the copy is the
 *  desk's own, holds a reply that names a role while none is chosen: nothing is copied, so the clipboard keeps what it held. */
function withAgentName(raw,go,anchor,card){
  const names=/\x7bROLE\x7d/.test(String(raw||""));
  if(card && names){
    if(!roleHeld()){
      if(!bringOutRoleWheel()) toast(t("Not ready: {TITLE} needs a role, and none is chosen yet. Choose one beside the customer's name, then copy again.").split("{TITLE}").join(cardTitle(card)),TOAST_HAND_MS);
      return;
    }
  }
  if(names) bringOutRoleWheel();
  if(!wantsAgentName(raw) || document.querySelector(".e-name-inp")){ go(); return; }
  askAgentName(raw,forThisConversation(go),anchor);
}
/* THE ROLE WHEEL WAITS FOR ITS FIRST REPLY on the sample: beside the name it is a control nobody has
   been told about, so it is out of sight until a reply naming somebody of the team is copied, and
   withAgentName brings it out then with one line. A team's desk has it from the start. */
function syncRoleWheel(){
  document.body.classList.toggle("role-waits", nsGet("Sample")==="1" && lsGet("eRoleSeen")!=="1");
}
/* THE PREVIEW IS THE REPLY'S OWN SIGNING LINE, filled as the name is typed: the sentence holding
   the token, or, where the token stands alone on its line, the line above it as well. */
function signLines(raw){
  const lines=String(raw||"").split("\n");
  const i=lines.findIndex(l=>E_SIGN_RE.test(l));
  if(i<0) return [];
  const line=lines[i].trim();
  if(line.replace(/\/?\x7b(?:AGENT|INIT)\x7d/g,"").trim().length<3)
    return (i>0 && lines[i-1].trim()) ? [lines[i-1].trim(),line] : [line];
  return [line.split(/(?<=[.?!])\s+/).find(x=>E_SIGN_RE.test(x))||line];
}
/* THE NAME FIELD, one piece for the two places that ask: the tour's first step and the bubble at
   the first signed copy. The preview is the reply's own signing line where there is a reply, and
   none where there is not; it follows the CARD language, not the interface's. */
function nameFieldHtml(id,prevId){
  return '<input class="e-name-inp" id="'+id+'" autocomplete="off" spellcheck="false"'
    +' placeholder="'+esc(t("for instance, Kate"))+'">'
    +'<p class="e-greet" id="'+prevId+'" data-i18n-skip></p>';
}
function wireNameField(root,raw){
  const inp=root.querySelector(".e-name-inp"), prev=root.querySelector(".e-greet");
  if(!inp || !prev) return null;
  const shown=signLines(raw);
  inp.value=agentName();
  /* WITH NO SIGNING LINE the preview would only repeat what the field holds, so it is left out. */
  if(!shown.length){ prev.remove(); return inp; }
  const sync=()=>{
    const typed=inp.value.trim();
    const who=typed ? esc(typed) : '<span class="e-name-ph">'+esc(t("Kate"))+'</span>';
    const init=esc(agentParts(typed||t("Kate")).init);
    prev.innerHTML=shown.map(l=>esc(l).split("{AGENT}").join(who).split("{INIT}").join(init)).join("<br>");
  };
  inp.oninput=sync;
  sync();
  return inp;
}
// An answer, empty included: an empty name is "later", and the question is not asked again.
function keepAgentName(v){
  const s=String(v||"").trim();
  if(s){
    const auto=readAgentAuto();
    if(!auto || auto.name!==s) lsSet(E_AGENT_AUTO_KEY,"typed");
    setAgentName(s);
  }else{
    setAgentName("");
  }
  lsSet(E_NAME_ASKED,"1");
}
function nameAnswered(){ return lsGet(E_NAME_ASKED)==="1"; }
/* THE TOUR'S FIELD IS KEPT AS IT IS TYPED, so no way out of the step loses it. Emptied, it is no
   answer, and the first signed copy asks unless an answer stood before the step. */
function keepTypedName(v,answered){
  const s=String(v||"").trim();
  if(s){ typeAgentName(s); lsSet(E_NAME_ASKED,"1"); return; }
  typeAgentName("");
  if(!answered) lsDel(E_NAME_ASKED);
}
/** The question as a bubble hanging from the reply that was clicked, so it stands over whatever is
 *  on screen without covering it, and a click elsewhere leaves it standing. */
function askAgentName(raw,then,anchor){
  if(document.getElementById("eAgentAsk")) return;
  const wrap=document.createElement("div");
  wrap.className="bub bub-ask";
  wrap.id="eAgentAsk";
  wrap.setAttribute("role","dialog");
  wrap.setAttribute("aria-labelledby","eAgentTitle");
  wrap.innerHTML='<h3 id="eAgentTitle">How should your replies be signed?</h3>'
    +'<p>Customers see it in replies that introduce the agent. It can be changed at any time in Settings.</p>'
    +nameFieldHtml("eAgentInp","eAgentPrev")
    +'<div class="tour-actions">'
    +'<button type="button" class="btn" id="eAgentNo">Later</button>'
    +'<button type="button" class="btn primary" id="eAgentYes">Sign with this</button>'
    +'</div>';
  cutLeaves();
  document.body.appendChild(wrap);
  /* Appended straight to <body>, so the chrome roots never see it - swept here instead, at the
     one moment it exists, and before the preview is drawn. */
  translateTree(wrap);
  const inp=wireNameField(wrap,raw);
  const place=()=>{
    const r=(anchor && anchor.isConnected) ? anchor.getBoundingClientRect() : null;
    const m=(r && r.width) ? null : document.getElementById("settingsBtn"), b=m && m.getBoundingClientRect();
    if(r && r.width) placeBubble(wrap, {top:r.top, left:r.left, width:r.width, height:r.height}, {width:340});
    else if(b && b.width) placeBubble(wrap, {top:b.top, left:b.left, width:b.width, height:b.height}, {width:340});
    else wrap.setAttribute("data-side","none");
  };
  place();
  addEventListener("resize",place);
  const close=()=>{ removeEventListener("resize",place); dismissNode(wrap); };
  const save=()=>{ keepAgentName(inp.value); close(); if(then) then(); };
  // The bubble's own keys, and only while the keyboard is inside it.
  wrap.addEventListener("keydown",e=>{
    if(e.key==="Escape"){ e.preventDefault(); e.stopPropagation(); close(); }
    else if(e.key==="Enter" && e.target===inp){ e.preventDefault(); e.stopPropagation(); save(); }
  });
  wrap.querySelector("#eAgentYes").onclick=save;
  wrap.querySelector("#eAgentNo").onclick=()=>{ keepAgentName(""); close(); if(then) then(); };
  try{ inp.focus(); }catch(e){}
}

export {
  wirePaxFill,
  agentParts,
  agentName,
  accountName,
  accountAddress,
  setAgentName,
  typeAgentName,
  agentNameNote,
  markAgentNameNoteSeen,
  renderFillsSoon,
  askAgentName,
  nameFieldHtml,
  wireNameField,
  keepAgentName,
  keepTypedName,
  nameAnswered,
  wantsAgentName,
  wantsRole,
  withAgentName,
  syncRoleWheel,
};
