/* REWORD ON A CARD: a card's words reworded by the organisation's own model at a press. The menu closes at the choice; what happens then is
   said in the line under the reply, and the result stands in the reply with its new words tinted, copying as it is, until Save keeps it as the
   person's edit through the editor's rule or Put back shows the card as it was. Untouched, it lasts until the page is next opened, in the
   conversation it was asked in: card-model.js keeps it, in this page's memory alone, and nothing writes it anywhere. The button and the menu
   exist only while the shell names the service it sends to (aiState). */
import { REWORDED, rewordKeep, rewordRun, rewordRunKeep, rewordRunDrop, rewordRunsStop, rewordShown, rewordConv, findCard, baseCard, cardText, cardLang,
  overrideAgainstBase, putOverride, stampChanged, splitPartsRaw, cardTitle } from "./card-model.js";
import { cardFieldKey } from "./card-fields.js";
import { VAR_TOKEN_RE } from "./variables.js";
import { pack, savePack, packSnapshot, packUndoFor } from "./pack.js";
import { eLayer } from "./storage.js";
import { hooks } from "./hooks.js";
import { eHost, eAsk } from "./host.js";
import { hangBubble } from "./bubble.js";
import { esc } from "./esc.js";
import { t, offerUndo } from "./ui-lang.js";
import { originOf } from "./dom.js";
import { cssEsc } from "./css-esc.js";
import { cutLeaves, dismissNode } from "./motion.js";
import { v2PlainMarker, v2PartText } from "./catalog-v2.js";
import { marginMarkWords } from "./card-margin.js";
import { replyText, replyLine, lineAct, lineShut } from "./reply-line.js";
import { editionDiffHtml } from "./edition-marks.js";
import { fill, FILL_A, FILL_B, FILL_M_A, FILL_M_B } from "./intent-text.js";
import { ICON_LINT_WARNING } from "./icons.js";

/* On the 24 grid with the Edit pencil beside it, so the pair matches: the lines stroked at the set's weight, the sparkle filled in the
   accent tone as the pencil's tip is, with no stroke. */
const ICON_REWORD='<svg class="ic ic-24" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4.2 9.6h8.4"/><path d="M4.2 14.4h15.6"/><path d="M4.2 19.2h10.8"/><path class="tt-a" fill="currentColor" stroke="none" d="M18 3.12c.36 2.28 1.2 3.12 3.48 3.48-2.28.36-3.12 1.2-3.48 3.48-.36-2.28-1.2-3.12-3.48-3.48 2.28-.36 3.12-1.2 3.48-3.48z"/></svg>';
/* The acts the menu offers, by the instruction the shell holds for each (shell/desk-ai.cjs REWORD_ACTS), and the line while each is waited for;
   "own" is the person's own words of how. */
const RW_ACTS=[["shorter","Shorter","Making it shorter…"],["friendlier","Friendlier","Making it friendlier…"],["natural","More natural","Making it more natural…"],
  ["compassionate","More compassionate","Making it more compassionate…"],["formal","More formal","Making it more formal…"]];
const RW_OWN=["own","As described","Rewriting it as described…"];
const rwAct=a=>RW_ACTS.find(x=>x[0]===a) || RW_OWN;
/* The host the shell names, asked at most once a second, since every card drawn asks: "" where there is no host, no reword
   in it, or no service in force, and then the button is absent. */
let rwHostAt=0, rwHostWas="";
function rewordHostNow(){
  const now=Date.now();
  if(now-rwHostAt<1000) return rwHostWas;
  rwHostAt=now;
  const h=eHost();
  let s=null;
  try{ s=h && typeof h.aiState==="function" && typeof h.reword==="function" ? h.aiState() : null; }catch(e){ s=null; }
  rwHostWas=s && typeof s.reword==="string" ? s.reword : "";
  return rwHostWas;
}
/* THE PERSON'S OWN SWITCH, as the shell holds it: `at` the address a reword would go to (empty where no organisation's model is in
   force, and then Settings draws no row), `on` whether the person has it on for themselves, on unless the shell says otherwise.
   Off, the shell names no host to the buttons, so they are absent, and it refuses a request however it is made. */
