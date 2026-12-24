/* The window every dialog is drawn inside: the fold families, the opener and its chrome, the
   pass that fades a cut line, and the navigation an editor carries. */
import { markCutText } from "./cut-text.js";
import { edPanelClean, edPanelOpen, edPanelShow, edShowSpots } from "./ed-panel.js";
import { ICON_CHEVRON_R, ICON_MIN, ICON_X } from "./icons.js";
import { mgOpen } from "./app-state.js";
import { animateModalHeightFrom, animatePinnedHeight, cutLeaves, dismissNode, mgAccordion, mgPinCard, mgReduceMotion, M_MS, E_EASE, E_FLY } from "./motion.js";
import { formatActionChord } from "./shortcuts.js";
import { scStopCapture } from "./shortcuts-list.js";
import { dismissStandingUndo, offerUndo, t, tc, toast, translateTree, uiLang } from "./ui-lang.js";
import { hooks } from "./hooks.js";
import { E_NS, eLayer } from "./storage.js";
import { esc } from "./esc.js";
import { statusPlace } from "./status-text.js";
import { cssEsc } from "./css-esc.js";
import { modalEl, modalCard, $, focusKey, sameControl, originOf, wireFocusRing } from "./dom.js";

function modalOpen(){ return !modalEl.hidden; }
/* ---- SHARED MODAL BEHAVIOUR ---------------------------------------------------------------
   One implementation per behaviour, reused by every dialog. The height animator is the case
   in point: it operates on modalCard and nothing else, so it lives here rather than among
   any one dialog's code wearing its prefix. */
/* Which sections are open, by id. A Set like the Library's mgOpen, for the same reason: the
   state belongs to the user's session, not to the markup that gets rebuilt under it.
   Settings holds at most one - mgAccordion shuts the rest. */
/* Personal leads: it carries the interface language, which is the reason most people open
   Settings the first time and the only setting whose effect is visible as it changes. */
const accOpen=new Set(["personal"]);
/* Native disclosure, like Manage's sections and the editors' folds: the keyboard handling and
   the expanded state come from the element. `bodyHtml` is TRUSTED markup, the rest escaped. */
function accHtml(id,title,bodyHtml,note,tip){
  return '<details class="acc" data-acc="'+esc(id)+'"'+(accOpen.has(id)?" open":"")+'>'+
    '<summary'+(tip?' title="'+esc(tip)+'"':'')+'>'+
      '<span class="acc-tw" aria-hidden="true">'+ICON_CHEVRON_R+'</span>'+
      '<span class="acc-title">'+esc(title)+'</span>'+
      (note?'<span class="acc-note">'+esc(note)+'</span>':'')+
    '</summary>'+
    '<div class="acc-body">'+bodyHtml+'</div>'+
  '</details>';
}
/* ---- ONE COLLAPSIBLE SECTION FOR FORM DIALOGS ----------------------------------------------
   Anything that opens a form dialog calls this rather than writing the markup again: the
   marker, the summary and the aria wiring arrive together or not at all.
   `body` and `sum` are TRUSTED markup - callers esc() what they put in a summary. `label`
   is plain ENGLISH and must stay that way: translateTree remembers each node's English
   source and t() has no reverse lookup, so a label baked through t() at build time is
   stuck in whatever language the dialog was opened in. (Said WITHOUT the literal call:
   i18n-scan reads translator calls straight out of the file and cannot tell a comment from
   code, so a quoted example in prose becomes a phantom missing translation.) */
function mfSec(o){
  return '<details class="mf mf-fold'+(o.cls?" "+o.cls:"")+'" data-fold="'+esc(o.key)+'"'+
      (o.open?" open":"")+'><summary>'+
      '<span class="acc-tw" aria-hidden="true">'+ICON_CHEVRON_R+'</span>'+
      '<span class="mf-lab">'+esc(o.label)+'</span>'+
      (o.sum==null ? "" :
        '<span class="mf-sum"'+(o.sumId?' id="'+esc(o.sumId)+'"':"")+
        (o.sumSkip?' data-i18n-skip':"")+'>'+o.sum+'</span>')+
    '</summary>'+o.body+'</details>';
}
/* A question's folded rest: the lines `lines`, already translated, behind one "Details". "" where there is nothing to fold. */
function askDetails(lines){
  if(!lines.length) return "";
  return '<details class="mf-fold ask-more"><summary><span class="acc-tw" aria-hidden="true">'+ICON_CHEVRON_R+'</span>'
    +'<span class="mf-lab">'+esc(t("Details"))+'</span></summary>'+lines.map(x=>'<p>'+esc(x)+'</p>').join("")+'</details>';
}
/* ---- A CATEGORY IN THE LIBRARY'S TREE OPENS. Plain rows rather than a disclosure - see the
   note by .mg-cat - and no accordion either: a tree is reorganised rather than read, so
   several categories standing open at once is the point. */
function catToggle(el, key){
  if(!el) return;
  const open=!mgOpen.has(key);
  if(open) mgOpen.add(key); else mgOpen.delete(key);
  modalResize(()=>{
    el.classList.toggle("is-open", open);
    const body=el.querySelector(".mg-cat-body");
    if(body) body.hidden=!open;
    const btn=el.querySelector("[aria-expanded]");
    if(btn){
      btn.setAttribute("aria-expanded", open?"true":"false");
      btn.title=t(open?"Collapse":"Expand");
    }
  });
}
/** ONE PASS, as Manage does it. A two-phase version - the outgoing section folding away
 *  before the incoming one opened - was tried and judged more tiring to watch than the single
 *  movement; the twisty rotating on both rows carries the change instead. Do not re-propose
 *  the bounce. */
/* ONE WIRING FOR EVERY FOLD FAMILY - Settings' .acc, the editors' .mf-fold, Manage's sections.
   The summary records the height on the way in, because `toggle` fires after the flip: pointerdown,
   and keydown because Enter and Space on a summary never fire pointerdown. Observing, not
   intercepting - the disclosure, its keys and its aria stay native. `before` runs on every toggle,
   sibling-shut included, so an open-set stays true; `after` only for the fold the user turned. A
   programmatic open, with no press before it, animates nothing, which is right. */
function wireFolds(scope, sel, accSel, before, after){
  scope.querySelectorAll(sel).forEach(d=>{
    const sum=d.querySelector("summary");
    if(sum){
      sum.addEventListener("pointerdown",mgPinCard);
      sum.addEventListener("keydown",e=>{
        if(e.key==="Enter"||e.key===" "||e.key==="Spacebar") mgPinCard();
      });
    }
    d.addEventListener("toggle",()=>{
      if(before) before(d);
      if(d._accordion) return;                 // shut by its sibling opening; that one animates
      if(accSel) mgAccordion(d,accSel,scope);
      animatePinnedHeight();
      if(after) after(d);
    });
  });
}
/* ---- ONE OPENER FOR EVERY DIALOG. The WINDOW was always shared; what each dialog
   repeated was the four lines that OPEN it, and anything added to the opening sequence
   had to be added four times - the fourth gets forgotten. Focus handling, a modifier
   class, an aria hook all land in one place. Not a base class, deliberately: dialogs
   differ in exactly what they contain and wire, and a class would grow to fit Manage,
   leaving the others carrying hooks they never use. Behaviour is shared by calling one
   function; structure by passing arguments. */
/* WHAT THIS DIALOG IS EDITING, as a function rather than a string: Save keeps the screen
   open, so the heading has to be able to re-read a name the user has just changed. */
let modalNameFn=null;
function setDialogName(name){
  const h=modalCard&&modalCard.querySelector("h2");
  if(!h) return;
  const old=h.querySelector(".modal-name");
  if(old) old.remove();
  if(!name) return;
  const sp=document.createElement("span");
  sp.className="modal-name"; sp.textContent=name;
  h.insertBefore(sp, h.querySelector(".modal-nav")||h.querySelector("#modalX")||null);
}
function refreshDialogName(){ if(modalNameFn) setDialogName(modalNameFn()||""); }
/* RESET IS ALWAYS ON THE ROW, and answers a question that changes while the dialog is open:
   Save can give it something to discard. Rendering it only when there was something meant it
   appeared out of nowhere, and not until the next open, since Save does not rebuild the
   actions. The tooltip changes with the state, because "why is this off" has two answers. */
let modalResetFn=null, modalResetOn="", modalResetOff="";
function refreshDialogReset(){
  const b=modalCard&&modalCard.querySelector(".mf-reset");
  if(!b||!modalResetFn) return;
  const live=!!modalResetFn() || edEditionReset;
  b.disabled=!live || edGone;
  b.title=t(live?modalResetOn:modalResetOff);
}
/** Both halves of a heading that has to keep up with its own screen. */
/* After the editor's own Save the entry is what it wrote, so a line about a change underneath has said its piece. */
function refreshDialogChrome(){
  refreshDialogName(); refreshDialogReset();
  if(edSubject && !edGone){
    edEditionReset=false;
    edSubjectSig=edSubjectNow();
    const n=modalCard.querySelector(":scope > .modal-note");
    if(n) n.remove();
  }
}
function openDialog(cfg){
  if(!modalEl||!modalCard) return;
  edBeforeOpen(cfg);
  /* Null outside an editor. Written in place: this function is sliced out and run on its own. */
  edBaseline=null; edReturn=null;
  cutLeaves();
  /* WHERE THE KEYBOARD CAME FROM. Closing wipes the card, so whatever had focus goes with it
     and the next Tab starts from the top of the document. A dialog opened over another keeps
     the first opener: the screen underneath is about to be rebuilt. */
  if(modalEl.hidden){
    let from=document.activeElement;
    /* A ROW IN A MENU IS NOT SOMEWHERE TO GO BACK TO: the menu shuts as the dialog opens, and
       focus on a hidden control is focus on nothing. The door it stood behind is still there. */
    const wrap=(from && from.closest) ? from.closest(".menu-wrap") : null;
    if(wrap) from=wrap.querySelector(":scope > button")||from;
    modalOpener=(from && from!==document.body && from!==document.documentElement) ? from : null;
    modalOpenerKey=modalOpener ? focusKey(modalOpener,document.body) : null;
    modalOpenerKbd=lastInputWasKey;
  }
  setModalBack(cfg.back||null);
  modalNameFn=(typeof cfg.name==="function")?cfg.name:(cfg.name?()=>cfg.name:null);
  modalResetFn=(typeof cfg.resettable==="function")?cfg.resettable:null;
  modalResetOn=cfg.resetOn||"";
  modalResetOff=cfg.resetOff||"";
  /* THE CARD IS RESET, not added to. Modifier classes used to be removed by closeModal() - but
     a dialog opened OVER another never passes through it, so About's type scale could follow
     you into Maintenance. Rebuilding the class list from the base makes that impossible. */
  modalCard.className="modal-card"+(cfg.cls?" "+cfg.cls:"");
  modalCard.innerHTML=
    modalHead(t(cfg.title), cfg.lead, cfg.nav, modalNameFn?(modalNameFn()||""):"", cfg.place)+
    (cfg.sub?'<p class="modal-sub">'+cfg.sub+'</p>':"")+
    (cfg.body||"")+
    (cfg.actions?'<div class="modal-actions">'+cfg.actions+'</div>':"");
  modalEl.hidden=false;
  if(typeof cfg.wire==="function") cfg.wire();
  refreshDialogReset();     // the button is rendered enabled; this decides what it really is
  /* The dialog is swept AFTER its wiring, so anything the wire step injected is translated too.
     Every dialog goes through this function, which is what makes one line enough. */
  translateTree(modalCard);
  dressDialogInputs(modalCard);
  markCutText(modalCard);
  edAfterOpen(cfg);
  /* THE SCREEN TAKES THE KEYBOARD: where its wiring focused nothing inside it, the card itself
     holds it, so a key reaches the dialog rather than the page it covers. A cover over it and a
     tour bubble keep theirs. */
  const at=document.activeElement;
  if(!modalCard.contains(at) && !openCover() && !edResting() && !(at && at.closest && at.closest("#tourCard")))
    try{ modalCard.focus({preventScroll:true}); }catch(e){}
}
/* Wraps each of a dialog's text inputs once - see .mf .field-wrap. Before anything focuses a
   field: moving a focused element drops its focus. */
function dressDialogInputs(root){
  (root||document).querySelectorAll(".mf input:not([type]),.mf input[type=text]").forEach(i=>{
    if(i.parentElement && i.parentElement.classList.contains("field-wrap")) return;
    const w=document.createElement("span"); w.className="field-wrap";
    i.parentNode.insertBefore(w,i); w.appendChild(i);
  });
}
function modalResize(mutate){
  const card=modalCard;
  if(!card){ mutate(); return; }
  const before=card.getBoundingClientRect().height;
  mutate();
  animateModalHeightFrom(before);
}
/* PREV / NEXT IN AN EDITOR. One reviewer walking a catalog should not have to close and
   reopen for every entry. The list walked is the one ON SCREEN, so a filtered or searched
   view steps through what it shows rather than through the whole catalog. */
