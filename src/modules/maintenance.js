import { cardText } from "./card-model.js";
import { editionNameOf, E_CATALOG_VERSION, E_CATALOG_REV, storedCatalog, eCatalog,
  eCatalogAccepted } from "./catalog.js";
import { heldCatalogTrust } from "./catalog-trust.js";
import { tourActive, tourDueAtBoot } from "./tour.js";
import { catalogMacroCount, sampleUntouched } from "./catalog-file.js";
import { catalogLoaded } from "./catalog-boot.js";
import { remPx, colMode, colFloor, colCount, COL_GAP } from "./columns.js";
import { CATS, CONTENT_LANGS } from "./content-model.js";
import { closeModal, edDirty, modalFront } from "./dialog.js";
import { E_VERSION } from "./env.js";
import { eHost, eCatalogFile, eCatalogIn, eCatalogBuiltIn, eCatalogFolder, E_CATALOG_FOLDER_KEY } from "./host.js";
import { lsGet, lsKeys, nsGet, E_NS, E_LS_OK, E_SS_OK, eDeskFileShown, eSaveTrouble, eLastSaved, eHomeless, eDeskHome,
  eDeskRefused } from "./storage.js";
import { tabs } from "./tabs.js";
import { mgSystemStill, M_STILL_Q } from "./motion.js";
import { tc, dateWords, editionDay, t, toast, hugDottedGround, setGroundText } from "./ui-lang.js";
import { cutLeaves, dismissNode } from "./motion.js";
import { hangBubble } from "./bubble.js";
import { openScreenTab, registerScreen, screenFindChanged } from "./screen-tabs.js";
import { pack } from "./pack.js";
import { RAIL_DOCK_MIN, railLocked, railMaxWidth } from "./rail-panel.js";
import { pageScroller } from "./page-scroll.js";
import { intentOrder } from "./intent-id.js";
import { esc } from "./esc.js";
import { list, $, flowColumns } from "./dom.js";
import { foldAccents } from "./words.js";
import { systemTheme, themeChoice, themeTrace, traceNote } from "./theme.js";
import { copy } from "./mark.js";
import { pillsLocked } from "./pills-box.js";
import { cards, lang } from "./app-state.js";
import { signinNow, syncClearKind, syncNow } from "./signin.js";
import { teamLeads } from "./team-join.js";
import { lmIcon } from "./lm-icon.js";

// ---- maintenance panel -------------------------------------------------------
/* The diagnostic layer: reports what the machine DID; carries only switches that
   RESCUE. Three rules it must keep: never rendered in glass (it must stay readable where
   glass is the problem); it survives a half-broken app - every reading guarded, printing
   "unavailable" rather than throwing; and the copy-report carries counts and environment
   ONLY, never card text, intent names or quick facts - the content is the employer's.
   The two readings that justify the panel: STORAGE MODE (the in-memory fallback's only
   symptom is stars and hidden cards quietly forgetting themselves) and the NAMESPACE
   with its seed counts ("everything reset itself" must be answerable with "the catalog
   changed"). */
function mtSafe(f){
  try{ const v=f(); return (v==null||v==="")?"-":String(v); }
  catch(e){ return "unavailable"; }
}
/* A READING, NEVER A SWITCH. Nothing in this file behaves differently per browser, and this
   exists so a report can name what was running. Ordered: Edge, Opera and Samsung all say Chrome too. */
function mtBrowser(){
  const ua=navigator.userAgent||"";
  const first=(tab,ver)=>{
    for(let i=0;i<tab.length;i++){
      const at=ua.indexOf(tab[i][1]);
      if(at<0) continue;
      const v=ver?parseInt(ua.slice(at+tab[i][1].length),10):0;
      return tab[i][0]+(v?" "+v:"");
    }
    return "";
  };
  const os=(navigator.userAgentData||{}).platform
    || first([["Windows","Windows"],["Android","Android"],["iOS","iPhone"],["iOS","iPad"],
              ["macOS","Mac OS X"],["Linux","Linux"]],false);
  const name=first([["Edge","Edg/"],["Opera","OPR/"],["Samsung Internet","SamsungBrowser/"],
                    ["Firefox","Firefox/"],["Chrome","CriOS/"],["Chrome","Chrome/"],
                    ["Safari","Version/"]],true);
  return (name||"unknown")+(os?" ("+os+")":"");
}
/* WHERE THE CATALOG IN USE CAME FROM: its file, which copy that is, and the folder, as far as the
   desk recorded it. A folder load records its file; a boot that accepted the file the host found
   names that file and whether it is the one shipped inside the program. */
