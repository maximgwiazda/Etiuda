/* ONE PLACE SPEAKS OF A REVISION: the catalog's name, always in the same bubble, whether it waits, has loaded, or something stands in the
   way of the next. It opens by itself only between conversations and folds into the dot at the first work elsewhere. */
import { newsNow, keepNewsNow, newsSeen, newsFrom, rowWords, goneTitle, clean } from "./revision-news.js";
import { leadNotesDue, closeLeadNotes } from "./lead-notes.js";
import { editionNoteText, editionChanges } from "./edition-changes.js";
import { editionCurrent } from "./edition-marks.js";
import { hasChoice } from "./choices.js";
import { baseCard, cardTitle, findCard } from "./card-model.js";
import { pack } from "./pack.js";
import { storedCatalog, editionNameOf } from "./catalog.js";
import { cards, cats, editionView, editionOnly, lang, setCats, setEditionOnly } from "./app-state.js";
import { esc } from "./esc.js";
import { t, uiLang, counted, editionDay } from "./ui-lang.js";
import { statusEvent } from "./status-text.js";
import { hangBubble } from "./bubble.js";
import { dismissNode, mgReduceMotion, M_MS } from "./motion.js";
import { focusRingOn } from "./dom.js";
import { ICON_SUCCESS } from "./icons.js";
import { cssEsc } from "./css-esc.js";
import { hooks } from "./hooks.js";
import { drawPills } from "./tabs.js";

const ROWS=3, NAMES_WHOLE=7, NAMES_SHOWN=6, TICK_MS=600;
/* `shell` is what the catalog offer knows: the gap, the revision waiting for one and the offer left standing. */
let shell={atGap:()=>false, waiting:()=>null, offered:()=>null, offerUp:()=>false, loadNow:()=>{}, reopen:()=>{}, openCount:()=>0, leadName:()=>"", paint:()=>{}};
/* What stands in the way, by kind, the first of these that stands being the one said. */
const blocks={fork:null, paused:null, newer:null};
const blockNow=()=>blocks.fork||blocks.paused||blocks.newer;
let bub=null, kind="", pressed=false, shut=false, timer=0, goneOpen=false;
const up=()=>!!bub && bub.isConnected && !bub.classList.contains("e-gone");
function down(){ if(up()) dismissNode(bub); bub=null; kind=""; }

const put=(s,o)=>Object.keys(o).reduce((a,k)=>a.split("{"+k+"}").join(String(o[k])),s);
const revOf=(r,e)=>r!=null ? String(r) : editionDay(e||"");
const notesNow=news=>{
  const due=leadNotesDue().map(x=>editionNoteText(x,uiLang())).filter(Boolean);
  if(due.length) return due;
  const one=news ? editionNoteText(news,uiLang()) : "";
  return one ? [one] : [];
};
const worth=news=>!!news && (news.items.length>0 || notesNow(news).length>0);

