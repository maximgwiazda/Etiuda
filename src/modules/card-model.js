import { cardFieldKey, cardFieldKeys, cardStorageKeys, CARD_PLAIN_FIELDS, CARD_BOOL_FLAGS, CARD_UNBOXED_FLAGS } from "./card-fields.js";
import { CONTENT_LANGS } from "./content-model.js";
import { uiLang } from "./ui-lang.js";
import { BASE_M, pack, savePack } from "./pack.js";
import { cards, lang } from "./app-state.js";
import { hooks } from "./hooks.js";
import { v2AltLabel, v2PartText } from "./catalog-v2.js";
import { eMoveRecent } from "./recency.js";
import { eLayer } from "./storage.js";

/* CONTRACT: the search order is the answer. The list as it stands outranks the catalog it was
   built from, and both outrank the pack's customs. */
function findCard(id){
  // A retired card is not found here, nor one deleted at this desk: the picker and every id lookup treat it as absent.
  const gone=m=>m.retired || (pack.removed||[]).indexOf(m.id)>-1; /* plant:deleted-card-gone */
  return cards.find(m=>m.id===id)||BASE_M.find(m=>m.id===id&&!gone(m))
    ||(pack.custom||[]).find(m=>m.id===id)||null;
}
function baseCard(id){ return BASE_M.find(m=>m.id===id)||null; }

// Cards flagged alt:1 hold ALTERNATIVES - split into separately copyable blocks.
// Everything else is one message and must copy whole, blank lines included.
function cardText(m,field,l){
  const key=m?cardFieldKey(field,l):"";
  return String((key&&m[key]!=null)?m[key]:"");
}
/* AGENT-FACING TEXT FOLLOWS THE INTERFACE LANGUAGE. A title, a note and a keyword are read by
   the agent and never sent, so they must not change because a chat turned Polish - the macro
   body is the opposite and follows cardLang(). Missing falls back to the primary language,
   because guidance in the other language beats a card that quietly loses it. */
function cardTextUi(m,field){
  return cardText(m,field,uiLang()) || cardText(m,field,CONTENT_LANGS[0]);
}
function cardTitle(m){ return cardTextUi(m,"t"); }
// A catalog writes the flag true, an override 1 or 0: the stamp is on for either truth.
function cardCommits(m){ return !!(m && +m.commits); }
/* A note is guidance for the AGENT, so it follows the interface language and never the
   language of the macro being sent: a note must not change because a chat turned Polish.
   Falls back to English, since guidance in the other language beats a card that quietly
   loses its warning. */
function noteFor(m){ return cardTextUi(m,"note"); }
/* THE FALLBACK LIVES HERE, so every reader gets it: the tint, the badge, the token language and
   the copied text all follow this one answer. A card that does not carry the language on screen
   speaks the primary instead - which is what makes a second language additive rather than a tax
   on every card. The pin is checked against the declared list, not against two literals. */
function cardLang(m,langs,tab){
  const ls=langs||CONTENT_LANGS, p=m&&m.lockLang;
  const want=(ls.indexOf(p)>-1) ? p : (tab===undefined ? lang : tab); /* plant:fc-tab */
  return cardText(m,"body",want) ? want : ls[0];
}
/* A REWORDED CARD (card-reword.js), kept in this page's memory alone until Save or Put back, {L, from, text, act, how, at}, `at` its catalog's
   layer, for the conversation it was made in (tabs.js `conv`), by card id and by language: parts() reads it while the card's own text is still
   `from`, so every reader in that conversation shows and copies what is on screen. A request waiting or refused is kept the same way,
   {n, act, how, state, why}. REWORDED and the runs read the conversation in hand and the card's language on screen unless another is named. */
