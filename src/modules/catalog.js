import { eApplyRoles } from "./cat-roles.js";
import { intentStoreKeys, intentFieldKey, intentCount, catalogLangs, setContentLangs, setCommentLang, setIntentIds, setTagDates, setStarterDesk, CATS, SW_STORE } from "./content-model.js";
import { CAT_ICONS, setCatalogCatLooks, setCatalogCatLabels } from "./icons.js";
import { parseMacrosData } from "./macros-json.js";
import { M, normWhoList, setCatalogFacts, setCatalogWho } from "./stock.js";
import { lsGet, lsSet, nsKey, E_LS_OK, eDeskFileShown } from "./storage.js";
import { BASE_CATS } from "./pack.js";
import { dropCatalogTables } from "./catalog-tables.js";
import { hueIsOffered } from "./cat-identity.js";
import { catalogFromV2, isV2, v2CatKey, v2NeedsEngine, v2ChangedAt, v2RetiredTokens } from "./catalog-v2.js";
import { E_VERSION } from "./env.js";
import { setCatalogGreet } from "./greeting.js";
import { setCatalogVariables } from "./variables.js";
import { setCatalogStop } from "./affinity.js";
import { dateWords, editionDay, toastRefusal, t, langName, uiLang } from "./ui-lang.js";

/* ---- catalog: Etiuda ships empty - a catalog supplies cards, intents, categories and
   facts, playing the role built-in content used to, and personal edits layer on top.
   Applied before BASE_STORE is snapshotted and before rebuildBaseCards() reads M. Asked
   about once per signature: accept and it loads silently from then on; change it and it
   asks again. */
const E_CATALOG_KEY=nsKey("CatalogOk");      // signature of the handed catalog the user accepted
const E_CATALOG_STORE=nsKey("Catalog");      // the active catalog itself
/* Read once and remembered, because boot asks more than once and the answer cannot change:
   the host handed the page its catalog before the first script ran, or it did not. */
let E_GIVEN=null, E_GIVEN_READ=false;
/* A HOST'S FILE THIS READER REFUSED: the host checks only the format's pair, so a file can pass
   there and fail v2Problems here. The host is told, passes it over and hands the next file it
   would read, and E_HANDED is where that one came from, which host.js answers in place of what
   the host said at boot. E_REFUSED names the refused files, for the boot to say so. */
let E_HANDED=null;
const E_REFUSED=[];
function eRefuseCatalogFile(name){
  const h=(typeof window!=="undefined" && window.E_HOST)||null;
  if(!h || typeof h.catalogRefused!=="function") return null;
  try{
    const r=h.catalogRefused(String(name||""));
    return (r && typeof r==="object" && r.json) ? r : null;
  }catch(e){ return null; }
}
function eCatalogHanded(){ return E_HANDED; }
function eCatalogRefusedNames(){ return E_REFUSED.slice(); }
function eCatalog(){
  if(E_GIVEN_READ) return E_GIVEN;
  E_GIVEN_READ=true;
  let c=(typeof window!=="undefined") ? window.E_CATALOG : null;
  let file=(typeof window!=="undefined" && window.E_HOST) ? String(window.E_HOST.catalogFile||"") : "";
  /* THROUGH THE WHITELIST, exactly as a picked file goes. normaliseCatalog is what refuses the
     reserved category key and a hue no build offers, and this route skipped it, so one file
     kept more by being handed over than by being imported. tests/catalog-routes.mjs holds
     the two routes to the same answer. */
  for(let tries=0; tries<32; tries++){
    try{ E_GIVEN=isV2(c) ? normaliseCatalog(catalogFromV2(c)) : null; catalogDocKeep(E_GIVEN,c); return E_GIVEN; }
    catch(e){ E_GIVEN=null; }
    if(file) E_REFUSED.push(file);
    const next=file ? eRefuseCatalogFile(file) : null;
    if(!next) return null;
    try{ c=JSON.parse(String(next.json)); }catch(e){ return null; }
    file=String(next.file||"");
    E_HANDED={file:file, in:String(next.in||""), builtIn:!!next.builtIn, mtime:+next.mtime||0};
  }
  return null;
}
/* THE DOCUMENT A CATALOG WAS PARSED FROM, kept beside it because the runtime's shape drops the
   signature and the signed bytes are the document's. Only the two parsers here register one, so
   a catalog built any other way has none and its signature is not read. */
