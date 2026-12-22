import { baseCard, cardCommits, cardLang, cardTitle, parts } from "./card-model.js";
import { pack } from "./pack.js";
import { statsLearntAfter } from "./desk-stats.js";
import { dockList, dockNow, foldNextDock, syncNextDock, watchNextDock } from "./next-dock.js";
import { sayLive } from "./tabs.js";
import { E_EASE, E_SPRING, M_MS, mgReduceMotion } from "./motion.js";
import { E_SPRING_OK, eKickPump } from "./paint.js";
import { formatActionChord } from "./shortcuts.js";
import { t } from "./ui-lang.js";
import { esc } from "./esc.js";
import { catIconSvg, catSlot } from "./cat-identity.js";
import { escFilled, fill } from "./intent-text.js";
import { markCutText } from "./cut-text.js";
import { NEXT_KEYS, nextFoldState, stampHtml } from "./card-chain.js";
import { copyCardPart } from "./copy-entry.js";
import { animatePillsBox, syncPillsCollapse } from "./pills-box.js";
import { modalFront, openCover } from "./dialog.js";
import { cssEsc } from "./css-esc.js";
import { $, focusRingOn, intentEl } from "./dom.js";
import { screenOn } from "./screen-tabs.js";

/* ---- The lanes: the conversation in front given the whole window. The reply it sent last, whole, and
   what can follow it, each with the batch after it. The list keeps its place and its scroll
   underneath, unseen; the header gives up only the category bar. */
const LN_DOT=" "+String.fromCharCode(0xb7)+" ";
let lanesOn=false, laneFresh=false, laneMark=-1, laneKey="", laneRO=null, laneBuildT=0;
let laneRows=[], laneFrom=null;
const lanesEl=()=>$("#lanes");

function lanesOpen(){ return lanesOn; }
function lanesPageScroller(){ return lanesOn ? lanesEl() : null; }
/** Whether the lanes key may switch views: where no typing field, dialog, bubble, menu, or
 *  control wearing the keyboard's focus ring holds the focus. A control clicked with the
 *  pointer wears no ring, so Space switches to the lanes; a control reached with the keyboard
 *  wears the ring and keeps Space for itself. */
const LANES_KEEP=".modal,.bub,[role=dialog],[role=alertdialog],[role=menu],[role=listbox]";
const LANES_CONTROL="button,a[href],summary,select,[role=button],[role=menuitem],[role=tab],[role=switch],[role=checkbox],[role=radio],[role=link],[role=option],[role=combobox]";
function lanesKeyFree(active, box, body){
  if(!active || active===body) return true;
  if(box && active===box) return !String(box.value||"");
  if(active.isContentEditable) return false;
  const tag=String(active.tagName||"").toUpperCase();
  if(tag==="TEXTAREA") return false;
  if(tag==="INPUT" && !/^(button|checkbox|radio|range|color|file|submit|reset|image)$/i.test(String(active.type||"text"))) return false;
  if(typeof active.closest==="function" && active.closest(LANES_KEEP)) return false;
  const role=typeof active.getAttribute==="function" ? String(active.getAttribute("role")||"").toLowerCase() : "";
  const isControl=tag==="INPUT"||tag==="SELECT"||tag==="BUTTON"||tag==="SUMMARY"||tag==="A"
    || /^(button|menuitem|tab|switch|checkbox|radio|link|option|combobox)$/.test(role)
    || (typeof active.closest==="function" && !!active.closest(LANES_CONTROL));
  if(isControl) return !focusRingOn(active);
  return true;
}
// The lanes key: declined while something is being typed, so the press reaches what is focused.
function lanesKey(){
  const active=document.activeElement;
  if(!lanesKeyFree(active, intentEl, document.body)) return false;
  toggleLanes();
  /* An un-ringed control outside .shell (header band) would otherwise keep focus while Chromium
     turns :focus-visible on for Space, letting the next Space press it instead of closing lanes. */
  if(lanesOn && active && active!==document.body && active!==intentEl && typeof active.blur==="function"){
    active.blur();
  }
  return true;
}
function toggleLanes(on){
  const want=on===undefined ? !lanesOn : !!on, el=lanesEl();
  if(want===lanesOn || !el || (want && (modalFront() || openCover()))) return;
  lanesOn=want;
  laneFresh=want; laneMark=-1; laneKey="";
  const shell=document.querySelector("#pageScroll > .shell");
  if(shell) shell.inert=want;
  animatePillsBox(()=>{ document.body.classList.toggle("e-lanes", want); syncPillsCollapse(); });
  if(!want){ finishWalk(); el.hidden=true; el.innerHTML=""; laneRows=[]; laneFrom=null; }
  // One frame on while the bar is still retreating, so this frame is only the bar and the
  // wires read the final top. No retreat (a reduced-motion snap, or no height change): build now.
  // rAF does not run in a hidden tab, so the same build is owed to a timer too.
  if(want && document.body.classList.contains("e-pills-retreat")){
    requestAnimationFrame(()=>{ if(lanesOn) syncNextDock(); });
    clearTimeout(laneBuildT);
    laneBuildT=setTimeout(()=>{ laneBuildT=0; const box=lanesEl(); if(lanesOn && box && !box.querySelector(".ln-wrap")) syncNextDock(); }, 60);
    if(laneBuildT && laneBuildT.unref) laneBuildT.unref();
  } else { clearTimeout(laneBuildT); laneBuildT=0; syncNextDock(); }
}

