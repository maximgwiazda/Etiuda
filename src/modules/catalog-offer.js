/* The catalog the host found, offered rather than loaded, and the dialog every channel ends in. */
import { activateCatalog, heldOff, catalogEdited, catalogEditionOlder, catalogMacroCount,
  catalogIntentCount, exportCatalog, isCatalogUpdate, catalogFileName, catalogNameOfFile, catalogShownName, pinStoredFrom,
  followRenamedFile, branchFileId, looseOrigin, nameHeldCatalog, deskBranchHolds, sha256Hex,
  listKept, keptCatalog, dropKept, putKept, importCatalogHere, tellDeclined } from "./catalog-file.js";
import { catalogLoaded } from "./catalog-boot.js";
import { catalogStoreRefusal, E_CATALOG_VERSION, E_CATALOG_REV, catalogStamp, editionNameOf, editionLabel, editionSaid,
  eCatalog, eCatalogAccepted, eCatalogSignature, storedCatalog,
  parseCatalogFile, catalogDocOf, eCatalogRefusedNames, eRefuseCatalogFile, eNeedsNewerLine,
  eUnreadableLine, fileReadCode, fileReadLine } from "./catalog.js";
import { eCatalogFile, eCatalogFiles, eCatalogFolder, eCatalogFolderShort,
  eCatalogIn, eCatalogBuiltIn, eCatalogMtime, eCatalogRing, eHost, eLoadedCatalogFile, wireFolderLink, eOpenedWith,
  eOpenedRefused, eReadCatalogFile, eOnCatalogListing, eOnTeamSaid, eBranchIdentity, eNotify, noteCatalogFolderHold, eCatalogAdopted, eOpenCatalogFolder, eDeleteCatalogFile, eCatalogFileAct } from "./host.js";
import { settleSaid } from "./card-flag.js";
import { ejectCatalog, putCatalogDown } from "./local-memory.js";
import { lsGet, lsSet, nsGet, nsSet, eDeskFileShown } from "./storage.js";
import { tourDueAtBoot, afterTour } from "./tour.js";
import { doorHolds, whenDoorLowers } from "./signin.js";
import { placeBubble, hangBubble } from "./bubble.js";
import { markCut, markCutText } from "./cut-text.js";
import { cutLeaves, dismissNode, mgReduceMotion, M_MS, E_EASE, E_SPRING } from "./motion.js";
import { catalogAwaitingLine, catalogCountsLine, dateWords, editionDay, t, toast, toastRefusal, offerUndo, uiLang } from "./ui-lang.js";
import { esc } from "./esc.js";
import { cards, wholeThingEmpty } from "./app-state.js";
import { totalMacroCount } from "./card-counts.js";
import { cardFieldKey } from "./card-fields.js";
import { CATS, CONTENT_LANGS, catalogLangs } from "./content-model.js";
import { intentIdAt, intentOrder } from "./intent-id.js";
import { pack } from "./pack.js";
import { ICON_AWAITING, ICON_SUCCESS, ICON_LOAD, ICON_EXPORT, ICON_EJECT, ICON_X, ICON_DESK, ICON_LOOK, ICON_LOCK, ICON_DOC, ICON_TRASH } from "./icons.js";
import { sxIcon } from "./sx-icons.js";
import { teamOrder, orderRowName, orderJoinTitle, onHeldOff, orderJoinNote, orderLeavingNote, onTeamArrived, teamArrivedTold, onTeamComes, onJoinPainted, leadsNow, teamLeads, teamsUnheard, teamNameOf, leadFull, teamContent, teamContentNow, markCatalogPrivate, tellLibrary, onContentChanged, openTeamBubble, closeTeamBubble } from "./team-join.js";
import { V2_SIG_VALID, v2BracketLines, v2RingRead, v2SigState, v2SignedBytes } from "./catalog-v2.js";
import { editionChanges } from "./edition-changes.js";
import { editionOfferHtml, openEditionPanel, repaintEditionRows } from "./edition-panel.js";
import { editionMarksFrom, keepEditionMarks, putEditionMarksBack, editionSay } from "./edition-marks.js";
import { leadNoteFound, leadNoteLoads, leadNotesAsked } from "./lead-notes.js";
import { newsFrom, joinNews, keepNews, putNewsBack, newsFor } from "./revision-news.js";
import { wireRevision, paintRevisionName, revisionBlocked, revisionLanded, offerNewsHtml, wireScrolls, paintScrolls } from "./revision.js";
import { closeModal } from "./dialog.js";
import { teamTextTaken } from "./card-carry.js";
import { focusRingOn, originOf } from "./dom.js";
import { deskName, deskKey, deskBase, deskChangeWords, openDeskLook } from "./desk-look.js";
import { ICON_PERSON } from "./icons.js";
import { hooks } from "./hooks.js";
import { tabs, snapshotActiveTab, tabHasWork } from "./tabs.js";
import { catalogTrust, heldPrintKnown, whenTrusted, heldCatalogTrust, heldCatalogSigner, heldCatalogPrint, heldFromLead, signedAsHeld, signedByLead, heldChangedHands, signedByWriter, leadsAsked, AUTHOR_PRINT, recheckHeldTrust, trustMarkHtml, trustOfferLine,
  trustSettled, trustPrint, trustLed, keyPrintOf, settleHeldTrust, settleHeldTrustWithin } from "./catalog-trust.js";

/* A catalog found in the catalog folder is offered, never forced. Asked once per signature:
   accept it and it loads silently from then on, change it and you are asked again, so what
   you are running is always something you agreed to. Declining is remembered too, so the
   bar does not nag on every launch. */
/* WHERE THIS COPY FOUND IT: a host takes any .ec from its catalog folder, so the folder is half
   the answer and a bare filename leaves a person hunting for it. The folder is the one the file
   came out of, which is not always the setting - a catalog beside the installation still loads. */
function eFoundHtml(name,where,builtIn){
  const shown=String(name||"");
  if(builtIn) return t("{FILE} comes with Etiuda Desk.").split("{FILE}").join('<code>'+esc(shown)+'</code>');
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
    file:file, foundHtml:eFoundHtml(file,dir,shipped), located:true, builtIn:shipped,
    refusedKey:"CatalogNo", force:!!force, asked:!!asked, fromList:mine,
    /* Only an off-roster note changes this offer: it is asked about, even on an empty desk. A file
       with no note keeps the direct the caller omitted, so a folder watch does not load at once. */
    ...(offTeam ? { direct:false, offTeam:true } : {}),
    accept:sig=>activateCatalog(c,{sig:sig, file:mine?file:"", from:file,
                                   fileAt:(mine&&!given)?eCatalogMtime():0})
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
      file:got.name, foundHtml:eFoundHtml(got.name,eCatalogFolder()), located:true,
      refusedKey:"CatalogNo", force:true, asked:true, direct:!offTeam, offTeam:offTeam, fromList:true,
      accept:sig=>activateCatalog(c,{sig:sig, file:got.name, fileAt:+mtime||0})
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
/* The name an invitation gave the team leader whose key's print is `print`, or "". With no print known, the leader of the one
   team this desk is on; on a desk admitted to two, no one. */
function ecLeadName(print){
  const ls=teamLeads().filter(x=>x.admitted&&!x.removed);
  const l=print ? ls.find(x=>x.print===print) : ls.length===1 ? ls[0] : null; /* plant:lead-name-print */
  return l ? String(l.lead||"").trim() : "";
}
/* A row's signature, the shield at the end of its name's line (catalog-trust.js trustMarkHtml); the span stays as the slot the
   state arrives in. */
function ecSigHtml(state,team,print){
  const mark=trustMarkHtml(state||"",!!team,ecLeadName(print),print===AUTHOR_PRINT);
  return '<span class="ec-sig'+(mark?'':' none')+'" data-trust="'+esc(state||"")+'">'+mark+'</span>';
}
/* A file's name with its .ec in the dim ink: the name is what is read, the suffix only says it is a file. */
function ecFileNameHtml(name,isFile){
  const m=isFile ? /^(.+)(\.ec)$/i.exec(String(name||"")) : null;
  return m ? esc(m[1])+'<span class="ec-ext">'+esc(m[2])+'</span>' : esc(name);
}
/* A catalog of a team this desk is leaving, or is on no more: no new revision of it comes here. */
function ecStaleHtml(){ return '<span class="ec-tag">'+esc(t("no longer updated"))+'</span>'; }
function ecNoteHtml(line){ return '<small class="ec-left"><span>'+esc(line)+'</span></small>'; }
/* THE TEAM BEING JOINED has a row before its catalog comes: nothing to load or remove, so no acts. */
function ecJoinRowHtml(o){
  return '<div class="ec-row ec-joining"><span class="ec-name"><span class="ec-title"><b>'+esc(orderRowName(o))+'</b><span class="ec-tag">'+esc(t("joining"))+'</span></span>'
    +ecNoteHtml(orderJoinNote(o))+'</span><span class="ec-whose"></span><span class="ec-acts"></span></div>';
}
function ecRowHtml(o){
  return '<div class="ec-row'+(o.loaded?" is-loaded":"")+'"'+(o.file?' data-ec-file="'+esc(o.file)+'"':'')+(o.builtIn?' data-ec-builtin="1"':'')+(o.kept?' data-ec-kept="'+esc(o.kept)+'"':'')+'>'
    +'<span class="ec-name"><span class="ec-title"><b>'+ecFileNameHtml(o.name,!!(o.file||o.kept))+'</b>'+(o.lockHtml||'')+(o.loaded?ecInUseHtml():'')
    +(o.newer&&!o.sample?'<span class="ec-tag" title="'+esc(t("Written after the catalog you have"))+'">'
        +esc(t("Newer"))+'</span>':'')+(o.stale?ecStaleHtml():'')+ecSigHtml(o.trust,!!o.team,o.print)+'</span>'
    +(o.copy||'')+(o.extra||'')+'</span>'
    +ecMetaHtml(o)
    +'<span class="ec-whose">'+(o.teamHtml||'')+'</span>'
    +'<span class="ec-acts">'
    /* EXPORT IS THERE WHEN THERE IS SOMETHING TO EXPORT: with no edit of this desk's own on
       top of it, the file this catalog came out of already holds every word the export would
       write, and the button is a third act competing for the row's width. */
    +(o.loaded&&catalogEdited()
      ?ecActHtml("Export…",ICON_EXPORT,' id="mgExportCatalog" data-ec-export="1" title="'
        +esc(t("Save everything loaded now as a catalog file, your edits merged in"))+'"'):'')
    +(o.loaded
      ?ecActHtml("Eject",ICON_EJECT,' data-ec-eject="1"')
      :o.kept
      ?ecActHtml("Load",ICON_LOAD,' data-ec-kept-load="'+esc(o.kept)+'"')
        +ecActHtml("Remove from list",ICON_X,' data-ec-kept-remove="'+esc(o.kept)+'"'+(o.stale?'':' title="'+esc(t("Takes this catalog off this desk's list. The file it came from stays where it is, and the edits made here are kept."))+'"')) /* plant:kept-remove-word */
      :o.empty
      ?'' /* a file with no reply cannot be loaded */
      :ecActHtml("Load",ICON_LOAD,' data-ec-load="'+esc(o.name)+'" data-ec-at="'+(+o.mtime||0)+'"'))
    +(o.file&&o.own?ecActHtml("Delete",ICON_TRASH,' data-ec-delete="'+esc(o.file)+'"'+(o.changes?' data-ec-changes="1"':'')):'')
    +'</span></div>';
}
// The loaded row's Export as ecRowHtml writes it inline, which tests/test.js slices with no helper beside it.
function ecExportHtml(){
  return catalogEdited()
    ?ecActHtml("Export…",ICON_EXPORT,' id="mgExportCatalog" data-ec-export="1" title="'
      +esc(t("Save everything loaded now as a catalog file, your edits merged in"))+'"'):'';
}
/* A COLLEAGUE'S ROW: the desk's name, with the first four of its id where two desks share one, the desk's glyph for whose it is,
   and See what changed. A file of a colleague's is looked at, never worked from: no row and no panel offers that (board 1016). `at` is the
   row's place in the list of desks. */
function ecDeskRowHtml(f,o){
  const who=deskName(f);
  const tip=t("Signed by {DESK}. Only that team member can change this file.").split("{DESK}").join(who);
  return '<div class="ec-row ec-desk'+(o.nested?'':' ec-alone')+(o.loaded?' is-loaded':'')+(o.tint?' ec-tint':'')+'" data-ec-desk="'+o.at+'">'
    +'<span class="ec-name"><span class="ec-title"><span class="ec-who" role="img" tabindex="0" aria-label="'+esc(who)+'" data-tip="'+esc(tip)+'">'+ICON_DESK+'</span>'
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
    if(!got) return {state:"", print:""};
    const c=parseCatalogFile(got.text);
    return whenTrusted(c).then(s=>({state:s, print:trustPrint(c)}));
  }).catch(()=>({state:"", print:""})));
  return ecTrustOf.get(at);
}
/* THE SIGNATURE'S BUBBLE, the family's shape pointing at the shield (or at a colleague's desk glyph): opened by hover or focus on
   a mark with more to say, closed by leaving it, a key press, a pointer press or a scroll anywhere. */