const E_CATALOG_DOCS=(typeof WeakMap==="function")?new WeakMap():null;
function catalogDocKeep(c,doc){
  if(E_CATALOG_DOCS && c && typeof c==="object" && doc && typeof doc==="object"){ try{ E_CATALOG_DOCS.set(c,doc); }catch(e){} }
}
function catalogDocOf(c){ return (E_CATALOG_DOCS && c && typeof c==="object" && E_CATALOG_DOCS.get(c)) || null; }
/* The active catalog, whether it arrived by import or by accepting the one the host handed over.
   Keeping a copy rather than re-reading the hand-over every boot is what lets an imported catalog
   and a handed one be the same thing: one stored catalog, one code path, and Reset clears it. */
function storedCatalog(){
  try{
    const t=lsGet(E_CATALOG_STORE);
    if(!t) return null;
    const c=JSON.parse(t);
    return (c && typeof c==="object" && Array.isArray(c.cards)) ? c : null;
  }catch(e){ return null; }
}
/* The cause, as far as it is known: a desk writes one file, and names it; a browser keeps its own store. */
function catalogStoreRefusal(file){
  return file ? t("Could not save the catalog file, because Etiuda Desk cannot write {FILE}.").split("{FILE}").join(file)
    : t("Could not save the catalog, perhaps because the browser's storage is full.");
}
/* CHECKED, NOT ATTEMPTED. lsSet swallows the quota throw by design, so a try/catch here can
   never fire: a full disk reports success and the reload comes back on the PREVIOUS catalog
   with the personal layers already pruned against the new one. The value is read back,
   because a quota refusal is the failure that lies most cheaply. */
function storeCatalog(c){
  /* A store that forgets at the tab's edge cannot hold a catalog at all: activateCatalog
     reloads, and the reload is what discards it. Say so instead of reloading into nothing. */
  if(!E_LS_OK){ toastRefusal(t("This browser is not storing anything, so a catalog cannot be kept here")); return false; }
  let s=null;
  try{ s=JSON.stringify(c); }catch(e){ s=null; }
  if(s===null || !lsSet(E_CATALOG_STORE,s,true) || lsGet(E_CATALOG_STORE)!==s){
    toastRefusal(catalogStoreRefusal(eDeskFileShown()));
    return false;
  }
  return true;
}

/** Accepts a format 2 catalog: a .ec document. Parses, never runs. */
function parseCatalogFile(text){
  const raw=String(text||"").replace(/^﻿/,"").trim();
  if(!raw) throw new Error("file is empty");
  let data;
  try{ data=JSON.parse(raw); }
  catch(e){ throw new Error("not a catalog - "+(e&&e.message?e.message:"could not parse")); }
  const wants=v2NeedsEngine(data,E_VERSION);
  if(wants){ const e=new Error("needs Etiuda Desk "+wants+" or newer"); e.needsEngine=wants; throw e; } /* plant:catalog-min-engine */
  let c;
  /* The validator refuses a variable under a former name before the words are read: the refusal carries the reason import gives. */
  try{ c=normaliseCatalog(catalogFromV2(data)); }
  catch(e){
    const seen=[];
    v2RetiredTokens(data,seen);
    const named=seen.filter(r=>r.name)[0];
    if(named && e && typeof e==="object" && !e.retired) e.retired=named; /* plant:fc-retired-name */
    throw e;
  }
  /* A PICKED FILE ONLY: the handed catalog at boot and the stored one skip this, so a desk keeps what it holds. */
  const seen=[], old=v2RetiredTokens(data,seen);
  if(old.length) throw Object.assign(new Error(old[0]+(old.length>1?" (and "+(old.length-1)+" more)":"")), {retired:seen[0]}); /* plant:fc-retired-import */
  catalogDocKeep(c,data);
  return c;
}
/* AN EDITION FOR A NEWER ETIUDA IS NOT CALLED UNREADABLE: the agent is told which release it waits for, and that the
   edition in use stays. Every refusal of a file somebody chose says it through here. */