function edNavHtml(){
  /* The shortcut is named in the tooltip: the arrows are how it is found, and an icon
     cannot say Alt. */
  const lp=t("Previous")+" \u00b7 "+formatActionChord("edPrevEntry"),
        ln=tc("editor","Next")+" \u00b7 "+formatActionChord("edNextEntry");
  return '<span class="modal-nav">'
    +'<button type="button" class="modal-x nav-up" id="edPrev" title="'+esc(lp)
    +'" aria-label="'+esc(t("Previous"))+'">'+ICON_CHEVRON_R+'</button>'
    +'<button type="button" class="modal-x nav-dn" id="edNext" title="'+esc(ln)
    +'" aria-label="'+esc(tc("editor","Next"))+'">'+ICON_CHEVRON_R+'</button></span>';
}
/* Read off the CONTROLS rather than from each editor's own fields: three editors with
   different shapes all answer "has anything been typed" the same way, and a field added
   later is covered without being registered anywhere. */
/* Null outside an editor. An editor sets it when it wires; any other dialog is not an
   edit, and must not be compared with the editor that stood here before. */
let edBaseline=null, edBaseTyped=null;
/* The editor's own way back, the go edWireNav already undoes through. */
let edReturn=null;
/* The fields an editor holds; data-ed-skip marks a view of another field, or a box that only searches. */
function edFields(root){
  return Array.from(root.querySelectorAll("input,textarea,select")).filter(el=>!el.getAttribute || el.getAttribute("data-ed-skip")==null);
}
function edFormState(root){
  root=root||modalCard;
  if(!root) return "";
  const out=[];
  edFields(root).forEach(el=>{
    out.push((el.type==="checkbox"||el.type==="radio")?(el.checked?"1":"0"):String(el.value||""));
  });
  // segmented controls are buttons, not fields - the chosen one carries .on and its value
  root.querySelectorAll(".on[data-v]").forEach(el=>out.push(String(el.dataset.v||"")));
  return out.join("\u0001");
}
function edMarkClean(){ edBaseline=edFormState(); edBaseTyped=edTyped(); edPanelClean(modalCard); }
/* The typing itself, to be put back: every field's value in document order, its key, and which of the segmented
   buttons carried .on. A field is put back by its key, so a row that appears or goes between two arrivals moves no
   typing into another box: its id, else for a box or a radio its name and value, since a group shares one name.
   A field with no key is matched by place, only while the shape holds; a key the form holds twice, by nothing. */
function edKeyOf(el){
  const id=el.id || (el.getAttribute && el.getAttribute("data-ed-id"));
  if(id) return String(id);
  return (el.type==="checkbox"||el.type==="radio") ? String(el.name||"")+"="+String(el.value) : String(el.name||"");
}
function edTyped(root){
  root=root||modalCard;
  if(!root) return null;
  const els=edFields(root);
  return { fields:els.map(el=>(el.type==="checkbox"||el.type==="radio")?el.checked:String(el.value||"")),
           keys:els.map(edKeyOf),
           segs:Array.from(root.querySelectorAll("[data-v]")).map(el=>el.classList.contains("on")) };
}
/* `keep`, where given, names the places in `was` to put back, {f(i), s(i)}; the rest stay as drawn. */
function edRetype(was, keep){
  if(!was || !modalCard) return;
  const segs=Array.from(modalCard.querySelectorAll("[data-v]"));
  if(segs.length===was.segs.length) segs.forEach((el,i)=>{ if(was.segs[i] && (!keep || keep.s(i)) && !el.classList.contains("on")) el.click(); });
  const els=edFields(modalCard);
  const once=new Map(), twice=new Set();
  (was.keys||[]).forEach((k,j)=>{ if(!k) return; if(once.has(k)) twice.add(k); else once.set(k,j); });
  const same=els.length===was.fields.length;
  els.forEach((el,i)=>{
    const k=edKeyOf(el);
    const j=was.keys && k ? (once.has(k) && !twice.has(k) ? once.get(k) : -1) : (same ? i : -1);
    if(j<0 || (keep && !keep.f(j))) return;
    const v=was.fields[j];
    if(el.type==="checkbox"||el.type==="radio"){ if(el.checked!==v){ el.checked=v; el.dispatchEvent(new Event("change",{bubbles:true})); } }
    else if(String(el.value||"")!==v){ el.value=v; el.dispatchEvent(new Event("input",{bubbles:true})); }
  });
}
function edDirty(){ return edBaseline!==null && edFormState()!==edBaseline; }
/* For each field of the record `of`, its place in the record `held`: by key, else by place while the count holds, as edRetype
   matches them; -1 where it has none. */
function edPlaces(held, of){
  const keys=held.keys||[], once=new Map(), twice=new Set(), same=held.fields.length===of.fields.length;
  keys.forEach((k,j)=>{ if(!k) return; if(once.has(k)) twice.add(k); else once.set(k,j); });
  return of.fields.map((v,i)=>{
    const k=(of.keys||[])[i];
    if(held.keys && k) return once.has(k) && !twice.has(k) ? once.get(k) : -1;
    return same ? i : -1;
  });
}
/* What of record `was` the person typed over `base`, as edRetype's keep: a field the form gained since, where it holds anything. */
function edTouched(was, base){
  const at=edPlaces(base, was), sameSegs=(base.segs||[]).length===(was.segs||[]).length;
  const f=was.fields.map((v,i)=>at[i]<0 ? !!v : v!==base.fields[at[i]]);
  return {f:i=>f[i], s:i=>!sameSegs || was.segs[i]!==base.segs[i]};
}
/* Whether something the person typed changed underneath: `now` is the entry as it is drawn today. */
function edChangedUnder(base, was, now, keep){
  const b=edPlaces(base, was), n=edPlaces(now, was);
  const field=was.fields.some((v,i)=>keep.f(i) && b[i]>=0 && (n[i]<0 || (now.fields[n[i]]!==base.fields[b[i]] && now.fields[n[i]]!==v)));
  const segs=(was.segs||[]).length===(now.segs||[]).length && was.segs.some((v,i)=>keep.s(i) && v!==base.segs[i] && v!==now.segs[i] && now.segs[i]!==base.segs[i]);
  return field || segs;
}
function edPutBack(was, base){ edRetype(was, base ? edTouched(was, base) : undefined); }
/* What the editor in hand holds unsaved, as the Undo that brings it back: opened again on its entry as it stands then, the
   typed fields put back, in its section and place. An entry gone by then opens as a new one. Null where it holds nothing. */
function edKept(){
  if(!edDirty() || !(edAgain || edReturn)) return null;
  const typed=edTyped(), base=edBaseTyped, ret=edReturn, view=edViewOf(modalCard, edFieldIn(modalCard, document.activeElement));
  const again=edAgain || (()=>ret.go(ret.cur));
  const subject=edSubject, restore=edActiveWin && edActiveWin.restore, entry=edEntry;
  return ()=>edNavTo(()=>{
    if(subject && restore && subject()===null){ edAsNew(typed, restore(entry)); return; }
    again(); edPutBack(typed, base); edViewBack(view);
  });
}
/* A Save counts once the disk has it: taken at the press, called with the disk's yes. The window that pressed is then clean and
   its root is answered, unless more was typed in it meanwhile. */
function edSaving(){
  const win=edActiveWin, sent=edFormState(), typed=edTyped();
  return ()=>{
    if(!win || edWins.indexOf(win)<0) return null;
    if(win===edActiveWin){
      if(edHeld || edFormState()!==sent) return null;
      edMarkClean();
      return modalCard;
    }
    const sh=win.shell, st=win.state;
    if(!sh || !st || edFormState(sh)!==sent) return null;
    st.baseline=sent; st.baseTyped=typed; edPanelClean(sh); edMarks();
    return sh;
  };
}
/* The editor holding `node` brought to hand, for an Undo of something done in it: false where it is closed. */
function edBringNode(node){
  const rec=edWins.filter(r=>{ const el=edElOf(r); return !!el && el.contains(node); })[0];
  if(!rec) return false;
  if(rec!==edActiveWin) edActivate(rec, true);
  return true;
}
/* An Undo of something done inside an editor, its bubble marked with the node, does not outlive that editor. */
function edDropOffer(){
  const offer=document.getElementById("eUndo"), of=offer && offer.edOwner;
  if(!of) return;
  const stands=edWins.some(r=>{ const el=r===edActiveWin ? modalCard : r.shell; return !!el && el.contains(of); })
    || (!!edHeld && edHeld.kids.some(k=>k.contains(of)));
  if(!stands) dismissStandingUndo();
}
/* The field last in hand: a press on a head button or a section's row takes the focus, not the person's place in the text. */
const ED_TEXT=/^(TEXTAREA|INPUT|SELECT)$/;
function edFieldIn(root, at){
  if(at && ED_TEXT.test(at.tagName||"") && root.contains(at)) return at;
  const p=root && root.querySelector ? root.querySelector(".edp") : null, last=p && p.edLastField;
  return last && root.contains(last) && !(last.closest && last.closest(".edp-page[hidden]")) ? last : at;
}
/* Where the person is in an editor, the open section, the language's tab and the place in a field, so that a redraw or a
   return puts them back there; `at` is the field last in hand. */
function edViewOf(root, at){
  if(!root || !root.querySelector) return null;
  const tab=root.querySelector(".lang-tabs button.on[data-l]");
  const key=at && root.contains && root.contains(at) && at.getAttribute ? at.id || at.getAttribute("data-ed-id") : "";
  return {sec:edPanelOpen(root)||null, lang:tab ? tab.getAttribute("data-l") : null,
    at:key ? {key:String(key), start:typeof at.selectionStart==="number" ? at.selectionStart : null,
      end:typeof at.selectionEnd==="number" ? at.selectionEnd : null} : null};
}
/* An opener's second try at its first field gives way where the card already holds the caret, one put back among them. */
function edFocusUnless(focus){
  const at=document.activeElement, p=modalCard.querySelector(".edp");
  if(p && p.edNoCaret) return;
  if(!(at && ED_TEXT.test(at.tagName||"") && modalCard.contains(at))) focus();
}
function edViewBack(v){
  if(!v || !modalCard || !modalCard.querySelector) return;
  if(v.sec) edPanelShow(modalCard, v.sec);
  const tab=v.lang ? modalCard.querySelector('.lang-tabs button[data-l="'+cssEsc(v.lang)+'"]') : null;
  if(tab && !tab.classList.contains("on")) tab.click();
  const el=v.at && v.at.key ? modalCard.querySelector("#"+cssEsc(v.at.key)) : null;
  if(!el || !el.focus) return;
  mountModalBody();   // its move into the scrolling body would take the focus off again
  el.focus({preventScroll:true});
  if(v.at.start!=null && el.setSelectionRange){ try{ el.setSelectionRange(v.at.start, v.at.end); }catch(e){} }
  if(el.scrollIntoView) el.scrollIntoView({block:"nearest"});
}
/* `list` is what is on screen, `cur` the entry being edited, `go` opens a neighbour. The
   ends disable rather than wrap, so a dead arrow is how you know you are at one. */
/* NAVIGATION SAYS THE SUBJECT CHANGED, and the subject is the name. Only the name moves: the
   dialog is identical between entries, so moving the body would claim everything changed.
   .modal-body is mounted by an observer and is absent in this tick - measuring the height
   synchronously travels towards a card whose body has not arrived and is yanked back when it
   does. A microtask lands after the observer, still before paint. */
