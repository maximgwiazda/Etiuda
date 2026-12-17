/* THE DESK'S EARLIER VERSIONS OF ITS CATALOGS, which the host keeps and this lists in a bubble, one file at a time. Every version
   opens on this desk through the offer every route ends in; one the host says may go back is put back in the catalog folder,
   in place with an Undo, where the file is this desk's own, and otherwise on this desk as the catalog in use, never over a
   file this desk did not write. */
import { eHost, eCatalogFolderShort } from "./host.js";
import { t, toastRefusal, offerUndo, fileStamp, catalogCountsLine } from "./ui-lang.js";
import { esc } from "./esc.js";
import { originOf } from "./dom.js";
import { hooks } from "./hooks.js";
import { parseCatalogFile, eUnreadableLine, fileReadCode, fileReadLine, editionNameOf, editionLabel, eCatalogSignature, E_CATALOG_KEY } from "./catalog.js";
import { activateCatalog, exportCatalogCopy } from "./catalog-file.js";
import { eOfferCatalogDialog, toastIfSameCatalog } from "./catalog-offer.js";
import { lsSet } from "./storage.js";
import { hangBubble } from "./bubble.js";
import { cutLeaves, dismissNode } from "./motion.js";
import { markCutText } from "./cut-text.js";

function historyHost(){
  const h=eHost();
  return h && typeof h.historyList==="function" && typeof h.historyRead==="function" ? h : null;
}
/* The Library's door to this view, which only a host has: a browser keeps no history. */
function eHasHistory(){ return !!historyHost(); }
/* One group per file, the file seen most recently first, and in each its versions newest first. */
function historyGroups(list){
  const by=new Map();
  (Array.isArray(list)?list:[]).forEach(v=>{
    if(!v || typeof v.path!=="string" || typeof v.sha!=="string") return;
    if(!by.has(v.path)) by.set(v.path,[]);
    by.get(v.path).push(v);
  });
  const newest=(a,b)=>(+b.first||0)-(+a.first||0) || (a.sha<b.sha?-1:a.sha>b.sha?1:0);
  const groups=Array.from(by.values()).map(vs=>vs.sort(newest));
  return groups.sort((a,b)=>newest(a[0],b[0]) || (a[0].path<b[0].path?-1:1));
}
/* What a row offers: every version opens, and only one the host may put back, never the one its file holds now. */
function historyActs(v){ return v && v.put===true && !v.current ? ["open","put"] : ["open"]; }
/* Which way a Put back goes: in place, with an Undo, only for a row the shell marks mine (the bytes in the folder's file are ones this
   desk wrote) under a host that offers the verb; a file this desk only read is no place for it to write, so the version is taken on this
   desk as the catalog in use. */
