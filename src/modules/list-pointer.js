import { animateTxtReorder } from "./card-blocks.js";
import { cardCommits, cardLang, cardTitle, findCard, parts } from "./card-model.js";
import { moveCardOrder } from "./card-order.js";
import { isCollapsed, toggleCollapsed, isCardFolded, toggleCardFold } from "./collapse.js";
import { intentPickedLine, fillForCopy } from "./intent-text.js";
import { CONTENT_LANGS } from "./content-model.js";
import { mgReduceMotion, E_EASE, CARD_MOVE_MAX, M_MS } from "./motion.js";
import { pack, savePack, saveStats } from "./pack.js";
import { bumpCardLang, bumpLang, bumpPair, bumpUse } from "./desk-stats.js";
import { cardSearchTerms } from "./spell.js";
import { t, toast, TOAST_HAND_MS } from "./ui-lang.js";
import { toggleFavourite } from "./favourites.js";
import { listCardsOrdered, markEntrySel } from "./entry-walk.js";
import { cssEsc } from "./css-esc.js";
import { eCopyFeedback } from "./pops.js";
import { list } from "./dom.js";
import { setEntrySel, copy } from "./mark.js";
import { pickIntent } from "./intent-pick.js";
import { toggleNotePane } from "./note-pane.js";
import { entrySel, putEntrySel, intentIdxs, shown } from "./app-state.js";
import { hooks } from "./hooks.js";
import { withAgentName } from "./agent.js";
import { activeHeard, tabPathStep } from "./tabs.js";
import { useEditionMark } from "./edition-marks.js";
import { answerChoice, hasChoice } from "./choices.js";
import { refreshEditionBar } from "./revision.js";
import { flagPressed, flagLineAct } from "./card-flag-desk.js";
import { sharePressed } from "./card-share.js";
import { eHost, eHotkey, eHotkeyLabel } from "./host.js";
import { nsGet, nsSet } from "./storage.js";
import { openRewordMenu, rewordLineAct } from "./card-reword.js";

// ---- card drag-reorder (within same relevance band only) ----------------
let cardDrag=null, cardSwapLock=0, cardSuppressClick=false;
/* How far the pointer must travel AGAINST the last swap before that swap can be undone. Above
   pointer jitter (a +/-1px wobble must not release the lockout) and far below any movement made
   on purpose. See the partner lockout in the pointermove handler. */
const CARD_DRAG_REVERSE=8;
/* Star and hide MOVE a card, and without motion the acted-on card appears to vanish -
   the one thing an undoable action should never look like. The intent-pick FLIP cannot
   be reused: that one refuses above 25 cards because an intent reshuffles the whole
   list; this moves ONE card plus the neighbours closing its gap. So the cap here is on
   what gets TRANSFORMED: cards within half a screen, moves shorter than one viewport, at
   most CARD_MOVE_MAX of them. Past the cap a card takes the family's dismiss where it stood,
   and one arriving from past it rises in where it lands. */
