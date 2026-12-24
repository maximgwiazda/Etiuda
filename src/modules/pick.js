import { eHost, eHotkey, eHotkeyLabel, eAiOn } from "./host.js";
import { armSearch, searchShortlist, searchReorder } from "./search-meaning.js";
import { cards, intentIdxs, lang, wholeThingEmpty } from "./app-state.js";
import { cardSearchTerms, catalogVocab } from "./spell.js";
import { rankedCards } from "./render.js";
import { eNotice, pack, saveStats, ePackEpoch, isFavourite } from "./pack.js";
import { bumpSuggest, bumpSuggestOpen, statsRecentUse, statsLift } from "./desk-stats.js";
import { cardSearchIndex } from "./card-search.js";
import { ensureCardOrder, cmpCardDisplay } from "./card-order.js";
import { FAV_BONUS } from "./scoring.js";
import { intentAffinityGroups, cardIntentAffinity, catalogStopWords, AFFINITY_W } from "./affinity.js";
import { greetTable } from "./greeting.js";
import { cardInActiveCats } from "./card-counts.js";
import { catHash } from "./cat-identity.js";
import { cardHitsSelectedIntent, cardIntentLinks, relevanceRank } from "./card-intent.js";
import { altLabelAt, cardCommits, cardLang, cardText, cardTitle, findCard, parts } from "./card-model.js";
import { deskContext, fill, fillForCopy, intentFieldAt, intentNavName } from "./intent-text.js";
import { bumpUseCount, copiedToastMsg, missingBlockMsg, notReadyMsg, readyText } from "./list-pointer.js";
import { eLastRecent, eNoteRecent } from "./recency.js";
import { wantsAgentName, wantsRole, withAgentName } from "./agent.js";
import { copy, noteCopy } from "./mark.js";
import { t, uiLang } from "./ui-lang.js";
import { CONTENT_LANGS, intentCount, nextContentLang } from "./content-model.js";
import { intentIdAt, intentIdxOfId, intentIsAway } from "./intent-id.js";
import { pickIntent } from "./intent-pick.js";
import { buildSuggestModel } from "./clip-suggest.js";
import { activeConv, activeTabName, frontConversation, getActiveTabId, stepConversation, withConversation } from "./tabs.js";
import { tourHeardPick, tourPickBubble, tourPickGo } from "./tour.js";
import { hooks } from "./hooks.js";
import { dockNow } from "./next-dock.js";
import { setLang } from "./lang-seg.js";
import { scChord } from "./shortcuts.js";
import { runShortcut } from "./run-shortcut.js";
import { deskWorks } from "./signin.js";
// The picker's answers: the desk's replies as a short list for the window the shell draws over the
// chat, found by the desk's own search and copied by the desk's own route.

/* The rows one answer carries, a scrolling list's worth; the page gives the first nine Ctrl and a digit. */
const PICK_ROWS=50;
/* The desk's colours as its sheet computed them, sent at every opening so the picker wears the
   theme on screen now. */
const PICK_LOOK=["--panel","--panel-raised","--ink","--dim","--line","--line-strong","--accent",
  "--accent-soft","--warn","--fav","--field","--field-line","--field-edge","--sans","--mono","--radius-sm","--intent-type",
  "--bub","--bub-ink","--bub-dim","--bub-shadow","--sans-display"];

/* A put-away card is never offered, whatever is chosen: the list offers it at the foot of its own
   shelf, and the picker has no shelf to be at the foot of. A query searches every category, as the
   desk's own box does once its settle drops the chosen ones. */
function pickKeep(terms){
  return m=>!(m&&m._hidden) && (terms.length>0 || cardInActiveCats(m,terms));
}
/* A LINE OF TOKENS ALONE SAYS NOTHING ABOUT THE REPLY: the greeting and the name open most of
   them, so the excerpt starts at the first line holding a word of its own. */