function historyPutRoute(v,h){ return v && v.mine===true && h && typeof h.historyPut==="function" ? "place" : "desk"; }
/* This desk's own file is named for the catalog it grew from, without the id's tail the file name carries. */
function historyFileName(g){
  const v=g[0], name=String(v.name||"");
  if(!name) return t("Unnamed catalog");
  return v.place==="own" ? name.replace(/-[0-9a-f]{8}(\.ec)$/i,"$1") : name;
}
function historyHeadHtml(g){
  const v=g[0];
  const where=v.place==="own" ? '<small>'+esc(t("This desk's own file"))+'</small>'
    : v.place==="other" && v.dir ? '<small title="'+esc(v.dir)+'">'+esc(eCatalogFolderShort(v.dir))+'</small>' : '';
  return '<div class="eh-head"><b data-i18n-skip>'+esc(historyFileName(g))+'</b>'+where+'</div>';
}
function historyRowHtml(v,key){
  const ed=editionNameOf({version:v.date, rev:v.rev});
  const meta=[(ed.r!=null || ed.e) ? editionLabel(ed) : "",
    +v.cards>=0 ? catalogCountsLine("{CARDS} · {MACROS} · {INTENTS} · {CATEGORIES}",+v.cards,+v.macros,+v.intents,+v.cats) : ""]
    .filter(Boolean).map(esc).join(" · ");
  const acts=historyActs(v);
  let putTitle=t("Use this version on this desk, in place of the catalog in use"); /* words: placeholder */
  if(historyPutRoute(v,eHost())==="place") putTitle=t("Put this version back in the catalog folder, in place of the file there now");
  return '<div class="eh-row'+(v.current?" is-current":"")+'" data-eh-row="'+key+'" tabindex="-1">'
    +'<span class="ec-name"><b>'+esc(fileStamp(v.first))+'</b>'+(meta?'<small class="ec-meta">'+meta+'</small>':'')+'</span>'
    +(v.current?'<span class="eh-tag eh-cur">'+esc(t("Current"))+'</span>':'')
    +(v.wrote && v.place!=="own"?'<span class="eh-tag">'+esc(t("Saved on this desk"))+'</span>':'')
    +(acts.indexOf("put")>-1?'<button type="button" class="btn" data-eh-put="'+key+'" title="'
      +esc(putTitle)+'">'+esc(t("Put back"))+'</button>':'')
    +'<button type="button" class="btn" data-eh-open="'+key+'" title="'+esc(t("Open this copy"))+'">'+esc(t("Open"))+'</button>'
    +'</div>';
}
function historyBodyHtml(groups){
  if(!groups.length)
    return '<p class="eh-empty"><b>'+esc(t("No copies yet."))+'</b> '
      +esc(t("Each catalog file this desk opens or saves leaves a copy here, kept for 30 days."))+'</p>';
  let n=0;
  return groups.map(g=>historyHeadHtml(g)+'<div class="eh-list">'+g.map(v=>historyRowHtml(v,n++)).join("")+'</div>').join("");
}
/* A version opens as a file somebody pointed at does: asked about over a loaded catalog, at once on an empty desk. It names
   no file in the catalog folder, since the folder's file may since have changed. */
function historyOpen(v){
  const h=historyHost(); if(!h) return;
  Promise.resolve(h.historyRead(v.sha,v.path)).then(got=>{
    const name=String((got&&got.name)||v.name||"");
    if(!got || !got.text){ toastRefusal(fileReadLine(name, fileReadCode(got))); return; }
    let c=null;
    try{ c=parseCatalogFile(String(got.text)); }
    catch(e){ toastRefusal(eUnreadableLine(e,name)); return; }
    const offTeam=!!(got && got.notOnTeam);
    const shown=eOfferCatalogDialog(c,{ file:name, force:true, asked:true, direct:!offTeam, offTeam:offTeam,
      foundHtml:esc(t("{FILE} as it was on {WHEN}, kept on this desk.")).split("{FILE}").join('<code>'+esc(name)+'</code>')
        .split("{WHEN}").join(esc(fileStamp(v.first))),
      accept:sig=>{ hooks.openManage(true); lsSet(E_CATALOG_KEY,sig); return activateCatalog(c,{from:name}); } });
    if(!shown) toastIfSameCatalog(c);
  }).catch(()=>{});
}
/* Export… saves the copy as a catalog file where the person chooses, and loads nothing. */
function historyExport(v,g){
  const h=historyHost(); if(!h) return;
  Promise.resolve(h.historyRead(v.sha,v.path)).then(got=>{
    const name=String((got&&got.name)||v.name||"");
    if(!got || !got.text){ toastRefusal(fileReadLine(name, fileReadCode(got))); return; }
    let c=null;
    try{ c=parseCatalogFile(String(got.text)); }
    catch(e){ toastRefusal(eUnreadableLine(e,name)); return; }
    return exportCatalogCopy(c, String(got.text), g ? historyFileName(g) : name);
  }).catch(()=>{});
}
function historyPutBack(v, from){
  const h=historyHost(); if(!h) return;
  if(historyPutRoute(v,h)==="place"){
    const refuse=()=>toastRefusal(t("{FILE} could not be put back in the catalog folder. The version stays here, ready to try again.").split("{FILE}").join(String(v.name||"")));
    Promise.resolve(h.historyPut(v.sha,v.path)).then(r=>{
      if(!r || !r.ok){ refuse(); return; }
      historyRepaint();
      if(r.replaced) offerUndo("Version put back",()=>Promise.resolve(h.historyPut(r.replaced,v.path)).then(u=>{
        if(!u || !u.ok) refuse();
        else historyRepaint();
      }), null, from);
    }).catch(refuse);
    return;
  }
  const refuse=()=>toastRefusal(t("{FILE} could not be put back on this desk. The version stays here, ready to try again.").split("{FILE}").join(String(v.name||""))); /* words: placeholder */
  Promise.resolve(h.historyRead(v.sha,v.path)).then(got=>{
    let c=null;
    try{ c=parseCatalogFile(String(got&&got.text||"")); }catch(e){ refuse(); return; }
    hooks.openManage(true);
    lsSet(E_CATALOG_KEY,eCatalogSignature(c));
    if(activateCatalog(c,{from:String(got.name||v.name||"")})===false) refuse();
    else historyRepaint();
  }).catch(refuse);
}

