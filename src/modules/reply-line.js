/* WHAT HAPPENED TO A REPLY IS SAID IN ONE LINE UNDER IT: the flag and the paraphrase draw it here, after the revision's own
   question (choices.js), so card-body.js has one place for what stands under a reply. Its acts are data-line, answered in list-pointer.js. */
import { esc } from "./esc.js";
import { cssEsc } from "./css-esc.js";
import { t } from "./ui-lang.js";
import { ICON_X } from "./icons.js";

const lineAct=(act,word,main)=>'<button type="button" class="'+(main?"btn primary":"e-line-t")+'" data-line="'+act+'">'+esc(word)+'</button>';
const lineShut=act=>'<button type="button" class="e-line-x" data-line="'+act+'" title="'+esc(t("Close"))+'" aria-label="'+esc(t("Close"))+'">'+ICON_X+'</button>';
/* `said` is HTML the caller escaped; the acts are lineAct and lineShut. */
function replyLine(kind,said,acts){
  return '<div class="e-line '+kind+'" role="status" data-i18n-skip><span class="e-line-say">'+said+'</span>'
    +(acts?'<span class="e-line-acts">'+acts+'</span>':'')+'</div>';
}
/* The words a bubble about a reply stands below: its last block, or the card where it shows none. */
function replyText(id){
  const c=document.querySelector('#list .card[data-id="'+cssEsc(id)+'"]');
  if(!c) return null;
  const txt=c.querySelectorAll(":scope > .txt");
  return txt.length ? txt[txt.length-1] : c;
}

export {
  replyLine,
  lineAct,
  lineShut,
  replyText
};
