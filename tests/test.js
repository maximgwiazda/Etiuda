/* Etiuda test harness + catalog linter. Zero dependencies beyond node.

     node tests/test.js                          sections 1 to 3, which need no content
     ETIUDA_FIXTURES=<folder> node tests/test.js  all five

   Also require()-able, and this line used to say the build calls it. It does not, measured
   2026-09-18: tools/build.mjs reads no catalog at all, and lintCatalog() has two callers in this
   tree, section 4 below and tests/log-hygiene-selftest.js, plus Studio, which lints an imported
   catalog through this file. What a bad catalog stops is a RELEASE - tools/release.mjs runs this
   suite with fixtures - and not a build. The claim came from build-integrated.js, which is in no
   commit of this repository.

   Sections 4 and 5 read a real catalog and the queries meant to reach its cards. Neither may
   live in this repository, so both come from ETIUDA_FIXTURES and, where it is unset, the
   sections say NOT RUN and the RESULT line repeats it. A section that says nothing reads as a
   section that passed, and this file used to skip both in one quiet line each.

   The unit tests reach the engine's pure functions by slicing their source out and evaluating
   them in isolation. Extraction is a dumb bracket-depth scan - good enough for the well-behaved
   declarations it targets, and it fails LOUDLY (thrown error, non-zero exit) if a refactor
   moves, renames or reshapes one, which is exactly the reminder to update this file.

   WHAT IT SLICES FROM, AND WHY IT IS NOT THE ARTEFACT. engine/etiuda.html is built now, and
   esbuild reprints every module it bundles: a top-level `const` comes back as `var`, comments
   are gone, and no declaration's source spelling survives by contract. Slicing by exact source
   text out of generated code would stop matching the moment a region moved into src/modules/,
   and it would stop matching silently for the scans, which do not name what they expect.
   So everything here that reads the engine AS TEXT reads src/ through E.sourceDoc(); what is
   read as a DOCUMENT - does it parse, do the CSS rules agree - reads the artefact, because that
   is the file a browser opens. [2b/5] ties the two together by position so that neither claim
   is about a file the other has left behind. */
"use strict";
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const E = require("./engine.js");
const { shellText, shellFiles, fileOf } = require("./shell-code.cjs");
const ENGINE_PATH = E.ENGINE_PATH;
const HAVE_FIXTURES = !!E.fixturesDir();
/* Resolved lazily: asking for a fixture is what makes engine.js refuse, and sections 1 to 3
   must run without one. */
const CATALOG_PATH = () => E.fixtures("catalogV2").catalogV2;
const EVAL_PATH = () => E.fixtures("searchEval").searchEval;

function engineSource() { return E.engineSource(); }
/* The engine as written, and where an offset in it came from. sourceAt turns the index a scan
   stopped at into `src/<file>:<line>`, which is more than the artefact could ever say. */
function sourceText() { return E.sourceDoc().text; }
function sourceAt(i) { return E.sourceDoc().at(i); }
function sourceAtLine(n) { return E.sourceDoc().atLine(n); }

/* THE DARK PALETTE IS WRITTEN TWICE and CSS cannot join them: one copy answers
   prefers-color-scheme, the other an explicit choice, and a media query cannot share a
   selector list with a plain rule. A token edited in one and not the other silently breaks
   whichever dark path the reader is not on. This is the only thing that would notice. */
/* A REPEATED TRANSLATION KEY IS SILENT - an object literal keeps the last one, so a second
   entry with a different value simply wins and nothing reports it. Cheap to check, and the
   failure mode is a string that changes meaning for no visible reason. */
/* THE GREETING VOCABULARY LIVES ONCE. Held in two places, a phrase could be changed for the
   composer and not for the search that has to find the card composing it, and {GREET} cards
   would quietly stop matching. Reads the table, then insists no reader repeats a phrase of it. */
function checkGreetingsOnce(src) {
  const table = extractDecl(src, "const VAR_GREETINGS=");
  const phrases = (table.match(/"[^"]+"/g) || []).map(w => w.slice(1, -1)).filter(w => w.indexOf(" ") > 0);
  const readers = ["function expandSearchPlaceholders(", "function greeting("];
  const problems = [];
  readers.forEach(m => {
    const body = extractDecl(src, m);
    /* The bare phrase, not the quoted one: a second copy is likely to be several phrases
       inside ONE string, which is exactly the shape that made this worth guarding. */
    phrases.forEach(w => {
      if (body.indexOf(w) > -1) problems.push(m.trim() + " repeats " + JSON.stringify(w));
    });
  });
  return { phrases: phrases.length, problems: problems };
}

function checkDuplicateStrings(src) {
  const seen = new Map(), problems = [];
  src.split(/\r?\n/).forEach((line, i) => {
    const t = line.trim();
    /* A table's last pair ends `"` with no comma, and is read too (2026-10-04, as uiPairs): until
       then a key repeated on the table's last line was never compared. */
    const tail = t.endsWith('",') ? 2 : t.endsWith('"') ? 1 : 0;
    if (!tail || !t.startsWith('"')) return;
    const body = t.slice(1, -tail);
    const at = body.indexOf('":"');
    if (at < 1) return;
    const en = body.slice(0, at), pl = body.slice(at + 3);
    if (en.indexOf('"') >= 0) return;
    const prev = seen.get(en);
    if (prev) problems.push(en.slice(0, 46) + ' (' + sourceAtLine(prev.line) + ' and ' + sourceAtLine(i + 1) + ')'
      + (prev.pl === pl ? '' : ' - AND THE VALUES DIFFER'));
    else seen.set(en, { line: i + 1, pl: pl });
  });
  return { problems: problems, keys: seen.size };
}
function checkDarkPalettes(src) {
  const grab = sel => {
    const at = src.indexOf(sel);
    if (at < 0) throw new Error("palette selector not found: " + sel);
    const open = src.indexOf("{", at), close = src.indexOf("}", open);
    const out = {};
    (src.slice(open + 1, close).match(/--[A-Za-z0-9-]+\s*:[^;]+;/g) || []).forEach(d => {
      const i = d.indexOf(":");
      out[d.slice(0, i).trim()] = d.slice(i + 1).replace(/;+$/, "").trim();
    });
    return out;
  };
  const a = grab(":root:not([data-theme=light])"), b = grab(":root[data-theme=dark]");
  const ka = Object.keys(a), kb = Object.keys(b), problems = [];
  ka.filter(k => !(k in b)).forEach(k => problems.push(k + " is in the media copy only"));
  kb.filter(k => !(k in a)).forEach(k => problems.push(k + " is in the data-theme copy only"));
  ka.filter(k => k in b && a[k] !== b[k]).forEach(k => problems.push(k + ": " + a[k] + " vs " + b[k]));
  return { problems: problems, tokens: ka.length };
}

/* Slice one declaration out of the source, starting at `marker`. Tracks (), [], {} depth;
   a `function` declaration ends at the brace closing its body, anything else at the first
   `;` on zero depth. Deliberately no string/comment awareness: the targeted declarations
   are known to keep their brackets balanced inside strings and comments, and a violation
   surfaces as a syntax error in the very next step rather than passing silently. */
function extractDecl(src, marker) {
  /* In the shell's code (tests/shell-code.cjs) a declaration is cut from the one file holding it. */
  if (src.indexOf(marker) >= 0) src = fileOf(src, marker);
  const at = src.indexOf(marker);
  if (at < 0) throw new Error("extractDecl: marker not found in engine: " + marker);
  const isFn = /^function\b/.test(marker);
  let par = 0, brk = 0, brc = 0, sawBrace = false;
  for (let i = at; i < src.length; i++) {
    const ch = src[i];
    if (ch === "(") par++; else if (ch === ")") par--;
    else if (ch === "[") brk++; else if (ch === "]") brk--;
    else if (ch === "{") { brc++; sawBrace = true; }
    else if (ch === "}") {
      brc--;
      if (isFn && sawBrace && !par && !brk && !brc) return src.slice(at, i + 1);
    } else if (ch === ";" && !par && !brk && !brc && !isFn) return src.slice(at, i + 1);
  }
  throw new Error("extractDecl: unterminated declaration: " + marker);
}

/** The engine's pure functions, extracted and evaluated in a private scope. */
function pureFns() {
  const src = sourceText();
  const decls = [
    "const FOLD=",
    "function foldDiacritics(",
    "const WORD_PREFIX_MIN=",
    "const WORD_STEM_MIN=",
    "function sharedPrefixLen(",
    "function wordMatchesTerm(",
    "function splitWords(",
    "const PL_VOWELS",
    "function isVowelPL(",
    "const BLOCK_TAGS=",
    "const BLOCK_TAG_RE=",
    "function zForm(",
    "const PL_NAME_FORMS",
    "function plNameTable(",
    "const PL_NAMES=",
    "const PL_WOMEN_FORMS",
    "const PL_WOMEN=",
    "function plNameHit(",
    "const PL_PLAIN_OF=",
    "function plFold(",
    "const PL_LETTERED=",
    "function plLetteredTable(",
    "const PL_LETTERED_BY_PLAIN=",
    "const PL_PLAIN_NAMES=",
    "const PL_VOC_EXEMPT",
    "function softEkStem(",
    "function plKeepsTyped(",
    "function plFirstName(",
    "function plEachPart(",
    "function plDeclinable(",
    "function plVocativeRule(",
    "function plVocative(",
    "function genitiveIa(",
    "function plGenitiveRule(",
    "function plGenitive(",
    "const VAR_NAMES_M=",
    "const VAR_NAMES_F=",
    "const VAR_NAMES_N=",
    "function agentParts(",
    "const PAX_TITLE=",
    "const PAX_PARTICLE=",
    "const PAX_PAIR=",
    "function formatPaxName(",
    "function catalogFileStem(",
    "function catalogNameOfFile(",
    "function catalogCardId(",
    "function normWhoList(",
    "function esc(",
    "function splitPartsRaw(",
    /* catalogMacroCount counts the catalog's OWN primary body, so the slice needs the card
       table, the derived-column rule and the reader of a catalog's declared languages. */
    "const CONTENT_LANGS=",
    "const BUILT_IN_LANGS=",
    "function catalogLangs(",
    "const CARD_FIELD_KEY=",
    "function langColumn(",
    "function cardFieldKey(",
    "function catalogMacroCount(",
    "function reverseBlockIndex(",
    "function colPlan(",
    "function joinTopics(",
    "function mtBrowser(",
  ].map(m => extractDecl(src, m)).join("\n");
  /* FOLD_RE is rebuilt here with the same line the engine uses - its engine declaration is a
     statement, not a clean declaration, and one line of glue beats teaching the extractor
     about statement forms. */
  const glue = `
    const FOLD_RE=new RegExp("["+Object.keys(FOLD).join("")+"]","g");
    let navigator={userAgent:""};
    const browserFrom=ua=>{ navigator={userAgent:ua}; return mtBrowser(); };
    return {browserFrom,
            foldDiacritics,wordMatchesTerm,splitWords,sharedPrefixLen,zForm,plVocative,plGenitive,
            PL_NAME_FORMS,PL_WOMEN_FORMS,PL_NAMES,PL_LETTERED,PL_PLAIN_NAMES,plFold,plVocativeRule,plGenitiveRule,
            VAR_NAMES:[VAR_NAMES_M,VAR_NAMES_F,VAR_NAMES_N].join(" "),
            agentParts,formatPaxName,catalogFileStem,catalogNameOfFile,catalogCardId,normWhoList,esc,
            splitPartsRaw,catalogMacroCount,reverseBlockIndex,colPlan,joinTopics};
  `;
  return new Function(decls + "\n" + glue)();
}

/* ---- [3e/5] the shapes the card list can take ---------------------------------------------
   Every column bug so far has been the placement code meeting a list shape nobody enumerated:
   an intent selection emits NO separators, a search emits exactly one, a category emits one
   plus a trailing button. Each was invisible in the view being looked at when the code was
   written, and each is decidable from the shape alone - so they belong here rather than in a
   browser.

   A case is a list of child kinds, a column count, and what should happen to them. */
function checkColPlan() {
  const plan = pureFns().colPlan;
  const P = (kinds, n) => plan(kinds, n);
  const bad = [];
  const S = "sep", C = "card", O = "other";

  const cases = [
    { why: "ALL: many categories, dealt as whole groups",
      kinds: [S,C,C, S,C,C, S,C], n: 2,
      mode: "groups", runs: 3, seps: 3 },

    { why: "INTENT SELECTED: no separators at all, cards dealt individually",
      kinds: [C,C,C,C,C], n: 2,
      mode: "cards", cards: 5, lead: 0 },

    { why: "SEARCH: one tier separator, cards dealt, separator left spanning",
      kinds: [S,C,C,C], n: 2,
      mode: "cards", cards: 3, lead: 1 },

    { why: "ONE CATEGORY: separator above, add-card button trailing",
      kinds: [S,C,C,C,O], n: 3,
      mode: "cards", cards: 3, lead: 1, trail: 1 },

    { why: "SPELLING NOTE leads and does not become a group",
      kinds: [O,S,C,C, S,C,C], n: 2,
      mode: "groups", runs: 2, seps: 2, lead: 1 },

    { why: "A TRAILING BUTTON IS NOT A SEPARATOR - counting it as one split a single "
         + "category into two groups and defeated the one-group fallback",
      kinds: [S,C,C,O], n: 2,
      mode: "cards", seps: 1 },

    { why: "INTENT BAND spans the columns instead of joining the deal, and the categories "
         + "below still deal as groups",
      kinds: ["bandsep",C,C,C, S,C,C, S,C,C], n: 3,
      mode: "groups", runs: 2, seps: 2, band: 3 },

    { why: "A BAND ON ITS OWN, with no categories under it",
      kinds: ["bandsep",C,C,C,C], n: 2,
      mode: "none", band: 4 },   // everything is in the band, so there is nothing left to deal

    { why: "ONE CARD: nothing to deal, so no columns",
      kinds: [S,C], n: 2, mode: "none" },

    { why: "NO CARDS: an empty category places nothing",
      kinds: [S,O], n: 2, mode: "none" },

    { why: "EMPTY LIST", kinds: [], n: 2, mode: "none" },

    { why: "ONE COLUMN never restructures anything",
      kinds: [S,C,C, S,C,C], n: 1, mode: "none" },
  ];

  cases.forEach(c => {
    const r = P(c.kinds, c.n);
    const tag = c.why.slice(0, 58);
    if (r.mode !== c.mode) bad.push(tag + " -> mode " + r.mode + ", wanted " + c.mode);
    if (c.runs != null && r.runs.length !== c.runs)
      bad.push(tag + " -> " + r.runs.length + " runs, wanted " + c.runs);
    if (c.seps != null && r.seps !== c.seps)
      bad.push(tag + " -> " + r.seps + " separators, wanted " + c.seps);
    if (c.cards != null && (r.cards || []).length !== c.cards)
      bad.push(tag + " -> " + (r.cards || []).length + " cards dealt, wanted " + c.cards);
    if (c.lead != null && r.lead.length !== c.lead)
      bad.push(tag + " -> " + r.lead.length + " leading, wanted " + c.lead);
    if (c.band != null) {
      const got = r.band ? r.band.items.filter(i => c.kinds[i] === "card").length : 0;
      if (got !== c.band) bad.push(tag + " -> band holds " + got + " cards, wanted " + c.band);
    }
    if (c.trail != null && r.trail.length !== c.trail)
      bad.push(tag + " -> " + r.trail.length + " trailing, wanted " + c.trail);
  });

  /* EVERY CARD MUST BE PLACED EXACTLY ONCE. The counting above would pass a plan that quietly
     dropped a card or dealt it twice, which is the failure that would be hardest to notice on
     screen: a list that looks right until the card you wanted is the one missing. */
  [[S,C,C,S,C,C,C,S,C], [C,C,C,C], [S,C,C,O], [O,S,C,S,C,C]].forEach(kinds => {
    [2,3,4].forEach(n => {
      const r = P(kinds, n);
      if (r.mode === "none") return;
      const seen = [];
      if (r.mode === "groups") r.runs.forEach(run => run.items.forEach(i => seen.push(i)));
      else { r.cards.forEach(i => seen.push(i)); r.lead.forEach(i => seen.push(i)); }
      r.trail.forEach(i => seen.push(i));
      if (r.mode === "groups") r.lead.forEach(i => seen.push(i));
      const want = kinds.map((_, i) => i);
      const sorted = seen.slice().sort((a, b) => a - b);
      if (sorted.length !== want.length || sorted.some((v, i) => v !== want[i]))
        bad.push("shape [" + kinds.join(",") + "] at n=" + n +
                 " placed indices " + sorted.join(",") + ", wanted " + want.join(","));
    });
  });

  /* THE DEAL IS ROUND ROBIN: group 1 left, group 2 right, group 3 left. Asserted rather than
     assumed, because the whole scheme rests on a category keeping the same column. */

  /* THE CLASSIFICATION ITSELF, which colPlan never sees - it is handed kinds already decided.
     That is exactly where the phantom-group bug lived while this was still a preview: "anything
     that is not a card" counted the "+ Add a card" button as a separator, which split a single
     category into two groups and defeated the one-group fallback. So assert the engine names
     its separators explicitly and classifies by that name rather than by negation. */
  const src = sourceText();
  const sepDecl = /const COL_SEP\s*=\s*"([^"]+)"/.exec(src);
  if (!sepDecl) bad.push("COL_SEP is not a plain string constant any more");
  else {
    ["list-sep", "e-catsep", "e-favsep"].forEach(cls => {
      if (sepDecl[1].indexOf(cls) < 0) bad.push("COL_SEP no longer names ." + cls);
    });
  }
  if (!/matches\(COL_SEP\)\s*\?\s*"sep"/.test(src))
    bad.push("the list is no longer classified by matches(COL_SEP) - check it did not revert "
           + "to treating every non-card as a separator");
  const rr = P([S,C, S,C, S,C, S,C, S,C], 2);
  const cols = rr.runs.map((_, i) => i % 2).join("");
  if (cols !== "01010") bad.push("round robin gave " + cols + ", wanted 01010");

  return bad;
}

/* ---- unit tests --------------------------------------------------------------------------- */
let PASS = 0, FAIL = 0;
/* Produced by tools/catalog-v2/format.mjs, the converter's own contentHash, over the object
   named at the case that uses it. A constant is the only way two implementations in two
   module systems can be tied together from here. */
const V2_HASH_FIXED = "djb2:8aa7d521";
function eq(label, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  if (g === w) { PASS++; return; }
  FAIL++;
  console.error("  FAIL " + label + "\n       got  " + g + "\n       want " + w);
}

function runUnitTests() {
  const F = pureFns();

  // z / ze - Polish preposition euphony
  [["zmianą rezerwacji", "ze"], ["sprawą", "ze"], ["szkołą", "ze"], ["mną", "ze"],
   ["wszystkim", "ze"], ["zwrotem", "ze"],
   ["połączeniem", "z"], ["dodaniem", "z"], ["sytuacją", "z"], ["bagażem", "z"],
   ["rzeczą", "z"], ["", "z"],
   /* cz and rz are NOT ze-takers, though the sibilant rule reads as if they were. Caught when
      a Polish intent clause starting "członkostwem" produced "ze członkostwem" in an opener. */
   ["członkostwem w klubie", "z"], ["człowiekiem", "z"], ["czwartkiem", "z"],
   ["czasem", "z"], ["rznieciem", "z"],
   /* the sz branch must survive that fix */
   ["szkoleniem", "ze"], ["szacunkiem", "z"],
   /* ze before the pronoun alone, not before every mn: "z mniejszym", "z mnóstwem"; ze before
      wz, as "ze wzorem"; and a quote or a bracket opening the clause is not what it meets */
   ["mnie", "ze"], ["mniejszym kosztem", "z"], ["mnóstwem", "z"],
   ["wzorem", "ze"], ["względu na to", "ze"], ["wyborem", "z"],
   ['"zmianą"', "ze"], ["(sprawą)", "ze"], ['"połączeniem"', "z"],
   /* ze before the reflexive "sobą", not before "sobotą"; a value opening on markup meets its first visible word */
   ["sobą", "ze"], ["sobą samym", "ze"], ["sobotą", "z"],
   /* ws before a consonant takes ze, whichever consonant: ze wschodem, ze wsparciem; ws before a vowel does not */
   ["wschodem", "ze"], ["wsparciem", "ze"], ["wstępem", "ze"], ["wsadem", "z"],
   ["<b>szkołą</b>", "ze"], ['<span class="x">mailem</span>', "z"], ["<i> zmianą</i>", "ze"]
  ].forEach(([w, want]) => eq("zForm(" + w + ")", F.zForm(w), want));

  const bareBefore = t => plPrepositionsBeforeScenario(t).join(",");
  eq("z is allowed before the instrumental", bareBefore("z {SCENARIO_INSTRUMENTAL}"), "");
  eq("ze is allowed before the instrumental", bareBefore("ze {SCENARIO_INSTRUMENTAL}"), "");
  eq("o governs another case", bareBefore("o {SCENARIO_INSTRUMENTAL}"), "o");
  eq("punctuation is not a word", bareBefore(": {SCENARIO_INSTRUMENTAL}"), "");
  eq("check each instrumental", bareBefore("z {SCENARIO_INSTRUMENTAL} i o {SCENARIO_INSTRUMENTAL}"), "o");
  eq("the nominative is unaffected", bareBefore("o {SCENARIO_NOMINATIVE}"), "");
  eq("a token is not a bare word", bareBefore("W zwiazku {NAME} {SCENARIO_INSTRUMENTAL} prosze o cierpliwosc."), "");
  eq("both bodies of one card", bareBefore("o {SCENARIO_INSTRUMENTAL} i na {SCENARIO_INSTRUMENTAL}"), "o,na");
  eq("nothing in front of it", bareBefore("{SCENARIO_INSTRUMENTAL} - juz sie tym zajmuje."), "");
  eq("an English body is unaffected", bareBefore("I can help with {SCENARIO_INSTRUMENTAL}."), "");

  /* joinTopics - the conjunction {SCENARIO_NOMINATIVE} uses. It went in reading as a log ("A, B") because the
     token only ever fed internal comments; the moment it reached a customer-facing card, two
     selected intents produced an unfinished sentence. It was then English-only for as long as
     the topics were, and put "and" into a Polish sentence once topicPl existed. The card's
     language decides it now, so the fallback case is the one to keep: English topic strings in
     a Polish body still take "oraz", because the sentence around them is Polish. */
  eq("joinTopics none",     F.joinTopics([], "en"), "");
  eq("joinTopics one",      F.joinTopics(["the tax refund"], "en"), "the tax refund");
  eq("joinTopics two",      F.joinTopics(["the tax refund","the double charge"], "en"),
     "the tax refund and the double charge");
  eq("joinTopics three",    F.joinTopics(["a","b","c"], "en"), "a, b and c");
  eq("joinTopics pl one",   F.joinTopics(["zwrot"], "pl"), "zwrot");
  eq("joinTopics pl two",   F.joinTopics(["zwrot","zmiana lotu"], "pl"), "zwrot oraz zmiana lotu");
  eq("joinTopics pl three", F.joinTopics(["a","b","c"], "pl"), "a, b oraz c");
  /* No z/ze on the tail, which is where joinIntents differs: a preposition in front of a topic
     list belongs to the card body and governs the whole list. */
  eq("joinTopics pl no zForm", F.joinTopics(["zwrot","zmiana lotu"], "pl").indexOf(" z ") < 0, true);
  /* Every other language joins as Intl knows it; a code Intl does not know joins by commas. */
  eq("joinTopics other lang", F.joinTopics(["a","b","c"], "de"), "a, b und c");
  eq("joinTopics unknown lang", F.joinTopics(["a","b"], "qq"), "a, b");

  /* THE ORDER IS THE WHOLE TABLE: Edge, Opera and Samsung all put Chrome in their string,
     and iPhone puts Mac OS X in it. A reading that names the wrong browser is worse than no
     reading, and no browser on this machine can prove the ones it is not. */
  [
   ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36",
    "Chrome 141 (Windows)"],
   ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36 Edg/141.0.2623.63",
    "Edge 141 (Windows)"],
   ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36 OPR/119.0.0.0",
    "Opera 119 (Windows)"],
   ["Mozilla/5.0 (Linux; Android 14; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/23.0 Chrome/115.0.0.0 Mobile Safari/537.36",
    "Samsung Internet 23 (Android)"],
   ["Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:143.0) Gecko/20100101 Firefox/143.0",
    "Firefox 143 (Windows)"],
   ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.3 Safari/605.1.15",
    "Safari 18 (macOS)"],
   ["Mozilla/5.0 (iPhone; CPU iPhone OS 18_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/141.0.0.0 Mobile/15E148 Safari/604.1",
    "Chrome 141 (iOS)"],
   ["",
    "unknown"]
  ].forEach(([ua, want]) => eq("mtBrowser " + (want || "empty"), F.browserFrom(ua), want));

  // Vocative - table hits, diminutives, the -a default, and leave-alone cases
  eq("plVocative Anna", F.plVocative("Anna"), "Anno");
  eq("plVocative Kasia", F.plVocative("Kasia"), "Kasiu");
  eq("plVocative Piotr", F.plVocative("Piotr"), "Piotrze");
  eq("plVocative Marek", F.plVocative("Marek"), "Marku");
  eq("plVocative Marzena", F.plVocative("Marzena"), "Marzeno");
  /* THE MASCULINE RULE, one leg per branch of it, and the last three are what the rule costs
     and what still overrules it. A name the table used to carry is here on purpose: the table
     no longer holds the regular male names, so Jan and Piotr above are the rule answering. */
  eq("plVocative Tytus (hard stem, -ie)", F.plVocative("Tytus"), "Tytusie");
  eq("plVocative Jan (was table, now rule)", F.plVocative("Jan"), "Janie");
  eq("plVocative Albert (t -> cie)", F.plVocative("Albert"), "Albercie");
  eq("plVocative Orest (st -> scie)", F.plVocative("Orest"), "Oreście");
  eq("plVocative Dawid (d -> dzie)", F.plVocative("Dawid"), "Dawidzie");
  eq("plVocative Michał (l with a stroke -> le)", F.plVocative("Michał"), "Michale");
  eq("plVocative Maciej (soft stem, -u)", F.plVocative("Maciej"), "Macieju");
  eq("plVocative Eryk (velar, -u)", F.plVocative("Eryk"), "Eryku");
  eq("plVocative Jerzy (a vowel is left alone)", F.plVocative("Jerzy"), "Jerzy");
  eq("plVocative Kacper (fleeting e, still the table's)", F.plVocative("Kacper"), "Kacprze");
  /* Origin does not decide: an ending the rules print is declined, and one they do not
     is left as typed. The table still outranks the rules. */
  eq("plVocative John (hard n, -ie)", F.plVocative("John"), "Johnie");
  eq("plVocative Brian (hard n, -ie)", F.plVocative("Brian"), "Brianie");
  eq("plVocative Dennis (hard s, -ie)", F.plVocative("Dennis"), "Dennisie");
  eq("plVocative Alejandro (a vowel the rule does not decline)", F.plVocative("Alejandro"), "Alejandro");
  eq("plVocative Joe (ending fits no pattern)", F.plVocative("Joe"), "Joe");
  eq("plVocative Max (a consonant the rules do not print)", F.plVocative("Max"), "Max");
  eq("plVocative Emma (-a, origin aside)", F.plVocative("Emma"), "Emmo");
  eq("plVocative Brzeczyszczykiewicz (soft cz, -u)", F.plVocative("Brzeczyszczykiewicz"), "Brzeczyszczykiewiczu");
  eq("plVocative Kasia (a diminutive the table carries)", F.plVocative("Kasia"), "Kasiu");
  /* Every title and placeholder the name box should not decline, as typed, then three other
     casings of words the rule would decline, then a real name that still declines. */
  const EXEMPT = ["Mr", "Mrs", "Ms", "Miss", "Mx", "Dr", "Sir", "Madam", "Madame",
    "Guest", "Customer", "Client", "Visitor", "Anonymous", "User",
    "Gość", "Klient", "Klientka", "Anonim", "Użytkownik"];
  eq("a title or a placeholder in the name box is left as typed, and a name is still declined",
     EXEMPT.concat(["mrs", "GUEST", "GOŚĆ", "Anna", "Mrozek", "Sirena"]).map(w => F.plVocative(w)),
     EXEMPT.concat(["mrs", "GUEST", "GOŚĆ", "Anno", "Mrozku", "Sireno"]));

  /* THE ONE TABLE OF NAMES, name:vocative:genitive. Every entry whole, the check shown refusing one that is not;
     no name twice; and exceptions only, so a name both rules already decline right is refused too. */
  const nameEntries = forms => forms.split(/\s+/).filter(Boolean).map(e => e.split(":"));
  const tableFaults = forms => nameEntries(forms).filter(f => f.length !== 3 || f.some(x => !x)).map(f => f.join(":"));
  eq("every name in the table carries its vocative and its genitive", tableFaults(F.PL_NAME_FORMS), []);
  eq("the table's check refuses a name written with one form", tableFaults("Ania:Aniu:Ani Abcd:Abcdzie"), ["Abcd:Abcdzie"]);
  eq("no name is in the table twice",
     nameEntries(F.PL_NAME_FORMS).map(f => f[0].toLowerCase()).filter((k, i, a) => a.indexOf(k) !== i), []);
  eq("every name in the table is one the rules get wrong in at least one case",
     nameEntries(F.PL_NAME_FORMS).filter(f => F.plVocativeRule(f[0]) === f[1] && F.plGenitiveRule(f[0]) === f[2]).map(f => f[0]), []);
  /* The women's entries read unless the desk says a man: whole, none twice and none in the main table, exceptions only. */
  eq("every women's entry carries its vocative and its genitive", tableFaults(F.PL_WOMEN_FORMS), []);
  eq("no women's name is twice, in its own table or in the main one",
     nameEntries(F.PL_NAME_FORMS + " " + F.PL_WOMEN_FORMS).map(f => f[0].toLowerCase()).filter((k, i, a) => a.indexOf(k) !== i), []);
  eq("every women's entry is a name the rules get wrong in at least one case",
     nameEntries(F.PL_WOMEN_FORMS).filter(f => F.plVocativeRule(f[0]) === f[1] && F.plGenitiveRule(f[0]) === f[2]).map(f => f[0]), []);
  /* POLISH LETTERS. Every table name carrying one is recognised typed plain, and every plain spelling of a lettered
     name that is a name the engine knows otherwise is in the clash list, where the typing stands. */
  const lettered = F.PL_LETTERED.split(/\s+/).filter(Boolean).map(n => n.toLowerCase());
  eq("every table name with a Polish letter is in the lettered list",
     Object.keys(F.PL_NAMES).filter(k => F.plFold(k) !== k && lettered.indexOf(k) < 0), []);
  const plainsOf = n => {
    const at = [...n].map((c, i) => (F.plFold(c) !== c ? i : -1)).filter(i => i >= 0), out = [];
    for (let mask = 1; mask < (1 << at.length); mask++)
      out.push([...n].map((c, i) => (at.indexOf(i) >= 0 && (mask >> at.indexOf(i)) & 1 ? F.plFold(c) : c)).join(""));
    return out;
  };
  const knownNames = new Set(lettered.concat(Object.keys(F.PL_NAMES), F.VAR_NAMES.split(/\s+/).filter(Boolean)));
  const allPlains = [].concat(...lettered.map(plainsOf));
  eq("a plain spelling that is another name the engine knows is in the clash list, and the clash list holds nothing else",
     [allPlains.filter(p => knownNames.has(p) && !F.PL_PLAIN_NAMES.has(p)), [...F.PL_PLAIN_NAMES].filter(p => allPlains.indexOf(p) < 0)], [[], []]);
  eq("no two lettered names share a plain spelling", allPlains.filter((p, i, a) => a.indexOf(p) !== i), []);

  // Genitive - regular rules, and leave-alone cases
  [
    ["Anna", "Anny"], ["Piotr", "Piotra"], ["Maria", "Marii"], ["Kuba", "Kuby"], ["Paweł", "Pawła"],
    ["Ania", "Ani"], ["Ola", "Oli"], ["Aleksander", "Aleksandra"], ["Kacper", "Kacpra"],
    ["Sylwester", "Sylwestra"], ["Mieszko", "Mieszka"], ["Wawrzyniec", "Wawrzyńca"],
    ["Jerzy", "Jerzego"], ["Antoni", "Antoniego"], ["Ignacy", "Ignacego"], ["Cezary", "Cezarego"],
    ["Ksawery", "Ksawerego"], ["Bruno", "Brunona"], ["Iwo", "Iwona"], ["Maurycy", "Maurycego"],
    ["Wincenty", "Wincentego"], ["Marceli", "Marcelego"], ["Walenty", "Walentego"],
    ["Gaweł", "Gawła"], ["Hugo", "Hugona"], ["Melania", "Melanii"], ["Ksenia", "Kseni"],
    ["Henio", "Henia"], ["Ingrid", "Ingrid"], ["Karen", "Karen"], ["Miriam", "Miriam"],
    ["Kasia", "Kasi"], ["Zuzia", "Zuzi"], ["Madzia", "Madzi"], ["Julia", "Julii"],
    ["Patrycja", "Patrycji"], ["Maja", "Mai"], ["Monika", "Moniki"], ["Olga", "Olgi"],
    ["Kamila", "Kamili"], ["Marzena", "Marzeny"], ["Emma", "Emmy"],
    ["Marek", "Marka"], ["Grzesiek", "Grześka"], ["Maciek", "Maćka"],
    ["Tytus", "Tytusa"], ["Jan", "Jana"], ["Albert", "Alberta"], ["Orest", "Oresta"],
    ["Dawid", "Dawida"], ["Michał", "Michała"], ["Maciej", "Macieja"], ["Eryk", "Eryka"],
    ["John", "Johna"], ["Brian", "Briana"], ["Dennis", "Dennisa"],
    ["Brzeczyszczykiewicz", "Brzeczyszczykiewicza"], ["Jaś", "Jasia"],
    ["Alejandro", "Alejandro"], ["Joe", "Joe"], ["Noemi", "Noemi"], ["Emily", "Emily"],
    ["Walery", "Walerego"], ["Bazyli", "Bazylego"], ["Hilary", "Hilarego"], ["Makary", "Makarego"], ["Zachary", "Zachary"],
    ["Rosemary", "Rosemary"], ["Ellery", "Ellery"], ["Gracy", "Gracy"], ["Leoni", "Leoni"],
    ["Kostia", "Kosti"], ["Kostya", "Kosti"], ["Sonia", "Soni"], ["Olivia", "Olivii"], ["Tia", "Tii"], ["Mia", "Mii"], ["Pia", "Pii"],
    ["Maya", "Mayi"], ["Freya", "Freyi"], ["Soraya", "Sorayi"], ["Mitia", "Miti"], ["Katia", "Kati"], ["Katya", "Kati"], ["Mitya", "Miti"], ["Petya", "Peti"], ["Petia", "Peti"], ["Anastasia", "Anastasii"], ["Kasia", "Kasi"], ["Madzia", "Madzi"], ["Kinia", "Kini"],
    ["Stefania", "Stefanii"], ["Ewcia", "Ewci"], ["Lucia", "Lucii"], ["Alicia", "Alicii"], ["Patricia", "Patricii"],
    ["Natia", "Natii"], ["Letitia", "Letitii"], ["Nadia", "Nadii"], ["Lidia", "Lidii"], ["Sonya", "Soni"], ["Inés", "Inés"], ["Nel", "Nel"],
    ["Marco", "Marca"], ["Paco", "Paca"], ["Franco", "Franca"], ["Rocco", "Rocca"], ["Coco", "Coco"],
    ["Stacy", "Stacy"], ["Tracy", "Tracy"], ["Avery", "Avery"],
    ["Max", "Maxa"], ["Felix", "Felixa"], ["Alex", "Alexa"], ["Lew", "Lwa"], ["Andrea", "Andrei"],
    ["Bolko", "Bolka"], ["Zbyszko", "Zbyszka"], ["Marko", "Marka"], ["Luca", "Luca"],
    ["Yoko", "Yoko"], ["Keiko", "Keiko"], ["Mariko", "Mariko"], ["Kuba", "Kuby"], ["Hanka", "Hanki"],
    ["Mary", "Mary"], ["Wendy", "Wendy"], ["Sandy", "Sandy"], ["Cindy", "Cindy"], ["Kerry", "Kerry"], ["Lucy", "Lucy"], ["Nancy", "Nancy"],
    ["Henry", "Henry"], ["Toni", "Toni"], ["Bonifacy", "Bonifacego"], ["Ignacy", "Ignacego"]
  ].forEach(([n, want]) => eq("plGenitive " + n, F.plGenitive(n), want));
  eq("a title or a placeholder in the name box is left as typed by plGenitive too",
     EXEMPT.concat(["mrs", "GUEST", "GOŚĆ", "Anna", "Mrozek", "Sirena"]).map(w => F.plGenitive(w)),
     EXEMPT.concat(["mrs", "GUEST", "GOŚĆ", "Anny", "Mrozka", "Sireny"]));

  // Diacritic folding
  eq("fold bagaż", F.foldDiacritics("bagaż"), "bagaz");
  eq("fold Zażółć gęślą jaźń", F.foldDiacritics("Zażółć gęślą jaźń"), "Zazolc gesla jazn");
  eq("fold ascii passthrough", F.foldDiacritics("plain text"), "plain text");

  // Loose word matching (search)
  eq("match booking/book", F.wordMatchesTerm("booking", "book"), true);
  eq("match book/booking", F.wordMatchesTerm("book", "booking"), true);
  eq("match category/cat", F.wordMatchesTerm("category", "cat"), true);
  eq("match changing/change", F.wordMatchesTerm("changing", "change"), true);
  eq("no match refund/refuse", F.wordMatchesTerm("refund", "refuse"), false);
  eq("no match s/split", F.wordMatchesTerm("s", "split"), false);

  eq("splitWords PL", F.splitWords("Zmiana lotu, bagaż!"), ["zmiana", "lotu", "bagaz"]);

  // Agent identity
  eq("agentParts full name", F.agentParts("Max Gwiazda"), { display: "Max Gwiazda", init: "mg" });
  eq("agentParts short form", F.agentParts("  Max   G. "), { display: "Max G.", init: "mg" });
  eq("agentParts single word", F.agentParts("Max"), { display: "Max", init: "m" });
  eq("agentParts empty", F.agentParts(""), { display: "", init: "" });

  // PAX name casing
  eq("formatPaxName caps+hyphen", F.formatPaxName("MARY-JANE   DOE"), "Mary-Jane Doe");
  eq("formatPaxName mixed case kept", ["Ronald McDonald", "Sinéad O'Brien", "Ludwig van der Berg"].map(F.formatPaxName),
    ["Ronald McDonald", "Sinéad O'Brien", "Ludwig van der Berg"]);
  eq("formatPaxName shouted apostrophe", F.formatPaxName("SINÉAD O'BRIEN"), "Sinéad O'Brien");
  eq("formatPaxName booking form", ["SMITH/JOHN MR", "Smith/John Mrs", "O'BRIEN/SINÉAD"].map(F.formatPaxName),
    ["John Smith", "John Smith", "Sinéad O'Brien"]);
  eq("formatPaxName lower", F.formatPaxName("anna"), "Anna");

  /* EXPORT'S FILENAME IS THE LOADED FILE'S: the suggestion keeps its stem whole, capitals and
     diacritics included, and replaces only what Windows refuses in a filename. */
  eq("stem plain", F.catalogFileStem("Sample Chat"), "Sample Chat");
  eq("stem Polish", F.catalogFileStem("Zażółć"), "Zażółć");
  eq("stem refused characters", F.catalogFileStem('A/B: "C"?'), "A-B- -C--");
  eq("stem trailing dots", F.catalogFileStem("Catalog v2..."), "Catalog v2");
  eq("stem empty", F.catalogFileStem("  "), "Etiuda catalog");
  eq("name of file", F.catalogNameOfFile("Mirabelka spring.ec"), "Mirabelka spring");
  eq("name of file, other case", F.catalogNameOfFile("Zażółć.EC"), "Zażółć");
  eq("name of file keeps a dotted name", F.catalogNameOfFile("Build 3.08.2026.ec"), "Build 3.08.2026");

  /* A CARD ID IS AUTHORITATIVE WHEN IT EXISTS. The importer suffixes the second of two cards
     sharing a category and title; re-deriving hands both the first one's id, and activateCatalog
     then drops the second card's star, hide and position on every catalog load. */
  eq("cardId derives when absent", F.catalogCardId({c:"open",t:"Cold open"}), "b:open:Cold open");
  eq("cardId KEEPS an assigned id", F.catalogCardId({id:"b:open:Cold open~2",c:"open",t:"Cold open"}),
     "b:open:Cold open~2");
  eq("cardId falls back safely", F.catalogCardId({}), "b:open:Untitled");

  // WHO list normalisation
  eq("normWhoList dedupe", F.normWhoList("booker, Booker , ,pax1"), ["booker", "pax1"]);
  eq("normWhoList array", F.normWhoList(["a", "A", "b"]), ["a", "b"]);

  // HTML escaping
  eq("esc", F.esc('<a "b" & \'c\'>'), "&lt;a &quot;b&quot; &amp; &#39;c&#39;&gt;");

  // Block splitting / counting
  eq("splitPartsRaw", F.splitPartsRaw("a\n\nb\n   \nc"), ["a", "b", "c"]);
  eq("catalogMacroCount", F.catalogMacroCount({ cards: [{ en: "x" }, { en: "a\n\nb", alt: 1 }, { pl: "only" }] }), 3);

  // Reorder index reversal
  eq("reverseBlockIndex to-slot", F.reverseBlockIndex(2, 0, 2), 0);
  eq("reverseBlockIndex shifted", F.reverseBlockIndex(0, 0, 2), 1);
  eq("reverseBlockIndex shifted2", F.reverseBlockIndex(1, 0, 2), 2);
  eq("reverseBlockIndex untouched", F.reverseBlockIndex(3, 0, 2), 3);

  shellBridgeTests();
  policyTests();
  windowPlaceTests();
  shippedFileTests();
  railPlacementTests();
  recoveryTests();
  headPrefsTests();
  arrivalTests();
  markClockTests();
  fifthTests();
  launchMarkTests();
  launchFollowsTests();
  menuWarmTests();
  ecTypeNameTests();
  installerUpdateTests();
  installerTurningTests();
  pageWatchTests();
  recoveryWindowTests();
  shippedFlagTests();
  dismissTierTests();
  dialogFocusTests();
  activeStateTests();
  highContrastStateTests();
  pillWrapTests();
  pillScaleTests();
  pillsWidthWatchTests();
  pillsResizeCostTests();
  pillsFollowTests();
  railLeaveTests();
  grownCardTests();
  motionJudgeTests();
  v2ValidationTests();
  formatPassTests();
  lintCatalogTests();
  langAgnosticTests();
  libraryAwaitingTests();
  libraryRowsTests();
  copyControlTests();
  copyNoticeTests();
  catalogLangTests();
  catalogIdentityTests();
  catalogNsTests();
  layerStaysPutTests();
  unreadablePackTests();
  langSegWiringTests();
  deskStatsTests();
  ejectUndoTests();
  tourActTests();
  emptyDeskTests();
  emptyDeskWordsTests();
  quickFactsDefaultTests();
  catNowTests();
  deskMarkTests();
  libraryHeadTests();
  adoptedTests();
  keptTests();
  lanePageKeyTests();
}

/* THE PAGE KEYS WHILE THE LANES SHOW: the document's keydown is sliced and run with the real page keys
   on a model of the two scrollers. Up, the lanes take the keys and the list keeps its place unseen; shut,
   the list takes them by the cards' own rule, and a caret in a field keeps Home and End. */
function lanePageKeyTests() {
  const src = f => fs.readFileSync(path.join(E.ROOT, "src", "modules", f), "utf8");
  const box = id => ({ id, scrollTop: 0, clientHeight: 600, scrollHeight: 5000,
    scrollBy(o) { this.scrollTop = Math.max(0, Math.min(this.scrollHeight - this.clientHeight, this.scrollTop + o.top)); } });
  const list = box("pageScroll"), lanesBox = box("lanes");
  const world = { open: false, active: null, listener: null };
  const doc = { getElementById: id => (id === "pageScroll" ? list : null), get activeElement() { return world.active; },
    body: {}, scrollingElement: null, documentElement: null };
  const off = () => false;
  const own = { document: doc, addEventListener: (k, fn) => { if (k === "keydown") world.listener = fn; },
    $: s => (s === "#lanes" ? lanesBox : null), scCaptureId: "", SC_DEFS: [], intentEl: null,
    tourActive: off, tourHasFocus: off, openCover: () => null, modalOpen: off, modalFront: off, edToDesk: off, edKeys: off, factsPanelOpen: off,
    eventMatchesAction: off, eHost: off, hooks: { runShortcut: off }, mgReduceMotion: off,
    firstSigninOpenNow: off /* a desk past the first-opening sign-in: no screen is up */ };
  Object.defineProperty(own, "lanesOn", { get: () => world.open });
  const scope = new Proxy({}, {
    has: (o, k) => typeof k === "string",
    get: (o, k) => k === Symbol.unscopables ? undefined : k in own ? own[k] : k in globalThis ? globalThis[k] : (() => { throw new ReferenceError(String(k) + " is not defined"); })(),
    set: (o, k, v) => { own[k] = v; return true; }
  });
  const decls = [["page-scroll.js", "function pageScroller("], ["page-scroll.js", "function pageKeyScroll("],
    ["keydown.js", "function typingInField("], ["keydown.js", "function wireGlobalKeydown("],
    ["lanes.js", "const lanesEl="], ["lanes.js", "function lanesOpen("], ["lanes.js", "function lanesPageScroller("]];
  let body = "";
  decls.forEach(d => { try { body += extractDecl(src(d[0]), d[1]) + "\n"; } catch (e) { /* a missing one shows as the keys' behaviour below */ } });
  try { new Function("scope", "with(scope){\n" + body + "wireGlobalKeydown();\n}")(scope); }
  catch (e) { eq("the keydown slice runs", e.message, "ran"); return; }
  if (!world.listener) { eq("the keydown slice registers its listener", "none", "registered"); return; }
  const press = key => { let held = false;
    world.listener({ key, ctrlKey: false, altKey: false, metaKey: false, shiftKey: false, target: null, preventDefault() { held = true; } });
    return held; };
  const at = (open, active, listTop, lanesTop) => { world.open = open; world.active = active; list.scrollTop = listTop; lanesBox.scrollTop = lanesTop; };
  const field = { tagName: "INPUT", isContentEditable: false };

  at(true, null, 1000, 0);
  const pd = [press("PageDown"), lanesBox.scrollTop, list.scrollTop];
  press("PageUp");
  eq("with the lanes up, PageDown and PageUp scroll the lanes by the page and the list keeps its place",
    pd.concat([lanesBox.scrollTop, list.scrollTop]), [true, 540, 1000, 0, 1000]);
  at(true, null, 1000, 300);
  const end = [press("End"), lanesBox.scrollTop, list.scrollTop];
  press("Home");
  eq("with the lanes up, End and Home go to the foot and the top of the lanes, and the list keeps its place",
    end.concat([lanesBox.scrollTop, list.scrollTop]), [true, 4400, 1000, 0, 1000]);
  at(true, field, 1000, 300);
  eq("with the lanes up and a caret in a field, PageDown still scrolls the lanes, and Home is left to the field",
    [press("PageDown"), lanesBox.scrollTop, press("Home"), lanesBox.scrollTop, list.scrollTop], [true, 840, false, 840, 1000]);
  at(false, null, 1000, 300);
  eq("THE CONTROL: with the lanes shut, PageDown, End and Home scroll the list by the cards' rule and the lanes are not touched",
    [press("PageDown"), list.scrollTop, press("End"), list.scrollTop, press("Home"), list.scrollTop, lanesBox.scrollTop],
    [true, 1540, true, 4400, true, 0, 300]);
}

/* EJECT AND CLEAR HAPPEN AT ONCE AND IN PLACE, AND EACH UNDO PUTS BACK WHAT IT TOOK:
   both acts, and both Undos, run in bare node over one storage model. Nothing
   reloads and nothing asks; the desk starts again in place once per act, and the round trip must
   put back every key the act took, byte for byte. With no session storage at all the Undo still
   stands, because what it gives back is held in memory. */
function ejectUndoTests() {
  const src = fs.readFileSync(path.join(E.ROOT, "src", "modules", "local-memory.js"), "utf8");
  const loose = extractDecl(fs.readFileSync(path.join(E.ROOT, "src", "modules", "catalog-file.js"), "utf8"), "const LOOSE_FIELDS=");
  const markers = ["function catalogKeep(", "const CLEAR_KEEP_LAYER=", "const CLEAR_KEEP_PACK=", "function packKept(",
    "function keepKeys(", "function putBack(", "let clearedHold=", "const tabsAside=", "function clearedHeld(", "function clearLocalMemory(",
    "function heldIntentIds(", "function mergeById(", "function heldInto(", "function tabsInto(", "function heldWithIds(", "function bringBackCleared(",
    "function ejectKeys(", "function ejectCatalog(", "function putCatalogDown(", "function undoEject("];
  const OWN_PACK = JSON.stringify({ overrides: { c1: { t: "mine" } }, custom: [{ id: "u1" }], favourites: ["c1"], hidden: ["c2"],
    intentFavourites: ["i1"], intentHidden: ["i2"], searchMisses: 3, editBases: { c1: "b" }, cardOrder: ["c1"] });
  const LAYER = extractDecl(fs.readFileSync(path.join(E.ROOT, "src", "modules", "storage.js"), "utf8"), "const LAYER_KEYS=")
    .replace(/^const LAYER_KEYS=/, "").replace(/;\s*$/, "");
  const world = (ssOk, desk = true, chats = []) => {
    const w = { ls: {}, ss: {}, restarts: 0, undo: null, said: null, reloads: 0 };
    const ns = k => "e" + k;
    const hooks = { flushPillState: () => {}, restartDesk: () => { w.restarts++; }, tourActive: () => false, endTour: () => {} };
    const ssGet = k => (ssOk && k in w.ss ? w.ss[k] : null);
    try {
      w.F = new Function("E_CATALOG_STORE", "E_CATALOG_KEY", "E_NS", "nsKey", "hooks", "flushStats", "clearTimeout", "tabSaveTimer",
        "saveTabSession", "ssGet", "ssSet", "ssDel", "TAB_KEY", "lsGet", "lsSet", "lsDel", "lsKeys", "eLayers",
        "offerUndo", "toastRefusal", "catalogStoreRefusal", "eDeskFileShown", "location", "eHasBranch", "LAYER_KEYS", "edCatalogTaken",
        "originOf", "syncClearKind", "document", "eLayer", "intentIdAt",
        "t", "tabs", "tabHasWork", "snapshotActiveTab",
        loose +"\n" + markers.map(m => extractDecl(src, m)).join("\n")
        + "\nreturn {ejectCatalog, clearLocalMemory, bringBackCleared: typeof bringBackCleared==='function' ? bringBackCleared : null};")(
        ns("Catalog"), ns("CatalogOk"), "e", ns, hooks, () => {}, () => {}, null, () => {},
        ssGet, (k, v) => { if (ssOk) w.ss[k] = String(v); }, k => { delete w.ss[k]; }, "eSessionTabs",
        k => (k in w.ls ? w.ls[k] : null), (k, v) => { w.ls[k] = String(v); return true; }, k => { delete w.ls[k]; },
        () => Object.keys(w.ls), () => ["eab12~"],
        (said, fn) => { w.said = typeof said === "function" ? said() : said; w.undo = fn; }, () => {}, () => "", () => "",
        { reload: () => { w.reloads++; } }, () => desk, JSON.parse(LAYER), same => { w.taken = (w.taken || []).concat(same); },
        /* where the Undo hangs is the page's (tests/desk-bubbles-origin.mjs); here, a page with no controls */
        () => () => null, () => "", { getElementById: () => null }, () => "eab12~", i => "t:s" + i,
        said => said, chats, c => !!c.work, () => {});
    } catch (e) { w.F = null; w.err = e.message; }
    w.ls = { eCatalog: "{\"cards\":[1]}", eCatalogOk: "sig", eSample: "1", eCatalogNo: "no", eCatalogFile: "shop.ec",
             eCatalogFileAt: "1700", eCatalogTrust: "valid", eCatalogFrom: "shop.ec", "eab12~Pack": OWN_PACK, ePack: "[\"loose\"]",
             "eab12~Stats": "{\"useCounts\":{\"c1\":4}}", "eab12~CatOrder": "[\"t2\",\"t1\"]", "eab12~LinksAside": "{}",
             "eab12~LooseId": "c-own", "eab12~SharedFile": "shop.ec", eLayers: "[\"eab12~\"]",
             eTheme: "dark", eAgent: "Ann", eCatalogFolder: "C:/cat", "e1zz~Pack": "a neighbour's", eTourDone_v3: "1" };
    w.ss = { eSessionTabs: "tabs-a" };
    return w;
  };
  const w = world(true);
  eq("local-memory.js carries the eject, the clear and their Undos", w.F ? true : w.err, true);
  if (!w.F) return;
  const sorted = m => JSON.stringify(Object.keys(m).sort().map(k => [k, m[k]]));
  const before = sorted(w.ls) + sorted(w.ss);
  w.F.ejectCatalog();
  eq("an eject asks nothing, reloads nothing and starts the desk again once, with the catalog and what names it gone"
    + " and every personal layer where it was",
    [w.reloads, w.restarts, ["eCatalog", "eCatalogOk", "eSample", "eCatalogNo", "eCatalogFile", "eCatalogFileAt", "eCatalogTrust", "eCatalogFrom"].filter(k => k in w.ls),
     w.ls["eab12~Pack"], w.ls.ePack, w.ls.eTheme, w.said], [0, 1, [], OWN_PACK, "[\"loose\"]", "dark", "Catalog ejected"]);
  if (w.undo) w.undo();
  eq("its Undo puts back every key the eject took and the conversations, byte for byte, and starts the desk again",
    [sorted(w.ls) + sorted(w.ss) === before, w.reloads, w.restarts], [true, 0, 2]);
  w.F.clearLocalMemory();
  const KEPT = ["e1zz~Pack", "eAgent", "eCatalog", "eCatalogFile", "eCatalogFileAt", "eCatalogFolder", "eCatalogFrom", "eCatalogNo",
    "eCatalogOk", "eCatalogTrust", "eLayers", "eSample", "eTheme", "eTourDone_v3", "eab12~LooseId", "eab12~Pack", "eab12~SharedFile", "eab12~Stats"].sort();
  eq("a clear takes every change to the content from each layer this desk wrote (the loose pack, the orders, the asides) and"
    + " keeps the rest: the catalog with what names it, the folder, the name, the settings, the tour, the counts, the keys naming"
    + " the desk's own file, the layer list and a neighbour's keys; it starts the desk again once",
    [Object.keys(w.ls).sort(), w.reloads, w.restarts, w.said], [KEPT, 0, 3, "Local changes cleared"]);
  eq("and of a layer's pack it takes the edits, the own cards, the stars, the hides and the order, and keeps the fields that"
    + " are not a change to the content", JSON.parse(w.ls["eab12~Pack"] || "null"), { searchMisses: 3 });
  if (w.undo) w.undo();
  eq("its Undo puts back every key the clear took, byte for byte", [sorted(w.ls) + sorted(w.ss) === before, w.restarts], [true, 4]);
  /* The toast's Undo still ends at UNDO_MS. The cleared layer is a different hold: it survives that
     wait and a later undoable act, and comes back byte for byte until the page closes. */
  const undoMs = +((/const UNDO_MS=(\d+)/.exec(fs.readFileSync(path.join(E.ROOT, "src", "modules", "ui-lang.js"), "utf8")) || [])[1] || 0);
  const late = world(true);
  late.F.clearLocalMemory();
  const stripped = late.ls["eab12~Pack"] !== OWN_PACK;
  let clock = 0;
  clock += undoMs + 1;
  late.undo = null;
  late.F.ejectCatalog();
  const bring = late.F.bringBackCleared;
  const brought = typeof bring === "function" && bring() === true;
  eq("past UNDO_MS, and after another undoable act, the cleared layer still comes back byte for byte",
    [undoMs >= 10000, clock > undoMs, stripped, late.said === "Catalog ejected", brought,
     late.ls["eab12~Pack"], late.ls["eab12~CatOrder"], late.ls["eab12~LinksAside"], late.ls.ePack],
    [true, true, true, true, true, OWN_PACK, "[\"t2\",\"t1\"]", "{}", "[\"loose\"]"]);
  const twice = world(true);
  twice.F.clearLocalMemory();
  twice.ls["eab12~Pack"] = JSON.stringify({ overrides: { c1: { t: "edited" } }, searchMisses: 3 });
  twice.F.clearLocalMemory();
  const twiceBring = twice.F.bringBackCleared;
  const twiceBrought = typeof twiceBring === "function" && twiceBring() === true;
  eq("a second clear while a layer is held keeps the first, so bring back returns the person's original layer byte for byte",
    [twiceBrought, twice.ls["eab12~Pack"], twice.ls["eab12~CatOrder"], twice.ls["eab12~LinksAside"], twice.ls.ePack],
    [true, OWN_PACK, "[\"t2\",\"t1\"]", "{}", "[\"loose\"]"]);
  const page = world(true, false);
  const pageBefore = sorted(page.ls) + sorted(page.ss);
  page.F.clearLocalMemory();
  eq("with no desk file (a browser) the clear is the same",
    [Object.keys(page.ls).sort(), page.restarts, page.said], [KEPT, 1, "Local changes cleared"]);
  if (page.undo) page.undo();
  eq("and its Undo puts every key back, byte for byte", sorted(page.ls) + sorted(page.ss) === pageBefore, true);
  const busy = world(true, true, [{ work: true }, { work: false }, { work: true }]);
  busy.F.ejectCatalog();
  eq("an eject says how many conversations went with it, the blank ones not counted", busy.said,
    "Catalog ejected. Conversations closed: 2.");
  const deaf = world(false);
  deaf.F.ejectCatalog();
  const took = !("eCatalog" in deaf.ls);
  if (deaf.undo) deaf.undo();
  eq("with no session storage the eject still happens at once and its Undo still loads the catalog back",
    [took, deaf.said, deaf.ls.eCatalog, deaf.reloads], [true, "Catalog ejected", "{\"cards\":[1]}", 0]);
}

/* THE TOUR'S WAYS ON: Next on every step, held back only on the load
   step; only the name step asks for writing, and the steps that describe wait for no act; a step that opens
   a window moves on when the person opens it or when Next opens it for them; inside a window, Next closes it
   and moves on, and Back closes it and returns to the step that opens it. The step table and the functions
   that move the tour run in bare node inside one scope whose every free name is the page model below. */
function tourActTests() {
  const src = fs.readFileSync(path.join(E.ROOT, "src", "modules", "tour.js"), "utf8");
  const tpl = fs.readFileSync(path.join(E.ROOT, "src", "template.html"), "utf8");
  const timers = [];
  /* The page: which window stands (`win`: the card editor, the Library's tab or Settings), Quick facts, the Menu,
     and whether the controls a step presses are on screen. Each control opens what a person's click opens. */
  const page = { tourRunning: true, tourIdx: 0, target: {}, win: null, chatTabs: 1, facts: false, menu: false, shown: true, moved: [], ends: [] };
  const control = (sel, open) => ({ matches: s => s === sel, getClientRects: () => (page.shown ? [{}] : []), click: open });
  const pencil = control('[data-act="edit"]', () => { page.win = "editor"; });
  const fab = control("#addCardFab", () => { page.win = "editor"; });
  const factsBtn = control("#factsBtn", () => { page.facts = true; });
  const chatTabEl = control("#tabsBar .tab[data-tid]", () => { if (page.win === "library" || page.win === "settings") page.win = null; });
  const addTabEl = control("#tabsWrap .tab-add", () => { page.chatTabs++; if (page.win === "library" || page.win === "settings") page.win = null; });
  const rows = { manage: control('[data-act="manage"]', () => { page.menu = false; page.win = "library"; }),
    settings: control('[data-act="settings"]', () => { page.menu = false; page.win = "settings"; }) };
  const next = { hidden: false, disabled: false, textContent: "" };
  const own = {
    t: s => s, tc: (c, s) => s, chordChips: () => "K", tourEls: () => ({ next }), resolveTourTarget: () => page.target,
    eOpenPicker: () => { page.pickerOpens++; }, hotkeyHeld: () => page.hotkey, hotkeyChips: () => "K",
    setTimeout: (fn, ms) => { timers.push({ fn, ms, live: true }); return timers.length; },
    clearTimeout: id => { if (id && timers[id - 1]) timers[id - 1].live = false; },
    showTourStep: i => { page.tourIdx = i; page.moved.push(T.TOUR_STEPS[i].id); }, endTour: done => { page.ends.push(done); },
    cardBtn: sel => (sel === '[data-act="edit"]' ? pencil : {}), $: sel => ({ "#addCardFab": fab, "#factsBtn": factsBtn, "#tourName": { value: "" }, "#tabsWrap .tab-add": addTabEl })[sel],
    menuOpen: () => page.menu, openSettingsMenu: () => { page.menu = true; },
    menuTarget: act => (page.menu ? rows[act] || {} : {}),
    /* The reply editor is the pop-up. The Library and Settings are screen tabs, read through the steps' own `tab`
       (tabInFront), so a tab that is not in front leaves its steps off. */
    modalOpen: () => page.win === "editor", closeModal: () => { page.win = null; }, closeAllDialogs: () => { page.win = null; },
    get screenOn() { return page.win === "library" || page.win === "settings" ? page.win : ""; },
    closeScreenTab: id => { if (page.win === id) page.win = null; },
    document: {
      getElementById: id => (id === "setBody" && page.win === "settings") || (id === "meCancel" && page.win === "editor") ? { id } : null,
      querySelector: sel => sel === "#screenHost details.manage-sec" && page.win === "library" ? {}
        : sel === "#tabsWrap .tab-add" ? addTabEl : null,
      querySelectorAll: sel => sel === "#tabsBar .tab[data-tid]" ? (page.chatTabs > 0 ? [chatTabEl] : [])
        : sel === "#libPage .mg-tree > *" && page.win === "library" ? [{ getClientRects: () => [{}], classList: { contains: () => false } }] : []
    },
    factsPanelOpen: () => page.facts, closeFactsPanel: () => { page.facts = false; },
    cardEditorOpen: () => page.win === "editor",
    agentName: () => "", wholeThingEmpty: () => page.empty
  };
  const scope = new Proxy({}, {
    has: (o, k) => typeof k === "string",
    get: (o, k) => k === Symbol.unscopables ? undefined : k in own ? own[k] : k in page ? page[k]
      : k in globalThis ? globalThis[k] : () => undefined,
    set: (o, k, v) => { page[k] = v; return true; }
  });
  let T = null;
  try {
    T = new Function("scope", "with(scope){\n" + ["function hasChatTab(", "function chatTabTarget(", "function openChatTab(", "function tourPress(", "function tourPressRow(", "function shutTourWindow(",
      "let tourPicks=", "function tourHeardPick(", "function tourPickBubble(", "function tourPickGo(",
      "function loadStepBody(", "function tabInFront(", "function chatDetour(", "function libraryFirstRow(", "const TOUR_STEPS=", "function stepOn(", "function onFrom(", "function nextHeld(", "function syncTourNext(",
      "let tourTrail=", "const tourStepNo=", "function tourTrailTo(", "function tourToCome(", "function tourCountOf(",
      "const TOUR_ACT_MS=", "let tourActT=", "function tourActSoon(", "function tourActCheck(", "function tourFollowWindow(",
      "function tourNext(", "function tourOn(", "function tourPrev("]
      .map(m => extractDecl(src, m)).join("\n")
      + "\nreturn {TOUR_STEPS, nextHeld, syncTourNext, tourActSoon, TOUR_ACT_MS, tourNext, tourPrev, tourHeardPick, tourPickBubble, tourPickGo};\n}")(scope);
  } catch (e) { T = null; eq("tour.js carries the step table and the functions that move the tour", e.message, "sliced"); }
  if (!T) return;
  const ids = T.TOUR_STEPS.map(s => s.id), at = id => ids.indexOf(id);
  const fire = () => { const live = timers.filter(x => x.live); timers.forEach(x => { x.live = false; }); live.forEach(x => x.fn()); return live.map(x => x.ms); };
  const reset = (id, state) => { Object.assign(page, { win: null, chatTabs: 1, facts: false, menu: false, shown: true, empty: false, moved: [], ends: [], tourReturnId: "", hotkey: "", pickerOpens: 0, tourPickerOpened: false }, state || {}); page.tourIdx = at(id); };
  const where = () => ids[page.tourIdx] + (page.win ? " [" + page.win + "]" : "") + (page.facts ? " [facts]" : "") + (page.menu ? " [menu]" : "");

  const held = () => ids.filter((id, i) => { page.tourIdx = i; next.disabled = false; T.syncTourNext(); return next.disabled || next.hidden; });
  page.target = {};
  const heldOn = held();
  page.target = null;
  const heldOff = held();
  page.target = {};
  eq("Next stands on every step and is held back only on the load step, while its control is on screen",
    [heldOn, heldOff], [["load"], []]);

  /* The table's shape: the favourite, put-away and edit steps are one step that opens the editor, and the only
     steps that wait on the person are the load, the Menu (`done`) and the ones that open or stand in a window. */
  const waitsOn = s => !!(s.waits || s.done || s.opens || s.inside);
  eq("the steps are the table's, one card step for the star, the eye and the pencil, and every step between the name and the"
     + " window steps only describes, waiting for no act",
    [ids.join(","), T.TOUR_STEPS.filter(s => s.name).map(s => s.id), T.TOUR_STEPS.filter(s => !waitsOn(s) && !s.name).map(s => s.id),
     T.TOUR_STEPS.filter(s => "does" in s).map(s => s.id)],
    ["name,chatTab,load,pax,search,rail,cards,pills,tabs,seg,buttons,editor,add,addIn,facts,factsIn,theme,menu,picker,pickerIn,library,libraryIn,libraryRail,libraryList,settings,settingsIn,settingsRail,done",
     ["name"], ["pax", "search", "rail", "cards", "pills", "tabs", "seg", "theme", "pickerIn", "libraryRail", "libraryList", "settingsRail", "done"], []]);

  /* The person's act: on a step that describes, nothing they do moves the tour; the Menu step moves on once the
     Menu is open; a step that opens a window follows the window in. Each read once the act settles. */
  reset("rail"); T.tourActSoon(); const settled = fire();
  const stayed = where();
  reset("menu", { menu: true }); T.tourActSoon(); fire();
  const menuTo = where();
  reset("facts", { facts: true }); T.tourActSoon(); fire();
  const factsTo = where();
  eq("an act moves on only the steps that wait for one, read once it settles: the Menu opened, a window opened",
    [settled, stayed, menuTo, factsTo], [[350], "rail", "library [menu]", "factsIn [facts]"]);

  /* Next on each step that opens something: it opens it for the person and the tour goes in with it. */
  const opened = ["buttons", "add", "facts", "menu", "library", "settings"].map(id => { reset(id); T.tourNext(); return id + ">" + where(); });
  eq("Next on a step that opens a window opens it and goes inside, and on the Menu step opens the Menu for the Library step",
    opened, ["buttons>editor [editor]", "add>addIn [editor]", "facts>factsIn [facts]", "menu>library [menu]", "library>libraryIn [library]", "settings>settingsIn [settings]"]);
  const hidden = ["buttons", "add", "facts"].map(id => { reset(id, { shown: false }); T.tourNext(); return id + ">" + where(); });
  eq("and where its control is not on screen Next opens nothing and moves on past the window's own step",
    hidden, ["buttons>add", "add>facts", "facts>theme"]);

  /* Inside a window: Next closes a pop-up and moves on, and leaves a tab open for the steps hung from it; Back closes
     either and returns to the step that opens it. */
  const inWin = { editor: { win: "editor" }, addIn: { win: "editor" }, factsIn: { facts: true }, libraryIn: { win: "library" }, settingsIn: { win: "settings" } };
  const nexts = Object.keys(inWin).map(id => { reset(id, inWin[id]); T.tourNext(); return id + ">" + where(); });
  const backs = Object.keys(inWin).map(id => { reset(id, inWin[id]); T.tourPrev(); return id + "<" + where(); });
  eq("inside a window Next closes a pop-up and moves on, leaves a tab open for its next step, and Back closes either and returns to the step that opens it",
    [nexts, backs], [["editor>add", "addIn>facts", "factsIn>theme", "libraryIn>libraryRail [library]", "settingsIn>settingsRail [settings]"],
      ["editor<buttons", "addIn<add", "factsIn<facts", "libraryIn<library", "settingsIn<settings"]]);

  /* Closing the tab is the act that moves an inside step on. While the tab stands, an act leaves
     the step where it is; once the tab is gone, the same act moves on. Next above closes the tab
     itself, which is the other way out. */
  reset("settingsIn", { win: "settings" }); T.tourActSoon(); fire();
  const settingsStays = where();
  page.win = null; T.tourActSoon(); fire();
  const settingsClosed = where();
  reset("libraryIn", { win: "library" }); T.tourActSoon(); fire();
  const libraryStays = where();
  page.win = null; T.tourActSoon(); fire();
  const libraryClosed = where();
  eq("the tour reaches settingsIn and stays while the Settings tab is open, moves on to done when it closes, and the Library step stays while its tab is open and moves on when it closes",
    [settingsStays, settingsClosed, libraryStays, libraryClosed],
    ["settingsIn [settings]", "done", "libraryIn [library]", "settings"]);

  /* THE LIBRARY'S AND SETTINGS' STEPS, EACH NEEDING ITS TAB: Next walks the tab, its rail and (the Library's) its list
     with the tab left open; a step whose tab is no longer in front gives way to the next that can stand; Back inside
     leaves the tab, but Back from the tab's own step closes it. */
  const walkTab = (id, n) => { const out = []; for (let i = 0; i < n; i++) { T.tourNext(); out.push(where()); } return id + ">" + out.join(">"); };
  reset("libraryIn", { win: "library" }); const libWalk = walkTab("libraryIn", 3);
  reset("settingsIn", { win: "settings" }); const setWalk = walkTab("settingsIn", 2);
  reset("libraryRail", { win: "library" }); page.win = null; T.tourActSoon(); fire(); const libAway = where();
  reset("libraryList", { win: "library" }); T.tourPrev(); const listBack = where();
  reset("settingsRail", { win: "settings" }); T.tourPrev(); const railBack = where();
  eq("the Library's three steps and Settings' two each stand on their own tab, Next leaving it open, and give way when it is not in front",
    [libWalk, setWalk, libAway, listBack, railBack],
    ["libraryIn>libraryRail [library]>libraryList [library]>settings [library]", "settingsIn>settingsRail [settings]>done [settings]",
      "settings", "libraryRail [library]", "settingsIn [settings]"]);

  /* The load step: Next does nothing while the desk is empty and its control stands, and Finish ends the tour done. */
  reset("load", { empty: true }); T.tourNext();
  const loadNext = where();
  reset("done"); T.tourNext();
  eq("Next on the load step does nothing while it is held back, and on the last step it ends the tour as done",
    [loadNext, page.ends], ["load", [true]]);

  /* A non-chat tab active: the tour inserts chatTab before explaining chat-tab controls, waits for a chat tab
     click (or Next clicks one / + when none is open), returns to an interrupted chat step, and resolveTourTarget
     never returns an element hidden under a screen tab. */
  reset("name", { win: "settings" }); T.tourNext();
  const fromSettings = where();
  const chatStep = T.TOUR_STEPS.find(s => s.id === "chatTab");
  let chatWaitStays = null, chatActMoved = null, chatNextMoved = null, chatNewTabMoved = null, chatNewAdded = null, chatBack = null;
  if (chatStep) {
    reset("chatTab", { win: "settings" }); T.tourActSoon(); fire(); chatWaitStays = where();
    page.win = null; T.tourActSoon(); fire(); chatActMoved = where();
    reset("chatTab", { win: "settings" }); T.tourNext(); chatNextMoved = where();
    reset("chatTab", { win: "settings", chatTabs: 0 }); T.tourNext(); chatNewTabMoved = where(); chatNewAdded = page.chatTabs;
    reset("cards", { win: "settings" }); T.tourActSoon(); fire(); chatBack = where();
    if (where() === "chatTab [settings]") { page.win = null; T.tourActSoon(); fire(); chatBack += ">" + where(); }
  }
  /* Back from the detour returns to the step before the one it came from, not to the tour's start. */
  reset("seg", { win: "settings" }); T.tourActSoon(); fire(); const detoured = where(); T.tourPrev(); const detourBack = where();
  reset("chatTab", { win: "settings" }); T.tourPrev(); const plainBack = where();
  eq("Back from the detour to a conversation goes to the step before the one it came from, and from a plain detour to the step before it",
    [detoured, detourBack, plainBack], ["chatTab [settings]", "tabs [settings]", "name [settings]"]);
  const hiddenShellEl = { getClientRects: () => [{}], closest: sel => (sel.indexOf(".shell") > -1 ? {} : null) };
  const hiddenVizEl = { getClientRects: () => [{}], closest: () => null, checkVisibility: () => false };
  const visibleEl = { getClientRects: () => [{}], closest: () => null, checkVisibility: () => true };
  let resolvedHidden = "missing", resolvedViz = "missing", resolvedVisible = "missing";
  try {
    let rScreen = "settings";
    const rScope = {
      get screenOn() { return rScreen; },
      document: { querySelector: sel => (sel === "#intentRail" ? hiddenShellEl : sel === "#hidden" ? hiddenVizEl : visibleEl) }
    };
    const rFn = new Function("scope", "with(scope){\n" + extractDecl(src, "function resolveTourTarget(") + "\nreturn resolveTourTarget;}")(rScope);
    resolvedHidden = rFn({ sel: "#intentRail" }) === null;
    resolvedViz = rFn({ sel: "#hidden" }) === null;
    rScreen = "";
    resolvedVisible = rFn({ sel: ".brand" }) === visibleEl;
  } catch (_) {}
  eq("a non-chat tab active asks to switch to a chat tab (or open one) before chat-tab steps, waits for the click, and never outlines off-screen elements",
    [fromSettings, chatWaitStays, chatActMoved, chatNextMoved, chatNewTabMoved, chatNewAdded, chatBack, resolvedHidden, resolvedViz, resolvedVisible],
    ["chatTab [settings]", "chatTab [settings]", "pax", "pax", "pax", 1, "chatTab [settings]>cards", true, true, true]);

  /* Stepping from factsIn to theme ("Light and dark") or Back from factsIn leaves any open screen tab alone. */
  reset("factsIn", { facts: true, win: "library" }); T.tourNext();
  const factsToThemeWin = where();
  reset("factsIn", { facts: true, win: "settings" }); T.tourPrev();
  const factsBackWin = where();
  reset("theme", { win: "library" }); T.tourNext();
  const themeNextWin = where();
  eq("Light and dark (and leaving Quick facts) leaves open screen tabs open",
    [factsToThemeWin, factsBackWin, themeNextWin],
    ["theme [library]", "facts [settings]", "menu [library]"]);

  /* Quick replies step: Next goes to Library without opening the window; opening it on that step enters pickerIn, and nowhere else. */
  reset("picker", { hotkey: "Ctrl+Shift+Space", menu: true }); T.tourNext();
  const pickerNextStep = where(), pickerNextOpens = page.pickerOpens;
  reset("picker", { hotkey: "Ctrl+Shift+Space", menu: true }); T.tourHeardPick(); fire();
  const pickerOpenedStep = where();
  let pickerInNext = null, pickerInBack = null;
  if (at("pickerIn") >= 0) {
    reset("pickerIn", { hotkey: "Ctrl+Shift+Space", tourPickerOpened: true }); T.tourNext(); pickerInNext = where();
    reset("pickerIn", { hotkey: "Ctrl+Shift+Space", tourPickerOpened: true }); T.tourPrev(); pickerInBack = where();
  }
  reset("cards", { hotkey: "Ctrl+Shift+Space" }); T.tourHeardPick(); fire();
  const cardsHeardStep = where(), pickerInWhenOnCards = at("pickerIn") >= 0 ? T.TOUR_STEPS[at("pickerIn")].when() : null;
  eq("Next on the picker step moves to Library without opening the window; opening it on that step shows pickerIn",
    [pickerNextStep, pickerNextOpens, pickerOpenedStep, pickerInNext, pickerInBack, cardsHeardStep, pickerInWhenOnCards],
    ["library [menu]", 0, "pickerIn [menu]", "library", "picker", "cards", false]);

  /* THE WINDOW CARRIES ITS OWN STEP: the opening on the picker's step hands it the step's words and the tour's three
     buttons, with the count that step wears, and how the window was left comes back: Next or Esc on, Back to the Menu's row, Skip tour ends the tour;
     before the opening's act has moved the tour in as well. Nothing on any other step. */
  reset("picker", { hotkey: "Ctrl+Shift+Space", menu: true });
  const bub = T.tourPickBubble(), bubOff = (reset("cards"), T.tourPickBubble());
  const goes = [["pickerIn", "next"], ["pickerIn", "back"], ["picker", "next"], ["picker", "skip"], ["cards", "next"]].map(([id, go]) => {
    reset(id, { hotkey: "Ctrl+Shift+Space", tourPickerOpened: id !== "cards" }); T.tourPickGo(go); return go + ":" + where() + (page.ends.length ? " ended " + page.ends.join() : "");
  });
  const inStep = T.TOUR_STEPS.find(s => s.id === "pickerIn");
  eq("the Quick replies window carries its step: its words, count and the tour's buttons at an opening on the picker's step, and its Next or Esc, Back and Skip tour move the desk's tour",
    [bub && [bub.title, /<kbd>Esc<\/kbd>/.test(bub.body), /^1 of \d+$/.test(bub.count) && bub.said === "Step " + bub.count, bub.skip, bub.back, bub.next], bubOff, goes, !!inStep.elsewhere, inStep.sel || null],
    [["Quick replies", true, true, "Skip tour", "Back", "Next"], null, ["next:library", "back:picker", "next:library", "skip:pickerIn ended false", "next:cards"], true, null]);

  /* The name "Quick replies" in Menu, Settings (hotkeyRowHtml), and tour steps, all through UI_STRINGS. */
  const menuSrc = fs.readFileSync(path.join(E.ROOT, "src", "modules", "header-menus.js"), "utf8");
  const setSrc = fs.readFileSync(path.join(E.ROOT, "src", "modules", "settings.js"), "utf8");
  const pickerStep = T.TOUR_STEPS.find(s => s.id === "picker"), pickerInStep = T.TOUR_STEPS.find(s => s.id === "pickerIn");
  eq("Menu, Settings shortcuts, and the tour name the feature Quick replies via ui-lang.js",
    [menuSrc.indexOf('t("Quick replies")') >= 0, setSrc.indexOf('t("Quick replies")') >= 0,
      pickerStep && pickerStep.title, pickerInStep && pickerInStep.title],
    [true, true, "Quick replies", "Quick replies"]);

  /* THE SMOKE WALKS THIS TOUR, not a remembered one. tests/tour-walk.js says which way the walk takes on each step,
     and the smoke takes it; this holds its rows to the table above: the same ids in order, Next pressed only where
     the table does not hold it back, the same window opened by the same step, an act only where a step waits for
     one, and a way out of every window. Its teeth are five doctored tables, each of which must be named. */
  const TW = require("./tour-walk.js");
  const clone = () => T.TOUR_STEPS.map(x => Object.assign({}, x));
  const doctor = fn => { const st = clone(); fn(st); return TW.planProblems(st, s => !!s.waits, T.TOUR_ACT_MS); };
  const named = (probs, id) => probs.some(x => x.indexOf(id) === 0 || x.indexOf("order") === 0 && x.indexOf(id) > -1);
  const teeth = [
    named(doctor(st => { delete st.find(x => x.id === "facts").opens; }), "facts"),
    named(doctor(st => { st.splice(st.findIndex(x => x.id === "done"), 0, { id: "extra", sel: "#x", title: "", body: "" }); }), "extra"),
    named(doctor(st => { st.find(x => x.id === "menu").waits = true; }), "menu"),
    named(doctor(st => { const a = st.findIndex(x => x.id === "menu"), b = st[a - 1]; st[a - 1] = st[a]; st[a] = b; }), "menu"),
    named(doctor(st => { delete st.find(x => x.id === "libraryIn").inside; }), "libraryIn")
  ];
  eq("the smoke's walk of the tour has one row per step of the table, in its order, and takes a way each step offers",
    [TW.planProblems(T.TOUR_STEPS, T.nextHeld, T.TOUR_ACT_MS), teeth], [[], [true, true, true, true, true]]);

  /* EVERY WORD THE TOUR SHOWS IS IN THE POLISH TABLE, on every host it can meet: a function that composes its own key
     must hit on each t() it makes, and a string it returns bare must itself be a key, as showTourStep reads both. */
  const langSrc = fs.readFileSync(path.join(E.ROOT, "src", "modules", "ui-lang.js"), "utf8");
  const plAt = langSrc.indexOf("UI_STRINGS.pl={"), plEnd = langSrc.indexOf("\n};", plAt);
  const PL = new Function("const UI_STRINGS={};\n" + langSrc.slice(plAt, plEnd + 3) + "\nreturn UI_STRINGS.pl;")();
  const untranslated = [];
  [[true, "X", true], [true, "X", false], [false, "", true]].forEach(([host, dir, wheel]) => {
    Object.assign(own, { eHost: () => host, eCatalogFolderShort: () => dir, wheelShown: () => wheel, esc: s => s });
    T.TOUR_STEPS.forEach(s => ["title", "body"].forEach(k => {
      let calls = 0, missed = 0;
      own.t = x => { calls++; if (PL[x] == null) { missed++; return x; } return PL[x]; };
      const out = typeof s[k] === "function" ? s[k]() : s[k];
      if (calls ? missed : PL[out] == null) untranslated.push(s.id + "." + k + (host ? "" : " (browser)"));
    }));
  });
  own.t = s => s;
  eq("every title and body of the tour reads Polish, on the desk and in a browser, with and without the wheel",
    [...new Set(untranslated)], []);
  /* WHERE THE TOUR SAYS A PERSON'S THINGS STAY is where they stay on that host, in both languages: the desk keeps
     them on this computer and a browser in itself, so no step names the other host's place. */
  const misplaced = [], factsSays = [];
  [[true, "X", true], [true, "X", false], [false, "", true]].forEach(([host, dir, wheel]) => {
    Object.assign(own, { eHost: () => host, eCatalogFolderShort: () => dir, wheelShown: () => wheel, esc: s => s });
    const other = host ? /this browser|przegl/i : /this computer|komputer/i, mine = host ? /this computer|komputer/i : /this browser|przegl/i;
    [x => x, x => PL[x] == null ? x : PL[x]].forEach((tr, pl) => {
      own.t = tr;
      T.TOUR_STEPS.forEach(s => {
        const out = typeof s.body === "function" ? s.body() : tr(s.body);
        if (other.test(out)) misplaced.push(s.id + (pl ? " pl" : " en") + (host ? "" : " (browser)"));
        if (s.id === "factsIn") factsSays.push(mine.test(out));
      });
    });
  });
  own.t = s => s;
  eq("the tour names where a person's things stay as the host keeps them: the Quick facts step on each host and language, and no step the other host's place",
    [misplaced, factsSays], [[], [true, true, true, true, true, true]]);
  /* THE LOAD STEP NAMES NO SAMPLE BUTTON, because the empty desk draws none: asked on a desk, where the step once
     named one, in both languages. */
  Object.assign(own, { eHost: () => true, eCatalogFolderShort: () => "X", esc: s => s });
  const loadStep = T.TOUR_STEPS.find(s => s.id === "load");
  const loadSays = [x => x, x => PL[x] == null ? x : PL[x]].map(tr => { own.t = tr; return typeof loadStep.body === "function" ? loadStep.body() : ""; });
  own.t = s => s;
  eq("the tour's load step names Load and no sample button, on the desk, in English and in Polish",
    loadSays.map(b => /<b>Load catalog file<\/b>|<b>Wczytaj plik katalogu<\/b>/.test(b) && !/sample|przyk/i.test(b)), [true, true]);
}

/* THE EMPTY DESK OFFERS LOAD AND NO SAMPLE BUTTON: the sample is a file, and Load reaches it.
   The empty-desk markup is sliced out of render.js and drawn over a model of each host, in
   both languages. */
function emptyDeskTests() {
  const src = fs.readFileSync(path.join(E.ROOT, "src", "modules", "render.js"), "utf8");
  const langSrc = fs.readFileSync(path.join(E.ROOT, "src", "modules", "ui-lang.js"), "utf8");
  const plAt = langSrc.indexOf("UI_STRINGS.pl={"), plEnd = langSrc.indexOf("\n};", plAt);
  const PL = new Function("const UI_STRINGS={};\n" + langSrc.slice(plAt, plEnd + 3) + "\nreturn UI_STRINGS.pl;")();
  const own = { terms: [], list: { innerHTML: "" }, wholeThingEmpty: () => true, esc: s => String(s) };
  const scope = new Proxy({}, {
    has: (o, k) => typeof k === "string",
    get: (o, k) => k === Symbol.unscopables ? undefined : k in own ? own[k] : k in globalThis ? globalThis[k] : () => undefined,
    set: (o, k, v) => { own[k] = v; return true; }
  });
  let draw = null;
  try {
    draw = new Function("scope", "with(scope){\n"
      + extractDecl(src, "list.innerHTML=terms.length") + "\nreturn list.innerHTML;\n}");
  } catch (e) { eq("render.js carries the empty desk's markup", e.message, "sliced"); return; }
  const hosts = { desk: ["C:/X", "https:"] };
  const wrong = [];
  Object.keys(hosts).forEach(h => ["en", "pl"].forEach(lang => {
    Object.assign(own, { eCatalogFolder: () => hosts[h][0], eCatalogFolderShort: () => "X", location: { protocol: hosts[h][1] },
      t: lang === "pl" ? x => (PL[x] == null ? x : PL[x]) : x => x });
    let p;
    try { p = draw(scope); } catch (e) { p = "threw " + e.message; }
    if (!/id="emptyLoad"/.test(p) || /emptySample|sample|przyk/i.test(p)) wrong.push(h + " " + lang);
  }));
  eq("the empty desk offers Load and no sample button on the desk, in English and in Polish",
    wrong, []);
}

/* THE EMPTY DESK LEADS WITH JOINING A TEAM (board 1016 item 3: the empty desk is drawn to lead with
   joining a team, Load catalog file the other way; the pasted invitation is removed).
   The block is drawn over a model of each host, in both languages, and its text read in order. */
const EMPTY_DESK_WORDS = {
  en: { head: "Etiuda Desk is ready for its first replies.", lede: "Most people answer from their team's catalog. Joining the team brings it to this desk, with every update after.",
    panel: "Join your team", line: "The team leader invites this account by its email address. The invitation appears here.",
    hint: "No invitation yet? The team leader sends one.", quiet: "Working on your own?", load: "Load catalog file" },
  pl: { head: "Etiuda Desk czeka na pierwsze odpowiedzi.", lede: "Większość osób odpowiada z katalogu swojego zespołu. Po dołączeniu do zespołu katalog trafia na to stanowisko, a z nim każda kolejna aktualizacja.",
    panel: "Dołącz do zespołu", line: "Lider zespołu zaprasza to konto na jego adres e-mail. Zaproszenie pojawi się tutaj.",
    hint: "Nie ma jeszcze zaproszenia? Wysyła je lider zespołu.", quiet: "Praca bez zespołu?", load: "Wczytaj plik katalogu" }
};
function emptyDeskWordsTests() {
  const base = fs.readFileSync(path.join(E.ROOT, "src", "modules", "render.js"), "utf8");
  const langSrc = fs.readFileSync(path.join(E.ROOT, "src", "modules", "ui-lang.js"), "utf8");
  const plAt = langSrc.indexOf("UI_STRINGS.pl={"), plEnd = langSrc.indexOf("\n};", plAt);
  const PL = new Function("const UI_STRINGS={};\n" + langSrc.slice(plAt, plEnd + 3) + "\nreturn UI_STRINGS.pl;")();
  /* one drawing of the block from `src`: [its text segments in order, its markup] */
  const drawn = (src, host, lang, canJoin) => {
    const own = { terms: [], list: { innerHTML: "" }, wholeThingEmpty: () => true, esc: s => String(s),
      ICON_TEAM: "<svg></svg>", teamCanJoin: () => canJoin, teamJoinShown: () => false,
      eCatalogFolder: () => host[0], eCatalogFolderShort: () => "X", eFolderHoldsCatalog: () => false, location: { protocol: host[1] },
      t: lang === "pl" ? x => (PL[x] == null ? x : PL[x]) : x => x };
    const scope = new Proxy({}, {
      has: (o, k) => typeof k === "string",
      get: (o, k) => k === Symbol.unscopables ? undefined : k in own ? own[k] : k in globalThis ? globalThis[k] : () => undefined,
      set: (o, k, v) => { own[k] = v; return true; }
    });
    const html = new Function("scope", "with(scope){\n" + extractDecl(src, "list.innerHTML=terms.length") + "\nreturn list.innerHTML;\n}")(scope);
    return [html.replace(/<[^>]*>/g, "\u0001").split("\u0001").map(x => x.trim()).filter(Boolean), html];
  };
  const hosts = { desk: ["C:/X", "https:"] };
  const run = src => {
    const wrong = [];
    Object.keys(hosts).forEach(h => ["en", "pl"].forEach(lang => {
      const w = EMPTY_DESK_WORDS[lang];
      [true, false].forEach(canJoin => {
        let got;
        try { got = drawn(src, hosts[h], lang, canJoin); } catch (e) { wrong.push(h + " " + lang + " threw " + e.message); return; }
        const want = canJoin ? [w.head, w.lede, w.panel, w.line, w.hint, w.quiet, w.load] : [w.head, w.load];
        if (JSON.stringify(got[0]) !== JSON.stringify(want)) wrong.push(h + " " + lang + " join " + canJoin + ": " + JSON.stringify(got[0]));
        const html = got[1];
        if (/emptyAddCard|emptyJoin"|mid-folder|emptyCatFolder|<textarea|<input|add a card|Paste the invitation|Wklej zaproszenie|>Continue<|>Dalej<|HTML|catalog file in|offers you the newest/.test(html))
          wrong.push(h + " " + lang + " join " + canJoin + " carries a retired piece");
        if (canJoin) {
          const at = id => html.indexOf('id="' + id + '"');
          if (!(at("emptyJoinPanel") > 0 && at("emptyJoinPanel") < at("emptyInvite") && at("emptyInvite") < at("emptyLoad"))) wrong.push(h + " " + lang + " order of panel, place for an invitation, Load");
        }
        if (html.indexOf('id="emptyLoad"') < 0) wrong.push(h + " " + lang + " no emptyLoad");
      });
    }));
    return wrong;
  };
  eq("1016c the empty desk draws the heading and its line, the Join your team panel with a place for an invitation and no paste box or Continue, then only Working on your own? and Load catalog file; where a desk cannot join, the heading and Load catalog file; no add-a-card line, no folder line, in English and Polish",
    run(base), []);
  if (process.env.ETIUDA_PLANTS === "off") { console.log("  SKIP  1016c lifting plant:empty-lede, plant:empty-panel-head, plant:empty-panel-line, plant:empty-hint, plant:empty-quiet, plant:empty-slot and planting the retired pieces must each go red"); return; }
  const lifted = tag => { const ls = base.split("\n"), at = ls.findIndex(l => l.indexOf(tag) >= 0); if (at < 0) return "missing " + tag; ls.splice(at, 1); return ls.join("\n"); };
  ["plant:empty-lede", "plant:empty-panel-head", "plant:empty-panel-line", "plant:empty-hint", "plant:empty-quiet", "plant:empty-slot"].forEach(tag => {
    const s = lifted(tag);
    eq("1016c lifting " + tag + " turns the empty desk's words red", s.length > 100 && run(s).length > 0, true);
  });
  const planted = (what, piece) => {
    const s = base.replace("'</div>'\n        /* A chosen", "'</div>' + " + piece + "\n        /* A chosen");
    eq("1016c planting " + what + " into the empty desk turns the words red", s !== base && run(s).length > 0, true);
  };
  planted("the add-a-card line", "'<a id=\"emptyAddCard\">' + esc(t(\"or add a card to a category\")) + '</a>'");
  planted("a paste box", "'<textarea></textarea><button>' + esc(t(\"Continue\")) + '</button>'");
  planted("the folder line", "'<div class=\"mid-folder\">' + esc(t(\"There is no catalog file in {FOLDER} yet.\")) + '</div>'");
}

/* THE EMPTY DESK'S QUICK FACTS TEXT: chosen by host ("on this computer" in the app, "in this browser"
   in a browser) and translated through the UI language table, while stock.js stays import-free and
   a catalog's own facts override both. */
function quickFactsDefaultTests() {
  const stockSrc = fs.readFileSync(path.join(E.ROOT, "src", "modules", "stock.js"), "utf8");
  const factsSrc = fs.readFileSync(path.join(E.ROOT, "src", "modules", "facts.js"), "utf8");
  const langSrc = fs.readFileSync(path.join(E.ROOT, "src", "modules", "ui-lang.js"), "utf8");
  const plAt = langSrc.indexOf("UI_STRINGS.pl={"), plEnd = langSrc.indexOf("\n};", plAt);
  const PL = new Function("const UI_STRINGS={};\n" + langSrc.slice(plAt, plEnd + 3) + "\nreturn UI_STRINGS.pl;")();
  const EN_APP = [
    "Quick facts are yours to write.",
    "",
    "The pencil above opens them for editing:",
    "fees, deadlines, links, anything used often.",
    "",
    "A catalog can bring its own,",
    "and loading it replaces what is here.",
    "",
    "What is typed here stays on this computer.",
  ].join("\n");
  const EN_WEB = EN_APP.replace("stays on this computer.", "stays in this browser.");
  const PL_APP = [
    "Szybkie fakty można uzupełnić samodzielnie.",
    "",
    "Ołówek powyżej otwiera je do edycji:",
    "opłaty, terminy, linki, wszystko, czego często się używa.",
    "",
    "Katalog może zawierać własne,",
    "a jego wczytanie zastępuje to, co jest tutaj.",
    "",
    "To, co się tu wpisze, zostaje na tym komputerze.",
  ].join("\n");
  const PL_WEB = PL_APP.replace("zostaje na tym komputerze.", "zostaje w tej przeglądarce.");

  const run = (src, host, lang, packFacts) => {
    const decls = [
      extractDecl(stockSrc, "const M="),
      extractDecl(stockSrc, "const FACTS_BUILT_IN="),
      extractDecl(stockSrc, "let FACTS="),
      extractDecl(stockSrc, "let WHO_BASE="),
      extractDecl(stockSrc, "function setCatalogFacts("),
      extractDecl(stockSrc, "function resetStock("),
      src.includes("function defaultFacts(") ? extractDecl(src, "function defaultFacts(") : "",
      extractDecl(src, "function getFactsText("),
      extractDecl(src, "function factsIsCustom("),
    ].filter(Boolean).join("\n");
    const tr = lang === "pl" ? (s => PL[s] == null ? s : PL[s]) : (s => s);
    return new Function("pack", "eHost", "t",
      decls + "\nreturn { getFactsText, factsIsCustom, setCatalogFacts, resetStock };")(
      { facts: packFacts === undefined ? null : packFacts }, () => !!host, tr);
  };

  eq("stock.js stays import-free", /^\s*import\b/m.test(stockSrc), false);
  let got;
  try {
    got = [
      run(factsSrc, true, "en").getFactsText(),
      run(factsSrc, false, "en").getFactsText(),
      run(factsSrc, true, "pl").getFactsText(),
      run(factsSrc, false, "pl").getFactsText(),
    ];
  } catch (e) { got = "facts threw: " + e.message; }
  eq("Quick facts default text matches the copywriter's wording on both hosts and in both languages",
    got, [EN_APP, EN_WEB, PL_APP, PL_WEB]);

  try {
    const api = run(factsSrc, true, "pl");
    api.setCatalogFacts("Free returns.");
    const cat = api.getFactsText();
    api.resetStock();
    const back = api.getFactsText();
    const same = run(factsSrc, true, "pl", PL_APP).factsIsCustom();
    const custom = run(factsSrc, true, "pl", "Own notes").factsIsCustom();
    got = [cat, back, same, custom];
  } catch (e) { got = "facts threw: " + e.message; }
  eq("a catalog's own facts override the built-in default across languages, resetStock restores it, and factsIsCustom knows the default from custom text",
    got, ["Free returns.", PL_APP, false, true]);

  if (process.env.ETIUDA_PLANTS === "off") console.log("  SKIP  lifting plant:facts-host drops the app-host wording");
  else {
    try {
      const lines = factsSrc.split("\n");
      const at = lines.findIndex(l => l.indexOf("plant:facts-host") >= 0);
      if (at < 0) got = "plant:facts-host missing";
      else {
        lines.splice(at, 1);
        const stripped = run(lines.join("\n"), true, "en").getFactsText();
        got = [stripped.includes("stays on this computer"), stripped.includes("stays in this browser")];
      }
    } catch (e) { got = "plant threw: " + e.message; }
    eq("lifting plant:facts-host turns the app host back to the browser wording", got, [false, true]);
  }
}

/* THE TOP BAR NAMES THE LOADED CATALOG'S FILE, extension and all. It is additional
   information for the user, so they recognize the file later on when they see it among their files. paintCatNow
   runs over a model of the bar and of what each load route recorded. */
function catNowTests() {
  const src = fs.readFileSync(path.join(E.ROOT, "src", "modules", "catalog-offer.js"), "utf8");
  const fileSrc = fs.readFileSync(path.join(E.ROOT, "src", "modules", "catalog-file.js"), "utf8");
  const el = cls => ({ cls, hidden: true, textContent: "", attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } });
  let paint = null, importText = null;
  const world = { ns: {}, held: null, applied: false, opts: null };
  try {
    paint = new Function("document", "storedCatalog", "nsGet", "eLoadedCatalogFile", "markCut", "t", "catalogLoaded",
      "const libraryTell = () => null, teamOrder = () => null, orderJoinTitle = () => \"\";" + "\n" + extractDecl(fileSrc, "function catalogFileName(") + "\n" + extractDecl(src, "function paintCatNow(") + "\nreturn paintCatNow;");
    importText = new Function("catalogFromFileText", "hooks", "activateCatalog", "doorHolds", "whenDoorLowers",
      extractDecl(fileSrc, "function importCatalogText(") + "\nreturn importCatalogText;")(
      () => ({ name: "Invented shop" }), { offerPickedCatalog: (c, name, accept) => accept() },
      (c, opts) => { world.opts = opts; return true; }, () => false, fn => fn());
  } catch (e) { eq("catalog-offer.js carries the top bar's painter", e.message, "sliced"); return; }
  const bar = (ns, held, applied, file) => {
    const own = el("cn-name"), none = el("cn-none");
    const doc = { getElementById: id => (id === "catNow" ? { querySelector: s => (s === ".cn-name" ? own : none) } : null) };
    paint(doc, () => held, k => (k in ns ? ns[k] : null), () => file, () => {}, s => s, () => applied)();
    return own.hidden ? (none.hidden ? "" : "none: " + none.textContent) : own.textContent;
  };
  const held = { name: "Invented shop", cards: [1] };
  /* The held catalog carries a name, the one field the bar must never show. */
  eq("the top bar shows the file the catalog was loaded from, wherever it lay, and never a name inside it: with no file named it is unnamed",
    [bar({ CatalogFrom: "sample-catalog.ec", CatalogFile: "sample-catalog.ec" }, held, true, "sample-catalog.ec"),
     bar({ CatalogFrom: "Spring team.ec", CatalogFile: "" }, held, true, ""),
     bar({ CatalogFile: "team.ec" }, held, true, "team.ec"),
     bar({ CatalogFrom: "", CatalogFile: "" }, held, true, ""),
     bar({ CatalogFrom: "", CatalogFile: "" }, null, true, ""),
     bar({}, null, false, "")],
    ["sample-catalog.ec", "Spring team.ec", "team.ec", "none: Unnamed catalog", "none: Unnamed catalog", "none: No catalog loaded"]);
  importText("{}", "Spring team.ec");
  eq("a catalog loaded through the file dialog records the file's name for the bar", (world.opts || {}).from, "Spring team.ec");

  /* AND activateCatalog, which every route ends in, writes what the route named: run whole in a scope whose every
     other free name is a no-op, over a store that takes the catalog. */
  const ns = {};
  const own = { storeCatalog: () => true, keepOutgoing: () => true, pack: {}, carryCardLayer: () => new Set(), catalogCardId: m => m.id, LAYER_KEYS: [],
    hooks: { restartDesk() {}, flushPillState() {} },
    nsSet: (k, v) => { ns[k] = v; }, nsDel: k => { delete ns[k]; }, nsGet: k => (k in ns ? ns[k] : null) };
  const scope = new Proxy({}, {
    has: (o, k) => typeof k === "string",
    get: (o, k) => k === Symbol.unscopables ? undefined : k in own ? own[k] : k in globalThis ? globalThis[k] : () => undefined,
    set: (o, k, v) => { own[k] = v; return true; }
  });
  let activate = null;
  try { activate = new Function("scope", "with(scope){\n" + extractDecl(fileSrc, "function activateCatalog(") + "\nreturn activateCatalog;\n}")(scope); }
  catch (e) { eq("catalog-file.js carries activateCatalog", e.message, "sliced"); return; }
  const wrote = opts => { ns.CatalogFrom = "stale.ec"; activate({ cards: [] }, opts); return ns.CatalogFrom; };
  eq("activateCatalog records the file a route names, its folder file where that is all it names, and blanks it for a route that names none",
    [wrote({ from: "Spring team.ec" }), wrote({ file: "team.ec" }), wrote({})],
    ["Spring team.ec", "team.ec", ""]);
  /* What was made with no catalog leaves the screen at a load over it, so the load says that it is kept. */
  const said = [];
  Object.assign(own, { E_NS: "e", eLayer: () => "e", sayAfterLoad: words => said.push(words) });
  const over = pack => { said.length = 0; own.pack = pack; activate({ cards: [] }, {}); return said.join(); };
  const KEPT = what => "The " + what + " made without a catalog are kept. They come back when the catalog is ejected.";
  eq("a load over work made with no catalog says it is kept, naming the replies, the scenarios or both",
    [over({ custom: [{}] }), over({ intentCustom: [{}] }), over({ custom: [{}], intentCustom: [{}] }), over({})],
    [KEPT("replies"), KEPT("scenarios"), KEPT("replies and scenarios"), ""]);
}

/* A CATALOG NO FOLDER FILE HOLDS KEEPS A ROW WHEN ANOTHER IS LOADED (board 1015's removal): its body is kept in the desk's own store at
   the take, edited or not, and its row loads it back with the edits its layer kept; a folder file makes no second row; a write that fails
   or lies refuses the Load with nothing changed; Eject takes the row off with an Undo and leaves the edits; a Reset leaves it. The store's
   functions and activateCatalog are sliced out of catalog-file.js, and the row's own out of catalog-offer.js, and run over an
   in-memory store in a scope whose every other name is a no-op. Each plant is lifted in a scratch copy and the same legs must go red. */
function keptTests() {
  const fileSrc = fs.readFileSync(path.join(E.ROOT, "src", "modules", "catalog-file.js"), "utf8");
  const offerSrc = fs.readFileSync(path.join(E.ROOT, "src", "modules", "catalog-offer.js"), "utf8");
  const stFile = fs.readFileSync(path.join(E.ROOT, "src", "modules", "storage.js"), "utf8");
  const tplSrc = fs.readFileSync(path.join(E.ROOT, "src", "template.html"), "utf8");
  const NAMES = ["Pack", "Stats", "Days", "CatOrder", "IntentOrder", "IntentsAside", "LinksAside", "RequestsAside", "LooseId", "Shared", "SharedOwn", "SharedFile", "EditionMarks", "LeadNotes", "News", "Flags", "FlagEnds"];
  const build = (fSrc, oSrc, world) => {
    const kv = world.kv;
    world.refused = []; world.undo = null; world.said = ""; world.painted = 0;
    const own = { LAYER_KEYS: NAMES, E_NS: "e", E_KEPT_KEY: "eKeptCatalogs", pack: {}, hooks: { restartDesk() {}, flushPillState() {} },
      esc: s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"),
      ICON_LOAD: "<i-load>", ICON_EJECT: "<i-eject>", ICON_X: "<i-x>", ICON_EXPORT: "<i-export>", ICON_SUCCESS: "<i-ok class=\"ic\">", catalogEdited: () => false, trustMarkHtml: () => "", teamLeads: () => [],
      carryCardLayer: () => new Set(), pinned: c => c, newCatalogId: () => "loose-new", t: x => x,
      catalogStoreRefusal: () => "could not save", eDeskFileShown: () => "", toastRefusal: s => { world.refused.push(s); },
      offerUndo: (said, fn) => { world.said = typeof said === "function" ? said() : said; world.undo = fn; }, paintCatalogList: () => { world.painted++; },
      lsGet: k => (kv.has(k) ? kv.get(k) : null),
      lsSet: (k, v) => { if (world.failKey && k === world.failKey) return !!world.lie; kv.set(k, String(v)); return true; },
      lsDel: k => { kv.delete(k); },
      nsGet: n => (kv.has("e" + n) ? kv.get("e" + n) : null), nsSet: (n, v) => { kv.set("e" + n, String(v)); return true; }, nsDel: n => { kv.delete("e" + n); },
      eLayer: () => world.ns, layerNsOf: c => (c && c.id ? "ez" + c.id + "~" : "e"),
      lyGet: n => (kv.has(world.ns + n) ? kv.get(world.ns + n) : null), lySet: (n, v) => { kv.set(world.ns + n, String(v)); return true; }, lyDel: n => { kv.delete(world.ns + n); },
      storedCatalog: () => { const v = kv.get("eCatalog"); return v ? JSON.parse(v) : null; },
      catalogLoaded: () => kv.has("eCatalog"),
      storeCatalog: c => { if (world.failStore) return false; kv.set("eCatalog", JSON.stringify(c)); return true; } };
    const scope = new Proxy({}, {
      has: (o, k) => typeof k === "string",
      get: (o, k) => k === Symbol.unscopables ? undefined : k in own ? own[k] : k in globalThis ? globalThis[k] : () => undefined,
      set: (o, k, v) => { own[k] = v; return true; }
    });
    const fromFile = ["const KEPT_KEY=", "const keptTexts=", "function keptRead(", "const onTeam=", "function heldOff(", "function keptStore(", "function keptWrite(", "function keepOutgoing(", "function listKept(", "function keptCatalog(",
      "function dropKept(", "function putKept(", "function catalogNameOfFile(", "function catalogShownName(", "function looseOrigin(", "function deskMarkOf(", "function flushLayer(", "function activateCatalog("];
    const fromOffer = ["function keptShown(", "function removeKept(", "function ecFileNameHtml(", "function ecInUseHtml(", "function ecSigHtml(", "function ecMetaHtml(",
      "function ecActHtml(", "function ecRowHtml("];
    return new Function("scope", "with(scope){\n" + fromFile.map(d => extractDecl(fSrc, d)).join("\n") + "\n" + fromOffer.map(d => extractDecl(oSrc, d)).join("\n")
      + "\nreturn {activateCatalog, listKept, keptCatalog, keptShown, removeKept, ecRowHtml};\n}")(scope);
  };
  const resetIn = (stSrc, desk) => {
    const own = { E_DESK: desk, deskSave: () => true, eDeskOwed: new Set() };
    const scope = new Proxy({}, {
      has: (o, k) => typeof k === "string",
      get: (o, k) => k === Symbol.unscopables ? undefined : k in own ? own[k] : k in globalThis ? globalThis[k] : () => undefined,
      set: (o, k, v) => { own[k] = v; return true; }
    });
    return new Function("scope", "with(scope){\n" + ["const E_KEY_RE=", "const E_KEPT_KEY=", "function eResetKey(", "function eResetClear("].map(d => extractDecl(stSrc, d)).join("\n") + "\nreturn eResetClear;\n}")(scope)();
  };
  const snap = kv => JSON.stringify(Array.from(kv.entries()).sort());
  const TEAM = { id: "team-1", cards: [{ id: "t1" }] };
  const MINE = JSON.stringify({ id: "mine-1", rev: 2, version: "2026-11-19", cards: [{ id: "a" }, { id: "b" }], categories: { x: {} } });
  const EDITS = "{\"overrides\":{\"a\":{\"en\":\"mine\"}}}";
  /* the person's own catalog in use, opened from outside the folder, with edits of this desk's own */
  const outside = edited => ({ ns: "ezmine-1~", kv: new Map([["eCatalog", MINE], ["eCatalogFile", ""], ["eCatalogFileAt", "0"], ["eCatalogFrom", "Trade notes.ec"]]
    .concat(edited ? [["ezmine-1~Pack", EDITS], ["ezmine-1~Days", "{\"d\":1}"]] : [])) });
  const run = (fSrc, oSrc, stSrc) => {
    stSrc = stSrc || stFile;
    const out = [];
    const chk = (l, g, w) => out.push([l, JSON.stringify(g), JSON.stringify(w)]);
    let api, w;
    try { w = outside(true); api = build(fSrc, oSrc, w); } catch (e) { return [["the kept-row functions are in catalog-file.js and catalog-offer.js", e.message, "sliced"]]; }
    /* A leg that throws is a leg that failed, named by what it threw. */
    try { legs(); } catch (e) { out.push(["the kept legs ran through", JSON.stringify(e.message), JSON.stringify("ran")]); }
    return out;
    function legs() {
    /* edited, from outside the folder: kept at the take, and loaded back whole */
    chk("a catalog from outside the folder leaves use edited: the Load goes ahead and its body is kept under its id, named by its file",
      [api.activateCatalog(TEAM, { file: "team.ec" }), JSON.parse(w.kv.get("eCatalog")).id, api.listKept().map(r => [r.id, r.from])], [true, "team-1", [["mine-1", "Trade notes.ec"]]]);
    chk("its edits stand under its own layer while another is in use", [w.kv.get("ezmine-1~Pack"), w.kv.get("ezmine-1~Days")], [EDITS, "{\"d\":1}"]);
    w.ns = "ezteam-1~";
    const back = api.keptCatalog("mine-1");
    chk("its row loads it back: the catalog byte for byte, named by its file, its edits there",
      [api.activateCatalog(back.catalog, { from: back.from }), w.kv.get("eCatalog"), w.kv.get("eCatalogFrom"), w.kv.get("ezmine-1~Pack")], [true, MINE, "Trade notes.ec", EDITS]);
    chk("while it is the catalog in use its row is hidden: the head row is its row", api.keptShown(api.listKept(), "mine-1", []).length, 0);
    w.ns = "ezmine-1~";
    api.activateCatalog(TEAM, { file: "team.ec" });
    chk("loaded back and left again, it is kept once", api.listKept().map(r => r.id), ["mine-1"]);
    /* unedited */
    w = outside(false); api = build(fSrc, oSrc, w);
    chk("a catalog from outside the folder leaves use unedited and is kept too", [api.activateCatalog(TEAM, { file: "team.ec" }), api.listKept().map(r => r.id)], [true, ["mine-1"]]);
    /* a folder file */
    w = outside(true); w.kv.set("eCatalogFile", "Trade notes.ec"); api = build(fSrc, oSrc, w);
    chk("a folder file that leaves use makes no second row", [api.activateCatalog(TEAM, { file: "team.ec" }), w.kv.has("eKeptCatalogs")], [true, false]);
    chk("and a kept row is hidden while a folder file of its id has a row", api.keptShown([{ id: "mine-1" }, { id: "other" }], "team-1", [{ name: "x.ec", id: "mine-1" }]).map(r => r.id), ["other"]);
    /* the same catalog's new edition, and the empty desk */
    w = outside(true); w.ns = "ezmine-1~"; api = build(fSrc, oSrc, w);
    let sameTook;
    try { sameTook = api.activateCatalog(JSON.parse(MINE), { from: "Trade notes.ec" }); } catch (e) { sameTook = e.message; }
    chk("a new edition of the same catalog keeps nothing", [sameTook, w.kv.has("eKeptCatalogs")], [true, false]);
    w = { ns: "e", kv: new Map([["ePack", EDITS]]) }; api = build(fSrc, oSrc, w);
    chk("the empty desk keeps nothing: what it made is the loose layer's", [api.activateCatalog(TEAM, {}), w.kv.has("eKeptCatalogs")], [true, false]);
    /* a write that fails, lies, or meets a store it cannot read refuses the Load with nothing changed */
    for (const [label, set] of [["fails", x => { x.failKey = "eKeptCatalogs"; }], ["lies", x => { x.failKey = "eKeptCatalogs"; x.lie = true; }],
      ["meets an unreadable store", x => { x.kv.set("eKeptCatalogs", "{not json"); }]]) {
      w = outside(true); set(w); const before = snap(w.kv); api = build(fSrc, oSrc, w);
      chk("a keep that " + label + " refuses the Load, says so, and nothing has changed", [api.activateCatalog(TEAM, { file: "team.ec" }), snap(w.kv) === before, w.refused], [false, true, ["could not save"]]);
    }
    /* the kept row's acts: Load, and Remove from list with its glyph and tooltip; the catalog in use keeps Eject */
    const actsOf = html => Array.from(html.matchAll(/<button[^>]*?(data-ec-[a-z-]+)="[^"]*"([^>]*)>(<i-[a-z]+>)<span>([^<]*)<\/span>/g)).map(m => [m[1], m[3], m[4], /title="Takes this catalog off this desk&#39;s list\.|title="Takes this catalog off this desk's list\./.test(m[2])]);
    chk("a kept row not in use offers Load and Remove from list, with the removal glyph and the tooltip, and no Eject",
      actsOf(api.ecRowHtml({ name: "Trade notes.ec", kept: "mine-1" })), [["data-ec-kept-load", "<i-load>", "Load", false], ["data-ec-kept-remove", "<i-x>", "Remove from list", true]]);
    chk("the catalog in use keeps Eject, its word and its glyph", actsOf(api.ecRowHtml({ name: "Trade notes.ec", loaded: true })), [["data-ec-eject", "<i-eject>", "Eject", false]]);
    /* MOVED with the act's new word: the two sentences were "Eject on a kept row takes it off the list with an Undo, and its edits stay"
       and "an Eject that cannot be written says so and leaves the row". MOVED again with the copywriter's Undo line: the first was then
       "Remove from list on a kept row takes it off the list with an Undo, and its edits stay", its line "Removed from the list". */
    /* Remove from list on a kept row, and its Undo */
    w = outside(true); api = build(fSrc, oSrc, w);
    api.activateCatalog(TEAM, { file: "team.ec" });
    chk("Remove from list on a kept row takes it off the list with an Undo that names it and says its file is untouched, and its edits stay",
      [api.removeKept("mine-1"), api.listKept().length, w.said, typeof w.undo, w.kv.get("ezmine-1~Pack"), JSON.parse(w.kv.get("eCatalog")).id], [true, 0, "Trade notes.ec is off the list; its file is untouched." /* was "Trade notes is off the list...": a catalog is named by its file, extension and all */, "function", EDITS, "team-1"]);
    chk("its Undo puts the row back, the catalog whole", [w.undo(), api.listKept().map(r => r.id), JSON.stringify(api.keptCatalog("mine-1").catalog)], [true, ["mine-1"], MINE]);
    const noName = Object.assign({}, api.keptCatalog("mine-1"), { id: "nameless", from: "" });
    w.kv.set("eKeptCatalogs", JSON.stringify(Object.assign(JSON.parse(w.kv.get("eKeptCatalogs")), { nameless: noName })));
    api.removeKept("nameless");
    chk("a kept row with no file name to hand is said without one", w.said, "Removed from the list; the file is untouched.");
    w.failKey = "eKeptCatalogs"; w.refused = [];
    chk("a Remove from list that cannot be written says so and leaves the row", [api.removeKept("mine-1"), w.refused, api.listKept().map(r => r.id)], [false, ["could not save"], ["mine-1"]]);
    /* a Reset leaves the row, and clears the old records */
    w = outside(true); api = build(fSrc, oSrc, w);
    api.activateCatalog(TEAM, { file: "team.ec" });
    w.kv.set("eAsidePersonal", "{}"); w.kv.set("eAdoptedSeen", "{}");
    const desk = { map: Object.fromEntries(w.kv) };
    try { resetIn(stSrc, desk); } catch (e) { chk("reset runs", e.message, "ran"); }
    w.kv = new Map(Object.entries(desk.map)); w.ns = "e"; api = build(fSrc, oSrc, w);
    chk("after a Reset the kept row is still there and loads whole; the old set-aside and seen records are gone",
      [api.listKept().map(r => r.id), JSON.stringify(api.keptCatalog("mine-1").catalog), w.kv.has("eAsidePersonal"), w.kv.has("eAdoptedSeen")], [["mine-1"], MINE, false, false]);
    }
  };
  const real = run(fileSrc, offerSrc);
  real.forEach(([l, g, w]) => { if (g === w) PASS++; else { FAIL++; console.error("  FAIL kept row " + l + "\n       got  " + g + "\n       want " + w); } });
  let ownLayer = null;
  try { ownLayer = new Function(extractDecl(tplSrc, "function ownLayer(") + "\nreturn ownLayer;")(); } catch (e) { ownLayer = null; }
  eq("the boot guard's Reset keeps the kept catalogs too, and not the old records", !!ownLayer && ["eKeptCatalogs", "eAsidePersonal", "eAdoptedSeen"].map(ownLayer), [true, false, false]);
  if (process.env.ETIUDA_PLANTS === "off") { console.log("  SKIP  lifting plant:kept-decide, plant:kept-refuse, plant:kept-survives-reset and plant:kept-remove-word, the kept legs must go red"); return; }
  [["plant:kept-decide", /if\(!id \|\| \(nsGet\("CatalogFile"\) && !keep\)\) return true; \/\* plant:kept-decide \*\//, "return true;", "file"],
   ["plant:kept-decide (the folder's clause)", /if\(!id \|\| \(nsGet\("CatalogFile"\) && !keep\)\) return true; \/\* plant:kept-decide \*\//, "if(!id) return true;", "file"],
   ["plant:kept-refuse", /if\(!same && !keepOutgoing\(!!\(opts&&opts\.keep\)\)\)\{ toastRefusal\(catalogStoreRefusal\(eDeskFileShown\(\)\)\); return false; \} \/\* plant:kept-refuse \*\//, "if(!same) keepOutgoing();", "file"],
   ["plant:kept-survives-reset", /&& k!==E_KEPT_KEY; \} \/\* plant:kept-survives-reset \*\//, "; }", "storage"],
   ["plant:kept-remove-word", /ecActHtml\("Remove from list",ICON_X,/, "ecActHtml(\"Eject\",ICON_EJECT,", "offer"]].forEach(([name, re, to, where]) => {
    const base = where === "storage" ? stFile : where === "offer" ? offerSrc : fileSrc;
    if (!re.test(base)) { eq("the " + name + " marker is in its source", false, true); return; }
    const reds = (where === "storage" ? run(fileSrc, offerSrc, stFile.replace(re, to)) : where === "offer" ? run(fileSrc, offerSrc.replace(re, to)) : run(fileSrc.replace(re, to), offerSrc)).filter(([, g, w]) => g !== w).map(([l]) => l);
    console.log("  " + name + " lifted, red: " + reds.join("; "));
    eq("lifting " + name + " turns the kept legs red", reds.length > 0, true);
  });
}

/* A TEAM CATALOG MADE FROM THIS DESK'S OWN IS ANY TEAM CATALOG, WITH ONE LINE ON ITS ROW (board 1015). The page's half is sliced out of
   catalog-offer.js, over the identity functions sliced out of catalog-file.js, in one scope over an in-memory store whose every other
   name is a no-op; promises there answer at once. `original` is computed here with node's own SHA-256, as Studio writes it: the hash of
   the id of the desk file this desk writes for a catalog. The line is matched through the catalog in use, the empty desk's own, a
   catalog file in the folder and a catalog kept on this desk; nothing is put on the page and no "Replace catalog?" follows. Each plant is lifted in a scratch copy of
   the source and the same legs must go red there. */
function adoptedTests() {
  const crypto = require("crypto");
  const offerSrc = fs.readFileSync(path.join(E.ROOT, "src", "modules", "catalog-offer.js"), "utf8");
  const fileSrc = fs.readFileSync(path.join(E.ROOT, "src", "modules", "catalog-file.js"), "utf8");
  const sha = s => crypto.createHash("sha256").update(Buffer.from(String(s), "utf8")).digest("hex");
  const ME = { id: "k-0123456789abcdef" }, MATE = { id: "k-fedcba9876543210" };
  const fileIdOf = (who, id) => who.id + "-" + sha(id).slice(0, 8);
  const sync = v => ({ then(f) { try { const r = f ? f(v) : v; return r && typeof r.then === "function" ? r : sync(r); } catch (e) { return failed(e); } }, catch() { return this; } });
  const failed = e => ({ then() { return this; }, catch(f) { return sync(f(e)); } });
  const htmlEsc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const build = (oSrc, world) => {
    const kv = world.kv;
    world.shown = 0; world.offered = [];
    const own = { t: x => x, esc: htmlEsc, sxIcon: n => "<i-" + n + ">", teamLeads: () => world.leads || [], teamNameOf: l => (l && typeof l.name === "string" ? l.name : ""), leadFull: l => String(l || ""),
      lsGet: k => (kv.has(k) ? kv.get(k) : null), nsGet: n => (kv.has("e" + n) ? kv.get("e" + n) : null),
      lyGet: n => (kv.has("e" + n) ? kv.get("e" + n) : null), lySet: () => true, newCatalogId: () => "loose-new",
      storedCatalog: () => { const v = kv.get("eCatalog"); return v ? JSON.parse(v) : null; },
      catalogLoaded: () => kv.has("eCatalog"), eLoadedCatalogFile: () => "",
      eCatalogAdopted: () => sync(world.list || []), eBranchIdentity: () => sync(world.me || null), listKept: () => world.kept || [],
      offerListed: f => { world.offered.push(f.name); return sync(true); },
      document: { createElement: () => ({ setAttribute() {}, querySelector: () => null, addEventListener() {} }), body: { appendChild: () => { world.shown++; } },
        getElementById: () => null },
      Promise: { resolve: v => (v && typeof v.then === "function" ? v : sync(v)),
        all: a => sync(a.map(x => { if (!x || typeof x.then !== "function") return x; let o; x.then(v => { o = v; }); return o; })) } };
    const scope = new Proxy({}, {
      has: (o, k) => typeof k === "string",
      get: (o, k) => k === Symbol.unscopables ? undefined : k in own ? own[k] : k in globalThis ? globalThis[k] : () => undefined,
      set: (o, k, v) => { own[k] = v; return true; }
    });
    const fromFile = ["const SHA_K=", "function sha256Hex(", "function branchHex(", "function branchFileId(", "function looseOrigin(",
      "function catalogNameOfFile(", "function catalogFileName("];
    const fromOffer = ["function adoptedMatches(", "function ownCatalogs(", "function adoptedLead(", "function adoptedFill(", "function checkAdopted(",
      "function ecAdoptLineHtml(", "function adoptedMadeHtml(", "function adoptedListParts(", "function shownCatalogName(", "function offerFromListing(",
      "const EC_GROUP_SENTENCE=", "function ecGroupHtml(", "function ecTeamSentence(", "const ecFolded=", "function ecPanelHtml(", "function ecGroupedRows("];
    return new Function("scope", "with(scope){\n" + fromFile.map(d => extractDecl(fileSrc, d)).join("\n") + "\n" + fromOffer.map(d => extractDecl(oSrc, d)).join("\n")
      + "\nreturn {adoptedListParts, ownCatalogs, checkAdopted, offerFromListing, ecGroupedRows, storedCatalog};\n}")(scope);
  };
  const MINE = JSON.stringify({ id: "mine-1", cards: [{ id: "a" }, { id: "b" }] });
  const TEAM = JSON.stringify({ id: "team-1", cards: [{ id: "t1" }] });
  const ROW = { name: "Gift orders.ec", id: "team-1", rev: 1, edition: "", mtime: 5, leadSigned: true };
  const OWN_ROW = { name: "My gifts.ec", id: "mine-1", rev: 3, edition: "", mtime: 4 };
  const listFor = (who, original) => [{ catalog: "team-1", desk: who.id, original: original || sha(fileIdOf(ME, "mine-1")) }];
  /* the author's own catalog in use, named by the file it came from */
  const author = () => ({ kv: new Map([["eCatalog", MINE], ["eCatalogFile", ""], ["eCatalogFrom", "Gift orders.ec"]]), leads: [{ lead: "Jan Kowalski" }] });
  /* the team's catalog in use, the author's own a file in the folder */
  const switched = () => ({ kv: new Map([["eCatalog", TEAM], ["eCatalogFile", "Gift orders.ec"], ["eCatalogFrom", "Gift orders.ec"]]), leads: [{ lead: "Jan Kowalski" }] });
  const line = (api, w, me, list, files) => api.adoptedListParts(list, me, api.ownCatalogs(api.storedCatalog(), files, w.kept || [])).adoptFor("team-1", true);
  const run = oSrc => {
    const out = [];
    const chk = (l, g, want) => out.push([l, JSON.stringify(g), JSON.stringify(want)]);
    let api, w;
    try { w = author(); api = build(oSrc, w); } catch (e) { return [["the adopted-catalog functions are in catalog-offer.js", e.message, "sliced"]]; }
    try { legs(); } catch (e) { out.push(["the adopted legs ran through", JSON.stringify(e.message), JSON.stringify("ran")]); }
    return out;
    function legs() {
    /* the line, matched through the catalog in use */
    chk("the team catalog's row carries the one line, with the original's name and the lead, matched through the catalog in use",
      line(api, w, ME, listFor(ME), [ROW]), "<small class=\"ec-adopt\"><i-people><span>Made from your own Gift orders by Jan Kowalski</span></small>");
    chk("only the team catalog's row carries it: another row asks for none and gets none", api.adoptedListParts(listFor(ME), ME, api.ownCatalogs(api.storedCatalog(), [ROW])).adoptFor("team-1", false), "");
    w.leads = [];
    chk("with no lead named the line leaves the lead out", line(api, w, ME, listFor(ME), [ROW]), "<small class=\"ec-adopt\"><i-people><span>Made from your own Gift orders</span></small>");
    /* matched through a folder row: the person's own is not the one in use */
    w = switched(); api = build(oSrc, w);
    chk("with the team's catalog in use, the line is matched through the person's own file in the folder, and named by that file",
      line(api, w, ME, listFor(ME), [ROW, OWN_ROW]), "<small class=\"ec-adopt\"><i-people><span>Made from your own My gifts by Jan Kowalski</span></small>");
    chk("CONTROL: with that file gone from the folder, nothing matches and the row carries no line", line(api, w, ME, listFor(ME), [ROW]), "");
    /* matched through a kept row: the person's own came from outside the folder and is kept on this desk */
    w.kept = [{ id: "mine-1", at: 1, from: "Trade notes.ec", catalog: JSON.parse(MINE) }];
    chk("with the team's catalog in use and the person's own kept on this desk, the line is matched through the kept row, and named by its file",
      line(api, w, ME, listFor(ME), [ROW]), "<small class=\"ec-adopt\"><i-people><span>Made from your own Trade notes by Jan Kowalski</span></small>");
    w.list = listFor(ME); w.me = ME;
    let keptIds = null;
    api.checkAdopted([ROW]).then(x => { keptIds = Array.from(x); });
    chk("and the listing's check names it through the kept row too, so the lineage offer skips it", keptIds, ["team-1"]);
    /* a teammate, and the author's id with an original that is not one of its own */
    w = author(); api = build(oSrc, w);
    chk("a teammate's desk draws no line", line(api, w, MATE, listFor(ME), [ROW, OWN_ROW]), "");
    chk("the author's id with an original not of its own catalogs draws no line", line(api, w, ME, listFor(ME, sha(fileIdOf(ME, "someone-else"))), [ROW, OWN_ROW]), "");
    /* the empty desk's own, by its loose id */
    w = { kv: new Map([["eLooseId", "k-loose-1"]]), leads: [] }; api = build(oSrc, w);
    chk("an empty desk's own catalog is matched by its loose id, under the unnamed title", line(api, w, ME, listFor(ME, sha(fileIdOf(ME, "k-loose-1"))), [ROW]),
      "<small class=\"ec-adopt\"><i-people><span>Made from your own Unnamed catalog</span></small>");
    /* nothing asks: the listing's check puts nothing on the page, and the lineage offer leaves the team catalog alone */
    w = switched(); w.list = listFor(ME); w.me = ME; api = build(oSrc, w);
    const GREW = Object.assign({}, ROW, { grew: { id: fileIdOf(ME, "mine-1") } });
    w.kv.set("eCatalog", MINE);
    let ids = null;
    api.checkAdopted([GREW]).then(s => { ids = Array.from(s); });
    chk("the listing's check names the team catalog made from this desk's own, and puts nothing on the page", [ids, w.shown], [["team-1"], 0]);
    api.offerFromListing([GREW], api.storedCatalog(), new Set(ids));
    chk("the author is not asked \"Replace catalog?\" about the team catalog made from its own", w.offered, []);
    api.offerFromListing([GREW], api.storedCatalog(), new Set());
    chk("CONTROL: without the check's ids the same listing offers it as a new edition of the author's own", w.offered, ["Gift orders.ec"]);
    /* old records of the mechanism are read by nothing */
    w = author(); api = build(oSrc, w);
    const plain = line(api, w, ME, listFor(ME), [ROW]);
    w.kv.set("eAsidePersonal", JSON.stringify({ "mine-0": { id: "mine-0", catalog: { id: "mine-0", cards: [] } } }));
    w.kv.set("eAdoptedSeen", JSON.stringify({ "team-1": { at: 1, done: false } }));
    chk("old set-aside and seen records change nothing: the same line, and nothing on the page", [line(api, w, ME, listFor(ME), [ROW]), w.shown], [plain, 0]);
    /* the Library's panels */
    const top = (html, team, on) => ({ html, team, on: !!on });
    /* MOVED with the removal of the set-aside rows: the sentence was "the Library's panels: Team catalogs and Personal catalogs, set-aside
       rows under Personal after the files, desks alone at the foot, the catalog in use first in its panel". */
    /* MOVED with the Private hints (no telling beforehand): beside the Private marks, a panel with a Sharing column says what Private does; the
       Personal panel's own sentence gives way to them. */
    const HINTS = "<small class=\"ec-privhint\">Private hides this catalog from the team leader.</small><small class=\"ec-privhint\">Otherwise the team leader sees its name and whether it is in use, and can take a copy without asking.</small>";
    const pn = (word, said, share, rows) => "<section class=\"sx-card ec-pn\" data-ec-panel=\"" + word + "\"><div class=\"ec-group\">"
      + "<button type=\"button\" class=\"ec-tw\" aria-expanded=\"true\" aria-label=\"" + word + "\"></button><span>" + word + "</span>"
      + (share && word === "Personal catalogs" ? "" : "<small>" + said + "</small>") + (share && word !== "Team catalogs" ? HINTS : "")
      + "</div><div class=\"ec-body\">" + rows.join("") + "</div></section>";
    const TEAM_SAID = htmlEsc("Jan Kowalski's team: everyone on the team works from the same revision."), OWN_SAID = "Your own; one marked Private is never sent to the team.";
    chk("the Library's panels: Team catalogs and Personal catalogs, desks alone at the foot, the catalog in use first in its panel", api.ecGroupedRows(
      [top("T1", true), top("P1", false), top("T2", true, true)], [["d1"], [], []], ["alone"], true, true),
      [pn("Team catalogs", TEAM_SAID, true, ["T2", "T1", "d1"]), pn("Personal catalogs", OWN_SAID, true, ["P1", "alone"])]);
    chk("with nothing adopted and no team the list is one Catalogs panel, its Private words there only where a row is the team's", [
      api.ecGroupedRows([top("T1", true), top("P1", false)], [["d1"], []], ["alone"], false),
      api.ecGroupedRows([top("P1", false), top("P2", false, true)], [[], []], [], false), api.ecGroupedRows([], [], [], false)],
      [[pn("Catalogs", "The catalog in use, and the others this desk holds.", true, ["T1", "d1", "P1", "alone"])],
       [pn("Catalogs", "The catalog in use, and the others this desk holds.", false, ["P2", "P1"])], []]);
    }
  };
  /* A leg that throws is a leg that failed, named by what it threw. */
  const runAll = oSrc => { try { return run(oSrc); } catch (e) { return [["the adopted legs ran through", e.message, "ran"]]; } };
  const real = runAll(offerSrc);
  real.forEach(([l, g, want]) => { if (g === want) PASS++; else { FAIL++; console.error("  FAIL adopted catalog " + l + "\n       got  " + g + "\n       want " + want); } });
  /* A Reset clears the old records: nothing keeps them past it, in the app's Reset or in the boot guard's. */
  const stSrc = fs.readFileSync(path.join(E.ROOT, "src", "modules", "storage.js"), "utf8");
  const tplSrc = fs.readFileSync(path.join(E.ROOT, "src", "template.html"), "utf8");
  const desk = { map: { eAsidePersonal: "{}", eAdoptedSeen: "{}", "eab12~Pack": "{}", eTheme: "dark" } };
  const resetOwn = { E_DESK: desk, deskSave: () => true, eDeskOwed: new Set() };
  const resetScope = new Proxy({}, { has: (o, k) => typeof k === "string",
    get: (o, k) => k === Symbol.unscopables ? undefined : k in resetOwn ? resetOwn[k] : k in globalThis ? globalThis[k] : () => undefined, set: (o, k, v) => { resetOwn[k] = v; return true; } });
  let ownLayer = null;
  try {
    new Function("scope", "with(scope){\n" + ["const E_KEY_RE=", "const E_KEPT_KEY=", "function eResetKey(", "function eResetClear("].map(d => extractDecl(stSrc, d)).join("\n") + "\nreturn eResetClear;\n}")(resetScope)();
    ownLayer = new Function(extractDecl(tplSrc, "function ownLayer(") + "\nreturn ownLayer;")();
  } catch (e) { eq("the Reset's two halves slice", e.message, "sliced"); }
  eq("a Reset clears the old set-aside and seen records and keeps the person's own layer, in the app's Reset and the boot guard's",
    [Object.keys(desk.map).sort(), !!ownLayer && ["eAsidePersonal", "eAdoptedSeen", "eab12~Pack"].map(ownLayer)], [["eab12~Pack"], [false, false, true]]);
  if (process.env.ETIUDA_PLANTS === "off") { console.log("  SKIP  lifting plant:adopted-original, the adopted legs must go red"); return; }
  [["plant:adopted-original", /const o=own\.find\(x=>hashOf\(x\.fileId\)===a\.original\); \/\* plant:adopted-original \*\//, "const o=own[0];"]].forEach(([name, re, to]) => {
    if (!re.test(offerSrc)) { eq("the " + name + " marker is in its source", false, true); return; }
    const reds = runAll(offerSrc.replace(re, to)).filter(([, g, want]) => g !== want).map(([l]) => l);
    console.log("  " + name + " lifted, red: " + reds.join("; "));
    eq("lifting " + name + " turns the adopted legs red", reds.length > 0, true);
  });
}

/* THE LIBRARY'S HEADING NAMES THE FILE THE TOP BAR NAMES, never the name a stored copy still carries inside it, as
   a desk's store written before the name left the format does. The tab's heading is sliced out of manage.js and run
   in a scope where every free name it might read answers with that stored copy, name and all. */
function libraryHeadTests() {
  const src = fs.readFileSync(path.join(E.ROOT, "src", "modules", "manage.js"), "utf8");
  const fileSrc = fs.readFileSync(path.join(E.ROOT, "src", "modules", "catalog-file.js"), "utf8");
  const held = { name: "Invented shop", id: "invented-shop", cards: [1] };
  const anyHeld = () => held;
  Object.defineProperty(anyHeld, "name", { value: held.name });
  const marker = "function libraryHeadHtml(";
  const ns = {}, world = { file: "" };
  const own = { storedCatalog: () => held, catalogLoaded: () => true, nsGet: k => (k in ns ? ns[k] : null),
    eLoadedCatalogFile: () => world.file, esc: x => String(x), t: x => x };
  /* A read through the global object is a read of the same scope, the way a page's window is its globals: without
     this, `globalThis` resolved to Node's own and `window` to a bare function, so a guarded read such as
     `(window.storedCatalog && window.storedCatalog()).name` found nothing and fell back to the file, green (board 817).
     `top`, `parent`, `frames` and `document.defaultView` are the same object in a page, so they answer the same (a guarded
     read through `top` or `document.defaultView` stayed green in the first read). */
  own.window = own.globalThis = own.self = own.top = own.parent = own.frames = new Proxy({}, { get: (o, k) => scope[k], has: () => true });
  own.document = new Proxy(anyHeld, { get: (o, k) => k === "defaultView" ? own.window : o[k] });
  const scope = new Proxy({}, {
    has: (o, k) => typeof k === "string",
    get: (o, k) => k === Symbol.unscopables ? undefined : k in own ? own[k] : k in globalThis ? globalThis[k] : anyHeld,
    set: (o, k, v) => { own[k] = v; return true; }
  });
  let open = null;
  try {
    if (src.split(marker).length !== 2) throw new Error("the Library's heading is not there exactly once");
    open = new Function("scope", "with(scope){\n" + extractDecl(fileSrc, "function catalogFileName(") + "\n"
      + extractDecl(src, marker) + "\nreturn libraryHeadHtml;\n}")(scope);
  } catch (e) { eq("manage.js carries the Library's heading", e.message, "sliced"); return; }
  const head = (from, file) => {
    Object.keys(ns).forEach(k => { delete ns[k]; });
    if (from != null) ns.CatalogFrom = from;
    world.file = file;
    let html = "";
    try { html = String(open()); } catch (e) { return "threw " + e.message; }
    const m = /<span class="screen-name"[^>]*>([^<]*)<\/span>/.exec(html);
    return m ? m[1] : "";
  };
  eq("the Library's heading names the file the catalog was loaded from, as the top bar does, and never the name a stored copy carries inside it",
    [head("team.ec", "team.ec"), head("Spring team.ec", ""), head(null, "team.ec"), head("", "")],
    ["team.ec", "Spring team.ec", "team.ec", ""]);
}

/* Section 2.5 of the specification and the body rules of 2.6, driven over the reader that
   enforces them. Extracted rather than run through the whole engine, because what is being
   asserted is a refusal and its wording. */
function v2Fns(src = sourceText()) {
  const decls = [
    "const V2_FORMAT=", "const DEFAULT_LANGS=",
    "function v2Str(", "function v2Codes(", "function isV2(",
    "function v2Canonical(", "function v2ContentHash(",
    "function v2SigFold(", "function v2SignedBytes(",
    "const V2_ID_RE=", "const V2_SHAPES=", "const V2_MARKER_RE=", "function v2BracketLines(",
    "const V2_GREET_PARTS=", "function v2BodyProblems(", "const V2_LANG_RE=", "function v2LangProblems(",
    "const V2_SHA_RE=", "function v2Missing(", "function v2FlagProblem(", "function v2NextProblems(",
    "function v2HeaderProblems(", "function v2VarProblems(", "function v2Problems(", "function v2ScenarioForm(",
    "const V2_CARD_NAMED=", "const V2_HEAD_NAMED=", "function v2Copy(", "function v2Put(",
    "function v2Extra(", "function v2Restore(", "function v2ChangedAt(",
    "const CARD_KEY=", "const REQ_KEY=", "const V2_RUNTIME_FIELD=", "function v2ColKey(",
    "const CAT_LABEL_KEY=", "function v2CatKey(",
    "const CONTENT_LANGS=", "const BUILT_IN_LANGS=", "function catalogLangs(", "const INTENT_FIELD_KEY=", "function langColumn(",
    "function intentFieldKey(", "function catalogIntentCount(",
    "function v2Mark(", "function v2Unmark(", "function v2AltLabel(", "function v2PartText(",
    "function catalogToV2(",
    "function catalogFromV2(",
  ].map(m => extractDecl(src, m)).join("\n");
  return new Function(decls + "\nreturn {isV2,v2Problems,v2ContentHash,v2SignedBytes,v2Canonical,catalogToV2,catalogFromV2,catalogIntentCount,v2Unmark,v2Mark,v2AltLabel,v2PartText,v2ColKey,v2CatKey,CARD_KEY,REQ_KEY};")();
}
function v2ValidationTests() {
  const V = v2Fns();
  const base = () => ({
    format: 2, kind: "etiuda-catalog", id: "toy-shop", name: "Toy shop", rev: 1,
    langs: [{ code: "en", label: "EN" }, { code: "pl", label: "PL" }],
    tags: [{ id: "t-open", kind: "shelf", label: { en: "Open" } },
           { id: "t-a-lamp", kind: "request", clause: { en: "a lamp", pl: "lampa" } }],
    cards: [{ id: "c-hello", shelf: "t-open", bodyShape: "plain",
              title: { en: "Hello" }, body: { en: "Hello there." }, requests: ["t-a-lamp"] }]
  });
  const bent = (f) => { const c = base(); f(c); return V.v2Problems(c); };
  const first = (f) => (bent(f)[0] || "none");

  eq("v2 a sound catalog has nothing to report", V.v2Problems(base()), []);
  eq("v2 a missing id is named", first(c => { delete c.id; }).slice(0, 11), "id: absent,");
  eq("v2 a malformed id is named", first(c => { c.id = "A"; }).slice(0, 14), "id: malformed,");
  eq("v2 a missing rev is named", first(c => { delete c.rev; }), "rev: absent, wanted the catalog's rev, a number from 0");
  eq("v2 a twice-claimed tag id is named",
     first(c => c.tags.push({ id: "t-open", kind: "shelf", label: { en: "Again" } })),
     "tag t-open: the id is claimed twice");
  eq("v2 a twice-claimed card id is named",
     first(c => c.cards.push(Object.assign({}, c.cards[0]))),
     "card c-hello: the id is claimed twice");
  eq("v2 a shelf naming no tag is named",
     first(c => { c.cards[0].shelf = "t-nowhere"; }), "card c-hello: shelf t-nowhere names no tag");
  eq("v2 a shelf that is a request is named",
     first(c => { c.cards[0].shelf = "t-a-lamp"; }), "card c-hello: shelf t-a-lamp is a request");
  eq("v2 a request link naming no tag is named",
     first(c => { c.cards[0].requests = ["t-ghost"]; }),
     "card c-hello: requests names t-ghost, which is no tag");
  eq("v2 a request link naming a shelf is named",
     first(c => { c.cards[0].requests = ["t-open"]; }),
     "card c-hello: requests names t-open, a shelf");
  eq("v2 a scenario with neither form in the primary is named",
     first(c => { delete c.tags[1].clause.en; }), "tag t-a-lamp (en): Write the nominative or the instrumental");
  const nomOnly = c => { delete c.tags[1].clause.en; c.tags[1].topic = { en: "Lamp" }; };
  eq("v2 a nominative-only scenario is read whatever minEngine the file names",
     ["", "2.0.0", "2.3.0"].map(minEngine => first(c => { nomOnly(c); c.minEngine = minEngine; })),
     ["none", "none", "none"]);
  const nominal = base(); nomOnly(nominal); nominal.minEngine = "2.0.0";
  const loaded = V.catalogFromV2(nominal);
  const exported = V.catalogToV2(loaded);
  eq("v2 a nominative-only scenario imports, is counted by the desk, and exports with its identity and the file's own minEngine",
     [V.catalogIntentCount(loaded), exported.tags[1].id, exported.tags[1].topic, exported.minEngine],
     [1, "t-a-lamp", { en: "Lamp" }, "2.0.0"]);
  const lift = (tag, replacement = "") => v2Fns(sourceText().split("\n")
    .map(line => line.includes("/* plant:" + tag + " */") ? replacement : line).join("\n"));
  if (process.env.ETIUDA_PLANTS === "off") {
    console.log("  SKIP  lifting plant:v2-keep-scenario-row breaks round-trip compatibility");
  } else {
    const withoutRow = lift("v2-keep-scenario-row", "      if(col.some(v=>v)) intents[key]=col;");
    eq("lifting v2-keep-scenario-row loses the nominative-only scenario from the desk's count",
       withoutRow.catalogIntentCount(withoutRow.catalogFromV2(nominal)), 0);
  }
  if (process.env.ETIUDA_PLANTS === "off") console.log("  SKIP  lifting plant:v2-scenario-form accepts a malformed scenario");
  else {
    const c = base(); delete c.tags[1].clause.en;
    eq("lifting v2-scenario-form accepts the malformed scenario", lift("v2-scenario-form").v2Problems(c), []);
  }
  /* The primary is langs[0], so the same file read with pl first refuses a different card. */
  eq("v2 the primary is the first declared language, not English",
     first(c => { c.langs = [{ code: "pl" }, { code: "en" }]; }),
     "card c-hello: no title in pl, the primary language");
  eq("v2 a card with no title in the primary is named",
     first(c => { delete c.cards[0].title.en; }), "card c-hello: no title in en, the primary language");
  eq("v2 a card with no body in the primary is named",
     first(c => { c.cards[0].body = { pl: "Dzien dobry." }; }).slice(0, 26), "card c-hello: no body in e");

  /* THE LANGUAGES, AND THE TWO TABLES THAT FOLLOW THEM. Since board 646 every code is read -
     the column is derived where the tables name none - so what is refused here is a code that
     cannot be a key at all. Having no GRAMMAR for a code is a notice, not a refusal, and the
     legs for the difference are in langAgnosticTests. */
  eq("v2 a catalog declaring no languages is named",
     first(c => { delete c.langs; }).slice(0, 13), "langs: absent");
  eq("v2 a language this build has no table for is READ rather than refused",
     V.v2Problems((() => { const c = base(); c.langs = [{ code: "en" }, { code: "sv" }];
       c.cards[0].title.sv = "Hej"; c.cards[0].body.sv = "Hej da."; return c; })()), []);
  eq("v2 a code that cannot be a key is named",
     first(c => { c.langs = [{ code: "en" }, { code: "s v" }]; }),
     'langs: "s v" is not usable as a language code, wanted a-z, then any hyphened parts of a-z'
     + ' and 0-9, as "en" or "pt-br"');
  eq("v2 a language declared twice is named",
     first(c => { c.langs = [{ code: "en" }, { code: "en" }]; }), "langs: en is declared twice");
  eq("v2 an entry with no code is named",
     first(c => { c.langs = [{ code: "en" }, { label: "PL" }]; }), "langs: an entry with no code");
  eq("v2 a sound greeting has nothing to report",
     bent(c => { c.greet = { en: ["a", "b", "c"] }; }), []);
  eq("v2 a greeting that does not cover the three parts of the day is named",
     first(c => { c.greet = { en: ["a", "b"] }; }),
     "greet.en: wanted 3 phrases, morning, afternoon and evening");
  eq("v2 a greeting with a blank phrase is named",
     first(c => { c.greet = { en: ["a", "", "c"] }; }).slice(0, 9), "greet.en:");
  eq("v2 a greeting in a language the catalog does not speak is named",
     first(c => { c.greet = { sv: ["a", "b", "c"] }; }),
     "greet.sv: a language this catalog does not declare");
  eq("v2 a sound stop list has nothing to report",
     bent(c => { c.stop = { pl: ["oraz"] }; }), []);
  eq("v2 a stop list that is not a list is named",
     first(c => { c.stop = { pl: "oraz" }; }), "stop.pl: not a list of words");
  eq("v2 a stop list in a language the catalog does not speak is named",
     first(c => { c.stop = { sv: ["dock"] }; }),
     "stop.sv: a language this catalog does not declare");

  // 2.6, the body rules
  eq("v2 an absent bodyShape is named",
     first(c => { delete c.cards[0].bodyShape; }), "card c-hello: bodyShape absent");
  eq("v2 an unknown bodyShape is named",
     first(c => { c.cards[0].bodyShape = "list"; }),
     'card c-hello: bodyShape "list" is not plain, steps or alts');
  eq("v2 plain with a marker in it is named",
     first(c => { c.cards[0].body.en = "[step]\nOne."; }),
     "card c-hello (en): bodyShape is plain and the body carries 1 marker(s)");
  eq("v2 a shaped body that does not open with a marker is named",
     first(c => { c.cards[0].bodyShape = "steps"; c.cards[0].body.en = "One.\n\n[step]\nTwo."; }),
     "card c-hello (en): bodyShape is steps and the body does not open with a marker");
  eq("v2 a shape disagreeing with the opening marker is named",
     first(c => { c.cards[0].bodyShape = "steps"; c.cards[0].body.en = "[alt]\nOne."; }),
     "card c-hello (en): bodyShape is steps and the body opens with [alt]");
  /* Only a marker's own shape divides a body: any other line in brackets is text, counted as no block and kept as typed. */
  const bracketed = base();
  bracketed.cards[0].bodyShape = "steps";
  bracketed.cards[0].body = { en: "[step]\nOne.\n[Order number]\n\n[step]\nTwo.", pl: "[step]\nRaz.\n\n[step]\nDwa." };
  eq("v2 a line in brackets that is no marker is text: nothing to report, and the same words after a reading and a writing",
     [V.v2Problems(bracketed), V.catalogFromV2(bracketed).cards[0].en, V.catalogToV2(V.catalogFromV2(bracketed)).cards[0].body.en],
     [[], "One.\n[Order number]\n\nTwo.", bracketed.cards[0].body.en]);
  eq("v2 and in a plain body too",
     bent(c => { c.cards[0].body.en = "Hello.\n[Order number]\nBye."; }), []);
  eq("v2 and it opens no shaped body",
     first(c => { c.cards[0].bodyShape = "steps"; c.cards[0].body.en = "[Order number]\n[step]\nOne."; }),
     "card c-hello (en): bodyShape is steps and the body does not open with a marker");
  eq("v2 a labelled step is named",
     first(c => { c.cards[0].bodyShape = "steps"; c.cards[0].body.en = "[step: first]\nOne."; }),
     "card c-hello (en): [step: first] labels a step, and only an alternative takes a label");
  eq("v2 an alternative may carry a label",
     bent(c => { c.cards[0].bodyShape = "alts"; c.cards[0].body.en = "[alt: gentle]\nOne.\n\n[alt]\nTwo."; }), []);
  /* Spec 2.6: the label reaches the runtime and the file, and a bare [alt] is unchanged. */
  const labelled = base();
  labelled.cards[0].bodyShape = "alts";
  labelled.cards[0].body.en = "[alt: by post]\nOne.\n\n[alt]\nTwo.";
  eq("v2 a labelled alternative has nothing to report", V.v2Problems(labelled), []);
  const loadedLab = V.catalogFromV2(labelled);
  eq("v2Unmark keeps the label where the alternative body can see it",
     loadedLab.cards[0].en, "[alt: by post]\nOne.\n\nTwo.");
  eq("and the copyable text does not carry the marker",
     V.v2PartText("[alt: by post]\nOne."), "One.");
  eq("and the copy control reads the label", V.v2AltLabel("[alt: by post]\nOne."), "by post");
  eq("catalogToV2 writes the labelled marker back",
     V.catalogToV2(loadedLab).cards[0].body.en, "[alt: by post]\nOne.\n\n[alt]\nTwo.");
  const bareAlt = base();
  bareAlt.cards[0].bodyShape = "alts";
  bareAlt.cards[0].body.en = "[alt]\nOne.\n\n[alt]\nTwo.";
  const loadedBare = V.catalogFromV2(bareAlt);
  eq("a bare alternative still drops the marker line", loadedBare.cards[0].en, "One.\n\nTwo.");
  eq("and writes a bare marker back",
     V.catalogToV2(loadedBare).cards[0].body.en, "[alt]\nOne.\n\n[alt]\nTwo.");
  /* A BLANK LINE TYPED AFTER A LABELLED MARKER. The desk splits a body on blank lines (parts() in
     card-model.js), so a label left on a block of its own became an alternative with no text. */
  const gapped = base();
  gapped.cards[0].bodyShape = "alts";
  gapped.cards[0].body.en = "[alt: by post]\n\nOne.\n\n[alt: by phone]\n  \n\nTwo.";
  eq("v2 a blank line after a labelled alternative has nothing to report", V.v2Problems(gapped), []);
  const loadedGap = V.catalogFromV2(gapped).cards[0].en;
  const deskParts = loadedGap.split(/\n\s*\n/).map(s => s.trim()).filter(Boolean);
  eq("and the desk reads two labelled alternatives, each with its text",
     [deskParts.map(V.v2PartText), deskParts.map(V.v2AltLabel)], [["One.", "Two."], ["by post", "by phone"]]);
  {
    const shellSrc = shellText(E.ROOT);
    const markerLine = shellSrc.split("\n").filter(l => l.indexOf("const EC_MARKER =") === 0);
    const ecBlocks = markerLine.length === 1
      ? new Function(markerLine[0] + "\n" + extractDecl(shellSrc, "function ecBlocks(") + "\nreturn ecBlocks;")()
      : null;
    eq("and the Library's count off the file agrees with the desk's",
       ecBlocks ? [ecBlocks(gapped.cards[0].body.en, "alts"), deskParts.length] : "no one EC_MARKER line in shell/main.js",
       [2, 2]);
  }
  const fmtSrc = fs.readFileSync(path.join(__dirname, "..", "tools", "catalog-v2", "format.mjs"), "utf8");
  const isMarkerLine = new Function(fmtSrc.replace(/\nexport \{[\s\S]*$/, "\nreturn isMarkerLine;"))();
  eq("isMarkerLine and v2Problems agree on [alt: by post]",
     [isMarkerLine("[alt: by post]"), V.v2Problems((() => { const c = base();
       c.cards[0].bodyShape = "alts"; c.cards[0].body.en = "[alt: by post]\nOne."; return c; })())],
     [true, []]);
  eq("isMarkerLine and v2Problems agree on [alt]",
     [isMarkerLine("[alt]"), V.v2Problems((() => { const c = base();
       c.cards[0].bodyShape = "alts"; c.cards[0].body.en = "[alt]\nOne."; return c; })())],
     [true, []]);
  eq("isMarkerLine and v2Problems agree [step: x] is a marker that labels a step",
     [isMarkerLine("[step: x]"), (V.v2Problems((() => { const c = base();
       c.cards[0].bodyShape = "steps"; c.cards[0].body.en = "[step: x]\nOne."; return c; })())[0] || "")
       .indexOf("not a marker") < 0],
     [true, true]);
  eq("v2 two languages disagreeing on block count is named",
     first(c => { c.cards[0].bodyShape = "steps";
                  c.cards[0].body.en = "[step]\nOne.\n\n[step]\nTwo.";
                  c.cards[0].body.pl = "[step]\nRaz."; }),
     "card c-hello (pl): 1 block(s) against 2 in en");
  eq("v2 a language the card does not carry is not compared",
     bent(c => { c.cards[0].bodyShape = "steps"; c.cards[0].body = { en: "[step]\nOne.\n\n[step]\nTwo." }; }), []);

  /* THE HASH IS THE ONE RULE WITH A SECOND IMPLEMENTATION, tools/catalog-v2/format.mjs, and a
     converter stamp this could not check would be a field that only looks like a guarantee.
     The constant was produced by that module over this exact object on 2026-09-14. */
  const stamped = { format: 2, kind: "etiuda-catalog", id: "toy-shop", rev: 1, cards: [] };
  eq("v2 the hash is the converter's, over one object", V.v2ContentHash(stamped), V2_HASH_FIXED);
  eq("v2 a hash that does not match the content is named",
     first(c => { c.hash = "djb2:0"; }), "hash: djb2:0 is not the hash of what the file holds");
  eq("v2 the file's own hash passes", bent(c => { c.hash = V.v2ContentHash(c); }), []);
  eq("v2 hash and sig do not hash themselves",
     V.v2ContentHash(Object.assign({ sig: "anything" }, stamped)), V2_HASH_FIXED);

  /* THE SIGNED BYTES, same canonical function the hash uses. Value off, alg and keyId on,
     hash off, keys sorted: a JSON round-trip or a key reorder must not move the signature. */
  const hexOf = u8 => Buffer.from(u8).toString("hex");
  const signedDoc = Object.assign({}, stamped, { sig: { alg: "Ed25519", keyId: "k1", value: "aa" } });
  const signedVal = Object.assign({}, stamped, { sig: { alg: "Ed25519", keyId: "k1", value: "bb" } });
  eq("v2 signed bytes ignore the signature value",
     hexOf(V.v2SignedBytes(signedDoc)), hexOf(V.v2SignedBytes(signedVal)));
  const algSwap = Object.assign({}, stamped, { sig: { alg: "RSA", keyId: "k1", value: "aa" } });
  eq("v2 signed bytes include the algorithm",
     hexOf(V.v2SignedBytes(signedDoc)) === hexOf(V.v2SignedBytes(algSwap)), false);
  const keySwap = Object.assign({}, stamped, { sig: { alg: "Ed25519", keyId: "k2", value: "aa" } });
  eq("v2 signed bytes include the key identifier",
     hexOf(V.v2SignedBytes(signedDoc)) === hexOf(V.v2SignedBytes(keySwap)), false);
  const reordered = { sig: signedDoc.sig, rev: 1, id: "toy-shop", kind: "etiuda-catalog",
                      format: 2, cards: [] };
  eq("v2 signed bytes survive a key reorder",
     hexOf(V.v2SignedBytes(signedDoc)), hexOf(V.v2SignedBytes(reordered)));
  eq("v2 signed bytes survive a JSON round-trip",
     hexOf(V.v2SignedBytes(signedDoc)),
     hexOf(V.v2SignedBytes(JSON.parse(JSON.stringify(signedDoc)))));
  const withHash = Object.assign({ hash: "djb2:dead" }, signedDoc);
  eq("v2 signed bytes ignore the hash stamp",
     hexOf(V.v2SignedBytes(signedDoc)), hexOf(V.v2SignedBytes(withHash)));
  eq("the harness test public key is 32-byte hex",
     /V2_HARNESS_TEST_PUB="[0-9a-f]{64}"/.test(sourceText()), true);

  /* THE EXPORT SIDE, section 5. The object catalogToV2 is handed is the format 1 runtime
     shape currentCatalog() builds, so these are spelled the way that function spells them. */
  const runtime = (extra) => Object.assign({
    format: 1, kind: "playbook-catalog", name: "Toy shop",
    categories: { "t-open": "Open" }, icons: {}, colors: {},
    intents: { en: ["a lamp"], pl: ["lampa"] },
    cards: [{ id: "c-hello", c: "t-open", t: "Hello", en: "Hello there.", intents: [0] }]
  }, extra || {});

  const mine = V.catalogToV2(runtime());
  eq("export of a catalog with no origin carries no modified flag", mine.modified, undefined);
  eq("export of a catalog with no origin leaves rev at 1", mine.rev, 1);
  const theirs = V.catalogToV2(runtime({ id: "toy-shop", rev: 7 }));
  eq("export of someone else's catalog says modified", theirs.modified, true);
  eq("and does not bump their rev", theirs.rev, 7);
  eq("and keeps their id, which is the personal layer's namespace", theirs.id, "toy-shop");
  /* The hash is over the finished payload, the modified flag included, so an exported file
     carries a hash of itself as written rather than of what it was before the stamp. */
  eq("the export stamps a hash of what it wrote",
     theirs.hash === V.v2ContentHash(theirs) && /^djb2:/.test(theirs.hash), true);
  eq("a bent export no longer matches its own hash",
     V.v2ContentHash(Object.assign({}, theirs, { name: "Bent" })) === theirs.hash, false);
  /* An export this engine would refuse to read back is the failure worth catching: the
     validator and the writer are two halves of one contract and nothing else compares them. */
  eq("an export passes the loader's own validation", V.v2Problems(theirs), []);

  /* THE REQUEST IDS. A request used to be renamed by every export, because the runtime links one
     by position and had no room for its id; a link stayed true and the id did not, so two desks
     exporting one catalog produced two files whose tags agreed about nothing. */
  const named = V.catalogToV2(runtime({ id: "toy-shop", intentIds: ["t-a-lamp"] }));
  eq("a request keeps the id it arrived with",
     named.tags.filter(t => t.kind === "request").map(t => t.id), ["t-a-lamp"]);
  eq("and the card's link still names it",
     named.cards[0].requests, ["t-a-lamp"]);
  const mixed = V.catalogToV2(runtime({ id: "toy-shop",
    intents: { en: ["a lamp", "a shade"], pl: ["lampa", "abazur"] },
    intentIds: ["t-a-lamp"] }));
  eq("an intent added at this desk takes a positional id",
     mixed.tags.filter(t => t.kind === "request").map(t => t.id), ["t-a-lamp", "t-r1"]);
  /* A minted id colliding with a declared one is a load error, so it steps along rather than
     merging two requests into one tag. */
  const clash = V.catalogToV2(runtime({ id: "toy-shop",
    intents: { en: ["a lamp", "a shade"], pl: ["lampa", "abazur"] },
    intentIds: ["t-r1"] }));
  eq("a minted id steps past one already claimed",
     clash.tags.filter(t => t.kind === "request").map(t => t.id), ["t-r1", "t-r2"]);
  eq("and the export still passes validation", V.v2Problems(clash), []);

  /* The greeting and the stop list leave in an export exactly as they arrived: they are the
     catalog author's words, and the modules honouring them hold them in the shape they use
     them in rather than the shape they came in. */
  const spoken = { greet: { en: ["Hi", "Hi there", "Evening"] }, stop: { pl: ["oraz"] } };
  const back = V.catalogToV2(runtime(Object.assign({ id: "toy-shop" }, spoken)));
  eq("an export gives the greeting back", back.greet, spoken.greet);
  eq("and the stop list", back.stop, spoken.stop);
  eq("and the file it wrote passes the loader's validation", V.v2Problems(back), []);
}

/* THE FORMAT PASS (board 834): the card fields retired, next and commits, the header fields notes,
   grew and desk, and a field this build does not name, which is carried whole. Each rule gives its
   line, and the carrying is held by a round trip over one file that holds every one of them. */
function formatPassTests() {
  const V = v2Fns();
  const HEX = c => c.repeat(64);
  const sound = () => ({
    format: 2, kind: "etiuda-catalog", id: "toy-shop", rev: 3,
    langs: [{ code: "en", label: "EN" }, { code: "pl", label: "PL" }],
    tags: [{ id: "t-open", kind: "shelf", label: { en: "Open" } }],
    cards: [{ id: "c-one", shelf: "t-open", bodyShape: "plain", title: { en: "One" }, body: { en: "One." } },
            { id: "c-two", shelf: "t-open", bodyShape: "plain", title: { en: "Two" }, body: { en: "Two." } }]
  });
  const bent = f => { const c = sound(); f(c); return V.v2Problems(c); };
  const first = f => (bent(f)[0] || "none");
  const rich = () => Object.assign(sound(), {
    notes: { en: "A note.", pl: "Uwaga." },
    grew: { id: "toy-shop", rev: 2, sha: "sha256:" + HEX("a") },
    desk: { id: "k-0123456789abcdef", name: "Ala", key: HEX("b"), box: HEX("c") },
    futureHeader: { list: [1, 2], text: "kept" }
  });
  const full = () => {
    const c = rich();
    Object.assign(c.cards[0], { retired: true, commits: true, next: [{ to: "c-two", label: "later" }],
      futureCard: { a: [1, { b: 2 }] } });
    return c;
  };
  const NOT_TABLE = "notes: not a table of text by language";

  eq("834a a catalog holding every new field has nothing to report", V.v2Problems(full()), []);
  eq("834b a catalog holding none of them has nothing to report", V.v2Problems(sound()), []);

  // The card rules.
  eq("834c retired: false is named, since the flag is true or absent",
     first(c => { c.cards[0].retired = false; }), "card c-one: retired is false, wanted true or absent");
  eq("834d retired: anything but true is named, null and a word among them",
     [null, "yes", 1].map(v => first(c => { c.cards[0].retired = v; })),
     ["null", "\"yes\"", "1"].map(v => "card c-one: retired is " + v + ", wanted true or absent"));
  eq("834e commits: false is named", first(c => { c.cards[1].commits = false; }),
     "card c-two: commits is false, wanted true or absent");
  eq("834f next: a value that is not a list is named",
     first(c => { c.cards[0].next = "c-two"; }), "card c-one: next is not a list");
  eq("834g next: an entry with no usable to is named",
     [{}, "c-two", { to: 7 }, null].map(e => first(c => { c.cards[0].next = [e]; })),
     [1, 2, 3, 4].map(() => "card c-one: next[0] is not an entry with a to"));
  eq("834h next: a card the file does not hold is named, and a link to a card LATER in the file is not one",
     [first(c => { c.cards[0].next = [{ to: "c-gone" }]; }),
      bent(c => { c.cards[0].next = [{ to: "c-two" }]; })],
     ["card c-one: next[0] names c-gone, which is no card", []]);
  eq("834i next: the card itself is named", first(c => { c.cards[0].next = [{ to: "c-one" }]; }),
     "card c-one: next[0] names the card itself");
  eq("834j next: a card named twice is named once, at the second entry",
     bent(c => { c.cards[0].next = [{ to: "c-two" }, { to: "c-two" }]; }),
     ["card c-one: next[1] names c-two a second time"]);
  eq("834k next: a name an object inherits is no card",
     first(c => { c.cards[0].next = [{ to: "constructor" }]; }),
     "card c-one: next[0] names constructor, which is no card");

  // The header rules.
  eq("834l notes: a value that is not a table is named",
     [null, "text", ["a"]].map(v => first(c => { c.notes = v; })), [NOT_TABLE, NOT_TABLE, NOT_TABLE]);
  eq("834m notes: a language the catalog does not declare, and a value that is not text, are named",
     [first(c => { c.notes = { sv: "Hej" }; }), first(c => { c.notes = { en: 3 }; })],
     ["notes.sv: a language this catalog does not declare", "notes.en: not text"]);
  eq("834n grew: each part is named when it is wrong, and so is a value that is no entry",
     [first(c => { c.grew = { id: "A", rev: 1, sha: "sha256:" + HEX("a") }; }),
      first(c => { c.grew = { id: "toy-shop", rev: "1", sha: "sha256:" + HEX("a") }; }),
      first(c => { c.grew = { id: "toy-shop", rev: 1, sha: HEX("a") }; }),
      first(c => { c.grew = { id: "toy-shop", rev: 1, sha: "sha256:" + HEX("A") }; }),
      first(c => { c.grew = "toy-shop"; }),
      first(c => { c.grew = { id: "toy-shop", rev: -1, sha: "sha256:" + HEX("a") }; }),
      first(c => { c.grew = { id: "toy-shop", rev: JSON.parse("1e400"), sha: "sha256:" + HEX("a") }; })],
     ["grew.id: malformed, wanted the id of the catalog it grew from",
      "grew.rev: malformed, wanted the rev it grew from",
      "grew.sha: malformed, wanted sha256: and 64 lower-case hex characters",
      "grew.sha: malformed, wanted sha256: and 64 lower-case hex characters",
      "grew: not an entry",
      "grew.rev: malformed, wanted the rev it grew from",
      "grew.rev: malformed, wanted the rev it grew from"]);
  eq("834o grew: a part left out is absent, not malformed",
     first(c => { c.grew = { rev: 1, sha: "sha256:" + HEX("a") }; }),
     "grew.id: absent, wanted the id of the catalog it grew from");
  eq("834p desk: the id, the key, the box and the name are each named when wrong",
     [first(c => { c.desk = { id: "k-0123", name: "Ala", key: HEX("b"), box: HEX("c") }; }),
      first(c => { c.desk = { id: "x-0123456789abcdef", name: "Ala", key: HEX("b"), box: HEX("c") }; }),
      first(c => { c.desk = { id: "k-0123456789abcdef", name: "Ala", key: HEX("b").slice(1), box: HEX("c") }; }),
      first(c => { c.desk = { id: "k-0123456789abcdef", name: "Ala", key: HEX("b") }; }),
      first(c => { c.desk = { id: "k-0123456789abcdef", name: 5, key: HEX("b"), box: HEX("c") }; }),
      first(c => { c.desk = { id: "k-0123456789abcdef0", name: "Ala", key: HEX("b"), box: HEX("c") }; })],
     ["desk.id: malformed, wanted k- and 16 lower-case hex characters",
      "desk.id: malformed, wanted k- and 16 lower-case hex characters",
      "desk.key: malformed, wanted 64 lower-case hex characters",
      "desk.box: absent, wanted 64 lower-case hex characters",
      "desk.name: not text",
      "desk.id: malformed, wanted k- and 16 lower-case hex characters"]);
  eq("834q desk: a desk with no name is sound, the name being what the agent typed and may be nothing",
     bent(c => { c.desk = { id: "k-0123456789abcdef", key: HEX("b"), box: HEX("c") }; }), []);

  /* THE CARRYING. One file holding every new field and one unknown field on a card and in the
     header goes through catalogFromV2 and back out through catalogToV2, and every one of them
     comes out as it went in. Compared through v2Canonical, which sorts keys, because JSON key
     order is no part of a catalog. */
  const canon = V.v2Canonical;
  const back = V.catalogToV2(V.catalogFromV2(full()));
  const was = full();
  eq("834r every new field and both unknown ones come back out of an export as they went in",
     [back.cards[0], back.notes, back.grew, back.desk, back.futureHeader].map(canon),
     [was.cards[0], was.notes, was.grew, was.desk, was.futureHeader].map(canon));
  eq("834s and the second card, which holds none of them, gains none",
     canon(back.cards[1]), canon({ id: "c-two", shelf: "t-open", bodyShape: "plain",
       title: { en: "Two" }, body: { en: "Two." } }));
  eq("834t and what was written reads back clean, the validator and the writer being one contract",
     V.v2Problems(back), []);
  eq("834u a key named __proto__ is carried as a key and does not become a prototype",
     (() => {
       const c = sound();
       c.cards[0] = JSON.parse(JSON.stringify(c.cards[0]).slice(0, -1) + ",\"__proto__\":{\"x\":1}}");
       const out = V.catalogToV2(V.catalogFromV2(c));
       return [Object.keys(out.cards[0]).indexOf("__proto__") > -1,
               Object.getPrototypeOf(out.cards[0]) === Object.prototype];
     })(), [true, true]);
  eq("834v a field this build NAMES is never written from the carried copy, the runtime holding it or not",
     (() => {
       const rt = V.catalogFromV2(sound());
       rt.cards[0].ext = { bodyShape: "steps", futureCard: 1, retired: true };
       rt.ext = { id: "other", rev: 99, futureHeader: 2 };
       const out = V.catalogToV2(rt);
       return [out.cards[0].bodyShape, out.cards[0].futureCard, out.cards[0].retired, out.id, out.rev,
               out.futureHeader];
     })(), ["plain", 1, null, "toy-shop", 3, 2]);
  /* A carried bag made by hand (through parseMacrosData or normaliseCatalog, never by catalogFromV2) may hold
     keys the build names. Written back unchecked they make a file this build refuses: three problems. */
  const handMade = V.catalogFromV2(sound());
  handMade.cards[0].ext = { next: [{ to: "c-gone" }], retired: false };
  handMade.ext = { notes: 5 };
  const handOut = V.catalogToV2(handMade);
  eq("834D an export of a hand-made carried bag holding named keys reads back clean, and writes none of them",
     [V.v2Problems(handOut), "next" in handOut.cards[0], "retired" in handOut.cards[0], "notes" in handOut],
     [[], false, false, false]);
  eq("834w a catalog's name stays gone, and hash, sig and modified are made fresh rather than carried",
     (() => {
       const c = rich(); c.name = "Old"; c.modified = false; c.sig = { alg: "Ed25519", keyId: "k", value: "aa" };
       const out = V.catalogToV2(V.catalogFromV2(c));
       return ["name" in out, out.modified, out.hash === V.v2ContentHash(out), "sig" in out];
     })(), [false, true, true, false]);

  /* A LINK AN EXPORT WOULD BREAK IS LEFT OUT, because the file it writes is read back by v2Problems:
     a card removed at this desk, a link to itself and a repeat each leave no entry behind. */
  const runtime = V.catalogFromV2(sound());
  runtime.cards[0].next = [{ to: "c-one" }, { to: "c-two" }, { to: "c-two" }, { to: "c-removed" }, { to: 4 }, null];
  const mended = V.catalogToV2(runtime);
  eq("834x an export drops a link to itself, a repeat, a card no longer there and an entry with no to",
     mended.cards[0].next, [{ to: "c-two" }]);
  eq("834y and the file it wrote passes the loader", V.v2Problems(mended), []);
  runtime.cards[0].next = [{ to: "c-removed" }];
  eq("834z CONTROL: where nothing is left the card carries no next at all, not an empty list",
     "next" in V.catalogToV2(runtime).cards[0], false);

  /* THE CONTROL THAT MATTERS MOST: a catalog holding none of them is written as it was before this
     pass, the same keys in the same order on the header and on a card. */
  const plain = V.catalogToV2(V.catalogFromV2(sound()));
  const keysOf = o => Object.keys(o).join(",");
  eq("834A CONTROL: a catalog with none of the new fields writes none of them, on the header or on a card",
     [keysOf(plain), keysOf(plain.cards[0])],
     ["format,kind,id,rev,langs,commentLang,tags,cards,modified,hash", "id,shelf,title,body,bodyShape"]);

  /* THE TWO SITES NO NODE LEG CAN CALL, held as text like the rest of the editor and the export. The
     custom entry is replaced whole by a save, so it takes the fields no editor writes from the entry
     it replaces BEFORE the sweep that deletes empty ones. An export is a new catalog, so it takes the
     notes and the carried fields from the origin and leaves grew and desk, which describe a file. */
  const src = codeDoc();       // comments blanked: a call kept in a comment is no call
  const editor = extractDecl(src, "function openCardEditor(");
  const call = /carryUnwritten\(entry,\s*isNew\s*\?\s*null\s*:\s*pack\.custom\.find\(/.exec(editor);
  const sweepAt = editor.indexOf("CARD_BOOL_FLAGS.forEach(f=>{ if(!entry[f])");
  eq("834B the custom entry carries the unwritten fields over from the entry it replaces, before the sweep",
     [!!call, !!call && sweepAt > call.index], [true, true]);
  const exporter = extractDecl(src, "function currentCatalog(");
  eq("834C an export takes notes and the carried fields from the origin, and not grew or desk",
     ["out.notes=origin.notes", "out.ext=origin.ext", "out.grew", "out.desk"].map(x => exporter.indexOf(x) > -1),
     [true, true, false, false]);
}

/* One export, through the modules the desk uses, of a small catalog invented here. The text
   the save would have written is parsed and handed to catalogFromV2, which is the reader. MOVED: the save is the
   host's dialog, stood in for around the export (tests/catalog-host.js). Was: the browser's showSaveFilePicker, stubbed. */
function deskMarkExported() {
  const cp = require("child_process");
  const script = [
    'process.removeAllListeners("warning");',
    'process.on("warning", () => {});',
    'import { pathToFileURL } from "node:url";',
    'import { join } from "node:path";',
    'import { createRequire } from "node:module";',
    'const root = process.env.DESK_MARK_ROOT;',
    'const CH = createRequire(join(root, "tests", "x.js"))("./catalog-host.js");',
    'const mod = (n) => pathToFileURL(join(root, "src", "modules", n)).href;',
    'const fake = () => new Proxy(function () {}, {',
    '  get: (t, k) => k === Symbol.toPrimitive ? () => "" : (k === "length" ? 0',
    '    : (["contains", "matches", "hasAttribute"].includes(k) ? () => false : fake())),',
    '  apply: () => fake(), set: () => true, has: () => true });',
    'let written = null;',
    'globalThis.window = { innerWidth: 1280, innerHeight: 800 };',
    'globalThis.innerHeight = 800;',
    'globalThis.getComputedStyle = () => fake();',
    'globalThis.requestAnimationFrame = (fn) => setTimeout(fn, 0);',
    'globalThis.document = new Proxy({}, { get: (t, k) => (k === "readyState" ? "complete" : fake()), set: () => true });',
    'const HK = await import(mod("hooks.js"));',
    '["rebuildCards", "render", "syncIntentOrder", "drawIntentRail", "syncFavouritesMeta", "syncSampleMark",',
    ' "drawPillsCore", "drawTabsCore"].forEach((k) => { HK.hooks[k] = () => {}; });',
    'const CT = await import(mod("catalog.js"));',
    'const ST = await import(mod("storage.js"));',
    'const PK = await import(mod("pack.js"));',
    'const AP = await import(mod("app-state.js"));',
    'const DM = await import(mod("dom.js"));',
    'DM.grabDom();',
    'const CF = await import(mod("catalog-file.js"));',
    'const V2 = await import(mod("catalog-v2.js"));',
    'function base() {',
    '  return {',
    '    format: 2, kind: "etiuda-catalog", id: "toy-shop", rev: 1,',
    '    langs: [{ code: "en", label: "EN" }],',
    '    tags: [{ id: "t-open", kind: "shelf", label: { en: "Open" } }],',
    '    cards: [{ id: "c-hello", shelf: "t-open", bodyShape: "plain",',
    '      title: { en: "Hello" }, body: { en: "Hello there." } }]',
    '  };',
    '}',
    'async function wordOf(extra) {',
    '  const doc = Object.assign(base(), extra);',
    '  const cat = CT.parseCatalogFile(JSON.stringify(doc));',
    '  ST.lsSet(CT.E_CATALOG_STORE, JSON.stringify(cat), true);',
    '  CT.eApplyCatalog(cat);',
    '  PK.resetPack();',
    '  PK.pack.baseCards = JSON.parse(JSON.stringify(cat.cards));',
    '  AP.setCards(cat.cards.slice());',
    '  written = null;',
    '  CH.installCatalogHost({ saveAs: "out.ec" });',
    '  try { await CF.exportCatalog(); written = globalThis.window.__catalogHost.saved.pop() || null; }',
    '  finally { CH.removeCatalogHost(); }',
    '  if (written == null) return "unwritten";',
    '  const file = JSON.parse(written);',
    '  const back = V2.catalogFromV2(file);',
    '  return back && back.evaluation ? back.evaluation : null;',
    '}',
    'const out = {',
    '  evaluation: await wordOf({ evaluation: "evaluation" }),',
    '  newer: await wordOf({ evaluation: "newer" }),',
    '  sample: await wordOf({ sample: true })',
    '};',
    'process.stdout.write(JSON.stringify(out));'
  ].join("\n");
  const r = cp.spawnSync(process.execPath, ["--input-type=module", "-"], {
    input: script, encoding: "utf8", cwd: E.ROOT, timeout: 60000, windowsHide: true,
    env: Object.assign({}, process.env, { DESK_MARK_ROOT: E.ROOT })
  });
  if (r.status !== 0) return "export threw: " + String((r.stderr || "") + (r.error || "")).trim().slice(0, 500);
  const line = String(r.stdout || "").trim().split(/\r?\n/).filter(Boolean).pop();
  try { return JSON.parse(line); }
  catch (e) { return "export said: " + String(r.stdout || "").slice(0, 200); }
}

/* The published mark: a field on the catalog, a bubble that names which case it is and points
   the way to that catalog, and a sample stamp that still shows and clears exactly as it did. */
function deskMarkTests() {
  const EN_EVAL_LEAD = "Evaluation copy published without a licence.";
  const EN_EVAL_BODY = "Ask the team leader for a licensed revision.";
  const PL_EVAL_LEAD = "Egzemplarz próbny opublikowany bez licencji.";
  const PL_EVAL_BODY = "Należy poprosić lidera zespołu o wersję katalogu objętą licencją.";
  const EN_NEWER_LEAD = "Published from a Studio version its licence does not cover.";
  const EN_NEWER_BODY = "Ask the team leader for a licensed revision.";
  const PL_NEWER_LEAD = "Opublikowano w wersji Studia, której licencja nie obejmuje.";
  const PL_NEWER_BODY = "Należy poprosić lidera zespołu o wersję katalogu objętą licencją.";
  const EN_EVAL = EN_EVAL_LEAD + " " + EN_EVAL_BODY;
  const PL_EVAL = PL_EVAL_LEAD + " " + PL_EVAL_BODY;
  const EN_NEWER = EN_NEWER_LEAD + " " + EN_NEWER_BODY;
  const PL_NEWER = PL_NEWER_LEAD + " " + PL_NEWER_BODY;
  const fileSrc = fs.readFileSync(path.join(E.ROOT, "src", "modules", "catalog-file.js"), "utf8");
  const langSrc = fs.readFileSync(path.join(E.ROOT, "src", "modules", "ui-lang.js"), "utf8");
  const tpl = fs.readFileSync(path.join(E.ROOT, "src", "template.html"), "utf8");
  eq("desk mark the published mark is not a band over the cards and not a line in the header",
    [tpl.indexOf("mark-sentence") < 0, tpl.indexOf('id="deskMark"') < 0,
     tpl.indexOf("Manage's status line") < 0, tpl.indexOf("#eDeskMark") < 0,
     /import \{[^}]*\bplaceBubble\b[^}]*\} from "\.\/bubble\.js"/.test(fileSrc)],
    [true, true, true, true, true]);

  const V = v2Fns();
  const base = () => ({
    format: 2, kind: "etiuda-catalog", id: "toy-shop", rev: 1,
    langs: [{ code: "en", label: "EN" }, { code: "pl", label: "PL" }],
    tags: [{ id: "t-open", kind: "shelf", label: { en: "Open" } },
           { id: "t-a-lamp", kind: "request", clause: { en: "a lamp", pl: "lampa" } }],
    cards: [{ id: "c-hello", shelf: "t-open", bodyShape: "plain",
              title: { en: "Hello" }, body: { en: "Hello there." }, requests: ["t-a-lamp"] }]
  });
  const round = (v) => {
    const c = base();
    if (v != null) c.evaluation = v;
    return V.catalogToV2(V.catalogFromV2(c));
  };
  eq("desk mark the file's field is read and written back, and any other value is dropped",
    [round("evaluation").evaluation, round("newer").evaluation, "evaluation" in round("nope"), "evaluation" in round(null)],
    ["evaluation", "newer", false, false]);
  eq("desk mark a catalog carrying the field still passes the loader",
    [V.v2Problems(round("evaluation")), V.v2Problems(round("newer"))], [[], []]);
  const kept = round("evaluation");
  const stripped = JSON.parse(JSON.stringify(kept));
  delete stripped.evaluation;
  const bytes = (doc) => Buffer.from(V.v2SignedBytes(doc)).toString("hex");
  eq("desk mark the content hash and the signed bytes both cover the field",
    [V.v2ContentHash(kept) !== V.v2ContentHash(stripped), bytes(kept) !== bytes(stripped)],
    [true, true]);
  /* The file an export writes, read back by the engine's own reader. A source line that
     still names out.evaluation and writes the wrong word stays red: the word on the file is
     what is compared, for each of the two, and a sample exports with no mark. */
  const exported = deskMarkExported();
  eq("desk mark an export of a catalog carrying each word reads back as that word, and an export of the sample carries no evaluation mark",
    exported && typeof exported === "object" ? [exported.evaluation, exported.newer, exported.sample] : exported,
    ["evaluation", "newer", null]);

  const ns = {};
  const band = { className: "", attrs: {}, textContent: "Sample catalog", setAttribute(k, v) { this.attrs[k] = v; } };
  const mark = { hidden: true, querySelector: () => band };
  const PL = { "Sample catalog": "Przykładowy katalog", "Close": "Zamknij" };
  PL[EN_EVAL] = PL_EVAL;
  PL[EN_NEWER] = PL_NEWER;
  let lang = "en";
  const box = (top, left, width, height) => ({ top: top, left: left, width: width, height: height, right: left + width, bottom: top + height });
  const world = { library: false, rowMissing: false };
  const observers = [], listeners = [], rafQ = [], placed = [];
  const makeEl = (tag) => {
    const el = {
      tag: tag, id: "", className: "", hidden: false, open: false, overflowY: "visible",
      textContent: "", attrs: {}, style: {}, children: [], parentElement: null, rect: box(0, 0, 10, 10),
      setAttribute(k, v) { this.attrs[k] = v; },
      getAttribute(k) { return this.attrs[k]; },
      appendChild(c) { c.parentElement = this; this.children.push(c); return c; },
      remove() {
        const p = this.parentElement;
        if (p && p.children) { const i = p.children.indexOf(this); if (i >= 0) p.children.splice(i, 1); }
        this.parentElement = null;
      },
      contains(n) { return n === this || this.children.some(c => c === n || (c.contains && c.contains(n))); },
      getClientRects() { return this.rect.width && this.rect.height ? [{}] : []; },
      getBoundingClientRect() { return this.rect; },
      querySelector(sel) {
        if (sel === "summary") return summary;
        if (sel === ".ec-row.is-loaded") return world.rowMissing ? null : loadedRow;
        if (sel === '[data-act="manage"]') return libraryBtn;
        return null;
      }
    };
    return el;
  };
  const body = makeEl("body");
  const settingsBtn = makeEl("button"); settingsBtn.id = "settingsBtn"; settingsBtn.rect = box(12, 1100, 36, 36);
  const libraryBtn = makeEl("button"); libraryBtn.rect = box(48, 1100, 160, 28);
  const settingsMenu = makeEl("div"); settingsMenu.id = "settingsMenu"; settingsMenu.hidden = true;
  settingsMenu.appendChild(libraryBtn);
  const summary = makeEl("summary"); summary.rect = box(96, 40, 180, 28);
  const loadedRow = makeEl("div"); loadedRow.className = "ec-row is-loaded"; loadedRow.rect = box(140, 40, 240, 32);
  const scroller = makeEl("div"); scroller.overflowY = "auto"; scroller.rect = box(80, 20, 320, 500);
  scroller.appendChild(loadedRow);
  const dataDetails = makeEl("details"); dataDetails.className = "manage-sec"; dataDetails.open = false; dataDetails.attrs["data-mg"] = "data";
  dataDetails.appendChild(summary); dataDetails.appendChild(scroller);
  const modalCard = makeEl("div"); modalCard.id = "modalCard"; modalCard.appendChild(dataDetails);
  const modal = makeEl("div"); modal.id = "modal"; modal.hidden = true;
  const catNow = makeEl("div"); catNow.id = "catNow"; catNow.rect = box(4, 16, 180, 22);
  const byId = { sampleMark: mark, settingsBtn: settingsBtn, settingsMenu: settingsMenu, modal: modal, modalCard: modalCard, catNow: catNow };
  const doc = {
    body: body,
    getElementById(id) {
      if (id === "eDeskMark") return body.children.filter(c => c.id === "eDeskMark")[0] || null;
      return byId[id] || null;
    },
    querySelector(sel) {
      if (!world.library) return null;
      if (sel === "#screenHost:not([hidden]) details.manage-sec" || sel === '#screenHost details[data-mg="data"]') return dataDetails;
      return null;
    },
    createElement: (tag) => makeEl(tag),
    createTextNode: (text) => ({ nodeType: 3, textContent: text, children: [] })
  };
  function fireMutations() {
    observers.forEach(o => { if (!o.dead) o.cb([{ target: body }]); });
    const q = rafQ.splice(0, rafQ.length);
    q.forEach(fn => { if (fn) fn(); });
  }
  function whereOf(p) {
    if (!p) return "none";
    const who = p.top === 12 ? "menu" : p.top === 48 ? "library" : p.top === 96 ? "catalog-data"
      : p.top === 140 ? "row" : p.top === 4 ? "filename" : "top" + p.top;
    return who + " " + p.prefer;
  }
  const own = {
    nsSet: (k, v) => { ns[k] = String(v); },
    nsDel: (k) => { delete ns[k]; },
    nsGet: (k) => (k in ns ? ns[k] : null),
    document: doc,
    cards: [{ id: "c-hello" }],
    pack: {},
    cardOrderIsBase: () => true,
    LOOSE_FIELDS: JSON.parse(/const LOOSE_FIELDS=(\[[^\]]*\])/.exec(fileSrc)[1]),
    CATS: {},
    CONTENT_LANGS: ["en"],
    scheduleDeskBranch: () => {},
    catalogLoaded: () => false,
    storeCatalog: () => true,
    keepOutgoing: () => true,
    pinned: (c) => c,
    tellTaken: () => {},
    flushLayer: () => {},
    LAYER_KEYS: [],
    hooks: { restartDesk() {} },
    ssDel: () => {},
    clearTimeout: () => {},
    tabSaveTimer: 0,
    innerWidth: 1440,
    innerHeight: 900,
    getComputedStyle: (p) => ({ overflowY: (p && p.overflowY) || "visible" }),
    placeBubble: (el, rect, opts) => { placed.push({ prefer: opts && opts.prefer, top: rect.top, left: rect.left, width: rect.width, height: rect.height }); },
    requestAnimationFrame: (fn) => { rafQ.push(fn); return rafQ.length; },
    cancelAnimationFrame: () => {},
    addEventListener: (type, fn, opts) => { listeners.push({ type: type, fn: fn, opts: opts }); },
    removeEventListener: (type, fn) => {
      const i = listeners.findIndex(l => l.type === type && l.fn === fn);
      if (i >= 0) listeners.splice(i, 1);
    },
    t: (en) => (lang === "pl" ? (PL[en] == null ? en : PL[en]) : en),
    // dialog.js modalFront: a dialog up, an editor only while it is in front (`rest` stands for .ed-rest).
    modalFront: () => !modal.hidden && !modal.rest
  };
  own.MutationObserver = function (cb) { this.cb = cb; this.dead = false; observers.push(this); };
  own.MutationObserver.prototype.observe = function () {};
  own.MutationObserver.prototype.disconnect = function () { this.dead = true; };
  const scope = new Proxy({}, {
    has: (o, k) => typeof k === "string",
    get: (o, k) => k === Symbol.unscopables ? undefined : k in own ? own[k] : k in globalThis ? globalThis[k] : () => undefined,
    set: (o, k, v) => { own[k] = v; return true; }
  });
  const sliceFn = (m) => { try { return extractDecl(fileSrc, m); } catch (e) { return ""; } };
  let api = null;
  try {
    api = new Function("scope", "with(scope){\n"
      + ["function deskMarkVisible(", "function deskMarkInView(", "function deskMarkTarget(",
         "function placeDeskMark(", "function showDeskMark(", "function dropDeskMark(", "function deskMarkSentence("]
        .map(sliceFn).filter(Boolean).join("\n") + "\n"
      + extractDecl(fileSrc, "function deskMarkOf(") + "\n"
      + extractDecl(fileSrc, "function deskPackHolds(") + "\n"
      + extractDecl(fileSrc, "function sampleUntouched(") + "\n"
      + extractDecl(fileSrc, "function activateCatalog(") + "\n"
      + extractDecl(fileSrc, "function syncSampleMark(") + "\n"
      + "return {activateCatalog, syncSampleMark};\n}")(scope);
  } catch (e) {
    eq("catalog-file.js carries the desk mark", e.message, "sliced");
    return;
  }
  const bubbles = () => body.children.filter(c => c.id === "eDeskMark");
  const flat = (el, out) => { (el.children || []).forEach(c => { out.push(c); if (c.children) flat(c, out); }); return out; };
  const bubbleView = () => {
    const list = bubbles();
    const d = list[0] || null;
    if (!d) return { n: 0, lead: "", body: "", dismiss: "", cls: "", role: "" };
    const all = flat(d, []);
    const b = all.find(c => c.tag === "b");
    const tx = all.filter(c => c.nodeType === 3).map(c => c.textContent).join("");
    const btn = all.find(c => c.tag === "button");
    return { n: list.length, lead: b ? b.textContent : "", body: tx.replace(/^ /, ""),
      dismiss: btn ? btn.textContent : "", cls: d.className, role: (d.attrs && d.attrs.role) || "", button: btn };
  };
  const resetStamp = () => { band.className = ""; band.textContent = "Sample catalog"; band.attrs = {}; mark.hidden = true; };
  const resetDesk = () => {
    bubbles().forEach(c => { if (c._drop) c._drop(); });
    observers.splice(0, observers.length).forEach(o => { o.dead = true; });
    listeners.splice(0, listeners.length);
    rafQ.splice(0, rafQ.length);
    placed.splice(0, placed.length);
    modal.hidden = true; settingsMenu.hidden = true; dataDetails.open = false;
    world.library = false; world.rowMissing = false;
    settingsBtn.rect = box(12, 1100, 36, 36);
    libraryBtn.rect = box(48, 1100, 160, 28);
    summary.rect = box(96, 40, 180, 28);
    loadedRow.rect = box(140, 40, 240, 32);
    resetStamp();
    own.pack = {};
    own.cards = [{ id: "c-hello" }];
  };
  const clearNs = () => { delete ns.DeskMark; delete ns.Sample; };
  const take = (c) => {
    let err = "";
    try { api.activateCatalog(c, {}); api.syncSampleMark(); }
    catch (e) { err = e.message; }
    return err;
  };
  const open = (c) => { resetDesk(); clearNs(); lang = "en"; return take(c); };
  const view = () => {
    const b = bubbleView();
    return [b.n, b.lead, b.body, b.dismiss, b.cls, b.role, mark.hidden, band.className, band.textContent, ns.DeskMark || "", ns.Sample || ""];
  };

  resetDesk(); clearNs();
  ns.DeskMark = "evaluation";
  api.syncSampleMark();
  eq("desk mark boot from the stored marked copy shows no bubble and leaves the sample stamp hidden",
    [bubbles().length, mark.hidden, band.className, band.textContent.indexOf("Evaluation copy") < 0, ns.DeskMark || ""],
    [0, true, "", true, "evaluation"]);

  const evErr = open({ evaluation: "evaluation", cards: [{ id: "c-hello" }] });
  const ev = view();
  eq("desk mark an evaluation file opened shows the bubble once, in English, and does not set the sample flag",
    [evErr].concat(ev),
    ["", 1, EN_EVAL_LEAD, EN_EVAL_BODY, "Close", "bub bub-ask", "status", true, "", "Sample catalog", "evaluation", ""]);
  lang = "pl";
  const evPlErr = take({ evaluation: "evaluation", cards: [{ id: "c-hello" }] });
  const evPl = view();
  eq("desk mark a second open replaces that bubble, and the evaluation words are Polish",
    [evPlErr, evPl[0], evPl[1], evPl[2], evPl[3]],
    ["", 1, PL_EVAL_LEAD, PL_EVAL_BODY, "Zamknij"]);

  lang = "en";
  const nwErr = open({ evaluation: "newer", cards: [{ id: "c-hello" }] });
  const nw = view();
  eq("desk mark a newer file opened shows the bubble once, in English",
    [nwErr, nw[0], nw[1], nw[2], nw[3], nw[9]],
    ["", 1, EN_NEWER_LEAD, EN_NEWER_BODY, "Close", "newer"]);
  own.pack.overrides = { "c-hello": { en: "A changed reply" } };
  api.syncSampleMark();
  const edited = view();
  eq("desk mark a card's text edited leaves the newer bubble as it was and does not put the sentence on the stamp",
    [edited[0], edited[1], edited[2], edited[6], edited[7], edited[8], edited[9]],
    [1, EN_NEWER_LEAD, EN_NEWER_BODY, true, "", "Sample catalog", "newer"]);
  lang = "pl";
  const nwPlErr = take({ evaluation: "newer", cards: [{ id: "c-hello" }] });
  const nwPl = view();
  eq("desk mark the newer words are Polish, and still one bubble",
    [nwPlErr, nwPl[0], nwPl[1], nwPl[2], nwPl[3]],
    ["", 1, PL_NEWER_LEAD, PL_NEWER_BODY, "Zamknij"]);

  lang = "en";
  const clearedErr = open({ cards: [{ id: "c-hello" }] });
  const cleared = view();
  eq("desk mark loading a catalog without the field drops the bubble and hides the stamp",
    [clearedErr, cleared[0], cleared[6], cleared[7], cleared[9], cleared[10]],
    ["", 0, true, "", "", ""]);

  const sampleErr = open({ sample: 1, cards: [{ id: "c-hello" }] });
  const sampleShown = [mark.hidden, band.textContent, band.className, bubbles().length, ns.Sample || "", ns.DeskMark || ""];
  lang = "pl";
  api.syncSampleMark();
  const samplePl = [mark.hidden, band.textContent, band.className];
  lang = "en";
  own.pack.overrides = { "c-hello": { en: "A changed reply" } };
  api.syncSampleMark();
  eq("desk mark the sample still shows until a card's text changes, and that edit hides it without a published mark",
    [sampleErr, sampleShown, samplePl, mark.hidden, bubbles().length, ns.Sample || "", ns.DeskMark || ""],
    ["", [false, "Sample catalog", "", 0, "1", ""], [false, "Sample catalog", ""], true, 0, "1", ""]);

  const bothErr = open({ sample: 1, evaluation: "evaluation", cards: [{ id: "c-hello" }] });
  const both = view();
  eq("desk mark a file that carries both shows the bubble and still shows the sample stamp",
    [bothErr, both[0], both[1], both[2], both[6], both[7], both[8], both[9], both[10]],
    ["", 1, EN_EVAL_LEAD, EN_EVAL_BODY, false, "", "Sample catalog", "evaluation", "1"]);

  if (fileSrc.indexOf("function placeDeskMark(") < 0) {
    eq("desk mark the bubble points at the Menu button, then Library, then Catalog and data, then the loaded row",
      "no placeDeskMark", "menu left, library left, catalog-data right, row right, menu left");
    eq("desk mark a step that cannot be done points at the file name in the band",
      "no placeDeskMark", "filename below");
  } else {
    open({ evaluation: "evaluation", cards: [{ id: "c-hello" }] });
    const pathSeen = [whereOf(placed[placed.length - 1])];
    settingsMenu.hidden = false; fireMutations(); pathSeen.push(whereOf(placed[placed.length - 1]));
    world.library = true; dataDetails.open = false; fireMutations(); pathSeen.push(whereOf(placed[placed.length - 1]));
    dataDetails.open = true; fireMutations(); pathSeen.push(whereOf(placed[placed.length - 1]));
    modal.hidden = true; world.library = false; settingsMenu.hidden = true; fireMutations(); pathSeen.push(whereOf(placed[placed.length - 1]));
    eq("desk mark the bubble points at the Menu button, then Library, then Catalog and data, then the loaded row",
      pathSeen.join(", "), "menu left, library left, catalog-data right, row right, menu left");
    const fell = [];
    modal.hidden = false; world.library = false; fireMutations(); fell.push(whereOf(placed[placed.length - 1]));
    modal.hidden = true; settingsBtn.rect = box(12, 1100, 0, 0); fireMutations(); fell.push(whereOf(placed[placed.length - 1]));
    settingsBtn.rect = box(12, 1100, 36, 36); settingsMenu.hidden = false; libraryBtn.rect = box(48, 1100, 0, 0); fireMutations(); fell.push(whereOf(placed[placed.length - 1]));
    settingsMenu.hidden = true; libraryBtn.rect = box(48, 1100, 160, 28);
    world.library = true; dataDetails.open = false; summary.rect = box(96, 40, 0, 0); fireMutations(); fell.push(whereOf(placed[placed.length - 1]));
    summary.rect = box(96, 40, 180, 28); dataDetails.open = true; loadedRow.rect = box(700, 40, 240, 32); fireMutations(); fell.push(whereOf(placed[placed.length - 1]));
    loadedRow.rect = box(140, 40, 240, 32); world.rowMissing = true; fireMutations(); fell.push(whereOf(placed[placed.length - 1]));
    // A pop-up standing over the Library's tab hides the way, so the band's name stands in.
    world.rowMissing = false; modal.hidden = false; fireMutations(); fell.push(whereOf(placed[placed.length - 1]));
    modal.hidden = true; world.library = false;
    eq("desk mark a step that cannot be done points at the file name in the band",
      fell.join(", "), "filename below, filename below, filename below, filename below, filename below, filename below, filename below");
    // An editor resting over the desk is no pop-up in the way: the bubble still shows the way (board 983).
    const rested = [];
    modal.hidden = false; modal.rest = true; fireMutations(); rested.push(whereOf(placed[placed.length - 1]));
    world.library = true; dataDetails.open = true; fireMutations(); rested.push(whereOf(placed[placed.length - 1]));
    modal.rest = false; fireMutations(); rested.push(whereOf(placed[placed.length - 1]));
    modal.hidden = true; world.library = false; dataDetails.open = false;
    eq("desk mark an editor resting over the desk leaves the way shown, Menu and then the loaded row; in front, it stands in the way",
      rested.join(", "), "menu left, row right, filename below");
  }

  open({ evaluation: "evaluation", cards: [{ id: "c-hello" }] });
  const beforeClose = bubbles().length;
  const btn = bubbleView().button;
  let closeErr = "";
  try { if (btn && btn.onclick) btn.onclick(); else closeErr = "no Dismiss"; }
  catch (e) { closeErr = e.message; }
  api.syncSampleMark();
  eq("desk mark Dismiss closes the bubble and a later sample sync does not bring it back",
    [closeErr, beforeClose, bubbles().length, listeners.length, observers.filter(o => !o.dead).length, ns.DeskMark || ""],
    ["", 1, 0, 0, 0, "evaluation"]);
}

/* Spec 2.6 lines 399-401: where a label is present the copy control shows it in place of
   variant 1/2. altLabelAt is that reading; cardBodyHtml is the surface that paints it. */
function copyControlTests() {
  const src = sourceText();
  const decls = [
    "const CARD_FIELD_KEY=", "function langColumn(", "function cardFieldKey(", "function cardText(",
    "function splitPartsRaw(", "function v2Str(", "const V2_MARKER_RE=",
    "function v2AltLabel(", "function altLabelAt(",
  ].map(m => extractDecl(src, m)).join("\n");
  const F = new Function(decls + "\nreturn {altLabelAt};")();
  const m = { alt: 1, en: "[alt: by post]\nOne.\n\nTwo." };
  eq("the copy control shows the label in place of the variant index",
     F.altLabelAt(m, "en", 0), "by post");
  eq("and a bare alternative has no label", F.altLabelAt(m, "en", 1), "");
  eq("and a step does not take a label",
     F.altLabelAt({ alt: 1, seq: 1, en: "[alt: by post]\nOne." }, "en", 0), "");
  eq("cardBodyHtml paints that label",
     /altLabelAt\(/.test(extractDecl(src, "function cardBodyHtml(")), true);
}

/* THE COPY NOTICE SAYS WHAT HAPPENED. execCommand answers a refusal with false rather than a
   throw, so a refused copy must not reach the success words. The stub's thenable settles at
   once, which keeps the promise route synchronous here. */
function copyNoticeTests() {
  const src = sourceText();
  const decls = ["function noteCopy(", "function copy(", "function fallback("].map(m => extractDecl(src, m)).join("\n");
  const SAID = "Ready to paste: A card, EN";
  const HAND = "Selecting the text on the reply and pressing Ctrl+C copies this one; the browser kept the clipboard closed.";
  const DESK = "Selecting the text on the reply and pressing Ctrl+C copies this one; the clipboard would not take it just now.";
  const run = (secure, write, exec, host) => {
    const said = [];
    const ta = { style: {}, select() {}, remove() {} };
    const doc = { createElement: () => ta, body: { appendChild() {} }, execCommand: exec };
    const nav = write ? { clipboard: { writeText: () => ({ then: (ok, no) => (write === "ok" ? ok() : no()) }) } } : {};
    const copy = new Function("navigator", "window", "document", "toast", "TOAST_HAND_MS",
      "setRailMarkUsed", "setSemiKind", "hooks", "eHost", "t", "getActiveTabId", decls + "\nreturn copy;")(
      nav, { isSecureContext: secure }, doc, m => said.push(m), 5000,
      () => {}, () => {}, { railDecorate() {} }, () => !!host, s => s, () => "t-1");
    copy("text", SAID);
    return said;
  };
  eq("a clipboard the browser refuses, and a copy command it refuses too, never says ready to paste",
     run(true, "no", () => false), [HAND]);
  eq("and with no clipboard API at all, a refused copy command says the same",
     run(false, null, () => false), [HAND]);
  eq("and a copy command that throws says the same", run(false, null, () => { throw new Error("x"); }), [HAND]);
  eq("on the desk, which has no browser, the same refusal blames none",
     run(true, "no", () => false, true), [DESK]);
  eq("CONTROL: a clipboard that takes the text still says ready to paste", run(true, "ok", () => false), [SAID]);
  eq("CONTROL: and so does a copy command the browser carries out", run(false, null, () => true), [SAID]);
}

/* THE THREE ENVELOPE FIELDS THE RUNTIME HONOURS RATHER THAN CARRIES. The catalog says which
   languages it speaks and in which order, and may bring the greeting phrases and the noise
   words for them. What is asserted here is the state of each table AFTER the catalog has
   spoken, since carrying a field and honouring it look identical at the file boundary. */
function catalogLangFns() {
  const src = sourceText();
  const decls = [
    "const CONTENT_LANGS=", "const BUILT_IN_LANGS=", "const INTENT_TEXT_FIELDS=",
    "const INTENT_FIELD_KEY=", "const SW_EN=", "const SW_PL=",
    "const SW_CMT=", "const SW_CMT_PL=", "const SW_TOPIC=", "const SW_TOPIC_PL=",
    "const SW_STORE=", "function langColumn(", "function intentFieldKey(",
    "function intentArr(", "function setContentLangs(",
    "let COMMENT_LANG=", "function setCommentLang(", "function commentLang(",
    "function intentStoreKeys(", "function scenarioForm(", "function intentValueAt(", "function intentFieldAt(", "function intentClause(",
    /* The table and the clock's hours are variables.js's, which greeting.js reads. */
    "const VAR_GREETINGS=", "const VAR_DAYPARTS=", "const VAR_HOURS=", "function varMinutes(",
    "let VAR_CATALOG=", "function varHours(", "function varDayPart(",
    "const GREETINGS=", "function greetWordList(", "let CATALOG_GREETINGS=",
    "function greetTable(", "let GREET_WORDS=", "function setCatalogGreet(",
    "function dayPart(", "function greeting(",
    "const FOLD=", "function foldDiacritics(", "function splitWords(",
    "const AFFINITY_STOP=", "let CATALOG_STOP=", "function setCatalogStop(",
    "function affinityStop(",
  ].map(m => extractDecl(src, m)).join("\n");
  /* FOLD_RE the same way pureFns rebuilds it, and `lang` stands in for the interface toggle,
     which greeting() reads from another module: every case here names its language, so a
     fixed one proves nothing either way and leaving it out would only fail to parse. */
  const glue = `
    const FOLD_RE=new RegExp("["+Object.keys(FOLD).join("")+"]","g");
    let lang="en";
    return {CONTENT_LANGS,SW_STORE,setContentLangs,setCommentLang,commentLang,intentStoreKeys,
            intentFieldAt,intentClause,SW_TOPIC,SW_TOPIC_PL,SW_CMT,SW_CMT_PL,
            dayPart,greeting,setCatalogGreet,
            greetWords:()=>GREET_WORDS,setCatalogStop,affinityStop};`;
  return new Function(decls + glue)();
}
function catalogLangTests() {
  const V = catalogLangFns();

  // langs: the order is the runtime's, and the first of them is primary wherever one is asked for
  eq("the built-in pair is en then pl", V.CONTENT_LANGS.slice(), ["en", "pl"]);
  V.setContentLangs(["pl", "en"]);
  eq("a catalog declaring Polish first is honoured", V.CONTENT_LANGS.slice(), ["pl", "en"]);
  eq("and every storage key follows that order",
     V.intentStoreKeys(), ["pl", "en", "cmtPl", "cmt", "topicPl", "topic"]);
  V.setContentLangs(["pl"]);
  eq("a catalog of one language names one language", V.CONTENT_LANGS.slice(), ["pl"]);
  eq("and the other language's keys are not in the store",
     V.intentStoreKeys(), ["pl", "cmtPl", "topicPl"]);
  /* BOARD 646: THERE IS NO SECOND WALL ANY MORE. A code the tables do not name gets a derived
     column and a store array of its own, so a catalog declaring it is carried rather than
     quietly stripped down to the pair - which is what this used to assert. */
  V.setContentLangs(["sv"]);
  eq("a language the tables do not name is accepted, and its columns are derived",
     [V.CONTENT_LANGS.slice(), V.intentStoreKeys(),
      ["clause:sv", "cmt:sv", "topic:sv"].every(k => Array.isArray(V.SW_STORE[k]))],
     [["sv"], ["clause:sv", "cmt:sv", "topic:sv"], true]);
  V.setContentLangs(["uk", "pl", "ru", "de"]);
  eq("and four at once, in the order declared, the founding pair keeping its legacy spelling",
     V.intentStoreKeys(),
     ["clause:uk", "pl", "clause:ru", "clause:de", "cmt:uk", "cmtPl", "cmt:ru", "cmt:de",
      "topic:uk", "topicPl", "topic:ru", "topic:de"]);
  V.setContentLangs([]);
  eq("and a catalog that declares none keeps the built-in pair", V.CONTENT_LANGS.slice(), ["en", "pl"]);

  // greet: one table, two readers - the clock and the search expander
  const built = ["Good morning", "Good afternoon", "Good evening"];
  eq("the clock reads the built-in greeting", V.greeting("en"), built[V.dayPart()]);
  eq("and the expander carries its words", V.greetWords().indexOf("Good morning") > -1, true);
  const mine = { en: ["Hi", "Hi there", "Evening"], pl: ["Czesc", "Czesc", "Dobry wieczor"] };
  V.setCatalogGreet(mine);
  eq("a catalog's greeting replaces the built-in", V.greeting("en"), mine.en[V.dayPart()]);
  eq("in every language it declares", V.greeting("pl"), mine.pl[V.dayPart()]);
  /* Both readers or neither: a phrase the clock composes and the expander does not know
     leaves the cards that use it unfindable by the search that expands the token. */
  eq("and the expander's words are the catalog's, each once",
     V.greetWords(), "Hi Hi there Evening Czesc Dobry wieczor");
  eq("with no built-in phrase left among them", V.greetWords().indexOf("Good morning") > -1, false);
  /* A language the table leaves out keeps its own built-in row, or its cards greet in the
     primary language; and the expander carries that row too, being the same table. */
  V.setCatalogGreet({ en: mine.en });
  eq("a language the catalog's table leaves out greets in its own built-in words",
     V.greeting("pl"), ["Dzie\u0144 dobry", "Dzie\u0144 dobry", "Dobry wiecz\u00f3r"][V.dayPart()]);
  eq("while the language it brings keeps the catalog's", V.greeting("en"), mine.en[V.dayPart()]);
  eq("and the expander knows both", [V.greetWords().indexOf("Hi there") > -1,
     V.greetWords().indexOf("Dobry wiecz\u00f3r") > -1], [true, true]);
  V.setCatalogGreet(null);
  eq("a catalog bringing none leaves the built-in standing", V.greeting("en"), built[V.dayPart()]);

  // stop: the noise words of a trade, per language
  eq("the built-in noise words stand where a catalog brings none", V.affinityStop("pl").oraz, 1);
  V.setCatalogStop({ pl: ["Oraz", "\u017Beby"] });
  eq("a catalog's list is folded and lowered like the word it is tested against",
     V.affinityStop("pl").zeby, 1);
  eq("and it stands in for the built-in in that language", V.affinityStop("pl").twoje, undefined);
  eq("while a language it leaves alone keeps the built-in", V.affinityStop("en").about, 1);
  V.setCatalogStop(null);
  eq("and dropping it puts the built-in back", V.affinityStop("pl").twoje, 1);

  /* The card language supplies the default; commentLang is the fallback for an action alone, and no scenario form arrives from it. */
  eq("comment language defaults to the primary", V.commentLang(), "en");
  V.setCommentLang("pl");
  eq("a code the catalog speaks is honoured", V.commentLang(), "pl");
  V.setCommentLang("en");
  V.SW_TOPIC.length = 0; V.SW_TOPIC_PL.length = 0;
  V.SW_CMT.length = 0; V.SW_CMT_PL.length = 0;
  V.SW_TOPIC.push("alpha"); V.SW_TOPIC_PL.push("beta");
  V.SW_CMT.push("done-en"); V.SW_CMT_PL.push("");
  eq("a topic the card language carries stays in that language",
     V.intentFieldAt(0, "topic", "pl"), "beta");
  V.SW_TOPIC_PL[0] = "";
  eq("and a missing one stays missing: no nominative arrives from the comment language",
     V.intentFieldAt(0, "topic", "pl"), "");
  eq("and a missing action falls back the same way",
     V.intentFieldAt(0, "cmt", "pl"), "done-en");
  V.setContentLangs(["pl", "en"]);
  V.setCommentLang("en");
  eq("even when the comment language is not the primary",
     V.intentFieldAt(0, "topic", "pl"), "");
  V.SW_STORE.en.length = 0; V.SW_STORE.pl.length = 0;
  V.SW_STORE.en.push(""); V.SW_STORE.pl.push("beta-clause");
  V.setCommentLang("pl");
  eq("a missing instrumental borrows its own nominative", V.intentClause(0, "en"), "alpha");
  V.SW_TOPIC[0] = "";
  eq("an instrumental never borrows a form from the comment language", V.intentFieldAt(0, "clause", "en"), "");
  V.SW_STORE.en[0] = "alpha-clause"; V.SW_STORE.pl[0] = "";
  V.setCommentLang("en");
  eq("and a missing clause stays missing the other way",
     V.intentFieldAt(0, "clause", "pl"), "");
  V.SW_STORE.pl[0] = "beta-clause";
  eq("a clause the card language carries stays in that language",
     V.intentFieldAt(0, "clause", "pl"), "beta-clause");
  eq("eApplyCatalog hands the catalog's commentLang to that table",
     /setCommentLang\(c\.commentLang\)/.test(extractDecl(sourceText(), "function eApplyCatalog(")),
     true);

  /* A saved override of "" clears a comment or a nominative, and never an instrumental: a blank
     one reads the catalog's. rebuildIntents is lifted whole, its neighbours stubbed. */
  const src = sourceText();
  const R = new Function([
    "const CONTENT_LANGS=", "const INTENT_TEXT_FIELDS=", "const INTENT_FIELD_KEY=", "const SW_EN=", "const SW_PL=",
    "const SW_CMT=", "const SW_CMT_PL=", "const SW_TOPIC=", "const SW_TOPIC_PL=", "const SW_STORE=",
    "function langColumn(", "function intentFieldKey(", "function intentStoreKeys(",
    "const INTENT_BLANK_CLEARS=", "function rebuildIntents(",
  ].map(m => extractDecl(src, m)).join("\n") + `
    const BASE_N=1, BASE_STORE={en:["catalog clause"],pl:["klauzula"],cmt:["done"],cmtPl:["zrobione"],topic:["Lamp"],topicPl:["Lampa"]};
    const pack={intentOverrides:{"i:0":{en:"",pl:"",cmt:"",topic:""}}}, intentOrder=[], intentIdxs=[];
    const dropLabelStats=()=>{}, intentIdAt=i=>"i:"+i, intentCount=()=>BASE_N, intentOrderLoaded=true, loadIntentOrder=()=>[],
      setIntentOrder=()=>{}, setIntentOrderLoaded=()=>{}, setIntentIdxs=()=>{}, isIntentHiddenIdx=()=>false,
      syncIntentInput=()=>{}, hooks={syncIntentOrder(){},drawIntentRail(){}};
    rebuildIntents();
    return SW_STORE;`)();
  eq("a blank instrumental override reads the catalog's, a blank comment or nominative clears",
     [R.en[0], R.pl[0], R.cmt[0], R.topic[0], R.topicPl[0]], ["catalog clause", "klauzula", "", "", "Lampa"]);
}

/* Same catalog or a different one, and which storage namespace a build writes. The file's own
   id decides when it is there; the name is the fallback, which is what these cases without an
   id still do. */
function deskStatsFns() {
  const src = sourceText();
  const decls = ["const STATS_DAYS_KEPT=", "const STATS_YMD=", "function statsYmd(",
                 "function statsDayBefore(", "function statsDay(", "const STATS_TOUCHED=", "function statsTouch(",
                 "function statsCompact(", "function statsIdAt(", "const STATS_FORGOT=",
                 "function bumpUse(", "function bumpIntent(", "function bumpMiss(",
                 "function bumpLang(", "function bumpSuggest(", "function bumpSuggestOpen(",
                 "function statsForgetCards(", "function statsDoc(", "function statsAnswer("]
    .map(m => extractDecl(src, m)).join("\n");
  return new Function(decls
    + "\nreturn {STATS_DAYS_KEPT,statsYmd,bumpUse,bumpIntent,bumpMiss,bumpLang,bumpSuggest,bumpSuggestOpen,statsForgetCards,"
    + "statsDoc,statsAnswer};")();
}
function deskStatsTests() {
  const S = deskStatsFns();
  const pack = { useCounts: {}, useAt: {} };
  S.bumpUse(pack, "c-a", "2026-09-16");
  S.bumpUse(pack, "c-a", "2026-09-17");
  eq("bumpUse counts twice and last-used is the later day, not a list",
     [pack.useCounts["c-a"], pack.useAt["c-a"], Array.isArray(pack.useAt["c-a"])],
     [2, "2026-09-17", false]);
  S.bumpIntent(pack, "i:0");
  S.bumpIntent(pack, "i:0");
  eq("bumpIntent counts the same intent twice", pack.intentCounts["i:0"], 2);
  S.bumpMiss(pack);
  S.bumpMiss(pack);
  eq("bumpMiss counts twice", pack.searchMisses, 2);
  S.bumpLang(pack, "en");
  S.bumpLang(pack, "en");
  S.bumpLang(pack, "pl");
  S.bumpLang(pack, "de");
  S.bumpLang(pack, "a b");
  S.bumpLang(pack, "");
  /* Board 646: a desk speaking neither en nor pl counted nothing and reported two noughts.
     Any code is counted; something that could not be a language code is refused, because this
     map is written into a statistics document that leaves the machine. */
  eq("bumpLang counts every language the desk actually copies in, and refuses a key that is not"
     + " a code", [pack.langs, Object.keys(pack.langs).length], [{ en: 2, pl: 1, de: 1 }, 3]);
  /* Without a span the answer is the lifetime counters, all a desk could send before 521; a
     request always names a span, so this is the document's shape and not the channel's answer. */
  const doc = S.statsDoc(
    { useCounts: { c: 1 }, useAt: { c: "2026-09-17" }, intentCounts: { "i:0": 2 },
      searchMisses: 3, langs: { en: 4, pl: 5, de: 6, it: 0 } },
    {});
  eq("statsDoc names the nouns and not the agent",
     [doc.cards[0], doc.intents[0], doc.misses, doc.langs, "agent" in doc],
     [{ id: "c", n: 1, at: "2026-09-17" }, { id: "i:0", n: 2 }, 3, { en: 4, pl: 5, de: 6 }, false]);

  /* Board 521, 461 ruled: an answer covers the span the request names, summed from the days the
     desk counted, and says the day it began counting by day (ruled 2026-09-23). */
  const dp = { useCounts: {}, useAt: {} };
  S.bumpUse(dp, "c-aug", "2026-08-10");
  S.bumpUse(dp, "c-aug", "2026-08-11");
  S.bumpLang(dp, "pl", "2026-08-11");
  S.bumpUse(dp, "c-sep", "2026-09-22");
  S.bumpLang(dp, "en", "2026-09-22");
  S.bumpIntent(dp, "t:refund", "2026-09-22");
  S.bumpMiss(dp, "2026-09-22");
  const span = (from, to) => S.statsDoc(dp, { engine: "x", period: { from, to } });
  const sep = span("2026-09-01", "2026-09-30"), jan = span("2020-01-01", "2020-01-31");
  const both = span("2026-08-01", "2026-09-30");
  eq("a span answers the days inside it and nothing else: September, and January 2020 empty",
     [sep.cards, sep.intents, sep.misses, sep.langs, jan.cards, jan.intents, jan.misses, jan.langs],
     [[{ id: "c-sep", n: 1, at: "2026-09-22" }], [{ id: "t:refund", n: 1 }], 1, { en: 1 },
      [], [], 0, {}]);
  eq("CONTROL: a span over both months sums them by day, the last use inside the span as at",
     [both.cards, both.langs, both.misses],
     [[{ id: "c-aug", n: 2, at: "2026-08-11" }, { id: "c-sep", n: 1, at: "2026-09-22" }],
      { pl: 1, en: 1 }, 1]);
  eq("a span answer says the first day this desk counted by day, whatever the span",
     [sep.since, jan.since, both.since, "since" in doc],
     ["2026-08-10", "2026-08-10", "2026-08-10", false]);
  eq("the lifetime counters beside the days still count every copy, for the Library's figure",
     [dp.useCounts["c-aug"], dp.useCounts["c-sep"]], [2, 1]);
  S.statsForgetCards(dp, id => id !== "c-aug");
  eq("a card the catalog no longer has leaves the days with its tally, and the others stay",
     span("2026-08-01", "2026-09-30").cards.map(c => c.id + ":" + c.n), ["c-sep:1"]);
  /* The days are kept STATS_DAYS_KEPT back from the newest, and the first day moves with them,
     so an answer never claims a day the desk no longer holds. */
  const old = { useCounts: {}, useAt: {} };
  S.bumpUse(old, "c-old", "2025-01-01");
  S.bumpUse(old, "c-new", "2026-09-22");
  const kept = S.statsDoc(old, { engine: "x", period: { from: "2020-01-01", to: "2026-12-31" } });
  eq("a day older than the kept window is dropped and the first day moves to the window's start",
     [kept.cards.map(c => c.id), kept.since, S.STATS_DAYS_KEPT], [["c-new"], "2025-08-18", 400]);
  const sp = {};
  S.bumpUse(sp, "c-tide", "2026-12-05"); S.bumpUse(sp, "c-tide", "2026-12-09"); S.bumpUse(sp, "c-tide", "2026-12-09");
  const sg = { useCounts: {}, useAt: {} };
  S.bumpSuggest(sg, "2026-09-22");
  S.bumpSuggest(sg, "2026-08-01");
  S.bumpSuggestOpen(sg, "2026-09-22");
  const sgLife = S.statsDoc(sg, { engine: "x" });
  const sgSep = S.statsDoc(sg, { engine: "x", period: { from: "2026-09-01", to: "2026-09-30" } });
  eq("suggestions taken and openings with them are counted at this desk and named in no answer",
     [sg.suggestTaken, sg.suggestOpen, [sgLife, sgSep].some(d => "suggestTaken" in d || "suggestOpen" in d),
      S.statsAnswer({ engine: "x", period: { from: "2026-09-01", to: "2026-09-30" }, ids: ["quay-lamps"] }, () => sgSep).catalogs.length],
     [2, 1, false, 0]);
  eq("a day the shell names as held before the desk joined is in no span, also once its date has come",
     S.statsDoc(sp, { period: { from: "2026-12-01", to: "2026-12-31", not: ["2026-12-09"] } }).cards, [{ id: "c-tide", n: 1, at: "2026-12-05" }]);
}

function catalogIdentityTests() {
  const src = sourceText();
  const I = new Function(extractDecl(src, "function isCatalogUpdate(")
    + "\nreturn {isCatalogUpdate};")();
  eq("isCatalogUpdate same id is the same catalog",
     I.isCatalogUpdate({ id: "lamp-shop" }, { id: "lamp-shop" }), true);
  eq("isCatalogUpdate different ids are two catalogs",
     I.isCatalogUpdate({ id: "other-shop" }, { id: "lamp-shop" }), false);
  /* A name planted in both, the one field a reader of the old rule would have matched on. */
  eq("isCatalogUpdate reads no name: without an id on both sides two files are never one catalog",
     [I.isCatalogUpdate({ name: "Lamp Shop" }, { name: "Lamp Shop" }),
      I.isCatalogUpdate({ id: "lamp-shop", name: "Lamp Shop" }, { name: "Lamp Shop" })], [false, false]);
}

/* THE NAMESPACE IS THE SHARED ONE, and a catalog's layer is its id's alone. A name planted in the
   catalog, the seed an earlier rule fell back to, must seed nothing. */
function catalogNsTests() {
  const src = sourceText();
  const decl = m => extractDecl(src, m);
  const nsFor = new Function(decl("function eNsFor(") + "\nreturn eNsFor;")();
  const layerOf = c => new Function("eNsFor", "E_NS", decl("function layerNsOf(") + "\nreturn layerNsOf;")(nsFor, "e")(c);
  /* Evaluated with nothing in scope: a declaration that reads the page for a seed throws here. */
  let ns;
  try { ns = new Function(decl("const E_NS=") + "\nreturn E_NS;")(); } catch (e) { ns = "did not run: " + e.message; }
  eq("1008ne3 the engine's namespace is the bare prefix and reads nothing from the page", ns, "e");
  eq("a catalog's layer is its id's, and one with a name and no id is the empty desk's",
     [layerOf({ id: "lamp-shop", name: "Lamp Shop" }) === nsFor("lamp-shop"), layerOf({ name: "Lamp Shop" })], [true, "e"]);
  /* The planted pair proves the scan can see the slot's id and the reader's name. */
  const named = t => /eEmbedded/.test(t);
  eq("1008ne4 no module and no template names a slot for a catalog baked into the page",
     [named(src), named('<script id="eEmbedded"></script>'), named("function eEmbeddedCatalog(){}")], [false, true, true]);
}

/* A CATALOG'S LAYER STAYS ITS OWN. loadPack reads the layer in view and leaves every other
   namespace's pack where it was. */
function layerStaysPutTests() {
  const cp = require("child_process");
  const script = [
    'process.removeAllListeners("warning");',
    'process.on("warning", () => {});',
    'import { pathToFileURL } from "node:url";',
    'import { join } from "node:path";',
    'const root = process.env.LAYER_STAYS_ROOT;',
    'const mod = (n) => pathToFileURL(join(root, "src", "modules", n)).href;',
    'const ST = await import(mod("storage.js"));',
    'const PK = await import(mod("pack.js"));',
    'const own = "eab12~", other = "ecd34~", lone = "e99aa~";',
    'const packOf = (tag) => JSON.stringify({ favourites: [tag] });',
    'const ownPack = packOf("own-card"), otherPack = packOf("other-card"), lonePack = packOf("lone-card");',
    'ST.setLayer(own);',
    'ST.lsSet(own + "Pack", ownPack);',
    'ST.lsSet(other + "Pack", otherPack);',
    'ST.lsSet(lone + "Pack", lonePack);',
    'PK.resetPack();',
    'PK.loadPack();',
    'process.stdout.write(JSON.stringify({',
    '  fav: PK.pack.favourites,',
    '  other: ST.lsGet(other + "Pack") === otherPack,',
    '  lone: ST.lsGet(lone + "Pack") === lonePack',
    '}));'
  ].join("\n");
  const r = cp.spawnSync(process.execPath, ["--input-type=module", "-"], {
    input: script, encoding: "utf8", cwd: E.ROOT, timeout: 60000, windowsHide: true,
    env: Object.assign({}, process.env, { LAYER_STAYS_ROOT: E.ROOT })
  });
  let got = null;
  try { got = JSON.parse(String(r.stdout || "").trim().split(/\r?\n/).filter(Boolean).pop() || "null"); } catch (e) {}
  eq("loadPack reads the layer in view and leaves every other namespace's pack where it was",
     [r.status, got && got.fav, got && got.other, got && got.lone],
     [0, ["own-card"], true, true]);
}

/* THE PACK LOADER TOLERATES AN UNREADABLE LAYER, not JSON or JSON of the wrong shape: the desk starts,
   the catalog shows as delivered, and the unreadable text is not thrown away silently. */
function unreadablePackTests() {
  const cp = require("child_process");
  const script = [
    'process.removeAllListeners("warning");',
    'process.on("warning", () => {});',
    'import { pathToFileURL } from "node:url";',
    'import { join } from "node:path";',
    'const root = process.env.UNREADABLE_PACK_ROOT;',
    'const mod = (n) => pathToFileURL(join(root, "src", "modules", n)).href;',
    'const ST = await import(mod("storage.js"));',
    'const PK = await import(mod("pack.js"));',
    'const cases = [',
    '  "{ unreadable not JSON",',
    '  "123",',
    '  JSON.stringify([1, 2, 3]),',
    '  JSON.stringify("just a string"),',
    '  JSON.stringify({ overrides: [1, 2] }),',
    '  JSON.stringify({ overrides: "bad" }),',
    '  JSON.stringify({ custom: 123 }),',
    '  JSON.stringify({ hidden: 456 }),',
    '  JSON.stringify({ favourites: "nope" }),',
    '  JSON.stringify({ cardOrder: "nope" }),',
    '  JSON.stringify({ baseCards: "nope" }),',
    '];',
    'const results = [];',
    'for (const raw of cases) {',
    '  ST.setLayer("eab12~");',
    '  ST.lsSet("eab12~Pack", raw);',
    '  PK.resetPack();',
    '  let threw = false;',
    '  try { PK.loadPack(); } catch (e) { threw = true; }',
    '  const delivered = !threw && typeof PK.pack === "object" && !Array.isArray(PK.pack)',
    '    && Object.keys(PK.pack).filter(k => /^\\d+$/.test(k)).length === 0',
    '    && typeof PK.pack.overrides === "object" && !Array.isArray(PK.pack.overrides)',
    '    && Object.keys(PK.pack.overrides).length === 0',
    '    && Array.isArray(PK.pack.custom) && PK.pack.custom.length === 0',
    '    && Array.isArray(PK.pack.hidden) && PK.pack.hidden.length === 0',
    '    && Array.isArray(PK.pack.favourites) && PK.pack.favourites.length === 0',
    '    && PK.pack.baseCards === null;',
    '  const kept = ST.lsGet("eab12~Pack") === raw;',
    '  results.push(delivered && kept);',
    '}',
    'process.stdout.write(JSON.stringify(results));',
  ].join("\n");
  const r = cp.spawnSync(process.execPath, ["--input-type=module", "-"], {
    input: script, encoding: "utf8", cwd: E.ROOT, timeout: 60000, windowsHide: true,
    env: Object.assign({}, process.env, { UNREADABLE_PACK_ROOT: E.ROOT })
  });
  let results = [];
  try { results = JSON.parse(r.stdout.trim().split(/\r?\n/).filter(Boolean).pop() || "[]"); } catch (e) {}
  eq("the pack loader tolerates an unreadable layer (not JSON, or JSON of the wrong shape): the desk starts, the catalog shows as delivered, and the unreadable text is kept as it was",
    [r.status === 0, results.length === 11, results.every(Boolean)],
    [true, true, true]);
}

/* EVERY LANGUAGE BUTTON THE HEADER HOLDS ANSWERS A PRESS, however it got there. The desk starts
   again in place (restart.js), which rebuilds the buttons for the new catalog's languages and does
   not run the boot's wiring again. The sync and the boot's wiring sliced out of lang-seg.js over a
   toy control; a press is the element's own handler called on it, as a click calls it. */
function langSegWiringTests() {
  const src = fs.readFileSync(path.join(E.ROOT, "src", "modules", "lang-seg.js"), "utf8");
  const names = ["function syncLangSeg(", "function wireLangSeg("].concat(src.indexOf("function segPress(") > -1 ? ["function segPress("] : []);
  const button = l => ({ dataset: { l: l }, removeAttribute() {}, onclick: null, disabled: false });
  const next = extractDecl(fs.readFileSync(path.join(E.ROOT, "src", "modules", "content-model.js"), "utf8"), "function nextContentLang(");
  const desk = (bootLangs, laterLangs, folded) => {
    const LANGS = bootLangs.slice(), picked = [];
    let kids = [button("en"), button("pl")];
    const seg = { setAttribute() {}, querySelectorAll: () => kids.slice(), replaceChildren: (...k) => { kids = k; } };
    const doc = { createElement: () => button("") };
    const F = new Function("seg", "CONTENT_LANGS", "lang", "applyLangState", "setLang", "segFolded", "document",
      [next].concat(names.map(m => extractDecl(src, m))).join("\n") + "\nreturn {syncLangSeg, wireLangSeg};")(
      seg, LANGS, folded || "en", () => {}, l => picked.push(l), () => !!folded, doc);
    F.syncLangSeg(); F.wireLangSeg();
    LANGS.length = 0; laterLangs.forEach(l => LANGS.push(l));
    F.syncLangSeg();
    /* Folded, the one button on screen is the language being read. */
    kids.filter(b => !folded || b.dataset.l === folded).forEach(b => { if (typeof b.onclick === "function") b.onclick.call(b, { currentTarget: b }); });
    return picked;
  };
  const run = (a, b, f) => { try { return desk(a, b, f); } catch (e) { return "lang-seg did not run: " + e.message; } };
  eq("folded, a press takes the next declared language, round to the first",
     ["en", "pl", "de"].map(l => run(["en", "pl"], ["en", "pl", "de"], l)), [["pl"], ["de"], ["en"]]);
  eq("a language a start in place brings to the header answers a press, as the ones boot saw do",
     run(["en", "pl"], ["en", "de"]), ["en", "de"]);
  eq("and a desk that booted speaking one language answers both presses once a second language arrives",
     run(["en"], ["en", "pl"]), ["en", "pl"]);
}

/* The Electron shell reads the catalog file itself and hands the payload to the page, so it is
   a SECOND reader of the format and nothing else in this harness looks at it. It spoke format 1
   for a day after the engine stopped, and the failure was silent: the shell printed a card count
   and the engine booted empty. */
function shellBridgeFns() {
  const src = shellText(E.ROOT);
  const decls = ["function catalogPayload(", "function isV2("]
    .map(m => extractDecl(src, m)).join("\n");
  return new Function(decls + "\nreturn {catalogPayload,isV2};")();
}
function isSafeDeskIdFn() {
  const src = shellText(E.ROOT);
  const pathMod = { basename: s => { const t = String(s); const i = Math.max(t.lastIndexOf("/"), t.lastIndexOf("\\")); return i < 0 ? t : t.slice(i + 1); } };
  const decls = ["const DESK_ID_RE =", "const DESK_ID_RESERVED =", "function isSafeDeskId("]
    .map(m => extractDecl(src, m)).join("\n");
  return new Function("path", decls + "\nreturn isSafeDeskId;")(pathMod);
}
function shellBridgeTests() {
  const S = shellBridgeFns();
  const V2 = { format: 2, kind: "etiuda-catalog", cards: [{ id: "c1", en: "one" }] };
  const V1 = { format: 1, kind: "playbook-catalog", cards: [{ id: "c1", en: "one" }] };
  const doc = JSON.stringify(V2);
  const took = (text) => { try { const r = S.catalogPayload(text); return S.isV2(r.data) ? r.data.cards.length : "refused-format"; }
                           catch (e) { return "refused-container"; } };

  eq("shell takes a .ec document", took(doc), 1);
  eq("shell refuses the window.E_CATALOG script, which no route reads now (moved from: shell takes the window.E_CATALOG script)", took("window.E_CATALOG = " + doc + ";\n"), "refused-container");
  eq("shell takes a BOM'd document", took("﻿" + doc), 1);
  eq("shell refuses format 1 JSON by format", took(JSON.stringify(V1)), "refused-format");
  const safe = isSafeDeskIdFn();
  eq("isSafeDeskId refuses a separator", safe("foo/bar"), false);
  eq("isSafeDeskId refuses a drive letter", safe("c:foo"), false);
  eq("isSafeDeskId refuses a NUL", safe("ab\0c"), false);
  eq("isSafeDeskId refuses a reserved device name", safe("con"), false);
  eq("isSafeDeskId accepts a minted id", safe("d" + "a".repeat(32)), true);
  eq("shell refuses the old PB_CATALOG script", took("window.PB_CATALOG = " + doc + ";\n"), "refused-container");
  eq("shell refuses an empty file", took("   "), "refused-container");
  /* The order of the two attempts, which is the only thing that can be got wrong quietly: a
     card whose body mentions the global name must not cut the document short. */
  const mentions = JSON.stringify({ format: 2, kind: "etiuda-catalog",
    cards: [{ id: "c1", en: "set window.E_CATALOG = something" }, { id: "c2", en: "two" }] });
  eq("shell parses a document that mentions the global", took(mentions), 2);

  /* A SPAN FILE ON THE SHARE IS READ BEFORE ITS SIGNATURE IS CHECKED, and a walk of it recurses:
     one nested 5,000 deep must come back null, and say so, without throwing. */
  const R = requestFns();
  const sig = { alg: "Ed25519", keyId: "quay-lead", value: "ab".repeat(64) };
  const rolling = { format: 1, kind: "etiuda-stats-span", span: "rolling-30", sig: sig };
  const month = { format: 1, kind: "etiuda-stats-span", span: "this-month", sig: sig };
  const other = { format: 1, kind: "etiuda-stats-span", span: "last-year", sig: sig };
  eq("spanDocument takes a rolling span", R.spanDocument(JSON.stringify(rolling)) && R.spanDocument(JSON.stringify(rolling)).span, "rolling-30");
  eq("spanDocument takes this month", R.spanDocument(JSON.stringify(month)) && R.spanDocument(JSON.stringify(month)).span, "this-month");
  eq("spanDocument refuses a span it does not know", R.spanDocument(JSON.stringify(other)), null);
  const deep = JSON.stringify(rolling).replace(/\}$/, ',"pad":' + "[".repeat(5000) + "]".repeat(5000) + "}");
  let deepGot;
  try { deepGot = R.spanDocument(deep); } catch (e) { deepGot = "threw " + e.name; }
  eq("spanDocument refuses a span nested 5,000 deep, and says so, without throwing",
     [deepGot, R.said.length === 1 && /nests deeper than any span/.test(R.said[0])], [null, true]);
}
/* WHERE THE WINDOW OPENS (feel pass native-2), on the pure half: the rectangle a launch is given
   from what the last run saved and the displays there are now. The round trip through a real
   window is driven outside the suite, since a restored window is one on a display. */
function windowPlaceTests() {
  const src = shellText(E.ROOT);
  const place = new Function(extractDecl(src, "function windowPlace(") + "\nreturn windowPlace;")();
  const SIZE = { width: 1280, height: 880 };
  const main = { x: 0, y: 0, width: 1920, height: 1032 }, left = { x: -1600, y: 100, width: 1600, height: 860 };
  const areas = [main, left];
  const inside = (r, a) => r.x >= a.x && r.y >= a.y && r.x + r.width <= a.x + a.width && r.y + r.height <= a.y + a.height;
  const J = JSON.stringify;
  eq("a first launch opens at the opening size, centred on the primary's work area",
    J(place(null, areas, main, SIZE)), J({ x: 320, y: 76, width: 1280, height: 880, maximized: false }));
  eq("a saved rectangle inside a work area comes back as it was, maximised included",
    J(place({ x: 40, y: 30, width: 1000, height: 700, maximized: true }, areas, main, SIZE)),
    J({ x: 40, y: 30, width: 1000, height: 700, maximized: true }));
  eq("a rectangle on the display to the left, at negative x, stays on that display",
    J(place({ x: -1500, y: 200, width: 900, height: 600, maximized: false }, areas, main, SIZE)),
    J({ x: -1500, y: 200, width: 900, height: 600, maximized: false }));
  const gone = place({ x: 6000, y: 6000, width: 1000, height: 700, maximized: true }, areas, main, SIZE);
  eq("a rectangle on a display that has gone opens centred on the primary, not maximised",
    J(gone), J({ x: 320, y: 76, width: 1280, height: 880, maximized: false }));
  const hanging = place({ x: 1700, y: 900, width: 1000, height: 700, maximized: false }, areas, main, SIZE);
  eq("a rectangle hanging off a work area's corner is moved wholly inside it",
    [inside(hanging, main), hanging.width, hanging.height], [true, 1000, 700]);
  const big = place({ x: -1700, y: 50, width: 2400, height: 1400, maximized: false }, areas, main, SIZE);
  eq("a rectangle larger than its work area is cut to it", J(big), J({ x: -1600, y: 100, width: 1600, height: 860, maximized: false }));
  const small = { x: 0, y: 0, width: 1366, height: 728 };
  eq("the opening size is cut to a small primary work area as well",
    J(place(null, [small], small, SIZE)), J({ x: 43, y: 0, width: 1280, height: 728, maximized: false }));
  eq("a file that is not a rectangle is read as no file",
    [place({ x: "a", y: 0, width: 10, height: 10 }, areas, main, SIZE).x, place({ x: 0, y: 0, width: -5, height: 10 }, areas, main, SIZE).x,
     place(["x"], areas, main, SIZE).x, place({ x: 0, y: 0, width: 800, height: 600, maximized: "yes" }, areas, main, SIZE).maximized],
    [320, 320, 320, false]);
}
/* THE SHIPPED SAMPLE'S FOLDER IS NEVER NAMED (feel pass, the offer's "app.asar\shell"): the shell
   hands the page no folder for a file it ships, and the page says in words where the file came
   from, in the offer and in About alike. */
function shippedFileTests() {
  const shell = shellText(E.ROOT);
  const inAsar = "C:\\Users\\someone\\AppData\\Local\\Programs\\Etiuda\\resources\\app.asar\\shell";
  const own = "C:\\Users\\someone\\Documents\\Etiuda";
  let S = null;
  try {
    S = new Function("path", "BUILT_IN_DIR", ["function isBuiltIn(", "function folderShown("]
      .map(m => extractDecl(shell, m)).join("\n") + "\nreturn {isBuiltIn,folderShown};")(path.win32, inAsar);
  } catch (e) { S = null; }
  eq("the shell tells a shipped file from one in the catalog folder",
    S ? [S.isBuiltIn(inAsar + "\\sample-catalog.ec"), S.isBuiltIn(own + "\\sample-catalog.ec"), S.isBuiltIn("")] : "no isBuiltIn in shell/main.js",
    [true, false, false]);
  eq("the folder the page is handed is empty for a shipped file and the file's own folder otherwise",
    S ? [S.folderShown(inAsar + "\\sample-catalog.ec"), S.folderShown(own + "\\team.ec"), S.folderShown("")] : "no folderShown in shell/main.js",
    ["", own, ""]);
  eq("no send to the page names the loaded file's folder except through folderShown",
    (shell.match(/path\.dirname\(catalogFrom\)/g) || []).length, 0);
  const offer = fs.readFileSync(path.join(E.ROOT, "src", "modules", "catalog-offer.js"), "utf8");
  let found = null;
  try {
    found = new Function("t", "esc", "eCatalogFolder", "eCatalogFolderShort",
      extractDecl(offer, "function eFoundHtml(") + "\nreturn eFoundHtml;")(s => s, s => s, () => own, s => s);
  } catch (e) { found = null; }
  const said = found ? found("sample-catalog.ec", inAsar, true) : "";
  eq("the offer says a shipped file comes with Etiuda Desk and names no folder, even one it is handed",
    [/comes with Etiuda Desk/.test(said), said.indexOf("asar") < 0, said.indexOf("sample-catalog.ec") > -1], [true, true, true]);
  eq("a file from the catalog folder is still located in it",
    found ? /Located as .*sample-catalog\.ec.* in .*Documents/.test(found("sample-catalog.ec", own, false)) : "no eFoundHtml", true);
}
/* THE RAIL IS IN THE FIRST FRAME (feel pass, the rail arriving about 120 ms after the cards at
   launch): boot ends by placing the panel in its own task, after the last statement that moves the
   header, and the panel lands without its fade. The placement is sliced and run on stubs that log
   the order of what it does; the frame itself is the verifier's composed capture. */
function railPlacementTests() {
  const panel = fs.readFileSync(path.join(E.ROOT, "src", "modules", "rail-panel.js"), "utf8");
  const log = [];
  const rail = { style: { set transition(v) { log.push("transition=" + (v || "(sheet)")); }, get transition() { return ""; } } };
  const body = { ready: false };
  let place = null;
  try {
    place = new Function("$", "syncRailGeometry", "getComputedStyle",
      extractDecl(panel, "function placeRailNow(") + "\nreturn placeRailNow;")(
      sel => sel === "#intentRail" ? rail : null,
      () => { body.ready = true; log.push("geometry"); },
      el => { log.push("style read, ready " + body.ready); return { opacity: "1" }; });
  } catch (e) { place = null; }
  if (place) place();
  eq("the panel is placed in one task: transition off, geometry, a style read with the panel ready, transition back",
    place ? log : "no placeRailNow in rail-panel.js",
    ["transition=none", "geometry", "style read, ready true", "transition=(sheet)"]);
  const main = fs.readFileSync(path.join(E.ROOT, "src", "main.js"), "utf8");
  const at = s => main.indexOf(s);
  eq("boot places the panel after the chrome is translated and before it reports a boot",
    [at("railPanel.placeRailNow()") > at("uiLang.translateChrome()"), at("uiLang.translateChrome()") > -1,
     at("railPanel.placeRailNow()") > -1 && at("railPanel.placeRailNow()") < at("E_BOOT_OK();")],
    [true, true, true]);
}
/* A PAGE THAT STOPPED COMES BACK WHOLE (feel pass, the crash reload): every reload the shell makes
   after the page stopped is marked for the host answer, which says so once, and the boot guard then
   holds the first frame until boot has ended, as for a reload the page asks for itself. The guard is
   run here as it stands in the template, on stubs; the frames are the verifier's capture. */
function recoveryTests() {
  /* The shell's code but the watch, whose reloads are counted apart (tests/shell-code.cjs). */
  const shell = shellFiles(shellText(E.ROOT)).filter(([n]) => n !== "page-watch.cjs").map(([, t]) => t).join("\n");
  let watch = "";
  try { watch = fs.readFileSync(path.join(E.ROOT, "shell", "page-watch.cjs"), "utf8"); } catch (e) { watch = ""; }
  const reloads = t => (t.match(/\.reload\(\)/g) || []).length;
  eq("every reload the shell makes of the page goes through the watch's recover(), where the desk marks it first",
    [reloads(shell), reloads(watch), /const recover = \(\) => \{ if \(o\.reloading\) o\.reloading\(\); win\.webContents\.reload\(\); \};/.test(watch),
     /reloading: \(\) => \{ recovering\.add\(win\.webContents\.id\); \},/.test(shell)],
    [0, 1, true, true]);
  eq("the host answer says so once, by taking the mark", /recovering: recovering\.delete\(e\.sender\.id\),/.test(shell), true);
  const preload = fs.readFileSync(path.join(E.ROOT, "shell", "preload.js"), "utf8");
  eq("the preload hands the page that answer", /recovering: !!host\.recovering,/.test(preload), true);
  eq("and the last loss's reason rides the same answer to the page, which Maintenance shows",
    [/lostPage: e\.sender\.etiudaLost \|\| null,/.test(shell), /lostPage: host\.lostPage \|\| null,/.test(preload)], [true, true]);
  const tpl = fs.readFileSync(path.join(E.ROOT, "src", "template.html"), "utf8");
  const m = /<script>([\s\S]*?)<\/script>/.exec(tpl);
  const guard = m ? m[1] : "";
  const run = (host, store, quiet) => {
    const cls = new Set(), head = [];
    const el = () => ({ style: { setProperty() {} }, setAttribute(k, v) { this[k] = v; },
      blocking: { supports: w => w === "render" }, appendChild() {} });
    const sb = {
      document: { documentElement: { classList: { add: (...c) => c.forEach(x => cls.add(x)), remove: (...c) => c.forEach(x => cls.delete(x)),
        contains: c => cls.has(c) }, style: { setProperty() {} } },
        head: { appendChild: n => head.push(n) }, createElement: el, getElementById: () => null, querySelector: () => null },
      sessionStorage: { getItem: k => store[k] || null, removeItem: k => { delete store[k]; }, setItem: (k, v) => { store[k] = v; }, clear() {} },
      localStorage: { getItem: () => null, setItem() {}, removeItem() {}, key: () => null, length: 0 },
      matchMedia: q => ({ matches: !!quiet && /reduced-motion/.test(q) }),
      location: { hash: "", href: "file:///x/etiuda.html", protocol: "file:", origin: "null" },
      navigator: { languages: ["en-US"], language: "en-US", cookieEnabled: true },
      setTimeout: () => 0, requestAnimationFrame: () => 0, addEventListener() {}
    };
    sb.window = sb; sb.E_HOST = host; sb.self = sb; sb.top = sb;
    require("vm").runInNewContext(guard, sb);
    const hold = head.filter(n => n.rel === "expect" && n.blocking === "render");
    return [cls.has("e-arriving"), hold.length];
  };
  let got;
  const seen = { eLaunched: "1" };
  try {
    got = [run({ recovering: true }, seen), run({ recovering: true }, {}), run({ recovering: false }, seen),
      run(null, { eArriving: "1", eLaunched: "1" }), run(null, {}), run(null, {}, true)];
  } catch (e) { got = "the boot guard threw: " + e.message; }
  /* The page no longer reloads itself to change catalogs, so a session mark alone, which only that
     reload wrote, holds nothing. A launch, the session's first load with motion on, is held for the opening
     (the opening animation should play right away, with no empty state desk showing up
     before it starts playing); a load the session has launched before, and a quiet one, are not. */
  eq("the guard holds the first frame for the shell's recovery and for a launch, once each, and for nothing else: not a load the session launched before, a stray session mark or a quiet desk",
    got, [[true, 1], [true, 1], [false, 0], [false, 0], [false, 1], [false, 0]]);
}
/* THE FIRST PAINT READS THE SETTINGS WHERE THEY ARE KEPT: an installed Etiuda keeps them in its desk
   file and never in localStorage, so the head script reads the desk the shell hands it, once, and
   storage.js takes that copy rather than reading the file again. The head script runs in a VM on
   stubs, as recoveryTests runs it; what the first frame looks like is the verifier's. */
function headPrefsTests() {
  const tpl = fs.readFileSync(path.join(E.ROOT, "src", "template.html"), "utf8");
  const m = /<script>([\s\S]*?)<\/script>/.exec(tpl);
  const guard = m ? m[1] : "";
  const run = (deskKeys, lsKeys, width) => {
    const cls = new Set(), props = {};
    let reads = 0;
    const host = deskKeys ? { deskRead: () => { reads++; return JSON.stringify(deskKeys); }, deskSave: () => true } : null;
    const sb = {
      document: { documentElement: { classList: { add: (...c) => c.forEach(x => cls.add(x)), remove: (...c) => c.forEach(x => cls.delete(x)),
        contains: c => cls.has(c) }, style: { setProperty: (k, v) => { props[k] = v; } } },
        head: { appendChild() {} }, createElement: () => ({ setAttribute() {}, blocking: { supports: () => true } }),
        getElementById: () => null, querySelector: () => null },
      sessionStorage: { getItem: () => null, removeItem() {}, setItem() {}, clear() {} },
      localStorage: { getItem: k => (k in lsKeys ? lsKeys[k] : null), setItem() {}, removeItem() {}, key: () => null, length: 0 },
      matchMedia: () => ({ matches: false }), location: { hash: "", href: "file:///x/etiuda.html", protocol: "file:", origin: "null" },
      navigator: { languages: ["en-US"], language: "en-US", cookieEnabled: true }, innerWidth: width,
      setTimeout: () => 0, requestAnimationFrame: () => 0, addEventListener() {}
    };
    sb.window = sb; sb.self = sb; sb.top = sb; sb.E_HOST = host;
    require("vm").runInNewContext(guard, sb);
    return { still: cls.has("e-still"), off: cls.has("e-pills-off"), h: props["--e-pills-h"] || null, reads,
      handed: sb.eDeskAtBoot ? Object.keys(sb.eDeskAtBoot).length : null };
  };
  const kept = { eMotionOff: "1", ePills: "0", eHdrPills: "1500x37" };
  let got;
  try {
    got = [run(kept, {}, 1500), run(kept, kept, 1500), run(null, kept, 1500)]
      .map(r => [r.still, r.off, r.reads, r.handed]);
  } catch (e) { got = "the head script threw: " + e.message; }
  eq("on a desk the first paint is still and without the category bar as its desk file says, whatever localStorage holds; a browser reads localStorage as before",
    got, [[true, true, 1, 3], [true, true, 1, 3], [true, true, 0, null]]);
  try {
    const shown = { ePills: "1", eHdrPills: "1500x37" };
    got = [run(shown, {}, 1500).h, run(shown, {}, 1280).h, run({}, shown, 1500).h, run(null, shown, 1500).h];
  } catch (e) { got = "the head script threw: " + e.message; }
  eq("on a desk the category bar's last height is reserved from the desk file at the width it was measured at, and not from localStorage",
    got, ["37px", null, null, "37px"]);

  const store = fs.readFileSync(path.join(E.ROOT, "src", "modules", "storage.js"), "utf8");
  const take = handed => {
    let reads = 0;
    const win = { E_HOST: { deskRead: () => { reads++; return JSON.stringify({ eTheme: "dark", eRail: "1" }); }, deskSave: () => true } };
    if (handed !== undefined) win.eDeskAtBoot = handed;
    const desk = new Function("window", extractDecl(store, "function eHostDesk(") + "\nreturn eHostDesk();")(win);
    return [desk ? Object.keys(desk.map).sort().join(",") : null, reads, "eDeskAtBoot" in win];
  };
  try {
    got = [take({ eTheme: "light", eGlassOff: 1 }), take(undefined), take(null)];
  } catch (e) { got = "eHostDesk threw: " + e.message; }
  eq("storage.js takes the desk the head script read, once and without reading the file again, and reads it itself when none was handed",
    got, [["eGlassOff,eTheme", 0, false], ["eRail,eTheme", 1, false], ["eRail,eTheme", 1, false]]);
}
/* A COVERED ARRIVAL FADES FROM A FRAME ITS CONTENT WAS DRAWN IN (feel pass; the shell's recovery is
   what arrives covered now): the boot guard runs in a VM, E_BOOT_OK is called, and the frames and
   paint timing it waits on are handed to it by hand. What the eye sees is the verifier's composed frames. */
function arrivalTests() {
  const tpl = fs.readFileSync(path.join(E.ROOT, "src", "template.html"), "utf8");
  const m = /<script>([\s\S]*?)<\/script>/.exec(tpl);
  const guard = m ? m[1] : "";
  const run = paintTiming => {
    const cls = new Set(), frames = [], seen = [], obs = [];
    const sb = {
      document: { documentElement: { classList: { add: (...c) => c.forEach(x => cls.add(x)), remove: (...c) => c.forEach(x => cls.delete(x)),
        contains: c => cls.has(c) }, style: { setProperty() {} } }, body: { offsetWidth: 1 },
        head: { appendChild() {} }, createElement: () => ({ setAttribute() {}, blocking: { supports: () => true } }),
        getElementById: () => null, querySelector: () => null },
      sessionStorage: { getItem: () => null, removeItem() {}, setItem() {}, clear() {} },
      localStorage: { getItem: () => null, setItem() {}, removeItem() {}, key: () => null, length: 0 },
      matchMedia: () => ({ matches: false }), location: { hash: "", href: "file:///x/etiuda.html", protocol: "file:", origin: "null" },
      navigator: { languages: ["en-US"], language: "en-US", cookieEnabled: true },
      setTimeout: () => 0, requestAnimationFrame: fn => { frames.push(fn); return frames.length; }, addEventListener() {}
    };
    if (paintTiming) {
      sb.performance = { getEntriesByType: () => [] };
      sb.PerformanceObserver = class { constructor(cb) { this.cb = cb; obs.push(this); } observe() {} disconnect() {} };
    }
    sb.window = sb; sb.E_HOST = { recovering: true }; sb.self = sb; sb.top = sb;
    require("vm").runInNewContext(guard, sb);
    const step = what => { seen.push([what, frames.length, cls.has("e-arriving")]); };
    sb.E_BOOT_OK(); step("boot");
    if (paintTiming) { obs.forEach(o => o.cb({ getEntries: () => [] }, o)); step("painted"); }
    while (frames.length) { frames.shift()(); step("frame"); }
    return seen;
  };
  let got;
  try { got = [run(true), run(false)]; } catch (e) { got = "the boot guard threw: " + e.message; }
  eq("the arrival waits for its first frame to be presented, then fades from the next; without paint timing, two frames",
    got, [[["boot", 0, true], ["painted", 1, true], ["frame", 0, false]],
          [["boot", 1, true], ["frame", 1, true], ["frame", 0, false]]]);
  const rule = /html\.e-arriving #pillsSlot\{opacity:([.0-9]+)\}/.exec(tpl);
  eq("held, the content is drawn at a trace rather than not at all, so it is rasterised before its fade",
    rule ? +rule[1] > 0 && +rule[1] < 0.01 : "no e-arriving rule", true);
}
/* THE EMPTY DESK'S MARK AND WHAT WAITS FOR IT (board 952): empty-mark.js hands the empty desk's block to the launch's
   drawing (launch-mark.js, whose own clock the launch legs below hold), and the tour's start, the boot repaint and the
   menu's warm copy wait for that drawing to land. empty-mark.js and the slices of tour.js and on-open.js run in a VM
   on a clock written here; the landing is a stand-in, `land(t)`, so what is asked is when each waiter runs. */
function markLab(o) {
  const read = f => fs.readFileSync(path.join(E.ROOT, "src", "modules", f), "utf8");
  /* o.lift: a plant's line taken out of its file before it runs; o.host: the desk host the page reads. */
  const lift = (f, t) => { if (!o || !o.lift || o.lift.file !== f) return t; const ls = t.split("\n"), at = ls.findIndex(l => l.indexOf(o.lift.tag) >= 0);
    if (at < 0) throw new Error(o.lift.tag + " is not in " + f); ls.splice(at, 1); return ls.join("\n"); };
  const mark = lift("empty-mark.js", read("empty-mark.js")).replace(/^import[^\n]*\n/gm, "").replace(/export\s*\{[^}]*\};?\s*$/, "");
  const tour = lift("tour.js", read("tour.js")), open = lift("on-open.js", read("on-open.js"));
  const slices = [extractDecl(tour, "const TOUR_AUTO_MS="), extractDecl(tour, "function maybeStartTour("),
    extractDecl(open, "let eReadyDone="), extractDecl(open, "let lastGreet;"), extractDecl(open, "function markEReady("),
    extractDecl(open, "function deskLaunch("), extractDecl(open, "function wireOnOpen(")];
  let clock = 0, seq = 0, frames = [], timers = [], landed = null, waiting = [];
  const log = [], warms = [], handed = [], focuses = [], bodyClasses = new Set();
  const sb = {
    mgReduceMotion: () => !!sb.still, fifthPhase: () => 0,
    performance: { now: () => clock },
    requestAnimationFrame: fn => { frames.push({ id: ++seq, fn }); return seq; },
    cancelAnimationFrame: id => { frames = frames.filter(f => f.id !== id); },
    setTimeout: (fn, ms) => { timers.push({ id: ++seq, at: clock + (ms || 0), fn }); return seq; },
    clearTimeout: id => { timers = timers.filter(x => x.id !== id); },
    requestIdleCallback: fn => { timers.push({ id: ++seq, at: clock, fn }); return seq; },
    setInterval: () => 0,
    document: { querySelector: () => null, body: { classList: { add: c => bodyClasses.add(c), remove: c => bodyClasses.delete(c) } } },
    syncLaunchMark: (host, opts) => { handed.push([host, opts]); if (host) landed = false; },
    whenLaunchLanded: fn => { if (landed === false) waiting.push(fn); else fn(); },
    ssSet: () => {}, launchMark: () => null,
    ssGet: () => null, TOUR_AT: "eTourAt", TOUR_STEPS: [], tourRunning: false, tourSeen: () => false, tourInviteDismissed: () => false,
    joinStands: () => false, heedJoin: () => {},
    startTour: () => log.push(["tour", Math.round(clock)]),
    applyUiLang: () => log.push(["repaint", Math.round(clock)]),
    focusFirstEntryOnOpen: () => {}, focusEmptyLoadOnOpen: () => focuses.push(Math.round(clock)), greeting: () => "", dayPart: () => 0, render: () => {},
    warmMenu: () => warms.push(Math.round(clock)),
    /* a desk past the first-opening sign-in: no screen to show, so nothing waits on it */
    bootFirstSignin: () => {}, firstSigninStands: () => false, onFirstSigninClosed: fn => fn()
  };
  sb.window = sb;
  if (o && o.host) sb.E_HOST = o.host;
  if (o && o.signin) {
    /* The real gate-to-screen sequence (signin.js's own state, deskWorks, firstSigninDue, signinChanged and its movers)
       over a view flag the lab owns; the screen's drawing is a stand-in, since what is asked is when the desk's boot
       waits, speaks and takes focus around it. */
    const sg = read("signin.js");
    ["let firstSigninPending=", "function firstSigninStands(", "function firstSigninKeys(", "function onFirstSigninClosed(", "function tellFirstSigninClosed(",
      "function deskWorks(", "function firstSigninDue(", "function openFirstSignin(", "function closeFirstSignin(",
      "function bootFirstSignin(", "function landDoor(", "function raiseDoor(", "const DOOR_LEAVES=", "function doorCover(", "function signinChanged("]
      .forEach(m => slices.push(extractDecl(sg, m)));
    sb.signinHasView = true;
    sb.signinV = { works: !o.signin.due };
    sb.signinHost = () => ({});
    sb.signinRead = v => Object.assign({ offered: [], signedIn: "", works: false }, v || {});
    sb.paintSigninButton = () => {}; sb.paintFirstSignin = () => {}; sb.signinTell = () => {};
    sb.signinShown = () => false; sb.paintSigninPanel = () => {}; sb.signinOpen = false;
    sb.signinCall = () => {}; sb.$ = () => null;
    sb.signinLeftSay = () => {}; sb.tabsRemovedSay = () => {}; /* the left-team line and the removal's notice are drawn outside what this lab asks */
    /* a question over the screen, a recording and whose desk it was are tests/desk-first-signin.mjs's */
    sb.doorAsk = () => null; sb.doorKeys = () => {}; sb.doorWatch = () => {}; sb.doorWatching = null; sb.scCaptureId = "";
    sb.deskLeaving = false; sb.deskChangedHands = () => false; sb.hooks = {};
  }
  require("vm").runInNewContext(mark + "\n" + slices.join("\n") + "\n", sb);
  const timersTo = t => {
    for (;;) {
      const due = timers.filter(x => x.at <= t).sort((a, b) => a.at - b.at || a.id - b.id)[0];
      if (!due) break;
      timers = timers.filter(x => x !== due);
      clock = Math.max(clock, due.at);
      due.fn();
    }
    clock = t;
  };
  const frame = t => { timersTo(t); const run = frames; frames = []; run.forEach(f => f.fn(t)); };
  // The drawing lands at t: what waited runs then, each in the order it asked.
  const land = t => { timersTo(t); landed = true; const w = waiting; waiting = []; w.forEach(fn => fn()); };
  const host = { block: true };
  return { sb, log, warms, handed, focuses, bodyClasses, frame, timersTo, land, make: () => sb.syncEmptyMark(host), host };
}
function markClockTests() {
  let got;
  const unseen = () => { const h = { shown: false, onShown(fn) { h.tell = fn; } }; return h; };
  try {
    const h = unseen(), w = markLab({ host: h });
    w.make(); w.sb.syncEmptyMark(null);
    const [a, b] = w.handed, opts = a && a[1];
    const waits = [!!opts && opts.covered()];
    h.tell();
    waits.push(!!opts && opts.covered());
    got = [!!a && a[0] === w.host, !!opts && opts.still === w.sb.mgReduceMotion && opts.phase === w.sb.fifthPhase && opts.R === 10, waits, !!b && b[0] === null];
  } catch (e) { got = "the lab threw: " + e.message; }
  eq("952c the empty desk's block is handed to the launch's drawing at the desk's own R 10, on its quiet switch and header clock, waiting while the host says its window is not on screen and not once it is, and any other list stops it",
    got, [true, true, [true, false], true]);
  if (process.env.ETIUDA_PLANTS === "off") {
    console.log("  SKIP  952c lifting plant:empty-desk-takes-launch hands the block to nothing");
    console.log("  SKIP  952c lifting plant:mark-waits-shown starts the drawing unseen");
  } else {
    try {
      const w = markLab({ lift: { file: "empty-mark.js", tag: "plant:empty-desk-takes-launch" } });
      w.make(); got = w.handed.length === 0;
    } catch (e) { got = "the lab threw: " + e.message; }
    eq("952c lifting plant:empty-desk-takes-launch hands the block to nothing", got, true);
    try {
      const w = markLab({ host: unseen(), lift: { file: "empty-mark.js", tag: "plant:mark-waits-shown" } });
      w.make(); got = w.handed[0][1].covered() === false;
    } catch (e) { got = "the lab threw: " + e.message; }
    eq("952c lifting plant:mark-waits-shown starts the drawing unseen", got, true);
  }

  try {
    // The launch is handed the same wait: the opts deskLaunch gives launchMark, read while unseen, shown and under a dialog.
    const h = unseen(), w = markLab({ host: h });
    let opts = null, dialog = false;
    w.sb.launchMark = x => { opts = x; return null; };
    w.sb.document.querySelector = sel => sel === "#dotField>div" ? {} : sel === ".modal:not([hidden]):not(.e-gone):not(.ed-rest)" && dialog ? {} : null;
    w.sb.deskLaunch();
    const a = !!opts && opts.covered();
    h.tell();
    const b = !!opts && opts.covered();
    dialog = true;
    got = [a, b, !!opts && opts.covered()];
  } catch (e) { got = "the lab threw: " + e.message; }
  eq("952d the desk's launch waits while its window is not on screen and under a dialog, and not once it is shown with none",
    got, [true, false, true]);

  /* 952i. NOTHING WAITS ON THE WORD FOR EVER: an older shell, a word sent before the page listened, or a harness's stand-in
     never says the window is on screen, and the opening must still start. With no word, the page counts as on screen
     1500 ms after its first frame, 3000 ms after the ask where no frame comes, or when it turns visible from hidden. */
  const silent = o => {
    const h = { shown: false, onShown() {} }, w = markLab(Object.assign({ host: h }, o || {}));
    let vis = null;
    w.sb.document.visibilityState = "hidden";
    w.sb.document.addEventListener = (t, fn) => { if (t === "visibilitychange") vis = fn; };
    w.make();
    const opts = w.handed[0] && w.handed[0][1];
    opts.covered();   // the first ask, which boot makes as the drawing starts
    return { w, covered: () => opts.covered(), turn: () => { w.sb.document.visibilityState = "visible"; if (vis) vis(); } };
  };
  const boundRun = o => {
    const a = silent(o), at0 = a.covered();
    a.w.frame(500); a.w.timersTo(1990);
    const before = a.covered();
    a.w.timersTo(2010);
    return [at0, before, a.covered()];
  };
  try {
    const b = silent(); b.w.timersTo(2990); const nb = b.covered(); b.w.timersTo(3010);
    const c = silent(); c.turn();
    got = [boundRun(), [nb, b.covered()], c.covered()];
  } catch (e) { got = "the lab threw: " + e.message; }
  eq("952i with no word from the host the opening still starts: on screen 1500 ms after the page's first frame, 3000 ms after the ask where no frame comes, or when it turns visible from hidden",
    got, [[true, true, false], [true, false], false]);
  if (process.env.ETIUDA_PLANTS === "off") console.log("  SKIP  952i lifting plant:shown-has-a-bound holds the opening past the first frame's bound");
  else {
    try { got = boundRun({ lift: { file: "empty-mark.js", tag: "plant:shown-has-a-bound" } })[2]; }
    catch (e) { got = "the lab threw: " + e.message; }
    eq("952i lifting plant:shown-has-a-bound holds the opening past the first frame's bound", got, true);
  }

  /* The empty desk R 10 drawing half is retired: the empty desk shows no mark. The tail is rewritten as a leg of the new launch:
     the work's ready frame is asked only once the window is on screen. */
  const readyRun = o => {
    const h = unseen(), w = markLab(Object.assign({ host: h }, o || {})), order = [];
    let opts = null, frames = 0;
    w.sb.launchMark = x => { opts = x; order.push("launch"); return null; };
    w.sb.requestAnimationFrame = fn => { frames++; fn(); return 1; };
    w.sb.document.querySelector = sel => sel === "#dotField>div" ? {} : null;
    w.sb.deskLaunch();
    return { h, order, frames: () => frames };
  };
  try {
    const r = readyRun(), before = r.frames();
    r.h.tell();
    got = [r.order, before, r.frames()];
  } catch (e) { got = "the lab threw: " + e.message; }
  eq("the work's ready frame is asked only once the window is on screen",
    got, [["launch"], 1, 2]);


  const tourRun = (o, landAt) => { const c = markLab(o); c.make(); c.sb.maybeStartTour(); c.land(landAt); c.timersTo(4000); return c.log; };
  try {
    const n = markLab(); n.sb.maybeStartTour(); n.timersTo(4000);
    got = [tourRun(null, 1700), tourRun(null, 600), n.log];
  } catch (e) { got = "the lab threw: " + e.message; }
  eq("952f the first run's tour starts 200 ms after the empty desk's mark has landed, never before 1300 ms, and with no mark at 1300 ms",
    got, [[["tour", 1900]], [["tour", 1300]], [["tour", 1300]]]);
  if (process.env.ETIUDA_PLANTS === "off") console.log("  SKIP  952f lifting plant:tour-waits-landing never starts the tour");
  else {
    try { got = tourRun({ lift: { file: "tour.js", tag: "plant:tour-waits-landing" } }, 1700); }
    catch (e) { got = "the lab threw: " + e.message; }
    eq("952f lifting plant:tour-waits-landing never starts the tour", got, []);
  }

  try {
    // A reload in the middle of the tour, parked on a step: the mark landing at 1700, then no mark.
    const park = r => { r.sb.ssGet = () => "name"; r.sb.tourSeen = () => true; r.sb.TOUR_STEPS = [{ id: "load" }, { id: "name" }];
      r.sb.startTour = at => r.log.push(["tour", Math.round(r.sb.performance.now()), at]); };
    const c = markLab(); park(c); c.make(); c.sb.maybeStartTour(); c.land(1700); c.timersTo(4000);
    const n = markLab(); park(n); n.sb.maybeStartTour(); n.timersTo(4000);
    got = [c.log, n.log];
  } catch (e) { got = "the lab threw: " + e.message; }
  eq("a tour resumed after a reload waits for the mark to land as a first run does, and without one comes at 300 ms as before",
    got, [[["tour", 1900, 1]], [["tour", 300, 1]]]);

  try {
    // With a mark and without one: the chrome's language is applied as wireOnOpen runs, before either frame.
    const c = markLab(); c.make(); c.sb.wireOnOpen(); c.frame(10); c.frame(20); c.land(1700); c.timersTo(4000);
    const n = markLab(); n.sb.wireOnOpen(); n.frame(10); n.frame(20); n.timersTo(4000);
    got = [c.log, n.log];
  } catch (e) { got = "the lab threw: " + e.message; }
  eq("the chrome speaks its language from the first paint: applyUiLang runs at boot, not deferred to the landing",
    got, [[["repaint", 0]], [["repaint", 0]]]);

  try {
    const c = markLab(); c.make(); c.sb.wireOnOpen(); c.frame(10); c.frame(20); c.land(1700); c.timersTo(4000);
    const n = markLab(); n.sb.wireOnOpen(); n.frame(10); n.frame(20); n.timersTo(4000);
    got = [c.warms, n.warms];
  } catch (e) { got = "the lab threw: " + e.message; }
  eq("the menu's warm copy is drawn once, 900 ms after the mark has landed, and 900 ms after boot without one",
    got, [[2600], [900]]);

  /* A FIRST OPENING WITH THE SIGN-IN SCREEN: the six boot rules above are held by a desk past the screen; here the screen
     stands. Its first paint is the chrome in its own language and no screen yet (a launch) or the screen at once (none);
     the warm copy keeps its 900 ms; an unseated view leaves the screen standing and the empty desk's focus waits until a
     working view lowers it; a desk with no screen due takes it at the landing as before. */
  try {
    const snap = w => [w.bodyClasses.has("e-first-signin"), w.sb.firstSigninStands(), w.focuses.slice(), w.warms.slice(), w.log.slice()];
    const c = markLab({ signin: { due: true } }); c.make(); c.sb.wireOnOpen(); c.frame(10); c.frame(20);
    const bootC = snap(c);
    c.land(1700); c.timersTo(4000);
    c.sb.signinChanged({ works: false });
    const heldC = snap(c); c.sb.signinChanged({ works: true }); const doneC = snap(c);
    const n = markLab({ signin: { due: true } }); n.sb.wireOnOpen(); n.frame(10); n.frame(20); n.timersTo(4000);
    const heldN = snap(n); n.sb.signinChanged({ works: true }); const doneN = snap(n);
    const k = markLab({ signin: { due: false } }); k.make(); k.sb.wireOnOpen(); k.frame(10); k.frame(20); k.land(1700); k.timersTo(4000);
    got = [bootC, heldC, doneC, heldN, doneN, snap(k)];
  } catch (e) { got = "the lab threw: " + e.message; }
  eq("a first opening with the sign-in screen: the chrome speaks its language at boot, the warm copy keeps its timing, and the empty desk's focus waits for the screen's answer and then comes as before",
    got, [[false, true, [], [], [["repaint", 0]]], [true, true, [], [2600], [["repaint", 0]]], [false, false, [4000], [2600], [["repaint", 0]]],
      [true, true, [], [900], [["repaint", 0]]], [false, false, [4000], [900], [["repaint", 0]]],
      [false, false, [1700], [2600], [["repaint", 0]]]]);
}
/* THE LAUNCH MARK: launch-mark.js runs in a VM on a page, a clock, a frame queue and a promise written here (the
   promise settles in the same task, so a timeline is read without awaiting). Its figure is held to fifth.js's, its
   landing to the lattice, its give-way to max(the floor, the work ready) and to the first key, click or wheel. */
class LaunchSyncPromise {
  constructor(ex) {
    this.s = 0; this.v = undefined; this.cb = [];
    try { ex(v => this.settle(1, v), v => this.settle(2, v)); } catch (e) { this.settle(2, e); }
  }
  settle(s, v) {
    if (this.s) return;
    if (s === 1 && v && typeof v.then === "function") { v.then(x => this.settle(1, x), x => this.settle(2, x)); return; }
    this.s = s; this.v = v;
    const cb = this.cb; this.cb = []; cb.forEach(f => f());
  }
  then(ok, no) {
    return new LaunchSyncPromise((res, rej) => {
      const run = () => {
        const f = this.s === 1 ? ok : no;
        if (typeof f !== "function") { (this.s === 1 ? res : rej)(this.v); return; }
        try { res(f(this.v)); } catch (e) { rej(e); }
      };
      if (this.s) run(); else this.cb.push(run);
    });
  }
  static resolve(v) { return v instanceof LaunchSyncPromise ? v : new LaunchSyncPromise(r => r(v)); }
  static all(a) {
    return new LaunchSyncPromise((res, rej) => {
      const out = []; let n = a.length;
      if (!n) res(out);
      a.forEach((p, i) => LaunchSyncPromise.resolve(p).then(v => { out[i] = v; if (--n === 0) res(out); }, rej));
    });
  }
}
function launchLab(o) {
  o = o || {};
  let src = fs.readFileSync(path.join(E.ROOT, "src", "modules", "launch-mark.js"), "utf8")
    .replace(/^import[^\n]*\n/gm, "")
    .replace(/export\s*\{[^}]*\};?\s*$/, "");
  if (o.open) {
    const openFile = fs.readFileSync(path.join(E.ROOT, "src", "modules", "on-open.js"), "utf8");
    src += "\n" + ["let eReadyDone=", "let lastGreet;", "function markEReady(", "function deskLaunch(", "function wireOnOpen("]
      .map(m => extractDecl(openFile, m)).join("\n");
  }
  let clock = 0, seq = 0, frames = [], timers = [];
  const drawn = { arc: 0, image: 0 }, heard = [], ros = [];
  const ctx = new Proxy({}, { get: (t, k) => k === "arc" ? () => { drawn.arc++; } : k === "drawImage" ? () => { drawn.image++; }
    : k === "createRadialGradient" ? () => ({ addColorStop() {} }) : () => {}, set: () => true });
  const doc = { activeElement: null };
  function el(tag, rect) {
    const e = { tagName: tag, className: "", children: [], parentNode: null, attrs: {}, rect: rect || { left: 0, top: 0, width: 0, height: 0 },
      style: { setProperty(k, v) { this[k] = v; }, removeProperty(k) { delete this[k]; } },
      setAttribute(k, v) { this.attrs[k] = v; },
      get isConnected() { for (let n = this; n; n = n.parentNode) if (n === doc.body) return true; return false; },
      get offsetWidth() { return this.rect.width; }, get offsetHeight() { return this.rect.height; },
      getBoundingClientRect() { return this.rect; },
      appendChild(c) { c.parentNode = this; this.children.push(c); return c; },
      insertBefore(c) { if (c.parentNode) c.remove(); c.parentNode = this; this.children.unshift(c); return c; },
      remove() { if (this.parentNode) this.parentNode.children = this.parentNode.children.filter(x => x !== this); this.parentNode = null; },
      contains(x) { for (; x; x = x.parentNode) if (x === this) return true; return false; },
      querySelector(s) {
        const isId = s.charAt(0) === "#";
        const want = isId ? s.slice(1) : s.replace(/^\./, "");
        for (const c of this.children) {
          const hit = isId ? c.id === want : (" " + c.className + " ").indexOf(" " + want + " ") >= 0;
          if (hit) return c;
          const d = c.querySelector(s);
          if (d) return d;
        }
        return null;
      },
      getContext: () => ctx, focus() { doc.activeElement = e; }, value: "", fired: [], dispatchEvent(ev) { this.fired.push(ev.type); },
      scrollTop: 0, scrollLeft: 0, click() { this.dispatchEvent({ type: "click" }); }
    };
    const set = new Set();
    e.classList = { add: c => set.add(c), remove: c => set.delete(c), contains: c => set.has(c) || (" " + e.className + " ").indexOf(" " + c + " ") >= 0 };
    return e;
  }
  doc.body = el("body"); doc.documentElement = el("html");
  doc.createElement = t => {
    const e = t === "div" ? el(t, { left: 300, top: 180, width: 980, height: 580 }) : el(t);
    if (t === "canvas") {
      let w = 0, h = 0;
      e.sizeSets = 0;
      Object.defineProperty(e, "width", { get() { return w; }, set(v) { w = v >>> 0; e.sizeSets++; } });
      Object.defineProperty(e, "height", { get() { return h; }, set(v) { h = v >>> 0; } });
    }
    return e;
  };
  const takesPointer = n => {
    if (!n || n === doc.documentElement) return false;
    if (n.style && n.style.pointerEvents === "none") return false;
    if (n.classList && n.classList.contains("e-going")) return false;
    if ((" " + (n.className || "") + " ").indexOf(" e-opening ") >= 0) return false;
    if (doc.body.classList && doc.body.classList.contains("e-launch")) {
      for (let a = n; a && a !== doc.body; a = a.parentNode) {
        if (a.id === "pageScroll" || a.id === "pillsSlot" || a.id === "main" || a.id === "intentRail" || a.id === "intentComboWrap") return false;
        if ((" " + (a.className || "") + " ").indexOf(" row-main ") >= 0) return false;
      }
    }
    return true;
  };
  const covers = (n, x, y) => {
    if (n.classList && n.classList.contains("e-launch-veil")) return true;
    const r = n.rect;
    return !!(r && r.width > 0 && r.height > 0 && x >= r.left && y >= r.top && x < r.left + r.width && y < r.top + r.height);
  };
  doc.elementFromPoint = (x, y) => {
    let found = null;
    const walk = n => {
      if (!n || n === doc.documentElement) return;
      if (takesPointer(n) && covers(n, x, y)) found = n;
      for (const c of n.children || []) walk(c);
    };
    walk(doc.body);
    return found;
  };
  doc.querySelector = s => doc.body.querySelector(s);
  const sb = {
    document: doc, Promise: LaunchSyncPromise, devicePixelRatio: 1, innerHeight: 760,
    performance: { now: () => clock },
    requestAnimationFrame: fn => { frames.push({ id: ++seq, fn }); return seq; },
    cancelAnimationFrame: id => { frames = frames.filter(f => f.id !== id); },
    setTimeout: (fn, ms) => { timers.push({ id: ++seq, at: clock + (ms || 0), fn }); return seq; },
    clearTimeout: id => { timers = timers.filter(x => x.id !== id); },
    getComputedStyle: () => ({ color: "#0e67d8", getPropertyValue: () => "" }),
    ResizeObserver: class { constructor(fn) { this.fn = fn; ros.push(this); } observe() {} disconnect() {} },
    MutationObserver: class { observe() {} disconnect() {} },
    addEventListener: (ev, fn) => heard.push({ ev, fn }),
    removeEventListener: (ev, fn) => { const i = heard.findIndex(h => h.ev === ev && h.fn === fn); if (i >= 0) heard.splice(i, 1); },
    Event: class { constructor(type, o) { this.type = type; Object.assign(this, o || {}); } }
  };
  sb.window = sb;
  sb.setFifthPhase = phi => { sb.lastSetFifthPhase = phi; };
  if (o.open) {
    sb.ssGet = () => null;
    sb.ssSet = () => {};
    sb.mgReduceMotion = () => !!o.still;
    sb.markCovered = () => false;
    sb.fifthPhase = () => 0;
    sb.afterShown = fn => fn();
    sb.focusFirstEntryOnOpen = () => {};
    sb.focusEmptyLoadOnOpen = () => {};
    sb.greeting = () => ""; sb.dayPart = () => 0;
    sb.render = () => {};
    sb.warmMenu = () => {};
    sb.bootFirstSignin = () => {}; sb.firstSigninStands = () => false; sb.onFirstSigninClosed = fn => fn(); /* no first sign-in to show */
    sb.setInterval = () => 0;
    sb.applyUiLang = () => { if (typeof o.onLang === "function") o.onLang(); };
  }
  require("vm").runInNewContext(src + "\nfunction __k(){ return lmK; }\nfunction __R(){ return LAUNCH_R; }\nfunction __phase(k, ms){ return lmPhaseAt(k, ms); }\n", sb);
  // Each lab's spot stands at a fixed place in its veil; the region is the dot field's box.
  const region = el("div", { left: 300, top: 180, width: 980, height: 580 });
  const timersTo = t => {
    for (;;) {
      const due = timers.filter(x => x.at <= t).sort((a, b) => a.at - b.at || a.id - b.id)[0];
      if (!due) break;
      timers = timers.filter(x => x !== due);
      clock = Math.max(clock, due.at);
      due.fn();
    }
    clock = t;
  };
  const send = (ev, target, props) => {
    const e = Object.assign({ target: target || doc.body, prevented: false, stopped: false,
      preventDefault() { this.prevented = true; }, stopPropagation() { this.stopped = true; } }, props || {});
    heard.filter(h => h.ev === ev).slice().forEach(h => h.fn(e));
    return e;
  };
  let open = null;
  const ready = new LaunchSyncPromise(r => { open = r; });
  const launch = extra => {
    const h = sb.launchMark(Object.assign({ app: "desk", region, ready, still: () => !!o.still, covered: () => !!o.covered() }, extra || {}));
    const spot = h.veil.querySelector(".e-fifth-spot");
    if (spot) spot.rect = { left: 650, top: 290, width: 280, height: 280 };
    return h;
  };
  if (!o.covered) o.covered = () => false;
  // a frame run at t, stamped `stamp` where the page began it before a long task, else at t
  const frame = (t, stamp) => { timersTo(t); const run = frames; frames = []; run.forEach(x => x.fn(stamp == null ? t : stamp)); };
  // frames every `every` ms (the display's 60 a second unless given) up to `until`, the timers between them
  const play = (until, every) => { const d = every || 1000 / 60; for (let t = clock + d; t <= until; t += d) frame(t); timersTo(until); };
  // a resize as the page's observers meet it: every ResizeObserver made so far is called
  const resize = () => ros.forEach(r => r.fn([]));
  return { sb, doc, el, timersTo, send, launch, ready: () => open(), frames: () => frames.length, frame, play, resize, drawn, heard,
    k: () => sb.__k(), now: () => clock };
}
/* The engine's own Polish for one chrome word, read through t() with the interface language stored as pl. */
function polishWord(en) {
  const src = fs.readFileSync(path.join(E.ROOT, "src", "modules", "ui-lang.js"), "utf8")
    .replace(/^import[^\n]*\n/gm, "").replace(/export\s*\{[^}]*\};?\s*$/, "");
  const box = { lsGet: k => k === "eUiLang" ? "pl" : null, navigator: { languages: ["pl-PL"], language: "pl-PL" } };
  require("vm").runInNewContext(src + "\nglobalThis.__t = t;\n", box);
  return box.__t(en);
}
function launchMarkTests() {
  const read = f => fs.readFileSync(path.join(E.ROOT, "src", "modules", f), "utf8");
  const PHI0 = Math.PI / 4, PHI1 = PHI0 + Math.PI;
  let got;

  try {
    // fifth.js in a VM of its own, with nothing but its figure called
    const fifth = { performance: { now: () => 0 }, requestAnimationFrame: () => 0, document: {}, mgReduceMotion: () => true };
    require("vm").runInNewContext(read("fifth.js").replace(/^import[^\n]*\n/gm, "").replace(/export\s*\{[^}]*\};?\s*$/, "")
      + "\nglobalThis.__f = { fifthBand, fifthLay, fifthRadius };", fifth);
    const L = launchLab(), F10 = L.sb.launchFigure(10), F7 = L.sb.launchFigure(7);
    const lat = { x0: 0.5, y0: 0.5, step: 2, nx: 128, ny: 128 }, to = o => o, lay = (f, phi) => { const out = new Float32Array(lat.nx * lat.ny); f(phi, to, 9, 1, lat, out); return Array.from(out); };
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    got = [same(F10.band(PHI0), fifth.__f.fifthBand(PHI0)), same(F10.band(PHI0 + 1.3), fifth.__f.fifthBand(PHI0 + 1.3)),
      F10.radius() === fifth.__f.fifthRadius(),
      same(lay(F10.lay, PHI0 + 0.7), lay(fifth.__f.fifthLay, PHI0 + 0.7)),
      // the control: at R 7 the figure is not the header's, so the comparison can tell a width
      same(F7.band(PHI0), fifth.__f.fifthBand(PHI0)), L.sb.__R()];
  } catch (e) { got = "the lab threw: " + e.message; }
  eq("the launch mark's figure is fifth.js's at R 10, band, radius and lay, and it launches at R 7",
    got, [true, true, true, true, false, 7]);

  try {
    const L = launchLab(); const h = L.launch(); L.play(200); L.ready(); L.play(3300);
    const phi = L.sb.lastSetFifthPhase;
    got = [h.reason === "time", Math.abs(phi - L.sb.cornerPhase(h.ms / 1000)) < 1e-4];
  } catch (e) { got = "the lab threw: " + e.message; }
  eq("the launch lands on the clock's phase at that moment and hands over without a jump", got, [true, true]);

  try {
    const run = (readyAt, until) => { const L = launchLab(), h = L.launch(); if (readyAt != null) { L.play(readyAt); L.ready(); } L.play(until || 6000); return [h.reason, h.ms]; };
    got = [run(300), run(3500), run(null)];
  } catch (e) { got = "the lab threw: " + e.message; }
  eq("at the display's rate the launch gives way by itself at max(3.25 s, the work ready), and at 4.75 s if the work never says it is",
    got, [["time", 3267], ["time", 3500], ["failsafe", 4750]]);

  try {
    /* A BUSY PAGE GIVES FEW FRAMES: each moves the arrival on by at most two display frames. */
    const starve = every => {
      const L = launchLab(), h = L.launch(); L.frame(0); L.timersTo(50); L.ready();
      let most = 0;
      for (let t = 10; t <= 3000 && !h.reason; t += 10) {
        const was = L.k() ? L.k().ms : 0;
        if (t % every < 10) L.frame(t); else L.timersTo(t);
        if (was < 2900 && L.k()) most = Math.max(most, L.k().ms - was);
      }
      return most;
    };
    got = [starve(300) <= 2000 / 60 + 1e-9, starve(1000 / 60) <= 2000 / 60 + 1e-9];
  } catch (e) { got = "the lab threw: " + e.message; }
  eq("with a frame only every 300 ms each frame moves the flight on by at most two display frames",
    got, [true, true]);

  try {
    const L = launchLab(); L.timersTo(300);
    const h = L.launch(), k = L.k();
    L.frame(400, 30); L.ready();
    const first = k.ms;
    L.frame(800);
    const after = k.ms;
    got = [first, after <= 2000 / 60 + 1e-9];
  } catch (e) { got = "the lab threw: " + e.message; }
  eq("a first frame stamped before the launch with a stall behind it carries the flight no further than two display frames",
    got, [0, true]);

  try {
    /* A MACHINE WITH STALLS: landing comes later than 2.90 s wall clock and still sits on .brand svg (centre within 1 px). */
    const L = launchLab();
    const brand = L.el("div"); brand.className = "brand-tile";
    const brandSvg = L.el("svg", { left: 14, top: 6, width: 25, height: 25 });
    brand.appendChild(brandSvg);
    L.doc.body.appendChild(brand);
    const target = { cx: 14 + 12.5, cy: 6 + 12.5 };
    const h = L.launch(); L.ready();
    // Advance with two 400 ms stalls
    L.play(1000);
    L.frame(1400);
    L.play(2000);
    L.frame(2400);
    L.play(2900);
    const stateAt2900 = L.sb.window.__launchOpeningState ? L.sb.window.__launchOpeningState() : null;
    const distAt2900 = stateAt2900 ? Math.hypot(stateAt2900.cx - target.cx, stateAt2900.cy - target.cy) : 0;
    const notLandedYet = distAt2900 > 1.0;
    while (!h.reason && L.k() && L.k().ms < 2900 && L.now() < 5000) {
      L.frame(L.now() + 1000 / 60);
    }
    const landWallTime = L.now();
    const stateAtLand = L.sb.window.__launchOpeningState ? L.sb.window.__launchOpeningState() : null;
    const distAtLand = stateAtLand ? Math.hypot(stateAtLand.cx - target.cx, stateAtLand.cy - target.cy) : 999;
    got = [notLandedYet, landWallTime > 2900, distAtLand <= 1.0];
  } catch (e) { got = "the lab threw: " + e.message; }
  eq("the landing on .brand svg on a machine with stalls (the landing comes later and still sits on the mark, centre within 1 px)",
    got, [true, true, true]);

  try {
    /* THE HAND-OVER WITH NO PHASE JUMP AFTER A STALL: corner mark continues from the flight's phase. */
    const L = launchLab(); const h = L.launch(); L.ready();
    L.play(2000);
    L.frame(2600); // 600 ms stall
    while (!h.reason && L.now() < 10000) {
      L.frame(L.now() + 1000 / 60);
    }
    const phi = L.sb.lastSetFifthPhase;
    const flightPhase = L.sb.window.__launchOpeningState ? L.sb.window.__launchOpeningState().phase : 0;
    got = [h.reason === "time", Math.abs(phi - flightPhase) < 1e-4];
  } catch (e) { got = "the lab threw: " + e.message; }
  eq("the hand-over with no phase jump after a stall", got, [true, true]);

  try {
    /* A NEAR-ZERO GAP EARLY (a duplicate stamp, two frames in one millisecond) must not slow the rest of the opening:
       steady frames after it land on time, by the clock, not by the failsafe; and so do 144 Hz frames. */
    const landsAt = (every, early) => {
      const L = launchLab(), h = L.launch(); L.ready();
      L.frame(0);
      if (early) L.frame(0.5);
      for (let t = (early ? 0.5 : 0) + every; t < 6000 && !h.reason; t += every) L.frame(t);
      return [h.reason, L.now()];
    };
    const d60 = landsAt(1000 / 60, true), d144 = landsAt(1000 / 144, false), d144e = landsAt(1000 / 144, true);
    const onTime = (r, every) => r[0] === "time" && r[1] <= 3250 + 3 * every;
    /* Faster than 240 Hz no gap sets the estimate: every step is the frame's own dt, never capped, NaN or zero. */
    const L = launchLab(), h = L.launch(); L.ready(); L.frame(0);
    let fast = true, was = 0;
    for (let t = 1000 / 360; t < 6000 && !h.reason; t += 1000 / 360) {
      L.frame(t);
      const ms = L.k() ? L.k().ms : was, step = ms - was;
      if (!h.reason && ms < 2900 && !(Number.isFinite(step) && Math.abs(step - 1000 / 360) < 1e-6)) fast = false;
      was = ms;
    }
    const d360 = [h.reason, L.now()];
    got = [onTime(d60, 1000 / 60), onTime(d144, 1000 / 144), onTime(d144e, 1000 / 144), fast && onTime(d360, 1000 / 360)];
  } catch (e) { got = "the lab threw: " + e.message; }
  eq("a near-zero gap early leaves the opening on time: 60 Hz after a duplicate stamp, 144 Hz, 144 Hz after one, and 360 Hz uncapped",
    got, [true, true, true, true]);

  try {
    /* One 6 ms gap at 60 Hz, and a switch from 120 Hz to 60 Hz, each land by the clock. */
    const onTime = (r, every) => r[0] === "time" && r[1] <= 3250 + 3 * every;
    const landBy = stamps => {
      const L = launchLab(), h = L.launch(); L.ready();
      L.frame(0);
      for (let i = 0; i < stamps.length && !h.reason; i++) L.frame(stamps[i]);
      return [h.reason, L.now()];
    };
    const d60 = 1000 / 60, d120 = 1000 / 120;
    const six = [6];
    for (let t = 6 + d60; t < 7000; t += d60) six.push(t);
    const sw = [];
    for (let t = d120; t < 1500; t += d120) sw.push(t);
    for (let t = sw[sw.length - 1] + d60; t < 7000; t += d60) sw.push(t);
    const a = landBy(six), b = landBy(sw);
    got = [onTime(a, d60), a[0] !== "failsafe", onTime(b, d60), b[0] !== "failsafe"];
  } catch (e) { got = "the lab threw: " + e.message; }
  eq("at 60 Hz with one 6 ms gap early, and with a 120 Hz to 60 Hz switch mid-flight, the landing comes within three frames of 3.25 s and not by the failsafe",
    got, [true, true, true, true]);

  try {
    /* THE FAILSAFE FIRING MID-FLIGHT cuts cleanly to the end state with the corner mark at the flight's phase. */
    const L = launchLab();
    const h = L.launch();
    for (let t = 0; t <= 4700; t += 300) L.frame(t);
    const flightPhaseBefore = L.sb.window.__launchOpeningState().phase;
    L.timersTo(4750);
    const phi = L.sb.lastSetFifthPhase;
    got = [h.reason === "failsafe", Math.abs(phi - flightPhaseBefore) < 1e-4, L.frames() === 0];
  } catch (e) { got = "the lab threw: " + e.message; }
  eq("the failsafe firing mid-flight cuts to the end state with the corner mark at the flight's phase and no fast-forward frame between",
    got, [true, true, true]);

  try {
    const L = launchLab(), h = L.launch(); L.play(200); L.ready();
    L.sb.innerWidth = 1600; L.sb.innerHeight = 900;
    L.play(3300);
    const fig = L.sb.window.__launchOpeningState ? L.sb.window.__launchOpeningState() : null;
    got = [h.reason === "time", fig != null && fig.ended === true];
  } catch (e) { got = "the lab threw: " + e.message; }
  eq("a window resized under the launch still lands on the corner mark and gives way", got, [true, true]);

  try {
    const at = (ev, onVeil) => {
      const L = launchLab(), h = L.launch(); L.timersTo(100); L.ready(); L.timersTo(400);
      const e = L.send(ev, onVeil ? h.veil : L.doc.body);
      const out = L.doc.body.style["--e-launch-out"], cls = [L.doc.body.classList.contains("e-launch"), L.doc.body.classList.contains("e-launch-out")];
      L.timersTo(400 + 139); const up = h.veil.isConnected; L.timersTo(400 + 140);
      return [h.reason, h.ms, e.prevented, e.stopped, out, cls, up, h.veil.isConnected, L.doc.body.classList.contains("e-launch-out"), L.heard.length];
    };
    got = [at("keydown"), at("pointerdown", true), at("pointerdown", false), at("wheel")];
  } catch (e) { got = "the lab threw: " + e.message; }
  eq("a key, a click or a wheel ends the launch at once in 140 ms and stops listening; a key and a click off the mark go on, a click on the mark is eaten",
    got, [["key", 400, false, false, "140ms", [false, true], true, false, false, 0],
      ["click", 400, true, true, "140ms", [false, true], true, false, false, 0],
      ["click", 400, false, false, "140ms", [false, true], true, false, false, 0],
      ["wheel", 400, false, false, "140ms", [false, true], true, false, false, 0]]);

  try {
    const press = () => {
      const L = launchLab();
      const scroll = L.el("div");
      scroll.id = "pageScroll";
      scroll.rect = { left: 0, top: 0, width: 1000, height: 800 };
      const btn = L.el("button");
      btn.rect = { left: 40, top: 80, width: 160, height: 40 };
      scroll.appendChild(btn);
      L.doc.body.appendChild(scroll);
      const h = L.launch();
      L.frame(50);
      const e = L.send("pointerdown", h.veil, { clientX: 80, clientY: 100, button: 0 });
      const atDown = btn.fired.indexOf("click") >= 0;
      L.send("pointerup", btn, { clientX: 82, clientY: 102, button: 0 });
      return [h.reason === "click" && !!h.ended, !atDown && btn.fired.indexOf("click") >= 0, !e.prevented && !e.stopped];
    };
    /* A down on the button and an up off it, or a drag across the list, press nothing; the launch is over either way. */
    const offUp = (x, y) => {
      const L = launchLab();
      const scroll = L.el("div");
      scroll.id = "pageScroll";
      scroll.rect = { left: 0, top: 0, width: 1000, height: 800 };
      const btn = L.el("button");
      btn.rect = { left: 40, top: 80, width: 160, height: 40 };
      scroll.appendChild(btn);
      L.doc.body.appendChild(scroll);
      const h = L.launch();
      L.frame(50);
      L.send("pointerdown", h.veil, { clientX: 80, clientY: 100, button: 0 });
      L.send("pointerup", scroll, { clientX: x, clientY: y, button: 0 });
      return [!!h.ended, btn.fired.indexOf("click") < 0];
    };
    const spin = () => {
      const L = launchLab();
      const scroll = L.el("div");
      scroll.id = "pageScroll";
      scroll.rect = { left: 0, top: 0, width: 1000, height: 800 };
      L.doc.body.appendChild(scroll);
      const h = L.launch();
      L.frame(50);
      L.send("wheel", h.veil, { clientX: 200, clientY: 200, deltaY: 40 });
      return [h.reason === "wheel" && !!h.ended, scroll.scrollTop];
    };
    /* A Ctrl+release presses with Ctrl, so a pill's Ctrl+click still adds to the selection. */
    const ctrlUp = () => {
      const L = launchLab();
      L.sb.MouseEvent = function (type, init) { this.type = type; Object.assign(this, init); };
      const scroll = L.el("div");
      scroll.id = "pageScroll";
      scroll.rect = { left: 0, top: 0, width: 1000, height: 800 };
      const btn = L.el("button");
      btn.rect = { left: 40, top: 80, width: 160, height: 40 };
      let heard = null;
      btn.dispatchEvent = ev => { heard = ev; };
      scroll.appendChild(btn);
      L.doc.body.appendChild(scroll);
      const h = L.launch();
      L.frame(50);
      L.send("pointerdown", h.veil, { clientX: 80, clientY: 100, button: 0, ctrlKey: true });
      L.send("pointerup", btn, { clientX: 80, clientY: 100, button: 0, ctrlKey: true });
      return [!!heard && heard.type === "click", !!heard && heard.ctrlKey === true && heard.bubbles === true];
    };
    got = [press(), spin(), offUp(600, 100), offUp(80, 400), ctrlUp()];
  } catch (e) { got = "the lab threw: " + e.message; }
  eq("during the flight a down and an up on a button press it at the release and the opening is over, a wheel scrolls the list, an up off the button or after a drag presses nothing, and a Ctrl+release presses with Ctrl",
    got, [[true, true, true], [true, 40], [true, true], [true, true], [true, true]]);

  try {
    const sized = dpr => {
      const L = launchLab();
      L.sb.devicePixelRatio = dpr;
      L.sb.innerWidth = 1281;
      L.sb.innerHeight = 769;
      const h = L.launch();
      L.ready();
      L.play(3400);
      const canvas = h.veil.querySelector(".e-opening");
      return [canvas ? canvas.sizeSets : -1, h.reason];
    };
    got = [sized(1.25), sized(1.5)];
  } catch (e) { got = "the lab threw: " + e.message; }
  eq("at dpr 1.25 and 1.5 the canvas is sized once across the opening",
    got, [[1, "time"], [1, "time"]]);

  let word = "";
  try {
    word = polishWord("Settings");
    const boot = (still, skip) => {
      const L = launchLab({ still: still, open: true });
      const btn = L.el("button");
      btn.textContent = "Settings";
      const header = L.el("header");
      header.appendChild(btn);
      const region = L.el("div");
      const field = L.el("div");
      field.id = "dotField";
      field.appendChild(region);
      L.doc.body.appendChild(header);
      L.doc.body.appendChild(field);
      const orig = L.doc.querySelector;
      L.doc.querySelector = s => s === "#dotField>div" ? region : s === "header" ? header : orig(s);
      L.sb.applyUiLang = () => { btn.textContent = word; };
      L.sb.wireOnOpen();
      const atBoot = btn.textContent;
      L.frame(16);
      if (skip) L.send("keydown", L.doc.body, { key: "a" });
      const atFrame = btn.textContent;
      L.timersTo(500);
      const reason = typeof L.sb.launchState === "function" ? L.sb.launchState() : null;
      return [atBoot, atFrame, skip ? (reason && reason.reason) : true, L.now() < 1000];
    };
    got = [boot(true, false), boot(false, true)];
  } catch (e) { got = "the lab threw: " + e.message; }
  eq("a Polish desk under reduced motion, and one skipped at once, shows Polish chrome in its first frame",
    got, [[word, word, true, true], [word, word, "key", true]]);

  try {
    const L = launchLab(), h = L.launch(); L.play(200); L.ready(); L.play(3300);
    const out = L.doc.body.style["--e-launch-out"]; L.timersTo(h.ms + 349); const up = h.veil.isConnected; L.timersTo(h.ms + 350);
    got = [h.reason, out, up, h.veil.isConnected, !!L.k()];
  } catch (e) { got = "the lab threw: " + e.message; }
  eq("given way by itself, the work rises in over 350 ms and the drawing stops with the veil", got, ["time", "350ms", true, false, false]);

  try {
    /* The opening starts on the window's word that it is on screen, not on the next look 150 ms on: the word at 40 ms
       asks for the first frame at once; without the word the look at 150 ms is the first that asks. */
    const word = withWord => {
      let seen = false, tell = null;
      const L = launchLab({ covered: () => !seen });
      L.launch(withWord ? { shown: fn => { if (seen) fn(); else tell = fn; } } : {});
      const before = L.frames();
      L.timersTo(40); seen = true; if (tell) tell();
      const at = L.frames();
      L.timersTo(160);
      return [before, at, L.frames()];
    };
    got = [word(true), word(false)];
  } catch (e) { got = "the lab threw: " + e.message; }
  eq("the opening asks for its first frame on the window's word that it is shown, at once, and not on the next look 150 ms on",
    got, [[0, 1, 1], [0, 0, 1]]);

  try {
    const L = launchLab({ still: true }), h = L.launch(); const framesAsked = L.frames(), dots = L.drawn.arc, img = L.drawn.image;
    L.ready(); L.timersTo(6000);
    // the control: moving, the same launch asks for frames and draws nothing until one comes
    const M = launchLab(); M.launch();
    got = [framesAsked, dots, img, h.reason, h.ms, !L.doc.body.classList.contains("e-launch"), M.frames()];
  } catch (e) { got = "the lab threw: " + e.message; }
  eq("under a quiet switch the mark is painted once, still, with no second paint and no frame asked for, and the page shown at once",
    got, [0, 0, 0, "still", 0, true, 1]);

  try {
    let cover = true;
    const L = launchLab({ covered: () => cover }); L.launch(); L.timersTo(500); const held = L.frames();
    cover = false; L.timersTo(700);
    got = [held, L.frames()];
  } catch (e) { got = "the lab threw: " + e.message; }
  eq("a cover standing at launch holds the arrival until it is gone, so it is seen", got, [0, 1]);

  try {
    const L = launchLab(), q = L.el("input"); L.launch({ focus: () => q }); const before = L.doc.activeElement; L.timersTo(100); L.ready();
    const M = launchLab(), q2 = M.el("input"), other = M.el("button"); other.focus(); M.launch({ focus: () => q2 }); M.timersTo(100); M.ready();
    got = [before === null, L.doc.activeElement === q, M.doc.activeElement === other];
  } catch (e) { got = "the lab threw: " + e.message; }
  eq("the field a first key should reach takes the focus once the work is ready, and never from another that holds it", got, [true, true, true]);

  try {
    // a character typed before the work is ready, where the program routes no typing, reaches its field when it is
    const L = launchLab(), q = L.el("input"); L.launch({ focus: () => q }); L.timersTo(300);
    const k1 = L.send("keydown", null, { key: "m" }), k2 = L.send("keydown", null, { key: "Enter" }), k3 = L.send("keydown", null, { key: "s", ctrlKey: true });
    L.timersTo(600); L.ready(); L.timersTo(700);
    const field = L.doc.activeElement === q; L.doc.activeElement = null;
    const late = L.send("keydown", null, { key: "x" });
    // a key typed into a field that already holds the focus is that field's
    const N = launchLab(), q3 = N.el("input"), other = N.el("input"); other.focus(); N.launch({ focus: () => q3 }); N.timersTo(300);
    const into = N.send("keydown", null, { key: "m" });
    // the control: the desk routes its own typing, so with no field named nothing is held
    const D = launchLab(); D.launch(); D.timersTo(300); const desk = D.send("keydown", null, { key: "m" });
    got = [field, q.value, q.fired, k1.prevented, k2.prevented, k3.prevented, late.prevented, into.prevented, desk.prevented];
  } catch (e) { got = "the lab threw: " + e.message; }
  eq("a character typed before the work is ready is held and handed to the field that takes the focus, and nothing else is held",
    got, [true, "m", ["input"], true, false, false, false, false, false]);

  try {
    // the parts the launch hides take no pointer while hidden, so a click on them falls on nothing unseen
    const tpl = fs.readFileSync(path.join(E.ROOT, "src", "template.html"), "utf8");
    const rule = /body\.e-launch #pageScroll,body\.e-launch #pillsSlot\{([^}]*)\}/.exec(tpl);
    const op = rule && /opacity:([0-9.]+)/.exec(rule[1]), a = op ? +op[1] : NaN;
    got = [!!rule, a > 0 && a < 1 / 255, !!rule && /pointer-events:none/.test(rule[1])];
  } catch (e) { got = "the lab threw: " + e.message; }
  eq("952e the cards, the scenario panel and the category row hidden by the launch take no click, and are painted under the mark at an opacity no screen shows, so the give-way's first frame is not their first paint",
    got, [true, true, true]);
  if (process.env.ETIUDA_PLANTS === "off") console.log("  SKIP  952e lifting plant:launch-work-painted leaves the work unhidden");
  else {
    try {
      const tpl = fs.readFileSync(path.join(E.ROOT, "src", "template.html"), "utf8").split("\n");
      const at = tpl.findIndex(l => l.indexOf("plant:launch-work-painted") >= 0);
      if (at >= 0) tpl.splice(at, 1);
      got = at >= 0 && !/body\.e-launch #pageScroll,body\.e-launch #pillsSlot\{([^}]*)\}/.test(tpl.join("\n"));
    } catch (e) { got = "the lab threw: " + e.message; }
    eq("952e lifting plant:launch-work-painted leaves the work unhidden", got, true);
  }

  try {
    // the screen's null leaves a drawing a launch still stands on
    const L = launchLab(); L.launch(); L.sb.syncLaunchMark(null);
    got = [!!L.k(), L.k() && L.k().launch];
  } catch (e) { got = "the lab threw: " + e.message; }
  eq("a screen with no empty block asks for no mark and leaves the launch's own", got, [true, true]);

  try {
    // the desk's launch: deskLaunch from on-open.js on stubs
    const fn = extractDecl(read("on-open.js"), "function deskLaunch(");
    const desk = (seen, empty) => {
      const calls = [], set = [], handed = [];
      const sb = { ssGet: () => seen, ssSet: (k, v) => set.push([k, v]), mgReduceMotion: () => false, markCovered: () => false,
        fifthPhase: () => 0, requestAnimationFrame: () => 0, Promise, EMPTY_DESK_R: 10, afterShown: f => f(),
        syncEmptyMark: b => handed.push(b),
        document: { querySelector: s => s === "#dotField>div" ? { id: "field" } : s === ".empty-desk" ? empty : null },
        launchMark: o => { calls.push(o); return {}; } };
      require("vm").runInNewContext(fn + "\nglobalThis.__r = deskLaunch();", sb);
      const o = calls[0];
      return [calls.length, set, o ? [o.app, o.region.id, o.still === sb.mgReduceMotion, o.covered === sb.markCovered, typeof o.ready.then,
        o.phase === sb.fifthPhase, o.R || null, o.shown === sb.afterShown] : null, handed.length];
    };
    got = [desk(null, null), desk("1", null), desk(null, { empty: true })];
  } catch (e) { got = "the lab threw: " + e.message; }
  eq("the desk launches once per window over the dot field, on its own quiet switch and dialogs and its header's clock",
    got, [[1, [["eLaunched", "1"]], ["desk", "field", true, true, "function", true, null, true], 0], [0, [], null, 0],
      [1, [["eLaunched", "1"]], ["desk", "field", true, true, "function", true, null, true], 0]]);

  try {
    // with a launch arriving, the chrome is already repainted and the menu's warm copy is what waits
    const held = [], c = markLab(); c.sb.whenLaunchLanded = fn => held.push(fn); c.sb.wireOnOpen();
    c.frame(10); c.frame(20); c.timersTo(1000); const before = [c.log.length, c.warms.length];
    held.forEach(f => f()); c.timersTo(4000);
    got = [before, c.log, c.warms];
  } catch (e) { got = "the lab threw: " + e.message; }
  eq("with a launch arriving the chrome is repainted at boot and the menu's warm copy waits for the landing",
    got, [[1, 0], [["repaint", 0]], [1900]]);
}
/* THE LAUNCH REVIEW'S FOLLOWS (board 957, follows 5, 10 and 11), against the
   page as its other legs drive it: on-open.js, tour.js, team-join.js and ui-lang.js sliced into a VM over stubs, and the
   template read as text. No window opens. */
function launchFollowsTests() {
  const read = f => fs.readFileSync(path.join(E.ROOT, "src", "modules", f), "utf8");
  const tpl = fs.readFileSync(path.join(E.ROOT, "src", "template.html"), "utf8");
  const vm = require("vm");
  let got;

  /* The desk's open (on-open.js) over a model of the screen: the active element, a Load button that takes no focus while
     the launch hides the work, the search box that carries the autofocus the page ships, and the opening's landing, which
     whenLaunchLanded runs once the launch is over. */
  const openLab = o => {
    const code = read("on-open.js").replace(/^import [^\n]*\n/gm, "").replace(/export\s*\{[^}]*\};?\s*$/, "");
    let launching = !!o.launching;
    const frames = [], held = [];
    const doc = { body: { id: "body", classList: { contains: c => c === "e-launch" && launching && !o.noLaunchClass } }, activeElement: null };
    const el = (id, modal) => ({ id, closest: s => (modal && s === ".modal" ? { id: "modal" } : null),
      blur() { if (doc.activeElement === this) doc.activeElement = doc.body; },
      focus() { if (!launching || o.focusWhileHidden) doc.activeElement = this; } });
    const intent = el("intent"), load = el("emptyLoad");
    doc.activeElement = o.startIn ? o.startIn(el) : doc.body;
    doc.querySelector = s => (s === "#emptyLoad" && o.empty ? load : null);
    doc.querySelectorAll = s => (s === '[role="dialog"]' && o.shownDialog ? [{ getClientRects: () => [{}] }] : []);
    const sb = { document: doc, requestAnimationFrame: fn => frames.push(fn), setTimeout: () => 0, setInterval: () => 0,
      ssGet: () => "1", ssSet: () => {}, mgReduceMotion: () => false, markCovered: () => false, fifthPhase: () => 0,
      afterShown: fn => fn(), greeting: () => "", dayPart: () => 0, render: () => {}, applyUiLang: () => {}, warmMenu: () => {},
      bootFirstSignin: () => {}, firstSigninStands: () => false, onFirstSigninClosed: fn => fn(), /* no first sign-in to show */
      launchMark: () => ({}), setEntrySel: () => {}, dialogStanding: () => !!o.dialog,
      listEntryEls: () => (o.cards ? [{ dataset: { v: "0" }, closest: () => ({ dataset: { id: "c1" } }) }] : []),
      whenLaunchLanded: fn => { if (launching) held.push(fn); else fn(); } };
    vm.runInNewContext(code, sb);
    sb.wireOnOpen();
    for (let i = 0; i < 2; i++) { const run = frames.splice(0); run.forEach(f => f()); }
    const now = () => doc.activeElement && doc.activeElement.id;
    const land = () => { launching = false; held.splice(0).forEach(f => f()); };
    return { doc, el, now, land };
  };

  try {
    const a = openLab({ empty: true });
    const b = openLab({ empty: true, launching: true }), flying = b.now(); b.land();
    const c = openLab({ cards: true });
    const d = openLab({ empty: true, dialog: true, startIn: el => el("field", true) });
    const e = openLab({ empty: true, launching: true }); e.doc.activeElement = e.el("menu"); e.land();
    got = [a.now(), flying, b.now(), c.now(), d.now(), e.now()];
  } catch (x) { got = "the lab threw: " + x.message; }
  eq("957a the empty desk puts focus on #emptyLoad at once, and where the launch hides the work as it lands; cards, a dialog and a control already holding focus keep theirs",
    got, ["emptyLoad", "body", "emptyLoad", "body", "field", "menu"]);

  try {
    /* The review's three (Flash, 2026-11-03): an empty desk blurs nothing that holds the focus; the launch's own class
       keeps the button from the focus even where the browser would let it; a dialog that is not a .modal holds it too. */
    const f = openLab({ empty: true, startIn: el => el("intent") });
    const g = openLab({ empty: true, launching: true, focusWhileHidden: true }), gFlying = g.now(); g.land();
    const h = openLab({ empty: true, shownDialog: true });
    got = [f.now(), gFlying, g.now(), h.now()];
  } catch (x) { got = "the lab threw: " + x.message; }
  eq("957f an empty desk takes the focus from nothing that holds it, waits for the landing under the launch's class, and leaves a shown dialog its focus",
    got, ["intent", "body", "emptyLoad", "body"]);

  try {
    const tags = tpl.match(/<[a-z][^<>]*\bautofocus\b[^<>]*>/g) || [];
    const intentTag = (tpl.match(/<input\b[^<>]*\bid="intent"[^<>]*>/) || [""])[0];
    got = [!!intentTag, /\bautofocus\b/.test(intentTag), tags.some(t => /\bid="intent"/.test(t))];
  } catch (x) { got = "the lab threw: " + x.message; }
  eq("957b no #intent carries autofocus: it is hidden under the launch, and the open decides where focus goes",
    got, [true, false, false]);

  try {
    const langSrc = read("ui-lang.js");
    const plAt = langSrc.indexOf("UI_STRINGS.pl={"), plEnd = langSrc.indexOf("\n};", plAt);
    const PL = new Function("const UI_STRINGS={};\n" + langSrc.slice(plAt, plEnd + 3) + "\nreturn UI_STRINGS.pl;")();
    const fn = extractDecl(read("tour.js"), "function loadStepBody(");
    const says = [];
    [["desk", "C:/X"], ["browser", ""]].forEach(([form, dir]) => ["en", "pl"].forEach(lang => {
      const sb = { eCatalogFolderShort: () => dir, esc: s => String(s), t: lang === "pl" ? s => (PL[s] == null ? s : PL[s]) : s => s };
      vm.runInNewContext(fn + "\nglobalThis.__b = loadStepBody();", sb);
      const b = sb.__b, want = lang === "pl" ? /Należy kliknąć <b>Wczytaj plik katalogu<\/b> i wybrać / : /Select <b>Load catalog file<\/b> and choose /;
      says.push([form, lang, want.test(b), !/logo/i.test(b), b.indexOf("C:/X") < 0, form === "browser" || b === (lang === "pl" ? "Gotowe odpowiedzi są zapisane w katalogu. Należy kliknąć <b>Wczytaj plik katalogu</b> i wybrać plik katalogu. Przycisk <b>Dalej</b> będzie aktywny po wczytaniu katalogu." : "Replies are stored in a catalog. Select <b>Load catalog file</b> and choose a catalog file. <b>Next</b> is available once a catalog is loaded.")]);
    }));
    got = says;
  } catch (x) { got = "the lab threw: " + x.message; }
  eq("957c the tour's load step names Load catalog file and no logo, and where no file waits it names no folder and is the copywriter's sentence, in both forms and both languages",
    got, [["desk", "en", true, true, true, true], ["desk", "pl", true, true, true, true], ["browser", "en", true, true, true, true], ["browser", "pl", true, true, true, true]]);

  /* MOVED (the folder team's reading line is gone with the folder team): 957d said "the reading-folder state draws no .e-fifth-spot, and no rule is
     left for a spot nothing draws", over the page's block for that wait. The block is gone, so the sentence is the second half alone. */
  got = [/\.empty\.empty-desk::before\{content:none\}/.test(tpl), /e-fifth-spot/.test(tpl)];
  eq("957d no rule is left for a spot nothing draws (.e-fifth-spot), and the empty desk's own spot stays off",
    got, [true, false]);

  try {
    const rules = [...tpl.matchAll(/(^|\n)([^\n{]*:root\.e-still body\.e-launch-out[^\n{]*)\{animation:none\}/g)].map(m => m[2]);
    const sel = rules.join(",");
    got = [rules.length, ["#main", "#pageScroll", "#pillsSlot"].map(id => sel.indexOf(":root.e-still body.e-launch-out " + id) >= 0)];
  } catch (x) { got = "the lab threw: " + x.message; }
  eq("957e the still rule's selector reaches #pageScroll and #pillsSlot as it does #main, the three the launch's give-way animates",
    got, [1, [true, true, true]]);
}

/* THE FIFTH TURNING: fifth.js runs in a VM on a frame queue written here, with a header path node that
   keeps what is written to it. The path the markup ships is held to the line the turn strokes, and
   the clock's three promises are measured: it moves, it holds under a quiet switch, and a late
   frame advances it by one capped step. */
function fifthLab(still) {
  const read = f => fs.readFileSync(path.join(E.ROOT, "src", "modules", f), "utf8");
  const src = read("fifth.js").replace(/^import[^\n]*\n/gm, "").replace(/export\s*\{[^}]*\};?\s*$/, "");
  const tpl = fs.readFileSync(path.join(E.ROOT, "src", "template.html"), "utf8");
  const tileSvg = (/<span class="brand-tile"[^>]*>(<svg[\s\S]*?<\/svg>)<\/span>/.exec(tpl) || [])[1] || "";
  const std = (/<path [^>]*?d="([^"]+)"/.exec(tileSvg) || [])[1] || "";
  const group = (/<g transform="([^"]+)">\s*<path /.exec(tileSvg) || [])[1] || "";
  const viewBox = (/^<svg[^>]*viewBox="([^"]+)"/.exec(tileSvg) || [])[1] || "0 0 256 256";
  let seq = 0, frames = [], watch = null, draws = [];
  const stroke = { cap: "", join: "", w: 0 };
  const tile = {
    classes: new Set(), clientWidth: 25, clientHeight: 25, kids: [],
    classList: {
      contains: c => tile.classes.has(c),
      add: c => tile.classes.add(c),
      remove: c => tile.classes.delete(c)
    },
    appendChild(n) { tile.kids.push(n); },
    querySelector(s) { return s === "canvas.brand-fifth" ? tile.kids.find(k => k.className === "brand-fifth") || null : null; }
  };
  const svg = { getAttribute: n => n === "viewBox" ? viewBox : null };
  const gEl = { getAttribute: n => n === "transform" ? group : null };
  const node = { d: std, sets: 0, attrs: {}, getAttribute: n => (n === "d" ? node.d : node.attrs[n]),
    setAttribute(n, v) { if (n === "d") { node.d = v; node.sets++; } else node.attrs[n] = v; },
    closest: s => s === ".brand-tile" ? tile : s === "svg" ? svg : null,
    ownerSVGElement: svg, parentElement: gEl };
  const ctx = { lineWidth: 0, lineCap: "", lineJoin: "", strokeStyle: "" };
  ctx.setTransform = () => {};
  ctx.translate = () => {};
  ctx.scale = () => {};
  ctx.clearRect = () => {};
  // the tile and its light canvas share this context: a stroke of a Path2D is the line, a bare stroke a piece of the light
  const lights = [];
  ctx.fillRect = () => {}; ctx.beginPath = () => {}; ctx.moveTo = () => {}; ctx.lineTo = () => {};
  ctx.getImageData = (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }); ctx.putImageData = () => {};
  ctx.stroke = p => {
    if (!p) { lights.push({ grey: +((/rgb\((\d+)/.exec(ctx.strokeStyle) || [])[1]), w: ctx.lineWidth, phase: sb.__f.fifthPhase() }); return; }
    draws.push({ d: p.d, phase: sb.__f.fifthPhase() }); stroke.cap = ctx.lineCap; stroke.join = ctx.lineJoin; stroke.w = ctx.lineWidth; };
  const doc = { hidden: false, documentElement: { classList: { contains: () => false } },
    createElement: () => ({ className: "", width: 0, height: 0, setAttribute() {}, getContext: () => ctx }),
    querySelector: s => s === ".brand-tile svg path" ? node : null, addEventListener() {} };
  const sb = {
    still: !!still, mgReduceMotion: () => sb.still, document: doc, devicePixelRatio: 1,
    Path2D: class { constructor(d) { this.d = d; } },
    getComputedStyle: () => ({ color: "rgb(255,255,255)" }),
    requestAnimationFrame: fn => { frames.push({ id: ++seq, fn }); return seq; },
    cancelAnimationFrame: id => { frames = frames.filter(f => f.id !== id); },
    MutationObserver: class { constructor(cb) { watch = cb; } observe() {} }
  };
  require("vm").runInNewContext(src + "\nglobalThis.__f = { fifthLinePath, fifthRadius, fifthPhase, fifthStep, fifthBand, fifthLay, wireFifth, FIFTH_PHI0 };", sb);
  const f = sb.__f, wire = f.wireFifth;
  // with no options, as main.js wires the header on the desk's switch (the leg on the program's own band holds that call)
  f.wireFifth = o => wire(o || { still: sb.mgReduceMotion });
  return { f, node, std, sb, stroke, lights: () => lights.slice(), queued: () => frames.length, draws: () => draws.slice(),
    turning: () => tile.classes.has("brand-turning"), flip: v => { sb.still = v; watch(); },
    frame: ms => { const run = frames; frames = []; run.forEach(x => x.fn(ms)); } };
}
/* THE LINE, worked out again from the figure's definition and never from the code under test: the centreline
   x = sin(3t + phi), y = sin(2t) at amplitude 96 with a line 20 wide, fitted so the standard figure's ink spans 150
   of the 256 box, as a polyline of 6000 points, and its half width. */
function lineTruth(phi) {
  const A = 96, R = 10, K = 150 / (2 * (A + R)), line = [];
  for (let i = 0; i <= 6000; i++) { const t = i / 6000 * 2 * Math.PI; line.push([128 + K * A * Math.sin(3 * t + phi), 128 + K * A * Math.sin(2 * t)]); }
  return { line, h: R * K };
}
function lineGap(line, p) {
  let best = Infinity;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i], dx = b[0] - a[0], dy = b[1] - a[1];
    if (Math.abs(p[0] - a[0]) > 12 || Math.abs(p[1] - a[1]) > 12) continue;
    const u = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(p[0] - a[0] - u * dx, p[1] - a[1] - u * dy));
  }
  return best;
}
/* Points along a path of absolute M, L, C, A and Z, as the mark's set writes it: eight on each cubic, the end of each arc. */
function outlinePoints(d) {
  const tok = d.match(/[MLCAZ]|-?[\d.]+/g) || [], out = [];
  let i = 0, cmd = "", cur = [0, 0];
  const n = () => +tok[i++];
  while (i < tok.length) {
    if (/[MLCAZ]/.test(tok[i])) { cmd = tok[i++]; if (cmd === "Z") continue; }
    if (cmd === "M" || cmd === "L") { cur = [n(), n()]; out.push(cur); }
    else if (cmd === "C") {
      const c = [n(), n(), n(), n(), n(), n()];
      for (let k = 1; k <= 8; k++) { const u = k / 8, g = 1 - u;
        out.push([g * g * g * cur[0] + 3 * g * g * u * c[0] + 3 * g * u * u * c[2] + u * u * u * c[4],
          g * g * g * cur[1] + 3 * g * g * u * c[1] + 3 * g * u * u * c[3] + u * u * u * c[5]]); }
      cur = [c[4], c[5]];
    } else if (cmd === "A") { const a = [n(), n(), n(), n(), n(), n(), n()]; cur = [a[5], a[6]]; out.push(cur); }
    else return [];
  }
  return out;
}
/* The rings of a path of absolute M, L, C and Z, one per subpath, as outlinePoints walks them; and the nonzero
   winding of a point against them, which is the svg's own fill rule, so a point inside the ink winds non-zero. */
function outlineRings(d) {
  return d.split(/(?=M)/).map(sub => outlinePoints(sub)).filter(r => r.length > 2);
}
function windOf(rings, q) {
  let w = 0;
  for (const r of rings) for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length];
    if (a[1] <= q[1]) { if (b[1] > q[1] && (b[0] - a[0]) * (q[1] - a[1]) - (q[0] - a[0]) * (b[1] - a[1]) > 0) w++; }
    else if (b[1] <= q[1] && (b[0] - a[0]) * (q[1] - a[1]) - (q[0] - a[0]) * (b[1] - a[1]) < 0) w--;
  }
  return w;
}
function fifthTests() {
  const W0 = 2 * Math.PI * 0.007, PHI0 = Math.PI / 4;
  let got;
  try {
    const a = fifthLab(false), about = fs.readFileSync(path.join(E.ROOT, "src", "modules", "about.js"), "utf8");
    const tpl = fs.readFileSync(path.join(E.ROOT, "src", "template.html"), "utf8");
    const fav = (/<link rel="icon" type="image\/svg\+xml" href="data:image\/svg\+xml,([^"]+)"/.exec(tpl) || [])[1] || "";
    // the logo repository's engine/etiuda-app-favicon.svg with its leading comment removed (a shipped build carries no
    // comment), everything else byte for byte; the stripped file's sha256 written here when it landed
    const FAV_SHA = "9d3ead7034549eab9205bc1a4cec073433ba3c34424384ab30e1e9df8fbaa57c";
    const favSvg = decodeURIComponent(fav), favSha = require("crypto").createHash("sha256").update(favSvg, "utf8").digest("hex");
    const tile = (/TILE_MARK='<svg viewBox="([^"]+)"[^>]*>([\s\S]*?)<\/svg>';/.exec(about) || []);
    const head = (/<span class="brand-tile"[^>]*><svg viewBox="([^"]+)"[^>]*>([\s\S]*?)<\/svg><\/span>/.exec(tpl) || []);
    got = [a.std.length > 1000, favSha === FAV_SHA, !/<!--|-->/.test(favSvg) && !/<!--|-->|%3C!--/i.test(fav), !!tile[2] && tile[2] !== head[2] && tile[2].split('"depth-about"').join('"depth"').split("#depth-about)").join("#depth)") === head[2],
      tile[1] === head[1] && (tile[2] || "").split('id="depth-about"').length === 2, a.f.FIFTH_PHI0 === PHI0];
  } catch (e) { got = "the lab threw: " + e.message; }
  eq("the tab icon is the logo's favicon byte for byte with its leading comment removed, and no comment of any kind in the shipped data URI; About's mark is the header's cut and viewBox under a mask id of its own, depth-about",
    got, [true, true, true, true, true, true]);

  try {
    // the header's path is the figure at its own size (ink 212); taken to the turn's fit (150) it is the line standing at 90 degrees
    const KF = 150 / 212, a = fifthLab(false), t = lineTruth(90 * Math.PI / 180), turn = a.f.fifthLinePath(PHI0);
    const out = outlinePoints(a.std).map(p => [128 + (p[0] - 128) * KF, 128 + (p[1] - 128) * KF]), t0 = lineTruth(PHI0);
    const atHalf = pts => pts.length > 500 && pts.every(p => Math.abs(lineGap(t.line, p) - t.h) <= 0.03);
    // where the two passes cross, the ink has no edge near the centreline, so reaching it is read as lying inside the ink
    const rings = outlineRings(a.std).map(r => r.map(p => [128 + (p[0] - 128) * KF, 128 + (p[1] - 128) * KF]));
    const reaches = rs => t.line.filter((p, i) => i % 20 === 0).every(q => windOf(rs, q) !== 0);
    const t1 = lineTruth(PHI0 + 1), turn1 = outlinePoints(a.f.fifthLinePath(PHI0 + 1));
    got = [atHalf(out), reaches(rings), outlinePoints(turn).every(p => lineGap(t0.line, p) <= 0.06),
      Math.abs(2 * a.f.fifthRadius() - 2 * t.h) < 0.01, !/Z$/.test(turn) && /Z$/.test(a.f.fifthLinePath(PHI0 + 1)),
      turn1.length > 500 && turn1.every(p => lineGap(t1.line, p) <= 0.06),
      t1.line.filter((p, i) => i % 20 === 0).every(q => turn1.some(p => Math.hypot(p[0] - q[0], p[1] - q[1]) <= 1)),
      atHalf(out.map(p => [p[0] + 0.5, p[1]])), reaches(rings.map(r => r.filter(p => p[0] >= 128)))];
  } catch (e) { got = "the lab threw: " + e.message; }
  eq("the header's path is the turning line standing at 90 degrees: every point of its outline, taken from the figure's own size to the turn's fit, lies half the line's width from the figure's centreline at 56 degrees (within 0.03) and that centreline lies inside its ink; the turn's centreline at pi/4 lies on the figure's (within 0.06) at the same width, open there and closed at any other phase; at pi/4 + 1 the turn's centreline, both halves of the loop, lies on the figure's (within 0.06) and reaches every point of it (within 1); controls: moved half a unit, or with its left half gone, it is not",
    got, [true, true, true, true, true, true, true, false, false]);

  try {
    const a = fifthLab(false); a.f.wireFifth();
    for (let i = 0; i < 60; i++) a.frame(1000 + i * 1000 / 60);
    const adv = a.f.fifthPhase() - PHI0, segs = d => (d.match(/C/g) || []).length, drawn = a.draws();
    const last = drawn[drawn.length - 1];
    got = [Math.abs(adv - W0) < 1e-9, a.node.d === a.std && a.node.sets === 0 && a.turning(), drawn.length >= 15 && drawn.length <= 21, a.queued(),
      !!last && last.d === a.f.fifthLinePath(last.phase) && segs(last.d) > 1.8 * segs(a.f.fifthLinePath(PHI0)) && /Z$/.test(last.d),
      [a.stroke.cap, a.stroke.join, Math.abs(a.stroke.w - 2 * a.f.fifthRadius()) < 0.02],
      // and it carries the depth: the frame's light is its pieces twice, a wider pass then the exact one, each far to near,
      // from the far pass's 0.4 (grey 102) to the near pass's full light
      (() => { const l = last ? a.lights().filter(x => x.phase === last.phase) : [], h = l.length / 2, w = 2 * a.f.fifthRadius();
        const up = ps => ps.every((x, i) => i === 0 || x.grey >= ps[i - 1].grey), g = l.map(x => x.grey);
        return l.length > 200 && up(l.slice(0, h)) && up(l.slice(h)) && l.slice(0, h).every(x => x.w > w) && l.slice(h).every(x => Math.abs(x.w - w) < 1e-9)
          && Math.min(...g) >= 101 && Math.min(...g) <= 103 && Math.max(...g) >= 254; })()];
  } catch (e) { got = "the lab threw: " + e.message; }
  eq("under motion the phase advances at 2 pi times 0.007 per second, the header's mark turns on its canvas and the path is not rewritten, repaints stay at or under 20 a second, frames keep coming, and the turned line is both halves of the loop, at its width with round ends and joins, carrying its depth: its light painted far to near from the far pass at 0.4 (grey 102) to the near at full light, a wider pass under the exact one",
    got, [true, true, true, 1, true, ["round", "round", true], true]);

  try {
    const a = fifthLab(true); a.f.wireFifth();
    for (let i = 0; i < 60; i++) a.frame(1000 + i * 1000 / 60);
    const held = [a.queued(), a.f.fifthPhase() === PHI0, a.node.d === a.std, a.node.sets, a.turning()];
    const b = fifthLab(false); b.f.wireFifth();
    for (let i = 0; i < 60; i++) b.frame(1000 + i * 1000 / 60);
    b.flip(true);
    got = [held, [b.queued(), b.f.fifthPhase() === PHI0, b.node.d === b.std, b.turning()]];
  } catch (e) { got = "the lab threw: " + e.message; }
  eq("under a quiet switch nothing is asked for, the phase and the path stay the standard figure, and switching on mid-turn puts the standard figure back and takes the canvas off",
    got, [[0, true, true, 0, false], [0, true, true, false]]);

  try {
    // a second program's corner logo (Studio's band): its own path, its own quiet switch, which the system flips with no class
    // on the root and no word to the mark
    const read = f => fs.readFileSync(path.join(E.ROOT, "src", f), "utf8");
    const mk = () => { const b = { d: "M0 0", sets: 0, attrs: {}, getAttribute: n => (n === "d" ? b.d : b.attrs[n]),
      setAttribute(n, v) { if (n === "d") { b.d = v; b.sets++; } else b.attrs[n] = v; } }; return b; };
    const a = fifthLab(false), band = mk();
    let quiet = false;
    a.f.wireFifth({ node: band, still: () => quiet });
    for (let i = 0; i < 30; i++) a.frame(1000 + i * 1000 / 60);
    const turned = [band.sets > 0, a.node.sets, a.queued()];
    quiet = true;
    for (let i = 30; i < 34; i++) a.frame(1000 + i * 1000 / 60);
    // the control: the same frames with the switch left alone, and the turn goes on
    const b = fifthLab(false), band2 = mk();
    b.f.wireFifth({ node: band2, still: () => false });
    for (let i = 0; i < 34; i++) b.frame(1000 + i * 1000 / 60);
    got = [turned, [a.queued(), band.d, a.f.fifthPhase() === PHI0, band.attrs.fill, band.attrs.stroke], b.queued(),
      !/^import /m.test(read("modules/fifth.js")), /\bfifth\.wireFifth\(\{still:motion\.mgReduceMotion\}\);/.test(read("main.js"))];
  } catch (e) { got = "the lab threw: " + e.message; }
  eq("a program's own corner logo turns on the one clock with its own quiet switch, and stands by its next repaint when the switch flips with no class on the root and no word; fifth.js imports nothing, and the desk wires its header on its own switch; control: left alone it turns on",
    got, [[true, 0, 1], [0, "M0 0", true, "currentColor", "none"], 1, true, true]);

  try {
    const a = fifthLab(false); a.f.wireFifth();
    a.frame(1000); a.frame(1000 + 1000 / 60);
    const before = a.f.fifthPhase();
    a.frame(1000 + 1000 / 60 + 3600000);
    const step = a.f.fifthPhase() - before;
    got = [Math.abs(step - W0 / 30) < 1e-12, Math.abs(a.f.fifthStep(PHI0, 3600) - PHI0 - W0 / 30) < 1e-12, a.f.fifthStep(PHI0, -5) === PHI0];
  } catch (e) { got = "the lab threw: " + e.message; }
  eq("a frame an hour late advances the phase by one capped step, 1/30 s, and a negative interval by none",
    got, [true, true, true]);

  try {
    const a = fifthLab(false), at0 = a.f.fifthBand(PHI0), at1 = a.f.fifthBand(PHI0 + 1);
    const segs = d => (d.match(/C/g) || []).length, z1 = at1.map(p => p[2]);
    const pairs = at1.every((p, i) => i % 2 === 0 || (Math.abs(p[0] + at1[i - 1][0] - 256) < 1e-9 && Math.abs(p[1] - at1[i - 1][1]) < 1e-9 && Math.abs(p[2] + at1[i - 1][2]) < 1e-12));
    got = [at0.length === 2 * (segs(a.f.fifthLinePath(PHI0)) + 1), at1.length === segs(a.f.fifthLinePath(PHI0 + 1)) + 2,
      Math.min(...z1) < -0.99 && Math.max(...z1) > 0.99, pairs];
  } catch (e) { got = "the lab threw: " + e.message; }
  eq("the band holds both halves of the loop at every phase, the standard one included, and each mirrored centre is as far as its pass is near",
    got, [true, true, true, true]);

  try {
    const a = fifthLab(false), lat = { x0: 0.5, y0: 0.5, step: 1, nx: 40, ny: 40 }, out = new Float32Array(1600);
    const to = p => { p[0] = 0.25 * p[0] - 12; p[1] = 0.25 * p[1] - 12; };
    a.f.fifthLay(PHI0, to, 3, 0.5, lat, out);
    const lit = out.reduce((n, v) => n + (v > 0 ? 1 : 0), 0), top = Math.max(...out), dim = Math.min(...[...out].filter(v => v > 0));
    const again = new Float32Array(1600); a.f.fifthLay(PHI0, to, 3, 0.5, lat, again);
    const turned = new Float32Array(1600); a.f.fifthLay(PHI0 + 1.3, to, 3, 0.5, lat, turned);
    const litTurned = turned.reduce((n, v) => n + (v > 0 ? 1 : 0), 0);
    got = [lit > 100, top <= 1 && top > 0.9, dim > 0 && dim < 0.5, out.every((v, i) => v === again[i]), litTurned > 1.3 * lit];
  } catch (e) { got = "the lab threw: " + e.message; }
  eq("the band laid on a lattice lights the dots inside it, by depth and fading at the rim, the same twice, and more of them where the turned loop's two passes part",
    got, [true, true, true, true, true]);

}
/* THE .ec FILE TYPE IS NAMED IN THE INSTALLER'S LANGUAGE: electron-builder writes the English from
   fileAssociations, and shell/installer.nsh's customInstall writes the Polish over it when the
   installer runs in Polish. Read here against electron-builder's own templates and language table;
   what Explorer shows on a Polish Windows is the owner's to see. */
/* makensis started by the kind of file it is, never by process.platform: the NSIS 3.12 bundle's makensis is a .cmd, which Node will not
   start bare (spawnSync answers EINVAL, board 996), and cross-spawn reads process.platform to decide, which tests/engine-selftest.js's
   Linux arm sets to "linux" on a Windows desk (30a, 2026-11-13). A .cmd or .bat goes through cmd.exe as cross-spawn would send it on
   Windows; anything else is started as it is, which is the only kind a real Linux bundle has. */
function runMakensis(mkPath, args, opts) {
  const cp = require("child_process");
  if (!/\.(cmd|bat)$/i.test(String(mkPath))) return cp.spawnSync(mkPath, args, opts);
  const line = ['"' + mkPath + '"'].concat(args.map(a => (/[\s"]/.test(a) ? '"' + String(a).replace(/"/g, '""') + '"' : a))).join(" ");
  return cp.spawnSync(process.env.ComSpec || "cmd.exe", ["/d", "/s", "/c", '"' + line + '"'], Object.assign({}, opts, { windowsVerbatimArguments: true }));
}

/* WHAT A BUILD'S INSTALLER WRITES AROUND customInstall, as electron-builder's own makensis
   preprocesses it: the include, then registerFileAssociations only if the build declares a type,
   then installSection.nsh's own lines that insert both. Registry writes come back with the
   LogicLib conditions open around them; a string is a refusal, and so is a registry line the
   reader cannot parse, since a skipped write reads exactly like no write. */
function nsisInstallWrites(root, cfg) {
  const cp = require("child_process");
  const lib = path.join(root, "node_modules", "app-builder-lib");
  const assoc = [].concat(cfg.fileAssociations || [], (cfg.win || {}).fileAssociations || []);
  const include = path.resolve(root, (cfg.directories || {}).buildResources || "build", (cfg.nsis || {}).include || "installer.nsh");
  const sect = fs.readFileSync(path.join(lib, "templates", "nsis", "installSection.nsh"), "utf8");
  const from = sect.indexOf("!ifmacrodef registerFileAssociations"), ins = sect.indexOf("!insertmacro customInstall", from);
  const to = sect.indexOf("!endif", ins);
  if (from < 0 || ins < 0 || to < 0) return "installSection.nsh no longer inserts registerFileAssociations, then customInstall";
  const q = s => String(s).replace(/"/g, "$\\\"");
  const product = cfg.productName || require(path.join(root, "package.json")).productName;
  /* A preprocess-only run reads an include without a BOM in the system code page and refuses its
     Polish; the real compile reads it as UTF-8 under -INPUTCHARSET UTF8, so /CHARSET says so here. */
  const script = ["Unicode true", "!include LogicLib.nsh",
    "!define APP_INSTALLER_STORE_FILE \"etiuda-updater\\installer.exe\"",
    "!define UNINSTALL_REGISTRY_KEY \"Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\app\"",
    "!include /CHARSET=UTF8 \"" + include + "\""]
    .concat(assoc.length ? ["!include \"" + path.join(lib, "templates", "nsis", "include", "FileAssociation.nsh") + "\"",
      "!macro registerFileAssociations"].concat([].concat(...assoc.map(a => [].concat(a.ext).map(x =>
        "!insertmacro APP_ASSOCIATE \"" + q(x) + "\" \"" + q(a.name || x) + "\" \"" + q(a.description || "") + "\" \"$appExe,0\" \"Open with "
        + q(product) + "\" \"$appExe $\\\"%1$\\\"\"")))).concat(["!macroend"]) : [])
    .concat(["Section", sect.slice(from, to + 6), "SectionEnd", ""]).join("\n");
  const where = cp.spawnSync(process.execPath, ["-e", "require(process.argv[1]).getMakeNsisPath(process.argv[2] || undefined)"
    + ".then(r => process.stdout.write(JSON.stringify(r)), e => { process.stderr.write(String(e)); process.exit(1); })",
    path.join(lib, "out", "toolsets", "windows.js"), (cfg.toolsets || {}).nsis || ""], { encoding: "utf8" });
  let mk;
  /* The answer is the last line: a first run downloads makensis and logs that on stdout above it. */
  try { mk = JSON.parse(String(where.stdout).trim().split(/\r?\n/).pop()); } catch (e) { return "electron-builder named no makensis: " + String(where.stderr).trim(); }
  /* cross-spawn, as electron-builder starts it: the NSIS 3.12 bundle's makensis is a .cmd, which Node will not start bare
     (spawnSync answers EINVAL with no output, which read "refused the script: NaN" here, board 996). */
  const r = runMakensis(mk.path, ["-INPUTCHARSET", "UTF8", "-OUTPUTCHARSET", "UTF8", "-SAFEPPO", "-"],
    /* Off Windows makensis prints in the locale's charset whatever -OUTPUTCHARSET says, and under C a Polish letter comes back "?". */
    { input: script, encoding: "utf8", env: Object.assign({}, process.env, process.platform === "win32" ? {} : { LC_ALL: "C.UTF-8" }, mk.env || {}) });
  if (r.status !== 0) return "makensis refused the script: " + (String((r.stdout || "") + (r.stderr || "")).trim().split(/\r?\n/).slice(-2).join(" / ") || String(r.error || "no output"));
  const open = [], writes = [];
  /* makensis keeps a comment after a command, a plant's tag among them; one with no quote in it is the line's own end. */
  for (const line of r.stdout.split(/\r?\n/).map(l => l.trim().replace(/\s+[#;][^"'`]*$/, ""))) {
    const c = /^StrCmp `([^`]*)` `([^`]*)` `` `([^`]+)`$/.exec(line);
    if (c) { open.push({ when: c[1] + "==" + c[2], label: c[3] }); continue; }
    if (open.length && line === open[open.length - 1].label + ":") { open.pop(); continue; }
    const w = /^((?:Write|Delete)Reg\w+) (\S+) (["'`])(.*?)\3(?: (["'`])(.*?)\5)?(?: (["'`])(.*?)\7)?$/.exec(line);
    if (w) writes.push({ op: w[1], root: w[2], key: w[4], name: w[6], value: w[8], when: open.map(o => o.when).join(" && ") });
    else if (/^(Write|Delete)Reg/i.test(line)) return "a registry line the reader cannot parse: " + line;
  }
  return { include, assoc: assoc.length, writes };
}
/* UPDATES 8, THE INSTALLER'S HALF: Etiuda is asked to close and never stopped, the installer says so in the copywriter's words,
   and an update leaves the installed files in place until the new ones are copied. Read as text from shell/installer.nsh,
   beside electron-builder's own templates, which call the two macros in place of their own steps; then each plant lifted
   from the text, and both macros inserted under makensis's preprocessor, which expands what LogicLib writes of them. */
/* THE TURNING'S CARRIAGE (board 954): a silent run unpacks no frames,
   a failed or partial unpack never stops an install or an uninstall, and the pages keep the still when a frame is absent.
   Read as text from shell/installer.nsh. */
function installerTurningTests() {
  let nsh = "";
  try { nsh = fs.readFileSync(path.join(E.ROOT, "shell", "installer.nsh"), "utf8"); } catch (e) { nsh = ""; }
  const turn = (text) => {
    const macro = (name) => (new RegExp("!macro " + name + "\\r?\\n([\\s\\S]*?)!macroend").exec(text) || [])[1] || "";
    const guarded = (m) => /\$\{IfNot\} \$\{Silent\}[\s\S]*Nsis7z::Extract[\s\S]*\$\{EndIf\}/.test(m)
      && m.indexOf("${IfNot} ${Silent}") < m.indexOf("Nsis7z::Extract") && !/\bAbort\b|\bQuit\b/.test(m);
    return [guarded(macro("customInit")), guarded(macro("customUnInit")),
      /\$\{If\} \$\{FileExists\} "\$PLUGINSDIR\\turn\\sidebar-000\.bmp"\r?\n[^\n]*\r?\n[^\n]*\r?\n\s*nsDialogs::CreateTimer/.test(text),
      /\$\{If\} \$\{FileExists\} \$4\r?\n\s*System::Call 'user32::LoadImage/.test(text),
      !/\$\{If\} \$\{Errors\}/.test(macro("customInit") + macro("customUnInit"))];
  };
  eq("the turning's frames unpack only when the run is not silent, in the installer and the uninstaller, with no Abort or Quit there; the timer starts only once the first frame exists; each frame is read only if it exists; and no inert error check claims a guard",
    turn(nsh), [true, true, true, true, true]);
}
function installerUpdateTests() {
  const root = E.ROOT, lib = path.join(root, "node_modules", "app-builder-lib");
  const tpl = n => fs.readFileSync(path.join(lib, "templates", "nsis", n), "utf8");
  const macro = (text, name) => (new RegExp("!macro " + name + "\\r?\\n([\\s\\S]*?)!macroend").exec(text) || [])[1] || "";
  /* The copywriter's two lines. ${PRODUCT_NAME} is electron-builder's define, so the desk says Etiuda and Studio
     says Etiuda Studio from the same hook. The first is said while the installer asks the app to close; the second
     when it is still open and the person must close it and choose Retry. */
  const EN_CLOSE = "${PRODUCT_NAME} is running, and the installer will close it before going on.";
  const EN_RETRY = "${PRODUCT_NAME} is running. Close it, then choose Retry.";
  const PL_CLOSE = "Program ${PRODUCT_NAME} jest uruchomiony; instalator zamknie go przed kontynuacją.";
  const PL_RETRY = "Program ${PRODUCT_NAME} jest uruchomiony. Należy go zamknąć i wybrać Ponów.";
  const asks = text => {
    const m = macro(text, "customCheckAppRunning");
    /* WAS: /C "$SYSDIR\taskkill.exe" ... "USERNAME eq %USERNAME%", which cmd.exe strips of its first and last quote and cannot
       parse, so taskkill never ran. NOW: the line after /C in one more pair (installer-mends im8 runs it). */
    return [!!m, /nsExec::Exec `"\$SYSDIR\\cmd\.exe" \/C ""\$SYSDIR\\taskkill\.exe" \/IM "\$\{APP_EXECUTABLE_FILENAME\}" \/FI "USERNAME eq %USERNAME%""`/.test(m),
      !/\/F\b|Stop-Process|KILL_PROCESS|-Force/.test(m), /DetailPrint "\$R6"/.test(m),
      /MessageBox MB_RETRYCANCEL\|MB_ICONEXCLAMATION "\$R9" \/SD IDCANCEL IDRETRY`/.test(m), /SetErrorLevel 1618\r?\n\s*Quit\b/.test(m)];
  };
  const keeps = text => {
    const m = macro(text, "customRemoveFiles");
    return [!!m, /\$\{IfNot\} \$\{isUpdated\}[^\n]*\r?\n\s*SetOutPath \$TEMP\r?\n\s*Push \$INSTDIR\r?\n\s*Call un\.etiudaRemoveTree\r?\n[\s\S]*?\r?\n  \$\{EndIf\}\r?\n?$/.test(m.replace(/\s+$/, "")),
      (m.match(/RMDir|Delete|Rename|etiudaRemoveTree/g) || []).length];
  };
  let nsh = "", got;
  try { nsh = fs.readFileSync(path.join(root, "shell", "installer.nsh"), "utf8"); } catch (e) { nsh = ""; }
  try {
    const check = tpl(path.join("include", "allowOnlyOneInstallerInstance.nsh"));
    got = asks(nsh).concat([/!ifmacrodef customCheckAppRunning\r?\n\s*!insertmacro customCheckAppRunning\r?\n\s*!else/.test(check)]);
  } catch (e) { got = "electron-builder's templates could not be read: " + e.message; }
  eq("1152a the installer asks a running Etiuda to close with taskkill and no /F, the close its window's X sends, says so, asks for Retry where it stays open, and a silent install gives up with 1618, the retry-later code, rather than stopping it; electron-builder inserts this in place of its own check",
    got, [true, true, true, true, true, true, true]);
  const words = macro(nsh, "customCheckAppRunning");
  const grab = head => {
    const m = new RegExp(head + "\\r?\\n\\s*(?:#[^\\r\\n]*\\r?\\n\\s*)?StrCpy \\$R6 \"([^\"]*)\"\\r?\\n\\s*StrCpy \\$R9 \"([^\"]*)\"").exec(words);
    return m ? [m[1], m[2]] : [null, null];
  };
  got = grab("\\$\\{If\\} \\$LANGUAGE == 1045").concat(grab("\\$\\{Else\\}"));
  eq("1152b the installer's two lines are the copywriter's, Polish under the Polish LCID and English otherwise: the first names the app while the installer closes it, the second when it is still open and the person must close it and choose Retry, and each carries ${PRODUCT_NAME}",
    got, [PL_CLOSE, PL_RETRY, EN_CLOSE, EN_RETRY]);
  try {
    const un = tpl("uninstaller.nsh");
    got = keeps(nsh).concat([/!ifmacrodef customRemoveFiles\r?\n\s*!insertmacro customRemoveFiles\r?\n\s*!else/.test(un)]);
  } catch (e) { got = "electron-builder's templates could not be read: " + e.message; }
  eq("1152c an update's uninstall leaves the installed files in place (the new installer swaps the folder whole once its staged copy is complete, tools/patch-nsis.cjs fix 6), while a plain uninstall still removes the folder; electron-builder's uninstaller calls this in place of its own removal",
    /* WAS: one removal in the macro. NOW: two, the folder and the copy an update set aside beside it, both under ${IfNot} ${isUpdated}
       (the installer mends, B5: the old copy is kept until the new one has started, and a plain uninstall takes both). */
    got, [true, true, 2, true]);
  const lift = tag => { const lines = nsh.split("\n"), at = lines.findIndex(l => l.indexOf(tag) >= 0); if (at < 0) return null; lines.splice(at, 1); return lines.join("\n"); };
  const l1 = lift("plant:installer-asks-close"), l2 = lift("plant:installer-gives-up"), l3 = lift("plant:update-keeps-files");
  got = [!!l1 && asks(l1)[1] === false, !!l2 && asks(l2)[5] === false, !!l3 && keeps(l3)[1] === false];
  eq("1152d lifting plant:installer-asks-close, plant:installer-gives-up or plant:update-keeps-files turns its leg red", got, [true, true, true]);
  /* Preprocessed only, never compiled: makensis expands the two macros inserted where electron-builder inserts them. */
  try {
    const cp = require("child_process");
    const where = cp.spawnSync(process.execPath, ["-e", "require(process.argv[1]).getMakeNsisPath(process.argv[2] || undefined)"
      + ".then(r => process.stdout.write(JSON.stringify(r)), e => { process.stderr.write(String(e)); process.exit(1); })",
      path.join(lib, "out", "toolsets", "windows.js"), ""], { encoding: "utf8" });
    const mk = JSON.parse(String(where.stdout).trim().split(/\r?\n/).pop());
    const script = ["Unicode true", "!include LogicLib.nsh", "!define APP_EXECUTABLE_FILENAME \"Etiuda.exe\"", "!define isUpdated \"$0 == 1\"",
      "!define APP_INSTALLER_STORE_FILE \"etiuda-updater\\installer.exe\"",
      "!define PRODUCT_NAME \"Etiuda Studio\"",
      "!include /CHARSET=UTF8 \"" + path.join(root, "shell", "installer.nsh") + "\"",
      "Section", "!insertmacro customCheckAppRunning", "!insertmacro customRemoveFiles", "SectionEnd", ""].join("\n");
    const r = runMakensis(mk.path, ["-INPUTCHARSET", "UTF8", "-OUTPUTCHARSET", "UTF8", "-SAFEPPO", "-"],
      { input: script, encoding: "utf8", env: Object.assign({}, process.env, process.platform === "win32" ? {} : { LC_ALL: "C.UTF-8" }, mk.env || {}) });
    const out = String(r.stdout || "");
    const named = s => out.indexOf(s.split("${PRODUCT_NAME}").join("Etiuda Studio")) > -1;
    got = r.status !== 0 ? "makensis refused the script: " + String(r.stdout + r.stderr).trim().split(/\r?\n/).slice(-2).join(" / ")
      : [/taskkill\.exe" \/IM "Etiuda\.exe"/.test(out), named(EN_CLOSE), named(EN_RETRY), named(PL_CLOSE), named(PL_RETRY), /Push \$INSTDIR\r?\n\s*Call un\.etiudaRemoveTree/.test(out), /\bQuit\b/.test(out)];
  } catch (e) { got = "makensis could not be asked: " + e.message; }
  eq("1152e makensis's preprocessor expands both macros where electron-builder inserts them, the command, the four lines with the product's name, the removal and the give-up intact",
    got, [true, true, true, true, true, true, true]);
}
function ecTypeNameTests() {
  const root = E.ROOT, lib = path.join(root, "node_modules", "app-builder-lib");
  let got;
  let assoc = [];
  try {
    assoc = (require(path.join(root, "electron-builder.js")).fileAssociations || [])
      .filter(a => [].concat(a.ext).indexOf("ec") > -1);
    got = assoc.map(a => [a.name, a.description]);
  } catch (e) { got = "electron-builder.js threw: " + e.message; }
  eq("one .ec association, whose class is the English \"Etiuda catalog\" and its type name \"Etiuda catalog file\"", got, [["Etiuda catalog", "Etiuda catalog file"]]);
  try {
    const nsh = fs.readFileSync(path.join(root, "shell", "installer.nsh"), "utf8");
    const body = (/!macro customInstall\r?\n([\s\S]*?)!macroend/.exec(nsh) || [])[1] || "";
    const w = /\$\{If\} \$LANGUAGE == (\d+)\r?\n\s*WriteRegStr SHELL_CONTEXT "Software\\Classes\\([^"]+)" "" "([^"]+)"/.exec(body);
    const langs = require(path.join(lib, "out", "util", "langs.js"));
    const cfg = require(path.join(root, "electron-builder.js"));
    const asked = (cfg.nsis || {}).installerLanguages;
    const inInstaller = asked == null ? langs.bundledLanguages.indexOf("pl_PL") > -1
      : [].concat(asked).some(l => /^pl([_-]PL)?$/.test(l));
    const ui = fs.readFileSync(path.join(root, "src", "modules", "ui-lang.js"), "utf8");
    const pl = (/\n\s*"Etiuda catalog file":"([^"]+)",/.exec(ui) || [])[1];
    got = w ? [+w[1] === langs.lcid.pl_PL, inInstaller, w[2] === (assoc[0] || {}).name, !!pl && w[3] === pl,
      /System::Call 'shell32::SHChangeNotify\(i 0x08000000, i 0, i 0, i 0\)'/.test(body.slice(w.index))]
      : "customInstall writes no name under $LANGUAGE";
  } catch (e) { got = "the installer's include could not be read: " + e.message; }
  eq("in Polish the installer writes the interface's own Polish for \"Etiuda catalog\" over the same class, under electron-builder's LCID for Polish, which the installer carries, and tells the shell",
    got, [true, true, true, true, true]);
  try {
    const sect = fs.readFileSync(path.join(lib, "templates", "nsis", "installSection.nsh"), "utf8");
    const fa = fs.readFileSync(path.join(lib, "templates", "nsis", "include", "FileAssociation.nsh"), "utf8");
    const reg = sect.indexOf("!insertmacro registerFileAssociations"), mine = sect.indexOf("!insertmacro customInstall");
    const un = /!macro APP_UNASSOCIATE [^\n]*\n([\s\S]*?)!macroend/.exec(fa);
    got = [reg > -1 && mine > reg, !!un && /DeleteRegKey SHELL_CONTEXT `Software\\Classes\\\$\{FILECLASS\}`/.test(un[1])];
  } catch (e) { got = "electron-builder's templates could not be read: " + e.message; }
  eq("electron-builder writes its English before customInstall runs, and its uninstaller takes the whole class back, Polish and all",
    got, [true, true]);
  /* The right-click entry: electron-builder's own verb, the English "Open with Etiuda", and in Polish
     the copywriter's words over it, in the same branch and before the shell is told. */
  try {
    const nsh = fs.readFileSync(path.join(root, "shell", "installer.nsh"), "utf8");
    const body = (/!macro customInstall\r?\n([\s\S]*?)!macroend/.exec(nsh) || [])[1] || "";
    const branch = (/\$\{If\} \$LANGUAGE == 1045\r?\n([\s\S]*?)\$\{EndIf\}/.exec(body) || [])[1] || "";
    const verb = /WriteRegStr SHELL_CONTEXT "Software\\Classes\\([^"\\]+)\\shell\\open" "" "([^"]+)"/.exec(branch);
    const fa = fs.readFileSync(path.join(lib, "templates", "nsis", "include", "FileAssociation.nsh"), "utf8");
    const assoc = /!macro APP_ASSOCIATE EXT [^\n]*\n([\s\S]*?)!macroend/.exec(fa);
    const target = fs.readFileSync(path.join(lib, "out", "targets", "nsis", "NsisTarget.js"), "utf8");
    const product = (require(path.join(root, "electron-builder.js")).productName) || require(path.join(root, "package.json")).productName;
    got = [!!assoc && /WriteRegStr SHELL_CONTEXT "Software\\Classes\\\$\{FILECLASS\}\\shell\\open" "" `\$\{COMMANDTEXT\}`/.test(assoc[1]),
      /const commandText = `"Open with \$\{[^`]*productName\)\}"`/.test(target), product,
      verb && verb[1], verb && verb[2], !!verb && branch.indexOf("SHChangeNotify") > branch.indexOf(verb[0])];
  } catch (e) { got = "the installer's include could not be read: " + e.message; }
  eq("the right-click entry for a .ec file is electron-builder's \"Open with Etiuda Desk\" under the class's open verb, and a Polish installer writes \"Otwórz w Etiudzie Desk\" there before telling the shell",
    got, [true, true, "Etiuda Desk", "Etiuda catalog", "Otwórz w Etiudzie Desk", true]);
  /* Read as makensis reads it: the desk's installer writes the Polish over its own type only when
     Polish, and a build that declares no type, which is how Studio includes this file, writes
     nothing under Classes in any language while customInstall's other work still runs. */
  const cfgNow = require(path.join(root, "electron-builder.js"));
  const own = new Set([].concat(...(cfgNow.fileAssociations || []).map(a => [].concat(a.ext).map(x => "." + x).concat([a.name]))));
  const classes = r => r.writes.filter(w => /^Software\\Classes(\\|$)/i.test(w.key) || /^(HKCR|HKEY_CLASSES_ROOT)(32|64)?$/i.test(w.root));
  const written = r => classes(r).filter(w => /^Write/.test(w.op));
  /* The one key it takes away under Classes is an earlier build's etiuda: link, and only where that link still opens this desk. */
  const OPENS_DESK = "$0==\"$INSTDIR\\${APP_EXECUTABLE_FILENAME}\" \"%1\"";
  const desk = nsisInstallWrites(root, cfgNow);
  got = typeof desk === "string" ? desk : [written(desk).filter(w => w.when).map(w => [w.key, w.value, w.when]),
    written(desk).every(w => own.has(w.key.split("\\")[2])), classes(desk).filter(w => /^Delete/.test(w.op)).map(w => [w.op, w.root, w.key, w.when])];
  eq("makensis reads the desk's installer writing only its own type's keys, and in Polish the name and the open verb; under Classes it takes away only an earlier build's etiuda: link, and only where it opens this desk",
    got, [[["Software\\Classes\\Etiuda catalog", "Plik katalogu Etiudy", "$LANGUAGE==1045"],
      ["Software\\Classes\\Etiuda catalog\\shell\\open", "Otwórz w Etiudzie Desk", "$LANGUAGE==1045"]], true,
      [["DeleteRegKey", "SHELL_CONTEXT", "Software\\Classes\\etiuda", OPENS_DESK], ["DeleteRegKey", "HKCU", "Software\\Classes\\etiuda", OPENS_DESK]]]);
  const bare = nsisInstallWrites(root, Object.assign({}, cfgNow, { fileAssociations: [] }));
  got = typeof bare === "string" ? bare : [bare.assoc, classes(bare).map(w => [w.key, w.value, w.when]),
    bare.writes.some(w => w.name === "InstallLocation" && w.value === "$INSTDIR")];
  eq("the same include in a build that declares no file type writes nothing under Classes in any language, and still writes InstallLocation",
    got, [0, [], true]);
}
/* THE MENU'S FIRST OPEN IS PAID FOR BEFORE IT (E9): warmMenu is sliced out of header-menus.js with the
   one openSettingsMenu that marks the menu drawn, and run on a small element model written here; when
   boot asks for it is the mark lab's. Whether the first open now runs as smoothly as the second is a
   per-frame measurement in a window, the verifier's. */
function menuWarmTests() {
  const src = fs.readFileSync(path.join(E.ROOT, "src", "modules", "header-menus.js"), "utf8");
  class El {
    constructor(attrs, kids) {
      this.attrs = Object.assign({}, attrs); this.kids = kids || []; this.parent = null; this.inert = false;
      this.kids.forEach(k => { k.parent = this; });
      this.cls = new Set((this.attrs.class || "").split(" ").filter(Boolean)); delete this.attrs.class;
      const self = this;
      this.classList = { add: c => self.cls.add(c), remove: c => self.cls.delete(c), contains: c => self.cls.has(c) };
    }
    get hidden() { return "hidden" in this.attrs; }
    set hidden(v) { if (v) this.attrs.hidden = ""; else delete this.attrs.hidden; }
    setAttribute(k, v) { this.attrs[k] = String(v); }
    removeAttribute(k) { delete this.attrs[k]; }
    getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
    cloneNode() { const c = new El(Object.assign({ class: [...this.cls].join(" ") }, this.attrs), this.kids.map(k => k.cloneNode())); return c; }
    querySelectorAll() { const out = []; const walk = n => n.kids.forEach(k => { out.push(k); walk(k); }); walk(this); return out; }
    after(n) { const p = this.parent, i = p.kids.indexOf(this); p.kids.splice(i + 1, 0, n); n.parent = p; }
    remove() { const p = this.parent; if (p) { p.kids.splice(p.kids.indexOf(this), 1); this.parent = null; } }
  }
  const lab = () => {
    const item = t => new El({ type: "button", role: "menuitem", title: t, id: "m" + t });
    const menu = new El({ class: "menu", id: "settingsMenu", hidden: "", role: "menu" }, [item("a"), new El({ class: "menu-sep" }), item("b")]);
    const btn = new El({ id: "settingsBtn" });
    const wrap = new El({ id: "settingsWrap" }, [btn, menu]);
    let clock = 0, frames = [], timers = [];
    const sb = {
      $: sel => (sel === "#settingsMenu" ? menu : sel === "#settingsBtn" ? btn : null),
      requestAnimationFrame: fn => { frames.push(fn); return frames.length; },
      setTimeout: (fn, ms) => { timers.push({ at: clock + ms, fn }); return timers.length; },
      closeFactsPanel() {}, closeMoreMenu() {}, closeTabList() {}, cutLeaves() {}, syncSettingsMenu() {}, takeKeyboard() {}
    };
    require("vm").runInNewContext([extractDecl(src, "let menuDrawn="), extractDecl(src, "function warmMenu("),
      extractDecl(src, "function openSettingsMenu(")].join("\n"), sb);
    const frame = () => { const run = frames; frames = []; run.forEach(f => f()); };
    const to = t => { clock = t; timers.filter(x => x.at <= t).forEach(x => { timers.splice(timers.indexOf(x), 1); x.fn(); }); };
    const copies = () => wrap.kids.filter(k => k.cls.has("e-warm"));
    return { sb, menu, wrap, frame, to, copies };
  };
  let got;
  try {
    const r = lab();
    r.sb.warmMenu();
    const c = r.copies()[0], all = c ? [c].concat(c.querySelectorAll()) : [];
    const seen = [r.copies().length, r.wrap.kids.indexOf(c) === r.wrap.kids.indexOf(r.menu) + 1, c && !c.hidden,
      c && c.getAttribute("aria-hidden"), c && c.inert, c && c.cls.has("menu"),
      all.filter(n => ["id", "role", "title"].some(a => n.getAttribute(a) != null)).length,
      r.menu.hidden, r.menu.getAttribute("id"), r.menu.kids[0].getAttribute("id")];
    r.frame(); r.frame(); const after2 = r.copies().length; r.frame();
    got = [seen, after2, r.copies().length];
  } catch (e) { got = "the menu lab threw: " + e.message; }
  eq("warmMenu draws one copy of the menu beside it, shown, aria-hidden and inert, with no id, role or title, the menu itself untouched, and takes it away on the third frame",
    got, [[1, true, true, "true", true, true, 0, true, "settingsMenu", "ma"], 1, 0]);
  try {
    const q = lab(); q.sb.warmMenu(); q.to(999); const held = q.copies().length; q.to(1000);
    const twice = lab(); twice.sb.warmMenu(); twice.frame(); twice.frame(); twice.frame(); twice.sb.warmMenu();
    const opened = lab(); opened.sb.openSettingsMenu(false); opened.menu.hidden = true; opened.sb.warmMenu();
    const open = lab(); open.menu.hidden = false; open.sb.warmMenu();
    got = [held, q.copies().length, twice.copies().length, opened.copies().length, open.copies().length];
  } catch (e) { got = "the menu lab threw: " + e.message; }
  eq("without frames the copy goes at 1000 ms, and none is drawn a second time, after the menu has opened, or while it is open",
    got, [1, 0, 0, 0, 0]);
  const tpl = fs.readFileSync(path.join(E.ROOT, "src", "template.html"), "utf8");
  const rule = /\n\.menu\.e-warm:not\(\[hidden\]\)\{([^}]*)\}/.exec(tpl);
  const op = rule && /opacity:([.0-9]+)/.exec(rule[1]);
  eq("the copy is drawn at a trace, never animated, never pressed, by a rule that outranks the menu's own entrance",
    rule ? [+op[1] > 0 && +op[1] < 0.01, /animation:none/.test(rule[1]), /pointer-events:none/.test(rule[1]),
      /\n\.menu\.e-warm \*\{pointer-events:none!important\}/.test(tpl)] : "no .menu.e-warm rule", [true, true, true, true]);
}
/* EVERY CLOSE FADES OUT ON THE DISMISS TIER (feel pass motion-9, ruled 2026-09-26 13:14): the three
   helpers are sliced out of motion.js and run on a small element model written here, and each
   surface's closer and opener is asked for its call. The fade itself is the verifier's frames. */
function dismissFakeDom() {
  class El {
    constructor(tag, attrs) {
      this.tag = tag; this.attrs = Object.assign({}, attrs || {}); this.kids = []; this.parent = null;
      this.cls = new Set((this.attrs.class || "").split(" ").filter(Boolean)); delete this.attrs.class;
      this.value = this.attrs.value || ""; this.checked = false; this.scrollTop = 0; this.hidden = false; this.inert = false;
      this.style = { cssText: "" }; this.heard = {};
      const self = this;
      this.classList = { add: c => self.cls.add(c), remove: c => self.cls.delete(c), contains: c => self.cls.has(c) };
    }
    add(...k) { k.forEach(x => { x.parent = this; this.kids.push(x); }); return this; }
    get className() { return [...this.cls].join(" "); }
    set className(v) { this.cls = new Set(String(v).split(" ").filter(Boolean)); }
    get firstChild() { return this.kids[0] || null; }
    get isConnected() { let n = this; while (n.parent) n = n.parent; return n.root === true; }
    all() { return this.kids.reduce((a, k) => a.concat([k], k.all()), []); }
    querySelectorAll(sel) {
      const all = this.all();
      if (sel === "*") return all;
      if (sel === "[id]") return all.filter(n => n.attrs.id != null);
      return all.filter(n => ["input", "textarea", "select"].indexOf(n.tag) > -1);
    }
    getAttribute(k) { return this.attrs[k] == null ? null : this.attrs[k]; }
    setAttribute(k, v) { this.attrs[k] = String(v); }
    removeAttribute(k) { delete this.attrs[k]; }
    addEventListener(t, fn) { (this.heard[t] = this.heard[t] || []).push(fn); }
    fire(t, target) { (this.heard[t] || []).forEach(fn => fn({ target: target || this })); }
    remove() { if (!this.parent) return; this.parent.kids.splice(this.parent.kids.indexOf(this), 1); this.parent = null; }
    appendChild(n) { n.remove(); n.parent = this; this.kids.push(n); return n; }
    after(n) { n.remove(); const p = this.parent; p.kids.splice(p.kids.indexOf(this) + 1, 0, n); n.parent = p; }
    cloneNode() {
      const c = new El(this.tag, Object.assign({}, this.attrs, { class: [...this.cls].join(" ") }));
      c.style.cssText = this.style.cssText;
      this.kids.forEach(k => c.add(k.cloneNode(true)));
      return c;
    }
  }
  const doc = new El("body"); doc.root = true;
  return { El, doc };
}
function dismissTierTests() {
  const motion = fs.readFileSync(path.join(E.ROOT, "src", "modules", "motion.js"), "utf8");
  const timers = [];
  let still = false, H = null;
  try {
    H = new Function("mgReduceMotion", "M_MS", "setTimeout",
      ["const dismissing=", "function leaveNode(", "function dismissNode(", "function dismissCopy(", "function cutLeaves("]
        .map(m => extractDecl(motion, m)).join("\n") + "\nreturn {dismissNode,dismissCopy,cutLeaves};")(
      () => still, { dismiss: 80 }, (fn, ms) => { timers.push([fn, ms]); return timers.length; });
  } catch (e) { H = null; }
  eq("motion.js carries dismissNode, dismissCopy and cutLeaves", !!H, true);
  if (H) dismissHelperTests(H, timers, v => { still = v; });
  still = false;
  if (H) menuScreenTests(H);
  if (H) leavingCopyTests(H);
  dismissWiringTests();
}
function dismissHelperTests(H, timers, setStill) {
  const { El, doc } = dismissFakeDom();

  // A node on its way out: ids gone with its state, inert, fading, and gone when its own fade ends.
  const btn = new El("button", { id: "ecYes" });
  const offer = new El("div", { id: "eCatalogOffer", class: "bub bub-ask" }).add(new El("p").add(btn));
  doc.add(offer);
  H.dismissNode(offer);
  eq("a closing surface stays in the page for its fade, inert, hidden from assistive technology, wearing e-gone",
    [offer.isConnected, offer.inert, offer.getAttribute("aria-hidden"), offer.classList.contains("e-gone")], [true, true, "true", true]);
  eq("and it answers to none of its ids, so a lookup asking whether it is open is told no",
    [offer.getAttribute("id"), btn.getAttribute("id")], [null, null]);
  offer.fire("animationend", btn);
  eq("a fade inside it that ends does not take it away", offer.isConnected, true);
  offer.fire("animationend");
  eq("its own fade ending does", offer.isConnected, false);
  eq("and a timer on the tier stands behind the fade, for a window that paints no frames",
    timers.length && timers[timers.length - 1][1], 200);

  // A surface that stays: a copy after it, with what was typed and scrolled, ids kept for the sheet.
  const inp = new El("input", { id: "factsEdit" }), list = new El("div", { class: "list" });
  const panel = new El("div", { id: "factsPanel", class: "facts-panel" }).add(inp, list);
  const wrap = new El("div", { class: "menu-wrap" }).add(panel, new El("span"));
  doc.add(wrap);
  inp.value = "typed"; list.scrollTop = 140;
  H.dismissCopy(panel);
  const copy = wrap.kids[1];
  eq("a surface that stays leaves as a copy placed straight after it, so a lookup by id finds the original first",
    [wrap.kids[0] === panel, copy !== panel && copy.classList.contains("e-gone"), copy.getAttribute("id")], [true, true, "factsPanel"]);
  eq("the copy carries what was typed and how far it was scrolled",
    [copy.kids[0].value, copy.kids[1].scrollTop], ["typed", 140]);
  const into = new El("div"); doc.add(into);
  const card = new El("div", { id: "tourCard", class: "tour-card bub" }); card.style.cssText = "top:10px";
  doc.add(new El("div", { id: "tourRoot" }).add(card));
  H.dismissCopy(card, "opacity:1", into);
  eq("a copy lifted out of a root that hides keeps its own place and takes what the root gave it",
    into.kids.length === 1 && into.kids[0].style.cssText, "top:10px;opacity:1");
  panel.hidden = true;
  const before = wrap.kids.length;
  H.dismissCopy(panel);
  eq("a surface already hidden leaves nothing behind", wrap.kids.length, before);

  // A surface opening ends every leave at once; stilled, nothing leaves at all.
  const sure = new El("div", { id: "eSure", class: "modal" }); doc.add(sure);
  H.dismissNode(sure);
  H.cutLeaves();
  eq("a surface that opens ends every leave in the same task", [sure.isConnected, copy.isConnected], [false, false]);
  setStill(true);
  const quiet = new El("div", { id: "notePane" }); doc.add(quiet);
  const menu = new El("div", { id: "moreMenu", class: "menu" }), mw = new El("div").add(menu); doc.add(mw);
  H.dismissNode(quiet); H.dismissCopy(menu);
  eq("stilled, a closing node goes at once and a staying one leaves no copy", [quiet.isConnected, mw.kids.length], [false, 1]);

}
function dismissWiringTests() {
  // Every surface's closer leaves on the tier and every opener cuts the leaves.
  const src = f => fs.readFileSync(path.join(E.ROOT, "src", "modules", f), "utf8");
  const has = (f, marker, needle) => { try { return extractDecl(src(f), marker).indexOf(needle) > -1; } catch (e) { return false; } };
  eq("each closer leaves on the dismiss tier: the dialog, the undo, the name, the offer, the note, the menus, quick facts, the tour", [
    has("dialog.js", "function closeModal(", "leaveModal();"), has("dialog.js", "function leaveModal(", "dismissNode(g)"),
    has("ui-lang.js", "function offerUndo(", "dismissNode(el)"),
    has("agent.js", "function askAgentName(", "dismissNode(wrap)"), has("catalog-offer.js", "function eOfferCatalogDialog(", "dismissNode(wrap)"),
    has("note-pane.js", "function closeNotePane(", "dismissNode(notePaneEl)"),
    has("header-menus.js", "function closeMoreMenu(", "dismissCopy(m)"), has("header-menus.js", "function closeSettingsMenu(", "dismissCopy(menu)"),
    has("facts.js", "function closeFactsPanel(", "dismissCopy(p)"), has("tour.js", "function endTour(", "dismissCopy(els.card")],
    [true, true, true, true, true, true, true, true, true, true]);
  eq("each opener ends the leaves first", [
    has("dialog.js", "function openDialog(", "cutLeaves()"),
    has("ui-lang.js", "function offerUndo(", "cutLeaves()"), has("agent.js", "function askAgentName(", "cutLeaves()"),
    has("catalog-offer.js", "function eOfferCatalogDialog(", "cutLeaves()"), has("note-pane.js", "function openNotePane(", "cutLeaves()"),
    has("header-menus.js", "function openMoreMenu(", "cutLeaves()"), has("header-menus.js", "function openSettingsMenu(", "cutLeaves()"),
    has("facts.js", "function openFactsPanel(", "cutLeaves()"), has("tour.js", "function startTour(", "cutLeaves()")],
    [true, true, true, true, true, true, true, true, true]);
  const tpl = fs.readFileSync(path.join(E.ROOT, "src", "template.html"), "utf8");
  eq("the sheet fades e-gone on the dismiss tier, opacity only, and holds what is inside it still",
    [/\.e-gone\{animation:eLeave var\(--m-dismiss\) ease forwards!important;pointer-events:none!important\}/.test(tpl),
     /\.e-gone \*\{animation:none!important;transition:none!important\}/.test(tpl), /@keyframes eLeave\{to\{opacity:0\}\}/.test(tpl)],
    [true, true, true]);
  const q = [["dialog.js", "function openCover(", ":not(.e-gone)"], ["empty-mark.js", "function dialogStanding(", ":not(.e-gone)"],
             ["tour.js", "function syncTourBehind(", ".modal:not([hidden]):not(.e-gone)"], ["tour.js", "function syncTourBehind(", ".bub-ask:not(.e-gone)"]];
  eq("nothing that asks whether a window or a question is up counts one that is leaving", q.map(x => has(x[0], x[1], x[2])), [true, true, true, true]);
}
/* A SCREEN OPENED FROM A MENU ROW (feel pass motion-9, the one chain that cross-faded): it opens
   while the menu is up, so it keeps the Menu button as its opener, and the menu leaves no copy. */
function menuScreenTests(H) {
  const src = f => fs.readFileSync(path.join(E.ROOT, "src", "modules", f), "utf8");
  {
    const { El, doc } = dismissFakeDom();
    const hm = src("header-menus.js");
    const menu = new El("div", { id: "settingsMenu", class: "menu" }), wrap = new El("div").add(menu);
    doc.add(wrap);
    const btn = { classList: { remove() {} }, setAttribute() {} };
    let C = null, M = null;
    try {
      C = new Function("$", "heldMenu", "giveFocusBack", "dismissCopy",
        extractDecl(hm, "function closeSettingsMenu(") + "\nreturn closeSettingsMenu;")(
        s => s === "#settingsMenu" ? menu : s === "#settingsBtn" ? btn : null, () => null, () => {}, H.dismissCopy);
      M = new Function("closeSettingsMenu", extractDecl(hm, "function menuScreen(") + "\nreturn menuScreen;")(C);
    } catch (e) { M = null; }
    if (C) C();
    eq("closed on its own, the menu fades as a copy after it",
      C ? [menu.hidden, wrap.kids.length, !!wrap.kids[1] && wrap.kids[1].classList.contains("e-gone")] : "no closeSettingsMenu", [true, 2, true]);
    H.cutLeaves();
    menu.hidden = false;
    const saw = [];
    if (M) M(() => { saw.push(menu.hidden); H.cutLeaves(); });
    eq("a screen opened from a menu row opens while the menu is up, and the menu then goes with no fading copy",
      M ? [saw, menu.hidden, wrap.kids.length] : "no menuScreen in header-menus.js", [[false], true, 1]);
    let wire = "";
    try { wire = extractDecl(hm, "function wireHeaderMenus("); } catch (e) { wire = ""; }
    eq("each menu row that opens a screen goes through menuScreen",
      ["menuScreen(hooks.openSettings)", "menuScreen(hooks.openManage)", "menuScreen(hooks.startTour)", "menuScreen(openAbout)"]
        .map(s => wire.indexOf(s) > -1), [true, true, true, true]);
  }
}
/* THE PAGE WATCH IS shell/page-watch.cjs, evaluated here with a promise that settles at once, so a
   recovery window that answers as it loads plays the whole round in one synchronous call. `fsUsed`
   stands in for node:fs, `pid` for the process. */
class NowPromise {
  constructor(ex) { this.settled = false; this.cbs = []; ex(v => { if (this.settled) return; this.settled = true; this.value = v; this.cbs.forEach(f => f(v)); }); }
  then(fn) { if (this.settled) fn(this.value); else this.cbs.push(fn); return this; }
}
function pageWatchModule(fsUsed, pid) {
  const text = fs.readFileSync(path.join(E.ROOT, "shell", "page-watch.cjs"), "utf8");
  const m = { exports: {} };
  new Function("require", "module", "exports", "Promise", "process", text)(
    n => (n === "node:fs" ? (fsUsed || fs) : require(n)), m, m.exports, NowPromise, { pid: pid || 4242 });
  return m.exports;
}
/* What the desk hands the watch, sliced out of the shell as pageWatchFor(win) and run on stand-ins. */
function deskWatchOptions(shell, win, s) {
  return new Function("BrowserWindow", "nativeTheme", "shellWords", "PLACED_ASIDE", "OFFSCREEN", "offscreenAt", "os",
    "console", "recovering", "Date", extractDecl(shell, "function pageWatchFor(") + "\nreturn pageWatchFor;")(
    s.BrowserWindow, { shouldUseDarkColors: !!s.dark }, () => s.words, !!s.aside, !!s.aside, () => ({ x: 9000, y: 9000 }),
    { tmpdir: () => s.tmp }, s.console || { error() {} }, s.recovering || new Set(), s.Date || Date)(win);
}
/* THE HANG WINDOW'S RESTART (the "not responding" question): the page is ended first and reloaded
   once it has gone, marked like every reload after a stop. The watch runs as the desk wires it, on a
   window model whose recovery window answers as it loads; the recovery itself is the verifier's. */
function pageWatchTests() {
  const shell = shellText(E.ROOT);
  let watchText = "";
  try { watchText = fs.readFileSync(path.join(E.ROOT, "shell", "page-watch.cjs"), "utf8"); } catch (e) { watchText = ""; }
  const recovering = new Set(), log = [], answers = [], wcOn = {}, winOn = {};
  const tmp = fs.mkdtempSync(path.join(require("os").tmpdir(), "etiuda-watch-legs-"));
  let clock = 1000000;
  const wc = { id: 7, on: (t, fn) => { wcOn[t] = fn; },
    reload() { log.push(recovering.delete(7) ? "reload marked" : "reload unmarked"); },
    forcefullyCrashRenderer() { log.push("kill"); } };
  const win = { webContents: wc, on: (t, fn) => { winOn[t] = fn; }, isDestroyed: () => false, close() { log.push("close"); },
    quit() { log.push("quit"); },
    getBounds: () => ({ x: 0, y: 0, width: 1200, height: 800 }) };
  class Box {
    constructor(o) { const self = this; this.o = o; this.wcOn = {}; this.winOn = {}; this.closed = false;
      this.webContents = { on: (t, fn) => { self.wcOn[t] = fn; }, setWindowOpenHandler() {} }; }
    on(t, fn) { this.winOn[t] = fn; }
    once(t, fn) { this.winOn[t] = fn; }
    isDestroyed() { return this.closed; }
    close() { if (this.closed) return; this.closed = true; if (this.winOn.closed) this.winOn.closed(); }
    show() {} showInactive() {}
    loadFile() { const r = answers.shift(); if (r != null) this.wcOn["will-navigate"]({ preventDefault() {} }, "file:///x?answer-" + r); }
  }
  const words = { lang: "en", gone: "gone", hung: "hung", restart: "Restart", close: "Close", wait: "Wait" };
  const said = { error: s => { const m = /^etiuda: the recovery window asks: (.*)$/.exec(s); if (m) log.push("asks " + m[1]); } };
  let W = null, o = null;
  try {
    W = pageWatchModule();
    o = deskWatchOptions(shell, win, { BrowserWindow: Box, words, tmp, console: said, recovering, Date: { now: () => clock } });
  } catch (e) { W = null; }
  if (!W || typeof W.watchPage !== "function" || !o) {
    eq("shell/page-watch.cjs carries watchPage(win, o), and the shell hands it pageWatchFor(win)", false, true);
    return;
  }
  eq("the shell starts its watch with what pageWatchFor hands it", /\bwatchPage\(win, pageWatchFor\(win\)\);/.test(shell), true);
  W.watchPage(win, o);
  const step = fn => { log.length = 0; fn(); return log.slice(); };
  const gone = reason => () => wcOn["render-process-gone"]({}, { reason: reason, exitCode: 1 });
  eq("the first loss reloads the page at once, marked", step(gone("crashed")), ["reload marked"]);
  eq("the loss is kept on the page for the host answer, with its reason, exit code and time",
    wc.etiudaLost, { reason: "crashed", exitCode: 1, at: clock });
  clock += 10000; answers.push(0);
  eq("a second loss within a minute asks in the recovery window, and its Restart reloads, marked",
    step(gone("crashed")), ["asks gone", "reload marked"]);
  clock += 10000; answers.push(1);
  eq("choosing Close, index 1, records a quit, not a bare close", step(gone("crashed")), ["asks gone", "quit"]);
  eq("a page that closed on its own is left alone", step(gone("clean-exit")), []);
  answers.push(0);
  eq("the hang window's Wait leaves the page alone", step(() => winOn.unresponsive()), ["asks hung"]);
  answers.push(1);
  eq("the hang window's Restart ends the page and sends no reload while the old page is still going",
    step(() => winOn.unresponsive()), ["asks hung", "kill"]);
  eq("the reload comes once the old page has gone, marked, and that loss asks nothing", step(gone("killed")), ["reload marked"]);
  clock += 120000;
  eq("a loss a minute after the last counts as a first again", step(gone("crashed")), ["reload marked"]);
  /* The one that stands is a start's that waits on a held file where no window of its own can be drawn: it would wait with nothing on screen. */
  const boxAt = shell.indexOf("showMessageBox"), inAsk = shell.slice(shell.indexOf("async function startAsk("), boxAt);
  eq("the shell and its watch ask nothing in a system message box, save a held start whose window could not be drawn",
    [shell.split("showMessageBox").length - 1, /if \(!r\.undrawn\) return r\.response;/.test(inAsk) && !/\n\}/.test(inAsk), /showMessageBox/.test(watchText)], [1, true, false]);
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* the system cleans its own */ }
}

/* THE RECOVERY WINDOW IS ETIUDA'S OWN: a small window with a renderer of its own, carrying a page
   with no script, in the desk's language and theme, whose links answer at will-navigate. Run from
   shell/page-watch.cjs with what the desk hands it, on a window model over a scratch folder; how it
   looks is the owner's to see. */
function recoveryWindowTests() {
  const shell = shellText(E.ROOT);
  const made = [], tmp = fs.mkdtempSync(path.join(require("os").tmpdir(), "etiuda-recovery-legs-"));
  class FakeWin {
    constructor(o) {
      const self = this;
      this.o = o; this.wcOn = {}; this.winOn = {}; this.file = ""; this.closed = false; this.shown = "";
      this.webContents = { on: (t, fn) => { self.wcOn[t] = fn; }, setWindowOpenHandler: fn => { self.opener = fn; } };
      made.push(this);
    }
    on(t, fn) { this.winOn[t] = fn; }
    once(t, fn) { this.winOn[t] = fn; }
    isDestroyed() { return this.closed; }
    close() { if (this.closed) return; this.closed = true; if (this.winOn.closed) this.winOn.closed(); }
    loadFile(f) { this.file = f; }
    show() { this.shown = "show"; }
    showInactive() { this.shown = "inactive"; }
  }
  const EN = { lang: "en", gone: "Etiuda Desk stopped unexpectedly.", restart: "Restart", close: "Close Etiuda Desk" };
  const PL = { lang: "pl", gone: "Etiuda Desk niespodziewanie się zatrzymała.", restart: "Uruchom ponownie", close: "Zamknij Etiudę Desk" };
  const load = (words, dark, aside, fsUsed) => {
    try {
      const W = pageWatchModule(fsUsed);
      const o = deskWatchOptions(shell, { webContents: {} }, { BrowserWindow: FakeWin, words, dark, aside, tmp });
      return { askInWindow: (parent, message, buttons, signal) => W.askInWindow(parent, o.words(), message, buttons, signal, o) };
    } catch (e) { return null; }
  };
  const R = load(PL, false, false);
  if (!R) { eq("shell/page-watch.cjs carries askInWindow, and the shell pageWatchFor", false, true); return; }
  const parent = { getBounds: () => ({ x: 100, y: 100, width: 1200, height: 800 }) };
  const ask = (Rr, message, buttons, signal) => { made.length = 0; const p = Rr.askInWindow(parent, message, buttons, signal); return { p, w: made[0] }; };
  const doc = w => { try { return fs.readFileSync(w.file, "utf8"); } catch (e) { return ""; } };

  const a = ask(R, PL.gone, [PL.restart, PL.close]);
  const o = (a.w && a.w.o) || {}, wp = o.webPreferences || {};
  eq("a second stop opens a window of its own over the desk: modal to it, centred on it, frameless and fixed in size, with no script and a sandbox",
    [made.length, o.parent === parent, o.modal, o.frame, o.resizable, o.x, o.y, o.width, o.height, wp.javascript, wp.sandbox, wp.nodeIntegration],
    [1, true, true, false, false, 500, 444, 400, 112, false, true, false]);
  const d = doc(a.w);
  const links = [...d.matchAll(/<a href="\?answer-(\d)"( class="go" autofocus)?>([^<]*)<\/a>/g)].map(m => [+m[1], !!m[2], m[3]]);
  eq("its page is a file of the desk's language titled Etiuda Desk, carries no script under a policy refusing any, and asks in one line with the two choices as links, the leading one filled, focused and last",
    [a.w && a.w.file === path.join(tmp, "etiuda-recovery-4242.html"), /^<!DOCTYPE html>\n<html lang="pl">\n<meta charset="utf-8">/.test(d),
     (/<title>([^<]*)<\/title>/.exec(d) || [])[1], o.title, /script-src 'none'/.test(d), /<script/i.test(d), (/<h1>([^<]*)<\/h1>/.exec(d) || [])[1], links],
    [true, true, "Etiuda Desk", "Etiuda Desk", true, false, PL.gone, [[1, false, PL.close], [0, true, PL.restart]]]);
  eq("the page keeps the arrow, cannot be selected, drags by its ground, has a dark face and a high-contrast ring, and the desk's own blue",
    [/body\{[^}]*cursor:default/.test(d), /a\{[^}]*cursor:default/.test(d), /user-select:none/.test(d), /-webkit-app-region:drag/.test(d),
     /@media \(prefers-color-scheme:dark\)/.test(d), /@media \(forced-colors:active\)/.test(d), /--fill:#0e67d8;/.test(d), /--fill:#136adc;/.test(d)],
    [true, true, true, true, true, true, true, true]);
  a.w.winOn["ready-to-show"]();
  const base = "file:///" + a.w.file.split(path.sep).join("/");
  const nav = url => { let prevented = false; a.w.wcOn["will-navigate"]({ preventDefault() { prevented = true; } }, url); return prevented; };
  const stopped = [nav("https://example.com/"), nav(base + "?answer-7")];
  const unsettled = !a.p.settled;
  const chose = nav(base + "?answer-1");
  const watchSrc = fs.readFileSync(path.join(E.ROOT, "shell", "page-watch.cjs"), "utf8");
  const quitsOnClose = /response === 1\)/.test(watchSrc) && /o\.quit\(\)/.test(watchSrc) && !/response === 1\) win\.close\(\)/.test(watchSrc);
  eq("it shows when drawn, refuses every navigation and new window, passes over a query that is no choice, answers the chosen link's index, closes and takes its file away",
    [a.w.shown, stopped, a.w.opener && a.w.opener().action, unsettled, chose, a.p.value, a.w.closed, fs.existsSync(a.w.file)],
    ["show", [true, true], "deny", true, true, { response: 1 }, true, false]);
  eq("choosing index 1 records a quit, not a bare close",
    [a.p.value, quitsOnClose], [{ response: 1 }, true]);

  const b = ask(R, PL.gone, [PL.restart, PL.close]);
  b.w.wcOn["before-input-event"]({ preventDefault() {} }, { type: "keyDown", key: "Escape" });
  const c = ask(R, PL.gone, [PL.restart, PL.close]);
  c.w.close();
  const ac = new AbortController(), h = ask(R, "hung", ["Wait", "Restart"], ac.signal);
  ac.abort();
  eq("Escape and a close both answer the first choice, and an abort closes the window unanswered",
    [b.p.value, b.w.closed, c.p.value, h.p.value, h.w.closed], [{ response: 0 }, true, { response: 0 }, { response: -1 }, true]);

  const D = load(EN, true, true), s = ask(D, 'a <b> & "c"', ["x", "y"]);
  s.w.winOn["ready-to-show"]();
  const sd = doc(s.w);
  eq("an English desk in dark gets an English page on the dark panel; the harness's placed-aside window gets a placed-aside one, never shown; words are escaped",
    [/<html lang="en">/.test(sd), s.w.o.backgroundColor, a.w.o.backgroundColor, s.w.o.focusable, s.w.o.x, s.w.shown,
     (/<h1>([^<]*)<\/h1>/.exec(sd) || [])[1]],
    [true, "#1d1f24", "#ffffff", false, 9000, "", "a &lt;b&gt; &amp; &quot;c&quot;"]);
  s.w.close();

  const N = load(EN, false, false, Object.assign({}, fs, { writeFileSync() { throw new Error("refused"); } }));
  const n = N ? ask(N, EN.gone, [EN.restart, EN.close]) : { p: {} };
  eq("where its page cannot be written no window opens and the first choice is taken at once",
    [made.length, n.p.value], [0, { response: 0, undrawn: true }]);
  const L = load(Object.assign({}, EN, { detail: "C:\\Desk & more\\desk.json" }), false, false), l = ask(L, EN.gone, [EN.restart, EN.close]), ld = doc(l.w), T = load(Object.assign({}, EN, { detail: "x".repeat(260) }), false, false), t = ask(T, EN.gone, [EN.restart, EN.close]);
  eq("a file the question is about is named under it, in a window as much taller as its lines",
    [(/<p>([^<]*)<\/p>/.exec(ld) || [])[1], l.w.o.height > 112, t.w.o.height > l.w.o.height, /<p>/.test(d)], ["C:\\Desk &amp; more\\desk.json", true, true, false]);
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* the system cleans its own */ }
}

/* THE LEAVING COPIES KEEP THEIR LOOK AND PLACE: a dialog's copy wears the card's own classes and
   style, and the tour's copies leave the root that hides, on the element model above. */
function leavingCopyTests(H) {
  const src = f => fs.readFileSync(path.join(E.ROOT, "src", "modules", f), "utf8");
  {
    const { El, doc } = dismissFakeDom();
    const card = new El("div", { class: "modal-card about-modal" }), inside = new El("div", { class: "about-body" });
    card.style.cssText = "width:640px";
    card.add(inside);
    const modal = new El("div", { id: "modal", class: "modal" }).add(new El("div", { class: "modal-bg" }), card);
    doc.add(modal);
    let leave = null;
    try {
      leave = new Function("modalEl", "modalCard", "mgReduceMotion", "document", "dismissNode",
        extractDecl(src("dialog.js"), "function leaveModal(") + "\nreturn leaveModal;")(
        modal, card, () => false, { createElement: t => new El(t), body: doc }, H.dismissNode);
    } catch (e) { leave = null; }
    if (leave) leave();
    const g = doc.kids[doc.kids.length - 1], c = g && g.kids[1];
    eq("a closing dialog leaves as a copy wearing the card's own classes and style, holding what it showed",
      leave ? [g !== modal && g.classList.contains("e-gone"), c && c.className, c && c.style.cssText, !!c && c.kids[0] === inside, card.kids.length]
        : "no leaveModal in dialog.js",
      [true, "modal-card about-modal", "width:640px", true, 0]);
  }
  {
    const { El, doc } = dismissFakeDom();
    const card = new El("div", { class: "modal-card" });
    card.style.cssText = "top:120px;left:-80px";
    card.add(new El("div"));
    const modal = new El("div", { id: "modal", class: "modal ed-placed" }).add(new El("div", { class: "modal-bg" }), card);
    doc.add(modal);
    let leave = null;
    try {
      leave = new Function("modalEl", "modalCard", "mgReduceMotion", "document", "dismissNode",
        extractDecl(src("dialog.js"), "function leaveModal(") + "\nreturn leaveModal;")(
        modal, card, () => false, { createElement: t => new El(t), body: doc }, H.dismissNode);
    } catch (e) { leave = null; }
    if (leave) leave();
    const g = doc.kids[doc.kids.length - 1], c = g && g.kids[1];
    eq("a moved editor leaves where it stood: its copy's frame is top-aligned as the editor's was (board 983)",
      leave ? [g !== modal && g.classList.contains("ed-placed"), c && c.style.cssText] : "no leaveModal in dialog.js",
      [true, "top:120px;left:-80px"]);
  }
  {
    const { El, doc } = dismissFakeDom();
    const card = new El("div", { id: "tourCard", class: "tour-card bub" }), hole = new El("div", { id: "tourHole" });
    card.style.cssText = "left:40px"; hole.style.cssText = "top:5px"; hole.style.display = "block";
    const root = new El("div", { id: "tourRoot", class: "on" }).add(card, hole);
    doc.add(root);
    let end = null;
    try {
      end = new Function("tourRunning", "tourIdx", "tourEls", "getComputedStyle", "dismissCopy", "document",
        "runTourStepUndo", "closeSettingsMenu", "clearTourFocus", "tourTargetRO", "markTourDone", "markTourInviteDismissed",
        "ssDel", "TOUR_AT", "TOUR_TRAIL", "toast", "focusFirstEntryOnOpen", "tourAfter",
        extractDecl(src("tour.js"), "function endTour(") + "\nreturn endTour;")(
        true, 2, () => ({ root, card, hole, field: null, arrow: null }), () => ({ zIndex: "30" }), H.dismissCopy, { body: doc },
        () => {}, () => {}, () => {}, null, () => {}, () => {}, () => {}, "t", "u", () => {}, () => {}, []);
    } catch (e) { end = null; }
    if (end) end(true);
    const lifted = doc.kids.filter(k => k.classList.contains("e-gone"));
    eq("the tour's bubble and ring leave as copies lifted out of the root that hides, at its height and fully shown",
      end ? [lifted.length, root.kids.filter(k => k.classList.contains("e-gone")).length,
             lifted.map(k => k.style.cssText.indexOf("z-index:30;opacity:1") > -1)] : "no endTour in tour.js",
      [2, 0, [true, true]]);
  }
}

/* THE SHIPPED FILE'S FLAG, end to end in node: the host answer computes it, the preload hands it to
   the page, and About and the offer read it. Each half is run, not read. */
function shippedFlagTests() {
  const shell = shellText(E.ROOT);
  const B = String.fromCharCode(92);
  const inAsar = ["C:", "Users", "someone", "AppData", "Local", "Programs", "Etiuda", "resources", "app.asar", "shell"].join(B);
  const own = ["C:", "Users", "someone", "Documents", "Etiuda"].join(B);
  let S = null;
  try {
    S = new Function("path", "BUILT_IN_DIR", ["function isBuiltIn(", "function folderShown("]
      .map(m => extractDecl(shell, m)).join("\n") + "\nreturn {isBuiltIn,folderShown};")(path.win32, inAsar);
  } catch (e) { S = null; }
  const answer = (from) => {
    let handler = null, ev = null;
    try {
      /* The slice has no module scope. The host seeds the session from these three, so the
         stand-in supplies them: an empty map, no saved tabs yet, and a read that finds none. */
      new Function("ipcMain", "fromEngine", "BrowserWindow", "process", "hostBackdrop", "catalogFolder",
        "path", "catalogFrom", "folderShown", "isBuiltIn", "catalogMtime", "openedWith",
        "openedRefused", "recovering", "deskFile", "os", "hostAccent", "catalogWaitNewer", "newerKey", "catalogNewerSaid",
        "sessionHeld", "pendingSavedTabs", "readSavedTabs", "testServiceOn", "sayJoinPolicy", "trayHostShown",
        extractDecl(shell, 'ipcMain.on("etiuda:host",'))(
        { on: (ch, fn) => { handler = fn; } }, () => true, { fromWebContents: () => null }, { platform: "win32" }, () => null,
        () => own, path.win32, from, S.folderShown, S.isBuiltIn, () => 0, "",
        null, new Set(), () => "", { homedir: () => "" }, () => "", null, () => "", "",
        new Map(), null, () => null, false, () => ({ folder: "" }), () => true);
      ev = { sender: { id: 1, once() {} } };
      handler(ev);
    } catch (e) { return "the host answer did not run: " + e.message; }
    return [ev.returnValue.catalogBuiltIn, ev.returnValue.catalogIn];
  };
  eq("the host answer flags the shipped sample and hands no folder for it, and a folder file is unflagged with its folder",
    S ? [answer(inAsar + B + "sample-catalog.ec"), answer(own + B + "team.ec")] : "no isBuiltIn in shell/main.js",
    [[true, ""], [false, own]]);

  const preload = fs.readFileSync(path.join(E.ROOT, "shell", "preload.js"), "utf8");
  const bridge = (host) => {
    let exposed = null;
    const heard = {};
    const electron = {
      contextBridge: { exposeInMainWorld: (k, v) => { if (k === "E_HOST") exposed = v; }, executeInMainWorld() {} },
      ipcRenderer: { sendSync: ch => ch === "etiuda:host" ? host : null, send() {}, invoke() {}, on: (ch, fn) => { heard[ch] = fn; } },
      webUtils: {} };
    require("vm").runInNewContext(preload, { require: m => { if (m !== "electron") throw new Error(m); return electron; } });
    let handed = null;
    exposed.onCatalogFile((...a) => { handed = a[5]; });
    heard["etiuda:catalog-file"]({}, "{}", "sample-catalog.ec", "", false, "", true);
    return [exposed.catalogBuiltIn, exposed.recovering, handed];
  };
  let got;
  try { got = [bridge({ catalogBuiltIn: true, recovering: true }), bridge({})]; }
  catch (e) { got = "the preload did not run: " + e.message; }
  eq("the preload hands the page the shipped flag and the recovery mark as the shell answered them, and the watch's flag too",
    got, [[true, true, true], [false, false, true]]);

  const about = fs.readFileSync(path.join(E.ROOT, "src", "modules", "about.js"), "utf8");
  /* The credit under one interface language, with TRADEMARK, LICENSOR, MAKER and STARDUST_URL read from their own lines
     in about.js, split at its line breaks. Three parts: the copyright with the notice, the licensor, then the maker line. */
  const aboutParts = lang => {
    try {
      const konst = name => new Function("return " + extractDecl(about, "const " + name + "=").replace(/^[^=]*=|;$/g, ""))();
      const credit = new Function("esc", "TRADEMARK", "LICENSOR", "MAKER", "STARDUST_URL",
        extractDecl(about, "function aboutCredit(") + "\nreturn aboutCredit;")(
        s => s, konst("TRADEMARK"), about.indexOf("const LICENSOR=") > -1 ? konst("LICENSOR") : {}, konst("MAKER"),
        about.indexOf("const STARDUST_URL=") > -1 ? konst("STARDUST_URL") : "");
      return String(credit(lang)).split("<br>");
    } catch (e) { return "aboutCredit did not run: " + e.message; }
  };
  /* [part count, the last part]: the oracle's own copy of the anchor below, so a drift in the source is a difference. */
  const aboutTail = lang => { const p = aboutParts(lang); return typeof p === "string" ? p : [p.length, p[p.length - 1]]; };
  const STARDUST = '<a href="https://stardustcore.com" target="_blank" rel="noopener">Stardust</a>';
  eq("About puts the maker line under the trademark line, once, its Stardust a link to the company's address that opens outside the window: Made by Stardust. in English, Etiuda. Tworzy ją Stardust. in Polish, and English in a language with no key",
    [aboutTail("en"), aboutTail("pl"), aboutTail("de")],
    [[3, "Made by " + STARDUST + "."], [3, "Etiuda. Tworzy ją " + STARDUST + "."], [3, "Made by " + STARDUST + "."]]);
  /* The copywriter's words, the business as licensor, a no-break space between NIP and its number so the
     line never wraps inside it; written here with the space spelt as its code, so the source's own character is asked. */
  const NBSP_NIP = "NIP" + String.fromCharCode(160) + "5242711262";
  eq("About's credit carries the licensor line second, between the trademark line and the maker line: the business, its NIP held to its number by a no-break space, in English, in Polish, and English in a language with no key",
    ["en", "pl", "de"].map(l => { const p = aboutParts(l); return typeof p === "string" ? p : p[1]; }),
    ["Licensor: Stardust Maxim Gwiazda, " + NBSP_NIP + ", Poland.", "Licencjodawca: Stardust Maxim Gwiazda, " + NBSP_NIP + ", Polska.",
     "Licensor: Stardust Maxim Gwiazda, " + NBSP_NIP + ", Poland."]);
  eq("control: the trademark line above the licensor line is unchanged in each language, after the copyright",
    ["en", "pl", "de"].map(l => { const p = aboutParts(l); return typeof p === "string" ? p : p[0]; }),
    ["© 2026 Max Gwiazda. Etiuda is a trademark of Max Gwiazda.", "© 2026 Max Gwiazda. Etiuda jest znakiem towarowym Maksa Gwiazdy.",
     "© 2026 Max Gwiazda. Etiuda is a trademark of Max Gwiazda."]);

  const offer = fs.readFileSync(path.join(E.ROOT, "src", "modules", "catalog-offer.js"), "utf8");
  const offers = (given, builtInHost, inHost, file, where, builtIn) => {
    const seen = {};
    try {
      const found = new Function("t", "esc", "eCatalogFolder", "eCatalogFolderShort",
        extractDecl(offer, "function eFoundHtml(") + "\nreturn eFoundHtml;")(s => s, s => s, () => own, s => s);
      new Function("eCatalog", "storedCatalog", "eCatalogAccepted", "eCatalogFile", "eCatalogBuiltIn", "eHost",
        "eCatalogIn", "eCatalogFolder", "eOfferCatalogDialog", "eFoundHtml", "lsSet", "E_CATALOG_KEY", "activateCatalog",
        "eCatalogMtime", "eCatalogSignature", "toast",
        extractDecl(offer, "function eOfferCatalog(") + "\nreturn eOfferCatalog;")(
        () => ({ cards: [] }), () => null, () => false, () => "sample-catalog.ec", () => builtInHost, () => ({}),
        () => inHost, () => own, (c, o) => { seen.said = o.foundHtml; o.accept("sig"); return true; }, found, () => {}, "k",
        (c, o) => { seen.file = o.file; }, () => 5, () => "sig", () => {})(given, file, where, true, false, builtIn);
    } catch (e) { return "eOfferCatalog did not run: " + e.message; }
    return [/comes with Etiuda Desk/.test(seen.said), seen.said.indexOf("Documents") > -1, seen.file];
  };
  eq("the offer of the shipped sample, at boot or from the watch, names no folder and marks no row of the catalog folder as loaded", [
    offers(null, true, "", "", "", false), offers({ cards: [] }, false, "", "sample-catalog.ec", inAsar, true)],
    [[true, false, ""], [true, false, ""]]);
  eq("a file found in the catalog folder is located in it and marks its row", offers(null, false, own, "team.ec", "", false),
    [false, true, "team.ec"]);

  const copyOf = f => {
    try { return new Function("t", "esc", extractDecl(offer, "function ecCopyHtml(") + "\nreturn ecCopyHtml;")(s => s, s => s)(f); }
    catch (e) { return "ecCopyHtml did not run: " + e.message; }
  };
  eq("a Library row names the copy Etiuda ships and says nothing of a folder's file of the same name, changed or not",
    [copyOf({ builtIn: true }), copyOf({ builtIn: false, replaces: true }), copyOf({})],
    ['<span class="ec-copy" data-ec-copy="builtin">comes with Etiuda Desk</span>', "", ""]);

  const langSrc = fs.readFileSync(path.join(E.ROOT, "src", "modules", "ui-lang.js"), "utf8");
  const plAt = langSrc.indexOf("UI_STRINGS.pl={"), plEnd = langSrc.indexOf("\n};", plAt);
  const PLS = new Function("const UI_STRINGS={};\n" + langSrc.slice(plAt, plEnd + 3) + "\nreturn UI_STRINGS.pl;")();
  const rowOf = (o, tr) => {
    try {
      return new Function("t", "esc", "trustMarkHtml", "teamLeads", "V2_SIG_VALID", "V2_SIG_NONE", "ICON_SUCCESS",
        "catalogEdited", "ICON_LOAD", "ICON_EJECT", "AUTHOR_PRINT",
        ["function ecMetaHtml(", "function ecInUseHtml(", "function ecLeadName(", "function ecSigHtml(", "function ecFileNameHtml(", "function ecRowHtml(", "function ecActHtml("].map(m => extractDecl(offer, m)).join("\n")
        + "\nreturn ecRowHtml;")(
        tr, s => s, (s, team, who) => "<mark " + s + "|" + team + "|" + who + ">", () => [{ admitted: true, lead: "Ewa" }], "valid", "none", "<svg class=\"ic\">tick</svg>", () => false, "<svg>load</svg>", "<svg>eject</svg>", "author")(o);
    } catch (e) { return "ecRowHtml did not run: " + e.message; }
  };
  const sheet = fs.readFileSync(path.join(E.ROOT, "src", "template.html"), "utf8");
  const glyph = (/\.ec-list\{--ec-glyph:(\d+)px\}/.exec(sheet) || [])[1];
  const sized = [/\.ec-tick\{[^}]*width:var\(--ec-glyph\);height:var\(--ec-glyph\)/, /\.ec-key\{[^}]*width:var\(--ec-glyph\);height:var\(--ec-glyph\)/,
    /\.ec-row \.ec-act \.ic\{width:var\(--ec-glyph\);height:var\(--ec-glyph\)\}/].map(re => re.test(sheet));
  eq("a Library row's glyphs, the loaded mark, the key and Load or Eject, share one size above a toolbar icon's 15px",
    [+glyph > 15, sized], [true, [true, true, true]]);
  /* Every question bubble and the signature's bubble close on their text and balance its lines (a dress that sets --bub-fit to 1 and text-wrap: balance). */
  const askRule = /\.bub-ask\{[^}]*--bub-fit:1[^}]*width:fit-content/.test(sheet), askBalance = /\.bub-ask p\{[^}]*text-wrap:balance/.test(sheet);
  const sigRule = /\.ec-key-bub\{[^}]*--bub-fit:1;text-wrap:balance/.test(sheet);
  const fieldRule = /\.bub-ask:has\(input,textarea,select\)\{--bub-fit:0;width:min\(340px/.test(sheet);
  eq("the desk's question bubble and the signature's bubble are only as wide as their text needs, the description balanced, and a question bubble with a field keeps its width", [askRule, askBalance, sigRule, fieldRule], [true, true, true, true]);
  /* The mark, and where it stands: inside the name's line, before the Sharing column, which holds none (MOVED: a key in the whose column, with words saying whose). */
  const markOf = html => ((/<mark ([^>]*)>/.exec(String(html)) || [])[1]) || String(html).slice(0, 120);
  const place = html => { const h = String(html), at = h.indexOf('<span class="ec-sig'), who = h.indexOf('<span class="ec-whose">'); return [at > h.indexOf('class="ec-title"') && at < who, h.slice(who).indexOf("ec-sig") < 0]; };
  eq("a Library row's signature is a shield at the end of the name's line, carrying the state, whether the row is a team's and the team leader's name, and the Sharing column carries none", [
    markOf(rowOf({ name: "team.ec", mtime: 5, team: true, trust: "valid" }, s => s)),
    markOf(rowOf({ name: "team.ec", loaded: true, team: true, trust: "none" }, s => s)),
    markOf(rowOf({ name: "mine.ec", trust: "valid" }, s => s)), markOf(rowOf({ name: "team.ec", team: true, trust: "invalid" }, s => s)),
    place(rowOf({ name: "team.ec", team: true, trust: "valid" }, s => s))],
    ["valid|true|Ewa", "none|true|Ewa", "valid|false|Ewa", "invalid|true|Ewa", [true, true]]);
  const acts = html => (String(html).match(/<button[^>]*>[\s\S]*?<\/button>/g) || []).map(b => {
    const at = n => ((new RegExp(" " + n + "=\"([^\"]*)\"")).exec(b) || [])[1] || "";
    return [at("aria-label"), at("title"), b.replace(/^<button[^>]*>|<\/button>$/g, "")];
  });
  const en = s => s, pl = s => PLS[s] || s;
  eq("a Library row's Load and Eject are each a word beside its glyph, the word the button's name, in English and Polish", [
    acts(rowOf({ name: "team.ec", mtime: 5 }, en)), acts(rowOf({ name: "team.ec", loaded: true }, en)),
    acts(rowOf({ name: "team.ec", mtime: 5 }, pl)), acts(rowOf({ name: "team.ec", loaded: true }, pl))], [
    [["Load", "", "<svg>load</svg><span>Load</span>"]], [["Eject", "", "<svg>eject</svg><span>Eject</span>"]],
    [["Wczytaj", "", "<svg>load</svg><span>Wczytaj</span>"]], [["Odłącz", "", "<svg>eject</svg><span>Odłącz</span>"]]]);
}
/* A DIALOG TAKES THE KEYBOARD (feel pass, focus on open): openDialog and tabTargetIn are sliced out of
   dialog.js and run on a small tree written here. What a real key does there is the verifier's. */
function dialogFocusTests() {
  const dlg = fs.readFileSync(path.join(E.ROOT, "src", "modules", "dialog.js"), "utf8");
  const world = () => {
    const doc = { activeElement: null };
    class N {
      constructor(id, parent, wide) {
        this.id = id; this.parentNode = parent || null; this.hidden = false; this.className = ""; this.innerHTML = "";
        this.offsetWidth = wide ? 20 : 0; this.offsetHeight = 0; this.kids = [];
        if (parent) parent.kids.push(this);
      }
      contains(n) { for (let x = n; x; x = x.parentNode) if (x === this) return true; return false; }
      closest(sel) { for (let x = this; x; x = x.parentNode) if ("#" + x.id === sel) return x; return null; }
      focus() { doc.activeElement = this; }
      querySelectorAll() { const out = []; const walk = n => n.kids.forEach(k => { if (k.offsetWidth) out.push(k); walk(k); }); walk(this); return out; }
    }
    const body = new N("body"); doc.body = body; doc.documentElement = new N("html"); doc.activeElement = body;
    const modalEl = new N("modal", body); modalEl.hidden = true;
    const modalCard = new N("modalCard", modalEl);
    const x = new N("modalX", modalCard, true), field = new N("field", modalCard, true), save = new N("save", modalCard, true);
    const tour = new N("tourCard", body), tourBtn = new N("tourNext", tour, true);
    const cover = new N("cover", body), coverBtn = new N("ecYes", cover, true), search = new N("intent", body, true);
    return { doc, N, modalEl, modalCard, x, field, save, tourBtn, cover, coverBtn, search, body };
  };
  const sliced = w => new Function("document", "modalEl", "modalCard", "cutLeaves", "setModalBack", "modalHead", "t",
    "refreshDialogReset", "translateTree", "dressDialogInputs", "markCutText", "openCover", "focusKey", "edBeforeOpen", "edAfterOpen", "edResting",
    "let modalOpener=null, modalOpenerKbd=false, modalOpenerKey=null, modalNameFn=null, modalResetFn=null, modalResetOn=\"\", modalResetOff=\"\", lastInputWasKey=false;\n"
    + [extractDecl(dlg, "function openDialog("), extractDecl(dlg, "const MODAL_TABBABLE="), extractDecl(dlg, "function tabTargetIn(")].join("\n")
    + "\nreturn {openDialog, tabTargetIn};")(
    w.doc, w.modalEl, w.modalCard, () => {}, () => {}, () => "", s => s, () => {}, () => {}, () => {}, () => {},
    () => (w.coverOn ? w.cover : null), () => null, () => null, () => {}, () => false);
  const open = (from, opts) => {
    const w = world(); Object.assign(w, opts || {});
    w.doc.activeElement = typeof from === "function" ? from(w) : w.body;
    let H;
    try { H = sliced(w); } catch (e) { return "openDialog did not slice: " + e.message; }
    try { H.openDialog({ title: "T", wire: w.wire ? () => w.wire(w) : null }); } catch (e) { return "openDialog threw: " + e.message; }
    return w.doc.activeElement.id;
  };
  eq("a dialog opened from the search field, from nothing, and one whose wiring focuses a field: the card, the card, the field",
    [open(w => w.search), open(), open(null, { wire: w => w.field.focus() })], ["modalCard", "modalCard", "field"]);
  eq("the tour's bubble and a cover standing over the dialog keep the keyboard they hold",
    [open(w => w.tourBtn), open(w => w.coverBtn, { coverOn: true })], ["tourNext", "ecYes"]);
  let tabs;
  try {
    const w = world(), H = sliced(w);
    w.doc.activeElement = w.modalCard;
    const fwd = H.tabTargetIn(w.modalCard, false), back = H.tabTargetIn(w.modalCard, true);
    w.doc.activeElement = w.field;
    tabs = [fwd && fwd.id, back && back.id, H.tabTargetIn(w.modalCard, false)];
  } catch (e) { tabs = "tabTargetIn did not run: " + e.message; }
  eq("from the card, Tab reaches its first control and Shift+Tab its last; from a control inside, the browser's own Tab stands",
    tabs, ["modalX", "save", null]);
}
/* A PILL GLIDES FROM WHERE IT WAS PAINTED TO WHERE IT LANDS (797 N1 and N3): a width tween that
   moves a row break carries a pill across the row mid-glide, and a width that snaps instead starts
   the pill at a size it was never painted at. flipPills and tweenPillWidths are sliced out and run
   on a wrapping row modelled here, flex's line breaking with margins included, and the glide is
   replayed on the one curve its widths, margins and offsets share. The painted frames are the verifier's. */
function pillRow(W, spec) {
  const GAP = 6, LINE = 37.5, kids = [];
  const lay = (ws, ms) => {
    let x = 0, line = 0;
    const at = new Map();
    kids.forEach((k, i) => {
      const w = ws ? ws[i] : k.w(), [l, r] = ms ? ms[i] : k.m();
      if (x > 0 && x + l + w + r > W) { line++; x = 0; }
      at.set(k, { x: x + l, y: line * LINE, w });
      x += l + w + r + GAP;
    });
    return { at, h: (line + 1) * LINE - GAP };
  };
  const px = v => v ? parseFloat(v) : null;
  const shift = t => { const m = /translate\((-?[0-9.]+)px,\s*(-?[0-9.]+)px\)/.exec(t || ""); return m ? [+m[1], +m[2]] : [0, 0]; };
  spec.forEach(([k, nat]) => {
    const p = { dataset: { k }, nat, anim: {}, classList: { contains: c => c === "pill-add" && k === null } };
    if (k === null) delete p.dataset.k;
    let tf = "", wd = "", tr = "", ml = "", mr = "";
    p.style = { willChange: "" };
    Object.defineProperty(p.style, "transition", { get: () => tr, set: v => { tr = v; } });
    Object.defineProperty(p.style, "transform", { get: () => tf,
      set: v => { if (/transform/.test(tr) && v !== tf) p.anim.transform = [tf, v]; tf = v; } });
    Object.defineProperty(p.style, "width", { get: () => wd,
      set: v => { if (/width/.test(tr) && v !== wd) p.anim.width = [px(wd) || p.nat, px(v) || p.nat]; wd = v; } });
    Object.defineProperty(p.style, "marginLeft", { get: () => ml,
      set: v => { if (/margin-left/.test(tr) && v !== ml) p.anim.ml = [px(ml) || 0, px(v) || 0]; ml = v; } });
    Object.defineProperty(p.style, "marginRight", { get: () => mr,
      set: v => { if (/margin-right/.test(tr) && v !== mr) p.anim.mr = [px(mr) || 0, px(v) || 0]; mr = v; } });
    const props = {};
    p.props = props;
    p.kids = [];
    p.querySelectorAll = () => p.kids;
    p.style.setProperty = (name, value) => { (props[name] = props[name] || []).push(String(value)); };
    p.style.removeProperty = () => {};
    p.w = () => px(wd) || p.nat;
    Object.defineProperty(p, "offsetWidth", { get: () => p.w() });
    p.m = () => [px(ml) || 0, px(mr) || 0];
    Object.defineProperty(p, "offsetTop", { get: () => lay().at.get(p).y });
    p.getBoundingClientRect = () => { const a = lay().at.get(p), s = shift(tf);
      return { left: a.x + s[0], top: a.y + s[1], width: a.w, height: 31.5 }; };
    kids.push(p);
  });
  const row = { children: kids, clientWidth: W, querySelectorAll: () => kids.slice(),
    get offsetHeight() { return lay().h; }, get scrollHeight() { return lay().h; } };
  /* What getComputedStyle reads: the row's gap and padding, a pill's margins as its style holds them. */
  row.style = el => el === row ? { columnGap: GAP + "px", paddingLeft: "0px", paddingRight: "0px" }
    : { marginLeft: el.style.marginLeft || "0px", marginRight: el.style.marginRight || "0px" };
  /* Where each pill is painted at progress s of the one curve: widths, margins and offsets all from
     their start to their end, the layout taken again at those values. */
  const lerp = (a, s) => a[0] + (a[1] - a[0]) * s;
  row.at = s => {
    const ws = kids.map(k => k.anim.width ? lerp(k.anim.width, s) : k.w());
    const ms = kids.map(k => [k.anim.ml ? lerp(k.anim.ml, s) : k.m()[0], k.anim.mr ? lerp(k.anim.mr, s) : k.m()[1]]);
    const L = lay(ws, ms);
    return kids.map(k => { const a = L.at.get(k), d = k.anim.transform ? shift(k.anim.transform[0]) : shift(k.style.transform);
      return { k: k.dataset.k === undefined ? null : k.dataset.k, x: a.x + d[0] * (1 - s), y: a.y + d[1] * (1 - s), w: a.w,
        line: a.y }; });
  };
  return row;
}
/* The worst a glide does, over 200 steps: how far a pill is painted past either end of the line from
   where it was to where it lands, the longest single step against a smooth one's, how far from where
   it was painted, size included, it starts, and whether its layout changed line mid-glide. */
function pillGlideFaults(before, row) {
  const N = 200, frames = [];
  for (let i = 0; i <= N; i++) frames.push(row.at(i / N));
  const out = [];
  frames[0].forEach((p0, j) => {
    const b = before.get(p0.k), e = frames[N][j];
    if (!b) return;
    const T = [e.x - b.left, e.y - b.top], L = Math.hypot(T[0], T[1]);
    let past = 0, step = 0, lines = 0;
    frames.forEach((f, i) => {
      const P = f[j];
      if (L > 0) {
        const t = ((P.x - b.left) * T[0] + (P.y - b.top) * T[1]) / (L * L);
        past = Math.max(past, t < 0 ? -t * L : t > 1 ? (t - 1) * L : 0);
      }
      if (i) { step = Math.max(step, Math.hypot(P.x - frames[i - 1][j].x, P.y - frames[i - 1][j].y)); if (P.line !== frames[i - 1][j].line) lines++; }
    });
    const start = Math.max(Math.hypot(frames[0][j].x - b.left, frames[0][j].y - b.top), Math.abs(frames[0][j].w - b.width));
    if (past > 12 || step > Math.max(2, 4 * L / N) || start > 1 || lines) out.push((p0.k === null ? "add" : p0.k || "All")
      + " past " + Math.round(past) + " step " + Math.round(step) + " start " + Math.round(start) + (lines ? " relined" : ""));
  });
  return out;
}
/* WHICH TAB, LANGUAGE, CATEGORY AND INTENT IS ACTIVE, as a screen reader is told it: the drawing
   functions sliced out of their modules and run over a toy element that keeps its attributes. */
function activeStateTests() {
  const mod = f => fs.readFileSync(path.join(E.ROOT, "src", "modules", f), "utf8");
  class El {
    constructor(tag) { this.tagName = tag; this.attrs = {}; this.dataset = {}; this.kids = []; this.cls = new Set();
      this.style = { setProperty() {}, removeProperty() {} };
      const me = this;
      this.classList = { toggle(c, on) { if (on === undefined) on = !me.cls.has(c); if (on) me.cls.add(c); else me.cls.delete(c); return on; },
        add(...c) { c.forEach(x => me.cls.add(x)); }, remove(...c) { c.forEach(x => me.cls.delete(x)); }, contains(c) { return me.cls.has(c); } }; }
    set className(v) { this.cls = new Set(String(v).split(/\s+/).filter(Boolean)); }
    get className() { return [...this.cls].join(" "); }
    setAttribute(k, v) { this.attrs[k] = String(v); }
    getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
    removeAttribute(k) { delete this.attrs[k]; }
    appendChild(c) { this.kids.push(c); c.parentElement = this; return c; }
    get firstChild() { return this.kids[0] || null; }
    set innerHTML(v) { this.html = v; if (v === "") this.kids = []; }
    get innerHTML() { return this.html || ""; }
    querySelectorAll() { return []; }
    focus() {}
  }
  const doc = { createElement: tag => new El(tag) };
  const slice = (f, marker) => extractDecl(mod(f), marker);

  let got;
  try {
    const bar = new El("div"); bar.parentElement = new El("div");
    const H = new Function("document", "$", "tabs", "activeTabId", "t", "tabLabel", "drawTabs", "bindTabScroll", "fitTabLabels",
      "requestAnimationFrame", "tabAddTitle", "ICON_TAB_X", "ICON_TAB_ADD", "tabDrag", "lang",
      slice("tabs.js", "function tabLangCode(") + "\n" + slice("tabs.js", "function tabLangText(") + "\n"
      + slice("tabs.js", "function drawTabsCore(") + "\nreturn drawTabsCore;")(
      doc, s => (s === "#tabsBar" ? bar : null), [{ id: "a", pax: "Anna" }, { id: "b", pax: "" }], "b", s => s, tb => tb.pax || "Tab",
      {}, () => {}, () => {}, () => {}, () => "", "", "", null, "en");
    H();
    got = bar.kids.map(k => [k.cls.has("on"), k.kids[0].getAttribute("role"), k.kids[0].getAttribute("aria-selected")]);
  } catch (e) { got = "drawTabsCore did not run: " + e.message; }
  eq("each tab's name is a tab to a screen reader, selected exactly where the tab is on",
    got, [[false, "tab", "false"], [true, "tab", "true"]]);

  /* `ed` is the loaded edition's marks: how many cards still wear one, whether its pill is pressed, and the edition's name
     as the marks keep it; with `words` the edition's pill comes back as its label, its title and its aria-label. */
  /* The page shows an edition written as a day as that day, no letter, the year only where it is not this year's (the oracle's own month table). */
  const editionDay = e => { const m = /^(\d{4})-(\d\d)-(\d\d)[a-z]?$/.exec(String(e)); if (!m) return String(e);
    return (+m[3]) + " " + ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][+m[2] - 1] + (+m[1] === new Date().getUTCFullYear() ? "" : " " + m[1]); };
  const pillsAt = (sel, ed) => {
    const pills = new El("div"), view = !!(ed && ed.view);
    const H = new Function("document", "pills", "cats", "CATS", "intentCats", "catIconSvg", "esc", "t", "ICON_EDIT",
      "ICON_ALL", "ICON_PLUS", "catSlot", "dragState", "pillCount", "pillGone", "displayCatOrder", "syncPillsCollapseNow",
      "schedulePillsCollapse", "editionView", "setEditionView", "editionMarkedCount", "editionMarks", "editionDay",
      slice("catalog.js", "function editionRevText(") + "\n" + slice("catalog.js", "function editionSaid(") + "\n"
      + slice("pills-bar.js", "function editionPill(") + "\n" + slice("pills-bar.js", "function drawPillsCore(") + "\nreturn drawPillsCore;")(
      doc, pills, sel, { a: "Alpha", b: "Beta" }, () => ({ specific: [], always: [] }), () => "", s => s, s => s, "",
      "", "", () => -1, null, k => (k ? { a: 1, b: 2 }[k] : 3), () => false, () => ["a", "b"], () => {}, () => {},
      view, () => {}, () => (ed ? ed.n : 0), () => (ed && ed.marks) || { r: 7, e: "" }, editionDay);
    H();
    if (ed && ed.words) { const p = pills.kids.find(k => k.cls.has("pill-ed"));
      return p ? [p.innerHTML.replace(/<[^>]+>/g, ""), p.title, p.getAttribute("aria-label")] : null; }
    return pills.kids.map(k => [k.cls.has("pill-ed") ? "edition" : k.dataset.k === undefined ? "+" : k.dataset.k,
      k.getAttribute("role"), k.getAttribute("aria-pressed")]);
  };
  try { got = [pillsAt(["b"]), pillsAt([])]; } catch (e) { got = "drawPillsCore did not run: " + e.message; }
  eq("each category pill is a toggle pressed exactly while it filters, All while nothing does, and the + is neither",
    got, [[["", "button", "false"], ["a", "button", "false"], ["b", "button", "true"], ["+", null, null]],
          [["", "button", "true"], ["a", "button", "false"], ["b", "button", "false"], ["+", null, null]]]);
  try { got = [pillsAt([], { n: 2, view: true }), pillsAt([], { n: 2, view: false })]; } catch (e) { got = "drawPillsCore did not run: " + e.message; }
  eq("the pill of a loaded edition's marked cards stands beside All while any wear a mark, a toggle pressed while it filters, and All is not",
    got, [[["", "button", "false"], ["edition", "button", "true"], ["a", "button", "false"], ["b", "button", "false"], ["+", null, null]],
          [["", "button", "true"], ["edition", "button", "false"], ["a", "button", "false"], ["b", "button", "false"], ["+", null, null]]]);
  try { got = [pillsAt([], { n: 2, words: true, marks: { r: 7, e: "2026-09-20" } }), pillsAt([], { n: 2, words: true, marks: { r: 7, e: "" } }),
    pillsAt([], { n: 2, words: true, marks: { r: null, e: "2026-09-20" } })]; }
  catch (e) { got = "drawPillsCore did not run: " + e.message; }
  eq("the edition's pill is labelled by its rev, its title and its read-aloud label carrying the dated edition after it; with no date the rev alone, with no rev the date",
    got, [["Changes in rev 7 2", "Only the replies rev 7 (" + editionDay("2026-09-20") + ") changed or added", "Only the replies rev 7 (" + editionDay("2026-09-20") + ") changed or added"],
          ["Changes in rev 7 2", "Only the replies rev 7 changed or added", "Only the replies rev 7 changed or added"],
          ["Changes in " + editionDay("2026-09-20") + " 2", "Only the replies changed or added in revision " + editionDay("2026-09-20"), "Only the replies changed or added in revision " + editionDay("2026-09-20")]]);
  try {
    const [nameOf, label, stamp, said] = new Function("t", "dateWords", "editionDay", ["function catalogVersionLabel(", "function editionNameOf(",
      "function editionRevText(", "function editionLabel(", "function editionSaid(", "function catalogStamp("].map(m => slice("catalog.js", m)).join("\n")
      + "\nreturn [editionNameOf, editionLabel, catalogStamp, editionSaid];")(s => s, () => "the file's date", editionDay);
    const R = "Rev {R} loaded", D = "Revision {E} loaded";
    got = [{ version: "2026-09-20a", rev: 4 }, { rev: 15 }, { version: "3", rev: 15 }, { version: "v1.2", rev: 15 }, { version: "Spring", rev: 15 },
      { rev: 0 }, { version: "15" }, { version: 15 }, { version: "1.2" }, { version: "2026-09-20a" }, {}].map(c => JSON.stringify(nameOf(c)))
      .concat([label({ r: 15, e: "2026-09-20a" }), label({ r: 15, e: "" }), label({ r: null, e: "2026-09-20a" }),
        stamp("15", 0, 3), stamp("2026-09-20a", 0, 3), stamp("", 0, 3), stamp("v2", 0), stamp("", 0),
        said(nameOf({ version: "2026-09-20a", rev: 4 }), R, D), said(nameOf({ rev: 4 }), R, D), said(nameOf({ version: "2026-09-20a" }), R, D)]);
  } catch (e) { got = "editionNameOf did not run: " + e.message; }
  eq("a catalog is named by its rev and its dated edition, the rev first and the date after it in parentheses; the rev alone with no date, the date alone with no rev, a bare number with no rev being that rev, never blank where it has either",
    got, ['{"r":4,"e":"2026-09-20a"}', '{"r":15,"e":""}', '{"r":15,"e":""}', '{"r":15,"e":""}', '{"r":15,"e":"Spring"}', '{"r":0,"e":""}',
      '{"r":15,"e":""}', '{"r":15,"e":""}', '{"r":"1.2","e":""}', '{"r":null,"e":"2026-09-20a"}', '{"r":null,"e":""}',
      "rev 15 (" + editionDay("2026-09-20a") + ")", "rev 15", editionDay("2026-09-20a"), "rev 3", "rev 3 (" + editionDay("2026-09-20a") + ")", "rev 3", "rev 2", "the file's date",
      "Rev 4 (" + editionDay("2026-09-20a") + ") loaded", "Rev 4 loaded", "Revision " + editionDay("2026-09-20a") + " loaded"]);

  /* THE TWO ROWS THAT NAME A CATALOG FROM ITS OWN FIELDS (the test architect's eighth edit on b807bc7): a version in the
     catalog's history and the Library's row for the catalog in use, each with a rev and a date and with a rev alone. */
  try {
    const naming = ["function catalogVersionLabel(", "function editionNameOf(", "function editionRevText(", "function editionLabel("]
      .map(m => slice("catalog.js", m)).join("\n");
    const plainEsc = s => String(s == null ? "" : s), noCounts = () => "";
    const historyRowHtml = new Function("t", "esc", "dateWords", "editionDay", "catalogCountsLine", "historyActs", "ICON_LOAD", "historyPutRoute", "eHost",
      naming + "\n" + slice("catalog-history.js", "function historyRowHtml(") + "\nreturn historyRowHtml;")(
      s => s, plainEsc, () => "the day it came", editionDay, noCounts, () => ["open"], "", () => "desk", () => ({}));
    const metaOf = html => ((/<small class="ec-meta">([^<]*)<\/small>/.exec(html) || [])[1] || "");
    const loadedAt = (version, rev) => new Function("t", "esc", "catalogCountsLine", "E_CATALOG_VERSION", "E_CATALOG_REV", "cards",
      "totalMacroCount", "liveIntentCount", "CATS", "ecAwaitingHtml", "liveAwaiting", "editionDay",
      naming + "\n" + slice("catalog-offer.js", "function loadedMeta(") + "\nreturn loadedMeta;")(
      s => s, plainEsc, noCounts, version, rev, [], () => 0, () => 0, {}, () => [], () => [], editionDay)("the file's date");
    got = [metaOf(historyRowHtml({ date: "2026-09-20a", rev: 15, first: 0 }, "k")), metaOf(historyRowHtml({ rev: 15, first: 0 }, "k")),
      loadedAt("2026-09-20a", 15), loadedAt(null, 15)];
  } catch (e) { got = "the rows did not run: " + e.message; }
  eq("a version in the catalog's history and the Library's row for the catalog in use are named by the rev with the dated edition after it, and by the rev alone where there is no date",
    got, ["rev 15 (" + editionDay("2026-09-20a") + ")", "rev 15", "rev 15 (" + editionDay("2026-09-20a") + ")", "rev 15"]);

  try {
    const paint = new Function("catSlot", "railDrag", "railRelNow", "railRelGroup",
      slice("rail-list.js", "function railPaintRow(") + "\nreturn railPaintRow;")(() => -1, null, {}, {});
    const row = new El("button");
    paint(row, { idx: 1, picked: true }, []);
    const on = [row.cls.has("on"), row.getAttribute("aria-pressed")];
    paint(row, { idx: 1, picked: false }, []);
    got = [on, [row.cls.has("on"), row.getAttribute("aria-pressed")]];
  } catch (e) { got = "railPaintRow did not run: " + e.message; }
  eq("an intent row is pressed while its intent is chosen and let go when it is not",
    got, [[true, "true"], [false, "false"]]);

  try {
    const en = new El("button"), pl = new El("button"); en.dataset.l = "en"; pl.dataset.l = "pl";
    const seg = new El("div"); seg.querySelectorAll = () => [en, pl];
    const apply = new Function("seg", "CONTENT_LANGS", "lsSet", "noteActive",
      "let lang=\"en\"; function putLang(v){ lang=v; }\n" + slice("lang-seg.js", "function applyLangState(") + "\nreturn applyLangState;")(
      seg, ["en", "pl"], () => {}, () => {});
    apply("pl");
    got = [en.getAttribute("aria-pressed"), pl.getAttribute("aria-pressed"), pl.cls.has("on")];
  } catch (e) { got = "applyLangState did not run: " + e.message; }
  eq("the language on screen is the pressed one of its pair", got, ["false", "true", true]);
}
/* THE SAME FOUR IN HIGH CONTRAST, where a tint says nothing: each outline is weighed, by layer then
   specificity, against every rule in the sheet that sets outline to none on the same element, which
   is how the tour's ring was lost. A rule is matched by its subject compound against every class, id
   and attribute the element can wear, and every pseudo-class counts as reachable. */
function highContrastStateTests() {
  const L = require("./css-layers.js");
  const raw = fs.readFileSync(path.join(E.ROOT, "src", "template.html"), "utf8");
  const sheet = L.sheetOf(raw);
  const lineAt = i => raw.slice(0, sheet.from + i).split("\n").length;
  const fcAt = raw.indexOf("@media (forced-colors:active){");
  const fcFrom = raw.slice(0, fcAt).split("\n").length, fcTo = raw.slice(0, raw.indexOf("\n}", fcAt)).split("\n").length + 1;
  const parsed = L.parseSheet(sheet.css, lineAt);
  const rank = l => parsed.order.indexOf(l);
  const feats = sel => {
    const s = L.subject(sel).replace(/:[-\w]+\((?:[^()]|\([^()]*\))*\)/g, "");
    if (/::|:(before|after|placeholder|marker|selection)\b/.test(s)) return null;
    const tag = (/^[a-zA-Z][-\w]*/.exec(s) || [""])[0].toLowerCase();
    return { tag: tag, cls: [...s.matchAll(/\.([-\w]+)/g)].map(m => m[1]), ids: [...s.matchAll(/#([-\w]+)/g)].map(m => m[1]),
      attrs: [...s.matchAll(/\[([^\]]+)\]/g)].map(m => m[1].replace(/["']/g, "").replace(/\s/g, "")) };
  };
  const fits = (f, el) => f && (!f.tag || f.tag === el.tag) && f.cls.every(c => el.cls.includes(c)) && f.ids.every(i => el.ids.includes(i))
    && f.attrs.every(a => el.attrs.includes(a) || el.attrs.some(x => x.split("=")[0] === a.split(/[~|^$*]?=/)[0] && !/=/.test(a)));
  let got;
  const ELS = [
    { name: "the chosen tab", state: "on", tag: "div", cls: ["tab", "on", "dragging"], ids: [], attrs: [] },
    { name: "the chosen category", state: "on", tag: "div", cls: ["pill", "on", "hint", "hint2", "pill-nohit"], ids: [], attrs: ["role=button", "data-k", "data-ec"] },
    { name: "the language on screen", state: "on", tag: "button", cls: ["on"], ids: [], attrs: ["type=button", "data-l", "data-alt"] },
    { name: "the tour's selected button", state: "tour-sel", tag: "button", cls: ["btn", "tour-sel", "tour-skip", "primary"], ids: ["tourSkip", "tourPrev", "tourNext"], attrs: ["type=button"] },
  ];
  const outlineOff = d => /^outline(-style|-width)?$/.test(d.prop) && /^(none|0)\b/.test(d.val);
  got = ELS.map(el => {
    const hc = parsed.decls.filter(d => d.line >= fcFrom && d.line <= fcTo && d.prop === "outline" && /Highlight/.test(d.val)
      && fits(feats(d.sel), el) && feats(d.sel).cls.includes(el.state));
    if (!hc.length) return el.name + ": no High Contrast outline";
    const best = hc[hc.length - 1];
    const lost = parsed.decls.filter(d => !(d.line >= fcFrom && d.line <= fcTo) && outlineOff(d) && fits(feats(d.sel), el))
      .filter(d => (d.imp && !best.imp) || rank(d.layer) > rank(best.layer)
        || (rank(d.layer) === rank(best.layer) && L.cmpSpec(best.spec, d.spec) <= 0));
    return lost.length ? el.name + ": loses to " + lost.map(d => d.sel + " (line " + d.line + ")").join(", ") : el.name + ": shown";
  });
  eq("in High Contrast the chosen tab, category and language and the tour's selected button wear the system highlight, and no rule takes it away",
    got, ELS.map(el => el.name + ": shown"));
  /* The screen-tab half: a screen tab greys EN | PL and marks neither language, in High Contrast as elsewhere, so every
     forced-colors rule on the chosen language leaves body.screen-on out. */
  const lang = ELS.find(el => el.name === "the language on screen");
  const marks = parsed.decls.filter(d => d.line >= fcFrom && d.line <= fcTo && /#seg\b/.test(d.sel) && fits(feats(d.sel), lang)
    && feats(d.sel).cls.includes("on") && !/^(none|0|transparent|inherit|initial|unset)\b/.test(d.val) && !/:not\(\.screen-on\)/.test(d.sel));
  eq("in High Contrast no rule marks the chosen language on a screen tab", marks.map(d => d.sel + " (line " + d.line + ")"), []);
}
function pillWrapTests() {
  const paint = fs.readFileSync(path.join(E.ROOT, "src", "modules", "paint.js"), "utf8");
  const state = fs.readFileSync(path.join(E.ROOT, "src", "modules", "pill-state.js"), "utf8");
  const opt = m => paint.indexOf(m) > -1 ? extractDecl(paint, m) : "";
  const lines = opt("function pillLines("), pin = opt("function pinPillLines(");
  const flip = (row, style) => new Function("pills", "E_EASE", "setTimeout", "getComputedStyle",
    extractDecl(paint, "function pillKey(") + "\n" + lines + "\n" + pin + "\n" + extractDecl(paint, "function flipPills(")
    + "\nreturn flipPills;")(row, "ease", () => 0, style || row.style);
  const tween = row => new Function("pills", "E_EASE", "mgReduceMotion", "requestAnimationFrame", "setTimeout", "clearTimeout", "getComputedStyle",
    extractDecl(paint, "function pillKey(") + "\n" + lines + "\n" + pin + "\n" + extractDecl(paint, "function flipPills(") + "\n"
    + extractDecl(state, "function tweenPillWidths(") + "\nreturn tweenPillWidths;")(
    row, "ease", () => false, f => f(), () => 0, () => {}, row.style);
  /* All's count gains a digit, 77px to 83px, and the pill that closed the first line at 296px no
     longer fits: the row keeps its two lines and trades a pill between them. At 280px it still fits.
     Then the other way: All loses the digit and the pill at 296px climbs back onto the first line. */
  const rest = [["a", 200], ["b", 200], ["c", 200]];
  for (const [what, last, from, to, trades] of [["a pill at the break", 296, 77, 83, true], ["a pill clear of it", 280, 77, 83, false],
    ["a pill climbing back over the break", 296, 83, 77, true]]) {
    const old = pillRow(1000, [["", from], ...rest, ["x", last], ["d", 200], ["e", 200], [null, 31]]);
    const before = new Map(old.children.map(p => [p.dataset.k === undefined ? null : p.dataset.k, p.getBoundingClientRect()]));
    const now = pillRow(1000, [["", to], ...rest, ["x", last], ["d", 200], ["e", 200], [null, 31]]);
    eq("the model trades a pill between lines only where it is meant to: " + what,
      old.children[4].offsetTop !== now.children[4].offsetTop, trades);
    let got;
    try { flip(now)(before); got = pillGlideFaults(before, now); } catch (e) { got = "flipPills threw: " + e.message; }
    eq("a settle that changes All's width glides every pill on its own path at its own size, " + what, got, []);
    eq("All's width tweens, " + what, !!now.children[0].anim.width, true);
    const counts = pillRow(1000, [["", to], ...rest, ["x", last], ["d", 200], ["e", 200], [null, 31]]);
    try { tween(counts)([counts.children[0]], [from], before); got = pillGlideFaults(before, counts); }
    catch (e) { got = "tweenPillWidths threw: " + e.message; }
    eq("a count written in place never carries a pill across the row nor snaps its width, " + what, got, []);
  }
  /* Where the pin cannot hold the row, here because the gap reads wider than it is, as a browser's
     rounding might, the widths snap as before and no pill changes line mid-glide. */
  const old = pillRow(1000, [["", 77], ...rest, ["x", 296], ["d", 200], ["e", 200], [null, 31]]);
  const before = new Map(old.children.map(p => [p.dataset.k === undefined ? null : p.dataset.k, p.getBoundingClientRect()]));
  const now = pillRow(1000, [["", 83], ...rest, ["x", 296], ["d", 200], ["e", 200], [null, 31]]);
  let got;
  try { flip(now, el => el === now ? Object.assign(now.style(el), { columnGap: "30px" }) : now.style(el))(before); got = pillGlideFaults(before, now); }
  catch (e) { got = "flipPills threw: " + e.message; }
  eq("where the pin cannot hold the row, the widths snap and no pill changes line mid-glide", got, ["All past 0 step 0 start 6"]);
}
/* THE PILL'S LETTERS KEEP THEIR SIZE WHILE ITS WIDTH GLIDES. The width is a scale on a
   registered property, and each child counter-scales by the inverse, so the text is not
   squashed for the glide. A neighbour's shift stays a transform. */
function pillScaleTests() {
  const tpl = fs.readFileSync(path.join(E.ROOT, "src", "template.html"), "utf8");
  eq("1009eb the pill's width scale is a registered number its children inherit",
    /@property --pill-sx\{syntax:"<number>";inherits:true;initial-value:1\}/.test(tpl), true);
  const paint = fs.readFileSync(path.join(E.ROOT, "src", "modules", "paint.js"), "utf8");
  const state = fs.readFileSync(path.join(E.ROOT, "src", "modules", "pill-state.js"), "utf8");
  const lines = extractDecl(paint, "function pillLines(");
  const row = pillRow(1000, [["a", 100]]);
  const pill = row.children[0];
  const child = { style: { transformOrigin: "" } };
  const cprops = {};
  child.style.setProperty = (name, value) => { (cprops[name] = cprops[name] || []).push(String(value)); };
  child.style.removeProperty = () => {};
  pill.kids.push(child);
  const tween = new Function("pills", "E_EASE", "mgReduceMotion", "requestAnimationFrame", "setTimeout", "clearTimeout", "getComputedStyle",
    extractDecl(paint, "function pillKey(") + "\n" + lines + "\n" + extractDecl(paint, "function pinPillLines(") + "\n"
    + extractDecl(paint, "function flipPills(") + "\n" + extractDecl(state, "function tweenPillWidths(") + "\nreturn tweenPillWidths;")(
    row, "ease", () => false, f => f(), () => 0, () => {}, row.style);
  let got;
  try {
    tween([pill], [80], new Map());
    got = { sx: pill.props["--pill-sx"] || [], scale: pill.props.scale || [], child: cprops.scale || [],
      origin: child.style.transformOrigin, transition: pill.style.transition, transform: pill.style.transform };
  } catch (e) { got = "tweenPillWidths threw: " + e.message; }
  eq("1009eb a wider count keeps the letters their size while the pill's width glides", got, {
    sx: ["0.8", "1"], scale: ["var(--pill-sx) 1"], child: ["calc(1 / var(--pill-sx)) 1"],
    origin: "left center", transition: "translate var(--m-move) ease, --pill-sx var(--m-move) ease", transform: ""
  });
}
/* THE CLIP FOLLOWS A NEW WIDTH IN THE FRAME THAT PAINTS IT (797 F4), AND MOVES NOTHING ABOVE THE BAR.
   One frame is modelled from the real syncPillsCollapse and width watch and the sheet's own cap on the
   slot: the slot's height as laid out is what every observer at the probe's depth or above was handed,
   so a callback that changes it fails the observer's loop with a page error, and a third line in flow
   is the drop. The frame itself is the verifier's. */
function pillsWidthWatchTests() {
  const src = fs.readFileSync(path.join(E.ROOT, "src", "modules", "pills-box.js"), "utf8");
  const tpl = fs.readFileSync(path.join(E.ROOT, "src", "template.html"), "utf8");
  const LINE = 31.5, GAP = 6;
  /* The slot's max-height from the sheet, evaluated on the slot's own variables. An unset variable
     makes the declaration invalid at computed-value time, which leaves max-height at none. */
  const capRule = /\.pills-slot\{max-height:([^}]*)\}/.exec(tpl);
  const cap = (vars, vw) => {
    if (!capRule) return Infinity;
    let unset = false;
    const js = capRule[1].replace(/var\((--[a-z0-9-]+)\)/g, (m, name) => {
      if (!(name in vars)) { unset = true; return "0"; }
      return "(" + parseFloat(vars[name]) + ")";
    }).replace(/100vw/g, "(" + vw + ")").replace(/([0-9])px/g, "$1")
      .replace(/\bcalc\(/g, "(").replace(/\bmax\(/g, "Math.max(");
    return unset ? Infinity : Function("return " + js)();
  };
  const st = {}, cls = new Set(), vars = {};
  const natural = () => st.lines * LINE + (st.lines - 1) * GAP;
  const slotH = () => cls.has("pills-overflow") ? parseFloat(vars["--pills-2line"]) : Math.min(natural(), cap(vars, st.vw));
  const kids = () => Array.from({ length: 3 * st.lines }, (_, i) => ({ offsetTop: Math.floor(i / 3) * (LINE + GAP),
    offsetHeight: LINE, getBoundingClientRect: () => ({ height: LINE }) }));
  const bar = { get children() { return kids(); }, querySelector: () => kids()[0],
    get offsetHeight() { return natural(); }, getBoundingClientRect: () => ({ height: natural() }) };
  const slot = {
    classList: { add: (...c) => c.forEach(x => cls.add(x)), remove: (...c) => c.forEach(x => cls.delete(x)), contains: c => cls.has(c) },
    style: { setProperty: (k, v) => { vars[k] = v; }, removeProperty: k => { delete vars[k]; }, getPropertyValue: k => k in vars ? vars[k] : "" },
    getBoundingClientRect: () => ({ height: slotH() }),
  };
  const doc = { documentElement: { style: { removeProperty() {} }, getBoundingClientRect: () => ({ width: st.vw }) },
    body: { classList: { contains: () => false } } };
  const probe = { id: "pillsProbe" };
  let heard = null, observed = null, calls = 0;
  class RO { constructor(fn) { heard = fn; } observe(el) { observed = el; } }
  // A fresh module per case, so the watch's last width is its own.
  const build = () => {
    const decls = ["let pillsWidthSeen=", "function pillsTwoLines(", "function pillsWrapHeight(", "function syncPillsCollapse(",
      "function pillsClipDue(", "function wirePillsWidthWatch("].map(m => extractDecl(src, m)).join("\n");
    return new Function("pills", "ResizeObserver", "$", "pillsSlot", "pillsWanted", "document",
      "getComputedStyle", "ePillsSettled", "counted",
      decls + "\nconst sync=syncPillsCollapse;\nsyncPillsCollapse=function(){ counted(); sync(); };" +
      "\nreturn { wire: wirePillsWidthWatch, sync };")(bar, RO, () => probe, () => slot, () => true, doc,
      x => x === slot ? { getPropertyValue: k => pillsSlotComputed(tpl, k, st.vw) } : { rowGap: GAP + "px" }, true, () => { calls++; });
  };
  /* Boot at `from` with its clip decided, the observer's first delivery, then one frame at `to`:
     [clips in the observer, loop errors, the slot's height as painted]. */
  const frame = (from, to) => {
    cls.clear(); for (const k in vars) delete vars[k];
    Object.assign(st, from);
    const m = build();
    m.wire(); m.sync();
    heard([{ contentRect: { width: st.probe, height: 0 } }]);
    Object.assign(st, to);
    const laid = slotH(), was = calls;
    heard([{ contentRect: { width: st.probe, height: 0 } }]);
    return [calls - was, slotH() !== laid ? 1 : 0, slotH()];
  };
  const rest = { vw: 1200, probe: 1172, lines: 2 };
  const cases = [
    ["a narrower window wraps the bar to a third line", rest, { vw: 1180, probe: 1152, lines: 3 }, [1, 0, 69]],
    ["a narrower window keeps two lines", rest, { vw: 1190, probe: 1162, lines: 2 }, [0, 0, 69]],
    ["one device pixel narrower at 125 per cent wraps a third line", rest, { vw: 1199.2, probe: 1171.2, lines: 3 }, [1, 0, 69]],
    ["a clipped bar widens to fit in two", { vw: 1180, probe: 1152, lines: 3 }, { vw: 1300, probe: 1272, lines: 2 }, [0, 0, 69]],
    ["at rest, the window a sixty-fourth under its measure, the cap is off", rest, { vw: 1200 - 1 / 64, probe: 1172, lines: 3 }, [0, 0, 106.5]],
  ];
  for (const [what, from, to, want] of cases) {
    let got;
    try { got = frame(from, to); } catch (e) { got = "threw: " + e.message; }
    eq("the width watch, " + what, got, want);
  }
  /* The slot narrowing under a window that keeps its width (the panel docking) is not capped, so
     the watch leaves it to the resize pass rather than move the header inside the observer. */
  let got;
  try { got = frame(rest, { vw: 1200, probe: 1000, lines: 3 }).slice(0, 2); } catch (e) { got = "threw: " + e.message; }
  eq("the width watch leaves a slot narrowing at the same window width to the resize pass", got, [0, 0]);
  eq("the width watch observes the probe, a box the clip it sets cannot resize", observed === probe, true);
  const rule = /\.pills-probe\{([^}]*)\}/.exec(tpl), slotRule = /\.pills-slot\{max-width:([^;]*);/.exec(tpl);
  eq("the probe sits outside the slot at the slot's width and no height",
    [/id="pills"[^>]*><\/div>\s*<\/div>\s*<div class="pills-probe" id="pillsProbe"/.test(tpl),
      !!rule && !!slotRule && rule[1].indexOf("max-width:" + slotRule[1]) > -1 && /height:0/.test(rule[1])],
    [true, true]);
  const boot = fs.readFileSync(path.join(E.ROOT, "src", "main.js"), "utf8");
  eq("boot wires the watch", /pillsBox\.wirePillsWidthWatch\(\);/.test(boot), true);
}
/* A custom property's computed value on the pill slot, read from the sheet: a length registered by
   @property and declared on .pills-slot in vw computes to px, rounded here to six significant figures
   as a browser may serialise it; an unregistered one keeps its tokens. */
function pillsSlotComputed(tpl, name, vw) {
  const decl = new RegExp("[.]pills-slot[{]" + name + ":([^;}]*)").exec(tpl);
  if (!decl) return "";
  const reg = new RegExp("@property " + name + "[{]([^}]*)[}]").exec(tpl);
  const n = /^([0-9.]+)vw$/.exec(decl[1].trim());
  if (!reg || !/syntax:"<length>"/.test(reg[1]) || !n) return decl[1].trim();
  return String(Number((parseFloat(n[1]) * vw / 100).toPrecision(6))) + "px";
}
/* WHAT ONE STEP OF A WINDOW DRAG COSTS THE PILL BAR (797 F4). The resize pass, schedulePillsCollapse
   with its frames run at once, is traced on stubs one step after the last decision, in each state: a
   layout read with anything written since the last layout is a layout, and a style or layout read
   after a write to a variable the pills inherit (any the sheet does not register inherits:false)
   restyles the whole bar, as does the frame if one is still pending. The drag is the verifier's. */
function pillsResizeCostTests() {
  const src = fs.readFileSync(path.join(E.ROOT, "src", "modules", "pills-box.js"), "utf8");
  const tpl = fs.readFileSync(path.join(E.ROOT, "src", "template.html"), "utf8");
  const own = new Set();
  for (const m of tpl.matchAll(/@property (--[a-z0-9-]+)[{]([^}]*)[}]/g)) if (/inherits:false/.test(m[2])) own.add(m[1]);
  const LINE = 31.5, GAP = 6;
  const st = { vw: 1200, lines: 2 }, vars = {}, cls = new Set();
  let pend = {}, layouts = 0, restyles = 0;
  const dirty = () => !!(pend.inh || pend.own || pend.cls || pend.lay);
  const styleRead = () => { if (pend.inh) restyles++; pend = { lay: dirty() }; };
  const layoutRead = () => { if (pend.inh) restyles++; if (dirty()) layouts++; pend = {}; };
  const touch = k => { pend[k.startsWith("--") ? (own.has(k) ? "own" : "inh") : "cls"] = true; };
  const natural = () => st.lines * LINE + (st.lines - 1) * GAP;
  const kids = () => Array.from({ length: 3 * st.lines }, (_, i) => ({
    get offsetTop() { layoutRead(); return Math.floor(i / 3) * (LINE + GAP); },
    get offsetHeight() { layoutRead(); return LINE; },
    getBoundingClientRect() { layoutRead(); return { height: LINE }; } }));
  const bar = { get children() { return kids(); }, querySelector: () => kids()[0],
    get offsetHeight() { layoutRead(); return natural(); }, getBoundingClientRect() { layoutRead(); return { height: natural() }; } };
  const slot = {
    classList: { add: (...c) => c.forEach(x => { if (!cls.has(x)) { cls.add(x); touch(x); } }),
      remove: (...c) => c.forEach(x => { if (cls.has(x)) { cls.delete(x); touch(x); } }), contains: c => cls.has(c) },
    style: { setProperty: (k, v) => { if (vars[k] !== v) { vars[k] = v; touch(k); } },
      removeProperty: k => { if (k in vars) { delete vars[k]; touch(k); } }, getPropertyValue: k => k in vars ? vars[k] : "" },
    getBoundingClientRect() { layoutRead(); return { height: 2 * LINE + GAP }; } };
  const doc = { documentElement: { style: { removeProperty() {} }, getBoundingClientRect() { layoutRead(); return { width: st.vw }; } },
    body: { classList: { contains: () => false } } };
  const computed = x => x === slot ? { getPropertyValue: k => { styleRead(); return pillsSlotComputed(tpl, k, st.vw); } }
    : { get rowGap() { styleRead(); return GAP + "px"; } };
  let got;
  try {
    const decls = ["let ePillsSettled=", "function pillsTwoLines(", "function pillsWrapHeight(", "function syncPillsCollapse(",
      "function schedulePillsCollapse(", "let pillsShapeT=", "function rememberPillsShape("].map(m => extractDecl(src, m)).join("\n");
    const pass = new Function("pills", "pillsSlot", "pillsWanted", "document", "getComputedStyle",
      "requestAnimationFrame", "hooks", "lsSet", "lsDel", "window", decls + "\nreturn schedulePillsCollapse;")(
      bar, () => slot, () => true, doc, computed, fn => fn(), { scheduleRailGeometry() {} }, () => {}, () => {},
      { innerWidth: 1200 });
    const step = lines => {
      cls.clear(); for (const k in vars) delete vars[k];
      Object.assign(st, { vw: 1202, lines });
      pass();
      st.vw = 1200; pend = { lay: true }; layouts = 0; restyles = 0;   // the next width, not yet laid out
      pass();
      if (pend.inh) restyles++;
      return [layouts, restyles];
    };
    got = [step(2), step(3)];
  } catch (e) { got = "threw: " + e.message; }
  eq("one step of a drag costs the pill bar, as [layouts, bar restyles], two lines then clipped", got, [[1, 0], [4, 2]]);
}
/* THE LIST KEEPS THE GLIDE THE HEADER'S HEIGHT USED TO GIVE IT. Layout takes its final height
   in one frame. Outside paths mode the card list, the scenario panel and the dot ground ride
   back on a translate, for the time the call asked and on its curve. Paths mode does not:
   the list under the lanes is already invisible. The slot's height is not what moves. */
function pillsFollowTests() {
  const src = fs.readFileSync(path.join(E.ROOT, "src", "modules", "pills-box.js"), "utf8");
  const EASE = "cubic-bezier(.2,.7,.3,1)";
  const markers = ["let pillsBoxTimer=", "function slotBox(", "function clearPillsMotion(", "function endPillsMotion(",
    "function armPillsRetreat(", "function mountPillsGhost(", "function pageFollowers(", "function clearPageGlide(",
    "function glidePage(", "function animatePillsBox("];
  const play = (kind, ms, lanes) => {
    const writes = { main: [], rail: [], dots: [] };
    const styled = (key) => {
      const s = { transition: "", willChange: "" };
      let tr = "";
      Object.defineProperty(s, "translate", { get() { return tr; }, set(v) { tr = String(v); writes[key].push(tr); } });
      s.removeProperty = (k) => { if (k === "translate") tr = ""; };
      return s;
    };
    const followers = {
      main: { style: styled("main"), offsetHeight: 400 },
      intentRail: { style: styled("rail"), offsetHeight: 500 },
      dotField: { style: styled("dots"), offsetHeight: 400 }
    };
    const cls = new Set();
    let ghost = null;
    const body = {
      classList: {
        add(c) { cls.add(c); }, remove(c) { cls.delete(c); }, contains(c) { return cls.has(c); }
      },
      appendChild(g) { ghost = g; }
    };
    const doc = {
      body: body,
      getElementById(id) { return followers[id] || null; },
      querySelector(sel) { return sel === "main" ? followers.main : null; }
    };
    let display = kind === "show" ? "none" : "block";
    let height = kind === "shrink" ? 100 : 48;
    const slot = {
      style: { transition: "", height: "", marginTop: "", opacity: "", transform: "", clipPath: "" },
      offsetHeight: 48,
      classList: { add() {}, remove() {}, contains() { return false; } },
      cloneNode() { return { style: {}, inert: false, setAttribute() {}, removeAttribute() {}, querySelectorAll() { return []; } }; },
      getBoundingClientRect() { return { height: height, left: 12, top: 80, width: 640 }; }
    };
    const timers = [];
    const decls = markers.map(m => extractDecl(src, m)).join("\n");
    const run = new Function("document", "pillsSlot", "hooks", "mgReduceMotion", "getComputedStyle",
      "setTimeout", "clearTimeout", "M_MS", "E_EASE",
      decls + "\nreturn animatePillsBox;")(
      doc, () => slot, { syncRailGeometry() {} }, () => false,
      (el) => el === slot ? { display: display, marginTop: display === "none" ? "0px" : "8px" } : { display: "block", marginTop: "0px" },
      (fn, delay) => { timers.push(delay); return { unref() {} }; }, () => {}, { move: 180 }, EASE);
    run(() => {
      if (lanes) body.classList.add("e-lanes");
      if (kind === "hide" || lanes) display = "none";
      else if (kind === "show") { display = "block"; height = 64; }
      else if (kind === "shrink") height = 40;
    }, ms);
    return {
      translate: writes.main.slice(), transition: followers.main.style.transition,
      rail: writes.rail.slice(), dots: writes.dots.slice(),
      height: /height/.test(slot.style.transition || ""),
      ghost: ghost && ghost.style ? (ghost.style.transform || "") : "",
      timers: timers.slice()
    };
  };
  const ease = ms => "translate " + ms + "ms " + EASE;
  let got;
  try { got = play("hide"); } catch (e) { got = "threw: " + e.message; }
  eq("1009e2a hiding the bar glides the list, the panel and the ground on the move, and the slot's height does not",
    got, { translate: ["0 56px", "0 0px"], transition: ease(180), rail: ["0 56px", "0 0px"], dots: ["0 56px", "0 0px"],
      height: false, ghost: "translateY(-56px)", timers: [200] });
  try { got = play("hide", undefined, true); } catch (e) { got = "threw: " + e.message; }
  eq("1009e2a paths mode takes the new height in one frame, and the bar still leaves on a translate",
    got, { translate: [], transition: "", rail: [], dots: [], height: false, ghost: "translateY(-56px)", timers: [200] });
  try { got = play("show"); } catch (e) { got = "threw: " + e.message; }
  eq("1009e2a showing the bar glides what lies below it down from where it was",
    got, { translate: ["0 -72px", "0 0px"], transition: ease(180), rail: ["0 -72px", "0 0px"], dots: ["0 -72px", "0 0px"],
      height: false, ghost: "", timers: [200] });
  try { got = play("shrink"); } catch (e) { got = "threw: " + e.message; }
  eq("1009e2a a shorter bar glides what lies below it by the height it lost",
    got, { translate: ["0 60px", "0 0px"], transition: ease(180), rail: ["0 60px", "0 0px"], dots: ["0 60px", "0 0px"],
      height: false, ghost: "none", timers: [200] });
  try { got = play("hide", 120); } catch (e) { got = "threw: " + e.message; }
  eq("1009e2a the glide takes the time the call passed, on the same curve",
    got, { translate: ["0 56px", "0 0px"], transition: ease(120), rail: ["0 56px", "0 0px"], dots: ["0 56px", "0 0px"],
      height: false, ghost: "translateY(-56px)", timers: [140] });
}
/* A RAIL ROW ON SCREEN THAT LEAVES THE WINDOW GLIDES TO ITS EDGE (797 F6): past the travel cap it
   used to be left where it landed, out of sight, which is a vanish. flipRail is sliced and run on a
   panel of stub rows; a row that stays on screen and one that arrives are the controls. */
function railLeaveTests() {
  const src = fs.readFileSync(path.join(E.ROOT, "src", "modules", "rail-list.js"), "utf8");
  const row = (si, y) => {
    const r = { dataset: { si }, offsetTop: y, offsetHeight: 34, classList: { contains: () => false }, log: [] };
    r.style = {};
    ["transform", "opacity", "transition", "willChange"].forEach(k => {
      let v = "";
      Object.defineProperty(r.style, k, { get: () => v, set: x => { v = x; if (k !== "transition" && k !== "willChange") r.log.push(k + " " + (x || "none")); } });
    });
    return r;
  };
  /* A 600px window at the top of the list: the leaver goes from 150 to 700, the stayer from 450 to
     100, the arrival from 800 to 200. The cap is half the window. */
  const rows = [row("7", 700), row("8", 100), row("9", 200)];
  const box = { clientHeight: 600, scrollTop: 0, offsetTop: 0, get offsetHeight() { return 600; }, querySelectorAll: () => rows };
  let flip = null;
  try {
    flip = new Function("$", "M_MS", "E_EASE", "setTimeout", "RAIL_FLIP_TRAVEL",
      extractDecl(src, "function flipRail(") + "\nreturn flipRail;")(() => box, { move: 180 }, "ease", () => 0, 0.5);
  } catch (e) { flip = null; }
  if (flip) flip({ 7: { y: 150, on: false }, 8: { y: 450, on: false }, 9: { y: 800, on: false } }, null);
  eq("a row that leaves the window past the cap glides from where it was to the window's edge",
    flip ? rows[0].log : "no flipRail", ["transform translateY(-550px)", "transform translateY(-100px)"]);
  eq("a row on screen at both ends still glides home, and one arriving from off screen still fades in",
    flip ? [rows[1].log, rows[2].log] : "no flipRail",
    [["transform translateY(350px)", "transform none"], ["opacity 0", "opacity none"]]);
}
/* A CARD WHOSE TEXT GREW OPENS TO ITS NEW HEIGHT (797 N5): a Ctrl pick fills the top card with the
   second intent and it grew 63px in one frame. glideSettle is sliced and run on stub cards: the
   grown card's clip runs from its old height to its own edge on the curve the card below glides on,
   so the gap between them, read at every step of that curve, stays what it was. */
function grownCardTests() {
  const src = fs.readFileSync(path.join(E.ROOT, "src", "modules", "paint.js"), "utf8");
  const card = (id, now) => ({ dataset: { id }, runs: [], getBoundingClientRect: () => now,
    animate(kf, o) { this.runs.push([Object.keys(kf[0]).join("+"), kf[0].clipPath || kf[0].transform || "",
      kf[1].clipPath || kf[1].transform || "", o.duration]); return { finish() {} }; } });
  const R = (top, h) => ({ left: 300, top, width: 400, height: h, bottom: top + h, right: 700 });
  const cards = [card("a", R(220, 344)), card("b", R(584, 200)), card("c", R(700, 300))];
  const list = { getBoundingClientRect: () => ({ top: 200 }), querySelectorAll: () => cards };
  let glide = null;
  try {
    glide = new Function("list", "window", "CARD_MOVE_MAX", "M_MS", "E_EASE", "E_SPRING_MS", "E_SPRING_OK", "E_SPRING", "eKickPump",
      "let eSettleRuns=[];\n" + extractDecl(src, "function glideSettle(") + "\nreturn glideSettle;")(
      list, { innerHeight: 900 }, 40, { move: 180, surface: 180 }, "ease", 371, false, "", () => {});
  } catch (e) { glide = null; }
  /* "a" stays put and grows 63px; "b" sits 20px below it and is pushed down by the growth; "c" was
     below the screen and is shorter than its estimate, which is not a growth anyone saw. */
  if (glide) glide({ a: R(220, 281), b: R(521, 200), c: R(1400, 220) }, "move");
  eq("a grown card opens from its old height to its own edge on the glide's curve; a card that only moved only glides",
    glide ? [cards[0].runs, cards[1].runs] : "no glideSettle",
    [[["clipPath", "inset(-24px -24px 63px -24px)", "inset(-24px -24px 0px -24px)", 180]],
      [["transform", "translate(0px,-63px)", "none", 180]]]);
  /* The grown card's edge is its box or its clip, whichever is higher; both runs share one curve, so
     one progress reads both. A clip that ends past the edge runs ahead of the card below. */
  let gap = "no clip on the grown card";
  const clip = cards[0].runs.find(r => r[0] === "clipPath"), move = cards[1].runs.find(r => r[0] === "transform");
  const bottomInset = v => { const m = /inset\(([^)]*)\)/.exec(v); if (!m) return null;
    const s = m[1].trim().split(/\s+/).map(parseFloat), b = s.length > 2 ? s[2] : s[0];
    return isNaN(b) ? null : b; };
  if (clip && move && bottomInset(clip[1]) != null && bottomInset(clip[2]) != null) {
    const b0 = bottomInset(clip[1]), b1 = bottomInset(clip[2]), dy = +/,(-?[0-9.]+)px/.exec(move[1])[1];
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i <= 100; i++) {
      const p = i / 100, edge = Math.min(564, 564 - (b0 + (b1 - b0) * p)), next = 584 + dy * (1 - p);
      lo = Math.min(lo, next - edge); hi = Math.max(hi, next - edge);
    }
    gap = [Math.round(lo * 10) / 10, Math.round(hi * 10) / 10];
  }
  eq("the grown card's edge keeps its 20px gap to the card below at every step of the glide", gap, [20, 20]);
}
/* THE MOTION LEGS' JUDGE SEES A LEAP ALONG THE LINE OF TRAVEL (797 N4): N3's pill ran 47px the wrong
   way, was painted 35px past its end and glided back, all within the off-path margin. judge() from
   tests/motion.js is run on that track, rebuilt in numbers, and on a clean glide as the control. A
   motion.js without the export fails these legs rather than stopping the run. */
function motionJudgeTests() {
  let M = {};
  try { M = require("./motion.js"); } catch (e) { M = {}; }
  const box = (x, y) => ({ x, y, w: 110, top: y, bottom: y + 31.5 });
  const track = pts => ({ vh: 816, before: { "k:a": box(1233, 94) },
    frames: pts.map(([x, y], i) => ({ "k:a": Object.assign(box(x, y), { anim: 1 }, i ? {} : { start: box(1233, 94) }) }))
      .concat([{ "k:a": box(15, 132) }]) });
  const leap = track([[1280, 94], [-20, 132], [-6, 132], [8, 132], [15, 132]]);
  const clean = track([[900, 104], [500, 116], [200, 126], [40, 131], [15, 132]]);
  const only = ["jumped", "snapped", "startOff", "offPath", "pastEnd", "vanished"];
  let got = "no judge exported by tests/motion.js";
  if (typeof M.judge === "function") {
    const a = M.judge(leap, { only }), b = M.judge(clean, { only });
    got = [a.ok, /pastEnd 1/.test(a.text), /offPath/.test(a.text), b.ok];
  }
  eq("the motion judge fails a pill painted past either end of its glide, and passes a clean glide",
    got, [false, true, false, true]);
  eq("the motion legs run at 125 and 150 per cent as well as 100",
    (M.SCALES || []).map(s => s.deviceScaleFactor), [1, 1.25, 1.5]);
  /* THE CARD A LEG ACTS ON IS FOUND AT EVERY SCALE: at 1536x816 the first row's tops sit above the
     middle band and the second row's below it, so the band alone found nothing and m7 and m12 were
     never driven at 125. The band still decides where it has a card; the head of the list is never
     the pick, nor a card under the header, and nothing is picked from an empty screen. */
  const card = (id, top, left) => ({ id, top, left });
  const row125 = [card("h", 240, 300), card("p", 240, 700), card("q", 240, 1100), card("s", 560, 300), card("t", 600, 700), card("u", 580, 1100)];
  const at100 = [card("h", 220, 300), card("p", 220, 700), card("m", 300, 300), card("n", 520, 700)];
  const under = [card("h", 150, 300), card("p", 160, 700)];
  /* At 1280x680 (150 per cent) the head's top, 218, lies inside the band (204 to 408): measured
     2026-09-27, m7@150 and m12@150 acted on the head. The band's first card that is not the head. */
  const head150 = [card("h", 218, 20), card("p", 218, 430), card("q", 218, 840), card("s", 520, 20)];
  got = typeof M.middleCard === "function"
    ? [M.middleCard(row125, 816, 230), M.middleCard(at100, 900, 200), M.middleCard(under, 680, 230), M.middleCard([], 816, 230),
      M.middleCard([card("h", 240, 300)], 816, 230), M.middleCard(head150, 680, 150)]
    : "no middleCard exported by tests/motion.js";
  eq("the card a leg acts on is the band's first where the band has one, else the nearest to the screen's middle, never the head",
    got, ["s", "m", null, null, null, "p"]);
}
function requestFns() {
  const src = shellText(E.ROOT);
  const decls = ["const SPAN_DAYS_KEPT =", "function ymdReal(", "function spanShape(", "function spanDocument("]
    .map(m => extractDecl(src, m)).join("\n");
  const said = [];
  const quiet = { log: (s) => said.push(String(s)), error: (s) => said.push(String(s)) };
  return Object.assign(new Function("console", decls
    + "\nreturn {spanDocument};")(quiet), { said });
}

/* The shell's content security policy, in node. tests/csp.js drives the real thing in Electron
   and takes four seconds and a browser to do it; this is the half that can run in every suite:
   that the pin the build wrote is the artefact's own scripts, hashed here a second time by a
   different implementation, and that the policy the shell assembles from it still refuses what
   it is there to refuse. A pin that has drifted from the artefact is a window that will not
   start, and nothing but this says so before Electron is launched. */
function policyFns() {
  const src = shellText(E.ROOT);
  return new Function(extractDecl(src, "function policyFor(") + "\nreturn {policyFor};")();
}
function policyTests() {
  const S = policyFns();
  const html = E.engineSource();
  /* A second implementation of the build's sum: its own regex over the artefact, its own
     hashing, and no import of tools/build.mjs, or the two would agree by construction. */
  const mine = [];
  const re = /<script(?![^>]*\ssrc=)([^>]*)>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    if (/type\s*=\s*["']?application\/json/i.test(m[1])) continue;
    mine.push("'sha256-" + crypto.createHash("sha256").update(m[2], "utf8").digest("base64") + "'");
  }
  const pin = JSON.parse(fs.readFileSync(path.join(E.ROOT, "engine", "etiuda.csp.json"), "utf8"));
  eq("the pin says what it is", pin.kind + "/" + pin.schema, "etiuda-script-hashes/1");
  eq("the artefact holds two inline scripts, hashed here independently of the build", mine.length, 2);
  eq("the pin is those two hashes, in that order", pin.hashes.join(" "), mine.join(" "));

  const policy = S.policyFor(pin.hashes);
  const has = d => policy.split("; ").some(p => p === d || p.indexOf(d + " ") === 0);
  eq("default-src is none", has("default-src 'none'"), true);
  eq("script-src names the pinned hashes and nothing else",
    policy.split("; ").filter(p => p.indexOf("script-src") === 0).join(""), "script-src " + mine.join(" "));
  eq("no 'self' in the policy, so no script beside the page can run", /'self'/.test(policy), false);
  eq("no 'unsafe-eval' and no 'unsafe-inline' outside style-src",
    policy.replace(/style-src [^;]*/, "").indexOf("unsafe-"), -1);
  eq("the six directives are all there",
    ["default-src", "script-src", "style-src", "img-src", "base-uri", "form-action"].filter(has).length, 6);
  /* An unreadable pin must close the door rather than open it, and the refusal to name a
     permissive fallback is the whole of that promise. */
  eq("a policy built from the shell's own fallback runs no script at all",
    /script-src 'none'/.test(S.policyFor(["'none'"])), true);
}

/* ---- engine syntax check ------------------------------------------------------------------ */
/* Compile (never run) every inline script in the file. For a no-build project this is the
   whole "does it even parse" gate - a stray brace or an unterminated comment in an 8000-line
   inline script otherwise only surfaces when somebody opens the page. */
function checkEngineSyntax() {
  const src = engineSource();
  const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let m, n = 0;
  while ((m = re.exec(src))) {
    if (/\bsrc\s*=/.test(m[1])) continue;                 // external - nothing inline to parse
    if (/application\/json/.test(m[1])) continue;         // a JSON block is data, not script
    new Function(m[2]);                                   // throws on a syntax error
    n++;
  }
  if (n < 2) throw new Error("expected at least 2 inline scripts (boot guard + app), found " + n);
  return n;
}

/* ---- stacking invariants -------------------------------------------------------------------
   One CSS relationship, checked here because breaking it is INVISIBLE and it has broken twice.
   #railHit is the transparent strip that summons the scenario panel, and it widens to 300px the
   moment the panel peeks open. While it carried a z-index above the panel's, it covered the
   panel end to end: the panel rendered perfectly and could not be clicked, hovered or touched,
   because every pointer event landed on the strip. It was reported first as an iOS problem and
   then, months later, on a narrow desktop window - the same defect both times.
   Nothing else in the harness can see this. The syntax check parses the scripts and the unit
   tests call pure functions; this is a relationship between two numbers in two CSS rules, and
   it only shows up as behaviour in a browser at a window narrow enough to auto-hide. */
/* THE t-SHADOW GUARD (2026-08-20). `t()` is the translation function and is called from about
   four hundred places, so a local named `t` is not a style question: it breaks every translated
   string in its scope, and a `const t` breaks the ones ABOVE it too, through the temporal dead
   zone. Both shapes shipped once - a tab-strip tooltip that ran at boot, and an intent-chip
   toast - and neither could be caught by syntax checking or by the i18n scanner.
   Heuristic by necessity: strings and comments are masked, then each binding of `t` is matched
   to its innermost enclosing block. False positives are possible and cheap - rename the local. */
function checkTShadow() {
  const src = sourceText();
  const masked = maskLiterals(src);
  const BIND = /(?:^|[^\w.$])(?:const|let|var)\s+t\s*=|\(\s*t\s*(?:,|\)\s*=>)|(?:^|[^\w.$])t\s*=>/g;
  const CALL = /(?:^|[^\w.$])t\(/;
  const problems = [];
  let m;
  while ((m = BIND.exec(masked))) {
    const span = enclosingBlock(masked, m.index);
    if (!span) continue;
    const body = masked.slice(span[0], span[1]);
    if (!CALL.test(body)) continue;
    problems.push(sourceAt(m.index) + ": a local `t` shares the scope of a t() call - rename it");
  }
  return problems;
}
/* Blanks out comments and string literals, keeping newlines, so brace counting is not thrown
   by a { inside a tooltip or a regex-looking comment. */
/* Blank everything that is not executable script code: HTML outside <script>, and inside
   scripts every comment, string/template literal and regex literal. A real lexer rather than
   a character scan - an apostrophe in prose or a slash in a regex must not desync it (the old
   scan lexed the whole HTML as JS and drifted in and out of phantom strings, hiding whole
   stretches of code from the guards that read the mask). */
/* keepStrings leaves string literals in place and blanks only comments, which is what a
   check ABOUT a string literal needs. Everything else here is unchanged, so the regex and
   division heuristic below is one implementation serving both readings. */
function maskLiterals(src, keepStrings) {
  const out = src.split("").map(c => (c === "\n" ? "\n" : " "));
  const tag = /<script\b[^>]*>/gi;
  let m;
  while ((m = tag.exec(src))) {
    if (/type\s*=\s*"application\/json"/i.test(m[0])) continue;
    const start = m.index + m[0].length;
    const close = src.indexOf("</script>", start);
    maskJsInto(src, start, close < 0 ? src.length : close, out, keepStrings);
  }
  return out.join("");
}
function maskJsInto(src, start, end, out, keepStrings) {
  const keep = (a, b) => { if (keepStrings) for (let k = a; k < b && k < end; k++) out[k] = src[k]; };
  let i = start, prev = "";
  const word = /[A-Za-z0-9_$]/;
  const KW = new Set(["return","typeof","case","instanceof","in","of","new","delete","void","do","else"]);
  while (i < end) {
    const c = src[i], d = src[i + 1];
    if (c === "/" && d === "/") { let j = src.indexOf("\n", i); if (j < 0 || j > end) j = end; i = j; continue; }
    if (c === "/" && d === "*") { let j = src.indexOf("*/", i + 2); i = (j < 0 || j + 2 > end) ? end : j + 2; continue; }
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < end && src[j] !== c) { if (src[j] === "\\") j++; j++; }
      keep(i, j + 1);
      i = j + 1; prev = "str"; continue;
    }
    if (c === "`") {
      let j = i + 1, depth = 0;
      while (j < end) {
        if (src[j] === "\\") { j += 2; continue; }
        if (depth === 0 && src[j] === "`") break;
        if (src[j] === "$" && src[j + 1] === "{") { depth++; j += 2; continue; }
        if (depth > 0 && src[j] === "{") depth++;
        else if (depth > 0 && src[j] === "}") depth--;
        j++;
      }
      keep(i, j + 1);
      i = j + 1; prev = "str"; continue;
    }
    if (c === "/") {
      // regex or division - decided by the last significant token, as a parser would
      let ok = !(prev === "str" || prev === "re" || prev === ")" || prev === "]" ||
                 (word.test(prev[0] || " ") && !KW.has(prev)));
      if (ok) {
        let j = i + 1, cls = false, valid = j < end && src[j] !== "*" && src[j] !== "/";
        while (valid && j < end) {
          const ch = src[j];
          if (ch === "\\") { j += 2; continue; }
          if (ch === "[") cls = true;
          else if (ch === "]") cls = false;
          else if (ch === "/" && !cls) break;
          else if (ch === "\n") { valid = false; break; }
          j++;
        }
        if (valid && j < end) {
          i = j + 1;
          while (i < end && /[gimsuyd]/.test(src[i])) i++;
          prev = "re"; continue;
        }
      }
      out[i] = "/"; prev = "/"; i++; continue;
    }
    if (/\s/.test(c)) { i++; continue; }
    if (word.test(c)) {
      let j = i;
      while (j < end && word.test(src[j])) j++;
      for (let k = i; k < j; k++) out[k] = src[k];
      prev = src.slice(i, j); i = j; continue;
    }
    out[i] = c; prev = c; i++;
  }
}
function enclosingBlock(masked, pos) {
  let depth = 0, i = pos;
  while (i > 0) {
    i--;
    if (masked[i] === "}") depth++;
    else if (masked[i] === "{") { if (!depth) break; depth--; }
  }
  if (masked[i] !== "{") return null;
  const start = i;
  depth = 0;
  for (let j = start; j < masked.length; j++) {
    if (masked[j] === "{") depth++;
    else if (masked[j] === "}") { depth--; if (!depth) return [start, j]; }
  }
  return null;
}
/* THE RAW-ATTRIBUTE GUARD (2026-08-20). A tooltip or placeholder ASSIGNED at runtime beats the
   translation sweep: the sweep translates what is in the document, and the next assignment puts
   English back. It cost the AGENT and PAX placeholders, and five tooltips that only appear in a
   state - locked panel, hidden categories - where a ternary had one translated arm and two
   without. Both are invisible to the i18n scanner, which reads keys rather than assignments.
   Heuristic: string literals inside t(...) or tc(...) are fine; a bare literal of two or more
   words is not. Single words (a chord, a class name, "px") are ignored - too many false hits. */
function checkRawAttrs() {
  const src = sourceText();
  const masked = maskLiterals(src);          // paren matching must ignore parens inside strings
  const problems = [];
  const ASSIGN = /\.(title|placeholder)\s*=/g;
  let m;
  while ((m = ASSIGN.exec(masked))) {
    const start = m.index + m[0].length;
    let end = masked.indexOf(";", start);
    if (end < 0) end = Math.min(start + 500, src.length);
    // Blank out every t(...) / tc(...) call in the statement, parens matched exactly. What is
    // left is the part of the expression that never went through the table.
    const chars = src.slice(start, end).split("");
    const CALL = /(?:^|[^\w.$])(t|tc)\(/g;
    const window_ = masked.slice(start, end);
    let c;
    while ((c = CALL.exec(window_))) {
      let i = c.index + c[0].length, depth = 1;
      while (i < window_.length && depth > 0) {
        if (window_[i] === "(") depth++;
        else if (window_[i] === ")") depth--;
        i++;
      }
      for (let k = c.index; k < i && k < chars.length; k++) chars[k] = " ";
    }
    const bare = chars.join("");
    /* A PLACEHOLDER is always words a user reads, so any literal counts - "name" and
       "class" are exactly the cases, and they are why this guard exists. A TITLE is often
       assembled from chords and class names, so there it takes two words to be worth it. */
    const isPh = m[1] === "placeholder";
    const lit = isPh
      ? bare.match(/"([^"\\]{2,}?)"|'([^'\\]{2,}?)'/)
      : bare.match(/"([^"\\]{8,}?\s[^"\\]*?)"|'([^'\\]{8,}?\s[^'\\]*?)'/);
    if (!lit) continue;
    const text = (lit[1] || lit[2]).trim();
    if (!isPh && !/[a-z]{2}\s+[a-z]/i.test(text)) continue;   // a title needs prose
    if (isPh && !/[a-z]{2}/i.test(text)) continue;             // a placeholder needs letters
    problems.push(sourceAt(m.index) + ": ." + m[1] + " assigned untranslated text - "
      + JSON.stringify(text.slice(0, 46)));
  }
  return problems;
}
/* WHAT A KEYBOARD CANNOT TYPE. The em-dash ban is not a style
   preference: macro text is pasted into a live chat and has to read as though the agent typed it
   on the spot. There is no key for an em dash, so a passenger who sees one reads "this came out
   of a machine" - it is a well-known tell by now. The same argument covers every character you
   cannot reach from a keyboard: the ellipsis glyph, curly quotes, a no-break space.
   Scope is deliberately the text a PASSENGER receives - card bodies, the intent clauses that
   fill {SCENARIO_INSTRUMENTAL}, the comment tokens, the ROLE list, quick facts. Engine comments are exempt:
   nobody outside this repository ever reads one. */
/* TWO HALVES, AND THE SECOND USED TO DEPEND ON THE FIRST. The catalog half needs content this
   repository does not hold; the engine half never did. A single early return above meant that
   with no catalog on disk the interface's own dash guard did not run either, and 3d reported
   clean. The caller is told which halves ran. */
function checkTypeableChars() {
  const NL = String.fromCharCode(10);
  const out = [];
  const ran = { catalog: false, engine: true };
  if (HAVE_FIXTURES) catalogHalf();
  function catalogHalf() {
  // The same reader section 4 uses, so this half cannot be looking at a file that one refused.
  const c = loadCatalog(CATALOG_PATH());
  if (!c) return;
  ran.catalog = true;
  const SUS = {};
  SUS[String.fromCharCode(0x2014)] = "em dash";
  SUS[String.fromCharCode(0x2013)] = "en dash";
  SUS[String.fromCharCode(0x2026)] = "ellipsis glyph";
  SUS[String.fromCharCode(0x00a0)] = "no-break space";
  SUS[String.fromCharCode(0x201c)] = "curly quote";
  SUS[String.fromCharCode(0x201d)] = "curly quote";
  SUS[String.fromCharCode(0x2018)] = "curly quote";
  SUS[String.fromCharCode(0x2019)] = "curly apostrophe";
  const look = (label, s) => {
    for (const ch of String(s || "")) {
      if (SUS[ch]) { out.push(label + " contains a " + SUS[ch]); return; }
    }
  };
  (c.cards || []).forEach(m => {
    look('card "' + m.t + '" (EN)', m.en);
    look('card "' + m.t + '" (PL)', m.pl);
  });
  const it = c.intents || {};
  ["en", "pl", "cmt", "topic"].forEach(k =>
    (it[k] || []).forEach((s, i) => look("intent[" + i + "]." + k, s)));
  (c.who || []).forEach((s, i) => look("ROLE option " + i, s));
  look("quick facts", c.facts);
  }

  /* THE INTERFACE TOO, for the same reason one step removed: an agent who sees an em dash in
     their own tool reads the tool as machine-written, and the joke about which machine writes
     them is current. Narrower set than above - only the two dashes - because Polish UI copy
     legitimately uses typographic quotation marks that a passenger never receives.
     Comments are exempt: nobody outside this repository reads one. */
  const engine = sourceText();
  let code = "", i = 0;
  while (i < engine.length) {          // strip comments AND regex literals, keep the rest
    const a = engine[i], b = engine[i + 1];
    if (a === "/" && b === "/") { const j = engine.indexOf(NL, i); i = j < 0 ? engine.length : j; continue; }
    if (a === "/" && b === "*") { const j = engine.indexOf("*/", i + 2); i = j < 0 ? engine.length : j + 2; continue; }
    if (a === "/") {
      let k = code.length - 1;
      while (k >= 0 && /\s/.test(code[k])) k--;
      const prev = k >= 0 ? code[k] : "";
      if (prev === "" || "(,=:[!&|?{};".indexOf(prev) > -1) {
        let j = i + 1, cls = false;
        while (j < engine.length) {
          if (engine[j] === "\\") { j += 2; continue; }
          if (engine[j] === "[") cls = true;
          else if (engine[j] === "]") cls = false;
          else if (engine[j] === "/" && !cls) { j++; break; }
          else if (engine[j] === NL) break;
          j++;
        }
        i = j; continue;
      }
    }
    code += a; i++;
  }
  const UI_BAD = [[0x2014, "em dash"], [0x2013, "en dash"],
                  [0x201e, "curly quote"], [0x201c, "curly quote"], [0x201d, "curly quote"],
                  [0x2018, "curly apostrophe"], [0x2019, "curly apostrophe"]];
  UI_BAD.forEach(pair => {
    const ch = String.fromCharCode(pair[0]);
    let at = code.indexOf(ch), n = 0;
    while (at > -1 && n < 5) {
      out.push("engine UI has a " + pair[1] + ": ..."
        + code.slice(Math.max(0, at - 44), at + 22).replace(/\s+/g, " ") + "...");
      at = code.indexOf(ch, at + 1); n++;
    }
  });
  out.ran = ran;
  return out;
}
/* Export writes an object literal; import copies a WHITELIST. A field added to one and not
   the other is lost in silence, and the file says so in a comment that has now failed twice
   - the Polish intent topics, then the Polish category names. Comparing the two lists beats
   trusting the note that says to. */
const ROUNDTRIP_ALLOW = new Set([
  "exported",     // a stamp of when the file was written - the importer has no use for it
  /* The shelf labels of every language past the primary. The whitelist DOES carry them and this
     check cannot see it: the key is derived from the catalog's own declared set (v2CatKey), so
     no literal `categoriesPl` survives in normaliseCatalog to be grepped for. Carried instead
     by langAgnosticTests, which drives the whitelist and reads the maps back - a stronger check
     than the substring it replaces, because it also covers the derived spelling. */
  "categoriesPl"
]);
function checkCatalogRoundTrip() {
  const src = sourceText();
  const exp = extractDecl(src, "function currentCatalog(");
  /* normaliseCatalog rather than parseCatalogFile since 2026-09-14: the whitelist moved there
     when parseCatalogFile became a format 2 reader, and the whitelist is what drops a field.
     The file boundary is a second pair, checked below. */
  const imp = extractDecl(src, "function normaliseCatalog(");
  const written = new Set();
  // keys of the `out` object literal, which are indented exactly four spaces
  const litAt = exp.indexOf("const out={");
  if (litAt < 0) throw new Error("currentCatalog no longer builds `const out={`");
  let depth = 0, end = litAt;
  for (let i = exp.indexOf("{", litAt); i < exp.length; i++) {
    if (exp[i] === "{") depth++;
    else if (exp[i] === "}") { depth--; if (!depth) { end = i; break; } }
  }
  const lit = exp.slice(litAt, end);
  let m;
  const keyRe = /\n {4}([A-Za-z_][\w]*)\s*:/g;
  while ((m = keyRe.exec(lit))) written.add(m[1]);
  const assignRe = /\bout\.([A-Za-z_][\w]*)\s*=/g;
  while ((m = assignRe.exec(exp))) written.add(m[1]);
  const missing = [];
  written.forEach(f => {
    if (ROUNDTRIP_ALLOW.has(f)) return;
    const carried = imp.indexOf("cat." + f) > -1
      // a key of the `cat` literal can share its line, so allow a brace or comma before it
      || new RegExp("[{,\\n]\\s*" + f + "\\s*:").test(imp);
    if (!carried) missing.push(f);
  });
  // Card fields travel through a SECOND pair of functions, and the top-level check cannot see
  // them: the language pin was exported and dropped on import for exactly that reason.
  const exp2 = extractDecl(src, "function cardToExportPlain(");
  const imp2 = extractDecl(src, "function parseMacrosData(");
  const plainList = (src.match(/const CARD_PLAIN_FIELDS=\[([^\]]*)\]/) || [, ""])[1];
  const plain = (plainList.match(/"([^"]+)"/g) || []).map(x => x.replace(/"/g, ""));
  // it must be ASSIGNED, not merely mentioned: reading rawM.lockLang and discarding it still
  // contains the name, which is exactly how a dropped field hides from a substring check
  const cardMissing = plain.filter(f => imp2.indexOf("entry." + f) < 0);
  // both sides must walk the same translation table, or a language is exported and lost
  const bothLoop = /cardStorageKeys\(/.test(exp2) && /cardStorageKeys\(/.test(imp2);
  /* THE FILE BOUNDARY, the third pair. catalogToV2 writes the envelope a catalog file carries
     and catalogFromV2 reads it; a key written by one and unread by the other is a field that
     leaves in an export and never comes back. isV2 and v2Problems count as readers: format,
     kind and hash are what they are for. `modified` is written and never read back on purpose,
     being a property of the export rather than of the catalog. `flags` is written into a desk's
     own file and not read back onto the catalog: a load does not take another desk's flags, and
     an export does not carry them. */
  const FILE_ALLOW = new Set(["modified", "flags"]);
  const exp3 = extractDecl(src, "function catalogToV2(");
  const imp3 = extractDecl(src, "function catalogFromV2(") + extractDecl(src, "function isV2(")
             + extractDecl(src, "function v2Problems(");
  const at3 = exp3.indexOf("const out={");
  if (at3 < 0) throw new Error("catalogToV2 no longer builds `const out={`");
  let d3 = 0, e3 = at3;
  for (let i = exp3.indexOf("{", at3); i < exp3.length; i++) {
    if (exp3[i] === "{") d3++;
    else if (exp3[i] === "}") { d3--; if (!d3) { e3 = i; break; } }
  }
  const fileKeys = new Set();
  const keyRe3 = /[{,\n]\s*([A-Za-z_]\w*)\s*:/g;
  const lit3 = exp3.slice(at3, e3);
  while ((m = keyRe3.exec(lit3))) fileKeys.add(m[1]);
  const assignRe3 = /\bout\.([A-Za-z_]\w*)\s*=/g;
  while ((m = assignRe3.exec(exp3))) fileKeys.add(m[1]);
  const fileMissing = [...fileKeys].filter(f => !FILE_ALLOW.has(f) && imp3.indexOf("data." + f) < 0).sort();
  return { fields: written.size, missing: missing.sort(),
           cardFields: plain, cardMissing: cardMissing, bothLoop: bothLoop,
           fileFields: fileKeys.size, fileMissing: fileMissing };
}
/* ---- [3g/5] the three things the rename left standing -------------------------------------
   The PB_ to E_ pass of 2026-09-13 moved 158 names and deliberately did not move three, each
   for a different reason and each invisible to every other instrument here:

   THE GLOBAL THAT ARRIVES FROM OUTSIDE. The desk's preload sets window.E_CATALOG before the
   engine's first script, and a file may carry the same JSON behind it, so renaming either end
   silently stops a catalog loading. The importer's search for the wrapper is the same contract
   read the other way. They were PB_ until 2026-09-14; the clean
   break on the format took the old names with it, since nothing here reads format 1 at all.

   THE STORAGE PREFIX. E_NS answers "e" since D4, and the boot script's Reset filter matches
   the SHAPE that prefix makes, "e" plus a capital or "e<hash>~", because a one-letter prefix
   matched plainly would sweep a neighbouring file:// page's keys. Three things must agree: the
   prefix, the copy of the shape in storage.js, and the copy in the boot script, which imports
   nothing and so cannot share one. Disagreement loses either everything already saved or the
   ability to clear it, and neither shows as a failure: the app comes up empty and correct.
   The old keys are not swept, deliberately - a 1.x engine may still open the same origin.

   EVERY USER-VISIBLE STRING. A mechanical pass over identifiers has no business changing a
   sentence, and a whole-file census is the only thing that can say it did not. The digest is a
   RATCHET, like the comment budget above: it is expected to move when the interface's words
   move, and it is expected to move in a commit that says so.

   What this section is not: a claim that "e" is right. It is a claim that every place still
   agrees, so that a later move of the prefix moves them together or fails here. */
/* WORDS OWED, on the Library and Maintenance layout.
   A table read through a variable ({key, icon, name, lede}) never reaches the census above or
   i18n-scan, which read literal t() calls, so these English placeholders show on a Polish desk
   and no count moves. Until the copywriter's words land in both languages, each is listed here,
   checked present, and printed as owed. A word that leaves the source leaves this list in the
   same commit, so the count only falls. */
const OWED_WORDS = [];

let CODE_DOC = null;
function codeDoc() { if (!CODE_DOC) CODE_DOC = maskLiterals(sourceText(), true); return CODE_DOC; }

function checkFrozenContracts() {
  /* Comments blanked, strings kept, offsets preserved. A rename that leaves the old name
     in a comment beside the new one is the shape this exists for, and the first control
     run against this section found it passing on exactly that. */
  const src = codeDoc();
  const problems = [];

  /* Each contract is asserted INSIDE the declaration that carries it, not anywhere in the
     file: a renamed site that left the old name in a comment would satisfy a whole-file
     search and satisfy nothing else. */
  const holds = (marker, needle, why) => {
    let body;
    try { body = extractDecl(src, marker); }
    catch (e) { problems.push(marker + " is gone from the engine, and it carried: " + why); return; }
    if (body.indexOf(needle) < 0)
      problems.push(marker + " no longer holds " + JSON.stringify(needle) + " - " + why);
  };
  holds("function eCatalog(", "window.E_CATALOG",
        "the desk's preload sets window.E_CATALOG and this is where the engine reads it");
  holds("function exportCatalog(", "JSON.stringify(catalogToV2(",
        "an export is the .ec document itself, which every reader of a format 2 catalog parses as it stands");
  holds("function parseCatalogFile(", "JSON.parse(raw)",
        "the importer reads the document as it stands and nothing else (moved from: the importer finds the payload by the window.E_CATALOG wrapper)");

  /* The prefix is evaluated rather than matched, because what must agree is what the two
     sides COMPUTE: nsKey carries an identity ternary that a text search reads straight past. */
  let ns = null;
  try {
    ns = new Function(
      extractDecl(src, "function eNsFor(") + "\n"
      + extractDecl(src, "const E_NS=") + "\n"
      + extractDecl(src, "function nsKey(") + "\n"
      + "return { E_NS: E_NS, nsKey: nsKey };");
  } catch (e) { problems.push("the storage namespace no longer extracts: " + e.message); }
  let bare = null, layer = null;
  if (ns) {
    bare = ns();
    if (bare.E_NS !== "e")
      problems.push("E_NS answers " + JSON.stringify(bare.E_NS) + ", wanted \"e\" - "
        + "D4 moved every stored key to that prefix and the boot migration copies the old ones under it");
    if (bare.nsKey("Cards") !== "e" + "Cards")
      problems.push("nsKey gives " + JSON.stringify(bare.nsKey("Cards")) + ", wanted \"eCards\"");
    /* A catalog's layer is a hash of its id, and a sweep built on the key shape must find its keys. */
    layer = new Function(extractDecl(src, "function eNsFor(") + "\nreturn eNsFor;")()("lamp-shop");
    if (!/^e[0-9a-z]+~$/.test(layer))
      problems.push("a catalog layer's prefix is " + JSON.stringify(layer) + ", which is not "
        + "\"e\" plus a base36 hash and a tilde, so no sweep built on the key shape would find its keys");
  }
  /* The shape, in the two copies that cannot be one: the app's, and the boot script's, which is
     a separate <script> in the template and shares nothing with the app at all. Compared as
     text so a divergence is named, then RUN, so that agreeing on a wrong shape is still a
     failure. The foreign keys are the point of the exercise: on file:// they belong to
     somebody else's page, and a Reset that took them would be silent about it. */
  /* Read from the RAW source, because maskLiterals blanks a regex literal along with the
     comments: what is wanted here is the pattern itself. Each is anchored at its own site,
     so a shape written about somewhere cannot stand in for the shape being used. */
  const shapeOf = (re, text, why) => {
    const m = re.exec(text);
    if (!m) { problems.push(why); return null; }
    return m[1];
  };
  const raw = sourceText();
  const appShape = shapeOf(/const E_KEY_RE\s*=\s*(\/\^e(?:[^\/\n\\]|\\.)*\/)/, raw,
    "storage.js no longer declares E_KEY_RE as a key shape");
  const bootShape = shapeOf(/localStorage\.key\(i\)[\s\S]{0,120}?(\/\^e(?:[^\/\n\\]|\\.)*\/)\s*\.test\(k\)/,
    raw.slice(0, E.templateParts().head.length),
    "the boot script's Reset no longer filters localStorage by a key shape");
  if (appShape && bootShape && appShape !== bootShape)
    problems.push("Reset in the boot script matches " + bootShape + " and storage.js writes keys of shape "
      + appShape + " - one of the two has moved without the other");
  if (appShape && bootShape && bare) {
    const re = new RegExp(appShape.slice(1, -1));
    const mine = [bare.nsKey("Cards"), "eTheme", "eTourDone_v1", bare.nsKey("Pack")]
      .concat(layer ? [layer + "Pack"] : []);
    const theirs = ["e", "etc", "editorDraft", "pbTheme", bare.nsKey("Cards").toLowerCase()];
    mine.filter(k => !re.test(k)).forEach(k => problems.push("the key shape " + appShape
      + " does not match " + JSON.stringify(k) + ", which this engine writes, so Reset would leave it behind"));
    theirs.filter(k => re.test(k)).forEach(k => problems.push("the key shape " + appShape + " matches "
      + JSON.stringify(k) + ", which is not this engine's - file:// pages share one storage area"));
  }
  const owedGone = OWED_WORDS.filter(w => src.indexOf(JSON.stringify(w).slice(1, -1)) < 0 && src.indexOf(w) < 0);
  if (owedGone.length)
    problems.push("owed words no longer in the source, so their list in OWED_WORDS is stale: " + owedGone.join(" | "));
  console.log("#owed words=" + OWED_WORDS.length + " (English placeholders awaiting both languages; OWED_WORDS in tests/test.js)");
  return { problems: problems, prefix: bare ? bare.E_NS : "?", shape: appShape || "?" };
}
function checkStacking() {
  const src = engineSource();
  const zOf = sel => {
    const esc = sel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    // ^ anchored: `body.rail-peek…` must not match inside `body.rail-over-pills.rail-peek…`
    const m = src.match(new RegExp("^" + esc + "\\s*\\{([^}]*)\\}", "m"));
    if (!m) throw new Error("rule not found: " + sel);
    const z = m[1].match(/z-index\s*:\s*(-?\d+)/);
    if (!z) throw new Error("no z-index in rule: " + sel);
    return +z[1];
  };
  const strip  = zOf("#railHit");
  const peek   = zOf("body.rail-peek:not(.rail-on) #intentRail");
  const docked = zOf("body.rail-on #intentRail");
  const problems = [];
  if (!(strip < peek))
    problems.push("#railHit (z " + strip + ") must sit BELOW the peeked panel (z " + peek
      + ") - a hit strip above the panel swallows every click on it");
  if (!(strip < docked))
    problems.push("#railHit (z " + strip + ") must sit BELOW the docked panel (z " + docked + ")");
  return { strip, peek, docked, problems };
}

/* ---- search evaluation ---------------------------------------------------------------------
   Measures whether macro search puts the RIGHT card first, against queries written from real
   shifts. Without this, every change to a field weight or a bonus is unfalsifiable: it is easy
   to fix the query in front of you and quietly break four others, and nobody would know.

   It runs the ENGINE'S OWN scoring, sliced out of Etiuda.html exactly as the unit tests do -
   not a reimplementation, which would drift and start passing while the app failed.

   Cases live in `search-eval.js` beside this file (gitignored, like the catalog it names). It
   is measurement, not a gate: a fresh case set is expected to fail, and that failure is the
   data. Mark a case `guard:true` once it passes and should never regress, and only those fail
   the run. */
function searchFns() {
  const src = sourceText();
  const decls = [
    "const FOLD=",
    "function foldDiacritics(",
    "const WORD_PREFIX_MIN=",
    "const WORD_STEM_MIN=",
    "function sharedPrefixLen(",
    "function wordMatchesTerm(",
    "function splitWords(",
    "const SEARCH_FIELDS=",
    "function normHay(",
    /* The expander flattens the greeting table rather than repeating it, so the sandbox needs
       the table, its flattening and the list itself - in that order, since each reads the one
       above it. The list is a `let` now: a catalog may bring its own phrases, and both readers
       have to move together when it does. */
    "const VAR_GREETINGS=",
    "const GREETINGS=",
    "function greetWordList(",
    "let GREET_WORDS=",
    "function expandSearchPlaceholders(",
    /* The static-haystack cache must come with cardSearchFields, which now assembles its body
       from it. Keyed on card identity, so the harness gets the caching for free and correctly:
       it hands out the same card objects for the whole run. */
    /* The haystack indexes every language, so the sandbox needs the table that says where
       each one is stored. */
    "const CONTENT_LANGS=",
    /* The affinity weights read the intent labels through the field table now, so the sandbox
       needs the table and the store it addresses. */
    "const INTENT_TEXT_FIELDS=",
    "const INTENT_FIELD_KEY=",
    "const SW_STORE=",
    "function langColumn(",
    "function intentFieldKey(",
    "function intentArr(",
    "const CARD_FIELD_KEY=",
    "const CARD_TEXT_FIELDS=",
    "const CARD_SHARED_FIELDS=",
    "function langColumn(",
    "function cardFieldKey(",
    "function cardFieldKeys(",
    "function searchLangs(",
    "const cardStaticHayCache=",
    "function cardBodies(",
    "function cardStaticHay(",
    "function cardLiveHay(",
    "function cardSearchFields(",
    "function cardSearchIndex(",
    "function sameTerms(",
    "function cardMatchesSearch(",
    "const FIELD_WEIGHT=",
    "const Q_EXACT=",
    "const SAME_FIELD_BONUS=",
    "const ADJACENT_BONUS=",
    "const TITLE_START_BONUS=",
    "function termWordQuality(",
    "function termFieldQuality(",
    "const AFFINITY_W=",
    "const AFFINITY_MIN_LEN=",
    /* The affinity groups ask for one stop list per language now, because a catalog may
       bring its own for the languages it speaks. */
    "const AFFINITY_STOP=",
    "let CATALOG_STOP=",
    "function affinityStop(",
    "const AFFINITY_FIELDS=",
    "const AFFINITY_FULL_SHARE=",
    "const AFFINITY_MAX_SHARE=",
    "let eLabelStats=",
    "function affinityLabelStats(",
    "function affinityWordWeight(",
    "function intentAffinityGroups(",
    "function cardIntentAffinity(",
    "const PROX_BONUS=",
    "const PROX_FIELD=",
    "function termPositions(",
    "function minWindowSpan(",
    "function proximityBonus(",
    "const FAV_BONUS=",
    "const TYPO_MIN_LEN=",
    "let eVocab=",
    "let eTypoFix=",
    "let eVocabPart=",
    "function vocabAdd(",
    "function catalogVocab(",
    "function editDistance1(",
    "function termReachesSomething(",
    "function correctTerm(",
    "function cardSearchScore(",
    "function queryScore(",
  ].map(m => extractDecl(src, m)).join("\n");
  /* CATS first: cardSearchFields reads it for the meta field (the category NAME is searchable,
     which is deliberate - it is what makes a query naming a category surface that category).
     `fill` is intentionally left undefined: the engine guards it with typeof, so headless scoring
     sees the card as AUTHORED rather than as filled with a live PAX/AGENT. {GREET} is unaffected -
     expandSearchPlaceholders injects every greeting variant itself. */
  /* isFavourite is the app's, reading personal state this harness has none of - so it supplies
     its own, and a case can declare which cards are starred. Without this the FAV_BONUS would
     be unmeasurable here, which would leave its value a matter of taste again. */
  /* `cards` is the engine's live catalog array - catalogVocab() walks it to build the spelling
     vocabulary, so the harness owns one and hands it the same list it ranks. */
  /* SW_EN / SW_PL / intentIdxs are the app's intent state, which the affinity functions read
     directly. The harness owns its own so a case can select an intent - until now every case ran
     intent-free, which left the whole affinity path untested. */
  /* The six label arrays are CONST in the engine and mutated in place - SW_STORE holds
     references to them, so a harness that REPLACED one would leave the store pointing at
     the array it replaced. setIntents empties and refills, as the engine does. */
  const head = "let CATS={}, FAVS=new Set(), cards=[], intentIdxs=[];\n"
             + "const SW_EN=[], SW_PL=[], SW_CMT=[], SW_CMT_PL=[], SW_TOPIC=[], SW_TOPIC_PL=[];\n"
             + "function isFavourite(id){ return FAVS.has(id); }\n";
  const glue = `
    const FOLD_RE=new RegExp("["+Object.keys(FOLD).join("")+"]","g");
    return { setCats(c){ CATS=c||{}; }, setFavs(ids){ FAVS=new Set(ids||[]); },
             setCards(list){ cards=list||[]; eVocab=null; eTypoFix.clear(); },
             setIntents(en,pl){
               SW_EN.length=0; (en||[]).forEach(v=>SW_EN.push(v));
               SW_PL.length=0; (pl||[]).forEach(v=>SW_PL.push(v));
               eLabelStats=null; },
             setPicked(idxs){ intentIdxs=idxs||[]; },
             cardMatchesSearch, cardSearchScore, foldDiacritics, FAV_BONUS,
             cardSearchIndex, termFieldQuality, correctTerm, editDistance1, proximityBonus,
             intentAffinityGroups, cardIntentAffinity, affinityWordWeight };
  `;
  return new Function(head + decls + "\n" + glue)();
}

/** The card list's own order for a query, with no intent selected: tier, then score, then the
 *  catalog's order standing in for the user's drag order (which is personal state, not content). */
/* The engine derives a built-in card's id from category + title (snapshotStockBaseMacros), so
   the same derivation here lets isFavourite() and the case files speak about catalog cards. */
/* A CARD'S OWN ID WHERE IT HAS ONE. The derivation below is the format 1 scheme, and it is
   what a catalog with no ids gets; a format 2 file carries its own, and deriving over the top of
   it made the favourite cases in search-eval name cards the scorer could not recognise - one
   guard case regressed on a catalog whose text had not changed by a byte. */
function cardEvalId(m) { return (m && m.id) ? m.id : "b:" + (m && m.c) + ":" + (m && m.t); }

/** `intentIdx` selects an intent, exactly as clicking one in the panel does. The band that puts
 *  intent-LINKED cards first is reproduced from the catalog's own positional links, which is what
 *  cardHitsSelectedIntent resolves to at runtime; it is an approximation only for custom intents,
 *  which a case cannot select anyway. */
function rankForQuery(F, cards, query, intentIdx) {
  cards.forEach(m => { if (m && !m.id) m.id = cardEvalId(m); });
  F.setCards(cards);
  F.setPicked(intentIdx == null ? [] : [intentIdx]);
  const aterms = F.intentAffinityGroups();
  const linked = m => intentIdx == null ? false
    : !!(m && Array.isArray(m.intents) && m.intents.indexOf(intentIdx) > -1);
  /* Spell correction happens in cardSearchTerms() in the app, which needs the DOM. Applying the
     same per-term correction here keeps the eval ranking the query the app would actually run. */
  const terms = F.foldDiacritics(String(query || "").trim().toLowerCase()).split(/\s+/).filter(Boolean)
                 .map(t => F.correctTerm(t) || t);
  if (!terms.length) return [];
  const hits = [];
  cards.forEach((m, i) => { if (m && F.cardMatchesSearch(m, terms)) hits.push({ m, i }); });
  const sc = new Map();
  hits.forEach(h => sc.set(h.m, F.cardSearchScore(h.m, terms, aterms)));
  /* render()'s own key order: the intent band outranks everything, then tier, then score. */
  hits.sort((a, b) => {
    const ba = linked(a.m) ? 0 : 1, bb = linked(b.m) ? 0 : 1;
    if (ba !== bb) return ba - bb;
    const A = sc.get(a.m), B = sc.get(b.m);
    if (A.tier !== B.tier) return A.tier - B.tier;
    if (A.score !== B.score) return B.score - A.score;
    return a.i - b.i;
  });
  return hits.map(h => ({ t: h.m.t, c: h.m.c, tier: sc.get(h.m).tier, score: sc.get(h.m).score,
                          linked: linked(h.m) }));
}

/* A case names its expected card by TITLE, because that is what a human writing cases knows.
   "Category/Title" disambiguates when a title repeats across categories. An unknown or
   ambiguous name is an ERROR, never a silent miss - a typo'd expectation that quietly counts
   as a failure would poison the measurement it exists to provide. */
function resolveWant(cards, cats, spec) {
  const raw = String(spec || "").trim();
  const slash = raw.lastIndexOf("/");
  const wantCat = slash > 0 ? raw.slice(0, slash).trim().toLowerCase() : null;
  const wantTitle = (slash > 0 ? raw.slice(slash + 1) : raw).trim().toLowerCase();
  const hits = cards.filter(m => {
    if (String(m.t || "").trim().toLowerCase() !== wantTitle) return false;
    if (!wantCat) return true;
    const name = String(cats[m.c] || m.c || "").trim().toLowerCase();
    return name === wantCat || String(m.c || "").toLowerCase() === wantCat;
  });
  if (!hits.length) throw new Error('no card titled "' + raw + '"');
  if (hits.length > 1)
    throw new Error('"' + raw + '" matches ' + hits.length + ' cards - qualify it as "Category/Title"');
  return hits[0];
}

function runSearchEval(cards, cats, cases, intents) {
  intents = intents || { en: [], pl: [] };
  const F = searchFns();
  F.setCats(cats);
  cards.forEach(m => { if (m && !m.id) m.id = cardEvalId(m); });
  F.setCards(cards);
  F.setIntents(intents.en, intents.pl);
  const rows = [];
  let top1 = 0, top3 = 0, scored = 0, guardFails = 0, broken = 0;
  cases.forEach(cs => {
    /* A spelling case asserts the correction itself, not a ranking - it is the sturdier test of
       the feature, and `corrects: null` is how you freeze a word that must NEVER be corrected. */
    if ("corrects" in cs) {
      const term = F.foldDiacritics(String(cs.q).trim().toLowerCase()).split(/\s+/)[0];
      const got = F.correctTerm(term) || null;
      const wantFix = cs.corrects === null ? null : F.foldDiacritics(String(cs.corrects).toLowerCase());
      const ok = got === wantFix;
      if (!ok && cs.guard) guardFails++;
      rows.push({ q: cs.q, want: cs.corrects === null ? "(no correction)" : cs.corrects,
                  at: ok ? 0 : -1, ok: ok, guard: !!cs.guard, note: cs.note,
                  kind: "spelling, got " + (got || "(none)"), got: [], total: 0 });
      return;
    }
    const want = cs.top || cs.top3 || cs.absent || cs.minRank && cs.card;
    let card, favIds = [];
    try {
      card = resolveWant(cards, cats, want);
      favIds = (cs.favs || []).map(t => cardEvalId(resolveWant(cards, cats, t)));
    }
    catch (e) { rows.push({ q: cs.q, bad: e.message }); broken++; return; }
    F.setFavs(favIds);
    /* `intent` names one by its English label, the way the panel shows it. Unknown is an error,
       like an unknown card - a case that silently tested no intent would be worse than useless. */
    let intentIdx=null;
    if(cs.intent!=null){
      const want=String(cs.intent).trim().toLowerCase();
      intentIdx=(intents.en||[]).findIndex(s=>String(s||"").trim().toLowerCase()===want);
      if(intentIdx<0){
        const near=(intents.en||[]).findIndex(s=>String(s||"").toLowerCase().indexOf(want)>-1);
        if(near<0){ rows.push({q:cs.q, bad:'no intent labelled "'+cs.intent+'"'}); broken++; return; }
        intentIdx=near;
      }
    }
    const ranked = rankForQuery(F, cards, cs.q, intentIdx);
    const at = ranked.findIndex(r => r.t === card.t && r.c === card.c);
    let ok;
    if (cs.absent) ok = at < 0;
    /* "must be found, but no HIGHER than #N" - the shape a ceiling needs. A bonus that lifts
       near-ties is only correct if it also fails to lift a genuine mismatch, and that second
       half cannot be stated as a rank target. */
    else if (cs.minRank) ok = at >= (cs.minRank - 1);
    else if (cs.top3) ok = at >= 0 && at < 3;
    else ok = at === 0;
    /* An optional tier expectation. Rank alone cannot express "findable, but NOT claimed to be
       about my query" - the distinction the note demotion turns on - and that is exactly the
       kind of decision worth freezing in a guard. */
    const gotTier = at >= 0 ? ranked[at].tier : null;
    if (ok && cs.tier != null && gotTier !== cs.tier) ok = false;
    if (!cs.absent) { scored++; if (at === 0) top1++; if (at >= 0 && at < 3) top3++; }
    if (!ok && cs.guard) guardFails++;
    rows.push({ q: cs.q, want: want, at: at, ok: ok, guard: !!cs.guard, note: cs.note,
                kind: (cs.absent ? "absent" : (cs.top3 ? "top3" : "top1"))
                      + (cs.tier != null ? " tier" + cs.tier + (gotTier !== cs.tier ? " (got tier" + gotTier + ")" : "") : ""),
                got: ranked.slice(0, 3), total: ranked.length });
  });
  return { rows, top1, top3, scored, guardFails, broken };
}

/* Spec 2.7 through lintCatalog: primary title and body stay errors; a declared non-primary
   language any card lacks is one awaiting finding, not one error per card. */
function lintCatalogTests() {
  const toy = () => ({
    format: 2, kind: "etiuda-catalog", id: "toy-shop", name: "Toy shop", rev: 1,
    langs: [{ code: "en", label: "EN" }, { code: "pl", label: "PL" }],
    tags: [{ id: "t-open", kind: "shelf", label: { en: "Open" } }],
    cards: [{ id: "c-hello", shelf: "t-open", bodyShape: "plain",
              title: { en: "Hello" }, body: { en: "Hello there." } }]
  });
  const enOnly = lintCatalog(toy());
  eq("lint a declared pl with no pl text is not an error", enOnly.errors, []);
  eq("and is one awaiting finding for pl, counting the cards that lack it",
     enOnly.awaiting, ["pl: 1 card(s) lacking text"]);
  /* BOARD 646, AND THIS IS THE LINT STUDIO CALLS. A catalog declaring neither founding code
     was refused by the engine's reader before it reached a rule here, so every rule below was
     written against a pair without anyone noticing. */
  const other = () => {
    const c = toy();
    c.langs = [{ code: "de", label: "DE" }, { code: "uk", label: "UK" }];
    c.tags[0].label = { de: "Offen" };
    c.cards[0].title = { de: "Hallo" };
    c.cards[0].body = { de: "Hallo da." };
    return c;
  };
  const off = lintCatalog(other());
  eq("646j lint a catalog declaring neither English nor Polish: no error, and the awaiting"
     + " finding names the language by its own code",
     [off.errors, off.awaiting], [[], ["uk: 1 card(s) lacking text"]]);
  const noPrimary = other();
  delete noPrimary.cards[0].body.de;
  eq("646k and a card with no body in ITS primary is still an error, named in that language"
     + " rather than in English - a format 2 file is refused by the reader first",
     [lintCatalog(noPrimary).errors,
      lintCatalog({ langs: [{ code: "de" }], cards: [{ "t:de": "Hallo" }] }).errors],
     [["card c-hello: no body in de, the primary language"],
      ['card 1 ("Hallo"): DE (body:de) is required']]);
  const filledUk = other();
  filledUk.cards[0].body.uk = "Pryvit.";
  eq("646l and filling it leaves nothing waiting",
     [lintCatalog(filledUk).errors.length, lintCatalog(filledUk).awaiting.length], [0, 0]);

  const noTitle = toy();
  delete noTitle.cards[0].title.en;
  eq("lint a card missing its primary title is still an error",
     lintCatalog(noTitle).errors.length, 1);
  const both = toy();
  both.cards[0].title.pl = "Witaj";
  both.cards[0].body.pl = "Dzien dobry.";
  const filled = lintCatalog(both);
  eq("lint both languages filled: no error and no awaiting",
     [filled.errors.length, filled.awaiting.length], [0, 0]);

  /* THE CASE THE WHOLE OF 505 IS FOR, and nothing pinned it, board item 511: a catalog that
     DECLARES one language. The legs above all declare two, so the list of declared codes could
     be hardcoded back to ["en", "pl"] - which is what it was before 505 and what the fallback
     for a missing langs list still is - and every one of them stayed green. This is the leg that
     goes red on that mutation, and it is the reader a person opens a one-language catalog in. */
  const solo = toy();
  solo.langs = [{ code: "en", label: "EN" }];
  const one = lintCatalog(solo);
  eq("lint a catalog declaring ONE language: no error and no awaiting at all",
     [one.errors.length, one.awaiting.length, one.awaiting.join("|")], [0, 0, ""]);

  /* AND THE BLOCK COUNTS, board item 511's other half. The rule compares the copies an alt card
     splits into, and it compared en against pl whatever the card carried, so a one-language card
     warned "1 EN blocks vs 0 PL blocks": the format 1 rule wearing the new format's clothes. A
     card with no text in that language has no second copy to diverge from. The pair below is the
     control: the same card WITH Polish of a different block count still warns, so this is a
     narrowing rather than the rule being switched off. */
  /* IN THE RUNTIME SHAPE, which is the only shape this rule can be reached in and was measured
     rather than assumed: handed the same card as format 2, the v2 validator errs first, "card
     c-hello (pl): 1 block(s) against 2 in en", and the warning below never runs. lintCatalog
     takes either - a format 2 file is mapped, anything else is already runtime - and Studio's
     importer, which classifies this finding by the substring "EN blocks vs", lints that shape.
     Written as a format 2 card at first, both arms answered 0 warnings and the control is what
     said so; a leg whose two arms agree has proved nothing. */
  const NL = String.fromCharCode(10);
  const altCard = pl => ({ langs: [{ code: "en", label: "EN" }, { code: "pl", label: "PL" }],
    cards: [{ t: "Hello", en: "First block." + NL + NL + "Second block.", pl: pl, alt: 1 }] });
  const blocksOf = r => r.warnings.filter(w => /blocks vs/.test(w));
  const altOne = lintCatalog(altCard(""));
  const altBoth = lintCatalog(altCard("Jeden blok."));
  eq("an alt card carrying no Polish is not a block-count warning, and one carrying Polish of"
     + " another length still is",
     [blocksOf(altOne).length, altOne.awaiting.join("|"), blocksOf(altBoth).length, blocksOf(altBoth)[0] || ""],
     [0, "pl: 1 card(s) lacking text", 1,
      'card 1 ("Hello"): 2 EN blocks vs 1 PL blocks - copies at the same index will diverge']);

  /* A marker mistyped is text to the reader, so the lint asks about a line in brackets where markers stand, and in a plain reply about none. */
  const stepsOf = (en, shape) => { const c = toy(); c.langs = [{ code: "en", label: "EN" }]; c.cards[0].bodyShape = shape; c.cards[0].body.en = en; return lintCatalog(c); };
  const mistyped = stepsOf("[step]\nOne.\n\n[stpe]\nTwo.", "steps"), marked = stepsOf("[alt: by post]\nOne.\n\n[alt]\nTwo.", "alts"),
    blank = stepsOf("Hello.\n[Order number]", "plain");
  eq("lint a line in brackets that is no marker warns in a reply of steps, and neither a marker nor such a line in a plain reply does",
     [mistyped.errors, mistyped.warnings, marked.errors.concat(marked.warnings), blank.errors.concat(blank.warnings)],
     [[], ["card c-hello (en): [stpe] is a line in brackets that is not a marker"], [], []]);

  /* A TOKEN NO DESK FILLS IS COPIED AS WRITTEN. The known forms are listed here by hand rather
     than read from TOKEN_CANARY, which is what the rule reads, so a token dropped from the
     canary while fill() still fills it reddens the control instead of passing with the rule. */
  const tokens = (en, pl) => { const c = toy(); c.cards[0].title.pl = "Witaj";
    c.cards[0].body = { en: en, pl: pl }; return c; };
  const TOK_WARN = / is not a token the desk fills/;
  /* A catalog that defines its own WHO fills {WHO} with its rules, as the desk does: no rename error and no unknown-token line. */
  {
    const own = tokens("Hello {WHO}.", "Witaj {WHO}.");
    own.variables = { list: [{ name: "WHO", rules: [{ when: [], write: { en: "X", pl: "X" } }] }] };
    const r = lintCatalog(own), bare = lintCatalog(tokens("Hello {WHO}.", "Witaj."));
    eq("lint a catalog defining its own WHO says nothing of {WHO}, while one that does not keeps the rename error",
       [r.errors.filter(e => /WHO/.test(e)).length, r.warnings.filter(w => /WHO/.test(w)).length, bare.errors.filter(e => /\{WHO\} token in/.test(e)).length],
       [0, 0, 1]);
  }
  eq("lint a body carrying {FOO} warns once, naming the card, the language and the token",
     lintCatalog(tokens("Hello there.", "Dzien dobry {FOO}.")).warnings,
     ["card 1: {FOO} in the PL body is not a token the desk fills, so it is copied as written"]);
  eq("and so do the forms fill() leaves alone: a bare DAYPART, an argument on a bare token,"
     + " another case, while {WHO} is left to its own error",
     lintCatalog(tokens("{DAYPART} {INIT:x} {date} {WHO}.", "Dzien {FOO} {FOO} dobry.")).warnings,
     ["card 1: {DAYPART} in the EN body is not a token the desk fills, so it is copied as written",
      "card 1: {INIT:x} in the EN body is not a token the desk fills, so it is copied as written",
      "card 1: {date} in the EN body is not a token the desk fills, so it is copied as written",
      "card 1: {FOO} in the PL body is not a token the desk fills, so it is copied as written"]);
  const known = "{GREET} {PAX}, {AGENT} {INIT} {ROLE} z {SCENARIO_INSTRUMENTAL} {ACTION} {SCENARIO_NOMINATIVE}"
    + " {DAYPART:a|b} {DAYPART:a|b|c} [date] [order number].";
  const silent = lintCatalog(tokens(known, known));
  eq("CONTROL: every token the desk fills, and the square-bracket blanks, raise no warning",
     [silent.errors, silent.warnings.filter(w => TOK_WARN.test(w))], [[], []]);

  /* THE CATALOG'S VARIABLES. A team's own token is filled, so it is no unknown; an inline form short of
     its variable's rules says so, GENDER's nonbinary in its own words. The control is the same catalog
     without the variables. */
  const withVars = (en, pl, more) => { const c = tokens(en, pl); Object.assign(c.cards[0], more || {});
    c.variables = { list: [{ name: "REPLYBY", rules: [{ when: [{ fact: "gender", op: "is", value: "m" }], write: { en: "a" } },
      { when: [{ fact: "gender", op: "is", value: "f" }], write: { en: "b" } }, { when: [], write: { en: "c" } }] },
      { name: "PAX", rules: [{ when: [], write: { en: "{@first}", pl: "{@first-voc}" } }] }] }; return c; };
  const VW = / gives \{| sets \{PAX\} by hand| is not a token the desk fills/;
  eq("a team's variable is a token the desk fills, bare and inline with a word per rule",
     lintCatalog(withVars("{REPLYBY} {REPLYBY:x|y|z}", "{REPLYBY}")).warnings.filter(w => VW.test(w)), []);
  eq("an inline form short of its variable's rules says so once, and GENDER's nonbinary in its own words",
     lintCatalog(withVars("{REPLYBY:x|y} {REPLYBY:x|y} {GENDER:Mr|Ms}", "{GREET:Dzień dobry} {GENDER:Pan}")).warnings.filter(w => VW.test(w)),
     ["card 1: This card gives {REPLYBY} fewer words than it has rules; the rest write the first.",
      "card 1: This card gives {GENDER} no words for nonbinary, so for a nonbinary customer the desk leaves that place to the agent.",
      "card 1: This card gives {GREET} fewer words than it has rules; the rest write the first.",
      "card 1: This card gives {GENDER} no words for nonbinary, so for a nonbinary customer the desk leaves that place to the agent.",
      "card 1: This card gives {GENDER} fewer words than it has rules; the rest write the first."]);
  eq("a card's own form of the customer's name is no finding, and {NAME_NOMINATIVE} is a token the desk fills, bare and inline",
     [lintCatalog(withVars("Hi {PAX}", "Hej {PAX}", { paxOwn: 1 })).warnings.filter(w => VW.test(w)),
      lintCatalog(withVars("Hi {NAME_NOMINATIVE}", "Hej {NAME_NOMINATIVE:Jan}", { paxOwn: 1, addressPl: "titleFirst" })).warnings.filter(w => VW.test(w))],
     [[], []]);
  const noVars = tokens("{REPLYBY} Hi {PAX}", "Hej {PAX}"); noVars.cards[0].paxOwn = 1;
  eq("CONTROL: without the variables a team's token is unknown, and nothing else is said",
     lintCatalog(noVars).warnings.filter(w => VW.test(w)),
     ["card 1: {REPLYBY} in the EN body is not a token the desk fills, so it is copied as written"]);

  /* ONE CARD THE READER REFUSES HIDES NOTHING ELSE. The refused card comes first so that the
     rest's findings would name the wrong card if its positions were the rest's own. */
  const several = () => {
    const c = toy();
    c.cards = [
      { id: "c-empty", shelf: "t-open", bodyShape: "plain", title: { en: "Empty" }, body: { en: "" } },
      { id: "c-token", shelf: "t-open", bodyShape: "plain", title: { en: "Token" },
        body: { en: "Hello {FOO}." } },
      { id: "c-twin-a", shelf: "t-open", bodyShape: "plain", title: { en: "Twin" }, body: { en: "One." } },
      { id: "c-twin-b", shelf: "t-open", bodyShape: "plain", title: { en: "Twin" }, body: { en: "Two." } }];
    return c;
  };
  const all = lintCatalog(several());
  eq("lint a card the reader refuses is an error, and every other card is still linted, each"
     + " named by its place in the file",
     [all.errors, all.warnings, all.awaiting],
     [["card c-empty: no body in en, the primary language",
       'card 4 ("Twin"): same title as card 3 in this category, so at the desk the two are hard to tell apart; one needs a title of its own, or the two can become one card'],
      ["card 2: {FOO} in the EN body is not a token the desk fills, so it is copied as written"],
      ["pl: 3 card(s) lacking text"]]);
  const badHead = several();
  badHead.id = "X";
  const head = lintCatalog(badHead);
  eq("CONTROL: a file whose own id the reader refuses is reported and nothing more, because no"
     + " card of it can be read",
     [head.errors.length, /^id: malformed/.test(head.errors[0]), head.warnings, head.awaiting],
     [2, true, [], []]);

  /* C1, 2026-09-25: THE COLLISION KEY IS THE PRIMARY'S TITLE. It read `m.t`, which is the English
     title, so on a catalog whose primary is not English every card on a shelf keyed as one empty
     title and each collided with the card before it: Studio's Polish sample sheet linted 11 such
     errors over 15 cards holding 15 distinct ids. The twin is the half that keeps the rule. */
  const plShelf = titles => {
    const c = toy();
    c.langs = [{ code: "pl", label: "PL" }];
    c.tags[0].label = { pl: "Otwarte" };
    c.cards = titles.map((t, i) => ({ id: "c-pl-" + i, shelf: "t-open", bodyShape: "plain",
      title: { pl: t }, body: { pl: "Tekst " + i + "." } }));
    return c;
  };
  eq("C1 lint a shelf in a catalog whose primary is Polish: three titles are three cards, and a"
     + " title given twice is the one same-title error",
     [lintCatalog(plShelf(["Kot", "Pies", "Dom"])).errors,
      lintCatalog(plShelf(["Kot", "Pies", "Kot"])).errors],
     [[], ['card 3 ("Kot"): same title as card 1 in this category, so at the desk the two are hard to tell apart; one needs a title of its own, or the two can become one card']]);

  /* THE SAME-TITLE KEY IS THE TITLE AS rekeyOldCards BUCKETS IT: trimmed, case kept. Surrounding
     space is invisible at the desk and defeats rekeying; a case difference is visible and does not. */
  const enShelf = titles => {
    const c = toy();
    c.cards = titles.map((t, i) => ({ id: "c-en-" + i, shelf: "t-open", bodyShape: "plain",
      title: { en: t }, body: { en: "Text " + i + "." } }));
    return c;
  };
  eq("lint two titles on one shelf that differ only by surrounding space are the same title",
     [lintCatalog(enShelf(["Kot", "Kot "])).errors, lintCatalog(enShelf([" Kot", "Kot"])).errors],
     [['card 2 ("Kot "): same title as card 1 in this category, so at the desk the two are hard to tell apart; one needs a title of its own, or the two can become one card'],
      ['card 2 ("Kot"): same title as card 1 in this category, so at the desk the two are hard to tell apart; one needs a title of its own, or the two can become one card']]);
  eq("CONTROL: two titles that differ only in case are two titles",
     lintCatalog(enShelf(["Refund", "refund"])).errors, []);
}

/* BOARD 646: ANY SET OF DECLARED LANGUAGES, OF ANY SIZE AND ANY CODES.
 *
 * The desk accepts a catalog declaring any set, including one
 * excluding English and Polish entirely, and a language the build has no grammar for is
 * carried rather than refused. The storage is open and the grammar is closed, and these legs
 * are what say the two have not been confused again.
 *
 * THE IDENTITY CONTROL IS THE HALF THAT MATTERS MOST: a catalog declaring the founding pair
 * must come through the derived-column path spelled exactly as it always was, or the change
 * has moved every desk.json on every desk.
 */
function langAgnosticTests() {
  const src = sourceText();
  const V = v2Fns();
  /* The two spellings of one rule, and they live in two files on purpose: catalog-v2.js
     imports nothing so the harness can slice it, so it writes the derived column out again.
     This is the leg that goes red the day they drift. */
  const K = new Function(extractDecl(src, "const CONTENT_LANGS=")
    + extractDecl(src, "function langColumn(")
    + extractDecl(src, "const CARD_FIELD_KEY=")
    + extractDecl(src, "function cardFieldKey(")
    + extractDecl(src, "const INTENT_FIELD_KEY=")
    + extractDecl(src, "function intentFieldKey(")
    + "\nreturn {cardFieldKey,intentFieldKey};")();
  const PAIRS = [["title", "t"], ["body", "body"], ["note", "note"]];
  const REQS = [["clause", "clause"], ["action", "cmt"], ["topic", "topic"]];
  const drift = [];
  ["de", "uk", "zxx", "qqq-x-invented"].forEach(code => {
    PAIRS.forEach(([fileField, runField]) => {
      const a = K.cardFieldKey(runField === "t" ? "t" : runField, code);
      const b = V.v2ColKey(V.CARD_KEY, fileField, code);
      if (a !== b || a !== runField + ":" + code) drift.push(fileField + "/" + code + " " + a + " vs " + b);
    });
    REQS.forEach(([fileField, runField]) => {
      const a = K.intentFieldKey(runField, code);
      const b = V.v2ColKey(V.REQ_KEY, fileField, code);
      if (a !== b || a !== runField + ":" + code) drift.push(fileField + "/" + code + " " + a + " vs " + b);
    });
  });
  eq("646a the derived column is one rule spelled twice, and the two spellings agree: the"
     + " runtime field name, a colon, the code", drift, []);
  eq("646b and the founding pair keeps its legacy spelling in both, which is what leaves an"
     + " existing desk.json valid",
     [K.cardFieldKey("t", "pl"), K.cardFieldKey("body", "en"), K.intentFieldKey("cmt", "pl"),
      V.v2ColKey(V.CARD_KEY, "title", "pl"), V.v2ColKey(V.REQ_KEY, "action", "pl")],
     ["tPl", "en", "cmtPl", "tPl", "cmtPl"]);

  /* An invented catalog carrying all seven language-keyed field kinds, written from nothing.
     `per` fills every declared code, so what comes back out says which kind was dropped. */
  const invent = codes => ({
    format: 2, kind: "etiuda-catalog", id: "probe-catalog", name: "Probe", rev: 3,
    langs: codes.map(c => ({ code: c, label: c.toUpperCase() })),
    commentLang: codes[0],
    tags: [{ id: "t-shelf", kind: "shelf", label: per(codes, "shelf") },
           { id: "t-req", kind: "request", clause: per(codes, "clause"),
             action: per(codes, "action"), topic: per(codes, "topic") }],
    cards: [{ id: "c-one", shelf: "t-shelf", bodyShape: "plain", requests: ["t-req"],
              title: per(codes, "title"), body: per(codes, "body"), note: per(codes, "note"),
              k: "kw" }],
    greet: perGreet(codes), stop: perStop(codes)
  });
  function per(codes, what) { const m = {}; codes.forEach(c => { m[c] = what + "-" + c; }); return m; }
  function perGreet(codes) { const m = {}; codes.forEach(c => { m[c] = ["m-" + c, "a-" + c, "e-" + c]; }); return m; }
  function perStop(codes) { const m = {}; codes.forEach(c => { m[c] = ["the-" + c]; }); return m; }

  /* SETS THIS BUILD REFUSED BEFORE THIS CHANGE, every one of them: a pair without Polish, a
     set of one, a set naming neither founding code, four at once, and a code nobody has heard
     of. The list is illustrations of the rule and not the rule - what is asserted is that
     EVERY set comes back whole. */
  const SETS = [["en", "pl"], ["en", "de"], ["de"], ["pl"], ["uk", "ru"],
                ["pl", "en", "de", "it"], ["zxx"], ["de", "en", "pl", "sv", "it", "uk", "ru", "es"]];
  const KINDS = ["title", "body", "note", "clause", "action", "topic", "shelf-label"];
  const carried = SETS.map(codes => {
    const cat = invent(codes);
    const problems = V.v2Problems(cat);
    if (problems.length) return codes.join(",") + " REFUSED: " + problems[0];
    const back = V.catalogToV2(V.catalogFromV2(cat));
    const t = back.tags.find(x => x.id === "t-shelf") || {};
    const r = back.tags.find(x => x.kind === "request") || {};
    const c = (back.cards || [])[0] || {};
    const lost = [];
    codes.forEach(code => {
      const got = [(c.title || {})[code], (c.body || {})[code], (c.note || {})[code],
                   (r.clause || {})[code], (r.action || {})[code], (r.topic || {})[code],
                   (t.label || {})[code]];
      KINDS.forEach((kind, i) => {
        const want = (kind === "shelf-label" ? "shelf" : kind) + "-" + code;
        if (got[i] !== want) lost.push(code + " " + kind);
      });
    });
    return codes.join(",") + " " + (codes.length * KINDS.length) + "/"
      + (codes.length * KINDS.length) + (lost.length ? " LOST " + lost.join(", ") : "");
  });
  eq("646c every declared language of every set comes back out whole, all seven language-keyed"
     + " field kinds, through the reader and the writer",
     carried,
     SETS.map(codes => codes.join(",") + " " + (codes.length * 7) + "/" + (codes.length * 7)));

  /* THE IDENTITY CONTROL. An en,pl catalog must hold exactly the legacy keys and no derived
     one: the day a `t:en` appears on a card, every desk's overrides have been orphaned. */
  const pairRuntime = V.catalogFromV2(invent(["en", "pl"]));
  eq("646d THE CONTROL: the founding pair's catalog carries the legacy keys and not one derived"
     + " column, so an existing desk's overrides still address the same fields",
     Object.keys(pairRuntime.cards[0]).sort().join(" "),
     "c en id intents k note notePl pl t tPl");

  /* The grammar is the closed half, and a language outside it is carried rather than refused. */
  eq("646e a language the build has no grammar for is not a problem with the catalog",
     V.v2Problems(invent(["en", "de"])).length, 0);
  const bad = codes => { const c = invent(["en"]); c.langs = codes.map(x => ({ code: x })); return V.v2Problems(c).filter(p => /^langs/.test(p)); };
  const notACode = s => "langs: " + JSON.stringify(s) + " is not usable as a language code,"
    + ' wanted a-z, then any hyphened parts of a-z and 0-9, as "en" or "pt-br"';
  eq("646f and a catalog that is actually malformed is still refused, told apart from the"
     + " notice above by the message alone",
     [bad(["en", "en"]), bad(["en", "a:b"]), bad(["en", "a b"]), bad([])],
     [["langs: en is declared twice"],
      [notACode("a:b")],
      [notACode("a b")],
      ["langs: absent, wanted the languages this catalog speaks, the first of them primary"]]);

  /* BOARD 696: THE DERIVED COLUMN IS A NAMING SCHEME, and what these legs assert is its
     criterion rather than a list of characters - no declared set may produce two columns for one
     language, a key that is not flat, or a name the catalog did not supply. The codes below are
     illustrations of that test; the day a new one slips through, the fault is in the shape rule
     and not in this list. */
  const acuteE = String.fromCharCode(0xe9), eThenAcute = "e" + String.fromCharCode(0x301);
  eq("696a a code that cannot be one flat column name is refused, whatever makes it so: case,"
     + " a separator, a letter spelled two ways, or a code too short to be a language at all",
     [bad(["en", "EN"]).length, bad(["en", "a.b"]).length, bad(["en", "a,b"]).length,
      bad(["en", "a/b"]).length, bad(["en", "a;b"]).length, bad(["en", acuteE]).length,
      bad(["en", eThenAcute]).length, bad(["en", "x"]).length, bad(["en", "toString"]).length,
      bad(["en", "-en"]).length, bad(["en", "en-"]).length],
     [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]);
  eq("696b and it is a shape rather than a whitelist, so a region, a script and a private-use"
     + " tag are all codes and the founding pair is unmoved",
     [bad(["en", "pt-br"]), bad(["en", "zh-hant"]), bad(["en", "es-419"]),
      bad(["en", "qqq-x-invented"]), bad(["en", "pl"]), bad(["zxx"])],
     [[], [], [], [], [], []]);

  /* THE LOOKUP RATHER THAN THE VALIDATOR. The two tables are plain objects, so a bare read
     answers "toString" with an inherited function and would make that function the column name -
     the same key for the title, the body and the note of one language. */
  const borrowed = ["constructor", "toString", "hasOwnProperty", "valueOf", "__proto__"];
  eq("696c a code the tables do not name gets a DERIVED column and never one borrowed from the"
     + " table's prototype, so three fields of one language cannot land in one key",
     borrowed.map(c => [V.v2ColKey(V.CARD_KEY, "title", c), V.v2ColKey(V.CARD_KEY, "body", c),
                        V.v2ColKey(V.CARD_KEY, "note", c), V.v2CatKey(c, "en")].join(" ")),
     borrowed.map(c => "t:" + c + " body:" + c + " note:" + c + " categories:" + c));
  eq("696d and the runtime spelling agrees with it, which is 646a's rule holding for a name the"
     + " tables could have answered by accident",
     borrowed.map(c => [K.cardFieldKey("t", c), K.intentFieldKey("cmt", c)].join(" ")),
     borrowed.map(c => "t:" + c + " cmt:" + c));

  /* THE WHITELIST, which is a second reader and the one an Import goes through. It ran before
     setContentLangs, so it demanded `t` and `en` by name and refused every set without them -
     the defect the 649 commit found and left standing. Driven here on the runtime shape. */
  const WL = [
    "const STARTER_CATS=", "const CATS=", "const SW_EN=", "const SW_PL=", "const SW_CMT=", "const SW_CMT_PL=",
    "const SW_TOPIC=", "const SW_TOPIC_PL=", "const CONTENT_LANGS=", "const BUILT_IN_LANGS=",
    "function langColumn(", "function catalogLangs(", "const INTENT_TEXT_FIELDS=",
    "const INTENT_FIELD_KEY=", "function intentFieldKey(", "const SW_STORE=",
    "function intentStoreKeys(",
    "const CARD_FIELD_KEY=", "const CARD_TEXT_FIELDS=", "const CARD_PLAIN_FIELDS=",
    "const CARD_SHARED_FIELDS=", "const CARD_KEY_ALIAS=", "function cardFieldKey(",
    "function cardFieldKeys(", "function cardStorageKeys(", "function cardRequiredKeys(",
    "function truthyFlag(", "function isMacrosJsonKind(", "function plainCopy(", "function parseMacrosData(",
    "function v2Str(", "const CAT_LABEL_KEY=", "function v2CatKey(", "function v2ChangedAt(",
    "function normaliseCatalog(",
  ].map(m => extractDecl(src, m)).join("\n");
  const whitelist = new Function("pack", "FACTS", "hueIsOffered", "normWhoList",
    WL + "\nreturn normaliseCatalog;")({ facts: null }, "facts", () => false, x => x);
  const runtimeOf = codes => V.catalogFromV2(invent(codes));
  const through = codes => whitelist(runtimeOf(codes));
  /* A name planted in a format 2 document, which the format no longer has: gone from the runtime
     catalog, from the whitelist's, and from the export made of either. */
  const namedIn = V.catalogFromV2(Object.assign(invent(["en"]), { name: "Invented shop" }));
  eq("a catalog's name is read by no reader and written by no writer",
     ["name" in namedIn, "name" in whitelist(namedIn), "name" in V.catalogToV2(namedIn),
      "name" in V.catalogToV2(whitelist(namedIn))], [false, false, false, false]);
  eq("646g the whitelist takes a catalog declaring no English at all, which it refused before"
     + " this - it asked the live language list before the catalog had set it",
     [through(["de"]).cards[0]["t:de"], through(["pl"]).cards[0].tPl,
      through(["uk", "ru"]).cards[0]["body:uk"]],
     ["title-de", "title-pl", "body-uk"]);
  eq("646h and it carries the shelf labels of every language past the primary, by the legacy"
     + " spelling for Polish and the derived one for the rest",
     [through(["en", "pl"]).categoriesPl["t-shelf"],
      through(["en", "de"])["categories:de"]["t-shelf"],
      through(["de", "en"])["categories:en"]["t-shelf"],
      through(["de", "en"]).categories["t-shelf"]],
     ["shelf-pl", "shelf-de", "shelf-en", "shelf-de"]);
  /* THE KEY ORDER IS A CONTRACT: a catalog's signature is a hash of this object's JSON, and a
     reshuffle asks every desk again whether to take the sibling it already has. */
  eq("646i and the intent block comes out of it in the order it has always had, for the"
     + " founding pair, which is what leaves every stored signature standing",
     Object.keys(through(["en", "pl"]).intents).join(" "),
     "en pl cat cmt topic topicPl cmtPl");
}

/* THE LIBRARY'S ROW AND THE LINTER COUNT ONE CLASS, board 505 node 6. The row's own counter is
   sliced out of src/ and driven over the very cards lintCatalog is handed, so a desk reading its
   Library and a lint of the same catalog cannot answer differently. Two mutations this goes red
   on: counting only the cards on screen (the put-away card below carries whitespace and is the
   third of three), and taking the declared languages as the built-in pair (the second leg
   declares one). */
/* THE LIBRARY'S OWN ROWS AND PANELS, sliced out of their modules and run on stubs: what each row is
   made of, in which order. How it looks is the smoke's and the owner's. */
function libraryRowsTests() {
  const manageSrc = fs.readFileSync(path.join(E.ROOT, "src", "modules", "manage.js"), "utf8");
  const introw = (cat, n, hidden) => {
    try {
      return new Function("intentIdAt", "isIntentHiddenIdx", "isIntentFavourite", "esc", "t", "intentIsCustom",
        "intentIsOverridden", "ICON_EYE_SHUT", "ICON_EYE_OPEN", "ICON_TRASH", "catMarkHtml", "intentNavName", "ICON_EDIT",
        "ICON_STAR_ON", "ICON_STAR_OFF",
        extractDecl(manageSrc, "function mgIntentRow(") + "\nreturn mgIntentRow;")(
        () => "t:one", () => !!hidden, () => false, s => s, s => s, () => false, () => false, "", "", "",
        k => "<mark " + k + ">", () => "Refund", "", "", "")(0, new Map(cat ? [["t:one", cat]] : []), new Map(n ? [["t:one", n]] : []));
    } catch (e) { return "mgIntentRow did not run: " + e.message; }
  };
  const shape = h => {
    const m = /^<div class="manage-row mg-int( is-hidden)?"[^>]*>(<mark [^>]*>)<span class="mg-int-t cut-peek" data-i18n-skip>([^<]*)<\/span><span class="mg-int-n"[^>]*>(\d+)<\/span>(?:<div class="lw-mid"[^>]*>.*?<\/div>)?<span class="cacts">/.exec(String(h));
    return m ? [m[2], m[3], m[4], !!m[1]].join(" ") : String(h).slice(0, 200);
  };
  eq("a Library intent row is the rail's: one dominant category's mark at its head, the name that fades, and the count of cards linked to it",
    [shape(introw("billing", 7)), shape(introw("", 0)), shape(introw("billing", 3, true))],
    ["<mark billing> Refund 7 false", "<mark > Refund 0 false", "<mark billing> Refund 3 true"]);
  const cut = fs.readFileSync(path.join(E.ROOT, "src", "modules", "cut-text.js"), "utf8");
  eq("the Library intent's name is one of the lines the cut pass fades", /\.mg-int-t,/.test(extractDecl(cut, "const CUT_SEL=")), true);
  const pick = (/\n\.ic-pick\{[^}]*\}/.exec(fs.readFileSync(path.join(E.ROOT, "src", "template.html"), "utf8")) || [""])[0];
  eq("the category editor's icon grid shows whole, with no height cap and no scroll of its own",
    [!!pick, /max-height|overflow/.test(pick)], [true, false]);

  const mt = fs.readFileSync(path.join(E.ROOT, "src", "modules", "maintenance.js"), "utf8");
  const store = fs.readFileSync(path.join(E.ROOT, "src", "modules", "storage.js"), "utf8");
  const B = String.fromCharCode(92), HOME = "C:" + B + "Users" + B + "ann", DOCS = HOME + B + "Documents" + B + "Etiuda" + B + "catalogs";
  const place = w => {
    try {
      return new Function("catalogLoaded", "storedCatalog", "eDeskHome", "nsGet", "eHost", "eCatalogAccepted", "eCatalog",
        "lsGet", "E_CATALOG_FOLDER_KEY", "eCatalogFolder", "eCatalogFile", "eCatalogBuiltIn", "eCatalogIn",
        [extractDecl(mt, "function mtSafe("), extractDecl(store, "function eHomeless("), extractDecl(mt, "function mtCatalogPlace(")].join("\n")
        + "\nreturn mtCatalogPlace;")(
        () => !!w.loaded, () => (w.held ? {} : null), () => HOME, k => (w.ns || {})[k], () => (w.host ? {} : null), () => !!w.accepted, () => ({}),
        k => (k === "eCatalogFolder" ? w.chosen || null : null), "eCatalogFolder", () => w.folder || DOCS,
        () => w.file || "", () => !!w.builtIn, () => w.in || "")();
    } catch (e) { return "mtCatalogPlace did not run: " + e.message; }
  };
  const P = o => (typeof o === "string" ? o : [o.file, o.copy, o.folder].join(" | "));
  eq("the Maintenance panel names where the catalog in use lies, which copy it is and its folder, on a desk", [
    P(place({ host: true, loaded: true, ns: { CatalogFile: "team.ec" } })),
    P(place({ host: true, loaded: true, ns: { CatalogFile: "team.ec" }, chosen: "D:" + B + "shared", folder: "D:" + B + "shared" })),
    P(place({ host: true, loaded: true, ns: { CatalogFile: "" }, accepted: true, builtIn: true, file: "sample-catalog.ec" })),
    P(place({ host: true, loaded: true, ns: { CatalogFile: "" }, accepted: true, file: "team.ec", in: HOME + B + "Desktop" })),
    P(place({ host: true, loaded: true, ns: { CatalogFile: "", CatalogFrom: "mine.ec" } })),
    P(place({ host: true }))], [
    "team.ec | Documents" + B + "Etiuda" + B + "catalogs | %USERPROFILE%" + B + "Documents" + B + "Etiuda" + B + "catalogs",
    "team.ec | the chosen catalog folder's | D:" + B + "shared",
    "sample-catalog.ec | the program's own | inside the program",
    "team.ec | found beside the program | %USERPROFILE%" + B + "Desktop",
    "mine.ec | a file opened by hand | -",
    "- | (none loaded) | -"]);
  let report;
  try {
    report = new Function("mtReadings", "navigator", extractDecl(mt, "function mtReportText(") + "\nreturn mtReportText;")(
      () => [{ sec: "Catalog file" }, { k: "file", v: "team.ec", panelOnly: true }, { k: "copy", v: "Documents" }], { userAgent: "UA" })();
  } catch (e) { report = "mtReportText did not run: " + e.message; }
  // The stub above proves the filter only; the real mtReadings and the real list builder prove the wiring.
  let wired;
  try {
    const readings = new Function("mtCatalogPlace", "eSaveTrouble", "pack", "eDeskRefused", extractDecl(mt, "function mtSafe(") + "\n" + extractDecl(mt, "function mtDeskBackup(") + "\n"
      + extractDecl(mt, "function mtReadings(") + "\nreturn mtReadings;")(
      () => ({ file: "team.ec", copy: "Documents", folder: "-" }), () => null, {}, () => []);
    wired = new Function("mtReadings", "navigator", extractDecl(mt, "function mtReportText(") + "\nreturn mtReportText;")(readings, { userAgent: "UA" })();
  } catch (e) { wired = "mtReadings did not run: " + e.message; }
  let mtEdition;
  try {
    const catSrc = fs.readFileSync(path.join(E.ROOT, "src", "modules", "catalog.js"), "utf8");
    const named = new Function(extractDecl(catSrc, "function catalogVersionLabel(") + "\n" + extractDecl(catSrc, "function editionNameOf(")
      + "\nreturn editionNameOf;")();
    const at = (ver, rev) => new Function("mtCatalogPlace", "eSaveTrouble", "pack", "eDeskRefused", "E_CATALOG_VERSION", "E_CATALOG_REV", "editionNameOf",
      extractDecl(mt, "function mtSafe(") + "\n" + extractDecl(mt, "function mtDeskBackup(") + "\n" + extractDecl(mt, "function mtReadings(") + "\nreturn mtReadings;")(
      () => ({ file: "team.ec", copy: "Documents", folder: "-" }), () => null, {}, () => [], ver, rev, named)()
      .filter(x => x.k === "rev" || x.k === "date").map(x => x.k + ": " + x.v).join(" | ");
    mtEdition = [at("15", 3), at("2026-09-20a", 3), at(null, 3), at("2026-09-20a", null), at(null, null)];
  } catch (e) { mtEdition = "mtReadings did not run: " + e.message; }
  eq("Maintenance gives a catalog's rev a row of its own and its dated edition the row after it, and the word edition stands only over a dated edition",
    mtEdition, ["rev: 3", "rev: 3 | date: 2026-09-20a", "rev: 3", "date: 2026-09-20a", "date: -"]);
  const lists = extractDecl(manageSrc, "function openManage(");
  eq("the copied report carries where the catalog lies and never its file's own name, which the panel alone shows",
    [/\nfile: /.test(report), /\ncopy: Documents\n/.test(report), /team\.ec/.test(wired), /\ncopy: Documents\n/.test(wired),
     /[\s,]linked=intentCardCounts\(\)[,;]/.test(lists) && /mgIntentRow\(i,catOf,linked\)/.test(lists)],
    [false, true, false, true, true]);
}
function libraryAwaitingTests() {
  const src = sourceText();
  const live = new Function("CONTENT_LANGS", "cardFieldKey", "cards",
    extractDecl(src, "function liveAwaiting(") + "\nreturn liveAwaiting();");
  // The one row of CARD_FIELD_KEY this rule reads, supplied rather than sliced: what is under
  // test is the counting, and the table is pinned by the catalog round-trip legs already.
  const key = (field, l) => (field === "body" ? { en: "en", pl: "pl" }[l] : "") || "";
  const cards = [{ t: "A", en: "One.", pl: "Jeden." },
                 { t: "B", en: "Two." },
                 { t: "C", en: "Three.", pl: "   ", _hidden: 1 }];
  eq("the Library's awaiting count is the linter's, over every card the row counts",
     [live(["en", "pl"], key, cards), lintCatalog({ langs: [{ code: "en" }, { code: "pl" }], cards: cards }).awaiting],
     [[{ code: "pl", n: 2 }], ["pl: 2 card(s) lacking text"]]);
  eq("and a catalog declaring one language leaves the row nothing to say",
     [live(["en"], key, cards), lintCatalog({ langs: [{ code: "en" }], cards: cards }).awaiting],
     [[], []]);

  /* THE OTHER HALF OF THE SAME LIST. A row about a file in the folder is counted in the shell,
     off the file, and the row about the catalog in use is counted in the page, off the desk: one
     list, two implementations, and the rule is only kept by measuring them against each other and
     against the linter. Sliced out of shell/main.js the way shellBridgeTests slices the reader. */
  const shellSrc = shellText(E.ROOT);
  /* The block counter is SUPPLIED, not sliced: what is under test here is the awaiting class, the
     macro count has legs of its own, and EC_MARKER cannot be sliced at all - extractDecl counts
     brackets, and that declaration is a regex whose brackets are escaped rather than paired. */
  const ecCounts = new Function("ecBlocks",
    extractDecl(shellSrc, "function ecCounts(") + "\nreturn ecCounts;")(() => 0);
  const file = { format: 2, kind: "etiuda-catalog", id: "toy-shop", name: "Toy shop", rev: 1,
    langs: [{ code: "en", label: "EN" }, { code: "pl", label: "PL" }],
    tags: [{ id: "t-open", kind: "shelf", label: { en: "Open" } }],
    cards: [{ id: "c-a", shelf: "t-open", bodyShape: "plain",
              title: { en: "A" }, body: { en: "One.", pl: "Jeden." } },
            { id: "c-b", shelf: "t-open", bodyShape: "plain",
              title: { en: "B" }, body: { en: "Two." } },
            { id: "c-c", shelf: "t-open", bodyShape: "plain",
              title: { en: "C" }, body: { en: "Three.", pl: "   " } }] };
  eq("the shell counts the same class off a file as the page counts off the desk",
     [ecCounts(file).awaiting, lintCatalog(file).awaiting],
     [[{ code: "pl", n: 2 }], ["pl: 2 card(s) lacking text"]]);
  file.tags.push({ id: "t-lamp", kind: "request", topic: { en: "Lamp" } });
  eq("the library counts a scenario with a nominative only", ecCounts(file).intents, 1);
  if (process.env.ETIUDA_PLANTS === "off") console.log("  SKIP  lifting plant:count-nominative hides a nominative-only scenario");
  else {
    const lifted = extractDecl(shellSrc, "function ecCounts(").split("\n")
      .map(line => line.includes("/* plant:count-nominative */")
        ? '    intents: requests.some(t => String((t.clause || {})[lang] || "")) ? requests.length : 0,' : line).join("\n");
    const counts = new Function("ecBlocks", lifted + "\nreturn ecCounts;")(() => 0);
    eq("lifting count-nominative counts no scenario where one has a nominative only", counts(file).intents, 0);
  }
}

/* ---- catalog linter ----------------------------------------------------------------------- */
/* THE LINTER READS THE FILE THE ENGINE READS, AND THROUGH THE ENGINE'S OWN READER. Until
   2026-09-14 this ran the file as a script and took window.PB_CATALOG, which the engine had
   already stopped reading: the linter was the last thing in the tree that understood format 1,
   so a file the engine would refuse could pass a clean lint. What is sliced out of src/ here is
   the reader itself, so the two cannot drift; the rules below still read the runtime shape,
   which is what they were written for and what the join produces. */
let V2_READER = null;
function v2Reader() { return V2_READER || (V2_READER = v2Fns()); }
/* The tokens a desk fills, as TOKEN_CANARY in rail-list.js spells them: a name written bare is
   filled only bare, and one written with an argument only with one, which is what fill() does. */
const TOKEN_SHAPE = /\{([A-Za-z][A-Za-z0-9_]*)(:[^{}]*)?\}/g;
let FILLED_TOKENS = null;
function filledTokens() {
  if (FILLED_TOKENS) return FILLED_TOKENS;
  const canary = new Function(extractDecl(sourceText(), "const TOKEN_CANARY=") + "\nreturn TOKEN_CANARY;")();
  const bare = new Set(), arg = new Set();
  String(canary).replace(TOKEN_SHAPE, (raw, name, a) => { (a ? arg : bare).add(name); return raw; });
  if (!bare.size) throw new Error("TOKEN_CANARY in rail-list.js carries no token: " + canary);
  return (FILLED_TOKENS = { bare, arg, raw: String(canary) });
}
/* ETIUDA'S OWN VARIABLES AS RULES, sliced out of src/ so the lint counts a variable's rules exactly as
   the desk does. */
let VAR_RULES = null;
function varRules() {
  if (VAR_RULES) return VAR_RULES;
  const src = sourceText();
  const decls = ["const VAR_GREETINGS=", "function varText(", "function varIs(", "function varBuiltin("]
    .map(m => extractDecl(src, m)).join("\n");
  return (VAR_RULES = new Function(decls + "\nreturn { varBuiltin };")());
}
/* A payload the runtime can hold. A format 2 file is validated and mapped; anything else is
   already that shape, which is what Studio's importer lints and what the runtime-shape legs
   above hand in. */
function asRuntimeCatalog(c) {
  const V = v2Reader();
  if (!V.isV2(c)) return { cat: c, problems: [] };
  const problems = V.v2Problems(c);
  return { cat: problems.length ? c : V.catalogFromV2(c), problems };
}
function loadCatalog(file) {
  const text = fs.readFileSync(file, "utf8");
  // The byte order mark by its code point: this file stays typeable, and an invisible
  // character in a regex is a character nobody can see is missing.
  const raw = (text.charCodeAt(0) === 0xFEFF ? text.slice(1) : text).trim();
  /* A .ec document, read as it stands, which is the one container a catalog has. */
  let data = null;
  try { data = JSON.parse(raw); }
  catch (e) { throw new Error("not a catalog document: " + file + " (" + e.message + ")"); }
  if (!v2Reader().isV2(data)) throw new Error("not an Etiuda catalog (format 2): " + file);
  const r = asRuntimeCatalog(data);
  if (r.problems.length)
    throw new Error(r.problems[0] + (r.problems.length > 1 ? " (and " + (r.problems.length - 1) + " more)" : ""));
  return r.cat;
}

/* THE VERDICT LINE FOR SECTION 4, AND WHY IT CARRIES NO NAME.
 *
 * Board item 286. Until 2026-09-14 this line was `(c.name || "unnamed") + " [" + c.version + "]"`
 * followed by the counts, and c.name is a customer's: the catalog is somebody's content, its
 * name says whose, and section 4 runs on every `npm test` that has a fixtures folder. So every
 * suite log on this machine carried that name and the organisation inside it, and a log is the
 * most-pasted artefact this harness produces. Nothing else in the suite's clean output does
 * this; measured over the 658 lines of a full run at c21c55f, that was the only line.
 *
 * A digest keeps everything the line was for. It still says whether the catalog under the
 * linter is the one you think it is, and it still changes when the catalog or its version
 * changes, which is all the old text ever proved. What it stops saying is whose it is.
 *
 * WHAT THIS DOES NOT COVER, stated so nobody reads the case in tests/log-hygiene-selftest.js as
 * a promise it is not making: a lint ERROR or WARNING still quotes card titles, category keys
 * and intent text, because that is how a person finds the row. Those print only when a catalog
 * is defective, never on a clean one; the case below records the behaviour rather than allowing
 * it, so a decision to change it starts from a measurement. Changing them is not this seat's:
 * a diagnostic that no longer names the row it failed on is a weakened check. */
function catalogLintLine(c, r) {
  // Mapped for the same reason lintCatalog maps: the counts below are of the runtime shape.
  if (c && typeof c === "object") c = asRuntimeCatalog(c).cat;
  const cards = (c && Array.isArray(c.cards)) ? c.cards.length : 0;
  const cats = (c && c.categories && typeof c.categories === "object") ? Object.keys(c.categories).length : 0;
  const intents = (c && c.intents && Array.isArray(c.intents.en)) ? c.intents.en.length : 0;
  /* The pair JSON-encoded, which is how this file already separates a category from a title
     twelve hundred lines below: no separator occurring inside either half can spoof a match,
     and unlike the raw NUL that lived there once it does not make git call the file binary. */
  const id = crypto.createHash("sha256")
    .update(JSON.stringify([String((c && c.id) == null ? "" : c.id), String((c && c.version) == null ? "" : c.version)]))
    .digest("hex").slice(0, 16);
  /* awaiting: one finding per declared non-primary language any card lacks; this count is
     of those findings, not of the cards named inside them. */
  const awaitingN = (r && Array.isArray(r.awaiting)) ? r.awaiting.length : 0;
  return "catalog " + id + " (sha256 of id+version, first 16 hex; an id can be made of a customer's"
    + " name and does not go in a log): " + cards + " cards, " + cats + " categories, "
    + intents + " intent(s) - " + r.errors.length + " error(s), " + r.warnings.length + " warning(s)"
    + ", " + awaitingN + " awaiting (one finding per absent language)";
}

/* z and ze govern the instrumental and the Polish fill adjusts them. Flag the others. */
const PL_BARE_PREPOSITIONS = ["o", "do", "na", "w", "we", "po", "przy", "przez",
  "od", "ode", "dla", "za", "u", "bez", "pod", "nad", "przed", "ku", "wobec", "obok"];
function plPrepositionsBeforeScenario(text) {
  const s = String(text == null ? "" : text), out = [];
  const re = /\{SCENARIO_INSTRUMENTAL\}/g;
  let m;
  while ((m = re.exec(s))) {
    const w = (s.slice(0, m.index).match(/(\S+)\s+$/) || [])[1];
    if (!w || /[{}]/.test(w)) continue;
    const bare = w.toLowerCase().replace(/[^\p{L}]/gu, "");
    if (PL_BARE_PREPOSITIONS.indexOf(bare) > -1) out.push(bare);
  }
  return out;
}

/* The format 2 file without every tag and card the reader refuses on its own, and `at`, each
   kept card's place in the file. Null where the refusal is the file's own (its id, rev or
   languages) or no card is left, since then nothing else can be linted. */
function lintableRest(data) {
  const V = v2Reader();
  const base = Object.assign({}, data, { tags: [], cards: [] });
  delete base.hash; delete base.sig;
  if (V.v2Problems(base).length) return null;
  const clean = part => !V.v2Problems(Object.assign({}, base, part)).length;
  const seen = {}, first = (x, list) => {
    const id = String((x && x.id) || "");
    if (!id || seen[list + id]) return false;
    return (seen[list + id] = true);
  };
  const tags = (Array.isArray(data.tags) ? data.tags : []).filter(t => first(t, "t") && clean({ tags: [t] }));
  const kept = {}; tags.forEach(t => { kept[t.id] = 1; });
  const at = [], cards = [];
  data.cards.forEach((c, i) => {
    const own = c && typeof c === "object" && Array.isArray(c.requests)
      ? Object.assign({}, c, { requests: c.requests.filter(r => kept[r]) }) : c;
    if (first(own, "c") && clean({ tags, cards: [own] })) { cards.push(own); at.push(i); }
  });
  const rest = Object.assign({}, base, { tags, cards });
  return cards.length && !V.v2Problems(rest).length ? { rest, at } : null;
}

/** Returns {errors, warnings, awaiting}. Errors are things the engine mishandles or that
 *  corrupt personal state (id collisions); warnings are things an author probably wants to
 *  know; awaiting is one finding per declared non-primary language any card lacks.
 *  `at` is internal: each card's place in the file, where the cards linted are fewer. */
function lintCatalog(c, at) {
  const errors = [], warnings = [], awaiting = [];
  const err = s => errors.push(s), warn = s => warnings.push(s);
  if (!c || typeof c !== "object") { err("catalog is not an object"); return { errors, warnings, awaiting }; }
  /* A format 2 payload is mapped before anything below reads it, so one linter serves the file
     and the runtime shape alike: a caller with a file in hand has the first, a caller holding a
     catalog the runtime has already read has the second. What the ENGINE would refuse is
     reported as errors first, and the rules below then run over what the reader can load, so
     one refused card does not hide every other finding. */
  {
    const r = asRuntimeCatalog(c);
    if (r.problems.length) {
      r.problems.forEach(err);
      const part = lintableRest(c);
      if (part) {
        const more = lintCatalog(part.rest, part.at);
        more.errors.forEach(err); more.warnings.forEach(warn);
        more.awaiting.forEach(a => awaiting.push(a));
      }
      return { errors, warnings, awaiting };
    }
    c = r.cat;
  }
  const place = ix => (at ? at[ix] : ix) + 1;
  /* WHERE EVERY LANGUAGE-KEYED FIELD LIVES ON A RUNTIME CARD. The founding pair keeps its
     legacy spelling and every other code takes the derived column - the runtime field name, a
     colon, the code. Written out here rather than imported because this file is a harness the
     engine does not load; langColumn in content-model.js is the original and langAgnosticTests
     holds the two against each other. */
  const LEGACY = { t: { en: "t", pl: "tPl" }, body: { en: "en", pl: "pl" },
                   clause: { en: "en", pl: "pl" }, cmt: { en: "cmt", pl: "cmtPl" },
                   topic: { en: "topic", pl: "topicPl" } };
  const KEY = (field, code) => (LEGACY[field] || {})[code] || (field + ":" + code);
  if (c.format != null && +c.format !== 1) err("unsupported format version " + c.format);
  if (c.kind != null && c.kind !== "playbook-catalog" && c.kind !== "playbook-cards"
      && c.kind !== "playbook-quality-cards") warn("unexpected kind: " + c.kind);

  const cats = (c.categories && typeof c.categories === "object") ? c.categories : {};
  const catKeys = Object.keys(cats);
  if (!catKeys.length) warn("no categories declared");
  if (cats.fav != null) err('"fav" is a reserved category key (virtual Favourites)');

  /* categoriesPl is OPTIONAL and PARTIAL - a catalog may translate some categories and not
     others, and an absent entry falls back to the English label. What is not allowed is naming
     a category that does not exist: that is a typo whose only symptom is a label silently not
     appearing, which nobody notices until a Polish desk asks why one pill is still English. */
  const catLangs = (Array.isArray(c.langs) && c.langs.length)
    ? c.langs.map(l => String((l && l.code) || "")).filter(Boolean) : ["en", "pl"];
  catLangs.slice(1).forEach(code => {
    const name = code === "pl" ? "categoriesPl" : "categories:" + code;
    const map = c[name];
    if (map == null) return;
    if (typeof map !== "object" || Array.isArray(map)) {
      err(name + " must be an object keyed by category id");
      return;
    }
    Object.keys(map).forEach(k => {
      if (!cats[k]) err(name + ' names a category that does not exist: "' + k + '"');
      else if (typeof map[k] !== "string" || !map[k].trim())
        err(name + '["' + k + '"] is empty - drop the key instead');
    });
    const missing = catKeys.filter(k => !map[k]);
    if (missing.length && missing.length !== catKeys.length)
      warn(name + " covers " + (catKeys.length - missing.length) + " of " + catKeys.length
           + " categories; the rest fall back to " + catLangs[0].toUpperCase() + ": "
           + missing.join(", "));
  });

  if (c.roles && typeof c.roles === "object") {
    (Array.isArray(c.roles.always) ? c.roles.always : []).forEach(k => {
      if (!cats[k]) err('roles.always names a category that does not exist: "' + k + '"');
    });
    if (c.roles.opener && !cats[c.roles.opener])
      err('roles.opener names a category that does not exist: "' + c.roles.opener + '"');
  }

  let nIntents = 0;
  if (c.intents && typeof c.intents === "object") {
    const i = c.intents;
    const primaryClause = KEY("clause", (Array.isArray(c.langs) && c.langs.length
      && String((c.langs[0] || {}).code || "")) || "en");
    nIntents = Array.isArray(i[primaryClause]) ? i[primaryClause].length : 0;
    const columns = ["cat"];
    ((Array.isArray(c.langs) && c.langs.length)
      ? c.langs.map(l => String((l && l.code) || "")).filter(Boolean) : ["en", "pl"])
      .forEach(code => ["clause", "cmt", "topic"].forEach(f => {
        const k = KEY(f, code);
        if (k !== primaryClause && columns.indexOf(k) < 0) columns.push(k);
      }));
    columns.forEach(k => {
      const a = i[k];
      if (Array.isArray(a) && a.length !== nIntents)
        warn("intents." + k + " length " + a.length + " != intents." + primaryClause
          + " length " + nIntents
          + " (engine pads, but alignment is positional - check for a slipped row)");
    });
    /* One finding per intent that carries no clause in a language the catalog declares past
       the primary: it is invisible while that language is showing. Named by the code, because
       naming Polish was the pair talking. */
    ((Array.isArray(c.langs) && c.langs.length)
      ? c.langs.map(l => String((l && l.code) || "")).filter(Boolean).slice(1) : ["pl"])
      .forEach(code => {
        (i[KEY("clause", code)] || []).forEach((p, ix) => {
          if (!String(p == null ? "" : p).trim() && !String((i[KEY("topic", code)] || [])[ix] || "").trim())
            warn("intent " + ix + ' ("' + ((i[primaryClause] || [])[ix] || "") + '") has no '
              + code.toUpperCase() + " clause - invisible in " + code.toUpperCase() + " mode");
        });
      });
    (i.cat || []).forEach((k, ix) => {
      (Array.isArray(k) ? k : [k]).forEach(kk => {
        if (kk && !cats[kk]) warn("intent " + ix + ' points at unknown category "' + kk + '"');
      });
    });
  }

  const cards = Array.isArray(c.cards) ? c.cards : [];
  if (!cards.length) err("no cards");
  const seen = Object.create(null);
  /* langs[0] is primary (spec 2.7). A missing langs list is the historical en, pl pair, which
     is what the runtime columns are. The founding pair keeps its legacy spelling and every
     other code takes the derived column - the runtime field name, a colon, the code - which is
     langColumn in content-model.js and v2ColKey in catalog-v2.js. */
  const declared = (Array.isArray(c.langs) && c.langs.length)
    ? c.langs.map(l => String((l && l.code) || "")).filter(Boolean)
    : ["en", "pl"];
  const primary = declared[0] || "en";
  const BODY_OF = {}; declared.forEach(code => { BODY_OF[code] = KEY("body", code); });
  /* The catalog's own variables are tokens the desk fills, bare and inline. An inline form gives a
     word per rule; GENDER's third is nonbinary, which the desk leaves to the agent when missing. */
  const VR = varRules();
  const varList = (c.variables && Array.isArray(c.variables.list)) ? c.variables.list : [];
  const catVar = name => varList.find(d => d && d.name === name) || null;
  const INLINE = /^(GENDER|GREET|PAX|NAME_VOCATIVE|NAME_GENITIVE|NAME_NOMINATIVE|NAME|SCENARIO_INSTRUMENTAL|SCENARIO_NOMINATIVE|AGENT|ROLE)$/;
  const rulesOf = name => { const d = catVar(name) || (INLINE.test(name) ? VR.varBuiltin(name) : null);
    return d && Array.isArray(d.rules) ? d.rules.length : 0; };
  const lacking = Object.create(null);
  cards.forEach((m, ix) => {
    const title = m && m[KEY("t", primary)];
    const where = "card " + place(ix) + (title ? ' ("' + title + '")' : "");
    if (!m || typeof m !== "object") { err(where + ": not an object"); return; }
    if (!String(m[KEY("t", primary)] || "").trim())
      err(where + ": title (" + KEY("t", primary) + ") is required");
    if (!String(m[BODY_OF[primary]] || "").trim())
      err(where + ": " + primary.toUpperCase() + " (" + BODY_OF[primary] + ") is required");
    /* Spec 2.7: any language past the primary is optional; a card missing one speaks the
       primary instead. Counted here, reported once per language after the loop. */
    declared.forEach(code => {
      if (code === primary) return;
      const key = BODY_OF[code];
      if (!key) return;
      if (!String(m[key] || "").trim()) lacking[code] = (lacking[code] || 0) + 1;
    });
    if (m.c && catKeys.length && !cats[m.c]) err(where + ': unknown category "' + m.c + '"');
    /* Format 2 ids differ, so two cards with one title on one shelf collide in nothing: they look
       alike at the desk, and a star, hide or edit an older desk carries by title reaches neither
       (rekeyOldCards). So the title is keyed as that function buckets it, trimmed and case kept. */
    // JSON-encoded pair, so no separator occurring inside a key or title can spoof a match.
    // A raw NUL separator lived here once and made git treat this whole file as binary.
    const key = JSON.stringify([String(m.c || ""), String(title || "").trim()]);
    if (seen[key]) err(where + ": same title as card " + seen[key] + " in this category, so at the desk the two are hard to tell apart; one needs a title of its own, or the two can become one card");
    seen[key] = place(ix);
    (Array.isArray(m.intents) ? m.intents : []).forEach(x => {
      if (typeof x === "number") {
        if (!Number.isInteger(x) || x < 0 || (nIntents && x >= nIntents))
          err(where + ": intent link " + x + " is out of range (0.." + (nIntents - 1) + ")");
      } else if (!/^(i:\d+|ui:)/.test(String(x))) {
        warn(where + ': intent link "' + x + '" is not numeric - fine locally, fragile in a distributed file');
      } else if (/^i:\d+$/.test(String(x)) && nIntents && +String(x).slice(2) >= nIntents) {
        err(where + ": intent link " + x + " is out of range");
      }
    });
    /* By INDEX and never by title, unlike every other line here: this one fires on a catalog in
       daily use, whose content is its owner's to change, so the title would otherwise sit in
       every suite log from now until they change it. */
    const barePrep = plPrepositionsBeforeScenario(m.pl);
    if (barePrep.length)
      warn("card " + place(ix) + ': Polish body puts a bare "' + barePrep.join('", "')
        + '" in front of {SCENARIO_INSTRUMENTAL}, which takes z or ze');
    /* By index for the reason above: the deployment catalog carries one such token today. {WHO}
       in en or pl is the error further down, and is not said twice. */
    declared.forEach(code => {
      const key = BODY_OF[code], seen = new Set();
      String(m[key] == null ? "" : m[key]).replace(TOKEN_SHAPE, (raw, name, a) => {
        const T = filledTokens();
        if (seen.has(raw)) return raw;
        if (a && name !== "DAYPART" && rulesOf(name)) {
          seen.add(raw);
          const given = a.slice(1).split("|").length, n = rulesOf(name);
          if (name === "GENDER" && given < 3)
            warn("card " + place(ix) + ": This card gives {GENDER} no words for nonbinary, so for a nonbinary"
              + " customer the desk leaves that place to the agent.");
          if (given < n && !(name === "GENDER" && given === 2))
            warn("card " + place(ix) + ": This card gives {" + name + "} fewer words than it has rules;"
              + " the rest write the first.");
          return raw;
        }
        if ((a ? T.arg : T.bare).has(name) || (!a && catVar(name))) return raw;
        if (raw === "{WHO}" && (key === "en" || key === "pl")) return raw;
        seen.add(raw);
        warn("card " + place(ix) + ": " + raw + " in the " + code.toUpperCase()
          + " body is not a token the desk fills, so it is copied as written");
        return raw;
      });
    });
    /* A line in brackets is text to the reader. Where markers divide the body it may be one mistyped, and then two blocks are one. */
    if (m.alt) declared.forEach(code => String(m[BODY_OF[code]] || "").split("\n").map(s => s.trim())
      .filter(s => /^\[.+\x5d$/.test(s) && !/^\[(step|alt)(:[^\x5d]*)?\x5d$/.test(s))
      .forEach(s => warn("card " + (m.id || place(ix)) + " (" + code + "): " + s + " is a line in brackets that is not a marker")));
    if (m.seq && !m.alt) warn(where + ": seq without alt does nothing (blocks only split when alt is set)");
    /* THE BLOCK COUNTS, AND ONLY WHERE THERE ARE TWO COPIES TO DIVERGE, spec 2.7 and board item
       511. This compared en against pl unconditionally, so a card carrying no Polish at all - the
       whole of what 505 made legal - warned "2 EN blocks vs 0 PL blocks", which is the format 1
       rule outliving its format one line below the place 505 fixed. A card missing a language
       speaks the primary whole; there is no second copy, nothing can diverge, and what is absent
       is the awaiting finding after the loop and not a warning here.
       THE WORDING IS LOAD-BEARING: Studio's importer classifies this finding by the substring
       "EN blocks vs" (src/studio.mjs), and for the en, pl pair these lines print exactly what they
       printed before. */
    if (m.alt) {
      const blocks = s => String(s || "").split(/\n\s*\n/).filter(x => x.trim()).length;
      const base = blocks(m[BODY_OF[primary] || "en"]);
      declared.forEach(code => {
        if (code === primary) return;
        const key = BODY_OF[code];
        if (!key || !String(m[key] || "").trim()) return;
        const n = blocks(m[key]);
        if (n !== base)
          warn(where + ": " + base + " " + primary.toUpperCase() + " blocks vs " + n + " "
            + code.toUpperCase() + " blocks - copies at the same index will diverge");
      });
    }
  });
  declared.forEach(code => {
    if (code === primary) return;
    const n = lacking[code] || 0;
    if (n) awaiting.push(code + ": " + n + " card(s) lacking text");
  });

  if (Array.isArray(c.who)) {
    const low = Object.create(null);
    c.who.forEach(w => {
      const k = String(w || "").trim().toLowerCase();
      if (k && low[k]) warn('who: duplicate entry "' + w + '"');
      low[k] = 1;
    });
  }

  /* {WHO} was renamed {ROLE} in 1.5.0; the engine resolved both until 2026-08-14, when the
     migration was declared complete and the shim removed. A catalog still carrying {WHO} now
     shows the literal token to whoever the macro is pasted at - which is exactly the class of
     thing errors exist for. A catalog that defines its own WHO fills it with its rules, and is not told to rename it. */
  if (!catVar("WHO")) {
    const legacy = [];
    (c.cards || c.macros || []).forEach((m, i) => {
      if (!m) return;
      ["en", "pl"].forEach(k => {
        if (typeof m[k] === "string" && /\{WHO\}/.test(m[k]))
          legacy.push((m.t || m.id || "card " + (place(i) - 1)) + " (" + k + ")");
      });
    });
    if (legacy.length)
      err("{WHO} token in " + legacy.length + " place(s) - the engine no longer resolves it, "
          + "rename to {ROLE}: "
          + legacy.slice(0, 5).join(", ") + (legacy.length > 5 ? ", …" : ""));
  }

  if (typeof c.facts === "string") {
    const long = c.facts.split("\n").filter(l => l.length > 100).length;
    if (long) warn("facts: " + long + " line(s) over 100 chars - the panel is white-space:pre and will scroll sideways");
  }
  return { errors, warnings, awaiting };
}

/* WHAT THE INSTALLER INCLUDE ACTUALLY DOES, board item 550, for leg 2e.
 *
 * The leg used to read three tokens out of shell/installer.nsh - the GUIINIT define,
 * UAC_IsInnerInstance and 0x408 - and call the skip proved. Four mutants of that file, each a
 * shipped regression, kept all three and stayed green on 2026-09-20: the press commented out (the
 * elevated copy shows the licence a second time), the condition inverted (no per-user install
 * shows the licence at all), the press moved out of its guard (no install shows it), and the
 * define struck out (the function is written and never called). A leg that reads source text
 * cannot see an ordering or a polarity, measured three times in this tree now.
 *
 * So this walks the include instead. A full-line comment is not code; the hook is whatever the
 * define names; the press is the SendMessage of 0x408 to $HWNDPARENT inside that function; and it
 * must sit under a positive test of UAC_IsInnerInstance and under nothing else. LogicLib's
 * negations are ${IfNot}, ${Unless} and the ${Else} of a positive test, so polarity is a stack
 * rather than a word. How many presses the page order needs is the caller's: one when the
 * licence is first, two when the welcome page is before it. Returns { ok, why, presses, hook }.
 */
function readSkipHook(nsh) {
  const src = nsh.split(/\r?\n/).map(l => (/^\s*[#;]/.test(l) ? "" : l.trim()));
  const def = src.map(l => /^!define\s+MUI_CUSTOMFUNCTION_GUIINIT\s+(\S+)/.exec(l)).find(Boolean);
  if (!def) return { ok: false, why: "the include registers no MUI_CUSTOMFUNCTION_GUIINIT hook,"
    + " so nothing of it runs when the wizard starts", presses: 0, hook: null };
  const hook = def[1];
  const at = src.findIndex(l => new RegExp("^Function\\s+" + hook + "\\s*$", "i").test(l));
  if (at < 0) return { ok: false, why: "the GUIINIT hook is " + hook + ", which this file does"
    + " not define", presses: 0, hook: hook };
  const end = src.findIndex((l, i) => i > at && /^FunctionEnd\s*$/i.test(l));
  if (end < 0) return { ok: false, why: "Function " + hook + " is never closed", presses: 0, hook: hook };

  /* The polarity stack. Each frame remembers the condition as written and whether an ${Else} has
     turned it over, so a press is guarded by UAC_IsInnerInstance only where the one live frame
     tests it and is not negated. */
  const stack = [];
  const presses = [];
  const NEG = { IFNOT: 1, UNLESS: 1, ELSEIFNOT: 1 };
  for (let i = at + 1; i < end; i++) {
    const m = /^\$\{(If|IfNot|Unless|ElseIf|ElseIfNot|Else|EndIf|EndUnless)\}\s*(.*)$/i.exec(src[i]);
    if (m) {
      const word = m[1].toUpperCase();
      if (word === "ENDIF" || word === "ENDUNLESS") { stack.pop(); continue; }
      if (word === "ELSE") { if (stack.length) stack[stack.length - 1].negated = !stack[stack.length - 1].negated; continue; }
      const frame = { cond: m[2].trim(), negated: !!NEG[word] };
      if (word === "ELSEIF" || word === "ELSEIFNOT") { stack.pop(); }
      stack.push(frame);
      continue;
    }
    if (/^SendMessage\s+\$HWNDPARENT\s+0x408\b/i.test(src[i]))
      presses.push(stack.map(f => (f.negated ? "not " : "") + f.cond).join(" and "));
  }
  if (!presses.length) return { ok: false, why: "Function " + hook + " never presses the wizard's"
    + " next button (SendMessage $HWNDPARENT 0x408), so no page is consumed", presses: 0, hook: hook };
  const WANT = "${UAC_IsInnerInstance}";
  const wrong = presses.filter(p => p !== WANT);
  if (wrong.length) return { ok: false, why: "the press in " + hook + " is guarded by "
    + JSON.stringify(wrong[0] || "nothing at all") + " rather than by " + WANT
    + ", so the page it consumes is taken from the wrong run of the wizard", presses: presses.length,
    hook: hook };
  return { ok: true, why: "", presses: presses.length, hook: hook };
}

/* ---- main --------------------------------------------------------------------------------- */
if (require.main === module) {
  /* A COUNT RATHER THAN A FLAG, board item 550. The sections below set the verdict and the
     `#counts` line declared only the unit legs, so a tree without node_modules made section 2e
     throw and this gate handed the record `legs=265 failed=0` under RESULT: FAIL. Every site that
     used to set a boolean now raises this, and it is declared, so the count moves with the
     verdict. It stays truthy for every reader of `if (hardFail)`. */
  let hardFail = 0;
  /* The liveness twin: nothing in the result line witnessed the [2x/5] sections at all, so a run
     that died between two of them was indistinguishable from one that ran them. */
  let sections = 0;
  const section = label => { sections++; console.log("\n" + label); };
  const notRun = [];

  console.log("Etiuda test harness");
  console.log("  engine/etiuda.html sha256 " + E.sha256(ENGINE_PATH));
  console.log("  read as text from " + E.sourceDoc().files.join(", "));
  section("[1/5] unit tests (functions extracted from src/)");
  try { runUnitTests(); } catch (e) { FAIL++; console.error("  FAIL harness: " + e.message); }
  console.log("  " + PASS + " passed, " + FAIL + " failed");
  if (FAIL) hardFail++;

  section("[2/5] engine syntax check");
  let scripts = -1;
  try {
    scripts = checkEngineSyntax();
    console.log("  " + scripts + " inline script(s) parse cleanly");
  } catch (e) { hardFail++; console.error("  FAIL: " + e.message); }

  section("[2b/5] the artefact is the splice of the source");
  try {
    const t = E.spliceTie();
    t.problems.forEach(x => console.error("  ERROR: " + x));
    if (t.problems.length) hardFail++;
    else console.log("  src/template.html reaches engine/etiuda.html verbatim; "
      + t.bundleBytes + " bytes of bundle over " + t.moduleFiles.length
      + " module file(s), in " + t.modules.length + " esbuild output part(s)");
  } catch (e) { hardFail++; console.error("  FAIL: " + e.message); }

  section("[2c/5] the mark this app is stamped with");
  try {
    const ico = path.join(path.dirname(ENGINE_PATH), "..", "shell", "etiuda.ico");
    const got = crypto.createHash("sha256").update(fs.readFileSync(ico)).digest("hex");
    const from = process.env.ETIUDA_ICON_SOURCE || "";
    if (from && fs.existsSync(from)) {
      const src = crypto.createHash("sha256").update(fs.readFileSync(from)).digest("hex");
      if (src !== got) { hardFail++;
        console.error("  ERROR: the file it was copied from is sha256 " + src.slice(0, 16)
          + ", so one of the two has moved"); }
      else console.log("  shell/etiuda.ico byte for byte the file it was copied from");
    } else {
      console.log("  shell/etiuda.ico present, " + fs.statSync(ico).size + " bytes");
    }
  } catch (e) { hardFail++; console.error("  FAIL: " + e.message); }

  section("[2d/5] the licence the installer shows");
  try {
    /* NOTHING IN THE PACKAGING CONFIG NAMES THESE FILES. electron-builder shows a licence page
       when its buildResources folder holds license_<lang>.<ext>, and its one option for naming a
       licence takes a single file, so the localised pair can only be found by name: a rename or a
       move drops the page with no error anywhere. The BOM is the other half - the build writes one
       into any file that lacks it, which leaves a dirty tree behind a release that wants a clean
       one. */
    const shell = path.join(__dirname, "..", "shell");
    const want = ["license_en.txt", "license_pl.txt"];
    const found = fs.readdirSync(shell)
      .filter(f => /^(license|eula)_[^.]+\.(txt|rtf|html)$/i.test(f)).sort();
    if (JSON.stringify(found) !== JSON.stringify(want)) { hardFail++;
      console.error("  ERROR: shell/ offers electron-builder [" + found.join(", ")
        + "] as licence pages, not [" + want.join(", ") + "]"); }
    else {
      const bad = [];
      const sizes = want.map(f => {
        const b = fs.readFileSync(path.join(shell, f));
        if (b[0] !== 0xef || b[1] !== 0xbb || b[2] !== 0xbf) bad.push(f + " has no BOM");
        if (b.includes(0x0d)) bad.push(f + " holds a CR");
        return f + " " + b.length + " bytes";
      });
      const cfg = fs.readFileSync(path.join(__dirname, "..", "electron-builder.js"), "utf8");
      if (!/buildResources:\s*"shell"/.test(cfg)) bad.push("buildResources is no longer shell/");
      bad.forEach(x => console.error("  ERROR: " + x));
      if (bad.length) hardFail++;
      else console.log("  the installer's licence page: " + sizes.join(", ")
        + ", both UTF-8 with a BOM, under buildResources");
    }
  } catch (e) { hardFail++; console.error("  FAIL: " + e.message); }

  section("[2e/5] the licence page is shown once");
  try {
    /* THE ASSISTED INSTALLER RELAUNCHES ELEVATED for all-users. electron-builder puts the
       licence page before install-mode (assistedInstaller.nsh), so the inner copy starts the
       wizard on the licence again. The include cannot reorder those pages; it can skip the
       inner copy. This reads every page-inserting macro in that template, then the include,
       and builder-debug.yml when a package left one. */
    const root = path.join(__dirname, "..");
    const tplPath = path.join(root, "node_modules", "app-builder-lib", "templates", "nsis",
      "assistedInstaller.nsh");
    const nshPath = path.join(root, "shell", "installer.nsh");
    if (!fs.existsSync(tplPath)) throw new Error("assistedInstaller.nsh is not in app-builder-lib");
    const tpl = fs.readFileSync(tplPath, "utf8");
    const nsh = fs.readFileSync(nshPath, "utf8");
    /* Page shapes from the template itself: MUI_PAGE_* / MUI_UNPAGE_*, PAGE_*, and a
       name carrying Page except skip* (the PRE helper). !ifmacrodef counts only when
       the include, or electron-builder's licence macro, defines it. */
    const defined = Object.create(null);
    defined.licensePage = 1;
    nsh.split(/\r?\n/).forEach(line => {
      const m = line.trim().match(/^!macro\s+(\S+)/);
      if (m) defined[m[1]] = 1;
    });
    function isPageMacro(name) {
      if (/^MUI_PAGE_/.test(name) || /^MUI_UNPAGE_/.test(name) || /^PAGE_/.test(name))
        return true;
      return /Page/.test(name) && !/^skip/i.test(name);
    }
    const pages = [];
    const frames = [{ live: true }];
    function currentlyLive() {
      for (let i = 0; i < frames.length; i++) if (!frames[i].live) return false;
      return true;
    }
    tpl.split(/\r?\n/).forEach(line => {
      const t = line.trim();
      if (!t || t.charAt(0) === "#" || t.charAt(0) === ";") return;
      const ifmacro = t.match(/^!ifmacrodef\s+(\S+)/);
      if (ifmacro) { frames.push({ live: !!defined[ifmacro[1]] }); return; }
      if (/^!ifdef\b/.test(t) || /^!ifndef\b/.test(t) || /^!if\b/.test(t)) {
        frames.push({ live: true });
        return;
      }
      if (/^!else\b/.test(t)) {
        if (frames.length > 1) {
          let parentLive = true;
          for (let i = 0; i < frames.length - 1; i++) if (!frames[i].live) parentLive = false;
          frames[frames.length - 1].live = parentLive && !frames[frames.length - 1].live;
        }
        return;
      }
      if (/^!endif\b/.test(t)) {
        if (frames.length > 1) frames.pop();
        return;
      }
      if (!currentlyLive()) return;
      const ins = t.match(/^!insertmacro\s+(\S+)/);
      if (ins && isPageMacro(ins[1])) { pages.push(ins[1]); return; }
      if (/^(PageEx|Page|UninstPage)\b/i.test(t)) pages.push(t.split(/\s+/)[0]);
    });
    const welcomeAt = pages.indexOf("customWelcomePage");
    const licenseAt = pages.indexOf("licensePage");
    const modeAt = pages.indexOf("PAGE_INSTALL_MODE");
    const licenseBeforeMode = licenseAt >= 0 && modeAt >= 0 && licenseAt < modeAt;
    /* customWelcomePage is the macro that inserts MUI_PAGE_WELCOME and nothing before it, so the
       walker counting that name at 0 is the welcome page sitting in front of the licence. One
       press then skips the licence only when the licence is still first; two skip the welcome
       page and then the licence. */
    const layout = (welcomeAt === 0 && licenseAt === 1) ? "welcome" : (licenseAt === 0 ? "licence" : "");
    const wantPresses = layout === "welcome" ? 2 : (layout === "licence" ? 1 : 0);
    /* readSkipHook walks the include rather than reading tokens out of it; the four mutants that
       proved the token reading blind are named at its definition. */
    const skip = readSkipHook(nsh);
    const skipsInner = skip.ok;
    let debugPages = null;
    const dist = process.env.ETIUDA_DIST ? path.resolve(process.env.ETIUDA_DIST)
      : path.join(root, "dist");
    const debugFile = path.join(dist, "builder-debug.yml");
    if (fs.existsSync(debugFile)) {
      const debug = fs.readFileSync(debugFile, "utf8");
      if (!/!macro licensePage/.test(debug) || !/LicenseLangString MUILicense/.test(debug)
          || !/MUI_PAGE_LICENSE "\$\(MUILicense\)"/.test(debug))
        throw new Error("builder-debug.yml no longer carries the licence page macro");
      if (!/installer\.nsh/.test(debug) || !/!insertmacro customHeader/.test(debug))
        throw new Error("builder-debug.yml nsis.script no longer includes the skip hook");
      debugPages = "builder-debug.yml nsis.script";
    }
    const bad = [];
    if (licenseAt < 0) bad.push("assistedInstaller.nsh has no licence page");
    if (modeAt < 0) bad.push("assistedInstaller.nsh has no install-mode page");
    if (!layout)
      bad.push("licence is not the first page, nor the page after the welcome (" + pages.join(", ")
        + "), so 0x408 skips the wrong page");
    if (layout && skip.presses !== wantPresses)
      bad.push((skip.hook || "the hook") + " presses next " + skip.presses
        + " time(s), and this page order needs " + wantPresses + " so the elevated inner copy skips "
        + (layout === "welcome" ? "the welcome page and the licence" : "the licence"));
    if (licenseBeforeMode && !skipsInner)
      bad.push("licence page sits before install-mode (" + pages.join(", ")
        + ") and shell/installer.nsh does not skip it in the elevated inner copy: " + skip.why);
    bad.forEach(x => console.error("  ERROR: " + x));
    if (bad.length) hardFail++;
    else console.log("  page order " + pages.join(", ")
      + (licenseBeforeMode ? "; " + skip.hook + " presses next " + skip.presses
        + (skip.presses === 1 ? " time" : " times")
        + ", under ${UAC_IsInnerInstance} and nothing else, so the elevated inner copy skips "
        + (layout === "welcome" ? "the welcome page and the licence" : "the licence")
        : "; licence is not before install-mode")
      + (debugPages ? "; " + debugPages + " agrees" : ""));
  } catch (e) { hardFail++; console.error("  FAIL: " + e.message); }

  section("[2f/5] the fuses the executable is built with");
  try {
    /* ELECTRON-BUILDER COPIES ONLY THE FUSE NAMES IT KNOWS, so a misspelt key leaves that fuse at
       Electron's default with no error anywhere. Each wanted key is read as electron-builder
       reads it, in its own generateFuseConfig, and the value the config gives it is checked.
       This is the ask only; the built program is read by tools/package.mjs, held by tests/fuses.mjs. */
    const root = path.join(__dirname, "..");
    const want = { runAsNode: false, enableCookieEncryption: true, enableNodeOptionsEnvironmentVariable: false,
                   enableNodeCliInspectArguments: false, enableEmbeddedAsarIntegrityValidation: true,
                   onlyLoadAppFromAsar: true, grantFileProtocolExtraPrivileges: true };
    const cfg = require(path.join(root, "electron-builder.js")).electronFuses || {};
    const packager = fs.readFileSync(path.join(root, "node_modules", "app-builder-lib", "out",
      "platformPackager.js"), "utf8");
    const bad = [];
    Object.keys(cfg).forEach(k => { if (packager.indexOf("fuses." + k + " != null") < 0)
      bad.push(k + " is not a fuse electron-builder reads"); });
    Object.keys(want).forEach(k => { if (cfg[k] !== want[k])
      bad.push(k + " is " + JSON.stringify(cfg[k]) + ", wanted " + want[k]); });
    bad.forEach(x => console.error("  ERROR: " + x));
    if (bad.length) hardFail++;
    else console.log("  " + Object.keys(cfg).length + " fuses set, each one electron-builder reads: "
      + Object.keys(cfg).map(k => k + " " + cfg[k]).join(", "));
  } catch (e) { hardFail++; console.error("  FAIL: " + e.message); }

  section("[2g/5] the licence page denies nothing the code does");
  try {
    /* Each denial below stands against a fact read from the code, and a fact not found where this reads it refuses
       rather than passes. While the relay exists, both pages also name it, its sealing and the EU. */
    const root = path.join(__dirname, "..");
    const main = shellText(root);
    const cfg = fs.readFileSync(path.join(root, "electron-builder.js"), "utf8");
    const facts = {
      relay: /const BUILTIN_RELAY_URL = "https:\/\/etiuda\.dev\/relay\/v1"/.test(main),
      licence: /"https:\/\/etiuda\.dev\/licence\/v1\//.test(main),
      caret: /const CARET = path\.resolve\(output, "\.caret", "caret\.exe"\)/.test(cfg) && /\{ from: path\.dirname\(CARET\), to: "\.", filter: \[path\.basename\(CARET\)\] \}/.test(cfg),
    };
    const DENY = [
      ["relay", /\bno network (request|call|connection|access)|makes no (network )?connection|(never|does not|doesn't) (connect|contact)s?\b|works (entirely |fully )?offline|(asks|sends) (anything|nothing) over a network/i],
      ["relay", /bez (połączenia z |dostępu do )?(sieci|internetu)|nie łączy się|nie (nawiązuje|wykonuje|wysyła) żadnych (połączeń|zapytań)|przez sieć o nic|działa (całkowicie |wyłącznie )?offline/i],
      ["licence", /no (online )?licen[cs]e (check|call|service)|checks no licen[cs]e/i],
      ["licence", /nie sprawdza (żadnej )?licencji|bez (sprawdzania|kontroli) licencji/i],
      ["caret", /no (other |background )?(helper|executable)|nothing else runs/i],
      ["caret", /programów pomocniczych|programu pomocniczego|nie uruchamia (żadnych )?innych programów/i],
    ];
    const NAME = { en: [/\bservers\b/i, /\bsealed\b/i, /European Union/], pl: [/serwery/i, /zapieczętowan/i, /Unii Europejskiej/] };
    const said = (text, lang) => DENY.filter(([f, re]) => facts[f] && re.test(text)).map(([f, re]) => f + " denied (" + text.match(re)[0] + ")")
      .concat(facts.relay ? NAME[lang].filter(re => !re.test(text)).map(re => "the servers' " + re.source + " not named") : []);
    const bad = Object.keys(facts).filter(f => !facts[f]).map(f => "the code fact " + f + " is not where this check reads it");
    const pages = { en: fs.readFileSync(path.join(root, "shell", "license_en.txt"), "utf8"),
                    pl: fs.readFileSync(path.join(root, "shell", "license_pl.txt"), "utf8") };
    ["en", "pl"].forEach(l => said(pages[l], l).forEach(x => bad.push("license_" + l + ".txt: " + x)));
    /* The control, on a clean sentence: it passes, and one planted denial in each language and the servers struck are each found. */
    const CLEAN = { en: "Files pass through our servers sealed and are stored in the European Union.",
                    pl: "Pliki przechodzą przez nasze serwery zapieczętowane i są przechowywane w Unii Europejskiej." };
    const planted = [said(CLEAN.en, "en").length, said(CLEAN.pl, "pl").length,
                     said(CLEAN.en + " The program makes no network connection.", "en").length,
                     said(CLEAN.pl + " Program nie łączy się z siecią.", "pl").length,
                     said(CLEAN.en.replace(/servers/gi, "service"), "en").length];
    if (planted.join() !== "0,0,1,1,1") bad.push("the control reads " + planted.join() + ", not 0,0,1,1,1");
    bad.forEach(x => console.error("  ERROR: " + x));
    if (bad.length) hardFail++;
    else console.log("  both licence pages deny none of " + Object.keys(facts).join(", ")
      + " and name the servers, their sealing and the EU; a planted denial in each language and the servers struck are each found");
  } catch (e) { hardFail++; console.error("  FAIL: " + e.message); }

  section("[3/5] stacking invariants");
  try {
    const s = checkStacking();
    s.problems.forEach(p => console.error("  ERROR: " + p));
    if (s.problems.length) hardFail++;
    else console.log("  hit strip " + s.strip + " sits below the panel (peek "
      + s.peek + ", docked " + s.docked + ")");
  } catch (e) { hardFail++; console.error("  FAIL: " + e.message); }
  try {
    const u = checkDuplicateStrings(sourceText());
    u.problems.forEach(p => console.error("  ERROR: duplicate translation key - " + p));
    if (u.problems.length) hardFail++;
    else console.log("  no duplicate translation keys (" + u.keys + " strings)");
  } catch (e) { hardFail++; console.error("  FAIL: " + e.message); }
  try {
    const g = checkGreetingsOnce(sourceText());
    g.problems.forEach(p => console.error("  ERROR: greeting vocabulary duplicated - " + p));
    if (g.problems.length) hardFail++;
    else console.log("  the greeting vocabulary lives once (" + g.phrases + " phrases)");
  } catch (e) { hardFail++; console.error("  FAIL: " + e.message); }
  try {
    const d = checkDarkPalettes(engineSource());
    d.problems.forEach(p => console.error("  ERROR: dark palettes disagree - " + p));
    if (d.problems.length) hardFail++;
    else console.log("  the two dark palettes agree (" + d.tokens + " tokens)");
  } catch (e) { hardFail++; console.error("  FAIL: " + e.message); }

  section("[3b/5] t() shadowing");
  try {
    const p = checkTShadow();
    p.forEach(x => console.error("  ERROR: " + x));
    if (p.length) hardFail++;
    else console.log("  no local shadows the translation function");
  } catch (e) { hardFail++; console.error("  FAIL: " + e.message); }

  section("[3c/5] runtime attributes go through t()");
  try {
    const p = checkRawAttrs();
    p.forEach(x => console.error("  ERROR: " + x));
    if (p.length) hardFail++;
    else console.log("  no tooltip or placeholder is assigned raw English");
  } catch (e) { hardFail++; console.error("  FAIL: " + e.message); }

  section("[3f/5] catalog export/import round trip");
  try {
    const r = checkCatalogRoundTrip();
    r.missing.forEach(f => console.error("  ERROR: export writes \"" + f
      + "\" and normaliseCatalog drops it - an imported catalog loses that field"));
    r.fileMissing.forEach(f => console.error("  ERROR: catalogToV2 writes \"" + f
      + "\" and catalogFromV2 never reads it - the field leaves and does not come back"));
    if (r.fileMissing.length) hardFail++;
    r.cardMissing.forEach(f => console.error("  ERROR: a card's \"" + f
      + "\" is exported and parseMacrosData never reads it - it is lost on import"));
    if (!r.bothLoop) console.error("  ERROR: export and import no longer walk the same card"
      + " translation table");
    if (r.missing.length || r.cardMissing.length || !r.bothLoop) hardFail++;
    else console.log("  all " + r.fields + " catalog field(s) and " + r.cardFields.length
      + " plain card field(s) survive an import, and all " + r.fileFields
      + " envelope field(s) survive the file");
  } catch (e) { hardFail++; console.error("  FAIL: " + e.message); }
  section("[3g/5] the contracts a rename must not touch");
  try {
    const f = checkFrozenContracts();
    f.problems.forEach(x => console.error("  ERROR: " + x));
    if (f.problems.length) hardFail++;
    else console.log("  window.E_CATALOG still read, storage namespaced "
      + JSON.stringify(f.prefix) + " and swept by " + f.shape + " in both copies");
  } catch (e) { hardFail++; console.error("  FAIL: " + e.message); }

  section("[3d/5] characters a keyboard cannot type");
  try {
    const p = checkTypeableChars();
    p.forEach(x => console.error("  ERROR: " + x));
    if (p.length) hardFail++;
    else console.log("  no untypeable character in the engine's interface"
      + (p.ran.catalog ? ", nor in anything a passenger receives" : "; the catalog half was NOT RUN"));
    if (!p.ran.catalog) notRun.push("3d's catalog half");
  } catch (e) { hardFail++; console.error("  FAIL: " + e.message); }

  section("[3e/5] card list shapes");
  try {
    const p = checkColPlan();
    p.forEach(x => console.error("  ERROR: " + x));
    if (p.length) hardFail++;
    else console.log("  every list shape places every card, once, in the right column");
  } catch (e) { hardFail++; console.error("  FAIL: " + e.message); }

  section("[4/5] catalog lint (" + E.FIXTURE_FILE.catalogV2 + ")");
  let catalog = null;
  if (HAVE_FIXTURES) {
    try {
      const c = loadCatalog(CATALOG_PATH());
      catalog = c;
      const r = lintCatalog(c);
      r.warnings.forEach(w => console.warn("  warn:  " + w));
      (r.awaiting || []).forEach(a => console.log("  awaiting: " + a));
      r.errors.forEach(e => console.error("  ERROR: " + e));
      console.log("  " + catalogLintLine(c, r));
      if (r.errors.length) hardFail++;
    } catch (e) { hardFail++; console.error("  ERROR: " + e.message); }
  } else {
    notRun.push("4");
    console.log("  NOT RUN: ETIUDA_FIXTURES is unset, so no catalog was linted");
  }

  section("[5/5] search evaluation (" + E.FIXTURE_FILE.searchEval + ")");
  if (!catalog) {
    notRun.push("5");
    console.log("  NOT RUN: " + (HAVE_FIXTURES ? "section 4 produced no catalog" : "ETIUDA_FIXTURES is unset"));
  } else {
    try {
      const cases = require(EVAL_PATH());
      if (!Array.isArray(cases)) throw new Error("search-eval.js must module.exports an array");
      const r = runSearchEval(catalog.cards || [], catalog.categories || {}, cases,
                              { en: (catalog.intents || {}).en || [], pl: (catalog.intents || {}).pl || [] });
      r.rows.forEach(row => {
        if (row.bad) { console.error("  BROKEN case " + JSON.stringify(row.q) + ": " + row.bad); return; }
        if (row.ok) return;
        const where = row.at < 0 ? "not in results" : "at #" + (row.at + 1) + " of " + row.total;
        console.error("  MISS" + (row.guard ? " (guard)" : "") + " " + JSON.stringify(row.q)
          + " -> want " + JSON.stringify(row.want) + " " + row.kind + ", " + where);
        if (row.note) console.error("        note: " + row.note);
        row.got.forEach((g, i) => console.error("        #" + (i + 1) + " t" + g.tier
          + " " + g.score.toFixed(1) + "  " + g.t));
      });
      if (r.scored) {
        const pct = n => (100 * n / r.scored).toFixed(0) + "%";
        console.log("  " + r.scored + " ranked case(s): top-1 " + r.top1 + " (" + pct(r.top1)
          + "), top-3 " + r.top3 + " (" + pct(r.top3) + ")");
      }
      if (r.broken) { hardFail++; console.error("  " + r.broken + " case(s) name a card that does not exist"); }
      if (r.guardFails) { hardFail++; console.error("  " + r.guardFails + " guard case(s) regressed"); }
      if (!r.broken && !r.guardFails) console.log("  no broken cases, no guard regressions");
    } catch (e) { hardFail++; console.error("  ERROR: " + e.message); }
  }

  /* The RESULT line carries what was not run, because a verdict that leaves it to the reader to
     notice a NOT RUN twenty lines above is the shape of an early victory. */
  const left = notRun.length ? " - NOT RUN: " + notRun.join(", ") : "";
  /* WHAT A RUN OFF WINDOWS HAS NOT LOOKED AT, board items 613 and 629. This is the only gate of
     the `npm test` chain that gives a verdict a human reads, and since 629 that chain also runs
     on ubuntu-latest, where every Electron gate, the installer and every painted window are
     absent rather than passing. E.suiteVerdict says it for the two drivers that tally checks;
     this file tallies nothing, so it asks for the same lines from the same list. Nothing prints
     on Windows, where the `#counts` line and the RESULT line below are unchanged to the byte. */
  E.offWindowsNotice().forEach(l => console.log("  " + l));
  /* THE GATE'S OWN COUNTS, board item 529. This is the engine's largest suite and the record
     read it as 41 `lines`, which counts the times it printed something and not the times it
     checked something: the unit legs pass silently, so the number that matters never reached
     tools/gate-run.mjs at all. Declared here, before the RESULT line, because that runner takes
     a gate's last line as its verdict. `ok` and `fail` are the runner's reserved words - they
     mean checks in every gate's line - so the unit legs are `legs` and `failed`. */
  console.log("#counts legs=" + PASS + " failed=" + FAIL + " scripts=" + scripts
    + " notRun=" + notRun.length + " sections=" + sections + " sectionsFailed=" + hardFail);
  console.log((hardFail ? "\nRESULT: FAIL" : "\nRESULT: OK") + left);
  process.exit(hardFail ? 1 : 0);
}

module.exports = { lintCatalog, loadCatalog, catalogLintLine, checkEngineSyntax, checkStacking, checkTShadow, checkRawAttrs, checkTypeableChars,
                   searchFns, rankForQuery, runSearchEval, filledTokens };
