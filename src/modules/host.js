import { $, focusRingOn } from "./dom.js";
import { t, toastRefusal } from "./ui-lang.js";
import { lsGet, lsSet, lsPut, nsGet, eLayer, layerNsOf, eDeskTake, eDeskShut, noteDeskLayers } from "./storage.js";
import { eCatalog, eCatalogAccepted, eCatalogHanded, storedCatalog } from "./catalog.js";
import { pack, countsAt, setStatsFlush } from "./pack.js";
import { statsAnswer, statsDoc } from "./desk-stats.js";
import { E_VERSION } from "./env.js";
import { addTab, askClose, dropConversations } from "./tabs.js";
import { hooks } from "./hooks.js";
import { esc } from "./esc.js";

/* The desktop host, and the engine's whole knowledge of it: window.E_HOST is put there by the
   shell's preload and is absent in a browser, so nothing further down the tree asks what it is
   running in. Two body classes, because they are two facts. e-host: the window has no chrome of
   its own, so the band is the top bar and draws the three controls. e-backdrop: the host paints
   a material behind the window, so the band leaves its pixels for it. Windows 10 and Linux give
   the first without the second. */
function eHost(){
  try{ return (typeof window!=="undefined" && window.E_HOST) || null; }catch(e){ return null; }
}

/* ONE DRAW ASKS THE SHELL EACH QUESTION ONCE: a question holds the page until the shell answers, so while `fn` runs its answer is
   shared. Dropped as `fn` returns, so it never outlives the task that asked, and every later draw asks afresh. */
let eAsked=null;
function eAskOnce(fn){
  if(eAsked) return fn();
  eAsked=new Map();
  try{ return fn(); }finally{ eAsked=null; }
}
/* The shell's answer to one of E_HOST's questions, or null where there is no such question or it failed. */
function eAsk(name){
  const h=eHost();
  if(!h || typeof h[name]!=="function") return null;
  if(eAsked && eAsked.has(name)) return eAsked.get(name);
  let v=null;
  try{ v=h[name](); }catch(e){ v=null; }
  if(eAsked) eAsked.set(name,v);
  return v;
}

/* WHERE CATALOGS COME FROM, in one place so the screens that say it cannot drift: a host reads
   every .ec in a folder of the desk's own, newest first. The KEY outranks what the host answered,
   because the host answered at boot and Settings may have moved the folder since. Empty string
   where no host answers, which is the test every caller makes. */
const E_CATALOG_FOLDER_KEY="eCatalogFolder";
function eCatalogFolder(){
  const h=eHost(); if(!h) return "";
  return String(lsGet(E_CATALOG_FOLDER_KEY)||h.catalogFolder||"");
}
/* THE FOLDER AS WINDOWS NAMES IT, which is the last two segments: a full path is the answer to
   "where exactly" and belongs on hover, while the sentence in front of a person has to fit one
   line at the narrowest width the band allows. Either separator, since a setting may hold a path
   typed by hand, and the whole thing where there are not two segments to take. Any folder may be
   named; the catalog folder is the default. */
function eCatalogFolderShort(dir){
  const full=dir==null?eCatalogFolder():String(dir);
  const parts=full.split(/[\\/]+/).filter(Boolean);
  if(parts.length<2) return full;
  return parts.slice(-2).join(full.indexOf("\\")>-1?"\\":"/");
}
/* Opens that folder in the desk's own file manager. Answers true when it opened. Answers false
   in a browser, and false where it did not open, having said the reason in one line. A browser
   says nothing, because there is no folder there. */
function eOpenCatalogFolder(){
  const h=eHost();
  if(!h || typeof h.openCatalogFolder!=="function") return Promise.resolve(false);
  const say=why=>{
    if(why==="not-answering") toastRefusal(t("The catalog folder cannot be reached from this computer. Connect the network drive or start the program that syncs it, then open it again."));
    else if(why==="not-a-folder") toastRefusal(t("Settings names a file where the catalog folder should be, so nothing was opened. The folder can be chosen again from the Library."));
    else if(why==="could-not-open") toastRefusal(t("This computer did not open the catalog folder just now. Clicking the link again tries again."));
  };
  try{
    return Promise.resolve(h.openCatalogFolder()).then(v=>{
      if(v===true) return true;
      if(v && typeof v==="object" && v.ok===false){ say(String(v.why||"")); return false; }
      return false;
    }).catch(()=>false);
  }catch(e){ return Promise.resolve(false); }
}

/* A link to that folder answers a click, Enter and Space alike. */
function wireFolderLink(el){
  el.onclick=()=>eOpenCatalogFolder();
  el.onkeydown=e=>{ if(e.key==="Enter"||(e.key===" "&&focusRingOn(el))){ e.preventDefault(); e.stopPropagation(); if(!e.repeat) eOpenCatalogFolder(); } };
}
/* The ring beside the catalogs as text, "" in a browser and "" wherever the host has none. */
function eCatalogRing(){
  const h=eHost();
  if(!h || typeof h.catalogRing!=="function") return Promise.resolve("");
  try{ return Promise.resolve(h.catalogRing()).then(v=>typeof v==="string"?v:"").catch(()=>""); }
  catch(e){ return Promise.resolve(""); }
}
/* The leads this desk has pinned, [{keyId, public}] each well formed, and the author of a catalog the team's leader lets somebody else
   write, `catalog` naming the one it may sign; [] in a browser, wherever the host has none, and on a
   desk outside any team. */
