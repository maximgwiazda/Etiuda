import { eHost } from "./host.js";
import { edUnsaved, edWaiting, edTypingNow, edTypingBack, edParkedBack } from "./dialog.js";
import { factsUnsaved, factsTypingNow, factsTypingBack } from "./facts.js";
import { CARD_KIND } from "./card-editor.js";
import { SCENARIO_KIND, CATEGORY_KIND } from "./editors.js";
import { flagTypingNow, flagTypingBack } from "./card-flag-desk.js";

/* WHAT IS TYPED AND NOT SAVED, the editors', Quick facts' and the flag note's together: counted for the close question, taken as plain data to go
   aside with its person (tabs.js heldTypingNow), and given back. It stands above both, so main.js alone imports it. */
/* Where the system cannot seal, nothing typed is on the disk past a close, so what waits counts with the open editors. */
const unsealed=()=>{ const h=eHost(); return !!h && h.tabsSealed===false; };
function unsavedEditors(){ return edUnsaved()+factsUnsaved()+(unsealed() ? edWaiting() : 0); }
function heldTyping(){ return {editors:edTypingNow(), facts:factsTypingNow(), flag:flagTypingNow()}; }
/* Every kind of editor, so that kept typing can open one before any is open. */
const editorKinds=()=>[CARD_KIND, SCENARIO_KIND, CATEGORY_KIND];
/* Each kind asks by its own key whether the entry is still here. */
const openers=()=>Object.fromEntries(editorKinds().map(k=>[k.place, k.back]));
/* What an editor left waiting for this catalog, at a start in place. */
function typingParked(){ edParkedBack(openers()); }
function typingBack(t){
  const waits=edTypingBack(t.editors, openers());
  factsTypingBack(t.facts);
  flagTypingBack(t.flag);
  return waits.length ? {editors:waits} : null;
}

export { unsavedEditors, heldTyping, typingBack, typingParked };
