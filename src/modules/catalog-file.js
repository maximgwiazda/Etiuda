import { splitPartsRaw } from "./card-model.js";
import { cardFieldKey, cardStorageKeys } from "./card-fields.js";
import { cardOrderIsBase, cardOrderIdx } from "./card-order.js";
import { ALWAYS_CATS } from "./cat-roles.js";
import { storedCatalog, storeCatalog, catalogStoreRefusal, parseCatalogFile, eUnreadableLine, fileReadCode, fileReadLine, catalogDocOf, eCatalogSignature, eCatalog, E_CATALOG_KEY } from "./catalog.js";
import { catalogLoaded } from "./catalog-boot.js";
import { agentName } from "./agent.js";
import { catalogToV2, v2SignedBytes, v2CatKey } from "./catalog-v2.js";
import { STARTER_CATS, CATS, intentArr, intentFieldKey, intentCount, catalogLangs, CONTENT_LANGS, tagChangedAt } from "./content-model.js";
import { eHost, eCatalogTaken, eCatalogDeclined, eHasCatalogPicker, ePickCatalogFile, eHasCatalogSaver, eSaveCatalogFile, eHasOwnSaver, eSaveOwnFiles, eLoadedCatalogFile, eHasBranch, eBranchIdentity, eWriteBranch, eUnlisted } from "./host.js";
import { CAT_LABELS_PL, CAT_LABELS_BY_LANG } from "./icons.js";
import { fill } from "./intent-text.js";
import { cardToExportPlain } from "./macros-json.js";
import { FACTS, normWhoList } from "./stock.js";
import { E_NS, E_KEPT_KEY, eDeskFileShown, lsGet, lsSet, nsGet, nsSet, nsDel, layerNsOf, eLayer, eLayers, lyGet, lySet, eDeskHome, eHomeless, eDeskHolds } from "./storage.js";
import { esc } from "./esc.js";
import { newCatalogId } from "./ids.js";
import { t, catalogCountsLine, toast, toastRefusal, sayAfterLoad } from "./ui-lang.js";
import { placeBubble } from "./bubble.js";
import { BASE_CATS, BASE_M, pack, whoOptions, flushStats, retiredCards } from "./pack.js";
import { catIconKey, catSlot } from "./cat-identity.js";
import { catPackKey, catCatalogLabel } from "./cat-set.js";
import { normalizeCardIntents } from "./card-intent.js";
import { intentIdAt, intentIdxFromId, intentOrder } from "./intent-id.js";
import { rebuildCards } from "./rebuild.js";
import { cards } from "./app-state.js";
import { hooks } from "./hooks.js";
import { flagFileList, flagHolds } from "./card-flag.js";
import { carryCatalogState } from "./catalog-scope.js";
import { edCatalogTaken, modalFront } from "./dialog.js";
import { recordCatalogTrust, heldCatalogPrint } from "./catalog-trust.js";
import { teamLeads, teamNameOf } from "./team-join.js";
import { doorHolds, whenDoorLowers } from "./signin.js";

/* ---- one catalog format, one export, one import -----------------------------------------
   A catalog carries everything Etiuda has no content of its own for: cards, intents,
   categories and quick facts. Export writes it; Import reads it; the hand-over from the host
   reads the same file. The payload is plain JSON, and **import parses it, never executes it**:
   no path runs catalog code. */
/** The intents block of an export. Separate so an optional non-primary topic can be omitted
 *  rather than written as undefined. The key ORDER is the one the whitelist reads back and a
 *  catalog's signature is a hash of: every declared clause, the primary's action and topic,
 *  then whatever the rest of them carry. */
function intentsExport(keep){
  const out={}, col=(f,l)=>intentArr(f,l)||[];
  CONTENT_LANGS.forEach(l=>{ const a=col("clause",l); out[intentFieldKey("clause",l)]=keep.map(i=>a[i]); });
  ["cmt","topic"].forEach(f=>{
    const a=col(f,CONTENT_LANGS[0]);
    out[intentFieldKey(f,CONTENT_LANGS[0])]=keep.map(i=>a[i]);
  });
  ["topic","cmt"].forEach(f=>CONTENT_LANGS.slice(1).forEach(l=>{
    const a=col(f,l);
    if(keep.some(i=>a[i])) out[intentFieldKey(f,l)]=keep.map(i=>a[i]||"");
  }));
  return out;
}
/* ONE REPLY'S LANGUAGES MAY HOLD DIFFERENT NUMBERS OF STEPS on this desk, and a file must not: each language a file holds has as many
   blocks as the next, or no desk opens it. The shorter one is written out with empty blocks, bare markers a reader drops again. */
