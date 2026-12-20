/* THE FIFTH, TURNING: x = sin(3s + phi), y = sin(2s). phi starts at the standard figure and advances
   at 2 pi times a 0.007 Hz detune, one step per frame and each step capped, so a window that was
   hidden resumes where it stopped. Under either quiet switch nothing moves and every mark is the
   standard figure. A SECOND PROGRAM IMPORTS THIS FILE from a pinned commit for its clock, so it imports nothing. */

const FIFTH_PHI0=Math.PI/4, FIFTH_W0=2*Math.PI*0.007, FIFTH_MAX_DT=1/30, FIFTH_PAINT_MS=50;
const FIFTH_A=96, FIFTH_R=10, FIFTH_SPACING=0.6, FIFTH_FINE=4000, FIFTH_INK=150, FIFTH_BOX=256;
const FIFTH_T0=3*Math.PI/4, FIFTH_T1=7*Math.PI/4;

/* The standard figure retraces itself between its two turning points, so one pass of it is the
   whole mark; at any other phase the second half of the loop is that pass mirrored across x. */
function fifthPass(phi){
  const fine=[];
  for(let i=0;i<=FIFTH_FINE;i++){
    const t=FIFTH_T0+(FIFTH_T1-FIFTH_T0)*i/FIFTH_FINE;
    fine.push([128+FIFTH_A*Math.sin(3*t+phi), 128+FIFTH_A*Math.sin(2*t), t]);
  }
  const out=[fine[0]]; let acc=0;
  for(let i=1;i<fine.length;i++){
    acc+=Math.hypot(fine[i][0]-fine[i-1][0], fine[i][1]-fine[i-1][1]);
    if(acc>=FIFTH_R*FIFTH_SPACING){ out.push(fine[i]); acc=0; }
  }
  out.push(fine[fine.length-1]);
  return out;
}
// The standard figure's fit into the box, taken once and kept for every phase.
let fifthFitStd=null;
function fifthFit(){
  if(fifthFitStd) return fifthFitStd;
  const c=fifthPass(FIFTH_PHI0), r=FIFTH_R;
  const x1=Math.min(...c.map(p=>p[0]-r)), x2=Math.max(...c.map(p=>p[0]+r));
  const y1=Math.min(...c.map(p=>p[1]-r)), y2=Math.max(...c.map(p=>p[1]+r));
  const k=FIFTH_INK/Math.max(x2-x1,y2-y1);
  return fifthFitStd={k:k, ox:FIFTH_BOX/2-k*(x1+x2)/2, oy:FIFTH_BOX/2-k*(y1+y2)/2};
}
const fifthF2=v=>(Math.round(v*100)/100).toFixed(2).replace(/\.?0+$/,"");
/* The line's centreline at a phase, in the header's own box: Hermite cubics through the pass from the
   figure's own derivatives, open at the standard phase and closed by the mirrored pass at any other.
   Stroked at 2 fifthRadius() with round ends and joins, it paints the mark's one smooth line. */
function fifthLinePath(phi){
  const f=fifthFit(), pass=fifthPass(phi), n=pass.length, closed=Math.abs(phi-FIFTH_PHI0)>1e-9;
  const pt=(p,m)=>[(m ? FIFTH_BOX-p[0] : p[0])*f.k+f.ox, p[1]*f.k+f.oy];
  const vel=(t,m)=>[(m ? -3 : 3)*FIFTH_A*Math.cos(3*t+phi)*f.k, 2*FIFTH_A*Math.cos(2*t)*f.k];
  const seq=pass.map(p=>[p,false]);
  if(closed) for(let i=1;i<n;i++) seq.push([pass[i],true]);
  let d="M"+pt(seq[0][0],false).map(fifthF2).join(" ");
  for(let i=1;i<seq.length;i++){
    const a=seq[i-1], b=seq[i], dt=(b[0][2]-a[0][2]+Math.PI)%Math.PI;
    const p0=pt(a[0],a[1]), p1=pt(b[0],b[1]), v0=vel(a[0][2],a[1]), v1=vel(b[0][2],b[1]);
    d+="C"+[p0[0]+v0[0]*dt/3, p0[1]+v0[1]*dt/3, p1[0]-v1[0]*dt/3, p1[1]-v1[1]*dt/3, p1[0], p1[1]].map(fifthF2).join(" ");
  }
  return closed ? d+"Z" : d;
}
/* THE BAND AT A PHASE, for marks drawn in dots: the centres of the pass and its mirror, in the
   header's box, both halves of the loop whatever the phase (at the standard one they lie on one another).
   Each carries its depth, z from -1 (far) to 1 (near): the figure is the shadow of a curve on a turning
   cylinder, so the pass is at cos(3t + phi) and its mirror, half a turn on, at the opposite. */