function eNeedsNewerLine(v){
  return t("This revision needs Etiuda Desk {VERSION} or newer, so it is kept but not used yet, and the one in use stays as it is. Once a newer Etiuda Desk is installed, it is offered here.")
    .split("{VERSION}").join(String(v||""));
}
function eUnreadableLine(e,name){
  if(e&&e.needsEngine) return eNeedsNewerLine(e.needsEngine);
  const line=t("{FILE} is not a catalog file Etiuda can read.").split("{FILE}").join(String(name||""));
  const why=e&&e.retired ? eRetiredLine(e.retired) : e&&e.reason ? eReasonLine(e.reason) : ""; /* plant:fc-retired-toast */
  return why ? line+" "+why : line;
}
/* WHY A FILE WAS REFUSED, in the reader's words: the refusal's `reason`, {code, n, title, lang}, beside its line as written.
   Never a key; a language by its name where the interface has one. "" for a code with no sentence. */
function eReasonLine(r){
  const c=r&&r.code; /* plant:fc-reason-line */
  const s=c==="no-list" ? t("It holds no list of replies.")
    : c==="no-replies" ? t("It holds no replies.")
    : c==="reply-unread" ? t("Reply {N} cannot be read.")
    : c==="reply-no-title" ? t("Reply {N} has no title.")
    : c==="reply-no-text" ? t("Reply {N} (\"{TITLE}\") has no text in {LANG}, the primary language.")
    : "";
  return s.split("{N}").join(String(r.n==null?"":r.n)).split("{TITLE}").join(String(r.title||""))
    .split("{LANG}").join(langInLine(String(r.lang||"")));
}
/* A language named inside a Polish sentence is written in lower case ("angielski"); a code stands as the code. */
function langInLine(code){
  const name=langName(code);
  return uiLang()==="pl" && name!==code.toUpperCase() ? name.toLocaleLowerCase("pl") : name; /* plant:fc-lang-lower */
}
/* WHY A FORMER SPELLING WAS REFUSED, with no order in it. Outside Polish {Z} has nothing in its place, so only the first sentence
   of its line is said; both languages end that sentence at the first full stop. */
function eRetiredLine(r){
  const old=String(r.old||"");
  if(r.now) return t("{OLD} is no longer a variable; {NEW} takes its place.").split("{OLD}").join(old).split("{NEW}").join(String(r.now));
  const s=t("{OLD} is no longer a variable. Outside Polish nothing takes its place, so delete it.");
  return s.slice(0,s.indexOf(". ")+1).split("{OLD}").join(old);
}
/* A REPLY A TEAMMATE SHARED writing a former spelling is refused, so Keep never puts a token no filler reads on this desk; the
   receiver cannot edit it, so the line sends them to Decline and to its sender, by name where the item carries one. "" where it holds none. */
function sharedReplyRefusal(card,name){
  const seen=[];
  v2RetiredTokens({ cards:[card] },seen); /* plant:share-retired */
  if(!seen.length) return "";
  const who=String(name||"").trim();
  const s=who
    ? t("This reply uses {OLD}, which Etiuda no longer fills, so it cannot be kept as it is. Decline it, and ask {NAME}, who shared it, to mend it and share it again.")
    : t("This reply uses {OLD}, which Etiuda no longer fills, so it cannot be kept as it is. Decline it, and ask the person who shared it to mend it and share it again."); /* plant:share-named */
  return s.split("{OLD}").join(String(seen[0].old||"")).split("{NAME}").join(who);
}
/* The code a failed read may carry: "empty" where the read came back with no text, an operating
   system's short code where it named one, and "" where it named none. Anything else is dropped,
   so a path never reaches the sentence. */