function edNavTo(run){
  const card=modalCard;
  const before=card?card.getBoundingClientRect().height:null;
  run();
  Promise.resolve().then(()=>{
    if(!mgReduceMotion()){
      const n=modalCard&&modalCard.querySelector("h2 .modal-name");
      if(n){ n.removeAttribute("data-ed"); void n.offsetWidth; n.setAttribute("data-ed","flip"); }
    }
    if(before!=null) animateModalHeightFrom(before);
  });
}
function edWireNav(list,cur,go){
  edMarkClean();
  edReturn={go:go, cur:cur};
  const i=list.indexOf(cur);
  const step=d=>{
    const j=i+d;
    if(i<0||j<0||j>=list.length) return;
    /* Leaving with changes unsaved leaves at once, and Undo goes back to them. */
    const was=edDirty() ? edTyped() : null, base=edBaseTyped;
    const view=was ? edViewOf(modalCard, edFieldIn(modalCard, document.activeElement)) : null;
    const held=was ? edTypingOf(edActiveWin) : null;
    const from=originOf($(d<0 ? "#edPrev" : "#edNext"));
    const prevWin=edActiveWin;
    edGo(()=>go(list[j]));
    if(was && edActiveWin===prevWin) edLeft(held ? [held] : [], edAway(held) ? null : ()=>edGo(()=>{ go(cur); edPutBack(was, base); edViewBack(view); }), from);
  };
  const p=$("#edPrev"), n=$("#edNext");
  if(p){ p.disabled=(i<=0); p.onclick=()=>step(-1); }
  if(n){ n.disabled=(i<0||i>=list.length-1); n.onclick=()=>step(1); }
}
/* A LINE WITH ENDS, exactly as the entry arrows above: a dead key is how you know you are at
   one, and one axis wrapping while the other stopped would make the pair mean two things.
   Clicks the tab rather than moving the class itself, so the sweep and its direction come
   from the one handler that owns them. */
function edStepLang(dir){
  if(edRest) return false;
  const strip=modalCard&&modalCard.querySelector(".lang-tabs");
  if(!strip) return false;
  const tabs=Array.prototype.slice.call(strip.querySelectorAll("button[data-l]"));
  let i=tabs.findIndex(x=>x.classList.contains("on"));
  if(i<0) i=0;
  const j=i+dir;
  if(j<0||j>=tabs.length) return false;
  const was=document.activeElement, from=tabs[i].getAttribute("data-l"), to=tabs[j].getAttribute("data-l");
  tabs[j].click();
  edLangCaret(strip.parentNode, was, from, to);
  return true;
}
/* THE CARET CROSSES WITH THE TAB: a field in the pane just hidden cannot take a keystroke, so
   the next ones were lost. It lands in the same field of the other language (ids differ only in
   the language suffix, see langFieldId), else the pane's first field; a caret outside the panes
   stays where it is. */
function edLangCaret(scope, was, from, to){
  if(!scope) return;
  const inPane=was && was.closest && was.closest(".lang-pane");
  if(was && was!==document.body && was!==modalCard && !(inPane && inPane.parentNode===scope)) return;
  const pane=Array.prototype.slice.call(scope.querySelectorAll(".lang-pane[data-l]"))
    .filter(p=>p.parentNode===scope && p.dataset.l===to)[0];
  if(!pane) return;
  const suffix="_"+from, id=inPane && was.id && was.id.slice(-suffix.length)===suffix
    ? was.id.slice(0,-suffix.length)+"_"+to : "";
  const same=id ? document.getElementById(id) : null;
  const el=(same && pane.contains(same)) ? same : pane.querySelector("input,textarea,select,[contenteditable]");
  if(el) el.focus();
}
/** Every dialog's heading with the close control built in - one helper, so the bar
 *  cannot drift between four dialogs and a fifth gets it for nothing. The X LEAVES THIS
 *  SCREEN - for a dialog opened from another, that means back to it (see dismissModal):
 *  "close the stack" put the card editor's X on the main screen while Cancel went back
 *  to Manage - two controls meaning "never mind" landing in two different places. */
function modalHead(title, lead, nav, name, place){
  /* `lead` goes INSIDE the h2, before the title, so the heading's own flex row places it - the
     row is already display:flex with gap:10px and the close button on margin-left:auto, so a mark
     dropped in front needs no layout of its own. */
  /* The title is WRAPPED, not bare: loose text in a flex row is an anonymous item that
     shrinks like any other, and text-wrap:balance then splits it into two tidy halves the
     moment it does. A span can be told to refuse. */
  return '<h2 id="modalTitle">'+(lead||"")+'<span class="modal-t">'+esc(title)+'</span>'+
    (name?'<span class="modal-name">'+esc(name)+'</span>':'')+(nav||"")+
    (place ? '<button type="button" class="modal-x modal-min" id="modalMin" title="Minimise this editor" '+
      'aria-label="Minimise this editor">'+ICON_MIN+'</button>' : '')+
    (place
      ? '<button type="button" class="modal-x" id="modalX" title="Close this editor" aria-label="Close this editor">'+ICON_X+'</button>'
      : '<button type="button" class="modal-x" id="modalX" title="Close this screen" aria-label="Close this screen">'+ICON_X+'</button>')+'</h2>';
}
/* WHICH HAND OPENED THE DIALOG, which is what decides whether the ring comes back with the
   focus when it closes. Chromium paints a script focus() as keyboard focus whenever the last
   thing the user did was press a key, and Escape - the usual way out of a dialog - is a key. So
   a dialog opened with the mouse and dismissed with Escape left a white ring on the Menu button
   that nothing but another click would clear. Measured in Chrome 152 before the cure: the X left
   no ring, Escape left one, on both the Library and Settings. */
let lastInputWasKey=false;
function wireFocusModality(){
  addEventListener("keydown",()=>{ lastInputWasKey=true; },true);
  addEventListener("pointerdown",()=>{ lastInputWasKey=false; },true);
  wireFocusRing();
}
/* Delegated once, so it survives every innerHTML rebuild without being rewired. */
function wireModalX(){
  modalCard.addEventListener("click",e=>{
    if(e.target.closest && e.target.closest("#modalX")) dismissModal();
    else if(e.target.closest && e.target.closest("#modalMin")) edMinimise();
  });
}
/* Where "leave this screen" goes for the dialog on screen NOW; null means nothing
   behind it, so leaving closes the modal. Set by whichever dialog knows it was opened
   from another; cleared by every dialog as it writes itself into the card, so it cannot
   outlive its screen. Kept here rather than in each opener's closure because two
   controls consume it - the X and Escape - and delegated handlers cannot see a closure.
   A press outside an editor sets it down rather than closing it, and consumes nothing. */
let modalBack=null;
function setModalBack(fn){ modalBack=(typeof fn==="function")?fn:null; }
/** X and Escape both mean "never mind", so both land where Cancel lands; a press outside an editor sets it down instead.
 *  Consumed on use: the parent redraws and sets its own, and a hook that survived its screen
 *  would be worse than none. */
function dismissModal(alone){
  /* plant:maintenance-unsaved-edit-guard */
  /* Leaving keeps the edit, a new entry's too: its Undo opens the editor again and retypes. */
  const kept=edKept(), held=kept ? edTypingOf(edActiveWin) : null;
  /* Its Undo hangs from the control that opened the editor, the catalog's name in the bar where none stands. */
  const from=kept ? originOf(modalOpener, ()=>document.getElementById("catNow")) : null;
  edBaseline=null; edReturn=null;
  edSaidGone();
  const back=modalBack;
  modalBack=null;
  /* `alone` closes the editor in hand and nothing else, as the showcase's X does: its way back belongs to its own X. */
  if(back && !alone) back(); else closeModal();
  if(kept) edLeft(held ? [held] : [], edAway(held) ? null : kept, from);
  return true;
}
/* A flex column with a scrolling middle, so the scrollbar sits beside the content it
   moves - not running past the pinned heading and actions where nothing scrolls. Wrapped
   by an observer rather than in each dialog's markup: four dialogs build their own HTML
   and Manage rebuilds on every action; the observer catches all of them, and any fifth. */
function mountModalBody(){
  if(!modalCard.firstElementChild) return;
  if(modalCard.querySelector(":scope > .modal-body")) return;
  const kids=Array.prototype.slice.call(modalCard.children);
  const head=kids.filter(k=>k.tagName==="H2")[0];
  const acts=kids.filter(k=>k.classList.contains("modal-actions"))[0];
  const middle=kids.filter(k=>k!==head && k!==acts);
  if(!middle.length) return;
  const body=document.createElement("div");
  body.className="modal-body";
  modalCard.insertBefore(body, acts||null);
  middle.forEach(k=>body.appendChild(k));
}
function wireModalBody(){
  new MutationObserver(mountModalBody).observe(modalCard,{childList:true});
}
var modalOpener=null, modalOpenerKbd=false, modalOpenerKey=null;
/* THE DIALOG'S LEAVE: what it holds moves into a copy of its frame, which fades on the dismiss tier,
   and the dialog itself closes at once as it always has. Moved rather than cloned, so what was
   typed, drawn and scrolled leaves as it stood. `stays` says the shared window's own dim stays up, so the copy brings none:
   two would darken the page for as long as it fades. */
function leaveModal(stays){
  if(modalEl.hidden || !modalCard.firstChild || mgReduceMotion()) return;
  const g=document.createElement("div"), bg=document.createElement("div"), c=document.createElement("div");
  g.className=modalEl.classList.contains("ed-placed") ? "modal ed-placed" : "modal"; bg.className="modal-bg";
  c.className=modalCard.className; c.style.cssText=modalCard.style.cssText;
  const kept=Array.prototype.filter.call(modalCard.querySelectorAll("*"),x=>x.scrollTop>0).map(x=>[x,x.scrollTop]);
  while(modalCard.firstChild) c.appendChild(modalCard.firstChild);
  if(!stays) g.appendChild(bg);
  g.appendChild(c);
  document.body.appendChild(g);
  kept.forEach(k=>{ k[0].scrollTop=k[1]; });
  dismissNode(g);
}
/* An editor's typing goes from the session as the editor does, whichever way it closes: where the field in hand is not the one typed in,
   the page hears of no change (tabs.js wireTypingSave). The editor in hand holds none once its baseline is gone. */
function edSaidGone(){ if(typeof hooks.saveSession==="function") hooks.saveSession(); }
function closeModal(){
  edBaseline=null; edReturn=null;
  edSaidGone();
  scStopCapture();
  modalBack=null;
  if(edHeld){ leaveModal(true); edRestore(); return; }
  if(edActiveWin && edWins.length>1){
    const gone=edActiveWin, from=edFabRect();
    edWins=edWins.filter(r=>r!==gone);
    edHist=edHist.filter(r=>r!==gone);
    leaveModal(true);
    edActiveWin=null;
    edWinClear();
    edUnstand();
    /* Where nothing stands and nothing went for want of room, the desk comes in front. */
    const next=edNextUp()||edHist[edHist.length-1]||edWins[edWins.length-1];
    const back=next.min && next.room;
    if(back) edStand(next);
    edUnshelve(next);
    edFrontHist(next);
    edMulti();
    edDropOffer();
    if(next.min && !edRest) edRestStart();
    else if(!edRest){
      edSettle();
      edFocusOn((edEdFocus && modalCard.contains(edEdFocus)) ? edEdFocus : modalCard);
      if(back) edFlyIn(modalCard, from);
    }
    return;
  }
  edWins=[]; edHist=[]; edActiveWin=null; edEntry=null; edRefresh=null;
  edShow=false;
  modalEl.classList.remove("ed-multi","ed-show");
  const wasRest=edRest;
  leaveModal();
  modalEl.hidden=true;
  edPlaceKind=null; edAgain=null; edRestEnd(); edUnstand();
  edMarks();
  modalEl.classList.remove("ed-win");
  modalCard.classList.remove("about-modal","about-page");
  modalCard.innerHTML="";
  edDropOffer();
  let back=modalOpener;
  const kbd=modalOpenerKbd, key=modalOpenerKey;
  modalOpener=null; modalOpenerKbd=false; modalOpenerKey=null;
  /* Its own screen rebuilt while the dialog stood over it: the control with the same identity stands in its place. */
  if(back && !document.contains(back) && key) back=sameControl(document.body,key);
  if(back && !wasRest && document.contains(back) && typeof back.focus==="function"){
    /* The ring belongs to the hand that would use it: kept where the dialog was opened from the
       keyboard, suppressed where it was opened by pointer. focusVisible is honoured here and
       ignored harmlessly where it is not - see wireFocusModality for what it is answering. */
    const how=kbd?{preventScroll:true}:{preventScroll:true,focusVisible:false};
    try{ back.focus(how); }catch(e){ try{ back.focus(); }catch(e2){} }
  }
}
/* ---- THE EDITORS PLACE THEMSELVES, and nobody drags them (board 1018). The card, intent and category editors showing stand
   side by side, tops level, ED_GAP apart and centred as a group; one alone stands centred, as every other dialog does. No window
   lies behind another: what does not fit waits at the action button (edSettle). ED_STILL is how long the width stands still, in
   ms, before one comes back. */
const ED_EDGE=8, ED_GAP=24, ED_SHOW_S=0.5, ED_SHOW_GAP=28, ED_STILL=250;
let edPlaceKind=null, edShowRows=1;
/* The round buttons stand over an editor, so nothing pressable of its may lie under them: the lowest y an editor whose right
   edge is `right` may reach, H-ED_EDGE where it stays clear of them. */