function eCatalogLeads(){
  const h=eHost();
  if(!h || typeof h.catalogLeads!=="function") return Promise.resolve([]);
  const ok=l=>!!l && typeof l==="object" && typeof l.keyId==="string" && /^[0-9a-f]{64}$/.test(String(l.public||""));
  try{ return Promise.resolve(h.catalogLeads()).then(v=>Array.isArray(v)?v.filter(ok).map(l=>Object.assign({keyId:l.keyId, public:String(l.public)},l.catalog===undefined ? {} : {catalog:String(l.catalog)})):[]).catch(()=>[]); }
  catch(e){ return Promise.resolve([]); }
}
/* The team's adoptions naming this desk (board 1015), [{catalog, desk, original}] each well formed, [] in a browser and wherever the
   host has none. */
function eCatalogAdopted(){
  const h=eHost();
  if(!h || typeof h.catalogAdopted!=="function") return Promise.resolve([]);
  const ok=a=>!!a && typeof a==="object" && typeof a.catalog==="string" && !!a.catalog && /^k-[0-9a-f]{16}$/.test(String(a.desk||""))
    && /^[0-9a-f]{64}$/.test(String(a.original||""));
  try{ return Promise.resolve(h.catalogAdopted()).then(v=>Array.isArray(v)?v.filter(ok).map(a=>({catalog:a.catalog, desk:String(a.desk), original:String(a.original)})):[]).catch(()=>[]); }
  catch(e){ return Promise.resolve([]); }
}
/* The file this load is running, and the folder it was found in - which is not always the folder
   above: a catalog beside the installation still loads when the folder holds none. Where the
   engine refused the file the host named at boot, the file handed in its place answers, and the
   host's catalog is read first so that no caller is answered about a file about to be refused. */
function eHanded(){ if(!eHost()) return null; eCatalog(); return eCatalogHanded(); }
function eCatalogFile(){ const h=eHost(), o=eHanded(); return o?o.file:h?String(h.catalogFile||""):""; }
function eCatalogIn(){ const h=eHost(), o=eHanded(); return o?o.in:h?String(h.catalogIn||""):""; }
// True where that file is one Etiuda ships, whose folder the host never names.
function eCatalogBuiltIn(){ const h=eHost(), o=eHanded(); return o?o.builtIn:!!(h && h.catalogBuiltIn); }
/* When that file was last written, as the host read it at boot. 0 in a browser and 0 where the
   host has no file, which is what every caller tests. */
function eCatalogMtime(){ const h=eHost(), o=eHanded(); return o?o.mtime:h?(+h.catalogMtime||0):0; }
/* Whether that file arrived because somebody double-clicked it, rather than because it is the
   newest in the folder. False in a browser, where no file is ever handed to a launch, and false
   once the engine has refused it. */
function eOpenedWith(){ const h=eHost(); return !eHanded() && !!(h && h.openedWith); }
/* The catalog folder's own listing,
   [{name,mtime,cards,edition,macros,intents,cats,awaiting,sample,id,rev,grew,desk}],
   in the host's own order: newest first, the sample last whatever its date - the rule and the
   reason are at sampleLast in shell/main.js. Empty in a browser. Asked for when a screen paints,
   never cached: the folder is a setting. Every count is -1 and `edition` "" where the host could
   not read the file as a catalog; what each count means is written at ecCounts in shell/main.js. */
function mapListing(v){
  return Array.isArray(v)?v.map(f=>({name:String(f&&f.name||""),mtime:+(f&&f.mtime)||0,
                                           cards:(f&&f.cards!=null)?+f.cards:-1,
                                           edition:String(f&&f.edition||""),
                                           macros:(f&&f.macros!=null)?+f.macros:-1,
                                           intents:(f&&f.intents!=null)?+f.intents:-1,
                                           cats:(f&&f.cats!=null)?+f.cats:-1,
                                           /* Board 505's awaiting class, [{code,n}] in the
                                              file's declared order; empty for a file with
                                              nothing waiting and for one that did not read. */
                                           awaiting:(Array.isArray(f&&f.awaiting)?f.awaiting:[])
                                             .map(a=>({code:String(a&&a.code||""),n:+(a&&a.n)||0}))
                                             .filter(a=>a.code&&a.n>0),
                                           sample:!!(f&&f.sample),
                                           /* The catalog's own identity, for the rule of board
                                              431; empty where the file did not read. */
                                           id:String(f&&f.id||""),
                                           // SHA-256 of the file's signed bytes, the form a catalog's pin takes.
                                           sha:String(f&&f.sha||""),
                                           // The edition number, and what the file says it grew from, {id,rev,sha} or null.
                                           rev:+(f&&f.rev)||0,
                                           grew:(f&&f.grew&&typeof f.grew==="object"&&f.grew.id)?{id:String(f.grew.id),rev:+f.grew.rev||0,sha:String(f.grew.sha||"")}:null,
                                           // Only a colleague's file in the share has one: {id,name}, the desk that wrote it.
                                           desk:(f&&f.desk&&typeof f.desk==="object"&&f.desk.id)?{id:String(f.desk.id),name:String(f.desk.name||"")}:null,
                                           reached:!!(f&&f.reached),
                                           relay:!!(f&&f.relay),
                                           // Whether a pinned lead signed it (the shell's catalogLeadOk), which alone lets a notice name the lead.
                                           leadSigned:!!(f&&f.leadSigned===true), /* plant:listing-lead-mapped */
                                           // The hash of the file's bytes, by which a row's key is kept (catalog-offer.js ecFileTrust).
                                           bytesSha:String(f&&f.bytesSha||""),
                                           // The copy Etiuda ships, rather than a folder's own file.
                                           builtIn:!!(f&&f.builtIn),
                                           // A file of the person's own the shell would delete: not shipped, not a team's.
                                           own:!!(f&&f.own===true)}))
                                 .filter(f=>f.name):[];
}
/* The last listing the shell gave, asked for or sent: what the Library lists now. */
let listedNow=null;
const heardListing=rows=>(listedNow=mapListing(rows));
/* True where that listing has no folder file of this catalog's id; false before any listing, which tells nothing. */
function eUnlisted(id){ return !!listedNow && !listedNow.some(f=>!f.desk && f.id===id); }
function eCatalogFiles(){
  const h=eHost();
  if(!h || typeof h.catalogFiles!=="function") return Promise.resolve([]);
  try{ return Promise.resolve(h.catalogFiles()).then(heardListing).catch(()=>[]); }
  catch(e){ return Promise.resolve([]); }
}
/* A file of the folder to the Recycle Bin, by name: {ok}, or {ok:false, reason} with the shell's reason. `eject` lets the
   catalog in use go, put down by the shell once the file has gone. */