function fileReadCode(got){
  if(!got || typeof got!=="object") return "";
  const c=String(got.code||"");
  if(c==="empty") return "empty";
  if(/^[A-Z][A-Z0-9]{1,15}$/.test(c)) return c;
  if(!got.text && !got.why) return "empty";
  return "";
}
/* One line per reason the read gave. Access, gone and held open are that code. Empty is a read
   that came back with no text. Anything else keeps the code, and the parenthesis goes where
   there is none. */
function fileReadLine(name, code){
  const c=String(code||"");
  const en=c==="EACCES"||c==="EPERM"
    ? t("This computer has no permission to read {FILE}. A copy in a readable folder, such as Documents, can be chosen instead.")
    : c==="ENOENT"
    ? t("{FILE} is no longer where it was. Choose it again from its new place.")
    : c==="EBUSY"
    ? t("{FILE} is open in another program. Close it there, then choose it again.")
    : c==="empty"
    ? t("{FILE} is empty, so nothing was loaded.")
    : t("{FILE} could not be read from the disk ({CODE}). Try again when the disk is available, or choose a copy from elsewhere.");
  const said=(c && c!=="EACCES" && c!=="EPERM" && c!=="ENOENT" && c!=="EBUSY" && c!=="empty")
    ? en.split("{CODE}").join(c) : en.split(" ({CODE})").join("");
  return said.split("{FILE}").join(String(name||""));
}
/** The whitelist, over a catalog the runtime can already read. Every route to a catalog ends
 *  here, so two catalogs are the same exactly when this returns the same thing. */