function mtCatalogPlace(){
  const S=mtSafe, none={file:"-",copy:"(none loaded)",folder:"-"};
  try{
    if(!catalogLoaded() && !storedCatalog()) return none;
    const home=eDeskHome(), inFolder=String(nsGet("CatalogFile")||"");
    if(inFolder) return {file:inFolder, copy:lsGet(E_CATALOG_FOLDER_KEY)?"the chosen catalog folder's":"Documents\\Etiuda\\catalogs",
      folder:S(()=>eHomeless(eCatalogFolder(),home))};
    if(eCatalogAccepted(eCatalog())) return {file:S(()=>eCatalogFile()),
      copy:eCatalogBuiltIn()?"the program's own":"found beside the program", folder:eCatalogBuiltIn()?"inside the program":S(()=>eHomeless(eCatalogIn(),home))};
    return {file:S(()=>nsGet("CatalogFrom")), copy:"a file opened by hand", folder:"-"};
  }catch(e){ return {file:"unavailable",copy:"unavailable",folder:"unavailable"}; }
}
/* The state the desk holds for the catalog in use, said only where it is not fine. */
function mtSignature(){
  const s=heldCatalogTrust();
  if(!s || s==="valid") return "-";
  return {none:"unsigned",invalid:"changed since signed",unknown:"key not known here"}[s]||s;
}
/* The desk-backup reading from the host's refused files: a restore's unreadable mark left the desk as it was, so it is no backup. */
function mtDeskBackup(refused){
  const r=(refused||[]).filter(x=>x && x.restore!==true)[0]; /* plant:mt-restore-skip */
  return r ? "restored"+(r.restored?" from "+dateWords(r.restored,{time:true}):"") : "not needed";
}
function mtReadings(){
  const S=mtSafe, r=[];
  /* `title`, not `t`: t() is the translation function and the rows below now use it. */
  const sec=title=>r.push({sec:title});
  const row=(k,v,warn,panelOnly)=>r.push({k:k,v:v,warn:!!warn,panelOnly:!!panelOnly});
  sec("Engine");
  row("version",S(()=>E_VERSION));
  row("running from",S(()=>location.protocol==="file:"?"file://":location.origin));
  row("running in",S(()=>mtBrowser()));
  row("host",S(()=>eHost()?"desktop app":"browser"));
  /* ONE ROW, because neither half answered on its own: data-theme is always written, so
     this could never say "system" and never said whose decision the colour was. What the
     system asks is the answer only while nothing is stored - once you choose, you are. */
  row("theme",S(()=>(document.documentElement.getAttribute("data-theme")||systemTheme())
    +(themeChoice()?" (chosen)":" (system)")));
  sec("Catalog");
  // The rev first, on a row of its own so no number stands under the word edition, and the dated edition after it.
  const edName=(()=>{ try{ return editionNameOf({version:E_CATALOG_VERSION, rev:E_CATALOG_REV}); }catch(e){ return undefined; } })();
  if(edName && edName.r!=null) row("rev",String(edName.r));
  if(!edName || edName.e || edName.r==null) row("date",edName===undefined ? "unavailable" : (edName && edName.e) || "-");
  row("replies / texts",S(()=>cards.length+" / "+catalogMacroCount({cards:cards})));
  row("scenarios / categories",S(()=>intentOrder.length+" / "+Object.keys(CATS).length));
  row("content languages",S(()=>CONTENT_LANGS.join(", ")+" (primary "+CONTENT_LANGS[0]+")"));
  row("showing",S(()=>lang));
  /* The reading that explains a card answering in the other language: a second language is
     additive, so a card without one falls back rather than rendering empty - see cardLang. */
  row("replies in one language",S(()=>{
    const others=CONTENT_LANGS.slice(1);
    let n=0;
    (cards||[]).forEach(m=>{ if(others.every(l=>!cardText(m,"body",l))) n++; });
    return n+" / "+(cards||[]).length;
  }));
  sec("Catalog file");
  {
    const at=mtCatalogPlace();
    /* The file's own name is the panel's alone: a name may carry the catalog's, and the report stays
       content-free. Where it lies and which copy it is are the environment, and travel. */
    row("file",at.file,false,true);
    row("copy",at.copy);
    row("folder",at.folder);
  }
  row("id",S(()=>{ const c=storedCatalog(); return (c&&c.id)?c.id:"none"; }));
  row("signature",S(()=>mtSignature()));
  sec("Layout");
  row("window",S(()=>innerWidth+" x "+innerHeight));
  row("layout rungs",S(()=>{
    const a=[];
    if(matchMedia("(max-width:640px)").matches) a.push("≤640 tight fills");
    if(matchMedia("(max-width:560px)").matches) a.push("≤560 strip clipped");
    return a.length?a.join(", "):"desktop";
  }));
  /* The frame does not scroll; one region under the header does - so its height against its
     content, not the window's, is what a scrollbar question is about. See pageScroller().
     Its width is the window's, less a scrollbar; y is where the header stops. */
  row("scroll region",S(()=>{
    const sc=pageScroller();
    if(!sc) return "-";
    const r=sc.getBoundingClientRect();
    return Math.round(r.height)+" of "+sc.scrollHeight+" from y "+Math.round(r.top);
  }));
  row("locked open",S(()=>{
    const a=[];
    if(railLocked()) a.push("scenario panel");
    if(pillsLocked()) a.push("category bar");
    return a.length?a.join(", "):"nothing";
  }));
  row("columns",S(()=>{
    const n=colCount();
    return n+" ("+colMode()+")";
  }));
  row("list width",S(()=>{
    if(!list) return "-";
    const w=Math.round(list.getBoundingClientRect().width);
    const f=Math.round(colFloor()*remPx());
    return w+"px  (fits "+Math.max(1,Math.floor((w+COL_GAP)/(f+COL_GAP)))+" at "+f+"px)";
  }));
  row("narrowest column",S(()=>{
    const f=colFloor();
    return f+"rem ("+Math.round(f*remPx())+"px)";
  }));
  /* Card and text width, plus what the reading cap is doing. The gap between them is the
     number that decided this feature: .txt holds its line at 105ch and grows its padding, so
     right padding well above its 44px floor means width that became emptiness. */
  row("reply / text width",S(()=>{
    const el=list && list.querySelector(".card .txt");
    if(!el) return "-";
    const cs=getComputedStyle(el), pl=parseFloat(cs.paddingLeft)||0, pr=parseFloat(cs.paddingRight)||0;
    const w=el.getBoundingClientRect().width;
    const p=document.createElement("span");
    p.style.cssText="position:absolute;visibility:hidden;white-space:pre;font:"+cs.font;
    p.textContent=new Array(101).join("0");
    document.body.appendChild(p);
    const ch=p.getBoundingClientRect().width/100 || 7;
    p.remove();
    return Math.round(w)+"px / "+Math.round(w-pl-pr)+"px ("+Math.round((w-pl-pr)/ch)+"ch)";
  }));
  row("right padding",S(()=>{
    const el=list && list.querySelector(".card .txt");
    if(!el) return "-";
    const pr=parseFloat(getComputedStyle(el).paddingRight)||0;
    const over=Math.max(0,Math.round(pr-44));
    return Math.round(pr)+"px"+(over?"  ("+over+"px past the reading cap)":"");
  }, false));
  sec("Storage");
  {
    const lsBad=S(()=>E_LS_OK)==="false", ssBad=S(()=>E_SS_OK)==="false";
    /* Under a desk the store is a file, and whether its last write landed is the reading that
       answers "everything reset itself"; the renderer's own localStorage is not in use there. */
    const desk=S(()=>eDeskFileShown()), trouble=eSaveTrouble();
    if(desk!=="-") row("desk file",desk);
    else row("localStorage",lsBad?"IN-MEMORY ONLY - edits last only until this tab closes":"OK",lsBad);
    row("last saved",S(()=>eLastSaved()?dateWords(eLastSaved(),{time:true}):""));
    if(trouble) row("not saved since",S(()=>dateWords(trouble.since,{time:true})),true);
    row("sessionStorage",ssBad?"IN-MEMORY ONLY":"OK",ssBad);
  }
  /* EVERY key on this origin, not only ours: the quota belongs to the origin, and from
     file:// that origin is shared with every other local page. Counted as browsers charge
     it, two bytes a character, so the number can be held against the quota it will meet. */
  row("local memory used",S(()=>{
    const ks=lsKeys();
    let n=0;
    ks.forEach(k=>{ n+=(k.length+String(lsGet(k)||"").length)*2; });
    return Math.max(1,Math.round(n/1024))+" KB in "+ks.length+" keys";
  }));
  row("namespace",S(()=>E_NS));
  sec("Desk");
  row("catalog folder",S(()=>eHost()?eHomeless(eCatalogFolder(),eDeskHome()):""));
  row("tour",S(()=>tourActive()?"under way":tourDueAtBoot()?"offered at the next start":"seen or declined"));
  row("this start",S(()=>(eHost()&&eHost().recovering)?"after a crash":"ordinary"));
  row("last crash",S(()=>{
    const l=themeTrace().filter(x=>x[1]==="lost").pop();
    return l ? dateWords(l[4]||l[0],{time:true})+", "+l[2]+(l[3]!=null?" ("+l[3]+")":"") : "";
  }));
  row("desk backup",S(()=>mtDeskBackup(eDeskRefused())),mtDeskBackup(eDeskRefused())!=="not needed");
  row("statistics",S(()=>{
    const days=Object.keys(pack.days||{}).length;
    let n=0; Object.values(pack.useCounts||{}).forEach(v=>{ n+=(+v||0); });
    return n+" copies, "+days+" days"+(pack.daysSince?" since "+pack.daysSince:"");
  }));
  sec("Display");
  row("device pixel ratio",S(()=>window.devicePixelRatio));
  row("backdrop-filter",S(()=>(CSS.supports("backdrop-filter","blur(1px)")
    ||CSS.supports("-webkit-backdrop-filter","blur(1px)"))?"supported":"NOT SUPPORTED"));
  /* BOTH SOURCES, because either one silences the app and the panel is where "nothing moves"
     gets answered: the Animations switch can only ADD quiet, never remove it - see
     mgReduceMotion - so a system asking for it wins over a switch left on. */
  row("reduced motion",S(()=>{
    const os=mgSystemStill();
    const off=lsGet("eMotionOff")==="1";
    if(os&&off) return "on (system, and Animations off)";
    if(os) return "on (system)";
    if(off) return "on (Animations off)";
    return "off";
  }));
  row("forced colors",S(()=>matchMedia("(forced-colors:active)").matches?"ACTIVE":"off"));
  sec("Scenario panel");
  row("state",S(()=>document.body.classList.contains("rail-on")?"docked":"hidden / overlay"));
  row("panel width cap",S(()=>railMaxWidth()+"px"));
  row("dock threshold",S(()=>RAIL_DOCK_MIN+"px window ("+(innerWidth>=RAIL_DOCK_MIN?"met":"not met - panel auto-hides")+")"));
  sec("Changes on this desk");
  row("shortcuts rebound",S(()=>{
    const raw=JSON.parse(lsGet("eShortcuts")||"null");
    return raw?Object.keys(raw).length:0;
  }));
  row("tabs",S(()=>tabs.length));
  /* COUNTS, never names - the content is the employer's. Four questions in the order they
     arrive: what is put away, what is pinned, what is edited, what is yours. Cards and intents
     answer the same four, so they share a header rather than repeating it. */
  r.push({tab:{
    head:["hidden","starred","edited","yours"],
    rows:[["replies",[(pack.hidden||[]).length,(pack.favourites||[]).length,
                    Object.keys(pack.overrides||{}).length,(pack.custom||[]).length]],
          ["scenarios",[(pack.intentHidden||[]).length,(pack.intentFavourites||[]).length,
                      Object.keys(pack.intentOverrides||{}).length,(pack.intentCustom||[]).length]]]
  }});
  row("categories renamed",S(()=>Object.keys(pack.catLabels||{}).length
    +Object.keys(pack.catLabelsPl||{}).length));
  row("sample untouched",S(()=>(sampleUntouched()?"yes":"no")));
  row("blur effects",S(()=>document.body.classList.contains("glass-off")?"off (rescue)":"on"));
  return r;
}
/* The REPORT stays English whatever the interface language is: it is pasted into a ticket or
   a message to someone who may not read Polish, and its labels are the words that make it
   searchable. The PANEL is what the user reads; the report is what they hand over. */