let ecKeyBub=null;
function ecKeyBubClose(){ if(ecKeyBub){ dismissNode(ecKeyBub); ecKeyBub=null; } }
function ecKeyBubOpen(key){
  ecKeyBubClose();
  if(!key.isConnected) return;
  const b=document.createElement("div");
  b.className="bub ec-key-bub"; b.setAttribute("role","tooltip");
  const tip=key.getAttribute("data-tip")||"";
  /* The team leader's signature carries the team leader's disc before its words. */
  if(key.hasAttribute("data-tip-disc")) b.innerHTML='<span class="ec-tipwho"><span class="e-kdisc" aria-hidden="true">'+ICON_PERSON+'</span><span>'+esc(tip)+'</span></span>';
  else b.textContent=tip;
  document.body.appendChild(b);
  const r=key.getBoundingClientRect();
  placeBubble(b,{top:r.top,left:r.left,width:r.width,height:r.height},{prefer:"above"});
  ecKeyBub=b;
  ["keydown","pointerdown","scroll"].forEach(k=>addEventListener(k,ecKeyBubClose,{capture:true,once:true}));
}
/* A CATALOG'S ROW ANSWERS THE POINTER AND THE KEYBOARD as its buttons do: a double click, or Enter on the row, presses its
   first act (eject for the catalog in use, else load, else see what changed); the arrows, Home and End walk the rows, which
   stand as one stop in the Tab order. The right-click menu is context-menu.js's. */
