import { cardLang, cardText, parts } from "./card-model.js";
import { intentArr, intentCount, CONTENT_LANGS, commentLang } from "./content-model.js";
import { esc } from "./esc.js";
import { dayPart, noActionText, greeting, greetTable, GREET_WORDS } from "./greeting.js";
import { BLOCK_TAGS, zForm, plVocative, plGenitive, plFirstName } from "./polish.js";
import { formatPaxName, paxCouple, paxFirstName, paxSaidOff, paxSurname } from "./pax-name.js";
import { uiLang, t } from "./ui-lang.js";
import { isIntentFavourite, pack } from "./pack.js";
import { foldDiacritics, splitWords } from "./words.js";
import { primaryCatKeys, normalizeCardIntents } from "./card-intent.js";
import { intentIdAt, intentIsCustom, intentIsOverridden, intentOrder, isIntentHiddenIdx } from "./intent-id.js";
import { pax, roleSel } from "./dom.js";
import { agentName, agentParts } from "./agent.js";
import { lang, intentIdxs, intentText, cards } from "./app-state.js";
import { catalogVariables, catalogVariable, varBuiltin, varResolve, varInlinePick, varWordsOf, varRuleAt, VAR_TOKEN_RE,
  VAR_WORD_RE, VAR_DAYPARTS, varPutName } from "./variables.js";
import { custGender } from "./gender-drum.js";

// The instrumental for a card: a chip selection is an index (the form follows the language
// toggle), free text is verbatim in both. "A", "A and B", "A, B and C". The last scenario
// takes its own preposition, so Polish re-runs z/ze on it; English gets a plain "and" -
// "about A and with B" is not a sentence any English speaker writes.
function joinIntents(list,lg){
  const L=lg||lang;
  if(list.length<2) return list[0]||"";
  if(L!=="pl" && L!=="en") return joinTopics(list,L);
  const tail=list[list.length-1], head=list.slice(0,-1);
  return L==="pl"
    ? head.join(", ")+" oraz "+zForm(tail)+" "+tail
    : head.join(", ")+" and "+tail;
}

/* ---- WHICH LANGUAGE A SCENARIO IS SHOWN IN: THE NAME follows the INTERFACE - the rail, the
   dropdown and the box are places you navigate, and an identity should not re-label itself
   because you switched the REPLY's language. THE SUBSTITUTION follows the CARD, and must: the
   Polish instrumental is what a z or ze before it agrees with, and an English form in a Polish
   sentence is ungrammatical as well as wrong. The box says WHICH scenario; the card shows the
   sentence, with the agreement already made. */
/* EACH FORM BORROWS ITS SIBLING in the reply's language: the instrumental its nominative, the
   nominative its instrumental. No form arrives from another language, the comment language's
   included: an English noun in a Polish reply is wrong text. A comment action falls back to the
   comment language between English and Polish alone: no words cross into or out of a third. */
function scenarioForm(field,read,l,comment){
  const founding=x=>x==="en" || x==="pl";
  if(field==="cmt") return read(field,l) || (founding(l) && founding(comment) ? read(field,comment) : "");
  const words=(f,lg)=>{ const value=read(f,lg); return String(value).trim() ? value : ""; };
  const own=words(field,l);
  if(own) return own;
  if(field==="clause") return words("topic",l); /* plant:fc-instrumental-sibling */
  return words("clause",l); /* plant:fc-nominative-sibling */
}
function intentValueAt(i,field,l){
  const values=intentArr(field,l);
  return (values && values[i]) || "";
}
function intentFieldAt(i,field,l){
  return scenarioForm(field,(f,lg)=>intentValueAt(i,f,lg),l,commentLang());
}
/* ANY LANGUAGE BEATS NONE, for the surfaces that need a NAME rather than content: a nominative in
   another language reads better down a column than falling through to the instrumental. The
   only reader that looks past the primary: the interface language, the comment language, then the rest. */
function intentFieldAny(i,field,l){
  return intentValueAt(i,field,l) || intentValueAt(i,field,commentLang()) ||
    CONTENT_LANGS.map(lg=>intentValueAt(i,field,lg)).find(Boolean) || "";
}
function pickedScenarioForm(i,field,l,X){
  return scenarioForm(field,(f,lg)=>(i[f] && i[f][lg])||"",l,X.commentLang||X.langs[0]);
}
function intentClause(i,l){ return intentFieldAt(i,"clause",l); }
function intentClauseUi(i){ return intentClause(i,uiLang()); }
/** The nominative for a language, or its instrumental there; never another language's. */
function topicAt(i,l){ return intentFieldAt(i,"topic",l); }
/* THE NAVIGATION SURFACES NAME A SCENARIO BY ITS NOMINATIVE: a noun phrase ("seat booking")
   scans in a list where the clause ("booking a seat") does not - the rail and the
   dropdown are read at a glance, down a column, against a reply clock. The topic in the
   interface language wins, then the other language's, then the clause - so a catalog that
   declares no topics is unchanged. The clause stays searchable and exact-matchable (see
   intentRows), and the intent box keeps showing it: the list says WHICH intent, the box
   says what a card will substitute. */
/* A scenario whose only words are another language's instrumental is named by it rather than left nameless: the panel would
   drop it and the reply editor call it empty. */
function intentNavName(i){
  return String(intentFieldAny(i,"topic",uiLang())||"").trim() || intentClauseUi(i)
    || String(intentFieldAny(i,"clause",uiLang())||"").trim(); /* plant:nav-name-any */
}
/* WHAT A PICK SAYS, in the interface's words: the intents by the names the panel shows them by,
   after a label, so no language has to make a clause agree with a verb it never sees. */
function intentPickedLine(){
  const names=intentIdxs.map(intentNavName).filter(Boolean).join(", ");
  return (intentIdxs.length>1 ? t("Scenarios: {NAMES}") : t("Scenario: {NAME}")).replace(/\{NAMES?\}/, ()=>names);
}
function intentFor(lg,X){
  X=X||deskContext();
  const L=lg||X.lang;
  if(X.intents.length){
    return joinIntents(X.intents.map(i=>pickedScenarioForm(i,"clause",L,X)).filter(Boolean), L); /* plant:fc-intents */
  }
  return String(X.intentText||"").trim();
}
/* The nominative in a given language, with the same typed-intent preference; the conjunction follows
   that language too - see joinTopics. Separate from commentPartCmt because the value comes
   from a pair of arrays rather than one. */