/* What the lanes show for the tab in front. Next is the card's whole list, the first four on the action button's keys, then what the button adds from what was
   learnt; every reply there carries the batch after it. */
function laneState(){
  const now=dockNow(), live=now.live, path=now.path.map(String);
  const nowCard=now.from!=null ? live.get(String(now.from)) || null : null;
  // When the reply now went, and in which language; a path kept without that record shows neither.
  const last=now.log.find(e=>String(e.id)===String(now.from)) || null;
  const fold=nowCard ? nextFoldState(nowCard, baseCard(nowCard.id), pack.overrides && pack.overrides[nowCard.id], live) : null;
  const rows=(fold ? fold.rows.map(e=>({id:e.to, learnt:false, n:0})) : []).concat(now.rows.filter(r=>r.learnt));
  const after=rows.map(r=>dockList(r.id, live, statsLearntAfter(pack, r.id), new Set(path.concat(r.id))));
  return {now:now, live:live, nowCard:nowCard, last:last, rows:rows, after:after};
}
const laneClock=ms=>{ const d=new Date(ms); return String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0"); };
// When the reply now went and in which language, at the right of its card's head.
function laneWhen(e){
  const w=[Number.isFinite(e && e.at) ? laneClock(e.at) : "", e && e.l ? String(e.l).toUpperCase() : ""].filter(Boolean).join(LN_DOT);
  return w ? '<span class="ln-when">'+esc(w)+'</span>' : "";
}
function laneTitleHtml(m){
  return catIconSvg(m.c,"cat-ic")+'<span class="ctitle">'+esc(cardTitle(m))+'</span>'+(cardCommits(m) ? stampHtml("cstamp") : "");
}
function laneBody(m, k){
  const l=cardLang(m), ps=parts(m,l);
  return ps.length>k ? String(fill(ps[k],m,true,l)||"") : "";
}
function laneRowHtml(st, r, i){
  const m=st.live.get(r.id);
  if(!m) return "";
  const slot=catSlot(m.c), key=i<NEXT_KEYS ? formatActionChord("nextCopy"+(i+1)) : "";
  const then=st.after[i].map(x=>{ const n=st.live.get(x.id); return n ? cardTitle(n) : ""; }).filter(Boolean);
  const l=cardLang(m), ps=parts(m,l), blocks=Math.max(1, ps.length);
  let txts="";
  for(let b=0;b<blocks;b++){
    const chip=blocks>1 ? '<span class="ln-chip ln-part">'+(b+1)+"/"+blocks+'</span>' : "";
    txts+='<div class="txt ln-txt" role="button" data-b="'+b+'">'
      +chip+'<span class="ln-clamp">'+escFilled(laneBody(m,b).replace(/\s+/g," ").trim())+'</span></div>';
  }
  return '<div class="card ln-row" data-k="'+i+'" data-to="'+esc(r.id)+'"'+(slot>=0 ? ' data-ec="'+slot+'"' : "")
    +(r.learnt ? ' data-learnt=""' : "")+'><div class="chead">'
    +(key&&key!=="-" ? '<kbd class="ln-key">'+esc(key)+'</kbd>' : "")+laneTitleHtml(m)
    +'</div>'+txts
    +(then.length ? '<div class="ln-then" role="list"><span class="ln-then-l">'+esc(t("then"))+'</span>'
      +then.map(n=>'<span class="ln-chip" role="listitem">'+esc(n)+'</span>').join('<span class="ln-sep">' + esc(LN_DOT) + '</span>')+'</div>' : "")
    +'</div>';
}
function lanesHtml(st){
  const back=String(t("{KEY} back to the replies")).split("{KEY}");
  const head='<div class="ln-head"><span class="ln-hint">'+esc(back[0]||"")+'<kbd>'+esc(formatActionChord("lanes"))+'</kbd>'
    +esc(back.slice(1).join("{KEY}"))+'</span></div>';
  const m=st.nowCard;
  if(!m) return head+'<p class="ln-empty">'+esc(t("The last reply sent appears here, with what can follow it"))+'</p>';
  const slot=catSlot(m.c), l=cardLang(m), blocks=parts(m,l).length;
  let blk="";
  for(let i=0;i<blocks;i++) blk+='<div class="txt ln-blk" role="button" data-b="'+i+'">'+escFilled(laneBody(m,i))+'</div>';
  const rows=st.rows.map((r,i)=>laneRowHtml(st,r,i)).join("");
  return head+'<div class="ln-cols">'
    +'<div class="ln-h ln-h-now">'+esc(t("Now"))+'</div><div class="ln-h ln-h-next">'+esc(t("Next"))+'</div>'
    +'<div class="card ln-now"'+(slot>=0 ? ' data-ec="'+slot+'"' : "")+'><div class="chead">'+laneTitleHtml(m)+laneWhen(st.last)+'</div>'+blk+'</div>'
    +'<div class="ln-next">'+rows+'</div>'
    +'<svg class="ln-wires" aria-hidden="true"></svg></div>';
}
/* The threads, once the lanes are laid out. From the reply now's text, one port for each reply that can
   follow, spaced up to 20px, the wire ending in an arrow at that reply's title. Solid for the card's own
   list, dashed for what was learnt. */
function drawWires(){
  const el=lanesEl(), cols=el && el.querySelector(".ln-cols"), svg=cols && cols.querySelector(".ln-wires");
  if(!svg) return;
  const o=cols.getBoundingClientRect();
  const at=r=>({l:r.left-o.left, t:r.top-o.top, r:r.right-o.left, b:r.bottom-o.top, y:(r.top+r.bottom)/2-o.top});
  const now=cols.querySelector(".ln-now");
  if(!now) return;
  let d="", arrows="", ports="";
  const arrow=(x,y)=>{ arrows+='<path class="ln-arrow" d="M'+(x-1)+" "+y+'l-9 -4.5v9z"/>'; };
  const port=(x,y)=>{ ports+='<circle class="ln-dot" cx="'+x+'" cy="'+y+'" r="6"/>'; };
  const slab=now.querySelector(".txt")||now, n=at(slab.getBoundingClientRect());
  const rows=[...cols.querySelectorAll(".ln-row")];
  rows.forEach((row,i)=>{
    const rh=row.querySelector(".chead");
    if(!rh) return;
    const b=at(rh.getBoundingClientRect()), x1=b.l-2, y1=b.y;
    const y0=n.t+20+i*Math.min(20, Math.max(0,(n.b-n.t-40))/Math.max(1,rows.length-1)), x0=n.r;
    const dx=Math.max(40,(x1-x0)*.55);
    d+='<path class="ln-w'+(row.hasAttribute("data-learnt")?" ln-w-learnt":"")+'" d="M'+x0+" "+y0+"C"+(x0+dx)+" "+y0+" "+(x1-dx)+" "+y1+" "+(x1-7)+" "+y1+'"/>';
    arrow(x1, y1);
    port(x0, y0);
  });
  svg.setAttribute("width", String(cols.scrollWidth));
  svg.setAttribute("height", String(cols.scrollHeight));
  svg.innerHTML=d+arrows+ports;
}
/* THE WALK, after a step: what was Now fades where it stands, the reply chosen travels from its row into Now, and
   what can follow fans in once it lands. The copy is already made; the next step or redraw ends it at once. */
let walkRuns=[], walkGhost=null, walkT=0;
const WALK_FAN_MS=50, WALK_FAN_MAX=4;
function finishWalk(){
  clearTimeout(walkT); walkT=0;
  walkRuns.forEach(a=>{ try{ a.finish(); }catch(_){} });
  walkRuns=[];
  if(walkGhost){ walkGhost.remove(); walkGhost=null; }
}
// Read before the redraw: the Now that is leaving, and the row of the reply arriving, or null where nothing walks.
function walkFrom(el, id){
  const now=el.querySelector(".ln-now");
  if(!now || mgReduceMotion()) return null;
  const row=el.querySelector('.ln-row[data-to="'+cssEsc(id)+'"]');
  return {now:now, at:now.getBoundingClientRect(), row:row ? row.getBoundingClientRect() : null};
}
function walkTo(el, was, say){
  const cols=el.querySelector(".ln-cols"), now=cols && cols.querySelector(".ln-now");
  if(!now) return false;
  // READ every place, then WRITE every animation.
  const o=cols.getBoundingClientRect(), n=now.getBoundingClientRect(), a=was.at, r=was.row;
  const fan=[...cols.querySelectorAll(".ln-next > *")], wires=cols.querySelector(".ln-wires");
  const travel={duration:M_MS.travel, easing:E_SPRING_OK ? E_SPRING : E_EASE};
  const run=(e,k,t)=>{ walkRuns.push(e.animate(k,t)); };
  const g=walkGhost=was.now;
  g.className=g.className.replace(/\bln-now\b/,"ln-ghost");
  g.setAttribute("style","left:"+(a.left-o.left)+"px;top:"+(a.top-o.top)+"px;width:"+a.width+"px");
  g.setAttribute("aria-hidden","true"); g.inert=true;
  cols.appendChild(g);
  run(g, [{opacity:1},{opacity:0}], Object.assign({fill:"forwards"}, travel));
  run(now, r ? [{transformOrigin:"0 0",transform:"translate("+Math.round(r.left-n.left)+"px,"+Math.round(r.top-n.top)+"px) scale("+(r.width/n.width)+","+(r.height/n.height)+")"},{transformOrigin:"0 0",transform:"none"}]
    : [{opacity:0,transform:"translateY(8px) scale(.985)"},{opacity:1,transform:"none"}], travel);
  fan.forEach((e,i)=>run(e, [{opacity:0,transform:"translateX(-14px)"},{opacity:1,transform:"none"}],
    {duration:M_MS.move, delay:M_MS.travel+WALK_FAN_MS*Math.min(i,WALK_FAN_MAX), easing:E_EASE, fill:"backwards"}));
  if(wires) run(wires, [{opacity:0},{opacity:1}], {duration:M_MS.reveal, delay:M_MS.travel, easing:E_EASE, fill:"backwards"});
  eKickPump();
  walkT=setTimeout(()=>{ walkT=0; finishWalk(); say(); }, M_MS.travel+WALK_FAN_MS*WALK_FAN_MAX+M_MS.move);
  return true;
}
// What the step leaves to choose from, said once it lands; the toast has already named the reply.
function laneStepWords(n){
  return t("To choose from next: {N}.").replace("{N}",String(n));
}
function drawLanes(arrived){
  const el=lanesEl();
  if(!el || !lanesOn) return;
  const st=laneState(), html=lanesHtml(st);
  // Drawn again whenever what is shown would differ: any change of what a reply is filled with shows in the drawing itself.
  if(html===laneKey && arrived!==true) return;
  finishWalk();
  const was=arrived===true && st.nowCard ? walkFrom(el, String(st.nowCard.id)) : null;
  if(html!==laneKey) laneMark=-1;
  laneKey=html; laneRows=st.rows; laneFrom=st.nowCard ? String(st.nowCard.id) : null;
  const opening=laneFresh;
  el.innerHTML='<div class="ln-wrap'+(laneFresh?" ln-open":"")+(arrived===true&&!was?" ln-step":"")+'">'+html+'</div>';
  laneFresh=false;
  el.hidden=false;
  el.setAttribute("role","region");
  el.setAttribute("aria-label", t("This conversation"));
  markCutText(el);
  paintLaneMark();
  drawWires();
  if(arrived===true && st.nowCard){
    const say=()=>{ if(st.rows.length) sayLive(laneStepWords(st.rows.length)); };
    if(!was || !walkTo(el, was, say)) say();
  }
  // Opened, or a step taken, the reply now is brought into view where the page was scrolled past it.
  const nowEl=(opening || arrived===true) && el.querySelector(".ln-now");
  if(nowEl && nowEl.scrollIntoView) try{ nowEl.scrollIntoView({block:"nearest"}); }catch(_){}
}
// The mark is a class on the drawing and never part of it, so moving it draws nothing again.
function paintLaneMark(){
  const el=lanesEl(), rows=el ? [...el.querySelectorAll(".ln-row")] : [];
  rows.forEach((r,k)=>{ r.classList.toggle("on", k===laneMark); const x=r.querySelector(".ln-txt"); if(x) x.classList.toggle("sel", k===laneMark); });
  return rows;
}
// The mark walks the replies that can follow, and Enter copies the marked one.
function laneMarkTo(i){
  const el=lanesEl(), rows=el ? [...el.querySelectorAll(".ln-row")] : [];
  if(!rows.length) return false;
  laneMark=Math.max(0, Math.min(rows.length-1, i));
  paintLaneMark();
  try{ rows[laneMark].scrollIntoView({block:"nearest"}); }catch(_){}
  return true;
}
function laneRowEl(k){ const el=lanesEl(); return el ? el.querySelector('.ln-row[data-k="'+k+'"]') : null; }
/** A copy from the lanes, by place: the question for its fields hangs from that reply. */
function laneCopy(k, other, part){
  const r=laneRows[k];
  if(!r) return false;
  const b=part!=null ? part|0 : 0;
  const el=laneRowEl(k);
  const anchor=el ? (el.querySelector('.ln-txt[data-b="'+b+'"]')||el) : null;
  copyCardPart(r.id, b, anchor, other);
  return true;
}
/** The main screen's keys while the lanes show: they walk and copy the replies here, and those that would
 *  act on the hidden cards do nothing. Undefined for a key the lanes leave alone. */
function lanesShortcut(id){
  if(id==="navUp"||id==="navDown"){ laneMarkTo(laneMark<0 ? (id==="navDown" ? 0 : 1e9) : laneMark+(id==="navDown"?1:-1)); return true; }
  if(id==="markTop"||id==="markBottom"){ laneMarkTo(id==="markTop" ? 0 : 1e9); return true; }
  if(id==="copy"||id==="copyOther"){
    if(laneMark<0){ laneMarkTo(0); return true; }
    laneCopy(laneMark, id==="copyOther");
    return true;
  }
  if(/^nextCopy[1-4]$/.test(id)) return laneCopy(+id.slice(8)-1);
  if(/^navPill/.test(id)) return true;
  return undefined;
}

function wireLanes(){
  const el=lanesEl(), fab=$("#nextFab");
  if(!el) return;
  watchNextDock(arrived=>{ if(lanesOn) drawLanes(arrived); });
  /* A pointer's click leaves the button unfocused, or Enter and Space would press it again in place of
     copying and switching; a keyboard's press keeps its focus. */
  if(fab) fab.addEventListener("click", e=>{ toggleLanes(); if(e && e.detail>0 && fab.blur) fab.blur(); });
  el.addEventListener("click", e=>{
    const at=e.target;
    if(!at || !at.closest || !el.contains(at)) return;
    const blk=at.closest(".ln-blk");
    if(blk){ if(laneFrom!=null) copyCardPart(laneFrom, +blk.dataset.b, blk); return; }
    // A press anywhere on a reply that can follow copies it, its block where a block was pressed.
    const row=at.closest(".ln-row"), txt=at.closest(".ln-txt");
    if(row) laneCopy(+row.dataset.k, false, txt && txt.dataset.b!=null ? +txt.dataset.b : 0);
  });
  // Typing in the search box is a search of the whole catalog, which the cards show.
  if(intentEl) intentEl.addEventListener("input", ()=>{ if(lanesOn && !screenOn && String(intentEl.value||"")) toggleLanes(false); });
  // drawWires once the retreat class has gone: drawLanes already drew at the final top.
  if(typeof ResizeObserver==="function"){ laneRO=new ResizeObserver(()=>{ if(lanesOn && !document.body.classList.contains("e-pills-retreat")) drawWires(); }); laneRO.observe(el); }
}

export {
  lanesOpen,
  lanesPageScroller,
  lanesKeyFree,
  lanesKey,
  toggleLanes,
  lanesShortcut,
  wireLanes
};
