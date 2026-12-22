/* THE TEAM LEADER'S NOTES FOR REVISIONS THAT LOADED BY THEMSELVES, said in the revision's bubble (revision.js) until it is read. A note is
   kept from the moment its revision is found, so one passed over by a newer revision still has its note here; nothing is fetched for it.
   Kept in the layer of its catalog, on this computer alone. */
import { lsGet, lsSet, lsDel, layerNsOf } from "./storage.js";
import { storedCatalog, editionNameOf } from "./catalog.js";
import { editionNoteText } from "./edition-changes.js";
import { catalogLangs } from "./content-model.js";
import { uiLang } from "./ui-lang.js";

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

/* Read in the revision's bubble: the notes of the revisions loaded are not shown again. */
function closeLeadNotes(){
  const held=storedCatalog(), due=leadNotesDue();
  if(!held || !due.length) return;
  const rec=notesOf(held);
  rec.seen=Math.max(rec.seen,due[0].rev);
  rec.list=rec.list.filter(x=>x.rev>+held.rev);
  keepNotes(held,rec);
}

export {
  leadNoteFound,
  leadNoteLoads,
  leadNotesAsked,
  leadNotesDue,
  closeLeadNotes
};
