import { CONTENT_LANGS } from "./content-model.js";
import { ICON_CHEVRON_R, ICON_EDIT, ICON_EYE_OPEN, ICON_EYE_SHUT, ICON_STAR_OFF, ICON_STAR_ON, _NOTE, _svg } from "./icons.js";
import { isCardFolded, cardFoldOffered } from "./collapse.js";
import { stampHtml } from "./card-chain.js";
import { cardDrag } from "./list-pointer.js";
import { altLabelAt, cardCommits, cardLang, cardTitle, noteFor, parts, rewordRun, rewordShown } from "./card-model.js";
import { catMarkHtml, catSlot } from "./cat-identity.js";
import { esc } from "./esc.js";
import { escFilled, fill, FILL_A, FILL_B, FILL_M_A, FILL_M_B } from "./intent-text.js";
import { cardFieldKey } from "./card-fields.js";
import { editionMarkOf, editionWasText, editionDiffHtml } from "./edition-marks.js";
import { editionSaid } from "./catalog.js";
import { wordDiff } from "./edition-changes.js";
import { choiceHtml } from "./choices.js";
import { intentOrder, intentIsAway } from "./intent-id.js";
import { movedCardIds } from "./card-order.js";
import { railActive } from "./rail-panel.js";
import { t } from "./ui-lang.js";
import { entrySel, lang, intentIdxs, editionView } from "./app-state.js";
import { flagButtonHtml, flagLineHtml } from "./card-flag-desk.js";
import { shareButtonHtml, shareFromBadgeHtml, shareKeptBadgeHtml } from "./card-share.js";
import { rewordButtonHtml, rewordLineHtml, rewordDiffParts } from "./card-reword.js";

/* The card body, extracted so a language flip can rebuild one card at a time - the
   render map and the flip's idle chunks must write the same bytes (verifyPool checks).
   ctx carries the map's per-card locals; everything else the body reads is global. */
/* THE HIDE CONTROL IS OFF, NOT REMOVED: the mechanic (hideCard, the grey, the foot of the category, the click branch in
   list-pointer.js) stays whole, and this switch draws the control again. */
