/* SHARING A CARD WITH A NAMED TEAMMATE: the card's button, the blue picker bubble and its refusals, a reply a colleague
   shared as a bubble from the account button with its mark, Keep as my own / Later / Decline each with an Undo, and the "from" mark. */
import { teamShareState, onJoinPainted, shareToTeammate, shareInboxList, shareKeepCard, shareKeptNote, shareDropItem, teamContentNow } from "./team-join.js";
import { ICON_SHARE } from "./icons.js";
import { hangBubble } from "./bubble.js";
import { dismissNode, cutLeaves } from "./motion.js";
import { esc } from "./esc.js";
import { cssEsc } from "./css-esc.js";
import { replyText } from "./reply-line.js";
import { t, toast, toastRefusal, dateWords, offerUndo } from "./ui-lang.js";
import { eDeskFlush, eSaveTrouble, lsGet, lsSet } from "./storage.js";
import { hooks } from "./hooks.js";
import { pack, savePack, packSnapshot, packUndoFor } from "./pack.js";
import { CONTENT_LANGS, CATS } from "./content-model.js";
import { foldAccents } from "./words.js";
import { catMarkHtml } from "./cat-identity.js";
import { escFilled, fill } from "./intent-text.js";
import { ICON_LINT_WARNING } from "./icons.js";
import { lang, cards } from "./app-state.js";
import { cardFieldKeys } from "./card-fields.js";
import { $ } from "./dom.js";
import { cardLang, cardTitle, findCard, parts } from "./card-model.js";
import { movedCardIds } from "./card-order.js";
import { catalogFromV2, catalogToV2, V2_FORMAT, V2_KIND } from "./catalog-v2.js";
import { sharedReplyRefusal } from "./catalog.js";

let shareOpenId="";
let closeShareOut=null;
let closeShareIn=null;
let redrawShareIn=()=>{};
let inboxItems=[];
let inboxLoadedKey="";
let inboxLoading=false;
let inboxWaitTimer=0;
/* Answered and not yet dropped: left out until the Undo has passed, so it comes back only by that Undo. */
const answeredIds=new Set();
const seenInboxIds=new Set();
const pendingDrops=new Set();
/* What the account and the page say of the moment, wired at boot. */
let desk={atGap:()=>false, revisionDue:()=>false, signinOpen:()=>false, closeAccount:()=>{}};