function mtReportText(){
  const lines=["Etiuda Desk maintenance report"];
  /* The report keeps one line per reading, so a table becomes the flat form it had: the words
     are what makes it searchable in a ticket. */
  mtReadings().forEach(x=>{
    if(x.sec) lines.push("","["+x.sec+"]");
    else if(x.tab) x.tab.rows.forEach(rw=>
      lines.push(rw[0]+" "+x.tab.head.join(" / ")+": "+rw[1].join(" / ")));
    else if(!x.panelOnly) lines.push(x.k+": "+x.v);
  });
  /* The exact string, and only in the report: the panel names the browser because that is what
     a person needs, and a ticket needs the build. Nobody reads this one on screen. */
  lines.push("","[Browser]","user agent: "+navigator.userAgent);
  return lines.join("\n");
}
/* Up to five tiles above the readings. Each source sits in its own try, so one throw prints
   unavailable and the others still draw. A source with nothing to report answers quiet and its
   tile is not drawn. The strip is not part of the report, and it never prints a catalog file
   name or card text. */
const MT_HEALTH_IDS=["catalog","saving","team","start","crash"];
function mtHealthLabel(id){
  if(id==="catalog") return t("Catalog");
  if(id==="saving") return t("Saving");
  if(id==="team") return t("Team");
  if(id==="start") return t("Last start");
  if(id==="crash") return t("Last crash");
  return id;
}
function mtPiece(p){
  const time=p.fill && p.fill["{TIME}"]!=null ? String(p.fill["{TIME}"]) : "";
  if(p.en==="saved {TIME}") return t("saved {TIME}").split("{TIME}").join(time);
  if(p.en==="synced {TIME}") return t("synced {TIME}").split("{TIME}").join(time);
  if(p.en==="servers reachable") return t("servers reachable");
  if(p.en==="servers out of reach") return t("servers out of reach");
  return tc("maintenance", p.en);
}
function mtHealthSay(tile){
  if(tile.v==="unavailable") return t("unavailable");
  if(tile.parts && tile.parts.length) return tile.parts.map(mtPiece).filter(Boolean).join(" \u00b7 ") || "-";
  if(tile.v==null || tile.v==="" || tile.v==="-") return "-";
  return tc("maintenance", tile.v);
}
function mtHealthCatalog(){
  if(!catalogLoaded() && !storedCatalog()) return {v:"(none loaded)"};
  const n=editionNameOf({version:E_CATALOG_VERSION, rev:E_CATALOG_REV});
  const edition=(n && n.e) ? editionDay(n.e) : (n && n.r!=null ? String(n.r) : "");
  const sig=mtSignature();
  const word=sig==="-" ? "" : sig;
  const parts=[];
  if(edition) parts.push({en:edition});
  if(word) parts.push({en:word});
  if(!parts.length) return {v:"-"};
  return {parts:parts};
}
/* A save that did not land warns with the time alone. The path stays off this tile. */
function mtHealthSaving(){
  const trouble=eSaveTrouble();
  if(trouble){
    const stamp=dateWords(trouble.since,{time:true});
    return stamp ? {v:stamp, warn:true} : {v:"-", warn:true};
  }
  const stamp=eLastSaved() ? dateWords(eLastSaved(),{time:true}) : "";
  if(stamp) return {parts:[{en:"saved {TIME}", fill:{"{TIME}":stamp}}]};
  if(E_LS_OK===false) return {v:"IN-MEMORY ONLY", warn:true};
  return {v:"-"};
}
/* Leads the page already holds. A team held at a folder is not called a relay. No lead is nothing to report. */
function mtTeamLine(leads){
  const list=(Array.isArray(leads)?leads:[]).filter(l=>l && !l.removed);
  if(!list.length) return {v:"-", warn:false, parts:null, quiet:true};
  const relay=list.filter(l=>l.relay || l.relayRemoved);
  const parts=[];
  let warn=false;
  if(relay.length){
    const out=relay.every(l=>l.relayRemoved===true || (l.lapse && /^(unknown|lapsed|gone|ended)$/.test(String(l.lapse.step||""))));
    parts.push({en: out ? "servers out of reach" : "servers reachable"});
    if(out) warn=true;
  }
  let newest=0;
  list.forEach(l=>{
    const at=l.head && +l.head.t || 0;
    if(at>newest) newest=at;
  });
  const stamp=newest ? dateWords(newest,{time:true}) : "";
  if(stamp) parts.push({en:"synced {TIME}", fill:{"{TIME}":stamp}});
  if(!parts.length) return {v:"-", warn:false, parts:null, quiet:true};
  return {v:"", warn:warn, parts:parts};
}
function mtHealthTeam(){ return mtTeamLine(teamLeads()); }
function mtHealthStart(){
  const crash=!!(eHost() && eHost().recovering);
  return crash ? {v:"after a crash", warn:true} : {quiet:true};
}
function mtHealthCrash(){
  const l=themeTrace().filter(x=>x[1]==="lost").pop();
  if(!l) return {quiet:true};
  const when=dateWords(l[4]||l[0],{time:true});
  const why=l[2]!=null ? String(l[2]) : "";
  const exit=l[3]!=null ? " ("+l[3]+")" : "";
  const text=[when, why].filter(Boolean).join(", ")+exit;
  return {v:text || "-", warn:true};
}
function mtHealthRead(id){
  if(id==="catalog") return mtHealthCatalog();
  if(id==="saving") return mtHealthSaving();
  if(id==="team") return mtHealthTeam();
  if(id==="start") return mtHealthStart();
  if(id==="crash") return mtHealthCrash();
  return {v:"-"};
}
function mtHealthTiles(plant){
  return MT_HEALTH_IDS.map(id=>{
    let v="-", warn=false, parts=null;
    try{
      const src=(plant && typeof plant[id]==="function") ? plant[id] : ()=>mtHealthRead(id);
      const got=src();
      if(got && typeof got==="object" && got.quiet===true) return null; /* plant:health-quiet */
      if(got && typeof got==="object"){
        v=(got.v!=null && got.v!=="") ? String(got.v) : (got.parts ? "" : "-");
        warn=!!got.warn;
        parts=got.parts || null;
      }else if(got==null || got===""){
        v="-";
      }else{
        v=String(got);
      }
    }catch(e){
      v="unavailable"; warn=true; parts=null;
    }
    return {id:id, v:v, warn:warn, parts:parts};
  }).filter(Boolean);
}
/* Rows as even as possible, the longer first, each filling six tracks: a row of three spans 2 each, a row of two 3, a row of one 6. */
function mtHealthSpans(n){
  if(!(n>0)) return [];
  const rows=Math.ceil(n/3), base=Math.floor(n/rows), extra=n%rows, out=[];
  for(let r=0;r<rows;r++){
    const size=base+(r<extra?1:0);
    for(let i=0;i<size;i++) out.push(6/size);
  }
  return out;
}
function mtHealthHtml(plant){
  const tiles=mtHealthTiles(plant), spans=mtHealthSpans(tiles.length);
  return '<div class="mt-health">'+tiles.map((tile,i)=>
    '<div class="mt-h'+(tile.warn?" mt-bad":"")+'" data-mt-h="'+tile.id+'" data-span="'+spans[i]+'"><i></i><div><b>'
    +esc(mtHealthLabel(tile.id))+'</b><small>'+esc(mtHealthSay(tile))+'</small></div></div>'
  ).join("")+'</div>';
}
function mtMaintBody(){
  return '<p class="mt-sub">'+esc(t("What this computer reports, and ways to set things right."))+'</p>'
    +mtHealthHtml()
    +'<h3 class="mt-readings">'+esc(t("Readings"))+'</h3>'
    +mtGridHtml();
}
/* THE READINGS GO STALE WHILE YOU WATCH: half of Layout is the window itself and the rest
   answers to the system, so a panel left open across a resize, a theme switch or an edit made
   in another tab described a machine that had moved on. Throttled, not deferred: it keeps up
   during a drag and still lands on the size the drag ended at. Rebuilding is safe only because
   nothing in the readings can hold focus - the buttons sit in the pinned row. */