function edFoot(right, H){
  const box=document.getElementById("fabStack");
  const r=box && box.getBoundingClientRect ? box.getBoundingClientRect() : null;
  return r && r.width>0 && r.height>0 && right>r.left-ED_EDGE ? r.top-ED_EDGE : H-ED_EDGE;
}
/* One editor alone is centred by the sheet: where it would reach under a round button, the centring keeps to the room above. */
function edClearCornerOff(){
  modalEl.classList.remove("ed-cornered");
  if(modalEl.style && modalEl.style.removeProperty) modalEl.style.removeProperty("--ed-corner");
}
function edClearCorner(){
  if(!modalCard || !modalEl.style || !modalEl.style.setProperty) return;
  edClearCornerOff();
  if(!edPlaceKind || modalEl.hidden || edRest) return;
  const H=modalEl.clientHeight, foot=edFoot(modalCard.offsetLeft+modalCard.offsetWidth, H);
  if(!(modalCard.offsetTop+modalCard.offsetHeight>foot)) return;
  modalEl.style.setProperty("--ed-corner", Math.ceil(H-foot)+"px");
  modalEl.classList.add("ed-cornered");
}
/* The band's drag region swallows every click over it (the band's rule in the sheet), so nothing stands higher than ED_EDGE under it. */
function edBand(){
  const row=document.querySelector("header > .row");
  const r=row && row.getBoundingClientRect ? row.getBoundingClientRect() : null;
  return r && r.bottom>0 ? r.bottom : 0;
}
/* The card in hand stays a flex item, top-aligned and shifted by its relative top and left, so its width is the centred card's own. */
function edPutCard(left, top, room){
  const st=modalCard.style;
  modalEl.classList.add("ed-placed");
  st.setProperty("--ed-room", Math.max(0, Math.round(room))+"px");
  const relT=parseFloat(st.top)||0, relL=parseFloat(st.left)||0;
  const t0=modalCard.offsetTop-relT, l0=modalCard.offsetLeft-relL;
  st.top=Math.round(top-t0)+"px";
  st.left=Math.round(left-l0)+"px";
}
function edUnstand(){
  if(!modalEl || !modalEl.classList.contains("ed-placed")) return;
  modalEl.classList.remove("ed-placed");
  ["top","left","--ed-room","transform-origin"].forEach(k=>modalCard.style.removeProperty(k));
}
function edPutShell(sh, left, top, w, room){
  sh.style.left=Math.round(left)+"px"; sh.style.top=Math.round(top)+"px"; sh.style.width=Math.round(w)+"px";
  sh.style.maxHeight=Math.max(0, Math.round(room))+"px";
}
function edElOf(r){ return r===edActiveWin ? (edHeld ? null : modalCard) : r.shell; }
/* ---- WHICH EDITORS STAND. What the program put away for want of room (`room`) comes back by itself once there is room; what the
   person put away (`min` alone) stays away. Asked after every open, bring-up, close, minimise and change of the window's width. */
function edFitCount(){
  const W=modalEl.clientWidth, w=edCardWidth(W);
  return w>0 ? Math.max(1, Math.floor((W-2*ED_EDGE+ED_GAP)/(w+ED_GAP))) : 1;
}
function edPutAway(r, room){
  if(!r.min && !r.scrolls) r.scrolls=edScrolls(edElOf(r));
  r.min=true; r.room=!!room;
}
function edStand(r){ r.min=false; r.room=false; }
/* A part taken out of the page, or moved while out of sight, loses its scroll. What was taken (`scrolls`) goes back once its editor
   stands in its place at its size: a card taller for a moment would cut it short. */
function edScrollsBack(){
  edWins.forEach(r=>{
    if(r.min || !r.scrolls || !edElOf(r)) return;
    r.scrolls.forEach(k=>{ k[0].scrollTop=k[1]; });
    r.scrolls=null;
  });
}
/* Who is in hand once `gone` is not: the most recent still standing, else the most recent put away for want of room. */
function edNextUp(gone){
  const rest=edHist.filter(r=>r!==gone);
  return rest.filter(r=>!r.min).pop() || rest.filter(r=>r.room).pop() || null;
}
/* `goOnly` sends away what no longer fits and brings nothing back, as while the width is still changing. One that comes back
   stands beside the one in hand and leaves it the keyboard. */
function edSettle(goOnly){
  if(!edPlaceKind || modalEl.hidden || edShow || edRest){ edPlaceSync(); return; }
  const n=edFitCount(), from=edFabRect(), up=edHist.filter(r=>!r.min), due=edHist.filter(r=>r.room);
  const go=up.filter(r=>r!==edActiveWin).slice(0, Math.max(0, up.length-n));
  const back=goOnly ? [] : due.slice(Math.max(0, due.length-Math.max(0, n-up.length)));
  const flying=edGhosts(go);
  go.forEach(r=>edPutAway(r, true));
  back.forEach(edStand);
  edPlaceSync();
  edFlyOut(flying);
  back.forEach(r=>edFlyIn(edElOf(r), from));
}
/* What no longer fits goes at once, since nothing may overlap or be cut; what would fit again waits until the width is still. */
let edWidth=0, edStillTimer=null;
function edResized(){
  const W=modalEl.clientWidth;
  if(W!==edWidth){
    edWidth=W;
    clearTimeout(edStillTimer);
    edStillTimer=setTimeout(()=>{ if(edPlaceKind) edSettle(); }, ED_STILL);
  }
  edSettle(true);
}
/* Every render asks again, and so do a resize, the card's own change of size and every change of what is showing. */
function placeDialog(kind){
  edPlaceKind=kind||null;
  edPlaceSync();
}
function edPlaceSync(){
  modalEl.classList.toggle("ed-win", !!(edPlaceKind && !modalEl.hidden));
  edMarks();
  if(!edPlaceKind || modalEl.hidden){ edUnstand(); edClearCorner(); return; }
  if(edShow){ edShowLay(); return; }
  const up=edWins.filter(r=>!r.min).sort((a,b)=>a.seq-b.seq);
  if(edRest || up.length<2){ edUnstand(); edClearCorner(); edScrollsBack(); return; }
  edClearCornerOff();
  if(up.length>edFitCount()) return;   // edSettle comes next: each stays where it stood, so one that goes leaves from there
  const W=modalEl.clientWidth, H=modalEl.clientHeight, w=modalCard.offsetWidth, floor=edBand()+ED_EDGE;
  const row=up.length*w+(up.length-1)*ED_GAP, x0=Math.round((W-row)/2), foot=edFoot(x0+row, H);
  /* Measured uncapped, or a cap left from a lower window sets the row's top. The taller card cuts the scroll short, so it is taken first. */
  up.forEach(r=>{
    if(!r.shell) return;
    if(!r.scrolls) r.scrolls=edScrolls(r.shell);
    r.shell.style.maxHeight=Math.max(0, foot-floor)+"px";
  });
  /* The one in hand may still wear no cap: held to the same room, one placing gives what the next would. */
  const tall=Math.min(foot-floor, Math.max.apply(null, up.map(r=>edElOf(r).offsetHeight)));
  const top=Math.max(floor, Math.round((H-tall)/2));
  up.forEach((r,i)=>{
    const x=x0+i*(w+ED_GAP);
    if(r===edActiveWin) edPutCard(x, top, foot-top); else edPutShell(r.shell, x, top, w, foot-top);
  });
  edScrollsBack();
}
function wireEditorPlace(){
  addEventListener("resize", edResized);
  if(typeof ResizeObserver==="function") new ResizeObserver(edPlaceSync).observe(modalCard);
  /* Typing shows at once as the head's dot. */
  if(modalEl.addEventListener){ modalEl.addEventListener("input", edMarks); modalEl.addEventListener("change", edMarks); }
  if(modalEl.addEventListener) modalEl.addEventListener("focusin", e=>{
    const el=e.target, p=el && ED_TEXT.test(el.tagName||"") && el.closest ? el.closest(".edp") : null;
    if(p) p.edLastField=el;
  });
}
/* ---- MINIMISED, AND THE DESK IN FRONT. An editor's minimise button sends it to the one action button in the floating stack; a
   click on the dimmed desk, or F6 past the last editor, sends every one there, and the desk is in front (edRest); one that does
   not fit goes there by itself. A minimised editor keeps its nodes whole, typing, scroll and all. The button's digit is how many
   wait, amber while one of them holds unsaved work: one comes straight back, two or more come back together where every open
   editor fits, else every open one is shown at ED_SHOW_S to pick from (the showcase). */
let edRest=false, edEdFocus=null, edDeskFocus=null, edHeld=null, edAgain=null, edStepping=false, edInPlace=false, edShow=false, edShowAt=0;
function edResting(){ return edRest; }
/* A dialog the keyboard belongs to: any dialog, an editor only while one is showing. */
function modalFront(){ return !!modalEl && !modalEl.hidden && !edRest; }
function edFocusOn(el){
  if(!el || typeof el.focus!=="function") return;
  const how=lastInputWasKey?{preventScroll:true}:{preventScroll:true,focusVisible:false};
  try{ el.focus(how); }catch(e){ try{ el.focus(); }catch(e2){} }
}
function edRestEnd(){
  if(!edRest) return;
  edRest=false;
  if(edActiveWin && !edHeld) edStand(edActiveWin);
  modalEl.classList.remove("ed-rest");
  modalCard.setAttribute("aria-modal","true");
  edPlaceSync();
  edReopenDue();
}
/* Into the desk's keeping: the keyboard goes back where it was on the desk. */
function edRestStart(){
  edRest=true;
  modalEl.classList.add("ed-rest");
  modalCard.removeAttribute("aria-modal");
  edPlaceSync();
  const back=(edDeskFocus && document.contains(edDeskFocus) && edDeskFocus.getClientRects && edDeskFocus.getClientRects().length) ? edDeskFocus : null;
  const at=document.activeElement;
  if(back) edFocusOn(back);
  else if(at && modalEl.contains && modalEl.contains(at) && typeof at.blur==="function") at.blur();
}
function edToDesk(){
  if(edRest || edShow || !edPlaceKind || modalEl.hidden || openCover()) return false;
  const at=edFieldIn(modalCard, document.activeElement);
  edEdFocus=(at && modalCard.contains(at) && at!==modalCard) ? at : null;
  const flying=edGhosts(edWins.filter(r=>!r.min));
  edWins.forEach(r=>edPutAway(r, false));
  edRestStart();
  edFlyOut(flying); /* plant:fly-out */
  return true;
}
/* THE FLIGHT. A minimising editor shrinks uniformly, keeping its own shape, and travels to its button's centre on M_MS.fly,
   accelerating (E_FLY), its body fading over the last 45% of the way; the button rings once on arrival. Bringing it back is the
   same path reversed on E_EASE. What flies is a copy standing where the editor stood, since the editor itself is out of sight the
   moment it is minimised. Under quiet motion there is no flight: the copy fades on the reveal tier and the button rings. */