function flipCardsAround(mutate,opts){
  if(!list || mgReduceMotion()){ mutate(); return; }
  const vh=window.innerHeight, margin=vh*0.5;
  /* clampTravel (the fold path only): everything below a folded group is one rigid
     block whose true travel is the group's height - one to five viewports, far past the
     teleport cap, so the glide never played and a fold just blinked. Clamping starts the
     block at most this many pixels from where it lands - the same settle the card swap
     plays, in the direction the shelf closed, never the full-distance blur the cap
     forbids. Star and hide pass nothing and keep the strict cap: their movers travel
     alone, and a lone card teleporting reads as scrolling. A clamped fold also CAPTURES
     the whole list: a collapse lands cards from a group-height below, and an arrival
     with no before-rect cannot animate. Capturing is one rect per card on the laid-out
     old tree - cheap; what must stay bounded is FORCING rects real after the re-render,
     so the estimate rects narrow the watch first and only cards that can land near the
     viewport get forced. */
  const clamp=opts&&opts.clampTravel;
  /* `leave`: the card being put away leaves where it stands, whatever its new place. */
  const leave=opts&&opts.leave;
  /* A fold deep in the list does not glide, as before. Star and hide keep every other card's
     node (keepPoolAcross), so what sits above the view keeps the size content-visibility
     remembers, and what the act brings into the browser's band is forced real below. */
  if(clamp && list.getBoundingClientRect().top<=-margin){ mutate(); return; }
  const before={}, was={};
  /* THE BAND THE BROWSER LAYS OUT: a card skipping its contents sits at its estimate, and one the
     act brings into the band is laid out a frame later, moving every card under it mid-glide. So
     the band is read here, between the nearest skipped cards each way, and what lands in it after
     the act is forced real. Forcing a card outside it would move the list for no reason. */
  const probe=typeof Element!=="undefined" && typeof Element.prototype.checkVisibility==="function";
  let bandTop=probe?-2*vh:-vh, bandBot=probe?2*vh:2*vh;
  // READ pass, then the mutation, then a READ pass and a WRITE pass - never interleaved.
  list.querySelectorAll(".card[data-id]").forEach(el=>{
    const r=el.getBoundingClientRect();
    if(clamp || (r.bottom>-margin && r.top<vh+margin)){ before[el.dataset.id]=r; was[el.dataset.id]=el; }
    const c=probe && !clamp && (r.bottom<=0 || r.top>=vh) && el.firstElementChild;
    if(c && !c.checkVisibility({contentVisibilityAuto:true})){
      if(r.bottom<=0) bandTop=Math.max(bandTop,r.bottom); else bandBot=Math.min(bandBot,r.top);
    }
  });
  mutate();                                   // the toggles mutate AND re-render
  const onScreen=r=>r.bottom>0 && r.top<vh;
  const watched=[];
  list.querySelectorAll(".card[data-id]").forEach(el=>{
    const r=el.getBoundingClientRect();       // estimate rect - only good enough to shortlist
    if(clamp){ if(before[el.dataset.id]==null || r.bottom<-1.5*vh || r.top>2.5*vh) return; }
    else if(r.bottom<=bandTop || r.top>=bandBot) return;
    watched.push(el);
  });
  watched.forEach(el=>{ el.style.contentVisibility="visible"; });
  const release=()=>watched.forEach(el=>{ el.style.contentVisibility=""; });
  const moved=[], offs=[], rising=[], gone=[], seen={};
  watched.forEach(el=>{
    const id=el.dataset.id, b=before[id];
    const r=el.getBoundingClientRect();
    seen[id]=1;
    if(!clamp && (id===leave || !b)){
      if(onScreen(r)) rising.push(el);
      if(id===leave && b && onScreen(b)) gone.push(id);
      return;
    }
    if(!b) return;
    // Off the watch at the far end: gone unless it began on screen and a star or a hide moved it.
    if((r.bottom<-margin || r.top>vh+margin) && (clamp || !onScreen(b))) return;
    /* whole pixels only - a fractional offset puts the text on a half-pixel and it blurs. Across
       as well as down: a star or a hide can deal a card into the other column. */
    const dx=Math.round(b.left-r.left);
    let dy=Math.round(b.top-r.top);
    if(!dx && !dy) return;
    /* Past the cap a card leaves where it was, and rises in where it lands if that is on screen;
       one on screen at both ends is exempt, as a rail row is (flipRail). */
    if(Math.abs(dy)>vh && !clamp && !(onScreen(b) && onScreen(r))){
      if(onScreen(b)) gone.push(id);
      if(onScreen(r)) rising.push(el);
      return;
    }
    if(clamp && Math.abs(dy)>clamp) dy=(dy>0?clamp:-clamp);
    moved.push(el); offs.push("translate("+dx+"px,"+dy+"px)");
  });
  if(!clamp) Object.keys(before).forEach(id=>{
    if(!seen[id] && onScreen(before[id]) && gone.indexOf(id)<0) gone.push(id);
  });
  if(moved.length>CARD_MOVE_MAX || !(moved.length || rising.length || gone.length)){ release(); return; }
  /* THE LEAVING COPY, a clone of the node as it stood (never the node: the pool may hand it out
     again). Fixed, then corrected by one read, since an ancestor may hold the frame. */
  const copies=gone.map(id=>{
    const g=was[id].cloneNode(true), b=before[id];
    g.removeAttribute("data-id"); g.setAttribute("data-leave",id); g.setAttribute("aria-hidden","true");
    g.classList.add("e-card-leave");
    g.style.cssText="left:"+b.left+"px;top:"+b.top+"px;width:"+b.width+"px;height:"+b.height+"px";
    list.prepend(g);
    return g;
  });
  const fix=copies.length ? copies[0].getBoundingClientRect() : null;
  moved.forEach((el,i)=>{ el.style.transition="none"; el.style.willChange="transform";
                          el.style.transform=offs[i]; });
  if(fix){
    const ox=Math.round(fix.left-before[gone[0]].left), oy=Math.round(fix.top-before[gone[0]].top);
    copies.forEach(g=>{
      if(ox||oy){ g.style.left=(parseFloat(g.style.left)-ox)+"px"; g.style.top=(parseFloat(g.style.top)-oy)+"px"; }
      g.addEventListener("animationend",()=>g.remove());
      setTimeout(()=>{ if(g.parentNode) g.remove(); },M_MS.dismiss+120);
    });
  }
  /* Commit the invert before attaching the transition - see the note at flipPills():
     without a computed start value Firefox shows the end state. One forced reflow for
     the whole list, then attach and release in the same task. */
  void (list||document.body).offsetHeight;
  const clear=()=>{ moved.forEach(el=>{ el.style.transition=""; el.style.transform=""; el.style.willChange=""; }); release(); };
  moved.forEach(el=>{ el.style.transition="transform var(--m-move) "+E_EASE; el.style.transform=""; });
  // A card new to the screen rises in where it lands, as a settle's arrival does.
  rising.forEach(el=>el.animate([{opacity:0,transform:"translateY(8px) scale(.985)"},{opacity:1,transform:"none"}],
    {duration:M_MS.surface,easing:E_EASE}));
  setTimeout(clear,240);
}
/* Fold and unfold move: the survivors glide through flipCardsAround exactly as for a
   star or hide; the cards an unfold reveals are the ids the render added - no knowledge
   of the group needed - and rise in from their heading. A collapse adds nothing, so only
   the glide plays: the gap closing behind the group is the exit. The fresh chevron is
   handed an animation that finishes the turn from the old state. */