function shareOfferedNow(){
  return !!teamShareState() && !teamShareState().off; /* plant:share-off-page */
}
function cardIsShareable(m) {
  return !!(m && (m._custom || m._overridden || movedCardIds().has(m.id))); /* plant:share-own-only */
}
function shareSenderName(m){
  if(!m || !m.from || !m.from.desk) return "";
  if(m.fromName) return String(m.fromName);
  const st=teamShareState();
  const mate=st && Array.isArray(st.teammates) ? st.teammates.find(x=>x.id===m.from.desk) : null;
  return (mate && mate.name) ? String(mate.name) : String(m.from.desk);
}
function shareDateText(iso){ return dateWords(iso ? String(iso) : Date.now()) || dateWords(Date.now()); }
function shareKeptOf(m){
  const st=teamShareState();
  const list=st && st.kept && m ? st.kept[String(m.id||"")] : null;
  return Array.isArray(list) ? list : [];
}
function shareSig(m){
  const id=String(m&&m.id||"");
  const on=shareOfferedNow() && cardIsShareable(m) ? "s" : "";
  const open=shareOpenId===id ? "+" : "";
  const from=(m && m.from && m.from.desk) ? String(m.from.desk)+":"+shareSenderName(m) : "";
  const kept=shareKeptOf(m).map(k=>k.id+"@"+k.at+"@"+k.name).join(",");
  return on+open+from+(kept?"|"+kept:"");
}
function shareButtonHtml(m){
  if(!shareOfferedNow() || !cardIsShareable(m)) return "";
  const w=esc(t("Share with a team member…"));
  const id=String(m.id||"");
  return '<button type="button" data-act="share" title="'+w+'" aria-label="'+w
    +'" aria-expanded="'+(shareOpenId===id?"true":"false")+'">'+ICON_SHARE+'</button>';
}
function shareFromBadgeHtml(m){
  if(!m || !m.from || !m.from.desk) return "";
  const name=shareSenderName(m), date=shareDateText(m.fromAt || m.changedAt);
  const tip=t("Shared by {NAME} on {DATE}. This copy belongs to this desk, and changes to it stay here.")
    .replace("{NAME}", name).replace("{DATE}", date);
  return '<span class="cbadge from" title="'+esc(tip)+'">'+esc(t("from {NAME}").replace("{NAME}", name))+'</span>';
}
function shareKeptBadgeHtml(m){
  const list=shareKeptOf(m);
  if(!list.length) return "";
  const one = list.length === 1;
  const tip=list.map(k=>t("Kept: {NAME}, {DATE}").replace("{NAME}", k.name).replace("{DATE}", shareDateText(k.at))).join("\n");
  const txt=one ? t("kept · {NAME}").replace("{NAME}", list[0].name) : t("kept · {N}").replace("{N}", String(list.length));
  return '<span class="cbadge kept" title="'+esc(tip)+'">'+esc(txt)+'</span>';
}
function joinNames(names){
  const list=(names||[]).filter(Boolean);
  if(!list.length) return "";
  if(list.length===1) return list[0];
  if(list.length===2) return list[0]+" "+t("and")+" "+list[1];
  return list.slice(0,-1).join(", ")+" "+t("and")+" "+list[list.length-1];
}
function initialsOf(name){
  const parts=String(name||"").trim().split(/\s+/).filter(Boolean);
  if(!parts.length) return "?";
  if(parts.length===1) return parts[0].slice(0,2).toUpperCase();
  return (parts[0][0]+parts[parts.length-1][0]).toUpperCase();
}
const cardSel=id=>'#list .card[data-id="'+cssEsc(id)+'"]';
const shareBtnOf=id=>document.querySelector(cardSel(id)+' > .chead .cacts [data-act="share"]');

function closeShareBubbles(back){
  if(closeShareOut) closeShareOut(back?"back":undefined);
  if(closeShareIn) closeShareIn();
}

function wholeRefusalLine(reason){
  if(reason==="too-large") return t("This reply is too large to share, so nothing was sent.");
  if(reason==="seat-lapsed") return t("This desk has no current seat, so nothing was sent; sharing works again once it has one.");
  if(reason==="private") return t("This catalog is private, so this reply stays on this desk.");
  return t("This reply could not be shared just now.");
}
/* A reason that is the reply's or the desk's own, so no one else would get it either. */
const SHARE_WHOLE=["private","too-large","seat-lapsed","sharing-off","bad-card"];
/* What a send came to at one person's name; anything else never reached the service. */
const SHARE_SAID={sent:"Sent", "recipient-full":"Has too many shared replies waiting", "not-on-team":"No longer on the team", failed:"Not sent: no connection"};
/* Seven names are written whole; from eight, six and how many more. */
function shareNames(names){
  if(names.length<8) return joinNames(names);
  return names.slice(0,6).join(", ")+" "+t("and {N} more").split("{N}").join(String(names.length-6));
}
/* The catalog in use is marked private, so a card from it is not sent. Its id is the stored catalog's: currentCatalog
   builds an export, which mints a new one. */
function sharePrivateNow(){
  const cur=hooks.storedCatalog();
  const id=cur && cur.id ? String(cur.id) : "";
  const c=teamContentNow();
  let marked=false;
  marked=!!id && !!(c && Array.isArray(c.private) && c.private.indexOf(id)>=0); /* plant:pcm-share-page */
  return marked;
}
function sharePrivateLine(){
  return t("This catalog is private, so this reply stays on this desk.");
}

