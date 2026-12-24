/* THE BUBBLE, one shape for every notice the program hangs off a control: a filled panel with a
   pointer on the edge that faces its target. The tour's card, a card's note, the catalog offer and
   the name question wear it - one idiom by construction rather than by resemblance,
   so the placement lives here instead of once in the tour and again in a copy of it.
   Imports nothing, so it can never join a cycle - and A SECOND PROGRAM IMPORTS THIS FILE from a
   pinned commit, so that has become a contract rather than a convenience: an import added here
   is one that program must be able to resolve. Its dress is engine/bubble.css, the marked span
   of src/template.html. */
const BUB={
  gap:10,        // between the target's edge and the pointer's point
  margin:12,     // and the least the bubble ever comes to the screen's edge
  tip:12,        // the pointer is a square of this, turned 45 degrees
  corner:22      // and never sits nearer the bubble's own corner than this
};
/* BELOW IF IT FITS, ELSE ABOVE, ELSE BESIDE, ELSE OVER IT WITH NO POINTER. `prefer` moves its
   own side to the front and leaves the rest in order, so every bubble on screen degrades the
   same way as the window shrinks - which is what makes this one rule rather than four. */
const BUB_ORDER={
  below:["below","above","right","left"],
  above:["above","below","right","left"],
  right:["right","left","below","above"],
  left:["left","right","below","above"]
};
const bubClamp=(v,a,b)=>Math.max(a,Math.min(b,v));
/* A BUBBLE THAT IS ONLY AS WIDE AS ITS TEXT NEEDS: a dress that sets --bub-fit to 1 gives the width asked for as a ceiling,
   and the box then closes on the widest line the text came to, or on the widest row of buttons if that is wider, so the lines
   of a balanced paragraph end where the box does. A dress that sets nothing keeps the width asked for, as before. */
function bubFits(el){
  try{ return getComputedStyle(el).getPropertyValue("--bub-fit").trim()==="1"; }catch(e){ return false; }
}
function bubFit(el){
  el.style.width="";
  const cs=getComputedStyle(el), natural=el.offsetWidth, tall=el.offsetHeight;
  if(!natural || typeof document.createRange!=="function") return;
  const k=el.getBoundingClientRect().width/natural||1;
  let edge=parseFloat(cs.paddingLeft)+parseFloat(cs.paddingRight)+parseFloat(cs.borderLeftWidth)+parseFloat(cs.borderRightWidth);
  /* A scrolled part's scrollbar takes width from its lines, so the box must not close over it. */
  let bar=0;
  for(const c of el.querySelectorAll("*")) if(c.scrollHeight>c.clientHeight+1) bar=Math.max(bar,c.offsetWidth-c.clientWidth||0);
  edge+=bar;
  /* A block's lines are its text nodes' rects summed along each line, so an inline <b> inside a sentence adds to its line. */
  const blocks=new Map(), walk=document.createTreeWalker(el,4);
  for(let n=walk.nextNode(); n; n=walk.nextNode()){
    const at=n.parentNode;
    if(!n.nodeValue.trim() || !at || at.closest("button,input,textarea,.bub-tip")) continue;
    const owner=at.closest("p,h3,li,small,div"), r=document.createRange();
    r.selectNodeContents(n);
    if(!blocks.has(owner)) blocks.set(owner,new Map());
    const lines=blocks.get(owner);
    for(const q of r.getClientRects()){ const top=Math.round(q.top); lines.set(top,(lines.get(top)||0)+q.width); }
  }
  let widest=0;
  blocks.forEach(lines=>lines.forEach(w=>{ widest=Math.max(widest,w/k); }));
  /* A row of buttons is kept on one line. */
  const rows=new Set();
  el.querySelectorAll("button").forEach(b=>{ if(b.parentNode) rows.add(b.parentNode); });
  rows.forEach(p=>{
    const gap=parseFloat(getComputedStyle(p).columnGap)||0, bs=[...p.children].filter(c=>c.tagName==="BUTTON");
    widest=Math.max(widest, bs.reduce((s,b)=>s+b.offsetWidth,0)+gap*Math.max(0,bs.length-1));
  });
  if(!(widest>0 && Math.ceil(widest+edge)+1<natural)) return;
  el.style.width=(Math.ceil(widest+edge)+1)+"px";
  /* A bubble that does not hold its shape narrower (a row of text and buttons, a control pushed out, a line more) keeps the width it had. */
  const box=el.getBoundingClientRect();
  const out=[...el.querySelectorAll("button,input,textarea,select")].some(c=>{ const r=c.getBoundingClientRect(); return r.width>0 && r.right>box.right+0.5; });
  if(out || el.offsetHeight>tall || el.scrollWidth>el.clientWidth+1) el.style.width="";
}
/** Places `el` against `target` {top,left,width,height}, viewport coordinates, and says what it
 *  did. The pointer is a child element created on first use, so no caller owns markup for it.
 *  @returns {{side:string,top:number,left:number,tip:number|null,width:number,height:number}} */
