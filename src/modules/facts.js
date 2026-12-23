import { FACTS, FACTS_BUILT_IN } from "./stock.js";
import { E_NS, lsGet, lsSet, eLayer, eWhenStored } from "./storage.js";
import { offerUndo, sayAfterLoad, t, toast } from "./ui-lang.js";
import { pack, savePack } from "./pack.js";
import { esc } from "./esc.js";
import { $, originOf } from "./dom.js";
import { cutLeaves, dismissCopy } from "./motion.js";
import { copy } from "./mark.js";
import { hooks } from "./hooks.js";
import { eHost } from "./host.js";

// Quick facts: editable personal text (pack.facts); default is built-in or catalog FACTS.
// View mode: URL-like tokens are one-click copy (display without https://, copy with).
/* Built-in Quick facts name where edits live (this computer vs this browser) and follow
   the desk's UI language; a catalog's own facts replace FACTS and stay as delivered. */
function defaultFacts(builtIn){
  if(FACTS!==FACTS_BUILT_IN && !builtIn) return FACTS;
  let host=false;
  if(eHost()) host=true; /* plant:facts-host */
  return t(host
    ? "Quick facts are yours to write.\n\nThe pencil above opens them for editing:\nfees, deadlines, links, anything used often.\n\nA catalog can bring its own,\nand loading it replaces what is here.\n\nWhat is typed here stays on this computer."
    : "Quick facts are yours to write.\n\nThe pencil above opens them for editing:\nfees, deadlines, links, anything used often.\n\nA catalog can bring its own,\nand loading it replaces what is here.\n\nWhat is typed here stays in this browser.");
}
function getFactsText(){
  if(pack && typeof pack.facts==="string") return pack.facts;
  return defaultFacts();
}
function factsIsCustom(){
  return !!(pack && typeof pack.facts==="string" && pack.facts!==defaultFacts());
}
/* The text as HTML with its addresses marked for one-click copy: as written, a scheme kept and the sentence's closing
   punctuation left out, https:// given only where none was written, and an e-mail address copying as itself. */
