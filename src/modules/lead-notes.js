/* THE TEAM LEADER'S NOTES FOR REVISIONS THAT LOADED BY THEMSELVES, in a bubble under the catalog's name until it is closed. A note is
   kept from the moment its revision is found, so one passed over by a newer revision still has its note here; nothing is fetched for it.
   Kept in the layer of its catalog, on this computer alone. */
import { lsGet, lsSet, lsDel, layerNsOf } from "./storage.js";
import { storedCatalog, editionNameOf, editionLabel, editionSaid } from "./catalog.js";
import { editionNoteText } from "./edition-changes.js";
import { editionCountWords } from "./edition-panel.js";
import { catalogLangs } from "./content-model.js";
import { hangNotice } from "./pack.js";
import { dismissNode } from "./motion.js";
import { hooks } from "./hooks.js";
import { t, uiLang } from "./ui-lang.js";

const LEAD_NOTES="LeadNotes";
/* {seen, list}: the highest rev whose note was closed, and the notes since: {rev, e, langs, notes}, with `counts` once it loaded by itself. */
function notesOf(c){
  let v=null;
  try{ v=JSON.parse(lsGet(layerNsOf(c)+LEAD_NOTES)||"null"); }catch(e){}
  const list=v && Array.isArray(v.list) ? v.list.filter(x=>x && Number.isFinite(x.rev) && x.notes && typeof x.notes==="object") : [];
  return {seen:v && Number.isFinite(v.seen) ? v.seen : 0, list:list};
}
function keepNotes(c,rec){
  const key=layerNsOf(c)+LEAD_NOTES;
  if(!rec.seen && !rec.list.length){ lsDel(key); return; }
  const now=JSON.stringify(rec);
  if(lsGet(key)!==now) lsSet(key,now);
}
/* The leader's next revision found, its signature verified: its note is kept, and shown once the catalog in use is that revision or a later one. */
function leadNoteFound(c){
  const rec=notesOf(c), rev=+c.rev;
  if(!editionNoteText(c,uiLang()) || rev<=rec.seen) return;
  rec.list=rec.list.filter(x=>x.rev!==rev)
    .concat([{rev:rev, e:editionNameOf(c).e, langs:catalogLangs(c).map(code=>({code:code})), notes:c.notes}]);
  keepNotes(c,rec);
}
/* The revision about to load by itself, with what it brings. */
function leadNoteLoads(c,counts){
  const rec=notesOf(c), mine=rec.list.find(x=>x.rev===+c.rev);
  if(!mine) return;
  mine.counts=counts;
  keepNotes(c,rec);
}
/* A revision a person loaded was read in its offer, so the notes it passed go, but for those of revisions that had loaded by themselves.
   An older one loaded on purpose brings the notes after it back to be read. */
function leadNotesAsked(c){
  const rec=notesOf(c);
  if(rec.seen>+c.rev) rec.seen=+c.rev;
  rec.list=rec.list.filter(x=>x.rev>+c.rev || !!x.counts);
  keepNotes(c,rec);
}
/* The notes nobody has closed, newest first: those of the catalog in use, up to the revision loaded. */
function leadNotesDue(){
  const held=storedCatalog();
  if(!held || held.rev==null) return [];
  return notesOf(held).list.filter(x=>x.rev<=+held.rev).sort((a,b)=>b.rev-a.rev);
}

