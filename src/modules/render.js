import { editionBarHtml } from "./revision.js";
import { cancelLangChunks, paintList, settleFreshCards } from "./card-pool.js";
import { mgReduceMotion } from "./motion.js";
import { cardSearchTerms, eSpellFix } from "./spell.js";
import { syncPillCounts } from "./pill-state.js";
import { ensureCardOrder, cmpCardDisplay, displayBandKey, favBlockOn, inIntentBand, intentBandOn } from "./card-order.js";
import { cardInActiveCats } from "./card-counts.js";
import { editionMarkSig } from "./edition-marks.js";
import { flagSig, flagFrame } from "./card-flag-desk.js";
import { shareSig } from "./card-share.js";
import { rewordRun, rewordSig, rewordShown } from "./card-model.js";
import { cardMatchesSearch } from "./card-search.js";
import { intentAffinityGroups } from "./affinity.js";
import { cardSearchScore } from "./card-score.js";
import { cardHitsSelectedIntent, cardHitsAlwaysCat } from "./card-intent.js";
import { esc } from "./esc.js";
import { list, $, intentEl } from "./dom.js";
import { t, uiLang, counted, hugDottedGround } from "./ui-lang.js";
import { intentNavName } from "./intent-text.js";
import { catIconSvg, catSlot } from "./cat-identity.js";
import { chordChips } from "./shortcuts.js";
import { ICON_TEAM } from "./icons.js";
import { applyCardColumns, remPx } from "./columns.js";
import { groupKeyOf, COLLAPSE_BAND, COLLAPSE_FAV, isCollapsed, collapseCtrlHtml, setCardsFoldable, isCardFolded, cardFoldSig } from "./collapse.js";
import { isFavourite, ePackEpoch, pack } from "./pack.js";
import { statsLift, statsRecentUse } from "./desk-stats.js";
import { ICON_INTENT_LINK, _STAR } from "./icons.js";
import { CATS, nextContentLang } from "./content-model.js";
import { cardBodyHtml } from "./card-body.js";
import { cardFillKey } from "./rail-list.js";
import { cardDrag } from "./list-pointer.js";
import { eApplyRecency } from "./recency.js";
import { deckSettle } from "./deck.js";
import { cssEsc } from "./css-esc.js";
import { markEntrySel } from "./entry-walk.js";
import { scrollPageTop } from "./page-scroll.js";
import { edSubjectSoon } from "./dialog.js";
import { scheduleCutScan } from "./cut-text.js";
import { markSearchHits } from "./search-marks.js";
import { syncEmptyMark } from "./empty-mark.js";
import { closeNotePane } from "./note-pane.js";
import { cards, intentIdxs, setShown, shown, cats, setPendingScrollHit, putEntrySel, lang, entrySel, pendingScrollHit, semiKind, cardCounts, wholeThingEmpty } from "./app-state.js";
import { hooks } from "./hooks.js";
import { teamJoinShown, teamJoinEmptyHtml, wireTeamJoinEmpty, teamCanJoin } from "./team-join.js";
import { mixCards, scheduleSearchRank } from "./search-meaning.js";
// The render pass: filter, order, group, and hand the list the items it should hold. Every
// surface that changes what is shown ends here, and this is the only writer of `shown`.

/* A SEARCH LETS A REPLY THIS DESK COPIES LATELY RISE a few places, but only inside its own band and
   tier: key = place less lift, a tie going to the one that stood ahead. */
function liftByUse(hits,sc){
  const use=statsRecentUse(pack);
  if(!use.size) return;
  let at=0;
  while(at<hits.length){
    const g=sc.get(hits[at]);
    let end=at+1;
    while(end<hits.length && sc.get(hits[end]).band===g.band && sc.get(hits[end]).tier===g.tier) end++;
    const run=hits.slice(at,end).map((m,i)=>({m,i,k:i-statsLift(use.get(String(m.id)))}));
    if(run.some(o=>o.k!==o.i)){
      run.sort((a,b)=>a.k-b.k||a.i-b.i);
      run.forEach((o,i)=>{ hits[at+i]=o.m; });
    }
    at=end;
  }
}
/* THE DESK'S ORDER FOR A QUERY, shared by the list and the picker: `keep` is which cards may
   appear at all, and the answer is the matches in the order the list shows them, with `sc` the
   scores the list's separator reads. */
