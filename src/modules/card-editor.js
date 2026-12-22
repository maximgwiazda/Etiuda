import { cardFieldKey, cardStorageKeys, cardRequiredKeys, CARD_TEXT_FIELDS, CARD_BOOL_FLAGS, carryUnwritten, CARD_SHARED_FIELDS } from "./card-fields.js";
import { baseCard, cardCommits, cardText, cardTitle, findCard, overrideAgainstBase, putOverride, stampChanged } from "./card-model.js";
import { nextReplies, stampToggleHtml, wireStampToggle } from "./card-chain.js";
import { catSortIdx } from "./card-order.js";
import { CATS, CONTENT_LANGS } from "./content-model.js";
import { v2PlainMarker } from "./catalog-v2.js";
import { closeModal, dismissModal, syncCornerClass, edAlreadyOpen, edCanSave, edMarkClean, edNavHtml, edReopenHere, edWireNav, openDialog, refreshDialogChrome } from "./dialog.js";
import { edpIcon, edPanelHtml, edPanelWire, edPanelDraw, edPanelSaved, edPanelShow, edPanelMiss, edPanelUnmiss } from "./ed-panel.js";
import { meSplit, meTextHtml, wireMeText } from "./me-text.js";
import { edLangName, edLangTab, edMarkTabs } from "./ed-words.js";
import { afterPaint } from "./motion.js";
import { ICON_PLUS } from "./icons.js";
import { intentNavName } from "./intent-text.js";
import { langTabs, langPane, langFieldId, langFocus, langEndonym } from "./lang-tabs.js";
import { lySet, eWhenStored } from "./storage.js";
import { drawPills } from "./tabs.js";
import { screenOn } from "./screen-tabs.js";
import { t, counted, toast, toastRefusal, offerUndo } from "./ui-lang.js";
import { markCutText } from "./cut-text.js";
import { BASE_CATS, pack, savePack, ePackEpoch, packSnapshot, packUndoFor } from "./pack.js";
import { removeCard, syncFavouritesMeta } from "./favourites.js";
import { catIconSvg, catSlot } from "./cat-identity.js";
import { intentHasPrimaryCat } from "./cat-relevance.js";
import { primaryCatLabel } from "./card-intent.js";
import { normalizeCardIntents } from "./card-intent.js";
import { BASE_N, intentIdAt, intentIdxOfId, intentOrder, intentIsAway } from "./intent-id.js";
import { applyCatsToGlobal } from "./cat-set.js";
import { esc } from "./esc.js";
import { $, modalCard, modalEl, originOf, focusKey, focusSame } from "./dom.js";
import { recountMacros } from "./card-counts.js";
import { rebuildCards } from "./rebuild.js";
import { render } from "./render.js";
import { uid, slugCat } from "./ids.js";
import { cats, shown, catOrder, cards, cardCounts } from "./app-state.js";
import { hooks } from "./hooks.js";
import { wireCardMargin, marginMarkWords } from "./card-margin.js";

/** The card editor's variant. Two differences from the intent picker, both because a card is
 *  not an intent: it lists EVERY category including supporting ones, since a card genuinely
 *  lives in one of those, and exactly one chip is on at a time. */
function cardCatPickHtml(selected){
  const sel=String(selected||"");
  const chips=Object.keys(CATS)
    .sort((a,b)=>catSortIdx(a)-catSortIdx(b))
    .map(k=>{
      const on=k===sel;
      const hue=catSlot(k);
      return '<button type="button" class="cat-chip'+(on?" on":"")+'" data-k="'+esc(k)+'" aria-pressed="'+(on?"true":"false")+'">'+
        '<i class="me-disc" style="--c:var(--e-c'+(hue<0?0:hue)+')">'+catIconSvg(k,"cat-ic")+'</i><b class="edp-cut">'+esc(CATS[k])+'</b></button>';
    }).join("");
  /* "+" last, after the categories, exactly where the pill strip puts its own. Without it the
     only answer to "this card belongs somewhere that does not exist yet" was to abandon the
     dialog, make the category in the strip, and come back - and the edit in progress was the
     price. No data-k, so the radio logic below skips it; it is a control, not a category. */
  return chips+
    '<button type="button" class="cat-chip cat-chip-add" title="'+esc(t("Add a category"))+
    '" aria-label="'+esc(t("Add a category"))+'">'+ICON_PLUS+'</button>';
}
// Draws `box` again only where its markup differs from what this last drew, the focus kept on the same control.
function redrawPick(box, html){
  if(!box || box._drawn===html) return false;
  const root=box.parentElement||box, at=document.activeElement, key=(at && at!==box && box.contains(at)) ? focusKey(at, root) : null;
  box.innerHTML=html;
  box._drawn=html;
  if(key) focusSame(root, key);
  return true;
}
function edScopeEl(root, id){
  return root ? (root.querySelector("#"+id) || root.querySelector('[data-ed-id="'+id+'"]')) : $("#"+id);
}
/* What the card editor shows of other entries follows them; the picks are kept, a category being named is left as it is. */
function cardEditorRefresh(nx, root){
  const box=edScopeEl(root, "meCatPick");
  if(box && !box.querySelector(".cat-chip-new")) redrawPick(box, cardCatPickHtml(readCardCatPick(root))); /* plant:ce-chips-follow */
  const k=readCardCatPick(root), sum=edScopeEl(root, "meCatSum"), said=k ? esc(CATS[k]||k) : "";
  if(sum && said && sum._drawn!==said){ sum.innerHTML=said; sum._drawn=said; }
  if(edScopeEl(root, "meIntents")) refreshMeIntentList(readMeIntentIds(root), true, root);
  if(nx && typeof nx.refresh==="function") nx.refresh(root);
}
function readCardCatPick(root){
  const box=edScopeEl(root, "meCatPick"), on=box && box.querySelector(".cat-chip.on[data-k]");
  return on ? on.getAttribute("data-k") : "";
}
/** `single` makes the picker a radio group: clicking a chip moves the selection instead of
 *  adding to it, and clicking the one already on is a no-op - there is no valid "no category"
 *  state for a card, so nothing may deselect the last chip. `box._onPick` fires only on a
 *  real change. */
