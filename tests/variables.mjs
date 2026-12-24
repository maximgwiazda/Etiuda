/* The catalog's variables, the gender read from a name and the glyph that corrects it, the address
 * a card's own name flags no longer change, the three names and {NAME}, in bare node over the real src/modules.
 *
 *   node tests/variables.mjs     exit code is the number of failed checks, capped at 63; 78 where no
 *                                verdict was reached
 *
 * THE ORACLES. A rule is read through variables.js's own evaluator against facts set here; a card is
 * read as the text fill() gives the clipboard or the screen. The glyph is read as its accessible name
 * and state, which is what a screen reader hears; how it LOOKS is the owner's to judge on the desk.
 *
 * THE OLD TEXT. Section 9 fills one grid of cards, names, flags, languages, intents and hours twice: with
 * this tree's fill() and with the fill() of BASE, the engine before variables, read out of git. A
 * catalog without variables must copy exactly what BASE copied for the same card at Etiuda's own
 * address, the first name in the vocative, whatever name flags it carries. Without git the section is
 * not run and the file says so.
 *
 * NO CONTENT. Every card, name and rule below is invented here.
 */
process.removeAllListeners("warning");
process.on("warning", () => {});

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { pathToFileURL, fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const BASE = "e3fe06b";
const NO_VERDICT = 78;
/* The grid's name flags, and how far apart two cells differing only in them stand: the loops inside the flags are the six names,
   the two languages, mark and none, and the two worlds. GRID_OWN is the cell BASE filled at Etiuda's own address. */
const GRID_FLAGS = [{}, { firstOnly: 1 }, { firstOnly: 1, paxVoc: 0 }, { paxVoc: 1 }, { firstOnly: 1, paxVoc: 1 }, { paxVoc: 0 }];
const GRID_STRIDE = 6 * 2 * 2 * 2, GRID_OWN = 1;
const gridOwn = (arr, i) => arr[i - (Math.floor(i / GRID_STRIDE) % GRID_FLAGS.length - GRID_OWN) * GRID_STRIDE];

/* ---- the grid, run as a child against a modules folder: prints the fills as JSON -------------- */
if (process.argv[2] === "--grid") {
  const dir = process.argv[3], withVars = process.argv[4] === "vars";
  const MODG = n => pathToFileURL(path.join(dir, n)).href;
  const boxes = new Map();
  globalThis.window = globalThis.window || { innerWidth: 1280, innerHeight: 800 };
  globalThis.document = {
    querySelector: sel => { if (!boxes.has(sel)) boxes.set(sel, { value: "" }); return boxes.get(sel); },
    createElement: () => ({ getContext: () => ({}) }), createRange: () => ({})
  };
  const RealDate = Date;
  let clock = [8, 0];
  globalThis.Date = class extends RealDate {
    constructor(...a) { if (a.length) super(...a); else { super(2026, 9, 6, clock[0], clock[1]); } }
    static now() { return new RealDate(2026, 9, 6, clock[0], clock[1]).getTime(); }
  };
  const D = await import(MODG("dom.js")), S = await import(MODG("storage.js"));
  const A = await import(MODG("app-state.js")), I = await import(MODG("intent-text.js"));
  D.grabDom();
  if (withVars) {
    const V = await import(MODG("variables.js"));
    V.setCatalogVariables({ list: [{ name: "PAX", rules: V.varAddressRules("titleFirst", "titleSurname") }] });
  }
  const TEXTS = ["{GREET}, {PAX}. {Z} {INTENT}: {TOPIC}; {ACTION}. {AGENT} ({INIT}), {ROLE} {DAYPART:dnia|wieczoru} {DAYPART:a|b|c}",
    "Thanks, {PAX}", "{PAX}, {ROLE} will answer, {AGENT}."];
  /* The texts are in the old spelling BASE reads; a tree with the scenario tokens reads them as the converter writes them. */
  const renamed = fs.readFileSync(path.join(dir, "intent-text.js"), "utf8").includes("{SCENARIO_INSTRUMENTAL}");
  const spelled = (text, L) => !renamed ? text : text.replace(/\{Z\}([ \t]*)/g, (_, sp) => L === "pl" ? "z" + sp : "")
    .replace(/\{INTENT\}/g, "{SCENARIO_INSTRUMENTAL}").replace(/\{TOPIC\}/g, "{SCENARIO_NOMINATIVE}");
  const FLAGS = GRID_FLAGS;
  const NAMES = ["", "anna kowalska", "KUBA NOWAK", "Grzesiek", "Mary-Jane Smith", "Kim"];
  const out = [];
  for (const time of [[8, 0], [14, 30], [20, 15], [3, 59]]) for (const text of TEXTS) for (const f of FLAGS)
    for (const name of NAMES) for (const L of ["en", "pl"]) for (const mark of [false, true]) for (const full of [false, true]) {
      clock = time;
      D.pax.value = name; D.roleSel.value = full ? "Ops" : "";
      S.lsSet("eAgent", full ? "Jan Kowalski" : "");
      A.setIntentIdxs([]); A.setIntentText(full ? "zmianą rezerwacji" : "");
      const m = Object.assign({ en: spelled(text, "en"), pl: spelled(text, "pl") }, f);
      out.push(I.fill(m[L], m, mark, L));
    }
  /* A pipe is written asynchronously off Windows, so an exit straight after the write cuts the JSON short: exit on its callback. */
  await new Promise(done => process.stdout.write(JSON.stringify(out), done));
  process.exit(0);
}

const MOD = n => pathToFileURL(path.join(ROOT, "src", "modules", n)).href;
const EXPECTED = 109;
let asserted = 0, failed = 0;
function check(ok, line) {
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

/* ---- the world fill() and the glyph read --------------------------------------------------- */
class Drum {
  constructor() { this.attrs = {}; this.dataset = {}; this.title = ""; this.track = { innerHTML: "", classList: { remove() {}, add() {} } };
    const cls = new Set(); this.classList = { toggle: (c, on) => { if (on) cls.add(c); else cls.delete(c); }, contains: c => cls.has(c) };
    this.listeners = {}; }
  querySelector(s) { return s === ".gd-track" ? this.track : null; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return this.attrs[k]; }
  addEventListener(k, f) { this.listeners[k] = f; }
  get offsetWidth() { return 0; }
}
const drum = new Drum();
const boxes = new Map([["#genderDrum", drum]]);
globalThis.window = globalThis.window || { innerWidth: 1280, innerHeight: 800 };
globalThis.document = {
  querySelector: sel => { if (!boxes.has(sel)) boxes.set(sel, { value: "" }); return boxes.get(sel); },
  querySelectorAll: () => [],
  createElement: () => ({ getContext: () => ({}) }), createRange: () => ({})
};
const RealDate = Date;
let clock = [10, 0, 2026, 9, 6];
globalThis.Date = class extends RealDate {
  constructor(...a) { if (a.length) super(...a); else super(clock[2], clock[3], clock[4], clock[0], clock[1]); }
  static now() { return new RealDate(clock[2], clock[3], clock[4], clock[0], clock[1]).getTime(); }
};

let D, S, A, I, V, G, F, C2, R, HK;
try {
  D = await import(MOD("dom.js")); S = await import(MOD("storage.js")); A = await import(MOD("app-state.js"));
  I = await import(MOD("intent-text.js")); V = await import(MOD("variables.js"));
  G = await import(MOD("gender-drum.js")); F = await import(MOD("card-fields.js"));
  C2 = await import(MOD("catalog-v2.js")); R = await import(MOD("rail-list.js"));
  HK = await import(MOD("hooks.js"));
  D.grabDom();
  S.lsSet("eUiLang", "en");
} catch (e) { noVerdict("the engine's modules did not load in bare node: " + String(e && e.message).split("\n")[0]); }
const world = (o) => {
  D.pax.value = o.name || ""; D.roleSel.value = o.role || "";
  S.lsSet("eAgent", o.agent || "");
  A.setIntentIdxs([]); A.setIntentText(o.intent || "");
  clock = o.clock || [10, 0, 2026, 9, 6];
};

try {
  /* ---- 1. every kind of condition, each comparison held and not held ------------------------- */
  const facts = { minutes: 17 * 60 + 20, weekday: "2", date: "10-06", daypart: "afternoon", lang: "pl",
    name: "Anna Kowalska", first: "Anna", gender: "f", intentIds: ["t-late", "t-gift"], intentSet: true, intents: 2,
    topic: "", agent: "Ola", role: "Tadek" };
  const H = (fact, op, value) => V.condHolds(value === undefined ? { fact, op } : { fact, op, value }, facts);
  const pairs = [
    ["time before", H("time", "before", "18:00"), H("time", "before", "17:20")],
    ["time after", H("time", "after", "17:20"), H("time", "after", "17:21")],
    ["weekday is", H("weekday", "is", 2), H("weekday", "is", 3)],
    ["weekday is not", H("weekday", "isnot", 3), H("weekday", "isnot", 2)],
    ["weekday is one of", H("weekday", "oneof", [6, 7, 2]), H("weekday", "oneof", [6, 7])],
    ["date is", H("date", "is", "10-06"), H("date", "is", "12-24")],
    ["date is not", H("date", "isnot", "12-24"), H("date", "isnot", "10-06")],
    ["date before", H("date", "before", "10-07"), H("date", "before", "10-06")],
    ["date after", H("date", "after", "10-05"), H("date", "after", "10-06")],
    ["time of day is", H("daypart", "is", "afternoon"), H("daypart", "is", "evening")],
    ["time of day is not", H("daypart", "isnot", "morning"), H("daypart", "isnot", "afternoon")],
    ["time of day is one of", H("daypart", "oneof", ["morning", "afternoon"]), H("daypart", "oneof", ["evening"])],
    ["language is", H("lang", "is", "pl"), H("lang", "is", "en")],
    ["language is one of", H("lang", "oneof", ["en", "pl"]), H("lang", "oneof", ["de"])],
    ["full name is, any case", H("name", "is", "anna kowalska"), H("name", "is", "Anna")],
    ["first name is not", H("first", "isnot", "Kuba"), H("first", "isnot", "ANNA")],
    ["first name is one of", H("first", "oneof", ["Ola", "Anna"]), H("first", "oneof", ["Ola"])],
    ["agent is set", H("agent", "set"), H("topic", "set")],
    ["topic is not set", H("topic", "unset"), H("agent", "unset")],
    ["gender is", H("gender", "is", "f"), H("gender", "is", "m")],
    ["gender is not", H("gender", "isnot", "n"), H("gender", "isnot", "f")],
    ["gender is one of", H("gender", "oneof", ["n", "f"]), H("gender", "oneof", ["m", "n"])],
    ["intent is", H("intent", "is", "t-gift"), H("intent", "is", "t-other")],
    ["intent is not", H("intent", "isnot", "t-other"), H("intent", "isnot", "t-late")],
    ["intent is one of", H("intent", "oneof", ["t-x", "t-late"]), H("intent", "oneof", ["t-x"])],
    ["intent is set", H("intent", "set"), H("intent", "unset")],
    ["number of intents is", H("intents", "is", 2), H("intents", "is", 1)],
    ["number of intents is more than", H("intents", "more", 1), H("intents", "more", 2)],
    ["number of intents is less than", H("intents", "less", 3), H("intents", "less", 2)],
    ["role is", H("role", "is", "tadek"), H("role", "is", "Zosia")],
  ];
  pairs.forEach(([n, yes, no]) => check(yes === true && no === false, "1 " + n + ": holds " + yes + ", and its opposite case " + no));
  check(H("weather", "is", "x") === false && H("time", "is", "17:20") === false && H("time", "before", "25:00") === false,
    "1 a fact or a comparison this build does not know, and a malformed hour, never hold");

  /* ---- 2. rules: the first that fits writes, joined by and or by or, Otherwise last ------------ */
  const def = { name: "REPLYBY", rules: [
    { name: "Courier", when: [{ fact: "intent", op: "oneof", value: ["t-late", "t-back"] }, { fact: "daypart", op: "is", value: "morning" }],
      write: { en: "as soon as the courier answers", pl: "gdy kurier odpowie" } },
    { name: "Weekend", join: "or", when: [{ fact: "weekday", op: "is", value: 6 }, { fact: "weekday", op: "is", value: 7 }, { fact: "intents", op: "more", value: 1 }],
      write: { en: "on Monday", pl: "w poniedziałek" } },
    { when: [], write: { en: "within the hour, {@first}", pl: "w ciągu godziny, {@first-voc}" } }] };
  check(V.varRuleAt(def, facts) === 1, "2a an and whose second condition fails falls through, and an or holds on its third condition: rule " + V.varRuleAt(def, facts));
  const f2 = Object.assign({}, facts, { intents: 0, intentIds: [] , firstVoc: "Anno", first: "Anna" });
  const r2 = V.varResolve(def, f2, "pl", "en");
  check(r2.rule === 2 && r2.text === "w ciągu godziny, Anno", "2b nothing else fits, so Otherwise writes, its desk words filled: " + JSON.stringify(r2));
  check(V.varResolve(def, f2, "de", "en").text === "within the hour, Anna", "2c a language the rule does not write falls back to the primary's words");
  check(V.varRuleAt({ rules: [{ when: [{ fact: "gender", op: "is", value: "m" }], write: {} }] }, facts) === -1,
    "2d a definition with no rule that holds writes nothing rather than guessing");

  /* ---- 3. the inline form ------------------------------------------------------------------ */
  const gdef = V.varBuiltin("GENDER");
  const pick = (g, parts) => V.varInlinePick("GENDER", gdef, parts, Object.assign({}, facts, { gender: g }));
  check(pick("m", ["otrzymał Pan", "otrzymała Pani", "otrzymali Państwo"]) === "otrzymał Pan"
    && pick("f", ["otrzymał Pan", "otrzymała Pani", "otrzymali Państwo"]) === "otrzymała Pani"
    && pick("n", ["otrzymał Pan", "otrzymała Pani", "otrzymali Państwo"]) === "otrzymali Państwo",
    "3a {GENDER:a|b|c} takes the male, female and nonbinary words in that order");
  check(pick("n", ["otrzymał Pan", "otrzymała Pani"]) === "" && pick("f", ["otrzymał Pan"]) === "otrzymał Pan",
    "3b a nonbinary customer given no words is left to the agent; any other missing rule takes the first");
  check(V.varInlinePick("REPLYBY", def, ["a", "b", "c"], facts) === "b", "3c a team's variable inline gives the card's own word to the rule that holds");

  /* ---- 4. the hours a catalog moves --------------------------------------------------------- */
  check(V.varDayPart(17 * 60 + 30) === 1 && V.varDayPart(18 * 60) === 2 && V.varDayPart(3 * 60 + 59) === 2 && V.varDayPart(4 * 60) === 0,
    "4a Etiuda's own hours: afternoon until 18:00, the evening runs on to 04:00");
  check(V.varDayPart(17 * 60 + 30, { hours: { morning: "05:00", afternoon: "12:00", evening: "17:00" } }) === 2
    && V.varDayPart(4 * 60 + 30, { hours: { morning: "05:00", afternoon: "12:00", evening: "17:00" } }) === 2,
    "4b a catalog's evening from 17:00 makes 17:30 evening, and a morning from 05:00 leaves 04:30 in the night");

  /* ---- 5. a gender read from a first name ---------------------------------------------------- */
  const want = { "Anna": "f", "Kuba": "m", "Kim": "n", "": "n", "Józef": "m", "Mary-Jane": "f", "Jerzy": "m",
    "Noemi": "f", "Nikola": "f", "Tomasz": "m", "Grzesiek": "m", "ola": "f", "Jean-Pierre": "m", "Zoe": "f" };
  const got = {}; Object.keys(want).forEach(n => { got[n] = V.nameGender(n, "pl"); });
  check(JSON.stringify(got) === JSON.stringify(want), "5 the reading: -a female, a consonant male, the listed exceptions and nonbinary where the name leaves it open: " + JSON.stringify(got));

  /* ---- 6. the glyph: three states, read and by hand, and a new name read afresh ---------------- */
  const said = () => [drum.dataset.g, drum.attrs["aria-valuetext"], drum.title, drum.classList.contains("gd-hand")];
  world({ name: "" }); G.syncGenderGlyph();
  check(JSON.stringify(said()) === JSON.stringify(["n", "nonbinary, until a name is typed",
    "Gender, nonbinary while the name leaves it open. A click or the wheel changes it.", false]),
    "6a an empty box rests on nonbinary, read: " + JSON.stringify(said()));
  world({ name: "Anna Kowalska" }); G.syncGenderGlyph();
  check(said()[0] === "f" && said()[1] === "female, read from the name" && !said()[3], "6b Anna reads female, grey: " + JSON.stringify(said()));
  world({ name: "Kim Lee" }); G.syncGenderGlyph();
  check(said()[0] === "n" && said()[1] === "nonbinary, as the name leaves it open", "6c Kim reads nonbinary, the name leaving it open");
  world({ name: "Tomasz Nowak" }); G.syncGenderGlyph();
  check(said()[0] === "m" && said()[1] === "male, read from the name", "6d Tomasz reads male");
  const T = await import(MOD("gender-turn.js"));
  let renders = 0;
  HK.hooks.render = () => { renders++; };
  const turns = [];
  for (let i = 0; i < 3; i++) { T.stepGender(1); turns.push(said()[0] + ":" + said()[1]); }
  check(JSON.stringify(turns) === JSON.stringify(["f:female, set by hand", "n:nonbinary, set by hand", "m:male, set by hand"])
    && drum.classList.contains("gd-hand") && drum.title === "Gender, set by hand. A new name is read afresh." && renders === 3,
    "6e a click turns one notch, male to female to nonbinary and round, each set by hand: " + JSON.stringify(turns));
  T.stepGender(-1);
  check(said()[0] === "n", "6f the wheel the other way turns back a notch");
  D.pax.value = "Tomasz Kowalski"; G.syncGenderGlyph();
  check(said()[0] === "n" && said()[3], "6g the same first name with another surname keeps the hand's setting");
  D.pax.value = "Anna Nowak"; G.syncGenderGlyph();
  check(said()[0] === "f" && !said()[3], "6h another first name is read afresh, and the hand's setting is gone");
  G.setHandGender("m"); const snap = G.getHandGender(); G.putHandGender(null); const cleared = G.custGender().v;
  G.putHandGender(snap);
  check(snap && snap.v === "m" && snap.first === "anna" && cleared === "f" && G.custGender().hand,
    "6i a tab keeps its own setting: taken, cleared, and given back: " + JSON.stringify(snap));
  G.putHandGender(null);

  /* ---- 7. {NAME}, and {GENDER} in a card ----------------------------------------------------- */
  world({ name: "anna  maria kowalska" });
  const card = t => ({ en: t, pl: t });
  check(I.fill("Note: {NAME} wrote.", card("x"), false, "en") === "Note: Anna Maria Kowalska wrote.", "7a {NAME} writes the full name, tidied");
  world({ name: "" });
  const missMark = I.fill("Note: {NAME} wrote.", card("x"), true, "en");
  check(I.fill("Note: {NAME} wrote.", card("x"), false, "en") === "Note:  wrote." && missMark.indexOf(I.FILL_M_A + "customer's name" + I.FILL_M_B) > -1,
    "7b with no name it writes nothing to the clipboard and its marker on screen");
  world({ name: "Sasza Nowak" });
  const gt = "Czy {GENDER:otrzymał Pan|otrzymała Pani|otrzymali Państwo} wiadomość?";
  const kubaRead = I.fill(gt, card(gt), false, "pl");
  G.setHandGender("m");
  const kubaHand = I.fill(gt, card(gt), false, "pl");
  G.putHandGender(null);
  check(kubaRead === "Czy otrzymali Państwo wiadomość?" && kubaHand === "Czy otrzymał Pan wiadomość?",
    "7c Sasza is a name that leaves it open, and the glyph set to male puts the card right: " + JSON.stringify([kubaRead, kubaHand]));
  const keyRead = R.cardFillKey(card(gt)); G.setHandGender("m"); const keyHand = R.cardFillKey(card(gt)); G.putHandGender(null);
  check(keyRead !== keyHand && keyRead !== "", "7d the card's signature moves with the glyph, so the list redraws it");

  /* ---- 8. the team's address, which a card's own name flags no longer change ------------------- */
  V.setCatalogVariables({ list: [{ name: "PAX", rules: V.varAddressRules("titleFirst", "titleSurname") }] });
  const both = Object.assign(card("Dzień dobry, {PAX}."), { firstOnly: 1 });
  world({ name: "Anna Kowalska" });
  const annaPl = I.fill("Dzień dobry, {PAX}.", both, false, "pl"), annaEn = I.fill("Hello, {PAX}.", both, false, "en");
  world({ name: "Kim Lee" });
  const kimPl = I.fill("Dzień dobry, {PAX}.", both, false, "pl"), kimEn = I.fill("Hello, {PAX}.", both, false, "en");
  world({ name: "Kuba" }); G.setHandGender("m");
  const kubaPl = I.fill("Dzień dobry, {PAX}.", both, false, "pl");
  G.putHandGender(null);
  check(annaPl === "Dzień dobry, Pani Anno." && annaEn === "Hello, Ms Kowalska." && kimPl === "Dzień dobry, Kim."
    && kimEn === "Hello, Mx Lee." && kubaPl === "Dzień dobry, Panie Kubo.",
    "8a the team's address follows the gender: " + JSON.stringify([annaPl, annaEn, kimPl, kimEn, kubaPl]));
  world({ name: "Anna Kowalska" });
  const own = Object.assign({}, both, { paxOwn: 1 });
  check(I.fill("Dzień dobry, {PAX}.", own, false, "pl") === "Dzień dobry, Pani Anno.", "8b a card with its own form switched on takes the team's address all the same");
  const note = Object.assign(card("Pytanie od {PAX}."), { firstOnly: 1, paxVoc: 0 });
  check(I.fill("Pytanie od {PAX}.", note, false, "pl") === "Pytanie od Pani Anno." && I.fill("Pytanie od {NAME_GENITIVE}.", note, false, "pl") === "Pytanie od Anny.",
    "8c a card whose boxes said otherwise takes the team's address too; the sentence that names the customer has {NAME_GENITIVE}");
  const off = Object.assign(card("Dzień dobry, {PAX}."), { paxOwn: 0 });
  check(I.fill("Dzień dobry, {PAX}.", off, false, "pl") === "Dzień dobry, Pani Anno.", "8d the override off with no boxes ticked: the team's address");
  V.setCatalogVariables({ list: [{ name: "PAX", rules: V.varAddressRules("none", "first") }] });
  check(I.fill("Dzień dobry, {PAX}.", both, false, "pl") === "Dzień dobry." && I.fill("Hello, {PAX}.", both, false, "en") === "Hello, Anna.",
    "8e a team writing no name takes the token and its comma away, as an empty box does");
  V.setCatalogVariables(null);
  check(I.fill("Dzień dobry, {PAX}.", off, false, "pl") === "Dzień dobry, Anno.", "8f the override off on a catalog with no address: Etiuda's own, the first name in the vocative");
  check(F.paxOwnShown === undefined && F.cardUsesPax === undefined && F.paxAddressOf === undefined && F.PAX_ADDRESS_FORMS === undefined
    && F.carryNameFields === undefined && F.CARD_NAME_FIELDS === undefined,
    "8g the card's own form has no reader left for an editor to show: the switch's tests, the forms and carryNameFields are gone");
  world({ name: "John" });
  const johnEn = I.fill("Hello, {PAX}.", both, false, "en");
  V.setCatalogVariables({ list: [{ name: "PAX", rules: V.varAddressRules("titleSurname", "titleSurname") }] });
  world({ name: "Jan" });
  const janPl = I.fill("Dzień dobry, {PAX}.", both, false, "pl");
  world({ name: "Kim" });
  const kimSinglePl = I.fill("Dzień dobry, {PAX}.", both, false, "pl");
  A.putLang("pl");
  world({ name: "Nikola Nowak" });
  const nikolaPl = I.fill("Dzień dobry, {PAX}.", both, false, "pl");
  check(johnEn === "Hello, John." && janPl === "Dzień dobry, Panie Janie." && kimSinglePl === "Dzień dobry, Kim." && nikolaPl === "Dzień dobry, Pani Nowak.",
    "8h title address fallback: English with no surname greets by first name, Polish with no surname keeps Pan in vocative, Polish ungendered greets by first name, Nikola female: "
    + JSON.stringify([johnEn, janPl, kimSinglePl, nikolaPl]));

  A.putLang("en");
  world({ name: "Nikola Nowak" });
  G.syncGenderGlyph();
  const nikolaEn = I.fill("Hello, {PAX}.", both, false, "en");
  check(drum.dataset.g === "n" && nikolaEn === "Hello, Mx Nowak.",
    "8i an English chat with Nikola reads neutral on the glyph and in the reply: " + JSON.stringify([drum.dataset.g, nikolaEn]));

  G.setHandGender("f");
  G.syncGenderGlyph();
  const nikolaEnHand = I.fill("Hello, {PAX}.", both, false, "en");
  G.putHandGender(null);
  check(drum.dataset.g === "f" && nikolaEnHand === "Hello, Ms Nowak.",
    "8j the agent turns the glyph to female and the reply says Ms: " + JSON.stringify([drum.dataset.g, nikolaEnHand]));

  A.putLang("pl");
  world({ name: "Nikola Nowak" });
  G.syncGenderGlyph();
  const nikolaPlChat = I.fill("Dzień dobry, {PAX}.", both, false, "pl");
  check(drum.dataset.g === "f" && nikolaPlChat === "Dzień dobry, Pani Nowak.",
    "8k a Polish chat with Nikola reads female on both: " + JSON.stringify([drum.dataset.g, nikolaPlChat]));

  G.setHandGender("m");
  G.syncGenderGlyph();
  const nikolaPlHand = I.fill("Dzień dobry, {PAX}.", both, false, "pl");
  G.putHandGender(null);
  check(drum.dataset.g === "m" && nikolaPlHand === "Dzień dobry, Panie Nowak.",
    "8l the agent's hand choice in a Polish chat (turned to male) stands: " + JSON.stringify([drum.dataset.g, nikolaPlHand]));

  V.setCatalogVariables(null);
  A.putLang("en");

  /* ---- 10. a team's own variable in a card, nested, and one that names itself ------------------ */
  V.setCatalogVariables({ list: [def,
    { name: "SORRY", rules: [{ when: [{ fact: "gender", op: "is", value: "m" }], write: { pl: "Przepraszam, {GENDER:Panie|Pani} {@first-voc}." } },
      { when: [], write: { pl: "Przepraszamy za {REPLYBY}." } }] },
    { name: "LOOP", rules: [{ when: [], write: { en: "a {LOOP}" } }] }] });
  world({ name: "Anna Kowalska" });
  const sorry = I.fill("{SORRY}", card("{SORRY}"), false, "pl");
  world({ name: "Kuba Nowak" }); G.setHandGender("m");
  const sorryM = I.fill("{SORRY}", card("{SORRY}"), false, "pl"); G.putHandGender(null);
  check(sorry === "Przepraszamy za w ciągu godziny, Anno." && sorryM === "Przepraszam, Panie Kubo.",
    "10a a team's variable writes its rule's words with the other variables in them filled: " + JSON.stringify([sorry, sorryM]));
  check(I.fill("{LOOP}", card("{LOOP}"), false, "en") === "a a a a a ", "10b a variable naming itself stops at the depth, never loops");
  check(I.fill("{REPLYBY:soon|Monday|later}", card("x"), false, "en") === "later" && I.fill("{UNKNOWN}", card("x"), false, "en") === "{UNKNOWN}",
    "10c inline it takes the card's word for the rule that holds, and a name the catalog does not define is copied as written");
  V.setCatalogVariables(null);
  check(I.fill("{SORRY}", card("x"), false, "en") === "{SORRY}", "10d with the catalog's variables gone the token is copied as written");

  /* ---- 11. the format: written, read back, and refused where wrong ---------------------------- */
  const file = { format: 2, kind: "etiuda-catalog", id: "toy-shop", rev: 1, langs: [{ code: "en" }, { code: "pl" }],
    tags: [{ id: "t-open", kind: "shelf", label: { en: "Open" } }],
    cards: [{ id: "c-a", shelf: "t-open", bodyShape: "plain", title: { en: "A" }, body: { en: "Hi {PAX}" }, paxOwn: 1 }],
    variables: { hours: { morning: "05:00", afternoon: "12:00", evening: "17:00" }, list: [def] } };
  const back = C2.catalogToV2(C2.catalogFromV2(file));
  check(C2.v2Problems(file).length === 0 && back.cards[0].paxOwn === undefined && JSON.stringify(back.variables) === JSON.stringify(file.variables),
    "11a a catalog with variables and an overridden card passes the reader and comes back whole without dead fields");
  const bad = v => C2.v2Problems(Object.assign({}, file, { variables: v }));
  const refusals = [
    bad({ list: [{ name: "lower", rules: [{ when: [], write: {} }] }] }),
    bad({ list: [{ name: "X", rules: [{ when: [{ fact: "gender", op: "is", value: "m" }], write: {} }] }] }),
    bad({ list: [{ name: "Z", rules: [{ when: [], write: {} }] }] }),
    bad({ list: [{ name: "INTENT", rules: [{ when: [], write: {} }] }] }),
    bad({ list: [{ name: "TOPIC", rules: [{ when: [], write: {} }] }] }),
    bad({ list: [{ name: "GENDER", rules: [{ when: [], write: {} }] }] }),
    bad({ list: [{ name: "X", rules: [{ when: [], write: { de: "x" } }] }] }),
    bad({ hours: { morning: "12:00", afternoon: "11:00", evening: "17:00" } }),
    bad({ list: [{ name: "X", rules: [{ when: [], write: {} }] }, { name: "X", rules: [{ when: [], write: {} }] }] }),
  ];
  check(refusals.every(r => r.length === 1), "11b refused, one problem each: a lower-case name, no Otherwise last, the three retired tokens, a fixed built-in, an undeclared language, hours out of order, a name twice: "
    + JSON.stringify(refusals.map(r => r[0])));
  check(C2.v2Problems(Object.assign({}, file, { cards: [Object.assign({}, file.cards[0], { paxOwn: true })] })).length === 0,
    "11c paxOwn is ignored, not validated");
  const retiredSaid = ["INTENT", "TOPIC", "Z"].map(name => bad({ list: [{ name, rules: [{ when: [], write: {} }] }] })[0]);
  check(JSON.stringify(retiredSaid) === JSON.stringify([
    "variables INTENT: {INTENT} is no longer a token. Write {SCENARIO_INSTRUMENTAL} in its place.",
    "variables TOPIC: {TOPIC} is no longer a token. Write {SCENARIO_NOMINATIVE} in its place.",
    "variables Z: {Z} is no longer a token. Write z in its place."]),
    "11e a retired token's name is refused with the name to write instead: " + JSON.stringify(retiredSaid));
  const vb = fs.readFileSync(path.join(ROOT, "src", "modules", "variables.js"), "utf8");
  const fixed = (fs.readFileSync(path.join(ROOT, "src", "modules", "catalog-v2.js"), "utf8").match(/V2_VAR_FIXED=\[([^\]]*)\]/) || [, ""])[1];
  const notEditable = V.VAR_BUILTIN_NAMES.filter(n => V.VAR_BUILTIN_EDITABLE.indexOf(n) < 0).sort();
  check(JSON.stringify((fixed.match(/"[A-Z]+"/g) || []).map(x => x.slice(1, -1)).sort()) === JSON.stringify(notEditable) && vb.length > 0,
    "11d the reader's list of built-ins not set by rules is variables.js's: " + JSON.stringify(notEditable));

  /* ---- 12. the address choices are the rules they write, and read back ----------------------- */
  const choices = [];
  for (const pl of V.VAR_ADDRESS_PL) for (const en of V.VAR_ADDRESS_EN) {
    const back2 = V.varAddressOf({ rules: V.varAddressRules(pl, en) });
    choices.push(!!back2 && back2.pl === pl && back2.en === en);
  }
  const edited = V.varAddressRules("titleFirst", "first"); edited[0].write.pl = "Szanowny Panie {@surname}";
  check(choices.every(Boolean) && V.varAddressOf({ rules: edited }) === null, "12 every choice reads back as itself, and rules changed by hand as none");

  /* ---- 13. a card's own form of address, kept by the format and read by no fill -------------- */
  const M = await import(MOD("macros-json.js"));
  const formed = (pl, en, more) => Object.assign(card("Dzień dobry, {PAX}."), { paxOwn: 1, firstOnly: 1 },
    pl ? { addressPl: pl } : {}, en ? { addressEn: en } : {}, more || {});
  const say = (m, L) => I.fill(L === "pl" ? "Dzień dobry, {PAX}." : "Hello, {PAX}.", m, false, L);
  const titled = formed("titleFirst", "titleSurname");
  world({ name: "Anna Kowalska" });
  const byGlyph = [say(titled, "pl"), say(titled, "en")];
  ["m", "n"].forEach(g => { G.setHandGender(g); byGlyph.push(say(titled, "pl"), say(titled, "en")); });
  G.putHandGender(null);
  check(JSON.stringify(byGlyph) === JSON.stringify(["Dzień dobry, Anno.", "Hello, Anna.", "Dzień dobry, Anno.", "Hello, Anna.", "Dzień dobry, Anno.", "Hello, Anna."]),
    "13a a card set to Pani or Pan with the first name, and to title and surname in English, writes Etiuda's own address for every glyph: " + JSON.stringify(byGlyph));
  V.setCatalogVariables({ list: [{ name: "NAME_VOCATIVE", rules: V.varAddressRules("titleFirst", "titleSurname") }] });
  const teamF = say(titled, "pl"); G.setHandGender("m"); const teamM = say(titled, "pl"); G.putHandGender(null);
  V.setCatalogVariables(null);
  check(teamF === "Dzień dobry, Pani Anno." && teamM === "Dzień dobry, Panie Anno.",
    "13b CONTROL: the same card under a team's titled address follows the glyph, so 13a would see a form that was read: " + JSON.stringify([teamF, teamM]));
  world({ name: "Tomasz Nowak" });
  check(say(formed("titleSurname", ""), "pl") === "Dzień dobry, Tomaszu." && say(formed("titleSurname", ""), "en") === "Hello, Tomasz."
    && say(formed("none", ""), "pl") === "Dzień dobry, Tomaszu." && say(formed("titleSecond", "first", { paxVoc: 0 }), "pl") === "Dzień dobry, Tomaszu.",
    "13c Pani or Pan with the surname, no name, and a form this build does not know write Etiuda's own address alike");
  world({ name: "Anna Kowalska" });
  const derived = Object.assign(card("Dzień dobry, {PAX}."), { firstOnly: 1, addressPl: "titleSurname" });
  V.setCatalogVariables({ list: [{ name: "PAX", rules: V.varAddressRules("first", "first") }] });
  const underTeam = say(derived, "pl");
  const off2 = say(Object.assign({}, derived, { paxOwn: 0 }), "pl");
  V.setCatalogVariables(null);
  check(underTeam === "Dzień dobry, Anno." && off2 === "Dzień dobry, Anno.",
    "13d a form with no paxOwn, and the same switched off, both take the team's address: " + JSON.stringify([underTeam, off2]));
  check(F.carryNameFields === undefined && F.paxVocOn === undefined && F.paxOwnOn === undefined,
    "13e carryNameFields, paxVocOn and paxOwnOn are gone from card-fields.js");
  const file2 = { format: 2, kind: "etiuda-catalog", id: "toy-shop", rev: 1, langs: [{ code: "en" }, { code: "pl" }],
    tags: [{ id: "t-open", kind: "shelf", label: { en: "Open" } }],
    cards: [{ id: "c-a", shelf: "t-open", bodyShape: "plain", title: { en: "A" }, body: { en: "Hi {PAX}" }, paxOwn: 1,
      address: { pl: "titleFirst", en: "titleSurname" } },
      { id: "c-b", shelf: "t-open", bodyShape: "plain", title: { en: "B" }, body: { en: "Hi {PAX}" }, address: { pl: "none" } }] };
  const rt = C2.catalogFromV2(file2), back3 = C2.catalogToV2(rt);
  check(C2.v2Problems(file2).length === 0 && rt.cards[0].addressPl === undefined && rt.cards[0].addressEn === undefined
    && !rt.cards[0].ext && back3.cards[0].address === undefined,
    "13f the format ignores a card's dead address forms and catalogToV2 drops them");
  const refused = [{ address: "titleFirst" }, { address: { de: "titleFirst" } }, { address: { pl: 1 } }]
    .map(x => C2.v2Problems(Object.assign({}, file2, { cards: [Object.assign({}, file2.cards[0], x)] })));
  check(refused.every(r => r.length === 0), "13g dead address fields are ignored rather than refused");
  const plain = M.cardToExportPlain(Object.assign({ id: "u:1", c: "open", t: "A" }, formed("titleSurname", "titleSurname")));
  const again = M.parseMacrosData({ format: 1, kind: "playbook-cards", cards: [plain] })[0];
  check(plain.addressPl === undefined && plain.addressEn === undefined && again.addressPl === undefined && again.addressEn === undefined,
    "13h export and parse macros drop dead address fields");

  /* ---- 14. {NAME_VOCATIVE} and {NAME_GENITIVE}, beside the {PAX} an older edition carries ----- */
  V.setCatalogVariables({ list: [{ name: "PAX", rules: V.varAddressRules("titleFirst", "titleSurname") }] });
  world({ name: "Anna Kowalska" });
  const vocCard = Object.assign(card("Dzień dobry, {NAME_VOCATIVE}."), { firstOnly: 1 });
  check(I.fill("Dzień dobry, {NAME_VOCATIVE}.", vocCard, false, "pl") === "Dzień dobry, Pani Anno."
    && I.fill("Hello, {NAME_VOCATIVE}.", vocCard, false, "en") === "Hello, Ms Kowalska."
    && I.fill("Dzień dobry, {NAME_VOCATIVE}.", Object.assign({}, vocCard, { paxOwn: 1 }), false, "pl") === "Dzień dobry, Pani Anno."
    && I.fill("Dzień dobry, {PAX}.", Object.assign({}, vocCard, { paxOwn: 1 }), false, "pl") === "Dzień dobry, Pani Anno.",
    "14a {NAME_VOCATIVE} fills as {PAX} does under the team's address, a card's own form switched on or not");
  V.setCatalogVariables({ list: [{ name: "NAME_VOCATIVE", rules: V.varAddressRules("titleSurname", "titleSurname") }] });
  world({ name: "Jan Kowalski" });
  check(I.fill("Dzień dobry, {NAME_VOCATIVE}.", vocCard, false, "pl") === "Dzień dobry, Panie Kowalski."
    && I.fill("Dzień dobry, {PAX}.", both, false, "pl") === "Dzień dobry, Panie Kowalski.",
    "14b a catalog's NAME_VOCATIVE variable rules fill both {NAME_VOCATIVE} and legacy {PAX}");
  /* 14t: a name typed with its title, under a team address that adds one. */
  const addressed = (rules, name, L, hand) => {
    V.setCatalogVariables({ list: [{ name: "NAME_VOCATIVE", rules: rules }] });
    A.putLang(L);
    world({ name: name });
    if (hand) G.setHandGender(hand);
    const got = I.fill("{NAME_VOCATIVE}", card("{NAME_VOCATIVE}"), false, L);
    G.putHandGender(null);
    A.putLang("en");
    return got;
  };
  const FIRST = V.varAddressRules("titleFirst", "first"), SUR = V.varAddressRules("titleSurname", "titleSurname");
  const OWN = [{ when: [], write: { pl: "{GENDER:Panie|Pani} {@first-voc}", en: "Dear {GENDER:Mr|Ms} {@surname}" } }];
  const seen14c = [addressed(FIRST, "Pan Jan", "pl"), addressed(FIRST, "Pani Anna", "pl"), addressed(FIRST, "p. Jan", "pl", "m"), addressed(SUR, "Pan Kowalski", "pl"),
    addressed(FIRST, "Pan Kowalski", "pl"), addressed(SUR, "Mr Kowalski", "en"), addressed(SUR, "Ms Nowak", "en"), addressed(SUR, "Pan i Pani Kowalscy", "pl"),
    addressed(SUR, "Mr and Mrs Smith", "en"), addressed(FIRST, "Państwo Kowalscy", "pl"), addressed(OWN, "Pan Jan", "pl"), addressed(OWN, "Jan Kowalski", "en")];
  check(seen14c.join("|") === "Panie Jan|Pani Anna|Panie Jan|Panie Kowalski|Panie Kowalski|Mr Kowalski|Ms Nowak|Pan i Pani Kowalscy|Mr and Mrs Smith|Państwo Kowalscy|Panie Jan|Dear Mr Kowalski",
    "14t where the team's address adds a title and the typed name opens with one, it stands once, and a couple keeps its own: " + JSON.stringify(seen14c));
  /* 14v: a title the reply itself writes before the name. */
  const written = (text, name, L, rules, mark) => {
    V.setCatalogVariables(rules ? { list: [{ name: "NAME_VOCATIVE", rules: rules }] } : null);
    A.putLang(L);
    world({ name: name });
    const got = I.fill(text, card(text), !!mark, L);
    A.putLang("en");
    return got;
  };
  const marked = written("{GENDER:Panie|Pani} {NAME_VOCATIVE}", "Pan Jan", "pl", null, true);
  const seen14v = [written("Panie {NAME_VOCATIVE},", "Pan Jan", "pl"), written("Panie {PAX},", "Pan Jan", "pl", FIRST),
    written("Szanowny Panie {NAME_VOCATIVE},", "Jan", "pl", FIRST), written("Dear Mr {NAME},", "Mr Kowalski", "en"),
    written("Dla Pana {NAME_GENITIVE}.", "Pan Jan", "pl"), written("Witam Pana {NAME_VOCATIVE}.", "Pan i Pani Nowak", "pl"),
    written("Witaj {NAME_VOCATIVE}.", "Pan Jan", "pl"), marked.replace(/[\u0001-\u0004]/g, "")];
  const fences = [marked.split("\u0001").length, marked.split("\u0002").length];
  check(seen14v.join("|") === "Panie Jan,|Panie Jan,|Szanowny Panie Janie,|Dear Mr Kowalski,|Dla Pana Jan.|Witam Pan i Pani Nowak.|Witaj Panie Jan.|Panie Jan"
    && fences[0] === fences[1],
    "14v a title the reply writes right before the name stands once, as in the team's address, and the marks stay paired: " + JSON.stringify([seen14v, fences]));
  V.setCatalogVariables({ list: [{ name: "PAX", rules: V.varAddressRules("titleSurname", "titleSurname") }] });
  world({ name: "Anna Kowalska" });
  const genPl = I.fill("Pytanie od {NAME_GENITIVE}.", card("Question from {NAME_GENITIVE}."), false, "pl");
  const genEn = I.fill("Question from {NAME_GENITIVE}.", card("Question from {NAME_GENITIVE}."), false, "en");
  world({ name: "paweł nowak" });
  const genPawel = I.fill("Dla {NAME_GENITIVE}.", card("For {NAME_GENITIVE}."), false, "pl");
  world({ name: "maria zielińska" });
  const genMaria = I.fill("Od {NAME_GENITIVE}.", card("From {NAME_GENITIVE}."), false, "pl");
  V.setCatalogVariables(null);
  check(genPl === "Pytanie od Anny." && genEn === "Question from Anna."
    && genPawel === "Dla Pawła." && genMaria === "Od Marii.",
    "14c {NAME_GENITIVE} fills Polish genitive first name (English first name) apart from team address: "
    + JSON.stringify([genPl, genEn, genPawel, genMaria]));
  world({ name: "" });
  const missVoc = I.fill("Hi, {NAME_VOCATIVE}.", vocCard, true, "en");
  const missGen = I.fill("From {NAME_GENITIVE}.", card("x"), true, "en");
  check(I.fill("Hi, {NAME_VOCATIVE}.", vocCard, false, "en") === "Hi."
    && I.fill("From, {NAME_GENITIVE}.", card("x"), false, "en") === "From."
    && missVoc.indexOf(I.FILL_M_A + "customer's name" + I.FILL_M_B) > -1
    && missGen.indexOf(I.FILL_M_A + "customer's name (genitive)" + I.FILL_M_B) > -1,
    "14d empty customer name drops {NAME_VOCATIVE} and {NAME_GENITIVE} with their comma on clipboard, marks them on screen");
  const v2Names = { format: 2, kind: "etiuda-catalog", id: "toy-shop", rev: 1, langs: [{ code: "en" }, { code: "pl" }],
    tags: [{ id: "t-open", kind: "shelf", label: { en: "Open" } }],
    cards: [{ id: "c-a", shelf: "t-open", bodyShape: "plain", title: { en: "A" }, body: { en: "Hi {NAME_VOCATIVE} from {NAME_GENITIVE}" } }],
    variables: { list: [
      { name: "NAME_VOCATIVE", rules: V.varAddressRules("first", "first") },
      { name: "NAME_GENITIVE", rules: [{ when: [], write: { en: "{@first}", pl: "szanownej {@first-gen}" } }] }
    ] } };
  check(C2.v2Problems(v2Names).length === 0
    && (() => { V.setCatalogVariables(v2Names.variables); world({ name: "Anna" }); const r = I.fill("{NAME_GENITIVE}", card("x"), false, "pl"); V.setCatalogVariables(null); return r; })() === "szanownej Anny",
    "14e format 2 accepts NAME_VOCATIVE and NAME_GENITIVE variables, and {@first-gen} resolves in rules");

  /* ---- 15. {NAME_NOMINATIVE}, and the names a list offers -------------------------------------- */
  V.setCatalogVariables({ list: [{ name: "NAME_VOCATIVE", rules: V.varAddressRules("titleFirst", "titleSurname") }] });
  world({ name: "anna kowalska" });
  const nomPl = I.fill("Klientka: {NAME_NOMINATIVE}.", card("x"), false, "pl"), nomEn = I.fill("Customer: {NAME_NOMINATIVE}.", card("x"), false, "en");
  world({ name: "QWERTY NOWAK" }); G.setHandGender("m");
  const nomOdd = I.fill("{NAME_NOMINATIVE}|{NAME_VOCATIVE}", card("x"), false, "pl"); G.putHandGender(null);
  V.setCatalogVariables(null);
  check(nomPl === "Klientka: Anna." && nomEn === "Customer: Anna." && nomOdd.split("|")[0] === "Qwerty",
    "15a {NAME_NOMINATIVE} is the first name undeclined, under a team's titled address and for a name no list declines: " + JSON.stringify([nomPl, nomEn, nomOdd]));
  const offered = [V.VAR_BUILTIN_NAMES, V.VAR_BUILTIN_EDITABLE];
  const nomRules = V.varBuiltin("NAME_NOMINATIVE"), paxRules = V.varBuiltin("PAX");
  check(offered.every(l => l.indexOf("PAX") < 0 && l.join(",").indexOf("NAME_VOCATIVE,NAME_GENITIVE,NAME_NOMINATIVE,NAME") > -1)
    && JSON.stringify(nomRules.rules) === JSON.stringify([{ when: [], write: { en: "{@first}", pl: "{@first}" } }])
    && !!paxRules && I.fill("{PAX:a|b}", card("x"), false, "en") === "a",
    "15b Studio's two lists offer no {PAX} and carry the three names in order before {NAME}; {PAX} still has its rules, so an edition's inline {PAX} fills: "
    + JSON.stringify(offered));
  const v2Nom = { format: 2, kind: "etiuda-catalog", id: "toy-shop", rev: 1, langs: [{ code: "en" }, { code: "pl" }],
    tags: [{ id: "t-open", kind: "shelf", label: { en: "Open" } }],
    cards: [{ id: "c-a", shelf: "t-open", bodyShape: "plain", title: { en: "A" }, body: { en: "Hi {NAME_NOMINATIVE}" } }],
    variables: { list: [{ name: "NAME_NOMINATIVE", rules: [{ when: [], write: { en: "{@first}", pl: "pani {@first}" } }] }] } };
  check(C2.v2Problems(v2Nom).length === 0
    && (() => { V.setCatalogVariables(v2Nom.variables); world({ name: "Anna Kowalska" }); const r = I.fill("{NAME_NOMINATIVE}", card("x"), false, "pl"); V.setCatalogVariables(null); return r; })() === "pani Anna",
    "15c format 2 accepts a NAME_NOMINATIVE variable, and its rules write the name");

  /* ---- 16. the sample a new desk opens teaches {NAME_VOCATIVE}, and writes what {PAX} wrote ------- */
  const sample = JSON.parse(fs.readFileSync(path.join(ROOT, "shell", "sample-catalog.ec"), "utf8"));
  const taught = sample.cards.filter(c => /\{PAX[:}]/.test(JSON.stringify(c))).map(c => c.id);
  const named = sample.cards.filter(c => /\{(NAME_VOCATIVE|PAX)\}/.test(JSON.stringify(c.body)));
  let fills = 0, differ = null;
  for (const name of ["Anna Kowalska", "Tomasz Nowak", "Kim Lee"]) {
    world({ name, agent: "Ola" });
    for (const c of named) for (const L of ["en", "pl"]) {
      const asStored = c.body[L], asPax = asStored.replace(/\{NAME_VOCATIVE\}/g, "{PAX}");
      const m = { en: c.body.en, pl: c.body.pl };
      const a = I.fill(asStored, m, false, L), b = I.fill(asPax, m, false, L);
      fills++;
      if (a !== b && !differ) differ = [c.id, L, name, a, b];
    }
  }
  world({ name: "" });
  check(taught.length === 0 && named.length > 100 && fills === named.length * 6 && !differ,
    "16 the sample catalog offers no {PAX} (" + taught.length + " cards still do" + (taught.length ? ", first " + taught[0] : "")
    + "), and its " + named.length + " cards that name the customer write the same " + fills + " fills with {NAME_VOCATIVE} as with {PAX}"
    + (differ ? ": the first to differ, " + JSON.stringify(differ) : ""));

  /* ---- 17. the declension takes the desk's gender, and a name typed plain takes its Polish letters --- */
  const both17 = "Dzień dobry, {NAME_VOCATIVE}. Od {NAME_GENITIVE}: {NAME_NOMINATIVE}, {NAME}.";
  const T17 = await import(MOD("gender-turn.js"));
  HK.hooks.render = () => {};
  world({ name: "Jennifer Nowak" }); G.putHandGender(null);
  const jRead = [G.custGender().v, I.fill(both17, card("x"), false, "pl")];
  T17.stepGender(1);
  const jTurned = [G.custGender().v, I.fill(both17, card("x"), false, "pl")];
  T17.stepGender(1);
  const jOpen = [G.custGender().v, I.fill(both17, card("x"), false, "pl")];
  G.putHandGender(null);
  check(JSON.stringify([jRead, jTurned, jOpen]) === JSON.stringify([
    ["m", "Dzień dobry, Jenniferze. Od Jennifera: Jennifer, Jennifer Nowak."],
    ["f", "Dzień dobry, Jennifer. Od Jennifer: Jennifer, Jennifer Nowak."],
    ["n", "Dzień dobry, Jenniferze. Od Jennifera: Jennifer, Jennifer Nowak."]]),
    "17a a name ending in a consonant, read male, declines; the glyph turned to female mends both forms at once, and open declines as before: "
    + JSON.stringify([jRead, jTurned, jOpen]));
  world({ name: "Ingrid Berg" });
  const ingrid = [G.custGender().v, I.fill(both17, card("x"), false, "pl")];
  check(JSON.stringify(ingrid) === JSON.stringify(["f", "Dzień dobry, Ingrid. Od Ingrid: Ingrid, Ingrid Berg."]),
    "17b a woman's name the desk's list reads female stays as typed in both cases: " + JSON.stringify(ingrid));
  world({ name: "stanislaw kowalski" });
  const stPl = I.fill(both17, card("x"), false, "pl"), stEn = I.fill("Hello, {NAME_VOCATIVE}: {NAME_NOMINATIVE}, {NAME}.", card("x"), false, "en");
  world({ name: "Grazyna Nowak" });
  const grPl = I.fill(both17, card("x"), false, "pl");
  check(stPl === "Dzień dobry, Stanisławie. Od Stanisława: Stanisław, Stanislaw Kowalski." && stEn === "Hello, Stanislaw: Stanislaw, Stanislaw Kowalski."
    && grPl === "Dzień dobry, Grażyno. Od Grażyny: Grażyna, Grazyna Nowak.",
    "17c a Polish name typed plain carries its letters in Polish, declined and as the first name; {NAME} and English stay as typed: " + JSON.stringify([stPl, stEn, grPl]));
  const reads = ["stanislaw", "grazyna", "malgorzata", "jozef", "bozena"].map(n => { world({ name: n }); return G.custGender().v; }).join("");
  check(reads === "mffmf", "17d the gender is read from the name as recognised: " + reads);

  /* ---- 18. a title says the gender, over the name's reading and under the hand's -------------------- */
  G.putHandGender(null);
  const readAs = names => names.map(n => { world({ name: n }); return n + "=" + G.custGender().v; }).join(", ");
  const enTitles = readAs(["Mrs Smith", "Ms Jordan Lee", "Miss Kim", "Madam Lee", "Mr Andrea Rossi", "Sir Robin", "SMITH/ALEX MRS", "Smith, Mr Andrea", "Anna Kowalska, Pan Jan Nowak"]);
  check(enTitles === "Mrs Smith=f, Ms Jordan Lee=f, Miss Kim=f, Madam Lee=f, Mr Andrea Rossi=m, Sir Robin=m, SMITH/ALEX MRS=f, Smith, Mr Andrea=m, Anna Kowalska, Pan Jan Nowak=f",
    "18a an English title says the gender, leading, after a booking's given name or a listed one, and a second passenger's says nothing: " + enTitles);
  const plTitles = readAs(["Pani Kowalska", "Panna Kim", "Panią Kim Lee", "Pan Kuba", "Pana Andrea", "Pan dr Andrea Nowak", "Dr Anna", "Prof. Anna Kowalska", "Mx Anna"]);
  check(plTitles === "Pani Kowalska=f, Panna Kim=f, Panią Kim Lee=f, Pan Kuba=m, Pana Andrea=m, Pan dr Andrea Nowak=m, Dr Anna=f, Prof. Anna Kowalska=f, Mx Anna=f",
    "18b a Polish title does in its cases too, and Dr, Prof. and Mx say nothing, the name read past them: " + plTitles);
  const gendered = "{NAME_VOCATIVE}; {NAME_GENITIVE}; {GENDER:Pan|Pani|Państwo}.";
  world({ name: "Pani Kowalska" });
  const pani = I.fill(gendered, card("x"), false, "pl");
  G.setHandGender("m");
  const overruled = [G.custGender().v, G.custGender().hand, I.fill(gendered, card("x"), false, "pl")];
  G.putHandGender(null);
  check(pani === "Pani Kowalska; Pani Kowalska; Pani." && JSON.stringify(overruled) === JSON.stringify(["m", true, "Pani Kowalska; Pani Kowalska; Pan."]),
    "18c Pani with a surname stays as written in both cases and reads female, and a gender set by hand stands over it: " + JSON.stringify([pani, overruled]));
  world({ name: "Mrs Jordan Smith" }); G.syncGenderGlyph();
  check(said()[0] === "f" && said()[2] === "Gender, read from the name. A click or the wheel changes it.",
    "18d the glyph says female, read from the name: " + JSON.stringify(said()));
  const coupleNames = ["Mr and Mrs Smith", "Mr & Mrs Smith", "Mr. and Mrs. Smith", "Mr/Mrs Smith", "Pan i Pani Kowalscy", "Państwo Kowalscy",
    "MR AND MRS SMITH", "pan i pani kowalscy"];
  const PN = await import(MOD("pax-name.js"));
  const joined = coupleNames.map(n => { world({ name: n }); return I.fill("{NAME_VOCATIVE}", card("x"), false, "en") + "=" + G.custGender().v
    + "/" + PN.paxSurname(PN.formatPaxName(n)); }).join(", ");
  check(joined === "Mr and Mrs Smith=n/Smith, Mr & Mrs Smith=n/Smith, Mr. and Mrs. Smith=n/Smith, Mr/Mrs Smith=n/Smith, "
    + "Pan i Pani Kowalscy=n/Kowalscy, Państwo Kowalscy=n/Kowalscy, Mr and Mrs Smith=n/Smith, Pan i Pani Kowalscy=n/Kowalscy",
    "18e a title joined to another, or one for a couple, keeps the whole name, tells no gender and leaves the surname: " + joined);
  const couples = ["Pan i Pani Kowalscy", "Państwo Kowalscy"].map(n => { world({ name: n }); return I.fill(gendered + " {NAME}.", card("x"), false, "pl"); });
  world({ name: "Pan i Pani Kowalscy" }); G.setHandGender("f");
  const byHand = G.custGender().v; G.putHandGender(null);
  check(JSON.stringify(couples) === JSON.stringify(["Pan i Pani Kowalscy; Pan i Pani Kowalscy; Państwo. Pan i Pani Kowalscy.",
    "Państwo Kowalscy; Państwo Kowalscy; Państwo. Państwo Kowalscy."]) && byHand === "f",
    "18f a couple stays as typed in the Polish vocative and genitive, and a gender set by hand still stands: " + JSON.stringify([couples, byHand]));

  /* ---- 19. a third language reads no other language's words ------------------------------------- */
  const CM = await import(MOD("content-model.js")), GR = await import(MOD("greeting.js"));
  CM.setContentLangs(["en", "pl", "de", "uk"]);
  GR.setCatalogGreet(null);
  const TEAM = { list: [{ name: "NAME_VOCATIVE", rules: V.varAddressRules("titleSurname", "titleSurname") }] };
  const reply = (text, L, name, vars) => { V.setCatalogVariables(vars || null); world({ name }); return I.fillForCopy(text, card(text), L).text; };
  const hello = "{GREET}, {NAME_VOCATIVE},\n\nich habe es gesehen.";
  const third = ["Frau Sabine Groß", "Herr Müller", "Hr. Jan Vogel", "Sam Weber"].map(n => reply("{NAME_VOCATIVE}|{GENDER:er|sie|sie}", "de", n, TEAM))
    .concat([reply("{NAME_VOCATIVE}", "uk", "Frau Sabine Groß", TEAM), reply("{NAME_VOCATIVE}", "de", "пані Олена Коваль", TEAM)]);
  const noHello = [reply(hello, "de", "Anna Kowalska"), reply(hello, "de", ""), reply("{GREET}!\nbis bald.", "de", "Anna"),
    reply("{GREET}, {NAME}.\nDanke.", "de", ""), reply("Danke. {GREET}.", "de", ""), reply(hello, "de", "Frau Sabine Groß", TEAM),
    reply("{GREET}, ich komme.", "de", "", { list: [{ name: "GREET", rules: [{ when: [], write: { en: "Good day" } }] }] })];
  V.setCatalogVariables(TEAM);
  const founding = [reply("{GREET}, {NAME_VOCATIVE}.", "en", "Anna Kowalska", TEAM), reply("{GREET}, {NAME_VOCATIVE}.", "pl", "Anna Kowalska", TEAM)];
  check(JSON.stringify(third) === JSON.stringify(["Frau Groß|sie", "Herr Müller|er", "Herr Vogel|er", "Sam Weber|sie", "Sabine Groß", "Frau Коваль"])
    && JSON.stringify(noHello) === JSON.stringify(["Anna,\n\nich habe es gesehen.", "Ich habe es gesehen.", "Bis bald.", "Danke.", "Danke.",
      "Frau Groß,\n\nich habe es gesehen.", "Ich komme."])
    && JSON.stringify(founding) === JSON.stringify(["Good morning, Ms Kowalska.", "Dzień dobry, Pani Kowalska."]),
    "19a a German title says the gender and is no name, a German address takes its own title or the full name, and a language with no greeting opens with none, leaving no mark or empty line: "
    + JSON.stringify([third, noHello, founding]));
  /* What is left where a greeting or an action goes: the ordinary openings come out whole, anything else is a gap. */
  const out = (text, L, name, vars, role) => { V.setCatalogVariables(vars || null); world({ name, role }); const r = I.fillForCopy(text, card(text), L); return r.gap ? "!" + r.gap : r.text; };
  const rows = (list) => list.filter(([want, ...args]) => out(...args) !== want).map(([want, ...args]) => [args[0], want, out(...args)]);
  const mr = { en: "Mr {@surname}" };
  const lent = { list: ["NAME_VOCATIVE", "NAME", "NAME_GENITIVE"].map(n => ({ name: n, rules: [{ when: [], write: mr }] })) };
  const vips = { list: [{ name: "NAME_VOCATIVE", rules: [{ when: [{ fact: "role", op: "is", value: "VIP" }], write: mr }, { when: [], write: { en: "{@first}" } }] }] };
  const titles = rows([
    ["Hallo Thomas,", "Hallo {NAME_VOCATIVE},", "de", "Thomas Weber", vips, "Ops"],
    ["Hallo Herr Weber,", "Hallo {NAME_VOCATIVE},", "de", "Thomas Weber", vips, "VIP"],
    ["Panie Kowalski | Jan Kowalski | paczka dla Jan Kowalski.", "{NAME_VOCATIVE} | {NAME} | paczka dla {NAME_GENITIVE}.", "pl", "Jan Kowalski", lent],
    ["Guten Tag Frau Herr,", "Guten Tag {NAME_VOCATIVE},", "de", "Herr, Anna", lent],
    ["Guten Tag Herr Frau,", "Guten Tag {NAME_VOCATIVE},", "de", "FRAU/PETER", lent]]);
  const remains = rows([
    ["Wir sind da.", "{GREET}! \u{1F44B}\nwir sind da.", "de", "Anna"], ["- zweitens", "- {GREET}\n- zweitens", "de", "Anna"],
    ["Anna, ok.", "{GREET} {NAME_VOCATIVE}, ok.", "de", "Anna"], ["Erledigt.", "Erledigt. {ACTION}.", "de", "Anna"]]
    .concat(["{GREET}?", "{GREET} :) alles gut.", "{GREET} \u2013 vielen Dank.", "Er sagt \u201E{GREET}\u201C.", "**{GREET}**, ihr Paket.", "Und {GREET}, liebe Leute.",
      "{GREET} und willkommen.", "({GREET}) hier.", "Wir sagen:\n{GREET}"].map(t => ["!greeting", t, "de", "Anna"]))
    .concat(["Status ({ACTION}) notiert.", "Aktion: {ACTION}, danke.", "{ACTION} f\u00FCr {NAME}."].map(t => ["!actionNone", t, "de", "Anna"])));
  const chosen = Object.create(I.deskContext(), { intents: { value: [{ id: "t:x", clause: {}, topic: {}, cmt: { en: "done" } }] } });
  const unacted = I.fillForCopy("Status ({ACTION}).", card("x"), "de", chosen).gap;
  const capitals = rows(["iPhone ist da.", "eBay hilft.", "www.example.com zeigt es.", "https://example.com/a"].map(t => [t, "{GREET},\n" + t, "de", "Anna"]));
  const emptied = rows([["!empty", "{GREET}!", "de", "Anna"], ["!empty", "{ACTION}", "de", "Anna"], ["!empty", "{GREET}, {GREET}!", "de", "Anna"]]);
  V.setCatalogVariables(null); world({ name: "Anna" });
  const shown = I.fill("Er sagt \u201E{GREET}\u201C.", card("x"), true, "de");
  CM.setCommentLang("en"); CM.SW_STORE.cmt[0] = "refunded";
  const acted = ["de", "pl", "en"].map(l => I.intentFieldAt(0, "cmt", l));
  CM.SW_STORE.cmt.length = 0; CM.setCommentLang("");
  check(!titles.length && !remains.length && !capitals.length && !emptied.length && unacted === "action" && shown.includes("\u0003greeting\u0004") && JSON.stringify(acted) === '["","refunded","refunded"]',
    "19b only the rule that holds gives a title and only to an address, a surname before a comma is no title, a word that cannot leave its sentence whole is a gap, an emptied text is not copied, and no action word is borrowed into a third language: "
    + JSON.stringify({ titles, remains, capitals, emptied, unacted, shown, acted }));
  GR.setCatalogGreet(null); V.setCatalogVariables(null); CM.setContentLangs(["en", "pl"]);
  world({ name: "" });
} catch (e) {
  failed++;
  console.log("  FAIL the run threw: " + String(e && e.stack || e).split("\n").slice(0, 4).join(" | "));
}

/* ---- 9. a catalog without variables copies exactly the text it copied before them -------------- */
{
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-vars-"));
  const git = (args, opts) => spawnSync("git", args, Object.assign({ cwd: ROOT, encoding: "buffer", maxBuffer: 1 << 26 }, opts || {}));
  const ls = git(["ls-tree", "-r", "--name-only", BASE, "src/modules"]);
  if (ls.status !== 0) {
    console.log("  NOT RUN 9: no git history here to read " + BASE + " from, so the old text was not compared");
  } else {
    for (const f of ls.stdout.toString("utf8").split("\n").filter(Boolean)) {
      const blob = git(["show", BASE + ":" + f]);
      fs.writeFileSync(path.join(tmp, path.basename(f)), blob.stdout);
    }
    const run = (dir, arg) => spawnSync(process.execPath, [fileURLToPath(import.meta.url), "--grid", dir, arg || ""], { encoding: "utf8", maxBuffer: 1 << 28 });
    const was = run(tmp), now = run(path.join(ROOT, "src", "modules")), team = run(path.join(ROOT, "src", "modules"), "vars");
    let a = [], b = [], c = [];
    /* The missing-name tag reads in words now ("customer's name"), in either language: the old tree's
       "PAX" mark is read as the same tag. */
    const NP = s => typeof s === "string" ? s.replace(new RegExp(String.fromCharCode(3) + "(?:PAX|customer's name|imię klienta)" + String.fromCharCode(4), "g"), String.fromCharCode(3) + "PAX" + String.fromCharCode(4)) : s;
    /* The empty scenario's tag is SCENARIO, and the old tree's INTENT and TOPIC marks are read as it. */
    const NS = s => typeof s === "string" ? s.replace(new RegExp(String.fromCharCode(3) + "(?:INTENT|INTENCJA|TOPIC|TEMAT|SCENARIO|SYTUACJA|scenario|sytuacja)" + String.fromCharCode(4), "g"), String.fromCharCode(3) + "SCENARIO" + String.fromCharCode(4)) : s;
    /* The empty places read in words now ("your name", "role"), and {NAME}'s as the customer's name. */
    const NW = s => typeof s !== "string" ? s : [["your name|Twoje imię", "AGENT"], ["role|rola|ROLA", "ROLE"], ["NAME|IMIĘ I NAZWISKO", "PAX"]]
      .reduce((t, p) => t.replace(new RegExp("\\u0003(?:" + p[0] + ")\\u0004", "g"), "\u0003" + p[1] + "\u0004"), s);
    /* The other empty places read in lower-case words too: the old build's mark is rewritten to the word this tree must say, in the same
       language, and each rewrite is counted. */
    const SAID = [["INIT", "your initials"], ["INICJAŁY", "Twoje inicjały"], ["GREET", "greeting"], ["POWITANIE", "powitanie"],
      ["DAYPART", "time of day"], ["PORA DNIA", "pora dnia"], ["GENDER", "gender"], ["PŁEĆ", "płeć"], ["ACTION", "action"], ["CZYNNOŚĆ", "czynność"]];
    const said = {};
    const NL = s => typeof s !== "string" ? s : SAID.reduce((t, p) => t.split("\u0003" + p[0] + "\u0004").join("\u0003" + p[1] + "\u0004"), s);
    const count = s => SAID.forEach(p => { if (typeof s === "string") said[p[1]] = (said[p[1]] || 0) + s.split("\u0003" + p[0] + "\u0004").length - 1; });
    const rewritten = () => Object.values(said).reduce((n, x) => n + x, 0);
    try { a = JSON.parse(was.stdout).map(NP).map(NS).map(NW); b = JSON.parse(now.stdout).map(NP).map(NS).map(NW); c = JSON.parse(team.stdout).map(NP).map(NS).map(NW); } catch (e) { /* counted below */ }
    a.forEach(count);
    a = a.map(NL);
    /* And a reply opening with a name nobody typed: the old tree left its comma, this one takes it and capitalises. */
    const diff = a.findIndex((x, i) => {
      let old = gridOwn(a, i);
      if (old.startsWith(", ") && !b[i].startsWith(", ")) old = b[i].charAt(0) === old.charAt(2) ? old.slice(2) : old.charAt(2).toUpperCase() + old.slice(3);
      return old !== b[i];
    });
    check(a.length > 1000 && a.length === b.length && diff < 0 && rewritten() > 0,
      "9a " + a.length + " fills of " + BASE + " and " + b.length + " of this tree, every one the text " + BASE + " wrote for that card at Etiuda's own address, its " + rewritten() + " old empty places read as the words " + JSON.stringify(said)
      + (diff < 0 ? "" : ": the first to differ, " + JSON.stringify([gridOwn(a, diff), b[diff]])) + (was.stderr ? " " + was.stderr.slice(0, 200) : ""));
    const moved = a.filter((x, i) => x !== c[i]).length;
    check(moved > 0 && c.length === a.length, "9b CONTROL: the same grid under a team's address differs in " + moved + " fills, so 9a can see a change");
  }
  fs.rmSync(tmp, { recursive: true, force: true });
}

const complete = asserted >= EXPECTED;
console.log("\n#counts checks=" + asserted + " failed=" + failed + " expected=" + EXPECTED);
console.log(complete && !failed ? "RESULT: ok " + asserted + " check(s)"
  : "RESULT: FAIL " + failed + " failed" + (complete ? "" : ", and only " + asserted + " of " + EXPECTED + " ran"));
process.exit(Math.min(63, failed + (complete ? 0 : 1)));
