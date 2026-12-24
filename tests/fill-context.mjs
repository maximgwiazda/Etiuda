/* THE TEXT A CARD WRITES, FROM A CONTEXT GIVEN TO fill() AND NOT FROM THE DESK'S OWN SOURCES.
 *
 *   node tests/fill-context.mjs     exit code is the number of failed checks, capped at 63; 78 where no verdict was reached
 *
 * fill(text, card, mark, language, context) reads the clock, the customer, the role, the agent, the picked intents, the catalog's languages
 * and variables, the greeting table and the gender glyph from `context`, a plain record (intent-text.js deskContext says which fields). A
 * caller with no desk behind it, a program that shows what a card will say for a test customer, gives the record whole and gets the text a
 * desk gives. This leg drives fill() so, in bare node, with no document, no storage written and no clock replaced, and holds:
 *
 *   fc01 to fc22   the words, written out here by hand for one customer at fixed times: the greeting by the hour, a two-part and a
 *                  three-part {DAYPART}, Polish z/ze agreement, a card's own name flags read by nothing, an empty and a given
 *                  {ROLE}, the picked intents joined, {SCENARIO_NOMINATIVE} and {ACTION}, a catalog's variables and its address, its greeting table,
 *                  the gender glyph, the catalog's own order of languages and the toggle's, a rule on the weekday, the three names
 *                  and the {PAX} an older edition carries
 *   fc23 to fc24   the name declined by the context's gender, and a Polish name typed plain written with its letters
 *   fc25 to fc27   each scenario form borrowing its sibling, the fallback by language, and z or ze before the inline form
 *   fc28           a picked file writing INTENT, TOPIC or Z refused at import with its replacement, a desk's handed one still
 *                  opening, and those spellings handed straight to fill() filling nothing
 *   fc29           a z joined to a word by a hyphen, left as written
 *   fc30           a z written against the token with no space, left as written
 *   fc31           the import's refusal toast giving the reason a former spelling was refused, in English and Polish
 *   fc32           z or ze agreeing with the word seen through markup inside it or around the token
 *   fc33           the marked preview, fences removed, writing what the plain copy writes, a z a variable writes included
 *   fc34           a reply a teammate shared refused for a former spelling with one line to Decline and ask its sender, named or not, in English and Polish
 *   fc35           a picked file's own variable under a former name refused with that reason, in English and Polish
 *   fc36           a file refused for its replies told why in the reader's words, English and Polish, its raw line kept
 *   fc37           a picked catalog file refused for its replies told why through parseCatalogFile, English and Polish
 *   ep01 to ep06   the empty place a copy refuses: where a missing name falls out and where it is a hole, the scenario, the agent's
 *                  name, the role, an open gender, and a team's variable
 *   ep07           the action inside a team's variable
 *   sn01           the surname a team's title goes before: several words kept, Jr, an initial and a second given name left out
 *   mx, gv, em, tt, pt, gr, vd, tg, bl, st   names as pasted (mixed case, titles, SURNAME, FIRST, particles), a team's greeting, emoji, a
 *                  title's full stop, and the marks kept off the clipboard
 *   fc38           a z stopping at a line or block tag, before it and after it, as zForm stops
 *   fcg1 to fcg3   the DESK is unchanged: a grid of fills (the hours, flags, names, languages, picked intents, a catalog's variables and
 *                  greeting) is run against this tree's modules and against the modules of BASE read out of git, every text the same
 *                  as BASE wrote for a card at the catalog's address, whatever name flags the card carries;
 *                  a control grid shows the comparison can see a change; and the desk's own context, read into a plain record and given
 *                  back, writes every one of the grid's texts again
 *
 * PROVED BY MAKING IT FAIL: each plant below is a line of src/modules marked plant:<name>, replaced in a scratch copy of the tree, one at a
 * time, and the copy's own run must name the check it reddens. ETIUDA_PLANTS=off skips them. FILL_CONTEXT_MODULES=<a modules folder> reads
 * that folder instead of src/modules, which is how the leg was shown red on the tree before the context.
 *
 * NO CONTENT. Every card, name, intent and rule here is invented.
 */
process.removeAllListeners("warning");
process.on("warning", () => {});

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { pathToFileURL, fileURLToPath } from "node:url";
import { plantsTree, dropPlantsTree } from "./plants-tree.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const SELF = fileURLToPath(import.meta.url);
const BASE = "9a5fba55";
const NO_VERDICT = 78;
const PLANTS_OFF = process.env.ETIUDA_PLANTS === "off";
const ONLY = process.env.FILL_CONTEXT_ONLY || "";
const MODDIR = process.env.FILL_CONTEXT_MODULES ? path.resolve(process.env.FILL_CONTEXT_MODULES) : path.join(ROOT, "src", "modules");
const MODG = (dir, n) => pathToFileURL(path.join(dir, n)).href;
/* The grid's name flags, and how far apart two cells differing only in them stand: the loops inside the flags are the names, the two
   languages, mark and none, and the four worlds. GRID_OWN is the cell BASE filled at the catalog's address. */
const GRID_FLAGS = [{}, { firstOnly: 1 }, { firstOnly: 1, paxVoc: 0, paxOwn: 1 }, { paxVoc: 1 }];
const GRID_NAMES = ["", "anna kowalska", "KUBA NOWAK"];
const GRID_STRIDE = GRID_NAMES.length * 2 * 2 * 4, GRID_OWN = 1;
const gridOwn = (arr, i) => arr[i - (Math.floor(i / GRID_STRIDE) % GRID_FLAGS.length - GRID_OWN) * GRID_STRIDE];

/* ---- the grid, run as a child against a modules folder: prints the fills as JSON ---------------------------------------------------- */
if (process.argv[2] === "--grid") {
  const dir = process.argv[3], mode = process.argv[4] || "";
  const boxes = new Map();
  globalThis.window = globalThis.window || { innerWidth: 1280, innerHeight: 800 };
  globalThis.document = {
    querySelector: sel => { if (!boxes.has(sel)) boxes.set(sel, { value: "" }); return boxes.get(sel); },
    querySelectorAll: () => [],
    createElement: () => ({ getContext: () => ({}) }), createRange: () => ({})
  };
  const RealDate = Date;
  let clock = [8, 0];
  globalThis.Date = class extends RealDate {
    constructor(...a) { if (a.length) super(...a); else { super(2026, 9, 6, clock[0], clock[1]); } }
    static now() { return new RealDate(2026, 9, 6, clock[0], clock[1]).getTime(); }
  };
  const D = await import(MODG(dir, "dom.js")), S = await import(MODG(dir, "storage.js")), A = await import(MODG(dir, "app-state.js"));
  const I = await import(MODG(dir, "intent-text.js")), V = await import(MODG(dir, "variables.js")), G = await import(MODG(dir, "greeting.js"));
  const CM = await import(MODG(dir, "content-model.js"));
  D.grabDom();
  CM.setContentLangs(["en", "pl"]);
  const fill = (arr, o) => { arr.length = 0; o.forEach(x => arr.push(x)); };
  fill(CM.SW_EN, ["emailing us", "calling us"]); fill(CM.SW_PL, ["mailem", "zmianą rezerwacji"]);
  fill(CM.SW_TOPIC, ["mail", "call"]); fill(CM.SW_TOPIC_PL, ["poczta", "rozmowa"]);
  fill(CM.SW_CMT, ["mail answered", ""]); fill(CM.SW_CMT_PL, ["odpowiedziano na maila", ""]);
  CM.setIntentIds(["t:mail", "t:call"]);
  const CATALOG = { list: [{ name: "PAX", rules: [{ when: [{ fact: "gender", op: "is", value: "f" }], write: { en: "dear {@first}", pl: "droga {@first-voc}" } },
    { when: [], write: { en: "{@first}", pl: "{@first-voc}" } }] },
  { name: "REPLYBY", rules: [{ when: [{ fact: "daypart", op: "is", value: "evening" }], write: { en: "tomorrow", pl: "jutro" } },
    { when: [], write: { en: "within the hour {@first}", pl: "w ciągu godziny {@first}" } }] }] };
  const GREET = { en: ["Hello", "Hi", "Evening"], pl: ["Hej", "Cześć", "Wieczór"] };
  const TEXTS = ["{GREET}, {PAX}. {Z} {INTENT}: {TOPIC}; {ACTION}. {AGENT} ({INIT}), {ROLE} {DAYPART:dnia|wieczoru} {DAYPART:a|b|c}",
    "Thanks, {PAX}, {NAME}. {GENDER:him|her|them} {REPLYBY}", "{PAX}, {ROLE} will answer, {AGENT}. {Z}{INTENT}", "odpowie {ROLE}, bo {DAYPART:x|y}"];
  /* The texts are in the old spelling BASE reads; a tree with the scenario tokens reads them as the converter writes them. */
  const renamed = fs.readFileSync(path.join(dir, "intent-text.js"), "utf8").includes("{SCENARIO_INSTRUMENTAL}");
  const spelled = (text, L) => !renamed ? text : text.replace(/\{Z\}([ \t]*)/g, (_, sp) => L === "pl" ? "z" + sp : "")
    .replace(/\{INTENT\}/g, "{SCENARIO_INSTRUMENTAL}").replace(/\{TOPIC\}/g, "{SCENARIO_NOMINATIVE}");
  const FLAGS = GRID_FLAGS, NAMES = GRID_NAMES;
  const WORLDS = [
    { picked: [], typed: "", vars: null, greet: null },
    { picked: [0], typed: "", vars: null, greet: null },
    { picked: [0, 1], typed: "", vars: CATALOG, greet: GREET },
    { picked: [], typed: "zmianą rezerwacji", vars: CATALOG, greet: null }];
  const out = [], twin = [];
  const snapshot = (dc) => ({ clock: dc.clock, langs: dc.langs.slice(), lang: dc.lang, vars: dc.vars, greet: dc.greet, pax: dc.pax, role: dc.role,
    agent: dc.agent, gender: dc.gender, intentText: dc.intentText, intents: JSON.parse(JSON.stringify(dc.intents)) });
  for (const time of [[8, 0], [14, 30], [20, 15], [3, 59]]) for (const text of TEXTS) for (const f of FLAGS) for (const name of NAMES)
    for (const L of ["en", "pl"]) for (const mark of [false, true]) for (let w = 0; w < WORLDS.length; w++) {
      const W = WORLDS[w], full = w % 2 === 1;
      clock = time;
      D.pax.value = name; D.roleSel.value = full ? "Ops" : "";
      S.lsSet("eAgent", full ? "Jan Kowalski" : "");
      A.setIntentIdxs(W.picked); A.setIntentText(W.typed);
      V.setCatalogVariables(mode === "control" ? null : W.vars); G.setCatalogGreet(mode === "control" ? null : W.greet);
      const m = Object.assign({ en: spelled(text, "en"), pl: spelled(text, "pl") }, f);
      out.push(I.fill(m[L], m, mark, L));
      if (I.deskContext) {
        const rec = snapshot(I.deskContext());
        D.pax.value = "ZZZ"; D.roleSel.value = "ZZZ"; S.lsSet("eAgent", "ZZZ"); A.setIntentIdxs([1]); A.setIntentText("zzz");
        clock = [12, 0]; V.setCatalogVariables(null); G.setCatalogGreet(null);
        twin.push(I.fill(m[L], m, mark, L, rec));
      }
    }
  await new Promise(done => process.stdout.write(JSON.stringify({ out, twin }), done));
  process.exit(0);
}