function rankedCards(terms,keep){
  ensureCardOrder();
  // Filter first, order second, so scoring only ever touches entries that already matched.
  const hits=cards.filter(m=>{
    if(!keep(m)) return false;
    // Macro search: title + keywords + notes + full EN/PL text (not titles only)
    return cardMatchesSearch(m, terms);
  });
  // Also read below, to place the tier separator between the two groups.
  const sc=new Map();
  if(terms.length){
    /* Sort key: intent band -> tier -> score -> cmpCardDisplay.
       BAND: linkage is a band, not a tiebreaker - as a tiebreaker the linked entries
       interleaved with textually higher-scoring cards and the green rings scattered, so
       the sort and the colours disagreed. An intent states what the customer wants; the
       query narrows within it. Same predicate as the green ring, so customs are covered
       by construction; with no intent every card lands in band 1 and this is inert.
       TIER/SCORE: category order cannot be the outer key - it is what buried the real
       answers. cmpCardDisplay breaks the last tie; catOrder/cardOrder are read, never
       mutated - the pill regroup's own contract. */
    const aterms=intentAffinityGroups();  // once per render, not once per card
    hits.forEach(m=>{
      const s=cardSearchScore(m, terms, aterms);
      s.band=(intentIdxs.length && cardHitsSelectedIntent(m)) ? 0 : 1;
      sc.set(m, s);
    });
    hits.sort((a,b)=>{
      const A=sc.get(a), B=sc.get(b);
      if(A.band!==B.band) return A.band-B.band;
      if(A.tier!==B.tier) return A.tier-B.tier;
      if(A.score!==B.score) return B.score-A.score;
      return cmpCardDisplay(a,b);
    });
    liftByUse(hits,sc);
  }else{
    // Intent bands / category+fav groups, then manual order within each band.
    hits.sort(cmpCardDisplay);
  }
  return {hits,sc};
}

const searchWords=()=>String((intentEl&&intentEl.value)||"").trim();
/* The search's empty line, one block, so a meaning-only list can keep the same sentence the empty list shows. */
function searchMissHtml(){
  return '<div class="empty"><p class="e-none">'+esc(t("No reply for {WHAT}")).split("{WHAT}").join('<b>'+esc(searchWords())+'</b>')
    +'</p><p>'+esc(t("{KEY} clears the search.")).replace("{KEY}","<kbd>Esc</kbd>")+'</p></div>';
}
/* THE SENTENCE ABOVE THE REPLIES: how many, and for what, while a search, a scenario or a category is on. The number it
   says (word matches, linked replies, the category's replies) also decides the larger setting. */
function sayFound(terms,wordN){
  const el=$("#found");
  if(!el) return;
  let n=0, what="", form="{COUNT} for {WHAT}";
  if(terms.length){ n=wordN; what=wordN ? searchWords() : ""; }
  else if(intentIdxs.length){
    n=shown.filter(m=>cardHitsSelectedIntent(m)).length;
    what=intentIdxs.map(i=>intentNavName(i)).filter(Boolean).join(", ");
  }else if(cats.length){ n=shown.length; what=cats.map(k=>CATS[k]||k).join(", "); form="{COUNT} in {WHAT}"; }
  const html=(what && shown.length)
    ? t(form).split("{COUNT}").join(esc(counted(n,"{N} reply","{N} replies")).replace(/\d+/,"<b>$&</b>"))
        .split("{WHAT}").join('<b>'+esc(what)+'</b>')
    : "";
  list.classList.toggle("e-few", !!html && n>0 && n<=6);
  if(el.eSaid===html) return;
  el.eSaid=html;
  el.innerHTML=html;
  el.hidden=!html;
  if(html) hugDottedGround(el);
}
/* The model's cards, after the word matches. noMatchHtml and label are already escaped. Nothing is drawn
   when the model added no card. With no word match the empty line stays, or the list would read as a word hit. */