let mtLiveT=0;
function mtGridEl(){
  const sh=typeof document!=="undefined"?document.getElementById("screenHost"):null;
  if(sh && !sh.hidden) return sh.querySelector(".mt-grid");
  return null;
}
function mtPanelOpen(){
  return !!mtGridEl();
}
function mtRefreshLive(){
  if(mtLiveT || !mtPanelOpen()) return;
  mtLiveT=setTimeout(()=>{
    mtLiveT=0;
    const g=mtGridEl();
    if(!g) return;
    const root=g.parentNode;
    if(root && typeof root.querySelector==="function"){
      const strip=root.querySelector(".mt-health");
      if(strip) strip.outerHTML=mtHealthHtml();
      const head=root.querySelector(".mt-readings");
      if(head) head.textContent=t("Readings");
    }
    g.outerHTML=mtGridHtml();
    const sx=mtRoot();
    if(sx) mtApplyFind(sx);
    else if(root) hugDottedGround(root);
  },120);
}
/* Width crossings arrive as resize, which the one listener already carries. These are the
   states that change with no resize at all - and the store, which another tab can write. */
function wireMaintenanceWatch(){
try{
  const h=eHost();
  if(h && h.recovering && h.lostPage) traceNote(["lost",String(h.lostPage.reason),h.lostPage.exitCode,+h.lostPage.at||0]);
  ["(prefers-color-scheme: light)",M_STILL_Q,"(forced-colors: active)"]
    .forEach(q=>{
      const m=matchMedia(q);
      if(m.addEventListener) m.addEventListener("change",mtRefreshLive);
      else if(m.addListener) m.addListener(mtRefreshLive);   // older Safari
    });
  addEventListener("storage",mtRefreshLive);
}catch(e){}
}
/* Rebuilt, not merely built: one place has to own the readings and the markup they take. */
function mtGridHtml(){
  const rows=mtReadings();
  let html='<div class="mt-grid">';
  let open=false;
  rows.forEach(x=>{
    if(x.sec){
      if(open) html+='</div>';
      html+='<div class="mt-sec" data-mt-sec="'+esc(x.sec)+'"><h3>'+esc(tc("maintenance",x.sec))+'</h3>';
      open=true;
    }else if(x.tab){
      const th=w=>'<span class="h">'+esc(tc("maintenance",w))+'</span>';
      html+='<div class="mt-tab">'+th("")+x.tab.head.map(th).join("")
        +x.tab.rows.map(rw=>'<span>'+esc(tc("maintenance",rw[0]))+'</span>'
          +rw[1].map(v=>'<span>'+esc(String(v))+'</span>').join("")).join("")
        +'</div>';
    }else{
      /* The readings stay plain data; the PANEL translates them. The value goes through t()
         too - a plain word like "on" has a Polish form, a measurement like "1280 x 800" has
         no entry and falls through unchanged, which is exactly the fallback rule. */
      html+='<div class="mt-row"><span class="k">'+esc(tc("maintenance",x.k))+'</span>'
        +'<span class="v'+(x.warn?" mt-warn":"")+'">'+esc(tc("maintenance",x.v))+'</span></div>';
    }
  });
  if(open) html+='</div>';
  html+='</div>';
  return html;
}

