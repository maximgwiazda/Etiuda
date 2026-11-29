/* The catalog the host found, offered rather than loaded, the watched file that
   offers the same way, and the dialog all three channels end in. */
import { activateCatalog, catalogEdited, catalogEditionOlder, catalogMacroCount,
  catalogIntentCount, exportCatalog, isCatalogUpdate, catalogFileName, catalogNameOfFile, pinStoredFrom,
  followRenamedFile, branchFileId, looseOrigin, nameHeldCatalog, deskBranchHolds, sha256Hex,
  switchToAdopted, setAsidePersonal, listPersonalAside, restorePersonal, editsUnexported, askPutBack, importCatalogHere } from "./catalog-file.js";
import { catalogLoaded } from "./catalog-boot.js";
import { E_CATALOG_KEY, E_CATALOG_VERSION, E_CATALOG_REV, catalogStamp, editionNameOf, editionLabel, editionSaid,
  eCatalog, eCatalogAccepted, eCatalogSignature, storedCatalog, eWatchSupported, eWatchGet,
  eWatchClear, parseCatalogFile, catalogDocOf, eWatchName, eCatalogRefusedNames, eRefuseCatalogFile, eNeedsNewerLine,
  eUnreadableLine, fileReadCode, fileReadLine } from "./catalog.js";
import { eCatalogFile, eCatalogFiles, eCatalogFolder, eCatalogFolderShort,
  eCatalogIn, eCatalogBuiltIn, eCatalogMtime, eCatalogRing, eCatalogLeads, eHost, eLoadedCatalogFile, wireFolderLink, eOpenedWith,
  eOpenedRefused, eReadCatalogFile, eOnCatalogListing, eBranchIdentity, eNotify, noteCatalogFolderHold, eCatalogAdopted, eOpenCatalogFolder } from "./host.js";
import { ejectCatalog } from "./local-memory.js";
import { lsGet, lsSet, lsDel, nsGet, nsSet, E_ADOPTED_KEY } from "./storage.js";
import { tourDueAtBoot, afterTour } from "./tour.js";
import { doorHolds, whenDoorLowers } from "./signin.js";
import { placeBubble } from "./bubble.js";
import { markCut, markCutText } from "./cut-text.js";
import { cutLeaves, dismissNode, mgReduceMotion, M_MS, E_EASE, E_SPRING } from "./motion.js";
import { catalogAwaitingLine, catalogCountsLine, fileStamp, t, toast, toastRefusal, uiLang } from "./ui-lang.js";
import { esc } from "./esc.js";
import { cards, wholeThingEmpty } from "./app-state.js";
import { totalMacroCount } from "./card-counts.js";
import { cardFieldKey } from "./card-fields.js";
import { CATS, CONTENT_LANGS } from "./content-model.js";
import { intentIdAt, intentOrder } from "./intent-id.js";
import { pack } from "./pack.js";
import { ICON_AWAITING, ICON_SUCCESS, ICON_LOAD, ICON_EXPORT, ICON_EJECT, ICON_DESK, ICON_LOOK, ICON_LOCK, ICON_TEAM, ICON_DOC } from "./icons.js";
import { sxIcon } from "./sx-icons.js";
import { keyTipHtml, leadKeyText, leadsNow, teamLeads, teamNameOf, teamContent, teamContentNow, markCatalogPrivate, onContentChanged, openTeamBubble, closeTeamBubble } from "./team-join.js";
import { V2_SIG_VALID, V2_SIG_NONE, v2RingRead, v2SigState, v2SignedBytes } from "./catalog-v2.js";
import { editionChanges } from "./edition-changes.js";
import { editionOfferHtml, openEditionPanel, repaintEditionRows, editionCountWords } from "./edition-panel.js";
import { editionMarksFrom, keepEditionMarks, putEditionMarksBack, editionSay } from "./edition-marks.js";
import { closeModal } from "./dialog.js";
import { focusRingOn } from "./dom.js";
import { deskName, deskKey, deskBase, deskChangeWords, openDeskLook } from "./desk-look.js";
import { hooks } from "./hooks.js";
import { catalogTrust, whenTrusted, heldCatalogTrust, heldCatalogSigner, recheckHeldTrust, trustKeyHtml, trustOfferLine,
  trustSettled, trustPrint, keyPrintOf, heldCatalogPrint, settleHeldTrust, settleHeldTrustWithin } from "./catalog-trust.js";

/* A catalog found in the catalog folder is offered, never forced. Asked once per signature:
   accept it and it loads silently from then on, change it and you are asked again, so what
   you are running is always something you agreed to. Declining is remembered too, so the
   bar does not nag on every launch. */
/* WHERE THIS COPY FOUND IT: a host takes any .ec from its catalog folder, so the folder is half
   the answer and a bare filename leaves a person hunting for it. The folder is the one the file
   came out of, which is not always the setting - a catalog beside the installation still loads. */
function eFoundHtml(name,where,builtIn){
  const shown=String(name||"");
  if(builtIn) return t("{FILE} comes with Etiuda.").split("{FILE}").join('<code>'+esc(shown)+'</code>');
  /* A PLACEHOLDER KEY, not two halves round a <code>: every other language puts the folder
     somewhere else in the sentence, and a fragment cannot be reordered. split/join rather than
     replace, because a folder may legitimately hold a $ and a replacement string substitutes it. */
  /* THE FOLDER AS THE EMPTY DESK NAMES IT, short with the full path on hover; the catalog folder
     is also the link that opens it, as it is there. */
  const dir=String(where||""), home=!!dir && dir===eCatalogFolder();
  return t(where?"Located as {FILE} in {FOLDER}.":"Located as {FILE}.")
    .split("{FILE}").join('<code>'+esc(shown)+'</code>')
    .split("{FOLDER}").join('<code'+(home?' class="open-folder" data-ec-open="1" role="button" tabindex="0"':'')
      +' title="'+esc(dir)+'">'+esc(eCatalogFolderShort(dir))+'</code>');
}
/* `asked` means a person pointed at this file - the double-click channels of board 393 - and it
   buys two things a found file does not get: the offer outranks a remembered refusal, and an
   explicit act is answered even when there is nothing to offer. Silence was the whole bug. */
function eOfferCatalog(given,name,where,force,asked,builtIn,offTeam){
  const c=given||eCatalog();
  if(!c) return false;
  if(!force && !storedCatalog() && eCatalogAccepted(c)) return false;
  const file=name||eCatalogFile();
  const shipped=given?!!builtIn:eCatalogBuiltIn();
  const dir=shipped?"":(where||(eHost()?(eCatalogIn()||eCatalogFolder()):""));
  /* ONLY A FILE IN THE CATALOG FOLDER CAN MARK A ROW in the Library's list, so one opened from
     anywhere else names none. `given` is the watch handing over a file it has just read, and
     only the boot channel knows that file's date: the watch's is the date this load started
     with, older than what it is being handed, so it says nothing and the load's own moment
     stands in. */
  const mine=!!file && !!dir && dir===eCatalogFolder();
  const shown=eOfferCatalogDialog(c,{
    file:file, foundHtml:eFoundHtml(file,dir,shipped),
    refusedKey:"CatalogNo", force:!!force, asked:!!asked, fromList:mine,
    /* Only an off-roster note changes this offer: it is asked about, even on an empty desk. A file
       with no note keeps the direct the caller omitted, so a folder watch does not load at once. */
    ...(offTeam ? { direct:false, offTeam:true } : {}),
    accept:sig=>{ lsSet(E_CATALOG_KEY,sig);
      return activateCatalog(c,{file:mine?file:"", from:file,
                                fileAt:(mine&&!given)?eCatalogMtime():0}); }
  });
  if(asked && !shown) toastIfSameCatalog(c);
  return shown;
}
/* THE BOOT CHANNEL, and the two things it does differently: a refusal was said about the file as
   it then was, so a newer edition dropped into the folder asks again rather than being silenced
   by a "no" said to the last one, and a file this copy was OPENED with is an act of somebody's
   rather than a find. Only a host can date a file or hand one over, so a browser never forces. */
function eOfferCatalogAtBoot(){
  pinStoredFrom(eCatalog());
  nameHeldCatalog();
  /* The held signature starts answering to a pinned lead now. This offer is built in the same turn, as the tour's place
     behind a standing question needs it to be; where the answer lowers a held "valid", the offer is made once more, so
     what the old state held back or said is put again under the true one. */
  const settled=settleHeldTrust(eCatalog(),storedCatalog());
  if(offerAtBoot()) settled.then(lowered=>{ if(lowered) offerAtBoot(); });
}
/* The boot's offer itself; false where it waits for the door or the tour instead. */
function offerAtBoot(){
  if(doorHolds()){ whenDoorLowers(eOfferCatalogAtBoot); return false; } /* plant:offer-boot-door */
  const at=+(nsGet("CatalogNoAt")||0), mt=eCatalogMtime(), asked=eOpenedWith();
  // A first run's tour asks for a catalog in its own step, so a found file waits for it to end.
  if(!asked && tourDueAtBoot()){ afterTour(eOfferCatalogAtBoot); return false; }
  /* THE SAMPLE NEVER ASKS TO REPLACE A CATALOG THE PERSON CHOSE: it is found at every launch where
     Etiuda is installed and waits in the Library. Only an edition of the sample itself asks. */
  const found=eCatalog(), held=storedCatalog();
  if(!asked && found && found.sample && held && !isCatalogUpdate(found,held)) return true;
  /* AN EMPTY DESK IS ASKED EVERY TIME, board 399's rule and 424's shape for it: a refusal was
     said to one launch, and somebody looking at nothing with a catalog in the folder is the
     fault the whole item answers. A desk with anything on it keeps the remembered no. */
  eOfferCatalog(null,"","",asked||wholeThingEmpty()||!!(at && mt && mt>at),asked);
  return true;
}
/* THE WAY BACK FROM A DECLINE: the Load button beside each file in the Library's list, and the
   one on the empty state's own offer, both end here. Forced past the remembered refusal, because
   asking outranks it - the same rule the explicit watch check follows - and through the one
   bubble, which loads at once only where nothing is loaded. The date arrives from the row that was clicked: the
   host read it with the listing, and asking again would be asking for a second answer. */
/* The matches line is true only when the two are the same catalog. A refusal for any other
   reason has already spoken, or has stayed quiet on purpose. */
function toastIfSameCatalog(c){
  const active=storedCatalog();
  if(active && eCatalogSignature(active)===eCatalogSignature(c))
    toast(t("That file matches the catalog you already have."));
}
function loadCatalogFromFolder(name,mtime){
  return eReadCatalogFile(name,"",true).then(got=>{
    if(!got) return;
    if(!got.text){ toastRefusal(fileReadLine(name, fileReadCode(got))); return; }
    let c=null;
    try{ c=parseCatalogFile(got.text); }
    catch(e){
      toastRefusal(eUnreadableLine(e,got.name));
      return;
    }
    // A file whose desk is off the team's roster is asked about even on an empty desk, so its note is read first.
    const offTeam=!!got.notOnTeam;
    const shown=eOfferCatalogDialog(c,{
      file:got.name, foundHtml:eFoundHtml(got.name,eCatalogFolder()),
      refusedKey:"CatalogNo", force:true, asked:true, direct:!offTeam, offTeam:offTeam, fromList:true,
      accept:sig=>{ lsSet(E_CATALOG_KEY,sig);
        return activateCatalog(c,{file:got.name, fileAt:+mtime||0}); }
    });
    if(!shown) toastIfSameCatalog(c);
  });
}
/* THE LIBRARY'S LIST OF CATALOGS, painted from this file rather than from the Library's own:
   the host's watch ends here, and a folder that changes under an open Library has to reach the
   list, which cannot be done the other way round - manage.js imports this file. One row per .ec
   in the folder, newest first as the host sorts them, the loaded one marked; what is loaded but
   is not one of those files takes a row of its own at the head, and that row is the only one a
   browser has. Repainting is free from anywhere: with no list on screen this does nothing. */
/* THE ROW READS ACROSS IN ITS PANEL'S COLUMNS (board 1019 (7)): the name, with a green "In use" for the catalog in use; the edition
   and its date; the contents; whose it is; and the acts, each a word beside its glyph. `ed` and `cnt` are the two halves of what the
   row says about the file; the row is a subgrid of the panel (ecPanelHtml), and a panel under 720px stacks them. */
