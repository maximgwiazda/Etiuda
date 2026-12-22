/* THE FLAG ON THE DESK: the card's own button, its blue bubbles and the mark beside the card's name. card-flag.js keeps
   the facts and decides them; this file draws them and answers the clicks. */
import { flagOffered, flagCard, flagNote, unflagCard, cardFlag, flagSeen, flagEndedIds, flagFileList } from "./card-flag.js";
import { ICON_FLAG } from "./icons.js";
import { hangBubble } from "./bubble.js";
import { dismissNode, cutLeaves } from "./motion.js";
import { esc } from "./esc.js";
import { cssEsc } from "./css-esc.js";
import { eLayer } from "./storage.js";
import { t, toastRefusal } from "./ui-lang.js";
import { hooks } from "./hooks.js";

/* WHETHER A FLAG CAN BE MADE costs the shell a look at the catalog in use and the share, so it is asked once and kept:
   asked again after the desk starts again, when the window comes back to the front, and after a press it refused. */
let offered=null, focusWired=false;
function flagOfferedNow(){
  if(offered===null){
    offered=!!flagOffered();
    if(!focusWired && typeof addEventListener==="function"){
      focusWired=true;
      addEventListener("focus",()=>{
        const was=offered;
        offered=null;
        if(flagOfferedNow()!==was) hooks.render();
      });
    }
  }
  return offered;
}
function forgetFlagOffered(){ offered=null; }
/* The card whose "Sent to the team leader" stands, the full-refusal bubble, and the answer whose bubble stands: that answer's
   mark is still drawn to hang from, though opening it has already told the desk it was seen. */
let sentOpen="", answerOpen=null, fullOpen="";
/* The cards with a flag or an outcome, read once per draw: every change to either draws again (card-flag.js, tell; an
   edition's take starts the desk again), so the others need no read of their own. */
let flagged=null;
function flagState(id){
  if(answerOpen && answerOpen.id===id) return {state:"answered", outcome:answerOpen.outcome};
  if(flagged && !flagged.has(id)) return null;
  const f=cardFlag(id);
  if(!f || (f.state==="answered" && f.outcome==="gone")) return null;
  return f;
}
/* What the card's markup depends on, for the render's signature. */
function flagSig(id){
  const f=flagState(id);
  return (flagOfferedNow()?"o":"")+(f?f.state+(f.outcome||""):"")+(sentOpen===id?"+":"");
}
function flagButtonHtml(id){
  if(!flagOfferedNow()) return "";
  const lit=!!flagState(id);
  const w=esc(t("This looks wrong"));
  return '<button type="button" class="flag-btn'+(lit?" on":"")+'" data-act="flag" title="'+w+'" aria-label="'+w+'" aria-pressed="'
    +(lit?"true":"false")+'" aria-expanded="'+(sentOpen===id?"true":"false")+'">'+ICON_FLAG+'</button>';
}
function flagMarkHtml(id){
  const f=flagState(id);
  if(!f) return "";
  if(f.state==="sent") return '<span class="cflag">'+ICON_FLAG+esc(t("With the team leader"))+'</span>';
  return '<button type="button" class="cflag answered" data-act="flag-answer" aria-haspopup="dialog">'+ICON_FLAG+esc(t("Answered"))+'</button>';
}
const cardSel=id=>'#list .card[data-id="'+cssEsc(id)+'"]';
const markOf=id=>document.querySelector(cardSel(id)+' > .chead .cflag');
const buttonOf=id=>document.querySelector(cardSel(id)+' > .chead .cacts [data-act="flag"]');

let closeOpen=null;
/* "back" gives the focus to the card's own button, as a close from inside the bubble does. */
function closeFlagBubbles(back){ if(closeOpen) closeOpen(back?"back":undefined, true); }
/* A press on the card's own button or its mark is theirs to answer, never a press outside. */
function pressOnOwn(id, target){
  const b=buttonOf(id), m=markOf(id);
  return !!((b && b.contains(target)) || (m && m.contains(target)));
}
/* One bubble at a time. Esc, its own close and a press anywhere outside it close it; `after` runs once it has gone.
   `keep`, for a bubble that holds typing, sees to it as it closes: false holds the bubble open, unless the close cannot
   wait (`now`: "esc", or true where its view is gone or another bubble is opening). */
