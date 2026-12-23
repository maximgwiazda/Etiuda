import { isAlwaysCat, setCatAlways } from "./cat-roles.js";
import { intentStoreKeys, intentFieldKey, intentCount, CATS, CONTENT_LANGS, INTENT_TEXT_FIELDS, INTENT_BLANK_CLEARS, SW_STORE } from "./content-model.js";
import { closeModal, dismissModal, edAlreadyOpen, edCanSave, edFocusUnless, edKept, edMarkClean, edNavHtml, edReopen, edSaving, edWireNav, openDialog, refreshDialogChrome } from "./dialog.js";
import { catIconInner, E_HUE_CYCLE, E_HUE_NAMES, CAT_ICON_KEYS } from "./icons.js";
import { intentNavName, commentTokensInUse } from "./intent-text.js";
import { langTabs, langPane, langFieldId, langEndonym, markMissing } from "./lang-tabs.js";
import { displayIntentRows, drawIntentRail } from "./rail-list.js";
import { drawPills } from "./tabs.js";
import { offerUndo, t, tc, toast, toastRefusal, counted } from "./ui-lang.js";
import { edpIcon, edPanelHtml, edPanelWire, edPanelDraw, edPanelSaved, edPanelMiss } from "./ed-panel.js";
import { edLangName, edLangTab, edOpenLang, edMarkTabs } from "./ed-words.js";
import { cardTitle } from "./card-model.js";
import { normalizeCardIntents } from "./card-intent.js";
import { markCutText } from "./cut-text.js";
import { BASE_CATS, pack, savePack, packSnapshot, packUndoFor } from "./pack.js";
import { removeIntent } from "./favourites.js";
import { catIconAuto, catIconFor, catIconKey, catIconSvg, catSlot, catSlotAuto, categoryIsOverridden, hueIsOffered, resetCategory } from "./cat-identity.js";
import { BASE_STORE, intentIdAt, intentIdxOfId, intentIsCustom, intentIsOverridden } from "./intent-id.js";
import { applyCatsToGlobal, removeCategory, catPackKey, catCatalogLabel } from "./cat-set.js";
import { esc } from "./esc.js";
import { eWhenStored } from "./storage.js";
import { $, modalCard, originOf } from "./dom.js";
import { rebuildCards, refreshAfterIntents } from "./rebuild.js";
import { render } from "./render.js";
import { uid } from "./ids.js";
import { ensureCustomCat } from "./card-editor.js";
import { catOrder, cards, cardCounts, lang } from "./app-state.js";
import { hooks } from "./hooks.js";

/* The designer's names for the icons, their tooltips in the editor; Note and Seat name other things elsewhere, so they
   take the icon's context. A key without a name shows itself. */
const CAT_ICON_NAME={
  notehead:()=>tc("icon","Note"), beam:()=>t("Two notes"), sharp:()=>t("Sharp"), flat:()=>t("Flat"),
  natural:()=>t("Natural"), fermata:()=>t("Fermata"), staff:()=>t("Staff"), fork:()=>t("Tuning fork"),
  bubble:()=>t("Speech bubble"), shield:()=>t("Shield"), pause:()=>t("Pause"), clock:()=>t("Clock"),
  check:()=>t("Tick"), idcard:()=>t("Identity card"), link:()=>t("Link"), split:()=>t("Split"), plane:()=>t("Plane"),
  undo:()=>t("Back arrow"), card:()=>t("Payment card"), external:()=>t("Arrow out"), bolt:()=>t("Lightning"),
  doc:()=>t("Document"), bag:()=>t("Bag"), seat:()=>tc("icon","Seat"), person:()=>t("Person"), child:()=>t("Child"),
  calendar:()=>t("Calendar"), pass:()=>t("Ticket"), access:()=>t("Wheelchair"), circles:()=>t("Two circles"),
  gift:()=>t("Gift"), lock:()=>t("Lock"), key:()=>t("Key"), car:()=>t("Car"), heart:()=>t("Heart"),
  note:()=>t("Sticky note"), star:()=>t("Star"), cat:()=>t("Cat"), paw:()=>t("Paw"), fish:()=>t("Fish"),
  parcel:()=>t("Parcel"), truck:()=>t("Truck"), broken:()=>t("Broken"), receipt:()=>t("Receipt"),
  brush:()=>t("Brush"), cup:()=>t("Cup")
};
const catIconName=k=>(CAT_ICON_NAME[k] ? CAT_ICON_NAME[k]() : k);
/* The designer's colour names, keyed by the English names icons.js keeps in slot order. */
const HUE_SAID={Blue:()=>t("Blue"), Orange:()=>t("Orange"), Green:()=>t("Green"), Red:()=>t("Red"), Violet:()=>t("Violet"),
  Pink:()=>t("Pink"), Magenta:()=>t("Magenta"), Cyan:()=>t("Cyan")};