function ecRowMain(row){
  return row.querySelector("[data-ec-eject]")||row.querySelector("[data-ec-load],[data-ec-kept-load]")||row.querySelector("[data-ec-look]");
}
const ecRowsShown=box=>Array.from(box.querySelectorAll(".ec-row")).filter(r=>!r.closest("[hidden]") && !r.closest(".ec-folded"));
function ecRowsRove(box,on){
  const rows=ecRowsShown(box);
  const at=on&&rows.indexOf(on)>-1 ? on : (rows.find(r=>r.classList.contains("is-loaded"))||rows[0]);
  rows.forEach(r=>{ r.tabIndex=r===at ? 0 : -1; });
}
function wireEcRows(box){
  ecRowsRove(box,null);
  if(box._ecRows || typeof box.addEventListener!=="function") return;
  box._ecRows=true;
  box.addEventListener("focusin",e=>{ const r=e.target.closest&&e.target.closest(".ec-row"); if(r) ecRowsRove(box,r); });
  box.addEventListener("click",e=>{
    const head=e.target.closest&&e.target.closest(".ec-pn[data-ec-panel]>.ec-group");
    if(!head || ecMatch || e.target.closest("a,input,[data-tip]")) return;
    const pn=head.parentNode, word=pn.getAttribute("data-ec-panel"), folded=!ecFolded.has(word);
    if(folded) ecFolded.add(word); else ecFolded.delete(word);
    pn.classList.toggle("ec-folded",folded);
    const tw=head.querySelector(".ec-tw");
    if(tw) tw.setAttribute("aria-expanded",folded?"false":"true");
    ecRowsRove(box,null);
    if(!folded) markCutText(pn);
  });
  /* The right-click list's file acts (context-menu.js catalogRows): Show in folder, Copy the path, and Delete, which asks on the row. */
  box.addEventListener("ec-file-act",e=>{
    const r=e.target.closest&&e.target.closest(".ec-row"), name=r ? r.getAttribute("data-ec-file")||"" : "", act=e.detail;
    if(!name) return;
    if(act==="delete") askDeleteCatalog(name,false);
    else if(act==="show" || act==="copy") eCatalogFileAct(name,act);
  });
  box.addEventListener("dblclick",e=>{
    const row=e.target.closest&&e.target.closest(".ec-row");
    if(!row || e.target.closest("button,input,a,[role=button],[data-tip]")) return;
    const act=ecRowMain(row);
    if(act) act.click();
  });
  box.addEventListener("keydown",e=>{
    const row=e.target.closest&&e.target.closest(".ec-row");
    if(!row || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || e.target.closest("input")) return;
    if(e.key==="Enter" && e.target===row){
      const act=ecRowMain(row);
      if(!act) return;
      e.preventDefault(); e.stopPropagation();
      act.click();
      return;
    }
    if(e.key==="Delete" && e.target===row){
      if(!row.querySelector("button[data-ec-delete]")) return;
      e.preventDefault(); e.stopPropagation();
      askDeleteCatalog(row.getAttribute("data-ec-file")||"",false);
      return;
    }
    if(["ArrowDown","ArrowUp","Home","End"].indexOf(e.key)<0) return;
    const rows=ecRowsShown(box), n=rows.length, at=rows.indexOf(row);
    const to=e.key==="Home" ? 0 : e.key==="End" ? n-1 : Math.max(0,Math.min(n-1,at+(e.key==="ArrowUp"?-1:1)));
    e.preventDefault(); e.stopPropagation();
    ecRowsRove(box,rows[to]);
    rows[to].focus();
  });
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
    +(dir?'<small>'+esc(t("Catalog files in {FOLDER} appear here.")).split("{FOLDER}").join(where)+'</small>':'')+'</div>'
    +'<span class="ec-acts"><button type="button" class="btn primary" data-ec-import="1">'+esc(t("Load catalog file…"))+'</button>'
    +(dir?'<button type="button" class="btn" data-ec-folder="1">'+esc(t("Open folder"))+'</button>':'')+'</span></section>';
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
  if(n.r==null) return esc(n.e ? editionDay(n.e) : dateWords(mtime,{time:true}));
  return esc(t("rev {R}")).split("{R}").join(esc(String(n.r))
    +(n.e?'<small class="ec-date"><span class="ec-par"> (</span>'+esc(editionDay(n.e))+'<span class="ec-par">)</span></small>':''));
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
  return f.builtIn ? '<span class="ec-copy" data-ec-copy="builtin">'+esc(t("comes with Etiuda Desk"))+'</span>' : "";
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
    ? t("The team leader sees nothing of this catalog: its name, revision, content, the changes made here, or that it is used. Marking it Private withdraws what this desk shared of it. What the team leader's Studio already received stays there.")
    : t("This catalog is no longer private: the team leader can now see it, its content and this desk's changes to it.");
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
  return Promise.all([eCatalogFiles(),eBranchIdentity(false),settleHeldTrustWithin(eCatalog(),held).then(heldPrintKnown),teamContent(),eCatalogAdopted()]).then(([all,me,_,content,adopted])=>{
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
    /* A file of that name holding another catalog, as a team's next leader may send one, is not the one in use and has a row of its own. */
    let onAt=mine?files.findIndex(f=>f.name===mine && !(heldId && f.id && String(f.id)!==heldId)):-1; /* plant:in-use-by-id */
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
    /* A desk on no team has nobody to send them to: a team is one the desk joined and has not left. Unheard counts as joined. */
    const inTeam=!heldOff() && (teamsUnheard() || !!(content && content.team) || teamLeads().some(l=>l && !l.removed));
    const keptLine=!inTeam ? t("Your edits are saved on this computer.")
      : t("Your edits are saved on this computer and sent to the team when it can receive them. To send them now, Export saves them as a catalog file for the team leader.");
    const mineLine=(ownEntry || holdsEdits)
      ? ecMineHtml(ownReached
          ? t("Your edits are with the team")
          : keptLine, true)
      : "";
    const extraFor=(id,on)=>on ? mineLine : (id && id!==heldId && ownOf(id)) ? ecMineHtml(t("Your edits to it come back when it is loaded again"),false) : "";
    const kept=listKept();
    const parts=adoptedListParts(adopted,me,ownCatalogs(held,files,kept));
    const adoptFor=parts.adoptFor;
    /* AN ADMINISTRATOR'S ORDER: while a move waits every catalog of the team left is updated no more, and the one in use says until when it
       stays; taken off, the one in use says it stays as it is. */
    const order=teamOrder(), off=heldOff();
    const leaving=order && order.from ? orderLeavingNote(order) : "";
    const offLine=off ? leaving ? ecNoteHtml(leaving) : ecNoteHtml(t("No longer on this team. Stays in use as it is, with no new revisions.")) : ""; /* the copywriter's words */
    const tops=files.map((f,i)=>{
      const on=i===onAt, team=f.leadSigned===true, stale=(team && !!leaving) || (on && !!off);
      const note=on && off ? offLine : on && team && leaving ? ecNoteHtml(leaving) : "";
      const stamp=catalogStamp(f.edition,f.mtime,f.rev);
      const none=!on && f.cards===0; /* read as a catalog, with no reply in it: it cannot be loaded */
      const copy=ecCopyHtml(f), meta=on?loadedMeta(stamp,true):ecMeta(stamp,f,true), edn=ecEdnHtml(editionNameOf({version:f.edition, rev:f.rev}),f.mtime);
      const share=rowShareParts(String(f.id||""),f.sha,content);
      return {id:f.id, sha:f.sha, on:on, team:team || (on && !!off), html:ecRowHtml({ name:f.name, stale:stale, file:f.name, builtIn:f.builtIn===true, own:f.own===true, changes:on ? !!(ownEntry||holdsEdits||catalogEdited()) : !!(f.id && ownOf(f.id)), mtime:f.mtime, loaded:on, newer:!none && at>0 && f.mtime>at,
        empty:none, sample:!!f.sample, ed:on?loadedEdnHtml(edn):edn, cnt:none ? esc(t("No replies")) : meta[1], copy:copy?'<small class="ec-copyline">'+copy+'</small>':"", team:f.leadSigned===true, trust:on?heldCatalogTrust():"", print:on?heldCatalogPrint():"", extra:note+extraFor(f.id,on)+adoptFor(f.id,f.leadSigned===true),
        lockHtml:share.lockHtml, teamHtml:share.teamHtml })};
    });
    /* THE CATALOG IN USE ALWAYS HAS A ROW, even where no file in the folder is it: a browser's
       import, a copy loaded from elsewhere, or a desk whose catalog was applied before the store
       existed. What is APPLIED decides rather than what is stored, because "no catalog" over two
       hundred visible cards is worse than useless. A colleague's file worked from is its own row. */
    /* With the folder out of reach the team's catalog in use has no file to speak for it: it stays the team's, and its row says why. */
    const away=!!(content && content.away) && !off && heldFromLead() && onAt<0 && deskOn<0; /* plant:held-away */
    if((held||catalogLoaded()||(cards||[]).length) && onAt<0 && deskOn<0){
      const share=away ? {lockHtml:"", teamHtml:""} : rowShareParts(heldId,held&&held.pin,content);
      /* Where only the person's own replies are on screen the row is named for them, never as a catalog that is loaded. */
      const rowName=held || catalogLoaded() ? shownCatalogName(catalogFileName()) : t("Your own replies");
      tops.unshift({id:heldId, sha:String(held&&held.pin||""), on:true, team:!!off||away, html:ecRowHtml({ name:rowName, stale:!!off,
        loaded:true, newer:false, ed:loadedEdnHtml(""), cnt:loadedMeta("",true)[1], team:!!(share && share.team)||!!off||away, trust:heldCatalogTrust(), print:heldCatalogPrint(), extra:(away?ecNoteHtml(t("The folder cannot be reached just now.")):offLine)+mineLine,
        lockHtml:off?"":share.lockHtml, teamHtml:off?"":share.teamHtml })});
    }
    /* A CATALOG KEPT ON THIS DESK, which no folder file holds, is a row like a file's, after the files. */
    keptShown(kept,heldId,files).forEach(r=>{
      const c=r.catalog, left=r.left===true, share=left ? {lockHtml:"", teamHtml:"", team:true} : rowShareParts(r.id,String(c.pin||""),content);
      tops.push({id:r.id, sha:String(c.pin||""), on:false, team:!!share.team, html:ecRowHtml({ name:shownCatalogName(r.from), kept:r.id, stale:left,
        ed:ecEdnHtml(editionNameOf({version:c.version, rev:c.rev}),r.at), cnt:esc(keptCounts(c)),
        extra:(left?ecNoteHtml(t("No longer on this team. Kept as it was until it is removed from the list.")):"")+extraFor(r.id,false), /* the copywriter's words */
        lockHtml:share.lockHtml, teamHtml:share.teamHtml })});
    });
    if(order) tops.push({id:"", sha:"", on:false, team:true, html:ecJoinRowHtml(order)});
    const sided=!!order || !!off || kept.some(r=>r.left);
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
    const rows=ecGroupedRows(tops,under,alone,sided || parts.grouped || !!(content && content.team) || away, !!(content && content.team) || away); /* the headings stand wherever the desk is on a team */
    box.innerHTML=rows.length?(rows.length>1?ecColsHtml(!!(content && content.team) || away || tops.some(x=>x.team)):"")+rows.join(""):ecEmptyHtml();
    const take=box.querySelector("button[data-ec-import]"), dirBtn=box.querySelector("button[data-ec-folder]");
    if(take) take.onclick=importCatalogHere;
    if(dirBtn) dirBtn.onclick=()=>eOpenCatalogFolder();
    if(ecMatch) ecApplyFind(box.closest(".manage-secbody")||box);
    markCutText(box);
    wireEcKeys(box);
    wireEcRows(box);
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
      sig.insertAdjacentHTML("beforebegin",ecSigHtml(i===onAt?heldCatalogTrust():r.state,f.leadSigned===true,i===onAt?heldCatalogPrint():r.print));
      sig.remove();
      wireEcKeys(row);
    }));
    box.querySelectorAll("button[data-ec-load]").forEach(b=>{
      b.onclick=()=>loadCatalogFromFolder(b.getAttribute("data-ec-load"),
                                          +b.getAttribute("data-ec-at")||0);
    });
    const out=box.querySelector("button[data-ec-eject]");
    if(out) out.onclick=ejectCatalog;
    box.querySelectorAll("button[data-ec-delete]").forEach(b=>{ b.onclick=()=>askDeleteCatalog(b.getAttribute("data-ec-delete")||"",true); });
    box.querySelectorAll("button[data-ec-kept-load]").forEach(b=>{ b.onclick=()=>loadKept(b.getAttribute("data-ec-kept-load")); });
    box.querySelectorAll("button[data-ec-kept-remove]").forEach(b=>{
      b.onclick=()=>removeKept(b.getAttribute("data-ec-kept-remove"),originOf(b,()=>document.getElementById("catNow")));
    });
    /* Wired here rather than in the Library, because the row is painted after that dialog has
       finished wiring itself: the host answers the folder asynchronously. */
    const exp=box.querySelector("button[data-ec-export]");
    if(exp) exp.onclick=()=>exportCatalog();
    const dir=box.querySelector("[data-ec-open]");
    if(dir) wireFolderLink(dir);
  },()=>{ listFetchingContent=false; });
}
/* DELETE asks first, in a bubble on its button, or on the row where the menu or the key asked; Cancel holds the focus. The file
   goes before the catalog in use is put down, so a refusal changes nothing; the desk's own changes stay. The bubble finds its
   row again by the file's name, since a repaint replaces the row. */