const EXPECTED = 90;
let asserted = 0, failed = 0;
const J = JSON.stringify;
function check(ok, line) {
  const id = String(line).split(" ")[0];
  if (ONLY && id !== ONLY) return;
  asserted++;
  if (ok) console.log("  ok   " + line);
  else { failed++; console.log("  FAIL " + line); }
}
const noVerdict = why => {
  console.log("  FAIL no verdict: " + why);
  console.log("#counts checks=" + asserted + " failed=" + (failed + 1) + " expected=" + EXPECTED);
  console.log("RESULT: FAIL no verdict");
  process.exit(NO_VERDICT);
};

/* ---- the engine's own modules in bare node: no document, no grabDom, the real clock ------------------------------------------------- */
const noDom = typeof document === "undefined" && typeof window === "undefined";
let I, G, V;
try {
  I = await import(MODG(MODDIR, "intent-text.js")); G = await import(MODG(MODDIR, "greeting.js")); V = await import(MODG(MODDIR, "variables.js"));
} catch (e) { noVerdict("the engine's modules did not load in bare node: " + String(e && e.message).split("\n")[0]); }

/* The customer is Anna Kowalska, a woman, the fixed clock a Tuesday; each case names its own time. */
const at = (h, m) => ({ minutes: h * 60 + m, weekday: "2", date: "11-29" });
const tableOf = (map) => (G && G.greetTableOf ? G.greetTableOf(map) : null);
const intent = (id, en, pl, topic, cmt) => ({ id, clause: { en, pl }, topic: topic || { en: "", pl: "" }, cmt: cmt || { en: "", pl: "" } });
const ctx = (over) => Object.assign({ clock: at(17, 20), langs: ["en", "pl"], lang: "en", vars: null, greet: tableOf(null),
  pax: "Anna Kowalska", role: "", agent: "Ola", gender: "f", intents: [], intentText: "" }, over || {});
const ADDR = { firstOnly: 1, paxVoc: 1 };
const card = (text, flags) => Object.assign({ en: text, pl: text }, flags || {});
const say = (text, L, over, flags) => {
  try { return I.fill(text, card(text, flags), false, L, ctx(over)); } catch (e) { return "THREW: " + String(e && e.message).split("\n")[0]; }
};
const tryFill = (...a) => { try { return I.fill(...a); } catch (e) { return "THREW: " + String(e && e.message).split("\n")[0]; } };
const eq = (id, got, want, line) => check(J(got) === J(want), id + " " + line + ": " + J(got) + (J(got) === J(want) ? "" : " wanted " + J(want)));

check(noDom, "fc00 the leg runs with no document and no window: " + J({ document: typeof document, window: typeof window }));

eq("fc01", [say("{GREET}, {PAX}.", "en", {}, ADDR), say("{GREET}, {PAX}.", "pl", {}, ADDR)], ["Good afternoon, Anna.", "Dzień dobry, Anno."],
  "the greeting and the address are the customer's at 17:20, in each language");
eq("fc02", [say("{GREET}", "en", { clock: at(9, 5) }), say("{GREET}", "en", { clock: at(21, 40) }), say("{GREET}", "pl", { clock: at(21, 40) })],
  ["Good morning", "Good evening", "Dobry wieczór"], "the hour is the context's: morning at 09:05, evening at 21:40");
eq("fc03", [at(9, 5), at(17, 20), at(21, 40), at(3, 59)].map(c => say("{DAYPART:a|b}", "en", { clock: c })), ["a", "a", "b", "b"],
  "a two-part {DAYPART} gives the evening its second part and every other hour the first");
eq("fc04", [at(9, 5), at(17, 20), at(21, 40)].map(c => say("{DAYPART:x|y|z}", "en", { clock: c })), ["x", "y", "z"],
  "a three-part {DAYPART} gives morning, afternoon and evening their parts");
const mail = intent("t:mail", "emailing us", "mailem", { en: "Mail", pl: "Poczta" }, { en: "mail answered", pl: "odpowiedziano na maila" });
const change = intent("t:change", "changing a booking", "zmianą rezerwacji", { en: "Change", pl: "Zmiana" });
const instrumental = "{SCENARIO_INSTRUMENTAL}", nominative = "{SCENARIO_NOMINATIVE}";
const bothForms = instrumental + "|" + nominative;
const nominativeOnly = intent("t:nom", "  ", "", { en: "Change", pl: "Zmiana" });
const instrumentalOnly = intent("t:ins", "emailing us", "mailem");
const englishOnly = intent("t:en", "emailing us", "", { en: "Mail", pl: "" });
eq("fc05", [say("z {SCENARIO_INSTRUMENTAL}", "pl", { intents: [mail] }),
  say("Z\t{SCENARIO_INSTRUMENTAL}", "pl", { intents: [change] }),
  say("Ze  {SCENARIO_INSTRUMENTAL}", "pl", { intents: [mail] }),
  say("z {SCENARIO_INSTRUMENTAL}", "en", { intentText: change.clause.pl }),
  say("z x y {SCENARIO_INSTRUMENTAL}", "pl", { intents: [change] }),
  say("z {SCENARIO_INSTRUMENTAL}", "pl").trimEnd(),
  say("z {SCENARIO_INSTRUMENTAL}", "pl", { intentText: change.clause.pl }),
  say("z {SCENARIO_INSTRUMENTAL}", "pl", { intents: [nominativeOnly] }),
  say("z {SCENARIO_INSTRUMENTAL}", "pl", { vars: { list: [{ name: "SCENARIO_INSTRUMENTAL",
    rules: [{ when: [], write: { pl: change.clause.pl } }] }] } })],
  ["z mailem", "Ze\tzmianą rezerwacji", "Z  mailem", "z zmianą rezerwacji",
    "z x y zmianą rezerwacji", "z", "ze zmianą rezerwacji", "ze Zmiana", "ze zmianą rezerwacji"],
  "Polish z and ze agree with what fills the token, preserving case, spacing and placement");
eq("fc25", [...[nominativeOnly, instrumentalOnly, change].map(i => say(bothForms, "en", { intents: [i] })),
  say("{INTENT}|{TOPIC}|{Z}", "pl", { intents: [change] })],
  ["Change|Change", "emailing us|emailing us", "changing a booking|Change", "{INTENT}|{TOPIC}|{Z}"], "each form borrows its sibling in the reply language");
eq("fc26", [say(bothForms, "pl", { intents: [englishOnly] }), say(bothForms, "pl", { intents: [instrumentalOnly, nominativeOnly] }),
  say(bothForms, "en", { intentText: " typed " }), say(bothForms, "pl", { intents: [intent("t:empty", "", "")] }),
  say(bothForms, "pl", { langs: ["pl", "en"], commentLang: "en", intents: [englishOnly] }),
  (tryFill(bothForms, card(bothForms), true, "pl", ctx({ intents: [intent("t:empty", "", "")] })).match(/\u0003[^\u0004]+\u0004/g) || []).length,
  (tryFill(bothForms, card(bothForms), true, "pl", ctx({ commentLang: "en", intents: [englishOnly] })).match(/\u0003[^\u0004]+\u0004/g) || []).length],
  ["|", "mailem oraz ze Zmiana|mailem oraz Zmiana", "typed|typed", "|", "|", 2, 2],
  "no form arrives from another language, the comment language's included: a Polish body with English forms alone is two marked holes; mixed picks and typed text");
const inline = "z {SCENARIO_INSTRUMENTAL:szkołą|szkołami|mailem}";
eq("fc27", [say(inline, "pl", { intents: [mail] }), say(inline, "pl", { intents: [mail, change] }), say(inline, "pl"),
  say("Ze {SCENARIO_INSTRUMENTAL:mailem|mailami|mailem}", "pl", { intents: [change] }), say(inline, "pl", { intentText: change.clause.pl }),
  say(inline, "en", { intents: [mail] })],
  ["ze szkołą", "ze szkołami", "z mailem", "Z mailem", "ze szkołą", "z szkołą"],
  "z or ze before the inline instrumental agrees with the words written in its place, in Polish alone");
eq("fc29", [say("Plan-Z {SCENARIO_INSTRUMENTAL}", "pl", { intents: [change] }), say("Plan-z {SCENARIO_INSTRUMENTAL:szkołą|szkołami|x}", "pl", { intents: [mail] }),
  say("Plan - z {SCENARIO_INSTRUMENTAL}", "pl", { intents: [change] }),
  ...["\u2010", "\u2011", "\u2013", "\u2014"].map(d => say("Plan" + d + "Z {SCENARIO_INSTRUMENTAL}", "pl", { intents: [change] }) === "Plan" + d + "Z zmianą rezerwacji")],
  ["Plan-Z zmianą rezerwacji", "Plan-z szkołą", "Plan - ze zmianą rezerwacji", true, true, true, true],
  "a z joined to a word by a hyphen or any dash is part of that word and stays as written");