const hueName=i=>{ const n=E_HUE_NAMES[i]; return n && HUE_SAID[n] ? HUE_SAID[n]() : (n || "Colour "+(i+1)); };
/* Delete is grey while a reply the person can see stands in the category, why after Reset, so no button moves; the lock on an entry that is gone (dialog.js) stays. */
function ceHeldSay(root, k){
  const del=root.querySelector(".mf-del"), why=root.querySelector(".ce-held"), save=root.querySelector(".modal-actions .btn.primary");
  if(!del || !why) return;
  const n=cardCounts[k]||0;
  del.disabled=n>0 || !!(save && save.disabled);
  why.hidden=!n;
  why.textContent=n ? t("Move or delete its replies first: {N}.").replace("{N}",String(n)) : "";
}
/* ---- Category editor: name, icon and colour on one screen, via the pencil on a
   category row. Everything it writes lives in `pack` - so a catalog update can never
   overwrite a choice made here, and "Reset look" deletes the overrides to hand the
   category back to the automatic guess rather than pinning a copy. The live pill at the
   top is the point: icon and colour are judged together or not at all. */
/* `k` null makes a new category; `onMade` is told its key, so the reply that asked for it can be filed there. */
function openCategoryEditor(k,fromPill,onMade){
  const isNew=k==null||k==="";
  if(k==="__orphan") return;
  if(!isNew && edAlreadyOpen("category", k)) return;
  applyCatsToGlobal();
  /* Opened from the category bar rather than from the Library, the way back is OUT, not into a
     screen the user never asked for. Cancel, Save and Delete all use it. */
  const leave=()=>{ if(fromPill) closeModal(); else hooks.closeToLibrary(); };
  /* A category the user made has no catalog version behind it, so there is nothing to reset TO. */
  const isCustomCat=!isNew && !!(pack.customCats && pack.customCats[k]) && !BASE_CATS[k];
  /* Each language's name as WRITTEN, never CATS[k] - that is whichever one the current interface
     language resolved to, and filling an editor from it is how a rename eats the other name. */
  const primary=CONTENT_LANGS[0]||"en";
  let orig=isNew ? "" : (pack.catLabels && pack.catLabels[k]) || BASE_CATS[k] || (pack.customCats&&pack.customCats[k]) || k;
  const origFor=l=>isNew ? "" : l===primary ? orig
    : ((pack[catPackKey(l,primary)] && pack[catPackKey(l,primary)][k]) || catCatalogLabel(l,k));
  /* AUTOMATIC IS NO PICK OF THIS DESK'S OWN: "" for the icon and null for the colour, so the category shows what the
     catalog declares or the guess, and Save takes the pick away rather than pinning what it resolves to. */
  const ownIc=isNew ? null : (pack.catIcons||{})[k], ownCol=isNew ? null : (pack.catColors||{})[k];
  let iconKey=(ownIc && ownIc===catIconKey(k)) ? ownIc : "", slot=hueIsOffered(ownCol) ? ownCol|0 : null, always=!isNew && isAlwaysCat(k);
  /* A new category has no key yet for the guess to read, so its preview guesses from the name as written. */
  const shownIcon=name=>iconKey || (isNew ? catIconFor(name)||"bubble" : catIconAuto(k));
  const shownSlot=()=>slot!=null ? slot : isNew ? E_HUE_CYCLE[0] : catSlotAuto(k);
  /* A key retired from the roster (pencil today) still shows HERE while this category wears
     it - the grid must reflect the state on screen, or the current icon would be invisibly
     stuck with no way to see what is selected. Choosing anything else retires it for real. */
  const iconGridKeys=()=>(iconKey && CAT_ICON_KEYS.indexOf(iconKey)<0)
    ? CAT_ICON_KEYS.concat(iconKey) : CAT_ICON_KEYS;
  const iconGrid=()=>'<button type="button" class="ic-opt ic-auto'+(iconKey?"":" on")+'" data-ic="" aria-pressed="'+(iconKey?"false":"true")+'">'
    +esc(t("Automatic"))+'</button>'+iconGridKeys().map(key=>
    '<button type="button" class="ic-opt'+(key===iconKey?" on":"")+'" data-ic="'+esc(key)+'" '+
    'title="'+esc(catIconName(key))+'" aria-label="'+esc(catIconName(key))+'" aria-pressed="'+(key===iconKey?"true":"false")+'">'+
    '<svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">'+catIconInner(key)+'</svg></button>').join("");
  /* Offered in CYCLE order, not 0..7: the swatches then read as the sequence the app itself
     deals from, and the two newcomers sit where they belong rather than tacked on the end. */
  const colGrid=()=>'<button type="button" class="col-opt col-auto'+(slot==null?" on":"")+'" data-col="" aria-pressed="'+(slot==null?"true":"false")+'">'
    +esc(t("Automatic"))+'</button>'+E_HUE_CYCLE.map(i=>
    '<button type="button" class="col-opt'+(i===slot?" on":"")+'" data-col="'+i+'" '+
    'style="--sw:var(--e-c'+i+')" title="'+esc(hueName(i))+'" '+
    'aria-label="'+esc(hueName(i))+'" '+
    'aria-pressed="'+(i===slot?"true":"false")+'"><i></i></button>').join("");
  const head=(title, says)=>'<div class="edp-head"><div><h3>'+esc(title)+'</h3>'+(says?'<p>'+esc(says)+'</p>':"")+'</div></div>';
  /* ONE BOX PER CONTENT LANGUAGE: a category can be named differently per language and the format carries each. Every
     secondary box is optional - empty means "no separate name", falling back to the primary one. */
  const namesHtml=head(t("Name"), CONTENT_LANGS.length>1 ? t("Left empty, a language shows the first one's name.") : "")
    +CONTENT_LANGS.map((l,i)=>'<div class="mf"><label data-i18n-skip>'+esc(CONTENT_LANGS.length>1 ? edLangName(l).replace(/^./,c=>c.toUpperCase()) : t("Name"))+'</label>'
        +'<input id="'+langFieldId("ce","name",l)+'" data-l="'+l+'" value="'+esc(origFor(l))+'"'
        +' autocomplete="off" spellcheck="false" placeholder="'+esc(i?orig:"")+'"'
        +' aria-label="'+esc(t("Category name"))+' ('+esc(langEndonym(l))+')"></div>').join("")
    +'<label class="ce-sup" title="'+esc(t("Make this a supporting category, relevant regardless of the scenario"))+'"><input type="checkbox" id="ceAlways"'+(always?" checked":"")+'>'
    +'<span><b>'+esc(t("Supporting category"))+'</b><small>'+esc(t("Its replies suit every scenario: a greeting, a goodbye."))+'</small></span></label>';
  const lookHtml=head(t("Appearance"))
    +'<div class="ce-preview" id="cePrev"></div>'
    +'<div class="mf"><label>Icon</label><div class="ic-pick" id="ceIcons">'+iconGrid()+'</div>'
      +'<input type="hidden" id="ceIcon" value="'+esc(iconKey)+'"></div>'
    +'<div class="mf"><label>Colour</label><div class="col-pick" id="ceCols">'+colGrid()+'</div>'
      +'<input type="hidden" id="ceColour" value="'+(slot==null ? "" : slot)+'"></div>';
  openDialog({
    back: fromPill?null:()=>hooks.closeToLibrary(),
    title: isNew?"New category":"Edit category",
    cls: "edp-card",
    lead: '<i class="edp-kind">'+edpIcon("category")+'</i>',
    place: CATEGORY_KIND.place,
    lines: CATEGORY_KIND.lines,
    restore: CATEGORY_KIND.back,
    entry: isNew?null:k,
    again: ()=>openCategoryEditor(k, fromPill, onMade),
    /* A reply moved, deleted or added elsewhere frees or holds Delete. */
    refresh: isNew?null:root=>ceHeldSay(root||modalCard, k),
    subject: ()=>isNew ? "" : CATS[k]==null ? null : JSON.stringify([CATS[k], catIconKey(k), catSlot(k), isAlwaysCat(k),
      CONTENT_LANGS.map(l=>(pack[catPackKey(l,primary)]||{})[k]||"")]),
    name: ()=>isNew ? "" : CATS[k]||"",
    resettable: ()=>!isNew && !isCustomCat && categoryIsOverridden(k),
    resetOn: "Discard your changes and restore the catalog's category.",
    resetOff: isCustomCat||isNew ? "This is yours, so the catalog has no version to restore." : "Nothing to discard - this matches the catalog.",
    nav: isNew?"":edNavHtml(),
    body: edPanelHtml({label:esc(t("Sections")), sections:[
      {key:"name", label:"Name", icon:"name", body:namesHtml},
      {key:"look", label:"Appearance", icon:"look", body:lookHtml}
    ]}),
    /* DELETE LIVES HERE, not on the pill. */
    actions:
      (isNew ? "" : '<span class="mf-left ce-foot">'
        +'<button type="button" class="btn danger mf-del" id="ceDelete" aria-describedby="ceHeld" title="'+esc(t("Delete this category"))+'">Delete</button>'
        +'<button type="button" class="btn mf-reset" id="ceReset">Reset</button>'
        +'<span class="ce-held" id="ceHeld" data-i18n-skip hidden></span></span>')
      +'<span class="edp-status" role="status" data-i18n-skip></span>'
      +'<button type="button" class="btn" id="ceCancel">Cancel</button>'
      +'<button type="button" class="btn primary" id="ceSave">'+(isNew?"Create":"Save")+'</button>'
  });
  /* This editor's own controls, found in its own card as it is built: a lookup across the page finds the first editor
     standing, which may be another category editor beside this one or minimised. */
  const own=sel=>modalCard.querySelector(sel);
  const nameEls={};
  CONTENT_LANGS.forEach(l=>{ nameEls[l]=own("#"+langFieldId("ce","name",l)); });
  const nameVal=l=>(nameEls[l] && typeof nameEls[l].value==="string") ? nameEls[l].value.trim() : "";
  const prevEl=own("#cePrev");
  function drawPrev(){
    /* The first language's name, which every other falls back to. */
    const nm=nameVal(primary) || orig || t("Category");
    const ic='<svg class="cat-ic" viewBox="0 0 20 20" aria-hidden="true" focusable="false">'+catIconInner(shownIcon(nm))+'</svg>';
    prevEl.innerHTML=
      '<span class="pill" data-ec="'+shownSlot()+'">'+ic+'<span class="pill-lab">'+esc(nm)+'</span></span>'+
      '<span class="ccat" data-ec="'+shownSlot()+'">'+ic+esc(nm)+'</span>';
  }
  function markOn(sel,attr,val){
    modalCard.querySelectorAll(sel).forEach(b=>{
      const on=b.getAttribute(attr)===String(val);
      b.classList.toggle("on",on);
      b.setAttribute("aria-pressed",on?"true":"false");
    });
  }
  CONTENT_LANGS.forEach(l=>{ if(nameEls[l]) nameEls[l].oninput=drawPrev; });
  /* Each pick is held in a hidden field, so the unsaved check and the putting back of typing read it as they read a name. */
  const icField=own("#ceIcon"), colField=own("#ceColour");
  icField.oninput=()=>{ iconKey=icField.value; markOn("[data-ic]","data-ic",iconKey); drawPrev(); };
  colField.oninput=()=>{
    slot=colField.value==="" ? null : +colField.value; markOn("[data-col]","data-col",colField.value); drawPrev();
  };
  // The input event tells the panel too.
  const hold=(field,v)=>{ field.value=v; field.oninput(); edPanelDraw(modalCard); };
  own("#ceIcons").onclick=e=>{
    const b=e.target.closest("[data-ic]"); if(b) hold(icField, b.getAttribute("data-ic"));
  };
  own("#ceCols").onclick=e=>{
    const b=e.target.closest("[data-col]"); if(b) hold(colField, b.getAttribute("data-col"));
  };
  /* Staged like the icon and the colour and written by Save; the Library's asterisk applies on
     the spot because it has no Save. */
  const supBox=own("#ceAlways");
  supBox.onchange=()=>{ always=supBox.checked; };
  const panel=own(".edp");
  const says=()=>{
    const first=CONTENT_LANGS.map(nameVal).find(Boolean);
    return {name:{text:first || t("not named yet")}, look:{text:iconKey ? t("own icon") : t("automatic")}};
  };
  if(panel){
    edPanelWire(panel, {says:says, words:{unsaved:t("Not saved yet"), saved:t("Saved"), missing:t("Something is missing")},
      shown:()=>markCutText(panel), drawn:()=>markCutText(panel)});
  }
  own("#ceCancel").onclick=()=>dismissModal();
  if(!isNew) ceHeldSay(modalCard, k);
  const del=own("#ceDelete");
  if(del) del.onclick=()=>{
    /* removeCategory keeps its own guard and its own Undo - this button is the affordance, not
       the safety. Leaving rather than reopening afterwards: the screen you were editing no longer
       exists. */
    const kept=edKept();
    if(removeCategory(k, null, kept)) leave();
  };
  if(own("#ceReset")) own("#ceReset").onclick=()=>{
    const from=originOf(own("#ceReset"));
    const was=packSnapshot(), kept=edKept();
    resetCategory(k);
    drawPills(); render();
    drawIntentRail();
    const back=packUndoFor(was);
    offerUndo("Category reset", ()=>{
      back(); applyCatsToGlobal();
      drawPills(); render(); drawIntentRail();
      if(document.getElementById("ceReset")) openCategoryEditor(k, fromPill);
      if(kept) kept();
    }, null, from);
    openCategoryEditor(k, fromPill);   // redraws the fields, and the button goes with them
  };
  own("#ceSave").onclick=()=>{
    if(!edCanSave()) return;   // its entry is gone (dialog.js, edMarkGone)
    const nm=nameVal(primary);
    if(!nm){
      const el=nameEls[primary];
      edPanelMiss(modalCard, [{sec:"name", field:el, after:el && el.closest && el.closest(".field-wrap"), message:t("Required"),
        land:()=>{ if(el){ el.focus(); markMissing(el); } }}]);
      return;
    }
    let key=k;
    if(isNew){
      if(Object.keys(CATS).some(x=>CATS[x].toLowerCase()===nm.toLowerCase())){
        const el=nameEls[primary];
        edPanelMiss(modalCard, [{sec:"name", field:el, after:el && el.closest && el.closest(".field-wrap"), message:t("A category with this name already exists."),
          land:()=>{ if(el){ el.focus(); markMissing(el); } }}]);
        return;
      }
      key=ensureCustomCat(nm);
    } else if(nm!==orig){
      pack.catLabels[k]=nm;
      if(pack.customCats && pack.customCats[k]) pack.customCats[k]=nm;
      orig=nm;   // a later Save in this window compares with what is kept now, so a rename back is saved too
    }
    /* Emptying a secondary box REMOVES its name rather than storing "", which is what makes the
       field reversible: there is no other control for "actually, no separate name". Stored only
       when it differs from what the catalog already says, so a pack does not accumulate copies
       of the catalog's own words. */
    CONTENT_LANGS.slice(1).forEach(l=>{
      const bag=catPackKey(l,primary), base=catCatalogLabel(l,key), v=nameVal(l);
      if(!v || v===base){ if(pack[bag]) delete pack[bag][key]; }
      else { if(!pack[bag] || typeof pack[bag]!=="object") pack[bag]={}; pack[bag][key]=v; }
    });
    if(!pack.catIcons || typeof pack.catIcons!=="object") pack.catIcons={};
    if(!pack.catColors || typeof pack.catColors!=="object") pack.catColors={};
    if(iconKey) pack.catIcons[key]=iconKey; else delete pack.catIcons[key];
    if(slot!=null) pack.catColors[key]=slot; else delete pack.catColors[key];
    const roleMoved=always!==isAlwaysCat(key);
    if(roleMoved) setCatAlways(key,always);
    const done=isNew ? null : edSaving();
    const stored=savePack(); applyCatsToGlobal();
    if(roleMoved||isNew) rebuildCards();          // the flag decides a card's band, and the strip gains a new pill
    drawPills(); render();
    drawIntentRail();
    if(isNew){
      edMarkClean();
      edReopen(()=>{ openCategoryEditor(key, fromPill); });
      const made=modalCard.querySelector(".edp");
      eWhenStored(stored, ok=>{ if(ok){ toast("Category added"); edPanelSaved(made); } });
      if(onMade) onMade(key);
      return;
    }
    refreshDialogChrome();            // the name may have changed, and Reset may have woken
    // Save keeps the screen; leave() belongs to the X.
    eWhenStored(stored, ok=>{
      if(!ok) return;
      toast("Category updated");
      const at=done();
      if(at) edPanelSaved(at);
    });
  };
  edWireNav((typeof catOrder!=="undefined"?catOrder:[]).filter(x=>CATS[x]), k,
            kk=>openCategoryEditor(kk,fromPill));
  drawPrev();
  if(panel) edPanelDraw(panel);
  // The conversation's language where the category is named in it, else the first.
  const firstEl=nameEls[!isNew && origFor(lang) ? lang : primary];
  if(firstEl && firstEl.focus){
    firstEl.focus();
    try{ firstEl.select(); }catch(_){}
  }
}
/* A reply in a list of rows: its category's disc and its title; a press opens its editor. */
function edReplyRow(m){
  const hue=catSlot(m.c);
  return '<button type="button" class="edp-row" data-reply="'+esc(m.id)+'">'
    +'<i class="me-disc" style="--c:var(--e-c'+(hue<0?0:hue)+')">'+catIconSvg(m.c,"cat-ic")+'</i>'
    +'<span class="edp-cut">'+esc(cardTitle(m))+'</span></button>';
}
/* The example belongs in the PLACEHOLDER, not the label: it differs per language, and a shared
   label cannot say two things. The label names the case; the bracketed words show where each
   form stands, which is the English reader's only cue. */