function pickExcerpt(raw,filled){
  const rl=String(raw||"").split("\n"), fl=String(filled||"").split("\n");
  let from=0;
  if(rl.length===fl.length)
    while(from<rl.length-1 && !/\p{L}/u.test(rl[from].replace(/\x7b[^\x7d]*\x7d/g,""))) from++;
  const cut=fl.slice(from).join(" ").replace(/\s+/g," ").trim().slice(0,240);
  /* A marked place the cut would split is left out whole. */
  const open=cut.lastIndexOf("\u0003");
  return open>cut.lastIndexOf("\u0004") ? cut.slice(0,open).trimEnd() : cut;
}
/* The words a row shows: what Enter pastes, or, where it would be refused, the reply with its empty places marked
   by the sentinel pair the picker draws. */
function pickWordsOf(m,l,raw){
  const r=fillForCopy(raw,m,l);
  return r.gap ? fill(raw,m,true,l).replace(/[\u0001\u0002]/g,"") : r.text;
}
/* WHAT A ROW SHOWED, as a short mark its copy names (pickCopy): the reply's own words in that language and, where they hold a token, the
   facts tokens are filled from. Left out: the customer's name and gender, which are changed in the window itself, and the clock.
   The facts are read once for each answer. */
let pickFacts="";
function pickMark(l,raw){
  const s=String(raw||"");
  if(/\x7b/.test(s) && !pickFacts){ const X=deskContext(); pickFacts=String(catHash(JSON.stringify([X.vars,X.greet,X.intents,X.role,X.agent]))); }
  return catHash(l+"\n"+s).toString(36)+(/\x7b/.test(s) ? "."+pickFacts : "");
}
function pickRow(m,l,ps,vi){
  const n=ps.length;
  const tag=n<2 ? "" : m.seq ? t("step")+" "+(vi+1)+"/"+n : (altLabelAt(m,l,vi)||((vi+1)+"/"+n));
  const row={id:String(m.id), vi:vi, t:cardTitle(m), x:pickExcerpt(ps[vi],pickWordsOf(m,l,ps[vi])), tag:tag, mark:pickMark(l,ps[vi])};
  if(cardCommits(m)) row.commits=1;
  if(isFavourite(m.id)) row.fav=1;
  return row;
}
/* AT REST THE REPLIES THIS DESK COPIES LATELY COME FIRST, most copied first, the rest in the desk's
   order; equal counts keep it. With none counted the list is handed back as it came. */
function pickByUse(hits){
  const use=statsRecentUse(pack);
  if(!use.size) return hits;
  if(intentIdxs.length){
    return hits.map((m,i)=>({m,i,n:use.get(String(m.id))|0,rank:relevanceRank(m)}))
      .sort((a,b)=>a.rank-b.rank||b.n-a.n||a.i-b.i)
      .map(o=>o.m);
  }
  return hits.map((m,i)=>({m,i,n:use.get(String(m.id))|0})).sort((a,b)=>b.n-a.n||a.i-b.i).map(o=>o.m);
}
/** What the desk's list would show for `q`: every copyable block of each card in turn as a row, PICK_ROWS at most,
 *  and how many blocks it holds in all. */