const ED_RING_PX=6;
function edFlyPose(b, target){
  const s=Math.min(target.width/b.width, target.height/b.height);
  const dx=target.left+(target.width-b.width*s)/2-b.left;
  const dy=target.top+(target.height-b.height*s)/2-b.top;
  return "translate("+dx+"px,"+dy+"px) scale("+s+")";
}
function edFabRect(){
  const fab=document.getElementById("edFab");
  const b=fab && !fab.hidden && typeof fab.getBoundingClientRect==="function" ? fab.getBoundingClientRect() : null;
  return b && b.width>0 ? b : null;
}
let edStill=false;   // several editors opened in one go: none has been seen where it stands, so none flies
function edGhosts(recs){
  if(edStill || typeof Element==="undefined" || !Element.prototype.animate) return [];
  const out=[];
  recs.forEach(r=>{
    const el=edElOf(r);
    const b=el && !el.hidden && el.getClientRects().length ? el.getBoundingClientRect() : null;
    if(!b || !(b.width>0)) return;
    const g=el.cloneNode(true);
    g.removeAttribute("id");
    Array.prototype.forEach.call(g.querySelectorAll("[id]"), n=>n.removeAttribute("id"));
    g.classList.remove("ed-min","ed-shell","ed-pick");
    g.classList.add("ed-ghost");
    g.setAttribute("aria-hidden","true");
    g.inert=true;
    const st=g.style;
    st.position="fixed"; st.margin="0"; st.left=b.left+"px"; st.top=b.top+"px"; st.width=b.width+"px"; st.height=b.height+"px";
    st.maxHeight="none"; st.animation="none"; st.transformOrigin="0 0"; st.pointerEvents="none"; st.zIndex="210";
    out.push({g, b});
  });
  return out;
}
function edRing(){
  const fab=document.getElementById("edFab");
  if(!fab || !fab.animate) return;
  fab.animate([{boxShadow:"0 0 0 0 color-mix(in srgb,var(--accent) 55%,transparent)"},
    {boxShadow:"0 0 0 "+ED_RING_PX+"px color-mix(in srgb,var(--accent) 0%,transparent)"}],{duration:M_MS.celebrate, easing:E_EASE});
}
function edFlyOut(ghosts){
  if(!ghosts.length) return;
  const to=edFabRect(), still=mgReduceMotion();
  ghosts.forEach(({g, b})=>{
    if(!to){ return; }
    modalEl.appendChild(g);
    const done=()=>{ g.remove(); };
    let run;
    if(still) run=g.animate([{opacity:1},{opacity:0}],{duration:M_MS.reveal, easing:E_EASE, fill:"forwards"});
    else{
      const pose=edFlyPose(b, to);
      run=g.animate([{transform:"none", opacity:1},{opacity:1, offset:.55},{transform:pose, opacity:0}],
        {duration:M_MS.fly, easing:E_FLY, fill:"forwards"});
    }
    run.onfinish=done; run.oncancel=done;
    setTimeout(done, M_MS.fly+M_MS.reveal+200);
  });
  const arrive=still ? M_MS.reveal : M_MS.fly;
  if(to) setTimeout(edRing, arrive); /* plant:fly-ring */
}
function edFlyIn(el, from){
  if(edStill || !el || !from || !el.animate) return;
  const b=el.getBoundingClientRect();
  if(!(b.width>0)) return;
  if(mgReduceMotion()){ el.animate([{opacity:0},{opacity:1}],{duration:M_MS.reveal, easing:E_EASE, fill:"backwards"}); return; }
  const pose=edFlyPose(b, from);
  el.animate([{transform:pose, opacity:0, transformOrigin:"0 0"},{opacity:1, offset:.45},{transform:"none", opacity:1, transformOrigin:"0 0"}],
    {duration:M_MS.fly, easing:E_EASE, fill:"backwards"});
}
/* `run` opens editors one after another; at its end those that fit stand and the rest wait at the button. */
function edAtOnce(run){
  const was=edStill;
  edStill=true;
  try{ run(); if(edPlaceKind) edSettle(); }finally{ edStill=was; }
}
/* The editor in hand to the button; the next one comes forward (edNextUp), else the desk does. */
function edMinimise(){
  if(!edActiveWin || !edPlaceKind || modalEl.hidden || edRest || edShow || edHeld) return false;
  const next=edNextUp(edActiveWin);
  if(!next) return edToDesk();
  const flying=edGhosts([edActiveWin]);
  edPutAway(edActiveWin, false);
  edActivate(next, true);
  edFlyOut(flying);
  return true;
}
/* Back from the desk, the caret where it was. */
function edToFront(){
  if(!edRest) return false;
  const from=edFabRect();
  const at=document.activeElement;
  if(at && at!==document.body && !modalCard.contains(at)) edDeskFocus=at;
  edRestEnd();
  edRefreshNow();
  edPlaceSync();
  edFocusOn((edEdFocus && modalCard.contains(edEdFocus)) ? edEdFocus : modalCard);
  edFlyIn(modalCard, from); /* plant:fly-in */
  return true;
}
/* One editor brought to hand, from the button or from beside; the others are left to edSettle. */
function edBringUp(rec){
  if(!rec || edWins.indexOf(rec)<0) return false;
  if(rec!==edActiveWin){ edActivate(rec, true); return true; }
  if(edRest) return edToFront();
  edPlaceSync();
  return true;
}
/* The card's normal width, even while display:none hides #modalCard as .ed-min. */
function edCardWidth(W){
  if(modalCard && modalCard.offsetWidth>0) return modalCard.offsetWidth;
  const mw=modalCard && typeof getComputedStyle==="function" ? parseFloat(getComputedStyle(modalCard).maxWidth) : 0;
  return Math.min(mw>0 ? mw : 760, Math.max(0, W-32));
}
function edCanFitAll(){
  return !!modalEl && edWins.length>=2 && edFitCount()>=edWins.length;
}
/* Every minimised editor shown again side by side, the most recent among them in hand. */
function edBringAllUp(list){
  if(!list.length) return false;
  const from=edFabRect();
  const at=document.activeElement;
  if(edRest && at && at!==document.body && !modalEl.contains(at)) edDeskFocus=at;
  const last=edHist.filter(r=>r.min).pop()||list[list.length-1];
  list.forEach(edStand);
  if(last && last!==edActiveWin){
    edActivate(last, true);
  } else {
    edRestEnd();
    edRefreshNow();
    edPlaceSync();
    edFocusOn((edEdFocus && modalCard.contains(edEdFocus)) ? edEdFocus : modalCard);
  }
  list.forEach(r=>edFlyIn(edElOf(r), from));
  return true;
}
function edMinList(){ return edWins.filter(r=>r.min).sort((a,b)=>a.seq-b.seq); }
function edFabPress(){
  if(modalEl.hidden || edHeld || edShow) return false;
  const list=edMinList();
  if(!list.length) return false;
  if(list.length===1) return edBringUp(list[0]);
  if(edCanFitAll()) return edBringAllUp(list);
  return edShowOpen();
}
function edWinDirty(r){
  if(r===edActiveWin) return edHeld ? !!edHeld.dirty : edDirty();
  const st=r.state;
  return !!(r.shell && st && st.baseline!==null && edFormState(r.shell)!==st.baseline);
}
/* The classes that say minimised and unsaved, and the button that counts them. The button stands above the dim while editors show. */
function edMarks(){
  let n=0, unsaved=false;
  edWins.forEach(r=>{
    const el=edElOf(r), d=edWinDirty(r);
    if(el){ el.classList.toggle("ed-min", !!r.min); el.classList.toggle("ed-unsaved", d); }
    if(r.min){ n++; if(d) unsaved=true; }
  });
  if(!edPlaceKind && modalCard) modalCard.classList.remove("ed-min","ed-unsaved");
  const up=n>0 && !modalEl.hidden;
  const showing=!!edPlaceKind && !modalEl.hidden && !edRest && !edHeld && !edShow;
  const fab=document.getElementById("edFab");
  if(fab){
    fab.hidden=!up;
    fab.classList.toggle("unsaved", up && unsaved);
    const b=fab.querySelector(".fab-badge");
    if(b) b.textContent=up ? String(n) : "";
    const say=t(n===1 ? "Bring back the minimised editor" : edCanFitAll() ? "Bring back the minimised editors" : "Choose a minimised editor")
      +(unsaved ? ". "+t(n===1 ? "Its unsaved changes are kept" : "Unsaved changes in them are kept") : "");
    fab.title=say;
    fab.setAttribute("aria-label", say);
  }
  if(document.body) document.body.classList.toggle("ed-up", showing); /* plant:ed-up-class */
  syncCornerClass();
}
/* How many of the corner's buttons stand, as a body class a screen's page keeps clear by: a :has() on the body would restyle
   the whole document whenever one comes or goes. */
let cornerN=-1;
function syncCornerClass(){
  const body=typeof document!=="undefined" ? document.body : null;
  if(!body || !body.classList) return;
  const n=["edFab","addCardFab"].filter(id=>{ const el=document.getElementById(id); return !!el && !el.hidden; }).length;
  body.classList.toggle("corner-1", n===1);
  body.classList.toggle("corner-2", n===2);
  if(cornerN!==n){ cornerN=n; statusPlace(); } /* a line standing at the foot ends short of the buttons as they now are */
}
/* ---- THE SHOWCASE: every open editor at ED_SHOW_S, side by side over the dim, the standing ones too, the last used of those away
   ringed. A press on one, its digit, or Enter on the ringed one brings that one back; on the one in hand it closes the showcase
   and no more, as a short Esc and a press on the dim do. */
const edShowList=()=>edWins.slice().sort((a,b)=>a.seq-b.seq);
function edShowOpen(){
  if(edMinList().length<2 || modalEl.hidden || edHeld) return false;
  edShowAt=Math.max(0, edShowList().indexOf(edHist.filter(r=>r.min).pop()));
  const at=document.activeElement;
  if(edRest && at && at!==document.body && !(modalEl.contains && modalEl.contains(at))) edDeskFocus=at;
  if(!edRest){ const f=edFieldIn(modalCard, at); if(f && f!==modalCard && modalCard.contains(f)) edEdFocus=f; }
  edShow=true;
  edClearCornerOff();
  modalEl.classList.add("ed-show");
  if(at && at!==document.body && typeof at.blur==="function") at.blur();
  /* A flight still under way ends here: it would move the editor the showcase has just placed. */
  edWins.forEach(r=>{ const el=edElOf(r); if(el && el.getAnimations) el.getAnimations().forEach(a=>a.finish()); });
  edPlaceSync();
  return true;
}
function edShowLay(){
  const list=edShowList(), n=list.length;
  const W=modalEl.clientWidth, H=modalEl.clientHeight, w=modalCard.offsetWidth;
  const tall=Math.max.apply(null, list.map(r=>edElOf(r).offsetHeight));
  const at=edShowSpots({n:n, W:W, H:H, w:w, h:tall, gap:ED_SHOW_GAP, edge:ED_EDGE, most:ED_SHOW_S, top:edBand()+ED_EDGE});
  const s=at.scale;
  edShowRows=at.rows;
  list.forEach((r,i)=>{
    const el=edElOf(r), x=at.spots[i].x, top=at.spots[i].y, room=at.rows>1 ? tall : (H-ED_EDGE-top)/s;
    if(r===edActiveWin) edPutCard(x, top, room); else edPutShell(r.shell, x, top, w, room);
    el.style.setProperty("scale", String(s));
    el.style.setProperty("--ed-show-s", String(s));
    el.classList.toggle("ed-pick", i===edShowAt);
    const close=edShowX(el, r);
    Array.prototype.forEach.call(el.children||[], c=>{ c.inert=c!==close; });
    edShowXAt(el, close, s);
  });
}
/* Centred on the editor's own X, in the editor's unscaled frame: measured on screen, then taken back through the scale. */
function edShowXAt(el, b, s){
  const own=el.querySelector('#modalX, [data-ed-id="modalX"]');
  if(!own || !own.getClientRects().length || !(s>0)) return;
  const r=el.getBoundingClientRect(), o=own.getBoundingClientRect();
  b.style.left=((o.left+o.width/2-r.left)/s-el.clientLeft)+"px";
  b.style.top=((o.top+o.height/2-r.top)/s-el.clientTop)+"px";
}
/* EACH EDITOR IN THE SHOWCASE CARRIES A LARGE X over its own, which closes that editor as its own X would and leaves the
   others where they are. It lives inside the scaled editor and is sized against the scale, so it stands at one size. */
function edShowX(el, rec){
  let b=el.querySelector(":scope > .ed-show-x");
  if(b && b.edRec===rec) return b;
  if(b) b.remove();
  b=document.createElement("button");
  b.type="button";
  b.className="ed-show-x";
  b.title=t("Close this editor");
  b.setAttribute("aria-label", b.title);
  b.innerHTML=ICON_X;
  b.edRec=rec;
  b.addEventListener("click",e=>{ e.stopPropagation(); edShowClose(rec); });
  el.appendChild(b);
  return b;
}
function edShowClose(rec){
  if(!edShow || !rec || edWins.indexOf(rec)<0) return false;
  edShowEnd();
  if(rec!==edActiveWin){ edShelve(); edUnshelve(rec); }
  dismissModal(true);
  if(edMinList().length>=2) edShowOpen();
  return true;
}
function edShowEnd(){
  if(!edShow) return false;
  edShow=false;
  modalEl.classList.remove("ed-show");
  edWins.forEach(r=>{
    const el=edElOf(r);
    if(!el) return;
    el.classList.remove("ed-pick");
    el.style.removeProperty("scale");
    el.style.removeProperty("--ed-show-s");
    const x=el.querySelector(":scope > .ed-show-x");
    if(x) x.remove();
    Array.prototype.forEach.call(el.children||[], c=>{ c.inert=false; });
  });
  edSettle();
  edReopenDue();
  return true;
}
/* Left with nothing picked: the keyboard goes back where it was, in the one in hand or on the desk. */
function edShowLeave(){
  if(!edShowEnd()) return;
  if(!edRest) edFocusOn((edEdFocus && modalCard.contains(edEdFocus)) ? edEdFocus : modalCard);
  else if(edDeskFocus && document.contains(edDeskFocus)) edFocusOn(edDeskFocus);
}
function edShowPick(rec){
  if(rec===edActiveWin && !rec.min){ edShowLeave(); return; }
  edShowEnd();
  edBringUp(rec);
}
function edShowing(){ return edShow; }
/* Esc held closes every editor, the minimised among them; the showcase holds the keyboard while it is up. A short Esc anywhere
   else is the keyboard's X, which closes the editor in hand (keydown.js). True where the key was taken. */