function eDeleteCatalogFile(name,eject){
  const h=eHost();
  if(!h || typeof h.deleteCatalogFile!=="function") return Promise.resolve({ok:false, reason:"no-host"});
  try{ return Promise.resolve(h.deleteCatalogFile(String(name||""),!!eject)).then(r=>(r&&typeof r==="object")?r:{ok:false, reason:"failed"}).catch(()=>({ok:false, reason:"failed"})); }
  catch(e){ return Promise.resolve({ok:false, reason:"failed"}); }
}
/* Show in folder ("show") or Copy the path ("copy") for a file of the folder, by name: the shell keeps the path. */
function eCatalogFileAct(name,act){
  const h=eHost();
  if(!h || typeof h.catalogFileAct!=="function") return Promise.resolve({ok:false, reason:"no-host"});
  try{ return Promise.resolve(h.catalogFileAct(String(name||""),String(act||""))).catch(()=>({ok:false, reason:"failed"})); }
  catch(e){ return Promise.resolve({ok:false, reason:"failed"}); }
}
/* The shell's own sending of the listing, in the same shape; nothing in a browser. */
function eOnCatalogListing(fn){
  const h=eHost();
  if(!h || typeof h.onCatalogListing!=="function") return;
  h.onCatalogListing(rows=>fn(heardListing(rows)));
}
/* WHETHER THE FOLDER HOLDS A CATALOG THE DESK CAN OPEN. Unknown until a listing arrives, and until
   then the file this load is running answers: it holds one when that file sits in the folder and
   is not the copy Etiuda ships. A later listing replaces that answer. A row with no card count
   still counts, because a caller that hands the listing without one has already decided the file
   is a catalog; a count of -1 is a file that did not read. */
let folderHold=null, folderPick=null;
const folderPickWatchers=[];
function normFolder(p){
  return String(p||"").replace(/\\/g,"/").replace(/\/+$/,"").toLowerCase();
}
function bootFolderHolds(){
  if(!eCatalogFile() || eCatalogBuiltIn()) return false;
  const folder=eCatalogFolder();
  if(!folder) return false;
  return normFolder(eCatalogIn())===normFolder(folder);
}
function eFolderHoldsCatalog(){
  return folderHold===null ? bootFolderHolds() : folderHold;
}
function rowHoldsCatalog(f){
  if(!f || !f.name || f.builtIn || f.desk) return false;
  if(f.cards==null) return true;
  return +f.cards>=0;
}
function pickFromListing(rows){
  if(!Array.isArray(rows)) return null;
  const elig=rows.filter(rowHoldsCatalog);
  if(!elig.length) return null;
  const nonSample=elig.filter(f=>!f.sample);
  const chosen=nonSample.length
    ? nonSample.slice().sort((a,b)=>(+b.mtime||0)-(+a.mtime||0))[0]
    : elig.find(f=>f.sample)||null;
  return chosen ? {kind:chosen.sample?"sample":"file", file:String(chosen.name||""), mtime:+chosen.mtime||0} : null;
}
function eFolderCatalogPick(){
  return folderPick;
}
function eOnFolderPick(fn){
  if(typeof fn==="function") folderPickWatchers.push(fn);
}
function samePick(a,b){
  if(!a && !b) return true;
  if(!a || !b) return false;
  return a.kind===b.kind && a.file===b.file && a.mtime===b.mtime;
}
/* True when the answer changed, so the empty desk can draw its line again. */
function noteCatalogFolderHold(rows){
  const prev=eFolderHoldsCatalog(), prevPick=folderPick;
  folderHold=Array.isArray(rows) && rows.some(rowHoldsCatalog);
  folderPick=pickFromListing(rows);
  if(!samePick(prevPick, folderPick)){
    folderPickWatchers.forEach(fn=>{ try{ fn(folderPick); }catch(_){} });
  }
  return folderHold!==prev;
}
/* WHICH FILE IN THAT FOLDER IS THE ONE LOADED, so a list can mark it. The name is written when a
   catalog is activated from the folder and blanked by every other route, so "" means the loaded
   catalog came from somewhere else. A desk that predates the key has no answer at all, and the
   fallback is the file THIS load read: only where its signature is the accepted one, or a folder
   holding a newer catalog would mark the wrong row. */
function eLoadedCatalogFile(){
  const set=nsGet("CatalogFile");     // written in catalog-file.js, where the rule is
  if(set!=null) return String(set);
  return eCatalogAccepted(eCatalog()) ? eCatalogFile() : "";
}
/* CHOOSING THE FOLDER, from either door: Settings' row and the Library's button both end here,
   so the two cannot drift about what a closed dialog or a refused write means. Resolves to the
   folder actually set, and "" for anything that leaves the setting where it was. */