function bindCatPick(box,single){
  if(!box||box._catPickBound) return;
  box._catPickBound=1;
  box.addEventListener("click",e=>{
    const addBtn=e.target.closest(".cat-chip-add");
    if(addBtn&&box.contains(addBtn)){ e.preventDefault(); startChipCatAdd(box,addBtn); return; }
    const chip=e.target.closest(".cat-chip[data-k]");
    if(!chip||!box.contains(chip)) return;
    e.preventDefault();
    if(single){
      if(chip.classList.contains("on")) return;
      box.querySelectorAll(".cat-chip.on[data-k]").forEach(c=>{
        c.classList.remove("on"); c.setAttribute("aria-pressed","false");
      });
      chip.classList.add("on"); chip.setAttribute("aria-pressed","true");
      if(typeof box._onPick==="function") box._onPick(chip.getAttribute("data-k"));
      return;
    }
    const on=chip.classList.toggle("on");
    chip.setAttribute("aria-pressed", on?"true":"false");
  });
}

/** Inline category creation - the pill strip's "+" contract: type, Enter accepts, Esc
 *  or an empty blur cancels. ACCEPTING SELECTS the new category - you are filing the
 *  card in front of you: the picker is redrawn from cardCatPickHtml(key), sorted with
 *  the selection moved in one step (safe: the click handler is delegated on the box).
 *  Single-select by construction; a multi-select picker would need its selection
 *  preserved across the redraw. STOPPROPAGATION IS NOT OPTIONAL: this input lives inside
 *  a modal - Escape would close the editor and lose the edit, and Enter can reach the
 *  dialog's default action. Both keys are handled and stopped. */
function startChipCatAdd(box,addEl){
  if(!box||box.querySelector(".cat-chip-new")) return;
  const wrap=document.createElement("span");
  wrap.className="cat-chip cat-chip-new";
  const inp=document.createElement("input");
  inp.type="text";
  inp.spellcheck=false;
  inp.autocomplete="off";
  inp.placeholder=t("New category");
  wrap.appendChild(inp);
  box.insertBefore(wrap,addEl);
  addEl.hidden=true;
  const finish=ok=>{
    const name=inp&&inp.value?inp.value.trim():"";
    wrap.remove();
    addEl.hidden=false;
    if(!ok||!name) return;
    const key=ensureCustomCat(name);
    box.innerHTML=box._drawn=cardCatPickHtml(key);
    if(typeof box._onPick==="function") box._onPick(key);
    rebuildCards();          // the strip behind the dialog has to gain the pill too
    toast("Category added");
  };
  inp.focus();
  /* Re-queried rather than using the captured addEl: accepting redraws the picker, so the node
     the closure holds is detached by then. On the cancel path nothing redraws and the query
     finds the same button back again. */
  const refocus=()=>{ const a=box.querySelector(".cat-chip-add"); if(a) a.focus(); };
  inp.onkeydown=e=>{
    if(e.key==="Enter"){ e.preventDefault(); e.stopPropagation(); finish(true); refocus(); }
    else if(e.key==="Escape"){ e.preventDefault(); e.stopPropagation(); finish(false); refocus(); }
  };
  inp.onblur=()=>{ setTimeout(()=>{ if(document.activeElement!==inp) finish(!!(inp.value&&inp.value.trim())); },0); };
}

function intentPickHtml(selectedIds, preferCat){
  const sel=new Set((selectedIds||[]).map(String));
  // Prefer intents whose primary category matches the card category, then the rest.
  const order=intentOrder.filter(i=>!intentIsAway(i)).slice().sort((a,b)=>{
    const am=preferCat&&intentHasPrimaryCat(a,preferCat)?0:1;
    const bm=preferCat&&intentHasPrimaryCat(b,preferCat)?0:1;
    if(am!==bm) return am-bm;
    return intentOrder.indexOf(a)-intentOrder.indexOf(b);
  });
  const rows=order.map(i=>{
    const id=intentIdAt(i);
    const on=sel.has(id);
    const label=intentNavName(i)||("(empty)");
    const cats=primaryCatLabel(i);
    return '<div class="me-tick"><label class="'+(on?"on":"")+'">'+
      '<input type="checkbox" value="'+esc(id)+'"'+(on?" checked":"")+'>'+
      '<span class="ip-body"><span class="ip-t">'+esc(label)+'</span>'+
      '<span class="ip-cat">'+esc(cats)+'</span></span></label>'+
      '<button type="button" class="edp-i" data-open-scn="'+esc(id)+'" title="'+esc(t("Edit scenario"))+'" aria-label="'+esc(t("Edit scenario"))+'">'+
      edpIcon("pen")+'</button></div>';
  }).join("");
  return rows || '<div class="manage-empty">'+esc(t("No scenarios available."))+'</div>';
}
function readMeIntentIds(root){
  const box=edScopeEl(root, "meIntents");
  return Array.from((box||document).querySelectorAll((box ? "" : "#meIntents ")+"input[type=checkbox]:checked"))
    .map(el=>el.value).filter(Boolean);
}
/* The links a save stores: those ticked, and those the list draws no box for, a hidden scenario's or a deleted one's, which nobody could
   have unticked. In the card's own order, the newly ticked after them. */