function edOpenNow(){ return !!(modalEl && !modalEl.hidden && edWins.length); }
function edKeys(e){
  if(!e || !modalEl || modalEl.hidden || !edWins.length) return false;
  if(e.key==="Escape" && e.repeat){ e.preventDefault(); closeAllDialogs(); return true; }
  if(!edShow) return false;
  const list=edShowList();
  if(e.key==="Escape"){ e.preventDefault(); edShowLeave(); return true; }
  const d=/^[1-9]$/.test(e.key||"") ? Number(e.key) : 0;
  if(d && d<=list.length){ e.preventDefault(); edShowPick(list[d-1]); return true; }
  if(e.key==="ArrowRight" || e.key==="ArrowLeft"){
    e.preventDefault();
    edShowAt=(edShowAt+(e.key==="ArrowRight" ? 1 : list.length-1))%list.length;
    edPlaceSync();
    return true;
  }
  if(e.key==="ArrowDown" || e.key==="ArrowUp"){
    e.preventDefault();
    const to=edShowRows>1 ? edShowAt+(e.key==="ArrowDown" ? 1 : -1)*Math.ceil(list.length/edShowRows) : -1;
    if(to>=0 && to<list.length){ edShowAt=to; edPlaceSync(); }
    return true;
  }
  if(e.key==="Enter" || e.key===" "){ e.preventDefault(); if(list[edShowAt]) edShowPick(list[edShowAt]); return true; }
  if(e.key==="Tab") e.preventDefault();
  return true;
}
/* Each entry opens in its own window beside the others; a dialog of another kind is opened over the editor, which is held
   whole until it closes. Prev, Next and a new entry's first Save redraw the window in hand in place. */
function edBeforeOpen(cfg){
  const place=!!cfg.place;
  const edition=edEditionReset;
  edEditionReset=false;   // a new render asks Reset afresh
  if(place && edHeld) edRestore(true);
  if(place && !modalEl.hidden && edPlaceKind){
    const entry=cfg.entry==null ? null : cfg.entry;
    const w=edWinOf(cfg.place, entry);
    if(w && w!==edActiveWin) edActivate(w,true);
    else if(!w && !edInPlace) edShelve();
    return;
  }
  if(modalEl.hidden || !edPlaceKind) return;
  if(!place && !edHeld){ edHold(); edHeld.editionReset=edition; modalEl.classList.add("ed-held"); }
}
function edAfterOpen(cfg){
  const place=!!cfg.place;
  if(place && modalEl.hidden===false && !edPlaceKind) edDeskFocus=modalOpener;
  edAgain=(place && typeof cfg.again==="function") ? cfg.again : null;
  if(place){
    const entry=cfg.entry==null ? null : cfg.entry;
    if(!edActiveWin){
      edActiveWin={kind:cfg.place, entry:entry, seq:++edSeq, shell:null, state:null, cause:"", min:false, room:false, scrolls:null};
      edWins.push(edActiveWin);
    }
    edActiveWin.kind=cfg.place;
    edActiveWin.lines=cfg.lines;
    edActiveWin.restore=cfg.restore;
    edActiveWin.lang=uiLang();
    edActiveWin.at=eLayer();   // whose words the editor holds: another catalog's may be taken while it stands
    edActiveWin.entry=entry;
    edFrontHist(edActiveWin);
    edEntry=entry;
    edRefresh=typeof cfg.refresh==="function" ? cfg.refresh : null;
    edMulti();
    mountModalBody();   // before the opener puts its caret: moving a focused field drops its focus
  }
  if(!edStepping) edRestEnd();   // the editor redrawing itself keeps the desk in front
  placeDialog(cfg.place);
  if(place && !edStepping) edSettle();
  if(edPlaceKind && edBaseline===null) edMarkClean();
  edSubjectOpen(cfg);
  edDropOffer();   // drawn again in place, the panel the offer was made in is gone
}
function edReopen(fn){
  const was=edInPlace;
  edInPlace=true;
  try{ return fn(); }finally{ edInPlace=was; }
}
/* Taken at a first Save, run after paint: the redraw goes to the window in hand at the Save. Where that window is no longer
   showing in hand by then, it waits on the window and runs when the window next is (edReopenDue); a closed window drops it. */
function edReopenHere(){
  const win=edActiveWin;
  return fn=>{
    if(!win || edWins.indexOf(win)<0 || modalEl.hidden) return;
    win.reopen=fn;
    edReopenDue();
  };
}
function edReopenDue(){
  const r=edActiveWin;
  if(!r || !r.reopen || edRest || r.min || edHeld || edShow || modalEl.hidden) return;
  const fn=r.reopen;
  r.reopen=null;
  edReopen(fn);
}
/* The editor redrawing itself, in place and as a step; both flags are given back as they were, since one redraw may run inside another. */
function edSelfRedraw(fn){
  const step=edStepping, place=edInPlace;
  edStepping=true; edInPlace=true;
  try{ return fn(); }finally{ edStepping=step; edInPlace=place; }
}
function edGo(run){ edSelfRedraw(()=>edNavTo(run)); }
function edHold(){
  let at=document.activeElement;
  const wrap=(at && at.closest) ? at.closest(".menu-wrap") : null;
  if(wrap) at=wrap.querySelector(":scope > button")||at;
  edHeld=Object.assign(edWinState(), {kids:Array.prototype.slice.call(modalCard.childNodes), css:modalCard.style.cssText,
    rest:edRest, dirty:edDirty(), typed:edTyped(), view:edViewOf(modalCard, at), desk:edRest ? at : edDeskFocus});
  if(edActiveWin && !edActiveWin.min) edActiveWin.scrolls=edScrolls(modalCard);
  edHeld.kids.forEach(k=>modalCard.removeChild(k));
  edPlaceKind=null;
  modalEl.classList.remove("ed-win");
  edRestEnd();
  edUnstand();
  edMarks();
}
function edRestore(quiet){
  const h=edHeld;
  edHeld=null;
  modalCard.innerHTML="";
  modalCard.className=h.cls;
  modalCard.style.cssText=h.css;
  ["top","left","--ed-room","transform-origin"].forEach(k=>modalCard.style.removeProperty(k));
  h.kids.forEach(k=>modalCard.appendChild(k));
  edWinApply(h);
  edDeskFocus=h.desk;
  modalEl.classList.remove("ed-held");
  refreshDialogReset();
  if(h.rest){
    edRest=true;
    if(edActiveWin) edPutAway(edActiveWin, false);
    modalEl.classList.add("ed-rest");
    modalCard.removeAttribute("aria-modal");
  }
  if(quiet) return;
  edSettle();   // the width may have changed while it was held
  if(edRest) edFocusOn((h.desk && document.contains(h.desk)) ? h.desk : null);
  else edFocusOn((h.focus && modalCard.contains(h.focus)) ? h.focus : modalCard);
  edReopenDue();
  edRelang();   // the language may have changed while it was held
}
/* THE ACTION BUTTONS JOIN FROM THE LEFT: the stack packs from its right edge, and a button that appears takes the place left of every
   one standing, so none that stood moves. Each arrival takes the next order. */
function wireFabArrival(){
  const stack=document.getElementById("fabStack");
  if(!stack || typeof MutationObserver!=="function") return;
  const fabs=()=>Array.prototype.slice.call(stack.querySelectorAll(".fab"));
  const shown=el=>!el.hidden && (!el.classList.contains("fab-clear") || el.classList.contains("on"));
  const was=new Map();
  let n=0;
  fabs().forEach(el=>{ el.style.order=String(++n); was.set(el, shown(el)); });
  new MutationObserver(()=>fabs().forEach(el=>{
    const now=shown(el);
    if(now && !was.get(el)) el.style.order=String(++n); /* plant:fab-arrival-order */
    was.set(el, now);
  })).observe(stack,{attributes:true, subtree:true, attributeFilter:["hidden","class"]});
}
function wireEditorRest(){
  wireFabArrival();
  const bg=modalEl.querySelector(".modal-bg");
  /* The desk was dimmed when it was clicked, so the click was not aimed: it minimises every editor and does nothing else; over
     the showcase it only leaves the showcase. */
  if(bg) bg.addEventListener("pointerdown",e=>{
    if(e.button!==0) return;
    if(edShow){ e.preventDefault(); edShowLeave(); return; }
    if(!edToDesk()) return;
    e.preventDefault();
  });
  modalCard.addEventListener("pointerdown",e=>{
    if(!edShow || !edActiveWin) return;
    if(e.target && e.target.closest && e.target.closest(".ed-show-x")) return;
    e.preventDefault(); e.stopPropagation();
    edShowPick(edActiveWin);
  },true);
  const fab=document.getElementById("edFab");
  if(fab) fab.addEventListener("click",()=>edFabPress());
  /* The stack stands over the editors' dim. An action of its own that is not the editors' (their button, and Add, which opens one) sends
     them to their button first, then goes on: the capture phase runs before the button's own press. */
  const stack=document.getElementById("fabStack");
  if(stack) stack.addEventListener("click",e=>{
    const b=e.target.closest ? e.target.closest(".fab") : null;
    if(b && b.id!=="edFab" && b.id!=="addCardFab") edToDesk(); /* plant:fab-unrelated-rests */
  },true);
  /* Gone, the entry has no Save, Reset or Delete, whatever an editor does to its buttons later. */
  modalCard.addEventListener("click",e=>{
    if(edGone && e.target.closest && e.target.closest(ED_LOCKS)){ e.preventDefault(); e.stopPropagation(); return; }
    /* Only typing to drop: Reset shows the entry as the edition has it, the editor open. A saved change's Reset is the editor's own. */
    if(edEditionReset && edAgain && !(modalResetFn && modalResetFn()) && e.target.closest && e.target.closest(".mf-reset")){
      e.preventDefault(); e.stopPropagation();
      edSelfRedraw(edAgain);
    }
  },true);
}
/* ---- WHAT AN EDITOR EDITS, CHANGED UNDERNEATH IT. Typed fields are never changed for the person:
   a clean editor shows the entry as it now is, one holding typing keeps it and says so in one line
   under the title, and one whose entry is gone stays readable with Save, Reset and Delete off.
   Asked after the desk draws; Save's own write is the editor's (refreshDialogChrome). */
const ED_LOCKS=".modal-actions .btn.primary, .modal-actions .mf-reset, .modal-actions .mf-del";
/* Under the newer-edition line Reset is on even where only typing differs, as the line promises. */
let edSubject=null, edSubjectSig=null, edGone=false, edGoneLayer=false, edCause="", edSubjectTimer=null, edEditionReset=false;
function edSubjectNow(){
  try{ return edSubject ? edSubject() : undefined; }catch(e){ return undefined; }
}
function edSubjectOpen(cfg){
  edSubject=(edPlaceKind && typeof cfg.subject==="function") ? cfg.subject : null;
  edSubjectSig=edSubjectNow();
  edGone=false; edGoneLayer=false; edEditionReset=false;
}
/* A catalog taken: in the same layer the next difference is the edition's. Another layer, or local memory
   cleared or put back, leaves the editor with nothing it may write to: its entry is taken as gone. */
function edCatalogTaken(sameLayer){
  edCause=sameLayer ? "edition" : "layer";
  edWins.forEach(r=>{ if(r!==edActiveWin) r.cause=sameLayer ? (r.cause||"edition") : "layer"; });
}
function edCanSave(){ return !edGone && edCause!=="layer"; }   // the check runs a task after the desk draws
/* After the task that drew: an editor's own Save finishes, acknowledging its write, before the check asks. */
function edSubjectSoon(){
  Promise.resolve().then(()=>{
    clearTimeout(edSubjectTimer);
    edSubjectTimer=setTimeout(edSubjectCheck,0);
  });
}
function edSubjectCheck(){
  edRefreshShells();
  const cause=edCause;
  edCause="";
  if(!edPlaceKind || modalEl.hidden || !edSubject || edStepping || edGoneLayer) return;
  if(cause==="layer"){ edGoneLayer=true; edMarkGone(); return; }
  edRefreshNow(); /* plant:ed-refresh-in-hand */
  const now=edSubjectNow();
  if(now===undefined || now===edSubjectSig) return;
  if(now===null){
    if(cause!=="edition" || !edDirty() || !edCarryToNew()) edMarkGone();
    return;
  }
  if(!edDirty() && edAgain){
    edSelfRedraw(edAgain);
    return;
  }
  edUnGone();
  const under=edAgain ? edMergeUnder() : null;
  edSubjectSig=edSubjectNow();
  if(cause!=="edition" && under===false) return;
  edEditionReset=cause==="edition";
  edSayLine(edActiveWin.lines[cause==="edition" ? "edition" : "elsewhere"]);
  refreshDialogReset();
}
/* A field the person has not typed in takes the entry's new value, one they typed in keeps their typing: the editor is
   redrawn from the entry and the typed fields put back. Whether a typed field changed underneath, or null where the
   form's shape is not the same before and after, each typed field then put back into its own box. */