/* ---- the words ---- */
const usedOf=news=>news.items.filter(x=>x.used && x.kind!=="gone"), lostOf=news=>news.items.filter(x=>x.used && x.kind==="gone");
function titleOf(news){
  const R=revOf(news.r,news.e), n=usedOf(news).length, lost=lostOf(news).length, all=news.items.length;
  const say=(k,one,many)=>put(counted(k,one,many),{R:R});
  if(!all) return put(t("Rev {R} loaded"),{R:R});
  if(n) return say(n,"Rev {R} loaded: {N} reply you use has changed","Rev {R} loaded: {N} replies you use have changed");
  if(lost) return say(lost,"Rev {R} loaded: {N} reply you use is withdrawn","Rev {R} loaded: {N} replies you use are withdrawn");
  return say(all,"Rev {R} loaded: {N} reply has changed","Rev {R} loaded: {N} replies have changed");
}
function fromOf(news){
  const who=shell.leadName(), day=news.e ? editionDay(news.e) : "";
  return who && day ? put(t("From {NAME}, {DATE}"),{NAME:who, DATE:day}) : who ? put(t("From {NAME}"),{NAME:who}) : day;
}
function quoted(names){
  const open=uiLang()==="pl" ? "\u201e" : "\u201c";
  const shown=names.length>NAMES_WHOLE ? names.slice(0,NAMES_SHOWN) : names, more=names.length-shown.length;
  return shown.map(x=>open+x+"\u201d").join(", ")+(more ? " "+t("and {N} more").split("{N}").join(String(more)) : "");
}
const noteHtml=(notes,who)=>notes.map(n=>'<div class="e-rv-note"><small>'+esc(who)+'</small><p>'+esc(n)+'</p></div>').join("");
function opsHtml(w){
  return w.ops.map((o,i)=>{
    if(o.op!=="same"){
      const t0=o.text.trim();
      return /^\s*/.exec(o.text)[0]+"<"+o.op+">"+esc(t0)+"</"+o.op+">"+/\s*$/.exec(o.text)[0];
    }
    const cut=(i===0 && w.before) ? " e-rv-cut-l" : (i===w.ops.length-1 && w.after) ? " e-rv-cut-r" : "";
    return cut ? '<span class="'+cut.trim()+'">'+esc(o.text)+'</span>' : esc(o.text);
  }).join("");
}
const PLEDGE={carries:"commits the firm", on:"now commits the firm", off:"no longer commits the firm"};
function tagHtml(x,older){
  const word=x.kind==="changed" ? "" : x.kind==="gone" ? (older ? put(t("not in rev {R}"),{R:older}) : t("withdrawn")) : x.again ? t("restored") : t("new");
  return word ? ' <i class="e-rv-tag">'+esc(word)+'</i>' : "";
}
/* Up to three replies with the words that moved, the used ones first, then the used ones withdrawn by name. `card` finds the team's
   card by id; `live` rows go to their reply. */
function rowsHtml(news,card,live,o){
  const older=o && o.older, taken=(o && o.taken)||(()=>false);
  // Against an older file, a reply it does not hold is one more row, said as not in it.
  const left=news.items.filter(x=>x.kind!=="gone" || (older && x.used)), first=left.filter(x=>x.used), list=(first.length?first:left).slice(0,ROWS);
  // Only the loaded revision says what became of a flag; the one still waiting has removed nothing yet.
  const flagged=live ? news.items.filter(x=>x.flagged) : [], lost=older ? [] : lostOf(news).filter(x=>!(live && x.flagged));
  if(!list.length && !lost.length && !flagged.length) return "";
  const named=(words,of)=>of.length ? '<p class="e-rv-lost">'+esc(put(words,{NAMES:quoted(of.map(goneTitle))}))+"</p>" : "";
  const row=x=>{
    const c=card(x.id), shown=(live && findCard(x.id))||c, words=rowWords(x,c,lang), go=live && !!c;
    const mine=live ? hasChoice(x.id) : !!x.own && !taken(x.id);
    return '<li data-ec-id="'+esc(x.id)+'"><'+(go ? 'button type="button" data-rv-go="'+esc(x.id)+'"' : "div")+' class="e-rv-row"><b>'+esc(cardTitle(shown||x.card||{}))+"</b>"+tagHtml(x,older)
      +(x.commitment ? "<small>"+esc(t(PLEDGE[x.stamp]||"commits the firm in new words"))+"</small>" : "")
      +(words ? '<span class="e-rv-x">'+opsHtml(words)+"</span>" : "")
      +(mine ? "<small>"+esc(t("Your own wording stays in use."))+"</small>" : "")+"</"+(go ? "button" : "div")+"></li>";
  };
  return '<ul class="e-rv-list">'+list.map(row).join("")+"</ul>"
    +named(t("Withdrawn, and used here: {NAMES}."),lost)+named(t("Removed replies you had flagged: {NAMES}."),flagged);
}
/* What this desk keeps of the agent's own, and only where there is something to keep. */
function keptHtml(){
  const ov=pack.overrides||{}, edits=Object.keys(ov).filter(id=>Object.keys(ov[id]).some(k=>k!=="changedAt")).length, own=(pack.custom||[]).length;
  const p=[];
  if(edits) p.push(counted(edits,"{N} edit","{N} edits"));
  if(own) p.push(counted(own,"{N} reply of your own","{N} replies of your own"));
  return p.length ? '<p class="e-rv-kept">'+ICON_SUCCESS+"<span>"+esc(put(t("Kept: {WHAT}"),{WHAT:p.join(" "+t("and")+" ")}))+"</span></p>" : "";
}