function sharePressed(id, fallbackOrigin){
  if(closeShareOut && shareOpenId===id){ closeShareOut("back"); return; }
  if(closeShareOut) closeShareOut();
  if(closeShareIn) closeShareIn();
  const st=teamShareState(), m=findCard(id);
  if(!st || st.off || !m || !cardIsShareable(m)) return;
  if(sharePrivateNow()){ toastRefusal(sharePrivateLine()); return; }
  const mates=(st.teammates||[]).slice();
  /* `out` is what each person's send came to: the sent leave the ticks, the rest stay ticked for Try again. */
  const selected=new Set(), out=new Map();
  let query="", noteText="", sending=false, whole="";
  shareOpenId=id;

  const el=document.createElement("div");
  el.className="bub bub-ask e-share-bub";
  el.setAttribute("role","dialog");
  el.setAttribute("data-side","none");
  el.setAttribute("aria-labelledby","eShareT");

  const rowsHtml=()=>{
    const q=foldAccents(query.trim());
    const listed=out.size ? mates.filter(x=>out.has(x.id) || selected.has(x.id)) : mates;
    return listed.filter(x=>!q || foldAccents(x.name).indexOf(q)>=0).map(mate=>{
      const came=out.get(mate.id), on=selected.has(mate.id);
      return '<button type="button" role="checkbox" class="e-share-row" aria-checked="'+on+'" data-mate="'+esc(mate.id)+'"'
        +(sending || (came && came!=="failed") ? " disabled" : "")+'><i aria-hidden="true"></i>'
        +'<span class="e-share-av" aria-hidden="true">'+esc(initialsOf(mate.name))+'</span>'
        +'<span class="e-share-who"><span class="e-share-name" data-i18n-skip>'+esc(mate.name)+'</span>'
        +(came ? '<small>'+esc(t(SHARE_SAID[came]))+'</small>' : "")+'</span></button>';
    }).join("") || '<p>'+esc(t("Nobody by this name"))+'</p>';
  };
  const sentNames=()=>mates.filter(x=>out.get(x.id)==="sent").map(x=>x.name);
  const foot=()=>{
    const s=el.querySelector('[data-share="send"]'), n=selected.size;
    s.disabled=!n || sending;
    s.textContent=sending ? t("Sending…") : out.size ? t("Try again") : n>1 ? t("Send to {N}").split("{N}").join(String(n)) : t("Send");
  };
  const paint=()=>{
    const who=sentNames(), said=out.size>0, note=t("Add a line (optional)"), find=t("Find a team member");
    el.innerHTML='<h3 id="eShareT">'+esc(who.length ? t("Sent to {NAMES}").split("{NAMES}").join(shareNames(who)) : t("Share this reply"))+'</h3>'
      +(said ? "" : '<p class="e-share-sub">'+esc(t("Each person gets a copy to keep or decline."))+'</p>')
      +(!said && mates.length>7 ? '<input type="text" class="e-share-find" value="'+esc(query)+'" placeholder="'+esc(find)+'" aria-label="'+esc(find)+'" spellcheck="false" autocomplete="off">' : "")
      +'<div class="e-share-list" role="group" aria-label="'+esc(find)+'">'+rowsHtml()+'</div>'
      +(said ? "" : '<input type="text" class="e-share-note" maxlength="200" value="'+esc(noteText)+'" placeholder="'+esc(note)+'" aria-label="'+esc(note)+'" spellcheck="false" autocomplete="off">')
      +'<p class="e-share-why" role="alert"'+(whole ? "" : " hidden")+'>'+(whole ? esc(wholeRefusalLine(whole)) : "")+'</p>'
      +'<div class="tour-actions">'
      +'<button type="button" class="btn" data-share="cancel">'+esc(said ? t("Close") : t("Cancel"))+'</button>'
      +'<button type="button" class="btn primary" data-share="send"></button></div>';
    const findEl=el.querySelector(".e-share-find"), noteEl=el.querySelector(".e-share-note");
    if(findEl) findEl.oninput=()=>{ query=findEl.value; el.querySelector(".e-share-list").innerHTML=rowsHtml(); };
    if(noteEl) noteEl.oninput=()=>{ noteText=noteEl.value; whole=""; el.querySelector(".e-share-why").hidden=true; };
    el.querySelector('[data-share="cancel"]').onclick=()=>close("back");
    el.querySelector('[data-share="send"]').onclick=send;
    foot();
  };
  const send=async ()=>{
    if(sending || !selected.size) return;
    const cur=hooks.currentCatalog({asIs:true});
    const v2Cur=catalogToV2(cur);
    const v2Card=v2Cur && Array.isArray(v2Cur.cards) ? v2Cur.cards.find(c=>c.id===id) : null;
    if(!v2Card) return;
    const cardJson=JSON.stringify(v2Card);
    sending=true; whole=""; query="";
    paint();
    for(const mate of mates.filter(x=>selected.has(x.id))){
      if(sharePrivateNow()){ whole="private"; break; }
      const r=await shareToTeammate(mate.id, cardJson, noteText);
      const why=r && r.ok ? "sent" : (r && r.reason) || "failed";
      if(SHARE_WHOLE.indexOf(why)>=0){ whole=why; break; }
      const came=why==="sent" || why==="recipient-full" || why==="not-on-team" ? why : "failed";
      out.set(mate.id, came);
      if(came!=="failed") selected.delete(mate.id);
    }
    sending=false;
    if(closeShareOut!==close) return;
    if(!whole && [...out.values()].every(v=>v==="sent")){
      const who=sentNames();
      close("back");
      toast(t("Shared with {NAMES}.").split("{NAMES}").join(shareNames(who)));
      return;
    }
    paint();
    hang();
    try{ (el.querySelector('[data-share="send"]:not([disabled])') || el.querySelector('[data-share="cancel"]')).focus({preventScroll:true}); }catch(e){}
  };

  const originFn=()=>replyText(id) || shareBtnOf(id) || fallbackOrigin;
  const hang=()=>hangBubble(el, originFn, {width:372, leave:()=>close()});
  const outside=e=>{
    const b=shareBtnOf(id);
    if(!el.contains(e.target) && !(b && b.contains(e.target))) close();
  };
  const close=how=>{
    if(closeShareOut!==close) return;
    closeShareOut=null;
    const back=how==="back" || (!how && el.contains(document.activeElement));
    document.removeEventListener("pointerdown", outside, true);
    dismissNode(el);
    if(shareOpenId===id) shareOpenId="";
    hooks.render();
    const to=back && shareBtnOf(id);
    if(to) try{ to.focus({preventScroll:true}); }catch(e){}
  };

  closeShareOut=close;
  cutLeaves();
  document.body.appendChild(el);
  paint();
  hang();
  document.addEventListener("pointerdown", outside, true);
  el.addEventListener("click", e=>{
    const row=e.target.closest && e.target.closest("button.e-share-row");
    if(!row || row.disabled) return;
    const mate=row.getAttribute("data-mate");
    if(selected.has(mate)) selected.delete(mate); else selected.add(mate);
    row.setAttribute("aria-checked", String(selected.has(mate)));
    whole=""; el.querySelector(".e-share-why").hidden=true;
    foot();
  });
  el.addEventListener("keydown", e=>{
    if(e.key==="Escape"){ e.preventDefault(); e.stopPropagation(); close("back"); return; }
    const rows=[...el.querySelectorAll("button.e-share-row:not(:disabled)")], at=rows.indexOf(document.activeElement);
    if(at>=0 && (e.key==="ArrowDown" || e.key==="ArrowUp")){
      e.preventDefault(); e.stopPropagation();
      (rows[at+(e.key==="ArrowDown" ? 1 : -1)] || rows[at]).focus();
    }
  });
  hooks.render();
  const first=el.querySelector(".e-share-find") || el.querySelector("button.e-share-row");
  if(first) try{ first.focus({preventScroll:true}); }catch(e){}
}