function commentPartTopic(l,X){
  X=X||deskContext();
  if(!X.intents.length) return String(X.intentText||"").trim();
  const list=X.intents.map(i=>pickedScenarioForm(i,"topic",l,X)).filter(Boolean); /* plant:fc-topic */
  return list.length ? joinTopics(list,l) : "";
}
// The comment action implied by whatever intents are selected. Several intents give
// several actions in one comment, which is how they are written anyway.
/* Internal comments are a CATALOG feature, not an engine one: {ACTION} and {SCENARIO_NOMINATIVE} do
   nothing unless some card contains them, and on a catalog without comment cards the two
   editor fields would ask for values nothing can consume - unanswerable for someone who
   has never seen the feature. They appear only once something uses them. */
const COMMENT_TOKENS=/\{ACTION\}|\{SCENARIO_NOMINATIVE\}/;
function commentTokensInUse(){
  return (cards||[]).some(m=>m && CONTENT_LANGS.some(l=>COMMENT_TOKENS.test(cardText(m,"body",l))));
}
/* Prefer a HAND-TYPED intent over the generic fallback - otherwise the typed
   subject silently became the generic word: a sentence that reads perfectly and says
   something else, the one wrong the fill markers cannot flag. {ACTION} does NOT pass it:
   typed text names a SUBJECT, not something done - "advised about wallet top-up" reads;
   "wallet top-up" as the action taken does not. */
/* The CARD's language decides the conjunction, exactly as joinIntents decides it: a topic list
   stands inside the card's own sentence, so a Polish body joins with "oraz" even where the
   catalog declares no topicPl and the strings fall back to English.
   NO zForm here, unlike joinIntents - a topic takes no preposition of its own, and where the
   body puts one in front of the list it is fixed text governing the whole of it. */
function joinTopics(list,l){
  if(list.length<2) return list[0]||"";
  const head=list.slice(0,-1).join(", "), tail=list[list.length-1];
  if(l==="pl") return head+" oraz "+tail;
  if(l==="en") return head+" and "+tail;
  /* Any other language joins as Intl knows it, and by commas where Intl does not know it. */
  try{ if(Intl.ListFormat.supportedLocalesOf(l).length) return new Intl.ListFormat(l,{type:"conjunction"}).format(list); }catch(e){}
  return list.join(", ");
}
/* {ACTION} in the CARD's language, the shape commentPartTopic already uses. A comma list
   reads as a log, which is right here - "refund requested, name changed" is a record of
   what was done, where {SCENARIO_NOMINATIVE} reaches a customer and takes a conjunction. */
function commentPartCmt(l,fallback,X){
  X=X||deskContext();
  if(!X.intents.length) return fallback;
  const list=X.intents.map(i=>i.cmt[l]).filter(Boolean);
  return list.length ? list.join(", ") : fallback;
}
// z/ze is decided by the FIRST clause only - it governs what follows it
function intentFirst(lg,X){
  X=X||deskContext();
  const L=lg||X.lang;
  if(X.intents.length){ return pickedScenarioForm(X.intents[0],"clause",L,X); }
  return String(X.intentText||"").trim();
}



// formatPaxName lives in pax-name.js, since the tab that names a conversation writes the same name.
/* Two control characters fence the filled {SCENARIO_INSTRUMENTAL} so the renderer can find it again
   AFTER escaping - escape first, mark second is what stops a clause containing < or &
   from opening a tag. Control characters because esc() leaves them alone and no macro
   text contains them; both are stripped from input first, so a stray one cannot open a
   span that never closes. */
/* Two sentinel pairs. A/B fences a value that RESOLVED; M_A/M_B marks a token that resolved
   to nothing and needs a human. Both are stripped before a re-fill, so re-rendering a card
   never nests one marker inside another. */
const FILL_A="\u0001", FILL_B="\u0002", FILL_M_A="\u0003", FILL_M_B="\u0004",
      FILL_STRIP=/[\u0001\u0002\u0003\u0004]/g;
/* z OR ze BEFORE THE INSTRUMENTAL IS POLISH GRAMMAR AND NOTHING ELSE: it agrees by what follows,
   which is agreement in one language, so anywhere else the written word stays as written. Only a
   preposition written directly before the token agrees, and the engine never writes one: it
   supplies the decision and the catalog every word, the rule written beside {DAYPART}. */
/* A z joined to a word by a hyphen or any dash ("Plan-Z") is part of that word, and one written against the token
   with no space is not a preposition: both stay as written. An inline tag, or a fill's fence round a variable's
   words, between them is read through; a line or block tag ends the look, as it ends the word zForm reads. */
const Z_ANYCASE=w=>w.replace(/[a-z]/g,c=>"["+c+c.toUpperCase()+"]");
const Z_GAP="(?:<(?!/?(?:"+Z_ANYCASE(BLOCK_TAGS)+")\\b)[^<>]*>|[\\u0001\\u0002])*"; /* plant:fc-z-fence */ /* plant:fc-z-block */
const SCENARIO_PREPOSITION=new RegExp("(?<![\\p{L}\\p{M}\\p{N}_\\p{Pd}]"+Z_GAP+")([zZ][eE]?)("+Z_GAP+"[^\\S\\r\\n]+"+Z_GAP+")(?=\\{SCENARIO_INSTRUMENTAL\\})","gu"); /* plant:fc-z-hyphen */ /* plant:fc-z-glued */ /* plant:fc-z-tag-gap */
const SCENARIO_INLINE=new RegExp("(?<![\\p{L}\\p{M}\\p{N}_\\p{Pd}]"+Z_GAP+")([zZ][eE]?)("+Z_GAP+"[^\\S\\r\\n]+"+Z_GAP+")\\{SCENARIO_INSTRUMENTAL:([^{}]*)\\}","gu"); /* plant:fc-z-tag-inline */
function scenarioPreposition(prep,words){
  const form=zForm(words);
  if(form.length===prep.length) return prep;
  return prep[0]+form.slice(1);
}
/* EVERYTHING A RULE CAN ASK AND EVERY WORD IT CAN WRITE, read once per fill and only when a token
   needs it. The time is the copy's, and the gender the glyph's. */