/* ---- before a load that asks: the same drawing, inside the offer ---- */
/* The note and the rows for `c` offered over `held`; an `older` file has its own tags and no note. */
function offerNewsHtml(c,held,changes,taken){
  const news=newsFrom(held,c,changes,editionNameOf(c)), now=new Map((c.cards||[]).map(m=>[String(m.id),m]));
  const older=+c.rev<+held.rev ? String(c.rev) : "", note=older ? "" : editionNoteText(c,uiLang());
  const all=news.items.length, used=usedOf(news).length;
  const what=older ? put(counted(all,"It differs from yours in {N} reply.","It differs from yours in {N} replies."),{})
    : !all ? t("It changes no reply.")
    : counted(all,"It changes {N} reply","It changes {N} replies")+(used && used<all ? put(t(", {M} of them in use here."),{M:used}) : ".");
  return {what:what, box:noteHtml(note ? [note] : [],t("Note for this revision"))+rowsHtml(news,id=>now.get(id),false,{older:older, taken:taken}), kept:keptHtml()};
}

/* ---- the bubble ---- */
/* A part that scrolls fades at its foot while more is below, and is a named tab stop only while it scrolls. */
function paintScrolls(el){
  const all=el.querySelector(".e-rv-all"), body=el.querySelector(".e-rv-body"), head=el.querySelector("h3"), acts=el.querySelector(".tour-actions");
  /* The room the middle would have, its padding and margins taken off, read the same whether or not the whole scrolls. */
  if(all && body && head && acts) el.classList.toggle("e-rv-tight", all.clientHeight-head.offsetHeight-acts.offsetHeight-28<Math.min(48,body.scrollHeight)-4);
  [".e-rv-all", ".e-rv-body", ".e-rv-body>.ec-change"].forEach(sel=>{
    const p=el.querySelector(sel);
    if(!p || !head) return;
    p.classList.toggle("eh-more", p.scrollTop+p.clientHeight<p.scrollHeight-1);
    if(p.scrollHeight>p.clientHeight+1){ p.setAttribute("tabindex","0"); p.setAttribute("role","group"); p.setAttribute("aria-labelledby",head.id); }
    else ["tabindex","role","aria-labelledby"].forEach(a=>p.removeAttribute(a));
  });
}
function wireScrolls(el){
  // On a focused scrolled part these keys scroll it, so the desk's own arrows and typing must not take them.
  el.addEventListener("keydown",e=>{
    if(e.ctrlKey || e.altKey || e.metaKey || !/^(ArrowUp|ArrowDown|PageUp|PageDown|Home|End| )$/.test(e.key)) return;
    if(e.target.getAttribute("tabindex")==="0") e.stopPropagation();
  });
  el.addEventListener("scroll",()=>paintScrolls(el),{capture:true,passive:true});
  if(typeof ResizeObserver!=="function") return;
  const seen=new ResizeObserver(()=>paintScrolls(el));
  el.querySelectorAll(".e-rv-all, .e-rv-body").forEach(p=>seen.observe(p));
}
/* `acts` are {word, main, run}; the first takes the keyboard when the bubble was pressed for, and Escape runs `shutAct`. */
function open(of, title, body, acts, byPress, shutAct){
  down();
  const el=document.createElement("div");
  el.id="eRevNews";
  el.className="bub bub-ask e-rv";
  el.setAttribute("role","status");
  el.setAttribute("data-side","none");
  el.setAttribute("data-i18n-skip","");
  el.innerHTML='<div class="e-rv-all"><h3 id="eRevTitle">'+esc(title)+'</h3><div class="e-rv-body">'+body+'</div><div class="tour-actions">'+acts.map((a,i)=>'<button type="button" class="btn'+(a.main?" primary":"")+'" data-rv-act="'+i+'">'+esc(a.word)+"</button>").join("")+"</div></div>";
  document.body.appendChild(el);
  bub=el; kind=of; pressed=!!byPress;
  acts.forEach((a,i)=>{ el.querySelector('[data-rv-act="'+i+'"]').onclick=()=>{ down(); if(a.run) a.run(); shell.paint(); }; });
  // Escape is the bubble's only while the keyboard is in it.
  el.addEventListener("keydown",e=>{ if(e.key!=="Escape") return; e.preventDefault(); e.stopPropagation(); down(); if(shutAct) shutAct(); shell.paint(); });
  hangBubble(el, ()=>document.getElementById("catNow"), {width:380});
  wireScrolls(el);
  if(byPress){ const b=el.querySelector('[data-rv-act="0"]'); if(b) b.focus({preventScroll:true}); }
}
/* Read: it does not open by itself again, the leader's notes with it. */
function read(){ newsSeen(); closeLeadNotes(); }
function showNews(byPress){
  const news=newsNow();
  if(!worth(news)) return;
  const own=news.items.filter(x=>x.kind==="changed" && hasChoice(x.id)).length;
  const more=news.items.length>Math.min(ROWS, usedOf(news).length||news.items.length);
  const link=(to,words)=>'<button type="button" class="e-rv-link" data-rv-view="'+to+'">'+esc(words)+"</button>";
  const links=(more ? link("",put(t("Show all: {N}"),{N:news.items.length})) : "")+(own ? link("own",put(t("Compare with yours: {N}"),{N:own})) : "");
  const sub=fromOf(news);
  open("news", titleOf(news), (sub ? '<p class="e-rv-sub">'+esc(sub)+"</p>" : "")
    +noteHtml(notesNow(news),t("Note from the team leader"))+rowsHtml(news,baseCard,true)+(links ? '<div class="e-rv-links">'+links+"</div>" : "")+keptHtml(),
    [{word:t("Close"), main:true, run:read}], byPress, read);
}
/* The next revision, seen before it loads: the same drawing, with the way to take it at once. */
function showWaiting(c){
  const held=storedCatalog();
  if(!c || !held) return;
  const news=newsFrom(held,c,editionChanges(held,c,pack),editionNameOf(c)), now=new Map((c.cards||[]).map(m=>[String(m.id),m]));
  const openN=Math.max(1,shell.openCount()), R=revOf(news.r,news.e), used=usedOf(news).length, all=news.items.length;
  const title=openN===1 ? put(t("Rev {R} loads after this conversation"),{R:R}) : put(t("Rev {R} loads when no conversation is open: {N} are"),{R:R, N:openN});
  const says=!all ? t("It changes no reply.")
    : used ? put(counted(used,"It changes {N} reply you use","It changes {N} replies you use"),{})+(all>used ? put(t(", {M} in all."),{M:all}) : ".")
    : counted(all,"It changes {N} reply, none of them one you use.","It changes {N} replies, none of them one you use.");
  const from=fromOf(news), note=editionNoteText(c,uiLang());
  open("wait|"+c.rev+"|"+openN, title, '<p class="e-rv-sub">'+esc((from ? from+". " : "")+says)+"</p>"
    +noteHtml(note ? [note] : [],t("Note from the team leader"))+rowsHtml(news,id=>now.get(id),false),
    [{word:t("Close")}, {word:t("Load now"), main:true, run:shell.loadNow}], true);
}
function blockWords(b){
  const held=storedCatalog(), who=shell.leadName(), stays=held && held.rev!=null ? put(t("Rev {R} stays in use."),{R:held.rev}) : "";
  const join=(...s)=>s.filter(Boolean).join(" ");
  if(b===blocks.newer) return [put(t("The next revision needs Etiuda Desk {VERSION}"),{VERSION:b.version}), join(stays, t("The next one loads by itself after Etiuda Desk is updated."))];
  if(b===blocks.fork) return [t("Updates are paused"), join(stays, b.later ? t("The team's signature cannot be trusted.") : "",
    who ? put(t("Notify the team leader, {NAME}."),{NAME:who}) : t("Notify the team leader."))];
  /* A lapse says no more than that: a leader is said to be notified only of a team the relay does not know, and only by name. */
  return [t("Updates are paused"), join(stays, b.ended ? t("This team has ended. Its members were moved to another team leader.")
    : b.unknown && who ? put(t("The team leader, {NAME}, has been notified."),{NAME:who}) : "")];
}
function showBlock(byPress){
  const b=blockNow();
  if(!b) return;
  const w=blockWords(b), seen=()=>{ b.read=true; if(b.seen) b.seen(); };
  open("block", w[0], (w[1] ? '<p class="e-rv-sub">'+esc(w[1])+"</p>" : ""), [{word:t("Close"), main:true, run:seen}], byPress, seen);
}
/** A state that stands, or with no `state` its end: a word beside the catalog's name for as long as it lasts, its bubble once. */
function revisionBlocked(of, state){
  const was=blocks[of];
  if(!state){ if(!was) return; blocks[of]=null; if(kind==="block") down(); }
  else {
    if(was && was.key===state.key) return;
    blocks[of]=Object.assign({read:false}, state);
    if(kind==="block") down();
  }
  shell.paint();
  tick();
}