const IE_HINT={
  clause:{en:"e.g. (help with) booking a seat", pl:"np. (pomoc z) rezerwacją miejsca"},
  topic: {en:"e.g. seat booking",               pl:"np. rezerwacja miejsca"},
  cmt:   {en:"e.g. seat booked",          pl:"np. zarezerwowano miejsce"}
};
function iePane(l,i,v,showComments){
  const id=f=>langFieldId("ie",f,l);
  const ph=f=>esc((IE_HINT[f]||{})[l]||"");
  const val=f=>esc(v[intentFieldKey(f,l)]||"");
  const field=(f,label,hint)=>'<div class="mf"><label>'+esc(t(label))+'</label>'
    +'<input id="'+id(f)+'" value="'+val(f)+'" autocomplete="off" placeholder="'+ph(f)+'">'
    +'<small class="edp-hint">'+esc(t(hint))+'</small></div>';
  /* NAME FIRST. It is what every surface calls the intent - the panel, the dropdown and this
     dialog's own heading - so it is what you came to write. The clause is the sentence a card
     substitutes, which is a second thing about an intent rather than the first. */
  return langPane(l,i,
    field("topic","Name","Names the scenario in the list. It fills {SCENARIO_NOMINATIVE}.")
    +field("clause","In a sentence","Reads after \"help with\". It fills {SCENARIO_INSTRUMENTAL}.")
    +(showComments ? field("cmt","In the internal comment","What was done, for an internal comment. It fills {ACTION}.") : ""));
}
/* The replies linked to a scenario, each opening its editor. A reply is linked in its own editor, so this list only reads. */
function ieLinked(id){
  return id==null ? [] : (cards||[]).filter(m=>m && normalizeCardIntents(m).indexOf(id)>=0);
}
function ieUsedHtml(id){
  const list=ieLinked(id);
  return '<div class="edp-head"><div><h3>'+esc(t("Linked replies"))+'</h3>'
    +(list.length ? '<p>'+esc(t("Offered when this scenario is chosen. A press opens the reply's editor."))+'</p>' : "")+'</div></div>'
    +(list.length
      ? '<div class="edp-rows">'+list.map(edReplyRow).join("")+'</div>'
      : '<p class="edp-none">'+esc(t("No reply is linked yet. A reply is linked in its own editor, under Scenarios."))+'</p>');
}
/** @param fromManage when true, cancel/save/reset/delete returns to Library
 *  @param onMade told the id of a scenario made here, so what asked for it can take it up */
