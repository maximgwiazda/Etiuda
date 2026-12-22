import { nextContentLang } from "./content-model.js";
import { cardCommits, cardLang, findCard, parts } from "./card-model.js";
import { blockLang, bumpUseCount, manualToastMsg, missingBlockMsg, readyText } from "./list-pointer.js";
import { eCopyFeedback } from "./pops.js";
import { eNoteRecent } from "./recency.js";
import { t, toast } from "./ui-lang.js";
import { copy } from "./mark.js";
import { entrySel, shown } from "./app-state.js";
import { withAgentName } from "./agent.js";

/** Copy the focused block (or other language at the same part index). */
function copyEntrySel(otherLang){
  if(!entrySel) return false;
  const m=findCard(entrySel.id)||shown.find(x=>x&&x.id===entrySel.id);
  if(!m) return false;
  /* The pinned language is what is on screen, so it is what a copy means - and what the
     other-language shortcut flips away from. */
  const selEl=document.querySelector("#list .txt.sel");
  const card=selEl && typeof selEl.closest==="function" ? selEl.closest(".card[data-id]") : null;
  const shown_l=card && card.dataset.id===m.id ? blockLang(selEl,m) : cardLang(m);
  const l=otherLang?nextContentLang(shown_l):shown_l;
  const ps=parts(m,l);
  if(!ps.length){ toast(t("No {LANG} version for this reply").replace("{LANG}",l.toUpperCase())); return true; }
  const vi=Math.max(0, entrySel.vi|0);
  if(vi>=ps.length){ toast(missingBlockMsg(m,l,vi)); return true; }
  const id=entrySel.id;
  withAgentName(ps[vi],()=>{
    const text=readyText(m,ps[vi],l);
    if(text!=null) copy(text, manualToastMsg(m, l, vi, ps.length), cardCommits(m), tab=>{
      bumpUseCount(id, l, vi, tab);
      eCopyFeedback(id,vi);   // wash the selected block + recency trace, same as a click
    });
  },document.querySelector("#list .txt.sel"),m);
  return true;
}
/** Copy a card's block `vi` in the language it shows, or with `other` the next one, from outside the
 *  list: the question for the agent's name hangs from `anchor`, and the trace of recent copies is
 *  kept as a click would. */
function copyCardPart(id, vi, anchor, other){
  const m=findCard(id);
  if(!m) return false;
  const l=other ? nextContentLang(cardLang(m)) : cardLang(m), ps=parts(m,l);
  if(!ps.length){ toast(t("No {LANG} version for this reply").replace("{LANG}",l.toUpperCase())); return true; }
  const k=Math.max(0, vi|0);
  if(k>=ps.length){ toast(missingBlockMsg(m,l,k)); return true; }
  withAgentName(ps[k],()=>{
    // The copy is made before the step, which the lanes and the action button answer with motion.
    const text=readyText(m,ps[k],l);
    if(text!=null) copy(text, manualToastMsg(m, l, k, ps.length), cardCommits(m), tab=>{
      bumpUseCount(m.id, l, k, tab);
      eNoteRecent(m.id,k);
    });
  },anchor,m);
  return true;
}

export {
  copyCardPart,
  copyEntrySel
};