function paxNameFacts(full,L,gender){
  const typed=paxFirstName(full), surname=paxSurname(full);
  const first=(L==="pl"&&typed)?plFirstName(typed,gender):typed; /* plant:fc-facts-letters */
  const firstVoc=(L==="pl"&&first)?plVocative(first,gender):first; /* plant:fc-facts-gender */
  const firstGen=(L==="pl"&&first)?plGenitive(first,gender):first;
  return { name:full, first:first, surname:surname, surnameOr:surname||firstVoc, firstVoc:firstVoc, firstGen:firstGen,
    couple:paxCouple(typed), untitled:paxSaidOff };
}
function varFacts(m,L,X){
  const a=agentParts(X.agent), c=X.clock;
  return Object.assign(paxNameFacts(formatPaxName(X.pax),L,X.gender), { minutes:c.minutes, weekday:c.weekday, /* plant:fc-weekday */
    date:c.date, daypart:VAR_DAYPARTS[dayPart(X)], lang:L,
    gender:X.gender, /* plant:fc-gender */
    intentIds:X.intents.map(i=>i.id),
    intentSet:X.intents.length>0||!!String(X.intentText||"").trim(), intents:X.intents.length,
    intentWords:intentFirst(L,X), intentsWords:intentFor(L,X), topic:commentPartTopic(L,X),
    action:commentPartCmt(L,noActionText(L),X), agent:X.agent, agentDisplay:a.display, init:a.init,
    role:String(X.role||"").trim() });
}
/* THE CONTEXT fill() READS, a plain record a caller with no desk supplies whole: clock {minutes, weekday, date}, langs, lang (the toggle),
   commentLang, vars (the catalog's variables or null), greet (greetTableOf), pax, role, agent, gender, intents [{id, clause, topic, cmt}, each
   by language, with the scenario forms as stored] and intentText. The desk's is read live from the sources it always read. */
function deskContext(){
  let picked=null;
  const byLang=(i,f)=>{ const o={}; CONTENT_LANGS.forEach(l=>{ o[l]=f==="cmt" ? intentFieldAt(i,f,l) : intentValueAt(i,f,l); }); return o; };
  const live={ langs:()=>CONTENT_LANGS, lang:()=>lang, commentLang, vars:()=>catalogVariables(), greet:()=>greetTable(), pax:()=>pax.value,
    role:()=>roleSel.value, agent:()=>agentName(), gender:()=>custGender().v, intentText:()=>intentText,
    clock:()=>{
      const d=new Date(), mo=d.getMonth()+1, da=d.getDate();
      return { minutes:d.getHours()*60+d.getMinutes(), weekday:String(d.getDay()||7), date:(mo<10?"0":"")+mo+"-"+(da<10?"0":"")+da };
    },
    intents:()=>picked||(picked=intentIdxs.map(i=>({ id:String(intentIdAt(i)).replace(/^t:/,""),
      clause:byLang(i,"clause"), topic:byLang(i,"topic"), cmt:byLang(i,"cmt") }))) };
  const ctx={};
  Object.keys(live).forEach(k=>Object.defineProperty(ctx,k,{ get:live[k], enumerable:true }));
  return ctx;
}
function varMark(name){
  switch(name){
    case "NAME": return t("customer's name");
    case "GENDER": return t("gender");
    case "INIT": return t("your initials");
    case "GREET": return t("greeting");
    case "DAYPART": return t("time of day");
    case "PAX": return t("customer's name");
    case "NAME_VOCATIVE": return t("customer's name");
    case "NAME_GENITIVE": return t("customer's name (genitive)");
    case "NAME_NOMINATIVE": return t("customer's name (nominative)");
    case "SCENARIO_INSTRUMENTAL":
    case "SCENARIO_NOMINATIVE": return t("scenario");
    case "AGENT": return t("your name");
    case "ROLE": return t("role");
    case "ACTION": return t("action");
  }
  return name;
}
/* THE EMPTY PLACE A COPY REFUSES, one rule for every route: a fact the reply asks for and the desk does not hold.
   Words a team leaves blank on purpose are none. GAPS collects them while fillForCopy() runs, inner fills included. */
let GAPS=null;
const GAP_ORDER=["role","scenario","scenarioWords","name","gender","agent","greeting","action","actionNone","empty"];
function gap(kind){ if(GAPS) GAPS.add(kind); }
function scenarioChosen(X){ return X.intents.length>0 || !!String(X.intentText||"").trim(); }
/* A token wrote nothing: which fact was missing, if one was. `ruled`: a team's own rules wrote the blank. */
function noteBlank(name,ruled,X){
  if(!GAPS) return;
  if(name==="SCENARIO_INSTRUMENTAL" || name==="SCENARIO_NOMINATIVE"){
    if(!scenarioChosen(X)) gap("scenario"); else if(!ruled) gap("scenarioWords");
  }
  else if((name==="AGENT" || name==="INIT") && !String(X.agent||"").trim()) gap("agent");
  else if(name==="ROLE" && !String(X.role||"").trim()) gap("role");
}
/* The desk words inside a rule's text ({@key}) with nothing behind them. The name's own tokens are judged where
   the card puts them instead. */
