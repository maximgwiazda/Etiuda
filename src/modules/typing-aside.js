import { edUnsaved, edTypingNow, edTypingBack } from "./dialog.js";
import { factsUnsaved, factsTypingNow, factsTypingBack } from "./facts.js";
import { findCard } from "./card-model.js";
import { openCardEditor } from "./card-editor.js";
import { flagTypingNow, flagTypingBack } from "./card-flag-desk.js";
import { openIntentEditor, openCategoryEditor } from "./editors.js";
import { intentIdxOfId } from "./intent-id.js";
import { CATS } from "./content-model.js";

/* WHAT IS TYPED AND NOT SAVED, the editors', Quick facts' and the flag note's together: counted for the close question, taken as plain data to go
   aside with its person (tabs.js heldTypingNow), and given back. It stands above both, so main.js alone imports it. */
function unsavedEditors(){ return edUnsaved()+factsUnsaved(); }
function heldTyping(){ return {editors:edTypingNow(), facts:factsTypingNow(), flag:flagTypingNow()}; }
function typingBack(t){
  /* An entry no longer here is not opened: a reply, a scenario or a category by its id. */
  edTypingBack(t.editors, {
    card: id=>{ if(id==null || findCard(id)) openCardEditor(id); },
    intent: id=>{ const i=id==null ? null : intentIdxOfId(id); if(i==null || i>=0) openIntentEditor(i); },
    category: k=>{ if(k!=null && CATS[k]) openCategoryEditor(k); }});
  factsTypingBack(t.facts);
  flagTypingBack(t.flag);
}

export { unsavedEditors, heldTyping, typingBack };
