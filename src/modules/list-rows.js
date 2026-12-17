/* THE LIBRARY'S LISTS ANSWER THE KEYS AND THE POINTER as a catalog's rows do (catalog-offer.js): a list's rows stand as one stop
   in the Tab order, the arrows, Home and End walk them, and Enter, or a double click away from a button, presses the row's
   first act, which only opens or folds and never removes or releases. A name on the ROLE wheel is marked by its own handler
   (manage.js), so it is walked here and not pressed. The right-click list is context-menu.js's. */
const LISTS=[
  { box:".mg-tree", row:".mg-cat-row, .mg-card-row",
    main:r=>r.querySelector(r.classList.contains("mg-cat-row") ? "[data-toggle]" : "[data-edit-card]") },
  { box:".mg-intents", row:".mg-int", main:r=>r.querySelector("[data-edit-intent-mg]") },
  { box:".lw-names", row:".lw-name:not(.add)", mark:".on" }
];
const ANY_ROW=LISTS.map(l=>l.row).join(", ");
const listOf=el=>{
  const row=el && el.closest ? el.closest(ANY_ROW) : null;
  if(!row) return null;
  const l=LISTS.find(x=>row.matches(x.row) && row.closest(x.box));
  return l ? { l, row, box:row.closest(l.box) } : null;
};
const drawn=(box,l)=>Array.from(box.querySelectorAll(l.row)).filter(r=>!r.closest("[hidden]"));

/* The one row that is the Tab stop: `on`, else the one that was, else the marked one or the first. A list not drawn yet (its
   section is shut) is chosen among all its rows. */
function rowsRove(box, l, on){
  const all=Array.from(box.querySelectorAll(l.row)), shown=drawn(box,l), rows=shown.length ? shown : all;
  const at=(on && rows.indexOf(on)>-1 && on) || rows.find(r=>r.tabIndex===0) || (l.mark && rows.find(r=>r.matches(l.mark))) || rows[0];
  all.forEach(r=>{ r.tabIndex=r===at ? 0 : -1; });
}
function listRowsRove(page){
  if(!page || !page.querySelectorAll) return;
  LISTS.forEach(l=>page.querySelectorAll(l.box).forEach(box=>rowsRove(box,l,null)));
}
function wireListRows(page){
  listRowsRove(page);
  if(!page || page._listRows || typeof page.addEventListener!=="function") return;
  page._listRows=true;
  page.addEventListener("focusin",e=>{ const f=listOf(e.target); if(f) rowsRove(f.box,f.l,f.row); });
  /* Folding a category takes its replies out of the walk, so the stop moves up to the category's own row first. */
  page.addEventListener("click",e=>{
    const tw=e.target.closest && e.target.closest(".mg-cat-row [data-toggle]");
    const cat=tw && tw.closest(".mg-cat");
    if(!cat) return;
    const f=listOf(tw), stop=f && cat.querySelector(".mg-cat-body .mg-card-row[tabindex='0']");
    if(stop) rowsRove(f.box,f.l,tw.closest(".mg-cat-row"));
  },true);
  page.addEventListener("dblclick",e=>{
    const f=listOf(e.target);
    if(!f || !f.l.main || e.target.closest("button,input,textarea,select,a,[role=button],[data-tip]")) return;
    const act=f.l.main(f.row);
    if(act) act.click();
  });
  page.addEventListener("keydown",e=>{
    const f=listOf(e.target);
    if(!f || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || e.target.closest("input,textarea,select")) return;
    if(e.key==="Enter" && e.target===f.row && f.l.main){
      const act=f.l.main(f.row);
      if(!act) return;
      e.preventDefault(); e.stopPropagation();
      if(!e.repeat) act.click();
      return;
    }
    if(["ArrowDown","ArrowUp","Home","End"].indexOf(e.key)<0) return;
    const rows=drawn(f.box,f.l), n=rows.length, at=rows.indexOf(f.row);
    if(!n || at<0) return;
    const to=e.key==="Home" ? 0 : e.key==="End" ? n-1 : Math.max(0,Math.min(n-1,at+(e.key==="ArrowUp"?-1:1)));
    e.preventDefault(); e.stopPropagation();
    rowsRove(f.box,f.l,rows[to]);
    try{ rows[to].focus({preventScroll:true}); }catch(_){}
    if(typeof rows[to].scrollIntoView==="function") rows[to].scrollIntoView({block:"nearest"});
  });
}

export { wireListRows, listRowsRove };
