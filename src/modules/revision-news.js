/* WHAT A REVISION MEANS FOR THIS DESK: which of the replies the agent uses it changed, with the words that moved. Worked out
   before the load and kept in the catalog's layer until the next one, so it survives a restart until it has been seen. */
import { lsGet, lsSet, lsDel, lyGet, lySet, layerNsOf } from "./storage.js";
import { statsRecentUse, statsYmd } from "./desk-stats.js";
import { pack, isFavourite } from "./pack.js";
import { cardText, cardTitle } from "./card-model.js";
import { cardFieldKey } from "./card-fields.js";
import { CONTENT_LANGS } from "./content-model.js";
import { wordDiff } from "./edition-changes.js";

const NEWS="News";
// An agent uses a reply that was copied in these days, rewritten or starred.
const USE_DAYS=28;

/* What `held`, the catalog in use, loses and gains in `c`, as records the bubble can draw after the load, the used and most copied first.
   `changes` is editionChanges of the two, `name` the edition's {r, e}. */
function newsFrom(held,c,changes,name){
  const uses=statsRecentUse(pack,statsYmd(),USE_DAYS,true), was=new Map(((held&&held.cards)||[]).map(m=>[String(m.id),m]));
  const ov=pack.overrides||{};
  const items=((changes&&changes.items)||[]).map(it=>{
    const b=was.get(it.id), gone=it.kind==="retired"||it.kind==="removed", n=uses.get(it.id)||0;
    const x={id:it.id, kind:gone ? "gone" : it.kind==="changed" ? "changed" : "new", uses:n, used:n>0 || !!ov[it.id] || isFavourite(it.id)};
    if(it.kind==="restored") x.again=true;
    if(it.kind==="removed") x.removed=true;
    if(it.commitment){ x.commitment=true; x.stamp=it.stamp; }
    if(ov[it.id]) x.mine=true;
    if(it.own) x.own=true;
    if(it.kind==="changed" && b){
      const body={};
      (it.fields||[]).filter(f=>f.field==="body").forEach(f=>{ body[f.key]=String(b[f.key]==null?"":b[f.key]); });
      x.was=body;
    }
    // The card is no longer listed, so its words are kept here.
    if(gone && b){ const g={}; Object.keys(b).forEach(k=>{ if(k.charAt(0)!=="_" && typeof b[k]==="string") g[k]=b[k]; }); x.card=g; }
    return x;
  });
  const rank=x=>(x.used?2:0)+(x.commitment?1:0);
  items.sort((a,z)=>rank(z)-rank(a) || z.uses-a.uses);
  return {r:name && name.r!=null ? name.r : null, e:String((name&&name.e)||""), counted:uses.size>0, items:items,
    notes:c.notes||null, unread:false};
}
/* A revision not yet seen is not lost to the next: its replies stay in the news, with the words they had when the agent last saw them. */
function joinNews(old,news){
  if(!old || !old.unread) return news;
  const mine=new Map(news.items.map(x=>[x.id,x]));
  old.items.forEach(o=>{
    const n=mine.get(o.id);
    if(!n){ news.items.push(o); return; }
    if(o.was && n.kind==="changed") n.was=Object.assign({},n.was,o.was);
  });
  news.counted=news.counted||old.counted;
  // Owed: what was never seen stays unread whoever asked for the next load.
  news.owed=true;
  return news;
}
function read(raw){
  try{
    const v=JSON.parse(raw||"null");
    return v && typeof v==="object" && Array.isArray(v.items) ? v : null;
  }catch(e){ return null; }
}
const newsNow=()=>read(lyGet(NEWS));
function keepNewsNow(news){ lySet(NEWS,JSON.stringify(news)); }
/* Written into the layer of `c` before it is loaded, as its marks are. Returns what stood there. */
function keepNews(c,news){
  const key=layerNsOf(c)+NEWS, was=lsGet(key);
  if(news) lsSet(key,JSON.stringify(news)); else lsDel(key);
  return was;
}
function putNewsBack(c,was){
  const key=layerNsOf(c)+NEWS;
  if(was==null) lsDel(key); else lsSet(key,was);
}
const newsFor=c=>read(lsGet(layerNsOf(c)+NEWS));
function newsSeen(){
  const n=newsNow();
  if(n && n.unread){ n.unread=false; keepNewsNow(n); }
}

/* THE WORDS THAT MOVED in one language's text, a few either side. A comma is no part of the word before it, and two changes with only a
   space between them are told as one. `null` where nothing moved. */
const clean=s=>String(s||"").replace(/,? ?\{[A-Z_]+\}/g,"").replace(/^[\s.,]+/,"").replace(/\s*\n+\s*/g," ");
function movedWords(a,b){
  const cut=s=>String(s).match(/\s+|[^\s.,;:!?]+|[.,;:!?]/g)||[];
  const ops=wordDiff(cut(a).join(" \u0001"),cut(b).join(" \u0001")).map(o=>({op:o.op, text:o.text.replace(/ \u0001|\u0001/g,"")}));
  const out=[];
  let d="", x="";
  const flush=()=>{ if(d) out.push({op:"del",text:d}); if(x) out.push({op:"ins",text:x}); d=x=""; };
  ops.forEach((o,k)=>{
    if(!o.text) return;
    if(o.op!=="same"){ if(o.op==="del") d+=o.text; else x+=o.text; return; }
    const nx=ops[k+1];
    if((d||x) && nx && /^\s+$/.test(o.text)){ d+=o.text; x+=o.text; return; }
    flush(); out.push(o);
  });
  flush();
  return out;
}
/* {ops, before, after}: `before` and `after` say that words were left out there, so the ends of the excerpt fade. */
function excerpt(a,b){
  const ops=movedWords(clean(a),clean(b)), at=ops.findIndex(o=>o.op!=="same");
  if(at<0) return null;
  const out={ops:[], before:false, after:false};
  if(at){
    const w=ops[at-1].text.split(" ");
    out.before=w.length>6;
    out.ops.push({op:"same", text:out.before ? w.slice(-6).join(" ") : ops[at-1].text});
  }
  let k=at;
  while(k<ops.length && ops[k].op!=="same") out.ops.push(ops[k++]);
  if(k<ops.length){
    const w=ops[k].text.split(" ");
    out.after=w.length>6 || k<ops.length-1;
    out.ops.push({op:"same", text:w.length>6 ? w.slice(0,6).join(" ") : ops[k].text.replace(/\s+$/,"")});
  }
  return out;
}
/* What a row says under its title: the moved words of a changed reply in `lang` first, the first words of a new one. */
function rowWords(x,card,lang){
  if(x.kind==="gone" || !card) return null;
  if(x.kind==="new"){
    const w=clean(cardText(card,"body",lang)).split(" ");
    return {ops:[{op:"same", text:w.slice(0,11).join(" ")}], before:false, after:w.length>11};
  }
  for(const l of [lang].concat(CONTENT_LANGS)){
    const key=cardFieldKey("body",l);
    if(!key || !x.was || !(key in x.was)) continue;
    const found=excerpt(x.was[key], cardText(card,"body",l));
    if(found) return found;
  }
  return null;
}
const goneTitle=x=>cardTitle(x.card||{});

export {
  newsFrom,
  joinNews,
  newsNow,
  keepNewsNow,
  keepNews,
  putNewsBack,
  newsFor,
  newsSeen,
  rowWords,
  goneTitle,
  clean
};