const rwKept=new Map(), rwRuns=new Map();
let rwHand="";
function rewordHand(conv){ rwHand=String(conv||""); }
function rewordConv(){ return rwHand; }
const rwAt=(id,conv,L)=>(conv===undefined ? rwHand : conv)+"\n"+id+"\n"+(L===undefined ? cardLang(findCard(id)) : L);
const REWORDED={ get:(id,L)=>rwKept.size ? rwKept.get(rwAt(id,undefined,L)) : undefined, delete:(id,L)=>rwKept.delete(rwAt(id,undefined,L)) };
function rewordHeld(conv){ return [...rwKept.keys(), ...rwRuns.keys()].some(k=>k.startsWith(conv+"\n")); }
/* Whether `conv` holds a paraphrase the person can still use: a request waited for, or a result its card still shows. */
function rewordAwaited(conv){
  const mine=k=>k.startsWith(conv+"\n");
  return [...rwRuns].some(([k,run])=>mine(k) && run.state==="wait")
    || [...rwKept].some(([k,r])=>{ const m=mine(k) && findCard(k.split("\n")[1]); return !!m && r.at===eLayer() && cardText(m,"body",r.L)===r.from; });
}
/* Each rewording and request numbered as it is kept, so the card pool's signature moves with it (rewordSig) and a kept node is redrawn. */
let rewordN=0;
function rewordKeep(id,r,conv){ rwKept.set(rwAt(id,conv,r.L), Object.assign({}, r, {n:++rewordN})); }
function rewordRun(id,conv,L){ return rwRuns.size ? rwRuns.get(rwAt(id,conv,L)) : undefined; }
function rewordRunKeep(id,run,conv,L){ const kept=Object.assign({n:++rewordN}, run); rwRuns.set(rwAt(id,conv,L), kept); return kept.n; }
function rewordRunDrop(id,conv,L){ rwRuns.delete(rwAt(id,conv,L)); }
/* Every request still waiting let go: its answer lands nowhere. */
function rewordRunsStop(){ [...rwRuns.keys()].forEach(k=>{ if(rwRuns.get(k).state==="wait") rwRuns.delete(k); }); }
function rewordSig(id){
  const r=REWORDED.get(id), run=rewordRun(id);
  return (r ? "rw"+r.n+(r.no?"!":"") : "")+(run ? "|"+run.n+run.state : "");
}
/* The rewording shown on `m`: kept for the language on screen, and the card's own text still the one it was made from. */
function rewordShown(m){
  const L=m ? cardLang(m) : "", r=m && REWORDED.get(m.id,L);
  return r && r.at===eLayer() && cardText(m,"body",L)===r.from ? r : null;
}
function parts(m,l){
  const rw=m && REWORDED.get(m.id,l);
  return partsOfRaw(m, rw && rw.at===eLayer() && cardText(m,"body",l)===rw.from ? rw.text : cardText(m,"body",l));
}
/* The reply's own words, whatever a conversation has paraphrased: for what is no conversation, the Library's rows. */
function ownParts(m,l){ return partsOfRaw(m, cardText(m,"body",l)); }
function partsOfRaw(m,raw){
  if(!raw) return [];
  if(!m.alt) return [raw];
  return raw.split(/\n\s*\n/).map(s=>s.trim()).filter(Boolean).map(v2PartText);
}
/* Spec 2.6: a labelled alternative shows its name in place of variant 1/2. Steps stay numbered. */
function altLabelAt(m,l,vi){
  if(!m||!m.alt||m.seq) return "";
  return v2AltLabel(splitPartsRaw(cardText(m,"body",l))[vi]||"");
}
function splitPartsRaw(raw){
  return String(raw==null?"":raw).split(/\n\s*\n/).map(s=>s.trim()).filter(Boolean);
}
function joinPartsRaw(ps){
  return (ps||[]).join("\n\n");
}
function intentsEqualStored(a,b){
  const aa=Array.isArray(a)?a.map(String):[];
  const bb=Array.isArray(b)?b.map(String):[];
  if(aa.length!==bb.length) return false;
  for(let i=0;i<aa.length;i++) if(aa[i]!==bb[i]) return false;
  return true;
}
/* A chain is its ordered ids: a key a later build adds to an entry is not a difference this desk can make. */
function nextEqualStored(a,b){
  const ids=l=>(Array.isArray(l)?l:[]).map(e=>String(e&&e.to!=null?e.to:""));
  return intentsEqualStored(ids(a),ids(b));
}
/* Build the override for a built-in: ONLY the fields that differ from the catalog's
   version - storing all twelve pinned a card's everything to remember one word, with an
   "edited" badge that could never clear. Equality against the BASE, never falsiness:
   unticking a flag the catalog sets must still write 0 - rebuildCards layers with
   Object.assign, so an omitted field lets the base's 1 through and the tick springs
   back. An empty result means nothing differs; the caller deletes the override. */
function overrideAgainstBase(base, full){
  if(!base) return full;
  const o={};
  const txt=v=>String(v==null?"":v);
  ["c"].concat(cardStorageKeys(), CARD_PLAIN_FIELDS).forEach(f=>{
    if(txt(full[f])!==txt(base[f])) o[f]=txt(full[f]);
  });
  CARD_BOOL_FLAGS.forEach(f=>{
    if(CARD_UNBOXED_FLAGS.indexOf(f)>-1 && !(f in full)) return;
    if(!!full[f]!==!!base[f]) o[f]=full[f]?1:0;
  });
  // An edit of a shaped reply's words names their shape, the same as the catalog's or not: a later edition may change the catalog's (card-carry.js).
  if(full.alt && cardFieldKeys("body").some(k=>k in o)){ o.alt=1; o.seq=full.seq?1:0; }
  if(!intentsEqualStored(full.intents, base.intents)) o.intents=full.intents;
  // Whole list replaces, and only a caller that holds one says anything about it.
  if("next" in full && !nextEqualStored(full.next, base.next)) o.next=Array.isArray(full.next)?full.next:[];
  // The catalog's ids when the list was replaced (card-chain.js), kept only beside a list.
  if(o.next && Array.isArray(full.nextWas)) o.nextWas=full.nextWas.map(String);
  return o;
}
/* THE AGENT'S DATE ON ITS OWN CARD. `entry`, an override or an own card, is dated now where it differs from `was` by
   anything but the date, and keeps was's date, or none, where it does not: a save that changes nothing dates nothing. */