function eChooseCatalogFolder(title){
  return ePickCatalogFolder(title).then(dir=>{
    if(dir && dir.refused){
      toastRefusal(dir.refused==="program"
        ? t("That folder is inside Etiuda Desk's program folder, which an uninstall deletes, so nothing was changed.")
        : t("That folder is inside Etiuda Desk's data folder, which an uninstall can delete, so nothing was changed."));
      return "";
    }
    if(!dir || dir===eCatalogFolder()) return "";
    if(lsSet(E_CATALOG_FOLDER_KEY,dir,true)===false){ toastRefusal(t("That setting could not be saved.")); return ""; }
    return dir;
  });
}
/* One file out of that folder, by name. {name,text} or null; an empty text is a file that would
   not read, which is the caller's to speak about. `asked` is a Load the person chose: the shell
   then hands a lower rev, and the page decides whether it is offered. `offer` is a read meant to be
   offered unasked, which the shell hands only where a lead this desk pinned signed it. An asked
   colleague's file whose desk is off the team's roster also carries `notOnTeam`, the shell's reason. */
function eReadCatalogFile(name,desk,asked,offer){
  const h=eHost();
  if(!h || typeof h.readCatalogFile!=="function") return Promise.resolve(null);
  try{
    return Promise.resolve(h.readCatalogFile(String(name||""),desk?String(desk):"",!!asked,!!offer))
      .then(v=>{
        if(!v || typeof v!=="object") return null;
        const got={name:String(v.name||""),text:String(v.text||"")};
        if(typeof v.notOnTeam==="string" && v.notOnTeam) got.notOnTeam=v.notOnTeam;
        if(v.why==="not-answering"||v.why==="not-desk-file"||v.why==="sealed"||v.why==="sealed-wait"||v.why==="unreadable"||v.why==="off-roster") got.why=v.why;
        if(v.code==="empty"||(typeof v.code==="string"&&/^[A-Z][A-Z0-9]{1,15}$/.test(v.code))) got.code=v.code;
        return got;
      })
      .catch(()=>null);
  }catch(e){ return Promise.resolve(null); }
}
/* The pin of the catalog the agent took, and the catalog's own text when the page holds it.
   The shell raises a mark only for bytes it handed on purpose, unless that text is the same catalog. */
function eCatalogTaken(pin, text){
  const h=eHost();
  if(!pin || !h || typeof h.catalogTaken!=="function") return;
  try{ h.catalogTaken(String(pin), text==null?"":String(text)); }catch(e){}
}
/* The pin of a catalog whose offer the agent declined. */
function eCatalogDeclined(pin){
  const h=eHost();
  if(!pin || !h || typeof h.catalogDeclined!=="function") return;
  try{ h.catalogDeclined(String(pin)); }catch(e){}
}
/* The page put the catalog down. Nothing in a browser, which has no shell keeping a copy. */
function eCatalogEject(){
  const h=eHost();
  if(!h || typeof h.catalogEject!=="function") return;
  try{ h.catalogEject(); }catch(e){}
}
/* The shell says a copy of the catalog in use was sent to the team's lead. The page speaks; the desk does not ask. */
function eOnCatalogCopy(fn){
  const h=eHost();
  if(!h || typeof h.onCatalogCopy!=="function" || typeof fn!=="function") return;
  try{ h.onCatalogCopy((m)=>{ try{ fn(m); }catch(e){} }); }catch(e){}
}
/* Resolves to the chosen folder, "" for a dialog the person closed, or {refused:"program"|"data"} for a folder an uninstall
   takes. The caption is passed in already translated: the shell has no t(). */
function ePickCatalogFolder(title){
  const h=eHost();
  if(!h || typeof h.pickCatalogFolder!=="function") return Promise.resolve("");
  try{ return Promise.resolve(h.pickCatalogFolder(String(title||""))).then(v=>v&&v.refused ? {refused:String(v.refused)} : String(v||"")); }
  catch(e){ return Promise.resolve(""); }
}
/* The host's own Import dialog, and the test every caller makes before offering it: a browser
   answers false here and keeps its picker. The caption and the filter's label are passed in
   already translated, like the folder picker's. */
function eHasCatalogPicker(){
  const h=eHost();
  return !!h && typeof h.pickCatalogFile==="function";
}
/* {name,text} for a file chosen, null for a dialog closed. An empty text is a file that would
   not read, which is the caller's to say something about. A desk file whose writer is off the
   team's roster also carries notOnTeam, as eReadCatalogFile does. */
function ePickCatalogFile(title,label){
  if(!eHasCatalogPicker()) return Promise.resolve(null);
  try{
    return Promise.resolve(eHost().pickCatalogFile(String(title||""),String(label||"")))
      .then(v=>{
        if(!v || typeof v!=="object") return null;
        const got={name:String(v.name||""),text:String(v.text||"")};
        if(typeof v.notOnTeam==="string" && v.notOnTeam) got.notOnTeam=v.notOnTeam;
        if(v.why==="unreadable") got.why=v.why;
        if(v.code==="empty"||(typeof v.code==="string"&&/^[A-Z][A-Z0-9]{1,15}$/.test(v.code))) got.code=v.code;
        return got;
      })
      .catch(()=>null);
  }catch(e){ return Promise.resolve(null); }
}
/* Export's save dialog, the host's for the reason Import's is: the engine calls no OS API, and the
   host writes the bytes and says whether they landed. `build` returns the text, once a file is
   chosen, and `from` names the catalog it was made from, {id,sha}, which the host seals it for where that
   catalog came sealed. {name,ok,sealed,back} for a file chosen, `back` its text read again from the disk, null for a dialog closed. */