function wireMaintenanceActions(root){
  const $q = s => root ? root.querySelector(s) : $(s);
  const cp = $q("#mtCopy"); if(cp) cp.onclick=()=>copy(mtReportText(),"Report copied");  /* plant:mt-copy-wired */
}

let mtOn="health", mtQuery="";
function mtRoot(){
  const sh=typeof document!=="undefined"?document.getElementById("screenHost"):null;
  return sh && !sh.hidden ? sh.querySelector(".sx.lm-mt") : null;
}
/* The found page: every reading on every page whose words hold the search, and Reset. A section whose own name holds
   it comes whole. */
function mtApplyFind(root){
  if(!root || typeof root.querySelectorAll!=="function") return;
  const q=foldAccents(mtQuery).trim(), has=w=>foldAccents(w).indexOf(q)>=0;
  root.setAttribute("data-page", q ? "find" : mtOn);
  root.querySelectorAll(".sx-sec[data-mt]").forEach(b=>{
    const on=!q && b.getAttribute("data-mt")===mtOn;
    b.classList.toggle("on", on);
    if(on) b.setAttribute("aria-current","page"); else b.removeAttribute("aria-current");
  });
  const page=mtPages().filter(p=>p.key===mtOn)[0];
  const title=root.querySelector("#mtTitle");
  if(title) setGroundText(title, q ? String(mtQuery).trim() : (page ? page.name : ""));
  const lede=root.querySelector("#mtLede");
  if(lede) setGroundText(lede, q || mtOn==="health" ? "" : (mtLede()[mtOn]||""));
  let any=false;
  root.querySelectorAll(".mt-sec").forEach(sec=>{
    const h=sec.querySelector("h3"), whole=!!q && has(h ? h.textContent : "");
    let hit=whole;
    Array.from(sec.children).forEach(c=>{
      if(c===h) return;
      const ok=!q || whole || has(c.textContent);
      c.classList.toggle("mt-miss", !ok);
      if(ok) hit=true;
    });
    sec.classList.toggle("mt-hit", !!q && hit);
    if(q && hit) any=true;
  });
  const reset=root.querySelector("#mtResetRow");
  if(reset){
    const ok=!!q && has(reset.textContent);
    reset.classList.toggle("mt-hit", ok);
    if(ok) any=true;
  }
  let none=root.querySelector("#mtNone");
  if(q && !any){
    if(!none){
      none=document.createElement("p");
      none.className="sx-none";
      none.id="mtNone";
      (root.querySelector("#mtPage")||root).appendChild(none);
    }
    none.textContent=t("Nothing in Maintenance matches this search.");
  } else if(none) none.remove();
  flowColumns(root.querySelector(".mt-grid"));
  hugDottedGround(root);
}
/* Built when asked, so each name and lede is a literal t() call the strings legs count and the
   desk's language reaches. */