function ecMetaHtml(o){
  const ed=o.ed||"", cnt=o.cnt!=null && o.cnt!=="" ? o.cnt : (ed ? "" : (o.meta||""));
  if(!ed && !cnt) return "";
  return '<small class="ec-meta">'+(ed?'<span class="ec-edn">'+ed+'</span>':'')
    +(ed && cnt?'<span class="ec-sep"> · </span>':'')+(cnt?'<span class="ec-cnt">'+cnt+'</span>':'')+'</small>';
}
/* The green mark and word of the catalog in use. The tick is only drawn: the word is the name. */
function ecInUseHtml(){
  return '<span class="ec-inuse">'+ICON_SUCCESS.replace('class="ic"','class="ic ec-tick"')+esc(t("In use"))+'</span>';
}
/* A team catalog's key says in words whose it is signed by, from the state the row has: the lead's, or none. Other answers keep
   the glyph and its bubble alone. */
function ecSigHtml(state,print,team){
  const word=!team ? "" : state===V2_SIG_VALID ? "Signed by the lead" : state===V2_SIG_NONE ? "Not signed" : "";
  return '<span class="ec-sig'+(state||word?'':' none')+'">'+trustKeyHtml(state||"",print||"")+(word?'<span class="ec-sigw">'+esc(t(word))+'</span>':'')+'</span>';
}
/* A file's name with its .ec in the dim ink: the name is what is read, the suffix only says it is a file. */
function ecFileNameHtml(name,isFile){
  const m=isFile ? /^(.+)(\.ec)$/i.exec(String(name||"")) : null;
  return m ? esc(m[1])+'<span class="ec-ext">'+esc(m[2])+'</span>' : esc(name);
}
function ecRowHtml(o){
  return '<div class="ec-row'+(o.loaded?" is-loaded":"")+'"'+(o.file?' data-ec-file="'+esc(o.file)+'"':'')+'>'
    +'<span class="ec-name"><span class="ec-title"><b>'+ecFileNameHtml(o.name,!!o.file)+'</b>'+(o.lockHtml||'')+(o.loaded?ecInUseHtml():'')
    +(o.newer&&!o.sample?'<span class="ec-tag" title="'+esc(t("Written after the catalog you have"))+'">'
        +esc(t("Newer"))+'</span>':'')+'</span>'
    +(o.copy||'')+(o.extra||'')+'</span>'
    +ecMetaHtml(o)
    +'<span class="ec-whose">'+(o.teamHtml||'')+ecSigHtml(o.trust,o.print,!!o.team)+'</span>'
    +'<span class="ec-acts">'
    /* EXPORT IS THERE WHEN THERE IS SOMETHING TO EXPORT: with no edit of this desk's own on
       top of it, the file this catalog came out of already holds every word the export would
       write, and the button is a third act competing for the row's width. */
    +(o.loaded&&catalogEdited()
      ?ecActHtml("Export…",ICON_EXPORT,' id="mgExportCatalog" data-ec-export="1" title="'
        +esc(t("Save everything loaded now as a catalog file, your edits merged in"))+'"'):'')
    +(o.loaded
      ?ecActHtml("Eject",ICON_EJECT,' data-ec-eject="1"')
      :ecActHtml("Load",ICON_LOAD,' data-ec-load="'+esc(o.name)+'" data-ec-at="'+(+o.mtime||0)+'"'))
    +'</span></div>';
}
// The loaded row's Export as ecRowHtml writes it inline, which tests/test.js slices with no helper beside it.
function ecExportHtml(){
  return catalogEdited()
    ?ecActHtml("Export…",ICON_EXPORT,' id="mgExportCatalog" data-ec-export="1" title="'
      +esc(t("Save everything loaded now as a catalog file, your edits merged in"))+'"'):'';
}
/* A COLLEAGUE'S ROW: the desk's name, with the first four of its key where two desks share one, the desk's glyph for whose it is,
   and See what changed. A file of a colleague's is looked at, never worked from: no row and no panel offers that (board 1016). `at` is the
   row's place in the list of desks. */
function ecDeskRowHtml(f,o){
  const who=deskName(f);
  const tip=t("Signed by {DESK}, key {KEY}. Only that teammate can change this file; anyone with the folder can read it.")
    .split("{DESK}").join(who).split("{KEY}").join(deskKey(f));
  return '<div class="ec-row ec-desk'+(o.nested?'':' ec-alone')+(o.loaded?' is-loaded':'')+(o.tint?' ec-tint':'')+'" data-ec-desk="'+o.at+'">'
    +'<span class="ec-name"><span class="ec-title"><span class="ec-who" role="img" tabindex="0" aria-label="'+esc(who)+'" data-tip="'+esc(tip)+'" data-tip-key="'
      +esc(String(f.desk.id).slice(2))+'" data-tip-kind="desk">'+ICON_DESK+'</span>'
    +'<b>'+esc(who)+(o.twin?'<span class="ec-fp">'+esc(o.twin)+'</span>':'')+'</b>'
    +(o.loaded?ecInUseHtml():'')+'</span>'+(o.extra||'')+'</span>'
    +ecMetaHtml(o)
    +'<span class="ec-whose"></span>'
    +'<span class="ec-acts">'+(o.loaded?ecExportHtml():'')
    +ecActHtml("See what changed",ICON_LOOK,' data-ec-look="'+o.at+'"')
    +(o.loaded?ecActHtml("Eject",ICON_EJECT,' data-ec-eject="1"'):'')
    +'</span></div>';
}
function ecMineHtml(line,glyph){
  return '<small class="ec-mine">'+(glyph?ICON_DESK:'')+'<span>'+esc(line)+'</span></small>';
}
/* A FOLDER FILE'S SIGNATURE, checked as a load would check it and kept per name, date and the hash of its bytes (the
   listing's bytesSha): the rows are files nobody has loaded, so each is read once to be told apart. */
const ecTrustOf=new Map();
function ecFileTrust(f){
  const at=f.name+"|"+f.mtime+"|"+String(f.bytesSha||""); /* plant:ec-trust-bytes */
  if(!ecTrustOf.has(at)) ecTrustOf.set(at, eReadCatalogFile(f.name).then(got=>{
    if(!got) return {state:"",print:""};
    const c=parseCatalogFile(got.text);
    return whenTrusted(c).then(s=>({state:s, print:trustPrint(c)}));
  }).catch(()=>({state:"",print:""})));
  return ecTrustOf.get(at);
}
/* THE KEY'S BUBBLE, the family's shape pointing at the key: opened by hover or focus on a key
   with more to say, closed by leaving it, a key press, a pointer press or a scroll anywhere. */
let ecKeyBub=null;
function ecKeyBubClose(){ if(ecKeyBub){ dismissNode(ecKeyBub); ecKeyBub=null; } }
function ecKeyBubOpen(key){
  ecKeyBubClose();
  if(!key.isConnected) return;
  const b=document.createElement("div");
  b.className="bub ec-key-bub"; b.setAttribute("role","tooltip");
  /* A key in the words wears its sign (team-join.js keySignHtml); the rest of the sentence stays text. */
  const tip=key.getAttribute("data-tip")||"", html=keyTipHtml(tip,key.getAttribute("data-tip-key")||"",key.getAttribute("data-tip-kind")||"desk");
  if(html!==null) b.innerHTML=html; else b.textContent=tip;
  document.body.appendChild(b);
  const r=key.getBoundingClientRect();
  placeBubble(b,{top:r.top,left:r.left,width:r.width,height:r.height},{prefer:"above"});
  ecKeyBub=b;
  ["keydown","pointerdown","scroll"].forEach(k=>addEventListener(k,ecKeyBubClose,{capture:true,once:true}));
}
function wireEcKeys(box){
  Array.from(box.querySelectorAll(".ec-key[data-tip]")).concat(Array.from(box.querySelectorAll(".ec-who[data-tip]"))).forEach(k=>{
    k.onmouseenter=k.onfocus=()=>ecKeyBubOpen(k);
    k.onmouseleave=k.onblur=ecKeyBubClose;
  });
}
/* EVERY ACT IS A WORD BESIDE ITS GLYPH, and the word is the button's name. */
function ecActHtml(word,icon,attrs){
  const w=esc(t(word));
  return '<button type="button" class="btn ec-act"'+attrs+' aria-label="'+w+'">'+icon+'<span>'+w+'</span></button>';
}
/* NOTHING LOADED AND NOTHING IN THE FOLDER: one panel in place of the catalogs', its two acts at its right. The Load catalog file row
   below is left out while it stands (the page's sheet, .ec-void), so the act is on the page once. The folder in the sentence stays
   pressable, because the answer is usually to put a file in it; with no folder the title and Load stand alone. */
function ecEmptyHtml(){
  const dir=eCatalogFolder();
  const where=dir ? '<code class="open-folder" data-ec-open="1" role="button" tabindex="0" title="'+esc(dir)+'">'+esc(eCatalogFolderShort())+'</code>' : "";
  return '<section class="sx-card ec-pn ec-void">'+ICON_DOC.replace('class="ic"','class="ic ec-void-ic"')
    +'<div class="ec-void-words"><b>'+esc(t("No catalog here yet"))+'</b>'
    +(dir?'<small>'+esc(t("Catalog files in {FOLDER} appear here: load one from anywhere else, or put it in the folder.")).split("{FOLDER}").join(where)+'</small>':'')+'</div>'
    +'<span class="ec-acts"><button type="button" class="btn primary" data-ec-import="1">'+esc(t("Load catalog file…"))+'</button>'
    +(dir?'<button type="button" class="btn" data-ec-folder="1">'+esc(t("Open folder"))+'</button>':'')+'</span></section>';
}
function loadedTickHtml(){
  const name=esc(t("Loaded"));
  return ICON_SUCCESS.replace('class="ic"','class="ic ec-tick"')
    .replace(' aria-hidden="true"',' role="img" aria-label="'+name+'"')
    .replace('><path','><title>'+name+'</title><path');
}
/* THE EDITION AND THEN THE SAME FIVE COUNTS THE LOADED ROW CARRIES, in that order and in those
   words: one list says one thing about a catalog, whether it is in use or sitting in the folder.
   The numbers are the host's, read off the file, and the rule behind each is written at ecCounts
   in shell/main.js. A count of -1 is a file the host could not read as a catalog, and the row
   then says what it does know rather than a nought that would be untrue. The awaiting phrases
   follow the counts on that same rule, and a file awaiting nothing carries none. */
function ecMeta(stamp,f,split){
  const parts=[stamp, f.cards>=0
    ? catalogCountsLine("{CARDS} · {MACROS} · {INTENTS} · {CATEGORIES}",
        f.cards, f.macros, f.intents, f.cats)
    : ""].filter(Boolean).map(esc);
  const all=parts.concat(f.cards>=0?ecAwaitingHtml(f.awaiting):[]);
  /* The row draws the edition and the contents in their own columns, so `split` hands back the two. */
  return split ? [stamp ? esc(stamp) : "", all.slice(stamp?1:0).join(" · ")] : all.join(" · ");
}
/* THE EDITION CELL: the rev, and under it the dated edition; a catalog with no rev shows its dated edition, one with neither the file's
   own time. Its words are catalogStamp's one line, the parentheses drawn only where the row stacks, so the row reads the same edition. */
function ecEdnHtml(n,mtime){
  if(n.r==null) return esc(n.e || fileStamp(mtime));
  return esc(t("rev {R}")).split("{R}").join(esc(String(n.r))
    +(n.e?'<small class="ec-date"><span class="ec-par"> (</span>'+esc(n.e)+'<span class="ec-par">)</span></small>':''));
}
/* The catalog in use names its own edition where it has one; else the file's cell stands. */
function loadedEdnHtml(fileHtml){
  const held=editionNameOf({version:E_CATALOG_VERSION, rev:E_CATALOG_REV});
  return (held.r!=null || held.e) ? ecEdnHtml(held,0) : (fileHtml||"");
}
/* THE AWAITING COUNT OF THE CATALOG IN USE, board 505's rule read off the desk rather than off a
   file: one entry per language declared past the primary, holding the cards carrying no text in
   it. The population is the row's own card count - every card, put away or not - because the two
   numbers stand in one line and a subset counted another way reads as an error. CONTENT_LANGS is
   the declared order, primary first, and every declared code has a column - the table's own for
   the founding pair, a derived one for the rest, which is what cardFieldKey answers. */
function liveAwaiting(){
  return CONTENT_LANGS.slice(1).map(code=>{
    const key=cardFieldKey("body",code);
    const n=key?(cards||[]).filter(m=>m&&!String(m[key]||"").trim()).length:0;
    return {code:code, n:n};
  }).filter(o=>o.n>0);
}
/* What a row adds after its counts: one phrase per waiting language, in declared order, each
   naming its own language, wearing ICON_AWAITING. Nothing at all where nothing waits, on a
   row from either source. The phrase is escaped; the mark is markup. */
