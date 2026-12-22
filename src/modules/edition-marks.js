/* WHAT A LOADED EDITION BROUGHT, kept on the cards it changed or added until each is next copied: the mark
   a card wears, the pill that shows only those cards, and the words a changed card had before. Kept in
   the layer of the catalog it belongs to, as the rest of the desk's own state is; nothing leaves the
   machine. The comparison itself is edition-changes.js, made before the load. */
import { lsGet, lsSet, lsDel, lyGet, lySet, lyDel, eLayer, layerNsOf } from "./storage.js";
import { wordDiff } from "./edition-changes.js";
import { esc } from "./esc.js";
import { sayLive } from "./tabs.js";
import { cards, editionView, setEditionView } from "./app-state.js";
import { editionNameOf } from "./catalog.js";

const EDITION_MARKS="EditionMarks";
/** The marks an edition leaves: the edition as the desk names it, `r` its rev and `e` its dated edition (catalog.js
 *  editionNameOf), and per card its kind and, for a changed one, the text of each body field it changed as it read before. Pure. */
function editionMarksFrom(held,changes,name){
  const was=new Map(((held&&held.cards)||[]).map(m=>[String(m.id),m]));
  const out={r:(name && name.r!=null) ? name.r : null, e:String((name && name.e)||""), cards:{}};
  ((changes&&changes.items)||[]).forEach(it=>{
    if(it.kind!=="changed" && it.kind!=="new") return;
    const mark={k:it.kind};
    if(it.kind==="changed"){
      const b=was.get(it.id), body={};
      (it.fields||[]).filter(f=>f.field==="body").forEach(f=>{ body[f.key]=String(b && b[f.key]!=null ? b[f.key] : ""); });
      if(Object.keys(body).length) mark.was=body;
    }
    out.cards[it.id]=mark;
  });
  return Object.keys(out.cards).length ? out : null;
}
/* A reply not copied since an earlier revision keeps its mark, named for that one (`old`), until it is; one changed again keeps the
   words it had when the agent last saw it. Only the arriving revision's own marks count for its pill and view. */
function carriedMarks(c,was,marks){
  if(!was) return marks;
  const here=new Set(((c&&c.cards)||[]).map(m=>String(m.id))), out=marks || {r:was.r, e:was.e, cards:{}};
  Object.keys(was.cards).forEach(id=>{
    const b=was.cards[id], m=out.cards[id];
    if(!here.has(id)) return;
    if(m){ if(b.was) m.was=Object.assign({},m.was,b.was); if(b.k==="new") m.k="new"; return; }
    out.cards[id]=Object.assign({},b,{old:true, r:b.old ? b.r : was.r, e:b.old ? b.e : was.e});
  });
  return Object.keys(out.cards).length ? out : null;
}
function read(raw){
  try{
    const v=JSON.parse(raw||"null");
    return v && typeof v==="object" && v.cards && typeof v.cards==="object" ? v : null;
  }catch(e){ return null; }
}
/* Read once per layer and kept: a render asks per card. */
let marksAt=null, marksNow=null;
function forgetEditionMarks(){ marksAt=null; marksNow=null; }
function editionMarks(){
  if(marksAt===eLayer()) return marksNow;
  marksAt=eLayer(); marksNow=null;
  try{
    const v=JSON.parse(lyGet(EDITION_MARKS)||"null");
    if(v && typeof v==="object" && v.cards && typeof v.cards==="object") marksNow=v;
    // Marks kept before the name was split hold it as `v`, a label: named as a catalog with that label and no rev is.
    if(marksNow && marksNow.v!=null && marksNow.e==null && marksNow.r==null) Object.assign(marksNow,editionNameOf({version:marksNow.v}));
  }catch(e){}
  return marksNow;
}
/** Written into the layer of the catalog `c` before it is loaded, so the desk's first paint after the
 *  load has them. Returns what stood there, for putting back should the load not land. */
function keepEditionMarks(c,marks){
  const key=layerNsOf(c)+EDITION_MARKS, was=lsGet(key);
  const all=carriedMarks(c,read(was),marks);
  if(all) lsSet(key,JSON.stringify(all)); else lsDel(key);
  forgetEditionMarks();
  return was;
}
function putEditionMarksBack(c,was){
  const key=layerNsOf(c)+EDITION_MARKS;
  if(was==null) lsDel(key); else lsSet(key,was);
  forgetEditionMarks();
}
/* Takes the mark off a changed reply that reads again as the agent last saw it in every field marked, and says whether it did or
   there was none. */
function dropRestoredMark(id,m){
  const all=read(lyGet(EDITION_MARKS)), mark=all && all.cards[id];
  if(!mark) return true;
  if(mark.k==="new" || !mark.was || Object.keys(mark.was).some(k=>String(m[k]==null?"":m[k])!==mark.was[k])) return false;
  delete all.cards[id];
  keepMarksHere(Object.keys(all.cards).length ? JSON.stringify(all) : null);
  return true;
}
/* The marks of the catalog in view as `held` (their JSON text, or null for none), for an Undo. */
function keepMarksHere(held){
  if(held==null) lyDel(EDITION_MARKS); else lySet(EDITION_MARKS,held);
  forgetEditionMarks();
}
/** {k, e, r} for a card the edition marked, or null: its kind, and the edition's name as the marks keep it. */
function editionMarkOf(id){
  const all=editionMarks(), m=all && all.cards[String(id)];
  if(!m) return null;
  const r=m.old ? m.r : all.r, e=m.old ? m.e : all.e;
  return {k:m.k==="new"?"new":"changed", e:String(e||""), r:r!=null ? r : null};
}
/** The kind of a mark the revision in use made, "" for none or one carried from an earlier revision. */
function editionCurrent(id){
  const all=editionMarks(), m=all && all.cards[String(id)];
  return m && !m.old ? (m.k==="new"?"new":"changed") : "";
}
function editionWasText(id,key){
  const all=editionMarks(), m=all && all.cards[String(id)];
  return (m && m.was && Object.prototype.hasOwnProperty.call(m.was,key)) ? String(m.was[key]) : null;
}
/** What a card's markup owes the marks, for the card pool's signature: the kind, and whether the
 *  pill is showing the changed words. */