const mtPages=()=>[
  {key:"health", icon:"health", name:t("Health")},
  {key:"engine", icon:"desks", name:t("Engine and display")},
  {key:"catalog", icon:"categories", name:t("Catalog")},
  {key:"storage", icon:"data", name:t("Storage and desk")},
  {key:"layout", icon:"layout", name:t("Layout and scenario panel")},
  {key:"state", icon:"user", name:t("Changes on this desk")}
];
const mtLede=()=>({
  engine:t("What runs Etiuda Desk here, and what the screen offers it."),
  catalog:t("The catalog in use, and the file it came from."),
  storage:t("Where the desk keeps its memory, and its own state."),
  layout:t("How the window is laid out, and the scenario panel.")
});
function mtNavHtml(){
  return mtPages().map(p=>{
    const on=p.key===mtOn;
    return '<button type="button" class="sx-sec'+(on?" on":"")+'" data-mt="'+esc(p.key)+'"'
      +(on?' aria-current="page"':'')+'>'+lmIcon(p.icon)+'<span data-i18n-skip>'+esc(p.name)+'</span></button>';
  }).join("");
}
function mtResetRow(){
  return '<div class="set-row mt-reset" id="mtResetRow"><div class="set-label">'+esc(t("Reset Etiuda Desk"))
    +'<small>'+esc(t("Returns this desk to a fresh install. It signs this computer out first, so it will need to sign in again."))+'</small></div>'
    +'<div class="set-ctl"><button type="button" class="btn danger" id="mtReset">'+esc(t("Reset Etiuda Desk"))+'</button></div></div>';
}
/* THE RESET'S QUESTIONS HANG FROM ITS RED BUTTON, one at a time; Escape answers as the first button does. Above it where
   they fit, over the page's figures: below, they cover Maintenance's own buttons at the foot. The confirm goes, as Escape
   would take it, when Maintenance does; `stay` is the question the shell is waiting on, which goes on hanging from the Menu. */
function resetAsk(cls, html, first, stay){
  const was=document.getElementById("eResetAsk");
  if(was) was.remove();
  const el=document.createElement("div");
  el.className="bub bub-ask e-undo e-clear-ask e-reset-ask "+cls;
  el.id="eResetAsk";
  el.setAttribute("role","alertdialog");
  el.setAttribute("aria-labelledby","eResetAskT");
  el.innerHTML=html;
  cutLeaves();
  document.body.appendChild(el);
  const answer=()=>{ const b=el.querySelector("#"+first); if(b) b.click(); };
  hangBubble(el, ()=>{
    const b=document.getElementById("mtReset");
    return stay && !(b && b.getClientRects().length) ? document.getElementById("settingsBtn") : b;
  }, stay ? {prefer:"above"} : {prefer:"above", leave:answer});
  el.addEventListener("keydown",e=>{
    if(e.key!=="Escape") return;
    e.preventDefault(); e.stopPropagation();
    answer();
  });
  return el;
}
/* What the question says of what comes back, and what it says instead once a Confirm found something not synced: RESET_WAITS by the shell's
   answer, "some" known to wait or "unknown" where it cannot tell. */