function animateFoldToggle(key){
  const had=new Set();
  if(list) list.querySelectorAll(".card[data-id]").forEach(el=>had.add(el.dataset.id));
  flipCardsAround(()=>{ toggleCollapsed(key); hooks.render(); },{clampTravel:180});
  if(!list || mgReduceMotion()) return;
  const fold=list.querySelector('.sep-fold[data-fold-key="'+cssEsc(key)+'"]');
  if(fold){
    const turn=isCollapsed(key)?"e-turn-shut":"e-turn-open";
    fold.classList.add(turn);
    setTimeout(()=>fold.classList.remove(turn),220);
  }
  const fresh=[];
  list.querySelectorAll(".card[data-id]").forEach(el=>{ if(!had.has(el.dataset.id)) fresh.push(el); });
  if(!fresh.length) return;
  fresh.forEach(el=>el.classList.add("e-unfolding"));
  setTimeout(()=>fresh.forEach(el=>el.classList.remove("e-unfolding")),260);
}
/* One card, in the glide a group's fold makes: the card is rebuilt under its id, so the cards below it close up or make
   room, its chevron is handed the turn from where it stood, and a chevron that held the focus is given it back. An
   unfold lets the card's own text rise in. */
function animateCardFold(id){
  const willShut=!isCardFolded(id), held=!!(document.activeElement && document.activeElement.closest && document.activeElement.closest(".card-fold"));
  flipCardsAround(()=>{ toggleCardFold(id); hooks.render(); },{clampTravel:180});
  const card=list && list.querySelector('.card[data-id="'+cssEsc(id)+'"]');
  const fold=card && card.querySelector(".card-fold");
  if(!fold) return;
  if(held) fold.focus({preventScroll:true});
  if(mgReduceMotion()) return;
  const turn=willShut?"e-turn-shut":"e-turn-open";
  fold.classList.add(turn);
  setTimeout(()=>fold.classList.remove(turn),220);
  if(!willShut){
    card.classList.add("e-unfolding");
    setTimeout(()=>card.classList.remove("e-unfolding"),260);
  }
}
/* Every group at once, from a heading's menu (context-menu.js): the groups the list shows that are not already as asked,
   in the one glide a single fold makes. */