function placeBubble(el, target, opts){
  opts=opts||{};
  const gap=opts.gap==null?BUB.gap:opts.gap, m=BUB.margin;
  const vw=innerWidth, vh=innerHeight;
  let tip=el.querySelector(":scope > .bub-tip");
  if(!tip){
    tip=document.createElement("i");
    tip.className="bub-tip"; tip.setAttribute("aria-hidden","true");
    el.appendChild(tip);
  }
  const fit=bubFits(el);
  if(opts.width){ if(fit){ el.style.maxWidth=Math.min(opts.width, vw-m*2)+"px"; el.style.width=""; } else el.style.width=Math.min(opts.width, vw-m*2)+"px"; }
  if(fit) bubFit(el);
  const w=el.offsetWidth, h=el.offsetHeight;
  const x=target.left, y=target.top, tw=target.width, th=target.height;
  const cx=x+tw/2, cy=y+th/2;
  const fits={
    below:y+th+gap+h<vh-m,
    above:y-gap-h>m,
    right:x+tw+gap+w<vw-m,
    left:x-gap-w>m
  };
  const side=(BUB_ORDER[opts.prefer]||BUB_ORDER.below).find(s=>fits[s])||"none";
  /* The pointer is centred on the target and then held off the corners, so a bubble clamped
     against the screen's edge still points AT the thing rather than out of its own corner. */
  let top, left, tx=null, ty=null;
  if(side==="below"||side==="above"){
    top=side==="below" ? y+th+gap : y-gap-h;
    left=bubClamp(cx-w/2, m, Math.max(m, vw-w-m));
    tx=bubClamp(cx-left, BUB.corner, Math.max(BUB.corner, w-BUB.corner));
  } else if(side==="right"||side==="left"){
    left=side==="right" ? x+tw+gap : x-gap-w;
    top=bubClamp(cy-h/2, m, Math.max(m, vh-h-m));
    ty=bubClamp(cy-top, BUB.corner, Math.max(BUB.corner, h-BUB.corner));
  } else {
    top=bubClamp(cy-h/2, m, Math.max(m, vh-h-m));
    left=bubClamp(cx-w/2, m, Math.max(m, vw-w-m));
  }
  el.style.top=top+"px"; el.style.left=left+"px";
  el.style.right="auto"; el.style.bottom="auto";
  el.setAttribute("data-side", side);
  /* Offset along ONE axis only; the other is cleared so the class for the side keeps it pinned
     to the edge. Half the square back, because the offset names the point, not its box. */
  tip.style.left = tx==null ? "" : (tx-BUB.tip/2)+"px";
  tip.style.top  = ty==null ? "" : (ty-BUB.tip/2)+"px";
  return {side:side, top:top, left:left, tip:tx==null?ty:tx, width:w, height:h};
}
/* A BUBBLE BELONGS TO THE VIEW ITS CONTROL IS IN: the screen in front (and its section), the conversation whose cards the list shows,
   or the open editor. A control in the window's own chrome belongs to the window and its bubbles stay. */