const RESET_WARNS={
  on:"This cannot be undone on this computer, but your changes and catalogs synced across computers are kept while this account holds a seat, and for 90 days after that (30 days after a trial ends). They come back when this account signs in again with a seat and sync on. Reset frees only this computer's place and does not end the account's seat. Joining the team again needs a new invitation from its team leader.",
  off:"This cannot be undone on this computer. The synced copy is kept while this account holds a seat, and for 90 days after that (30 days after a trial ends). It comes back when this account signs in again with a seat and sync is turned on. Anything it does not hold, such as changes and catalogs added since sync was turned off, will be lost. Reset frees only this computer's place and does not end the account's seat. Joining the team again needs a new invitation from its team leader.",
  "":"This cannot be undone. Joining the team again needs a new invitation from its team leader."
};
const RESET_WAITS={
  some:"Some changes could not be synced and will be lost. What is already synced is kept while this account holds a seat, and for 90 days after that (30 days after a trial ends). It comes back when this account signs in again with a seat and sync on. Reset frees only this computer's place and does not end the account's seat. Confirm again to reset anyway. Joining the team again needs a new invitation from its team leader.",
  unknown:"Etiuda Desk could not check whether every change is synced. Any that is not will be lost. What is already synced is kept while this account holds a seat, and for 90 days after that (30 days after a trial ends). It comes back when this account signs in again with a seat and sync on. Reset frees only this computer's place and does not end the account's seat. Confirm again to reset anyway. Joining the team again needs a new invitation from its team leader."
};
/* Nothing reset: another account's work could not be put aside first. */
const RESET_OTHERS="Nothing was reset: another account's work is still in place on this computer, and a reset now would delete it. Etiuda Desk tries to put it aside each time it starts, so restarting it and resetting again may work.";
/* Nothing reset: the list of the account's computers moved each time this one was to leave it. */
const RESET_MOVED="The account's list of synced computers has just changed, so this computer is still on it and nothing was removed. Try again.";
const RESET_STOPS={others:RESET_OTHERS, "list-moved":RESET_MOVED};
/* What goes and what stays, the line on other accounts' work only where some lies here. */
function resetGoes(){
  const h=eHost(), signed=signinNow().signedIn;
  let others=false;
  try{ others=!!h && typeof h.resetKeeps==="function" && h.resetKeeps()===true; }catch(e){}
  if(signed && others) return t("Reset removes every catalog file in Etiuda Desk's own folder, the team, the agent's name, settings, open conversations and every local change. Catalog files in other folders are kept. Work kept on this computer for other accounts stays. This computer is signed out first, and its place on the licence becomes available.");
  return signed ? t("Reset removes every catalog file in Etiuda Desk's own folder, the team, the agent's name, settings, open conversations and every local change. Catalog files in other folders are kept. This computer is signed out first, and its place on the licence becomes available.")
    : t("Reset removes every catalog file in Etiuda Desk's own folder, the team, the agent's name, settings, open conversations and every local change. Catalog files in other folders are kept.");
}
/* The press stays disabled until the field is exactly the word, and the page never touches the disk. With sync on the first Confirm sends
   what waits; where something still does, the question stays with the line that says it will be lost, and the next Confirm goes on. */
function openResetConfirm(waits){
  const el=resetAsk("mt-reset-confirm",
    '<h3 id="eResetAskT">'+esc(t("Reset Etiuda Desk?"))+'</h3>'
    +'<p>'+esc(resetGoes())+'</p>'
    +'<p class="mt-reset-warn" id="mtResetWarn">'+esc(t(RESET_WARNS[syncClearKind()]))+'</p>'
    +'<label>'+esc(t("Type RESET to confirm."))
    +'<input type="text" class="e-reset-inp" id="mtResetWord" autocomplete="off" spellcheck="false"></label>'
    +'<div class="tour-actions"><span id="mtResetSends" role="status"></span><button type="button" class="btn" id="mtResetCancel">'+esc(t("Cancel"))+'</button>'
    +'<button type="button" class="btn danger" id="mtResetGo" disabled>'+esc(t("Confirm"))+'</button></div>',
    "mtResetCancel");
  const word=el.querySelector("#mtResetWord"), go=el.querySelector("#mtResetGo"), warn=el.querySelector("#mtResetWarn"), sends=el.querySelector("#mtResetSends");
  const ready=()=>/^reset$/i.test(String(word.value||"").trim());
  let sending=false, read=false;
  const hold=why=>{ if(RESET_STOPS[why]){ warn.textContent=t(RESET_STOPS[why]); return; } read=true; warn.textContent=t(RESET_WAITS[why]||RESET_WAITS.unknown); };
  const busy=on=>{ sending=on; go.disabled=on || !ready(); sends.textContent=on ? t("Sending the latest changes…") : ""; };
  sends.style.marginRight="auto";
  if(waits) hold(waits);
  word.addEventListener("input", ()=>{ go.disabled=sending || !ready(); });
  el.querySelector("#mtResetCancel").onclick=()=>{ sending=false; dismissNode(el); };
  const reset=h=>{
    dismissNode(el);
    let answer=null;
    try{ answer=h.resetDesk(read); }catch(e){ return; }
    const say=()=>{ try{ toast(t("Etiuda Desk is starting again as freshly installed.")); }catch(e){} };
    const take=r=>{ if(r && r.ok) say(); else if(r && r.reason==="unsent") openResetConfirm(r.waits||"unknown"); else if(r && RESET_STOPS[r.reason]) openResetConfirm(r.reason); };
    if(answer && typeof answer.then==="function") answer.then(take,()=>{});
    else take(answer);
  };
  go.onclick=e=>{
    /* The second click of a double one does not answer the line the first has just brought up. */
    if(sending || !ready() || (read && e && e.detail>1)) return;
    const h=eHost();
    if(!h || typeof h.resetDesk!=="function"){ dismissNode(el); return; }
    if(syncNow().on!==true || typeof h.resetSend!=="function"){ reset(h); return; }
    busy(true);
    Promise.resolve().then(()=>h.resetSend()).catch(()=>null).then(r=>{
      if(!sending) return;
      busy(false);
      const left=r && typeof r.waits==="string" ? r.waits : "unknown";
      if(read || !left){ if(ready()) reset(h); return; }
      hold(left);
      /* The line takes the keyboard: it is read out, and a held Enter does not confirm it. */
      warn.tabIndex=-1; warn.style.outline="none";
      try{ warn.focus({preventScroll:true}); }catch(_){}
    });
  };
  try{ word.focus({preventScroll:true}); }catch(_){}
}
const RESET_LEFT="The reset of Etiuda Desk did not finish. Could not be removed, perhaps in use by another program or an open folder: {PATH}.";
const RESET_NEXT="Trying again finishes it once they are closed; stopping it keeps this desk as it is now.";
function unfinishedLine(info){
  const names=info && Array.isArray(info.paths) ? info.paths.filter(p=>typeof p==="string" && p) : [];
  return t(RESET_LEFT).replace("{PATH}", names.join(", "));
}
/* Said at the start that found the reset unfinished, from the reset's own button: Maintenance opens on the page that
   holds it. The path is filled after translation, so the sentence stays the copywriter's in both languages. */
