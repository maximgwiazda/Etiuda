import { placeBubble } from "./bubble.js";
import { dismissNode } from "./motion.js";
import { t, uiLang } from "./ui-lang.js";
import { esc } from "./esc.js";
import { plBindHtml } from "./pl-bind.js";
import { zForm } from "./polish.js";
import { fill, deskContext } from "./intent-text.js";
import { intentArr, intentCount } from "./content-model.js";
import { intentOrder, intentIsAway } from "./intent-id.js";
import { whoOptions } from "./pack.js";
import { sayLive } from "./tabs.js";
import { agentParts } from "./agent.js";

/* A TOKEN EXPLAINS ITSELF: a chip in the card editor's reply box opens the program's blue bubble, pointing at it, after the
   pointer rests on it or on F1 with the caret in or beside it. It holds nothing to press, so it never takes the focus and typing
   goes on under it; a key, a scroll, a press, Escape or the pointer leaving the chip closes it. It replaces the box's tooltip. */
const TOK_REST_MS=400;
const TOK_NAME=/^([A-Z][A-Z0-9_]*)(?::([^{}]*))?$/;
/* The frame that makes the instrumental read as one, in the TAB's language: content, not interface. */
const TOK_FRAME={en:"help with", pl:"pomoc z"};
/* Where the catalog holds nothing to show: a customer's name, by the tab's language. */
const TOK_FIXED={
  PAX:{en:"Anna", pl:"Anno"}, NAME_VOCATIVE:{en:"Anna", pl:"Anno"}, NAME_GENITIVE:{en:"Anna", pl:"Anny"},
  NAME_NOMINATIVE:{en:"Anna", pl:"Anna"}, NAME:{en:"Anna Nowak", pl:"Anna Nowak"}
};
/* The name customers see on a desk that has none; its initials are what fill() would write for it. */
const TOK_AGENT="Ola";
/* A scenario for a catalog with none in the tab's language; another language has no words of its own and shows no example. */
const TOK_SCENARIO={en:{clause:"booking a seat", topic:"seat booking"}, pl:{clause:"rezerwacją miejsca", topic:"rezerwacja miejsca"}};
function tokSentence(s){
  const w=String(s||"").trim();
  if(!w) return "";
  const c=w.charAt(0).toUpperCase()+w.slice(1);
  return /[.?!]$/.test(c) ? c : c+".";
}
/** What the bubble says for the token `inner` (its name and any words of its own) in the tab's language `L`: the line
 *  `what` (the margin's own hint, so one wording serves both), an example after its lead, and the rule's lines.
 *  `src` answers from the desk: now(raw,L), picked(), first(field,L), role(). */
function tokenLines(inner, L, own, what, src){
  const m=TOK_NAME.exec(String(inner||"")), name=m ? m[1] : String(inner||""), args=m ? m[2] : null;
  const out={name:name, what:tokSentence(what), lead:"", pre:"", words:"", rules:[]};
  const now=()=>src.now("{"+inner+"}",L);
  const fixed=k=>(TOK_FIXED[k] ? (TOK_FIXED[k][L] || TOK_FIXED[k].en) : "");
  if(own){ out.lead=t("In this catalog, for example:"); out.words=now(); }
  else switch(name){
    case "SCENARIO_INSTRUMENTAL":
    case "SCENARIO_NOMINATIVE": {
      const inst=name==="SCENARIO_INSTRUMENTAL";
      const field=inst ? "clause" : "topic";
      let words="";
      if(src.picked()) words=now(); /* plant:tok-chosen */
      if(!words) words=src.first(field,L);
      out.lead=t("In this catalog, for example:");
      if(!words && TOK_SCENARIO[L]){ words=TOK_SCENARIO[L][field]; out.lead=t("For example:"); }
      out.words=words;
      if(words && inst && TOK_FRAME[L]) out.pre=L==="pl" ? TOK_FRAME.pl.replace(/z$/,()=>zForm(words)) : TOK_FRAME[L];
      if(inst && L==="pl") out.rules.push(t("Write a plain z before it in Polish; Etiuda turns it into ze where needed.")); /* plant:tok-z-polish-tab */
      out.rules.push(inst ? t("A scenario with no wording for a sentence puts its name here.") : t("A scenario with no name puts its wording for a sentence here."));
      break;
    }
    case "GREET":
    case "DAYPART": out.lead=t("Now:"); out.words=now(); break;
    case "ROLE": out.lead=t("In this catalog, for example:"); out.words=now() || src.role(); break;
    case "ACTION": out.lead=t("In this catalog, for example:"); out.words=(src.picked() && now()) || src.first("cmt",L); break;
    case "GENDER": out.lead=t("Its options:"); out.words=(args==null ? [] : args.split("|").map(s=>s.trim()).filter(Boolean)).join(" · "); break;
    case "AGENT":
    case "INIT": {
      out.words=now();
      if(out.words){ out.lead=t("On this desk:"); break; }
      const a=agentParts(TOK_AGENT);
      out.lead=t("For example:"); out.words=name==="AGENT" ? a.display : a.init;
      break;
    }
    default: if(TOK_FIXED[name]){ out.lead=t("For a customer named Anna Nowak:"); out.words=fixed(name); }
  }
  if(!out.words) out.lead="";
  return out;
}
/** The bubble's markup. Polish is bound where it is set: the interface's lines when the interface is Polish, the example
 *  when the tab is. */