function keepUndrawnLinks(card,ticked){
  const box=edScopeEl(undefined, "meIntents");
  const boxedIds=new Set(Array.from(box ? box.querySelectorAll("input[type=checkbox]") : []).map(el=>el.value));
  const was=normalizeCardIntents(card).filter(x=>ticked.indexOf(x)>-1 || !boxedIds.has(x)); /* plant:undrawn-links-kept */
  return was.concat(ticked.filter(x=>was.indexOf(x)<0));
}
function syncMeIntentPick(root){
  const box=edScopeEl(root, "meIntents");
  if(!box) return;
  box.querySelectorAll("label").forEach(lab=>{
    const cb=lab.querySelector("input");
    lab.classList.toggle("on", !!(cb&&cb.checked));
  });
  meFindScenario(root);
}
/* The search hides the rows it does not name; a tick stays ticked whether or not its row shows. */
function meFindScenario(root){
  const box=edScopeEl(root, "meIntents"), find=edScopeEl(root, "meFindScn");
  if(!box || !find) return;
  const q=String(find.value||"").trim().toLowerCase();
  let shownRows=0;
  box.querySelectorAll(".me-tick").forEach(row=>{
    const name=row.querySelector(".ip-t");
    row.hidden=!!q && !String(name ? name.textContent : "").toLowerCase().includes(q);
    if(!row.hidden) shownRows++;
  });
  const none=edScopeEl(root, "meNoScn");
  if(none) none.hidden=!q || shownRows>0;
}
// `follow`: drawn only where the list differs, as another entry's change asks.
function refreshMeIntentList(keepChecked, follow, root){
  const box=edScopeEl(root, "meIntents");
  if(!box) return;
  const selected=keepChecked||readMeIntentIds(root);
  const c=readCardCatPick(root), html=intentPickHtml(selected, c);
  if(follow){ if(redrawPick(box, html)) syncMeIntentPick(root); return; }
  box.innerHTML=html;
  box._drawn=html;
  syncMeIntentPick(root);
}
/* A catalog request arrives as its tag id and is stored as it is. Only a request whose catalog
   carries no id arrives as a position, and there the position is the only name it has. */
function storeIntentIds(ids){
  return (ids||[]).map(id=>{
    if(String(id).indexOf("i:")===0){
      const n=+String(id).slice(2);
      if(Number.isInteger(n)&&n>=0&&n<BASE_N) return n;
    }
    return id;
  });
}

/* ONE PANE PER CONTENT LANGUAGE under one strip of tabs: the title, the text in its boxes with the customer's view of it, and the
   note for the team. */
function meFieldId(field,l){ return langFieldId("me",field,l); }
/* The radios of the Layout section read what the hidden ticks and the pin say, a shape put back by kept typing included. */
function meLayoutMarks(panel){
  const alt=panel.querySelector("[data-me-alt]"), seq=panel.querySelector("[data-me-seq]");
  const shape=!alt || !alt.checked ? "plain" : seq.checked ? "steps" : "alts";
  panel.querySelectorAll(".edp-radio").forEach(b=>{
    const s=b.getAttribute("data-shape");
    if(s) b.classList.toggle("on", s===shape);
    b.setAttribute("aria-checked", b.classList.contains("on") ? "true" : "false");
  });
}
function meLangPanel(m,l,i){
  const id=f=>meFieldId(f,l), v=f=>esc(cardText(m,f,l));
  return langPane(l,i,""
    +'<div class="mf mf-titled"><label>Title</label>'+stampToggleHtml(cardCommits(m))
      +'<input id="'+id("t")+'" value="'+v("t")+'"'
      +' autocomplete="off" placeholder="'+esc(t("What the team will look for"))+'">'
      +'<p class="me-stamp-note" data-i18n-skip hidden></p></div>'
    +meTextHtml(l, cardText(m,"body",l), langEndonym(l))
    +'<div class="mf"><label>Note for the team</label>'
      +'<input id="'+id("note")+'" value="'+v("note")+'"'
      +' autocomplete="off" placeholder="'+esc(t("Never sent to the customer"))+'"></div>');
}
/* A section's heading: its name, what it is for, and the one control that stands beside them. */
function meHead(title, says, side){
  return '<div class="edp-head"><div><h3>'+esc(title)+'</h3>'+(says?'<p>'+esc(says)+'</p>':"")+'</div>'+(side||"")+'</div>';
}
function meRadio(attr, on, name, says){
  return '<button type="button" role="radio" class="edp-radio'+(on?" on":"")+'" '+attr+' aria-checked="'+(on?"true":"false")+'">'
    +'<i aria-hidden="true"></i><span><b>'+esc(name)+'</b>'+(says?esc(says):"")+'</span></button>';
}
const meShapeOf=m=>!m.alt ? "plain" : m.seq ? "steps" : "alts";
/* The three shapes of the text, and the language it is kept to. The ticks the save reads stand hidden behind the choice, and
   so do the two ranking flags, which no control here sets: they are carried through a save as they were. */