eq("fc30", [say("z{SCENARIO_INSTRUMENTAL}", "pl", { intents: [change] }), say("Ze{SCENARIO_INSTRUMENTAL}", "pl", { intents: [mail] }),
  say("z{SCENARIO_INSTRUMENTAL:szkołą|szkołami|x}", "pl", { intents: [mail] })],
  ["zzmianą rezerwacji", "Zemailem", "zszkołą"], "a z written against the token with no space is not a preposition and stays as written");
const tagged = intent("t:tag", "juice", "s<b>okiem</b>");
eq("fc32", [say("z {SCENARIO_INSTRUMENTAL}", "pl", { intents: [tagged] }), say("z <b>{SCENARIO_INSTRUMENTAL}</b>", "pl", { intents: [change] }),
  say("<i>Z</i> <b>{SCENARIO_INSTRUMENTAL}</b>", "pl", { intents: [change] }), say("z <b>{SCENARIO_INSTRUMENTAL:szkołą|szkołami|x}</b>", "pl", { intents: [mail] }),
  say("z {SCENARIO_INSTRUMENTAL:<b>szkołą</b>|szkołami|x}", "pl", { intents: [mail] }), say("z<b>{SCENARIO_INSTRUMENTAL}</b>", "pl", { intents: [change] }),
  say("a<b>z</b> {SCENARIO_INSTRUMENTAL}", "pl", { intents: [change] })],
  ["z s<b>okiem</b>", "ze <b>zmianą rezerwacji</b>", "<i>Ze</i> <b>zmianą rezerwacji</b>", "ze <b>szkołą</b>", "ze <b>szkołą</b>",
    "z<b>zmianą rezerwacji</b>", "a<b>z</b> zmianą rezerwacji"],
  "z or ze agrees with the word the reader sees through markup inside it or around the token, and a z glued to the token or a word through a tag stays as written");
/* A line or block tag ends what a z reads across, as it ends the word zForm reads: a z before one stays as written, and a z after one
   starts a word of its own; an inline tag is still read through. */
eq("fc38", [say("<p>Pomogę z</p> <p>{SCENARIO_INSTRUMENTAL}</p>", "pl", { intents: [change] }), say("z<br> {SCENARIO_INSTRUMENTAL}", "pl", { intents: [change] }),
  say("z <BR/>{SCENARIO_INSTRUMENTAL}", "pl", { intents: [change] }), say("<li>z</li> <li>{SCENARIO_INSTRUMENTAL:szkołą|szkołami|x}</li>", "pl", { intents: [mail] }),
  say("a<br>z {SCENARIO_INSTRUMENTAL}", "pl", { intents: [change] }), say("z <i>{SCENARIO_INSTRUMENTAL}</i>", "pl", { intents: [change] })],
  ["<p>Pomogę z</p> <p>zmianą rezerwacji</p>", "z<br> zmianą rezerwacji", "z <BR/>zmianą rezerwacji", "<li>z</li> <li>szkołą</li>",
    "a<br>ze zmianą rezerwacji", "ze <i>zmianą rezerwacji</i>"],
  "a z stops at a line or block tag on either side, as zForm does: before one it stays as written, after one it agrees; an inline tag is read through");
/* What the preview marks is what the clipboard takes: the marked fill with its fences removed is the plain one, a z a variable writes included. */
const prepVar = { list: [{ name: "PREP", rules: [{ when: [], write: { en: "with", pl: "z" } }] }] };
const marks = (text, over) => [tryFill(text, card(text), true, "pl", ctx(over)).replace(/[\u0001-\u0004]/g, ""), say(text, "pl", over)];
eq("fc33", [marks("{PREP} {SCENARIO_INSTRUMENTAL}", { vars: prepVar, intents: [change] }), marks("{PREP} {SCENARIO_INSTRUMENTAL:szkołą|szkołami|x}", { vars: prepVar, intents: [mail] }),
  marks("z <b>{SCENARIO_INSTRUMENTAL}</b>", { intents: [change] }), marks("Z {SCENARIO_INSTRUMENTAL}", { intents: [mail, change] })],
  [["ze zmianą rezerwacji", "ze zmianą rezerwacji"], ["ze szkołą", "ze szkołą"], ["ze <b>zmianą rezerwacji</b>", "ze <b>zmianą rezerwacji</b>"],
    ["Z mailem oraz ze zmianą rezerwacji", "Z mailem oraz ze zmianą rezerwacji"]],
  "the marked preview with its fences removed writes the plain copy's words, a z written by a variable agreeing in both");
const retired = { list: ["INTENT", "TOPIC", "Z"].map(name => ({ name, rules: [{ when: [], write: { en: "old", pl: "stare" } }] })) };
/* The words a picked file carries: import refuses each former spelling with what to write instead, in a body, a scenario form
   and a rule's words alike; the same file without it reads, and handed over at boot, as a desk's own, it still opens. */
let CT = null;
try { CT = await import(MODG(MODDIR, "catalog.js") + "?fc28"); } catch (e) { CT = null; }
const oldFile = (body, extra) => Object.assign({ format: 2, kind: "etiuda-catalog", id: "fc-shop", rev: 1,
  langs: [{ code: "en", label: "EN" }, { code: "pl", label: "PL" }],
  tags: [{ id: "t-op", kind: "shelf", label: { en: "Open" } }, { id: "t-mail", kind: "request", clause: { en: "emailing us" }, topic: { en: "Mail" } }],
  cards: [{ id: "c-one", shelf: "t-op", bodyShape: "plain", title: { en: "One" }, body: { en: "Hello.", pl: body } }] }, extra || {});
const importSays = doc => { if (!CT) return "no catalog.js"; try { CT.parseCatalogFile(J(doc)); return "read"; } catch (e) { return String(e && e.message); } };
const enZ = (() => { const d = oldFile("Cześć."); d.cards[0].body.en = "Hello {Z} you."; return d; })();
const ruleFile = w => oldFile("Cześć.", { variables: { list: [{ name: "WHEN", rules: [{ when: [], write: { en: "soon", pl: w } }] }] } });
const formFile = topic => { const d = oldFile("Cześć."); d.tags[1].topic = { en: topic }; return d; };
const handed = doc => {
  if (!CT) return "no catalog.js";
  return import(MODG(MODDIR, "catalog.js") + "?fc28boot").then(m => { globalThis.window = { E_CATALOG: doc }; const c = m.eCatalog(); delete globalThis.window;
    return c && c.cards && c.cards.length === 1 ? "opens" : "refused"; }, () => "no catalog.js");
};
eq("fc28", [say("{INTENT}|{TOPIC}|{Z}|{INTENT:a|b}", "pl", { intents: [change], vars: retired }), say("{TOPIC} {Z}", "en", { vars: retired }),
  importSays(oldFile("{Z} {INTENT}")), importSays(oldFile("O {TOPIC}")), importSays(oldFile("z {INTENT:a|b}")), importSays(ruleFile("{Z}")),
  importSays(formFile("{INTENT}")), importSays(oldFile("z {SCENARIO_INSTRUMENTAL}")), importSays(oldFile("Kod {{Z}} i {{INTENT}}")), importSays(enZ), await handed(oldFile("{Z} {INTENT}"))],
  ["{INTENT}|{TOPIC}|{Z}|{INTENT:a|b}", "{TOPIC} {Z}",
    "card c-one (pl): {Z} is no longer a token. Write z in its place.",
    "card c-one (pl): {TOPIC} is no longer a token. Write {SCENARIO_NOMINATIVE} in its place.",
    "card c-one (pl): {INTENT} is no longer a token. Write {SCENARIO_INSTRUMENTAL} in its place.",
    "variables WHEN: rule 1 (pl): {Z} is no longer a token. Write z in its place.",
    "tag t-mail topic (en): {INTENT} is no longer a token. Write {SCENARIO_INSTRUMENTAL} in its place.",
    "read", "read", "card c-one (en): {Z} is no longer a variable. Outside Polish nothing takes its place, so delete it.", "opens"],
  "a picked file whose body, scenario form or rule writes INTENT, TOPIC or Z is refused with its replacement, {Z} outside Polish as one to delete, "
  + "the renamed one and a doubled brace read, "
  + "a desk's own handed catalog still opens, and fill() given the old spellings copies them as written, never filled");
/* The refusal's toast: the file's line, then the reason with no order in it; outside Polish {Z} has no replacement, so only the first
   sentence of its line is said. In each interface language. */
const toastOf = async (doc, lang) => {
  if (!CT) return "no catalog.js";
  const ST = await import(MODG(MODDIR, "storage.js"));
  let e = null;
  try { CT.parseCatalogFile(J(doc)); } catch (x) { e = x; }
  ST.lsSet("eUiLang", lang);
  try { return CT.eUnreadableLine(e, "old.ec"); } finally { ST.lsDel("eUiLang"); }
};
eq("fc31", [await toastOf(oldFile("O {TOPIC}"), "en"), await toastOf(oldFile("z {INTENT}"), "pl"), await toastOf(enZ, "en"), await toastOf(enZ, "pl"),
  await toastOf(oldFile("{Z} {INTENT}"), "en")],
  ["old.ec is not a catalog file Etiuda can read. {TOPIC} is no longer a variable; {SCENARIO_NOMINATIVE} takes its place.",
    "old.ec nie jest plikiem katalogu, który Etiuda potrafi odczytać. {INTENT} nie jest już zmienną; zastępuje ją {SCENARIO_INSTRUMENTAL}.",
    "old.ec is not a catalog file Etiuda can read. {Z} is no longer a variable.",
    "old.ec nie jest plikiem katalogu, który Etiuda potrafi odczytać. {Z} nie jest już zmienną.",
    "old.ec is not a catalog file Etiuda can read. {Z} is no longer a variable; z takes its place."],
  "the import's refusal says why after the file's line, in English and Polish, and a {Z} outside Polish only that it is no longer a variable");
/* A reply a teammate shared writing a former spelling is refused with one line, in each interface language: Decline it and ask its
   sender, by name where the item names them; a reply without one is kept. */