function ecAwaitingHtml(list){
  return (Array.isArray(list)?list:[]).filter(o=>o&&+o.n>0)
    .map(o=>'<span class="ec-await">'+ICON_AWAITING+esc(catalogAwaitingLine(+o.n,o.code))+'</span>');
}
/* The Library's own intent count: intentOrder keeps a deleted intent's slot, and the Intents
   section lists what survives. Counted the same way here, so one screen cannot carry two
   numbers for one list. */
function liveIntentCount(){
  const gone=new Set(pack.intentRemoved||[]);
  return intentOrder.filter(i=>!gone.has(intentIdAt(i))).length;
}
/* WHAT THE LOADED ROW SAYS INSTEAD OF A FILE'S SIZE: the counts the green summary line above
   this list used to carry, which are the catalog with this desk's own edits in it - so this row
   is about the catalog in use and every other row is about a file on disk. `stamp` is what the
   file has to offer where the applied catalog names no edition. */
function loadedMeta(stamp,split){
  const held=editionNameOf({version:E_CATALOG_VERSION, rev:E_CATALOG_REV}), ver=(held.r!=null || held.e)?editionLabel(held):"";
  const counts=catalogCountsLine("{CARDS} · {MACROS} · {INTENTS} · {CATEGORIES}",
      (cards||[]).length, totalMacroCount(), liveIntentCount(), Object.keys(CATS).length);
  const parts=[ver||stamp, counts].filter(Boolean).map(esc);
  const all=parts.concat(ecAwaitingHtml(liveAwaiting()));
  return split ? [(ver||stamp) ? esc(ver||stamp) : "", all.slice((ver||stamp)?1:0).join(" · ")] : all.join(" · ");
}
/* The one copy a row names is the one Etiuda ships; a folder's file of the same name is a plain row. */
function ecCopyHtml(f){
  return f.builtIn ? '<span class="ec-copy" data-ec-copy="builtin">'+esc(t("comes with Etiuda"))+'</span>' : "";
}
let paintListSeq=0, listFetchingContent=false;
/* Whether a row's catalog is the team's: the shell's own answer, teamListedDoc over the file the row is, sent in the content view as
   teamCatalogPins (the signed pins of the team's catalogs this desk holds). The page never derives the rule itself: a catalog under a listed
   id that the lead did not sign, or a copy whose first hop the lead did not sign, is personal (board 1014, 2026-11-22). */
function isTeamCatalogPin(pin, content){
  let team=false;
  team=!!pin && !!content && Array.isArray(content.teamCatalogPins) && content.teamCatalogPins.indexOf(String(pin))>=0; /* plant:page-team-by-shell */
  return team;
}
function rowShareParts(id, pin, content){
  if(!id) return {lockHtml:"", teamHtml:""};
  /* A desk with no team has nobody to keep a catalog private from, so its rows carry no switch: it comes with a team. */
  if(!content || !content.team) return {lockHtml:"", teamHtml:""}; /* plant:team-off-private */
  if(isTeamCatalogPin(pin, content)){
    return {
      team:true,
      lockHtml:"",
      teamHtml:'<span class="ec-team">'+sxIcon("people")+'<span data-i18n-text="Team catalog">'+esc(t("Team catalog"))+'</span></span>'
    };
  }
  let priv=false;
  priv=(content.private||[]).indexOf(id)>=0; /* plant:list-private-personal-only */
  return {
    lockHtml:priv?'<span class="ec-lock" aria-hidden="true">'+ICON_LOCK+'</span>':"",
    teamHtml:'<label class="ec-priv'+(priv?' is-on':'')+'"><input type="checkbox" class="ec-priv-sw" role="switch" data-ec-private="'+esc(id)+'"'
      +(priv?' checked':'')+'><span data-i18n-text="Private">'+esc(t("Private"))+'</span></label>'
  };
}
function openPrivateBubble(id, nowPriv){
  if(!id) return;
  const msg=nowPriv
    ? t("The team's lead sees nothing of this catalog: not its name or edition, its content, this desk's changes to it, nor that it is used here. Marking it withdraws what this desk had shared of it; what the lead's Studio already received of it stays there.")
    : t("This catalog is no longer private: the team's lead can now see it, its content and this desk's changes to it.");
  openTeamBubble({
    id:"ePrivateBubble",
    cls:"e-priv-bub",
    role:"status",
    html:'<p class="ec-sub">'+esc(msg)+'</p>',
    hang:true,
    dismissOnOutside:true,
    origin:()=>{
      const box=document.getElementById("mgCatList");
      if(!box) return null;
      return Array.from(box.querySelectorAll("input[data-ec-private]")).find(el=>el.getAttribute("data-ec-private")===id) || null;
    }
  });
}
function paintCatalogList(){
  const box=document.getElementById("mgCatList");
  if(!box) return Promise.resolve();
  const seq=++paintListSeq;
  const held=storedCatalog();
  const mine=eLoadedCatalogFile();
  recheckHeldTrust(eCatalog(),held,paintCatalogList);
  /* A COLLEAGUE'S FILE HAS A ROW where it is the shape a desk writes, its id that desk's own followed by eight hex of
     what it grew from, so a file claiming any other id has none. This desk's own file is a line, not a row. The rows
     wait for the held signature to answer to a pinned lead, so the loaded row never draws a key this load has not vouched for. */
  listFetchingContent=true;
  return Promise.all([eCatalogFiles(),eBranchIdentity(false),settleHeldTrustWithin(eCatalog(),held),teamContent(),eCatalogAdopted()]).then(([all,me,_,content,adopted])=>{
    listFetchingContent=false;
    if(!box.isConnected || seq!==paintListSeq) return;
    const files=all.filter(f=>!f.desk);
    const shaped=f=>!!f.desk && f.id.indexOf(f.desk.id+"-")===0;
    const desks=all.filter(f=>shaped(f) && !(me && f.desk.id===me.id)), own=me?all.filter(f=>shaped(f) && f.desk.id===me.id):[];
    const heldId=held?String(held.id||""):"";
    /* WHICH ROW IS THE CATALOG IN USE. The file the load recorded, first: that is the one route
       that knows. Where no route recorded a file - an import through the picker names a file
       this list cannot address, and a desk older than the key names none - the newest file that
       IS this catalog by the identity rule of board 431 takes the mark instead. One catalog is
       one row whichever way it was loaded; before this, the imported copy took a row of its own
       at the head and the folder listed the very same file again beneath it. */
    let onAt=mine?files.findIndex(f=>f.name===mine):-1;
    if(onAt<0 && held) onAt=files.findIndex(f=>isCatalogUpdate(f,held));
    const deskOn=heldId?desks.findIndex(f=>f.id===heldId):-1;
    /* WHAT "NEWER" IS MEASURED AGAINST: the file's own date at the moment it was loaded, so the
       loaded file rewritten since is marked too. A desk older than that key falls back to the
       loaded row's date, which can only under-mark - the safe direction. */
    const at=+(nsGet("CatalogFileAt")||0) || ((files[onAt]||{}).mtime||0);
    /* THIS DESK'S OWN FILE, said under the catalog it grew from: in use, that its edits are with the team (or kept on this computer
       if held / refused); not in use, that they wait for it. */
    const ownOf=id=>own.find(o=>o.grew && o.grew.id===id);
    const ownEntry=ownOf(heldId);
    const ownReached=!!(ownEntry && ownEntry.reached);
    const holdsEdits=deskBranchHolds();
    const keptLine=t("Your edits are kept on this computer and go to the team as soon as it can take them. To hand them over now, Export saves them in a catalog file for the team's lead.");
    const mineLine=(ownEntry || holdsEdits)
      ? ecMineHtml(ownReached
          ? t("Your edits are with the team")
          : keptLine, true)
      : "";
    const extraFor=(id,on)=>on ? mineLine : (id && id!==heldId && ownOf(id)) ? ecMineHtml(t("Your edits to it come back when it is loaded again"),false) : "";
    const lo=looseOrigin(false);
    const parts=adoptedListParts(adopted,me,held,lo?lo.id:"",listPersonalAside(),all,shownCatalogName(catalogNameOfFile(catalogFileName())));
    const adoptFor=parts.adoptFor, asideShown=parts.asideShown;
    const tops=files.map((f,i)=>{
      const on=i===onAt;
      const stamp=catalogStamp(f.edition,f.mtime,f.rev);
      const copy=ecCopyHtml(f), meta=on?loadedMeta(stamp,true):ecMeta(stamp,f,true), edn=ecEdnHtml(editionNameOf({version:f.edition, rev:f.rev}),f.mtime);
      const share=rowShareParts(String(f.id||""),f.sha,content);
      return {id:f.id, sha:f.sha, on:on, team:f.leadSigned===true, html:ecRowHtml({ name:f.name, file:f.name, mtime:f.mtime, loaded:on, newer:at>0 && f.mtime>at,
        sample:!!f.sample, ed:on?loadedEdnHtml(edn):edn, cnt:meta[1], copy:copy?'<small class="ec-copyline">'+copy+'</small>':"", team:f.leadSigned===true, trust:on?heldCatalogTrust():"", print:on?heldCatalogPrint():"", extra:extraFor(f.id,on)+adoptFor(f.id,on,f.leadSigned===true),
        lockHtml:share.lockHtml, teamHtml:share.teamHtml })};
    });
    /* THE CATALOG IN USE ALWAYS HAS A ROW, even where no file in the folder is it: a browser's
       import, a copy loaded from elsewhere, or a desk whose catalog was applied before the store
       existed. What is APPLIED decides rather than what is stored, because "no catalog" over two
       hundred visible cards is worse than useless. A colleague's file worked from is its own row. */
    if((held||catalogLoaded()||(cards||[]).length) && onAt<0 && deskOn<0){
      const share=rowShareParts(heldId,held&&held.pin,content);
      tops.unshift({id:heldId, sha:String(held&&held.pin||""), on:true, html:ecRowHtml({ name:shownCatalogName(catalogFileName()),
        loaded:true, newer:false, ed:loadedEdnHtml(""), cnt:loadedMeta("",true)[1], team:!!(share && share.team), trust:heldCatalogTrust(), print:heldCatalogPrint(), extra:mineLine+adoptFor(heldId,true,false),
        lockHtml:share.lockHtml, teamHtml:share.teamHtml })});
    }
    /* Under the catalog each grew from: the row in use, else the edition it grew from, else the newest of that catalog.
       The rest stand at the foot. */
    const under=tops.map(()=>[]), alone=[], named=new Map(), nested=[];
    desks.forEach(f=>{ const n=deskName(f); named.set(n,(named.get(n)||0)+1); });
    desks.forEach((f,i)=>{
      const g=f.grew, on=i===deskOn, stamp=catalogStamp(f.edition,f.mtime,f.rev);
      const of=g ? tops.map((x,k)=>k).filter(k=>!!tops[k].id && tops[k].id===g.id) : [];
      const p=[of.find(k=>tops[k].on), of.find(k=>tops[k].sha===g.sha), of[0]].find(k=>k!=null);
      const split=on ? loadedMeta(stamp,true) : p!=null ? [esc(stamp),""] : ecMeta(stamp,f,true);
      const meta=(!on && p==null && !g) ? [split[0], esc(t("A catalog of its own"))+(split[1]?" · "+split[1]:"")] : split;
      (p!=null?under[p]:alone).push(ecDeskRowHtml(f,{at:i, nested:p!=null, loaded:on, tint:p!=null && !!tops[p].on, ed:meta[0], cnt:meta[1], extra:extraFor(f.id,on),
        twin:named.get(deskName(f))>1 ? deskKey(f).slice(0,4) : ""}));
      if(p!=null && !on) nested.push(i);
    });
    ecKeyBubClose();
    closeTeamBubble("ePrivateBubble");
    const rows=ecGroupedRows(tops,under,alone,parts.asideRows,parts.grouped || !!(content && content.team), !!(content && content.team)); /* the headings stand wherever the desk is on a team */
    box.innerHTML=rows.length?rows.join(""):ecEmptyHtml();
    const take=box.querySelector("button[data-ec-import]"), dirBtn=box.querySelector("button[data-ec-folder]");
    if(take) take.onclick=importCatalogHere;
    if(dirBtn) dirBtn.onclick=()=>eOpenCatalogFolder();
    markCutText(box);
    wireEcKeys(box);
    box.querySelectorAll("input[data-ec-private]").forEach(sw=>{
      sw.onchange=()=>{
        const id=sw.getAttribute("data-ec-private")||"";
        const want=!!sw.checked;
        sw.disabled=true;
        markCatalogPrivate(id,want).then(next=>{
          if(!box.isConnected) return;
          paintCatPrivate();
          const nowPriv=!!(next && (next.private||[]).indexOf(id)>=0);
          paintCatalogList().then(()=>{ openPrivateBubble(id,nowPriv); });
        },()=>{ if(sw.isConnected) sw.disabled=false; });
      };
    });
    // A hanging row's line says what that desk changed, once both files have been read.
    nested.forEach(i=>deskChangeWords(desks[i],deskBase(desks[i],files,held)).then(words=>{
      const row=box.querySelector('[data-ec-desk="'+i+'"]'), meta=row && row.querySelector(".ec-meta");
      if(meta && words && words.length){
        const stamp=catalogStamp(desks[i].edition,desks[i].mtime,desks[i].rev);
        meta.innerHTML='<span class="ec-edn"></span><span class="ec-sep"> · </span><span class="ec-cnt"></span>';
        meta.querySelector(".ec-edn").textContent=stamp;
        meta.querySelector(".ec-cnt").textContent=words.join(" · ");
      }
    }));
    box.querySelectorAll("button[data-ec-look]").forEach(b=>{
      const f=desks[+b.getAttribute("data-ec-look")];
      b.onclick=()=>lookAtDesk(f,files,held);
    });
    /* Each file's key arrives when its check does; the loaded row keeps the state the desk holds,
       which the recheck above keeps current, and takes only the key's name from its file. */
    files.forEach((f,i)=>ecFileTrust(f).then(r=>{
      const row=Array.from(box.querySelectorAll(".ec-row")).find(x=>x.getAttribute("data-ec-file")===f.name);
      const sig=row && row.querySelector(".ec-sig");
      if(!sig) return;
      sig.insertAdjacentHTML("beforebegin",ecSigHtml(i===onAt?heldCatalogTrust():r.state,i===onAt?heldCatalogPrint():r.print,f.leadSigned===true));
      sig.remove();
      wireEcKeys(row);
    }));
    box.querySelectorAll("button[data-ec-load]").forEach(b=>{
      b.onclick=()=>loadCatalogFromFolder(b.getAttribute("data-ec-load"),
                                          +b.getAttribute("data-ec-at")||0);
    });
    const out=box.querySelector("button[data-ec-eject]");
    if(out) out.onclick=ejectCatalog;
    box.querySelectorAll("button[data-ec-restore]").forEach(b=>{
      const r=asideShown[+b.getAttribute("data-ec-restore")];
      b.onclick=()=>putBackInUse(r,asideTitle(r));
    });
    /* Wired here rather than in the Library, because the row is painted after that dialog has
       finished wiring itself: the host answers the folder asynchronously. */
    const exp=box.querySelector("button[data-ec-export]");
    if(exp) exp.onclick=()=>exportCatalog();
    const dir=box.querySelector("[data-ec-open]");
    if(dir) wireFolderLink(dir);
  },()=>{ listFetchingContent=false; });
}
/* LOOK, from a colleague's row: the panel stands where the Library was, and its way out goes back to the Library. */
function lookAtDesk(f,files,held){
  const base=deskBase(f,files,held);
  const name=shownCatalogName(catalogNameOfFile(!base ? f.name : base.held ? catalogFileName() : base.file.name));
  openDeskLook(f,base,name,()=>{ closeModal(); hooks.openManage(); });
}
/* A CATALOG SIGNED BY A KEY OTHER THAN THE TEAM LEAD'S says whose key it is, once its signature has
   verified under the key the ring names for it: the key is named by the print of that public, never by the
   file's keyId, which any writer of the share chooses. The ring only names the key here and trusts nothing,
   the desk's state being the pinned lead's (catalog-trust.js), so the line takes the place of the state's own,
   which could only say less. A desk with no lead pinned has nobody to compare it with. */