function animateFoldAll(shut){
  const keys=list ? Array.prototype.map.call(list.querySelectorAll(".sep-fold[data-fold-key]"), b=>b.getAttribute("data-fold-key")) : [];
  const flip=keys.filter(k=>isCollapsed(k)!==!!shut);
  if(!flip.length) return;
  flipCardsAround(()=>{ flip.forEach(k=>toggleCollapsed(k)); hooks.render(); },{clampTravel:180});
}
/* A swap during a drag no longer re-renders the list. Two bugs shared that root -
   "cards far from the drag wobble, and on Firefox nothing animates at all": render()
   replaces every node, and content-visibility:auto resolves relevancy a frame AFTER
   creation, so rects read straight after the rebuild are 220px estimates - on an
   adjacent swap, 251 of 253 cards reported a bogus delta and got a transform layer.
   Chrome showed distant wobble; Firefox dropped the animation whole. The re-render per
   crossing was also most of what made dragging heavy.
   So the swap MOVES THE DOM NODES exactly as far as the data order moved, and measures
   only the cards between the two positions - live elements, real geometry. THE MARKS
   make it dealing-agnostic: every affected card's current DOM position is marked and the
   rotated sequence poured back into the same marks - reproducing what a full re-deal
   would produce in every column shape without knowing which is on screen. dataset.ord
   follows the marks, so listCardsOrdered() stays truthful; the dragged card keeps its
   node, so .dragging survives without re-application. */