const ecRowOf=name=>Array.from(document.querySelectorAll("#mgCatList .ec-row[data-ec-file]")).find(r=>r.getAttribute("data-ec-file")===name)||null;
function binWords(){
  const linux=eHost() && eHost().platform==="linux";
  return linux
    ? {goes:"The file goes to the Trash.", first:"It is ejected first, and the file goes to the Trash.",
       done:"{FILE} is in the Trash.", failed:"{FILE} could not be moved to the Trash, so it stays where it is."}
    : {goes:"The file goes to the Recycle Bin.", first:"It is ejected first, and the file goes to the Recycle Bin.",
       done:"{FILE} is in the Recycle Bin.", failed:"{FILE} could not be moved to the Recycle Bin, so it stays where it is."};
}
function askDeleteCatalog(name,onButton){
  const row=ecRowOf(name), b=row&&row.querySelector("button[data-ec-delete]");
  if(!b) return;
  const was=document.getElementById("eDeleteAsk");
  if(was) was.remove();
  const loaded=row.classList.contains("is-loaded"), w=binWords();
  /* Putting the loaded catalog down ends every open conversation, so the question counts them as the window's close does. */
  let lost=0;
  if(loaded){ snapshotActiveTab(); lost=tabs.filter(tabHasWork).length; } /* plant:delete-says-lost */
  const el=document.createElement("div");
  el.className="bub bub-ask e-undo e-clear-ask";
  el.id="eDeleteAsk";
  el.setAttribute("role","alertdialog");
  el.setAttribute("data-side","none");
  el.setAttribute("aria-labelledby","eDeleteAskT");
  el.innerHTML='<h3 id="eDeleteAskT">'+esc(t("Delete {FILE}?").split("{FILE}").join(name))+'</h3>'
    +'<p>'+esc(t(loaded?w.first:w.goes))+'</p>'
    +(lost ? '<p>'+esc(lost===1 ? t("A conversation in progress will be lost.")
      : t("Conversations in progress will be lost: {N}.").replace("{N}",String(lost)))+'</p>' : '')
    +(b.hasAttribute("data-ec-changes")?'<p>'+esc(t("The changes made to it on this desk are kept, and come back if the catalog is loaded again."))+'</p>':'')
    +'<div class="tour-actions"><button type="button" class="btn" id="eDeleteGo">'+esc(t("Confirm"))+'</button>'
    +'<button type="button" class="btn primary" id="eDeleteStay">'+esc(t("Cancel"))+'</button></div>';
  document.body.appendChild(el);
  hangBubble(el, ()=>{ const r=ecRowOf(name); return r && (onButton ? r.querySelector("button[data-ec-delete]") : r); }, {leave:()=>dismissNode(el)});
  el.querySelector("#eDeleteGo").onclick=()=>{ dismissNode(el); deleteCatalogFile(name,loaded); };
  el.querySelector("#eDeleteStay").onclick=()=>dismissNode(el);
  el.addEventListener("keydown",e=>{
    if(e.key!=="Escape") return;
    e.preventDefault(); e.stopPropagation(); dismissNode(el);
  });
  try{ el.querySelector("#eDeleteStay").focus({preventScroll:true}); }catch(_){}
}
function deleteCatalogFile(name,loaded){
  const w=binWords();
  return eDeleteCatalogFile(name,loaded).then(r=>{
    if(r && r.ok){
      /* Off the desk's kept list too, so a restart does not bring it back; its edits stay in their own layer. */
      if(r.id && keptCatalog(String(r.id))) dropKept(String(r.id));
      if(loaded) putCatalogDown();
      toast(t(w.done).split("{FILE}").join(name));
    } else toastRefusal(t(w.failed).split("{FILE}").join(name));
    paintCatalogList();
    return r;
  });
}
/* LOOK, from a colleague's row: the panel stands where the Library was, and its way out goes back to the Library. */
function lookAtDesk(f,files,held){
  const base=deskBase(f,files,held);
  const name=shownCatalogName(catalogShownName(!base ? f.name : base.held ? catalogFileName() : base.file.name));
  openDeskLook(f,base,name,()=>{ closeModal(); hooks.openManage(); });
}
// A line that arrives after the offer stands goes last, above the buttons: inside the scrolled part where there is one.
function addOfferLine(wrap,html){
  const body=wrap.querySelector(".e-rv-body");
  if(body) body.insertAdjacentHTML("beforeend",html);
  else wrap.querySelector(".tour-actions").insertAdjacentHTML("beforebegin",html);
}
/* A CATALOG SIGNED BY A KEY OTHER THAN THE TEAM LEAD'S says it is not the team leader's, once its signature has
   verified under the key the ring names for it: the key is told from the lead's by the print of that public, never by the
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
        const line=t("This file is not signed by the team leader.");
        wrap.querySelectorAll(".ec-trust").forEach(n=>n.remove());
        addOfferLine(wrap,'<p class="ec-signer">'+esc(line)+'</p>');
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
  const older=t("By its own revision number, this file is older than the catalog in use on this desk."), sub=wrap.querySelector(".e-rv-sub");
  if(warn && lower) warn.textContent=older;
  else if(warn) warn.remove();
  else if(sub && lower) sub.insertAdjacentHTML("afterend",'<p class="ec-warn">'+esc(older)+'</p>');
  if(title) title.textContent=t("Replace catalog?");
  if(no) no.textContent=t("Keep current");
  if(yes) yes.textContent=t("Confirm");
}
/* A LINE IN BRACKETS THAT IS NO MARKER, in an arriving file's replies of steps or alternatives: it may be a marker mistyped, so the offer
   names the first with its reply and counts the rest. It is text all the same, and the file loads. */
function bracketNoteHtml(c){
  const langs=catalogLangs(c), found=[];
  (c.cards||[]).forEach(m=>{
    if(m && m.alt) langs.forEach(l=>v2BracketLines(m[cardFieldKey("body",l)],false).forEach(s=>found.push({title:m[cardFieldKey("t",langs[0])]||"", line:s}))); /* plant:bracket-note */
  });
  if(!found.length) return "";
  return '<p class="ec-note ec-bracket">'+esc(t("In the reply \"{TITLE}\", the line {LINE} is in square brackets but does not mark a step or an alternative, so it will be shown as text.")
      .replace("{TITLE}",()=>found[0].title).replace("{LINE}",()=>found[0].line))
    +(found.length>1 ? ' '+esc(t("Other such lines: {N}.").replace("{N}",String(found.length-1))) : '')+'</p>';
}
/* The edition beside the offered catalog's name: its rev, and the dated edition after it in the bubble's own dim, smaller
   type (.ec-ed); a catalog with no rev shows its dated edition plainly; one with neither, nothing. */
function offerEditionHtml(name){
  if(name.r==null) return name.e ? ' · '+esc(editionDay(name.e)) : '';
  return ' · '+esc(t("rev {R}").split("{R}").join(String(name.r)))+(name.e ? ' <span class="ec-ed">'+esc(editionDay(name.e))+'</span>' : '');
}
/* Every channel ends here: same guards, same wording, same promise about what is kept.
   Returns whether anything was actually put on screen, which is how an explicit check
   knows to say the file matched. */