function normaliseCatalog(data){
  const cardsOut=parseMacrosData(data);            // validates every card, dedupes ids
  if(!cardsOut.length) throw Object.assign(new Error("no cards in file"), {reason:{code:"no-replies"}});
  const cat={ format:1, kind:"playbook-catalog",
              categories:{}, intents:null, cards:cardsOut,
              facts:(data&&typeof data.facts==="string")?data.facts:"" };
  /* Carried when declared, like roles and who (remember: this object is a WHITELIST - see
     the note below). An edition number the author stamps on the file; the offer dialog and
     Manage show it, so a maintainer can tell at a glance which edition a desk is running. */
  if(data&&data.version!=null) cat.version=String(data.version);
  /* The envelope fields the runtime has no home for yet. They are carried so that an export
     gives back the file it was handed: `id` is the namespace key, `rev` is how two editions
     are compared, and `langs` is what the catalog says it speaks. */
  if(data&&data.id!=null) cat.id=String(data.id);
  if(data&&data.rev!=null) cat.rev=+data.rev;
  if(data&&Array.isArray(data.langs)&&data.langs.length) cat.langs=data.langs;
  /* The two tables the catalog may bring for the languages it declares. Whitelisted here as
     well as read from the handed catalog, or Import would drop what the hand-over keeps. */
  if(data&&data.greet&&typeof data.greet==="object") cat.greet=data.greet;
  if(data&&data.stop&&typeof data.stop==="object") cat.stop=data.stop;
  if(data&&data.variables&&typeof data.variables==="object") cat.variables=JSON.parse(JSON.stringify(data.variables));
  /* The format 2 fields no screen reads yet, and whatever a newer build adds: carried so that an
     export gives back the file it was handed. Validated at catalogFromV2, so only the shape is checked here. */
  const table=v=>(v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length) ? JSON.parse(JSON.stringify(v)) : null;
  const notes=table(data&&data.notes); if(notes) cat.notes=notes;
  const grew=table(data&&data.grew); if(grew) cat.grew=grew;
  const desk=table(data&&data.desk); if(desk) cat.desk=desk;
  const ext=table(data&&data.ext); if(ext) cat.ext=ext;
  /* Index-aligned with the intent arrays, and carried for the same reason as `id`: it is what
     an export needs to hand a request back the id it came with. */
  if(data&&Array.isArray(data.intentIds)&&data.intentIds.length) cat.intentIds=data.intentIds.map(String);
  if(data&&data.commentLang) cat.commentLang=String(data.commentLang);
  if(data&&data.sample) cat.sample=1;
  /* The same two words the file is allowed to carry. Anything else is dropped, not stored. */
  if(data&&(data.evaluation==="evaluation"||data.evaluation==="newer")) cat.evaluation=data.evaluation;
  if(data&&data.categories&&typeof data.categories==="object"){
    Object.keys(data.categories).forEach(k=>{
      /* "fav" stays refused on the way IN. The virtual category it collided with is gone,
         so nothing here would break any more - but the catalog linter still reserves the
         key, and an importer that quietly accepts what the linter rejects is two
         contracts where there should be one. Loosening it is a catalog-format decision
         and belongs to a catalog-format release. */
      if(k!=="fav") cat.categories[k]=String(data.categories[k]||k);
    });
  }
  /* Carried like the primary's names and refusing the same key. Without it an IMPORTED catalog
     shows the primary's categories under a Polish interface while the handed catalog, which
     never passes through here, shows Polish - and the editor offers an empty Polish field. ONE
     MAP PER NON-PRIMARY LANGUAGE, named by catLabelKey; categoriesPl is pl's legacy spelling. */
  const dataLangs=catalogLangs(data);
  dataLangs.slice(1).forEach(code=>{
    const key=v2CatKey(code,dataLangs[0]);
    const src=data&&data[key];
    if(!src||typeof src!=="object") return;
    const dest={};
    Object.keys(src).forEach(k=>{
      const v=String(src[k]==null?"":src[k]).trim();
      if(k!=="fav" && v) dest[k]=v;
    });
    cat[key]=dest;
  });
  /* Carried through, but only if the file declares it: a pre-roles catalog must stay undeclared
     rather than be stamped with the current session's roles, which may belong to another catalog
     entirely. `roles.opener` is dropped here - that role no longer exists. */
  if(data&&data.roles&&typeof data.roles==="object"){
    cat.roles={ always:Array.isArray(data.roles.always)?data.roles.always.map(String):[] };
  }
  /* Carried through like roles, and only when declared, so a pre-`who` catalog stays
     undeclared rather than inheriting the current session's list.
     NOTE: `cat` above is a WHITELIST - it copies named fields and drops everything else.
     Every new top-level catalog field must be added here AND to currentCatalog(), or
     Import silently discards it while the handed catalog (which bypasses this parser)
     keeps it - a mismatch that looks like the catalog's own fault. */
  /* Category looks, carried like roles and only when declared. Deliberately NOT validated
     against this engine's CAT_ICONS here: an import should preserve what the file said, and a
     key this build cannot draw is dropped later, at eApplyCatalog, so re-exporting from a
     newer catalog on an older build does not quietly strip icons it merely does not know yet. */
  if(data&&data.icons&&typeof data.icons==="object"){
    cat.icons={};
    Object.keys(data.icons).forEach(k=>{ const v=String(data.icons[k]||""); if(v) cat.icons[k]=v; });
  }
  if(data&&data.colors&&typeof data.colors==="object"){
    cat.colors={};
    Object.keys(data.colors).forEach(k=>{
      const n=parseInt(data.colors[k],10);
      if(hueIsOffered(n)) cat.colors[k]=n;
    });
  }
  if(data&&Array.isArray(data.who)) cat.who=normWhoList(data.who);
  const i=data&&data.intents;
  const fileLangs=catalogLangs(data);
  const clauseOf=l=>intentFieldKey("clause",l);
  if(i&&Array.isArray(i[clauseOf(fileLangs[0])])&&i[clauseOf(fileLangs[0])].length){
    const n=i[clauseOf(fileLangs[0])].length;
    const arr=(a,fill)=>{ const out=(Array.isArray(a)?a.slice(0,n):[]).map(x=>String(x==null?"":x));
                          while(out.length<n) out.push(fill); return out; };
    /* THE KEY ORDER IS A CONTRACT: eCatalogSignature hashes this object's JSON, so a reshuffle
       asks every desk again whether to take the catalog it already has. Every declared clause,
       the category row, the primary's action and topic, then the rest as the export writes
       them - absent, not empty. topicPl was once missing here and a catalog exported WITH
       Polish topics lost them coming back in. */
    cat.intents={};
    fileLangs.forEach(l=>{ cat.intents[clauseOf(l)]=arr(i[clauseOf(l)],""); });
    cat.intents.cat=(Array.isArray(i.cat)?i.cat.slice(0,n):[]);
    ["cmt","topic"].forEach(f=>{ const key=intentFieldKey(f,fileLangs[0]); cat.intents[key]=arr(i[key],""); });
    ["topic","cmt"].forEach(f=>fileLangs.slice(1).forEach(l=>{
      const key=intentFieldKey(f,l);
      if(Array.isArray(i[key])) cat.intents[key]=arr(i[key],"");
    }));
    while(cat.intents.cat.length<n) cat.intents.cat.push(Object.keys(cat.categories)[0]||"gen");
  }
  // A pre-1.0 cards-only file carries no categories; keep whatever is loaded rather than blanking
  if(!Object.keys(cat.categories).length){
    Object.keys(CATS).forEach(k=>{ cat.categories[k]=CATS[k]; });
  }
  /* Likewise a file that says nothing of scenarios: one whose list is there and empty has none. */
  if(!cat.intents){
    cat.intents={};
    const noneListed=!!i && typeof i==="object"; /* plant:scope-no-intents */
    intentStoreKeys().forEach(key=>{ cat.intents[key]=noneListed ? [] : (SW_STORE[key]||[]).slice(); });
  }
  /* Last and only when there is one, since eCatalogSignature hashes this object's JSON: a catalog with no date keeps
     the signature it had. */
  const dates={}, had=data&&data.tagsChangedAt;
  if(had&&typeof had==="object"&&!Array.isArray(had)) Object.keys(had).forEach(k=>{ const d=v2ChangedAt(had[k]); if(d) dates[k]=d; });
  if(Object.keys(dates).length) cat.tagsChangedAt=dates;
  return cat;
}
/* Full-content hash, not a count fingerprint: rewording a card must change the
   signature, or the updated file is never offered over the stale copy. djb2 over JSON
   plus length. Old-format signatures fail to match once and re-ask - the safe direction. */