function pickList(q){
  const terms=cardSearchTerms(String(q==null?"":q));
  const rows=[];
  let total=0;
  const keep=pickKeep(terms);
  const hits=rankedCards(terms,keep).hits;
  if(terms.length){
    for(const m of hits){
      const l=cardLang(m), ps=parts(m,l);
      total+=ps.length;
      for(let vi=0;vi<ps.length && rows.length<PICK_ROWS;vi++) rows.push(pickRow(m,l,ps,vi));
    }
    return {rows:rows, total:total};
  }
  /* AT REST WITH NOTHING CHOSEN, THE LIST IS THE FAVOURITED CARDS alone, in the desk's order; with none, as below. */
  const stars=hits.filter(m=>isFavourite(m.id)); /* plant:pick-fav-rest */
  if(stars.length && !intentIdxs.length){ /* plant:pick-fav-intent */
    for(const m of stars){
      const l=cardLang(m), ps=parts(m,l);
      total+=ps.length;
      for(let vi=0;vi<ps.length && rows.length<PICK_ROWS;vi++) rows.push(pickRow(m,l,ps,vi));
    }
    return {rows:rows, total:total};
  }
  const now=dockNow();
  const seen=new Set();
  const lastLog=now.log&&now.log.length?now.log[now.log.length-1]:null;
  const lastCard=lastLog?(now.live&&now.live.get(String(lastLog.id))||findCard(lastLog.id)):null;
  if(lastCard && lastCard.seq && keep(lastCard) && (!intentIdxs.length || cardHitsSelectedIntent(lastCard))){
    const l=cardLang(lastCard), ps=parts(lastCard,l);
    const nextB=(lastLog.b|0)+1;
    if(nextB<ps.length){
      if(rows.length<PICK_ROWS) rows.push(pickRow(lastCard,l,ps,nextB));
      seen.add(String(lastCard.id)+":"+nextB);
    }
  }
  for(const r of now.rows||[]){
    if(!r || r.used) continue;
    const c=now.live&&now.live.get(String(r.id));
    if(!c || !keep(c)) continue;
    if(intentIdxs.length && !cardHitsSelectedIntent(c)) continue;
    const cl=cardLang(c), cps=parts(c,cl);
    for(let vi=0;vi<cps.length;vi++){
      const key=String(c.id)+":"+vi;
      if(!seen.has(key)){
        seen.add(key);
        if(rows.length<PICK_ROWS) rows.push(pickRow(c,cl,cps,vi));
      }
    }
  }
  for(const m of pickByUse(hits)){
    const l=cardLang(m), ps=parts(m,l);
    total+=ps.length;
    for(let vi=0;vi<ps.length;vi++){
      const key=String(m.id)+":"+vi;
      if(!seen.has(key)){
        seen.add(key);
        if(rows.length<PICK_ROWS) rows.push(pickRow(m,l,ps,vi));
      }
    }
  }
  return {rows:rows, total:total};
}
function pickRows(q){ return pickList(q).rows; }
/* The count under the list, in texts as the desk counts them: all of them, or how many of them the list holds.
   Bare numbers after a colon, so no number has to agree with a noun. */
function pickCount(shown,total){
  if(!total) return "";
  const n=String(total);
  return shown<total ? t("Texts: {SHOWN} of {N}").split("{SHOWN}").join(String(shown)).split("{N}").join(n) : t("Texts: {N}").split("{N}").join(n);
}
function pickFound(q){
  const f=pickList(q);
  return {rows:f.rows, count:pickCount(f.rows.length,f.total)};
}
/* THE OPEN HANDS THE PICKER ITS ROWS, with the index a keystroke filters locally. The index is
   the desk's own search in plain data, rebuilt when the name, the language or the intents
   change, which is what a later keystroke must still agree with. */