const NAME_TOKEN_NAMES=["PAX","NAME","NAME_VOCATIVE","NAME_GENITIVE","NAME_NOMINATIVE"];
function noteBlankWords(token,words,F,X){
  words.replace(VAR_WORD_RE,(raw,k)=>{
    if(k==="agent" || k==="init") noteBlank("AGENT",false,X);
    else if(k==="role") noteBlank("ROLE",false,X);
    else if(k==="intent" || k==="intents"){ if(!F.intentWords) noteBlank("SCENARIO_INSTRUMENTAL",false,X); }
    else if(k==="topic"){ if(!F.topic) noteBlank("SCENARIO_NOMINATIVE",false,X); }
    else if(k==="action"){ if(!F.action) gap(X.intents.length ? "action" : "actionNone"); }
    else if(["first","first-voc","first-gen","surname","name"].includes(k) && !F.name && !NAME_TOKEN_NAMES.includes(token)) gap("name");
    return raw;
  });
}
/* A MISSING CUSTOMER'S NAME FALLS OUT CLEANLY WHERE IT ONLY ADDRESSES THEM: after a greeting; after a comma, at a
   sentence's end; or opening a sentence, before a comma. The full name falls out after a greeting alone, and the
   genitive never. Anywhere else its place is a hole. */
const HELLOS=["Hello","Hi","Hey","Hi there","Hello there","Hello again","Hi again","Welcome","Cześć","Hej","Witam","Witaj","Witamy"];
/* A sentence's start: a line's, past a bullet or a dash, or what follows a full stop. */
const BULLET="(?:[-*\\u2013\\u2014\\u2022\\u00B7\\u25AA\\u25E6\\u2023]\\s+)?";
const OPENS_SENTENCE=new RegExp("(?:^\\s*"+BULLET+"|[.!?…][\"\\u201D\\u2019)]*\\s+)[\"\\u201C\\u201E\\u2018\\u00AB(]*$","u");
const BLOCK_END=new RegExp("<\\/?(?:"+BLOCK_TAGS+")\\b[^<>]*>","gi");
const plainLines=s=>s.replace(BLOCK_END,"\n").replace(/<[^<>]*>/g,"");
/* A team's own GREET words greet too. A title's or an abbreviation's full stop ends no sentence; an emoji or a smiley
   ends the name's place as punctuation does. */
const ABBREVIATED=/(?:^|[^\p{L}])(?:mr|mrs|ms|mx|dr|prof|st|p|pp|inż|mgr|hab|doc|ks|sz|mec|płk|np|tj|e\.g|i\.e)\.\s*$/iu;
const MOOD="(?:\\p{Extended_Pictographic}|(?:[:;=]-?[()DPp]|<3)(?![\\p{L}\\p{N}]))";
const GREETED_END=new RegExp("^\\s*(?:[,.!?…:;)]|"+MOOD+"|$)","u");
const CLOSING_END=new RegExp("^\\s*(?:[.!?…]|,\\s*$|"+MOOD+"|$)","u");
/* A web or mail address, and a word with a capital further in, keep their first letter as written. */
const AS_WRITTEN=/^(?:\p{Ll}[\p{Ll}\p{N}]*\p{Lu}|https?:|mailto:|www\.|[\p{L}\p{N}._+-]+@|[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)*\.\p{Ll}{2,}(?![\p{L}\p{N}]))/u;
const raised=(all,lead,c,at,text)=>AS_WRITTEN.test(text.slice(at+lead.length)) ? all : lead+c.toLocaleUpperCase();
/* A built-in word this reply's language has none of: its place is marked, then dealt with once the rest is written. */
const NO_GREET="\u0005", NO_ACTION="\u0006";
/* It leaves cleanly where it opens its line, past a list's mark, or a sentence, and where its own punctuation is followed by
   a new word, the name or nothing. Anywhere else the sentence would be left broken, so the place is a gap. */