/* Two catalogs are the same if they NORMALISE the same - run back through
   parseCatalogFile(), the one function that decides what a catalog is; hashing the raw
   stringify differed by ROUTE and offered to replace the loaded catalog with itself. Falls
   back to the raw hash on throw; WeakMap-cached - boot asks more than once. */
const E_SIG_CACHE=(typeof WeakMap==="function")?new WeakMap():null;
function eCatalogSignature(c){
  if(!c) return "";
  if(E_SIG_CACHE && typeof c==="object"){
    const hit=E_SIG_CACHE.get(c);
    if(hit!=null) return hit;
  }
  let s;
  try{ s=JSON.stringify(normaliseCatalog(c)); }
  catch(e){
    try{ s=JSON.stringify(c); }catch(e2){ s=""; }
  }
  let h=5381;
  for(let i=0;i<s.length;i++) h=(((h<<5)+h)^s.charCodeAt(i))>>>0;
  const out=s.length+"|"+h.toString(36);
  if(E_SIG_CACHE && typeof c==="object"){ try{ E_SIG_CACHE.set(c,out); }catch(e){} }
  return out;
}
/* A bare number comes back with a "v" ("v3"); anything else is already a label. Free-form on
   purpose - the author picks whatever answers "is this current?" for their desk - so this
   formats what it is given rather than imposing a scheme. editionNameOf is what a screen shows. */
function catalogVersionLabel(v){
  const s=String(v==null?"":v).trim();
  if(!s) return "";
  return /^[0-9][0-9.]*$/.test(s) ? "v"+s : s;
}
/* WHAT A CATALOG IS CALLED IN A LIST: its rev and its dated edition, which is what the offer dialog, the Library and the
   empty screen's offer all name. The file's write time stands in only where the catalog has neither - it answers a
   different question, since copying a file rewrites it, and two dates for one catalog on one screen is item 406. The
   write time is still measured: the Newer tag is that and nothing else. */
function catalogStamp(edition,mtime,rev){
  const n=editionNameOf({version:edition, rev:rev});
  return (n.r!=null || n.e) ? editionLabel(n) : dateWords(mtime,{time:true});
}
/* A CATALOG'S EDITION AS THE DESK NAMES IT: {r} its rev and {e} its dated edition, the rev first and the date beside it
   and less so. A label that is only a number is no date: with no rev it is that number as the rev, so
   a number is never called an edition and a name is never blank where the catalog has either. */
