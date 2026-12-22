import { mgReduceMotion, M_MS } from "./motion.js";
import { ICON_LINT_WARNING } from "./icons.js";
import { esc } from "./esc.js";

/* THE STATUS TEXT: words over the foot of the page, with no bar and no press. An event, which is something the desk did by
   itself, comes in on the surface tier, stays STX_MS and goes out the same way; a problem stays until its owner clears it,
   and an event takes the line above it. The text takes no pointer, so the pointer over an event is read from its place. A
   caller hands over words already translated. The signature is the credit at the program's opening: it takes the event's place
   for STX_MS, a little dimmer, and any news, event or problem, replaces it for good. */
const STX_MS=6000;
let evTimer=0, evOut=0, evText="", held=false, px=-1, py=-1, wired=false, sig=false, signed=false, news=false;
const problems=new Map(), said=new Map();
const eventEl=()=>document.getElementById("stxEvent");

/* The pointer's place, kept wherever it goes: an event whose time has run out and whose words it rests on is held. */
function overEvent(){
  const el=eventEl();
  if(!el || px<0) return false;
  const r=el.getBoundingClientRect();
  return !!r.width && px>=r.left-4 && px<=r.right+4 && py>=r.top-4 && py<=r.bottom+4;
}
function wire(){
  if(wired) return;
  wired=true;
  document.addEventListener("pointermove",e=>{
    px=e.clientX; py=e.clientY;
    if(held && !overEvent()) goOut();
  },{passive:true,capture:true});
  document.documentElement.addEventListener("pointerleave",()=>{ px=py=-1; if(held) goOut(); });
  window.addEventListener("resize",place);
}
/* The words end short of the round buttons: they may run on to them and never under them. */
function place(){
  const box=document.getElementById("stx");
  if(!box) return;
  let edge=window.innerWidth||0;
  try{
    const f=document.getElementById("fabStack"), r=f && f.getBoundingClientRect();
    if(r && r.width>0) edge=r.left;
  }catch(e){}
  if(edge>0) box.style.setProperty("--stx-max",Math.max(120,Math.round(edge-20-12))+"px");
}
function goOut(){
  const el=eventEl();
  held=false;
  sig=false;
  if(!el) return;
  el.classList.remove("on");
  clearTimeout(evOut);
  const clear=()=>{ if(!el.classList.contains("on")){ el.textContent=""; evText=""; el.classList.remove("sig"); } };
  if(mgReduceMotion()) clear(); else evOut=setTimeout(clear,M_MS.surface+40);
}
function expire(){
  evTimer=0;
  if(!sig && overEvent()){ held=true; return; }
  goOut();
}
/* The same event again restarts the clock and does not blink; a different one takes the line at once. */
function statusEvent(m){
  const el=eventEl();
  m=String(m||"");
  if(!el || !m) return;
  wire();
  place();
  clearTimeout(evOut);
  held=false;
  news=true;
  sig=false;
  if(el.classList.contains("sig")) el.classList.remove("sig");
  if(!el.classList.contains("on") || evText!==m){
    el.textContent=m;
    evText=m;
  }
  if(!el.classList.contains("on")){
    void el.offsetWidth;
    el.classList.add("on");
  }
  clearTimeout(evTimer);
  evTimer=setTimeout(expire,STX_MS);
}
/* Runs `fn` once no launch cover stands over the page: at once where none does, else as the cover leaves. */
function whenUncovered(fn){
  const covered=()=>!!document.querySelector(".e-launch-veil");
  if(!covered() || !document.body){ fn(); return; }
  const mo=new MutationObserver(()=>{ if(!covered()){ mo.disconnect(); fn(); } });
  mo.observe(document.body,{childList:true});
}
/* The credit at opening: words already translated, and the parts of them that stand in bold. Once, and not at all after news.
   Its six seconds start when the launch cover lifts, so they are seen whole; news told meanwhile keeps the place. */
function statusSignature(m,bold){
  const el=eventEl();
  m=String(m||"");
  if(!el || !m || signed || news) return;
  signed=true;
  whenUncovered(()=>show(el,m,bold));
}
function show(el,m,bold){
  if(news) return;
  wire();
  place();
  sig=true;
  clearTimeout(evOut);
  held=false;
  el.textContent="";
  let rest=m;
  while(rest){
    let at=-1, len=0;
    (bold||[]).forEach(b=>{ const i=b ? rest.indexOf(b) : -1; if(i>=0 && (at<0 || i<at)){ at=i; len=b.length; } });
    if(at<0){ el.appendChild(document.createTextNode(rest)); break; }
    if(at) el.appendChild(document.createTextNode(rest.slice(0,at)));
    const b=document.createElement("b");
    b.textContent=rest.slice(at,at+len);
    el.appendChild(b);
    rest=rest.slice(at+len);
  }
  evText=m;
  el.classList.add("sig");
  void el.offsetWidth;
  el.classList.add("on");
  clearTimeout(evTimer);
  evTimer=setTimeout(expire,STX_MS);
}
/* The same words in the live region the marks use, drawn nowhere: what a problem with no bubble of its own is heard by. */
function hear(m){
  const el=document.getElementById("eSay");
  if(!el) return;
  el.textContent="";
  el.textContent=m;
}
/* A problem keeps its line under its key until it is cleared with no words. Every problem is spoken: `route` is "bubble" where
   a bubble has said these words already, and any other value, or none, has them heard once through eSay, so no problem
   stands on screen in silence. */
function statusProblem(key,m,route){
  const box=document.getElementById("stxProblems");
  if(!box) return;
  m=String(m||"");
  let el=problems.get(key);
  if(!m){
    if(el){ el.remove(); problems.delete(key); }
    said.delete(key);
    return;
  }
  if(sig){ clearTimeout(evTimer); goOut(); }
  news=true;
  if(route!=="bubble" && said.get(key)!==m) hear(m);
  said.set(key,m);
  wire();
  place();
  if(!el){
    el=document.createElement("div");
    el.className="stx-bad";
    problems.set(key,el);
    box.appendChild(el);
  }
  el.innerHTML=ICON_LINT_WARNING+"<span>"+esc(m)+"</span>";
}

export {
  place as statusPlace,
  statusEvent,
  statusSignature,
  statusProblem
};