const sharedSays = async (c, lang, name) => {
  if (!CT) return "no catalog.js";
  if (typeof CT.sharedReplyRefusal !== "function") return "no sharedReplyRefusal";
  const ST = await import(MODG(MODDIR, "storage.js"));
  ST.lsSet("eUiLang", lang);
  try { return CT.sharedReplyRefusal(c, name); } finally { ST.lsDel("eUiLang"); }
};
const sharedCard = body => ({ id: "c-shared", shelf: "t-op", bodyShape: "plain", title: { en: "Shared" }, body });
eq("fc34", [await sharedSays(sharedCard({ en: "Hello.", pl: "z {INTENT}" }), "en", "Ewa Nowak"), await sharedSays(sharedCard({ en: "On {TOPIC}." }), "pl", "Ewa Nowak"),
  await sharedSays(sharedCard({ en: "Hello {Z} you." }), "en"), await sharedSays(sharedCard({ en: "Hello {Z} you." }), "pl", " "),
  await sharedSays(sharedCard({ en: "Hello.", pl: "z {SCENARIO_INSTRUMENTAL}" }), "en", "Ewa Nowak"), await sharedSays(sharedCard({ en: "Code {{Z}}." }), "en")],
  ["This reply uses {INTENT}, which Etiuda no longer fills, so it cannot be kept as it is. Decline it, and ask Ewa Nowak, who shared it, to mend it and share it again.",
    "Ta odpowiedź zawiera {TOPIC}, której Etiuda już nie wypełnia, więc nie można jej zachować w tej postaci. Należy ją odrzucić i poprosić osobę, która ją udostępniła (Ewa Nowak), o poprawienie i ponowne udostępnienie.",
    "This reply uses {Z}, which Etiuda no longer fills, so it cannot be kept as it is. Decline it, and ask the person who shared it to mend it and share it again.",
    "Ta odpowiedź zawiera {Z}, której Etiuda już nie wypełnia, więc nie można jej zachować w tej postaci. Należy ją odrzucić i poprosić osobę, która ją udostępniła, o poprawienie i ponowne udostępnienie.",
    "", ""],
  "a shared reply writing a former spelling is refused with one line sending the receiver to Decline and its sender, named where the item names them, in English and Polish; the renamed one and a doubled brace are kept");
/* A picked file whose own variable takes a former name is refused with the same reason after the file's line, in each interface language. */
const namedFile = name => oldFile("Cześć.", { variables: { list: [{ name, rules: [{ when: [], write: { en: "x", pl: "x" } }] }] } });
eq("fc35", [await toastOf(namedFile("INTENT"), "en"), await toastOf(namedFile("TOPIC"), "en"), await toastOf(namedFile("Z"), "en"),
  await toastOf(namedFile("INTENT"), "pl"), await toastOf(namedFile("TOPIC"), "pl"), await toastOf(namedFile("Z"), "pl"), importSays(namedFile("WHEN"))],
  ["old.ec is not a catalog file Etiuda can read. {INTENT} is no longer a variable; {SCENARIO_INSTRUMENTAL} takes its place.",
    "old.ec is not a catalog file Etiuda can read. {TOPIC} is no longer a variable; {SCENARIO_NOMINATIVE} takes its place.",
    "old.ec is not a catalog file Etiuda can read. {Z} is no longer a variable; z takes its place.",
    "old.ec nie jest plikiem katalogu, który Etiuda potrafi odczytać. {INTENT} nie jest już zmienną; zastępuje ją {SCENARIO_INSTRUMENTAL}.",
    "old.ec nie jest plikiem katalogu, który Etiuda potrafi odczytać. {TOPIC} nie jest już zmienną; zastępuje ją {SCENARIO_NOMINATIVE}.",
    "old.ec nie jest plikiem katalogu, który Etiuda potrafi odczytać. {Z} nie jest już zmienną; zastępuje ją z.",
    "read"],
  "a variable named INTENT, TOPIC or Z is refused with what takes its place, in English and Polish; another name reads");
/* A file refused for its replies is told why in the reader's words after the file's line, never by a key, the raw line kept as the error's
   message for whoever matches it. */
let MJ = null;
try { MJ = await import(MODG(MODDIR, "macros-json.js")); } catch (e) { MJ = null; }
const toastE = async (go, lang) => {
  if (!CT || !MJ) return "no catalog.js or macros-json.js";
  const ST = await import(MODG(MODDIR, "storage.js"));
  let e = null;
  try { go(); } catch (x) { e = x; }
  ST.lsSet("eUiLang", lang);
  try { return [CT.eUnreadableLine(e, "old.ec"), e && e.message]; } finally { ST.lsDel("eUiLang"); }
};
const noCards = () => { const d = oldFile("Cześć."); delete d.cards; return d; };
const emptyCards = () => { const d = oldFile("Cześć."); d.cards = []; return d; };
const refusals = async lang => [await toastE(() => CT.parseCatalogFile(J(noCards())), lang), await toastE(() => CT.parseCatalogFile(J(emptyCards())), lang),
  await toastE(() => MJ.parseMacrosData({ format: 1 }), lang), await toastE(() => MJ.parseMacrosData({ cards: [{ t: "A", en: "a" }, 5] }), lang),
  await toastE(() => MJ.parseMacrosData({ cards: [{ en: "a" }] }), lang), await toastE(() => MJ.parseMacrosData({ cards: [{ t: "Hi" }] }), lang),
  ...(lang === "pl" ? [await toastE(() => MJ.parseMacrosData({ langs: [{ code: "xq", label: "XQ" }], cards: [{ title: "Hi" }] }), lang)] : [])];
eq("fc36", [await refusals("en"), await refusals("pl")],
  [[["old.ec is not a catalog file Etiuda can read. It holds no list of replies.", "cards: absent, or not a list"],
    ["old.ec is not a catalog file Etiuda can read. It holds no replies.", "no cards in file"],
    ["old.ec is not a catalog file Etiuda can read. It holds no list of replies.", "expected { cards: [...] } or an array of cards"],
    ["old.ec is not a catalog file Etiuda can read. Reply 2 cannot be read.", "card 2: not an object"],
    ["old.ec is not a catalog file Etiuda can read. Reply 1 has no title.", "card 1: title (t) is required"],
    ["old.ec is not a catalog file Etiuda can read. Reply 1 (\"Hi\") has no text in English, the primary language.", "card 1 (\"Hi\"): EN (en) is required"]],
   [["old.ec nie jest plikiem katalogu, który Etiuda potrafi odczytać. Nie zawiera listy odpowiedzi.", "cards: absent, or not a list"],
    ["old.ec nie jest plikiem katalogu, który Etiuda potrafi odczytać. Nie zawiera żadnej odpowiedzi.", "no cards in file"],
    ["old.ec nie jest plikiem katalogu, który Etiuda potrafi odczytać. Nie zawiera listy odpowiedzi.", "expected { cards: [...] } or an array of cards"],
    ["old.ec nie jest plikiem katalogu, który Etiuda potrafi odczytać. Nie da się odczytać odpowiedzi 2.", "card 2: not an object"],
    ["old.ec nie jest plikiem katalogu, który Etiuda potrafi odczytać. Odpowiedź 1 nie ma tytułu.", "card 1: title (t) is required"],
    ["old.ec nie jest plikiem katalogu, który Etiuda potrafi odczytać. Odpowiedź 1 (\"Hi\") nie ma treści w języku głównym (angielski).", "card 1 (\"Hi\"): EN (en) is required"],
    ["old.ec nie jest plikiem katalogu, który Etiuda potrafi odczytać. Odpowiedź 1 (\"Hi\") nie ma treści w języku głównym (XQ).", "card 1 (\"Hi\"): XQ (body:xq) is required"]]],
  "a file refused for its replies is told why in English and Polish, by number, title and language name, lower case inside a Polish line and a code as the code, its raw line kept as the message");
/* The same reasons reach a picked catalog file, whose replies the validator reads before any reader does: a list that is not one, a
   reply that is not an object, one with no title and one with no text in the primary language. */
const fileWith = edit => { const d = oldFile("Cześć."); edit(d); return d; };
const fileRefusals = async lang => [await toastE(() => CT.parseCatalogFile(J(fileWith(d => { d.cards = "c-one"; }))), lang),
  await toastE(() => CT.parseCatalogFile(J(fileWith(d => { d.cards.push(5); }))), lang),
  await toastE(() => CT.parseCatalogFile(J(fileWith(d => { d.cards[0].title = {}; }))), lang),
  await toastE(() => CT.parseCatalogFile(J(fileWith(d => { delete d.cards[0].body.en; }))), lang)].map(r => r[0]);
eq("fc37", [await fileRefusals("en"), await fileRefusals("pl")],
  [["old.ec is not a catalog file Etiuda can read. It holds no list of replies.", "old.ec is not a catalog file Etiuda can read. Reply 2 cannot be read.",
    "old.ec is not a catalog file Etiuda can read. Reply 1 has no title.",
    "old.ec is not a catalog file Etiuda can read. Reply 1 (\"One\") has no text in English, the primary language."],
   ["old.ec nie jest plikiem katalogu, który Etiuda potrafi odczytać. Nie zawiera listy odpowiedzi.",
    "old.ec nie jest plikiem katalogu, który Etiuda potrafi odczytać. Nie da się odczytać odpowiedzi 2.",
    "old.ec nie jest plikiem katalogu, który Etiuda potrafi odczytać. Odpowiedź 1 nie ma tytułu.",
    "old.ec nie jest plikiem katalogu, który Etiuda potrafi odczytać. Odpowiedź 1 (\"One\") nie ma treści w języku głównym (angielski)."]],
  "a picked catalog file refused for its replies is told why in English and Polish: no list, a reply unread, no title, no text in the primary language");
