/* The reply editor's text: one box, or a box for each alternative or step, the preview of what the customer receives and
   Insert variable. The words of each language are held by its box me_body_<code> in the card's own stored form, blank lines
   between blocks, so dirtiness, kept typing and Save read one field whatever the shape; the block boxes are a view of it. */
import { CONTENT_LANGS } from "./content-model.js";
import { v2AltLabel, v2PartText } from "./catalog-v2.js";
import { edpIcon } from "./ed-panel.js";
import { fill, deskContext, escFilled } from "./intent-text.js";
import { formatPaxName } from "./pax-name.js";
import { catalogVariables } from "./variables.js";
import { MARGIN_BARE, marginKnown, marginWhat } from "./card-margin.js";
import { langEndonym } from "./lang-tabs.js";
import { offerUndo, t } from "./ui-lang.js";
import { originOf } from "./dom.js";
import { esc } from "./esc.js";

/* A block's name stands on its first line as the catalog's marker, and is kept as that line was written. */
function meSplit(raw){
  return String(raw==null?"":raw).split(/\n\s*\n/).map(s=>s.trim()).filter(Boolean).map(b=>{
    const label=v2AltLabel(b);
    return {label:label, head:label ? b.split("\n")[0].trim() : "", text:v2PartText(b)};
  });
}
/* A block's words as they are saved: a blank line inside them would part the block, so it closes up. */
const meClose=text=>String(text||"").replace(/\n[ \t]*(?=\n)/g,"").trim();
/* The blocks as one field again. A block with neither words nor a name is left out; a name alone is kept, so that it
   counts as typing and Save can point at its empty text. */
function meJoin(blocks, named){
  return blocks.map(b=>{
    const text=meClose(b.text);
    const label=named ? String(b.label||"").replace(/[\]\r\n]/g,"").trim() : "";
    if(!label) return text;
    const head=(b.head && v2AltLabel(b.head)===label) ? b.head : "[alt: "+label+"]";
    return text ? head+"\n"+text : head;
  }).filter(Boolean).join("\n\n");
}
/* The names the alternatives had, put back on the blocks after one text or steps: by the block's words, else by its place
   while the count holds. */
function meRenamed(list, was){
  const left=(was||[]).slice();
  return list.map((b,k)=>{
    let at=left.findIndex(w=>!!w && w.text===meClose(b.text));
    if(at<0 && was && was.length===list.length && left[k]) at=k;
    if(at<0) return b;
    const w=left[at];
    left[at]=null;
    return {label:w.label, head:w.head, text:b.text};
  });
}

/* The fields a reply may name, the four most used first, then this catalog's own. */
const ME_VARS_FIRST=["NAME_VOCATIVE","NAME","GREET","AGENT"];
function meVarNames(){
  const own=((catalogVariables()||{}).list||[]).map(v=>v&&v.name).filter(Boolean);
  return Array.from(new Set(ME_VARS_FIRST.concat(MARGIN_BARE, own)));
}

function meTextHtml(l, raw, langLabel){
  return '<div class="mf me-text">'
      +'<label class="me-text-lab" data-i18n-skip></label>'
      +'<div class="me-one"><div class="me-macro"><textarea id="me_body_'+l+'" data-me-body="'+l+'" data-l="'+l+'" data-margin spellcheck="true"'
        +' aria-label="'+esc(t("Text")+", "+langLabel)+'" placeholder="'+esc(t("Write as the customer should read it"))+'">'+esc(raw)+'</textarea>'
        +'<div class="me-mirror" aria-hidden="true" data-i18n-skip></div></div></div>'
      +'<div class="me-blocks" data-i18n-skip></div>'
      +'<div class="me-under">'
        +'<button type="button" class="btn me-small me-add-block" data-i18n-skip hidden></button>'
        +'<span class="me-vars-wrap"><button type="button" class="btn me-small me-vars" data-i18n-skip aria-haspopup="menu" aria-expanded="false">'
          +'{} '+esc(t("Insert variable"))+'</button></span>'
      +'</div>'
    +'</div>'
    +'<section class="me-see" data-i18n-skip></section>';
}

/** Wires the text of one reply editor, `root` its panel. `o.card()` is the card as the fields now say it (category, pinned
 *  language), `o.redrawn()` runs when the boxes change, `o.changed()` when the words do, and `o.show()`, where given, brings
 *  the editor to hand for an Undo, false where it is closed. */
