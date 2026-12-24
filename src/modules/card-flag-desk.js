/* THE FLAG ON THE DESK: the card's own button, its blue bubbles and the line under the reply. card-flag.js keeps
   the facts and decides them; this file draws them and answers the clicks. */
import { flagOffered, flagCard, flagNote, unflagCard, cardFlag, flagSeen, flagEndedIds, flagFileList } from "./card-flag.js";
import { ICON_FLAG } from "./icons.js";
import { hangBubble } from "./bubble.js";
import { dismissNode, cutLeaves } from "./motion.js";
import { esc } from "./esc.js";
import { cssEsc } from "./css-esc.js";
import { t, toastRefusal, offerUndo } from "./ui-lang.js";
import { replyLine, lineAct, lineShut, replyText } from "./reply-line.js";
import { hooks } from "./hooks.js";
import { eLayer } from "./storage.js";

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
/* The card whose note bubble stands. */
let sentOpen="";
/* The cards with a flag or an outcome, read once per draw: every change to either draws again (card-flag.js, tell; an
   edition's take starts the desk again), so the others need no read of their own. */
let flagged=null;
function flagState(id){
  if(flagged && !flagged.has(id)) return null;
  const f=cardFlag(id);
  if(!f || (f.state==="answered" && f.outcome==="gone")) return null;
  return f;
}
/* What the card's markup depends on, for the render's signature. */
function flagSig(id){
  const f=flagState(id);
  return (flagOfferedNow()?"o":"")+(f?f.state+(f.outcome||"")+(f.author?"a":"")+(f.passed?"p":"")+(f.waits?"w":"")+(f.note||""):"")+(sentOpen===id?"+":"");
}
function flagButtonHtml(id){
  if(!flagOfferedNow()) return "";
  const lit=!!flagState(id);
  const w=esc(t("This looks wrong"));
  return '<button type="button" class="flag-btn'+(lit?" on":"")+'" data-act="flag" title="'+w+'" aria-label="'+w+'" aria-pressed="'
    +(lit?"true":"false")+'" aria-expanded="'+(sentOpen===id?"true":"false")+'">'+ICON_FLAG+'</button>';
}
/* With the team leader, with the note, or what came of it, under the reply until it is taken back or closed. */
function flagLineHtml(id){
  const f=flagState(id);
  if(!f) return "";
  if(f.passed) return replyLine("e-line-flag", ICON_FLAG+esc(t("The team leader has passed this on to the catalog's author."))+(f.note ? " <q>"+esc(f.note)+"</q>" : ""), lineAct("unflag", t("Take it back")));
  if(f.state==="sent") return replyLine("e-line-flag", ICON_FLAG+esc(f.waits ? t("Waiting to be sent") : t("With the team leader"))+(f.note ? ": <q>"+esc(f.note)+"</q>" : ""),
    lineAct("note", f.note ? t("Change the note") : t("Add a note"))+lineAct("unflag", t("Take it back")));
  return replyLine("e-line-ans", ICON_FLAG+esc(f.outcome==="changed" ? f.author ? t("The catalog's author has changed this reply.") : t("The team leader has corrected this reply.")
    : f.outcome==="unlisted" ? t("The team no longer uses this catalog, so this will not be answered.")
    : f.author ? t("The catalog's author has looked and left it as it is.") : t("The team leader has looked and left it as it is.")), lineShut("seen"));
}
/* The line's acts (list-pointer.js): true where `act` was one of them. */
function flagLineAct(id, act){
  if(act==="note"){ sentOpen=id; showFlagNote(id, true); }
  else if(act==="unflag") withdrawFlag(id);
  else if(act==="seen"){ flagSeen(id); hooks.render(); }
  else return false;
  return true;
}
const buttonOf=id=>document.querySelector('#list .card[data-id="'+cssEsc(id)+'"] > .chead .cacts [data-act="flag"]');

let closeOpen=null;
/* "back" gives the focus to the card's own button, as a close from inside the bubble does. */
function closeFlagBubbles(back){ if(closeOpen) closeOpen(back?"back":undefined); }
/* A press on the card's own button is its own to answer, never a press outside. */
function pressOnOwn(id, target){
  const b=buttonOf(id);
  return !!(b && b.contains(target));
}
/* A press that closed a bubble has yet to click: a redraw before that would replace what is under the pointer. */
function drawAfterPress(){
  const up=()=>{
    document.removeEventListener("pointerup",up,true);
    document.removeEventListener("pointercancel",up,true);
    setTimeout(()=>hooks.rebuildCards(),0);
  };
  document.addEventListener("pointerup",up,true);
  document.addEventListener("pointercancel",up,true);
}
/* One bubble at a time. Esc, its own close and a press anywhere outside it close it, and so does a view left behind or another
   bubble opening; `after` runs on every one of those ways once it has gone. */
function flagBubble(id, html, origin, width, after){
  closeFlagBubbles();
  const el=document.createElement("div");
  el.className="bub bub-ask e-flag-bub";
  el.setAttribute("role","dialog");
  el.setAttribute("data-side","none");
  el.setAttribute("aria-labelledby","eFlagT");
  el.innerHTML=html;
  cutLeaves();
  document.body.appendChild(el);
  hangBubble(el, origin, {width:width, leave:()=>close()});
  const outside=e=>{ if(!el.contains(e.target) && !pressOnOwn(id, e.target)) close("outside"); };
  /* Closed from inside, the focus goes back to the card's own button. */
  const close=how=>{
    if(closeOpen!==close) return;
    closeOpen=null;
    const back=how==="back" || (!how && el.contains(document.activeElement));
    document.removeEventListener("pointerdown",outside,true);
    dismissNode(el);
    after(how==="outside");
    if(how==="outside") drawAfterPress(); else hooks.render();
    const to=back && buttonOf(id);
    if(to) try{ to.focus({preventScroll:true}); }catch(e){}
  };
  closeOpen=close;
  document.addEventListener("pointerdown",outside,true);
  el.addEventListener("keydown",e=>{
    if(e.key!=="Escape") return;
    e.preventDefault(); e.stopPropagation(); close();
  });
  const done=el.querySelector('[data-flag="done"]');
  if(done) done.onclick=()=>close();
  return {el:el, close:close};
}
/* A flag taken back, with its Undo: the reply flagged again, the note with it. A flag that still stands after the press could not
   be withdrawn. */
