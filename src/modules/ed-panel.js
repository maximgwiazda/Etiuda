/* THE EDITOR WITH A SECTION PANEL, the part both programs share: sections in a panel at the left, the chosen one at the right, a
   mark on each section holding unsaved work, a refused save opening the section that needs the person, and where the showcase of
   minimised editors stands. It imports nothing, stores nothing and speaks no language of its own: the host passes every word,
   already escaped where it is markup, and keeps its own saving. Its sheet is the EDPANEL span of src/template.html. */

/* The designer's line icons, on a 20 by 20 field, for the kinds, the sections and the row controls. */
const EDP_ICONS={
  reply:'<path d="M4.5 4.5h11a1.5 1.5 0 0 1 1.5 1.5v6.5a1.5 1.5 0 0 1-1.5 1.5H9l-3.5 3v-3h-1A1.5 1.5 0 0 1 3 12.5V6a1.5 1.5 0 0 1 1.5-1.5z"/><path d="M6.5 8h7M6.5 10.8h4.5"/>',
  next:'<path d="M4 4.5v5a2.5 2.5 0 0 0 2.5 2.5H16"/><path d="M12.5 8.5L16 12l-3.5 3.5"/>',
  keys:'<circle cx="8.8" cy="8.8" r="4.8"/><path d="M12.5 12.5l4 4"/>',
  category:'<path d="M3.5 6.5V15a1.5 1.5 0 0 0 1.5 1.5h10a1.5 1.5 0 0 0 1.5-1.5V8A1.5 1.5 0 0 0 15 6.5h-5L8.3 4.5H5a1.5 1.5 0 0 0-1.5 1.5z"/>',
  scenario:'<circle cx="10" cy="10" r="6.5"/><circle cx="10" cy="10" r="2.3"/>',
  layout:'<rect x="3.5" y="4" width="13" height="5" rx="1.2"/><rect x="3.5" y="11.5" width="13" height="4.5" rx="1.2"/>',
  look:'<path d="M10 3.5a6.5 6.5 0 1 0 0 13c1.3 0 1.6-.9 1.2-1.8-.5-1.1.2-2.2 1.5-2.2h1.6c1.3 0 2.2-1 2.2-2.4 0-3.7-3-6.6-6.5-6.6z"/><path d="M6.8 9.5h.01M9 6.7h.01M12.5 7.3h.01" stroke-width="2.2"/>',
  name:'<path d="M4.5 5.5h11M10 5.5v10M7.8 15.5h4.4M4.5 5.5v2M15.5 5.5v2"/>',
  up:'<path d="M6 11.8L10 8l4 3.8"/>',
  down:'<path d="M6 8.2l4 3.8 4-3.8"/>',
  x:'<path d="M6 6l8 8M14 6l-8 8"/>',
  plus:'<path d="M10 5v10M5 10h10"/>',
  pen:'<path d="M4.5 15.5l.8-3.2 8-8 2.4 2.4-8 8z"/>'
};
function edpIcon(name){
  return '<svg class="edp-ic" viewBox="0 0 20 20" aria-hidden="true" focusable="false">'+(EDP_ICONS[name]||"")+'</svg>';
}

/* ---- The markup. `sections` [{key, label, icon, body, saysId}], `open` the key shown first, `label` the panel's own name. Every page is
   in the document from the start, so what is typed in any of them is read, kept and compared whichever one is showing. */