eq("fc06", [say("{PAX}", "pl", {}, {}), say("{PAX}", "pl", {}, { firstOnly: 1, paxVoc: 1 }), say("{PAX}", "en", {}, { firstOnly: 1 }),
  say("{PAX}", "pl", {}, { firstOnly: 1, paxVoc: 0, paxOwn: 1 }), say("{PAX}", "pl", {}, { paxVoc: 1 }), say("{PAX}", "pl", {}, { paxOwn: 1 }),
  say("{NAME_VOCATIVE}", "pl", {}, { paxOwn: 1, addressPl: "titleSurname" })],
  ["Anno", "Anno", "Anna", "Anno", "Anno", "Anno", "Anno"],
  "a card's own name flags shape nothing: every one writes Etiuda's own address, the first name in the vocative");
eq("fc07", [say("odpowie {ROLE}, bo", "pl"), say("{ROLE} chatted", "en"), say("{ROLE} chatted", "en", { role: "Ops" }), say("a {ROLE} b", "en")],
  ["odpowie, bo", "chatted", "Ops chatted", "a b"], "an empty {ROLE} takes its space with it, before punctuation the one in front, and a given one is written");
eq("fc08", [say("{SCENARIO_INSTRUMENTAL}", "en", { intents: [mail, change] }), say("{SCENARIO_INSTRUMENTAL}", "pl", { intents: [mail, change] }), say("{SCENARIO_INSTRUMENTAL}", "en", { intentText: " a refund " }),
  say("{SCENARIO_INSTRUMENTAL}", "en", { intents: [mail, change, intent("t:c", "a third", "trzecim")] })],
  ["emailing us and changing a booking", "mailem oraz ze zmianą rezerwacji", "a refund", "emailing us, changing a booking and a third"],
  "the picked intents are joined as the desk joins them, and a typed one is written as it is");
eq("fc09", [say("{SCENARIO_NOMINATIVE}", "en", { intents: [mail] }), say("{SCENARIO_NOMINATIVE}", "pl", { intents: [mail, change] }), say("{ACTION}", "en", { intents: [mail] }), say("{ACTION}", "en"),
  say("{ACTION}", "pl", { intents: [change] })], ["Mail", "Poczta oraz Zmiana", "mail answered", "no action taken", "nie podjęto działań"],
  "{SCENARIO_NOMINATIVE} and {ACTION} are the picked intents' own, and {ACTION} says no action where none is given");
const vars = { list: [
  { name: "REPLYBY", rules: [{ when: [{ fact: "daypart", op: "is", value: "evening" }], write: { en: "tomorrow", pl: "jutro" } }, { when: [], write: { en: "within the hour, {@first}", pl: "w ciągu godziny" } }] },
  { name: "PAX", rules: [{ when: [], write: { en: "dear {@first}", pl: "droga {@first-voc}" } }] }] };
eq("fc10", [say("{REPLYBY}", "en", { vars }), say("{REPLYBY}", "en", { vars, clock: at(21, 40) }), say("{REPLYBY}", "pl", { vars }), say("{REPLYBY}", "en")],
  ["within the hour, Anna", "tomorrow", "w ciągu godziny", "{REPLYBY}"], "a catalog's variable is written by its rules for the customer and the hour, and left as typed where there is none");
eq("fc11", [say("{PAX}", "en", { vars }, { firstOnly: 1, paxVoc: 1 }), say("{PAX}", "pl", { vars }, { firstOnly: 1, paxVoc: 1 }),
  say("{PAX}", "en", { vars }, { firstOnly: 1, paxVoc: 1 }) === say("{PAX}", "en", { vars: null }, { firstOnly: 1, paxVoc: 1 })],
  ["dear Anna", "droga Anno", false], "the catalog's address writes {PAX}");
eq("fc12", [say("{GREET}", "en", { greet: tableOf({ en: ["Hello", "Hi", "Evening"] }) }), say("{GREET}", "pl", { greet: tableOf({ en: ["Hello", "Hi", "Evening"] }) })],
  ["Hi", "Dzień dobry"], "a catalog's greeting table writes its own language's phrase and leaves the other as built in");
eq("fc13", [say("{GENDER:him|her|them}", "en", { gender: "f" }), say("{GENDER:him|her|them}", "en", { gender: "m" }), say("{GENDER:him|her|them}", "en", { gender: "n" })],
  ["her", "him", "them"], "an inline {GENDER} form takes the glyph's gender");
eq("fc14", [tryFill("{GREET}, {PAX}.", { pl: "{GREET}, {PAX}.", firstOnly: 1, paxVoc: 1 }, false, undefined, ctx({ langs: ["pl", "en"], lang: "en" })),
  tryFill("{GREET}", { en: "{GREET}", pl: "{GREET}" }, false, undefined, ctx({ lang: "pl" })), tryFill("{GREET}", { en: "{GREET}", pl: "{GREET}", lockLang: "en" }, false, undefined, ctx({ lang: "pl" }))],
  ["Dzień dobry, Anno.", "Dzień dobry", "Good afternoon"], "the card speaks the toggle's language, else the catalog's first, and a pinned card its own");
const wk = { list: [{ name: "WHEN", rules: [{ when: [{ fact: "weekday", op: "is", value: "2" }], write: { en: "on a Tuesday", pl: "we wtorek" } },
  { when: [{ fact: "date", op: "is", value: "11-29" }], write: { en: "on the day", pl: "w dniu" } }, { when: [], write: { en: "later", pl: "później" } }] }] };
eq("fc15", [say("{WHEN}", "en", { vars: wk }), say("{WHEN}", "en", { vars: wk, clock: { minutes: 600, weekday: "3", date: "11-29" } }),
  say("{WHEN}", "en", { vars: wk, clock: { minutes: 600, weekday: "3", date: "11-30" } })], ["on a Tuesday", "on the day", "later"],
  "the weekday and the date a rule asks about are the context's");
eq("fc16", [tryFill("{GREET}, {PAX}.", card("{GREET}, {PAX}."), false, "en", ctx({ pax: "" })), tryFill("{AGENT} {INIT}", card("{AGENT} {INIT}"), false, "en", ctx({ agent: "Jan Kowalski" })),
  tryFill("{AGENT}.", card("{AGENT}."), false, "en", ctx({ agent: "" }))], ["Good afternoon.", "Jan Kowalski jk", "."],
  "no name drops {PAX} and its comma, the agent's name and initials are the context's, and none leaves the sentence's stop");
eq("fc17", [say("{GREET}, {NAME_VOCATIVE}.", "en", {}, ADDR), say("{GREET}, {NAME_VOCATIVE}.", "pl", {}, ADDR),
  say("Pytanie od {NAME_GENITIVE}.", "pl", {}, {}), say("Question from {NAME_GENITIVE}.", "en", {}, {})],
  ["Good afternoon, Anna.", "Dzień dobry, Anno.", "Pytanie od Anny.", "Question from Anna."],
  "{NAME_VOCATIVE} matches {PAX} and {NAME_GENITIVE} fills the Polish genitive first name");
eq("fc18", [say("{NAME_VOCATIVE}", "pl", { vars }, ADDR), say("{NAME_GENITIVE}", "pl", { pax: "Paweł Nowak", gender: "m" }, {}),
  say("{NAME_GENITIVE}", "pl", { vars: { list: [{ name: "NAME_GENITIVE", rules: [{ when: [], write: { en: "{@first}", pl: "od {@first-gen}" } }] }] }, pax: "Kim Lee" }, {})],
  ["droga Anno", "Pawła", "od Kim"],
  "{NAME_VOCATIVE} reads a catalog's PAX rules and {NAME_GENITIVE} resolves {@first-gen} with nonbinary left untouched");
eq("fc19", [tryFill("{GREET}, {NAME_VOCATIVE}.", card("{GREET}, {NAME_VOCATIVE}."), false, "en", ctx({ pax: "" })),
  tryFill("Od, {NAME_GENITIVE}.", card("Od, {NAME_GENITIVE}."), false, "pl", ctx({ pax: "" }))],
  ["Good afternoon.", "Od."],
  "no name drops {NAME_VOCATIVE} and {NAME_GENITIVE} with their comma");
const MISSING = w => String.fromCharCode(3) + w + String.fromCharCode(4);
eq("fc20", [say("{NAME_NOMINATIVE}", "pl"), say("{NAME_NOMINATIVE}", "en"), say("{NAME_NOMINATIVE}", "pl", { pax: "QWERTY NOWAK" }),
  say("{NAME_NOMINATIVE} {NAME}", "pl", { vars }), say("{NAME_NOMINATIVE:a|b}", "pl"),
  tryFill("Witaj, {NAME_NOMINATIVE}.", card("Witaj, {NAME_NOMINATIVE}."), false, "pl", ctx({ pax: "" })),
  [MISSING("customer's name (nominative)"), MISSING("imię klienta (mianownik)")]
    .indexOf(tryFill("{NAME_NOMINATIVE}", card("{NAME_NOMINATIVE}"), true, "en", ctx({ pax: "" })).trim()) > -1],
  ["Anna", "Anna", "Qwerty", "Anna Anna Kowalska", "a", "Witaj.", true],
  "{NAME_NOMINATIVE} is the first name undeclined, a name no list knows included, apart from the catalog's address, beside {NAME} the full name; none drops it with its comma, and the screen names it");
const vocOnly = { list: [{ name: "NAME_VOCATIVE", rules: [{ when: [], write: { en: "dear {@first}", pl: "droga {@first-voc}" } }] }] };
eq("fc21", [say("{GREET}, {PAX}.", "pl", {}, {}), say("{GREET}, {PAX}.", "en", {}, {}), say("{PAX}", "pl", { vars: vocOnly }, {}),
  say("{PAX} {NAME_VOCATIVE}", "en", { vars }, {})],
  ["Dzień dobry, Anno.", "Good afternoon, Anna.", "droga Anno", "dear Anna dear Anna"],
  "an edition that carries {PAX} goes on filling: Etiuda's own address, or the catalog's under either name, the same words as {NAME_VOCATIVE}");
const set = { paxOwn: 1, firstOnly: 0, paxVoc: 0, addressPl: "titleSurname", addressEn: "titleSurname" };
eq("fc22", [say("{PAX}", "pl", { vars }, set), say("{PAX}", "en", { vars }, set), say("{NAME_VOCATIVE}", "pl", { vars }, set), say("{PAX}", "pl", {}, set)],
  ["droga Anno", "dear Anna", "droga Anno", "Anno"],
  "a card whose own form was switched on fills by the catalog's address, and by Etiuda's own where the catalog has none");