function fifthBand(phi){
  const f=fifthFit(), pass=fifthPass(phi), out=[];
  pass.forEach(p=>{
    const z=Math.cos(3*p[2]+phi);
    out.push([p[0]*f.k+f.ox, p[1]*f.k+f.oy, z]);
    out.push([(FIFTH_BOX-p[0])*f.k+f.ox, p[1]*f.k+f.oy, -z]);
  });
  return out;
}
// The discs' radius in the header's box.
function fifthRadius(){ return FIFTH_R*fifthFit().k; }
// Light by depth, never gone: the far pass is FIFTH_FAR of the near one, eased between.
const FIFTH_FAR=0.6;
function fifthLight(z){
  const u=z*0.5+0.5;
  return FIFTH_FAR+(1-FIFTH_FAR)*u*u*(3-2*u);
}
/* THE TURNING LINE'S LIGHT, as the app icon paints it: the far pass at FIFTH_TURN_FAR of the near one, eased. The line's
   pieces between the band's centres, each [x1, y1, x2, y2, z], far first, so a piece painted later is nearer. */
const FIFTH_TURN_FAR=0.4;
function fifthTurnLight(z){
  const u=z*0.5+0.5;
  return FIFTH_TURN_FAR+(1-FIFTH_TURN_FAR)*u*u*(3-2*u);
}
function fifthPieces(phi){
  const b=fifthBand(phi), out=[];
  for(let i=2;i<b.length;i++){
    const p=b[i-2], q=b[i];
    out.push([p[0], p[1], q[0], q[1], (p[2]+q[2])/2]);
  }
  return out.sort((a,c)=>a[4]-c[4]);
}

/* THE BAND LAID ON A LATTICE: lat={x0,y0,step,nx,ny} is a grid of dots, `to` maps the header's box into the
   grid's units in place, rad is the disc radius in those units. Writes into out (nx*ny, row by row) each
   dot's light, 0 to 1: a dot inside a disc is lit by its pass's depth, fading over `feather` at the rim,
   and where passes cross the nearer one wins. A dot is lit when and only when it is inside the band, so
   the band is solid and even at every phase and the dots lit follow its area. */
function fifthLay(phi, to, rad, feather, lat, out){
  out.fill(0);
  const o=[0,0];
  fifthBand(phi).forEach(p=>{
    o[0]=p[0]; o[1]=p[1]; to(o);
    const lum=fifthLight(p[2]);
    const i0=Math.max(0,Math.ceil((o[0]-rad-lat.x0)/lat.step)), i1=Math.min(lat.nx-1,Math.floor((o[0]+rad-lat.x0)/lat.step));
    const j0=Math.max(0,Math.ceil((o[1]-rad-lat.y0)/lat.step)), j1=Math.min(lat.ny-1,Math.floor((o[1]+rad-lat.y0)/lat.step));
    for(let j=j0;j<=j1;j++){
      for(let i=i0;i<=i1;i++){
        const d=Math.hypot(lat.x0+i*lat.step-o[0], lat.y0+j*lat.step-o[1]);
        if(d>=rad) continue;
        const v=Math.min(1,(rad-d)/feather)*lum, k=j*lat.nx+i;
        if(v>out[k]) out[k]=v;
      }
    }
  });
  return out;
}

// ---- the one clock ----
const fifthClock={phi:FIFTH_PHI0, last:null, set:false};
function fifthStep(phi, dt){ return phi+FIFTH_W0*Math.max(0,Math.min(FIFTH_MAX_DT,dt)); }
function fifthTick(ms){
  const c=fifthClock;
  c.phi=fifthStep(c.phi, c.last===null ? 1/60 : (ms-c.last)/1000);
  c.last=ms;
}
function fifthPhase(){ return fifthClock.phi; }
// a phase set from outside is painted on the next frame, not after the repaint's interval
function setFifthPhase(phi){ fifthClock.phi=phi; fifthClock.last=null; fifthClock.set=true; }
function fifthRest(){ fifthClock.phi=FIFTH_PHI0; fifthClock.last=null; }
if(typeof globalThis!=="undefined") globalThis.fifthPhase = fifthPhase;

/* THE HEADER'S MARK STANDS AT THE FIGURE'S OWN SIZE: its path is the line at FIFTH_A and FIFTH_R about the
   box's centre, placed by the svg's viewBox and its group's transform. An unreadable part reads as identity. */
function fifthMarkFrame(svg, g){
  const attr=(n,a)=>(n && typeof n.getAttribute==="function" && n.getAttribute(a))||"";
  const vb=(attr(svg,"viewBox")||"0 0 256 256").trim().split(/[\s,]+/).map(Number);
  const tr=attr(g,"transform");
  const tm=/translate\(\s*([-\d.]+)[\s,]+([-\d.]+)\s*\)/.exec(tr), sm=/scale\(\s*([-\d.]+)\s*\)/.exec(tr);
  return {x0:vb[0]||0, y0:vb[1]||0, w:vb[2]||256, h:vb[3]||256, tx:tm?+tm[1]:0, ty:tm?+tm[2]:0, sc:sm?+sm[1]:1};
}