let noteEl=null, noteSaid="", noteTimer=0, notePressed=false, noteAgain=null;
const NOTE_EVERY_MS=2000;
const noteUp=()=>!!noteEl && noteEl.isConnected;
/* Whether the bubble on the page holds that revision's note. */
function leadNoteShown(rev){ return noteUp() && leadNotesDue().some(x=>x.rev===+rev); }
const onPage=()=>{ setTimeout(()=>{ if(noteUp() && noteAgain) noteAgain(); },0); };
function takeNoteDown(){
  if(noteUp()) dismissNode(noteEl);
  noteEl=null; noteSaid=""; notePressed=false;
  ["input","click"].forEach(n=>document.removeEventListener(n,onPage));
}
function closeLeadNotes(){
  const held=storedCatalog(), due=leadNotesDue();
  if(held && due.length){
    const rec=notesOf(held);
    rec.seen=Math.max(rec.seen,due[0].rev);
    rec.list=rec.list.filter(x=>x.rev>+held.rev);
    keepNotes(held,rec);
  }
  takeNoteDown();
  if(noteAgain) noteAgain();
}
const put=(box,tag,cls,words)=>{ const n=document.createElement(tag); if(cls) n.className=cls; n.textContent=words; box.appendChild(n); return n; };
function drawNotes(due){
  const all=document.createElement("div");
  all.className="eln-scroll";
  due.forEach(x=>{
    const one=document.createElement("div"), name={r:x.rev, e:String(x.e||"")};
    one.className="eln-rev";
    if(x.counts){
      put(one,"h3","",editionSaid(name,t("Rev {R} loaded from the team leader"),t("Revision {E} loaded from the team leader")));
      const counts=editionCountWords(x.counts);
      if(counts.length) put(one,"div","eln-counts",counts.join(", "));
    } else put(one,"h3","eln-passed",editionLabel(name));
    put(one,"small","",t("Note from the team leader"));
    put(one,"p","eln-note",editionNoteText(x,uiLang()));
    all.appendChild(one);
  });
  const old=noteEl.querySelector(".eln-scroll"), row=noteEl.querySelector(".tour-actions");
  if(old) old.remove();
  noteEl.insertBefore(all,row);
  row.querySelector("button").textContent=t("Close");
}
function openLeadNotes(pressed){
  const due=leadNotesDue();
  if(noteUp() || !due.length) return;
  const el=document.createElement("div"), row=document.createElement("div"), x=document.createElement("button");
  el.id="eLeadNote";
  el.className="bub bub-ask e-notice e-lead-note";
  el.setAttribute("role","status");
  el.setAttribute("data-side","none");
  el.setAttribute("data-i18n-skip","");
  row.className="tour-actions";
  x.type="button"; x.className="btn"; x.onclick=closeLeadNotes;
  row.appendChild(x); el.appendChild(row);
  // Escape is the bubble's only while the keyboard is in it: it took no focus, so the key belongs to the desk.
  el.addEventListener("keydown",e=>{ if(e.key!=="Escape") return; e.preventDefault(); e.stopPropagation(); closeLeadNotes(); });
  noteEl=el; notePressed=!!pressed; noteSaid=JSON.stringify([uiLang(),due]);
  drawNotes(due);
  hangNotice(el,"#catNow",{width:380});
  ["input","click"].forEach(n=>document.addEventListener(n,onPage));
}
/* Says whether notes wait folded in the dot. Opened at a gap, the bubble folds away once a conversation starts or an editor or a screen is in
   front; opened by a press it stands through the one it was pressed in. The catalog's question hangs from the same name, so the bubble gives it the place. */
function syncLeadNotes(atGap,asked,again){
  noteAgain=again;
  clearTimeout(noteTimer); noteTimer=0;
  const due=leadNotesDue();
  if(!due.length){ takeNoteDown(); return false; }
  noteTimer=setTimeout(again,NOTE_EVERY_MS);
  if(noteTimer && noteTimer.unref) noteTimer.unref();
  if(noteUp()){
    const busy=!hooks.betweenConversations();
    if(!busy) notePressed=false;
    if(asked() || (busy && !notePressed)) takeNoteDown();
    else {
      const says=JSON.stringify([uiLang(),due]);
      if(says!==noteSaid){ noteSaid=says; drawNotes(due); }
    }
  } else if(!asked() && atGap()) openLeadNotes(false);
  return !noteUp();
}

export {
  leadNoteFound,
  leadNoteLoads,
  leadNotesAsked,
  leadNoteShown,
  openLeadNotes,
  syncLeadNotes
};