function stampChanged(entry, was){
  const plain=x=>{ const o={}; Object.keys(x||{}).sort().forEach(k=>{ if(k!=="changedAt") o[k]=x[k]; }); return JSON.stringify(o); };
  if(was && plain(was)===plain(entry)){ if(was.changedAt) entry.changedAt=was.changedAt; else delete entry.changedAt; }
  else entry.changedAt=new Date().toISOString();
  return entry;
}
/* An open question (choices.js) lasts while their words stand: words written where there were none, or written back to the catalog's,
   close it, so an old question never returns over new words. */
function forgetOldChoice(id, was, now){
  const rec=(pack.unanswered||{})[id];
  if(!rec) return;
  const has=o=>!!o && Object.keys(rec.was).some(k=>o[k]!=null);
  if(!has(was) || !has(now)) delete pack.unanswered[id];
}
/* Every write of an agent's edit of a catalog card goes through here: an edit holding nothing but its date is no edit,
   and goes, so the card reads as the catalog's again. */
function putOverride(id, o){
  if(!pack.overrides) pack.overrides={};
  if(!o || !Object.keys(o).some(k=>k!=="changedAt")){ delete pack.overrides[id]; return null; }
  forgetOldChoice(id, pack.overrides[id], o);
  return (pack.overrides[id]=stampChanged(o, pack.overrides[id]));
}
/* THE INDICES COUNT THE BLOCKS OF THE LANGUAGE ON SCREEN (cardLang), which is what a drag hands
   over. Every content language with that many blocks moves with it; one with another count is
   left as written, since nothing says which of its blocks was the one dragged. */
function reorderMacroBlocks(id, fromVi, toVi){
  const m=findCard(id);
  if(!m||!m.alt) return false;
  const n=splitPartsRaw(cardText(m,"body",cardLang(m))).length;
  if(n<2) return false;
  if(fromVi===toVi||fromVi<0||toVi<0||fromVi>=n||toVi>=n) return false;
  const moved={};
  CONTENT_LANGS.forEach(l=>{
    const key=cardFieldKey("body",l), ps=splitPartsRaw(key?m[key]:"");
    if(!key||ps.length!==n) return;
    ps.splice(toVi,0,ps.splice(fromVi,1)[0]);
    moved[key]=joinPartsRaw(ps);
  });
  if(m._custom){
    const ix=(pack.custom||[]).findIndex(x=>x&&x.id===id);
    if(ix<0) return false;
    const was=Object.assign({}, pack.custom[ix]);
    stampChanged(Object.assign(pack.custom[ix], moved), was);
  } else {
    /* The editor's rule, so a reorder stores the order and nothing else: every field copied
       here would stand in front of the catalog's own for good, team fixes included. */
    const base=baseCard(id);
    if(!base) return false;
    putOverride(id, overrideAgainstBase(base, Object.assign({}, m, moved)));
  }
  savePack([id]);
  eMoveRecent(id, fromVi, toVi);
  hooks.rebuildCards();
  return true;
}
// After moving index `from` → `to` via splice, which old index is now at newI?
function reverseBlockIndex(newI, from, to){
  if(newI===to) return from;
  if(from<to){
    if(newI>=from && newI<to) return newI+1;
  } else if(from>to){
    if(newI>to && newI<=from) return newI-1;
  }
  return newI;
}

export {
  REWORDED,
  ownParts,
  rewordKeep,
  rewordRun,
  rewordRunKeep,
  rewordRunDrop,
  rewordRunsStop,
  rewordSig,
  rewordShown,
  rewordHand,
  rewordConv,
  rewordHeld,
  rewordAwaited,
  findCard,
  baseCard,
  cardText,
  cardTitle,
  cardCommits,
  noteFor,
  cardLang,
  parts,
  altLabelAt,
  splitPartsRaw,
  overrideAgainstBase,
  stampChanged,
  putOverride,
  reorderMacroBlocks,
  reverseBlockIndex
};