/* THE TURNING LINE PAINTED, on canvas cv (context ctx) with lc (lx) the same size beside it: the figure's centre at (X, Y)
   and Sx, Sy device pixels to its unit. The line is stroked in ink and takes each pixel's opacity from lx, where the
   pieces are painted far to near in their greys, as the icon and the svg's mask are: the nearer pass wins where they
   cross, with no seam where pieces meet. The header and the opening's landing both paint through this, so the
   hand-over between them changes no pixel. */
function fifthStroke(on, phi, ink, X, Y, Sx, Sy){
  const {cv, ctx, lc, lx}=on, f=fifthFit(), w=2*fifthRadius(), ax=Sx/f.k, ay=Sy/f.k;
  const m=[ax,0,0,ay, X-ax*(128*f.k+f.ox), Y-ay*(128*f.k+f.oy)];
  ctx.setTransform(1,0,0,1,0,0);
  ctx.clearRect(0,0,cv.width,cv.height);
  ctx.setTransform(m[0],m[1],m[2],m[3],m[4],m[5]);
  ctx.lineWidth=w;
  ctx.lineCap="round";
  ctx.lineJoin="round";
  ctx.strokeStyle=ink;
  ctx.stroke(new Path2D(fifthLinePath(phi)));
  // a wider pass under the exact one, so the rim takes its own pass's light and not the black around it
  lx.setTransform(1,0,0,1,0,0);
  lx.fillStyle="#000";
  lx.fillRect(0,0,lc.width,lc.height);
  lx.setTransform(m[0],m[1],m[2],m[3],m[4],m[5]);
  lx.lineCap="round";
  const pieces=fifthPieces(phi);
  [w+2/m[0], w].forEach(lw=>{
    lx.lineWidth=lw;
    pieces.forEach(p=>{
      const v=Math.round(255*fifthTurnLight(p[4]));
      lx.strokeStyle="rgb("+v+","+v+","+v+")";
      lx.beginPath(); lx.moveTo(p[0],p[1]); lx.lineTo(p[2],p[3]); lx.stroke();
    });
  });
  ctx.setTransform(1,0,0,1,0,0);
  const img=ctx.getImageData(0,0,cv.width,cv.height), lum=lx.getImageData(0,0,lc.width,lc.height).data, px=img.data;
  for(let i=3;i<px.length;i+=4) px[i]=px[i]*lum[i-3]/255;
  ctx.putImageData(img,0,0);
}

/* THE HEADER PAINTS ON A CANVAS. A path's d write marks the shape for layout, and this repaints
   every FIFTH_PAINT_MS for as long as the page is shown. The canvas strokes the turning line in the
   standing path's frame, so a turn and a stand are one size. A node passed in still turns by d. */