function withdrawFlag(id, typed){
  const had=cardFlag(id), note=typed===undefined ? had && had.note : typed;
  if(!unflagCard(id)){
    const f=cardFlag(id);
    if(f && f.state==="sent") toastRefusal(t("The change could not be saved on this computer, so the flag was not withdrawn. If it was already sent, the team leader still sees it."));
    return;
  }
  offerUndo("Taken back from the team leader", ()=>{
    const got=flagCard(id);
    if(got && !got.refused && note) saveFlagNote(id, note);
    hooks.render();
  });
}
/* The note as typed, on the flag that stands: a line break or a tab, which the flag cannot keep, is a space. An answered
   flag keeps no note, so the typing is then measured against `was`, what the box opened with. */
function saveFlagNote(id, typed, was, undrawn){
  const f=cardFlag(id);
  if(!f) return;
  const v=String(typed).replace(/[\u0000-\u001f\u007f]+/g," ").trim().slice(0,500);
  if(v===((f.state==="sent" ? f.note : was)||"")) return;
  if(f.state!=="sent"){ toastRefusal(t("The note was not sent: the team leader has already answered.")); return; }
  const got=flagNote(id, v, undrawn);
  if(got && got.refused) toastRefusal(t("The note was not saved: this computer refused it. The flag itself was sent."));
}
/* The box in the bubble that stands, for the session that keeps what is typed and not saved (typing-aside.js). */
let noteBox=null;
function flagTypingNow(){
  if(!noteBox || !noteBox.el.isConnected) return null;
  const f=cardFlag(noteBox.id), v=noteBox.el.value;
  return f && v.trim()!==((f.state==="sent" ? f.note : noteBox.was)||"") ? {card:noteBox.id, note:v, at:noteBox.at} : null;
}
/* Typing kept over a restart is saved where it stood: the note of the flag it was typed for, in the catalog it was typed in. */
function flagTypingBack(typed){
  if(typed && typed.at===eLayer() && typeof typed.card==="string" && typeof typed.note==="string") saveFlagNote(typed.card, typed.note);
}
/* The note to the team leader, written however the bubble is left. */
function showFlagNote(id, again){
  const f=cardFlag(id)||{}, hint=t("What looks wrong? (optional)");
  let back=false, note=null;
  const b=flagBubble(id,
    '<h3 id="eFlagT">'+esc(again ? t("Note to the team leader") : t("Sent to the team leader"))+'</h3>'
    +'<p>'+esc(t("The answer is shown under the reply."))+'</p>'
    +'<input type="text" class="e-flag-note" maxlength="500" value="'+esc(f.note||"")+'" placeholder="'+esc(hint)+'" aria-label="'+esc(hint)+'" spellcheck="false" autocomplete="off">'
    +'<div class="tour-actions"><button type="button" class="btn" data-flag="back">'+esc(t("Take it back"))+'</button>'
    +'<button type="button" class="btn primary" data-flag="done">'+esc(t("Done"))+'</button></div>',
    ()=>replyText(id)||buttonOf(id), 372, pressing=>{
      if(sentOpen===id) sentOpen="";
      if(!back) saveFlagNote(id, note.value, f.note, pressing);
      noteBox=null;
    });
  note=b.el.querySelector(".e-flag-note");
  noteBox={id:id, el:note, was:f.note||"", at:eLayer()};
  note.addEventListener("keydown",e=>{
    if(e.key!=="Enter" || e.isComposing) return;
    e.preventDefault();
    b.close();
  });
  b.el.querySelector('[data-flag="back"]').onclick=()=>{ back=true; withdrawFlag(id, note.value); b.close(); };
  try{ note.focus({preventScroll:true}); }catch(e){}
}
/* The card's button: a press sends the flag first and then says so; on a lit flag it opens the note again. A flag taken back or
   answered leaves the count of a hundred. */
function flagPressed(id){
  /* While its bubble stands, the button closes it and does nothing else: taking the flag back is the bubble's own. */
  if(closeOpen && sentOpen===id){ closeFlagBubbles(true); return; }
  let f=flagState(id);
  /* An answer read is out of the way: the press flags the reply anew. */
  if(f && f.state==="answered"){ flagSeen(id); f=null; }
  if(f){ closeFlagBubbles(); sentOpen=id; showFlagNote(id, true); return; }
  closeFlagBubbles();
  sentOpen=id;
  const got=flagCard(id);
  if(!got || got.refused){
    sentOpen="";
    if(got && got.refused==="not-offered") offered=null;
    hooks.render();
    if(got && got.refused==="full") toastRefusal(t("Not sent: 100 of your flags still wait for an answer."));
    else if(got && got.refused==="not-written") toastRefusal(t("Not sent: the flag could not be saved on this computer."));
    return;
  }
  showFlagNote(id);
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
  flagLineHtml,
  flagLineAct,
  flagPressed,
  flagTypingNow,
  flagTypingBack,
  closeFlagBubbles,
  flagFrame
};
