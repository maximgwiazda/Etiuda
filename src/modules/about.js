import { accHtml } from "./dialog.js";
import { hooks } from "./hooks.js";
import { E_BUILT, E_VERSION } from "./env.js";
import { formatActionChord } from "./shortcuts.js";
import { t, uiLang, dateWords } from "./ui-lang.js";
import { esc } from "./esc.js";
import { logo } from "./the-logo.js";

/* The trademark notice as About shows it, both languages on one line. About names the person as he is known;
   the installer's licence texts name the registered owner.
   A language without a key reads English. */
const TRADEMARK={en:"Etiuda is a trademark of Max Gwiazda.", pl:"Etiuda jest znakiem towarowym Maksa Gwiazdy."};
/* The licensor line, between the notice and the maker line. A no-break space holds NIP to its number, so the
   line never wraps between them. A language without a key reads English. */
const LICENSOR={en:"Licensor: Stardust Maxim Gwiazda, NIP\u00a05242711262, Poland.", pl:"Licencjodawca: Stardust Maxim Gwiazda, NIP\u00a05242711262, Polska."};
/* The maker line, under the notice: {STARDUST} becomes the link, whose address is this constant and
   never text from a catalog or the agent. A language without a key reads English. */
const STARDUST_URL="https://stardustcore.com";
const MAKER={en:"Made by {STARDUST}.", pl:"Etiuda. Tworzy ją {STARDUST}."};
/* The licence card's line, both languages on one line so that the wording still open is a one-line swap.
   The other wording: {en:"At work, each person has a subscription of their own.", pl:"W pracy każda osoba ma własną subskrypcję."} */
const TERMS={en:"Each person has a subscription of their own; the trial is free for fourteen days.", pl:"Każda osoba ma własną subskrypcję; okres próbny jest bezpłatny i trwa czternaście dni."};
/* The end-user agreement, the installer's own text: tools/build.mjs writes each file over its
   placeholder. A language without a key reads English. */
const EULA={en:"@EULA_EN@", pl:"@EULA_PL@"};
/* WHAT THIS VERSION BROUGHT. A version's list is written for it before it ships. {KEY1} and {KEY4} are the
   live bindings, so a rebound key reads true. */
const ABOUT_NEW=[
  {title:"The team's catalog in revisions.", body:"When the team leader publishes a new revision, it loads between conversations, never during one, and the desk then shows what changed."},
  {title:"Signed by the team leader.", body:"Etiuda Desk checks the team leader's signature on every revision and marks a file changed after signing."},
  {title:"Next replies.", body:"Space shows the next replies in the conversation in front: the last reply sent, whole, and what can follow it. Space again brings the replies back."},
  {title:"Next replies on {KEY1} to {KEY4}.", body:"After each reply sent, up to four that can follow wait one key each: the catalog's own first, then those this desk has learnt."}
];
/* The build day as the page writes a day, empty for anything that is not a date, which is the source before a build has stamped it. */
function aboutDay(iso){
  const m=/^(\d{4})-(\d\d)-(\d\d)$/.exec(String(iso||""));
  return m ? dateWords(Date.UTC(+m[1],m[2]-1,+m[3]),{utc:true}) : "";
}
function aboutItemHtml(it){
  const keyed=t(it.title).split("{KEY1}").join(formatActionChord("nextCopy1")).split("{KEY4}").join(formatActionChord("nextCopy4"));
  return '<li><b>'+esc(keyed)+'</b> '+esc(t(it.body))+'</li>';
}
/* The credit: copyright and the trademark notice, the licensor, then the maker line, whose {STARDUST} becomes the link. */
function aboutCredit(lang){
  const maker=esc(MAKER[lang]||MAKER.en).split("{STARDUST}")
    .join('<a href="'+STARDUST_URL+'" target="_blank" rel="noopener">Stardust</a>');
  return "© 2026 Max Gwiazda. "+esc(TRADEMARK[lang]||TRADEMARK.en)+"<br>"+esc(LICENSOR[lang]||LICENSOR.en)+"<br>"+maker;
}
/* The agreement's first line is its title, the rest its paragraphs; a paragraph that opens on a heading of four words or fewer
   ("Seats.") sets it in bold. The title stands in the fold's own heading, so the body is the rest. */
function aboutLegalHtml(){
  const paras=String(EULA[uiLang()]||EULA.en).split(/\n\s*\n/).map(p=>p.replace(/\s+/g," ").trim()).filter(Boolean);
  paras.shift();
  return '<div class="about-legal" data-i18n-skip>'+paras.map(p=>{
    const m=/^([^.,]+\.) (.+)$/.exec(p);
    return '<p>'+(m && m[1].split(" ").length<=4 ? '<b>'+esc(m[1])+'</b> '+esc(m[2]) : esc(p))+'</p>';
  }).join("")+'</div>';
}
/* ABOUT IS A PAGE OF SETTINGS' ABOUT CATEGORY, not a window: the mark and name, the version with its build day (and, where an update is
   offered, See what's new at the end of that row), what is new and the licence folded open in place, and the credit.
   `up` is update-offer.js updateAbout's answer, null in a browser. */
function aboutPageHtml(up){
  const lang=uiLang(), day=aboutDay(E_BUILT);
  const cap=esc(t("the version on this computer"))+(day ? '<br>'+esc(t("Built on {DATE}").split("{DATE}").join(day)) : "")
    +(up && up.lines && up.lines[1] ? '<br>'+esc(up.lines[1]) : "");
  const see=up && up.offer ? '<button type="button" class="btn about-see" id="setUpdateSee" data-e-open="update" title="'+esc(t("Opens the page of this release"))+'">'
    +esc(t("See what's new"))+'</button>' : "";
  return '<div class="about-in" data-i18n-skip>'
    +'<div class="about-top">'+logo.stillMarkHtml("about-mark")+'<span class="about-name">Etiuda <span class="name-quiet">Desk</span></span></div>'
    +'<div class="about-ver"><span class="about-num">'+esc(E_VERSION)+'</span><span class="about-cap">'+cap+'</span>'+see+'</div>'
    +'<p class="about-h" role="heading" aria-level="3">'+esc(t("New in this version"))+'</p>'
    +'<ul class="about-new">'+ABOUT_NEW.map(aboutItemHtml).join("")+'</ul>'
    +accHtml("about-licence", t("Etiuda End-User Licence Agreement"), aboutLegalHtml(), TERMS[lang]||TERMS.en)
    +'<p class="about-credit">'+aboutCredit(lang)+'</p></div>';
}
/* The Menu's About, and anything else that names it: Settings, at its About category. */
function openAbout(){ hooks.openSettings("about"); }

export {
  aboutPageHtml,
  openAbout
};