function edMergeUnder(){
  const base=edBaseTyped, was=edTyped(), keep=edTouched(was, base);
  const view=edViewOf(modalCard, document.activeElement);
  edSelfRedraw(edAgain);
  edViewBack(view);
  const under=edChangedUnder(base, was, edTyped(), keep);
  edRetype(was, keep);
  return under;
}
function edMarkGone(){
  edGone=true;
  edSubjectSig=null;
  modalCard.querySelectorAll(ED_LOCKS).forEach(b=>{ b.disabled=true; });
  edSayLine(edActiveWin.lines.gone);
}
function edUnGone(){
  if(!edGone) return;
  edGone=false;
  modalCard.querySelectorAll(".modal-actions .btn.primary, .modal-actions .mf-del").forEach(b=>{ b.disabled=false; });
  refreshDialogReset();
}
function edNote(text){
  const p=document.createElement("p");
  p.className="modal-note";
  p.setAttribute("role","status");
  p.innerHTML='<span class="modal-note-dot" aria-hidden="true"></span><span class="modal-note-t"></span>';
  p.querySelector(".modal-note-t").textContent=text;
  return p;
}
function edSayLine(text){
  const old=modalCard.querySelector(":scope > .modal-note");
  if(old) old.remove();
  const h=modalCard.querySelector(":scope > h2");
  if(!h) return;
  const p=edNote(text);
  h.after(p);
  translateTree(p);
}
/* Typing whose entry is gone, put into the new entry's editor just opened, which says so at the top of its first section. */
function edAsNew(typed, line){
  edRetype(typed);
  const top=modalCard.querySelector(".edp-in");
  if(!top) return;
  const p=edNote(line);
  top.prepend(p);
  translateTree(p);
}
/* The same for the editor in hand when a new revision takes its entry away: false where its kind gave no new one. It comes while
   the person may be typing, so the letters still to come go where they were in the first section, else into no field. */
function edCarryToNew(){
  const typed=edTyped(), view=edViewOf(modalCard, document.activeElement), restore=edActiveWin.restore, entry=edEntry;
  if(!restore) return false;
  const line=edSelfRedraw(()=>restore(entry));
  if(!line) return false;
  edAsNew(typed, line);
  const p=modalCard.querySelector(".edp"), first=p && p.querySelector(".edp-nav > .edp-s");
  if(p){ p.edNoCaret=true; p.edLastField=null; }   // the opener's own first field gives way, at its second try too
  modalCard.focus({preventScroll:true});
  if(view && first && view.sec===first.getAttribute("data-sec")) edViewBack(view);
  return true;
}
/* ---- A KIND OF EDITOR is described by the module that draws it and named nowhere here. It opens with openDialog: place (its key,
   for its window and its kept typing), entry, title, name, lines {edition, gone, elsewhere}, subject, again, refresh and
   restore. It exports {place, lines, back(entry)}, listed in typing-aside.js so that kept typing can open it again. back, passed
   as restore too, returns "" having opened the entry, or, where it is gone, the line to say having opened a new one's. */
/* ---- SEVERAL EDITORS: one window per entry, of any kind, any number open or minimised. The one in hand is #modalCard; the
   others stand as shells inside #modal above the scrim, each holding its editor's nodes and state with its ids shelved into
   data-ed-id so two of one kind never share an id, and the one brought forward is swapped back into #modalCard. Only the desk
   dims. Which of them stand is edSettle's, where each stands edPlaceSync's. */
let edWins=[], edHist=[], edActiveWin=null, edSeq=0, edEntry=null, edRefresh=null;
function edWinEntry(r){ return r===edActiveWin ? edEntry : (r.state ? r.state.entry : r.entry); }
function edWinOf(kind, entry){
  if(entry==null) return null;
  // An editor left over another catalog's words is not this entry's: two catalogs may share ids.
  return edWins.filter(r=>r.kind===kind && r.at===eLayer() && edWinEntry(r)===entry)[0]||null;
}
function edFrontHist(rec){ edHist=edHist.filter(r=>r!==rec); edHist.push(rec); }
function edMulti(){ modalEl.classList.toggle("ed-multi", edWins.length>1); edMarks(); }
function edScrolls(root){
  return Array.prototype.filter.call(root.querySelectorAll("*"),x=>x.scrollTop>0).map(x=>[x,x.scrollTop]);
}
/* Everything dialog.js holds for the editor in hand, so a shell can carry it and give it back. */
function edWinState(){
  const at=edFieldIn(modalCard, document.activeElement);
  return {kind:edPlaceKind, again:edAgain, nameFn:modalNameFn, resetFn:modalResetFn, resetOn:modalResetOn, resetOff:modalResetOff,
    baseline:edBaseline, baseTyped:edBaseTyped, ret:edReturn, back:modalBack, editionReset:edEditionReset,
    subject:edSubject, sig:edSubjectSig, gone:edGone, goneLayer:edGoneLayer, entry:edEntry, refresh:edRefresh,
    focus:(at && modalCard.contains(at) && at!==modalCard) ? at : edEdFocus, cls:modalCard.className};
}
function edWinApply(h){
  modalNameFn=h.nameFn; modalResetFn=h.resetFn; modalResetOn=h.resetOn; modalResetOff=h.resetOff;
  edBaseline=h.baseline; edBaseTyped=h.baseTyped||null; edReturn=h.ret; modalBack=h.back; edAgain=h.again;
  edEditionReset=!!h.editionReset; edSubject=h.subject||null; edSubjectSig=h.sig; edGone=!!h.gone; edGoneLayer=!!h.goneLayer;
  edEntry=h.entry==null ? null : h.entry; edRefresh=h.refresh||null; edEdFocus=h.focus; edPlaceKind=h.kind;
}
function edWinClear(){
  edPlaceKind=null; edAgain=null; edBaseline=null; edBaseTyped=null; edReturn=null; modalBack=null; edEditionReset=false;
  edSubject=null; edSubjectSig=null; edGone=false; edGoneLayer=false; edEntry=null; edRefresh=null; edEdFocus=null;
  modalNameFn=null; modalResetFn=null;
}
/* What names an id goes aside with the ids, else a shell's label or ARIA reference reaches the editor in hand's control of the same id. */
const ED_ID_REFS=["for","aria-controls","aria-labelledby","aria-describedby","aria-activedescendant"];
function edShelveRefs(sh, away){
  ED_ID_REFS.forEach(a=>{
    const from=away ? a : "data-ed-"+a, to=away ? "data-ed-"+a : a;
    sh.querySelectorAll("["+from+"]").forEach(el=>{ el.setAttribute(to, el.getAttribute(from)); el.removeAttribute(from); });
  });
}
function edShelve(){
  const rec=edActiveWin;
  if(!rec || !edPlaceKind) return null;
  const st=edWinState();
  const box={left:modalCard.offsetLeft, top:modalCard.offsetTop, width:modalCard.offsetWidth, height:modalCard.offsetHeight};
  const kept=edScrolls(modalCard);
  const sh=document.createElement("div");
  sh.className=modalCard.className+" ed-shell";
  sh.setAttribute("role","dialog");
  sh.tabIndex=-1;
  sh.style.left=box.left+"px"; sh.style.top=box.top+"px"; sh.style.width=box.width+"px"; sh.style.maxHeight=box.height+"px";
  Array.from(modalCard.childNodes||[]).forEach(k=>sh.appendChild(k));
  sh.querySelectorAll("[id]").forEach(el=>{
    el.setAttribute("data-ed-id",el.id);
    el.removeAttribute("id");
  });
  edShelveRefs(sh, true);
  modalEl.insertBefore(sh, modalCard);
  kept.forEach(k=>{ k[0].scrollTop=k[1]; });
  /* A press or the keyboard reaching a shell brings its editor forward, and the press is then acted on there; in the showcase
     the press picks it. */
  sh.addEventListener("pointerdown",e=>{
    if(rec.shell!==sh) return;
    if(edShow && e.target && e.target.closest && e.target.closest(".ed-show-x")) return;
    if(edShow){
      if(e.preventDefault) e.preventDefault();
      if(e.stopPropagation) e.stopPropagation();
      edShowPick(rec);
      return;
    }
    edActivate(rec,false);
  },true);
  sh.addEventListener("focusin",()=>{ if(rec.shell===sh && !edShow && !rec.min) edActivate(rec,false); });
  rec.shell=sh; rec.state=st;
  edActiveWin=null;
  edWinClear();
  modalCard.className="modal-card";
  edUnstand();
  return rec;
}
function edUnshelve(rec){
  const sh=rec.shell, st=rec.state;
  const kept=rec.scrolls||edScrolls(sh);
  modalCard.innerHTML="";
  modalCard.className=st.cls;
  sh.querySelectorAll("[data-ed-id]").forEach(el=>{ el.id=el.getAttribute("data-ed-id"); el.removeAttribute("data-ed-id"); });
  edShelveRefs(sh, false);
  Array.from(sh.childNodes||[]).forEach(k=>modalCard.appendChild(k));
  sh.remove();
  rec.shell=null; rec.state=null;
  edWinApply(st);
  edActiveWin=rec;
  edPlaceSync();
  kept.forEach(k=>{ k[0].scrollTop=k[1]; });
  rec.scrolls=kept.length ? kept : null;   // and once more where the caller's edSettle puts it
  refreshDialogReset();
  /* What changed while it stood aside: what it shows of other entries, then its own entry. */
  edRefreshNow();
  edCause=rec.cause||"";
  rec.cause="";
  edSubjectCheck();
  edReopenDue();
}
/* `keys` says the keyboard brought it, which puts the caret back where it was. */
function edActivate(rec, keys){
  if(!rec || rec===edActiveWin || !rec.shell) return;
  const at=document.activeElement;
  if(edRest && at && at!==document.body && !modalEl.contains(at)) edDeskFocus=at;
  const from=rec.min ? edFabRect() : null;
  edStand(rec);
  edShelve();
  edUnshelve(rec);
  edFrontHist(rec);
  edMulti();
  edRestEnd();
  edSettle();
  if(keys) edFocusOn((edEdFocus && modalCard.contains(edEdFocus)) ? edEdFocus : modalCard);
  edFlyIn(modalCard, from);
}
/* F6: each editor standing or away for want of room, in the order it was opened, then the desk with every editor minimised; from
   the desk, what the action button does. One the person minimised is passed over. */
function edF6(){
  if(modalEl.hidden || !edActiveWin || edHeld || edShow) return false;
  if(edRest) return edFabPress();
  const list=edWins.filter(r=>!r.min || r.room).sort((a,b)=>a.seq-b.seq);
  const i=list.indexOf(edActiveWin);
  if(i>=0 && i<list.length-1){ edActivate(list[i+1],true); return true; }
  return edToDesk();
}
/* What another editor saved shows here too; typed fields are not touched, and a clean editor stays clean. */
function edRefreshNow(){
  if(!edRefresh) return;
  const clean=!edDirty();
  try{ edRefresh(); }catch(e){}
  if(clean) edMarkClean();
}
/* The editors standing aside show what was just saved, as the one in hand does on coming forward; a clean one stays clean. */
function edRefreshShells(){
  edWins.forEach(r=>{
    if(!r.shell || !r.state || !r.state.refresh) return;
    const clean=r.state.baseline===null || edFormState(r.shell)===r.state.baseline;
    try{ r.state.refresh(r.shell); }catch(e){}
    if(clean && r.state.baseline!==null){ r.state.baseline=edFormState(r.shell); r.state.baseTyped=edTyped(r.shell); edPanelClean(r.shell); }
  });
}
/* The editor in hand drawn again by its opener: what was typed, the section, the language's tab, the hand's place and a line said
   above it come along. `inHand` says the keyboard was in it. */