/* ---- the gap: it opens by itself there, and follows what happens while it stands ---- */
function tick(){
  clearTimeout(timer); timer=0;
  if(typeof document==="undefined") return;
  const news=newsNow(), block=blockNow(), unread=!!news && news.unread && worth(news), due=unread || (!!block && !block.read);
  if(up()){
    const lead=shell.waiting();
    if(shell.offerUp()) down();
    else if(kind==="block" && !block) down();
    else if(kind.indexOf("wait|")===0 && lead){
      if(kind!=="wait|"+lead.rev+"|"+Math.max(1,shell.openCount())){
        const f=document.activeElement;
        showWaiting(lead);
        if(f && f.isConnected && f!==document.body) f.focus({preventScroll:true});
      }
    }
  } else if(due){
    const gap=shell.atGap();
    if(shut && !gap && shell.openCount()) shut=false;
    if(gap && !shut && !shell.offerUp()){ if(unread) showNews(false); else showBlock(false); shell.paint(); }
  }
  if(due || up()){ timer=setTimeout(tick,TICK_MS); if(timer && timer.unref) timer.unref(); }
}
/* A bubble of this piece's up, or about to open: what else would open by itself waits. */
function revisionDue(){
  const news=newsNow(), block=blockNow();
  return up() || (!shut && ((!!news && news.unread && worth(news)) || (!!block && !block.read)));
}
/* A key typed or a press anywhere else folds a bubble that opened by itself; it opens again only after the next conversation. */
function fold(e){
  if(!up() || pressed || !e.isTrusted) return;
  if(e.type==="keydown" && /^(Shift|Control|Alt|Meta|Tab)$/.test(e.key)) return;
  const at=e.target && e.target.closest ? e.target : null;
  if(at && at.closest("#eRevNews, #catNow, .tab-x")) return;
  shut=true; down(); shell.paint();
}