const waitingItems=()=>teamShareState() ? inboxItems.filter(x=>!answeredIds.has(x.id)) : [];
const replyTitle=c=>{
  const at=c.title||{};
  return at[lang] || at[CONTENT_LANGS[0]] || "";
};
/* The mark on the account button while anything waits; the sign-in's own warning, at the same corner, goes first. */
function paintShareMark(){
  const btn=$("#signinBtn");
  if(!btn || typeof btn.querySelector!=="function") return;
  const warned=!!btn.querySelector(".door-btn-dot"), n=waitingItems().length, say=n && !warned;
  let dot=btn.querySelector(".share-dot");
  if(say){
    if(!dot) btn.insertAdjacentHTML("beforeend", '<span class="share-dot" aria-hidden="true"></span>');
    if(btn.dataset.shareWas===undefined) btn.dataset.shareWas=btn.title;
    btn.title=t("Shared with you: {N}").split("{N}").join(String(n));
  }else if(dot || btn.dataset.shareWas!==undefined){
    if(dot) dot.remove();
    if(!warned && btn.dataset.shareWas!==undefined) btn.title=btn.dataset.shareWas;
    delete btn.dataset.shareWas;
  }
}

function previewCardHtml(v2Card){
  const primary=CONTENT_LANGS[0]||"en";
  const held=L=>!!(v2Card.body && v2Card.body[L]);
  const L=held(lang) ? lang : CONTENT_LANGS.find(held) || primary;
  const title=(v2Card.title && (v2Card.title[L]||v2Card.title[primary])) || "";
  const body=(v2Card.body && (v2Card.body[L]||v2Card.body[primary])) || "";
  const mark=(v2Card.shelf && CATS[v2Card.shelf]) ? catMarkHtml(v2Card.shelf) : "";
  return '<div class="e-share-preview" data-i18n-skip><b class="e-share-ptitle">'+mark+'<span>'+esc(title)+'</span></b>'
    +'<p class="e-share-pbody">'+escFilled(fill(body,{id:""},true))+'</p></div>';
}