function flagBubble(id, html, origin, width, after, keep){
  closeFlagBubbles();
  const el=document.createElement("div");
  el.className="bub bub-ask e-flag-bub";
  el.setAttribute("role","dialog");
  el.setAttribute("data-side","none");
  el.setAttribute("aria-labelledby","eFlagT");
  el.innerHTML=html;
  cutLeaves();
  document.body.appendChild(el);
  hangBubble(el, origin, {width:width, leave:()=>close(undefined, true)});
  const outside=e=>{ if(!el.contains(e.target) && !pressOnOwn(id, e.target)) close(true); };
  /* Closed from inside, the focus goes back to the card's own button. */
  const close=(how, now)=>{
    if(closeOpen!==close) return;
    if(keep && !keep(now) && !now) return;
    closeOpen=null;
    const back=how==="back" || (!how && el.contains(document.activeElement));
    document.removeEventListener("pointerdown",outside,true);
    dismissNode(el);
    after();
    hooks.render();
    const to=back && buttonOf(id);
    if(to) try{ to.focus({preventScroll:true}); }catch(e){}
  };
  closeOpen=close;
  document.addEventListener("pointerdown",outside,true);
  el.addEventListener("keydown",e=>{
    if(e.key!=="Escape") return;
    e.preventDefault(); e.stopPropagation(); close(undefined, "esc");
  });
  const done=el.querySelector('[data-flag="done"]');
  if(done) done.onclick=()=>close();
  return {el:el, close:close};
}
/* A flag that still stands after the press could not be withdrawn. */
function takeFlagBack(id){
  if(unflagCard(id)) return;
  const f=cardFlag(id);
  if(f && f.state==="sent") toastRefusal(t("The change could not be saved on this computer, so the flag was not withdrawn. If it was already sent, the team leader still sees it."));
}
/* A note typed and not sent, by catalog and card: Esc keeps it here, in the page alone, and the bubble shows it again. */
const waiting=new Map();
const waitingKey=id=>eLayer()+id;
function showFlagSent(id){
  const at=waitingKey(id);
  const hint=t("What looks wrong (optional)");
  let note=null, why=null;
  /* The note as typed, written; a refused one is said under the box, or as a toast where the bubble cannot stay. */
  const send=now=>{
    const got=flagNote(id, note.value);
    if(!got || !got.refused) return true;
    const line=got.refused==="not-written" ? t("The note could not be saved on this computer, so it was not sent. The flag itself stands.")
      : got.refused==="too-long" ? t("The note can be up to 500 characters long.")
      : t("The note holds a character it cannot keep, such as a line break or a tab.");
    note.setAttribute("aria-invalid","true");
    why.textContent=line;
    why.hidden=false;
    if(now) toastRefusal(line);
    return false;
  };
  const b=flagBubble(id,
    '<h3 id="eFlagT">'+esc(t("Sent to the team leader"))+'</h3>'
    +'<p>'+esc(t("The team leader sees this in Studio. The answer comes in the team's next revision. Details of what needs correcting can be added here."))+'</p>'
    +'<input type="text" class="e-flag-note" placeholder="'+esc(hint)+'" aria-label="'+esc(hint)+'" spellcheck="false" autocomplete="off">'
    +'<p class="e-flag-why" role="alert" hidden></p>'
    +'<div class="tour-actions"><button type="button" class="btn" data-flag="back">'+esc(t("Take it back"))+'</button>'
    +'<button type="button" class="btn primary" data-flag="done">'+esc(t("Done"))+'</button></div>',
    ()=>buttonOf(id)||markOf(id), 360, ()=>{ if(sentOpen===id) sentOpen=""; }, now=>{
      const sent=now!=="esc" && (!note.value || send(now));
      if(sent || !note.value) waiting.delete(at); else if(now) waiting.set(at,note.value);
      return sent || now==="esc";
    });
  note=b.el.querySelector(".e-flag-note"); why=b.el.querySelector(".e-flag-why");
  note.value=waiting.get(at)||"";
  /* A note the flag refuses keeps the bubble and every typed character, and the line under it says why. */
  note.addEventListener("keydown",e=>{
    if(e.key!=="Enter" || e.isComposing) return;
    e.preventDefault();
    b.close();
  });
  note.addEventListener("input",()=>{ note.removeAttribute("aria-invalid"); why.hidden=true; why.textContent=""; });
  b.el.querySelector('[data-flag="back"]').onclick=()=>{ note.value=""; takeFlagBack(id); b.close(); };
  try{ note.focus({preventScroll:true}); }catch(e){}
}
/* THE ANSWER IS ITS OUTCOME ALONE. Opening it is the agent having seen it. A card that is gone has nowhere to show it. */
function showFlagAnswer(id){
  if(closeOpen && answerOpen && answerOpen.id===id){ closeFlagBubbles(true); return; }
  const f=cardFlag(id);
  if(!f || f.state!=="answered") return;
  if(f.outcome==="gone"){ flagSeen(id); return; }
  answerOpen={id:id, outcome:f.outcome};
  const b=flagBubble(id,
    '<h3 id="eFlagT">'+esc(t("The team leader has answered"))+'</h3>'
    +'<p>'+esc(f.outcome==="changed" ? t("The reply has been corrected.") : t("Left as it is."))+'</p>'
    +'<div class="tour-actions"><button type="button" class="btn primary" data-flag="done">'+esc(t("Done"))+'</button></div>',
    ()=>markOf(id), 300, ()=>{ if(answerOpen && answerOpen.id===id) answerOpen=null; });
  const seen=flagSeen(id);
  try{ b.el.querySelector('[data-flag="done"]').focus({preventScroll:true}); }catch(e){}
  return seen;
}
/* THE 101ST FLAG IS NOT SENT, and the bubble from the button says so. A flag taken back or answered leaves the count, which
   is what the second sentence promises (tests/desk-flag.mjs holds both). */