/* SAVED COPIES IS A BUBBLE HUNG FROM THE LIBRARY'S BUTTON, never a page: 560 px wide at most and 24 px less than the window at
   least, as tall as its list up to 560 px, below the button where 320 px is free there and else above it, never over the title
   band. The list between the title and Close scrolls, fading at its foot while more is below. */
const EH_WIDE=560, EH_TALL=560, EH_ROOM=320;
/* bubble.js's gap and margin, with a pixel to spare for its strict fit. */
const EH_GAP=10, EH_EDGE=13;
const ehButton=()=>document.getElementById("mgHistory");
let ehShut=null;
/* The side and the height are settled before every placing, as the room beside the button changes with the window. */
function historyFit(el,b,opts){
  const r=b.getBoundingClientRect();
  if(!r.width && !r.height) return;
  const band=document.querySelector("header .row"), top=band ? Math.max(0,band.getBoundingClientRect().bottom) : 0;
  const below=innerHeight-r.bottom>=EH_ROOM;
  const room=below ? innerHeight-r.bottom-EH_GAP-EH_EDGE : r.top-EH_GAP-EH_EDGE-top;
  opts.prefer=below ? "below" : "above";
  el.style.maxHeight=Math.max(0,Math.min(EH_TALL,Math.floor(room)))+"px";
  historyFade();
}
function historyFade(){
  const sc=document.getElementById("ehView");
  if(sc && sc.classList) sc.classList.toggle("eh-more", sc.scrollTop+sc.clientHeight<sc.scrollHeight-1);
}
/* ONE TAB STOP: the walked row, then its own buttons; every other row and its buttons stand out of the Tab order. */
let ehAt="";
function historyRove(view,on){
  const rows=Array.from(view.querySelectorAll(".eh-row"));
  const at=on && rows.indexOf(on)>-1 ? on : rows[0];
  ehAt=at ? at.getAttribute("data-eh-key")||"" : "";
  rows.forEach(r=>{
    r.tabIndex=r===at ? 0 : -1;
    r.querySelectorAll("button").forEach(b=>{ b.tabIndex=r===at ? 0 : -1; });
  });
  return at||null;
}
function historyWalk(view,row){
  if(!row) return;
  historyRove(view,row);
  try{ row.focus({preventScroll:true}); }catch(e){}
  if(typeof row.scrollIntoView==="function") row.scrollIntoView({block:"nearest"});
}
/* A DOUBLE CLICK'S SECOND PRESS, AND ENTER'S REPEAT, OUTLIVE THE OPEN THEY PRESSED, and would land on whatever the offer put
   under them, its Confirm included: they are swallowed until that press is over. */