let offerStanding=null, offerShown=null;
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
  /* THE TEAM LEADER'S NEXT REVISION IS NOT ASKED ABOUT: once its signature verifies under the public that verified the catalog in
     use, a pinned lead's, or under the key the leader of this folder's team signs with now, it loads by itself between conversations
     (loadAtGap), past any refusal remembered. Any other answer brings the question as before. */
  const leadNext=!src.leadChecked && leadNextMaybe(c,src,active); /* plant:lead-next-auto */
  if(leadNext){
    whenTrusted(c).then(state=>{
      const ours=state===V2_SIG_VALID && trustLed(c) && (signedAsHeld(c) || signedByLead(c)) && leadDue(c,active); /* plant:lead-next-verified */
      if(ours) loadAtGap(c,src);
      /* The team leader's own, while the team file here still names an author: it lands ahead of the team file that ends that, and is due then. */
      else if(state===V2_SIG_VALID && signedByLead(c) && !signedByWriter(c)) return; /* plant:lead-ahead */
      else eOfferCatalogDialog(c,Object.assign({},src,{leadChecked:true}));
    });
    return true;
  }
  /* A refusal is remembered so boot does not nag, but ASKING outranks it: an explicit check
     that answered "already have it" about a file you declined would simply be untrue. */
  if(!src.force && src.refusedKey && nsGet(src.refusedKey)===sig){ leaveWaiting(c,src,active); return false; }
  catalogTrust(c);
  /* A CATALOG SOMEBODY CHOSE LOADS AT ONCE ON AN EMPTY DESK: nothing is put down, so there is
     nothing to ask. Over a loaded catalog the question stands. */
  if(src.direct && !active){
    // A file somebody chose takes the place of one found and left standing, as below.
    if(src.asked && offerStanding) offerStanding(); /* plant:direct-takes-place */
    // Through the one accept, which also brings an older revision's later notes back.
    whenTrusted(c).then(()=>acceptOffer(c,sig,src,null));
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
  /* A LOWER REV NOT KNOWN FOR SURE (review 16's finding 6; an unverified lower revision gets the older-edition
     sentence): unsigned, its own signature failing, another key's, or the catalog in use not verified. It is still offered plainly, the
     title and the answers as above, and says what its own number says, older, and no more. */
  const olderSaid=updating && revOlder && !olderSure; /* plant:older-said */
  const updateSure=revHigher && sameKey && verifiedHere && !datedEarlier;
  const plain=updating && !olderSure && !updateSure && (
    (revOlder || !sameKey) && (revOlder || datedEarlier) || revHigher && !sameKey || revHigher && !verifiedHere && !datedEarlier
    || !revHigher && !(sameKey && verifiedHere) && !datedEarlier);
  const older=updating && !olderSure && !plain && datedEarlier;
  // What the edition changes stands where the counts would, which an update leaves equal so often.
  const changes=updating ? editionChanges(active,c,pack) : null;
  /* ANOTHER REVISION OF THE CATALOG IN USE, KNOWN FOR SURE, is asked about in the revision's own drawing (revision.js).
     One not verified under the held key keeps the plain question. */
  const dressed=updateSure || olderSure;
  const news=dressed ? offerNewsHtml(c,active,changes,id=>teamTextTaken(c,id)) : null;
  const changeHtml=changes && !dressed ? editionOfferHtml(c,active,changes) : "";
  // A NEW EDITION OF THE CATALOG IN USE: it waits at the name, and its load marks what it brought.
  let fresh=updating && !older && !olderSure && !plain, ed=fresh ? editionNameOf(c) : null;
  const n=(c.cards||[]).length,
        i=catalogIntentCount(c),
        k=Object.keys(c.categories||{}).length;
  const trustHtml=line=>line?'<p class="ec-trust">'+esc(line)+'</p>':'';
  const wrap=document.createElement("div");
  wrap.className="bub bub-ask e-offer"+(dressed ? " e-rv" : "");
  wrap.id="eCatalogOffer";
  wrap.setAttribute("role","dialog");
  wrap.setAttribute("aria-labelledby","ecTitle");
  const shownName=catalogShownName(String(src.file||""))||t("Unnamed catalog");
  const codes=String(src.foundHtml||"").match(/<code\b[\s\S]*?<\/code>/g);
  const folder=codes && codes.length>1 ? codes[codes.length-1] : "";
  /* AN UPDATE SAYS EACH FACT ONCE: its name line says the file, so where it was found joins that line. */
  const atName=updating && src.located;
  const whence=!atName ? "" : src.builtIn ? ", "+esc(t("comes with Etiuda Desk")) : folder ? esc(t(", in"))+" "+folder : "";
  const under=[atName ? "" : src.foundHtml, updating ? esc(t("Your own replies and edits are kept.")) : ""].filter(Boolean).join(" ");
  const trustLines=(src.offTeam?'<p class="ec-roster">'+esc(t("This file comes from outside the team."))+'</p>':'')
    +bracketNoteHtml(c)
    +trustHtml(trustOfferLine(trustSettled(c),updating,trustLed(c)));
  if(dressed){
    const day=editionNameOf(c).e, yours=editionNameOf(active);
    // A file somebody pointed at says its folder too, as the line it was found by does.
    const where=[esc(shownName.replace(/\.ec$/i,""))].concat(day ? [esc(editionDay(day))] : []).join(", ")
      +(src.asked && folder ? esc(t(", in"))+" "+folder : "");
    const have=yours.e ? t("You have rev {R} from {DATE}.").split("{DATE}").join(editionDay(yours.e)) : t("You have rev {R}.");
    wrap.innerHTML='<div class="e-rv-all"><h3 id="ecTitle">'+esc(t(revOlder ? "Older than yours: rev {R}" : "Rev {R} is ready to load").split("{R}").join(String(c.rev)))+'</h3>'
      +'<div class="e-rv-body">'
      +'<p class="e-rv-sub">'+where+'. '+esc(have.split("{R}").join(String(active.rev)))+'</p>'
      +'<p class="e-rv-what">'+esc(news.what)+'</p>'
      +'<div class="ec-change">'+news.box+'</div>'
      +(changes.items.length ? '<button type="button" class="e-rv-link" id="ecDiff">'+esc(changes.items.length<2 ? t("Compare the texts") : t("Show all: {N}").split("{N}").join(String(changes.items.length)))+'</button>' : '')
      +trustLines+news.kept
      +'</div><div class="tour-actions">'
      /* Over an older file the filled button is the one that keeps the newer revision. */
      +(revOlder
        ? '<button type="button" class="btn" id="ecYes">'+esc(t("Load rev {R}").split("{R}").join(String(c.rev)))+'</button>'
          +'<button type="button" class="btn primary" id="ecNo">'+esc(t("Keep rev {R}").split("{R}").join(String(active.rev)))+'</button>'
        : '<button type="button" class="btn" id="ecNo">'+esc(t(replacing && !fresh ? "Keep current" : "Not now"))+'</button>'
          +'<button type="button" class="btn primary" id="ecYes">'+esc(t("Load rev {R}").split("{R}").join(String(c.rev)))+'</button>')
      +'</div></div>';
  } else
  wrap.innerHTML=
    /* REPLACING IS THE MIRROR OF LOADING, ruled 2026-09-17: one catalog is being put down and
       another taken up, which the question asks and no sentence beneath it can improve on. The
       two editions of ONE catalog say what happens to this desk's own work, which the screen
       cannot show. */
    '<h3 id="ecTitle">'+esc(t(olderSure||older?"Older catalog file found":updating && !plain?"Updated catalog file found"
        :replacing?"Replace catalog?":"Load catalog file?"))+'</h3>'
    +(olderSure
        ? '<p class="ec-warn">'+esc(t("This revision is older than the one in use on this desk, so some of its replies may be out of date."))+'</p>'
        : olderSaid
        ? '<p class="ec-warn">'+esc(t("By its own revision number, this file is older than the catalog in use on this desk."))+'</p>'
        : '')
    // Name and edition on one line, counts on the next: WHICH catalog, then how big it is.
    +'<div class="ec-what"><b>'+esc(shownName)+'</b>'
    +offerEditionHtml(editionNameOf(c))+whence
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
    +(under ? '<p class="ec-sub">'+under+'</p>' : '')
    +trustLines
    +'<div class="tour-actions">'
    +'<button type="button" class="btn" id="ecNo">'+esc(t(olderSure?"Keep the newer one":replacing && !fresh?"Keep current":"Not now"))+'</button>'
    +'<button type="button" class="btn primary" id="ecYes">'+esc(t(olderSure?"Open the older revision":older?"Load it anyway":updating && !plain?"Load the new revision":"Confirm"))+'</button>'
    +'</div>';
  cutLeaves();
  if(fresh){ edWaiting={c:c, src:src}; paintCatWaiting(); }
  const arriving=fresh && !src.asked && !src.reopened;
  if(arriving) arriveAtName(wrap);
  document.body.appendChild(wrap);
  // Placed against the indicator, and again on a resize, since it may outlive one.
  const place=()=>{
    const at=document.getElementById("catNow"), r=at && at.getBoundingClientRect();
    /* A LONG LIST SCROLLS INSIDE THE BUBBLE, so the bubble still hangs below the name rather than beside it,
       and ends above the round buttons: 10 is bubble.js's gap below a target, 76 the buttons' row with the
       same gap over it (bottom 22, height 44), and one more for its strict test. */
    const box=wrap.querySelector(".ec-change");
    // Measured with the middle as the scrolled part; paintScrolls decides again below.
    wrap.classList.remove("e-rv-tight");
    if(box){
      box.style.maxHeight="";
      // What the bubble's scrolled part hides counts too: the list gives way before that part scrolls.
      const body=wrap.querySelector(".e-rv-body"), hid=()=>body ? body.scrollHeight-body.clientHeight||0 : 0;
      const over=(r && r.width) ? wrap.offsetHeight+hid()-(innerHeight-Math.ceil(r.bottom)-87) : 0;
      if(over>0) box.style.maxHeight=Math.max(96,box.offsetHeight-over)+"px";
      // The bubble's own height limit may be the lower one.
      if(hid()>0) box.style.maxHeight=Math.max(96,box.offsetHeight-hid())+"px";
    }
    placeBubble(wrap, (r && r.width) ? {top:r.top, left:r.left, width:r.width, height:r.height}
      : {top:0, left:innerWidth-24, width:0, height:40}, {width:dressed ? 380 : 340});
    paintScrolls(wrap);
  };
  place();
  wireScrolls(wrap);
  addEventListener("resize",place);
  // A verification still running when the bubble opened adds its line once it has an answer.
  if(!wrap.querySelector(".ec-trust")) catalogTrust(c).then(state=>{
    const line=trustOfferLine(state,updating,trustLed(c));
    if(!line || !wrap.isConnected || wrap.querySelector(".ec-trust") || wrap.querySelector(".ec-signer")) return;
    addOfferLine(wrap,trustHtml(line));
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
    // A file somebody pointed at is told declined, so the shell lets go of a file this launch was opened with.
    if(src.asked) tellDeclined(c);
    if(src.declined) src.declined();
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
      ed:editionNameOf(c), name:catalogShownName(src.file||"")||t("Unnamed catalog"),
      keep:answer("#ecNo"), load:answer("#ecYes"),
      taken:()=>{
        if(!dressed){ repaintEditionRows(wrap,c,active,changes); return; }
        const box=wrap.querySelector(".ec-change");
        if(box) box.innerHTML=offerNewsHtml(c,active,changes,id=>teamTextTaken(c,id)).box;
      },
      back:()=>{ closeModal(); if(library) hooks.openManage(); wrap.hidden=false; place(); diff.focus(); }});
  };
  // Only an act of somebody's takes the keyboard; a file found at boot leaves it in the search.
  if(src.asked || src.reopened){ const first=wrap.querySelector(revOlder && dressed ? "#ecNo" : "#ecYes"); if(first) first.focus(); }
  // The offer takes no focus, so the ear is told where it is.
  if(arriving) editionSay(editionSaid(ed,t("Rev {R} is waiting to be loaded. The offer is under the catalog's name."),
    t("Revision {E} is waiting to be loaded. The offer is under the catalog's name.")));
  return true;
}
/* A FILE THAT MAY BE THE TEAM LEADER'S NEXT REVISION, before its signature is read: found rather than pointed at, from inside
   the team, a signed file of a catalog in use that came from a pinned lead. Its number is judged once the signature is read, with who
   writes the catalog asked afresh (leadDue). Anything else is asked about at once, as before. */
function leadNextMaybe(c,src,active){
  if(!active || !heldFromLead() || src.asked || src.reopened || typeof src.accept!=="function") return false;
  if(src.offTeam) return false; /* plant:lead-next-team */
  const doc=catalogDocOf(c), signed=!!(doc && doc.sig && doc.sig.keyId);
  return isCatalogUpdate(c,active) && String(c.id||"")!=="" && String(c.id)===String(active.id||"") && signed;
}
/* Newer than the catalog in use by its number and of no earlier date, or, where somebody else writes it now, that writer's whatever its number. */
function leadDue(c,held){ return heldChangedHands(String(c.id||"")) ? signedByWriter(c) : +c.rev>(+held.rev||0) && !catalogEditionOlder(c.version,held.version); }
/* THE TEAM LEADER'S NEXT REVISION WAITS FOR A GAP between conversations, then loads by the accept a Yes would run, and says once
   what it brought. While it waits the name wears the waiting dot, and a press on it loads it at once (loadLeadNow). A higher rev
   takes the place of one waiting; one no longer newer than the catalog in use is dropped. */
const GAP_EVERY_MS=2000;
let gapNext=null, gapTimer=0;
function loadAtGap(c,src){
  leadNoteFound(c);
  if(gapNext && +gapNext.c.rev>+c.rev && leadStillDue(gapNext,storedCatalog())) return;
  gapNext={c:c, src:src};
  tryGap();
}
function tryGap(){
  clearTimeout(gapTimer); gapTimer=0;
  const w=gapNext, held=storedCatalog();
  if(!w) return;
  if(!leadStillDue(w,held)){ gapNext=null; paintCatWaiting(); return; }
  if(!atGap()){ gapTimer=setTimeout(tryGap,GAP_EVERY_MS); if(gapTimer && gapTimer.unref) gapTimer.unref(); paintCatWaiting(); return; } /* plant:gap-waits */
  loadLeadNow();
}
/* The waiting revision loaded now, by the gap or by a press on the dot: taken off the wait first, so it loads and is said once, and
   judged again, so one no longer due (the held catalog not the team leader's, or a newer one loaded) loads nothing and the dot goes. */
function loadLeadNow(pressed){
  const w=gapNext, held=storedCatalog();
  clearTimeout(gapTimer); gapTimer=0; gapNext=null;
  if(!leadStillDue(w,held)){ paintCatWaiting(); return; }
  acceptOffer(w.c,eCatalogSignature(w.c),w.src,{held:held, changes:editionChanges(held,w.c,pack), name:editionNameOf(w.c), told:true, pressed:pressed===true});
}
function leadStillDue(w,held){
  return !!w && !!held && heldFromLead() && (signedAsHeld(w.c) || signedByLead(w.c)) && eCatalogSignature(held)!==eCatalogSignature(w.c) && isCatalogUpdate(w.c,held) && leadDue(w.c,held); /* plant:lead-still-due */
}
/* The revision waiting for a gap, judged again when the name asks: one no longer due is dropped, never shown as waiting. */
function waitingNow(){
  if(gapNext && !leadStillDue(gapNext,storedCatalog())){ clearTimeout(gapTimer); gapTimer=0; gapNext=null; }
  return gapNext ? gapNext.c : null;
}
const up=n=>!!n && !n.hidden && !n.classList.contains("e-gone");
/* THE CATALOG OF A TEAM AN ADMINISTRATOR'S ORDER BROUGHT, loaded with no press at the first gap between conversations, whatever is in use:
   that one is kept on the desk's list first, and where it cannot be nothing changes and a later try is made. Read as an unasked find is, so
   only bytes the team's own lead signed load. Once in, the shell is told and its bubble says so. */