function animateCardReorder(fromId,toId){
  if(!moveCardOrder(fromId,toId)) return;
  if(!list || mgReduceMotion()){ hooks.render(); return; }
  const ordered=listCardsOrdered();
  let fromI=-1, toI=-1;
  ordered.forEach((el,i)=>{
    if(el.dataset.id===fromId) fromI=i;
    if(el.dataset.id===toId) toI=i;
  });
  if(fromI<0||toI<0||fromI===toI){ hooks.render(); return; }   // stale DOM - take the full path
  const lo=Math.min(fromI,toI), hi=Math.max(fromI,toI);
  const span=ordered.slice(lo,hi+1);
  const before=span.map(el=>el.getBoundingClientRect());
  const marks=span.map(el=>{
    const m=document.createComment("slot");
    el.parentNode.insertBefore(m,el);
    return m;
  });
  const seq=span.slice();
  seq.splice(toI-lo,0,seq.splice(fromI-lo,1)[0]);       // the same rotation the data order made
  const ords=span.map(el=>el.dataset.ord);
  seq.forEach((el,i)=>{ marks[i].parentNode.insertBefore(el,marks[i]); el.dataset.ord=ords[i]; });
  marks.forEach(m=>m.remove());
  // Read every position first, then write every transform: a rect read after a style write
  // forces a fresh layout to answer it, which is one full layout per card.
  const vh=window.innerHeight, margin=vh;
  const moved=[], deltas=[];
  span.forEach((el,i)=>{
    const b=before[i], a=el.getBoundingClientRect();
    if((b.bottom<-margin||b.top>vh+margin)&&(a.bottom<-margin||a.top>vh+margin)) return;
    const dx=Math.round(b.left-a.left), dy=Math.round(b.top-a.top);
    if(!dx && !dy) return;
    moved.push(el); deltas.push(dx+"px,"+dy+"px");
  });
  if(!moved.length || moved.length>CARD_MOVE_MAX) return;
  moved.forEach((p,i)=>{ p.style.transition="none"; p.style.willChange="transform";
                         p.style.transform="translate("+deltas[i]+")"; });
  /* Commit the invert before attaching the transition - see the note at flipPills():
     without a computed start value Firefox shows the end state. Same-task attach also
     avoids the background-tab rAF pause. */
  void list.offsetHeight;
  moved.forEach(p=>{ p.style.transition="transform var(--m-move) "+E_EASE; p.style.transform=""; });
  setTimeout(()=>moved.forEach(p=>{ p.style.transition=""; p.style.transform=""; p.style.willChange=""; }),200);
}
// ---- alt/seq block drag-reorder (within one card) -----------------------
let txtDrag=null, txtSwapLock=0, txtSuppressClick=false;
function endCardDrag(){
  if(txtDrag){
    const didMove=!!txtDrag.moved;
    txtDrag=null;
    document.documentElement.classList.remove("txtdrag");
    if(list) list.querySelectorAll(".txt").forEach(p=>p.classList.remove("dragging"));
    if(didMove) txtSuppressClick=true;
    return;
  }
  if(!cardDrag) return;
  const didMove=!!cardDrag.moved;
  cardDrag=null;
  document.documentElement.classList.remove("carddrag");
  if(list) list.querySelectorAll(".card").forEach(p=>p.classList.remove("dragging"));
  if(didMove){
    cardSuppressClick=true;
    savePack();
  }
}
/* The ring of the block just pressed, shown while the pointer is still on it. */
function justPicked(el){
  el.classList.add("just-picked");
  el.addEventListener("pointerleave", ()=>el.classList.remove("just-picked"), {once:true});
}
function wireListPointer(){
  if(list){
    list.addEventListener("pointerdown",e=>{
      /* A drag let go outside the list has no click to spend its flag on, so every new press starts clean. */
      cardSuppressClick=false; txtSuppressClick=false;
      if(e.button!==0) return;
      // Alt/seq block drag (only when multiple parts)
      const txt=e.target.closest(".txt[data-v]");
      if(txt){
        const card=txt.closest(".card[data-id]");
        if(card){
          const m=findCard(card.dataset.id);
          const n=m&&m.alt?parts(m,cardLang(m)).length:0;
          if(n>1){
            try{ e.preventDefault(); }catch(_){}
            txtDrag={mid:card.dataset.id, vi:+txt.dataset.v, x:e.clientX, y:e.clientY, moved:false};
            return;
          }
        }
        return; // single-block txt: leave for click-to-copy; no card drag
      }
      // Card drag from header chrome only - not action buttons, copy blocks, or intent chips
      if(e.target.closest(".cacts, .txt, .swap, .e-line, button, a, code, input, textarea, select")) return;
      const card=e.target.closest(".card[data-id]");
      if(!card) return;
      // Relevance-ranked list while searching: never start a card drag (see moveCardOrder)
      if(cardSearchTerms().length) return;
      if(!e.target.closest(".chead") && e.target.closest(".note")) return;
      // Avoid browser text-selection while preparing a drag (empty padding between blocks)
      try{ e.preventDefault(); }catch(_){}
      // partner = the card most recently swapped with; it is refused a swap back while the pointer
      // is still inside it, which is what lets the swap fire at the target's edge without thrashing.
      cardDrag={key:card.dataset.id, rank:card.dataset.rank, x:e.clientX, y:e.clientY, moved:false,
                partner:null, partnerAxis:"y", partnerDir:0, partnerPos:0};
    });
  }
  addEventListener("pointermove",e=>{
    // --- alt/seq block reorder ---
    if(txtDrag){
      if(!txtDrag.moved){
        if(Math.abs(e.clientX-txtDrag.x)+Math.abs(e.clientY-txtDrag.y)<6) return;
        txtDrag.moved=true;
        document.documentElement.classList.add("txtdrag");
        try{ const s=window.getSelection&&window.getSelection(); if(s&&s.removeAllRanges) s.removeAllRanges(); }catch(_){}
        const el=list&&list.querySelector('.card[data-id="'+cssEsc(txtDrag.mid)+'"] .txt[data-v="'+txtDrag.vi+'"]');
        if(el) el.classList.add("dragging");
      }
      if(Date.now()-txtSwapLock<190) return;
      const under=document.elementFromPoint(e.clientX,e.clientY);
      const t=under&&under.closest?under.closest(".txt[data-v]"):null;
      if(!t) return;
      const card=t.closest(".card[data-id]");
      if(!card||card.dataset.id!==txtDrag.mid) return;
      const toVi=+t.dataset.v;
      if(!Number.isInteger(toVi)||toVi===txtDrag.vi) return;
      // Swap as soon as the pointer is over the other block (not midpoint). Lock avoids thrash.
      txtSwapLock=Date.now();
      const fromVi=txtDrag.vi;
      if(animateTxtReorder(txtDrag.mid, fromVi, toVi, txtDrag.moved)){
        txtDrag.vi=toVi;
        if(entrySel&&entrySel.id===txtDrag.mid&&entrySel.vi===fromVi) putEntrySel({id:txtDrag.mid, vi:toVi});
        markEntrySel();
      }
      return;
    }
    // --- whole-card reorder ---
    if(!cardDrag) return;
    if(!cardDrag.moved){
      if(Math.abs(e.clientX-cardDrag.x)+Math.abs(e.clientY-cardDrag.y)<6) return;
      cardDrag.moved=true;
      document.documentElement.classList.add("carddrag");
      try{ const s=window.getSelection&&window.getSelection(); if(s&&s.removeAllRanges) s.removeAllRanges(); }catch(_){}
      const el=list&&list.querySelector('.card[data-id="'+cssEsc(cardDrag.key)+'"]');
      if(el) el.classList.add("dragging");
    }
    if(Date.now()-cardSwapLock<190) return;
    const under=document.elementFromPoint(e.clientX,e.clientY);
    const t=under&&under.closest?under.closest(".card[data-id]"):null;
    if(!t||t.dataset.id===cardDrag.key) return;
    // Only swap within the same highlight band (green / blue / fav combos / regular)
    if(String(t.dataset.rank)!==String(cardDrag.rank)) return;
    /* Swap the moment the pointer touches the target, exactly as the intent panel does. A
       midpoint test stopped the thrash but charged ~121px of dragging before anything
       moved; a bare edge thrashed. What prevents thrash is not distance but refusing to
       swap BACK with the card just swapped - oscillation IS that pair trading places;
       block it and the edge is stable, and a genuine change of direction still resolves.
       Chosen over a direction lock, which keys off the sign of pointer movement and flaps
       on jittery input; this test is purely positional. The 190ms lock above stays: it
       covers the FLIP, so geometry is never read mid-transform.
       The lockout MUST release on a deliberate reversal, or it blocks undo: after a swap
       the pointer sits inside the partner, so putting a card straight back needed dragging
       clear of a whole card first. Moving CARD_DRAG_REVERSE px against the swap releases
       it; jitter never travels that far in one direction.
       THE AXIS IS PART OF THE LOCKOUT: the band deals round-robin, so order-neighbours sit
       side by side - a horizontal swap measured on clientY can never release, and a
       top/bottom "still inside" is true for the whole row. The swap's own geometry names
       the axis: whichever separates the two centres more. */
    const relPos=cardDrag.partnerAxis==="x"?e.clientX:e.clientY;
    if(cardDrag.partner!=null && cardDrag.partnerDir &&
       (relPos-cardDrag.partnerPos)*cardDrag.partnerDir < -CARD_DRAG_REVERSE){
      cardDrag.partner=null;
    }
    if(cardDrag.partner===t.dataset.id){
      const pr=t.getBoundingClientRect();
      const inside=cardDrag.partnerAxis==="x"
        ? (e.clientX>=pr.left && e.clientX<pr.right)
        : (e.clientY>=pr.top && e.clientY<pr.bottom);
      if(inside) return;   // still inside it - this is the swap back
    }
    /* Ordered, not document order: with columns on the two disagree, and a drag would then
       reorder against a sequence the user cannot see. */
    const cards=listCardsOrdered();
    const fromEl=list&&list.querySelector('.card[data-id="'+cssEsc(cardDrag.key)+'"]');
    const fromI=fromEl?cards.indexOf(fromEl):-1;
    const toI=cards.indexOf(t);
    if(fromI<0||toI<0||fromI===toI) return;
    const fromR=fromEl.getBoundingClientRect(), toR=t.getBoundingClientRect();
    const ddx=(toR.left+toR.width/2)-(fromR.left+fromR.width/2);
    const ddy=(toR.top+toR.height/2)-(fromR.top+fromR.height/2);
    const horiz=Math.abs(ddx)>Math.abs(ddy);
    cardSwapLock=Date.now();
    cardDrag.partner=t.dataset.id;
    cardDrag.partnerAxis=horiz?"x":"y";
    cardDrag.partnerDir=horiz?(ddx>0?1:-1):(ddy>0?1:-1);
    cardDrag.partnerPos=horiz?e.clientX:e.clientY;
    animateCardReorder(cardDrag.key, t.dataset.id);
  },{passive:true});
  addEventListener("pointerup",endCardDrag);
  addEventListener("pointercancel",endCardDrag);

  list.addEventListener("click",e=>{
    /* The fold control, before the drag guards below it. A separator takes no part in drag or
       focus logic, so a click here cannot be a suppressed drag and must not be swallowed by the
       checks that exist for cards. */
    const fold=e.target.closest(".sep-fold[data-fold-key]");
    if(fold){
      e.preventDefault(); e.stopPropagation();
      animateFoldToggle(fold.getAttribute("data-fold-key"));
      return;
    }
    if(cardSuppressClick){ cardSuppressClick=false; return; }
    if(txtSuppressClick){ txtSuppressClick=false; return; }
    const line=e.target.closest(".e-line [data-line]");
    if(line){
      e.preventDefault(); e.stopPropagation();
      const card=line.closest(".card"), id=card && card.dataset.id;
      if(id && !flagLineAct(id, line.dataset.line)) rewordLineAct(id, line.dataset.line);
      return;
    }
    const choice=e.target.closest("button[data-choice]");
    if(choice){ const own=choice.closest(".e-own"); answerChoice(own.dataset.id, own.dataset.key, choice.dataset.choice==="take"); return; }
    const actBtn=e.target.closest(".cacts button");
    if(actBtn){
      e.preventDefault(); e.stopPropagation();
      const card=actBtn.closest(".card");
      const id=card && card.dataset.id;
      const act=actBtn.dataset.act;
      // Both of these move the card, so both animate the move - see flipCardsAround().
      if(act==="fav"){ if(id) flipCardsAround(()=>toggleFavourite(id)); }
      else if(act==="edit") hooks.openCardEditor(id);
      else if(act==="note") toggleNotePane(actBtn, id);
      else if(act==="flag"){ if(id) flagPressed(id); }
      else if(act==="share"){ if(id) sharePressed(id, actBtn); }
      else if(act==="reword") openRewordMenu(actBtn, id);
      else if(act==="fold"){ if(id) animateCardFold(id); }
      else if(act==="hide") flipCardsAround(()=>hooks.hideCard(id), card.classList.contains("is-hidden") ? null : {leave:id});
      return;
    }
    const code=e.target.closest(".swap code");
    if(code){
      const si=+code.dataset.si;
      // Active chip (or its ✕): drop just that intent, keep any others.
      // Ctrl/Cmd+click on an inactive chip adds it; plain click on inactive replaces the set.
      if(e.ctrlKey||e.metaKey || intentIdxs.indexOf(si)>-1) pickIntent(si,true);
      else pickIntent(si,false);
      toast(intentIdxs.length ? intentPickedLine() : t("No scenario chosen"));
      activeHeard("intents");
      return;
    }
    /* `txtEl`, not `t`: t() is the translation function, and a const of that name puts the
       whole scope - including the toast above - in its temporal dead zone. */
    const txtEl=e.target.closest(".txt[data-v]");
    if(!txtEl) return;
    const card=txtEl.closest(".card[data-id]");
    if(!card) return;
    const mid=card.dataset.id;
    const m=findCard(mid)||shown[+card.dataset.i];
    if(!m) return;
    /* WHAT IS SHOWN IS WHAT IS COPIED. Asking the toggle here copied the other language's
       text off a pinned card, which reads correctly on screen and lands wrong in the chat. */
    const cl=blockLang(txtEl, m);
    const ps=parts(m,cl), vi=+txtEl.dataset.v;
    if(!ps.length||vi<0||vi>=ps.length) return;
    setEntrySel(mid, vi); // focus this block only - never rebuild the list under the cursor
    // Show the selection ring straight away even though the pointer is still on the block;
    // it answers hover again once the pointer leaves and comes back.
    justPicked(txtEl);
    withAgentName(ps[vi],()=>{
      const text=readyText(m,ps[vi],cl);
      if(text!=null) copy(text, manualToastMsg(m, cl, vi, ps.length), cardCommits(m), tab=>{
        bumpUseCount(mid, cl, vi, tab);
        /* A press that also closed a bubble redraws the card once it ends: what shows the copy goes on the block standing then. */
        setTimeout(()=>{
          const now=txtEl.isConnected ? txtEl : list.querySelector('.card[data-id="'+cssEsc(mid)+'"] .txt[data-v="'+vi+'"]');
          if(now && now!==txtEl) justPicked(now);
          eCopyFeedback(mid, vi, now||txtEl);
        },0);
      });
    },txtEl,m);
  });
}