function evenSteps(o,codes){
  if(!o.alt) return o;
  const keys=codes.map(l=>cardFieldKey("body",l)).filter(k=>k && String(o[k]||"").trim());
  const n=k=>splitPartsRaw(o[k]).length, most=Math.max(0,...keys.map(n));
  keys.forEach(k=>{ const short=most-n(k); if(short) o[k]=o[k].trim()+("\n\n"+(o.seq?"[step]":"[alt]")).repeat(short); }); /* plant:export-even-steps */
  return o;
}
/* `asIs` reads the cards as they stand, for a caller that must not redraw the list. */
function currentCatalog(opts){
  if(!(opts&&opts.asIs)) rebuildCards();
  const cats={}, catsPl={}, catsOther={}, primary=CONTENT_LANGS[0]||"en";
  /* Every declared language past the primary and past Polish, with the personal layer overlaid
     the same way as the primary and Polish below, so an export round-trips what the category
     editor saved. */
  CONTENT_LANGS.slice(1).forEach(code=>{
    if(code==="pl") return;
    const m=Object.assign({},CAT_LABELS_BY_LANG[code]||{}), ov=pack[catPackKey(code,primary)]||{};
    Object.keys(CATS).forEach(k=>{ if(ov[k]) m[k]=ov[k]; });
    if(Object.keys(m).length) catsOther[v2CatKey(code,primary)]=m;
  });
  Object.keys(CATS).forEach(k=>{
    /* THE CANONICAL NAME, never what the screen currently shows: CATS holds whatever the
       interface language resolved to, and exporting that would write Polish into the field every
       engine reads. Both names come out the same way they go in - the user's own, else the
       catalog's - so an export round-trips whatever the category editor was showing. */
    cats[k]=(pack.catLabels && pack.catLabels[k]) || BASE_CATS[k]
            || (pack.customCats && pack.customCats[k]) || CATS[k];
    const plName=(pack.catLabelsPl && pack.catLabelsPl[k]) || CAT_LABELS_PL[k];
    if(plName) catsPl[k]=plName;
  });
  /* Card -> intent links are ids at runtime ("i:4", "ui:…"). Emit positional indices instead:
     in the exported catalog every intent becomes a base intent numbered by its position, so a
     custom intent that was "ui:34" is simply index 34 to whoever loads the file. */
  /* Removed intents must not travel - and dropping them renumbers everything after, so build
     the surviving list first and remap every card link through it. Exporting the raw SW_*
     arrays would have shipped deleted intents and left the surviving links pointing at the
     wrong ones. Removed cards need no filter: they never enter `cards` at all. */
  const keep=[];
  const goneIntents=new Set(pack.intentRemoved||[]);
  for(let i=0;i<intentCount();i++){ if(!goneIntents.has(intentIdAt(i))) keep.push(i); }
  const remap={};
  keep.forEach((oldIdx,newIdx)=>{ remap[oldIdx]=newIdx; });
  /* Cards are emitted in pack.cardOrder - the user's own arrangement IS the catalog's
     order. NOT the rendered order: the on-screen list layers favourites, intent bands and
     search rank on top, and baking those in would mean starring a card moved its house. */
  // A retired card holds its place in the order like any other; 1e9 is the answer for an id with none.
  const asleep=retiredCards(), placed=m=>cardOrderIdx(m.id)<1e9;
  const shown=(cards||[]).concat(asleep.filter(placed)).sort((a,b)=>cardOrderIdx(a&&a.id)-cardOrderIdx(b&&b.id));
  /* One with no place travels where the edition had it: after the card that stood before it. */
  const loose=new Map(asleep.filter(m=>!placed(m)).map(m=>[m.id,m]));
  let anchor=null;
  if(loose.size) BASE_M.forEach(b=>{
    if(loose.has(b.id)) shown.splice(anchor==null?0:shown.findIndex(m=>m.id===anchor)+1,0,loose.get(b.id));
    if(loose.has(b.id) || shown.some(m=>m.id===b.id)) anchor=b.id;
  });
  const list=shown
    .map(m=>{
    const o=cardToExportPlain(m);
    if(m._filed) o.c=m._filed;
    const idx=normalizeCardIntents(m)
      .map(id=>intentIdxFromId(id))
      .filter(i=>i>=0 && remap[i]!=null)
      .map(i=>remap[i]);
    if(idx.length) o.intents=idx; else delete o.intents;
    return evenSteps(o,CONTENT_LANGS);
  });
  const out={
    format:1,
    kind:"playbook-catalog",
    exported:new Date().toISOString(),
    categories:cats,
    /* Absent, not empty, when the catalog has no Polish names - for the same reason topicPl is
       below: a catalog that never used them should not grow an empty map for having been
       exported by a newer engine. Deleted after the literal, since a key assigned undefined
       still exists. */
    categoriesPl:catsPl,
    /* Always written out, even when they match the engine defaults: an export is a
       complete, self-describing catalog - implicit roles make a file that only behaves
       because its keys happen to collide with the defaults, the exact trap this
       mechanism closes. Filtered to surviving categories, so a deleted one cannot be
       exported as a role. */
    /* The look of every surviving category, resolved through the same chain the screen
       uses - your pick, else the catalog's, else the name guess - and written out for
       all of them, for the same reason as the roles: complete and self-describing, never
       right-by-lucky-guess. Icon KEYS, never drawings: the pictures stay in the engine. */
    icons:(()=>{ const o={}; Object.keys(cats).forEach(k=>{ const v=catIconKey(k); if(v) o[k]=v; }); return o; })(),
    colors:(()=>{ const o={}; Object.keys(cats).forEach(k=>{ const v=catSlot(k); if(v>=0) o[k]=v; }); return o; })(),
    roles:{ always:ALWAYS_CATS.filter(k=>cats[k]),
            /* `opener` is not written: the role no longer exists, and a reader finds none declared. */ },
    /* No `cat`: nothing reads it to decide anything - it was written only so a catalog
       round-tripped, and an export from here does not carry it. */
    /* topicPl is ABSENT, not empty, when no intent has one - `{topicPl:undefined}` still
       creates the key, and a catalog that never used Polish topics should not grow an array of
       empty strings just for having been exported by a newer engine. */
    intents:intentsExport(keep),
    cards:list,
    // The effective list, so an export round-trips the user's edits like every other field
    who:whoOptions().slice(),
    /* An empty string is an answer - the panel was cleared on purpose - and only an unset
       one means "never written". Both read as unset here, so a deliberate blank arrived at
       the next desk as the built-in paragraph. */
    facts:(pack.facts!=null)?pack.facts:FACTS
  };
  /* EXPORT MAKES A NEW CATALOG, whatever is loaded: a new id, and the first of its own editions,
     dated today. Keeping the loaded catalog's id would make two catalogs claim one identity. */
  out.id=newCatalogId();
  out.rev=1;
  out.version=todayEdition();
  const origin=storedCatalog();
  /* The languages and the two tables that follow them, from the origin for the same reason as
     the id: the live arrays hold content, not the declaration. Taken from the file rather than
     from the modules honouring it, because those hold the tables in the shape they use them in
     and this has to give back what arrived. */
  if(origin&&Array.isArray(origin.langs)&&origin.langs.length) out.langs=origin.langs;
  /* The comment language too: without it the next reader takes the first language, and an {ACTION} falling back writes otherwise. */
  if(origin&&origin.commentLang) out.commentLang=String(origin.commentLang); /* plant:export-comment-lang */
  if(origin&&origin.greet&&typeof origin.greet==="object") out.greet=origin.greet;
  if(origin&&origin.stop&&typeof origin.stop==="object") out.stop=origin.stop;
  if(origin&&origin.variables&&typeof origin.variables==="object") out.variables=origin.variables;
  /* From the origin like greet. grew and desk are left behind on purpose: they describe the file
     the origin was, and an export is a new catalog. */
  if(origin&&origin.notes&&typeof origin.notes==="object") out.notes=origin.notes;
  if(origin&&origin.ext&&typeof origin.ext==="object") out.ext=origin.ext;
  /* The published mark travels with an export. The sample flag does not, so an edit still
     clears that one. A licensed file has none, and none is written. */
  const publishedMark=deskMarkOf(origin);
  if(publishedMark) out.evaluation=publishedMark;
  /* The file's request ids, re-indexed onto what survived the removals. The array is aligned
     with the ORIGINAL order, so an intent added at this desk is past its end and has none. */
  const wasIds=(origin&&Array.isArray(origin.intentIds))?origin.intentIds:[];
  const keptIds=keep.map(oldIdx=>(oldIdx<wasIds.length)?String(wasIds[oldIdx]||""):"");
  if(keptIds.some(x=>x)) out.intentIds=keptIds;
  // The catalog's dates for the shelves and requests that survived, under the ids they arrived with.
  const dates={};
  Object.keys(cats).concat(keptIds).forEach(k=>{ const d=k ? tagChangedAt(k) : ""; if(d) dates[k]=d; });
  if(Object.keys(dates).length) out.tagsChangedAt=dates;
  if(!Object.keys(out.categoriesPl).length) delete out.categoriesPl;
  Object.keys(catsOther).forEach(key=>{ out[key]=catsOther[key]; });
  return out;
}
/* Macros (copyable segments) in a raw catalog object, for previews of a file that is not loaded
   yet - the live app uses recountMacros() instead. Counts the catalog's OWN primary, which is
   the language every card is required to carry; asking for English answered 0 on a catalog
   that does not declare it. */
function catalogMacroCount(c){
  const key=cardFieldKey("body",catalogLangs(c)[0]);
  return ((c&&c.cards)||[]).reduce((t,m)=>{
    if(!m||!m[key]) return t;
    return t + (m.alt ? splitPartsRaw(m[key]).length : 1);
  },0);
}
/* HOW MANY REQUESTS A RAW CATALOG DECLARES, by its own primary's clause column. Every preview
   line that wants the number goes through this: reading `intents.en` answered zero on a
   catalog that does not declare English, and did it silently. */
function catalogIntentCount(c){
  const key=intentFieldKey("clause",catalogLangs(c)[0]);
  return (((c&&c.intents)||{})[key]||[]).length;
}
/* THE SUGGESTED FILENAME IS THE LOADED CATALOG'S OWN FILE'S, so saving as offered keeps its name. Only
   what Windows refuses in a filename is replaced, since the file may have been named on another system. */
function catalogFileStem(name){
  const refused='<>:"/\\|?*';
  const s=Array.from(String(name||""))
    .map(ch=>(ch.charCodeAt(0)<32 || refused.indexOf(ch)>-1) ? "-" : ch).join("")
    .trim().replace(/[. ]+$/,"").slice(0,80).trim();
  return s || "Etiuda catalog";
}
/* The catalog's name from the file it was saved as: the name without its catalog extension. */
function catalogNameOfFile(file){
  return String(file||"").replace(/\.(ec|json)$/i,"").trim();
}
/* A CATALOG IS NAMED IN THE INTERFACE BY ITS FILE'S NAME, extension and all, as the top bar and the Library say it; the stem alone is for
   what is written to disk. */
function catalogShownName(file){
  return String(file||"").trim();
}
/* THE LOADED CATALOG'S NAME IS ITS FILE'S, extension and all: the file a route recorded wherever it lay,
   else the folder's file this load read. "" where nothing is loaded or no route named a file. */
function catalogFileName(){
  if(!catalogLoaded() && !storedCatalog()) return "";
  return String(nsGet("CatalogFrom")||eLoadedCatalogFile()||"");
}
/** Write the file. Where it lands is the person's call in the host's save dialog, and where there is no host nothing
 *  is written. `build` makes the text, and runs only once the choice is made; `from` is the catalog it was made from,
 *  which the host seals it for where that came sealed. Resolves to {name, sealed, back}, `back` its text read again from the
 *  disk, or null where nothing was saved. */
function saveCatalogFile(name, build, from){
  if(!eHasCatalogSaver()) return Promise.resolve(null);
  return eSaveCatalogFile(t("Export"),name,t("Catalog files"),build,from).then(r=>{
    if(r && !r.ok) toastRefusal((r.sealed ? t("{FILE} was not saved: the team's catalog leaves this desk only sealed, and this desk cannot seal for the team now.")
      : t("{FILE} could not be saved.")).split("{FILE}").join(r.name));
    return (r && r.ok) ? {name:r.name, sealed:r.sealed, back:r.back} : null;
  });
}
/* WHETHER A SAVED FILE, READ AGAIN FROM THE DISK BY THE READER AN IMPORT USES, HOLDS WHAT `c` EXPORTED: every reply's words in every
   language, the scenarios and the quick facts. Spacing and the bare dividers a reader drops are no words. */
function exportHolds(c,text){
  let back=null;
  try{ back=parseCatalogFile(String(text||"")); }catch(e){ return false; }
  const words=v=>String(v==null?"":v).replace(/^[ \t]*\[(?:step|alt)\][ \t]*$/gm,"").replace(/\s+/g," ").trim();
  const same=(was,now)=>!words(was) || words(was)===words(now);
  const by=new Map(back.cards.map(m=>[String(m.id),m])), keys=cardStorageKeys().concat("k");
  return c.cards.every(m=>{ const b=by.get(String(m.id)); return !!b && keys.every(k=>same(m[k],b[k])); })
    && Object.keys(c.intents||{}).every(k=>(c.intents[k]||[]).every((v,i)=>same(v,((back.intents||{})[k]||[])[i])))
    && same(c.facts,back.facts);
}
function exportFellShort(file){
  toastRefusal(t("{FILE} was saved, but not every reply is in it. The replies are still on this desk, so export them again.").split("{FILE}").join(file));
}
/* NOTHING STANDS BETWEEN THE BUTTON AND THE SAVE DIALOG. What is written is the .ec document itself,
   the shape every reader parses as it stands. Resolves to the saved file's name, or null where
   nothing was saved or the file is not seen to hold every reply. */