let arriving=null, arriveTimer=0, arriveBusy=false;
const ARRIVE_AGAIN_MS=60000, ARRIVE_REFUSED_MS=3600000;
function teamArrived(a){
  /* The shell's view comes often and says the same arrival: one being read stays the one waited for. */
  if(!(a && arriving && a.team===arriving.team && a.file===arriving.file)) arriving=a && a.file ? a : null;
  if(arriving && !arriveBusy && !arriveTimer) tryArrive();
}
function arriveLater(ms){
  clearTimeout(arriveTimer);
  arriveTimer=setTimeout(()=>{ arriveTimer=0; tryArrive(); },ms);
  if(arriveTimer && arriveTimer.unref) arriveTimer.unref();
}
function tryArrive(){
  const a=arriving;
  if(!a || arriveBusy) return;
  if(!atGap()){ arriveLater(GAP_EVERY_MS); return; }
  arriveBusy=true;
  eReadCatalogFile(a.file,"",false,true).then(got=>{
    const c=got && got.text ? parseCatalogFile(got.text) : null;
    return c ? whenTrusted(c).then(s=>s===V2_SIG_VALID ? c : null) : null;
  }).catch(()=>null).then(c=>{
    arriveBusy=false;
    if(!c || arriving!==a){ if(arriving) arriveLater(ARRIVE_AGAIN_MS); return; }
    /* Read again: a conversation may have begun while the file was. */
    if(!atGap()){ arriveLater(GAP_EVERY_MS); return; }
    const sig=eCatalogSignature(c), landed=()=>{ const now=storedCatalog(); return !!now && eCatalogSignature(now)===sig; };
    if(!landed()) activateCatalog(c,{sig:sig, file:a.file, fileAt:0, keep:true});
    /* Refused, which the desk has said, or asking about replies made with no catalog: not asked again within the hour. */
    if(!landed()){ arriveLater(ARRIVE_REFUSED_MS); return; }
    arriving=null;
    teamArrivedTold("in");
    paintCatalogList();
  });
}
onTeamArrived(teamArrived);
/* THE JOINED TEAM'S CATALOG, WHERE ANOTHER STAYS IN USE, is offered by the Replace question between conversations, once for that team.
   The store holds {team: file} while the question is owed, so a desk closed first asks at its next start, and {team: ""} once answered,
   for as long as that membership lasts. */
const ASK_KEY="eTeamCatalogAsk";
const askedNow=new Set();
let askTimer=0, askBusy=false;
function askStore(){
  try{ const v=JSON.parse(lsGet(ASK_KEY)||"{}"); return v && typeof v==="object" && !Array.isArray(v) ? v : {}; }catch(e){ return {}; }
}
function askNote(team,file){ const all=askStore(); all[team]=file; lsSet(ASK_KEY,JSON.stringify(all)); }
/* `on` is the teams this desk is on, or null where the view does not say. */
function teamCatalogComes(c,on){
  const all=askStore(), gone=on ? Object.keys(all).filter(k=>!on.includes(k)) : [];
  if(gone.length){ for(const k of gone){ delete all[k]; askedNow.delete(k); } lsSet(ASK_KEY,JSON.stringify(all)); } /* plant:ask-membership */
  if(c && all[c.team]!=="" && all[c.team]!==c.file) askNote(c.team,c.file);
  if(!askTimer) askTeamCatalog();
}
function askLater(ms){
  clearTimeout(askTimer);
  askTimer=setTimeout(()=>{ askTimer=0; askTeamCatalog(); },ms);
  if(askTimer && askTimer.unref) askTimer.unref();
}
/* The file as it stands now. The listing is asked for with it: what is kept when this one is taken is judged by it. */
function askRead(file){
  return Promise.all([eReadCatalogFile(file,"",false,true), eCatalogFiles()])
    .then(([got])=>({got:got, c:got && got.text ? parseCatalogFile(got.text) : null})).catch(()=>({got:null, c:null}));
}
/* An open Library lists it with its own Load. */
function askWaits(){ return !atGap() || offerUp() || !!document.getElementById("mgCatList"); }
function askTeamCatalog(){
  const all=askStore(), team=Object.keys(all).find(k=>all[k] && !askedNow.has(k) && teamLeads().some(l=>l.team===k && !l.removed && !l.off));
  if(!team || askBusy) return;
  if(askWaits()){ askLater(GAP_EVERY_MS); return; }
  const file=all[team], done=()=>askNote(team,""), again=()=>{ askedNow.delete(team); askLater(GAP_EVERY_MS); };
  askBusy=true;
  askRead(file).then(({c})=>{
    askBusy=false;
    if(!c){ askLater(ARRIVE_AGAIN_MS); return; }
    const held=storedCatalog();
    if(held && c.id && String(held.id||"")===String(c.id)){ done(); return; }
    if(askWaits()){ askLater(GAP_EVERY_MS); return; }
    askedNow.add(team);
    /* A newer revision may come under the question: the Yes loads the file read then. */
    const load=()=>askRead(file).then(({got, c:now})=>{
      if(!now){ toastRefusal(fileReadLine(file, fileReadCode(got))); again(); return; }
      const sig=eCatalogSignature(now);
      catalogTrust(now);
      return whenTrusted(now).then(()=>{
        if(!activateCatalog(now,{sig:sig, file:file, fileAt:0})) return;
        done();
        if(sig!==eCatalogSignature(c)) leadNotesAsked(now);
      });
    });
    const shown=eOfferCatalogDialog(c,{file:file, foundHtml:eFoundHtml(file,""), located:true, refusedKey:"CatalogNo", force:true, fromList:true,
      declined:done, dropped:again, accept:load}); /* plant:ask-reads */
    if(!shown) done();
  });
}
onTeamComes(teamCatalogComes);
onHeldOff(heldOff,heldPrintKnown);
onJoinPainted(()=>{ paintCatNow(); paintCatalogList(); });
/* The picker standing, as the shell says: a copy from it names a reply by its id alone, so a revision loaded under it would paste words
   it never showed. Its going down looks for the gap at once. */
let pickStanding=false;
function setPickStanding(on){
  pickStanding=!!on;
  if(!pickStanding && gapNext) tryGap();
  if(!pickStanding && arriving) tryArrive();
}
function offerUp(){ return up(document.getElementById("eCatalogOffer")); }
/* The gap: the door down, no tour, no timeline open, no question or Undo standing (a notice is no question), and the tabs between
   conversations. No tabs to ask is no gap. */
function atGap(){
  const tour=typeof hooks.tourActive==="function" && !!hooks.tourActive();
  const lanes=!!document.body && document.body.classList.contains("e-lanes");
  const asking=Array.from(document.querySelectorAll(".bub-ask")).some(n=>up(n) && n.getAttribute("role")!=="status");
  if(doorHolds() || tour || lanes || asking || pickStanding || up(document.getElementById("eUndo"))) return false; /* plant:gap-held */
  return typeof hooks.betweenConversations==="function" && !!hooks.betweenConversations();
}
/* AN EDITION LOADED: its marks are written into the catalog's layer before the desk starts again, so the first
   paint wears them, and taken back if the load did not land. What it brought is then said once and shown once.
   Whether it landed is read once accept has settled: Import's two routes load after a promise and return it. */