function editionMarkSig(id){
  const m=editionMarkOf(id);
  if(!m) return "";
  return m.k+(editionView && m.k==="changed" ? "+" : "");
}
/** The marked cards on the desk now, put-away ones left out as All leaves them out. */
function editionMarkedCount(){
  const all=editionMarks();
  if(!all) return 0;
  return (cards||[]).filter(m=>m && !m._hidden && editionCurrent(m.id)).length;
}
/** A copy is a use: the card's mark goes, and with the last mark the record. Returns whether one went. */
function useEditionMark(id){
  const all=editionMarks(), k=String(id);
  if(!all || !all.cards[k]) return false;
  delete all.cards[k];
  if(Object.keys(all.cards).length) lySet(EDITION_MARKS,JSON.stringify(all)); else { lyDel(EDITION_MARKS); marksNow=null; }
  if(typeof document!=="undefined") editionMarkGone(k);
  return true;
}
/* IN PLACE, NEVER A REBUILD UNDER THE HAND THAT COPIED: the mark leaves the card and the pill counts one
   fewer. With the last one the pill goes and All stands; the list keeps what it shows until it is next
   drawn, and the card's signature has moved, so that draw rebuilds it. */
function editionMarkGone(id){
  const card=Array.prototype.find.call(document.querySelectorAll("#list .card[data-id]"),c=>c.getAttribute("data-id")===id);
  const badge=card && card.querySelector(".chead .cbadge.edn");
  if(badge) badge.remove();
  // The new words are no longer marked once the reply has been copied.
  if(card) card.querySelectorAll(".txt .e-ins, .txt .e-del").forEach(x=>{
    if(x.classList.contains("e-del")){ x.remove(); return; }
    x.querySelectorAll(".e-vh").forEach(h=>h.remove());
    x.replaceWith(...x.childNodes);
  });
  const pill=document.querySelector("#pills .pill-ed");
  if(!pill) return;
  const n=editionMarkedCount();
  if(n){ const b=pill.querySelector("b"); if(b) b.textContent=String(n); return; }
  setEditionView(false);
  pill.remove();
  const all=document.querySelector('#pills .pill[data-k=""]');
  if(all){ all.classList.add("on"); all.setAttribute("aria-pressed","true"); }
}
/** ONE BLOCK OF A CHANGED CARD, its words as they were struck and its words now marked, for the eye
 *  and, through the hidden words, for the ear. `was` and `now` are the block filled as the card shows
 *  it; `pairs` maps each fill marker to the markup it stands for, as escFilled() does; `words` are the
 *  hidden words before a struck and a marked span. A marked span is closed round every fill marker
 *  inside it, so the two kinds of span never cross. */
function editionDiffHtml(was,now,pairs,words){
  const marker=new Map(pairs||[]);
  const split=s=>{
    let text=""; const at=[];
    for(const ch of String(s==null?"":s)){ if(marker.has(ch)) at.push([text.length,marker.get(ch)]); else text+=ch; }
    return {text:text, at:at};
  };
  const a=split(was), b=split(now), INS='<ins class="e-ins">';
  let pos=0, k=0, html="", marked=false;
  const markersAt=p=>{ while(k<b.at.length && b.at[k][0]<=p){ html+=b.at[k][1]; k++; } };
  const run=(end,inside)=>{
    while(pos<end){
      if(k<b.at.length && b.at[k][0]===pos){
        if(inside) html+="</ins>";
        markersAt(pos);
        if(inside) html+=INS;
      }
      const next=k<b.at.length && b.at[k][0]<end ? b.at[k][0] : end;
      html+=esc(b.text.slice(pos,next)); pos=next;
    }
  };
  wordDiff(a.text,b.text).forEach(o=>{
    if(o.op==="del"){
      marked=true;
      html+='<del class="e-del"><span class="e-vh">'+esc(words.del)+'</span>'+esc(o.text)+'</del>';
      return;
    }
    const end=pos+o.text.length;
    if(o.op==="same"){ run(end,false); return; }
    marked=true;
    markersAt(pos);
    html+=INS+'<span class="e-vh">'+esc(words.ins)+'</span>';
    run(end,true);
    html+="</ins>";
  });
  markersAt(b.text.length);
  return marked ? html : null;
}
// Heard and never seen, through the polite region.
function editionSay(words){ sayLive(words); }

export {
  EDITION_MARKS,
  editionMarksFrom,
  editionMarks,
  forgetEditionMarks,
  keepEditionMarks,
  keepMarksHere,
  dropRestoredMark,
  putEditionMarksBack,
  editionMarkOf,
  editionCurrent,
  editionWasText,
  editionMarkSig,
  editionMarkedCount,
  useEditionMark,
  editionDiffHtml,
  editionSay
};