function eHasCatalogSaver(){
  const h=eHost();
  return !!h && typeof h.chooseCatalogSave==="function" && typeof h.writeCatalogSave==="function";
}
function eSaveCatalogFile(title,name,label,build,from){
  if(!eHasCatalogSaver()) return Promise.resolve(null);
  const failed=n=>({name:String(n||name||""),ok:false,sealed:false,back:""});
  const of=(from&&typeof from==="object")?{id:String(from.id||""),sha:String(from.sha||"")}:null;
  try{
    return Promise.resolve(eHost().chooseCatalogSave(String(title||""),String(name||""),String(label||"")))
      .then(v=>{
        if(!(v&&typeof v==="object"&&v.name)) return null;
        const chosen=String(v.name);
        return Promise.resolve(eHost().writeCatalogSave(String(build()||""),of))
          .then(w=>(w&&typeof w==="object")?{name:String(w.name||chosen),ok:w.ok===true,sealed:w.sealed===true,back:String(w.back||"")}:failed(chosen));
      })
      .catch(()=>failed());
  }catch(e){ return Promise.resolve(failed()); }
}
/* Own work's folder picker, then each personal file written into that folder with no silent overwrite. */
function eHasOwnSaver(){
  const h=eHost();
  return !!h && typeof h.chooseOwnSave==="function" && typeof h.writeOwnSave==="function";
}
async function eSaveOwnFiles(title, files){
  const h=eHost();
  if(!h || typeof h.chooseOwnSave!=="function" || typeof h.writeOwnSave!=="function") return null;
  const chosen=await Promise.resolve(h.chooseOwnSave(String(title||"")));
  if(chosen && chosen.refused) return { canceled: false, ok: false, refused: true, saved: [] };
  if(!chosen || !chosen.dir) return { canceled: true };
  const saved=[];
  let writing="";
  try{
    for(const f of (files||[])){
      writing=String((f&&f.name)||"");
      const w=await Promise.resolve(h.writeOwnSave(String((f&&f.name)||""), String((f&&f.text)||"")));
      if(!w || w.ok!==true) return { canceled: false, ok: false, name: String((w&&w.name)||(f&&f.name)||""), saved };
      saved.push(String(w.name||(f&&f.name)||""));
    }
    return { canceled: false, ok: true, dir: String(chosen.dir||""), saved };
  }catch(e){
    return { canceled: false, ok: false, name: writing, saved }; /* a write that throws names its file, as one refused does */
  }finally{
    if(typeof h.endOwnSave==="function"){ try{ await Promise.resolve(h.endOwnSave()); }catch(e){} }
  }
}
/* The desk's branch, both halves through the host and neither in a browser. The identity is the
   public halves {id,key,box} or null where no key can be kept safely; the write answers {ok}, and an
   empty text takes the desk's own file for that stem away. Asked with false, the identity makes nothing. */
function eHasBranch(){
  const h=eHost();
  return !!h && typeof h.branchIdentity==="function" && typeof h.writeBranch==="function";
}
function eBranchIdentity(make){
  if(!eHasBranch()) return Promise.resolve(null);
  try{
    return Promise.resolve(eHost().branchIdentity(make===false?false:true))
      .then(v=>(v&&typeof v==="object"&&v.id&&v.key&&v.box)?{id:String(v.id),key:String(v.key),box:String(v.box)}:null)
      .catch(()=>null);
  }catch(e){ return Promise.resolve(null); }
}
/* Whether a flag made now would leave in a file a lead can read. The shell already holds the
   catalog in use, so the question takes no argument. False in a browser, and false where the
   shell would hold the file, remove it, or seal it to the lead's box alone. */
function eBranchReach(){
  const h=eHost();
  if(!h || typeof h.branchReach!=="function") return false;
  try{ return h.branchReach()===true; }catch(e){ return false; }
}
/* What the team's signed file says of the flags made here: {leads:[key id], catalogs:[id] or null where no file says, answers:[{catalog,f,o}]}. */
function eTeamSaid(){
  const h=eHost();
  let v=null;
  if(h && typeof h.teamSaid==="function") try{ v=h.teamSaid(); }catch(e){ v=null; }
  const list=x=>Array.isArray(x)?x:[];
  return {leads:list(v&&v.leads).map(String), catalogs:v&&Array.isArray(v.catalogs)?v.catalogs.map(String):null, answers:list(v&&v.answers).filter(a=>a&&typeof a==="object").map(a=>({catalog:String(a.catalog||""), f:a.f, o:a.o}))};
}
function eOnTeamSaid(fn){
  const h=eHost();
  if(h && typeof h.onTeamSaid==="function") h.onTeamSaid(fn);
}
function eWriteBranch(stem,text,marks){
  if(!eHasBranch()) return Promise.resolve({ok:false});
  try{
    return Promise.resolve(eHost().writeBranch(String(stem||""),String(text||""),marks||null))
      .then(v=>({ok:!!(v&&v.ok)}))
      .catch(()=>({ok:false}));
  }catch(e){ return Promise.resolve({ok:false}); }
}
/* A file somebody double-clicked that this launch could not open, {name,why} once and then null:
   the host forgets it as it answers, so a reload does not say it twice. */
function eOpenedRefused(){
  const h=eHost(), r=h && h.openedRefused;
  return (r && typeof r==="object" && r.name) ? {name:String(r.name),why:String(r.why||"")} : null;
}

/* The band's height, published for the one rule that needs it: under a backdrop the header's
   opaque surface starts where the band ends, and the band's height is the row's, which changes
   with the shed ladder and with zoom. Measured rather than declared, so the two cannot drift. */
let eBandRO=null;
function syncBandHeight(){
  const row=$(".row"); if(!row) return;
  const h=Math.round(row.getBoundingClientRect().height);
  if(h>0) document.documentElement.style.setProperty("--band-h",h+"px");
}

/* THE BAND'S SCRIM FOLLOWS THE DESK'S ACCENT, and the brand cobalt is where it lands whenever
   the answer is anything else. A custom property rather than a class: what changes is one colour
   and it arrives as a value, so the sheet keeps its light and dark treatment untouched. */