function noteForeignSigner(c,wrap,place){
  const doc=catalogDocOf(c), sig=doc&&doc.sig, kid=sig&&sig.keyId ? String(sig.keyId) : "";
  if(!kid) return;
  Promise.all([catalogTrust(c), eCatalogRing().then(text=>v2RingRead(text).ring).catch(()=>null), leadsNow()])
    .then(([state,ring,leads])=>{
      const prints=leads.map(x=>x&&x.print).filter(Boolean);
      const forCat=ring&&ring[String(c.id||"")];
      const pub=forCat&&typeof forCat==="object" ? String(forCat[kid]||"") : "";
      if(state===V2_SIG_VALID || !prints.length || !/^[0-9a-f]{64}$/.test(pub)) return;
      return v2SigState(doc,ring).then(named=>named===V2_SIG_VALID ? keyPrintOf(pub) : "").then(print=>{
        if(!print || prints.indexOf(print)>=0 || !wrap.isConnected || wrap.querySelector(".ec-signer")) return;
        const line=t("This file is signed with the key {KEY}, which is not the team lead's.").split("{KEY}").join(leadKeyText(print));
        wrap.querySelectorAll(".ec-trust").forEach(n=>n.remove());
        (wrap.querySelector(".ec-holds")||wrap.querySelector(".tour-actions")).insertAdjacentHTML("beforebegin",
          '<p class="ec-signer">'+esc(line)+'</p>');
        if(place) place();
      });
    }).catch(()=>{});
}
/* Whether the floor kept under the stored catalog's signing key reaches this catalog: the same key id, or either unrecorded. */
function heldKeyCovers(c){
  const doc=catalogDocOf(c), kid=doc&&doc.sig&&doc.sig.keyId ? String(doc.sig.keyId) : "", held=heldCatalogSigner();
  return !held || !kid || held===kid;
}
/* Whether this catalog is under the key the held catalog verified under: the held answer valid, and the same key id. */
function underHeldKey(c){
  const doc=catalogDocOf(c), kid=doc&&doc.sig&&doc.sig.keyId ? String(doc.sig.keyId) : "", held=heldCatalogSigner();
  return heldCatalogTrust()===V2_SIG_VALID && !!held && kid===held;
}
/* An offer that said "older" or "updated" for a file whose own signature then failed says it plainly instead. A lower rev
   (`lower`) keeps saying it is older, by its own edition number and no more (review 16's finding 6). */
function offerPlainly(wrap,lower){
  const warn=wrap.querySelector(".ec-warn"), title=wrap.querySelector("#ecTitle"), no=wrap.querySelector("#ecNo"), yes=wrap.querySelector("#ecYes");
  if(warn && lower) warn.textContent=t("By its own edition number, this file is older than the catalog in use on this desk.");
  else if(warn) warn.remove();
  if(title) title.textContent=t("Replace catalog?");
  if(no) no.textContent=t("Keep current");
  if(yes) yes.textContent=t("Load it");
}
/* The edition beside the offered catalog's name: its rev, and the dated edition after it in the bubble's own dim, smaller
   type (.ec-ed); a catalog with no rev shows its dated edition plainly; one with neither, nothing. */
function offerEditionHtml(name){
  if(name.r==null) return name.e ? ' · '+esc(name.e) : '';
  return ' · '+esc(t("rev {R}").split("{R}").join(String(name.r)))+(name.e ? ' <span class="ec-ed">'+esc(name.e)+'</span>' : '');
}
/* Every channel ends here: same guards, same wording, same promise about what is kept.
   Returns whether anything was actually put on screen, which is how an explicit check
   knows to say the file matched. */
let offerStanding=null, offerShown=null;
const offeredNotified = new Set();
const listingNotified = new Set();
/* A BUBBLE HANGING FROM THE TOP BAR'S CATALOG NAME, never a window: the desk stays usable under it,
   and a click anywhere else leaves it standing until it is answered. */