function wireMeText(root, o){
  const pane=l=>root.querySelector('.lang-pane[data-l="'+l+'"]');
  const held=l=>root.querySelector('textarea[data-me-body="'+l+'"]');
  const altBox=root.querySelector("[data-me-alt]"), seqBox=root.querySelector("[data-me-seq]");
  const shape=()=>!altBox.checked ? "plain" : seqBox.checked ? "steps" : "alts";
  const lastBox={}, spare={};   // spare: each language's names as the alternatives were last left
  let hand=0, drawn="";
  const rowsOf=l=>Array.from(pane(l).querySelectorAll(".me-bl"));
  const readRows=l=>rowsOf(l).map(r=>{
    const name=r.querySelector(".me-bl-name");
    return {label:name ? name.value : "", head:r.getAttribute("data-head")||"", text:r.querySelector("textarea").value};
  });
  const ib=(cls, icon, say, off)=>'<button type="button" class="edp-i '+cls+'" title="'+esc(say)+'" aria-label="'+esc(say)+'"'
    +(off?" disabled":"")+'>'+edpIcon(icon)+'</button>';
  function rowHtml(l, b, k, n, sh){
    const name=sh==="alts"
      ? '<input type="text" class="me-bl-name" data-ed-skip data-l="'+l+'" value="'+esc(b.label||"")+'" autocomplete="off" aria-label="'+esc(t("Its name"))
        +'" placeholder="'+esc(t("What this one is for"))+'">'
      : '<span class="me-bl-gap"></span>';
    return '<div class="me-bl'+(k===hand?" on":"")+'" data-head="'+esc(b.head||"")+'">'
      +'<div class="me-bh"><b>'+(k+1)+'</b>'+name
        +ib("me-bl-up","up",t("Move up"),!k)+ib("me-bl-down","down",t("Move down"),k===n-1)+ib("me-bl-x","x",t("Remove"))+'</div>'
      +'<div class="me-macro"><textarea id="me_body'+(k+1)+'_'+l+'" class="me-bl-text" data-ed-skip data-l="'+l+'" data-margin spellcheck="true"'
        +' aria-label="'+esc((sh==="steps"?t("Step {N}"):t("Alternative {N}")).replace("{N}",k+1)+", "+langEndonym(l))+'">'+esc(b.text||"")+'</textarea>'
        +'<div class="me-mirror" aria-hidden="true" data-i18n-skip></div></div></div>';
  }
  /* `by`: each language's blocks, else read from the held words. */
  function draw(by){
    const sh=shape();
    by=by||CONTENT_LANGS.map(l=>meSplit(held(l).value));
    const n=sh==="plain" ? 1 : Math.max.apply(null, [2].concat(by.map(x=>x.length)));
    hand=Math.min(hand, n-1);
    CONTENT_LANGS.forEach((l,i)=>{
      const p=pane(l), box=p.querySelector(".me-blocks"), main=held(l), add=p.querySelector(".me-add-block");
      p.querySelector(".me-one").hidden=sh!=="plain";
      if(sh==="plain") main.setAttribute("data-margin",""); else main.removeAttribute("data-margin");
      const list=by[i].slice();
      while(list.length<n) list.push({label:"",head:"",text:""});
      box.innerHTML=sh==="plain" ? "" : list.map((b,k)=>rowHtml(l,b,k,n,sh)).join("");
      p.querySelector(".me-text-lab").textContent=t(sh==="plain" ? "Text" : sh==="steps" ? "Steps" : "Alternatives");
      add.hidden=sh==="plain";
      add.innerHTML=edpIcon("plus")+esc(t(sh==="steps" ? "Add a step" : "Add an alternative"));
      delete lastBox[l];
    });
    drawn=sh;
    if(o.redrawn) o.redrawn();
    CONTENT_LANGS.forEach(see);
  }
  function see(l){
    const out=pane(l).querySelector(".me-see"), sh=shape();
    const words=sh==="plain" ? [held(l).value] : readRows(l).map(b=>b.text);
    const at=Math.max(0, Math.min(hand, words.length-1));
    const who=formatPaxName(deskContext().pax||"");
    const card=o.card();
    const head=who ? t("As it goes to {NAME}").replace("{NAME}",()=>who) : t("As it goes to the customer");
    out.innerHTML='<h4>'+esc(head)+(sh==="alts" ? ' <small>'+esc(t("alternative {AT} of {ALL}").replace("{AT}",at+1).replace("{ALL}",words.length))+'</small>' : "")+'</h4>'
      +(sh==="alts" ? [words[at]] : words).map(w=>String(w||"").trim()
        ? '<p lang="'+l+'">'+escFilled(fill(String(w).trim(), card, true, l))+'</p>'
        : '<p class="none">'+esc(t("The reply shows here as it is written."))+'</p>').join("");
  }
  function keep(l){ held(l).value=meJoin(readRows(l), shape()==="alts"); }
  /* The person's own choice of shape: the words move with it. One text and steps carry no names, which are kept while the
     editor is open and come back with the alternatives. */
  function setShape(to){
    const from=shape();
    if(to===from) return;
    const by=CONTENT_LANGS.map(l=>from==="plain" ? meSplit(held(l).value) : readRows(l));
    altBox.checked=to!=="plain";
    seqBox.checked=to==="steps";
    CONTENT_LANGS.forEach((l,i)=>{
      if(from==="alts") spare[l]=by[i].map(b=>({label:b.label, head:b.head, text:meClose(b.text)})).filter(w=>w.label||w.text);
      if(to==="alts" && spare[l]){ by[i]=meRenamed(by[i], spare[l]); held(l).value=meJoin(by[i], true); }
      if(to==="plain") held(l).value=by[i].map(b=>meClose(b.text)).filter(Boolean).join("\n\n");
      else if(to==="steps") held(l).value=meJoin(by[i], false);
    });
    hand=0;
    draw(to==="plain" ? null : by);
    altBox.dispatchEvent(new Event("change",{bubbles:true}));
    seqBox.dispatchEvent(new Event("change",{bubbles:true}));
  }
  /* Only the block taken goes back, at its place in each language, among the blocks as they are now. Where taking it left one
     text, that text is the other block. */
  function back(was){
    if(o.show && !o.show()) return;
    const now=shape(), to=now==="plain" ? was.shape : now;
    const by=CONTENT_LANGS.map((l,i)=>{
      const words=now==="plain" ? held(l).value : "";
      const list=now!=="plain" ? readRows(l)
        : meRenamed(was.lone ? [{label:"",head:"",text:words}] : meSplit(words), spare[l]);
      list.splice(Math.min(was.at, list.length), 0, was.took[i]);
      return list;
    });
    altBox.checked=true;
    seqBox.checked=to==="steps";
    CONTENT_LANGS.forEach((l,i)=>{ held(l).value=meJoin(by[i], to==="alts"); });
    hand=Math.min(was.at, by[0].length-1);
    draw(by);
    altBox.dispatchEvent(new Event("change",{bubbles:true}));
    seqBox.dispatchEvent(new Event("change",{bubbles:true}));
    if(o.changed) o.changed();
  }
  /* A block moved, added or taken goes so in every language, by its place. */
  function blocks(mutate, focus){
    const by=CONTENT_LANGS.map(readRows);
    by.forEach(mutate);
    CONTENT_LANGS.forEach((l,i)=>{ held(l).value=meJoin(by[i], shape()==="alts"); });
    if(by[0].length<2){ draw(by); setShape("plain"); return; }
    draw(by);
    if(o.changed) o.changed();
    if(focus){ const el=focus(); if(el) el.focus(); }
  }

  /* The menu of fields: a press puts one in at the caret of the box last in hand. */
  let menu=null;
  function shut(back){
    if(!menu) return;
    const m=menu; menu=null;
    m.el.remove();
    m.button.setAttribute("aria-expanded","false");
    document.removeEventListener("pointerdown", m.away, true);
    if(back) m.button.focus({preventScroll:true});
  }
  function put(l, name){
    const sh=shape();
    const ta=(lastBox[l] && lastBox[l].isConnected) ? lastBox[l] : sh==="plain" ? held(l) : rowsOf(l)[0].querySelector("textarea");
    const tok="{"+name+"}", a=ta.selectionStart, z=ta.selectionEnd, want=ta.value.slice(0,a)+tok+ta.value.slice(z);
    ta.focus({preventScroll:true});
    ta.setSelectionRange(a,z);
    // insertText keeps the box's own undo; where it is refused the text is set and the edit announced.
    try{ document.execCommand("insertText",false,tok); }catch(e){}
    if(ta.value!==want){ ta.value=want; ta.dispatchEvent(new Event("input",{bubbles:true})); }
    ta.setSelectionRange(a+tok.length, a+tok.length);
  }
  function open(button, l){
    const known=marginKnown(catalogVariables());
    const el=document.createElement("div");
    el.className="me-vars-menu";
    el.setAttribute("role","menu");
    el.innerHTML=meVarNames().map(n=>{
      const w=String(marginWhat(n,known)||"");
      return '<button type="button" role="menuitem" data-var="'+esc(n)+'"><b>{'+esc(n)+'}</b><span>'+esc(w.charAt(0).toUpperCase()+w.slice(1))+'</span></button>';
    }).join("");
    el.addEventListener("click",e=>{
      const b=e.target.closest("button[data-var]");
      if(!b) return;
      shut();
      put(l, b.getAttribute("data-var"));
    });
    el.addEventListener("keydown",e=>{ if(e.key==="Escape"){ e.preventDefault(); e.stopPropagation(); shut(true); } });
    const away=e=>{ if(!el.contains(e.target) && !button.contains(e.target)) shut(); };
    button.parentNode.appendChild(el);
    button.setAttribute("aria-expanded","true");
    menu={el:el, button:button, away:away};
    document.addEventListener("pointerdown", away, true);
    const first=el.querySelector("button");
    if(first) first.focus({preventScroll:true});
    el.scrollIntoView({block:"nearest"});
  }

  CONTENT_LANGS.forEach(l=>{
    const p=pane(l);
    p.addEventListener("input",e=>{
      const t0=e.target;
      if(t0.matches(".me-bl-text,.me-bl-name")){ keep(l); see(l); }
      else if(t0.matches("textarea[data-me-body]")){ if(shape()==="plain") see(l); else draw(); } // the whole field was put back
    });
    // Left, a block's box shows its words as they are saved.
    p.addEventListener("change",e=>{
      const t0=e.target;
      if(!t0.matches(".me-bl-text") || meClose(t0.value)===t0.value) return;
      t0.value=meClose(t0.value);
      t0.dispatchEvent(new Event("input",{bubbles:true}));
    });
    p.addEventListener("focusin",e=>{
      const t0=e.target;
      if(t0.matches(".me-bl-text,textarea[data-me-body]")) lastBox[l]=t0;
      const row=t0.closest(".me-bl");
      if(!row) return;
      const k=rowsOf(l).indexOf(row);
      if(k<0 || k===hand) return;
      hand=k;
      CONTENT_LANGS.forEach(x=>rowsOf(x).forEach((r,i)=>r.classList.toggle("on", i===k)));
      see(l);
    });
    p.addEventListener("click",e=>{
      const b=e.target.closest("button");
      if(!b || !p.contains(b)) return;
      if(b.classList.contains("me-vars")){ if(menu && menu.button===b) shut(true); else { shut(); open(b,l); } return; }
      if(b.classList.contains("me-add-block")){
        const n=rowsOf(l).length;
        hand=n;
        blocks(list=>list.push({label:"",head:"",text:""}), ()=>rowsOf(l)[n] && rowsOf(l)[n].querySelector("textarea"));
        return;
      }
      const row=b.closest(".me-bl");
      if(!row) return;
      const k=rowsOf(l).indexOf(row);
      const swap=(list,i,j)=>{ const x=list[i]; list[i]=list[j]; list[j]=x; };
      const at=(j,cls)=>()=>{ const r=rowsOf(l)[Math.min(j,rowsOf(l).length-1)]; return r && (r.querySelector("."+cls+":not([disabled])")||r.querySelector("textarea")); };
      if(b.classList.contains("me-bl-up")){ hand=k-1; blocks(list=>swap(list,k,k-1), at(k-1,"me-bl-up")); }
      else if(b.classList.contains("me-bl-down")){ hand=k+1; blocks(list=>swap(list,k,k+1), at(k+1,"me-bl-down")); }
      else if(b.classList.contains("me-bl-x")){
        const was={shape:shape(), at:k, took:CONTENT_LANGS.map(x=>readRows(x)[k]), lone:rowsOf(l).length===2};
        blocks(list=>list.splice(k,1), at(k,"me-bl-x"));
        offerUndo(was.shape==="steps" ? "Step removed" : "Alternative removed", ()=>back(was), null, originOf(p.querySelector(".me-add-block")));
        const offer=document.getElementById("eUndo");
        if(offer) offer.edOwner=root;   // dialog.js drops the offer once this editor is gone
      }
    });
  });
  // The shape put back by kept typing: the boxes follow the ticks.
  [altBox,seqBox].forEach(x=>x.addEventListener("change",()=>{ if(shape()!==drawn) draw(); }));

  draw();
  return {setShape:setShape, shape:shape, see:()=>CONTENT_LANGS.forEach(see)};
}

export { meSplit, meJoin, meTextHtml, wireMeText };