function pickTally(){
  return {all:t("Texts: {N}"), shown:t("Texts: {SHOWN} of {N}")};
}
function pickIndex(){
  ensureCardOrder();
  const use=statsRecentUse(pack);
  const groups=intentAffinityGroups();
  const have=groups.length>0;
  const list=(cards||[]).filter(m=>m&&!m._hidden);
  const order=list.slice().sort(cmpCardDisplay);
  const place=new Map();
  order.forEach((m,i)=>place.set(m,i));
  const bank=[];
  list.forEach(m=>{
    const idx=cardSearchIndex(m);
    const l=cardLang(m), ps=parts(m,l), rows=[];
    for(let vi=0;vi<ps.length;vi++) rows.push(pickRow(m,l,ps,vi));
    const words={};
    ["title","keys","meta","body"].forEach(f=>{ words[f]=(idx.words[f]||[]).slice(); });
    bank.push({
      band:(intentIdxs.length && cardHitsSelectedIntent(m))?0:1,
      ord:place.has(m)?place.get(m):0,
      lift:use.size ? statsLift(use.get(String(m.id))|0) : 0,
      aff:have ? cardIntentAffinity(m,groups)*AFFINITY_W : 0,
      favMul:isFavourite(m&&m.id) ? FAV_BONUS : 1,
      hay:idx.hay,
      fields:{title:idx.fields.title, keys:idx.fields.keys, meta:idx.fields.meta, body:idx.fields.body},
      words:words,
      uniq:[...new Set(idx.allWords)],
      rows:rows
    });
  });
  const vocab=[];
  catalogVocab().forEach((n,w)=>vocab.push([w,n]));
  return {bank:bank, vocab:vocab, tally:pickTally(), cap:PICK_ROWS};
}
function withIndex(out, q){
  if(!out) return out;
  const ix=pickIndex();
  out.bank=ix.bank; out.vocab=ix.vocab; out.tally=ix.tally; out.cap=ix.cap;
  const query=String(q==null?"":q);
  if(query.trim()){
    const rest=pickFound("");
    out.rest=rest.rows; out.restCount=rest.count;
  }
  return out;
}
/* The block copied last, by any route, as a row; null where there is none or it has gone. */
function pickLastRow(){
  const r=eLastRecent(), m=r&&findCard(r.id);
  if(!m) return null;
  const l=cardLang(m), ps=parts(m,l);
  return (r.vi>=0 && r.vi<ps.length) ? pickRow(m,l,ps,r.vi) : null;
}
function pickLook(){
  const out={theme:"", glass:true, still:false, vars:{}};
  try{
    const root=document.documentElement, cs=getComputedStyle(root);
    out.theme=root.dataset.theme||"";
    out.glass=!document.body.classList.contains("glass-off");
    out.still=root.classList.contains("e-still");
    PICK_LOOK.forEach(k=>{ const v=cs.getPropertyValue(k).trim(); if(v) out.vars[k]=v; });
  }catch(e){}
  return out;
}
/* The page's words. A legend line holds {KEY} where its key goes; the other language is named only where there is one. */
function pickWords(){
  const other=CONTENT_LANGS.length>1 ? String(nextContentLang(lang)).toUpperCase() : "";
  return {lang:uiLang(), search:t("Type a word to find a reply"), whoHint:t("customer's name"), list:t("Replies"), again:t("The reply copied last"),
          none:t("No reply matches this search. Esc closes this window."), stamp:t("Commits the firm"), fav:t("Favourite"),
          empty:wholeThingEmpty() ? t("Etiuda Desk is ready for its first replies.") : t("Nothing here yet."),
          who:t("Etiuda fills the reply in for this conversation"),
          langTitle:t("Click to switch replies to the next language"),
          refused:t("Selecting the text on the reply and pressing Ctrl+C copies this one; the clipboard would not take it just now."),
          keyCopy:t("{KEY} takes it"), keyOther:other ? t("{KEY}: {LANG}").split("{LANG}").join(other) : "",
          keyClose:t("{KEY} closes"), pasted:t("Pasted"), copied:t("Copied, press Ctrl+V"),
          selected:t("The words you selected. Type to change them."),
          suggestKeys:t("Alt+1 to Alt+5 show a scenario's replies"), keyNumbers:t("{KEY}: numbers"),
          /* Your own words, shown only where the shell offers a reword; {ADDRESS} is the host it names. */
          rwHead:t("Your own words?"), rwSpelling:t("Fix spelling"), rwParaphrase:t("Paraphrase"), rwTranslate:t("Translate"), rwShorter:t("Shorter"), rwFriendlier:t("Friendlier"),
          rwNatural:t("More natural"), rwCompassionate:t("More compassionate"), rwHow:t("Or say how, then Enter"), rwFormal:t("More formal"), rwLangs:CONTENT_LANGS.slice(),
          rwYou:t("Original text"),
          rwAfter:t("Sent to {ADDRESS}: only the text and the instruction. Read the result before you send it."),
          rwEnter:t("Enter puts it in place of your selection"), rwBack:t("Back to the replies"),
          rwWait:t("Waiting for the service at {ADDRESS}…"),
          rwNone:t("No result came back from {ADDRESS}. Your words are as you wrote them."),
          rwLate:t("The service at {ADDRESS} did not answer in time. Your words are as you wrote them."),
          rwBusy:t("The service at {ADDRESS} is busy; a later try may go through. Your words are as you wrote them."),
          /* Each case where nothing was sent says so, never "No result came back": the service paused, words over 4000 characters, the person's
             switch off at the press, the organisation's model gone, and a press the desk cannot say more of. */
          rwPaused:t("The service at {ADDRESS} failed three times in a row, so Etiuda Desk waits before asking it again; nothing was sent. Your words are as you wrote them."),
          rwTooLong:t("These words are over 4000 characters, more than can be sent, so nothing was sent. Your words are as you wrote them."),
          rwSwitch:t("Paraphrasing and translation are turned off on this computer, so nothing was sent. Your words are as you wrote them."),
          rwModel:t("The organisation's model is no longer set, so nothing was sent. Your words are as you wrote them."),
          rwUnavail:t("Paraphrasing and translation are not available just now, so nothing was sent. Your words are as you wrote them.")};
}
/* THE TEXT THE DESK'S OWN COPY WOULD MAKE, the fill of the block in the card's language for the chat tab in front, with `took`, what
   the shell hands back once the clipboard holds the text, and only then is the copy counted (pickTook). A reply
   signing with a name never given, or naming a role with none chosen, is handed back as `ask`, since the question needs the desk. `other` is the desk's
   Shift+Enter: the next language, at the same block or its last where that language has fewer (copyEntrySel). */