function headerPaint(node){
  const tile=node.closest && node.closest(".brand-tile");
  const svg=node.ownerSVGElement || (node.closest && node.closest("svg"));
  const g=node.parentElement;
  if(!tile || !svg || !tile.classList || typeof document.createElement!=="function") return null;
  let cv=tile.querySelector && tile.querySelector("canvas.brand-fifth");
  if(!cv){
    cv=document.createElement("canvas");
    cv.className="brand-fifth";
    cv.setAttribute("aria-hidden","true");
    tile.appendChild(cv);
  }
  const ctx=cv.getContext && cv.getContext("2d",{willReadFrequently:true});
  const lc=document.createElement("canvas"), lx=lc.getContext && lc.getContext("2d",{willReadFrequently:true});
  if(!ctx || !lx || typeof Path2D!=="function") return null;
  const on={cv, ctx, lc, lx};
  const mf=fifthMarkFrame(svg, g);
  const box={w:25, h:25, dpr:1};
  let ink="";
  const readInk=()=>{
    if(typeof getComputedStyle!=="function") return;
    const c=getComputedStyle(tile).color;
    if(c) ink=c;
  };
  // A size read in the repaint is a layout, so the box is taken once and again only when it changes.
  const fit=()=>{
    const dpr=globalThis.devicePixelRatio||1;
    const w0=tile.clientWidth, h0=tile.clientHeight;
    const w=w0>0?w0:box.w, h=h0>0?h0:box.h;
    // A fresh canvas is 300 by 150, so only the bitmap's own size says it is fitted; writing a size clears it.
    box.w=w; box.h=h; box.dpr=dpr;
    // The bitmap is the box as it is painted, edge to edge on whole pixels: a row more or fewer and the mark is squeezed into it.
    const r=typeof tile.getBoundingClientRect==="function" ? tile.getBoundingClientRect() : null;
    const span=(at,size)=>Math.max(1, Math.round((at+size)*dpr)-Math.round(at*dpr));
    const bw=span(r && r.left || 0, w), bh=span(r && r.top || 0, h);
    if(cv.width!==bw) cv.width=bw;
    if(cv.height!==bh) cv.height=bh;
    if(lc.width!==bw) lc.width=bw;
    if(lc.height!==bh) lc.height=bh;
  };
  fit();
  if(typeof ResizeObserver==="function"){
    new ResizeObserver(fit).observe(tile);
    // device-pixel-content-box changes when the ratio does and the CSS box does not. An unknown box throws.
    try{ new ResizeObserver(fit).observe(tile,{box:"device-pixel-content-box"}); }catch(e){}
  }
  return {
    readInk,
    show(phi){
      if(!tile.classList.contains("brand-turning")) tile.classList.add("brand-turning");
      const sx=box.dpr*box.w/mf.w, sy=box.dpr*box.h/mf.h;
      // the figure's centre and unit where the standing path puts them
      fifthStroke(on, phi, ink || "#000", sx*(128*mf.sc+mf.tx-mf.x0), sy*(128*mf.sc+mf.ty-mf.y0), sx*mf.sc, sy*mf.sc);
    },
    hide(){ if(tile.classList.contains("brand-turning")) tile.classList.remove("brand-turning"); }
  };
}
/* THE HEADER'S MARK turns on the page's frames, repainted every FIFTH_PAINT_MS, only while the page
   is shown and no quiet switch is on. The clock ticks on every frame. opts: node, another program's
   path (the header paints itself when none is passed); still(), the quiet switch. */
function wireFifth(opts){
  const o=opts||{}, quiet=o.still||(()=>document.documentElement.classList.contains("e-still"));
  const header=!o.node;
  const node=o.node||document.querySelector(".brand-tile svg path");
  if(!node) return;
  const paint=header ? headerPaint(node) : null;
  if(header && !paint) return;
  const std=node.getAttribute("d");
  let raf=0, painted=-Infinity, stroked=false;
  // A path handed in strokes the centreline while it turns and is the outline it was given when it
  // stands. The header never writes its path.
  const stroke=on=>{
    if(paint || on===stroked) return;
    stroked=on;
    node.setAttribute("fill", on ? "none" : "currentColor");
    node.setAttribute("stroke", on ? "currentColor" : "none");
    if(on){ node.setAttribute("stroke-width", fifthF2(2*fifthRadius())); node.setAttribute("stroke-linecap","round"); node.setAttribute("stroke-linejoin","round"); }
  };
  const frame=ms=>{
    raf=requestAnimationFrame(frame);
    fifthTick(ms);
    if(ms-painted<FIFTH_PAINT_MS && !fifthClock.set) return;
    painted=ms;
    fifthClock.set=false;
    // asked at each repaint too: a switch that flips with no class on the root sends no word here
    if(quiet()){ sync(); return; }
    if(paint) paint.show(fifthPhase());
    else { stroke(true); node.setAttribute("d", fifthLinePath(fifthPhase())); }
  };
  const sync=()=>{
    const still=quiet(), go=!still && !document.hidden;
    if(go && !raf){ fifthClock.last=null; raf=requestAnimationFrame(frame); }
    if(!go && raf){ cancelAnimationFrame(raf); raf=0; }
    if(paint) paint.readInk();
    if(still){
      fifthRest();
      if(paint) paint.hide();
      else { stroke(false); if(node.getAttribute("d")!==std) node.setAttribute("d", std); }
    }
  };
  document.addEventListener("visibilitychange", sync);
  // Band classes land on body. A root watch never sees them, so the ink would stay.
  if(document.body) new MutationObserver(()=>{ if(paint) paint.readInk(); }).observe(document.body,{attributes:true, attributeFilter:["class"]});
  new MutationObserver(()=>{ if(paint) paint.readInk(); sync(); }).observe(document.documentElement,{attributes:true, attributeFilter:["class","data-theme"]});
  // Forced colours set no class. The watches never see the switch, so the ink would stay.
  try{
    const mq=matchMedia("(forced-colors: active)");
    if(mq.addEventListener) mq.addEventListener("change",()=>{ if(paint) paint.readInk(); });
    else if(mq.addListener) mq.addListener(()=>{ if(paint) paint.readInk(); });
  }catch(e){}
  sync();
}

export {
  FIFTH_PHI0,
  fifthBand,
  fifthLinePath,
  fifthLay,
  fifthMarkFrame,
  fifthPhase,
  setFifthPhase,
  fifthRadius,
  fifthStroke,
  wireFifth
};