/* WHICH WAY AN ACCENTED BAND FACES, decided the way Windows decides its caption colour rather
   than by eye: the accent as the eye meets it, at 62 per cent over a mid ground because the
   material behind the window cannot be known, then dark ink above 0.199 relative luminance,
   which is where dark ink's contrast on that ground crosses white's. Solved once, not tuned. */
function eBandPale(hex){
  const n=parseInt(String(hex).slice(1),16);
  const lin=c=>{ const v=(c*.62+128*.38)/255; return v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4); };
  return .2126*lin((n>>16)&255)+.7152*lin((n>>8)&255)+.0722*lin(n&255)>.199;
}
function eSetAccent(hex){
  const root=document.documentElement, ok=/^#[0-9a-f]{6}$/i.test(String(hex||""));
  if(ok) root.style.setProperty("--band-accent",String(hex));
  else root.style.removeProperty("--band-accent");
  /* Both classes come off without an accent: the theme answers it in the sheet. */
  const pale=ok&&eBandPale(hex);
  document.body.classList.toggle("e-band-pale",pale);
  document.body.classList.toggle("e-band-deep",ok&&!pale);
}

/* The days and the catalogs the shell last asked for. A flush sends the counts with no ask id, so it cannot take that ask's reason. */
let statsAsk=null;               // {from, to, not:[days], catalogs:[ids]}
function statsInfo(){
  const cat=storedCatalog();
  return {
    engine:E_VERSION,
    period:{from:statsAsk.from,to:statsAsk.to,not:statsAsk.not},
    use:cat&&cat.id?{id:cat.id,rev:cat.rev}:null,
    ids:statsAsk.catalogs
  };
}
/* The layer on screen is counted from memory, which is ahead of its keys. Every other is counted from its keys, and again only where
   their text is not the one it was counted from: reading them all takes a fifth of a second on a desk with twenty catalogs. */
const statsKept=new Map();
function statsCountsOf(id){
  const ns=layerNsOf({id:id}), info={period:statsInfo().period};
  if(ns===eLayer()) return statsDoc(pack, info);
  const tallies=lsGet(ns+"Stats"), days=lsGet(ns+"Days"), was=statsKept.get(ns);
  if(was && was.tallies===tallies && was.days===days) return was.counts;
  const counts=statsDoc(countsAt(ns), info);
  statsKept.set(ns,{tallies,days,counts});
  return counts;
}
/* The shell's answer to a write names how long it holds the pace (`wait`, ms). Until then a count is not summed, only owed. */
let statsWaitT=0, statsOwed=false;
function statsHeard(r){
  const wait=r && r.wait>0 ? Math.min(+r.wait,600000) : 0;
  if(r && r.paced) statsOwed=true;
  if(!wait) return;
  clearTimeout(statsWaitT);
  statsWaitT=setTimeout(()=>{ statsWaitT=0; if(statsOwed) sendStats(false); }, wait);
}
function sendStats(close, askId){
  const h=eHost();
  if(!h || !statsAsk) return;
  if(!close && !askId && statsWaitT){ statsOwed=true; return; }
  const fn=close && typeof h.closeStats==="function" ? h.closeStats : h.writeStats;
  if(typeof fn!=="function") return;
  let doc;
  try{ doc=statsAnswer(statsInfo(), statsCountsOf); }catch(e){ return; }
  statsOwed=false;
  const text=JSON.stringify(doc);
  const sent=(askId && !close) ? fn(text, String(askId)) : fn(text);
  Promise.resolve(sent).then(statsHeard).catch(()=>{});
}
function answerStats(req){
  if(req && req.from && req.to){
    const list=v=>Array.isArray(v)?v.map(String):[];
    statsAsk={from:String(req.from),to:String(req.to),not:list(req.not),catalogs:list(req.catalogs)};
    statsKept.clear();
  }
  sendStats(false, req && typeof req.id==="string" ? req.id : "");
}
setStatsFlush(()=>sendStats(false));

/* THE PICKER'S HOTKEY AS THE SHELL HOLDS IT NOW, {accel, held, taken, desktop}, or null where the host has no picker. Read
   afresh at each ask, since Settings or the desk file may move it. */
function eHotkey(){
  const h=eHost();
  if(!h || typeof h.hotkeyState!=="function") return null;
  let st=null;
  try{ st=h.hotkeyState(); }catch(e){ st=null; }
  return st && typeof st==="object" ? {accel:String(st.accel||""), held:!!st.held, taken:!!st.taken, desktop:!!st.desktop} : null;
}
// A combination in the host's spelling as the desk names keys: Control reads Ctrl.
function eHotkeyLabel(accel){ return String(accel||"").split("+").map(k=>k==="Control"?"Ctrl":k).join("+"); }
/* THE ONE SWITCH for suggestions and search by meaning, on unless the person turned it off; the shell loads the model and sends
   to the organisation's only while it is on. An off whose write did not land still holds until the program closes, and a desk
   this build cannot read may hold one, so it answers off. */