function eOfferCatalogDialog(c,src){
  const sig=eCatalogSignature(c);
  /* Silent when the file is already what is loaded. Offered when nothing is loaded, and
     also when something different is loaded - editing the file, or importing another
     catalog, both surface here rather than being applied behind the user's back. */
  const active=storedCatalog();
  if(active && eCatalogSignature(active)===sig) return false;
  /* A stored catalog is a floor for its own id under its own signing key, while this desk has
     verified it or has not yet recorded an answer: a lower rev of it is not offered unless the agent
     asked, and a file the agent opened is offered whatever its rev, the warning below saying when it is older. Another
     key, or a catalog that did not verify, is no floor, so accepting one catalog never locks out the
     next. An equal rev with other content is still offered, and the file's date does not decide. */
  const revOlder=!!active && String(c&&c.id||"")!=="" && String(c.id)===String(active.id||"") && (+c.rev<(+active.rev||0));
  if(revOlder && !src.asked && heldKeyCovers(c) && (heldCatalogTrust()==="" || heldCatalogTrust()===V2_SIG_VALID)) return false;
  /* A refusal is remembered so boot does not nag, but ASKING outranks it: an explicit check
     that answered "already have it" about a file you declined would simply be untrue. */
  if(!src.force && src.refusedKey && nsGet(src.refusedKey)===sig){ leaveWaiting(c,src,active); return false; }
  catalogTrust(c);
  /* A CATALOG SOMEBODY CHOSE LOADS AT ONCE ON AN EMPTY DESK: nothing is put down, so there is
     nothing to ask. Over a loaded catalog the question stands. */
  if(src.direct && !active){
    // A file somebody chose takes the place of one found and left standing, as below.
    if(src.asked && offerStanding) offerStanding(); /* plant:direct-takes-place */
    whenTrusted(c).then(()=>src.accept(sig));
    return true;
  }
  /* NOT OVER THE LIBRARY, and only a file somebody pointed at gets past this. That screen lists
     every catalog in the folder, marks the one loaded and offers Load on each row, so a question
     about the folder argues with a person already looking at the answer. Ruled 2026-09-17. */
  if(!src.asked && document.getElementById("mgCatList")){
    paintCatalogList();
    if(typeof document!=="undefined" && typeof document.hasFocus==="function" && document.hasFocus()) return false;
  }
  /* One bubble at a time. A file somebody chose takes the place of one found and left standing,
     since that is the question they are waiting on; anything found waits behind the one up. */
  if(document.getElementById("eCatalogOffer")){
    if(!src.asked || !offerStanding) return false;
    offerStanding();
  }
  const replacing=!!active;
  const updating=isCatalogUpdate(c,active);
  /* OLDER IS A LOWER REV UNDER THE KEY THE HELD CATALOG VERIFIED UNDER, and only then do the title, the warning and the
     answers say so. THE UPDATE'S WORDS ARE FOR A FILE VERIFIED UNDER THAT SAME KEY, a higher rev or the same one.
     Unsigned or unverified is offered plainly at any rev, and the offer is still made; a lower rev of it says it is older
     by its own edition number (olderSaid, below). An earlier date under that same key keeps its own sentence. */
  const sameKey=updating && underHeldKey(c), settled=trustSettled(c);
  const verifiedHere=settled==="" || settled===V2_SIG_VALID;
  const datedEarlier=!!active && catalogEditionOlder(c.version, active.version);
  const revHigher=!!active && String(c&&c.id||"")!=="" && String(c.id)===String(active.id||"") && (+c.rev>(+active.rev||0));
  const olderSure=revOlder && sameKey && verifiedHere;
  /* A LOWER REV NOT KNOWN FOR SURE (review 16's finding 6; Claude alpha's ruling: an unverified lower revision gets the older-edition
     sentence): unsigned, its own signature failing, another key's, or the catalog in use not verified. It is still offered plainly, the
     title and the answers as above, and says what its own number says, older, and no more (Claudette's words, 2026-11-15). */
  const olderSaid=updating && revOlder && !olderSure; /* plant:older-said */
  const updateSure=revHigher && sameKey && verifiedHere && !datedEarlier;
  const plain=updating && !olderSure && !updateSure && (
    (revOlder || !sameKey) && (revOlder || datedEarlier) || revHigher && !sameKey || revHigher && !verifiedHere && !datedEarlier
    || !revHigher && !(sameKey && verifiedHere) && !datedEarlier);
  const older=updating && !olderSure && !plain && datedEarlier;
  // What the edition changes stands where the counts would, which an update leaves equal so often.
  const changes=updating ? editionChanges(active,c,pack) : null;
  const changeHtml=changes ? editionOfferHtml(c,active,changes) : "";
  // A NEW EDITION OF THE CATALOG IN USE: it waits at the name, and its load marks what it brought.
  let fresh=updating && !older && !olderSure && !plain, ed=fresh ? editionNameOf(c) : null;
  const n=(c.cards||[]).length,
        i=catalogIntentCount(c),
        k=Object.keys(c.categories||{}).length;
  const trustHtml=line=>line?'<p class="ec-trust">'+esc(line)+'</p>':'';
  const wrap=document.createElement("div");
  wrap.className="bub bub-ask e-offer";
  wrap.id="eCatalogOffer";
  wrap.setAttribute("role","dialog");
  wrap.setAttribute("aria-labelledby","ecTitle");
  wrap.innerHTML=
    /* REPLACING IS THE MIRROR OF LOADING, ruled 2026-09-17: one catalog is being put down and
       another taken up, which the question asks and no sentence beneath it can improve on. The
       two editions of ONE catalog keep their sentence: what is at stake there is what happens to
       this desk's own work, which the screen cannot show. */
    '<h3 id="ecTitle">'+esc(t(olderSure||older?"Older catalog file found":updating && !plain?"Updated catalog file found"
        :replacing?"Replace catalog?":"Load catalog file?"))+'</h3>'
    +(olderSure
        ? '<p class="ec-warn">'+esc(t("This edition is older than the one in use on this desk, so some of its replies may be out of date."))+'</p>'
        : olderSaid
        ? '<p class="ec-warn">'+esc(t("By its own edition number, this file is older than the catalog in use on this desk."))+'</p>'
        : '')
    +(updating && !olderSure && !plain
        ? '<p class="ec-sub">'+esc(t(older
            ? "This file is an earlier edition than the one loaded now."
            : "This catalog has changed since it was loaded."))+'</p>'
        : '')
    // Name and edition on one line, counts on the next: WHICH catalog, then how big it is.
    +'<div class="ec-what"><b>'+esc(catalogNameOfFile(String(src.file||""))||t("Catalog"))+'</b>'
    +offerEditionHtml(editionNameOf(c))
    +(updating && editionLabel(editionNameOf(active)) && editionLabel(editionNameOf(active))!==editionLabel(editionNameOf(c))
        ? '<div class="ec-counts">'+esc(editionSaid(editionNameOf(active),t("You have rev {R}."),t("You have {E}.")))+'</div>'
        : '')
    /* A single text node, which the sweep cannot reach inside: the line is built from counted
       noun phrases and the key carries only their order. */
    +(changeHtml ? '' : '<div class="ec-counts">'
    +catalogCountsLine("{CARDS} · {MACROS} · {INTENTS} · {CATEGORIES}",
       n, catalogMacroCount(c), i, k)
    +'</div>')+'</div>'
    +changeHtml
    /* The filename is an element, so this paragraph is not a leaf and the sweep would skip
       it - each half is translated where it is written, and the <code> stays between them. */
    +'<p class="ec-sub">'+src.foundHtml
    +(updating?' '+esc(t("Your own cards and edits are kept.")):'')+'</p>'
    +(src.offTeam?'<p class="ec-roster">'+esc(t("This file comes from outside the team."))+'</p>':'')
    +trustHtml(trustOfferLine(trustSettled(c),updating))
    // Only a file nobody asked for, which may arrive mid-chat: the promise that the chat can go on.
    +(fresh && !src.asked ? '<p class="ec-holds">'+esc(t("This desk carries on as it is until the update is loaded."))+'</p>' : '')
    +'<div class="tour-actions">'
    +'<button type="button" class="btn" id="ecNo">'+esc(t(olderSure?"Keep the newer one":replacing && !fresh?"Keep current":"Not now"))+'</button>'
    +'<button type="button" class="btn primary" id="ecYes">'+esc(t(olderSure?"Open the older edition":older?"Load it anyway":updating && !plain?"Load the new edition":replacing?"Load it":"Load catalog file"))+'</button>'
    +'</div>';
  cutLeaves();
  if(fresh){ edWaiting={c:c, src:src}; paintCatWaiting(); }
  const arriving=fresh && !src.asked && !src.reopened;
  if(arriving) arriveAtName(wrap);
  document.body.appendChild(wrap);
  if(arriving && lsGet("eNotifyEditionOff")!=="1"){
    catalogTrust(c).then(state=>{
      if(state===V2_SIG_VALID){
        eCatalogLeads().then(leads=>{
          if(!leads || !leads.length) return;
          const sig=eCatalogSignature(c);
          if(!sig || offeredNotified.has(sig)) return;
          offeredNotified.add(sig);
          const tLeads=teamLeads().filter(l=>l&&!l.removed);
          const print=trustPrint(c);
          const matchLead=tLeads.find(l=>l&&l.print===print);
          const leadName=(matchLead&&matchLead.lead)||(tLeads[0]&&tLeads[0].lead)||"";
          const catName=catalogNameOfFile(String((src&&src.file)||""))||t("Catalog");
          const ed=editionNameOf(c);
          const edStr=(c.edition!=null&&c.edition!=="")?String(c.edition):String(ed.e||"");
          /* No name for the lead: the copywriter's nameless title, never a stand-in name inside the named one. */
          const title=leadName?t("{LEAD} published a new edition").split("{LEAD}").join(leadName):t("The team's lead published a new edition");
          const body=edStr
            ? t("{CATALOG}, edition {EDITION}. Nothing is loaded until it is looked at.")
                .split("{CATALOG}").join(catName).split("{EDITION}").join(edStr)
            : t("{CATALOG}. Nothing is loaded until it is looked at.")
                .split("{CATALOG}").join(catName);
          eNotify({ title, body, target: "offer" });
        });
      }
    });
  }
  // Placed against the indicator, and again on a resize, since it may outlive one.
  const place=()=>{
    const at=document.getElementById("catNow"), r=at && at.getBoundingClientRect();
    /* A LONG LIST SCROLLS INSIDE THE BUBBLE, so the bubble still hangs below the name rather than beside it,
       and ends above the round buttons: 10 is bubble.js's gap below a target, 76 the buttons' row with the
       same gap over it (bottom 22, height 44), and one more for its strict test. */
    const box=wrap.querySelector(".ec-change");
    if(box){
      box.style.maxHeight="";
      const over=(r && r.width) ? wrap.offsetHeight-(innerHeight-Math.ceil(r.bottom)-87) : 0;
      if(over>0) box.style.maxHeight=Math.max(96,box.offsetHeight-over)+"px";
    }
    placeBubble(wrap, (r && r.width) ? {top:r.top, left:r.left, width:r.width, height:r.height}
      : {top:0, left:innerWidth-24, width:0, height:40}, {width:340});
  };
  place();
  addEventListener("resize",place);
  // A verification still running when the bubble opened adds its line once it has an answer.
  if(!wrap.querySelector(".ec-trust")) catalogTrust(c).then(state=>{
    const line=trustOfferLine(state,updating);
    if(!line || !wrap.isConnected || wrap.querySelector(".ec-trust") || wrap.querySelector(".ec-signer")) return;
    (wrap.querySelector(".ec-holds")||wrap.querySelector(".tour-actions")).insertAdjacentHTML("beforebegin",trustHtml(line));
    place();
  });
  noteForeignSigner(c,wrap,place);
  /* A signature still unread is taken on trust. When it fails, the offer becomes a replacement:
     the words, the waiting dot and the edition load all drop, and the file is still offered. */
  const latePlain=olderSure || updateSure || (sameKey && verifiedHere && !revHigher && !older && !plain);
  let claimed=latePlain && !settled;
  const turnPlain=()=>{
    claimed=false;
    offerPlainly(wrap,revOlder);
    const holdsLine=wrap.querySelector(".ec-holds");
    if(holdsLine) holdsLine.remove();
    fresh=false;
    if(edWaiting && edWaiting.c===c){ edWaiting=null; paintCatWaiting(); }
    place();
  };
  if(claimed) catalogTrust(c).then(state=>{
    if(state!==V2_SIG_VALID && wrap.isConnected && claimed) turnPlain();
  });
  const close=()=>{ removeEventListener("resize",place); dismissNode(wrap); if(offerStanding===close) offerStanding=null; if(offerShown&&offerShown.close===close) offerShown=null; };
  offerStanding=close;
  if(src.fromList) offerShown={c:c, src:src, close:close};
  /* Escape answers nothing and records no refusal, so a stray press only postpones the question
     to the next launch; it is the bubble's own key, and only while the keyboard is inside it. */
  wrap.addEventListener("keydown",e=>{
    if(e.key!=="Escape") return;
    e.preventDefault(); e.stopPropagation();
    close();
  });
  /* ANSWERED, SO DOWN BEFORE THE DESK STARTS AGAIN, whatever the load then does: the start in place
     keeps the page, and the tour steps behind any question it finds standing (tour.js).
     After the signature has been read, or its wait is over, so the state stored is this file's. */
  let taking=false;
  wrap.querySelector("#ecYes").onclick=()=>{
    if(taking) return;
    taking=true;
    whenTrusted(c).then(state=>{
      taking=false;
      /* A Yes given to words that called the file verified loads only a file that is: otherwise the words turn plain, the
         question stands, and a second Yes loads it as a plain replacement. */
      if(claimed && state!==V2_SIG_VALID && wrap.isConnected){ turnPlain(); return; } /* plant:offer-yes-valid */
      close(); acceptOffer(c,sig,src,fresh ? {held:active, changes:changes, name:ed} : null);
    });
  };
  wrap.querySelectorAll("[data-ec-open]").forEach(wireFolderLink);
  wrap.querySelector("#ecNo").onclick=()=>{
    /* The date as well as the signature: the signature says WHAT was refused and the date says
       WHEN, which is what lets a later edition of the same file ask again. */
    if(src.refusedKey){ nsSet(src.refusedKey,sig); nsSet(src.refusedKey+"At",String(Date.now())); }
    close();
  };
  /* THE PANEL STANDS IN FOR THE BUBBLE while it is open: its two answers are the bubble's own, and
     leaving it brings the bubble back, and the Library under it where the offer was made from there. */
  const diff=wrap.querySelector("#ecDiff");
  if(diff) diff.onclick=()=>{
    const library=!!document.getElementById("mgCatList");
    const answer=id=>()=>{ closeModal(); if(library && id==="#ecNo") hooks.openManage(); wrap.hidden=false; wrap.querySelector(id).click(); };
    wrap.hidden=true;
    openEditionPanel({c:c, held:active, changes:changes,
      ed:editionNameOf(c), name:catalogNameOfFile(String(src.file||""))||t("Catalog"),
      keep:answer("#ecNo"), load:answer("#ecYes"),
      taken:()=>repaintEditionRows(wrap,c,active,changes),
      back:()=>{ closeModal(); if(library) hooks.openManage(); wrap.hidden=false; place(); diff.focus(); }});
  };
  // Only an act of somebody's takes the keyboard; a file found at boot leaves it in the search.
  if(src.asked || src.reopened){ const yes=wrap.querySelector("#ecYes"); if(yes) yes.focus(); }
  // The offer takes no focus, so the ear is told where it is.
  if(arriving) editionSay(editionSaid(ed,t("Rev {R} is waiting to be loaded; the offer is under the catalog's name."),
    t("Edition {E} is waiting to be loaded; the offer is under the catalog's name.")));
  return true;
}
/* AN EDITION LOADED: its marks are written into the catalog's layer before the desk starts again, so the first
   paint wears them, and taken back if the load did not land. What it brought is then said once and shown once.
   Whether it landed is read once accept has settled: Import's two routes load after a promise and return it. */
function acceptOffer(c,sig,src,ed){
  const marks=ed ? editionMarksFrom(ed.held,ed.changes,ed.name) : null;
  const was=ed ? keepEditionMarks(c,marks) : null;
  Promise.resolve(src.accept(sig)).then(()=>{
    const now=storedCatalog(), landed=!!now && eCatalogSignature(now)===sig;
    if(ed && !landed) putEditionMarksBack(c,was);
    paintCatWaiting();
    if(!ed || !landed) return;
    const counts=editionCountWords(ed.changes.counts);
    if(counts.length) toast(editionSaid(ed.name,t("Rev {R} loaded: {COUNTS}"),t("Edition {E} loaded: {COUNTS}")).split("{COUNTS}").join(counts.join(", ")));
    if(marks) washEdition(marks);
  });
}
/* The cards the edition changed, washed once where they stand on screen, and its pill arriving. */
function washEdition(marks){
  if(mgReduceMotion()) return;
  requestAnimationFrame(()=>{
    document.querySelectorAll("#list .card[data-id]").forEach(card=>{
      if(!marks.cards[card.getAttribute("data-id")]) return;
      card.querySelectorAll(".txt").forEach(x=>{
        const r=x.getBoundingClientRect();
        if(!r.width || r.bottom<0 || r.top>innerHeight) return;
        const d=document.createElement("div");
        d.className="e-ed-wash";
        d.style.left=r.left+"px"; d.style.top=r.top+"px"; d.style.width=r.width+"px"; d.style.height=r.height+"px";
        document.body.appendChild(d);
        d.addEventListener("animationend",()=>d.remove());
        setTimeout(()=>{ if(d.parentNode) d.remove(); },M_MS.wash*2);
      });
    });
    const pill=document.querySelector("#pills .pill-ed");
    if(pill) pill.animate([{opacity:0, transform:"scale(.8)"},{opacity:1, transform:"none"}],{duration:M_MS.move, easing:E_EASE});
  });
}
/* THE FILE ARRIVING, for an edition nobody asked for: a sheet travels onto the name and goes into its dot, and
   the offer opens once it has landed. Nothing waits on it: the bubble is on the page from the start. */