function tokenBubbleHtml(o, L){
  let ui=h=>h, tab=h=>h;
  if(uiLang()==="pl") ui=plBindHtml; /* plant:tok-bind */
  if(L==="pl") tab=plBindHtml;
  let h='<h3><code>'+esc(o.name)+'</code></h3>';
  if(o.what) h+='<p class="e-tok-what">'+ui(esc(o.what))+'</p>';
  if(o.lead){
    h+='<p class="e-tok-ex"><span class="e-tok-lead">'+ui(esc(o.lead))+'</span>';
    if(o.words) h+='<br>'+tab((o.pre ? esc(o.pre)+" " : "")+'<b>'+esc(o.words)+'</b>');
    h+='</p>';
  }
  if(o.rules.length) h+='<div class="e-tok-rule">'+o.rules.map(r=>'<p>'+ui(esc(r))+'</p>').join("")+'</div>';
  return h;
}
/* THE DESK'S ANSWERS: what the token fills now, and the catalog's first scenario with a form in the tab's language,
   in the order the panel shows them, a hidden or deleted one skipped. */
function tokenDeskSource(){
  return {
    now:(raw,L)=>{ const v=String(fill(raw,null,false,L)||"").trim(); return v===raw ? "" : v; },
    picked:()=>{ const X=deskContext(); return X.intents.length>0 || !!String(X.intentText||"").trim(); },
    first:(field,L)=>{
      const n=intentCount(), col=intentArr(field,L)||[];
      const order=(intentOrder && intentOrder.length) ? intentOrder : Array.from({length:n},(_,i)=>i);
      for(const i of order){
        if(intentIsAway(i)) continue;
        const v=String(col[i]==null ? "" : col[i]).trim();
        if(v) return v;
      }
      return "";
    },
    role:()=>(whoOptions()||[]).map(x=>String(x||"").trim()).find(Boolean) || ""
  };
}
/* KEPT TO THE REPLY BOX, never past its left or right edge, with the arrow moved back onto the chip's centre; covering the
   next line is accepted. Here and not in placeBubble, which every other bubble and a second program share. */
function tokFit(el, box, cx){
  const w=el.offsetWidth, left=Math.max(box.left, Math.min(el.getBoundingClientRect().left, box.right-w));
  el.style.left=left+"px";
  const tip=el.querySelector(":scope > .bub-tip");
  if(tip) tip.style.left=(cx-left-tip.offsetWidth/2)+"px";
}
/** Wires the token bubble onto the reply boxes the margin drew: `boxes` [{l, ta, mir}], `tokens(text)` the known tokens in
 *  the order the mirror draws their chips, `own(name)` whether the catalog fills it, `what(name)` its hint. Answers {down}. */