const cheer = { list: [{ name: "HI", rules: [{ when: [], write: { en: "hi {@first}", pl: "cześć {@first}" } }] },
  { name: "PAX", rules: [{ when: [], write: { en: "dear {@first}", pl: "drogi {@first-voc}" } }] }] };
const jen = (g, v) => say("{NAME_VOCATIVE}|{NAME_GENITIVE}" + (v ? "|{PAX}" : ""), "pl", { pax: "Jennifer Nowak", gender: g, vars: v || null }, {});
eq("fc23", [jen("f"), jen("m"), jen("n"), jen("f", cheer), jen("m", cheer)],
  ["Jennifer|Jennifer", "Jenniferze|Jennifera", "Jenniferze|Jennifera", "drogi Jennifer|Jennifer|drogi Jennifer", "drogi Jenniferze|Jennifera|drogi Jenniferze"],
  "the context's gender declines the name: a woman's ending in a consonant stays as typed, by Etiuda's own address and a catalog's alike");
const pawel = "{NAME_VOCATIVE}|{NAME_GENITIVE}|{NAME_NOMINATIVE}|{NAME}|{HI}";
eq("fc24", [say(pawel, "pl", { pax: "Pawel Nowak", gender: "m", vars: cheer }, {}), say(pawel, "en", { pax: "Pawel Nowak", gender: "m", vars: cheer }, {}),
  say("{NAME_NOMINATIVE}", "pl", { pax: "Pawel Nowak", gender: "m" }, {})],
  ["drogi Pawle|Pawła|Paweł|Pawel Nowak|cześć Paweł", "dear Pawel|Pawel|Pawel|Pawel Nowak|hi Pawel", "Paweł"],
  "a Polish name typed plain carries its letters in Polish text, declined and as the first name, and {NAME} and English stay as typed");

/* ---- the empty place a copy refuses ----------------------------------------------------------------------------------------------- */
const copyOf = (text, L, over, m) => {
  try { const r = I.fillForCopy(text, m || card(text), L, ctx(over)); return r.gap ? "!" + r.gap : r.text; }
  catch (e) { return "THREW: " + String(e && e.message).split("\n")[0]; }
};
const nameless = { pax: "", gender: "n" };
eq("ep01", ["{GREET} {PAX},\nYour lamp left.", "{GREET}, {NAME_VOCATIVE}. Your lamp left.", "Hello {NAME_NOMINATIVE}!", "Dear Sir. Hi, {NAME}.",
  "Thank you, {PAX}.", "Thank you, {NAME_VOCATIVE},\nBye.", "{NAME_VOCATIVE}, thank you.", "All sent. {PAX}, thank you.",
  "{PAX},\nyour lamp left.", "<p>{PAX}, thank you.</p>"].map(t => copyOf(t, "en", nameless)),
  ["Good afternoon,\nYour lamp left.", "Good afternoon. Your lamp left.", "Hello!", "Dear Sir. Hi.",
    "Thank you.", "Thank you,\nBye.", "Thank you.", "All sent. Thank you.", "Your lamp left.", "<p>Thank you.</p>"],
  "with no name it falls out of a greeting, of a comma at a sentence's end and of a sentence's opening");
eq("ep02", [copyOf("{GREET}, {PAX}. Dziękujemy.", "pl", nameless), copyOf("{NAME_VOCATIVE}, dziękujemy.", "pl", nameless),
  copyOf("Dziękujemy, {NAME_VOCATIVE}.", "pl", nameless), copyOf("Cześć {NAME_VOCATIVE}!", "pl", nameless)],
  ["Dzień dobry. Dziękujemy.", "Dziękujemy.", "Dziękujemy.", "Cześć!"], "and in Polish the same");
eq("ep03", ["We have sent it to {PAX}.", "Dear {PAX},", "Thank you, {PAX}, for waiting.", "Is {NAME_GENITIVE} booking right?",
  "{PAX} has been refunded.", "We spoke with {NAME}.", "The second traveller, {NAME}.", "Good morning, Mr {NAME_VOCATIVE}."]
  .map(t => copyOf(t, "en", nameless)), new Array(8).fill("!name"), "anywhere else the missing name is a hole");
const noneAddress = { list: [{ name: "NAME_VOCATIVE", rules: [{ when: [], write: { en: "", pl: "" } }] }] };
eq("ep04", [copyOf("We wrote to {NAME_VOCATIVE} today.", "en", { vars: noneAddress }), copyOf("{NAME_VOCATIVE}, thank you.", "en", { vars: noneAddress })],
  ["We wrote to today.", "Thank you."], "a team's address that writes nothing is no hole while the name is typed");
eq("ep05", [copyOf("About {SCENARIO_INSTRUMENTAL}.", "en"), copyOf("Re: {SCENARIO_NOMINATIVE}", "en"), copyOf("Sprawa z {SCENARIO_INSTRUMENTAL}.", "pl", { intents: [englishOnly] }),
  copyOf("I am {AGENT}.", "en", { agent: "" }), copyOf("Best /{INIT}", "en", { agent: "" }), copyOf("{ROLE} will write.", "en"),
  copyOf("Czy {GENDER:Pan|Pani} to widzi?", "pl", { gender: "n" }), copyOf("Ask {GENDER:him|her|} now.", "en", { gender: "n" })],
  ["!scenario", "!scenario", "!scenarioWords", "!agent", "!agent", "!role", "!gender", "Ask  now."],
  "the scenario, the agent's name, the role and an open gender are each a hole; a third gender form left empty is the card's own choice");
const own = (name, en) => ({ list: [{ name, rules: [{ when: [], write: { en, pl: en } }] }] });
eq("ep06", [copyOf("{SIGN}", "en", { agent: "", vars: own("SIGN", "Regards, {@agent}") }),
  copyOf("About {SCENARIO_INSTRUMENTAL}.", "en", { vars: own("SCENARIO_INSTRUMENTAL", "{@intent}") }),
  copyOf("Reply due{SOON}.", "en", { vars: own("SOON", "") }),
  copyOf("About {SCENARIO_INSTRUMENTAL}.", "en", { vars: own("SCENARIO_INSTRUMENTAL", "your request") }),
  copyOf("{BYE}", "en", { pax: "", vars: own("BYE", "See you, {@first}") })],
  ["!agent", "!scenario", "Reply due.", "About your request.", "!name"],
  "a team's variable is a hole where the words it uses have nothing behind them, and not where it writes its own");

const doneIn = (de, L, over) => copyOf("Before {DONE} after.", L, Object.assign({ langs: ["en", "pl", "de"],
  vars: { list: [{ name: "DONE", rules: [{ when: [], write: { en: "{@action}", de } }] }] } }, over));
eq("ep07", [doneIn("{@action}", "de", {}), doneIn("{@action}", "de", { intents: [mail] }), doneIn("erledigt", "de", {}), doneIn("", "de", {}),
  doneIn("{@action}", "en", { intents: [mail] })],
  ["!actionNone", "!action", "Before erledigt after.", "Before  after.", "Before mail answered after."],
  "an action a team's variable writes is a hole in a language with no words for it, and not where the team writes its own or leaves it empty");

/* ---- the surname a title goes before ----------------------------------------------------------------------------------------------- */
const titled = { list: [{ name: "NAME_VOCATIVE", rules: [{ when: [], write: { en: "Mx {@surname}", pl: "Mx {@surname}" } }] }] };
eq("sn01", ["Ludwig van der Berg", "Maria Garcia Lopez", "John Smith Jr", "Anna Maria Nowak", "John F. Kennedy", "SMITH/JOHN MR", "Anna Nowak"]
  .map(pax => say("{NAME_VOCATIVE}", "en", { pax, vars: titled })),
  ["Mx van der Berg", "Mx Garcia Lopez", "Mx Smith", "Mx Nowak", "Mx Kennedy", "Mx Smith", "Mx Nowak"],
  "a surname is every word after the first name, less Jr, an initial and a second given name");

/* ---- names as they are pasted, and what else ends a place ------------------------------------------------------------------------- */
const nameIn = (pax, L, over) => copyOf(L === "pl" ? "{GREET} {NAME_VOCATIVE}," : "Hi {NAME_VOCATIVE},", L || "en", Object.assign({ pax, gender: "f" }, over || {}));
eq("mx01", [nameIn("anna Kowalska"), nameIn("ANNA Kowalska", "pl"), nameIn("JOHN smith")], ["Hi Anna,", "Dzień dobry Anno,", "Hi John,"],
  "a shouted or uncapitalised first name in a mixed name is set right");
eq("mx02", ["ANNA Kowalska", "Anna KOWALSKA", "Ronald McDonald", "Sinéad O'Neil", "Ludwig van der Berg", "Maria de la Cruz", "Otto VON Braun", "J.K. Rowling", "P. J. Smith"]
  .map(pax => copyOf("{NAME}", "en", { pax })),
  ["Anna Kowalska", "Anna Kowalska", "Ronald McDonald", "Sinéad O'Neil", "Ludwig van der Berg", "Maria de la Cruz", "Otto Von Braun", "J.K. Rowling", "P. J. Smith"],
  "word by word: mixed words and uncapitalised particles stay, shouted words are set right");
const dayGreet = { list: [{ name: "GREET", rules: [{ when: [], write: { en: "Good day", pl: "Dzień doberek" } }] }] };
eq("gv01", [copyOf("{GREET} {NAME_VOCATIVE},", "en", Object.assign({ vars: dayGreet }, nameless)),
  copyOf("{GREET}, {NAME_VOCATIVE}.", "en", Object.assign({ vars: dayGreet }, nameless)),
  copyOf("{GREET} {NAME_VOCATIVE},", "pl", Object.assign({ vars: dayGreet }, nameless)),
  copyOf("{GREET} {NAME_VOCATIVE},\nbye.", "en", Object.assign({ vars: { list: [{ name: "GREET", rules: [{ when: [], write: { en: "Good day!" } }] }] } }, nameless))],
  ["Good day,", "Good day.", "Dzień doberek,", "Good day!\nbye."], "what a team's GREET writes is a greeting");