function meLayoutHtml(m){
  const shape=meShapeOf(m), pin=CONTENT_LANGS.indexOf(m.lockLang)>-1 ? m.lockLang : "";
  const tick=(id,on)=>'<input type="checkbox" id="'+id+'" hidden'+(on?" checked":"")+'>';
  return meHead(t("Layout and language"))
    +'<div class="edp-radios" role="radiogroup" data-i18n-skip aria-label="'+esc(t("Layout"))+'">'
      +meRadio('data-shape="plain"', shape==="plain", t("One text"), t("One press copies all of it."))
      +meRadio('data-shape="alts"', shape==="alts", t("Alternatives"), t("Several ways to say it. The agent picks one."))
      +meRadio('data-shape="steps"', shape==="steps", t("Steps"), t("Sent one after another. Each press copies the next."))
    +'</div>'
    +tick("meAlt",m.alt).replace('id="meAlt"','id="meAlt" data-me-alt')+tick("meSeq",m.seq).replace('id="meSeq"','id="meSeq" data-me-seq')
    +tick("meAllIntents",m.allIntents)+tick("meIntentTop",m.intentTop)
    +(CONTENT_LANGS.length<2 ? "" :
      '<h4 class="edp-sub">'+esc(t("Language"))+'</h4>'
      +'<div class="edp-radios" role="radiogroup" id="meLockSeg" data-i18n-skip aria-label="'+esc(t("Language"))+'">'
      +meRadio('data-v=""', !pin, t("The conversation's"), t("As every other reply."))
      +CONTENT_LANGS.map(l=>meRadio('data-v="'+esc(l)+'"', pin===l, t("Always {L}").replace("{L}",edLangName(l)))).join("")
      +'</div>');
}
function meFocusField(field,l){ langFocus(meFieldId(field,l),l); }
/* The primary language's text box in hand: the one text, else its first block. */
function meBodyBox(l){
  const one=$("#"+meFieldId("body",l)), alt=$("#meAlt");
  return (alt && alt.checked && modalCard.querySelector('.lang-pane[data-l="'+l+'"] .me-bl-text')) || one;
}
/** The pinned language the radios say, "" for the conversation's. */
function readMeLockLang(){
  const on=$("#meLockSeg .on");
  return (on && on.dataset && on.dataset.v) || "";
}
function meWords(s){
  const raw=String(s||"").trim();
  if(!raw) return "";
  const n=raw.split(/[\s,;]+/).filter(Boolean).length;
  return n===1 ? t("1 word") : t("{N} words").replace("{N}",n);
}
/* What each row of the panel holds, read from the fields. */
function meSays(){
  const body=l=>(($("#"+meFieldId("body",l))||{}).value||"").trim();
  const have=CONTENT_LANGS.filter(body), lack=have.length ? CONTENT_LANGS.filter(l=>!body(l)) : [];
  const none=t("none yet");
  const cat=readCardCatPick();
  const ids=readMeIntentIds(modalCard);
  const first=ids.length ? intentNavName(intentIdxOfId(ids[0])) : "";
  let next=[];
  try{ next=JSON.parse(($("#meNextIds")||{}).value||"[]"); }catch(e){}
  const shape=($("#meAlt")||{}).checked ? (($("#meSeq")||{}).checked ? "steps" : "alts") : "plain";
  const n=shape==="plain" ? 0 : Math.max.apply(null,[2].concat(CONTENT_LANGS.map(l=>meSplit(body(l)).length)));
  const lock=readMeLockLang();
  return {
    content:lack.length ? {text:t("No {L} text").replace("{L}",lack.map(edLangName).join(", ")), warn:true}
      : {text:have.length ? have.map(edLangName).join(", ") : t("not written yet")},
    cat:{text:cat ? (CATS[cat]||cat) : none},
    scn:{text:ids.length ? (first||counted(1,"{N} scenario","{N} scenarios"))+(ids.length>1 ? " "+t("and {N} more").replace("{N}",ids.length-1) : "") : none},
    next:{text:next.length ? counted(next.length,"{N} reply","{N} replies") : none},
    keys:{text:meWords(($("#me_k")||{}).value) || none},
    layout:{text:(shape==="plain" ? t("one text") : (shape==="steps" ? t("steps, {N}") : t("alternatives, {N}")).replace("{N}",n))
      +(lock ? ", "+t("always {L}").replace("{L}",edLangName(lock)) : "")}
  };
}
/* In the Library, the one category open in Categories & cards as it shows; none or several open, null, and the editor asks. */
function libraryOpenCat(){
  const open=document.querySelectorAll('#screenHost .lib-list details.manage-sec[data-mg="catmac"]:not([hidden]) .mg-cat.is-open:not([hidden])[data-cat]');
  const k=open.length===1 ? open[0].getAttribute("data-cat") : "";
  return k && CATS[k] ? k : null;
}
/* The floating door's two states: it names the category it would file into when exactly one is
   filtered, and asks for one when not. Hidden only when there is no category to file into at
   all, which is an empty Etiuda, and on a screen other than the Library. */