const BUB_HOSTS="#screenHost,#modal,#list";
const BUB_LOST_MS=350;
const BUB_HUNG=new WeakMap();
function bubViewKey(host){
  if(host==="modal"){ const m=document.getElementById("modal"); return m && !m.hidden ? "open" : "shut"; }
  const on=document.querySelector("#tabsBar .tab.on");
  const tab=on ? (on.getAttribute("data-sid") ? "s:"+on.getAttribute("data-sid") : "t:"+(on.getAttribute("data-tid")||"")) : "";
  if(host!=="screenHost") return tab;
  const sec=document.querySelector("#screenHost .sx-sec.on");
  return tab+"|"+(sec ? sec.textContent.trim() : "");
}
/* HUNG FROM ITS ORIGIN FOR AS LONG AS IT STANDS: `origin` (an element, or a function answering one) is asked again
   at every placing, since a repaint replaces the control. Where it answers nothing the bubble stays where it last
   stood, or at its own resting place if it never stood anywhere; while the control is scrolled out of the window it
   rests there too, so it is never hung off screen, and hangs again when the control comes back. Call it once `el` is
   in the document; a second call for the same `el` takes the first one's place. */
function hangBubble(el, origin, opts){
  if(!el || !el.isConnected) return ()=>{};
  const was=BUB_HUNG.get(el);
  if(was) was();
  /* `opts.leave` is the bubble's own Cancel, called once when its view changes or its control stays gone past a repaint. */
  const leave=opts && typeof opts.leave==="function" ? opts.leave : null;
  let raf=0, placed=false, home=null, lostAt=0, timer=0;
  const find=()=>{
    let o=null;
    try{ o=typeof origin==="function" ? origin() : origin; }catch(e){ o=null; }
    return o && o.isConnected ? o : null;
  };
  const box=()=>{
    const o=find();
    if(!o) return null;
    const r=o.getBoundingClientRect();
    return (r.width || r.height) ? r : null;
  };
  const on=typeof addEventListener==="function" && typeof removeEventListener==="function";
  /* A control that slides into place moves with no change to the page an observer sees: its transition's end asks again. */
  const ENDS=["resize","scroll","transitionend","animationend"];
  const drop=()=>{
    mo.disconnect();
    if(on) ENDS.forEach(n=>removeEventListener(n, again, {capture:true}));
    if(raf) cancelAnimationFrame(raf); raf=0;
    if(timer) clearTimeout(timer); timer=0;
    if(BUB_HUNG.get(el)===drop) BUB_HUNG.delete(el);
  };
  const gone=()=>{
    const o=find();
    if(!home){
      if(!o) return false;
      const h=o.closest ? o.closest(BUB_HOSTS) : null;
      home=h ? {host:h.id, key:bubViewKey(h.id)} : {host:"", key:""};
    }
    if(!home.host) return false;
    if(bubViewKey(home.host)!==home.key) return true; /* plant:bubble-view-left */
    const r=o ? o.getBoundingClientRect() : null;
    if(r && (r.width || r.height)){ lostAt=0; return false; }
    const now=Date.now();
    if(!lostAt) lostAt=now;
    if(now-lostAt>=BUB_LOST_MS) return true; /* plant:bubble-control-lost */
    if(!timer && typeof setTimeout==="function") timer=setTimeout(()=>{ timer=0; again(); }, BUB_LOST_MS-(now-lostAt)+30);
    return false;
  };
  const place=()=>{
    raf=0;
    if(!el.isConnected){ drop(); return; }
    if(leave && gone()){ drop(); leave(); return; }
    const r=box();
    const away=!!r && (r.bottom<=0 || r.right<=0 || r.top>=innerHeight || r.left>=innerWidth);
    if(!r && placed) return;
    if(!r || away){
      el.setAttribute("data-side","none");
      el.style.top=el.style.left=el.style.right=el.style.bottom="";
      placed=false;
      return;
    }
    placeBubble(el, {top:r.top, left:r.left, width:r.width, height:r.height}, opts);
    placed=true;
  };
  const again=()=>{ if(!raf && typeof requestAnimationFrame==="function") raf=requestAnimationFrame(place); };
  const mo=typeof MutationObserver!=="function" ? {observe(){}, disconnect(){}} : new MutationObserver(rs=>{
    if(!el.isConnected){ drop(); return; }
    if(!rs.every(m=>el.contains(m.target))) again();
  });
  if(document.body) mo.observe(document.body, {subtree:true, childList:true, attributes:true, attributeFilter:["hidden","open","class","style"]});
  if(on) ENDS.forEach(n=>addEventListener(n, again, {passive:true, capture:true}));
  BUB_HUNG.set(el, drop);
  place();
  return drop;
}
export {
  placeBubble,
  hangBubble
};