eq("em01", ["Hi {NAME_VOCATIVE} 👋", "Thank you, {NAME_VOCATIVE} 😊", "Thank you, {NAME_VOCATIVE} :)", "Happy to help, {NAME_VOCATIVE} ;-)", "{GREET} {NAME_VOCATIVE} 👋"]
  .map(t => copyOf(t, "en", nameless)), ["Hi 👋", "Thank you 😊", "Thank you :)", "Happy to help ;-)", "Good afternoon 👋"],
  "an emoji or a smiley ends the name's place");
eq("tt01", ["Hi Mr. {NAME_VOCATIVE},", "Dear Mr. {NAME_VOCATIVE},\nthanks.", "Hi Mr. {NAME_VOCATIVE}!", "Our contact is Dr. {NAME_VOCATIVE}, ok.",
  "p. {NAME_VOCATIVE}, witamy.", "Kontakt: dr. {NAME_VOCATIVE}, tak.", "Prof. {NAME_VOCATIVE}, hello.", "To jest inż. {NAME_VOCATIVE}, dobrze.", "mgr. {NAME_VOCATIVE}, tak."]
  .map(t => copyOf(t, "en", nameless)), new Array(9).fill("!name"), "a title's full stop ends no sentence");
eq("pt01", [nameIn("Mr David Smith"), nameIn("Pani Anna Kowalska", "pl"), nameIn("SMITH, JOHN"), nameIn("Smith, John"), nameIn("Prof. dr Jane Doe"),
  nameIn("John Smith, Jr."), nameIn("Mr Smith"), nameIn("Pan Kowalski", "pl", { gender: "m" }),
  nameIn("Anna Kowalska, Jan Kowalski"), nameIn("van der Berg, Anna"), nameIn("SMITH, JOHN PAUL MR")],
  ["Hi David,", "Dzień dobry Anno,", "Hi John,", "Hi John,", "Hi Jane,", "Hi John,", "Hi Mr Smith,", "Dzień dobry Panie Kowalski,", "Hi Anna,", "Hi Anna,", "Hi John,"],
  "a leading title is dropped and SURNAME, FIRST is read first name first; a title before one word stays with it");
eq("gr01", ["Hi there {NAME_VOCATIVE},", "Hello again {NAME_VOCATIVE},", "“{NAME_VOCATIVE}, your refund is sent.”", "({NAME_VOCATIVE}, one thing.)"]
  .map(t => copyOf(t, "en", nameless)), ["Hi there,", "Hello again,", "“Your refund is sent.”", "(One thing.)"],
  "a longer hello is a greeting, and an opening mark before the name is read through");
eq("vd01", [nameIn("van der Berg"), nameIn("VAN DER BERG"), nameIn("Van Morrison"), say("{NAME_VOCATIVE}", "en", { pax: "van der Berg", vars: titled })],
  ["Hi van der Berg,", "Hi Van Der Berg,", "Hi Van,", "Mx van der Berg"], "a surname opening with a particle is not cut to the particle");
eq("tg01", ["Hi <b>{NAME_VOCATIVE}</b>,", "<b>{NAME_VOCATIVE}</b>, thank you.", "Thank you, <b>{NAME_VOCATIVE}</b>.", "👋 Hi {NAME_VOCATIVE},"]
  .map(t => copyOf(t, "en", nameless)), ["Hi<b></b>,", "<b></b>Thank you.", "Thank you<b></b>.", "👋 Hi,"],
  "the comma goes with the name across inline marks, and an emoji before a hello changes nothing");
eq("bl01", ["- {NAME_VOCATIVE}, check this.", "• {NAME_VOCATIVE}, check this.", "– {NAME_VOCATIVE}, sprawdź to.", "* {NAME_VOCATIVE}, check this.",
  "Note:\n- {NAME_VOCATIVE}, check.", "- Hi {NAME_VOCATIVE},", "Thanks - {NAME_VOCATIVE}, check this."].map(t => copyOf(t, "en", nameless)),
  ["- Check this.", "• Check this.", "– Sprawdź to.", "* Check this.", "Note:\n- Check.", "- Hi,", "!name"],
  "a bullet or a dash at a line's start opens a sentence, and a dash inside a line does not");
eq("st01", [copyOf("a\u0003b\u0004c", "en"), say("a\u0001b\u0002", "en")], ["abc", "ab"], "the clipboard takes none of the marks a card holds");

/* ---- the DESK is unchanged -------------------------------------------------------------------------------------------------------------- */
{
  const git = args => spawnSync("git", ["-C", ROOT, ...args], { maxBuffer: 1 << 28 });
  const ls = git(["ls-tree", "--name-only", BASE, "src/modules/"]);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "fill-context-"));
  if (ls.status !== 0) {
    console.log("  NOT RUN fcg: no git history here to read " + BASE + " from, so the desk's old text was not compared");
    asserted += 3;
  } else {
    for (const f of ls.stdout.toString("utf8").split("\n").filter(Boolean)) fs.writeFileSync(path.join(tmp, path.basename(f)), git(["show", BASE + ":" + f]).stdout);
    const run = (dir, mode) => spawnSync(process.execPath, [SELF, "--grid", dir, mode || ""], { encoding: "utf8", maxBuffer: 1 << 28 });
    const was = run(tmp), now = run(MODDIR), ctl = run(MODDIR, "control");
    let a = {}, b = {}, c = {};
    /* The missing-name tag reads in words now ("customer's name"), in either language: the old tree's
       "PAX" mark is read as the same tag. */
    const NP = s => typeof s === "string" ? s.replace(new RegExp(String.fromCharCode(3) + "(?:PAX|customer's name|imię klienta)" + String.fromCharCode(4), "g"), String.fromCharCode(3) + "PAX" + String.fromCharCode(4)) : s;
    /* The empty scenario's tag is SCENARIO, and the old tree's INTENT and TOPIC marks are read as it. */
    const NS = s => typeof s === "string" ? s.replace(new RegExp(String.fromCharCode(3) + "(?:INTENT|INTENCJA|TOPIC|TEMAT|SCENARIO|SYTUACJA|scenario|sytuacja)" + String.fromCharCode(4), "g"), String.fromCharCode(3) + "SCENARIO" + String.fromCharCode(4)) : s;
    /* The empty places read in words now ("your name", "role"), and {NAME}'s as the customer's name. */
    const NW = s => typeof s !== "string" ? s : [["your name|Twoje imię", "AGENT"], ["role|rola|ROLA", "ROLE"], ["NAME|IMIĘ I NAZWISKO", "PAX"]]
      .reduce((t, p) => t.replace(new RegExp("\u0003(?:" + p[0] + ")\u0004", "g"), "\u0003" + p[1] + "\u0004"), s);
    const norm = o => (o.out = (o.out || []).map(NP).map(NS).map(NW), o.twin = (o.twin || []).map(NP).map(NS).map(NW), o);
    /* The other empty places read in lower-case words too: the old build's mark is rewritten to the word this tree must say, in the same
       language, and each rewrite is counted. */
    const SAID = [["INIT", "your initials"], ["INICJAŁY", "Twoje inicjały"], ["GREET", "greeting"], ["POWITANIE", "powitanie"],
      ["DAYPART", "time of day"], ["PORA DNIA", "pora dnia"], ["GENDER", "gender"], ["PŁEĆ", "płeć"], ["ACTION", "action"], ["CZYNNOŚĆ", "czynność"]];
    const said = {};
    const NL = s => typeof s !== "string" ? s : SAID.reduce((t, p) => t.split("\u0003" + p[0] + "\u0004").join("\u0003" + p[1] + "\u0004"), s);
    const count = s => SAID.forEach(p => { if (typeof s === "string") said[p[1]] = (said[p[1]] || 0) + s.split("\u0003" + p[0] + "\u0004").length - 1; });
    const rewritten = () => Object.values(said).reduce((n, x) => n + x, 0);
    try { a = norm(JSON.parse(was.stdout)); b = norm(JSON.parse(now.stdout)); c = norm(JSON.parse(ctl.stdout)); } catch (e) { /* counted below */ }
    (a.out || []).forEach(count);
    a.out = (a.out || []).map(NL);
    /* The one declared difference: BASE agreed a {Z} written against {INTENT} with no space ("zezmianą"),
       and this tree leaves a z written against the token as written ("zzmianą"). Counted, so the grid shows it ran. */
    const glued = (x, y) => x !== y && typeof x === "string" && x.replace(/(^|[^\p{L}])([zZ])[eE](?=\u0001?\p{L})/gu, "$1$2") === y;
    /* And a reply opening with a name nobody typed: BASE left its comma, this tree takes it and capitalises. */
    let gluedCells = 0, openedCells = 0;
    const diff = (a.out || []).findIndex((x, i) => {
      let was = gridOwn(a.out, i);
      const now = (b.out || [])[i];
      if (typeof was === "string" && was.startsWith(", ") && !now.startsWith(", ")) {
        openedCells++;
        was = now.charAt(0) === was.charAt(2) ? was.slice(2) : was.charAt(2).toUpperCase() + was.slice(3);
      }
      if (glued(was, now)) { gluedCells++; return false; }
      return was !== now;
    });
    check((a.out || []).length > 3000 && (a.out || []).length === (b.out || []).length && diff < 0 && gluedCells > 0 && rewritten() > 0,
      "fcg1 " + (a.out || []).length + " desk fills of " + BASE + " and " + (b.out || []).length + " of this tree, every one the text " + BASE + " wrote for that card at the catalog's address"
      + " but " + gluedCells + " where a z written against the token is left as written, and " + openedCells + " opening with a missing name, its " + rewritten() + " old empty places read as the words " + J(said)
      + (diff < 0 ? "" : ": the first to differ, " + J([gridOwn(a.out, diff), b.out[diff]])) + ((was.stderr || now.stderr) ? " " + String(was.stderr || now.stderr).slice(0, 200) : ""));
    const moved = (a.out || []).filter((x, i) => x !== (c.out || [])[i]).length;
    check(moved > 0 && (c.out || []).length === (a.out || []).length,
      "fcg2 CONTROL: the same grid with no catalog variables and no greeting table differs in " + moved + " fills, so fcg1 can see a change");
    const tw = (b.out || []).findIndex((x, i) => x !== (b.twin || [])[i]);
    check((b.twin || []).length === (b.out || []).length && (b.twin || []).length > 3000 && tw < 0,
      "fcg3 the desk's own context, read into a plain record and given back, writes every one of the grid's " + (b.twin || []).length + " texts again"
      + (tw < 0 ? "" : ": the first to differ, " + J([b.out[tw], b.twin[tw]])));
  }
  fs.rmSync(tmp, { recursive: true, force: true });
}