/* ---- the catalog's name: a dot where something is new, a word where something stands in the way ---- */
function paintRevisionName(el){
  const lead=shell.waiting(), offered=shell.offered(), block=blockNow(), news=newsNow(), has=worth(news);
  const dotOn=!!(lead || offered || (has && news.unread && !(up() && kind==="news"))), live=dotOn || !!block || has;
  let dot=el.querySelector(".cn-dot"), chip=el.querySelector(".cn-chip");
  el.classList.toggle("is-waiting",dotOn);
  el.classList.toggle("is-live",live);
  if(dotOn && !dot){ dot=document.createElement("span"); dot.className="cn-dot"; dot.setAttribute("aria-hidden","true"); el.insertBefore(dot,el.firstChild); }
  if(!dotOn && dot) dot.remove();
  if(block){
    if(!chip){ chip=document.createElement("span"); chip.className="cn-chip"; chip.setAttribute("data-i18n-skip",""); el.appendChild(chip); }
    chip.textContent=t(block===blocks.newer ? "update needed" : "updates paused");
  } else if(chip) chip.remove();
  if(!live){ ["role","tabindex","title","aria-label"].forEach(a=>el.removeAttribute(a)); el.onclick=el.onkeydown=null; return; }
  const words=lead ? put(t("Rev {R} is waiting. Show what it changes"),{R:revOf(lead.rev,editionNameOf(lead).e)})
    : offered ? put(t("Rev {R} is waiting to be loaded. Show it"),{R:revOf(offered.rev,editionNameOf(offered).e)})
    : block ? t(block===blocks.newer ? "update needed" : "updates paused")
    : put(t("Show what changed in rev {R}"),{R:revOf(news.r,news.e)});
  el.setAttribute("role","button");
  el.setAttribute("tabindex","0");
  el.setAttribute("title",words);
  el.setAttribute("aria-label",words);
  el.onclick=press;
  el.onkeydown=e=>{ if(e.key!=="Enter" && (e.key!==" " || !focusRingOn(el))) return; e.preventDefault(); e.stopPropagation(); if(!e.repeat) press(); };
  if(news && news.unread && has && !timer) tick();
}
function press(){
  if(up()){ down(); shell.paint(); return; }
  const lead=shell.waiting(), news=newsNow();
  if(lead) showWaiting(lead);
  else if(shell.offered()) shell.reopen();
  else if(blockNow() && !(news && news.unread)) showBlock(true);
  else showNews(true);
  shell.paint();
}