function editionNameOf(c){
  const l=catalogVersionLabel(c && c.version), n=/^v?([0-9][0-9.]*)$/.exec(l), e=(l && !n) ? l : "";
  if(c && c.rev!=null && c.rev!=="" && Number.isFinite(+c.rev)) return {r:+c.rev, e:e};
  if(n) return {r:/^[0-9]+$/.test(n[1]) ? +n[1] : n[1], e:""};
  return {r:null, e:e};
}
/* The rev as a sentence or a list says it: the number, and the dated edition after it in parentheses. */
function editionRevText(name){ return String(name.r)+(name.e ? " ("+editionDay(name.e)+")" : ""); }
/* That name in a list or beside a catalog's name: "rev {R}" with the date after it, or the dated edition alone. */
function editionLabel(name){
  return name && name.r!=null ? t("rev {R}").split("{R}").join(editionRevText(name)) : editionDay(name && name.e);
}
/* A sentence naming an edition, both forms already translated: the rev's, {R} carrying the date after it, or, for a
   catalog with no rev, the dated edition's, {E}. */
function editionSaid(name,revWords,datedWords){
  const n=name||{};
  return n.r!=null ? revWords.split("{R}").join(editionRevText(n)) : datedWords.split("{E}").join(editionDay(n.e));
}
function eCatalogAccepted(c){
  try{ return lsGet(E_CATALOG_KEY)===eCatalogSignature(c); }catch(e){ return false; }
}
function eApplyCatalog(c){
  if(!c) return false;
  if(c.categories && typeof c.categories==="object"){
    /* BASE_CATS as well as CATS, and it is NOT optional: applyCatsToGlobal() deletes any
       category missing from BASE_CATS on every rebuildCards(), so setting only CATS looked
       correct for one frame and was wiped back to the starters, taking every catalog
       category with it. If another BASE_* snapshot is ever added above here, update it too. */
    Object.keys(CATS).forEach(k=>{ delete CATS[k]; });
    Object.keys(BASE_CATS).forEach(k=>{ delete BASE_CATS[k]; });
    Object.keys(c.categories).forEach(k=>{ CATS[k]=c.categories[k]; BASE_CATS[k]=c.categories[k]; });
    setStarterDesk(false);
  }
  /* Kept apart from BASE_CATS: that is the canonical name, the one an export writes. This
     is a translation OF it and must stay separable, or the export would bake the screen's
     language into the field every engine reads. Only keys the catalog declares. */
  const byLang={};
  const cLangs=catalogLangs(c);
  cLangs.slice(1).forEach(code=>{
    const src=c[v2CatKey(code,cLangs[0])];
    if(!src || typeof src!=="object") return;
    const m={};
    Object.keys(src).forEach(k=>{ const v=src[k]; if(typeof v==="string" && v.trim()) m[k]=v; });
    byLang[code]=m;
  });
  setCatalogCatLabels(byLang);
  /* Two parallel maps keyed by category id - the shape `roles` uses, so the format does
     not change and an older engine ignores the keys. The catalog names an ICON, it never
     carries one: drawings live in the engine, and a key this engine cannot draw is dropped
     here rather than stored, so a newer catalog degrades to the name-guess, not a blank. */
  const catIcons={}, catColors={};
  if(c.icons && typeof c.icons==="object"){
    Object.keys(c.icons).forEach(k=>{
      const v=String(c.icons[k]||"");
      if(CAT_ICONS[v]) catIcons[k]=v;
    });
  }
  if(c.colors && typeof c.colors==="object"){
    Object.keys(c.colors).forEach(k=>{
      const n=parseInt(c.colors[k],10);
      /* Same gate as catSlot: a catalog may CHOOSE from the engine's palette, it may not name a
         colour the engine no longer offers. Dropped here rather than at use, so a stale slot never
         reaches the renderer at all. */
      if(hueIsOffered(n)) catColors[k]=n;
    });
  }
  setCatalogCatLooks(catIcons, catColors);
  /* BEFORE THE INTENT ARRAYS, because intentStoreKeys() is derived from the languages and the
     loop below fills the keys it names. The file decides which languages the runtime speaks and
     in which order; the first of them is primary wherever one is asked for. */
  setContentLangs((Array.isArray(c.langs)?c.langs:[]).map(x=>x&&x.code));
  /* After the languages, because the code is checked against that list. Absent means the
     primary, which is the default. */
  setCommentLang(c.commentLang);
  /* The greeting phrases and the noise words go to the modules that own those tables, and a
     catalog that brings neither leaves both standing. Absent is passed on as absent, so
     loading a plain catalog over a rich one takes the rich one's tables away with it. */
  setCatalogGreet((c.greet&&typeof c.greet==="object")?c.greet:null);
  setCatalogStop((c.stop&&typeof c.stop==="object")?c.stop:null);
  setCatalogVariables((c.variables&&typeof c.variables==="object")?c.variables:null);
  // After the categories, never before: roles are resolved against what actually exists.
  const i=c.intents||{};
  /* Every field of every language, named by the table rather than one line each. The pad
     keeps them index-aligned whatever the catalog supplied - a block may carry fewer.
     EVERY key of the store is emptied, not only the ones the languages name: a catalog that
     drops a language would otherwise leave the old one's clauses standing behind it. */
  Object.keys(SW_STORE).forEach(k=>{ SW_STORE[k].length=0; });
  intentStoreKeys().forEach(k=>{ const a=SW_STORE[k]; a.length=0; (i[k]||[]).forEach(v=>a.push(v)); });
  const n=intentCount();
  intentStoreKeys().forEach(k=>{ const a=SW_STORE[k]; while(a.length<n) a.push(""); });
  /* The ids the file carries for those intents, padded the same way: a slot with no id keeps
     the positional key, which is the whole of what the migration in loadPack decides about. */
  const ids=(Array.isArray(c.intentIds)?c.intentIds:[]).slice(0,n);
  while(ids.length<n) ids.push("");
  setIntentIds(ids);
  setTagDates(c.tagsChangedAt);
  // After the categories, never before: roles are resolved against what actually exists.
  eApplyRoles(c.roles);
  M.length=0; (c.cards||[]).forEach(m=>M.push(m));

  if(typeof c.facts==="string" && c.facts) setCatalogFacts(c.facts);
  if(Array.isArray(c.who)) setCatalogWho(normWhoList(c.who));
  /* Captured from whichever catalog actually APPLIED - stored or handed. Reading
     storedCatalog() is not equivalent: a handed catalog that could not be written is applied unstored. */
  E_CATALOG_VERSION=(c.version!=null)?String(c.version):null;
  E_CATALOG_REV=(c.rev!=null && Number.isFinite(+c.rev))?+c.rev:null;
  return true;
}
let E_CATALOG_VERSION=null, E_CATALOG_REV=null;
/* THE EMPTY DESK, which every restart applies before its catalog: a catalog that leaves a field
   out then leaves the default, never the field of the catalog before it. */
function eResetCatalog(){
  dropCatalogTables();
  E_CATALOG_VERSION=null;
  E_CATALOG_REV=null;
}

export {
  eCatalog,
  eCatalogHanded,
  eCatalogRefusedNames,
  eRefuseCatalogFile,
  storedCatalog,
  storeCatalog,
  catalogStoreRefusal,
  parseCatalogFile,
  eNeedsNewerLine,
  eUnreadableLine,
  sharedReplyRefusal,
  fileReadCode,
  fileReadLine,
  catalogDocOf,
  normaliseCatalog,
  eCatalogSignature,
  catalogVersionLabel,
  catalogStamp,
  editionNameOf,
  editionLabel,
  editionSaid,
  eCatalogAccepted,
  eApplyCatalog,
  eResetCatalog,
  E_CATALOG_KEY,
  E_CATALOG_STORE,
  E_CATALOG_VERSION,
  E_CATALOG_REV
};