function openUnfinishedReset(info){
  const line=unfinishedLine(info);
  mtOn="storage";
  openMaintenance();
  const page=document.querySelector('.sx-sec[data-mt="storage"]');
  if(page && !page.classList.contains("on")) page.click();
  const el=resetAsk("mt-reset-unfinished",
    '<h3 id="eResetAskT" data-i18n-skip></h3>'
    +'<p>'+esc(t(RESET_NEXT))+'</p>'
    +'<div class="tour-actions"><button type="button" class="btn danger" id="mtResetAgain">'+esc(t("Try again"))+'</button>'
    +'<button type="button" class="btn primary" id="mtResetStop">'+esc(t("Stop the reset"))+'</button></div>',
    "mtResetStop", true);
  el.querySelector("#eResetAskT").textContent=line;
  const done=()=>dismissNode(el);
  el.querySelector("#mtResetStop").onclick=()=>{
    const h=eHost();
    if(!h || typeof h.stopReset!=="function"){ done(); return; }
    let answer=null;
    try{ answer=h.stopReset(); }catch(e){ done(); return; }
    if(answer && typeof answer.then==="function") answer.then(done, done);
    else done();
  };
  el.querySelector("#mtResetAgain").onclick=()=>{
    const h=eHost();
    if(!h || typeof h.retryReset!=="function") return;
    let answer=null;
    try{ answer=h.retryReset(); }catch(e){ return; }
    const take=r=>{
      if(r && r.ok){ done(); return; }
      if(r && r.notice && Array.isArray(r.paths)) openUnfinishedReset({paths:r.paths});
    };
    if(answer && typeof answer.then==="function") answer.then(take, ()=>{});
    else take(answer);
  };
}
function armResetNotice(){
  const h=eHost();
  if(!h || typeof h.onResetUnfinished!=="function" || h._resetNoticeArmed) return;
  h._resetNoticeArmed=true;
  h.onResetUnfinished(info=>openUnfinishedReset(info));
}
function mtShellHtml(){
  const pages=mtPages(), page=pages.filter(p=>p.key===mtOn)[0]||pages[0];
  return '<div class="sx lm lm-mt mt-screen" data-page="'+esc(page.key)+'">'
    +'<div class="lm-split">'
    +'<nav class="sx-nav" aria-label="'+esc(t("Maintenance"))+'"><h1>'+esc(t("Maintenance"))+'</h1>'
    +'<div class="sx-secs" id="mtSecs">'+mtNavHtml()+'</div>'
    +'<div class="sx-foot"><button type="button" class="sx-maint" id="mtCopy" title="'+esc(t("Copy the report: counts and environment only, never your content"))+'">'
    +lmIcon("statistics")+esc(t("Copy report"))+'</button></div></nav>'
    +'<div class="sx-page" id="mtPage">'
    +'<h2 id="mtTitle" data-i18n-skip>'+esc(page.name)+'</h2>'
    +'<p class="lede" id="mtLede" data-i18n-skip>'+esc(page.key==="health"?"":(mtLede()[page.key]||""))+'</p>'
    +mtMaintBody()
    +mtResetRow()
    +'</div></div></div>';
}
function wireMtShell(root){
  if(!root||typeof root.querySelectorAll!=="function") return;
  const buttons=root.querySelectorAll(".sx-sec[data-mt]");
  if(!buttons||!buttons.length) return;
  const show=key=>{
    mtOn=key||"health";
    const had=!!mtQuery;
    mtQuery="";
    if(had) screenFindChanged();
    mtApplyFind(root);
  };
  buttons.forEach(b=>{ b.onclick=()=>show(b.getAttribute("data-mt")); });
  const reset=root.querySelector("#mtReset");
  if(reset) reset.onclick=()=>openResetConfirm();
}
registerScreen("maintenance", {
  title: () => t("Maintenance"),
  render: (host, closeFn) => {
    host.innerHTML = mtShellHtml();
    wireMaintenanceActions(host);
    const root=host.querySelector ? host.querySelector(".sx.lm-mt") : null;
    wireMtShell(root);
    if(root) mtApplyFind(root);
    hugDottedGround(host);
  },
  find: {
    words: () => t("Search maintenance"),
    query: () => mtQuery,
    set: q => { mtQuery=String(q||""); mtApplyFind(mtRoot()); },
    forget: () => { mtQuery=""; }
  }
});

function openMaintenance(backFn){
  /* An editor holding typed, unsaved changes keeps them: the shortcut does nothing rather than close it with no way
     back. A clean modal closes before Maintenance comes forward. */
  if(typeof modalFront === "function" && modalFront() && typeof edDirty === "function" && edDirty()){ /* plant:mt-dirty-keep */
    try { toast(t("Maintenance can open once the edit in progress is saved or cancelled.")); } catch(_) {}
    return;
  }
  if(typeof closeModal === "function" && modalFront()){
    try { closeModal(); } catch(_) {}
  }
  openScreenTab("maintenance");
}

export {
  armResetNotice,
  openUnfinishedReset,
  wireMaintenanceWatch,
  mtRefreshLive,
  mtHealthSpans,
  openMaintenance,
  mtGridHtml,
  wireMaintenanceActions,
  mtHealthTiles,
  mtHealthHtml,
  mtReportText,
  mtTeamLine,
  mtMaintBody,
  mtDeskBackup
};