/* A shared card as this catalog would hold it, null where it cannot; and its words in every language of the catalog. */
function heldForm(card, v2Cur, catalogId){
  const plain=Object.assign({}, card); delete plain.next;
  let parsed=null;
  try{ parsed=catalogFromV2({ format: V2_FORMAT, kind: V2_KIND, id: catalogId || v2Cur.id || "etiuda-catalog", rev: 1,
    langs: v2Cur.langs, tags: v2Cur.tags, cards: [plain] }); }catch(_){}
  return parsed && Array.isArray(parsed.cards) && parsed.cards[0] || null;
}
const wordsOf=c=>JSON.stringify(["t","body","note"].map(f=>cardFieldKeys(f).map(k=>String(c[k]==null ? "" : c[k]))));

/* Keep as my own: null where it was not kept, "had" where these words already are, else what takes it back. */
async function keepShared(cur, say){
  /* A quit while the Undo stands offers a kept reply again. The desk's own replies are written before the file the shell reads. */
  const offered=heldForm(cur.card||{}, catalogToV2(hooks.currentCatalog({asIs:true})));
  const isHeld=list=>!!offered && (list||[]).some(c=>c && c.from && c.from.desk===cur.from && c.from.card===(cur.card && cur.card.id)
    && wordsOf(c)===wordsOf(offered));
  if(isHeld(pack.custom)) return "had"; /* plant:share-had-same-words */
  /* Refused before the host keeps anything, as a picked file writing a former spelling is. */
  const refused=sharedReplyRefusal(cur.card, cur.fromName); /* plant:share-keep-refusal */
  if(refused){ say(refused); return null; }
  const sc=hooks.storedCatalog();
  const catalogId=(sc && sc.id) || "";
  const opened=JSON.stringify({ from: cur.from, team: cur.team, card: JSON.stringify(cur.card) });
  const res=await shareKeepCard(opened, catalogId);
  /* The file can hold a reply the desk took back and could not write out: that one is not kept. */
  if(res && res.already){
    if(isHeld(cards)) return "had";
    say(t("This reply could not be kept just now.")); return null;
  }
  if (!res || res.ok !== true || !res.card) { /* plant:share-verdict-first */
    say((res && res.reason) ? String(res.reason) : t("This reply could not be kept just now.")); return null;
  }
  const catalogNow=hooks.currentCatalog({asIs:true});
  const v2Cur=catalogToV2(catalogNow);
  /* A link is read against the file it is in, which here holds this card alone: it is checked after, against the recipient's own cards. */
  const here=new Set((v2Cur.cards||[]).map(x=>x.id));
  const sentNext=Array.isArray(res.card.next) ? res.card.next : [];
  const carried=sentNext.filter(e=>e && typeof e.to==="string" && here.has(e.to) && e.to!==res.card.id);
  const kept=heldForm(res.card, v2Cur, catalogId);
  if(!kept){ say(t("This reply could not be kept just now.")); return null; }
  const nowIso=new Date().toISOString();
  const entry=Object.assign({}, kept, {
    from: res.card.from || { desk: cur.from, card: cur.card && cur.card.id },
    fromName: cur.fromName || cur.from,
    fromAt: nowIso,
    changedAt: nowIso,
  });
  delete entry._base;
  delete entry._overridden;
  if(carried.length) entry.next=JSON.parse(JSON.stringify(carried)); else delete entry.next;
  /* The shell numbers against its file, which can be behind the desk's own replies. */
  const taken=new Set(cards.map(c=>c.id).concat((pack.custom||[]).map(c=>c && c.id), pack.removed||[]));
  for(let n=2; taken.has(entry.id); n++) entry.id=((cur.card && cur.card.id) || kept.id)+"-"+n;
  if(!Array.isArray(pack.custom)) pack.custom=[];
  const before=packSnapshot();
  pack.custom.push(entry);
  const back=packUndoFor(before);
  /* On the disk before anybody is told: a refused write keeps nothing, and the reply stays in the inbox, which is its only copy. */
  const saved=savePack([entry.id]);
  eDeskFlush();
  if(saved===false || eSaveTrouble()){
    back();
    savePack([entry.id]);
    hooks.rebuildCards();
    say(t("Not kept: it could not be saved on this computer."));
    return null;
  }
  /* From here it is kept: a fault in what follows is not the person's to be told. */
  try{ hooks.rebuildCards(); await hooks.writeDeskBranch(); }catch(_){}
  return ()=>{ back(); savePack([entry.id]); hooks.rebuildCards(); try{ hooks.writeDeskBranch(); }catch(_){} };
}