function syncAddFab(){
  const b=document.getElementById("addCardFab");
  if(!b) return;
  const inLib=screenOn==="library";
  const one=inLib ? libraryOpenCat() : (cats.length===1 && CATS[cats[0]]) ? cats[0] : null;
  b.hidden=!Object.keys(CATS).length || (!!screenOn && !inLib);
  syncCornerClass();
  /* The one place a new card is asked for outright: the chosen category holds none. The ring
     asks three times and rests; only a category newly asking starts it again. */
  const ask=!inLib && !!one && !cardCounts[one];
  if(ask && b.dataset.nudged!==one){ b.classList.remove("nudge"); void b.offsetWidth; }
  b.classList.toggle("nudge", ask);
  if(ask) b.dataset.nudged=one; else delete b.dataset.nudged;
  b.title=one ? t("Create a reply in {CAT}").replace("{CAT}",CATS[one]) : t("Create a reply");
  b.setAttribute("aria-label", b.title);
  b.onclick=()=>openCardEditor(null, one, inLib);
}
/** presetCat is the category a NEW card lands in - from the "+" on a category row in Manage,
 *  or from the add-card at the end of a filtered list. A new card always arrives with a
 *  category, so this editor does not offer a picker for one; an existing card keeps its
 *  select, because that is the only way to move a card between categories.
 *  fromManage returns to Manage when the editor closes, the same contract as the intent editor. */