function acceptOffer(c,sig,src,ed){
  // What it means for this desk is read before the load settles the agent's own words.
  const news=ed ? joinNews(newsFor(c), newsFrom(ed.held,c,ed.changes,ed.name)) : null;
  const marks=ed ? editionMarksFrom(ed.held,ed.changes,ed.name) : null;
  const was=ed ? keepEditionMarks(c,marks) : null, wasNews=ed ? keepNews(c,news) : null;
  if(ed && ed.told) leadNoteLoads(c,ed.changes.counts);
  Promise.resolve(src.accept(sig)).then(()=>{
    const now=storedCatalog(), landed=!!now && eCatalogSignature(now)===sig;
    if(ed && !landed){ putEditionMarksBack(c,was); putNewsBack(c,wasNews); }
    if(landed && !(ed && ed.told)) leadNotesAsked(c);
    paintCatWaiting();
    if(!ed || !landed) return;
    revisionLanded(!ed.told || !!ed.pressed); /* plant:lead-next-told */
    paintCatWaiting();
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
   edition of the catalog in use that is not the one loaded; otherwise the name is inert again. The team leader's next
   revision waiting for a gap wears the same dot first, and its press loads it with nothing asked. The leader's notes
   folded away (lead-notes.js) wear it last, and its press opens them. */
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
  paintRevisionName(el);
}
function reopenWaiting(){
  const w=edWaiting, up=document.getElementById("eCatalogOffer");
  if(!w) return;
  if(up && !up.classList.contains("e-gone")){ const yes=up.querySelector("#ecYes"); if(yes) yes.focus(); return; }
  eOfferCatalogDialog(w.c,Object.assign({},w.src,{force:true, reopened:true}));
}
/* THE FILE DIALOG'S CATALOG, asked about in the same bubble as every other route. */
function eOfferPickedCatalog(c,name,accept,offTeam){
  const shown=eOfferCatalogDialog(c,{file:name, foundHtml:eFoundHtml(name,""), located:true, force:true, asked:true,
    direct:!offTeam, offTeam:!!offTeam, accept:()=>accept()});
  if(!shown) toastIfSameCatalog(c);
}
/* A catalog no route named a file for is unnamed, in the interface's language. */
function shownCatalogName(n){ return n || t("Unnamed catalog"); }
/* THE LIBRARY, NAMED FOR THE TEAM LEADER: the list's rows by id, the name each shows, and which is loaded. The shell judges which may be named. */
function libraryRows(all,held,kept){
  const files=all.filter(f=>!f.desk), mine=eLoadedCatalogFile(), heldId=held?String(held.id||""):"";
  let onAt=mine?files.findIndex(f=>f.name===mine):-1;
  if(onAt<0 && held) onAt=files.findIndex(f=>isCatalogUpdate(f,held));
  const out=files.map((f,i)=>({id:String(f.id||""), name:catalogShownName(f.name), loaded:i===onAt})).filter(r=>r.id);
  if((held||catalogLoaded()||(cards||[]).length) && onAt<0 && heldId && !all.some(f=>f.desk && f.id===heldId))
    out.unshift({id:heldId, name:shownCatalogName(catalogFileName()), loaded:true});
  keptShown(kept,heldId,files).forEach(r=>out.push({id:r.id, name:shownCatalogName(r.from), loaded:false})); /* plant:library-rows-kept */
  return out;
}
function libraryTell(all){
  return Promise.all([all?Promise.resolve(all):eCatalogFiles(), teamContent()]).then(([files,content])=>{
    if(!content || !content.team) return null;
    return tellLibrary(libraryRows(files||[],storedCatalog(),listKept()));
  }).catch(()=>null);
}
/* THE TOP BAR SAYS WHICH CATALOG IS LOADED, and nothing else: inert, and no replacement for the
   Library. What is applied decides, as in the Library's list. */
function paintCatNow(){
  libraryTell();
  const el=document.getElementById("catNow");
  if(!el) return;
  // The file's name, extension and all, so the file is known again among the person's own.
  const shown=catalogFileName();
  const own=el.querySelector(".cn-name"), none=el.querySelector(".cn-none");
  if(own){ own.textContent=shown; own.hidden=!shown; if(shown) markCut(own); }
  // The sweep translates from the English it finds recorded here, so a language switch follows.
  if(none){ const some=!!(storedCatalog()||catalogLoaded()), key=some?"Unnamed catalog":"No catalog loaded", order=some ? null : teamOrder();
    none.setAttribute("data-i18n-text",key); none.textContent=t(key); none.hidden=!!shown;
    /* A name inside it is no word of the interface's, so the sweep passes it by while it stands. */
    if(order){ none.setAttribute("data-i18n-skip",""); none.eSkips=true; }
    else if(none.eSkips){ none.removeAttribute("data-i18n-skip"); none.eSkips=false; }
    if(order) none.textContent=orderJoinTitle(order); }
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

/* The desktop host watches the file beside Etiuda and hands over its text when it changes, spec 11.5: an edit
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
/* Whether the listing still holds the edition an offer names: that file's name holding the same bytes, or the same id
   and the same pin under another name. A colleague's file and a built-in file do not count. */
function listingHolds(c, file, files){
  const name=String(file||""), id=String(c&&c.id||""), pin=offerPin(c);
  return (files||[]).some(f=>{
    if(!f || f.desk || f.builtIn) return false;
    if(name && f.name===name && (!pin || !f.sha || f.sha===pin)) return true; /* plant:listing-pin */
    return !!(id && pin && String(f.id||"")===id && f.sha===pin);
  });
}
/* An offer that came from the catalog folder, and the waiting dot beside the name, go when that edition leaves
   the listing. A file pointed at outside the folder is left as it stands. */
function dropOffersLeft(all){
  const files=(all||[]).filter(f=>f && !f.desk && !f.builtIn);
  if(offerShown && offerShown.src && offerShown.src.fromList && !listingHolds(offerShown.c, offerShown.src.file, files)){
    const close=offerShown.close, dropped=offerShown.src.dropped;
    offerShown=null;
    if(typeof close==="function") close();
    if(dropped) dropped();
  }
  if(edWaiting && edWaiting.src && edWaiting.src.fromList && !listingHolds(edWaiting.c, edWaiting.src.file, files)){
    edWaiting=null;
    paintCatWaiting();
  }
  if(gapNext && gapNext.src && gapNext.src.fromList && !listingHolds(gapNext.c, gapNext.src.file, files)){ gapNext=null; clearTimeout(gapTimer); paintCatWaiting(); }
}
/* ---- A TEAM CATALOG MADE FROM THIS DESK'S OWN (board 1015). The shell hands the trusted team file's entries naming this desk; the
   page matches each `original`, the SHA-256 of a desk file's own id, against the desk files this desk would write for its own
   catalogs. A match draws one line on the team catalog's row and asks nothing. ---- */
/* `catalogs` is [{id, title}], this desk's own as ownCatalogs lists them; a match carries the title of the one it was made from. */
function adoptedMatches(list,me,catalogs){
  if(!me || !me.id) return [];
  const own=(catalogs||[]).filter(x=>x && x.id).map(x=>({fileId:branchFileId(me,{id:x.id}), title:String(x.title||"")}));
  const hashOf=id=>sha256Hex(new TextEncoder().encode(String(id)));
  const out=[];
  (list||[]).forEach(a=>{
    if(!a || a.desk!==me.id || out.some(m=>m.catalog===a.catalog)) return;
    const o=own.find(x=>hashOf(x.fileId)===a.original); /* plant:adopted-original */
    if(o) out.push({catalog:String(a.catalog), fileId:o.fileId, title:o.title});
  });
  return out;
}
/* This desk's own catalogs as the matcher reads them: the one in use (or the empty desk's own), each catalog file in the folder, and
   each catalog kept on this desk. */
function ownCatalogs(held,files,kept){
  const lo=held ? null : looseOrigin(false);
  const inUse=held ? String(held.id||"") : lo ? lo.id : "";
  const out=inUse ? [{id:inUse, title:shownCatalogName(catalogNameOfFile(catalogFileName()))}] : [];
  (files||[]).forEach(f=>{ if(f && f.id && !f.desk) out.push({id:String(f.id), title:catalogNameOfFile(f.name)}); });
  (kept||[]).forEach(r=>out.push({id:r.id, title:shownCatalogName(catalogNameOfFile(r.from))}));
  return out;
}
function adoptedLead(){
  const tl=teamLeads().filter(l=>l&&!l.removed);
  return (tl[0]&&tl[0].lead)||"";
}
/* Each placeholder filled once: TITLE arrives as markup, LEAD is escaped here. */
function adoptedFill(line,vals){
  return esc(line).replace(/\{(TITLE|LEAD)\}/g,(x,k)=>k==="TITLE" ? vals.TITLE : esc(String(vals[k]==null?"":vals[k])));
}
/* The team catalog ids a listing matches to this desk's own, which the lineage offers leave alone: the line on the team's row is
   what tells the author, and no "Replace catalog?" follows it. */
function checkAdopted(all){
  return Promise.all([eCatalogAdopted(),eBranchIdentity(false)]).then(([list,me])=>{
    if(!list.length) return new Set();
    return new Set(adoptedMatches(list,me,ownCatalogs(storedCatalog(),all,listKept())).map(m=>m.catalog));
  }).catch(()=>new Set());
}
function ecAdoptLineHtml(html){
  return '<small class="ec-adopt">'+sxIcon("people")+'<span>'+html+'</span></small>';
}
/* The team catalog's line; only a match draws it, so only the author's desk has it. */
function adoptedMadeHtml(title,lead){
  return ecAdoptLineHtml(adoptedFill(t(lead ? "Made from your own {TITLE} by {LEAD}" : "Made from your own {TITLE}"), {TITLE:esc(title), LEAD:lead}));
}
/* What the list adds for board 1015: adoptFor(id, teamRow), the "Made from" line a team catalog's row carries. */
function adoptedListParts(adopted,me,own){
  const matches=adoptedMatches(adopted,me,own), lead=adoptedLead();
  const adoptFor=(id,teamRow)=>teamRow ? matches.filter(m=>m.catalog===id).map(m=>adoptedMadeHtml(m.title,lead)).join("") : "";
  return {matches, adoptFor, grouped:matches.length>0};
}
/* ---- THE KEPT ROWS: a catalog kept on this desk (catalog-file.js keepOutgoing) has a row under its panel, as a folder file has, with
   Load and Remove from list. ---- */
/* Hidden while it is the catalog in use, whose row the head row is, and while a folder file of its id has a row. */
function keptShown(kept,heldId,files){
  return (kept||[]).filter(r=>r.id!==heldId && !(files||[]).some(f=>f && !f.desk && String(f.id||"")===r.id));
}
function keptCounts(c){
  return catalogCountsLine("{CARDS} · {MACROS} · {INTENTS} · {CATEGORIES}",
    (c.cards||[]).length, catalogMacroCount(c), catalogIntentCount(c), Object.keys(c.categories||{}).length);
}
/* LOAD on a kept row is the Load of a file somebody picked: the same bubble, the same take. */
function loadKept(id){
  const r=keptCatalog(id);
  if(!r) return;
  const c=r.catalog, name=String(r.from||"");
  const shown=eOfferCatalogDialog(c,{file:name, foundHtml:name ? eFoundHtml(name,"") : "", located:true, force:true, asked:true, direct:true,
    accept:sig=>activateCatalog(c,{sig:sig, from:name})});
  if(!shown) toastIfSameCatalog(c);
}
/* REMOVE FROM LIST on a kept row, which is not in use: the catalog goes from the list, its edits stay, and Undo puts it back. */
function removeKept(id,from){
  const left=listKept().some(k=>k.id===id && k.left===true), r=dropKept(id);
  if(!r){ toastRefusal(catalogStoreRefusal(eDeskFileShown())); return false; }
  paintCatalogList();
  const name=catalogShownName(r.from);
  /* The copywriter's words where the row said "No longer on this team": its folder went with the team, so nothing is said of a file. */
  const said=()=>left ? (name ? t("{TITLE} is off the list. The team no longer sends it to this computer.").split("{TITLE}").join(name)
    : t("The catalog is off the list. The team no longer sends it to this computer.")) : name ? t("{TITLE} is off the list; its file is untouched.").split("{TITLE}").join(name) : t("Removed from the list; the file is untouched.");
  offerUndo(said,()=>{
    if(!putKept(r)){ toastRefusal(catalogStoreRefusal(eDeskFileShown())); return false; }
    paintCatalogList();
    return true;
  },null,from);
  return true;
}
/* A group's heading, and its one plain sentence beside it. */
const EC_GROUP_SENTENCE=new Map([
  ["Team catalogs", "Published by the team leader. The whole team uses the same revision."],
  ["Personal catalogs", "Your own; one marked Private is never sent to the team."],
  ["Catalogs", "The catalog in use, and the others this desk holds."]
]);
/* Beside the Private marks, where a panel has them: what Private does and what an unmarked catalog shows the team leader. It is
   the member's whole control, so it is said here and nowhere else. */
function ecGroupHtml(word,marks){
  let hints=[];
  hints=marks && word!=="Team catalogs" ? [t("Private hides this catalog from the team leader."), t("Otherwise the team leader sees its name and whether it is in use, and can take a copy without asking.")] : []; /* plant:private-hints */
  const lead=hints.length && word==="Personal catalogs" ? [] : [word==="Team catalogs"?ecTeamSentence():t(EC_GROUP_SENTENCE.get(word))];
  return '<div class="ec-group"><button type="button" class="ec-tw" aria-expanded="'+(ecFolded.has(word)?"false":"true")+'" aria-label="'+esc(t(word))+'"></button>'
    +'<span>'+esc(t(word))+'</span>'+lead.map(s=>'<small>'+esc(s)+'</small>').join("")
    +hints.map(s=>'<small class="ec-privhint">'+esc(s)+'</small>').join("")+'</div>';
}
/* The team group's sentence names the team where the desk is on one team: by its own name with the lead beside it, else by its lead alone.
   One it was taken off, or that an order still waits to let it into, is no team it is on. */
function ecTeamSentence(){
  const order=teamOrder(), on=teamLeads().filter(l=>l&&!l.removed&&!l.off&&!(order&&order.team===l.team));
  let name="";
  name=on.length===1?teamNameOf(on[0]):""; /* plant:library-team-name */
  const who=on.length===1 ? leadFull(on[0].lead) : "";
  if(!name) return who ? t("{LEAD}'s team: everyone on the team works from the same revision.").split("{LEAD}").join(who) : t(EC_GROUP_SENTENCE.get("Team catalogs"));
  const lead=String(on[0].lead||"");
  return (lead?t("{TEAM}, led by {LEAD}: everyone on the team works from the same revision."):t("{TEAM}: everyone on the team works from the same revision."))
    .replace(/\{TEAM\}|\{LEAD\}/g,m=>m==="{TEAM}"?name:lead);
}
/* THE TABLE'S COLUMN NAMES, once over every group, and not over a single group, whose title stands for them; each row is a subgrid of the list's one grid, so the columns line up in any
   language. `share` false leaves out the Sharing heading, whose column then takes no room while its cells are empty (a desk with no team). */
function ecColsHtml(share){
  const col=w=>'<span>'+esc(t(w))+'</span>';
  return '<div class="ec-cols">'+col("Catalog")+col("Revision")+col("Contents")+(share?col("Sharing"):'')+'</div>';
}
/* A GROUP OF CATALOGS folds under its title and sentence. Folded groups stay folded while the desk runs; `share` asks for the
   Private words under the title. */
const ecFolded=new Set();
function ecPanelHtml(word,rows,share){
  return '<section class="sx-card ec-pn'+(ecFolded.has(word)?" ec-folded":"")+'" data-ec-panel="'+esc(word)+'">'
    +ecGroupHtml(word,share)+'<div class="ec-body">'+rows.join("")+'</div></section>';
}
/* A LIBRARY SEARCH over the catalogs: only the rows that hold the words stand, a group with none goes, a folded group opens
   while words stand. `match` is null with no search; the next paint asks it again. */
let ecMatch=null;
const ecRowText=r=>Array.from(r.children).filter(c=>!c.classList.contains("ec-acts")).map(c=>c.textContent).join(" ");
function ecFind(sec,match){
  ecMatch=match;
  return ecApplyFind(sec);
}
function ecApplyFind(sec){
  let hit=false;
  const show=(el,on)=>{ if(on) el.removeAttribute("hidden"); else el.setAttribute("hidden",""); };
  sec.querySelectorAll(".ec-pn").forEach(pn=>{
    const title=pn.querySelector(":scope>.ec-group>span"), whole=!!ecMatch && !!title && ecMatch(title.textContent);
    const rows=Array.from(pn.querySelectorAll(pn.classList.contains("ec-here") ? ".set-row" : ".ec-row"));
    let any=false;
    rows.forEach(r=>{
      const on=!ecMatch || whole || ecMatch(pn.classList.contains("ec-here") ? r.textContent : ecRowText(r));
      show(r,on); if(on) any=true;
    });
    const stands=!ecMatch || whole || any;
    show(pn,stands);
    const word=pn.getAttribute("data-ec-panel");
    if(word) pn.classList.toggle("ec-folded",!ecMatch && ecFolded.has(word));
    if(word) { const tw=pn.querySelector(".ec-tw"); if(tw) tw.setAttribute("aria-expanded",pn.classList.contains("ec-folded")?"false":"true"); }
    if(ecMatch && stands) hit=true;
  });
  const cols=sec.querySelector(".ec-cols");
  if(cols) show(cols,!ecMatch || Array.from(sec.querySelectorAll(".ec-pn[data-ec-panel]")).some(p=>!p.hidden));
  return hit;
}
/* The panels: Team catalogs and Personal catalogs where the desk is on a team or one of its own was taken up by the team, and one
   Catalogs panel otherwise. A row is the team's where the lead signed its file; the catalog in use stands first in its panel, the rest
   in the host's order, and desks with nothing here to hang from stand at the foot. */
function ecGroupedRows(tops,under,alone,grouped,onTeam){
  const withUnder=k=>[tops[k].html].concat(under[k]);
  const all=tops.map((x,k)=>k), firstOn=ks=>ks.filter(k=>tops[k].on).concat(ks.filter(k=>!tops[k].on));
  const rowsOf=ks=>[].concat(...firstOn(ks).map(withUnder));
  if(!grouped) return all.length || alone.length ? [ecPanelHtml("Catalogs",rowsOf(all).concat(alone),!!onTeam || all.some(k=>tops[k].team))] : [];
  const team=all.filter(k=>tops[k].team), own=all.filter(k=>!tops[k].team);
  return (team.length ? [ecPanelHtml("Team catalogs",rowsOf(team),true)] : [])
    .concat(own.length || alone.length ? [ecPanelHtml("Personal catalogs",rowsOf(own).concat(alone),!!onTeam)] : []);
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
  libraryTell(all);
  const adoptedIds=checkAdopted(all);
  if(lsGet("eNotifyCatalogOff")!=="1"){
    const tLeads=teamLeads().filter(l=>l&&!l.removed);
    if(tLeads.length>0){
      const leadName=(tLeads[0]&&tLeads[0].lead)||"";
      /* The catalog an order brings loads by itself and has its own bubble. */
      for(const f of teamOrder()||arriving ? [] : listingNoticeFiles(all,storedCatalog())){
        const key=f.id||f.name;
        if(key && !listingNotified.has(key)){
          listingNotified.add(key);
          const catName=catalogShownName(f.name);
          const title=leadName?t("A new catalog from {LEAD}").split("{LEAD}").join(leadName):t("A new catalog from the team leader");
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
    const offer=()=>{ eOfferCatalog(c,f.name,eCatalogFolder(),false,false,false,!!got.notOnTeam); return true; };
    return mustBeValid ? whenTrusted(c).then(s=>s===V2_SIG_VALID && offer()) : offer();
  }).catch(()=>false);
}
function offerFromListing(files,held,skip){
  const higher=files.filter(f=>f.id===held.id && f.rev>(+held.rev||0)).sort((a,b)=>b.rev-a.rev||b.mtime-a.mtime)[0];
  if(higher){ offerListed(higher,false); return; }
  /* Asked afresh, since the leader may have let an author write it, or stopped one, while this page was open. */
  const back=files.filter(f=>f.id===held.id && f.leadSigned===true && f.sha!==held.pin).sort((a,b)=>b.rev-a.rev||b.mtime-a.mtime)[0];
  if(back) leadsAsked().then(()=>{ if(heldChangedHands(held.id)) offerListed(back,true); });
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
/* What the revision's bubble needs of this module, handed over at boot. */
function wireCatalogRevision(){
  wireRevision({atGap:atGap, offerUp:offerUp, reopen:reopenWaiting, paint:paintCatWaiting,
    loadNow:()=>loadLeadNow(true), /* plant:lead-press */
    waiting:waitingNow, offered:()=>edWaiting ? edWaiting.c : null,
    openCount:()=>{ snapshotActiveTab(); return tabs.filter(tabHasWork).length; },
    leadName:()=>{ const l=teamLeads().find(x=>!x.removed && x.lead); return l ? leadFull(l.lead) : ""; }});
}
function wireHostCatalogWatch(){
  wireCatalogRevision();
  // The notes nobody closed before this start, once the desk stands.
  setTimeout(paintCatWaiting,0);
  eOnTeamSaid(settleSaid); /* plant:team-said-heard */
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
  /* That wait is a problem that stands in the status text, with no button, heard once through the live region the marks use;
     a host that says there is none any more takes it down, and a newer desk starting takes it with the page. */
  const waitsForNewer=v=>revisionBlocked("newer", v && v.version ? {key:v.version, version:v.version} : null);
  if(newer && newer.version) setTimeout(()=>{ whenDoorLowers(()=>{ try{ waitsForNewer(newer); }catch(e){} }); },cold?2800:1400);
  if(typeof h.onCatalogNewer==="function") h.onCatalogNewer(v=>{ if(v && v.version) whenDoorLowers(()=>waitsForNewer(v)); else waitsForNewer(null); });
  eOnCatalogListing(onCatalogListing);
  if(typeof h.onPickStanding==="function") h.onPickStanding(setPickStanding);
  h.onCatalogFile((text,name,where,asked,why,builtIn,notOnTeam,code)=>{
    takeHostCatalogFile([text,name,where,asked,why,builtIn,notOnTeam,code]);
  });
}
export {
  atGap,
  paintCatalogList,
  ecFind,
  eOfferCatalog,
  eOfferCatalogAtBoot,
  acceptOffer,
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