/* A DECLINE IS KEPT HERE: a drop the service never heard leaves the reply waiting there, so it is not offered and is dropped again. */
const DECLINED="eShareDeclined", DECLINED_CAP=200;
function declined(){
  try{ const v=JSON.parse(lsGet(DECLINED)||"[]"); return Array.isArray(v) ? v : []; }catch(e){ return []; }
}
function keepDeclined(id){ lsSet(DECLINED, JSON.stringify(declined().concat(id).slice(-DECLINED_CAP))); eDeskFlush(); }

/* An answer's Undo takes it back and shows the reply again; once the Undo has passed, `gone` tells the service. */
function answered(cur, said, takeBack, gone){
  answeredIds.add(cur.id);
  /* Sent once, and only while it still waits. */
  const lapse=async ()=>{
    if(!pendingDrops.delete(lapse)) return;
    try{ await gone(); }catch(_){}
  };
  pendingDrops.add(lapse);
  paintShareMark();
  const title=replyTitle(cur.card||{});
  offerUndo(()=>t(said).split("{TITLE}").join(title), ()=>{
    pendingDrops.delete(lapse);
    takeBack();
    answeredIds.delete(cur.id);
    inboxItems=[cur].concat(inboxItems.filter(x=>x.id!==cur.id));
    paintShareMark();
    if(closeShareIn) redrawShareIn(); else if(!desk.signinOpen()) openInboxBubble();
  }, lapse);
}

/* The desk changes hands: what still waits is the last person's and is not sent. */
function forgetAnswers(){ pendingDrops.clear(); }

