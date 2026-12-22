/* THE AGENT'S OWN WORDING AGAINST THE TEAM'S NEW TEXT. Where a revision changes a reply the agent has rewritten, their wording stays
   in use and the new text stands under it until they answer. `pack.unanswered[id]` is {was, r, e}: per body field the text their
   wording was written over, and the revision that last changed it. The offered text is always the catalog's own, so it is not stored. */
import { pack, packSnapshot, packUndoFor, savePack } from "./pack.js";
import { baseCard, cardTitle, findCard, splitPartsRaw } from "./card-model.js";
import { cardFieldKey } from "./card-fields.js";
import { CONTENT_LANGS } from "./content-model.js";
import { v2PartText } from "./catalog-v2.js";
import { editionDiffHtml, editionMarks, keepMarksHere, useEditionMark } from "./edition-marks.js";
import { escFilled, fill, FILL_A, FILL_B, FILL_M_A, FILL_M_B } from "./intent-text.js";
import { esc } from "./esc.js";
import { t, offerUndo, editionDay } from "./ui-lang.js";
import { originOf } from "./dom.js";
import { cssEsc } from "./css-esc.js";
import { hooks } from "./hooks.js";

/** The open question for reply `m` in language `L`, or null: only while their words still differ from the catalog's. */
function choiceOf(m,L){
  const key=cardFieldKey("body",L), rec=(pack.unanswered||{})[m && m.id], o=(pack.overrides||{})[m && m.id];
  if(!key || !rec || !rec.was || !(key in rec.was) || !o || o[key]==null) return null;
  const base=baseCard(m.id);
  if(!base || String(base[key]==null?"":base[key])===String(o[key])) return null;
  return {key:key, was:String(rec.was[key]), now:String(base[key]==null?"":base[key]), base:base, r:rec.r, e:rec.e};
}
function hasChoice(id){
  const m=findCard(id);
  return !!m && CONTENT_LANGS.some(l=>!!choiceOf(m,l));
}
// Alternatives read as the card shows them, one under the other.
const readable=(v,alt)=>alt ? splitPartsRaw(v).map(v2PartText).join("\n\n") : v;
/** The new text under the reply, or "". */
function choiceHtml(m,L){
  const c=choiceOf(m,L);
  if(!c) return "";
  const b=Object.assign({},m,c.base);
  const marks=[[FILL_A,'<span class="fillx">'],[FILL_B,"</span>"],[FILL_M_A,'<span class="fillmiss">'],[FILL_M_B,"</span>"]];
  const was=fill(readable(c.was,c.base.alt),b,true), now=fill(readable(c.now,c.base.alt),b,true);
  const html=editionDiffHtml(was,now,marks,{del:t("before:")+" ", ins:t("now:")+" "}) || escFilled(now);
  const head=c.r!=null ? t("Changed in rev {R}. Your own wording is in use.").split("{R}").join(String(c.r))
    : t("Changed in revision {E}. Your own wording is in use.").split("{E}").join(editionDay(c.e||""));
  return '<div class="e-own" data-id="'+esc(m.id)+'"><div class="e-own-h">'
    +esc(head)
    +'</div><div class="e-own-t" data-i18n-skip>'+html+'</div><div class="rw-ans">'
    +'<button type="button" class="btn" data-choice="keep">'+esc(t("Keep mine"))+'</button>'
    +'<button type="button" class="btn" data-choice="take">'+esc(t("Take the new text"))+'</button></div></div>';
}
/* Taking the new text drops their words in the fields asked about, and the shape that came with them once no words of theirs are left. */
function takeWords(id,rec){
  const o=(pack.overrides||{})[id];
  if(!o) return;
  Object.keys(rec.was).forEach(k=>{ delete o[k]; });
  if(!CONTENT_LANGS.some(l=>cardFieldKey("body",l) in o)){ delete o.alt; delete o.seq; }
  if(!Object.keys(o).some(k=>k!=="changedAt")) delete pack.overrides[id];
}
/** An answer, keep or take, with its Undo. */
function answerChoice(id,take){
  const rec=(pack.unanswered||{})[id];
  if(!rec) return;
  const at=document.querySelector('#list .card[data-id="'+cssEsc(id)+'"] .e-own');
  const from=originOf(at, ()=>document.querySelector('#list .card[data-id="'+cssEsc(id)+'"] > .chead'));
  const title=cardTitle(findCard(id)||{}), marks=editionMarks(), held=marks ? JSON.stringify(marks) : null;
  const before=packSnapshot();
  if(take) takeWords(id,rec);
  delete pack.unanswered[id];
  const back=packUndoFor(before);
  savePack([id]);
  // Keeping theirs reads the new words and declines them; taking them leaves them marked until the reply is copied.
  if(!take) useEditionMark(id);
  hooks.rebuildCards();
  offerUndo((take ? t("The team's text is in use: {TITLE}") : t("Your own wording stays in use: {TITLE}")).split("{TITLE}").join(title), ()=>{
    back();
    savePack([id]);
    keepMarksHere(held);
    hooks.rebuildCards();
  }, null, from);
}

export {
  choiceOf,
  hasChoice,
  choiceHtml,
  answerChoice
};