/** A revision has landed. `asked` is a load the person pressed for, which needs no telling beyond the line. */
function revisionLanded(asked){
  const news=newsNow();
  if(!news) return;
  const notes=notesNow(news), used=news.items.some(x=>x.used);
  news.unread=!!news.owed || (!asked && ((news.items.length>0 && (used || !news.counted)) || notes.length>0));
  keepNewsNow(news);
  if(asked && !news.owed) closeLeadNotes();
  if(asked || !news.unread){
    const R=revOf(news.r,news.e);
    statusEvent(put(t(asked ? "Rev {R} loaded" : news.items.length ? "Rev {R} loaded. No reply you use has changed." : "Rev {R} loaded. No reply has changed."),{R:R}));
  }
  // A bubble open on the one before, or saying this one would load, turns into the loaded one.
  if(up() && (kind==="news" || kind.indexOf("wait")===0)){ const byPress=pressed; shut=false; down(); showNews(byPress); }
  tick();
}

/* ---- the revision's own view: one sentence, each part pressed to see only those ---- */
const marked=()=>(cards||[]).filter(m=>m && !m._hidden && editionCurrent(m.id)).map(m=>({id:String(m.id), k:editionCurrent(m.id)}));
function partIds(of){
  const news=newsNow(), by=new Map(((news && news.items)||[]).map(x=>[x.id,x]));
  return marked().filter(m=>of==="own" ? hasChoice(m.id) : of==="used" ? !!(by.get(m.id)||{}).used : of==="new" ? m.k==="new" : true).map(m=>m.id);
}
let only="";
function only_(of){ only=of; setEditionOnly(of ? new Set(partIds(of)) : null); }
function editionBarHtml(){
  if(!editionOnly) only="";
  if(!editionView || cats.length) return "";
  const news=newsNow();
  if(!news || (news.items.length<2 && !notesNow(news).length)) return "";
  if(only && !partIds(only).length) only_("");
  const gone=news.items.filter(x=>x.kind==="gone"), all=partIds("").length, own=partIds("own").length, used=partIds("used").length, fresh=partIds("new").length;
  // Each count bold within its words.
  const bold=s=>esc(s).replace(/\d+/,"<b>$&</b>");
  const part=(of,words)=>'<button type="button" class="e-rv-part" data-rv-only="'+of+'" aria-pressed="'+(only===of)+'">'+bold(words)+"</button>";
  const parts=[part("", !fresh ? counted(all,"{N} reply changed","{N} replies changed") : fresh===all ? counted(all,"{N} reply added","{N} replies added") : counted(all,"{N} reply changed or added","{N} replies changed or added"))];
  if(used && used<all) parts.push(part("used",counted(used,"{N} you use","{N} you use")));
  if(own && all>1) parts.push(part("own",counted(own,"{N} you have reworded","{N} you have reworded")));
  if(fresh && fresh<all) parts.push(part("new",counted(fresh,"{N} new","{N} new")));
  if(gone.length) parts.push('<button type="button" class="e-rv-part" data-rv-gone aria-expanded="'+goneOpen+'">'+bold(counted(gone.length,"{N} withdrawn","{N} withdrawn"))
    +'<svg class="e-rv-chev" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5"/></svg></button>');
  if(parts.length===1) parts[0]="<span>"+bold(counted(all,"{N} reply changed","{N} replies changed"))+"</span>";
  const goneLine=x=>"<li><b>"+esc(goneTitle(x))+"</b> <span>"+esc(clean(rowText(x.card)))+"</span>"
    +(x.mine ? "<small>"+esc(t(x.removed ? "Your own wording of it is now a reply of your own." : "It comes back with your star and your edits."))+"</small>" : "")+"</li>";
  return '<div class="e-rv-bar" id="eRevBar"><div class="e-rv-say"><span class="e-rv-rev">'+esc(put(t("Rev {R}, {DATE}"),{R:revOf(news.r,news.e), DATE:editionDay(news.e)}))+"</span>"+parts.join("")+"</div>"
    +notesNow(news).map(n=>'<p class="e-rv-barnote">'+esc(n)+"</p>").join("")
    +(goneOpen && gone.length ? '<ul class="e-rv-gone">'+gone.map(goneLine).join("")+"</ul>" : "")+"</div>";
}
const rowText=c=>(c && (c[lang]!=null ? c[lang] : c.en))||"";
/* The bar counted again where it stands, after a mark left a card. */
function refreshEditionBar(){
  const el=document.getElementById("eRevBar");
  if(!el) return;
  const h=document.createElement("div");
  h.innerHTML=editionBarHtml();
  if(h.firstChild) el.replaceWith(h.firstChild); else el.remove();
}
function showView(of){
  down(); read(); goneOpen=false;
  const pill=document.querySelector("#pills .pill-ed");
  if(!editionView && pill) pill.click();
  only_(of);
  hooks.render();
  shell.paint();
}
function goTo(id){
  down(); read();
  if(cats.length || editionView){ setCats([]); drawPills(); hooks.render(); }
  shell.paint();
  const c=document.querySelector('#list .card[data-id="'+cssEsc(id)+'"]');
  if(!c) return;
  c.scrollIntoView({block:"center"});
  const x=c.querySelector(".txt")||c;
  if(!mgReduceMotion()) x.animate([{boxShadow:"0 0 0 3px var(--accent)"},{boxShadow:"0 0 0 3px transparent"}],{duration:M_MS.nudge, easing:"ease-in"});
}
function wireRevision(with_){
  shell=Object.assign(shell,with_);
  ["input","pointerdown","keydown"].forEach(n=>document.addEventListener(n,fold,true));
  document.addEventListener("click",e=>{
    const q=s=>e.target.closest && e.target.closest(s);
    let b;
    if((b=q("[data-rv-view]"))) showView(b.getAttribute("data-rv-view"));
    else if((b=q("[data-rv-go]"))) goTo(b.getAttribute("data-rv-go"));
    else if((b=q("[data-rv-only]"))){ only_(b.getAttribute("data-rv-only")); hooks.render(); }
    else if(q("[data-rv-gone]")){ goneOpen=!goneOpen; refreshEditionBar(); }
  });
}

export {
  wireRevision,
  revisionDue,
  paintRevisionName,
  revisionBlocked,
  revisionLanded,
  editionBarHtml,
  refreshEditionBar,
  offerNewsHtml,
  wireScrolls,
  paintScrolls,
  showWaiting
};