function edPanelHtml(o){
  const open=o.open||o.sections[0].key;
  return '<div class="edp">'
    +'<div class="edp-nav" role="tablist" aria-orientation="vertical" aria-label="'+(o.label||"")+'">'
    +o.sections.map(s=>{
      const on=s.key===open;
      return '<button type="button" role="tab" class="edp-s'+(on?" edp-on":"")+'" data-sec="'+s.key+'" aria-selected="'+(on?"true":"false")+'"'
        +' tabindex="'+(on?0:-1)+'">'+edpIcon(s.icon)+'<span class="edp-t"><b class="edp-lab">'+s.label+'</b><small class="edp-says"'+(s.saysId?' id="'+s.saysId+'"':"")+' data-i18n-skip></small></span>'
        +'<i class="edp-dot" data-i18n-skip hidden></i></button>';
    }).join("")
    +'</div><div class="edp-pages">'
    +o.sections.map(s=>'<div class="edp-page" role="tabpanel" data-page="'+s.key+'"'+(s.key===open?"":" hidden")+'><div class="edp-in">'
      +s.body+'</div></div>').join("")
    +'</div></div>';
}

const panelOf=root=>!root ? null : (root.classList && root.classList.contains("edp") ? root : (root.querySelector ? root.querySelector(".edp") : null));
const rowsOf=p=>Array.from(p.querySelectorAll(".edp-nav > .edp-s"));
const pagesOf=p=>Array.from(p.querySelectorAll(".edp-pages > .edp-page"));

/* The key of the section showing, "" where `root` holds no panel. */
function edPanelOpen(root){
  const p=panelOf(root), on=p && p.querySelector(".edp-nav > .edp-s.edp-on");
  return on ? on.getAttribute("data-sec") : "";
}
function edPanelShow(root, key, focus){
  const p=panelOf(root);
  if(!p || !rowsOf(p).some(b=>b.getAttribute("data-sec")===key)) return false;
  const was=edPanelOpen(p);
  rowsOf(p).forEach(b=>{
    const on=b.getAttribute("data-sec")===key;
    b.classList.toggle("edp-on", on);
    b.setAttribute("aria-selected", on?"true":"false");
    b.tabIndex=on?0:-1;
    if(on && focus) b.focus({preventScroll:true});
  });
  pagesOf(p).forEach(g=>{ g.hidden=g.getAttribute("data-page")!==key; });
  if(was!==key && p.edpHost && p.edpHost.shown) p.edpHost.shown(key, was);
  return true;
}
/* A press on a row, and the arrows, Home and End along the panel. A touch in a section takes its "missing" away. The host `o`:
   shown(key) after a change of section, drawn() after the rows are redrawn, says(p) -> {key:{text,warn}} what each row holds,
   words {unsaved, saved, missing}. A .edp-status beside the panel says whether it is saved. */
function edPanelWire(root, o){
  const p=panelOf(root);
  if(!p) return;
  p.edpHost=o||{};
  p.addEventListener("click",e=>{
    const b=e.target.closest ? e.target.closest(".edp-nav > .edp-s") : null;
    if(b) edPanelShow(p, b.getAttribute("data-sec"), true);
  });
  p.addEventListener("keydown",e=>{
    const b=e.target.closest ? e.target.closest(".edp-nav > .edp-s") : null;
    if(!b || e.ctrlKey || e.altKey || e.metaKey) return;
    const rows=rowsOf(p), i=rows.indexOf(b);
    const to=e.key==="ArrowDown" ? i+1 : e.key==="ArrowUp" ? i-1 : e.key==="Home" ? 0 : e.key==="End" ? rows.length-1 : null;
    if(to===null) return;
    e.preventDefault(); e.stopPropagation();
    if(to>=0 && to<rows.length) edPanelShow(p, rows[to].getAttribute("data-sec"), true);
  });
  const typed=e=>{
    const at=e.target.closest ? e.target.closest("[data-missing]") : null;
    if(at) edPanelUnmiss(p, at);
    edPanelDraw(p);
  };
  p.addEventListener("input",typed);
  p.addEventListener("change",typed);
}
/* The rows, the dots and the status, read afresh. Call it after a change no input or change event announces. */
function edPanelDraw(root){
  const p=panelOf(root);
  if(!p) return [];
  const host=p.edpHost||{}, words=host.words||{}, says=host.says ? host.says(p) : {};
  const dirty=edPanelDirty(p);
  rowsOf(p).forEach(b=>{
    const key=b.getAttribute("data-sec"), miss=b.classList.contains("edp-miss"), s=(says && says[key]) || {text:""};
    const line=b.querySelector(".edp-says"), dot=b.querySelector(".edp-dot");
    const text=miss ? (words.missing||"") : String(s.text||"");
    if(line.textContent!==text) line.textContent=text;
    line.classList.toggle("edp-warn", miss || !!s.warn);
    dot.hidden=dirty.indexOf(key)<0;
    dot.title=words.unsaved||"";
    if(dot.hidden) dot.removeAttribute("aria-label"); else dot.setAttribute("aria-label", words.unsaved||"");
  });
  const status=p.parentNode && p.parentNode.parentNode && p.parentNode.parentNode.querySelector(".edp-status");
  if(status) status.textContent=dirty.length ? (words.unsaved||"") : (p.edpSaved ? (words.saved||"") : "");
  if(host.drawn) host.drawn(p);
  return dirty;
}
/* The save went through: the status says so until something is changed again. */
function edPanelSaved(root){
  const p=panelOf(root);
  if(!p) return;
  p.edpSaved=true;
  edPanelDraw(p);
}