function openCardEditor(id, presetCat, fromManage){
  if(edAlreadyOpen("card", id||null)) return;
  const isNew=!id;
  let savedId=id;
  const existing=id?findCard(id):null;
  const base=id?baseCard(id):null;
  // Imported catalog entries may keep old u: ids but live in BASE_M - treat as built-in
  const isCustom=!base && (!!(existing&&existing._custom) || (id&&String(id).indexOf("u:")===0));
  /* EMPTY when nothing sent one, rather than the first category: a card silently filed under
     whatever happens to sort first is worse than a Save that asks. The picker below shows it. */
  const startCat=(presetCat && CATS[presetCat]) ? presetCat : "";
  const m=existing||{t:"",c:startCat,en:"",pl:"",note:"",k:"",alt:0,intents:[]};
  const linked=normalizeCardIntents(m);
  const nx=nextReplies(existing, base, base ? pack.overrides[id] : null);
  const backToManage=!!fromManage;
  function doneCardEditor(){
    if(backToManage) hooks.closeToLibrary();
    else closeModal();
  }
  openDialog({
    /* IN THE CONFIG, not set before the call: openDialog assigns the back handler as
       its first line, so setting one beforehand is overwritten by the absence of one
       here - which is how Escape came to close outright where Cancel went back. */
    back: backToManage?doneCardEditor:null,
    title: isNew?"New reply":"Edit reply",
    cls: "edp-card",
    lead: '<i class="edp-kind">'+edpIcon("reply")+'</i>',
    place: "card",
    entry: savedId,
    /* What another editor saved shows here: the category chips and the linked scenarios, the picks kept. */
    refresh: root=>cardEditorRefresh(nx, root),
    again: ()=>openCardEditor(savedId, presetCat, fromManage),
    /* The card as stored, its own fields only: a star, putting it away or moving it is not an edit. */
    subject: ()=>{
      if(!savedId) return "";
      const c=findCard(savedId);
      /* A deleted catalog card is still in the catalog's own list: pack.removed is what says it is gone. */
      if(!c || (pack.removed||[]).indexOf(savedId)>=0) return null;
      const o={};
      Object.keys(c).sort().forEach(k=>{ if(k.charAt(0)!=="_") o[k]=c[k]; });
      return JSON.stringify(o);
    },
    /* Read through savedId so a card saved for the first time names itself at once. */
    name: ()=>{ const c=savedId?findCard(savedId):null; return c?cardTitle(c):""; },
    resettable: ()=>!!(baseCard(savedId) && pack.overrides[savedId]),
    resetOn: "Discard your edits and restore the catalog wording.",
    resetOff: isCustom||isNew ? "This is yours, so the catalog has no version to restore." : "Nothing to discard - this matches the catalog.",
    // A new card has no neighbours yet.
    nav: isNew?"":edNavHtml(),
    /* Every section stands in the document at once (ed-panel.js), so what is typed anywhere is read by one Save. */
    body: edPanelHtml({label:esc(t("Sections")), sections:[
      {key:"content", label:"Content", icon:"reply",
        body:'<input type="checkbox" id="meCommits" hidden'+(cardCommits(m)?" checked":"")+'>'
          +langTabs()+CONTENT_LANGS.map((l,i)=>meLangPanel(m,l,i)).join("")},
      {key:"cat", label:"Category", icon:"category", saysId:"meCatSum",
        body:meHead(t("Category"), t("Where the reply stands among the others."))
          +'<div class="cat-pick pick-one" id="meCatPick">'+cardCatPickHtml(m.c)+'</div>'},
      {key:"scn", label:"Scenarios", icon:"scenario",
        body:meHead(t("Scenarios"), t("What the customer writes about. The reply is offered under each one ticked."),
            '<button type="button" class="btn edp-small" id="meNewScn" data-i18n-skip>'+edpIcon("plus")+esc(t("New scenario"))+'</button>')
          +(intentOrder.filter(i=>!intentIsAway(i)).length>12
            ? '<div class="mf"><input type="text" id="meFindScn" data-ed-skip autocomplete="off" aria-label="'+esc(t("Search scenarios"))
              +'" placeholder="'+esc(t("Search scenarios"))+'"></div>' : "")
          +'<div class="intent-pick" id="meIntents">'+intentPickHtml(linked, m.c)+'</div>'
          +'<p class="edp-none" id="meNoScn" hidden>'+esc(t("No scenario has that name."))+'</p>'
          /* The category picked, as a field the unsaved check and the putting back of typing read. It stands after the
             scenarios, since putting it back draws their list again and the ticks have to be back first. */
          +'<input type="hidden" id="meCat" data-edp-page="cat" value="'+esc(String(m.c||""))+'">'},
      {key:"next", label:"Next replies", icon:"next",
        body:meHead(t("Next replies"), t("Offered after this one, in this order. The first four have a key."))+nx.body()},
      {key:"keys", label:"Keywords", icon:"keys",
        body:meHead(t("Keywords"), t("Words an agent might search for that are not in the reply itself."))
          +'<div class="mf mf-shared"><textarea id="me_k" rows="5" aria-label="'+esc(t("Keywords"))+'" placeholder="extra words for search">'
          +esc(String(m.k||""))+'</textarea></div>'},
      {key:"layout", label:"Layout", icon:"layout", body:meLayoutHtml(m)}
    ]}),
    actions:
      /* Delete and Reset are both "undo my work", so they sit together at the left, away from Save. Reset only exists when
         there is something to reset, so .mf-left holds the pair and its absence moves no other button. */
      '<span class="mf-left">'+
        (isNew ? "" : '<button type="button" class="btn danger mf-del" id="meDelete" '+
          'title="Delete this reply">Delete</button>')+
        '<button type="button" class="btn mf-reset" id="meReset">Reset</button>'+
      '</span>'+
      '<span class="edp-status" role="status" data-i18n-skip></span>'+
      '<button type="button" class="btn" id="meCancel" title="Close without saving any change">Cancel</button>'+
      '<button type="button" class="btn primary" id="meSave" title="Save this reply on this computer">'+(isNew?"Create":"Save")+'</button>'
  });
  $("#meCancel").onclick=()=>dismissModal();
  const panel=modalCard.querySelector(".edp");
  let margin=null, text=null;
  const silenced={};
  /* The card as the fields now say it, for the customer's view: its category and the language it is kept to decide the words. */
  const cardNow=()=>Object.assign({}, m, {c:readCardCatPick()||startCat, lockLang:readMeLockLang()});
  if(panel){
    edPanelWire(panel, {says:meSays, words:{unsaved:t("Not saved yet"), saved:t("Saved"), missing:t("Something is missing")},
      shown:()=>markCutText(panel), drawn:()=>{ edMarkTabs(panel, l=>!!(($("#"+meFieldId("body",l))||{}).value||"").trim()); markCutText(panel); }});
    // The margin is wired again wherever the boxes it stands on are redrawn; what was answered stays answered.
    text=wireMeText(panel, {card:cardNow, changed:()=>edPanelDraw(panel),
      redrawn:()=>{ if(margin) margin.down(); margin=wireCardMargin(panel, base, silenced); }});
    panel.addEventListener("click",e=>{
      const b=e.target.closest(".edp-radio");
      if(!b) return;
      const shape=b.getAttribute("data-shape");
      if(shape) text.setShape(shape);
      else {
        b.parentNode.querySelectorAll(".edp-radio").forEach(x=>x.classList.toggle("on", x===b));
        text.see();
      }
      meLayoutMarks(panel);
      edPanelDraw(panel);
    });
    panel.addEventListener("change",()=>meLayoutMarks(panel));
  }
  if($("#meAlt")) $("#meAlt").onchange=()=>{ if(margin) margin.again(); };
  if($("#meFindScn")) $("#meFindScn").oninput=()=>meFindScenario(modalCard);
  if(panel){
    /* A scenario made from here is ticked here, whichever window this editor stands in by then. */
    const tickMade=made=>{
      const root=panel.closest(".modal-card");
      if(!root) return;
      refreshMeIntentList(readMeIntentIds(root).concat(made), false, root);
      edPanelDraw(panel);
    };
    panel.addEventListener("click",e=>{
      const pen=e.target.closest("[data-open-scn]");
      if(pen) hooks.openIntentEditor(intentIdxOfId(pen.getAttribute("data-open-scn")));
      else if(e.target.closest("#meNewScn")) hooks.openIntentEditor(null, false, tickMade);
    });
  }
  if($("#meDelete")) $("#meDelete").onclick=()=>{
    // removeCard() owns the Undo and the built-in / custom split, so this cannot drift from
    // what the same action does in Manage.
    // doneCardEditor() already returns to Manage when the editor was opened from it.
    if(removeCard(id)){ render(); drawPills(); doneCardEditor(); }
  };
  $("#meIntents").onclick=e=>{
    if(e.target&&e.target.matches&&e.target.matches("input[type=checkbox]")) syncMeIntentPick();
  };
  /* Creating SCENARIOS from inside this dialog stays out: one invented mid-edit is vocabulary, reached in a click from the main
     UI or Manage. A category wanted mid-edit is a statement about THIS card, and leaving to make one meant losing the edit. */
  const meCatBox=$("#meCatPick");
  if(meCatBox) meCatBox._drawn=cardCatPickHtml(readCardCatPick());
  if($("#meIntents")) $("#meIntents")._drawn=intentPickHtml(linked, m.c);
  if(meCatBox){
    // Moving the card re-scopes the scenario list, so rebuild it on a real change only
    const catField=$("#meCat");
    catField.oninput=()=>{
      const chip=Array.from(meCatBox.querySelectorAll(".cat-chip[data-k]")).find(c=>c.getAttribute("data-k")===catField.value);
      if(chip) chip.click();
    };
    meCatBox._onPick=k=>{
      catField.value=k;
      edPanelUnmiss(modalCard, meCatBox);
      refreshMeIntentList(readMeIntentIds());
      if(text) text.see();
      edPanelDraw(modalCard);
    };
    bindCatPick(meCatBox, true);
  }
  nx.wire();
  wireStampToggle(base);
  syncMeIntentPick();
  if($("#meReset")) $("#meReset").onclick=()=>{
    const from=originOf($("#meReset")), was=packSnapshot();
    delete pack.overrides[id];
    const back=packUndoFor(was);
    savePack([id]); rebuildCards(); doneCardEditor();
    offerUndo("Reply reset", ()=>{
      back(); savePack([id]); rebuildCards(); render(); drawPills();
      // A Library open behind lists the reply by the words just given back.
      if(document.getElementById("mgCatList") && (modalEl.hidden || modalEl.classList.contains("ed-rest"))) hooks.openManage();
    }, null, from);
  };
  $("#meSave").onclick=()=>{
    if(!edCanSave()) return;   // its entry is gone (dialog.js, edMarkGone)
    /* Every language's text straight off the table, so a new language adds no line here. */
    const text={};
    CARD_TEXT_FIELDS.forEach(f=>CONTENT_LANGS.forEach(l=>{
      const el=$("#"+meFieldId(f,l)), key=cardFieldKey(f,l);
      if(el&&key) text[key]=String(el.value||"").trim();
    }));
    // A field of several lines, stored as one.
    CARD_SHARED_FIELDS.forEach(f=>{
      const el=$("#me_"+f);
      if(el) text[f]=String(el.value||"").replace(/\s*\n\s*/g," ").trim();
    });
    const primary=CONTENT_LANGS[0];
    const name=text[cardFieldKey("t",primary)]||"", say=t;
    // No picker on a new card - the category is whichever one you added it from
    const c=readCardCatPick()||startCat;
    const intentIds=keepUndrawnLinks(isNew?null:findCard(id), readMeIntentIds());
    const alt=$("#meAlt").checked?1:0;
    const seq=(alt && $("#meSeq")&&$("#meSeq").checked)?1:0;
    const allIntents=$("#meAllIntents").checked?1:0;
    const intentTop=$("#meIntentTop").checked?1:0;
    const lockLang=readMeLockLang();
    const commits=$("#meCommits")&&$("#meCommits").checked?1:0;
    /* ONLY THE PRIMARY IS REQUIRED. A missing translation falls back to it when the card is
       read (see cardLang), so demanding both taxed every card for a language the desk may not
       write. In reading order, so the dialog lands on the topmost gap. */
    const need=[];
    const titleBox=$("#"+meFieldId("t",primary));
    if(!name) need.push({sec:"content", field:titleBox, after:titleBox && titleBox.closest && titleBox.closest(".field-wrap"), message:say("A reply needs a title."),
      land:()=>meFocusField("t",primary)});
    if(!text[cardFieldKey("body",primary)]){
      const box=meBodyBox(primary);
      need.push({sec:"content", field:box, after:box && box.parentNode, message:say("A reply needs a text."),
        land:()=>{ edLangTab(modalCard,primary); if(box) box.focus(); }});
    }
    if(!c||!CATS[c]) need.push({sec:"cat", field:$("#meCatPick"), message:say("Choose a category."),
      land:()=>{ const chip=modalCard.querySelector("#meCatPick .cat-chip"); if(chip) chip.focus(); }});
    if(need.length){ edPanelMiss(modalCard, need); return; }
    /* A marker in a reply of one text is a catalog file no desk opens, so it is not saved; one left by a label once the alternatives
       are unticked is the same. */
    const marked=CONTENT_LANGS.map(l=>({l:l, line:v2PlainMarker(alt,text[cardFieldKey("body",l)])})).find(x=>x.line); /* plant:plain-no-marker */
    if(marked){
      edPanelShow(modalCard,"content");
      meFocusField("body",marked.l);
      if(!margin || !margin.mark(marked.l)) toastRefusal(marginMarkWords(marked.line));   // a window with no room for the bubble still says it
      return;
    }
    // Linking is enough: categoriesForIntent() unions this card's category onto each intent.
    const intentsStored=storeIntentIds(intentIds);
    if(isNew || isCustom){
      /* A custom entry is REPLACED wholesale, so every flag has to be written here. allIntents
         and intentTop were missing, which silently stripped them from any custom card that had
         them the first time it was edited. Built-ins never had the bug: their override is
         partial and Object.assign keeps whatever the base declares. */
      const entry=Object.assign({id:isNew?(savedId=uid("u:")):(id),c},text,
        {alt,seq,allIntents,intentTop,lockLang,commits,intents:intentsStored});
      carryUnwritten(entry, isNew ? null : pack.custom.find(x=>x&&x.id===id));
      const own=nx.fields().next;
      if(own&&own.length) entry.next=own; else delete entry.next;
      cardStorageKeys().forEach(f=>{
        if(!entry[f] && cardRequiredKeys().indexOf(f)<0) delete entry[f];
      });
      CARD_BOOL_FLAGS.forEach(f=>{ if(!entry[f]) delete entry[f]; });
      if(!entry.lockLang) delete entry.lockLang;
      if(!entry.intents||!entry.intents.length) delete entry.intents;
      stampChanged(entry, isNew ? null : pack.custom.find(x=>x&&x.id===id));
      if(isNew) pack.custom.push(entry);
      else {
        const ix=pack.custom.findIndex(x=>x.id===id);
        if(ix>-1) pack.custom[ix]=entry; else pack.custom.push(entry);
      }
    } else {
      const full=Object.assign({c},text,{intents:intentsStored,
        alt:alt?1:0, seq:seq?1:0, allIntents, intentTop, lockLang, commits}, nx.fields());
      // Nothing differs from the catalog any more - drop the override so the badge clears too
      putOverride(id, overrideAgainstBase(baseCard(id), full));
    }
    /* Saving no longer closes - that is the X's job alone. A NEW card is re-opened on
       itself, or a second Save would add a second copy of it. edMarkClean is NOT deferred:
       it is cheap, and leaving it a frame behind opens a window where walking to the next
       card asks about changes that are already saved. */
    if(!isNew){ edMarkClean(); edPanelSaved(modalCard); }
    const reopen=isNew ? edReopenHere() : null;   // bound to this window now, since another may come forward before paint
    afterPaint(()=>{
      const stored=savePack([savedId]); rebuildCards();
      // Said once the disk has it; a refusal raises the lasting notice instead.
      eWhenStored(stored, ok=>{ if(ok) toast(isNew?"Reply added":"Reply saved"); });
      if(reopen) reopen(()=>{ openCardEditor(savedId,null,fromManage); edPanelSaved(modalCard); });
      else refreshDialogChrome();   // the title may have changed, and Reset may have woken
    });
  };
  /* WHICHEVER LIST YOU CAME FROM. The main screen can show every card at once, so there the
     arrows walk what is on screen - filtered, searched, sorted. The LIBRARY has no All: it
     only ever shows one category at a time, so there they walk that category and stop at
     its edge. Reading the main list from the Library also disabled both arrows outright
     whenever a filter excluded the card being edited. */
  edWireNav((fromManage ? hooks.mgCardsIn(m.c) : shown).map(x=>x&&x.id).filter(Boolean), id,
            nid=>openCardEditor(nid,null,fromManage));
  // Guarded: the dialog can be gone by the time this fires, and an unguarded .focus() on the
  // missing field throws an uncaught TypeError. Same for the intent editor below.
  if(panel) edPanelDraw(panel);
  const focusTitle=()=>{
    const el=$("#"+meFieldId("t",CONTENT_LANGS[0]));
    if(el){ el.focus(); try{ el.select(); }catch(_){} }
  };
  focusTitle();
  setTimeout(focusTitle,30);
}