function exportCatalog(){
  if(!(cards||[]).length){ toast("Export is ready once the catalog holds a reply."); return Promise.resolve(null); }
  let c=null, macros=0;
  const build=()=>{
    c=currentCatalog();
    macros=catalogMacroCount({langs:c.langs, cards:cards});   // before the empty blocks a shorter language is filled with
    return JSON.stringify(catalogToV2(c),null,1)+"\n";
  };
  const origin=storedCatalog(), from=(origin&&!origin.loose&&origin.id)?{id:origin.id,sha:origin.pin}:null;
  return saveCatalogFile(catalogFileStem(catalogNameOfFile(catalogFileName()))+".ec", build, from).then(saved=>{
    if(!saved || !c) return null;                    // cancelled in the Save dialog
    if(!exportHolds(c,saved.back)){ exportFellShort(saved.name); return null; } /* plant:export-read-back */
    toast((saved.sealed ? catalogCountsLine("Exported {FILE}, sealed for its team, with {MACROS} in {CARDS}",
      c.cards.length, macros, 0, 0) : catalogCountsLine("Exported {FILE} with {MACROS} in {CARDS}",
      c.cards.length, macros, 0, 0)).replace("{FILE}",saved.name));
    return saved.name;
  });
}
/* A SAVED COPY EXPORTED AS IT WAS KEPT, and never loaded: `text` is the catalog the host opened from the copy, which the host
   seals again for its team where it came from a team's envelope, as an export of the catalog in use is. */
function exportCatalogCopy(c, text, file){
  const p=c ? pinned(c) : null, from=(c && c.id && p && p.pin) ? {id:String(c.id), sha:String(p.pin)} : null;
  return saveCatalogFile(catalogFileStem(catalogNameOfFile(file))+".ec", ()=>String(text||""), from).then(saved=>{
    if(!saved) return null;
    if(c && !exportHolds(c,saved.back)){ exportFellShort(saved.name); return null; }
    const n=((c && c.cards) || []).length, m=c ? catalogMacroCount(c) : 0;
    toast((saved.sealed ? catalogCountsLine("Exported {FILE}, sealed for its team, with {MACROS} in {CARDS}", n, m, 0, 0)
      : catalogCountsLine("Exported {FILE} with {MACROS} in {CARDS}", n, m, 0, 0)).replace("{FILE}",saved.name));
    return saved.name;
  });
}
/* ---- the desk's own file in the catalog folder -----------------------------------------------
   The personal layer stays the source of truth and this is its projection: what an export would
   hold, grown from the edition in use, signed by the desk's own key, which only the host holds.
   Favourites, hides and counts are not in an export, so they are not in this file either. */
