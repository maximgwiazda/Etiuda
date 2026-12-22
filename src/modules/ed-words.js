/* What the Desk's three editors say of the content languages alike: a language's name in the interface's own words, its tab
   brought forward, and the mark on the tab of one left blank beside a written one. */
import { CONTENT_LANGS } from "./content-model.js";
import { t, uiLang } from "./ui-lang.js";

/* Lower case where the interface's language writes it so. */
function edLangName(l){
  try{ return new Intl.DisplayNames([uiLang()],{type:"language"}).of(l) || l; }catch(e){ return String(l).toUpperCase(); }
}
function edLangTab(root, l){
  const b=root.querySelector('.lang-tabs button[data-l="'+l+'"]');
  if(b) b.click();
}
/* The tab an editor opens on, brought forward without the sweep a press draws. */
function edOpenLang(root, l){
  edLangTab(root, l);
  root.querySelectorAll(".lang-pane").forEach(p=>p.classList.remove("lang-in-next","lang-in-prev"));
}
function edMarkTabs(root, written){
  const some=CONTENT_LANGS.some(written);
  root.querySelectorAll(".lang-tabs button[data-l]").forEach(b=>{
    const want=some && !written(b.getAttribute("data-l"));
    const em=b.querySelector(".ed-lack");
    if(want && !em){
      const x=document.createElement("em");
      x.className="ed-lack"; x.setAttribute("data-i18n-skip","");
      x.textContent=t("not written yet");
      b.appendChild(x);
    } else if(!want && em) em.remove();
  });
}

export { edLangName, edLangTab, edOpenLang, edMarkTabs };