const E_AI_OFF_KEY="eAiOff";
let aiOffHere=false, aiDeskShut=null;
function eAiOn(){
  if(aiDeskShut===null) aiDeskShut=eDeskShut(); /* asked once: the shell answers it synchronously */
  return !aiDeskShut && !aiOffHere && lsGet(E_AI_OFF_KEY)!=="1"; /* plant:ai-desk-shut */
}
// False where the choice was not written: an off holds all the same, an on leaves the switch as it stood.
function eAiSet(on){
  const held=lsPut({[E_AI_OFF_KEY]: on?"0":"1"});
  if(!held && on) return false;
  aiOffHere=!on && !held; /* plant:ai-off-holds */
  eTellAi();
  return held;
}
// Reset defaults lets go of an off held in memory alone.
function eAiRelease(){ aiOffHere=false; }
// Whether this desk carries the model at all: false in a browser, and where the package holds none.
function eAiModel(){
  const st=eAsk("aiState");
  return !!(st && st.model);
}
/* What the shell says of the model it carries (name, maker, licence, width, size, parameters, languages, date), or null where it says nothing. */
function eAiFacts(){
  const st=eAsk("aiState");
  return st && st.facts && typeof st.facts==="object" ? st.facts : null;
}
/* The shell says the model is installed but would not start or was refused (a file off its pin): it is there and does not work. */
function eAiBroken(){
  const st=eAsk("aiState");
  return !!(st && st.broken===true);
}
function eTellAi(){
  const h=eHost();
  try{ if(h && typeof h.setAi==="function") h.setAi(eAiOn()); }catch(e){}
  try{ if(h && typeof h.setSearchAi==="function") h.setSearchAi(eAiOn()); }catch(e){}
}
// The picker brought forward from the desk itself, by the pointer: false where the host has none.
function eOpenPicker(){
  const h=eHost();
  if(!h || typeof h.openPicker!=="function") return false;
  try{ h.openPicker(); return true; }catch(e){ return false; }
}

/* The shell's Ctrl+Tab, as a keydown the shortcut table already matches. KeyboardEvent is
   absent where this file is loaded under plain node and the callback is never what asks. */
function dispatchTabChord(shift){
  try{
    window.dispatchEvent(new KeyboardEvent("keydown",{
      key:"Tab",code:"Tab",ctrlKey:true,shiftKey:!!shift,bubbles:true,cancelable:true
    }));
  }catch(e){}
}

/* THE TEST SERVICE BAND: where the shell says this is a test service build, a small dim mark in the window's bottom right corner,
   which covers nothing and takes no room. Its English stays its source, so the chrome sweep turns it with the language (translateChrome). */
const TEST_BAND_EN="Test service";
function testServiceBand(doc){
  if(!doc || !doc.body || doc.getElementById("eTestBand")) return null;
  const el=doc.createElement("div");
  el.id="eTestBand";
  el.setAttribute("role","note");
  el.setAttribute("data-i18n-text",TEST_BAND_EN);
  el.textContent=t("Test service"); /* the literal i18n-scan reads; ts5b holds it to TEST_BAND_EN */
  doc.body.insertBefore(el,doc.body.firstChild);
  doc.body.classList.add("e-test-service");
  return el;
}

function wireHost(){
  const h=eHost(); if(!h) return;
  document.body.classList.add("e-host");
  if(h.testService===true) testServiceBand(document); /* plant:ts-band */
  if(typeof h.onStatsAsk==="function") h.onStatsAsk(answerStats);
  noteDeskLayers();
  /* What the store's sync put on the desk, taken and shown without a reload (restart.js takeSyncedDesk). */
  if(typeof h.onDeskSynced==="function") h.onDeskSynced((text,n)=>{
    const keys=eDeskTake(text,n);
    if(keys.length){ try{ hooks.takeSyncedDesk(keys); }catch(e){} } /* plant:desk-synced-shown */
  });
  if(h.backdrop) document.body.classList.add("e-backdrop");
  if(h.platform) document.body.classList.add("e-"+String(h.platform).replace(/[^a-z0-9]/gi,""));
  eSetMaximized(!!h.maximized);
  /* A double-click on the band maximises without a line of code here, and a DOM listener could
     not do it anyway: a draggable region swallows click and dblclick (Electron 1354, 37789).
     So the glyph follows the window rather than the button, and the window is what is asked. */
  if(typeof h.onMaximized==="function") h.onMaximized(eSetMaximized);
  if(typeof h.onTabChord==="function") h.onTabChord(dispatchTabChord);
  eSetAccent(h.accent);
  if(typeof h.sizeSet==="function" && typeof h.sizeState==="function"){
    wireSizeWheel();
    if(typeof h.onSize==="function") h.onSize(v=>{ eSizeShow(v); eSizeNote(v); });
  }
  if(typeof h.onAccent==="function") h.onAccent(eSetAccent);
  if(typeof h.onTabsDrop==="function") h.onTabsDrop(()=>dropConversations(true));
  /* The shell asks before the window closes; the conversations answer (tabs.js). */
  if(typeof h.onAskClose==="function" && typeof h.closeAnswer==="function")
    h.onAskClose(how=>askClose(a=>{
      if(a==="none"||a==="close") sendStats(true);
      try{ h.closeAnswer(a); }catch(e){}
    }, how));
  /* The tray's Settings item. The same open the menu uses, registered on hooks at boot. */
  if(typeof h.onTrayGo==="function") h.onTrayGo(kind=>{
    if(kind==="settings"){ try{ hooks.openSettings(); }catch(e){} }
    else if(kind==="library"){ try{ hooks.openManage(); }catch(e){} }
    else if(kind==="new-tab"){ try{ addTab(); }catch(e){} }
  });
  const min=$("#winMin"), max=$("#winMax"), close=$("#winClose");
  if(min) min.onclick=()=>{ try{ h.minimize(); }catch(e){} };
  if(max) max.onclick=()=>{ try{ h.maximize(); }catch(e){} };
  if(close) close.onclick=()=>{ try{ h.close(); }catch(e){} };
  if(h.backdrop){
    syncBandHeight();
    try{
      eBandRO=new ResizeObserver(syncBandHeight);
      const row=$(".row"); if(row) eBandRO.observe(row);
    }catch(e){ addEventListener("resize",syncBandHeight,{passive:true}); }
  }
}