function openIntentEditor(idx, fromManage, onMade){
  const isNew=idx==null||idx===undefined||idx==="";
  let newId=null;
  const i=isNew?-1:+idx;
  const isCustom=!isNew&&intentIsCustom(i);
  const id=isNew?null:intentIdAt(i);
  if(edAlreadyOpen("intent", id)) return;
  const backToManage=!!fromManage;
  function doneIntentEditor(){
    if(backToManage) hooks.closeToLibrary();
    else closeModal();
  }
  /* `cat` is still read and written so a catalog round-trips unchanged, but nothing in the
     interface sets it any more and nothing reads it to decide a colour. */
  const val={};
  intentStoreKeys().forEach(k=>{ val[k]=""; });
  if(!isNew){
    /* Number.isInteger first: every comparison against NaN is false, so a non-numeric
       argument walked through a bare range check and opened an editor full of undefined. */
    if(!Number.isInteger(i)||i<0||i>=intentCount()){ toastRefusal(t("Scenario not found")); return; }
    intentStoreKeys().forEach(k=>{ val[k]=SW_STORE[k][i]||""; });
  }
  /* Show the comment fields only when something can consume them - or when this intent already
     carries a value, so nobody's data is ever hidden from them. */
  /* Only the comment action is gated. The nominative is the subject of the chat as a noun phrase,
     useful anywhere the instrumental is, so it shows unconditionally. */
  /* An EMPTY catalog demonstrates nothing, so it cannot be read as evidence that comments are
     unused - offer the field. Hiding it there made the feature unreachable: a comment action
     needs a card that uses the token, and the token is what the field is for. */
  const showComments=commentTokensInUse()||!!val.cmt||!(cards||[]).length;
  openDialog({
    back: fromManage?()=>doneIntentEditor():null,
    title: isNew?"New scenario":"Edit scenario",
    cls: "edp-card",
    lead: '<i class="edp-kind">'+edpIcon("scenario")+'</i>',
    place: SCENARIO_KIND.place,
    lines: SCENARIO_KIND.lines,
    restore: SCENARIO_KIND.back,
    entry: id,
    again: ()=>openIntentEditor(isNew ? null : intentIdxOfId(id), fromManage, onMade),
    /* A reply linked or renamed elsewhere shows in the list. */
    refresh: root=>{
      const at=root||modalCard, box=at && at.querySelector ? at.querySelector('[data-page="used"] > .edp-in') : null;
      if(box) box.innerHTML=ieUsedHtml(id);
      edPanelDraw(at);
    },
    subject: ()=>{
      if(isNew) return "";
      const at=intentIdxOfId(id);
      /* A supplied scenario deleted keeps its slot: pack.intentRemoved is what says it is gone. */
      return at<0 || (pack.intentRemoved||[]).indexOf(id)>=0 ? null : JSON.stringify(intentStoreKeys().map(f=>SW_STORE[f][at]||""));
    },
    name: ()=>{ const at=isNew ? -1 : intentIdxOfId(id); return at>-1 ? intentNavName(at) : ""; },
    resettable: ()=>!isNew && !isCustom && i>-1 && intentIsOverridden(i),
    resetOn: "Discard your edits and restore the catalog wording.",
    resetOff: isCustom||isNew ? "This is yours, so the catalog has no version to restore." : "Nothing to discard - this matches the catalog.",
    nav: isNew?"":edNavHtml(),
    /* No category picker. An intent's categories are not something to choose - they are what
       the cards linked to this intent happen to be filed under, computed wherever they are
       needed. The picker set a second, parallel value that could disagree with the cards, and
       the disagreement was invisible until a pill rang green over a column of grey cards. */
    body: edPanelHtml({label:esc(t("Sections")), sections:[
      {key:"names", label:"Names", icon:"name", body:langTabs()+CONTENT_LANGS.map((l,i)=>iePane(l,i,val,showComments)).join("")},
      {key:"used", label:"Linked replies", icon:"reply", body:ieUsedHtml(id)}
    ]}),
    actions:
      /* Same shape as the card editor: the two "undo my work" buttons together at the left, away
         from Save. Delete is offered for BUILT-IN intents as well, which it was not - Manage
         could already delete one, so the editor refusing was the surface disagreeing with
         itself rather than a rule being enforced. */
      '<span class="mf-left">'+
        (isNew ? "" : '<button type="button" class="btn danger mf-del" id="ieDelete" '+
          'title="Delete this scenario">Delete</button>')+
        '<button type="button" class="btn mf-reset" id="ieReset">Reset</button>'+
      '</span>'+
      '<span class="edp-status" role="status" data-i18n-skip></span>'+
      '<button type="button" class="btn" id="ieCancel" title="Close without saving any change">Cancel</button>'+
      '<button type="button" class="btn primary" id="ieSave" title="Save this scenario on this computer">'+(isNew?"Create":"Save")+'</button>'
  });
  $("#ieCancel").onclick=()=>dismissModal();
  const panel=modalCard.querySelector(".edp");
  // In its own panel, which may be standing aside with its ids shelved.
  const field=id=>panel && (panel.querySelector("#"+id) || panel.querySelector('[data-ed-id="'+id+'"]'));
  const written=l=>["topic","clause"].some(f=>String((field(langFieldId("ie",f,l))||{}).value||"").trim());
  const says=()=>{
    const have=CONTENT_LANGS.filter(written), lack=have.length ? CONTENT_LANGS.filter(l=>!written(l)) : [];
    const n=ieLinked(id).length;
    return {
      names:lack.length ? {text:t("No {L} text").replace("{L}",lack.map(edLangName).join(", ")), warn:true}
        : {text:have.length ? have.map(edLangName).join(", ") : t("not written yet")},
      used:{text:n ? counted(n,"{N} reply","{N} replies") : t("none yet")}
    };
  };
  if(panel){
    edPanelWire(panel, {says:says, words:{unsaved:t("Not saved yet"), saved:t("Saved"), missing:t("Something is missing")},
      shown:()=>markCutText(panel), drawn:()=>{ edMarkTabs(panel, written); markCutText(panel); }});
    panel.addEventListener("click",e=>{
      const b=e.target.closest("[data-reply]");
      if(b) hooks.openCardEditor(b.getAttribute("data-reply"));
    });
  }
  if($("#ieReset")) $("#ieReset").onclick=()=>{
    const from=originOf($("#ieReset")), was=packSnapshot(), kept=edKept();
    delete pack.intentOverrides[id];
    const back=packUndoFor(was);
    savePack(); refreshAfterIntents(); doneIntentEditor();
    offerUndo("Scenario reset", ()=>{ back(); savePack(); refreshAfterIntents(); if(kept) kept(); }, null, from);
  };
  if($("#ieDelete")) $("#ieDelete").onclick=()=>{
    /* removeIntent() owns the Undo, the built-in / custom split and the clean-up of every
       list an id can appear in; do not reimplement any of that here - a second copy has
       drifted before. */
    const kept=edKept();
    if(removeIntent(id, null, kept)) doneIntentEditor();
  };
  $("#ieSave").onclick=()=>{
    if(!edCanSave()) return;   // its entry is gone (dialog.js, edMarkGone)
    const ieVal=(f,l)=>{ const el=$("#"+langFieldId("ie",f,l)); return el?el.value.trim():null; };
    /* A FIELD THE DIALOG DID NOT RENDER KEEPS WHAT WAS LOADED rather than being read as
       empty: the comment inputs are conditional, and reading a missing one as "" would quietly
       erase an intent's comment data the first time it was edited on a catalog whose cards
       happen not to use the tokens. The clause pair is always rendered, so it has nothing to
       fall back to. Field then language, which is the order the stored object has always had. */
    const next={};
    INTENT_TEXT_FIELDS.forEach(f=>CONTENT_LANGS.forEach(l=>{
      const k=intentFieldKey(f,l), typed=ieVal(f,l);
      next[k] = (typed!=null) ? typed : (f==="clause" ? "" : val[k]);
    }));
    const primary=CONTENT_LANGS[0], topic=langFieldId("ie","topic",primary);
    const hasForm=next[intentFieldKey("clause",primary)] || next[intentFieldKey("topic",primary)];
    /* Only the PRIMARY language is asked for, which is what makes a second language additive. */
    if(!hasForm){
      const land=()=>{ edLangTab(modalCard,primary); const el=$("#"+topic); if(el){ el.focus(); markMissing(el); } };
      edPanelMiss(modalCard, ["topic","clause"].map((f,k)=>{
        const el=$("#"+langFieldId("ie",f,primary));
        return {sec:"names", field:el, after:el && el.closest && el.closest(".field-wrap"), message:k ? "" : t("Required here or in the next field"), land:land};
      }));
      return;
    }
    if(isNew){
      newId=uid("ui:");
      pack.intentCustom.push(Object.assign({id:newId},next));
    } else if(isCustom){
      const ix=(pack.intentCustom||[]).findIndex(x=>x.id===id);
      if(ix<0){ toastRefusal(t("Scenario not found")); return; }
      pack.intentCustom[ix]=Object.assign({id:id},next);
    } else {
      /* Only what differs from the catalog's own wording is kept, so a field left as the catalog has it takes the next
         edition's (overrideAgainstBase in card-model.js, for a card). Nothing differing is no edit. */
      const at=intentIdxOfId(id), own={};
      /* A wording that cannot be cleared (INTENT_BLANK_CLEARS) is the catalog's in a reply, so its field shows that from this Save. */
      INTENT_TEXT_FIELDS.filter(f=>!INTENT_BLANK_CLEARS[f]).forEach(f=>CONTENT_LANGS.forEach(l=>{
        const k=intentFieldKey(f,l), theirs=String((BASE_STORE[k]||[])[at]||"").trim(), el=$("#"+langFieldId("ie",f,l));
        if(next[k] || !theirs) return;
        next[k]=theirs;
        if(el){ el.value=theirs; el.dispatchEvent(new Event("input",{bubbles:true})); }
      }));
      Object.keys(next).forEach(k=>{ if(next[k]!==String((BASE_STORE[k]||[])[at]||"").trim()) own[k]=next[k]; });
      if(Object.keys(own).length) pack.intentOverrides[id]=own;
      else delete pack.intentOverrides[id];
    }
    const done=isNew ? null : edSaving();
    const stored=savePack(); refreshAfterIntents();
    const said=at=>ok=>{ if(!ok) return; toast(isNew?"Scenario added":"Scenario saved"); const el=at(); if(el) edPanelSaved(el); };
    /* As in the card editor: Save keeps the screen, and a new intent is re-opened on the
       index it landed at so a second Save edits it rather than adding another. */
    if(isNew){
      const at=intentIdxOfId(newId);
      if(at>-1) edReopen(()=>{ openIntentEditor(at); });
      else doneIntentEditor();
      const made=modalCard.querySelector(".edp");
      eWhenStored(stored, said(()=>at>-1 ? made : null));
      if(onMade) onMade(newId);
    } else { refreshDialogChrome(); eWhenStored(stored, said(done)); }   // renamed, and now resettable
  };
  edWireNav(displayIntentRows().map(r=>r.idx), idx, i=>openIntentEditor(i));
  if(panel) edPanelDraw(panel);
  /* The conversation's language where the scenario is written in it, else the first; a new one in the first. */
  const openLang=!isNew && ["topic","clause"].some(f=>val[intentFieldKey(f,lang)]) ? lang : CONTENT_LANGS[0];
  if(panel) edOpenLang(panel, openLang);
  const focusName=()=>{
    const el=$("#"+langFieldId("ie","topic",openLang));
    if(el && el.focus){
      el.focus();
      try{ el.select(); }catch(_){}
    }
  };
  focusName();
  setTimeout(()=>edFocusUnless(focusName),30);
}