function wireTokenBubble(o){
  const boxes=o.boxes;
  let bub=null, on=null, restT=0, dead=false, told=false;
  const boxOf=el=>boxes.find(b=>b.ta===el)||null;
  const chipsOf=b=>Array.from(b.mir.querySelectorAll(".me-chip"));
  const hit=(b,x,y)=>{
    const cs=chipsOf(b);
    for(let k=0;k<cs.length;k++) for(const r of cs[k].getClientRects()){
      if(x>=r.left && x<=r.right && y>=r.top && y<=r.bottom) return {k:k, r:r};
    }
    return null;
  };
  // In a chip, else ending at the caret, else starting at it; a selection is no caret.
  const atCaret=b=>{
    const ta=b.ta;
    if(ta.selectionStart!==ta.selectionEnd) return -1;
    const p=ta.selectionStart, list=o.tokens(ta.value);
    let k=list.findIndex(x=>p>x.at && p<x.end);
    if(k<0) k=list.findIndex(x=>p===x.end);
    if(k<0) k=list.findIndex(x=>p===x.at);
    return k;
  };
  const cancel=()=>{ clearTimeout(restT); restT=0; };
  /* `quiet` is a close on the way to another chip: what waits for the bubble (onOpen) waits on until a close that is not. */
  const close=quiet=>{
    if(bub){ const el=bub; bub=null; dismissNode(el); }
    on=null;
    if(told && !quiet){ told=false; if(o.onClose) o.onClose(); }
  };
  const open=(b,k,r,viaKey)=>{
    const tok=o.tokens(b.ta.value)[k];
    if(!tok || !r) return;
    /* The focus in a bubble that would give way to this one (the margin's buttons) is never dropped: this one does not open. */
    if(o.keepsFocus && o.keepsFocus()) return; /* plant:tok-focus-kept */
    close(true);
    const m=TOK_NAME.exec(tok.inner), name=m ? m[1] : tok.inner;
    bub=document.createElement("div");
    bub.className="bub bub-ask e-tok";
    bub.setAttribute("role","tooltip");
    bub.innerHTML=tokenBubbleHtml(tokenLines(tok.inner,b.l,o.own(name),o.what(name),tokenDeskSource()),b.l);
    document.body.appendChild(bub);
    const at=placeBubble(bub,{left:r.left, top:r.top, width:r.width, height:r.height},{prefer:"below"});
    if(at.side==="below" || at.side==="above") tokFit(bub,b.ta.getBoundingClientRect(),r.left+r.width/2); /* plant:tok-fit-box */
    on={b:b, k:k};
    if(!told){ told=true; if(o.onOpen) o.onOpen(); }
    if(viaKey) sayLive(bub.textContent);
  };
  const onMove=e=>{
    const b=boxOf(e.target);
    if(!b) return;
    const h=hit(b,e.clientX,e.clientY);
    if(on && h && on.b===b && on.k===h.k) return;
    close(!!h);
    cancel();
    if(!h) return;
    const x=e.clientX, y=e.clientY;
    restT=setTimeout(()=>{ restT=0; if(dead || !b.ta.isConnected) return; const a=hit(b,x,y); if(a && a.k===h.k) open(b,a.k,a.r,false); },TOK_REST_MS); /* plant:tok-rest-opens */
  };
  const shut=()=>{ cancel(); close(); };
  const onKey=e=>{
    const b=e.key==="F1" && !e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey ? boxOf(e.target) : null;
    if(b){
      e.preventDefault();
      cancel();
      const k=atCaret(b);
      if(k<0){ close(); return; }
      if(on && on.b===b && on.k===k) return;
      const c=chipsOf(b)[k];
      open(b,k,c && c.getClientRects()[0],true); /* plant:tok-f1 */
      return;
    }
    cancel(); /* plant:tok-key-cancels */
    // With no bubble standing a close still lets go what waits for it: a move from chip to chip keeps it waiting.
    if(!bub){ close(); return; } /* plant:tok-key-releases */
    close(); /* plant:tok-key-closes */
    // Escape spent on the bubble goes no further, so the editor under it stays.
    if(e.key==="Escape"){ e.preventDefault(); e.stopPropagation(); }
  };
  function down(){
    if(dead) return;
    dead=true;
    cancel();
    if(bub){ const el=bub; bub=null; el.remove(); }
    on=null;
    boxes.forEach(b=>{
      b.ta.removeEventListener("mousemove",onMove);
      b.ta.removeEventListener("mouseleave",shut);
      b.ta.removeEventListener("input",shut);
    });
    document.removeEventListener("keydown",onKey,true);
    document.removeEventListener("scroll",shut,true);
    document.removeEventListener("pointerdown",shut,true);
    removeEventListener("blur",shut);
  }
  boxes.forEach(b=>{
    b.ta.addEventListener("mousemove",onMove);
    b.ta.addEventListener("mouseleave",shut);
    b.ta.addEventListener("input",shut);
  });
  document.addEventListener("keydown",onKey,true);
  document.addEventListener("scroll",shut,true);
  document.addEventListener("pointerdown",shut,true);
  addEventListener("blur",shut);
  return {down:down};
}

export {
  tokenLines,
  tokenBubbleHtml,
  wireTokenBubble
};