const FACT_ADDRESS=/(?<![\p{L}\p{N}@])(?:[a-z0-9._%+-]+@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}|(?:https?:\/\/)?(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}(?::\d+)?(?:[\/?#]\S*)?)/giu;
function factAddressEnd(raw){
  for(;;){
    const c=raw.slice(-1);
    if(".,;:!?'\"\u2019\u201d\u00bb>]}\u2026".includes(c) || (c===")" && raw.split("(").length<raw.split(")").length)) raw=raw.slice(0,-1);
    else return raw;
  }
}
function factsHtml(s){
  let html="", last=0;
  for(const m of s.matchAll(FACT_ADDRESS)){
    const raw=factAddressEnd(m[0]);
    /* Before an @ the text is a name, and what follows it is another host. */
    if(s[m.index+raw.length]==="@") continue;
    const mail=/^[^/]+@/.test(raw);
    if(!mail){
      // Skip "fee-like" leftovers if any; require a real TLD segment of letters only
      if(!/\.[a-z]{2,}(?:[/?#:]|$)/i.test(raw)) continue;
      /* Filenames are not links: "notes.js" parses as host + TLD and rendered as a copyable
         https:// phantom. A known file extension with no path after it is a file somebody
         typed, not a site. */
      if(!/\//.test(raw) &&
         /\.(?:m?jsx?|json|html?|css|txt|md|pdf|docx?|xlsx?|pptx?|csv|xml|ya?ml|ini|log|zip|rar|7z|exe|msi|bat|cmd|ps1|png|jpe?g|gif|svg|webp|ico|mp[34]|wav)$/i.test(raw)) continue;
    }
    const full=mail || /^https?:\/\//i.test(raw) ? raw : "https://"+raw;
    const title=mail ? t("Click to copy the address") : t("Click to copy full URL");
    html+=esc(s.slice(last,m.index));
    html+='<span class="fact-link" role="button" tabindex="0" data-copy="'+esc(full)+'" title="'+esc(title)+'">'+esc(raw)+'</span>';
    last=m.index+raw.length;
  }
  return html+esc(s.slice(last));
}
/* The lines of `to` that stand where `from` differs, each run as {a, b, add}: from[a..b] replaced by add. The runs
   kept are a longest common sequence of lines. */
function lineRuns(from,to){
  const n=from.length, m=to.length, L=[];
  for(let i=n;i>=0;i--){
    L[i]=new Array(m+1).fill(0);
    if(i<n) for(let j=m-1;j>=0;j--) L[i][j]=from[i]===to[j] ? L[i+1][j+1]+1 : Math.max(L[i+1][j], L[i][j+1]);
  }
  const out=[];
  let i=0, j=0, run=null;
  while(i<n || j<m){
    if(i<n && j<m && from[i]===to[j]){ if(run) out.push(run); run=null; i++; j++; continue; }
    if(!run) run={a:i, b:i, add:[]};
    if(j>=m || (i<n && L[i+1][j]>=L[i][j+1])) run.b=++i; else run.add.push(to[j++]);
  }
  if(run) out.push(run);
  return out;
}
/* The same, line by line: what became of each line of `from` (rep, [] where it went), and what came in before each (ins). */
function lineEdits(from,to){
  const rep=[], ins=[];
  lineRuns(from,to).forEach(r=>{
    const del=r.b-r.a;
    if(!del){ ins[r.a]=r.add; return; }
    for(let i=0;i<del;i++) rep[r.a+i]=i<r.add.length ? [r.add[i]] : [];
    if(r.add.length>del) rep[r.b-1]=r.add.slice(del-1);
  });
  return {rep:rep, ins:ins};
}
/* THE DESK'S OWN EDIT OVER NEW QUICK FACTS. Only what the agent wrote is theirs: a line they moved is the catalog's and
   follows it, changed or gone. Where both changed a line the catalog's stands first and the agent's under it, and where
   the catalog dropped a line the agent changed, theirs stays; `both` says either happened. */
function mergeFacts(base,mine,theirs){
  const split=x=>x==="" ? [] : String(x).split(/\r?\n/);
  const o=split(base), own=lineEdits(o,split(mine)), cat=lineEdits(o,split(theirs));
  /* Where each line the agent took out stood, to know a line they put back elsewhere. */
  const taken=new Map();
  o.forEach((line,p)=>{ if(own.rep[p] && line.trim()){ if(!taken.has(line)) taken.set(line,[]); taken.get(line).push(p); } });
  const added=new Set([].concat(...cat.rep.filter(Boolean), ...cat.ins.filter(Boolean)));
  const wrote=lines=>(lines||[]).filter(line=>{
    if(!line.trim()) return true;
    const from=taken.get(line);
    if(from && from.length) return !cat.rep[from.shift()];
    return !added.has(line);
  });
  const out=[];
  let held=[], both=false;
  /* The agent's lines wait here until the catalog's own changes about them are written, then stand under them. */
  const put=()=>{ out.push(...held); held=[]; };
  for(let p=0;p<=o.length;p++){
    if(!own.rep[p] && !own.ins[p]) put();
    out.push(...(cat.ins[p]||[]));
    held.push(...wrote(own.ins[p]));
    if(p===o.length) break;
    const m=own.rep[p], c=cat.rep[p];
    if(!m){ put(); out.push(...(c||[o[p]])); }
    else if(!c){ put(); out.push(...wrote(m)); }
    else{
      const kept=wrote(m);
      out.push(...c);
      if(kept.some(l=>l.trim())) held.push(...kept);
      if(kept.some(l=>l.trim())) both=true;
    }
  }
  put();
  return {text:out.join("\n").replace(/^\n+|\n+$/g,""), both:both};
}
/* The words of the catalog in use that an edit can be made over: null with no catalog, "" where it carries none. */
function factsWords(){
  if(eLayer()===E_NS) return null;
  return FACTS===FACTS_BUILT_IN ? "" : FACTS;
}
/* An edit remembers the catalog's words it was made over (`pack.factsBase`); where the catalog in use now says otherwise,
   its words are taken into the edit, so they are seen. Over a catalog with none, the built-in words are what was on screen. */
function settleFacts(){
  const words=factsWords(), was=pack.factsBase;
  if(typeof pack.facts!=="string" || words===null || typeof was!=="string" || was===words) return;
  const got=mergeFacts(was||defaultFacts(true), pack.facts, words);
  pack.facts=got.text;
  pack.factsBase=words;
  if(got.text===words || !got.text){ pack.facts=null; delete pack.factsBase; }
  savePack();
  if(got.both) sayAfterLoad("The team changed Quick facts you had edited. Your lines are kept under theirs.");
}
function renderFacts(){
  leaveFactsEdit();
  settleFacts();
  const el=$("#facts");
  if(!el) return;
  el.innerHTML=factsHtml(getFactsText());
}
function setFactsEditMode(on){
  const panel=$("#factsPanel");
  const editBtn=$("#factsEditBtn"), saveBtn=$("#factsSaveBtn"), cancelBtn=$("#factsCancelBtn"), resetBtn=$("#factsResetBtn");
  if(panel) panel.classList.toggle("editing", !!on);
  if(editBtn) editBtn.hidden=!!on;
  if(saveBtn) saveBtn.hidden=!on;
  if(cancelBtn) cancelBtn.hidden=!on;
  if(resetBtn) resetBtn.hidden=!on;
}
/* AN INTERRUPTED EDIT IS KEPT, NOT DROPPED. Cancel and Esc SAY discard, and the draft
   goes; closing the panel does not mean it, so the text is kept in memory and the panel
   reopens straight into edit. Nothing touches storage - Save remains the only commit.
   A DRAFT IS ITS CATALOG'S: kept by the layer it was typed over, so it is there when that catalog is in use again and is never
   saved into another, with the text it was typed over (`was`) and the catalog's words it began over, which Save keeps beside it.
   `factsTyped` is the layer, the text and those words the open edit began from. */
const factsDrafts=new Map();
let factsTyped=null;
function keepFactsDraft(text){
  const at=factsTyped ? factsTyped.at : eLayer(), was=factsTyped ? factsTyped.was : getFactsText();
  if(text!=null && text!==was) factsDrafts.set(at,{text:text, was:was, base:factsTyped ? factsTyped.base : factsWords()}); else factsDrafts.delete(at);
}
/* How many catalogs' Quick facts the page holds typed and unsaved, open or interrupted, for the question the window's close asks: a draft
   lives in the page alone. The open edit speaks for its own catalog's draft. */
function factsUnsaved(){
  const at=new Set(factsDrafts.keys()), panel=$("#factsPanel"), ta=$("#factsEdit");
  if(factsTyped && panel && panel.classList.contains("editing") && ta){
    at.delete(factsTyped.at);
    if(ta.value!==factsTyped.was) at.add(factsTyped.at);
  }
  return at.size;
}
/* The drafts as plain data, by layer, the open edit's included, to go aside with their person; and given back, each where its layer
   holds none on this page. */
function factsTypingNow(){
  const out={};
  factsDrafts.forEach((v,k)=>{ out[k]=v; });
  const panel=$("#factsPanel"), ta=$("#factsEdit");
  if(factsTyped && panel && panel.classList.contains("editing") && ta){
    if(ta.value!==factsTyped.was) out[factsTyped.at]={text:ta.value, was:factsTyped.was, base:factsTyped.base}; else delete out[factsTyped.at];
  }
  return out;
}
function factsTypingBack(drafts){
  if(!drafts || typeof drafts!=="object") return;
  Object.keys(drafts).forEach(k=>{ const d=drafts[k]; if(d && typeof d.text==="string" && !factsDrafts.has(k)) factsDrafts.set(k,d); });
}
/* An edit left standing over a catalog that is no longer the one in use: interrupted, its words kept for the one they were typed over. */
function leaveFactsEdit(){
  const panel=$("#factsPanel"), ta=$("#factsEdit");
  if(!factsTyped || factsTyped.at===eLayer() || !panel || !panel.classList.contains("editing")) return; /* plant:facts-draft-layer */
  keepFactsDraft(ta ? ta.value : null);
  factsTyped=null;
  setFactsEditMode(false);
}
/* Typing over words that are no longer the facts as they stand, changed by a revision or by the person's other computer: the newer lines
   are taken into it, theirs first where both changed one, so neither opening nor Save puts older words over newer ones. */
function factsOver(d){
  const now=getFactsText();
  if(typeof d.was!=="string" || d.was===now) return {text:d.text, base:d.base};
  const got=mergeFacts(d.was, d.text, now), words=factsWords();
  if(got.both && words!==d.base) sayAfterLoad("The team changed Quick facts you had edited. Your lines are kept under theirs.");
  return {text:got.text, base:words};
}
/* Every way out of the edit is said to the session at once, which carries what is typed and not saved (tabs.js heldTypingNow). */
function exitFactsEdit(save,discard){
  const panel=$("#factsPanel");
  if(!panel||!panel.classList.contains("editing")) return;
  const ta=$("#factsEdit");
  if(save){
    const typed=ta?ta.value:getFactsText();
    const over=factsOver(factsTyped ? {text:typed, was:factsTyped.was, base:factsTyped.base} : {text:typed, base:factsWords()}), next=over.text, base=over.base;
    if(next===defaultFacts()){ pack.facts=null; delete pack.factsBase; }
    else{ pack.facts=next; if(typeof base==="string") pack.factsBase=base; else delete pack.factsBase; }
    const stored=savePack();
    renderFacts();
    factsDrafts.delete(eLayer());
    // Said once the disk has it; a refusal raises the lasting notice instead.
    const custom=factsIsCustom();
    eWhenStored(stored, ok=>{ if(ok) toast(custom?"Quick facts saved":"Quick facts match built-in default"); });
  }else if(discard){
    const at=eLayer(), text=ta?ta.value:null, was=factsTyped?factsTyped.was:getFactsText();
    const base=factsTyped ? factsTyped.base : factsWords();
    factsDrafts.delete(at);
    /* Undo puts the words back as a draft of their own catalog, and reopens the edit where that catalog is in use. */
    if(text!=null && text!==was){
      offerUndo("Changes not saved", ()=>{
        exitFactsEdit(false);
        factsDrafts.set(at,{text:text, was:was, base:base});
        if(eLayer()===at) openFactsPanel();
      }, null, originOf($("#factsCancelBtn"), ()=>$("#factsEditBtn")));
      const u=document.getElementById("eUndo");
      // It stays through a new revision of its catalog; with another in use, the words wait as their own catalog's draft.
      if(u) u.eRestart=()=>{ if(eLayer()===at) return true; factsDrafts.set(at,{text:text, was:was, base:base}); return false; };
    }
  }else{
    // Interrupted: remember it only if it actually differs from what is stored.
    keepFactsDraft(ta?ta.value:null);
  }
  factsTyped=null;
  setFactsEditMode(false);
  if(typeof hooks.saveSession==="function") hooks.saveSession();
}
/* Esc during an edit is the editor's Cancel wherever it is pressed from; false when no edit
   was open. */
function cancelFactsEdit(){
  const panel=$("#factsPanel");
  if(!panel||!panel.classList.contains("editing")) return false;
  exitFactsEdit(false,true);
  return true;
}
function enterFactsEdit(){
  const ta=$("#factsEdit");
  if(!ta) return;
  // A draft only exists when a previous edit was interrupted rather than cancelled.
  const held=factsDrafts.get(eLayer()), draft=held ? factsOver(held) : null;
  factsTyped={at:eLayer(), was:getFactsText(), base:draft ? draft.base : factsWords()};
  ta.value=draft ? draft.text : getFactsText();
  setFactsEditMode(true);
  try{ ta.focus(); ta.setSelectionRange(0,0); }catch(_){ try{ ta.focus(); }catch(__){} }
}
function wireFactsCopy(){
  const el=$("#facts");
  if(!el || el._factsCopyWired) return;
  el._factsCopyWired=1;
  el.addEventListener("click",e=>{
    const a=e.target.closest(".fact-link");
    if(!a) return;
    e.preventDefault();
    copy(a.getAttribute("data-copy")||a.textContent, "Link copied");
  });
  el.addEventListener("keydown",e=>{
    if(e.key!=="Enter" && e.key!==" ") return;
    const a=e.target.closest(".fact-link");
    if(!a) return;
    e.preventDefault(); e.stopPropagation();
    if(e.repeat) return;
    copy(a.getAttribute("data-copy")||a.textContent, "Link copied");
  });
}
function wireFactsEditor(){
  const editBtn=$("#factsEditBtn"), saveBtn=$("#factsSaveBtn"), cancelBtn=$("#factsCancelBtn"), resetBtn=$("#factsResetBtn");
  const ta=$("#factsEdit");
  if(editBtn) editBtn.onclick=e=>{ e.stopPropagation(); enterFactsEdit(); };
  if(saveBtn) saveBtn.onclick=e=>{ e.stopPropagation(); exitFactsEdit(true); };
  // Cancel MEANS discard - the draft goes with it. See exitFactsEdit.
  if(cancelBtn) cancelBtn.onclick=e=>{ e.stopPropagation(); exitFactsEdit(false,true); };
  if(resetBtn) resetBtn.onclick=e=>{
    e.stopPropagation();
    const from=originOf(resetBtn, ()=>$("#factsEditBtn"));
    const was=pack.facts, over=pack.factsBase;
    pack.facts=null;
    delete pack.factsBase;
    savePack();
    factsDrafts.delete(eLayer());
    if(ta) ta.value=defaultFacts();
    renderFacts();
    setFactsEditMode(false);
    offerUndo("Built-in quick facts restored", ()=>{
      pack.facts=was; if(typeof over==="string") pack.factsBase=over; savePack();
      if(ta) ta.value=(was!=null)?was:defaultFacts();
      renderFacts();
    }, null, from);
  };
  if(ta){
    ta.addEventListener("keydown",e=>{
      /* A plain printable key is text here, never a shortcut: this is the one prose field
         outside a dialog, and the language key is a slash. */
      if(!e.ctrlKey && !e.altKey && !e.metaKey && e.key.length===1){ e.stopPropagation(); return; }
      // Ctrl/Cmd+S saves; Esc cancels edit (does not clear intents)
      if((e.ctrlKey||e.metaKey) && (e.key==="s"||e.key==="S")){
        e.preventDefault(); e.stopPropagation();
        exitFactsEdit(true);
        return;
      }
      if(e.key==="Escape"){
        e.preventDefault(); e.stopPropagation();
        exitFactsEdit(false,true);   // Esc is the keyboard's Cancel: an explicit discard
      }
    });
  }
}
/* The panel's size belongs to whoever dragged it, remembered between sessions. Stored
   as the inline width/height the browser's own handle writes - nothing to parse, and the
   CSS clamps do the rest: a tall-monitor save is capped by max-height on a laptop, which
   is why nothing is clamped here. Global, like the theme: a preference about this
   browser, not about a catalog's content. */
/* Measured from ITS OWN top - the facts button's bottom, not the header's: the panel
   overlays the pill bar, and anchoring to the header threw away that many pill rows of
   room. Top does not depend on height, so measuring the panel to size the panel is safe. */
function syncFactsGeometry(){
  const p=$("#factsPanel");
  if(!p||p.hidden) return;
  const r=p.getBoundingClientRect();
  /* Both edges the panel is pinned by, and neither is the window's. `top` is the button's bottom,
     `right` is the button's right - and because the panel is anchored at those, neither moves
     when its width or height changes, so measuring the panel to size the panel is safe. */
  const availH=Math.max(140, Math.round(window.innerHeight - r.top - 14));
  const availW=Math.max(320, Math.round(r.right - 14));
  const root=document.documentElement;
  root.style.setProperty("--facts-max", availH+"px");
  root.style.setProperty("--facts-maxw", availW+"px");
}
function restoreFactsSize(p){
  if(!p) return;
  const w=lsGet("eFactsW"), h=lsGet("eFactsH");
  if(w) p.style.width=w;
  if(h) p.style.height=h;
}
/** The size stored, else the stylesheet's: a drag leaves an inline width and height on the
 *  element, which a change to the keys alone would not undo. */
function applyStoredFactsSize(){
  const p=$("#factsPanel");
  if(p){ p.style.removeProperty("width"); p.style.removeProperty("height"); restoreFactsSize(p); }
}
let factsSizeTimer=0;
function rememberFactsSize(p){
  if(!p) return;
  clearTimeout(factsSizeTimer);
  // Debounced: a ResizeObserver fires every frame of a drag, and none of those are the answer.
  factsSizeTimer=setTimeout(()=>{
    if(p.style.width) lsSet("eFactsW", p.style.width);
    if(p.style.height) lsSet("eFactsH", p.style.height);
  },180);
}
function factsPanelOpen(){
  const p=$("#factsPanel");
  return p && !p.hidden;
}
function closeFactsPanel(){
  const p=$("#factsPanel"), b=$("#factsBtn");
  dismissCopy(p);
  exitFactsEdit(false);
  if(p) p.hidden=true;
  if(b){ b.classList.remove("on"); b.setAttribute("aria-expanded","false"); }
}
function openFactsPanel(){
  const p=$("#factsPanel"), b=$("#factsBtn");
  if(!p||!b) return;
  hooks.closeSettingsMenu(); cutLeaves();
  exitFactsEdit(false);
  renderFacts();
  restoreFactsSize(p);
  p.hidden=false;
  syncFactsGeometry();          // after it is visible - a hidden element has no rect to measure
  b.classList.add("on");
  b.setAttribute("aria-expanded","true");
  /* An edit that was interrupted rather than cancelled resumes where it stopped, so a stray
     click costs a reopen instead of the text. See exitFactsEdit. */
  if(factsDrafts.has(eLayer())){
    enterFactsEdit();
  }
}
function toggleFactsPanel(){
  if(factsPanelOpen()) closeFactsPanel(); else openFactsPanel();
}
function wireFactsPanel(){
  /* Watched rather than hooked to pointerup: the resize handle is the browser's, so
     there is no event of our own, and a pointerup can land anywhere once the drag leaves
     the corner. Guarded on the panel being open, so the observer's first callback - fired
     on attach - does not write the size of a hidden element. */
  if(typeof ResizeObserver==="function"){
    const fp=$("#factsPanel");
    if(fp) new ResizeObserver(()=>{ if(!fp.hidden) rememberFactsSize(fp); }).observe(fp);
  }
  $("#factsBtn").onclick=e=>{
    e.stopPropagation();
    toggleFactsPanel();
  };
}

export {
  syncFactsGeometry,
  applyStoredFactsSize,
  factsPanelOpen,
  cancelFactsEdit,
  closeFactsPanel,
  factsUnsaved,
  factsHtml,
  factsTypingNow,
  factsTypingBack,
  toggleFactsPanel,
  renderFacts,
  wireFactsCopy,
  wireFactsEditor,
  wireFactsPanel
};