/* THE SIZE OF EVERYTHING lives in the shell, which knows the steps; the page asks and sets. Ctrl with the wheel moves one step per
   notch as a browser's zoom does (a pinch arrives as the same wheel, in small deltas, so they add up to a notch), up for a wheel
   turned away. Null where no host answers: a browser has its own zoom. */
function eSizeState(){
  const s=eAsk("sizeState");
  return s && Array.isArray(s.steps) && s.steps.length ? s : null;
}
function eSizeSet(pct){
  const h=eHost();
  try{
    const s=h && typeof h.sizeSet==="function" ? h.sizeSet(pct) : null;
    return s && Array.isArray(s.steps) ? s : null;
  }catch(e){ return null; }
}
function eSizeStep(dir){
  const s=eSizeState(); if(!s) return null;
  const i=Math.max(0,Math.min(s.steps.length-1,s.steps.indexOf(s.percent)+(dir>0?1:-1)));
  return eSizeSet(s.steps[i]);
}
/* Where Settings is on screen, its Size row and the picture of the desk beside it follow the size however it moved. */
function eSizeShow(pct){
  const p=Math.round(+pct);
  document.querySelectorAll('.set-row[data-row="size"] .set-seg button').forEach(b=>b.classList.toggle("on",+b.getAttribute("data-val")===p));
  document.querySelectorAll(".sx-mini").forEach(m=>m.style.setProperty("--sz",String(p/100)));
}
/* THE NOTE after a key or the wheel moves the size: the size, and while it is not 100, the way back. About two seconds, kept
   while the pointer is on it so Reset can be reached. */
const SIZE_NOTE_MS=2000;
let sizeNoteTimer=0;
function eSizeNote(pct){
  const p=Math.round(+pct);
  let n=document.getElementById("szNote");
  if(!n){
    n=document.createElement("div"); n.id="szNote"; n.className="sz-note"; n.setAttribute("role","status");
    n.addEventListener("mouseenter",()=>clearTimeout(sizeNoteTimer));
    n.addEventListener("mouseleave",()=>{ sizeNoteTimer=setTimeout(()=>n.remove(),SIZE_NOTE_MS); });
    document.body.appendChild(n);
  }
  n.innerHTML='<span>'+p+'%</span>'+(p===100?'':'<button type="button" class="btn" id="szNoteReset">'+esc(t("Reset"))+'</button>');
  const b=n.querySelector("#szNoteReset");
  if(b) b.onclick=()=>{ const s=eSizeSet(100); if(s){ eSizeShow(s.percent); eSizeNote(s.percent); } };
  clearTimeout(sizeNoteTimer);
  sizeNoteTimer=setTimeout(()=>n.remove(),SIZE_NOTE_MS);
}
const SIZE_NOTCH=60, SIZE_IDLE_MS=300;
let sizeAcc=0, sizeAt=0;
function wireSizeWheel(){
  addEventListener("wheel",e=>{
    if(!e.ctrlKey || !eSizeState()) return;
    e.preventDefault(); e.stopPropagation();
    const now=Date.now();
    if(now-sizeAt>SIZE_IDLE_MS) sizeAcc=0;
    sizeAt=now;
    sizeAcc+=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?400:1);
    if(Math.abs(sizeAcc)<SIZE_NOTCH) return;
    const dir=sizeAcc<0?1:-1;
    sizeAcc=0;
    const s=eSizeStep(dir); /* plant:size-wheel */
    if(s){ eSizeShow(s.percent); eSizeNote(s.percent); }
  },{passive:false,capture:true});
}

function eNotify(opts){
  const h=eHost();
  if(!h || typeof h.notify!=="function") return false;
  try{ h.notify(opts); return true; }catch(e){ return false; }
}

function eSetMaximized(on){
  document.body.classList.toggle("e-max",!!on);
  const max=$("#winMax"); if(!max) return;
  const label=t(on?"Restore":"Maximise");
  max.title=label; max.setAttribute("aria-label",label);
}

export {
  testServiceBand,
  TEST_BAND_EN,
  eBranchIdentity,
  eHasBranch,
  eBranchReach,
  eTeamSaid,
  eOnTeamSaid,
  eWriteBranch,
  E_CATALOG_FOLDER_KEY,
  eCatalogFile,
  eCatalogFolder,
  eCatalogFolderShort,
  eCatalogFiles,
  eUnlisted,
  eDeleteCatalogFile,
  eCatalogFileAct,
  eOnCatalogListing,
  eFolderHoldsCatalog,
  eFolderCatalogPick,
  eOnFolderPick,
  noteCatalogFolderHold,
  eCatalogRing,
  eCatalogLeads,
  eCatalogAdopted,
  eChooseCatalogFolder,
  eLoadedCatalogFile,
  eCatalogIn,
  eCatalogBuiltIn,
  eCatalogMtime,
  eHasCatalogPicker,
  eHasCatalogSaver,
  eHasOwnSaver,
  eSaveOwnFiles,
  eHost,
  eHotkey,
  eHotkeyLabel,
  E_AI_OFF_KEY,
  eAiOn,
  eAiSet,
  eAiRelease,
  eAsk,
  eAskOnce,
  eAiModel,
  eAiFacts,
  eAiBroken,
  eTellAi,
  eOpenPicker,
  eOpenCatalogFolder,
  wireFolderLink,
  eOpenedWith,
  eOpenedRefused,
  ePickCatalogFile,
  ePickCatalogFolder,
  eReadCatalogFile,
  eCatalogTaken,
  eCatalogDeclined,
  eCatalogEject,
  eOnCatalogCopy,
  eSaveCatalogFile,
  wireHost,
  dispatchTabChord,
  eSetAccent,
  eSetMaximized,
  eNotify,
  eSizeState,
  eSizeSet,
  eSizeShow,
  syncBandHeight
};