function edDrawAgain(inHand){
  const again=edAgain;
  if(!again) return;
  const typed=edDirty() ? edTyped() : null, base=edBaseTyped, edition=edEditionReset;
  const view=edViewOf(modalCard, inHand ? edFieldIn(modalCard, document.activeElement) : edEdFocus);
  const note=modalCard.querySelector(":scope > .modal-note");
  /* Each scrolled part by its kind and its place among them, since the redraw makes every part anew. */
  const win=edActiveWin, like=el=>Array.prototype.filter.call(modalCard.querySelectorAll(el.tagName), x=>x.className===el.className);
  const parts=(win.scrolls||edScrolls(modalCard)).map(([el, top])=>{ const i=like(el).indexOf(el); return ()=>[like(el)[i], top]; });
  edSelfRedraw(again);
  if(typed) edPutBack(typed, base);
  edViewBack(view);
  edEdFocus=view && view.at ? modalCard.querySelector("#"+cssEsc(view.at.key)) : null;
  const panel=modalCard.querySelector(".edp");
  if(panel){ panel.edLastField=edEdFocus; panel.edNoCaret=!inHand; }   // the opener's own first field gives way
  if(note){ modalCard.querySelector(":scope > h2").after(note); translateTree(note); }
  win.scrolls=parts.map(part=>part()).filter(k=>k[0]);
  edEditionReset=edition;
  refreshDialogReset();
}
/* A change of interface language draws each open editor again in its own window: words composed as it was drawn are out of the
   sweep's reach. One whose entry is gone, or is another catalog's, stays as drawn. */
function edRelang(){
  const front=edActiveWin;
  if(!front || edHeld || modalEl.hidden) return;
  const lang=uiLang();
  const due=edWins.filter(r=>r.lang!==lang && r.at===eLayer() && !(r===front ? edGone : r.state && r.state.gone));
  if(!due.length) return;
  edShowEnd();
  const at=document.activeElement, inFront=!!at && modalCard.contains(at);
  const outside=at && !inFront ? at : null;
  const mins=edWins.map(r=>r.min), hist=edHist.slice();
  const others=due.filter(r=>r!==front);
  others.forEach(r=>{ edShelve(); edUnshelve(r); edDrawAgain(false); });
  if(others.length){ edShelve(); edUnshelve(front); }
  if(due.indexOf(front)>-1) edDrawAgain(inFront);
  edWins.forEach((r,i)=>{ r.min=mins[i]; });
  edHist=hist;   // drawn again is not used again
  edPlaceSync();
  if(outside && document.contains(outside)) edFocusOn(outside);
}
/* Asked from outside for an entry an editor already shows: that window comes forward, minimised or not, untouched, and the
   editor is not built again. An editor redrawing itself (Save, Reset, Prev and Next) is the one in front and passes. */
function edAlreadyOpen(kind, entry){
  if(entry==null || modalEl.hidden) return false;
  const w=edWinOf(kind, entry);
  if(!w) return false;
  if(edStepping && w===edActiveWin) return false;
  if(edHeld) edRestore(true);
  if(w===edActiveWin){
    if(!edRest) return false;
    edShowEnd();
    edToFront();
    return true;
  }
  edShowEnd();
  edActivate(w,true);
  return true;
}
/* The tour and a catalog taken whole close every editor, not only the one in hand, and so does Esc held. */
/* No close the person did not press loses typing silently: one Undo, the one a closed editor leaves, brings back every editor
   that held typing, each with it, the one in hand in front again. It stands above the tour, whose start is one
   of the acts that close them all, and pressing it ends the tour. */
function closeAllDialogs(){
  const kept=edDirtyWins(), held=edTypingOpen();
  if(edShow){ edShow=false; modalEl.classList.remove("ed-show"); }
  if(edHeld){ edHeld=null; modalEl.classList.remove("ed-held"); }
  edWins.forEach(r=>{ if(r.shell) r.shell.remove(); r.shell=null; });
  edWins=edActiveWin ? [edActiveWin] : [];
  edHist=edWins.slice();
  edMulti();
  if(!modalEl.hidden) closeModal();
  if(!kept.length) return;
  const here=kept.filter(k=>!edAway(k));
  edLeft(held, here.length ? ()=>edBringBack(here) : null, ()=>document.getElementById("catNow"));
}
/* How many editors hold unsaved changes, for the question a quit asks. */
function edUnsaved(){ return edDirtyWins().length; }
/* THE TYPING OF EVERY EDITOR HOLDING UNSAVED CHANGES, as plain data that goes aside with its person (tabs.js heldTypingNow): the kind of
   editor, the layer it was opened in, its entry, what is typed, what the entry gave when it opened, and the entry's signature then. */
function edTypingOf(r){
  let st=null, typed=null, view=null;
  if(r===edActiveWin){
    if(edHeld){ if(edHeld.dirty){ st=edHeld; typed=edHeld.typed; view=edHeld.view; } }
    else if(edDirty()){
      st={kind:edPlaceKind, entry:edEntry, baseTyped:edBaseTyped, sig:edSubjectSig}; typed=edTyped();
      view=edViewOf(modalCard, edRest ? edEdFocus : edFieldIn(modalCard, document.activeElement));
    }
  } else if(r.shell && r.state && r.state.baseline!==null && edFormState(r.shell)!==r.state.baseline){
    st=r.state; typed=edTyped(r.shell); view=edViewOf(r.shell, r.state.focus);
  }
  if(!st || !typed || !st.kind) return null;
  return {kind:st.kind, at:r.at, entry:st.entry==null ? null : String(st.entry), typed:typed, base:st.baseTyped||null, sig:typeof st.sig==="string" ? st.sig : null, view:view};
}
const edTypingOpen=()=>edWins.map(edTypingOf).filter(Boolean);
function edTypingNow(){ return edTypingOpen().concat(edParked); }
/* TYPING LEFT FOR A CATALOG NO LONGER IN USE waits here and comes back with it, as typing set aside does: no Undo puts it into another. */
let edParked=[];
const edAway=h=>!!h && !!h.at && h.at!==eLayer();
/* Marked as waiting, so a close confirmed keeps it: the close question named the open editors alone. */
const edPark=list=>{ list.forEach(h=>{ h.waits=true; }); edParked.push(...list); };
/* How many editors' typing waits here. */
function edWaiting(){ return edParked.length; }
/* The leaving of editors that held `held` (records as edTypingNow takes them): `bring` is its Undo, for what is of the catalog in use.
   The rest is set aside and said so. The bubble stays through a new revision of its catalog; another catalog sets its typing aside. */
function edLeft(held, bring, from){
  const away=held.filter(edAway), here=held.filter(h=>!edAway(h));
  if(away.length){
    edPark(away); edSaidGone();
    toast(away.every(h=>h.at===E_NS) ? "What was typed is kept. It comes back when the catalog is ejected."
      : "What was typed is kept. It comes back when that catalog is loaded again.");
  }
  if(!bring) return;
  let restarted=false;
  offerUndo("Changes not saved", ()=>{
    if(!restarted){ bring(); return; }
    // The desk has started again since: each opens from its record, on the entry as it stands now or as a new one.
    if(hooks.tourActive && hooks.tourActive() && hooks.endTour) hooks.endTour(false);
    edParked.push(...here); hooks.typingParked();
  }, null, from);
  const u=document.getElementById("eUndo");
  if(u) u.eRestart=()=>{
    if(here.some(edAway)){ edPark(here.filter(edAway)); return false; }
    restarted=true; return true;
  };
}
/* At a start in place, what waits for the catalog now in use opens again. */
function edParkedBack(open){
  const due=edParked.filter(h=>h.at===eLayer());
  if(!due.length) return;
  edParked=edParked.filter(h=>h.at!==eLayer());
  edParked.push(...edTypingBack(due, open));
}
/* The typing given back to its person: each editor opened again on its entry by `open[kind]`, and the fields the person typed put back over
   what the entry holds now, as a change made elsewhere is met (edMergeUnder). Where a typed field changed underneath, the editor says the
   entry changed elsewhere. An entry no longer here opens as a new one holding everything that was in its boxes. Typing made in
   another catalog's layer opens nothing, so that no catalog takes another's words. That, and typing whose editor did not open, is returned
   marked as waiting, for the next switch or start. */
function edTypingBack(list, open){
  const waits=[];
  edAtOnce(()=>(Array.isArray(list) ? list : []).forEach(h=>{
    if(!h || !open || typeof open[h.kind]!=="function" || !h.typed || !Array.isArray(h.typed.fields)) return;
    const later=()=>{ h.waits=true; waits.push(h); };
    if(h.at!==eLayer()){ later(); return; }
    const was={fields:h.typed.fields, keys:h.typed.keys||[], segs:h.typed.segs||[]};
    const base=h.base && Array.isArray(h.base.fields) ? h.base : null;
    let line;
    try{ line=open[h.kind](h.entry); }catch(e){ later(); return; }
    const on=line ? null : h.entry;
    if(modalEl.hidden || edPlaceKind!==h.kind || String(edEntry==null ? "" : edEntry)!==String(on==null ? "" : on)){ later(); return; }
    if(line){ edAsNew(was, line); return; }
    const keep=base ? edTouched(was, base) : null;
    const under=keep ? edChangedUnder(base, was, edTyped(), keep) : null;
    edRetype(was, keep||undefined);
    edViewBack(h.view);
    const now=edSubjectNow();
    if(h.sig!=null && now!=null && now!==h.sig && under!==false){ edSayLine(edActiveWin.lines.elsewhere); refreshDialogReset(); }
  }));
  return waits;
}
function edDirtyWins(){
  const out=[];
  edWins.forEach(r=>{
    if(r===edActiveWin){
      if(edHeld){
        if(edHeld.again && edHeld.dirty) out.push({seq:r.seq, at:r.at, again:edHeld.again, typed:edHeld.typed, front:1});
        return;
      }
      if(edAgain && edDirty()) out.push({seq:r.seq, at:r.at, again:edAgain, typed:edTyped(), front:1});
      return;
    }
    const sh=r.shell, st=r.state;
    if(!sh || !st || !st.again || st.baseline===null || edFormState(sh)===st.baseline) return;
    out.push({seq:r.seq, at:r.at, again:st.again, typed:edTyped(sh), front:0});
  });
  return out.sort((a,b)=>(a.front-b.front) || (a.seq-b.seq));
}
function edBringBack(kept){
  if(hooks.tourActive && hooks.tourActive() && hooks.endTour) hooks.endTour(false);
  edAtOnce(()=>kept.forEach(k=>{
    const step=edStepping;
    edStepping=true;
    try{ k.again(); }finally{ edStepping=step; }
    edRetype(k.typed);
  }));
}
/* THE CARD IS THE WHOLE KEYBOARD while it is up: the markup says aria-modal, and the scrim
   takes the mouse, but Tab walked off the card and into the header behind it - reachable and
   pressable, with nothing on screen to say where the caret had gone. Returns the far end when
   focus is leaving, and null when it is not, so an ordinary Tab inside the card is untouched. */
const MODAL_TABBABLE="a[href],button:not([disabled]),input:not([disabled]),"
  +"select:not([disabled]),textarea:not([disabled]),summary,[tabindex]:not([tabindex='-1'])";
function modalTabTarget(back){ return tabTargetIn(modalCard, back); }
function tabTargetIn(card, back){
  if(!card) return null;
  const els=Array.prototype.filter.call(card.querySelectorAll(MODAL_TABBABLE),
    el=>el.offsetWidth>0 || el.offsetHeight>0 || el===document.activeElement);
  if(!els.length) return null;
  const at=document.activeElement;
  if(!card.contains(at) || at===card) return back?els[els.length-1]:els[0];
  if(back && at===els[0]) return els[els.length-1];
  if(!back && at===els[els.length-1]) return els[0];
  return null;
}
/* A COVER: a small dialog of its own appended to <body>, the catalog offer, the name question
   and the export's name, which stands over everything, the shared dialog included. The last one
   appended is the one on top. */
function openCover(){
  const all=document.querySelectorAll("body > .modal:not(#modal):not(.e-gone):not(.e-under-door)");
  return all.length ? all[all.length-1] : null;
}

export {
  modalOpen, modalTabTarget, tabTargetIn, openCover, mountModalBody, modalResize, dismissModal, closeModal,
  edOpenNow, wireModalX, wireModalBody, wireFocusModality, wireEditorPlace, wireEditorRest, modalFront, edResting, edToDesk, edToFront, edF6, edAlreadyOpen, closeAllDialogs, edSubjectSoon, edSubjectCheck, edCatalogTaken, edParkedBack, edCanSave,
  edMinimise, edFabPress, edShowing, syncCornerClass, edKeys, edReopen, edReopenHere,
  accOpen, accHtml, mfSec, askDetails, catToggle, wireFolds,
  openDialog, refreshDialogName, refreshDialogChrome, edRelang,
  dressDialogInputs,
  edNavHtml, edWireNav, edKept, edSaving, edBringNode, edFocusUnless, edMarkClean, edDirty, edUnsaved, edWaiting, edTypingNow, edTypingBack, edStepLang,
};