function rewordState(){
  const s=eAsk("aiState");
  return { at:s && typeof s.rewordAt==="string" ? s.rewordAt : "", on:!s || s.rewordOn!==false };
}
/* False where the shell says the choice was not written. */
function rewordSwitchSet(on){
  const h=eHost();
  let held=true;
  try{ if(h && typeof h.setReword==="function") held=h.setReword(!!on)!==false; }catch(e){}
  rwHostAt=0;
  if(!on){ closeRewordMenu(); rewordRunsStop(); }
  return held;
}
function rewordButtonHtml(){
  if(!rewordHostNow()) return "";
  const w=t("Paraphrase");
  return '<button type="button" data-act="reword" title="'+esc(w)+'" aria-label="'+esc(w)+'" aria-haspopup="dialog" aria-expanded="false">'+ICON_REWORD+'</button>';
}
/* Why a request brought nothing, and whether asking again can help. */
function rewordWhy(r){
  const w=r && r.why;
  return w==="toolong" ? ["Too long to paraphrase: the limit is 4000 characters.",false]
    : w==="paused" || w==="busy" ? ["The paraphrasing service is busy. Try again in a moment.",true]
    : w==="lost" ? ["The result lost a name or a part of the reply, so it is not shown.",true]
    : w==="switch" || w==="model" || w==="unavailable" || w==="refused" || w==="off" ? ["Paraphrasing is not available now.",false]
    : ["The paraphrasing service did not answer.",true];
}
/* The line under a reply while it is being reworded, after it failed, or while the result stands unsaved. */
function rewordLineHtml(m){
  const id=String(m.id||""), run=rewordRun(id), rw=rewordShown(m);
  if(run && run.state==="wait") return replyLine("e-line-wait", esc(t(rwAct(run.act)[2])), lineAct("stop", t("Cancel")));
  if(run && run.state==="fail") return replyLine("e-line-fail", ICON_LINT_WARNING+esc(t(run.why[0])),
    (run.why[1] ? lineAct("again", t("Try again")) : "")+lineShut("stop"));
  if(!rw) return "";
  return replyLine("e-line-done", "<b>"+esc(t(rwAct(rw.act)[1]))+"</b>"+esc(t("not saved")),
      lineAct("back", t("Put back"))+lineAct("again", t("Another try"))+lineAct("keep-rw", t("Save"), true))
    +(rw.no ? replyLine("e-line-fail", ICON_LINT_WARNING+esc(marginMarkWords(rw.no)), "") : "");
}
/* The words a paraphrase brought, tinted by phrase as the revision marks its own; what they took the place of is not shown. */
const FILL_SPANS=[[FILL_A,'<span class="fillx">'],[FILL_B,"</span>"],[FILL_M_A,'<span class="fillmiss">'],[FILL_M_B,"</span>"]];
function rewordDiffParts(m,L,ps,rw){
  const old=m.alt ? splitPartsRaw(rw.from).map(v2PartText) : [rw.from];
  if(old.length!==ps.length) return null;
  return ps.map((p,i)=>{
    const h=editionDiffHtml(fill(old[i],m,true),fill(p,m,true),FILL_SPANS,{del:"",ins:""});
    return h && h.replace(/<del class="e-del">[\s\S]*?<\/del>/g,"");
  });
}
/* The line's acts (list-pointer.js): true where `act` was one of them. */
function rewordLineAct(id, act){
  if(act==="stop"){ rewordRunDrop(id); hooks.rebuildCards(); }
  else if(act==="again"){ const x=rewordRun(id) || REWORDED.get(id); if(x) rewordStart(id, x.act, x.how); }
  else if(act==="back"){ rewordRunDrop(id); revertReword(id); }
  else if(act==="keep-rw") approveReword(id);
  else return false;
  return true;
}
/* ONE PRESS, ONE REQUEST: the card's own text in the language shown, its names as the catalog writes them and never the
   values filled in, with the act or the person's own words of how. A later press on the same reply, or Cancel, lets an answer go. */