let cardHideButton=false;
function setCardHideButton(on){ cardHideButton=!!on; }
function cardBodyHtml(m,i,ctx){
  const hit=ctx.hit, catHit=ctx.catHit, fav=ctx.fav, band=ctx.band,
        other=ctx.other, dragTip=ctx.dragTip;
  let cardH="";
    const foldOn=cardFoldOffered(m.id), folded=foldOn && isCardFolded(m.id);
    const rw=folded?null:rewordShown(m), run=folded?null:rewordRun(m.id), busy=!!run && run.state==="wait";
    cardH+='<div class="card'+(m._hidden?" is-hidden":"")+(folded?" is-folded":"")+(rw?" rw-on":"")+(busy?" rw-busy":"")+(hit?" intent-hit":"")+(catHit?" cat-hit":"")+(ctx.own?" in-own":"")
      +(cardDrag&&cardDrag.moved&&cardDrag.key===m.id?" dragging":"")
      +'" data-i="'+i+'" data-id="'+esc(m.id||'')+'" data-rank="'+esc(band)+'"'
      +(catSlot(m.c)>=0?' data-ec="'+catSlot(m.c)+'"':'')
      +' title="'+esc(dragTip)+'">';
    cardH+='<div class="chead">';
    /* data-i18n-skip: a card title is the employer's content, and so is the name on the mark's
       slot. Nothing sweeps the card list today, but the marker travels with the markup. A card
       has exactly one category, so the mark is simply its own - no counting, unlike a rail row. */
    cardH+=catMarkHtml(m.c,t("No category"))+'<span class="ctitle" data-i18n-skip>'+esc(cardTitle(m))+'</span>'+(cardCommits(m)?stampHtml("cstamp"):"");
    /* Captured rather than appended inline: a kept card has its badges added and removed by
       patchCard(), and they must be the same bytes a rebuild would have written. */
    const hitBadge='<span class="cbadge hit" title="'+esc(t("Linked to the selected scenario"))+'">'+esc(t("Linked"))+'</span>';
    const catBadge='<span class="cbadge cat" title="'+esc(t("In a supporting category, relevant regardless of the scenario"))+'">'+esc(t("Also helps"))+'</span>';
    if(hit) cardH+=hitBadge;
    if(catHit) cardH+=catBadge;
    if(fav) cardH+='<span class="cbadge fav" title="'+esc(t("Favourite"))+'">'+esc(t("fav"))+'</span>';
    /* Moved counts as edited now that order is content: the card differs from the one
       the catalog shipped, even though its words do not. So does a card of your own. */
    if(m._custom || m._overridden || movedCardIds().has(m.id))
      cardH+='<span class="cbadge ed" title="'+esc(t("Changed or added by you, not what the catalog shipped"))+'">'+esc(t("mod"))+'</span>';
    cardH+=shareFromBadgeHtml(m)+shareKeptBadgeHtml(m);
    // What the loaded edition brought, worn until the card is next copied (edition-marks.js).
    const edMark=editionMarkOf(m.id);
    if(edMark) cardH+='<span class="cbadge edn" title="'+esc(edMark.k==="new" ? editionSaid(edMark,t("New in rev {R}"),t("New in revision {E}"))
        : editionSaid(edMark,t("Changed in rev {R}"),t("Changed in revision {E}")))+'">'
      +esc(edMark.k==="new"?t("new"):t("changed"))+'</span>';
    const favTip=t(fav?"Remove from Favourites":"Add to Favourites");
    /* Hide is a toggle now that hidden entries stay on the list - the card itself is where you
       undo it. Delete lives only in Manage, so an irreversible action is never one stray click
       away while you are working a chat. */
    const hideTip=t(m._hidden
      ? "Show this reply again"
      : (fav ? "Put this reply away: it greys out at the foot of this category and loses its star"
             : "Put this reply away: it greys out at the foot of this category"));
    const foldTip=t(folded?"Unfold this reply":"Fold this reply");
    const foldBtn=foldOn
      ? '<button type="button" class="card-fold'+(folded?" shut":"")+'" data-act="fold" title="'+esc(foldTip)+'" aria-label="'+esc(foldTip)+'"'
        +' aria-expanded="'+(folded?"false":"true")+'">'+ICON_CHEVRON_R+'</button>' : '';
    const hideBtn=cardHideButton
      ? '<button type="button" class="'+(m._hidden?"":"danger")+'" data-act="hide" title="'+esc(hideTip)+'" aria-label="'+esc(hideTip)+'">'+(m._hidden?ICON_EYE_SHUT:ICON_EYE_OPEN)+'</button>' : '';
    const _note=noteFor(m);
    cardH+='<span class="cacts">'+(folded?'':rewordButtonHtml())
      +(_note ? '<button type="button" data-act="note" title="'+esc(t("Internal note"))+'" aria-label="'+esc(t("Internal note"))+'" aria-expanded="false">'+_svg("ic",_NOTE)+'</button>' : '')
      +'<button type="button" data-act="edit" title="'+esc(t("Edit this reply"))+'" aria-label="'+esc(t("Edit this reply"))+'">'+ICON_EDIT+'</button>'
      +shareButtonHtml(m)
      +flagButtonHtml(String(m.id||""))
      +hideBtn+foldBtn
      +'<button type="button" class="star-btn'+(fav?" on":"")+'" data-act="fav" title="'+esc(favTip)+'" aria-label="'+esc(favTip)+'" aria-pressed="'+(fav?"true":"false")+'">'+(fav?ICON_STAR_ON:ICON_STAR_OFF)+'</button>'
      +'</span></div>';
    /* A folded card is its header alone, as a folded group leaves only its heading. */
    if(folded) return {cardH:cardH+flagLineHtml(String(m.id||""))+'</div>', hitBadge:hitBadge, catBadge:catBadge};
    /* A pinned card shows the version it speaks, not the one the toggle names. */
    const _L=cardLang(m);
    /* Spec 2.6: the primary is untinted and every other language shares the secondary tint.
     Written as "is it Polish" while there were two, which tinted nothing at all on a desk
     whose primary is Polish. */
  /* A stand-in, the card having no text in the language asked for, shows its language mark at rest. */
  const standIn=_L!==(CONTENT_LANGS.indexOf(m.lockLang)>-1 ? m.lockLang : lang);
  const ps=parts(m,_L), cls=(_L===CONTENT_LANGS[0]?"":" plx")+(standIn?" standin":""), edDiff=rw ? rewordDiffParts(m,_L,ps,rw) : editionDiffParts(m,_L,ps);
    if(ps.length){
      // _L, never lang: on a pinned card the badge must name the language actually shown.
      const many=ps.length>1, word=m.seq?t("STEP"):_L.toUpperCase();
      cardH+=ps.map((p,vi)=>{
        const on=entrySel&&entrySel.id===m.id&&entrySel.vi===vi?" sel":"";
        const label=m.seq?"":altLabelAt(m,_L,vi);
        const tag=word+(label?" "+label:(many?" "+(vi+1)+"/"+ps.length:""));
        // role=button tells assistive tech these blocks act, not just read. No tabindex on
        // purpose: 200+ stops would swamp the tab order, and ↑↓/Enter already drive them.
        return '<div class="txt'+cls+on+'" role="button" data-v="'+vi+'" data-l="'+esc(_L)+'"'+(many?' title="'+esc(t("Click to copy, or drag to reorder these"))+'"':' title="'+esc(t("Click to copy"))+'"')+'>'+
        /* The language mark waits for the pointer or the keys, except on a stand-in; a step's or an alternative's number stands. */
        '<span class="tag">'+(m.seq ? esc(tag) : '<i class="lm">'+esc(word)+'</i>'+esc(tag.slice(word.length)))+'</span>'+
        (tag.length>4?'<i class="troom" style="--n:'+tag.length+'"></i>':'')+
        (edDiff&&edDiff[vi]!=null?edDiff[vi]:escFilled(fill(p,m,true)))
        +(busy && vi===ps.length-1 ? '<i class="rw-run" aria-hidden="true"></i>' : '')+'</div>';
      }).join("");
    } else {
      // a one-language card, which the maintenance panel counts: the other language's text is all it has
      cardH+='<div class="miss">'+esc(t("No {LANG} version for this reply").replace("{LANG}",_L.toUpperCase()))
         +' - '+esc(t("switch to {LANG} to use it").replace("{LANG}",other.toUpperCase()))+'.</div>';
    }
    cardH+=choiceHtml(m,_L)+rewordLineHtml(m)+flagLineHtml(String(m.id||""));
    // In-card chips only when the side rail is off - otherwise the left panel is the list.
    const sws=(lang==="pl"?(m.swpl||m.sw):(m.sw||m.swpl));
    if(sws && !railActive()) cardH+=swapStripHtml(sws);
    cardH+='</div>';
  return {cardH:cardH, hitBadge:hitBadge, catBadge:catBadge};
}
/* A changed card marks its new words until it is next copied; under the edition pill the words it had stand struck beside them. Only where
   the catalog's own text is on screen and splits into as many blocks as before, and outside the pill not where most of it is new. */