function openInboxBubble(){
  if(closeShareIn) closeShareIn();
  if(closeShareOut) closeShareOut();
  if(!waitingItems().length) return;

  const el=document.createElement("div");
  el.className="bub bub-ask e-share-in-bub";
  el.setAttribute("role","dialog");
  el.setAttribute("data-side","none");
  el.setAttribute("aria-labelledby","eShareInT");
  let why="", busy=false;

  const originFn=()=>$("#signinBtn");
  const renderItem=()=>{
    const list=waitingItems(), cur=list[0];
    if(!cur){ close(); return; }
    seenInboxIds.add(cur.id);
    const note=cur.note ? '<p class="e-share-in-note" data-i18n-skip>'+esc(cur.note)+'</p>' : '';
    el.innerHTML='<h3 id="eShareInT">'+esc(t("{NAME} shared a reply with you").split("{NAME}").join(cur.fromName||cur.from))+'</h3>'
      +note+previewCardHtml(cur.card||{})
      +'<p class="e-share-in-why" role="alert"'+(why ? "" : " hidden")+'>'+(why ? ICON_LINT_WARNING+esc(why) : "")+'</p>'
      +'<div class="tour-actions">'
      +(list.length>1 ? '<span class="e-share-in-n">'+esc(t("1 of {N}").split("{N}").join(String(list.length)))+'</span>' : '')
      +'<button type="button" class="btn" data-share-in="later">'+esc(t("Later"))+'</button>'
      +'<button type="button" class="btn" data-share-in="decline">'+esc(t("Decline"))+'</button>'
      +'<button type="button" class="btn primary" data-share-in="keep">'+esc(t("Keep as my own"))+'</button>'
      +'</div>';
    wireItemEvents(cur);
    hangBubble(el, originFn, {width:380, leave:()=>close()});
  };
  const outside=e=>{
    if(!el.contains(e.target) && !(e.target.closest && e.target.closest("#signinBtn, #eUndo"))) close();
  };
  const typed=e=>{ if(e.isTrusted && !el.contains(e.target)) close(); };
  const escape=e=>{
    if(e.key!=="Escape") return;
    const inside=el.contains(document.activeElement);
    e.preventDefault(); e.stopImmediatePropagation(); close();
    if(inside){ const b=originFn(); if(b) try{ b.focus({preventScroll:true}); }catch(_){} }
  };
  const close=()=>{
    if(closeShareIn!==close) return;
    closeShareIn=null;
    document.removeEventListener("pointerdown", outside, true);
    document.removeEventListener("input", typed, true);
    document.removeEventListener("keydown", escape, true);
    dismissNode(el);
    paintShareMark();
  };

  const wireItemEvents=(cur)=>{
    const buttons=[...el.querySelectorAll("[data-share-in]")];
    const [later, decline, keep]=["later","decline","keep"].map(k=>el.querySelector('[data-share-in="'+k+'"]'));
    const hold=on=>{ busy=on; buttons.forEach(b=>{ b.disabled=on; }); };
    const say=line=>{ why=line; hold(false); if(closeShareIn===close) renderItem(); };
    later.onclick=()=>close();
    decline.onclick=()=>{
      why="";
      answered(cur, "Declined: {TITLE}", ()=>{}, async ()=>{ keepDeclined(cur.id); inboxItems=inboxItems.filter(x=>x.id!==cur.id); await shareDropItem(cur.id); });
      renderItem();
    };
    keep.onclick=async ()=>{
      if(busy) return;
      why=""; el.querySelector(".e-share-in-why").hidden=true;
      hold(true);
      let back=null;
      try{ back=await keepShared(cur, say); }
      catch(_){ say(t("This reply could not be kept just now.")); }
      if(!back) return;
      busy=false;
      const tell=async ()=>{
        inboxItems=inboxItems.filter(x=>x.id!==cur.id);
        try{ await shareKeptNote(cur.from, cur.card && cur.card.id); }catch(_){}
        await shareDropItem(cur.id);
      };
      if(back==="had"){
        /* Nothing was added, so there is nothing to undo. */
        answeredIds.add(cur.id);
        toast(t("Kept as your own: {TITLE}").split("{TITLE}").join(replyTitle(cur.card||{})));
        paintShareMark();
        tell().catch(()=>{});
      }
      else answered(cur, "Kept as your own: {TITLE}", back, tell);
      if(closeShareIn===close) renderItem();
    };
  };

  closeShareIn=close;
  redrawShareIn=()=>{ why=""; renderItem(); };
  cutLeaves();
  document.body.appendChild(el);
  document.addEventListener("pointerdown", outside, true);
  document.addEventListener("input", typed, true);
  document.addEventListener("keydown", escape, true);
  renderItem();
  paintShareMark();
}