function pickBlocks(m,other){
  const l=other ? nextContentLang(cardLang(m)) : cardLang(m);
  return {l:l, ps:parts(m,l)};
}
/* What `go` makes with the suggestion `of` as the one scenario chosen, borrowed for that call alone and given back as it was; with no
   `of`, what it makes as the desk stands; null where the suggestion has gone. */
function underSuggestion(of,go){
  if(!of) return go();
  const id=String(of).slice(0,80), idx=intentIdxOfId(id);
  if(idx<0||intentIsAway(idx)) return null;
  const mine=intentIdxs.slice();
  pickFacts="";
  try{ intentIdxs.length=0; intentIdxs.push(idx); return go(); }
  finally{ intentIdxs.length=0; mine.forEach(i=>intentIdxs.push(i)); pickFacts=""; }
}
/* What the picker is told to ask the desk for, as the copy was asked. */
function pickAskFor(m,vi,other,of){
  const ask={id:String(m.id), vi:vi};
  if(other) ask.other=1;
  if(of) ask.of=String(of).slice(0,80);
  return {ask:ask};
}
/* Whether the row pressed would be drawn now from the words and facts it was drawn from. */
function pickAsShown(m,vi,of,mark){
  if(!m) return false;
  const l=cardLang(m), ps=parts(m,l);
  return vi>=0 && vi<ps.length && underSuggestion(of,()=>pickMark(l,ps[vi]))===mark;
}
function pickCopy(id,vi,other,of,mark){
  const m=findCard(String(id||""));
  if(mark && !pickAsShown(m,vi|0,of,mark)) return {say:t("The replies have changed, so nothing was copied. The list is now up to date."), changed:true};
  if(!m) return null;
  const {l,ps}=pickBlocks(m,other);
  vi=vi|0;
  if(vi>=0 && ps.length && vi>=ps.length) return {say:missingBlockMsg(m,l,vi)};
  if(!ps.length) return {say:t("No {LANG} version for this reply").replace("{LANG}",l.toUpperCase())};
  if(vi<0) return null;
  if(wantsAgentName(ps[vi]) || wantsRole(ps[vi])) return pickAskFor(m,vi,other,of);
  let text=null, took=null, refused="";
  withAgentName(ps[vi],()=>{
    const r=underSuggestion(of,()=>fillForCopy(ps[vi],m,l));
    if(r==null) return;
    if(r.gap){ refused=r.gap; return; }
    text=r.text;
    took={id:m.id, l:l, vi:vi, tab:getActiveTabId()};
  },null);
  /* The gender is set in the desk's window, as the role is, so the refusal is said there. */
  if(refused) return refused==="gender" ? pickAskFor(m,vi,other,of) : {say:notReadyMsg(m,refused,l)};
  return text==null ? null : {text:text, took:took};
}
/* The copy the picker made, counted: its clipboard holds it. */
function pickTook(a){
  if(!findCard(String(a.id))) return null;
  bumpUseCount(a.id,a.l,a.vi|0,a.tab);
  eNoteRecent(a.id,a.vi);
  noteCopy();
  return {ok:1};
}
/* In the desk's window, which the shell has just focused: the desk's own question, then its own copy. */
function pickAsk(id,vi,other,of){
  const m=findCard(String(id||""));
  if(!m) return null;
  const {l,ps}=pickBlocks(m,other);
  vi=vi|0;
  if(vi<0 || vi>=ps.length) return null;
  withAgentName(ps[vi],()=>{
    const text=underSuggestion(of,()=>readyText(m,ps[vi],l));
    if(text==null) return;
    copy(text, copiedToastMsg(m,l,vi,ps.length), cardCommits(m), tab=>{
      bumpUseCount(m.id,l,vi,tab);
      eNoteRecent(m.id,vi);
    });
  },null,m);
  return {asked:true};
}
function pickDeskPax(val){
  const p=document.getElementById("pax");
  if(p){
    if(val!==undefined){ p.value=val; if(typeof p.oninput==="function") p.oninput(); }
    return p.value;
  }
  return "";
}
/* The desk's own bindings for its tab keys, as the agent has set them, a cleared one included, for the picker to match. */
function pickChords(){
  const one=id=>[Object.assign({}, scChord(id))];
  return { tabNext:one("tabNext"), tabPrev:one("tabPrev"), tabNew:one("tabNew") };
}
/* The catalog the scorer reads, built when an opening asks for it and not kept. Hidden and
   deleted intents are left out. A card's links are ids, and a numeric link is the slot it names. */