/* ONE SENTENCE, BUILT ONCE, for both copy routes: glued from fragments it stays English in
   a Polish interface however well toast() translates, and two gluings disagree about the
   same card. The language code is not translated: EN and PL name the card's language, not
   the interface's. */
function copiedToastMsg(m, lang, vi, total){
  const code=String(lang||"").toUpperCase();
  const where=m&&m.seq ? code+" "+t("step")+" "+(vi+1)+"/"+total
                       : code+(total>1 ? " "+(vi+1)+"/"+total : "");
  return (cardCommits(m) ? t("A commitment, ready to paste: {TITLE}, {WHAT}") : t("Ready to paste: {TITLE}, {WHAT}")).replace("{WHAT}",where).replace("{TITLE}",cardTitle(m));
}
/* The language a drawn block shows, which a language switch changes ahead of the list: the block says, else the card's own reading. */
function blockLang(el, m){
  const l=el && el.dataset && el.dataset.l;
  return l && CONTENT_LANGS.indexOf(l)>-1 ? l : cardLang(m);
}
/* A block the language copied has no text for is copied as nothing, never as another block, and the notice names which. */
function missingBlockMsg(m, lang, vi){
  return (m&&m.seq ? t("Step {N} has no {LANG} text, so nothing was copied.") : t("Alternative {N} has no {LANG} text, so nothing was copied."))
    .replace("{N}",String((vi|0)+1)).replace("{LANG}",String(lang||"").toUpperCase());
}
/* The one line for a reply with an empty place, which is not copied; `gap` is fillForCopy's. */
function notReadyMsg(m, gap, lang){
  const line = gap==="scenario" ? t("Not ready: {TITLE} needs a scenario, and none is chosen yet. Choose one, then copy again.")
    : gap==="scenarioWords" ? t("Not ready: {TITLE} needs a scenario in {LANG}, and the chosen one has no {LANG} words. Choose another, then copy again.")
    : gap==="name" ? t("Not ready: {TITLE} needs the customer's name, and none is typed yet. Type it, then copy again.")
    : gap==="gender" ? t("Not ready: {TITLE} needs the customer's gender, and it is still open. Choose it beside the customer's name, then copy again.")
    : gap==="agent" ? t("Not ready: {TITLE} needs your name, and none is set yet. Set it in Settings, then copy again.")
    : gap==="greeting" ? t("Not ready: {TITLE} needs a greeting in {LANG}, and the catalog has none. Edit the reply, then copy again.")
    : gap==="action" ? t("Not ready: {TITLE} needs an action in {LANG}, and the chosen scenario has none. Edit the reply, then copy again.")
    : gap==="actionNone" ? t("Not ready: {TITLE} needs an action in {LANG}, and the catalog has none. Edit the reply, then copy again.")
    : gap==="empty" ? t("Not ready: {TITLE} has nothing to copy in {LANG}. Edit the reply, then copy again.")
    : t("Not ready: {TITLE} needs a role, and none is chosen yet. Choose one beside the customer's name, then copy again.");
  return line.split("{LANG}").join(String(lang||"").toUpperCase()).split("{TITLE}").join(cardTitle(m));
}
/* The text a desk copy puts on the clipboard, or null, said, where the reply has an empty place. */
function readyText(m, raw, lang){
  const r=fillForCopy(raw,m,lang);
  if(!r.gap) return r.text;
  toast(notReadyMsg(m, r.gap, lang), TOAST_HAND_MS);
  return null;
}
function manualToastMsg(m, l, vi, total){
  if(nsGet("PickerHint") !== "1"){
    const h = eHost(), hk = eHotkey();
    if(h && typeof h.openPicker === "function" && hk && hk.held){
      nsSet("PickerHint", "1");
      return t("Copied: paste it into the chat with Ctrl+V. Next time, {KEYS} opens Quick replies over any window and pastes the one chosen.").replace("{KEYS}", eHotkeyLabel(hk.accel));
    }
  }
  return copiedToastMsg(m, l, vi, total);
}
/* Local copy counter: one integer per card id, and the language of that copy counted on
   the card, still only counts. It leaves the desk
   only as a file on the organisation's own share, on request. Answers two questions
   nothing else can: which phrases earn their place - a count on the Manage rows - and
   how often the tool is actually used, the honest denominator for any time-saved
   estimate. Reset clears it with everything else. The tab's path says which card it followed. */
function bumpUseCount(id, lang, vi, tab){
  if(!id) return;
  bumpUse(pack, id);
  bumpLang(pack, lang);
  bumpCardLang(pack, id, lang);
  const prev=tabPathStep(id, {l:lang, b:vi, tab:tab});
  if(prev) bumpPair(pack, prev, id);
  saveStats();
  // Every copy passes here, so this is where a loaded edition's mark is used up; one over an open question waits for its answer.
  if(!hasChoice(id) && useEditionMark(id)) refreshEditionBar();
}

export {
  bumpUseCount,
  cardDrag,
  copiedToastMsg,
  blockLang,
  manualToastMsg,
  missingBlockMsg,
  notReadyMsg,
  readyText,
  wireListPointer,
  animateFoldAll
};