const SHA_K=[
  0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
  0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
  0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
  0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
  0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
  0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
  0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
  0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
/* SHA-256 of bytes, as hex, synchronously: the page has no other way to hash inside a save. */
function sha256Hex(bytes){
  const H=[0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
  const n=bytes.length, total=((n+9+63)>>6)<<6, buf=new Uint8Array(total);
  buf.set(bytes); buf[n]=0x80;
  const dv=new DataView(buf.buffer), w=new Uint32Array(64);
  dv.setUint32(total-8,Math.floor(n/0x20000000)); dv.setUint32(total-4,(n<<3)>>>0);
  for(let o=0;o<total;o+=64){
    for(let i=0;i<16;i++) w[i]=dv.getUint32(o+i*4);
    for(let i=16;i<64;i++){
      const x=w[i-15], y=w[i-2];
      w[i]=w[i-16]+(((x>>>7)|(x<<25))^((x>>>18)|(x<<14))^(x>>>3))+w[i-7]+(((y>>>17)|(y<<15))^((y>>>19)|(y<<13))^(y>>>10));
    }
    let a=H[0],b=H[1],c=H[2],d=H[3],e=H[4],f=H[5],g=H[6],h=H[7];
    for(let i=0;i<64;i++){
      const t1=h+(((e>>>6)|(e<<26))^((e>>>11)|(e<<21))^((e>>>25)|(e<<7)))+((e&f)^(~e&g))+SHA_K[i]+w[i];
      const t2=(((a>>>2)|(a<<30))^((a>>>13)|(a<<19))^((a>>>22)|(a<<10)))+((a&b)^(a&c)^(b&c));
      h=g; g=f; f=e; e=(d+t1)|0; d=c; c=b; b=a; a=(t1+t2)|0;
    }
    [a,b,c,d,e,f,g,h].forEach((v,i)=>{ H[i]=(H[i]+v)|0; });
  }
  return H.map(v=>(v>>>0).toString(16).padStart(8,"0")).join("");
}
/* THE EDITION IN USE, PINNED. A signature covers the document and the stored copy keeps only what
   the runtime reads, so the pin is made where the document is still in hand: every route to a
   catalog ends in activateCatalog. A catalog stored without one has no desk file until it is loaded again. */
function pinned(c){
  const doc=catalogDocOf(c);
  if(!doc) return c;
  try{ return Object.assign({},c,{pin:"sha256:"+sha256Hex(v2SignedBytes(doc))}); }
  catch(e){ return c; }
}
/* The catalog just taken, named to the shell with the document that backs the pin. A catalog
   with no document still sends the pin alone, which only a hand this shell already made can use. */
function tellTaken(c){
  const doc=catalogDocOf(c);
  let pin="";
  try{ pin=String((pinned(c)||{}).pin||(c&&c.pin)||""); }catch(e){ pin=String(c&&c.pin||""); }
  if(!pin) return false;
  if(!doc){ eCatalogTaken(pin); return false; }
  let text="";
  try{ text=JSON.stringify(doc); }catch(e){ eCatalogTaken(pin); return false; }
  eCatalogTaken(pin, text);
  return true;
}
/* The catalog an offer was declined for, named to the shell by its pin. */
function tellDeclined(c){
  let pin="";
  try{ pin=String((pinned(c)||{}).pin||""); }catch(e){ pin=""; }
  if(pin) eCatalogDeclined(pin);
}
/* At boot the catalog in use is already stored, and the offer stays quiet when the folder still
   holds that same catalog. The pin and the document go to the shell, so a restart can name it. */
function nameHeldCatalog(){
  const held=storedCatalog(), found=eCatalog();
  if(!held || !held.pin || !found) return false;
  if(eCatalogSignature(held)!==eCatalogSignature(found)) return false;
  const doc=catalogDocOf(found);
  if(!doc) return false;
  let text="";
  try{ text=JSON.stringify(doc); }catch(e){ return false; }
  eCatalogTaken(held.pin, text);
  return true;
}
/* A CATALOG STORED BEFORE THE PIN EXISTED is pinned from `found`, the file the boot read, where that file is the stored
   catalog unchanged: the same id and the same signature, which is the whole of what the desk calls unchanged. */
function pinStoredFrom(found){
  const held=storedCatalog();
  if(!held || held.pin || !found || !isCatalogUpdate(found,held) || eCatalogSignature(found)!==eCatalogSignature(held)) return false;
  const p=pinned(found).pin;
  return !!p && storeCatalog(Object.assign({},held,{pin:p}));
}
/* THE FILE THE CATALOG IN USE IS KEPT IN HAS A NEW NAME, found by the identity rule: the remembered names are
   written as activateCatalog writes them, and the top bar's `from` follows only where it was the old name. */
function followRenamedFile(old,name,at){
  if(!name || name===old) return false;
  const from=nsGet("CatalogFrom");
  nsSet("CatalogFile",String(name));
  nsSet("CatalogFileAt",String(+at||0));
  if(from===old) nsSet("CatalogFrom",String(name));
  return true;
}
/* The id this desk's own file of `origin` has, from the public half of its identity. */
function branchFileId(who,origin){ return who.id+"-"+branchHex(origin); }
/* Eight hex of the grown-from catalog's id: the end of the desk file's own id and of its file name. */
function branchHex(origin){ return sha256Hex(new TextEncoder().encode(String(origin.id))).slice(0,8); }
/* The desk file's catalog: an export's content with the id this desk and this edition always give
   it, the edition's own pin in `grew` and the desk's public halves in `desk`. The edition number is
   the host's to raise, so it is 1 here. */
function branchCatalog(who,origin){
  const c=currentCatalog({asIs:true}), name=String(agentName()||"").trim();
  c.id=who.id+"-"+branchHex(origin);
  c.rev=1;
  c.version=todayEdition();
  if(!origin.loose) c.grew={id:String(origin.id), rev:+origin.rev||0, sha:String(origin.pin)};
  /* A copy of a copy carries the first catalog of its chain, so the desk judges it by that one with no hop between stored. */
  const og=!origin.loose&&origin.grew&&typeof origin.grew==="object"?origin.grew:null;
  if(og&&(og.root||og.id)) c.grew.root=String(og.root||og.id);
  c.desk={id:who.id, key:who.key, box:who.box};
  if(name) c.desk.name=name;
  const flags=flagFileList();
  if(flags.length) c.flags=flags;
  return c;
}
/* NO DATE LEAVES IN THE DESK'S OWN FILE: nothing in it tells the lead when the person
   edited a card or a tag. The lead's Studio dates what it accepts by its own record, so the dates stay on this desk. */
function undatedBranch(doc){
  (Array.isArray(doc&&doc.cards)?doc.cards:[]).forEach(c=>{ if(c&&typeof c==="object") delete c.changedAt; });
  (Array.isArray(doc&&doc.tags)?doc.tags:[]).forEach(t=>{ if(t&&typeof t==="object") delete t.changedAt; });
  return doc;
}
const BRANCH_WAIT_MS=1500;
let branchTimer=0, branchBusy=null, branchNext=null, branchLeft=false;
/* A CATALOG MADE FROM NOTHING: the empty desk's own catalog id, minted at its first write and kept with the loose layer,
   so a load that erases the layer leaves the file in the share and the desk stops writing it. It stands in for the
   grown-from id, and the file has no grew. Null where none is kept, or where one could not be kept. */
function looseOrigin(make){
  let id=String(lyGet("LooseId")||"");
  if(!id && make){ id=newCatalogId(); if(!lySet("LooseId",id,true)) return null; }
  return id ? {id:id, loose:true} : null;
}
/* One write at a time, the latest state when it runs; asked for while one runs, it answers for the fresh one after it. A layer holding nothing an export would carry
   (deskBranchHolds) takes the file away; a browser, a desk with no pin and a desk whose key cannot be kept write nothing. */
function writeDeskBranch(){
  if(!eHasBranch()) return Promise.resolve(false);
  if(branchBusy) return branchNext||(branchNext=branchBusy.then(()=>{ branchNext=null; return writeDeskBranch(); }));
  const loose=!catalogLoaded(), holds=deskBranchHolds(), layer=eLayer();
  let origin=loose ? looseOrigin(false) : storedCatalog();
  if(loose ? (!origin && !holds) : (!origin || !origin.id || !/^sha256:[0-9a-f]{64}$/.test(String(origin.pin||"")))) return Promise.resolve(false);
  const stemOf=o=>catalogFileStem(catalogNameOfFile(catalogFileName()))+"-"+branchHex(o);
  const own=()=>holds
    ? eBranchIdentity().then(who=>{
        /* A catalog taken while the identity was asked is not this write's: its content would land under the stem and
           grew read before. A catalog with no id keeps the empty desk's layer, so the loose case is asked apart. */
        if(!who || branchLeft || eLayer()!==layer || (loose && catalogLoaded())) return {ok:false};
        if(!origin) origin=looseOrigin(true);
        /* Beside the file, what of the person's it carries, by which the shell counts what still waits for the team leader. */
        const marks={key:layer+"Pack", pack:lsGet(layer+"Pack")||"", flags:flagFileList()};
        return origin ? eWriteBranch(stemOf(origin),JSON.stringify(undatedBranch(catalogToV2(branchCatalog(who,origin)))),marks) : {ok:false};
      })
    : eWriteBranch(origin ? stemOf(origin) : "","");
  branchBusy=own().then(r=>!!(r&&r.ok),()=>false).then(ok=>{ branchBusy=null; return ok; });
  return branchBusy;
}
/* Another account has the desk: a write waiting on its time or on the desk's identity is the last person's, and is not made. */
eDeskHolds(null, ()=>{ clearTimeout(branchTimer); branchLeft=true; });
function scheduleDeskBranch(){
  if(!eHasBranch()) return;
  clearTimeout(branchTimer);
  branchTimer=setTimeout(()=>{ branchTimer=0; writeDeskBranch(); },BRANCH_WAIT_MS);
}
/* The same catalog moving forward is not a different catalog arriving. The file's own id decides,
   and a side without one is never the same catalog as anything. */
function isCatalogUpdate(incoming,active){
  if(!incoming||!active) return false;
  const incomingId=String(incoming.id||"").trim();
  return !!incomingId && incomingId===String(active.id||"").trim();
}
/* AGE IS CLAIMED ONLY WHERE IT CAN BE READ. The edition is the catalog's own string, so only
   the form this app writes - a date and a run of letters - can be ordered. Anything else is not
   evidence of age, and the offer then says exactly what it said before. */
const EDITION_DATED=/^([0-9]{4}-[0-9]{2}-[0-9]{2})([a-z]*)$/;
function editionParts(v){
  const m=EDITION_DATED.exec(String(v==null?"":v).trim());
  return m?{date:m[1],n:m[2].length,s:m[2]}:null;
}
/* The letters run like spreadsheet columns, by LENGTH and then alphabetically: "z" is a day's
   twenty-sixth export and "aa" its twenty-seventh, an order plain "<" reverses. */
function catalogEditionOlder(incoming,active){
  const a=editionParts(incoming), b=editionParts(active);
  if(!a||!b) return false;
  if(a.date!==b.date) return a.date<b.date;
  if(a.n!==b.n) return a.n<b.n;
  return a.s<b.s;
}
/* A new catalog's first edition: today, in the one form that can be ordered. */
function todayEdition(){
  const d=new Date(), p=v=>String(v).padStart(2,"0");
  return d.getFullYear()+"-"+p(d.getMonth()+1)+"-"+p(d.getDate());
}
/* WHAT AN EXPORT CARRIES of a person's own, read to say whether a layer holds any. */
const LOOSE_FIELDS=["overrides","custom","removed","removedCats","intentRemoved","catLabels","catLabelsPl",
  "customCats","catRoles","catIcons","catColors","intentOverrides","intentCustom","facts","who","cardOrder"];
/* Whatever the layer in view still owes its keys, written before another layer takes its place. */
function flushLayer(){
  try{ hooks.flushPillState(); }catch(e){}
  flushStats();
}
/* A published catalog's mark, as the file names it. A sample is the other flag, and an edit
   clears only that one. Anything else is no mark. */
function deskMarkOf(c){
  const v=c&&c.evaluation;
  return (v==="evaluation"||v==="newer")?v:"";
}
/** Make a catalog the active one, and the desk starts again with it in place. The personal layer
 *  in view goes with the catalog it orbits; a new edition of the same catalog carries it forward. */
function activateCatalog(c,opts){
  const same=catalogLoaded() && layerNsOf(c)===eLayer();
  const loose=eLayer()===E_NS;
  const ownReplies=loose && (pack.custom||[]).length>0, ownScenarios=loose && (pack.intentCustom||[]).length>0;
  flushLayer();
  /* A CATALOG NO FOLDER FILE HOLDS stays loadable once another takes its place; one that cannot be kept stops the take, nothing changed. */
  if(!same && !keepOutgoing(!!(opts&&opts.keep))){ toastRefusal(catalogStoreRefusal(eDeskFileShown())); return false; } /* plant:kept-refuse */
  /* THE CATALOG LANDS BEFORE ANYTHING IS PRUNED FOR IT: a catalog that could not be written must
     leave the one loaded standing over its own stars, hides and order. */
  const kept=pinned(c);
  if(!storeCatalog(kept)) return false;
  /* The yes is remembered once the catalog is in. */
  if(opts && opts.sig) lsSet(E_CATALOG_KEY,opts.sig); /* plant:accepted-once-in */
  tellTaken(c);
  carryCatalogState(c,same);
  nsDel("CatalogNo");
  /* Set here, because EVERY route to a catalog passes
     through this function - an import, a Library row, accepting a handed file. Loading
     anything without the flag therefore clears the watermark by itself, with no path that can
     leave it stranded over real content. */
  try{
    if(c && c.sample) nsSet("Sample","1");
    else nsDel("Sample");
    /* Its own key. The sample flag clears on an edit, and one edit must not wipe this mark. */
    if(deskMarkOf(c)) nsSet("DeskMark",deskMarkOf(c));
    else nsDel("DeskMark");
  }catch(e){}
  /* WHICH FILE IN THE CATALOG FOLDER THIS CAME OUT OF, and when that file was last written.
     Nothing else on the desk records it, and the Library's list marks the row that is loaded.
     Every route passes through here, so a route that names no file BLANKS it rather than
     leaving the last one standing; blanked and not deleted, because an absent key is a desk
     older than this feature and host.js answers that case differently. */
  try{
    nsSet("CatalogFile",String((opts&&opts.file)||""));
    nsSet("CatalogFileAt",String(+(opts&&opts.fileAt)||0));
    /* The file's own name wherever it lay, which the top bar shows; `file` above is only ever one
     in the catalog folder. Blanked by a route that names none, for the same reason. */
    nsSet("CatalogFrom",String((opts&&(opts.from||opts.file))||""));
    recordCatalogTrust(c);
  }catch(e){}
  edCatalogTaken(same);
  hooks.restartDesk();
  if(ownReplies && ownScenarios) sayAfterLoad("The replies and scenarios made without a catalog are kept. They come back when the catalog is ejected.");
  else if(ownReplies) sayAfterLoad("The replies made without a catalog are kept. They come back when the catalog is ejected.");
  else if(ownScenarios) sayAfterLoad("The scenarios made without a catalog are kept. They come back when the catalog is ejected.");
  /* A marked file just opened shows the bubble. Boot reads the stored copy and never comes through here. */
  try{
    const sentence=deskMarkSentence(deskMarkOf(c));
    if(sentence) showDeskMark(sentence);
    else dropDeskMark();
  }catch(e){}
  return true;
}
/* ---- A CATALOG NO FOLDER FILE HOLDS keeps its body when another catalog takes its place, edited or not, so a row loads it again
   with the edits its layer kept: one record per catalog id, in the desk's own store, which no teammate, relay or sync reads. ---- */
const KEPT_KEY=E_KEPT_KEY;
/* The whole store as an object, or null where what is held cannot be read: a store that cannot be read is never written over. */
function keptStore(){
  try{
    const v=JSON.parse(lsGet(KEPT_KEY)||"{}");
    return (v && typeof v==="object" && !Array.isArray(v)) ? keptRead(v) : null;
  }catch(e){ return null; }
}
/* A team's catalog the shell kept before the desk left it comes as the file's own text (`text`), and is read here as any file is, once: the
   next write of the store carries it read. One that does not read stays as it came. */
const keptTexts=new Map();
function keptRead(all){
  Object.keys(all).forEach(k=>{
    const r=all[k];
    if(!r || typeof r!=="object" || typeof r.text!=="string") return;
    if(!keptTexts.has(r.text)){ let c=null; try{ c=parseCatalogFile(r.text); }catch(e){ c=null; } keptTexts.set(r.text, c ? pinned(c) : null); }
    const c=keptTexts.get(r.text);
    if(!c) return;
    all[k]=Object.assign({}, r, {catalog:c});
    delete all[k].text;
  });
  return all;
}
/* THE TEAM THE CATALOG IN USE CAME FROM, where this desk is on it no more: {team, name}, else null. By the mark of a catalog kept before
   its team was left, else by the lead that signed it, whose row says the desk was taken off. */
const onTeam=id=>teamLeads().some(l=>l.team===id && !l.removed && !l.off);
function heldOff(){
  const held=storedCatalog(), id=held ? String(held.id||"") : "", all=id ? keptStore() : null, r=all && all[id];
  if(!id) return null;
  const print=heldCatalogPrint(), own=print ? teamLeads().filter(x=>x.print===print) : [];
  /* Its leader still has a team here, so new revisions arrive: a mark left under the id by another leaving goes. */
  if(own.some(l=>!l.removed && !l.off)){ if(r && r.left){ delete r.left; keptWrite(all); } return null; }
  if(r && r.left && !onTeam(String(r.left.team))) return {team:String(r.left.team||""), name:String(r.left.name||"")};
  const l=own.find(x=>x.removed || x.off);
  return l ? {team:l.team, name:teamNameOf(l)} : null;
}
/* CHECKED, NOT ATTEMPTED: the value is read back, because a write that reports success and is not there is the failure that lies cheapest. */
function keptWrite(all){
  const s=JSON.stringify(all);
  return lsSet(KEPT_KEY,s,true) && lsGet(KEPT_KEY)===s;
}
/* True where the catalog in use came from a file the Library no longer lists, as on a team, whose folder is listed alone; never for an untouched sample. */
function fileUnlisted(){
  const held=storedCatalog();
  return !!(held && held.id && nsGet("CatalogFile") && eUnlisted(String(held.id))) && !(nsGet("Sample")==="1" && sampleUntouched());
}
/* The catalog in use, kept before another takes its place: true where nothing needs keeping or it is kept, false where it could not be.
   A file's name is a reason to keep nothing only while the Library lists the file, and not at an order's take-over (`always`) or once
   the desk was taken off a team. */
function keepOutgoing(always){
  const held=storedCatalog(), id=held ? String(held.id||"") : "", keep=always===true || teamLeads().some(l=>l.removed || l.off);
  if(!id || (nsGet("CatalogFile") && !keep && !fileUnlisted())) return true; /* plant:kept-decide */
  const off=heldOff(), all=keptStore();
  if(!all) return false;
  const left=off || (all[id] && all[id].left);
  all[id]=Object.assign({id:id, at:Date.now(), catalog:held, from:String(nsGet("CatalogFrom")||"")}, left ? {left:{team:left.team, name:left.name}} : {});
  return keptWrite(all);
}
/** The kept catalogs, oldest first. */
function listKept(){
  const all=keptStore()||{};
  return Object.keys(all).map(k=>all[k]).filter(r=>r && r.catalog && typeof r.catalog==="object" && Array.isArray(r.catalog.cards))
    .map(r=>Object.assign({id:String(r.id||""), at:+r.at||0, from:String(r.from||""), catalog:r.catalog}, r.left && !onTeam(String(r.left.team)) ? {left:true} : {})).filter(r=>r.id).sort((a,b)=>a.at-b.at);
}
function keptCatalog(id){
  const all=keptStore(), r=all && all[id];
  return r && r.catalog && typeof r.catalog==="object" ? r : null;
}
/** Takes a kept catalog off the list (Remove from list), its edits left where they are: the record, for an Undo, or null where it could not be taken. */
function dropKept(id){
  const all=keptStore(), r=all && all[id];
  if(!r) return null;
  delete all[id];
  return keptWrite(all) ? r : null;
}
function putKept(r){
  const all=keptStore();
  if(!all || !r || !r.id) return false;
  all[r.id]=r;
  return keptWrite(all);
}
/** True while the sample is still, word for word, the one that shipped: the desk holds none of its own
 *  changes (deskPackHolds), so edits, additions, deletions, renames in any language, icons, colours, role
 *  and quick-facts changes all clear the watermark. Favourites and hiding are not content and change none
 *  of it. */
function sampleUntouched(){
  return !deskPackHolds();
}
/** THE SAME QUESTION THE WATERMARK ASKS, ASKED OF ANY CATALOG: would an export differ from the
 *  file this catalog came out of? It reads the personal layer alone and never the sample, so one
 *  predicate serves the watermark, the Library's Export button and the desk's own file. */
function catalogEdited(){ return deskPackHolds(); }
/* Whether a reply has anywhere to be kept: a catalog in use or stored, or work of the desk's own. */
function catalogHeld(){ return catalogLoaded() || !!storedCatalog() || catalogEdited(); }
/* WHETHER THE LAYER HOLDS ANYTHING AN EXPORT WOULD CARRY: the fields are LOOSE_FIELDS, read directly,
   and presence counts for all but three. The category editor writes the icon and the colour on every
   save, so those and the Polish name count only where they differ from what the category would show with
   no pick at all. A declared language whose bag is not already one of those fields counts the same way.
   Order counts as the shipped order does: dragged back, it stops counting. */
function deskPackHolds(){
  const p=pack||{};
  const bare=(bag,k,read)=>{
    const m=p[bag];
    p[bag]=Object.keys(m).reduce((o,x)=>{ if(x!==k) o[x]=m[x]; return o; },{});
    try{ return read(k); } finally{ p[bag]=m; }
  };
  const differs=(bag,read)=>{
    const m=p[bag]||{};
    return Object.keys(CATS).some(k=>m[k]!=null && m[k]!=="" && m[k]!==bare(bag,k,read));
  };
  if(LOOSE_FIELDS.some(f=>{
    const v=p[f];
    if(f==="cardOrder") return !cardOrderIsBase();
    if(f==="facts" || f==="who") return v!=null;
    if(f==="catLabelsPl") return differs(f,k=>CAT_LABELS_PL[k]);
    if(f==="catIcons") return differs(f,catIconKey);
    if(f==="catColors") return differs(f,catSlot);
    return Array.isArray(v) ? v.length>0 : !!v && typeof v==="object" && Object.keys(v).length>0;
  })) return true;
  const primary=CONTENT_LANGS[0]||"en";
  return CONTENT_LANGS.slice(1).some(l=>{
    const bag=catPackKey(l,primary);
    if(LOOSE_FIELDS.indexOf(bag)>=0) return false;
    return differs(bag,k=>catCatalogLabel(l,k));
  });
}
/* The desk's own file is held while the layer holds changes or a flag. */
function deskBranchHolds(){
  if(deskPackHolds()) return true;
  return flagHolds(); /* plant:flag-holds */
}
/** Watermark visibility. The flag is read from storage rather than the live catalog because it
 *  has to survive activateCatalog()'s reload, and because a Reset wipes every e* key - so a
 *  reset Etiuda cannot come back still marked. */
function syncSampleMark(){
  // Every pack save, a restart and the boot pass here, which makes it the one place the desk file is told.
  scheduleDeskBranch();
  const el=document.getElementById("sampleMark");
  if(!el) return;
  let on=false;
  on=nsGet("Sample")==="1";
  el.hidden=!(on && (cards||[]).length>0 && sampleUntouched());
}
/* THE PUBLISHED MARK FOLLOWS THE WAY TO THE CATALOG, as the tour's bubbles follow theirs: the Menu
   button, then Library in the open Menu, then Catalog & data in the Library while it is shut, then
   the loaded catalog's row. Anything else, or a step not on screen, points at the file name in the
   band. Re-placed on every change the tour re-places on: the DOM, a resize, a scroll. */
function deskMarkVisible(e){
  if(!e || !e.getClientRects().length) return null;
  const r=e.getBoundingClientRect();
  return r.width && r.height && r.bottom>0 && r.top<innerHeight && r.right>0 && r.left<innerWidth ? e : null;
}
/* A row scrolled out of the Library's own scroller is not on screen, whatever its box says. */
function deskMarkInView(e){
  if(!e) return null;
  const a=e.getBoundingClientRect();
  for(let p=e.parentElement; p && p!==document.body; p=p.parentElement){
    const cs=getComputedStyle(p);
    if(/(auto|scroll|hidden)/.test(cs.overflowY)){
      const b=p.getBoundingClientRect();
      if(a.top<b.top || a.bottom>b.bottom) return null;
    }
  }
  return deskMarkVisible(e);
}
function deskMarkTarget(){
  const open=modalFront();
  if(!open && document.querySelector("#screenHost:not([hidden]) details.manage-sec")){
    const d=document.querySelector('#screenHost details[data-mg="data"]');
    if(!d) return null;
    if(!d.open) return {el:deskMarkInView(d.querySelector("summary")), prefer:"right"};
    return {el:deskMarkInView(d.querySelector(".ec-row.is-loaded")), prefer:"right"};
  }
  if(open) return null;
  const m=document.getElementById("settingsMenu");
  if(m && !m.hidden) return {el:deskMarkVisible(m.querySelector('[data-act="manage"]')), prefer:"left"};
  return {el:deskMarkVisible(document.getElementById("settingsBtn")), prefer:"left"};
}
function placeDeskMark(el){
  let target=deskMarkTarget();
  if(!target || !target.el) target={el:document.getElementById("catNow"), prefer:"below"};
  const r=target.el.getBoundingClientRect();
  placeBubble(el, {top:r.top, left:r.left, width:r.width, height:r.height}, {prefer:target.prefer});
}
/* The two cases, each one sentence the string table holds. The first sentence is the bold lead. */
function deskMarkSentence(kind){
  if(kind==="evaluation") return t("Evaluation copy published without a licence. Ask the team leader for a licensed revision.");
  if(kind==="newer") return t("Published from a Studio version its licence does not cover. Ask the team leader for a licensed revision.");
  return "";
}
function showDeskMark(sentence){
  dropDeskMark();
  const i=sentence.indexOf(". ");
  const d=document.createElement("div");
  d.id="eDeskMark";
  d.className="bub bub-ask";
  d.setAttribute("role","status");
  const p=document.createElement("p"), b=document.createElement("b");
  b.textContent=i<0 ? sentence : sentence.slice(0,i+1);
  p.appendChild(b);
  if(i>=0) p.appendChild(document.createTextNode(" "+sentence.slice(i+2)));
  d.appendChild(p);
  const row=document.createElement("div");
  row.className="tour-actions";
  const x=document.createElement("button");
  x.type="button"; x.className="btn"; x.textContent=t("Close");
  row.appendChild(x);
  d.appendChild(row);
  document.body.appendChild(d);
  let raf=0;
  const again=()=>{ if(!raf) raf=requestAnimationFrame(()=>{ raf=0; placeDeskMark(d); }); };
  const mo=new MutationObserver(rs=>{ if(!rs.every(r=>d.contains(r.target))) again(); });
  mo.observe(document.body, {subtree:true, childList:true, attributes:true, attributeFilter:["hidden","open","class"]});
  addEventListener("resize", again, {passive:true});
  addEventListener("scroll", again, {passive:true, capture:true});
  d._drop=()=>{
    mo.disconnect();
    removeEventListener("resize", again);
    removeEventListener("scroll", again, {capture:true});
    cancelAnimationFrame(raf);
    d.remove();
  };
  x.onclick=()=>d._drop();
  placeDeskMark(d);
  return d;
}
/* Gone, listeners and all. A document that is not the page's must not throw: the catalog is already stored. */
function dropDeskMark(){
  let old=null;
  try{ old=document.getElementById("eDeskMark"); }catch(e){ return; }
  if(!old) return;
  try{
    if(typeof old._drop==="function") old._drop();
    else if(typeof old.remove==="function") old.remove();
  }catch(e){}
}
/* Reads a picked file's text into a catalog, or names the file and hands back null. */
function catalogFromFileText(text,fileName){
      try{
        return parseCatalogFile(String(text||""));
      }catch(e){
        /* NAMED. The dialog opens on a folder that may hold several of these, and a refusal that
           says only that something failed leaves a person guessing which file they picked. */
        toastRefusal(eUnreadableLine(e,fileName));
        return null;
      }
}
/* THE READING HALF OF IMPORT, wherever the bytes came from - the shell's dialog, a dropped file -
   so that a file the folder scan accepts is a file this accepts. */
let pendingImport=null;
function replayPendingImport(){
  const p=pendingImport; pendingImport=null;
  if(p) importCatalogText(p.text,p.fileName,p.offTeam);
}
function importCatalogText(text,fileName,offTeam){
  if(doorHolds()){ pendingImport={text:String(text||""), fileName:fileName, offTeam:!!offTeam}; whenDoorLowers(replayPendingImport); return false; } /* plant:import-text-door */
  const c=catalogFromFileText(String(text||""),fileName);
  if(!c) return false;
  hooks.offerPickedCatalog(c,fileName,()=>activateCatalog(c,{from:fileName}),!!offTeam);
  return true;
}
/* The host's dialog, and the file comes back already read: the engine calls no OS API. */
function importCatalogHosted(){
  ePickCatalogFile(t("Load catalog file"),t("Catalog files")).then(got=>{
    if(!got) return;
    if(!got.text){ toastRefusal(fileReadLine(got.name, fileReadCode(got))); return; }
    importCatalogText(got.text,got.name,!!got.notOnTeam);
  });
}
/* THE import route, wherever it is offered from: the host's dialog, and nothing where there is no host. */
function importCatalogHere(){
  if(doorHolds()) return; /* plant:import-picker-door */
  if(eHasCatalogPicker()) importCatalogHosted();
}
/* A FILE DROPPED ON THE WINDOW is a catalog somebody pointed at. Every file drag is taken, since
   one the page leaves becomes a navigation the shell refuses without a word, and which file it is
   can only be read on the drop. A host is handed the file's path, so a drop is answered as a
   double-click is; one with no path is read as bytes. */
function isFileDrag(e){
  const dt=e.dataTransfer;
  return !!dt && Array.prototype.indexOf.call(dt.types||[],"Files")>-1;
}
let pendingDrop=null;
function replayPendingDrop(){
  const f=pendingDrop; pendingDrop=null;
  if(f) handleDroppedFile(f);
}
function wireCatalogDrop(){
  addEventListener("dragover",e=>{
    if(!isFileDrag(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect="copy";
  });
  addEventListener("drop",e=>{
    if(!isFileDrag(e)) return;
    e.preventDefault();
    const f=e.dataTransfer.files && e.dataTransfer.files[0];
    if(!f) return;
    if(doorHolds()){ pendingDrop=f; whenDoorLowers(replayPendingDrop); return; } /* plant:drop-catalog-door */
    handleDroppedFile(f);
  });
}
function handleDroppedFile(f){
  if(!/[.](ec|json)$/i.test(f.name)){
    toastRefusal(t("{FILE} is not a catalog file Etiuda can read.").split("{FILE}").join(f.name));
    return;
  }
  const h=eHost();
  if(h && typeof h.offerDropped==="function" && /[.]ec$/i.test(f.name) && h.offerDropped(f)) return;
  f.text().then(text=>importCatalogText(text,f.name),
    ()=>toastRefusal(fileReadLine(f.name, "")));
}
/* ---- way out: collect only the person's own work from this desk, side-effect-free ------------- */
const OWN_LANG_RE=/^[a-z]{2,8}(?:-[a-z0-9]{1,8}){0,8}$/;
function readLayerJson(ns, suffix){
  try{
    const raw=lsGet(ns+suffix);
    return raw ? JSON.parse(raw) : null;
  }catch(e){ return null; }
}
function cleanOwnCard(src){
  const out={};
  if(!src || typeof src!=="object") return out;
  Object.keys(src).forEach(k=>{
    if(k==="id" || k==="removed" || k.charAt(0)==="_" || src[k]===undefined) return;
    out[k]=src[k];
  });
  return out;
}
function inferOwnLangs(cardsList, p, activeCat){
  const codes=[];
  const seen=new Set();
  const add=code=>{
    const s=String(code||"");
    if(!s || !OWN_LANG_RE.test(s) || seen.has(s)) return;
    seen.add(s); codes.push({ code:s, label:s.toUpperCase() });
  };
  if(activeCat && Array.isArray(activeCat.langs) && activeCat.langs.length){
    activeCat.langs.forEach(l=>{ if(l&&l.code) add(l.code); });
  }
  const hasEn=(p && ((p.catLabels && Object.keys(p.catLabels).length)
    || (Array.isArray(p.intentCustom) && p.intentCustom.some(x=>x&&(x.en||x.cmt||x.topic)))))
    || cardsList.some(c=>c&&(c.en||c.t||c.note));
  const hasPl=(p && ((p.catLabelsPl && Object.keys(p.catLabelsPl).length)
    || (Array.isArray(p.intentCustom) && p.intentCustom.some(x=>x&&(x.pl||x.cmtPl||x.topicPl)))))
    || cardsList.some(c=>c&&(c.pl||c.tPl||c.notePl));
  if(!codes.length){
    if(hasEn) add("en");
    if(hasPl) add("pl");
  }
  cardsList.forEach(c=>{
    if(!c || typeof c!=="object") return;
    Object.keys(c).forEach(k=>{
      if(k==="pl" || k==="tPl" || k==="notePl") add("pl");
      const m=/^(?:t|body|note):([a-z0-9-]+)$/.exec(k);
      if(m) add(m[1]);
    });
  });
  return codes.length ? codes : [{ code:"en", label:"EN" }];
}
function collectLayerCards(p, isLoose, baseById){
  const removed=new Set(Array.isArray(p&&p.removed) ? p.removed : []);
  const out=[], seen=new Set();
  const ovMap=(p&&p.overrides&&typeof p.overrides==="object"&&!Array.isArray(p.overrides)) ? p.overrides : {};
  if(!isLoose){
    baseById.forEach((base, id)=>{
      if(removed.has(id)) return;
      const ov=(ovMap[id] && typeof ovMap[id]==="object") ? ovMap[id] : null;
      if(!ov) return; /* plant:way-out-no-unedited */
      if(ov && ov.removed) return;
      if(ov && !Object.keys(ov).some(k=>k!=="changedAt" && k.charAt(0)!=="_")) return;
      let card=Object.assign({}, cleanOwnCard(ov), { id:String(id) });
      if(base) card=Object.assign({}, cleanOwnCard(base), card); /* plant:way-out-merge-base */
      seen.add(id); out.push(card);
    });
    Object.keys(ovMap).forEach(id=>{
      if(seen.has(id) || removed.has(id)) return;
      const ov=ovMap[id];
      if(!ov || typeof ov!=="object" || ov.removed) return;
      if(!Object.keys(ov).some(k=>k!=="changedAt" && k.charAt(0)!== "_")) return;
      const card=Object.assign({}, cleanOwnCard(ov), { id:String(id) });
      seen.add(id); out.push(card);
    });
  }
  (Array.isArray(p&&p.custom) ? p.custom : []).forEach(m=>{
    if(!m || !m.id || removed.has(m.id) || m.removed || seen.has(m.id)) return;
    const card=Object.assign({}, cleanOwnCard(m), { id:String(m.id) });
    seen.add(card.id); out.push(card);
  });
  return out;
}
function ownCatalogId(raw){
  const slug=String(raw||"").toLowerCase().replace(/[^a-z0-9-]+/g,"-").replace(/^-+|-+$/g,"").slice(0,48);
  const id=("own-"+(slug||"work")).slice(0,63);
  return /^[a-z0-9][a-z0-9-]{2,63}$/.test(id) ? id : "own-work";
}
function ensurePrimaryText(cardsList, codes){
  const primary=codes[0] || "en";
  const tKey=cardFieldKey("title", primary), bKey=cardFieldKey("body", primary);
  cardsList.forEach(c=>{
    if(!c.c) c.c="gen";
    if(!String(c[tKey]||"").trim()){
      const altTitle=codes.map(k=>String(c[cardFieldKey("title",k)]||"").trim()).find(Boolean);
      c[tKey]=altTitle || String(c.t || c.tPl || c.id || "Reply");
    }
    if(!String(c[bKey]||"").trim()){
      const altBody=codes.map(k=>String(c[cardFieldKey("body",k)]||"").trim()).find(Boolean);
      c[bKey]=altBody || String(c.en || c.pl || c[tKey]);
    }
  });
}
function formatOwnFlagsFile(ns, cardsLookup){
  const list=readLayerJson(ns, "Flags");
  if(!Array.isArray(list) || !list.length) return "";
  const lines=[];
  list.forEach(fl=>{
    if(!fl || typeof fl!=="object" || !fl.card) return;
    const card=cardsLookup.get(fl.card) || null;
    const langCode=String(fl.lang||"en");
    const tKey=cardFieldKey("title", langCode);
    const title=(card && (card[tKey] || card.t || card.tPl || (card.title && (card.title[langCode] || card.title.en)))) || fl.card;
    const words=(fl.note && String(fl.note).trim()) ? String(fl.note).trim() : "(no note)";
    const block=["Reply: "+title+" ("+fl.card+")", "Language: "+langCode, "Flag: "+words];
    if(fl.at || fl.date) block.push("Date: "+String(fl.at || fl.date));
    lines.push(block.join("\n"));
  });
  return lines.length ? lines.join("\n\n")+"\n" : "";
}
function buildLayerOwnDoc(ns, p, isLoose, activeCat, baseById, ownId){
  const cardsOut=collectLayerCards(p, isLoose, baseById);
  if(!cardsOut.length) return null; /* plant:way-out-skip-empty */
  const langs=inferOwnLangs(cardsOut, p, activeCat);
  const codes=langs.map(x=>x.code);
  const primary=codes[0] || "en";
  ensurePrimaryText(cardsOut, codes);

  const cats={}, activeCats=(activeCat && activeCat.categories) || {};
  const removedCats=new Set(Array.isArray(p&&p.removedCats) ? p.removedCats : []);
  if(isLoose && p && p.customCats && typeof p.customCats==="object"){
    Object.keys(p.customCats).forEach(k=>{ if(!removedCats.has(k) && k!=="fav") cats[k]=String(p.customCats[k]||k); });
  }
  if(p && p.customCats && typeof p.customCats==="object"){
    Object.keys(p.customCats).forEach(k=>{ if(p.customCats[k] && k!=="fav" && (!isLoose || !removedCats.has(k))) cats[k]=String(p.customCats[k]); });
  }
  cardsOut.forEach(c=>{
    if(!cats[c.c]) cats[c.c]=(p && p.catLabels && p.catLabels[c.c]) || activeCats[c.c] || STARTER_CATS[c.c] || c.c;
  });

  const runtime={ id:ownId, rev:1, langs, categories:cats, cards:cardsOut, icons:{}, colors:{}, roles:{ always:[] }, intents:{} };
  if(isLoose && p){
    codes.slice(1).forEach(code=>{
      const packBag=catPackKey(code, primary), catBag=v2CatKey(code, primary);
      const src=p[packBag];
      if(src && typeof src==="object"){
        const kept={};
        Object.keys(src).forEach(k=>{ if(cats[k] && src[k]) kept[k]=String(src[k]); });
        if(Object.keys(kept).length) runtime[catBag]=kept;
      }
    });
    if(p.catLabels && typeof p.catLabels==="object"){
      Object.keys(p.catLabels).forEach(k=>{ if(cats[k] && p.catLabels[k]) cats[k]=String(p.catLabels[k]); });
    }
    if(p.catIcons && typeof p.catIcons==="object"){
      Object.keys(p.catIcons).forEach(k=>{ if(cats[k] && p.catIcons[k]) runtime.icons[k]=String(p.catIcons[k]); });
    }
    if(p.catColors && typeof p.catColors==="object"){
      Object.keys(p.catColors).forEach(k=>{ if(cats[k] && p.catColors[k]!=null) runtime.colors[k]=p.catColors[k]; });
    }
    if(p.catRoles && Array.isArray(p.catRoles.always)){
      runtime.roles.always=p.catRoles.always.filter(k=>!!cats[k]);
    }
    if(typeof p.facts==="string") runtime.facts=p.facts;
    if(Array.isArray(p.who) && p.who.length) runtime.who=p.who.map(v=>String(v));
    if(Array.isArray(p.intentCustom) && p.intentCustom.length){
      const idToIdx=new Map();
      const customIds=[];
      const removedIntents=new Set(Array.isArray(p.intentRemoved) ? p.intentRemoved : []);
      ["clause","cmt","topic"].forEach(f=>codes.forEach(code=>{
        const col=intentFieldKey(f, code);
        if(col) runtime.intents[col]=[];
      }));
      p.intentCustom.forEach((ic, idx)=>{
        if(!ic || typeof ic!=="object") return;
        const icId=String(ic.id||("ci-"+idx));
        if(removedIntents.has(icId)) return;
        const keptIdx=customIds.length;
        idToIdx.set(icId, keptIdx);
        if(!idToIdx.has("ui:"+idx)) idToIdx.set("ui:"+idx, keptIdx);
        customIds.push(icId);
        ["clause","cmt","topic"].forEach(f=>codes.forEach(code=>{
          const col=intentFieldKey(f, code);
          if(!col) return;
          let val=String(ic[col]||"");
          /* An empty instrumental borrows its own nominative first, as a fill would; never the desk-made id while words exist. */
          if(f==="clause" && code===primary && !val.trim()){
            const named=c=>String(ic[intentFieldKey("topic",c)]||"").trim(); /* plant:own-clause-named */
            val=named(code) || codes.map(c=>String(ic[intentFieldKey("clause",c)]||"")).find(Boolean) || ic.en || ic.pl
              || codes.map(named).find(Boolean) || icId;
          }
          runtime.intents[col].push(val);
        }));
      });
      if(customIds.length) runtime.intentIds=customIds;
      const baseN=0;
      cardsOut.forEach(c=>{
        if(Array.isArray(c.intents)){
          c.intents=c.intents.map(ref=>{
            if(typeof ref==="number") return (ref>=baseN && ref<customIds.length) ? ref : -1;
            const s=String(ref||"");
            return idToIdx.has(s) ? idToIdx.get(s) : -1;
          }).filter(i=>i>=0);
        }
      });
    }
  } else {
    cardsOut.forEach(c=>{
      if(Array.isArray(c.intents)) delete c.intents;
    });
  }

  runtime.cards=cardsOut.map(c=>evenSteps(Object.assign({},c),codes));
  const outDoc=catalogToV2(runtime, { id:ownId, rev:1 });
  let keepOnlyOwn=false;
  keepOnlyOwn=true; /* plant:way-out-no-meta */
  if(!keepOnlyOwn && p){
    const meta={};
    ["favourites","hidden","cardOrder","useCounts"].forEach(k=>{ if(p[k]!=null) meta[k]=p[k]; });
    if(Object.keys(meta).length) outDoc.deskMeta=meta;
  }
  return JSON.stringify(outDoc, null, 2)+"\n";
}
const ownLayers=()=>[E_NS].concat(eLayers().filter(ns=>ns!==E_NS));
/* What no file of one's own carries, by kind; it stays in the layers on this computer. Each layer is {ns, p, filed, whole}:
   `filed` the categories its file names; `whole` a loose layer with replies of its own, whose words are all in its file. */
const bagHolds=v=>!!v && typeof v==="object" && Object.keys(v).length>0;
const CAT_BAGS=["customCats","catLabels","catLabelsPl","catIcons","catColors","catRoles"];
const unfiledCat=(p,filed)=>bagHolds(p.removedCats) || CAT_BAGS.concat(Object.keys(p).filter(f=>f.startsWith("catLabels:"))).some(b=>Object.keys(p[b]||{}).some(k=>!filed.has(k)));
// The desk fills both orders in by itself, so only the layer in use can tell that they were moved.
const orderMoved=ns=>ns===eLayer() && (!cardOrderIsBase() || intentOrder.some((v,i)=>i>0 && v<intentOrder[i-1]));
const OWN_STAYS=[
  ["scenarios", x=>!x.whole && [x.p.intentCustom,x.p.intentOverrides,x.p.intentRemoved].some(bagHolds)],
  ["categories", x=>!x.whole && unfiledCat(x.p, x.filed)],
  ["Quick facts", x=>!x.whole && typeof x.p.facts==="string"],
  ["roles", x=>!x.whole && Array.isArray(x.p.who)],
  ["deleted replies", x=>!x.whole && bagHolds(x.p.removed)],
  ["favourites and order", x=>["favourites","hidden","intentFavourites","intentHidden"].some(f=>bagHolds(x.p[f])) || orderMoved(x.ns)]
];
const ownWorkStays=layers=>OWN_STAYS.filter(([,has])=>layers.some(has)).map(([kind])=>kind);
function ownWorkFiles(seen){
  const active=storedCatalog();
  const activeNs=active && active.id ? layerNsOf(active) : "";
  const seenNames=new Set();
  const uniqueName=(stem, ext)=>{
    let candidate=stem+ext, n=2;
    while(seenNames.has(candidate)){ candidate=stem+"-"+(n++)+ext; }
    seenNames.add(candidate);
    return candidate;
  };
  const files=[];
  ownLayers().forEach(ns=>{
    const isLoose=ns===E_NS;
    const isActive=!isLoose && !!activeNs && ns===activeNs;
    const p=readLayerJson(ns, "Pack");
    const baseById=new Map();
    if(isActive && active && Array.isArray(active.cards)){
      active.cards.forEach(c=>{ if(c && c.id) baseById.set(c.id, c); });
    } else if(!isLoose && p && p.editBases && typeof p.editBases==="object"){
      Object.keys(p.editBases).forEach(id=>{
        const b=p.editBases[id];
        if(b && typeof b==="object") baseById.set(id, Object.assign({}, b, { id }));
      });
    }
    const stemRaw=isLoose ? "loose"
      : isActive ? (catalogNameOfFile(catalogFileName()) || active.id || "catalog")
      : (catalogNameOfFile(lsGet(ns+"SharedFile")) || ("catalog-"+ns.slice(1,-1)));
    const stem=catalogFileStem(stemRaw);
    if(p){
      if(seen){
        const own=collectLayerCards(p, isLoose, baseById);
        seen.push({ ns, p, filed:new Set(own.map(m=>m.c)), whole:isLoose && own.length>0 });
      }
      const ecText=buildLayerOwnDoc(ns, p, isLoose, isActive ? active : null, baseById, ownCatalogId(stem+"-"+(isLoose?"loose":ns.slice(1,-1))));
      if(ecText) files.push({ name:uniqueName(stem+"-own", ".ec"), text:ecText });
    }
    const lookup=new Map(baseById);
    (Array.isArray(p&&p.custom) ? p.custom : []).forEach(c=>{ if(c&&c.id && !lookup.has(c.id)) lookup.set(c.id, c); });
    let flagsText="";
    flagsText=formatOwnFlagsFile(ns, lookup); /* plant:way-out-flags-facts */
    if(flagsText) files.push({ name:uniqueName(stem+"-flags", ".txt"), text:flagsText });
  });
  return files;
}
async function saveOwnWork(){
  const layers=[], files=ownWorkFiles(layers), stays=ownWorkStays(layers);
  /* A computer that keeps no profile is told nothing of seals by the shell, and there nothing stays to come back. */
  const h=eHost(), forgets=!!h && typeof h.tabsSealed!=="boolean";
  const left=stays.length ? t("These cannot be saved as files: {LIST}.").split("{LIST}").join(stays.map(k=>t(k)).join(", "))
    +(forgets ? "" : " "+t("They stay on this computer and come back when Etiuda Desk works for this account again.")) : "";
  if(!files.length){
    toast(left || t("There is nothing of yours here to save: no replies of your own, no edits and no flags."));
    return { ok:true, count:0, files:[] };
  }
  if(!eHasOwnSaver()){
    toastRefusal(t("Saving to files works only in the desktop app."));
    return { ok:false, unsupported:true, count:0 };
  }
  const res=await eSaveOwnFiles(t("Save your own work as files…"), files);
  if(!res || res.canceled) return { ok:false, canceled:true };
  if(!res.ok){
    /* The shell refuses the folder for one cause: the work here is another account's (shell/main.js etiuda:choose-own-save). */
    toastRefusal(res.refused ? t("Nothing was saved: the work on this computer belongs to another account.") : t("{FILE} could not be saved.").split("{FILE}").join(res.name || ""));
    return { ok:false, name:res.name||"", saved:res.saved||[] };
  }
  const count=(res.saved||[]).length;
  const folderShown=eHomeless(res.dir, eDeskHome()) || res.dir || "";
  toast(t("Files saved in {FOLDER}: {N}.").split("{FOLDER}").join(folderShown).split("{N}").join(String(count))+(left ? " "+left : ""));
  return { ok:true, count, files:res.saved||[], dir:res.dir||"" };
}

export {
  heldOff,
  keepOutgoing,
  fileUnlisted,
  wireCatalogDrop,
  catalogMacroCount,
  catalogIntentCount,
  exportCatalog,
  exportCatalogCopy,
  catalogFileName,
  catalogNameOfFile,
  catalogShownName,
  isCatalogUpdate,
  catalogEditionOlder,
  todayEdition,
  activateCatalog,
  listKept,
  keptCatalog,
  dropKept,
  putKept,
  catalogEdited,
  catalogHeld,
  sampleUntouched,
  syncSampleMark,
  importCatalogHere,
  importCatalogText,
  sha256Hex,
  pinStoredFrom,
  tellTaken,
  tellDeclined,
  nameHeldCatalog,
  followRenamedFile,
  branchFileId,
  looseOrigin,
  LOOSE_FIELDS,
  deskBranchHolds,
  writeDeskBranch,
  scheduleDeskBranch,
  currentCatalog,
  ownWorkFiles,
  saveOwnWork
};