const LEAVES_BEFORE=/(?:(?:^|\n)[ \t]*(?:(?:[-*\u2013\u2022\u00B7\u25AA\u25E6\u2023]|\d{1,3}[.)])[ \t]+)?|[.!?…][ \t]+)[\u0001\u0002]*$/;
const INTRODUCED=/:[ \t]*\n\s*$/;
const LEAVES_AFTER=/^[ \t]*(?![:;=]-?[()DPp]|<3)(?:[,!.:;…]+[ \t]*(?=$|["'„“«(\[]*[\p{L}\p{N}\u0001\u0003\u0005\u0006]|\p{Extended_Pictographic})|(?=$|[\p{Lu}\u0001\u0003]|\p{Extended_Pictographic}))/u;
/* A line holding nothing else goes whole. */
const REMAINS=/^(?:[\s\u0001\u0002\-*\u2013\u2014\u2022\u00B7\u25AA\u25E6\u2023.,!?:;…()\[\]"'„“”«»\uFE0F]|\d{1,3}[.)]|\p{Extended_Pictographic})*$/u;
function dropUnsaid(s,mark,X){
  s=s.split(FILL_A+NO_GREET+FILL_B).join(NO_GREET);
  let at;
  while((at=/[\u0005\u0006]/.exec(s))){
    let head=s.slice(0,at.index), tail=s.slice(at.index+1);
    const after=LEAVES_AFTER.exec(tail.split("\n")[0]);
    if(!after || !LEAVES_BEFORE.test(head) || INTRODUCED.test(head)){
      const word=at[0]===NO_GREET ? "greeting" : "action";
      /* The refusal says which lacks the action: the chosen scenario, or the catalog with none chosen. */
      gap(word==="action" && !X.intents.length ? "actionNone" : word);
      s=head+(mark ? FILL_M_A+t(word)+FILL_M_B : "")+tail;
      continue;
    }
    tail=tail.slice(after[0].length);
    const line=head.slice(head.lastIndexOf("\n")+1), rest=tail.split("\n")[0];
    if(REMAINS.test(line+rest)){
      head=head.slice(0,head.length-line.length);
      tail=tail.slice(rest.length).replace(/^\s*\n/,"");
      if(!tail) head=head.replace(/\s+$/,"");
    } else if(!rest) head=head.replace(/[^\S\n]+$/,"");
    s=head+tail.replace(/^([\u0001"'“„«(\[]*)(\p{Ll})/u, raised);
  }
  return s;
}
function greetedBy(before,X){
  const team=catalogVariable("GREET",X.vars||null);
  const own=((team&&team.rules)||[]).flatMap(r=>Object.values((r&&r.write)||{})).map(w=>String(w).trim()).filter(w=>!w.includes("{"));
  const words=HELLOS.concat(NO_GREET, own, ...Object.values(X.greet||{})).filter(Boolean)
    .map(w=>String(w).replace(/[.*+?^${}()|[\]\\]/g,"\\$&")).sort((a,b)=>b.length-a.length);
  return new RegExp("(?:^\\s*"+BULLET+"|[.!?…]\\s\\s*)(?:[\"\\u201C\\u201E\\u2018\\u00AB(]|\\p{Extended_Pictographic}\\uFE0F?\\s*)*(?:"+words.join("|")+")\\s*,?\\s*$","iu").test(before);
}
function dropName(s,token,X){
  const tok="{"+token+"}";
  let at, hole=false;
  while((at=s.indexOf(tok))>-1){
    let head=s.slice(0,at), tail=s.slice(at+tok.length);
    const before=plainLines(head).split("\n").pop(), after=plainLines(tail).split("\n")[0];
    const address=token!=="NAME" && token!=="NAME_GENITIVE";
    const greeted=token!=="NAME_GENITIVE" && !ABBREVIATED.test(before) && greetedBy(before,X) && GREETED_END.test(after);
    const closing=address && /[^\s,]\s*,\s*$/.test(before) && CLOSING_END.test(after);
    const opening=address && !ABBREVIATED.test(before) && OPENS_SENTENCE.test(before) && /^\s*[,!]/.test(after);
    if(opening && !greeted){
      tail=tail.replace(/^((?:<[^<>]*>)*)\s*[,!]\s*/,"$1").replace(/^((?:<[^<>]*>|["'“„(])*)(\p{Ll})/u, raised);
    } else {
      if(!greeted && !closing) hole=true;
      /* A full name's hole keeps its comma, the name being what the sentence is about. */
      if(token!=="NAME" || greeted) head=head.replace(/,?[ \t]*((?:<[^<>]*>)*)$/,"$1");
      /* A greeting that ends its own sentence takes no comma after it. */
      if(greeted && /[.!?…]$/.test(head)) tail=tail.replace(/^\s*,/,"");
    }
    s=head+tail;
  }
  return {s, hole};
}
/* A rule's words are a card's words: the tokens in them are filled the same way, plain, and a
   variable that names itself stops at the depth below rather than looping. */
let VAR_DEPTH=0;
/* The built-ins a card may give its own words to, {GENDER:a|b|c}; {DAYPART} keeps its own branch. */
const VAR_INLINE_BUILTIN=/^(GENDER|GREET|PAX|NAME_VOCATIVE|NAME_GENITIVE|NAME_NOMINATIVE|NAME|SCENARIO_INSTRUMENTAL|SCENARIO_NOMINATIVE|AGENT|ROLE)$/;
function varWritten(def,m,L,F,X){
  const r=varResolve(def,F,L,X.langs[0]);
  if(GAPS && r.rule>-1) noteBlankWords(def.name,varWordsOf(def.rules[r.rule],L,X.langs[0]),F,X);
  if(!r.text) return "";
  if(VAR_DEPTH>3) return r.text.replace(VAR_TOKEN_RE,"");
  VAR_DEPTH++;
  try{ return fill(r.text,m,false,L,X); } finally{ VAR_DEPTH--; }
}
/* A team's greeting with no words in L greets by L's own, which may be none. */
function greetWritten(def,m,L,F,X){
  const i=varRuleAt(def,F), rule=i>-1 ? def.rules[i] : null;
  const unworded=rule && rule.write && typeof rule.write[L]!=="string" && varWordsOf(rule,L,X.langs[0]);
  return unworded ? greeting(L,X) : varWritten(def,m,L,F,X);
}
/* THE CATALOG'S VARIABLES AND EVERY INLINE FORM BUT {DAYPART}'s, before Etiuda's own code below,
   which finds no token this has filled. The customer's name is left to its own branches. */
function fillVariables(s,m,L,M,facts,X){
  const vars=X.vars||null; /* plant:fc-vars */
  return s.replace(VAR_TOKEN_RE,(raw,name,arg)=>{
    if(arg!=null){
      if(name==="DAYPART" || name==="SCENARIO_INSTRUMENTAL") return raw; /* plant:fc-z-inline-late */
      const def=catalogVariable(name,vars) || (VAR_INLINE_BUILTIN.test(name) ? varBuiltin(name) : null);
      if(!def) return raw;
      const parts=arg.split("|"), written=varInlinePick(name,def,parts,facts());
      if(!written && name==="GENDER" && parts.length<3 && X.gender==="n") gap("gender");
      return M(written,varMark(name));
    }
    if(!vars || name==="SCENARIO_INSTRUMENTAL" || name==="PAX" || name==="NAME_VOCATIVE" || name==="NAME_GENITIVE" || name==="NAME_NOMINATIVE") return raw;
    const def=catalogVariable(name,vars);
    if(!def) return raw;
    const written=name==="GREET" ? greetWritten(def,m,L,facts(),X) : varWritten(def,m,L,facts(),X);
    if(!written){
      if(name==="GREET") return NO_GREET;
      noteBlank(name,true,X);
    }
    return M(written,varMark(name));
  });
}
function fill(s,m,mark,inL,X){
  if(!s) return s;
  X=X||deskContext();
  /* Every token below resolves in the language of the TEXT it is being put into: this card's,
     which is the toggle's unless the card pinned itself to one - or the other one, when the
     other-language copy asks for it and hands the language in. */
  const L=(X.langs.indexOf(inL)>-1)?inL:cardLang(m,X.langs,X.lang); /* plant:fc-langs */
  s=s.replace(FILL_STRIP,"");
  if(!VAR_DEPTH) s=s.replace(/[\u0005\u0006]/g,"");
  /* Every substitution passes a FUNCTION, not a bare string: String.replace treats $&
     and friends in a string replacement as patterns, so a typed name containing "$&"
     would re-insert the token instead of the text. A function's return is verbatim. */
  /* One helper rather than nine call sites. Every token that RESOLVES is fenced when
     mark is on, so the agent sees at a glance which words the app wrote. Branches that
     DELETE a token (no name, no role) insert nothing and mark nothing; empty values stay
     unfenced - a mark with nothing under it. */
  /* Second argument is the TOKEN'S OWN NAME, shown when the value is empty - the net is
     universal, so a token that resolves to nothing for a reason nobody predicted still
     says which token it was, instead of a gap between two commas. Empty with no mark
     (the clipboard) is still the empty string. */
  const MISS=mark?(name=>FILL_M_A+name+FILL_M_B):(()=>"");
  const M=mark
    ? ((v,name)=>{ const t=String(v==null?"":v);
                   return t?FILL_A+t.replace(FILL_STRIP,"")+FILL_B:MISS(name||"?"); })
    : (v=>String(v==null?"":v));
  let VF=null;
  const facts=()=>VF||(VF=varFacts(m,L,X));
  s=fillVariables(s,m,L,M,facts,X);
  /* The inline form writes the card's own words, so its z or ze agrees with the words it writes; after the catalog's variables,
     so a z a variable writes agrees as it does before the bare token. */
  if(s.includes("{SCENARIO_INSTRUMENTAL:")){
    const def=catalogVariable("SCENARIO_INSTRUMENTAL",X.vars||null) || varBuiltin("SCENARIO_INSTRUMENTAL");
    const pick=arg=>varInlinePick("SCENARIO_INSTRUMENTAL",def,arg.split("|"),facts());
    if(L==="pl") s=s.replace(SCENARIO_INLINE, (all,prep,sp,arg)=>{
      const written=pick(arg);
      return written ? scenarioPreposition(prep,written)+sp+"{SCENARIO_INSTRUMENTAL:"+arg+"}" : all; /* plant:fc-z-inline */
    });
    s=s.replace(/\{SCENARIO_INSTRUMENTAL:([^{}]*)\}/g, (_,arg)=>M(pick(arg),varMark("SCENARIO_INSTRUMENTAL")));
  }
  /* Marked before the names, so a name after a greeting that is not there falls out as after one that is. */
  const hello=greeting(L,X);
  if(!hello) s=s.replace(/\{GREET\}/g, NO_GREET);
  /* A name straight after it is read as after a comma, which leaves with the greeting. */
  s=s.replace(/\u0005[ \t]+(?=\{(?:PAX|NAME(?:_[A-Z]+)?)\})/g, NO_GREET+", ");
  /* {NAME} names the customer in full, for a card that mentions them rather than addressing them. */
  const nameless=!formatPaxName(X.pax);
  /* A name token that wrote nothing: on screen its place is named, on the clipboard it falls out or is a hole.
     A team's address may write nothing on purpose, so only a missing name is a hole. */
  const without=(token,label)=>{
    if(mark){ s=s.replace(new RegExp(",?[ \\t]*\\{"+token+"\\}","g"), " "+MISS(label)); return; }
    const r=dropName(s,token,X);
    s=r.s;
    if(r.hole && nameless) gap("name");
  };
  const named=()=>{ const full=formatPaxName(X.pax); return { couple:paxCouple(paxFirstName(full)), untitled:paxSaidOff }; };
  const put=(token,value,label)=>{ s=varPutName(s,token,value,named(),v=>M(v,label)); };
  if(!nameless) put("NAME",formatPaxName(X.pax),t("customer's name"));
  else if(mark) s=s.replace(/\{NAME\}/g, ()=>MISS(t("customer's name")));
  else without("NAME");
  s=s.replace(/\{GREET\}/g, ()=>M(hello,varMark("GREET")));
  /* {DAYPART:day|evening} - or three parts for morning|afternoon|evening. The engine
     supplies the DECISION and the catalog every word: phrasing belongs to the desk, and
     Polish needs case agreement with the preceding verb, so both fragments are written in
     full in the language they live in. Per-language part counts fall out free (en and pl
     are separate fields). Counts: 1 is literal, 2 day/evening, 3 the full split; extras
     are ignored - slightly wrong beats a raw token reaching a customer. */
  s=s.replace(/\{DAYPART:([^}]*)\}/g, (_,body)=>{
    const parts=String(body).split("|");
    const p=dayPart(X);
    let pick;
    if(parts.length>=3) pick=parts[p];
    else if(parts.length===2) pick=parts[p===2?1:0];
    else pick=parts[0];
    return M(pick==null?"":pick,varMark("DAYPART"));
  });
  /* Two separate decisions. WHICH name: a surname reads wrong on a card that addresses the
     passenger, right on one that identifies them on the booking. WHAT FORM: only the FIRST
     word declines - Polish does not put a surname in the vocative.
     THE CARD'S LANGUAGE DECIDES, NOT THE DESK'S: a pinned card renders in its own language,
     and reading the toggle here declined a name inside English text and left it undeclined
     in Polish - each wrong in whichever direction the desk happened to sit. */
  /* THE ADDRESS, {NAME_VOCATIVE} and the {PAX} an older edition carries alike: the catalog's rules under
     either name where it has them, and Etiuda's own otherwise, the first name in the vocative. A card's own
     flags are not read. A rule writing nothing is the no-name branch below. */
  let n=formatPaxName(X.pax); /* plant:fc-pax */
  const address=(primaryVar,fallbackVar)=>{
    if(!n || !m || !s.includes("{"+primaryVar+"}")) return n;
    const def=catalogVariable(primaryVar,X.vars||null) || catalogVariable(fallbackVar,X.vars||null);
    if(def) return varWritten(def,m,L,facts(),X); /* plant:fc-address */
    const first=paxFirstName(n);
    return L==="pl" ? plVocative(first,X.gender) : first; /* plant:fc-voc-gender */
  };
  const nPax=address("PAX","NAME_VOCATIVE"); /* plant:fc-legacy */
  if(nPax) put("PAX",nPax,t("customer's name"));
  else without("PAX",t("customer's name"));
  const nVoc=address("NAME_VOCATIVE","PAX");
  if(nVoc) put("NAME_VOCATIVE",nVoc,t("customer's name"));
  else without("NAME_VOCATIVE",t("customer's name"));
  let nGen=paxFirstName(X.pax);
  if(nGen && s.includes("{NAME_GENITIVE}")){
    const gdef=catalogVariable("NAME_GENITIVE",X.vars||null);
    if(gdef) nGen=varWritten(gdef,m,L,facts(),X);
    else if(L==="pl") nGen=plGenitive(nGen,X.gender); /* plant:fc-gen-gender */
  }
  if(nGen) put("NAME_GENITIVE",nGen,t("customer's name (genitive)"));
  else without("NAME_GENITIVE",t("customer's name (genitive)"));
  /* The first name alone and undeclined, beside {NAME}, which is the full name. */
  let nNom=paxFirstName(X.pax); /* plant:fc-nominative */
  if(nNom && s.includes("{NAME_NOMINATIVE}")){
    const ndef=catalogVariable("NAME_NOMINATIVE",X.vars||null);
    if(ndef) nNom=varWritten(ndef,m,L,facts(),X);
    else if(L==="pl") nNom=plFirstName(nNom,X.gender); /* plant:fc-letters */
  }
  if(nNom) put("NAME_NOMINATIVE",nNom,t("customer's name (nominative)"));
  else without("NAME_NOMINATIVE",t("customer's name (nominative)"));
  const a=agentParts(X.agent); /* plant:fc-agent */
  if(a.display){
    // display already ends in a full stop ("John S.") - don't make "John S.." at "{AGENT}."
    // The sentence's full stop is punctuation, not part of the name, so it stays OUTSIDE the fence.
    s=s.replace(/\{AGENT\}\./g, ()=>M(a.display.replace(/\.+$/,""),t("your name"))+".");
    s=s.replace(/\{AGENT\}/g, ()=>M(a.display,t("your name")));
  } else {
    if(s.includes("{AGENT}")) noteBlank("AGENT",false,X);
    s=s.replace(/\{AGENT\}/g, mark?MISS(t("your name")):"");
  }
  if(s.includes("{INIT}") && !a.init) noteBlank("INIT",false,X);
  s=s.replace(/\{INIT\}/g, ()=>M(a.init,varMark("INIT")));
  const w=String(X.role||"").trim(); /* plant:fc-role */
  /* Empty ROLE strips the token and any following space, so "{ROLE} chatted" reads
     "chatted"; before punctuation it takes the space in front instead, so "odpowie {ROLE}, bo"
     reads "odpowie, bo" and not "odpowie , bo". */
  if(w) s=s.replace(/\{ROLE\}/g, ()=>M(w,t("role")));
  else{
    if(s.includes("{ROLE}")) noteBlank("ROLE",false,X);
    s=s.replace(/([ \t]*)\{ROLE\}[ \t]*(?=[,.;:!?])/g, (_,sp)=>mark?(sp?" ":"")+MISS(t("role")):"");
    s=s.replace(/\{ROLE\}\s*/g, mark?MISS(t("role"))+" ":"");
  }
  s=s.replace(/\{ACTION\}/g, ()=>{
    const done=commentPartCmt(L,noActionText(L),X);
    return done ? M(done,varMark("ACTION")) : NO_ACTION;
  });
  /* NO generic fallback for the nominative: it reaches customer-facing English, where a vague
     stand-in reads finished and says something nobody chose. Empty behaves like the instrumental:
     a named hole on screen, nothing to the clipboard. {ACTION} keeps its fallback in English and
     Polish - "no action taken" is a true statement about the chat, not a placeholder. */
  s=s.replace(/\{SCENARIO_NOMINATIVE\}/g, ()=>{
    const topic=commentPartTopic(L,X);
    if(!topic) noteBlank("SCENARIO_NOMINATIVE",false,X);
    return M(topic,varMark("SCENARIO_NOMINATIVE"));
  });
  if(s.includes("{SCENARIO_INSTRUMENTAL}")){
    const def=catalogVariable("SCENARIO_INSTRUMENTAL",X.vars||null);
    const it=def ? varWritten(def,m,L,facts(),X) : intentFor(L,X);
    /* The preposition is NOT marked, on purpose: it is one letter of agreement, always immediately
       before the instrumental, and marking it separately would put a short rule and a gap in front
       of the real one. With no scenario the hole is empty for the clipboard and named on screen. */
    if(!it) noteBlank("SCENARIO_INSTRUMENTAL",!!def,X);
    if(it && L==="pl") s=s.replace(SCENARIO_PREPOSITION, (_,prep,sp)=>scenarioPreposition(prep,it)+sp); /* plant:fc-z */
    s=s.replace(/\{SCENARIO_INSTRUMENTAL\}/g, ()=>M(it,varMark("SCENARIO_INSTRUMENTAL")));
  }
  return VAR_DEPTH ? s : dropUnsaid(s,mark,X); /* a variable's words are cleared in the text that holds them */
}
/* WHAT A COPY WRITES, and the first empty place in it, "" where there is none. */
function fillForCopy(s,m,inL,X){
  X=X||deskContext();
  const was=GAPS, found=new Set();
  GAPS=found;
  try{
    const text=fill(s,m,0,inL,X);
    if(!text.trim() && String(s==null?"":s).trim()) found.add("empty");
    return {text, gap:GAP_ORDER.find(k=>found.has(k))||""};
  }
  finally{ GAPS=was; }
}
/* esc() first, THEN swap the fences for tags - never the other way round. split/join rather than
   a regex so the control characters need no escaping to read. Only fill(...,true) produces
   fences, and it always writes them in pairs, so the result cannot be unbalanced. */
function escFilled(s){
  return esc(s).split(FILL_A).join('<span class="fillx">').split(FILL_B).join("</span>")
                .split(FILL_M_A).join('<span class="fillmiss">').split(FILL_M_B).join("</span>");
}
// Expand template tokens for search so queries match what agents *see* after fill().
// {GREET} is time-dependent ("Good evening" etc.) and is not stored literally in cards.
function expandSearchPlaceholders(s){
  let t=String(s==null?"":s);
  if(/\{GREET\}/i.test(t)){
    // Every variant at once, so "evening" or "wieczór" reaches the card whatever the clock says
    t=t.replace(/\{GREET\}/gi,
      GREET_WORDS);
  }
  // Other tokens: strip so they don't block matches; also include live filled text below
  t=t.replace(/\{PAX\}/gi," ")
     .replace(/\{NAME_VOCATIVE\}/gi," ")
     .replace(/\{NAME_GENITIVE\}/gi," ")
     .replace(/\{NAME_NOMINATIVE\}/gi," ")
     .replace(/\{SCENARIO_INSTRUMENTAL\}/gi," ")
     .replace(/\{AGENT\}/gi," ")
     .replace(/\{ROLE\}/gi," ")
     .replace(/\{INIT\}/gi," ")
     .replace(/\{ACTION\}/gi," ")
     .replace(/\{SCENARIO_NOMINATIVE\}/gi," ");
  return t;
}
// intentOrder = SW_* indices in display order (drag-reorderable, persisted).
// Built in rebuildIntents() so custom / hidden intents stay in sync.
/* Favourites first, as a DISPLAY band over intentOrder - never baked into the stored
   order. Applied here so every consumer agrees: the dropdown, intentPickHtml and the
   card strip all read this. Stable within each band, so the
   dragged order survives. Manage applies the SAME rule but builds its own list - this
   helper drops rows with no label in the current language, and Manage is where you would
   go to FIX such an intent. */
/* includeHidden is opt-in, so every existing caller keeps excluding hidden intents - which is
   what the search surfaces (the dropdown, the card {SCENARIO_INSTRUMENTAL} strip, the picker) must do. Only
   the panel and Manage pass true, because those are where you see and undo a hide. */
function intentRows(includeHidden){
  /* t = what the surface SHOWS (the topic - see intentNavName); clause = the intent's own
     wording in the interface language, alt = it in the other one, more = its words in every
     further declared language. All are searched, so any of them finds the intent. */
  const kwByIntent = intentKeywords();
  /* "The other language" said once. Raw, like the statistics: the alt column shows what the
     catalog actually carries, and a fallback there would print the same words twice. */
  const other=CONTENT_LANGS.filter(l=>l!==uiLang())[0]||CONTENT_LANGS[0];
  const altArr=intentArr("clause",other)||intentArr("clause",CONTENT_LANGS[0])||[];
  const altTopic=intentArr("topic",other)||intentArr("topic",CONTENT_LANGS[0])||[];
  const rest=CONTENT_LANGS.filter(l=>l!==uiLang() && l!==other)
    .flatMap(l=>[intentArr("clause",l)||[], intentArr("topic",l)||[]]);
  const removed=new Set(pack.intentRemoved||[]);
  const catOf=primaryCatKeys();
  const rows=intentOrder
    .filter(i=>!removed.has(intentIdAt(i)))
    .filter(i=>includeHidden || !isIntentHiddenIdx(i))
    .map(i=>({
      t:intentNavName(i),
      clause:intentClauseUi(i)||"",
      alt:altArr[i]||"",
      also:String(altTopic[i]||"").trim(),
      more:rest.map(a=>a[i]||"").join(" ").trim(),
      cat:catOf.get(intentIdAt(i))||"",
      kw:kwByIntent[i]||null,
      idx:i,
      id:intentIdAt(i),
      picked:intentIdxs.indexOf(i)>-1,
      custom:intentIsCustom(i),
      edited:intentIsOverridden(i),
      hidden:isIntentHiddenIdx(i),
      fav:isIntentFavourite(intentIdAt(i))
    })).filter(r=>r.t);
  // hidden sinks below everything; favourites rise, as before
  return rows
    .map((r,i)=>({r, i}))
    .sort((a,b)=>((a.r.hidden?1:0)-(b.r.hidden?1:0))
              || ((a.r.fav?0:1)-(b.r.fav?0:1))
              || (a.i-b.i))
    .map(o=>o.r);
}

/* A CARD KEYWORD REACHES ITS INTENTS ONLY IF IT IS RARE. The median intent inherits 40 of
   them, so handing over all of them matched 62 of 73 rows on two letters. Rarity is counted in
   INTENTS REACHED, the thing the list narrows: a word reaching twenty cannot narrow it, one
   reaching a single intent is the point. The cap also bounds the surprise - a term matches only
   keywords equal to it, and those survive only under the cap, so NO KEYSTROKE ADDS MORE ROWS
   THAN THIS. Self-policing: spread an acronym over too many cards and it drops out. */
const INTENT_KW_REACH_MAX=2;
let eIntentKw=null;                    // idx -> Set of rare keywords; dropped by recountMacros
/* Dropped from recountMacros; see setCatalogCatLooks. */
function dropIntentKeywords(){ eIntentKw=null; }
function intentKeywords(){
  if(eIntentKw) return eIntentKw;
  const per=new Map(), reach=new Map(), at=new Map();
  for(let i=0;i<intentCount();i++) at.set(intentIdAt(i),i);
  (cards||[]).forEach(m=>{
    if(!m || m._hidden || !m.k) return;   // a hidden card lends no vocabulary, as in macro search
    const ws=splitWords(foldDiacritics(String(m.k).toLowerCase()));
    /* A link is a position or a stored id; the rows below are read by position. */
    normalizeCardIntents(m).map(id=>at.get(id)).filter(i=>i!=null).forEach(i=>{
      let set=per.get(i); if(!set){ set=new Set(); per.set(i,set); }
      ws.forEach(w=>set.add(w));
    });
  });
  per.forEach(set=>set.forEach(w=>reach.set(w,(reach.get(w)||0)+1)));
  const out={};
  per.forEach((set,i)=>{
    const keep=new Set();
    set.forEach(w=>{ if(reach.get(w)<=INTENT_KW_REACH_MAX) keep.add(w); });
    out[i]=keep;
  });
  eIntentKw=out;
  return out;
}

export {
  intentFieldAt, intentKeywords, dropIntentKeywords,
  topicAt,
  intentNavName,
  varMark,
  intentFor,
  intentPickedLine,
  commentTokensInUse,
  fill,
  fillForCopy,
  deskContext,
  escFilled,
  expandSearchPlaceholders,
  intentRows,
  FILL_A,
  FILL_B,
  FILL_M_A,
  FILL_M_B
};