function arriveAtName(wrap){
  const name=document.querySelector("#catNow .cn-name"), r=name && name.getBoundingClientRect();
  if(mgReduceMotion() || !r || !r.width) return;
  const sheet=document.createElement("div");
  sheet.className="e-ed-sheet";
  sheet.setAttribute("aria-hidden","true");
  sheet.style.left=(r.left+Math.min(r.width,96)/2)+"px"; sheet.style.top=(r.top+r.height/2)+"px";
  document.body.appendChild(sheet);
  wrap.style.animationDelay="var(--m-travel)";
  const gone=()=>{ if(sheet.parentNode) sheet.remove(); };
  sheet.animate([{transform:"translate(60px,-70px) rotate(14deg) scale(1.3)", opacity:0},{opacity:1, offset:.3},{transform:"none", opacity:1}],
    {duration:M_MS.travel, easing:E_SPRING}).onfinish=()=>{
      sheet.animate([{transform:"none", opacity:1},{transform:"scale(.2)", opacity:0}],{duration:M_MS.move, easing:E_EASE, fill:"forwards"}).onfinish=gone;
    };
  setTimeout(gone,(M_MS.travel+M_MS.move)*3);
  const dot=document.querySelector("#catNow .cn-dot");
  if(dot) dot.animate([{transform:"scale(0)"},{transform:"scale(1.6)"},{transform:"none"}],
    {duration:M_MS.celebrate, delay:M_MS.travel, easing:E_EASE, fill:"backwards"});
}
/* AN UPDATE LEFT WAITING, by Not now, by Escape, or by a refusal remembered from before: the name on the band wears a
   dot and opens that offer again, forced past the refusal because opening it is asking. Only while it is still an
   edition of the catalog in use that is not the one loaded; otherwise the name is inert again. */
let edWaiting=null;
function leaveWaiting(c,src,active){
  if(!isCatalogUpdate(c,active) || catalogEditionOlder(c.version,active.version)) return;
  // The same edition already waiting keeps the route it came by.
  if(!edWaiting || eCatalogSignature(edWaiting.c)!==eCatalogSignature(c)) edWaiting={c:c, src:src};
  paintCatWaiting();
}
function paintCatWaiting(){
  const el=document.getElementById("catNow");
  if(!el) return;
  const held=storedCatalog();
  if(edWaiting && !(isCatalogUpdate(edWaiting.c,held) && eCatalogSignature(edWaiting.c)!==eCatalogSignature(held)
    && !catalogEditionOlder(edWaiting.c.version,held.version))) edWaiting=null;
  let dot=el.querySelector(".cn-dot");
  el.classList.toggle("is-waiting",!!edWaiting);
  if(!edWaiting){
    if(dot) dot.remove();
    ["role","tabindex","title","aria-label"].forEach(a=>el.removeAttribute(a));
    el.onclick=el.onkeydown=null;
    return;
  }
  if(!dot){ dot=document.createElement("span"); dot.className="cn-dot"; dot.setAttribute("aria-hidden","true"); el.insertBefore(dot,el.firstChild); }
  const words=editionSaid(editionNameOf(edWaiting.c),t("Show rev {R}, waiting to be loaded"),t("Show edition {E}, waiting to be loaded"));
  el.setAttribute("role","button");
  el.setAttribute("tabindex","0");
  el.setAttribute("title",words);
  el.setAttribute("aria-label",words);
  el.onclick=reopenWaiting;
  el.onkeydown=e=>{ if(e.key!=="Enter" && (e.key!==" " || !focusRingOn(el))) return; e.preventDefault(); e.stopPropagation(); if(!e.repeat) reopenWaiting(); };
}
function reopenWaiting(){
  const w=edWaiting, up=document.getElementById("eCatalogOffer");
  if(!w) return;
  if(up && !up.classList.contains("e-gone")){ const yes=up.querySelector("#ecYes"); if(yes) yes.focus(); return; }
  eOfferCatalogDialog(w.c,Object.assign({},w.src,{force:true, reopened:true}));
}
/* THE FILE DIALOG'S CATALOG, asked about in the same bubble as every other route. */
function eOfferPickedCatalog(c,name,accept,offTeam){
  const shown=eOfferCatalogDialog(c,{file:name, foundHtml:eFoundHtml(name,""), force:true, asked:true,
    direct:!offTeam, offTeam:!!offTeam, accept:()=>accept()});
  if(!shown) toastIfSameCatalog(c);
}
/* A catalog no route named a file for is unnamed, in the interface's language. */
function shownCatalogName(n){ return n || t("Unnamed catalog"); }
/* THE TOP BAR SAYS WHICH CATALOG IS LOADED, and nothing else: inert, and no replacement for the
   Library. What is applied decides, as in the Library's list. */
function paintCatNow(){
  const el=document.getElementById("catNow");
  if(!el) return;
  // The file's name, extension and all, so the file is known again among the person's own.
  const shown=catalogFileName();
  const own=el.querySelector(".cn-name"), none=el.querySelector(".cn-none");
  if(own){ own.textContent=shown; own.hidden=!shown; if(shown) markCut(own); }
  // The sweep translates from the English it finds recorded here, so a language switch follows.
  if(none){ const key=(storedCatalog()||catalogLoaded())?"Unnamed catalog":"No catalog loaded";
    none.setAttribute("data-i18n-text",key); none.textContent=t(key); none.hidden=!!shown; }
}
/* Dim lock after the catalog's name in the bar when the catalog in use is marked Private on a team. */
function paintCatPrivate(){
  const el=document.getElementById("catNow");
  if(!el) return;
  const held=storedCatalog(), id=held&&held.id?String(held.id):"", content=teamContentNow();
  let shown=false;
  shown=!!(content && content.team && id && !isTeamCatalogPin(held&&held.pin,content) && (content.private||[]).indexOf(id)>=0); /* plant:bar-private-lock */
  let lock=el.querySelector(".cn-lock");
  el.classList.toggle("is-private",shown);
  if(!shown){ if(lock) lock.remove(); return; }
  const word=t("Private");
  if(!lock){
    lock=document.createElement("span");
    lock.className="cn-lock";
    lock.setAttribute("role","img");
    lock.innerHTML=ICON_LOCK;
    const none=el.querySelector(".cn-none");
    if(none && none.parentNode===el) el.insertBefore(lock,none);
    else el.appendChild(lock);
  }
  lock.setAttribute("data-i18n-title","Private");
  lock.setAttribute("data-i18n-aria-label","Private");
  lock.setAttribute("title",word);
  lock.setAttribute("aria-label",word);
}
onContentChanged(()=>{
  paintCatPrivate();
  if(!listFetchingContent && typeof document!=="undefined" && document.getElementById("mgCatList")) paintCatalogList();
});

/* The watched file. Silent at boot and only while the browser still holds permission:
   re-granting needs a user gesture, which is what `interactive` supplies. The stored edit
   time is a skip, not the answer - the signature decides whether anything really changed. */
let pendingWatch=null;
function replayPendingWatch(){
  const iv=pendingWatch; pendingWatch=null;
  if(iv!==null) eCheckWatchedFile(iv);
}
function eCheckWatchedFile(interactive){
  if(doorHolds()){ pendingWatch=pendingWatch===null?!!interactive:(pendingWatch||!!interactive); whenDoorLowers(replayPendingWatch); return; } /* plant:offer-watch-door */
  if(!eWatchSupported()) return;
  if(document.getElementById("eCatalogOffer")) return;
  eWatchGet().then(h=>{
    if(!h){ if(interactive) toast(t("No catalog file is being watched.")); return null; }
    const q=h.queryPermission?h.queryPermission({mode:"read"}):"granted";
    return Promise.resolve(q).then(state=>{
      if(state==="granted") return h;
      if(!interactive) return null;
      return h.requestPermission({mode:"read"}).then(v=>v==="granted"?h:null);
    }).then(ok=>{
      if(!ok){ if(interactive) toast(t("Etiuda needs permission to read that file again.")); return null; }
      return ok.getFile().then(f=>{
        const seen=nsGet("WatchSeen");
        if(!interactive && seen && String(f.lastModified||0)===seen) return null;
        nsSet("WatchSeen",String(f.lastModified||0));
        return f.text().then(text=>{
          let c=null;
          try{ c=parseCatalogFile(text); }
          catch(e){ if(interactive) toastRefusal(e&&e.needsEngine ? eNeedsNewerLine(e.needsEngine) : t("That is not a catalog file Etiuda can read.")); return null; }
          const shown=eOfferCatalogDialog(c,{
            /* No folder: this file was PICKED, so it may sit anywhere, and naming the catalog
               folder beside it would say it came from there. */
            file:eWatchName()||f.name, foundHtml:eFoundHtml(eWatchName()||f.name,""),
            refusedKey:"WatchNo", force:!!interactive, asked:!!interactive,
            accept:()=>activateCatalog(c,{from:eWatchName()||f.name})
          });
          if(!shown && interactive) toastIfSameCatalog(c);
          return null;
        });
      });
    });
  }).catch(()=>{ if(interactive) toastRefusal(t("Could not read the watched file.")); });
}
/* The third channel into the dialog above, spec 11.5: the desktop host watches the file beside
   Etiuda and hands over its text when it changes. The picker channel cannot serve here - there
   is no handle and no permission to re-grant - but the promise is the same one, so an edit
   surfaces as an offer rather than replacing what somebody is working in. */
/* THE FOLDER'S LISTING, sent by the shell at boot and whenever a file in it changes place, id, edition or hash, and what
   it means is decided here, from the catalog in use: it was RENAMED (the same id and the same signed bytes, its pin,
   under a name the folder now holds once and the old name gone, so a copy beside it is not followed), a HIGHER EDITION
   of it sits under another name (offered, whatever the file's date), or a SUCCESSOR grew from it or from this desk's own
   file of it and is valid under the ring (offered). A colleague's file is never any of these, and a file with no ring
   line is never a successor. */
/* The pin the listing carries for an edition: sha256 of its signed bytes, the same string the shell sends as sha. */
function offerPin(c){
  const doc=catalogDocOf(c);
  if(!doc) return (c && typeof c.pin==="string") ? c.pin : "";
  try{ return "sha256:"+sha256Hex(v2SignedBytes(doc)); }
  catch(e){ return (c && typeof c.pin==="string") ? c.pin : ""; }
}
/* Whether the listing still holds the edition an offer names: that file's name, or the same id and the same pin
   under another name. A colleague's file and a built-in file do not count. */
function listingHolds(c, file, files){
  const name=String(file||""), id=String(c&&c.id||""), pin=offerPin(c);
  return (files||[]).some(f=>{
    if(!f || f.desk || f.builtIn) return false;
    if(name && f.name===name) return true;
    return !!(id && pin && String(f.id||"")===id && f.sha===pin);
  });
}
/* An offer that came from the catalog folder, and the waiting dot beside the name, go when that edition leaves
   the listing. A file pointed at outside the folder is left as it stands. */
function dropOffersLeft(all){
  const files=(all||[]).filter(f=>f && !f.desk && !f.builtIn);
  if(offerShown && offerShown.src && offerShown.src.fromList && !listingHolds(offerShown.c, offerShown.src.file, files)){
    const close=offerShown.close;
    offerShown=null;
    if(typeof close==="function") close();
  }
  if(edWaiting && edWaiting.src && edWaiting.src.fromList && !listingHolds(edWaiting.c, edWaiting.src.file, files)){
    edWaiting=null;
    paintCatWaiting();
  }
}
/* ---- THE TEAM TOOK UP THIS DESK'S OWN CATALOG (board 1015). The shell hands the trusted team file's entries naming this desk; the
   page matches each `original`, the SHA-256 of a desk file's own id, against the files this desk wrote: the one of the catalog in
   use and those of the catalogs set aside. Told once, in a bubble at the catalog's name; the choice stays open in the Library. ---- */