function suggestCatalog(){
  const tags=[];
  const n=intentCount();
  for(let i=0;i<n;i++){
    if(intentIsAway(i)) continue;
    const id=intentIdAt(i);
    const topic={}, clause={}, action={};
    for(const code of CONTENT_LANGS){
      const top=intentFieldAt(i,"topic",code);
      const cls=intentFieldAt(i,"clause",code);
      const act=intentFieldAt(i,"cmt",code);
      if(top) topic[code]=top;
      if(cls) clause[code]=cls;
      if(act) action[code]=act;
    }
    const tag={kind:"request", id:id, name:intentNavName(i)};
    if(Object.keys(topic).length) tag.topic=topic;
    if(Object.keys(clause).length) tag.clause=clause;
    if(Object.keys(action).length) tag.action=action;
    tags.push(tag);
  }
  const visible=tags.map(tag=>tag.id);
  const outCards=[];
  for(const m of cards){
    if(!m||m._hidden) continue;
    const title={}, body={};
    for(const code of CONTENT_LANGS){
      const ti=cardText(m,"t",code), bo=cardText(m,"body",code);
      if(ti) title[code]=ti;
      if(bo) body[code]=bo;
    }
    const reqs=[];
    const links=cardIntentLinks(m);
    if(Array.isArray(links)){ for(const id of links) if(id) reqs.push(id); }
    const card={requests:reqs};
    if(m.k) card.k=String(m.k);
    if(Object.keys(title).length) card.title=title;
    if(Object.keys(body).length) card.body=body;
    outCards.push(card);
  }
  const stop={}, greet={}, greets=greetTable();
  for(const code of CONTENT_LANGS){ stop[code]=catalogStopWords(code); greet[code]=greets[code]||[]; }
  return {cards:outCards, tags:tags, stop:stop, greet:greet};
}
let eSuggestStandIn = null, eSuggestEpoch = 0;
function setSuggestModelStandIn(fn){
  eSuggestStandIn = fn;
  cachedModel = null;
  cachedModelKey = "";
  eSuggestEpoch++;
}