/* It opens by itself once for each reply, between conversations, and never where another bubble, an offer or an Undo can be seen. */
function clearForInbox(){
  const btn=$("#signinBtn");
  return desk.atGap() && !desk.revisionDue() && !desk.signinOpen() && !!btn && btn.getClientRects().length>0
    && ![...document.querySelectorAll(".bub:not(.e-gone), .e-offer, #eUndo, .e-launch-veil")].some(x=>x.getClientRects().length);
}
function scheduleInboxOpen(){
  clearTimeout(inboxWaitTimer); inboxWaitTimer=0;
  const first=waitingItems()[0];
  if(!first || closeShareIn || closeShareOut || seenInboxIds.has(first.id)) return;
  if(clearForInbox()){ openInboxBubble(); return; }
  inboxWaitTimer=setTimeout(scheduleInboxOpen, 400);
}

/* The button's press shows the reply, and a press while it is up opens the account. With the sign-in's own warning on the button the
   first press is the account's, and the press after it shows the reply. */
let pastWarning=false;
function accountPressed(e){
  const btn=e.target && e.target.closest ? e.target.closest("#signinBtn") : null;
  if(!btn) return;
  if(closeShareIn){ closeShareIn(); return; }
  if(!waitingItems().length) return;
  const warned=!!btn.querySelector(".door-btn-dot");
  if(warned && !pastWarning){ pastWarning=true; return; }
  if(!warned && desk.signinOpen()) return;
  pastWarning=false;
  e.preventDefault(); e.stopImmediatePropagation();
  desk.closeAccount();
  openInboxBubble();
  const keep=e.detail===0 && document.querySelector('.e-share-in-bub [data-share-in="keep"]');
  if(keep) keep.focus({preventScroll:true});
}

function refreshShareInbox(){
  if(inboxLoading || !teamShareState()) return;
  inboxLoading=true;
  shareInboxList().then(r=>{
    inboxLoading=false;
    if(!r || !r.ok || !Array.isArray(r.items)) return;
    const no=declined();
    inboxItems=r.items.filter(x=>no.indexOf(x.id)<0);
    r.items.filter(x=>no.indexOf(x.id)>=0).forEach(x=>shareDropItem(x.id));
    paintShareMark();
    hooks.render();
    scheduleInboxOpen();
  }, ()=>{ inboxLoading=false; });
}

function syncShareState(){
  const st=teamShareState();
  if(!st){
    const had=inboxItems.length>0;
    inboxItems=[];
    inboxLoadedKey="";
    if(closeShareIn) closeShareIn();
    paintShareMark();
    if(had) hooks.render();
    return;
  }
  const key=st.team+"|"+String(st.inbox||0);
  if(key!==inboxLoadedKey){
    inboxLoadedKey=key;
    refreshShareInbox();
  } else {
    hooks.render();
  }
}

function wireCardShare(with_){
  desk=Object.assign(desk, with_);
  onJoinPainted(syncShareState);
  if(typeof document!=="undefined") document.addEventListener("click", accountPressed, true);
  /* A desk closed while an Undo stands has answered. */
  if(typeof addEventListener==="function") addEventListener("pagehide", ()=>{ [...pendingDrops].forEach(f=>f()); });
  syncShareState();
}

export {
  forgetAnswers,
  shareOfferedNow,
  cardIsShareable,
  shareSig,
  shareButtonHtml,
  shareFromBadgeHtml,
  shareKeptBadgeHtml,
  sharePressed,
  paintShareMark,
  openInboxBubble,
  wireCardShare
};