function editionDiffParts(m,L,ps){
  if(m._overridden) return null;
  const key=cardFieldKey("body",L), was=key?editionWasText(m.id,key):null;
  if(was==null) return null;
  const old=parts(Object.assign({},m,{[key]:was}),L);
  if(old.length!==ps.length) return null;
  const words={del:t("before:")+" ", ins:t("now:")+" "};
  // The markers escFilled() turns into spans, mapped the same way.
  const marks=[[FILL_A,'<span class="fillx">'],[FILL_B,"</span>"],[FILL_M_A,'<span class="fillmiss">'],[FILL_M_B,"</span>"]];
  const html=ps.map((p,i)=>editionDiffHtml(fill(old[i],m,true),fill(p,m,true),marks,words));
  if(editionView) return html;
  const ops=wordDiff(String(was),String(m[key]||"")), size=k=>ops.filter(o=>o.op===k).reduce((n,o)=>n+o.text.length,0);
  if(size("ins")>size("same")) return null;
  return html.map(h=>h && h.replace(/<del class="e-del">[\s\S]*?<\/del>/g,""));
}
/* The card list is outside the language sweep, so every word here goes through t() as it is drawn. */
function swapStripHtml(sws){
  // How-to on the tooltip: this strip sits inside a card the agent is reading at speed
  return '<div class="swap" title="'+esc(t("Click to pick, again to clear, and hold Ctrl for several"))+'"><b>'
    +esc(t("Scenario:"))+'</b> '+
    intentOrder.filter(si=>!intentIsAway(si)).map(si=>{
      const s=sws[si]; if(s==null) return "";
      return '<code'+(intentIdxs.indexOf(si)>-1?' class="on"':'')+' data-si="'+si+'">'+
        esc(s)+'</code>';
    }).join("")+'</div>';
}

export {
  setCardHideButton,
  cardBodyHtml,
  swapStripHtml
};