function rewordStart(id,act,how){
  const m=findCard(id), h=eHost();
  if(!m || !h || typeof h.reword!=="function") return;
  const L=cardLang(m), from=cardText(m,"body",L); /* plant:reword-card-raw */
  if(!from) return;
  /* A paraphrase that stands is replaced only by a new one: a failure or Cancel leaves it. */
  const conv=rewordConv();
  const n=rewordRunKeep(id, {act:act, how:how||"", state:"wait"}, conv, L);
  const mine=()=>{ const x=rewordRun(id,conv,L); return !!x && x.n===n; };
  const fail=r=>{ if(!mine()) return; rewordRunKeep(id, {act:act, how:how||"", state:"fail", why:rewordWhy(r)}, conv, L); hooks.rebuildCards(); };
  hooks.rebuildCards();
  Promise.resolve(h.reword({act:act, words:from, how:act==="own" ? String(how||"") : "", to:""})).then(r=>{
    if(!mine()) return;
    if(!r || r.ok!==true || typeof r.text!=="string") return fail(r);
    if(!rewordKeepsShape(from, r.text, !!m.alt)) return fail({why:"lost"});
    rewordRunDrop(id,conv,L);
    const now=findCard(id);
    if(now && cardText(now,"body",L)===from) rewordKeep(id, {L:L, from:from, text:r.text, act:act, how:how||"", at:eLayer()}, conv);
    hooks.rebuildCards();
  }, ()=>fail(null));
}
/* A RESULT IS SHOWN ONLY AS A CARD OF THE SAME SHAPE: the same names filled in ({NAME_VOCATIVE}, {DATE:short}), each as often; and on a
   card of alternatives or steps, as many parts, each opening with the same mark line where it had one. */
const RW_MARK_RE=/^\[(step|alt)(:[^\x5d]*)?\]$/;
function rewordTokens(s){ return (String(s==null?"":s).match(VAR_TOKEN_RE)||[]).slice().sort().join("\n"); }
function rewordKeepsShape(from,to,alt){
  if(!String(to||"").trim() || rewordTokens(from)!==rewordTokens(to)) return false; /* plant:reword-tokens */
  if(!alt) return true;
  const a=splitPartsRaw(from), b=splitPartsRaw(to);
  if(a.length!==b.length) return false; /* plant:reword-parts */
  const mark=p=>{ const first=(String(p).split("\n")[0]||"").trim(); return RW_MARK_RE.test(first) ? first : ""; };
  const rest=p=>(mark(p) ? String(p).split("\n").slice(1).join("\n") : String(p)).trim();
  return a.every((p,i)=>mark(p)===mark(b[i]) && rest(b[i]).length>0);
}
let rwMenu=null;
function rwButtonOf(id){
  return [...document.querySelectorAll('#list .card[data-id] .cacts [data-act="reword"]')].filter(b=>b.closest(".card").dataset.id===id)[0]||null;
}
function closeRewordMenu(){
  if(!rwMenu) return;
  const was=rwMenu;
  rwMenu=null;
  try{ was.drop(); }catch(e){}
  removeEventListener("mousedown", was.outside, true);
  dismissNode(was.el);
  const b=rwButtonOf(was.id);
  if(b) b.setAttribute("aria-expanded","false");
}
/* The menu: the family's blue bubble below the reply's words, so they stay in sight. A press of an act, Go or Enter is the one thing that
   sends, and the menu closes at it: the line under the reply carries on, and other replies can be used meanwhile. */