/* ---- Unsaved work, by section. A field belongs to the page it stands in, or to the one `data-edp-page` names; one carrying
   `data-ed-skip` (a search box, a view of another field) is never compared. A chosen segment is a button with data-v and .on. */
function edPanelState(p, key){
  const own=el=>(el.getAttribute("data-edp-page") || (el.closest(".edp-page")||{getAttribute:()=>""}).getAttribute("data-page"))===key;
  const out=[];
  p.querySelectorAll("input,textarea,select").forEach(el=>{
    if(el.hasAttribute("data-ed-skip") || !own(el)) return;
    out.push((el.type==="checkbox"||el.type==="radio") ? (el.checked?"1":"0") : String(el.value||""));
  });
  p.querySelectorAll(".on[data-v]").forEach(el=>{ if(own(el)) out.push(el.getAttribute("data-v")); });
  return out.join("\u0001");
}
/* What each section holds now is what is saved. */
function edPanelClean(root){
  const p=panelOf(root);
  if(!p) return;
  pagesOf(p).forEach(g=>{ g.edpBase=edPanelState(p, g.getAttribute("data-page")); });
  edPanelDraw(p);
}
/* The keys of the sections holding unsaved work. */
function edPanelDirty(root){
  const p=panelOf(root);
  if(!p) return [];
  return pagesOf(p).map(g=>[g.getAttribute("data-page"), g])
    .filter(x=>x[1].edpBase!=null && edPanelState(p, x[0])!==x[1].edpBase).map(x=>x[0]);
}
/* The words stand on a line already there, so nothing under it moves: the head of a text block, else the field's label, else its
   page's heading. Only a field with none of these has them under `after`, else under itself. */
function sayMissing(m, say){
  const block=m.field.closest(".me-bl"), head=block && block.querySelector(".me-bh>button");
  if(head){ head.before(say); return; }
  const mf=m.field.closest(".mf"), page=m.field.closest("[data-page]");
  const line=mf ? mf.querySelector(":scope > label") : page && page.querySelector(".edp-head h3");
  if(line) line.append(say);
  else (m.after||m.field).after(say);
}
/* ---- A refused save. `list` [{sec, field, after, message, land}], in reading order: each field is marked and told why,
   their sections say something is missing, and the first one's section opens with the field in hand. */