const ADOPT_REFUSED="The catalog in use could not be set aside safely, so nothing has changed. It can be tried again.";
function adoptedMatches(list,me,held,looseId,aside){
  if(!me || !me.id) return [];
  const own=[];
  if(held && held.id) own.push({fileId:branchFileId(me,held), current:true, aside:""});
  else if(looseId) own.push({fileId:branchFileId(me,{id:looseId}), current:true, aside:""});
  (aside||[]).forEach(r=>own.push({fileId:branchFileId(me,{id:r.id}), current:false, aside:String(r.id)}));
  const hashOf=id=>sha256Hex(new TextEncoder().encode(String(id)));
  const out=[];
  (list||[]).forEach(a=>{
    if(!a || a.desk!==me.id || out.some(m=>m.catalog===a.catalog)) return;
    const o=own.find(x=>hashOf(x.fileId)===a.original); /* plant:adopted-original */
    if(o) out.push({catalog:String(a.catalog), fileId:o.fileId, current:o.current, aside:o.aside});
  });
  return out;
}
/* The team catalog's own row in the listing: the lead's signature found by the shell, never a file that merely carries the id. */
function adoptedRow(m,files){
  return (files||[]).find(f=>!!f && f.id===m.catalog && !f.desk && !f.builtIn && f.leadSigned===true) || null;
}
function adoptedSeen(){
  try{
    const v=JSON.parse(lsGet(E_ADOPTED_KEY)||"{}");
    return (v && typeof v==="object" && !Array.isArray(v)) ? v : {};
  }catch(e){ return {}; }
}
/* `at` is when the team catalog first arrived here, kept from the first mark; `done` that the bubble was answered. */
function adoptedMark(id,done){
  const all=adoptedSeen(), was=all[id]||{};
  all[id]={at:+was.at||Date.now(), done:!!(was.done||done)};
  return lsSet(E_ADOPTED_KEY,JSON.stringify(all));
}
function adoptedArrived(matches,files){
  const seen=adoptedSeen();
  matches.forEach(m=>{ if(!seen[m.catalog] && adoptedRow(m,files)) adoptedMark(m.catalog,false); });
}
/* The one to tell: arrived, and never answered. */
function adoptedDue(matches,files,seen){
  return (matches||[]).find(m=>{
    if(!adoptedRow(m,files)) return false;
    const s=seen[m.catalog];
    return !(s && s.done); /* plant:adopted-seen */
  }) || null;
}
function adoptedLead(){
  const tl=teamLeads().filter(l=>l&&!l.removed);
  return (tl[0]&&tl[0].lead)||"";
}
function adoptedEdition(row){ return +row.rev>0 ? String(row.rev) : String(row.edition||""); }
function adoptedDate(at){
  return new Date(+at||Date.now()).toLocaleDateString(uiLang()==="pl" ? "pl-PL" : "en-GB",{day:"numeric", month:"long"});
}
/* Each placeholder filled once: TITLE arrives as markup, every other value is escaped here. */
function adoptedFill(line,vals){
  return esc(line).replace(/\{(TITLE|N|LEAD|DATE)\}/g,(x,k)=>k==="TITLE" ? vals.TITLE : esc(String(vals[k]==null?"":vals[k])));
}
function adoptedBubbleHtml(row,lead){
  const vals={TITLE:'<b data-i18n-skip>'+esc(catalogNameOfFile(row.name)||t("Catalog"))+'</b>', N:adoptedEdition(row), LEAD:lead};
  return '<h3 id="ecTitle"><span class="e-adopt-disc">'+ICON_TEAM+'</span>'+esc(t("The team has taken up this catalog"))+'</h3>'
    +'<p class="ec-sub">'+adoptedFill(t(lead
      ? "{LEAD} made {TITLE} a team catalog, edition {N}, so everyone on the team now works from it."
      : "{TITLE} is now a team catalog, edition {N}, so everyone on the team works from it."),vals)+'</p>'
    +'<p class="ec-sub">'+adoptedFill(t("Switch, and the team's edition is the one in use here. Your own {TITLE} stays on this desk, under personal catalogs, whichever you choose."),vals)+'</p>'
    +'<div class="tour-actions">'
    +'<button type="button" class="btn" id="ecNo">'+esc(t("Keep both"))+'</button>'
    +'<button type="button" class="btn primary" id="ecYes">'+esc(t("Switch to the team's"))+'</button></div>';
}
/* SWITCH: the team's file read as the lead signed it, then switchToAdopted, which sets the personal catalog aside first. Anything short
   of that is false, with nothing changed. */
function adoptedSwitch(m,row){
  return Promise.resolve(eReadCatalogFile(row.name,"",false,true)).then(got=>{
    let c=null;
    try{ c=got && got.text ? parseCatalogFile(got.text) : null; }catch(e){ c=null; }
    if(!c || String(c.id||"")!==m.catalog) return false;
    return whenTrusted(c).then(state=>{
      if(state!==V2_SIG_VALID) return false;
      const sig=eCatalogSignature(c), was=lsGet(E_CATALOG_KEY);
      lsSet(E_CATALOG_KEY,sig);
      if(!switchToAdopted(c,{file:row.name, fileAt:+row.mtime||0})){
        if(was==null) lsDel(E_CATALOG_KEY); else lsSet(E_CATALOG_KEY,was);
        return false;
      }
      adoptedMark(m.catalog,true);
      return true;
    });
  }).catch(()=>false);
}
/* THE BUBBLE AT THE CATALOG'S NAME, the offer's shape under its one-at-a-time rule. Keep both, Escape and a press elsewhere are one
   answer; a refused Switch keeps it up with a line. An offer somebody asked for takes its place unanswered. */
let adoptedOpen=false;
function adoptedBubble(m,row){
  if(adoptedOpen || document.getElementById("eCatalogOffer")) return false;
  const wrap=document.createElement("div");
  wrap.className="bub bub-ask e-offer e-adopted";
  wrap.id="eCatalogOffer";
  wrap.setAttribute("role","dialog");
  wrap.setAttribute("aria-labelledby","ecTitle");
  wrap.innerHTML=adoptedBubbleHtml(row,adoptedLead());
  cutLeaves();
  document.body.appendChild(wrap);
  adoptedOpen=true;
  const place=()=>{
    const at=document.getElementById("catNow"), r=at && at.getBoundingClientRect();
    placeBubble(wrap, (r && r.width) ? {top:r.top, left:r.left, width:r.width, height:r.height}
      : {top:0, left:innerWidth-24, width:0, height:40}, {width:340});
  };
  let away=null;
  const close=()=>{
    removeEventListener("resize",place);
    if(away) removeEventListener("pointerdown",away,true);
    dismissNode(wrap);
    adoptedOpen=false;
    if(offerStanding===close) offerStanding=null;
  };
  const keep=()=>{ adoptedMark(m.catalog,true); close(); paintCatalogList(); };
  away=e=>{ if(!wrap.contains(e.target)) keep(); };
  place();
  addEventListener("resize",place);
  addEventListener("pointerdown",away,true);
  offerStanding=close;
  wrap.addEventListener("keydown",e=>{
    if(e.key!=="Escape") return;
    e.preventDefault(); e.stopPropagation();
    keep();
  });
  wrap.querySelector("#ecNo").onclick=keep;
  let taking=false;
  wrap.querySelector("#ecYes").onclick=()=>{
    if(taking) return;
    taking=true;
    adoptedSwitch(m,row).then(ok=>{
      taking=false;
      if(ok){ close(); paintCatalogList(); return; }
      if(!wrap.querySelector(".ec-warn")) wrap.querySelector(".tour-actions").insertAdjacentHTML("beforebegin",'<p class="ec-warn">'+esc(t(ADOPT_REFUSED))+'</p>');
      place();
    });
  };
  return true;
}
/* What a listing tells: the matches, their arrival marked, and the bubble for the one due, after the tour as the offers wait. Resolves
   to the team catalog ids matched, which the lineage offers leave to this. */
function checkAdopted(all){
  return Promise.all([eCatalogAdopted(),eBranchIdentity(false)]).then(([list,me])=>{
    if(!list.length) return new Set();
    const lo=looseOrigin(false);
    const ms=adoptedMatches(list,me,storedCatalog(),lo?lo.id:"",listPersonalAside());
    adoptedArrived(ms,all);
    const due=adoptedDue(ms,all,adoptedSeen());
    if(due){
      const go=()=>adoptedBubble(due,adoptedRow(due,all));
      if(tourDueAtBoot()) afterTour(go); else go();
    }
    return new Set(ms.map(m=>m.catalog));
  }).catch(()=>new Set());
}
/* ---- In the Library: the two groups, the set-aside rows, and the lines that tie the team's catalog to the person's own. ---- */
function asideTitle(r){
  return r.loose ? t("Unnamed catalog") : (catalogNameOfFile(r.from||r.file)||t("Unnamed catalog"));
}
function ecAdoptLineHtml(html){
  return '<small class="ec-adopt">'+ICON_TEAM+'<span>'+html+'</span></small>';
}
/* The original's quiet note, under Personal catalogs. */
function adoptedNoteHtml(row,at){
  return ecAdoptLineHtml(adoptedFill(t("The team now publishes this catalog as {TITLE}, edition {N}, since {DATE}."),
    {TITLE:esc('"'+(catalogNameOfFile(row.name)||t("Catalog"))+'"'), N:adoptedEdition(row), DATE:adoptedDate(at)}));
}
/* The team catalog's line; only a match draws it, so only the author's desk has it. */
function adoptedMadeHtml(title,lead){
  return ecAdoptLineHtml(adoptedFill(t(lead ? "Made from your own {TITLE} by {LEAD}" : "Made from your own {TITLE}"), {TITLE:esc(title), LEAD:lead}));
}
function ecAsideRowHtml(r,i,note){
  const counts=r.macros>=0 ? catalogCountsLine("{CARDS} · {MACROS} · {INTENTS} · {CATEGORIES}",r.cards,r.macros,r.intents,Math.max(0,r.cats)) : "";
  return '<div class="ec-row ec-aside" data-ec-aside="'+i+'"><span class="ec-name"><span class="ec-title"><b data-i18n-skip>'+esc(asideTitle(r))+'</b>'
    +'<span class="ec-sfx">'+esc(t("(your own)"))+'</span></span>'+(note||'')+'</span>'
    +ecMetaHtml({ed:ecEdnHtml(editionNameOf({version:r.edition, rev:r.rev}),r.at), cnt:esc(counts)})
    +'<span class="ec-whose"><span class="ec-set">'+esc(t("Set aside"))+'</span></span>'
    +'<span class="ec-acts">'+ecActHtml("Put back in use",ICON_LOAD,' data-ec-restore="'+i+'"')+'</span></div>';
}
/* What the Library's list adds for board 1015: the set-aside rows less the one in use, each with its note where the team took it up,
   and adoptFor(id, on, teamRow), the lines a top row carries: "Made from" on the team's row, the note on the row in use where that is
   the original. `held` and `looseId` are the catalog in use; `current` is its shown name. */
function adoptedListParts(adopted,me,held,looseId,aside,all,current){
  const asideShown=aside.filter(r=>held ? String(held.id||"")!==r.id : r.id!==looseId);
  const matches=adoptedMatches(adopted,me,held,looseId,aside);
  adoptedArrived(matches,all);
  const seenAt=adoptedSeen(), lead=adoptedLead();
  const origTitle=m=>m.current ? current : asideTitle(aside.find(r=>r.id===m.aside)||{});
  const noteFor=m=>{ const row=adoptedRow(m,all); return row ? adoptedNoteHtml(row,(seenAt[m.catalog]||{}).at) : ""; };
  const adoptFor=(id,on,teamRow)=>(teamRow ? matches.filter(m=>m.catalog===id).map(m=>adoptedMadeHtml(origTitle(m),lead)).join("") : "")
    +(on ? matches.filter(m=>m.current).map(noteFor).join("") : "");
  const asideRows=asideShown.map((r,i)=>ecAsideRowHtml(r,i,matches.filter(m=>m.aside===r.id && !m.current).map(noteFor).join("")));
  return {matches, asideShown, asideRows, adoptFor, grouped:asideShown.length>0 || matches.length>0};
}
/* A group's heading, and its one plain sentence beside it. */
const EC_GROUP_SENTENCE=new Map([
  ["Team catalogs", "Published by the team's lead; everyone on the team works from the same edition."],
  ["Personal catalogs", "Your own; one marked Private is never sent to the team."],
  ["Catalogs", "The catalog in use, and the others this desk holds."]
]);
function ecGroupHtml(word){
  return '<div class="ec-group"><span>'+esc(t(word))+'</span><small>'+esc(word==="Team catalogs"?ecTeamSentence():t(EC_GROUP_SENTENCE.get(word)))+'</small></div>';
}
/* The team group's sentence names the team where the desk is on one team whose lead signed it a name, with the lead beside it. */
function ecTeamSentence(){
  const on=teamLeads().filter(l=>l&&!l.removed);
  let name="";
  name=on.length===1?teamNameOf(on[0]):""; /* plant:library-team-name */
  if(!name) return t(EC_GROUP_SENTENCE.get("Team catalogs"));
  const lead=String(on[0].lead||"");
  return (lead?t("{TEAM}, led by {LEAD}: everyone on the team works from the same edition."):t("{TEAM}: everyone on the team works from the same edition."))
    .replace(/\{TEAM\}|\{LEAD\}/g,m=>m==="{TEAM}"?name:lead);
}
/* A PANEL OF CATALOGS is a Settings group: its title and sentence, the column headings once, and the rows, each a subgrid of the
   panel's one grid, so the columns line up in any language. `share` false leaves out the Sharing heading, whose column then takes no
   room while its cells are empty (a desk with no team). */