function meaningBoundaryHtml(wordCount, tailCount, noMatchHtml, label){
  if(!tailCount) return "";
  let h="";
  if(!wordCount && noMatchHtml) h+=noMatchHtml;
  h+='<div class="list-sep e-meaning"><i></i><span>'+label+'</span><i></i></div>';
  return h;
}

function render(){
  remPx();   // while the style is still clean: see remPx
  closeNotePane();
  edSubjectSoon();
  cancelLangChunks();
  flagFrame();
  const terms=cardSearchTerms();
  scheduleSearchRank();
  syncPillCounts();
  const keep=m=>cardInActiveCats(m,terms);
  const ranked=rankedCards(terms,keep);
  const sc=ranked.sc;
  const mixed=mixCards(ranked.hits,keep);
  const wordN=mixed?ranked.hits.length:0;
  const tailN=mixed?mixed.length-ranked.hits.length:0;
  setShown(mixed||ranked.hits);
  sayFound(terms, mixed ? wordN : shown.length);   // before the columns and decks measure the replies

  if(!shown.length){
    /* An empty category needs no prose: the add-card is the whole answer and already
       names the category, so it becomes the first (only) card. The message stays where no
       add-card can stand in - a search with no hits, or All on an empty Etiuda. */
    const oneCat=(cats.length===1) ? cats[0] : null;
    list.innerHTML=terms.length
      ? searchMissHtml()
      /* A sealed catalog this desk cannot open, or a request to join its team, is what the empty desk says first. */
      : (wholeThingEmpty() && teamJoinShown()) ? teamJoinEmptyHtml()
      : (wholeThingEmpty()
        ? '<div class="empty empty-desk">'
          + '<h2>' + esc(t("Etiuda Desk is ready for its first replies.")) + '</h2>'
          + (teamCanJoin()
            ? '<p class="e-lede">' + esc(t("Most people answer from their team's catalog. Joining the team brings it to this desk, with every update after.")) + '</p>' /* plant:empty-lede */
              + '<div class="e-joinp" id="emptyJoinPanel">'
              + '<div class="e-join-t">' + ICON_TEAM + esc(t("Join your team")) + '</div>' /* plant:empty-panel-head */
              + '<p>' + esc(t("The team leader invites this account by its email address. The invitation appears here.")) + '</p>' /* plant:empty-panel-line */
              + '<div class="e-joinp-slot" id="emptyInvite"></div>' /* plant:empty-slot */
              + '<div class="e-joinp-hint">' + esc(t("No invitation yet? The team leader sends one.")) + '</div>' /* plant:empty-hint */
              + '</div>'
              + '<div class="mid-or">' + esc(t("Working on your own?")) + ' ' /* plant:empty-quiet */
              + '<button type="button" class="btn" id="emptyLoad">' + esc(t("Load catalog file")) + '</button></div>'
            : '<button type="button" class="btn" id="emptyLoad">' + esc(t("Load catalog file")) + '</button>')
          + '</div>'
        /* A chosen category with nothing in it: the same quiet drawing as the other empty
           states, but the category's own icon, so it says WHICH shelf is bare. Only when the
           category really holds no cards; filtered to nothing is a different sentence, and
           there is none to write for it. */
        : (oneCat
          ? (cardCounts[oneCat] ? "" : '<div class="empty empty-cat">'+catIconSvg(oneCat,"cat-ic empty-ic")
              +esc(t("This category is empty."))
              /* With nowhere to keep a reply its key opens nothing (card-editor.js syncAddFab). */
              +(hooks.catalogHeld() ? '<br><br>'+esc(t("Press"))+' '+chordChips("newCard")+' '+esc(t("to create a reply here.")) : '')+'</div>')
          : '<div class="empty">'+esc(t("Nothing here yet."))+'</div>'));
    wireTeamJoinEmpty(list.querySelector(".e-join"));
    const ei=$("#emptyLoad");
    if(ei) ei.onclick=hooks.importCatalogHere;
    hooks.syncAddFab();
    hooks.syncNextDock();
    applyCardColumns();
    deckSettle();
    setPendingScrollHit(false);
    putEntrySel(null);
    markSearchHits(terms);
    syncEmptyMark(null);
    hugDottedGround(list);
    return;
  }
  const other = nextContentLang(lang);
  /* One separator, marking whichever boundary is the meaningful one: with an intent the
     linked / not-linked edge (the band); without one the "about it" / "merely mentions
     it" edge (the tier). Never both - two lines in a result list reads as structure the
     user has to decode. */
  const sepByBand = terms.length && intentIdxs.length;
  const sepGroup = m => { const s=sc.get(m)||{}; return sepByBand ? s.band : s.tier; };
  const sepLabel = t(sepByBand ? "not linked to your scenario" : "also mentions your search");
  const dragTip = terms.length
    ? t("A search ranks the replies by relevance; clear it to order them yourself")
    : t(intentIdxs.length
        ? "Drag header to reorder within the same highlight group"
        : "Drag header to reorder within the same highlight group; same category only");
  /* Landmarks show whenever the list is RESTING: macro search is relevance-ordered and
     carries its own tier separator above, so a query hides them; an intent only changes what
     the first landmark is, it does not remove them all. The hidden tail is one "put away"
     zone and gets no labels. */
  const groupList = !terms.length;
  setCardsFoldable(groupList);
  /* Owning up to a spelling fix, ahead of everything the list holds. Prepending it costs the
     first landmark its `:first-child` zero top margin, which is right: there is content above
     it now, so the gap it was suppressing is the gap it should have. */
  const spellNote=(eSpellFix&&eSpellFix.length)
    ? '<div class="e-spellfix">'+esc(t("Searched for"))+' '+eSpellFix.map(f=>'<b>'+esc(f.to)+'</b>').join(" "+esc(t("and"))+" ")
      +' · '+esc(t("you typed"))+' '+eSpellFix.map(f=>esc(f.from)).join(" "+esc(t("and"))+" ")+'</div>'
    : "";
  /* One pass for the counts the separators show. Done here rather than inside the map
     because a separator is emitted before its cards, so the number has to exist first. */
  const groupN={};
  if(groupList) shown.forEach(m=>{
    const k=groupKeyOf(m); groupN[k]=(groupN[k]||0)+1; });
  /* A lone category is no landmark: its heading only repeats the pill, and a fold on the one
     group on screen would blank it. The band and favourites headings stay: they say why. */
  const gk=Object.keys(groupN);
  const soloCat=gk.length===1 && gk[0]!==COLLAPSE_BAND && gk[0]!==COLLAPSE_FAV;
  /* ITEMS, not one string: a separator is rebuilt every render and a card may be KEPT,
     so the two are carried apart even though they are joined again right below. */
  /* Shared by every card this render: the two languages. Per-card inputs ride on cardFillKey().
     The search terms are ABSENT because no card's markup reads them (the marks are painted over
     it), and signing them rebuilt every card on every settle. */
  /* dragTip is deliberately ABSENT: it names the current selection, so signing it would
     rebuild all 257 cards on the very action this exists to make cheap. patchCard sets it. */
  const renderKey=String(uiLang())+"|"+String(typeof lang!=="undefined"?lang:"");
  const items=shown.map((m,i)=>{
    const hit=cardHitsSelectedIntent(m);
    const catHit=cardHitsAlwaysCat(m);
    const fav=isFavourite(m.id);
    const band=displayBandKey(m);
    /* Under its own category's heading, which carries the glyph already, the card's title goes without it. */
    const own=groupList && !soloCat && !inIntentBand(m) && !(favBlockOn() && fav);
    let sepH="";
    /* The list is sorted 0 then 1 on whichever key sepGroup picks, so there is exactly
       one transition. Sits between cards and takes no part in drag or focus logic - card
       drag resolves through .closest(".card"), block focus walks .txt; this is neither. */
    if(terms.length && i>0 && sepGroup(shown[i-1])===0 && sepGroup(m)===1){
      sepH+='<div class="list-sep"><i></i><span>'+esc(sepLabel)+'</span><i></i></div>';
    }
    /* The model's cards start at wordN, after every card the words matched. */
    if(tailN && i===wordN){
      sepH+=meaningBoundaryHtml(wordN,tailN,wordN?"":searchMissHtml(),esc(t("Close in meaning")));
    }
    /* Resting landmarks: the favourites header, the INTENT band header, then a category
       separator at every change below - all between cards, no part in drag or focus.
       Category changes INSIDE a band are deliberately silent: everything under that
       heading is there for the same reason, and the categories resume when it ends. */
    if(groupList && !soloCat){
      const prevM=i>0?shown[i-1]:null;
      /* Gated on the BLOCK, not on the star. Without favBlockOn() here, a starred card in a
         filtered view still counted as ending a favourites block that was never drawn, and
         the category separator fired a second time under it. */
      const prevFav=!!(favBlockOn() && prevM && isFavourite(prevM.id));
      const band=inIntentBand(m), prevBand=prevM?inIntentBand(prevM):false;
      const fav=favBlockOn() && isFavourite(m.id);
      if(band && i===0){
        /* The band spans every column rather than being dealt into one - it is a result set,
           not a shelf, and burying the most relevant cards in column one would be the whole
           point of the exercise undone. FOLDED there is no set to bury: the heading takes a
           column like any other and the categories come up beside it, which is what folding
           was asked for. `e-bandsep` is what the column layout keys on. */
        sepH+='<div class="list-sep e-catsep e-bandsep'+(isCollapsed(COLLAPSE_BAND)?'':' e-span')
          +'"><span>'+ICON_INTENT_LINK
          +esc(t("Matching your scenario"))+'</span>'
          +collapseCtrlHtml(COLLAPSE_BAND,groupN[COLLAPSE_BAND]||0)+'</div>';
      }else if(fav && i===0){
        sepH+='<div class="list-sep e-favsep"><span><svg class="e-favstar" viewBox="0 0 20 20" aria-hidden="true" focusable="false">'+_STAR+'</svg>'+esc(t("Favourites"))+'</span>'
          +collapseCtrlHtml(COLLAPSE_FAV,groupN[COLLAPSE_FAV]||0)+'</div>';
      }else if(!band && !fav && (!prevM || prevBand || prevFav || prevM.c!==m.c)){
        const _sl=catSlot(m.c);
        sepH+='<div class="list-sep e-catsep"><span data-k="'+esc(m.c||"")+'"'+(_sl>=0?' data-ec="'+_sl+'"':'')+'>'
          +catIconSvg(m.c)+esc(CATS[m.c]||t("No category"))+'</span>'
          +collapseCtrlHtml(String(m.c||""),groupN[String(m.c||"")]||0)+'</div>';
      }
    }
    /* FOLDED: the heading is already in h, so returning here keeps the landmark and
       drops everything under it. Gated on groupList, so a search - which draws no
       groups at all - can never hide a hit behind a fold. */
    /* Folded: the heading is in sepH and there is no card to keep, so the item carries no id. */
    if(groupList && !soloCat && isCollapsed(groupKeyOf(m)))
      return {sepH:sepH, id:null};
    /* Built only when asked: a card the pool keeps needs its markup only for a badge it gains. */
    let built=null;
    const body=()=>built||(built=cardBodyHtml(m,i,{hit:hit,catHit:catHit,fav:fav,band:band,own:own,other:other,dragTip:dragTip}));
    return {sepH:sepH, body:body, id:m.id,
      sig:ePackEpoch+"|"+renderKey+"|"+cardFillKey(m)
        +"|"+(entrySel&&entrySel.id===m.id?entrySel.vi:-1)+"|"+editionMarkSig(m.id)+"|"+flagSig(String(m.id||""))+"|"+rewordSig(m.id)+"|"+shareSig(m)+"|"+cardFoldSig(m.id),
      hit:hit, catHit:catHit, hidden:!!m._hidden, folded:isCardFolded(m.id), rw:!isCardFolded(m.id) && !!rewordShown(m), busy:!isCardFolded(m.id) && (rewordRun(m.id)||{}).state==="wait", i:i, band:band, own:own,
      dragging:!!(cardDrag&&cardDrag.moved&&cardDrag.key===m.id),
      dragTip:dragTip};
  });
  paintList(editionBarHtml()+spellNote,items);
  hooks.syncAddFab();
  hooks.syncNextDock();
  /* Last thing before anything measures the list: everything above builds one flat
     sequence, and this is the only step that knows about columns. */
  applyCardColumns();
  settleFreshCards();
  // Every caller that measures after a render reads the decks at rest: see deckSettle.
  deckSettle();
  eApplyRecency();

  // Drop focus if that block disappeared after filter/reorder
  if(entrySel && !list.querySelector('.card[data-id="'+cssEsc(entrySel.id)+'"] .txt[data-v="'+entrySel.vi+'"]')){
    putEntrySel(null);
  }

  if(pendingScrollHit){
    setPendingScrollHit(false);
    // Wait a frame so layout has the new cards, then reveal the first intent-linked entry.
    requestAnimationFrame(()=>{
      /* The FIRST intent-hit, deliberately - with an openers category that is an opener, and
         that is the point: the cold open adapted to this intent is worth seeing first.
         Aiming past the openers at the first intent-specific card was tried and reverted.
         The scroll tolerates a standing category filter: it looks for a linked card and
         does nothing when the filter hides them all. */
      const hit=list.querySelector(".card.intent-hit .txt[data-v]");
      if(!hit) return;
      const card=hit.closest(".card[data-id]");
      /* The reveal is for the eyes; the mark follows only when the cards hold the arrows.
         An armed run keeps them on the rail, and a mark nothing walks must never show. */
      if(card && semiKind!=="intent") putEntrySel({id:card.dataset.id, vi:+hit.dataset.v});
      markEntrySel();
      /* Only scroll if the entry is not already ON SCREEN - centring unconditionally slid
         the list hundreds of px to move a card already readable, which is what read as
         juddering. The header is sticky, so "visible" starts at its underside, not 0. */
      const hdr=document.querySelector("header");
      const top=(hdr?hdr.getBoundingClientRect().bottom:0)+12;
      const r=hit.getBoundingClientRect();
      if(r.top>=top && r.bottom<=window.innerHeight-12) return;
      /* With a band the answer is AT THE TOP by construction - go there, no hunting. */
      const target=intentBandOn() ? (list.querySelector(".e-bandsep") || hit) : hit;
      // The first thing in the list means the top of the page - see scrollPageTop().
      const firstBlock=list.querySelector(".card, .e-bandsep");
      if(firstBlock && (firstBlock===target || firstBlock.contains(target) || target.contains(firstBlock))){
        scrollPageTop(); return;
      }
      target.scrollIntoView({block:intentBandOn()?"start":"center",behavior:mgReduceMotion()?"auto":"smooth"});
    });
  } else {
    markEntrySel();
  }
  /* Scheduled, not immediate: a title's width is not settled until its column is dealt and
     the card it sits in has been laid out. */
  scheduleCutScan();
  markSearchHits(terms);
  syncEmptyMark(null);
  hugDottedGround(list);
}
export {
  rankedCards,
  render,
};