function edPanelMiss(root, list){
  const p=panelOf(root);
  if(!p || !list.length) return false;
  edPanelUnmiss(p);
  list.forEach(m=>{
    const row=rowsOf(p).filter(b=>b.getAttribute("data-sec")===m.sec)[0];
    if(row) row.classList.add("edp-miss");
    if(!m.field) return;
    m.field.setAttribute("data-missing", m.sec);
    m.field.setAttribute("aria-invalid","true");
    if(!m.message) return;
    const say=p.ownerDocument.createElement("span");
    say.className="edp-missing";
    say.setAttribute("role","alert");
    say.textContent=m.message||"";
    sayMissing(m, say);
    m.field.edpSays=say;
  });
  const first=list[0];
  edPanelDraw(p);
  edPanelShow(p, first.sec);
  if(first.land) first.land();
  else if(first.field && first.field.focus) first.field.focus({preventScroll:true});
  return true;
}
/* One field answered, or every one where `field` is not given. */
function edPanelUnmiss(root, field){
  const p=panelOf(root);
  if(!p) return;
  const marked=field ? [field] : Array.from(p.querySelectorAll("[data-missing]"));
  marked.forEach(f=>{
    const sec=f.getAttribute("data-missing");
    f.removeAttribute("data-missing"); f.removeAttribute("aria-invalid");
    if(f.edpSays){ f.edpSays.remove(); f.edpSays=null; }
    if(!p.querySelector('[data-missing="'+sec+'"]'))
      rowsOf(p).forEach(b=>{ if(b.getAttribute("data-sec")===sec) b.classList.remove("edp-miss"); });
  });
  edPanelDraw(p);
}

/* What a press could not do, said at the head of the section showing; the next press elsewhere takes it away. `html` is
   the host's own, escaped. */
function edPanelNotice(root, html){
  const p=panelOf(root);
  if(!p) return;
  const page=pagesOf(p).filter(g=>!g.hidden)[0];
  if(!page) return;
  Array.from(p.querySelectorAll(".edp-use")).forEach(x=>x.remove());
  const box=p.ownerDocument.createElement("div");
  box.className="edp-use";
  box.setAttribute("role","alert");
  box.setAttribute("data-i18n-skip","");
  box.innerHTML=html;
  (page.querySelector(".edp-in")||page).prepend(box);
  page.scrollTop=0;
  const away=e=>{
    if(box.contains(e.target)) return;
    box.remove();
    p.ownerDocument.removeEventListener("pointerdown", away, true);
  };
  p.ownerDocument.addEventListener("pointerdown", away, true);
}

/* ---- The showcase of `n` minimised editors, each `w` by `h` at full size, in a window `W` by `H` with `top` kept clear. One row
   while it shows them at a third of full size or more, else two rows. Answers {scale, spots:[{x,y}]}, in the order given. */
function edShowSpots(o){
  const n=o.n, w=o.w, h=o.h, gap=o.gap, edge=o.edge, most=o.most, floor=o.top||edge;
  const fit=cols=>(o.W-2*edge-(cols-1)*gap)/Math.max(1, cols*w);
  const deep=rows=>(o.H-floor-edge-(rows-1)*gap)/Math.max(1, rows*h);
  let cols=n, rows=1, scale=Math.min(most, fit(n));
  if(scale<1/3 && n>1){
    cols=Math.ceil(n/2); rows=2;
    scale=Math.min(most, fit(cols), deep(2));
  }
  const tall=rows*h*scale+(rows-1)*gap, y0=Math.max(floor, Math.round((o.H-tall)/2));
  const spots=[];
  for(let i=0;i<n;i++){
    const r=Math.floor(i/cols), inRow=r===rows-1 ? n-r*cols : cols;
    const row=inRow*w*scale+(inRow-1)*gap;
    spots.push({x:Math.round((o.W-row)/2+(i-r*cols)*(w*scale+gap)), y:Math.round(y0+r*(h*scale+gap))});
  }
  return {scale:scale, spots:spots, rows:rows};
}

export {
  edpIcon,
  edPanelHtml, edPanelWire, edPanelShow, edPanelOpen,
  edPanelState, edPanelClean, edPanelDirty, edPanelDraw, edPanelSaved,
  edPanelMiss, edPanelUnmiss, edPanelNotice,
  edShowSpots
};