let cachedModel = null, cachedModelKey = "";
function suggestEpoch(){
  let sig = ePackEpoch + ":" + eSuggestEpoch + ":" + intentCount() + ":" + CONTENT_LANGS.join(",");
  for(let i=0; i<intentCount(); i++) sig += ":" + intentIdAt(i);
  for(let i=0; i<cards.length; i++){
    const c=cards[i];
    if(c && c.requests) sig += ":" + c.id + ":" + (Array.isArray(c.requests) ? c.requests.join(",") : c.requests);
  }
  return sig;
}

function suggestModel(){
  const key = suggestEpoch() + "|" + uiLang();
  if(cachedModel && cachedModelKey === key) return cachedModel;
  if(typeof eSuggestStandIn === "function") eSuggestStandIn();
  cachedModelKey = key;
  cachedModel = buildSuggestModel(suggestCatalog(), {
    suggest:t("Suggested scenarios"),
    suggestTip:t("Scenarios suggested from the text selected before Quick replies opened. None is chosen until one is clicked.")
  });
  return cachedModel;
}
/* Ops whose refusal shape is an empty reply list, which the picker already paints as nothing to show. */
const PICK_EMPTY_OPS=new Set(["find","who","tab","lang","suggest-take","suggest-rows"]);
/* What reads or writes the conversation in hand, whichever tab of the desk is in front. */
const PICK_HAND_OPS=new Set(["open","suggest-take","suggest-rows","who","tab","lang","find","copy"]);
function answerPick(op,argText){
  if(!deskWorks()) return PICK_EMPTY_OPS.has(op) ? {rows:[], count:""} : null; /* plant:pick-ask-works */
  let a={};
  try{ a=JSON.parse(String(argText||"{}"))||{}; }catch(e){ a={}; }
  pickFacts="";
  if(op==="tab"){
    if(a.id==="tabNew") runShortcut(a.id);
    else if(a.id==="tabNext" || a.id==="tabPrev") stepConversation(a.id==="tabNext" ? 1 : -1);
    else return null;
  }
  /* The desk's question is asked in its window, where the conversation's name and role stand. */
  if(op==="ask") frontConversation();
  return PICK_HAND_OPS.has(op) ? withConversation(()=>pickOp(op,a)) : pickOp(op,a);
}
function pickOp(op,a){
  if(op==="open"){
    try{ tourHeardPick(); }catch(e){}
    const paxVal=pickDeskPax();
    const curEpoch = suggestEpoch();
    const out=Object.assign({look:pickLook(), words:pickWords(), chords:pickChords(), last:pickLastRow(), who:activeTabName(), conv:activeConv(), name:paxVal, lang:lang, langs:CONTENT_LANGS.length, picked:intentIdxs.map(i=>intentIdAt(i)), epoch:curEpoch, ai:eAiOn()}, pickFound(""));
    const tour=tourPickBubble();
    if(tour) out.tour=tour;
    if(a.profiles || (a.epoch !== undefined && a.epoch !== curEpoch)){
      try{ out.profiles=suggestModel(); }catch(e){}
    }
    return withIndex(out, "");
  }
  /* The shell warming the model asks for the catalog's passages alone: no opening, so the tour hears nothing. */
  if(op==="suggest-profiles"){
    const on=eAiOn();
    const out={ai:on, epoch:suggestEpoch()};
    if(on){ try{ out.profiles=suggestModel(); }catch(e){} }
    return out;
  }
  if(op==="suggest-open"){
    bumpSuggestOpen(pack);
    saveStats();
    return {ok:1};
  }
  if(op==="suggest-take"){
    const id=String(a.id||"").slice(0,80);
    const idx=intentIdxOfId(id);
    if(!id||idx<0||intentIsAway(idx)) return null;
    const isSelected=intentIdxs.indexOf(idx)>-1;
    const multi=!!a.multi||isSelected;
    pickIntent(idx, multi);
    if(!isSelected){ bumpSuggest(pack); saveStats(); }
    const paxVal=pickDeskPax();
    const picked=intentIdxs.map(i=>intentIdAt(i));
    return withIndex(Object.assign({who:activeTabName(), conv:activeConv(), name:paxVal, lang:lang, langs:CONTENT_LANGS.length, last:pickLastRow(), picked:picked}, pickFound("")), "");
  }
  /* THE REPLIES OF A SUGGESTION, LOOKED AT AND NOT TAKEN: the rows the window would show once it were taken, found
     with the intent borrowed for the length of the lookup and given back as it was. Nothing is picked, selected,
     counted or drawn on the desk, so only the agent's own click or Enter takes a suggestion (embed-suggest e6). */
  if(op==="suggest-rows"){
    if(!a.id) return null;
    const found=underSuggestion(a.id,()=>pickFound(""));
    return found && {rows:found.rows, count:found.count};
  }
  if(op==="tab"){
    const paxVal=pickDeskPax();
    const out=Object.assign({words:pickWords(), who:activeTabName(), conv:activeConv(), name:paxVal, last:pickLastRow(), lang:lang, langs:CONTENT_LANGS.length}, pickFound(""));
    if(a.id==="tabNew") out.fresh=true;
    return withIndex(out, "");
  }
  if(op==="who"){
    const paxVal=pickDeskPax(String(a.name==null?"":a.name));
    return withIndex(Object.assign({who:activeTabName(), conv:activeConv(), name:paxVal, last:pickLastRow(), lang:lang, langs:CONTENT_LANGS.length}, pickFound(a.q)), a.q);
  }
  if(op==="lang"){
    if(CONTENT_LANGS.length>1) setLang(nextContentLang(lang));
    const paxVal=pickDeskPax();
    return withIndex(Object.assign({words:pickWords(), who:activeTabName(), conv:activeConv(), name:paxVal, last:pickLastRow(), lang:lang, langs:CONTENT_LANGS.length}, pickFound("")), "");
  }
  if(op==="tour"){ try{ tourPickGo(String(a.go||"")); }catch(e){} return {ok:1}; }
  if(op==="find") return pickFound(a.q);
  /* The main search, asked by the shell for the head of its list and then given an order of it. */
  if(op==="search-shortlist") return searchShortlist(String(a.q==null?"":a.q));
  if(op==="search-reorder") return searchReorder(a);
  if(op==="took") return pickTook(a);
  if(op==="copy"){
    if(!a.last) return pickCopy(a.id,a.vi,a.other,a.of,a.mark);
    const r=eLastRecent()||{};
    return pickCopy(r.id,r.vi,a.other,"",a.mark);
  }
  if(op==="ask") return pickAsk(a.id,a.vi,a.other,a.of);
  return null;
}
/* A COMBINATION ANOTHER PROGRAM HOLDS IS SAID, at each launch it is, with the way to choose another: the picker
   cannot come over other windows until then. A desktop that sets shortcuts itself refuses every combination at every
   launch, and a shortcut set in the system may already call the picker, so Settings alone says that. */
function hotkeyNotice(){
  const hk=eHotkey();
  if(!hk || !hk.accel || !hk.taken || hk.desktop || document.getElementById("eHotkeyNote")) return;
  eNotice("eHotkeyNote", t("{KEYS} belongs to another program just now.").split("{KEYS}").join(eHotkeyLabel(hk.accel)),
    t("A combination of Etiuda Desk's own, chosen in Settings, opens Quick replies over any window."), null,
    {label:t("Choose a combination"), run:()=>hooks.openSettings("keys")});
}
function wirePick(){
  const h=eHost();
  if(!h || typeof h.onPickAsk!=="function") return;
  h.onPickAsk((op,arg)=>JSON.stringify(answerPick(String(op||""),arg)));
  try{ armSearch(); }catch(e){}
}

export {
  answerPick,
  hotkeyNotice,
  pickExcerpt,
  pickRows,
  setSuggestModelStandIn,
  wirePick
};