function ecPanelHtml(word,rows,share){
  const col=w=>'<span>'+esc(t(w))+'</span>';
  return '<section class="sx-card ec-pn" data-ec-panel="'+esc(word)+'">'+ecGroupHtml(word)+'<div class="ec-body">'
    +'<div class="ec-cols">'+col("Catalog")+col("Edition")+col("Contents")+(share?col("Sharing"):'')+'</div>'+rows.join("")+'</div></section>';
}
/* The panels: Team catalogs and Personal catalogs where the desk is on a team or holds a catalog set aside or one the team took up, and
   one Catalogs panel otherwise. A row is the team's where the lead signed its file; the catalog in use stands first in its panel, the
   rest in the host's order; set-aside rows follow the files, and desks with nothing here to hang from stand at the foot. */
function ecGroupedRows(tops,under,alone,asideRows,grouped,onTeam){
  const withUnder=k=>[tops[k].html].concat(under[k]);
  const all=tops.map((x,k)=>k), firstOn=ks=>ks.filter(k=>tops[k].on).concat(ks.filter(k=>!tops[k].on));
  const rowsOf=ks=>[].concat(...firstOn(ks).map(withUnder));
  if(!grouped) return all.length || alone.length ? [ecPanelHtml("Catalogs",rowsOf(all).concat(alone),!!onTeam || all.some(k=>tops[k].team))] : [];
  const team=all.filter(k=>tops[k].team), own=all.filter(k=>!tops[k].team);
  return (team.length ? [ecPanelHtml("Team catalogs",rowsOf(team),true)] : [])
    .concat(own.length || asideRows.length || alone.length ? [ecPanelHtml("Personal catalogs",rowsOf(own).concat(asideRows).concat(alone),!!onTeam || asideRows.length>0)] : []);
}
/* PUT BACK IN USE. Edits not yet exported in the catalog in use are asked about first, and on yes set aside BEFORE the restore, so they
   stand as their own row under Personal catalogs; Cancel changes nothing. A loose catalog's layer comes back, and the catalog in use is
   put down by the Library's own Eject. */
function putBackInUse(r,title){
  /* A restore that fails leaves the catalog in use standing, and says where the edits went where they were set aside first. */
  const back=aside=>{
    if(!restorePersonal(r.id)){
      toastRefusal(t("Your own {TITLE} could not be put back in use, so the catalog in use stays in use. It can be tried again.").split("{TITLE}").join(title)
        +(aside ? " "+t("The changes set aside are under Personal catalogs.") : ""));
      return false;
    }
    if(r.loose && catalogLoaded()) ejectCatalog();
    toast(t("Your own {TITLE} is in use again.").split("{TITLE}").join(title));
    paintCatalogList();
    return true;
  };
  if(!editsUnexported()) return back();
  askPutBack(title,()=>{
    if(setAsidePersonal()===false){ toastRefusal(t(ADOPT_REFUSED)); return; } /* plant:putback-aside */
    back(true);
  });
  return false;
}
/* The team's new catalogs a listing may announce as the lead's: a file the shell found signed by the pinned lead (leadSigned),
   never merely one that parsed, and not the catalog held. */
function listingNoticeFiles(all,held){
  return (all||[]).filter(f=>!f.desk && !f.builtIn && !f.sample && f.id && !(held && held.id===f.id))
    .filter(f=>f.leadSigned===true); /* plant:listing-lead-signed */
}
let pendingListing=null;
function replayPendingListing(){
  const all=pendingListing; pendingListing=null;
  if(all) onCatalogListing(all);
}
function onCatalogListing(all){
  if(doorHolds()){ pendingListing=all; whenDoorLowers(replayPendingListing); return; } /* plant:offer-listing-door */
  /* The empty desk's folder line follows whether this listing holds a catalog. Only a change, and
     only while that desk is what is on screen, draws it again. */
  let flipped=false;
  try{ flipped=noteCatalogFolderHold(all); }catch(e){ flipped=false; }
  try{
    if(flipped && wholeThingEmpty() && document.querySelector(".empty-desk") && typeof hooks.render==="function") hooks.render();
  }catch(e){}
  // A colleague's file reaches an open Library this way only.
  paintCatalogList();
  const adoptedIds=checkAdopted(all);
  if(lsGet("eNotifyCatalogOff")!=="1"){
    const tLeads=teamLeads().filter(l=>l&&!l.removed);
    if(tLeads.length>0){
      const leadName=(tLeads[0]&&tLeads[0].lead)||"";
      for(const f of listingNoticeFiles(all,storedCatalog())){
        const key=f.id||f.name;
        if(key && !listingNotified.has(key)){
          listingNotified.add(key);
          const catName=catalogNameOfFile(f.name);
          const title=leadName?t("A new catalog from {LEAD}").split("{LEAD}").join(leadName):t("A new catalog from the team's lead");
          const body=t("{CATALOG} is in the Library, ready to open.").split("{CATALOG}").join(catName);
          eNotify({ title, body, target: "library" });
        }
      }
    }
  }
  dropOffersLeft(all);
  const held=storedCatalog();
  if(!held && !catalogLoaded()){ offerToLooseAuthor(all,adoptedIds); return; }
  if(!held || !held.id) return;
  const files=all.filter(f=>!f.desk && !f.builtIn);
  const mine=nsGet("CatalogFile")||"";
  if(mine && held.pin && !files.some(f=>f.name===mine)){
    const same=files.filter(f=>f.id===held.id && f.sha===held.pin);
    if(same.length===1 && followRenamedFile(mine,same[0].name,same[0].mtime)){ paintCatNow(); paintCatalogList(); }
  }
  const go=()=>offerFromListing(files,held,adoptedIds);
  if(tourDueAtBoot()) afterTour(go); else go();
}
function offerListed(f,mustBeValid){
  return eReadCatalogFile(f.name,"",false,true).then(got=>{
    if(!got || !got.text) return false;
    let c=null;
    try{ c=parseCatalogFile(got.text); }catch(e){ return false; }
    const offer=()=>{ eOfferCatalog(c,f.name,eCatalogFolder(),false,false,false); return true; };
    return mustBeValid ? whenTrusted(c).then(s=>s===V2_SIG_VALID && offer()) : offer();
  }).catch(()=>false);
}
function offerFromListing(files,held,skip){
  const higher=files.filter(f=>f.id===held.id && f.rev>(+held.rev||0)).sort((a,b)=>b.rev-a.rev||b.mtime-a.mtime)[0];
  if(higher){ offerListed(higher,false); return; }
  const grown=files.filter(f=>f.grew && f.id!==held.id);
  if(!grown.length) return;
  const mine=eBranchIdentity(false).then(who=>who?branchFileId(who,held):"");
  Promise.all([mine,skip||new Set()]).then(([own,told])=>{
    const ours=new Set([held.id].concat(own?[own]:[]));
    const next=grown.filter(f=>ours.has(f.grew.id) && !told.has(f.id)).sort((a,b)=>b.mtime-a.mtime);
    // The newest that the ring vouches for; one question at a time.
    return next.reduce((chain,f)=>chain.then(done=>done||offerListed(f,true)),Promise.resolve(false));
  });
}
/* AN EMPTY DESK THAT MADE A CATALOG FROM NOTHING follows that file's lineage alone: a file the ring vouches for that grew
   from this desk's own file of it, which is how the lead's import of the file reaches its author. */
function offerToLooseAuthor(all,skip){
  const origin=looseOrigin(false), grown=all.filter(f=>!f.desk && !f.builtIn && f.grew);
  if(!origin || !grown.length) return;
  const go=()=>Promise.all([eBranchIdentity(false),skip||new Set()]).then(([who,told])=>{
    const own=who ? branchFileId(who,origin) : "";
    const next=grown.filter(f=>own && f.grew.id===own && !told.has(f.id)).sort((a,b)=>b.mtime-a.mtime);
    return next.reduce((chain,f)=>chain.then(done=>done||offerListed(f,true)),Promise.resolve(false));
  });
  if(tourDueAtBoot()) afterTour(go); else go();
}
/* A file somebody asked for is answered even when it cannot be offered: `why` is the host's
   refusal, "read" for a file it could not open and anything else for one it would not parse. */
function refuseAskedFile(name,why,code){
  const newer=/^newer ([0-9]+\.[0-9]+\.[0-9]+)$/.exec(String(why||""));
  if(newer){ toastRefusal(eNeedsNewerLine(newer[1])); return; }
  if(why==="read"||why==="not-answering"||why==="not-desk-file"||why==="sealed"||why==="sealed-wait"||why==="unreadable"||why==="off-roster"){
    toastRefusal(fileReadLine(name, fileReadCode({text:"", why:why, code:code||""}))); return;
  }
  toastRefusal(t("{FILE} is not a catalog file Etiuda can read.").split("{FILE}").join(String(name||"")));
}
let pendingHostFile=null;
function replayPendingHostFile(){
  const args=pendingHostFile; pendingHostFile=null;
  if(args) takeHostCatalogFile(args);
}
function takeHostCatalogFile(args){
  if(doorHolds()){ pendingHostFile=args; whenDoorLowers(replayPendingHostFile); return; } /* plant:offer-host-file-door */
  const [text,name,where,asked,why,builtIn,notOnTeam,code]=args;
  /* The list first, and whatever this text turns out to be: the folder has changed, so a
     Library standing open is out of date whether or not the file is one it can offer. */
  paintCatalogList();
  let c=null;
  try{ if(!why) c=parseCatalogFile(text); }catch(e){ c=null; }
  if(!c && !why){
    refuseAskedFile(name,"parse");
    const next=eRefuseCatalogFile(name);
    let n=null;
    try{ n=next?parseCatalogFile(String(next.json)):null; }catch(e){ n=null; }
    if(n && !asked) eOfferCatalog(n,String(next.file||""),String(next.in||""),false,false,!!next.builtIn);
    return;
  }
  if(!c){ if(asked) refuseAskedFile(name,why||"parse",code); return; }
  eOfferCatalog(c,name,where,!!asked,!!asked,builtIn,notOnTeam==="off-roster");
}
function wireHostCatalogWatch(){
  const h=(typeof window!=="undefined" && window.E_HOST)||null;
  if(!h || typeof h.onCatalogFile!=="function") return;
  /* A FILE THE HOST HANDED AND THIS ENGINE REFUSED is said as a double-clicked one is, found or
     asked for: the host passed it over for the next, and a desk that never names it looks empty
     or stale for no reason anybody can see. The newest refused is the one named. */
  eCatalog();
  const cold=eOpenedRefused()||(eCatalogRefusedNames().length?{name:eCatalogRefusedNames()[0],why:"parse"}:null);
  // Deferred with the same hand as the boot's other toasts: no toast host exists this early.
  if(cold) setTimeout(()=>{ whenDoorLowers(()=>{ try{ refuseAskedFile(cold.name,cold.why); }catch(e){} }); },1400);
  /* AN EDITION IN THE FOLDER WAITS FOR A NEWER ETIUDA: said at boot with the same hand, and again whenever the host finds
     another. The edition in use stays; the host has not handed the waiting one over. */
  const newer=h.catalogNewer;
  if(newer && newer.version) setTimeout(()=>{ whenDoorLowers(()=>{ try{ toastRefusal(eNeedsNewerLine(newer.version)); }catch(e){} }); },cold?2800:1400);
  if(typeof h.onCatalogNewer==="function") h.onCatalogNewer(v=>{ if(v && v.version) whenDoorLowers(()=>toastRefusal(eNeedsNewerLine(v.version))); });
  eOnCatalogListing(onCatalogListing);
  h.onCatalogFile((text,name,where,asked,why,builtIn,notOnTeam,code)=>{
    takeHostCatalogFile([text,name,where,asked,why,builtIn,notOnTeam,code]);
  });
}
export {
  eCheckWatchedFile,
  paintCatalogList,
  eOfferCatalog,
  eOfferCatalogAtBoot,
  eOfferCatalogDialog,
  toastIfSameCatalog,
  eOfferPickedCatalog,
  paintCatNow,
  paintCatPrivate,
  paintCatWaiting,
  rowShareParts,
  ecTeamSentence,
  ecRowHtml,
  ecPanelHtml,
  loadCatalogFromFolder,
  onCatalogListing,
  listingNoticeFiles,
  checkAdopted,
  wireHostCatalogWatch
};