function holdSecondPress(){
  if(typeof addEventListener!=="function") return;
  const MOUSE=["mousedown","mouseup","click","dblclick"], KEY=["keydown","keypress"];
  const eat=e=>{ e.preventDefault(); e.stopImmediatePropagation(); };
  const mouse=e=>{ if(e.detail>1) eat(e); };
  const key=e=>{ if(e.repeat && (e.key==="Enter" || e.key===" ")) eat(e); };
  const up=e=>{ if(e.key==="Enter" || e.key===" ") dropKeys(); };
  const dropMouse=()=>MOUSE.forEach(n=>removeEventListener(n,mouse,true));
  const dropKeys=()=>{ KEY.forEach(n=>removeEventListener(n,key,true)); removeEventListener("keyup",up,true); };
  MOUSE.forEach(n=>addEventListener(n,mouse,true));
  KEY.forEach(n=>addEventListener(n,key,true));
  addEventListener("keyup",up,true);
  setTimeout(dropMouse,600);
  setTimeout(dropKeys,5000);
}
/* Shut, and the focus goes back to the button unless `keep` says the press that shut it has put it elsewhere. */
function closeHistory(keep){
  if(ehShut) ehShut(keep);
}
function historyRepaint(){
  if(ehShut) openHistory();
}
/* Opens the bubble, or paints the one standing again with the list the host gives now, the walked row kept. */
function openHistory(){
  const h=historyHost(); if(!h) return;
  Promise.resolve(h.historyList()).then(list=>{
    const groups=historyGroups(list), flat=[].concat.apply([],groups);
    const standing=document.getElementById("ehBub"), el=standing||historyBubble();
    const view=el.querySelector("#ehView"), a=document.activeElement;
    const inside=!!standing && (el.contains(a) || !a || a===document.body);
    view.innerHTML=historyBodyHtml(groups);
    Array.from(view.querySelectorAll(".eh-row")).forEach(r=>{
      const v=flat[+r.getAttribute("data-eh-row")];
      if(v) r.setAttribute("data-eh-key",v.path+"\n"+v.sha);
    });
    markCutText(view);
    const at=n=>flat[+n];
    view.querySelectorAll("[data-eh-open]").forEach(b=>{
      b.onclick=e=>{ if(e && e.detail>1) return; historyOpenPress(at(b.getAttribute("data-eh-open"))); };
    });
    view.querySelectorAll("[data-eh-put]").forEach(b=>{
      b.onclick=e=>{
        if(e && e.detail>1) return;
        const row=b.closest(".eh-row"), key=row ? row.getAttribute("data-eh-key") : "";
        historyPutBack(at(b.getAttribute("data-eh-put")), originOf(b,()=>historyRowOf(key)||ehButton()));
      };
    });
    el.__ehGroups=groups; el.__ehFlat=flat;
    const on=historyRove(view, standing ? historyRowOf(ehAt) : null);
    if(!standing) document.body.appendChild(el);
    el.__ehHang();
    if(!standing || inside){
      if(on) historyWalk(view,on);
      else { const c=el.querySelector("#ehClose"); try{ if(c) c.focus({preventScroll:true}); }catch(e){} }
    }
    historyFade();
  }).catch(()=>{});
}
function historyRowOf(key){
  const view=document.getElementById("ehView");
  return view && key ? Array.from(view.querySelectorAll(".eh-row")).find(r=>r.getAttribute("data-eh-key")===key)||null : null;
}
function historyOpenPress(v){
  if(!v) return;
  holdSecondPress();
  closeHistory(false);
  historyOpen(v);
}
function historyBubble(){
  const el=document.createElement("div");
  el.className="bub bub-ask eh-bub";
  el.id="ehBub";
  el.setAttribute("role","dialog");
  el.setAttribute("data-side","none");
  el.setAttribute("aria-labelledby","ehBubT");
  el.innerHTML='<h3 id="ehBubT">'+esc(t("Saved copies"))+'</h3>'
    +'<div class="eh-scroll" id="ehView"></div>'
    +'<div class="tour-actions"><button type="button" class="btn primary" id="ehClose">'+esc(t("Close"))+'</button></div>';
  cutLeaves();
  const view=el.querySelector("#ehView");
  const opts={width:EH_WIDE, prefer:"below", leave:()=>shut(true)};
  /* Hung again after every paint, since a change inside a bubble does not move it and the height has changed. */
  let drop=null;
  el.__ehHang=()=>{ drop=hangBubble(el, ()=>{ const b=ehButton(); if(b) historyFit(el,b,opts); return b; }, {width:EH_WIDE, prefer:"below", leave:()=>shut(true)}); };
  const btn=ehButton();
  if(btn) btn.setAttribute("aria-expanded","true");
  /* A press on the button is the button's own; one in the right-click list or on the Undo is inside the bubble's work. */
  const outside=e=>{
    const tg=e.target;
    if(el.contains(tg) || (tg && tg.closest && tg.closest(".menu.e-ctx,#eUndo,#mgHistory"))) return;
    shut(true);
    /* A press on a control keeps the focus it gave; one on the page's ground, which takes the focus only by script, gives it back to the button. */
    setTimeout(()=>{ const a=document.activeElement, b=ehButton(); if(b && (!a || a===document.body || a.tabIndex<0)) try{ b.focus({preventScroll:true}); }catch(_){} },0);
  };
  const shut=keep=>{
    if(ehShut!==shut) return;
    ehShut=null;
    document.removeEventListener("pointerdown",outside,true);
    if(drop) drop();
    const b=ehButton();
    if(b) b.setAttribute("aria-expanded","false");
    dismissNode(el);
    if(!keep && b) try{ b.focus({preventScroll:true}); }catch(_){}
  };
  ehShut=shut;
  document.addEventListener("pointerdown",outside,true);
  el.querySelector("#ehClose").onclick=()=>shut(false);
  if(view.addEventListener) view.addEventListener("scroll",historyFade,{passive:true});
  el.addEventListener("keydown",e=>{
    if(e.key==="Escape"){ e.preventDefault(); e.stopPropagation(); shut(false); return; }
    const row=e.target && e.target.closest ? e.target.closest(".eh-row") : null;
    if(!row || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
    if(e.key==="Enter" && e.target===row){
      e.preventDefault(); e.stopPropagation();
      if(e.repeat) return;
      historyOpenPress((el.__ehFlat||[])[+row.getAttribute("data-eh-row")]);
      return;
    }
    if(["ArrowDown","ArrowUp","Home","End"].indexOf(e.key)<0) return;
    const rows=Array.from(view.querySelectorAll(".eh-row")), n=rows.length, i=rows.indexOf(row);
    const to=e.key==="Home" ? 0 : e.key==="End" ? n-1 : Math.max(0,Math.min(n-1,i+(e.key==="ArrowUp"?-1:1)));
    e.preventDefault(); e.stopPropagation();
    historyWalk(view,rows[to]);
  });
  /* A click walks to its row; a double click on the row, never on a button, presses Open. */
  el.addEventListener("focusin",e=>{ const r=e.target && e.target.closest ? e.target.closest(".eh-row") : null; if(r) historyRove(view,r); });
  el.addEventListener("click",e=>{
    const r=e.target && e.target.closest ? e.target.closest(".eh-row") : null;
    if(r && !e.target.closest("button")) historyWalk(view,r);
  });
  el.addEventListener("dblclick",e=>{
    const r=e.target && e.target.closest ? e.target.closest(".eh-row") : null;
    if(!r || e.target.closest("button")) return;
    historyOpenPress((el.__ehFlat||[])[+r.getAttribute("data-eh-row")]);
  });
  /* Export…, from the row's right-click list (context-menu.js savedCopyRows). */
  el.addEventListener("eh-export",e=>{
    const r=e.target && e.target.closest ? e.target.closest(".eh-row") : null;
    const flat=el.__ehFlat||[], v=r ? flat[+r.getAttribute("data-eh-row")] : null;
    if(!v) return;
    try{ r.focus({preventScroll:true}); }catch(_){}
    historyExport(v,(el.__ehGroups||[]).find(g=>g.indexOf(v)>-1)||null);
  });
  return el;
}
/* The button opens the bubble, and closes the one standing. */
function toggleHistory(){
  if(ehShut){ closeHistory(false); return; }
  openHistory();
}

export {
  eHasHistory,
  historyGroups,
  historyActs,
  historyPutRoute,
  openHistory,
  closeHistory,
  toggleHistory
};