function openRewordMenu(btn,id){
  if(rwMenu && rwMenu.id===id){ closeRewordMenu(); return; }
  closeRewordMenu();
  const host=rewordHostNow(), m=findCard(id);
  if(!host || !m) return;
  const el=document.createElement("div");
  el.className="bub bub-ask rw-bub"; el.id="eReword";
  el.setAttribute("role","dialog"); el.setAttribute("aria-labelledby","eRewordTitle");
  const how=t("Or say how");
  el.innerHTML='<h3 id="eRewordTitle">'+esc(t("Paraphrase this reply"))+'</h3><div class="rw-ways">'
    +RW_ACTS.map(a=>'<button type="button" class="btn" data-rw-act="'+a[0]+'">'+esc(t(a[1]))+'</button>').join("")+'</div>'
    +'<div class="rw-own"><input type="text" class="rw-how" id="eRewordHow" maxlength="200" autocomplete="off" spellcheck="false" placeholder="'+esc(how)+'" aria-label="'+esc(how)+'">'
    +'<button type="button" class="btn" data-rw-go disabled>'+esc(t("Go"))+'</button></div>'
    +'<div class="tour-actions"><button type="button" class="btn primary" id="eRewordNo">'+esc(t("Cancel"))+'</button></div>';
  cutLeaves();
  document.body.appendChild(el);
  const field=el.querySelector("#eRewordHow"), go=el.querySelector("[data-rw-go]");
  const drop=hangBubble(el, ()=>replyText(id)||rwButtonOf(id), {width:372, leave:closeRewordMenu});
  const outside=e=>{ if(!el.contains(e.target) && !(e.target.closest && e.target.closest('[data-act="reword"]'))) closeRewordMenu(); };
  addEventListener("mousedown", outside, true);
  rwMenu={el:el, id:id, drop:drop, outside:outside};
  btn.setAttribute("aria-expanded","true");
  const run=act=>{
    const words=act==="own" ? field.value.trim() : "";
    if(act==="own" && !words) return;
    closeRewordMenu();
    rewordStart(id, act, words);
  };
  el.addEventListener("click",e=>{
    const b=e.target.closest && e.target.closest("button[data-rw-act]");
    if(b) run(b.getAttribute("data-rw-act"));
  });
  go.onclick=()=>run("own");
  field.oninput=()=>{ go.disabled=!field.value.trim(); };
  el.addEventListener("keydown",e=>{
    if(e.key==="Escape"){ e.preventDefault(); e.stopPropagation(); closeRewordMenu(); const b=rwButtonOf(id); if(b) b.focus({preventScroll:true}); }
    else if(e.key==="Enter" && e.target===field && !e.isComposing){ e.preventDefault(); e.stopPropagation(); run("own"); }
  });
  el.querySelector("#eRewordNo").onclick=()=>closeRewordMenu();
  try{ el.querySelector("button[data-rw-act]").focus({preventScroll:true}); }catch(e){}
}
/* APPROVE IS THE EDITOR'S SAVE OF ONE FIELD: the body in the language reworded, stored as the editor stores it (an own card in
   place, a catalog card as an override against its base), then saved and drawn as any edit is, the "mod" mark with it. */
function approveReword(id){
  const r=REWORDED.get(id), m=findCard(id), conv=rewordConv();
  const line=r && m ? v2PlainMarker(m.alt,r.text) : "";
  /* Refused as the editor's Save refuses it: the paraphrase stays, with the line named beside it, until Revert or another takes its place. */
  if(line && rewordShown(m)===r){ rewordKeep(id, Object.assign({}, r, {no:line})); hooks.rebuildCards(); return false; }
  if(r) REWORDED.delete(id,r.L);
  const key=r ? cardFieldKey("body",r.L) : "";
  if(!r || !m || !key || cardText(m,"body",r.L)!==r.from){ hooks.rebuildCards(); return false; }
  const card='#list .card[data-id="'+cssEsc(id)+'"]';
  const from=originOf(document.querySelector(card+' [data-line="keep-rw"]'), ()=>document.querySelector(card+" > .chead"));
  const snapshot=packSnapshot();
  const moved={[key]:r.text};
  if(m._custom){
    const ix=(pack.custom||[]).findIndex(x=>x && x.id===id);
    if(ix<0){ hooks.rebuildCards(); return false; }
    const was=Object.assign({}, pack.custom[ix]);
    stampChanged(Object.assign(pack.custom[ix], moved), was);
  } else {
    const base=baseCard(id);
    if(!base){ hooks.rebuildCards(); return false; }
    putOverride(id, overrideAgainstBase(base, Object.assign({}, m, moved)));
  }
  const back=packUndoFor(snapshot);
  savePack([id]);
  hooks.rebuildCards();
  /* Undo gives the earlier words back and proposes the paraphrase again. */
  const title=cardTitle(findCard(id)||m);
  offerUndo(()=>t("Saved as your wording: {TITLE}").split("{TITLE}").join(title),
    ()=>{ back(); savePack([id]); rewordKeep(id, r, conv); hooks.rebuildCards(); }, null, from);
  return true;
}
function revertReword(id){
  REWORDED.delete(id);
  hooks.rebuildCards();
}

export {
  rewordState,
  rewordSwitchSet,
  rewordHostNow,
  rewordButtonHtml,
  rewordKeepsShape,
  rewordLineHtml,
  rewordLineAct,
  rewordDiffParts,
  openRewordMenu,
  closeRewordMenu,
  approveReword,
  revertReword
};