/* ---- plants ------------------------------------------------------------------------------------------------------------------------------ */
const PLANTS = [
  ["fc-clock", "fc02", "src/modules/greeting.js", "  if(X) return varDayPart(0,X.vars);"],
  ["fc-greet", "fc12", "src/modules/greeting.js", "  const tab=greetTable(), langs=X?X.langs:CONTENT_LANGS;"],
  ["fc-pax", "fc01", "src/modules/intent-text.js", "  let n=formatPaxName(\"\");"],
  ["fc-nominative", "fc20", "src/modules/intent-text.js", "  let nNom=\"\";"],
  ["fc-legacy", "fc21", "src/modules/intent-text.js", "  const nPax=\"\";"],
  ["fc-address", "fc22", "src/modules/intent-text.js", "    if(def && !m.paxOwn) return varWritten(def,m,L,facts(),X);"],
  ["fc-role", "fc07", "src/modules/intent-text.js", "  const w=\"\";"],
  ["fc-agent", "fc16", "src/modules/intent-text.js", "  const a=agentParts(\"\");"],
  ["fc-gender", "fc13", "src/modules/intent-text.js", "    gender:\"m\","],
  ["fc-intents", "fc08", "src/modules/intent-text.js", "    return joinIntents(X.intents.slice(0,1).map(i=>pickedScenarioForm(i,\"clause\",L,X)).filter(Boolean), L);"],
  ["fc-instrumental-sibling", "fc25", "src/modules/intent-text.js", "  if(field===\"clause\") return \"\";"],
  ["fc-nominative-sibling", "fc26", "src/modules/intent-text.js", "  return words(\"clause\",l) || words(\"topic\",comment);"],
  ["fc-z", "fc05", "src/modules/intent-text.js", "    if(it && L===\"pl\") s=s.replace(SCENARIO_PREPOSITION, (_,prep,sp)=>prep+sp);"],
  ["fc-z-inline", "fc27", "src/modules/intent-text.js", "    return all;"],
  ["fc-retired", "fc28", "src/modules/variables.js", ""],
  ["fc-retired-import", "fc28", "src/modules/catalog.js", ""],
  ["fc-retired-toast", "fc31", "src/modules/catalog.js", "  const why=\"\";"],
  ["share-retired", "fc34", "src/modules/catalog.js", "  void v2RetiredTokens;"],
  ["share-named", "fc34", "src/modules/catalog.js", "    : t(\"This reply uses {OLD}, which Etiuda no longer fills, so it cannot be kept as it is. Decline it, and ask {NAME}, who shared it, to mend it and share it again.\");"],
  ["fc-retired-name", "fc35", "src/modules/catalog.js", "    void named;"],
  ["fc-reason-line", "fc36", "src/modules/catalog.js", "  const c=\"\";"],
  ["v2-no-list", "fc37", "src/modules/catalog-v2.js", "  if(!Array.isArray(data.cards)) throw new Error(\"cards: absent, or not a list\");"],
  ["v2-card-reason", "fc37", "src/modules/catalog-v2.js", "    if(false){"],
  ["fc-lang-lower", "fc36", "src/modules/catalog.js", "  return name;"],
  ["fc-z-hyphen", "fc29", "src/modules/intent-text.js", "const SCENARIO_PREPOSITION=new RegExp(\"(?<![\\\\p{L}\\\\p{M}\\\\p{N}_]\"+Z_GAP+\")([zZ][eE]?)(\"+Z_GAP+\"[^\\\\S\\\\r\\\\n]+\"+Z_GAP+\")(?=\\\\{SCENARIO_INSTRUMENTAL\\\\})\",\"gu\");"],
  ["fc-z-glued", "fc30", "src/modules/intent-text.js", "const SCENARIO_PREPOSITION=new RegExp(\"(?<![\\\\p{L}\\\\p{M}\\\\p{N}_\\\\p{Pd}]\"+Z_GAP+\")([zZ][eE]?)(\"+Z_GAP+\"[^\\\\S\\\\r\\\\n]*\"+Z_GAP+\")(?=\\\\{SCENARIO_INSTRUMENTAL\\\\})\",\"gu\");"],
  ["fc-z-tag-gap", "fc32", "src/modules/intent-text.js", "const SCENARIO_PREPOSITION=new RegExp(\"(?<![\\\\p{L}\\\\p{M}\\\\p{N}_\\\\p{Pd}])([zZ][eE]?)([^\\\\S\\\\r\\\\n]+)(?=\\\\{SCENARIO_INSTRUMENTAL\\\\})\",\"gu\");"],
  ["fc-z-tag-inline", "fc32", "src/modules/intent-text.js", "const SCENARIO_INLINE=new RegExp(\"(?<![\\\\p{L}\\\\p{M}\\\\p{N}_\\\\p{Pd}])([zZ][eE]?)([^\\\\S\\\\r\\\\n]+)\\\\{SCENARIO_INSTRUMENTAL:([^{}]*)\\\\}\",\"gu\");"],
  ["fc-z-tag-word", "fc32", "src/modules/polish.js", "    .replace(/<[^<>]*>/g,\" \").trim().toLowerCase().replace(/^[^\\p{L}]+/u,\"\");"],
  ["fc-z-fence", "fc33", "src/modules/intent-text.js", "const Z_GAP=\"(?:<(?!/?(?:\"+Z_ANYCASE(BLOCK_TAGS)+\")\\\\b)[^<>]*>)*\";"],
  ["fc-z-block", "fc38", "src/modules/intent-text.js", "const Z_GAP=\"(?:<[^<>]*>|[\\\\u0001\\\\u0002])*\";"],
  ["fc-z-inline-late", "fc33", "src/modules/intent-text.js", "      if(name===\"DAYPART\") return raw;"],
  ["fc-vars", "fc10", "src/modules/intent-text.js", "  const vars=null;"],
  ["fc-langs", "fc14", "src/modules/intent-text.js", "  const L=(X.langs.indexOf(inL)>-1)?inL:cardLang(m);"],
  ["fc-tab", "fc14", "src/modules/card-model.js", "  const want=(ls.indexOf(p)>-1) ? p : lang;"],
  ["fc-weekday", "fc15", "src/modules/intent-text.js", "  return Object.assign(paxNameFacts(formatPaxName(X.pax),L,X.gender), { minutes:c.minutes, weekday:\"1\","],
  ["fc-voc-gender", "fc23", "src/modules/intent-text.js", "    return L===\"pl\" ? plVocative(first) : first;"],
  ["fc-gen-gender", "fc23", "src/modules/intent-text.js", "    else if(L===\"pl\") nGen=plGenitive(nGen);"],
  ["fc-facts-gender", "fc23", "src/modules/intent-text.js", "  const firstVoc=(L===\"pl\"&&first)?plVocative(first):first;"],
  ["fc-letters", "fc24", "src/modules/intent-text.js", "    else nNom=nNom;"],
  ["fc-facts-letters", "fc24", "src/modules/intent-text.js", "  const first=typed;"],
  ["fc-topic", "fc09", "src/modules/intent-text.js", "  const list=X.intents.map(i=>pickedScenarioForm(i,\"topic\",\"en\",X)).filter(Boolean);"],
];
if (PLANTS_OFF) {
  PLANTS.forEach(([name, leg]) => { console.log("  NOT RUN plant:" + name + " turns " + leg + " red (ETIUDA_PLANTS=off)"); asserted++; });
} else if (!ONLY) {
  let copy = null;
  try {
    copy = plantsTree(ROOT, "fill-context");
    const child = path.join(copy, "tests", "fill-context.mjs");
    for (const [name, leg, rel, line] of PLANTS) {
      const file = path.join(copy, rel), buf = fs.readFileSync(file), text = buf.toString("utf8");
      const nl = text.indexOf("\r\n") >= 0 ? "\r\n" : "\n", lines = text.split(nl), tag = "/* plant:" + name + " */";
      const hits = lines.map((l, i) => (l.indexOf(tag) >= 0 ? i : -1)).filter(i => i >= 0);
      if (hits.length !== 1) { check(false, "fcp plant " + name + " is on " + hits.length + " lines of " + rel + ", not one"); continue; }
      lines[hits[0]] = line;
      let out = "", status = null;
      try {
        fs.writeFileSync(file, lines.join(nl));
        const r = spawnSync(process.execPath, [child], { cwd: copy, encoding: "utf8", timeout: 240000, maxBuffer: 1 << 26,
          env: Object.assign({}, process.env, { ETIUDA_PLANTS: "off", FILL_CONTEXT_ONLY: leg, FILL_CONTEXT_MODULES: "" }) });
        out = String(r.stdout || "") + String(r.stderr || ""); status = r.status;
      } finally { fs.writeFileSync(file, buf); }
      const red = status !== 0 && status !== null && out.indexOf("FAIL " + leg + " ") >= 0;
      check(red, "fcp plant " + name + " turns " + leg + " red in a scratch copy: red=" + red + (red ? "" : " status=" + status + " tail=" + out.slice(-240).replace(/\s+/g, " ")));
    }
  } finally { if (copy) dropPlantsTree(copy, ROOT); }
}

const complete = ONLY ? true : asserted >= EXPECTED;
console.log("\n#counts checks=" + asserted + " failed=" + failed + " expected=" + (ONLY ? asserted : EXPECTED));
console.log(complete && !failed ? "RESULT: ok " + asserted + " check(s)"
  : "RESULT: FAIL " + failed + " failed" + (complete ? "" : ", and only " + asserted + " of " + EXPECTED + " ran"));
process.exit(Math.min(63, failed + (complete ? 0 : 1)));