function ensureCustomCat(name){
  applyCatsToGlobal();
  // reuse existing label match
  const hit=Object.keys(CATS).find(k=>CATS[k].toLowerCase()===name.toLowerCase());
  if(hit) return hit;
  let key=slugCat(name);
  if(CATS[key]||BASE_CATS[key]||(pack.customCats&&pack.customCats[key])) key=uid("uc_");
  pack.customCats[key]=name;
  pack.catLabels[key]=name;
  savePack();
  applyCatsToGlobal();
  if(catOrder.indexOf(key)<0) catOrder.push(key);
  lySet("CatOrder",JSON.stringify(catOrder));
  return key;
}

/** Toggle: hidden entries stay on the list, so the same button undoes it.
 *  Hiding also drops the favourite - the two states are mutually exclusive, since a favourite
 *  is something you want surfaced and hidden is the opposite. The star does not come back on
 *  un-hiding: it was removed deliberately, and silently restoring it would be a surprise.
 *  Any text override is left alone - hiding is about visibility, not about discarding work. */
function hideCard(id){
  if(!id) return;
  if(!Array.isArray(pack.hidden)) pack.hidden=[];
  const at=pack.hidden.indexOf(id);
  const nowHidden=at<0;
  if(at>-1){ pack.hidden.splice(at,1); toast("Shown again"); }
  else {
    pack.hidden.push(id);
    let lostStar=false;
    if(Array.isArray(pack.favourites)){
      const f=pack.favourites.indexOf(id);
      if(f>-1){ pack.favourites.splice(f,1); lostStar=true; }
    }
    toast(lostStar ? "Put away - greyed at the foot of its category, unfavourited"
                   : "Put away - greyed at the foot of its category");
  }
  savePack([id]);   // a hide rewrites this card alone
  /* Flip the flag in place: rebuildCards() re-derives everything for a change that
     alters none of it, and its cost lands inside the FLIP's own window - the first third
     of the journey was over before anything painted, which is what made hiding less
     smooth than starring. Symmetric with toggleFavourite() on purpose: same row, same
     move, same animation. Read from `cards`, never findCard(): that falls back to
     BASE_M, and a display flag on a catalog entry outlives the pack that owns it. */
  const m=(cards||[]).find(x=>x&&x.id===id);
  if(m){ if(nowHidden) m._hidden=1; else delete m._hidden; }
  /* The pills and the vocabulary both read what is put away: All loses the card from its
     count, its own category keeps it, and it lends no words to search. */
  recountMacros();
  syncFavouritesMeta();   // hiding strips the star
  drawPills();
  render();
}

export {
  openCardEditor,
  syncAddFab,
  ensureCustomCat,
  hideCard
};