function showFlagFull(id){
  fullOpen=id;
  const b=flagBubble(id,
    '<p id="eFlagT">'+esc(t("This desk has already sent as many flags on this catalog as it can, so this one was not sent."))
    +' '+esc(t("The limit eases as the team leader answers."))+'</p>'
    +'<div class="tour-actions"><button type="button" class="btn primary" data-flag="done">'+esc(t("Done"))+'</button></div>',
    ()=>buttonOf(id), 300, ()=>{ if(fullOpen===id) fullOpen=""; });
  try{ b.el.querySelector('[data-flag="done"]').focus({preventScroll:true}); }catch(e){}
}
/* The card's button: a press sends the flag first and then says so; on a lit flag it takes the flag back, opens the
   answer where one has come, or opens the bubble again over a note still waiting. */
function flagPressed(id){
  /* While its bubble stands, the button closes it and does nothing else: taking the flag back is the bubble's own. */
  if(closeOpen && (sentOpen===id || fullOpen===id || (answerOpen && answerOpen.id===id))){ closeFlagBubbles(true); return; }
  const f=flagState(id);
  if(f && f.state==="answered"){ showFlagAnswer(id); return; }
  if(f && waiting.has(waitingKey(id))){ closeFlagBubbles(); sentOpen=id; showFlagSent(id); return; }
  if(f){ closeFlagBubbles(); takeFlagBack(id); return; }
  sentOpen=id;
  const got=flagCard(id);
  if(!got || got.refused){
    sentOpen="";
    if(got && got.refused==="not-offered") offered=null;
    hooks.render();
    if(got && got.refused==="full") showFlagFull(id);
    else if(got && got.refused==="not-written") toastRefusal(t("The flag could not be saved on this computer, so it was not sent."));
    return;
  }
  showFlagSent(id);
}
/* An outcome whose card the edition took away is told as seen, after the draw that found it. */
let goneAsked=false;
function flagFrame(){
  let ended=[];
  try{
    ended=flagEndedIds();
    flagged=new Set(flagFileList().map(f=>f.card).concat(ended));
  }catch(e){ flagged=null; }
  if(goneAsked) return;
  const gone=ended.filter(id=>{ const f=cardFlag(id); return f && f.outcome==="gone"; });
  if(!gone.length) return;
  goneAsked=true;
  setTimeout(()=>{ goneAsked=false; gone.forEach(id=>flagSeen(id)); },0);
}

export {
  flagOfferedNow,
  forgetFlagOffered,
  flagSig,
  flagButtonHtml,
  flagMarkHtml,
  flagPressed,
  showFlagAnswer,
  closeFlagBubbles,
  flagFrame
};