/* The scenario's and the category's kinds of editor, as dialog.js describes one. */
const SCENARIO_KIND={place:"intent",
  lines:{edition:"A newer revision changed this scenario while it was open. Save keeps what is written here, and Reset takes the new revision's.",
    gone:"This scenario is no longer in the catalog, so nothing here can be saved. The text can still be copied.",
    elsewhere:"This scenario changed elsewhere while it was open. Save keeps what is written here; Cancel leaves the change made there.",
    asNew:"This scenario is no longer in the catalog. Create adds it as your own."},
  back:id=>{
    const i=id==null ? null : intentIdxOfId(id);
    if(i==null || (i>=0 && (pack.intentRemoved||[]).indexOf(id)<0)){ openIntentEditor(i); return ""; }
    openIntentEditor(null);
    return SCENARIO_KIND.lines.asNew;
  }};
const CATEGORY_KIND={place:"category",
  lines:{edition:"A newer revision changed this category while it was open. Save keeps what is written here, and Reset takes the new revision's.",
    gone:"This category is no longer in the catalog, so nothing here can be saved. The text can still be copied.",
    elsewhere:"This category changed elsewhere while it was open. Save keeps what is written here; Cancel leaves the change made there.",
    asNew:"This category is no longer in the catalog. Create adds it as your own."},
  back:k=>{
    if(k!=null && CATS[k]){ openCategoryEditor(k); return ""; }
    openCategoryEditor(null,true);
    return k==null ? "" : CATEGORY_KIND.lines.asNew;
  }};

export {
  SCENARIO_KIND, CATEGORY_KIND,
  openCategoryEditor,
  openIntentEditor,
  IE_HINT
};
