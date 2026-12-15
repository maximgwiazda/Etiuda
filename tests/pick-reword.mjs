/* "Your own words?" in the Quick replies window: the reword the shell offers, drawn by that window's own page.
 *
 *   node tests/pick-reword.mjs          PICK_SHOTS=<folder> also writes a still of each state, light and dark
 *
 * Headless Chrome on the shell's pickerDoc (pickPage inlined, the policy left out), its host stood in for: the words are the
 * desk page's own, from its "open" answer on the built engine and the shipped sample catalog, and E_PICK records every
 * reword, put and grow it is asked for. No leg starts the desk app, opens a window of it, or reaches a network.
 *   pr1 without the organisation's model (no o.reword) no act, foot or line exists in any of the three states: absent,
 *       not greyed
 *   pr2 by what the shell says of the selection: words that cannot be edited open the replies alone, words that can the
 *       reworder alone (no box, no list, the words above the row of three, each button with its key, the line naming the host),
 *       and where the helper cannot tell, or nothing was selected, the replies with the foot under them and its line; the typed
 *       instruction is in neither row
 *   pr3 nothing is asked of the shell at an opening, on typing, on hovering a button or on the keys that move the light
 *   pr4 the foot: Paraphrase opens its bubble and a tone sends what the box holds and the act, once; the result stands where the
 *       replies stood, the agent's words above it, shown as text (markup inert), the note naming the host; Enter puts it, Esc goes
 *       back to the replies with nothing put; typing over the words lets the result go
 *   pr5 the reworder alone: Enter does the lit button (Fix spelling at once), Right moves the light, Ctrl and a digit opens a
 *       bubble, a tone rewords the selection again and never the result, Enter puts the result the lit button made, the window
 *       grows once, Esc closes
 *   pr6 waiting, then no answer: the act stays pressed and the line says so; Esc drops an answer still on its way, which
 *       then shows nowhere; a failure says which, and the buttons stay to press again
 *   pr7 retired into pr18: the translation lists every declared language
 *   pr8 the words and the result are content and can be selected, the buttons and the lines are interface and cannot; a button
 *       under the keyboard draws the 2 px ring, after a click none
 *   pr9 the plant: plant:pick-reword-mode rewritten to the foot alone turns pr2's reworder-alone leg red
 *   pr10 the tones are Shorter, Friendlier, More natural, More compassionate and More formal in that order, in the foot and in the
 *       reworder alone, each sending its own act, More natural included
 *   pr11 the Paraphrase bubble: five tones in two columns with the fifth across the full width, the typed-instruction field under
 *       them, empty, 200 characters, no label wrapped, the pointer on its button, the window's edges kept
 *   pr12 Enter in the field sends the own act once with the person's words; an empty field sends nothing; 200 at most
 *   pr13 a refusal at the press, from the field, says nothing was sent, shows no result and puts nothing
 *   pr14 Enter puts the result only while the field is as it was sent; changed words ask again; Esc puts nothing
 *   pr15 the plant: plant:pick-how-cap lifted turns pr12 red
 *   pr16 the row is three buttons: Fix spelling sends at one press and opens nothing, Paraphrase and Translate open a bubble and
 *       send nothing, in English and in Polish, one line each, the same width
 *   pr17 the Paraphrase bubble from the keyboard: the first tone has the focus, the arrows move, Enter sends, Esc closes and
 *       returns the focus to its button
 *   pr18 Translate: one button per declared language, the conversation's first and focused, with one, two and three declared
 *       languages; any declared language is a target; a code the browser cannot name shows as the code in capitals; the
 *       arrows, Enter and Esc work as in Paraphrase
 *   pr19 the plants: More natural dropped, the conversation's language not first, a nameless code left empty, each turns its leg red
 * ETIUDA_PLANTS=off skips pr9 with a NOT RUN line.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { shellText, fileOf } from "./shell-code.cjs";
const require = createRequire(import.meta.url);
const E = require("./engine.js");
const { seatPage } = require("./seat-page.js");
const puppeteer = require("puppeteer-core");

const PRIO = E.belowNormal();
console.log("       this run at " + (PRIO.below ? "below-normal" : "priority " + PRIO.priority) + " priority");
const PLANTS_OFF = process.env.ETIUDA_PLANTS === "off";
const SHOTS = process.env.PICK_SHOTS || "";
const EXPECTED = 44;
let fails = 0, checks = 0, notRun = 0;
const check = (ok, what, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + what + (ok || detail === undefined ? "" : ": " + JSON.stringify(detail)));
  if (!ok) fails++;
};
const skip = what => { notRun++; console.log("  NOT RUN " + what); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

const lab = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-pick-reword-"));
fs.copyFileSync(E.ENGINE_PATH, path.join(lab, "etiuda.html"));
const SEED_CATALOG = fs.readFileSync(path.join(E.ROOT, "shell", "sample-catalog.ec"), "utf8");
const deskUrl = "file:///" + path.join(lab, "etiuda.html").replace(/\\/g, "/");
const MAIN_SRC = shellText(E.ROOT);
/* The reworder alone opens at the shell's own height, which a bubble under its row has to fit. */
const ONLY_H = +((/REWORD_SIZE = \{ width: 600, height: (\d+)/.exec(MAIN_SRC) || [])[1] || 0);
/* The screen as the shell sees it, one display, and the reworder alone placed on it at the height the shell opens it. */
const D1 = { workArea: { x: 0, y: 0, width: 1920, height: 1040 }, scaleFactor: 1 };
const onlyModel = (y) => ({ bounds: { x: 100, y: y == null ? 100 : y, width: 600, height: ONLY_H }, displays: [D1] });
function pickerDocFile(whole, name) {
  const src = fileOf(whole, "function pickPage() {"), doc0 = fileOf(whole, "function pickerDoc() {");
  const a = src.indexOf("function pickPage() {"), z = src.indexOf("\nconst PICK_SCRIPT", a);
  const d0 = doc0.indexOf("function pickerDoc() {"), d1 = doc0.indexOf("\n}\n", d0) + 3;
  if (a < 0 || z < 0 || d0 < 0) throw new Error("pickPage or pickerDoc not found in shell/main.js");
  const doc = new Function("policyFor", "PICK_HASH", "PICK_SCRIPT", doc0.slice(d0, d1) + "\nreturn pickerDoc();")(() => "", "", "(" + src.slice(a, z) + ")();");
  const at = path.join(lab, name || "quick-replies.html");
  fs.writeFileSync(at, doc);
  return "file:///" + at.replace(/\\/g, "/");
}
const HOST = "ai.mirabelka.example";
const planFrom = src => {
  const at = src.indexOf("function pickerBubblePlan("), end = src.indexOf("\n}\n", at);
  if (at < 0 || end < 0) throw new Error("pickerBubblePlan not found in the shell's code");
  return new Function(src.slice(at, end + 3) + "\nreturn pickerBubblePlan;")();
};
const PLAN = planFrom(MAIN_SRC);
/* The copywriter's lines, section 3 of her file, character for character, {ADDRESS} filled with HOST. */
const TAIL = { en: "Your words are as you wrote them.", pl: "Zaznaczony tekst pozostał bez zmian." };
const WORDS = {
  en: { wait: "Waiting for the service at " + HOST + "…", late: "The service at " + HOST + " did not answer in time. " + TAIL.en,
    busy: "The service at " + HOST + " is busy; a later try may go through. " + TAIL.en, none: "No result came back from " + HOST + ". " + TAIL.en,
    paused: "The service at " + HOST + " failed three times in a row, so Etiuda Desk waits before asking it again; nothing was sent. " + TAIL.en,
    toolong: "These words are over 4000 characters, more than can be sent, so nothing was sent. " + TAIL.en,
    switch: "Paraphrasing and translation are turned off on this computer, so nothing was sent. " + TAIL.en,
    model: "The organisation's model is no longer set, so nothing was sent. " + TAIL.en,
    unavail: "Paraphrasing and translation are not available just now, so nothing was sent. " + TAIL.en },
  pl: { wait: "Oczekiwanie na usługę pod adresem " + HOST + "…", late: "Usługa pod adresem " + HOST + " nie odpowiedziała na czas. " + TAIL.pl,
    busy: "Usługa pod adresem " + HOST + " jest zajęta; późniejsza próba może się udać. " + TAIL.pl,
    none: "Z adresu " + HOST + " nie nadszedł wynik. " + TAIL.pl,
    paused: "Usługa pod adresem " + HOST + " zawiodła trzy razy z rzędu, więc Etiuda Desk odczeka, zanim znów się do niej zwróci; nic nie zostało wysłane. " + TAIL.pl,
    toolong: "Tekst ma ponad 4000 znaków, więcej, niż można wysłać, więc nic nie zostało wysłane. " + TAIL.pl,
    switch: "Parafrazowanie i tłumaczenie są wyłączone na tym komputerze, więc nic nie zostało wysłane. " + TAIL.pl,
    model: "Model organizacji nie jest już ustawiony, więc nic nie zostało wysłane. " + TAIL.pl,
    unavail: "Parafrazowanie i tłumaczenie są teraz niedostępne, więc nic nie zostało wysłane. " + TAIL.pl } };
const SEL = "hi sorry for late reply, we check your order tomorow and write you back";
const OUT = "Hi, sorry for the late reply. We will check your order tomorrow and write back to you.";

let browser = null;
/* The desk page's own "open" answer, in a language and a theme. */
async function deskOpen(lang, theme, url) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 860, deviceScaleFactor: 1 });
  await page.evaluateOnNewDocument((lang, theme) => {
    try {
      for (const [k, v] of [["eTourDone_v3", "1"], ["eTourInvite_v3", "1"], ["eAgent", "Bench Agent"], ["eNameAsked", "1"],
        ["eTheme", theme], ["eUiLang", lang], ["eStill", "1"], ["eRail", "1"], ["eFirstSigninSeen", "1"]]) localStorage.setItem(k, v);
    } catch (e) {}
    const st = { offered: [], signedIn: "", seat: "none", reached: true };
    window.E_HOST = { hotkeyState: () => ({ accel: "Control+Shift+Space", held: true, taken: false }), onPickAsk: fn => { window.__pick = fn; },
      openPicker() {}, signinState: () => st, signIn: async () => st, signinCheck: async () => st };
  }, lang, theme);
  await seatPage(page);
  await E.seedCatalog(page, SEED_CATALOG);
  await page.goto(url || deskUrl, { waitUntil: "load", timeout: 60000 });
  await page.waitForFunction(() => !!document.getElementById("ecYes") || document.querySelectorAll("#list .card").length > 0, { timeout: 30000 });
  if (await page.$("#ecYes")) await page.click("#ecYes");
  await page.waitForFunction(() => typeof window.__pick === "function" && document.querySelectorAll("#list .card").length > 0, { timeout: 30000 });
  const o = JSON.parse(await page.evaluate(() => window.__pick("open", "{}")));
  await page.close();
  if (o.look) o.look.glass = false;
  return o;
}
/* The window's page, its host a recorder: `answer` is what a reword is answered with ("ok", "late", "busy", "none", "hang"). */
async function win(open, opts) {
  const o = opts || {};
  const page = await browser.newPage();
  await page.setViewport({ width: 600, height: o.height || 424, deviceScaleFactor: 1 });
  await page.evaluateOnNewDocument((OUT) => {
    window.__calls = []; window.__answer = "ok"; window.__held = [];
    const rec = (k, v) => window.__calls.push(k + (v === undefined ? "" : " " + JSON.stringify(v)));
    window.E_PICK = { find: async q => { rec("find", q); return JSON.stringify({ rows: [], count: "" }); }, who: async () => "null", tab: async () => "null",
      lang: async () => "null", copy: async w => rec("copy", w), takeSuggest: async id => { rec("take", id); return "null"; },
      rowsOf: async id => { rec("rowsOf", id); return "null"; },
      reword: o => { rec("reword", o); const a = window.__answer;
        if (a === "hang") return new Promise(done => window.__held.push(done));
        return Promise.resolve(a === "ok" ? { ok: true, text: window.__out || OUT } : { ok: false, why: a }); },
      put: () => { rec("put"); return Promise.resolve(true); }, grow: () => rec("grow"),
      bubble: a => (window.__bubbleAsk ? window.__bubbleAsk(a) : Promise.resolve(null)),
      close() { rec("close"); }, ready() {}, tour() {}, onOpen(fn) { window.__open = fn; } };
  }, OUT);
  /* A window of the screen's own, as the shell would size it: pickerBubblePlan from the shell's text over the given displays. */
  if (o.model) {
    const m = o.model;
    page.__model = m; m.calls = []; m.base = null; m.bounds = Object.assign({}, m.bounds);
    await page.exposeFunction("__bubbleAsk", async a => {
      m.calls.push(a.op);
      if (a.op === "close") {
        if (m.base) { m.bounds = m.base; m.base = null; await page.setViewport({ width: m.bounds.width, height: m.bounds.height, deviceScaleFactor: 1 }); }
        return { ok: true };
      }
      const base = m.base || m.bounds, plan = (m.plan || PLAN)(base, m.displays, { rowTop: a.rowTop, rowBottom: a.rowBottom, h: a.h, gap: 9, edge: 8 });
      m.base = Object.assign({}, base); m.bounds = plan.bounds; m.asked = a;
      await page.setViewport({ width: plan.bounds.width, height: plan.bounds.height, deviceScaleFactor: 1 });
      return { side: plan.side, shift: plan.shift, extra: plan.extra };
    });
  }
  await page.goto(o.url || pickerDocFile(MAIN_SRC), { waitUntil: "load" });
  await page.evaluate(text => window.__open(text), JSON.stringify(open));
  await sleep(60);
  return page;
}
const calls = p => p.evaluate(() => window.__calls.slice());
/* The person's own-instruction field in the foot and the reworder alone: shown, its placeholder, its label and what it holds. */
const howOf = p => p.evaluate(() => { const one = sel => { const el = document.querySelector(sel); return el ? { shown: el.getClientRects().length > 0, ph: el.placeholder, aria: el.getAttribute("aria-label"), value: el.value, max: el.maxLength,
  clipped: (() => { const cs = getComputedStyle(el), c = document.createElement("canvas").getContext("2d"); c.font = cs.font; return c.measureText(el.placeholder).width > el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight); })() } : null; };
  return { field: one("#rwp .rw-how"), inRow: !!document.querySelector("#rw .rw-how, #rwo .rw-how") }; });
/* The bubble that stands: which, its buttons, their rows, whether each label is whole on one line, where the focus is, and how its
   pointer meets the button it came from. */
const bubOf = p => p.evaluate(() => {
  const vis = id => { const el = document.getElementById(id); return !!el && el.getClientRects().length > 0; };
  const id = vis("rwp") ? "rwp" : vis("rwl") ? "rwl" : "";
  if (!id) return { open: "" };
  const el = document.getElementById(id), r = el.getBoundingClientRect(), bs = [...el.querySelectorAll(".rw-g button")], tops = {};
  bs.forEach(b => { const t = Math.round(b.getBoundingClientRect().top); tops[t] = (tops[t] || 0) + 1; });
  const tip = el.querySelector(".bub-tip").getBoundingClientRect(), op = document.querySelector('.rw-acts button[aria-expanded="true"]'), ob = op ? op.getBoundingClientRect() : null;
  const field = el.querySelector(".rw-how"), fb = field && field.getClientRects().length ? field.getBoundingClientRect() : null, grid = el.querySelector(".rw-g").getBoundingClientRect();
  const lastBox = bs.length ? bs[bs.length - 1].getBoundingClientRect() : null;
  const tipMid = tip.left + tip.width / 2;
  return { open: id, labels: bs.map(b => b.textContent), rows: Object.values(tops).join(), side: el.getAttribute("data-side"),
    inside: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, width: Math.round(r.width),
    oneLine: bs.every(b => b.scrollWidth <= b.clientWidth + 1 && Math.abs(b.getBoundingClientRect().height - 32) < 1),
    lastFull: lastBox ? Math.abs(lastBox.width - grid.width) < 1 : false, firstHalf: bs.length > 1 ? bs[0].getBoundingClientRect().width < grid.width * 0.6 : true,
    focus: document.activeElement && el.contains(document.activeElement) ? (document.activeElement === field ? "field" : bs.indexOf(document.activeElement)) : -1,
    tipGap: ob ? Math.round((el.getAttribute("data-side") === "above" ? ob.top - tip.bottom : tip.top - ob.bottom) * 10) / 10 : null,
    tipOn: ob ? tipMid > ob.left && tipMid < ob.right : false,
    opener: op ? op.textContent.replace(/^Ctrl\+\d/, "") : "", field: fb ? { aligned: Math.abs(fb.left - grid.left) < 1 && Math.abs(fb.right - grid.right) < 1 } : null,
    expanded: [...document.querySelectorAll(".rw-acts button[aria-haspopup]")].filter(b => b.getClientRects().length).map(b => b.getAttribute("aria-expanded")).join() };
});
/* A press of Paraphrase or Translate in the foot, which opens its bubble; then a tone. */
const openB = async (p, kind) => { await p.click('#rw .rw-acts button[data-kind="' + kind + '"]'); await sleep(60); };
const tone = async (p, i) => { await p.click("#rwp .rw-g button:nth-child(" + i + ")"); await sleep(60); };
const sentOf = async p => (await calls(p)).filter(c => c.indexOf("reword ") === 0).map(c => JSON.parse(c.slice(7)));
const rewords = p => p.evaluate(() => window.__calls.filter(c => c.indexOf("reword ") === 0 || c === "put" || c === "grow"));
/* What the eye can see: an element is shown where it has a box. */
const face = p => p.evaluate(() => {
  const shown = sel => { const el = document.querySelector(sel); return !!el && el.getClientRects().length > 0; };
  const text = sel => { const el = document.querySelector(sel); return el && el.getClientRects().length ? el.textContent : ""; };
  const acts = sel => [...document.querySelectorAll(sel + " .rw-acts button")].filter(b => b.getClientRects().length).map(b => b.textContent);
  return { box: shown("#q"), rows: shown("#rows"), foot: shown("#rw"), only: shown("#rwo"), res: shown("#rwr"),
    footActs: acts("#rw"), onlyActs: acts("#rwo"), footLine: text("#rw .rw-line"), onlyLine: text("#rwo .rw-line"), onlyWords: text("#rwo .rw-words"),
    resLab: text("#rwr .rw-lab"), resWords: text("#rwr .rw-words"), resAct: text("#rwr .rw-act"), out: text("#rwr .rw-out"),
    outTags: document.querySelector("#rwr .rw-out") ? document.querySelector("#rwr .rw-out").children.length : -1,
    resLine: text("#rwr .rw-line"), keys: document.getElementById("keys").textContent,
    lit: [...document.querySelectorAll(".rw-acts button.on")].filter(b => b.getClientRects().length).map(b => b.textContent),
    pressed: [...document.querySelectorAll(".rw-acts button[aria-pressed=true]")].filter(b => b.getClientRects().length).map(b => b.textContent),
    anyAct: document.querySelectorAll(".rw-acts button").length, bubble: shown("#rwp") || shown("#rwl"), sendLine: !!document.querySelector("#rw .rw-line, #rwo .rw-line"), howInRow: !!document.querySelector("#rw .rw-how, #rwo .rw-how") };
});
async function shot(p, name) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await p.screenshot({ path: path.join(SHOTS, name + ".png") });
}
const withRw = (o, extra) => Object.assign({}, o, { reword: { host: HOST } }, extra || {});
const key = async (p, k, mods) => {
  for (const m of mods || []) await p.keyboard.down(m);
  await p.keyboard.press(k);
  for (const m of (mods || []).slice().reverse()) await p.keyboard.up(m);
  await sleep(40);
};

try {
  browser = await puppeteer.launch({ executablePath: E.browserPath("chrome"), headless: true, args: ["--hide-scrollbars"], protocolTimeout: 120000 });
  const EN = await deskOpen("en", "light"), DARK = await deskOpen("en", "dark"), PL = await deskOpen("pl", "light");
  const w = EN.words || {};
  const after = String(w.rwAfter || "").split("{ADDRESS}").join(HOST);
  check(!!w.rwHead && !!w.rwParaphrase && !!w.rwTranslate && !!w.rwNatural && !("rwBefore" in w) && (EN.langs | 0) >= 2,
    "pr0 the desk's own open answer carries the words of the foot and its three buttons and no sending line, on a catalog of two languages", { head: w.rwHead, langs: EN.langs, before: w.rwBefore });

  /* pr1 absent without the model */
  {
    const seen = [];
    for (const ed of [true, false, null]) {
      const p = await win(Object.assign({}, EN, { selected: SEL, editable: ed }));
      const f = await face(p);
      const hw = await howOf(p);
      seen.push({ ed, foot: f.foot, only: f.only, res: f.res, rows: f.rows, box: f.box, acts: f.footActs.length + f.onlyActs.length, how: !!(hw.field && hw.field.shown) || f.bubble });
      if (ed === true) await shot(p, "q0-without-the-model-light");
      await p.close();
    }
    check(seen.every(s => !s.foot && !s.only && !s.res && s.rows && s.box && s.acts === 0 && !s.how),
      "pr1 without the organisation's model no act, field, foot or line exists in any of the three states, and the window is today's", seen);
  }

  /* pr2 the three states */
  let only = null, foot = null, ro = null, none = null;
  {
    const pro = await win(withRw(EN, { selected: SEL, editable: false }));
    ro = await face(pro); await shot(pro, "q1-customer-message-light"); await pro.close();
    const pon = await win(withRw(EN, { selected: SEL, editable: true }), { height: ONLY_H, model: onlyModel() });
    only = await face(pon); await shot(pon, "q3-own-draft-before-light"); await pon.close();
    const pun = await win(withRw(EN, { selected: SEL, editable: null }));
    foot = await face(pun); await shot(pun, "q2-cannot-tell-before-light"); await pun.close();
    const pno = await win(withRw(EN, {}));
    none = await face(pno); await shot(pno, "q5-nothing-selected-light"); await pno.close();
    check(ro.rows && ro.box && !ro.foot && !ro.only && ro.anyAct === 0,
      "pr2a words that cannot be edited open the replies alone, no foot", ro);
    check(!only.box && !only.rows && only.only && !only.foot && only.onlyWords === SEL && only.onlyActs.length === 3
      && only.onlyActs.every((t, i) => t.indexOf("Ctrl+" + (i + 1)) === 0) && !only.sendLine && only.lit.length === 1,
      "pr2b words that can be edited open the reworder alone: no box and no list, the words above three buttons each with its key, the first lit, and no line under them", only);
    check(foot.rows && foot.box && foot.foot && !foot.only && foot.footActs.join() === "Fix spelling,Paraphrase,Translate" && !foot.sendLine
      && none.rows && none.foot && !none.sendLine,
      "pr2c where the helper cannot tell, and where nothing was selected, the replies with the foot under them: the row of three, which ends there", { foot, none });
    check(!foot.howInRow && !only.howInRow && !foot.bubble && !only.bubble && !none.bubble,
      "pr2d the typed instruction is in neither row and no bubble stands before a press", { foot: [foot.howInRow, foot.bubble], only: [only.howInRow, only.bubble] });
  }

  /* pr3 nothing at an opening, on typing, on hovering, on moving the light */
  {
    const p = await win(withRw(EN, { selected: SEL, editable: null }));
    await p.focus("#q");
    await p.keyboard.type(" thanks");
    const b = await p.$("#rw .rw-acts button");
    if (b) await b.hover();
    const p2 = await win(withRw(EN, { selected: SEL, editable: true }), { height: ONLY_H, model: onlyModel() });
    await key(p2, "ArrowRight"); await key(p2, "ArrowRight"); await key(p2, "ArrowLeft");
    const r1 = await rewords(p), r2 = await rewords(p2), lit = (await face(p2)).lit;
    check(r1.length === 0 && r2.length === 0 && lit.length === 1 && lit[0].indexOf("Paraphrase") > -1,
      "pr3 nothing is asked of the shell at an opening, on typing, on hovering a button, or on Left and Right, which move the light", { r1, r2, lit });
    await p.close(); await p2.close();
  }

  /* pr4 the foot */
  {
    const p = await win(withRw(EN, { selected: SEL, editable: null }));
    await p.evaluate(() => { window.__out = "Hi <b>there</b>, all done."; });
    await openB(p, "paraphrase");
    await tone(p, 1);
    await sleep(60);
    const f = await face(p);
    await shot(p, "q4-cannot-tell-after-light");
    const r = await rewords(p);
    await key(p, "Enter");
    const put = await rewords(p);
    check(r.length === 1 && r[0] === "reword " + JSON.stringify({ act: "shorter", words: SEL, to: "" })
      && !f.rows && f.res && f.resLab === w.rwYou && f.resWords === SEL && f.resAct === w.rwShorter && f.out === "Hi <b>there</b>, all done." && f.outTags === 0
      && f.resLine === after && f.pressed.join() === w.rwParaphrase && !f.bubble && !f.footLine && put.slice(1).join() === "put",
      "pr4 a tone chosen in the foot's Paraphrase bubble sends the box's words and the act once; the result stands where the replies stood, the words above it, shown as text,"
      + " the note naming the host; Enter puts it", { r, f, put });
    const p2 = await win(withRw(EN, { selected: SEL, editable: null }));
    await p2.click("#rw .rw-acts button:nth-child(1)");
    await sleep(60);
    await p2.focus("#q");
    await key(p2, "Escape");
    const back = await face(p2), afterEsc = await calls(p2);
    await p2.click("#rw .rw-acts button:nth-child(1)");
    await sleep(60);
    await p2.focus("#q");
    await p2.keyboard.type("x");
    await sleep(60);
    const typed = await face(p2);
    check(back.rows && !back.res && !back.sendLine && afterEsc.indexOf("put") < 0 && afterEsc.indexOf("close") < 0 && typed.rows && !typed.res,
      "pr4b Esc goes back to the replies with nothing put and the window open, and typing over the words lets a result go", { back, typed });
    await p.close(); await p2.close();
  }

  /* pr5 the reworder alone */
  {
    const p = await win(withRw(EN, { selected: SEL, editable: true }), { height: ONLY_H, model: onlyModel() });
    await key(p, "Enter");
    await p.setViewport({ width: 600, height: 336, deviceScaleFactor: 1 });
    p.__model.bounds.height = 336;
    const f1 = await face(p);
    await shot(p, "q6-own-draft-after-light");
    await key(p, "ArrowRight");
    await key(p, "Digit2", ["Control"]);
    const opened = await bubOf(p);
    await key(p, "ArrowRight");
    await key(p, "Enter");
    await key(p, "Enter");
    await key(p, "Escape");
    const r = await calls(p);
    const sent = r.filter(c => c.indexOf("reword ") === 0).map(c => JSON.parse(c.slice(7)));
    check(sent.length === 2 && sent[0].act === "spelling" && sent[1].act === "friendlier" && sent.every(s => s.words === SEL)
      && opened.open === "rwp" && opened.focus === 0 && f1.out === OUT && f1.resLine === after && f1.onlyWords === SEL && r.filter(c => c === "grow").length >= 1
      && r.indexOf("put") > r.lastIndexOf("reword " + JSON.stringify(sent[1])) && r[r.length - 1] === "close",
      "pr5 alone: Enter does the lit button, Fix spelling at once; Right moves the light without sending; Ctrl+2 opens the Paraphrase bubble over the selection, never over the result;"
      + " Right and Enter choose Friendlier and reword the selection again; Enter puts the result; the window grows once a result stands; Esc closes", { r, f1, opened });
    await p.close();
  }

  /* pr6 waiting, dropped, failing */
  {
    const p = await win(withRw(EN, { selected: SEL, editable: null }));
    await p.evaluate(() => { window.__answer = "hang"; });
    await p.click("#rw .rw-acts button:nth-child(1)");
    await sleep(40);
    const waiting = await face(p);
    await shot(p, "q7-waiting-light");
    await p.focus("#q");
    await key(p, "Escape");
    await p.evaluate(OUT => window.__held.forEach(done => done({ ok: true, text: OUT })), OUT);
    await sleep(60);
    const dropped = await face(p);
    await p.evaluate(() => { window.__answer = "late"; });
    await p.click("#rw .rw-acts button:nth-child(1)");
    await sleep(60);
    const late = await face(p);
    await shot(p, "q8-no-answer-light");
    await p.evaluate(() => { window.__answer = "busy"; });
    await p.click("#rw .rw-acts button:nth-child(1)");
    await sleep(60);
    const busy = await face(p);
    await p.evaluate(() => { window.__answer = "unreached"; });
    await p.click("#rw .rw-acts button:nth-child(1)");
    await sleep(60);
    const lost = await face(p);
    check(waiting.res && waiting.resLine === WORDS.en.wait && waiting.pressed.length === 1 && !waiting.out,
      "pr6 while the service is asked the act stays pressed and the line says so, as the copywriter wrote it, the result's place empty", waiting);
    check(dropped.rows && !dropped.res && !dropped.out && late.resLine === WORDS.en.late && busy.resLine === WORDS.en.busy && late.footActs.length === 3 && late.pressed.length === 0
      && lost.resLine === WORDS.en.none,
      "pr6b Esc drops the answer on its way, which then shows nowhere; late, busy and every other failure each say their own sentence, the buttons there to press again", { dropped, late: late.resLine, busy: busy.resLine, lost: lost.resLine });
    await p.close();
  }

  /* pr6c the same lines in Polish under the Polish interface */
  {
    const p = await win(withRw(Object.assign({}, PL, { lang: "pl" }), { selected: SEL, editable: null }));
    const seen = {};
    await p.evaluate(() => { window.__answer = "hang"; });
    await p.click("#rw .rw-acts button:nth-child(1)");
    await sleep(40);
    seen.wait = (await face(p)).resLine;
    await p.focus("#q");
    await key(p, "Escape");
    for (const k of ["late", "busy", "unreached"]) {
      await p.evaluate(a => { window.__answer = a; }, k);
      await p.click("#rw .rw-acts button:nth-child(1)");
      await sleep(60);
      seen[k] = (await face(p)).resLine;
    }
    await shot(p, "q10-no-result-pl-light");
    await p.close();
    check(seen.wait === WORDS.pl.wait && seen.late === WORDS.pl.late && seen.busy === WORDS.pl.busy && seen.unreached === WORDS.pl.none,
      "pr6c waiting, late, busy and every other failure, character for character in Polish", seen);
  }

  /* pr6d the cases where nothing was sent each say so in a sentence of their own, never "No result came back", in both languages */
  {
    const seen = {};
    for (const [lang, desk] of [["en", EN], ["pl", Object.assign({}, PL, { lang: "pl" })]]) {
      const p = await win(withRw(desk, { selected: SEL, editable: null }));
      const got = {};
      for (const k of ["paused", "toolong", "switch", "model", "unavailable", "refused", "off"]) {
        await p.evaluate(a => { window.__answer = a; }, k);
        await p.click("#rw .rw-acts button:nth-child(1)");
        await sleep(60);
        got[k] = (await face(p)).resLine;
      }
      await shot(p, "q11-nothing-sent-" + lang + "-light");
      await p.close();
      seen[lang] = got;
    }
    const W = { en: WORDS.en, pl: WORDS.pl };
    const ok = lang => { const g = seen[lang], w = W[lang]; return g.paused === w.paused && g.toolong === w.toolong && g.switch === w.switch && g.model === w.model
      && g.unavailable === w.unavail && g.refused === w.unavail && g.off === w.unavail && Object.values(g).every(x => x.indexOf("No result came back") < 0 && x.indexOf("Z adresu") < 0); };
    check(ok("en") && ok("pl"), "pr6d the service paused, words over 4000, the switch off, the model gone and a press the desk cannot tell the two for each say their own sentence, 'nothing was sent', character for character in both languages", seen);
  }

  /* pr8 what can be selected, and the ring */
  {
    const p = await win(withRw(EN, { selected: SEL, editable: null }));
    await p.click("#rw .rw-acts button:nth-child(1)");
    await sleep(60);
    const us = await p.evaluate(() => {
      const u = sel => { const el = document.querySelector(sel); return el ? getComputedStyle(el).userSelect : "absent"; };
      return { out: u("#rwr .rw-out"), words: u("#rwr .rw-words"), act: u("#rw .rw-acts button"), head: u("#rw .rw-h"), line: u("#rwr .rw-line"), lab: u("#rwr .rw-lab") };
    });
    check(us.out === "text" && us.words === "text" && us.act === "none" && us.head === "none" && us.line === "none" && us.lab === "none",
      "pr8 the result and the words are content and can be selected; the acts, the heading and the lines cannot", us);
    await p.close();
    const p2 = await win(withRw(Object.assign({}, EN, { who: "" }), { selected: SEL, editable: null }));
    await p2.focus("#q");
    await key(p2, "Tab");
    const kb = await p2.evaluate(() => { const a = document.activeElement, s = getComputedStyle(a);
      return { act: !!a.closest(".rw-acts"), style: s.outlineStyle, width: s.outlineWidth }; });
    await p2.mouse.click(2, 2);
    await p2.click("#rw .rw-acts button:nth-child(1)");
    const ck = await p2.evaluate(() => { const b = document.querySelector("#rw .rw-acts button:nth-child(1)"), s = getComputedStyle(b);
      return { focused: document.activeElement === b, style: s.outlineStyle }; });
    check(kb.act && kb.style === "solid" && kb.width === "2px" && ck.style === "none",
      "pr8b Tab from the box reaches the first act, which draws the 2 px ring; after a click no act draws one", { kb, ck });
    await p2.close();
  }

  /* pr10 the five tones, in the foot and the reworder alone, in the order the designer set, each sending its own act */
  const COMP = { en: "More compassionate", pl: "Bardziej empatycznie" };
  const TONES = { en: ["Shorter", "Friendlier", "More natural", COMP.en, "More formal"], pl: ["Krócej", "Przyjaźniej", "Bardziej naturalnie", COMP.pl, "Bardziej oficjalnie"] };
  const ACTS = ["shorter", "friendlier", "natural", "compassionate", "formal"];
  {
    const sentFoot = [], sentOnly = [];
    let labelsFoot = null, labelsOnly = null, labelsPl = null;
    for (let i = 1; i <= 5; i++) {
      const pf = await win(withRw(EN, { selected: SEL, editable: null }));
      await openB(pf, "paraphrase");
      if (i === 1) labelsFoot = (await bubOf(pf)).labels;
      await tone(pf, i);
      sentFoot.push((await sentOf(pf))[0]);
      await pf.close();
      const po = await win(withRw(EN, { selected: SEL, editable: true }), { height: ONLY_H, model: onlyModel() });
      await key(po, "Digit2", ["Control"]);
      if (i === 1) labelsOnly = (await bubOf(po)).labels;
      await po.click("#rwp .rw-g button:nth-child(" + i + ")");
      await sleep(60);
      sentOnly.push((await sentOf(po))[0]);
      await po.close();
    }
    const pp = await win(withRw(Object.assign({}, PL, { lang: "pl" }), { selected: SEL, editable: null }));
    await openB(pp, "paraphrase");
    labelsPl = (await bubOf(pp)).labels;
    await pp.close();
    const want = (a, words) => a.map((act, i) => JSON.stringify({ act, words, to: "" }));
    check(labelsFoot.join() === TONES.en.join() && labelsOnly.join() === TONES.en.join() && labelsPl.join() === TONES.pl.join()
      && sentFoot.map(x => JSON.stringify(x)).join() === want(ACTS, SEL).join() && sentOnly.map(x => JSON.stringify(x)).join() === want(ACTS, SEL).join(),
      "pr10 the tones stand Shorter, Friendlier, More natural, More compassionate, More formal in the foot and in the reworder alone (Ctrl+2 there) and in Polish as the designer set them, and each sends its own act with the selection, More natural as natural",
      { labelsFoot, labelsOnly, labelsPl, sentFoot, sentOnly });
  }

  /* pr11 the Paraphrase bubble: two columns, the fifth across, the field under them, the pointer on its button */
  const HOWWORDS = { en: "Or say how, then Enter", pl: "Albo opis zmiany, potem Enter" };
  {
    const seen = {};
    for (const [lang, desk, ed] of [["en", EN, null], ["en-only", EN, true], ["pl", Object.assign({}, PL, { lang: "pl" }), null], ["pl-only", Object.assign({}, PL, { lang: "pl" }), true]]) {
      const p = await win(withRw(desk, { selected: SEL, editable: ed }), { height: ed ? ONLY_H : 424, model: ed ? onlyModel() : null });
      if (ed) await key(p, "Digit2", ["Control"]); else await openB(p, "paraphrase");
      const h = await howOf(p), b = await bubOf(p);
      seen[lang] = { field: h.field, inRow: h.inRow, bub: b };
      await shot(p, "q12-paraphrase-" + lang + "-light");
      await p.close();
    }
    const okOne = (v, t) => !!v.field && v.field.shown && v.field.ph === t && v.field.aria === t && v.field.max === 200 && v.field.value === "" && !v.field.clipped && !v.inRow
      && v.bub.open === "rwp" && v.bub.rows === "2,2,1" && v.bub.lastFull && v.bub.firstHalf && v.bub.oneLine && v.bub.inside && v.bub.width === 340
      && v.bub.field && v.bub.field.aligned && v.bub.tipOn && v.bub.tipGap >= 0 && v.bub.tipGap <= 2 && v.bub.focus === 0 && v.bub.expanded === "true,false";
    check(okOne(seen.en, HOWWORDS.en) && okOne(seen["en-only"], HOWWORDS.en) && okOne(seen.pl, HOWWORDS.pl) && okOne(seen["pl-only"], HOWWORDS.pl),
      "pr11 the Paraphrase bubble, in the foot and the reworder alone, in both languages: five tones in two columns, the fifth across the full width, the own-instruction field under them as the designer set it, empty, whole in its box and taking 200 characters,"
      + " the first tone focused, no label wrapped, inside the window, 340 px wide, its pointer on its button with no gap but a hair, and the field in neither row", seen);
  }

  /* pr12 Enter in the field sends the own act with the person's words, once; nothing from an empty field; never more than 200 characters */
  {
    const p = await win(withRw(EN, { selected: SEL, editable: null }));
    await openB(p, "paraphrase");
    await p.focus("#rwp .rw-how");
    await key(p, "Enter");
    const empty = await sentOf(p);
    await p.keyboard.type("  as a poem ");
    await key(p, "Enter");
    const one = await sentOf(p);
    const f1 = await face(p);
    await p.close();
    const p2 = await win(withRw(EN, { selected: SEL, editable: true }), { height: 300 });
    await key(p2, "Digit2", ["Control"]);
    await p2.focus("#rwp .rw-how");
    await p2.keyboard.type("x".repeat(230));
    const held = (await howOf(p2)).field.value;
    await key(p2, "ArrowLeft");
    await key(p2, "Enter");
    const long = await sentOf(p2);
    await p2.close();
    check(empty.length === 0 && one.length === 1 && JSON.stringify(one[0]) === JSON.stringify({ act: "own", words: SEL, how: "as a poem", to: "" }) && f1.res && f1.out === OUT && !f1.bubble
      && held.length === 200 && long.length === 1 && long[0].act === "own" && long[0].how.length === 200 && long[0].words === SEL,
      "pr12 Enter in the bubble's field sends the act own with the person's words and the selection once and closes the bubble, nothing where it is empty; at most 200 characters are held and sent, and Left in the field moves no light",
      { empty, one, held: held.length, long: long.map(s => s.how && s.how.length) });
  }

  /* pr13 where nothing can be sent, from the field: a refusal at the press says so and puts nothing */
  {
    const seen = {};
    for (const why of ["switch", "model", "unavailable"]) {
      const p = await win(withRw(EN, { selected: SEL, editable: null }));
      await p.evaluate(a => { window.__answer = a; }, why);
      await openB(p, "paraphrase");
      await p.focus("#rwp .rw-how");
      await p.keyboard.type("warmer");
      await key(p, "Enter");
      await sleep(40);
      const f = await face(p);
      await key(p, "Enter");
      const cs = await calls(p);
      seen[why] = { line: f.resLine, out: f.out, puts: cs.filter(c => c === "put").length, sends: cs.filter(c => c.indexOf("reword ") === 0).length };
      await p.close();
    }
    check(seen.switch.line === WORDS.en.switch && seen.model.line === WORDS.en.model && seen.unavailable.line === WORDS.en.unavail
      && Object.values(seen).every(s => !s.out && s.puts === 0 && s.sends === 1),
      "pr13 a refusal of the press from the field (the person's switch off, the model gone, the door not available) says its own sentence 'nothing was sent', shows no result, and Enter puts nothing", seen);
  }

  /* pr14 the result is put only by the shell's own door and only while the field is as it was sent: changed words ask again, Esc puts nothing */
  {
    const p = await win(withRw(EN, { selected: SEL, editable: true }), { height: 300 });
    await key(p, "Digit2", ["Control"]);
    await p.focus("#rwp .rw-how");
    await p.keyboard.type("warmer");
    await key(p, "Enter");
    const r1 = await rewords(p);
    await key(p, "Enter");
    const r2 = await rewords(p);
    await key(p, "Digit2", ["Control"]);
    await p.focus("#rwp .rw-how");
    await p.keyboard.type(" please");
    await key(p, "Enter");
    const r3 = await rewords(p);
    await key(p, "Enter");
    await key(p, "Escape");
    const r4 = await calls(p);
    const hows = r3.filter(c => c.indexOf("reword ") === 0).map(c => JSON.parse(c.slice(7)).how);
    check(r1.length === 2 && r1[1] === "grow" && r2.slice(-1)[0] === "put" && r2.filter(c => c === "put").length === 1
      && hows.join("|") === "warmer|warmer please" && r3.filter(c => c === "put").length === 1 && r4.filter(c => c === "put").length === 2 && r4[r4.length - 1] === "close",
      "pr14 Enter puts the result the bubble's field made, through the shell's one put; changed words in the reopened bubble ask again and put nothing until Enter; Esc puts nothing and closes", { r1, r2, r3, hows, r4 });
    await p.close();
  }

  /* pr16 the row of three */
  {
    const seen = {};
    for (const [lang, desk] of [["en", EN], ["pl", Object.assign({}, PL, { lang: "pl" })]]) {
      const p = await win(withRw(desk, { selected: SEL, editable: null }));
      const row = await p.evaluate(() => { const bs = [...document.querySelectorAll("#rw .rw-acts button")], rb = document.querySelector("#rw .rw-acts").getBoundingClientRect();
        return { n: bs.length, labels: bs.map(b => b.textContent), kinds: bs.map(b => b.getAttribute("data-kind")), pop: bs.map(b => b.getAttribute("aria-haspopup") || ""),
          oneLine: bs.every(b => b.scrollWidth <= b.clientWidth + 1 && Math.abs(b.getBoundingClientRect().height - 28) < 1),
          widths: [...new Set(bs.map(b => Math.round(b.getBoundingClientRect().width)))].length, inside: bs.every(b => b.getBoundingClientRect().right <= rb.right + 1),
          lone: bs.map(b => b.getBoundingClientRect().top).filter((t, i, a) => a.indexOf(t) === i).length }; });
      if (lang === "en") await shot(p, "q13-row-en-light"); else await shot(p, "q13-row-pl-light");
      await openB(p, "paraphrase");
      const afterOpen = await rewords(p);
      await openB(p, "translate");
      const afterTr = await rewords(p), tb = await bubOf(p);
      await p.close();
      const p2 = await win(withRw(desk, { selected: SEL, editable: null }));
      await p2.click('#rw .rw-acts button[data-kind="spelling"]');
      await sleep(60);
      const spell = await sentOf(p2), fs2 = await face(p2);
      await p2.close();
      seen[lang] = { row, afterOpen, afterTr, onlyTr: tb.open, spell, bubble: fs2.bubble };
    }
    const names = { en: "Fix spelling,Paraphrase,Translate", pl: "Popraw pisownię,Sparafrazuj,Przetłumacz" };
    const ok = (lang, v) => v.row.n === 3 && v.row.labels.join() === names[lang] && v.row.kinds.join() === "spelling,paraphrase,translate" && v.row.pop.join() === ",true,true" && v.row.oneLine
      && v.row.widths === 1 && v.row.inside && v.row.lone === 1 && v.afterOpen.length === 0 && v.afterTr.length === 0 && v.onlyTr === "rwl"
      && v.spell.length === 1 && JSON.stringify(v.spell[0]) === JSON.stringify({ act: "spelling", words: SEL, to: "" }) && !v.bubble;
    check(ok("en", seen.en) && ok("pl", seen.pl),
      "pr16 the row is three buttons in one row, Fix spelling, Paraphrase and Translate (Popraw pisownię, Sparafrazuj, Przetłumacz), the same width, one line each: Fix spelling sends at one press and opens nothing; Paraphrase and Translate open a bubble and send nothing", seen);
  }

  /* pr17 the Paraphrase bubble from the keyboard */
  {
    const p = await win(withRw(Object.assign({}, EN, { who: "" }), { selected: SEL, editable: null }));
    await p.focus("#q");
    await key(p, "Tab");
    await key(p, "ArrowRight");
    const onOpener = await p.evaluate(() => document.activeElement.getAttribute("data-kind"));
    await key(p, "Space");
    await sleep(60);
    const b0 = await bubOf(p);
    await key(p, "ArrowRight");
    const b1 = (await bubOf(p)).focus;
    await key(p, "ArrowDown");
    const b2 = (await bubOf(p)).focus;
    await key(p, "ArrowDown");
    const b3 = (await bubOf(p)).focus;
    await key(p, "ArrowDown");
    const b4 = (await bubOf(p)).focus;
    await key(p, "ArrowDown");
    const b5 = (await bubOf(p)).focus;
    await key(p, "ArrowUp");
    const b6 = (await bubOf(p)).focus;
    await key(p, "Escape");
    const closed = await bubOf(p), backOn = await p.evaluate(() => document.activeElement.getAttribute("data-kind")), noSend = await sentOf(p);
    await key(p, "Space");
    await sleep(60);
    await key(p, "ArrowDown");
    await key(p, "Enter");
    await sleep(60);
    const sent = await sentOf(p), fin = await face(p);
    check(onOpener === "paraphrase" && b0.open === "rwp" && b0.focus === 0 && b1 === 1 && b2 === 3 && b3 === 4 && b4 === "field" && b5 === "field" && b6 === 4
      && closed.open === "" && backOn === "paraphrase" && noSend.length === 0 && sent.length === 1 && sent[0].act === "natural" && !fin.bubble && fin.res,
      "pr17 from the keyboard the first tone has the focus; Right and Down move by where the tones stand (Friendlier, then More compassionate, then More formal, then the field), Up goes back; Esc closes the bubble with the focus on Paraphrase and sends nothing; Enter on a tone sends it",
      { onOpener, b0: b0.focus, b1, b2, b3, b4, b5, b6, closed: closed.open, backOn, noSend, sent });
    await p.close();
  }

  /* pr18 Translate: every declared language, the conversation's first and focused */
  const withLangs = (desk, langs) => Object.assign({}, desk, { words: Object.assign({}, desk.words, { rwLangs: langs }), langs: langs.length });
  const PLD = Object.assign({}, PL, { lang: "pl" });
  const trans = async (desk, langs, extra) => {
    const p = await win(withRw(withLangs(desk, langs), Object.assign({ selected: SEL, editable: null }, extra || {})));
    await openB(p, "translate");
    const b = await bubOf(p);
    return { p, b };
  };
  {
    const seen = {};
    for (const [name, desk, langs] of [["en1", EN, ["en"]], ["pl1", PLD, ["pl"]], ["en2", EN, ["en", "pl"]], ["pl2", PLD, ["en", "pl"]], ["en3", EN, ["en", "pl", "de"]], ["pl3", PLD, ["en", "pl", "de"]], ["en5", EN, ["en", "pl", "de", "uk", "qx"]], ["pl5", PLD, ["en", "pl", "de", "uk", "qx"]]]) {
      const { p, b } = await trans(desk, langs);
      seen[name] = { labels: b.labels, rows: b.rows, focus: b.focus, lastFull: b.lastFull, oneLine: b.oneLine, inside: b.inside, tipOn: b.tipOn, tipGap: b.tipGap, side: b.side, opener: b.opener, expanded: b.expanded };
      if (name === "en1" || name === "pl1" || name === "en2" || name === "pl2" || name === "en3" || name === "pl3" || name === "en5") await shot(p, "q14-translate-" + name + "-light");
      await p.close();
    }
    const want = { en1: ["English"], pl1: ["Polski"], en2: ["English", "Polish"], pl2: ["Polski", "Angielski"], en3: ["English", "Polish", "German"], pl3: ["Polski", "Angielski", "Niemiecki"] };
    const rowsOf = n => n === 1 ? "1" : n === 2 ? "2" : n === 3 ? "2,1" : n === 5 ? "2,2,1" : "";
    const ok = k => { const v = seen[k], n = (want[k] || v.labels).length; return v.labels.join() === (want[k] || v.labels).join() && v.rows === rowsOf(n) && v.focus === 0 && v.oneLine && v.inside && v.tipOn && v.tipGap >= 0 && v.tipGap <= 2
      && v.opener === (k.indexOf("pl") === 0 ? "Przetłumacz" : "Translate") && v.expanded === "false,true" && (n % 2 === 0 || v.lastFull); };
    check(Object.keys(seen).every(ok) && seen.en5.labels.join() === "English,Polish,German,Ukrainian,QX" && seen.pl5.labels.join() === "Polski,Angielski,Niemiecki,Ukraiński,QX",
      "pr18a Translate holds one button per declared language, all of them with one, two, three and five declared: the conversation's own first and focused (Polish first in the Polish conversation), each name in the interface language with its first letter capitalised, an odd last button across the full width, the pointer on Translate",
      seen);
  }
  {
    const seen = {};
    {
      const { p } = await trans(EN, ["en", "pl", "de"]);
      await p.click("#rwl .rw-g button:nth-child(3)");
      await sleep(60);
      seen.third = (await sentOf(p))[0];
      await p.close();
    }
    {
      const { p } = await trans(EN, ["en", "pl", "de"]);
      await p.click("#rwl .rw-g button:nth-child(1)");
      await sleep(60);
      seen.own = (await sentOf(p))[0];
      const f = await face(p);
      seen.resAct = f.resAct;
      await p.close();
    }
    {
      const { p } = await trans(PLD, ["en", "pl"]);
      await p.click("#rwl .rw-g button:nth-child(2)");
      await sleep(60);
      seen.other = (await sentOf(p))[0];
      seen.resActPl = (await face(p)).resAct;
      await p.close();
    }
    {
      const { p } = await trans(EN, ["en", "pl", "qx"]);
      await p.click("#rwl .rw-g button:nth-child(3)");
      await sleep(60);
      seen.code = (await sentOf(p))[0];
      seen.resCode = (await face(p)).resAct;
      await p.close();
    }
    check(JSON.stringify(seen.third) === JSON.stringify({ act: "translate", words: SEL, to: "de" }) && seen.own.to === "en" && seen.other.to === "en"
      && seen.code.to === "qx" && seen.resAct === "English" && seen.resActPl === "Angielski" && seen.resCode === "QX",
      "pr18b a language the catalog declares beyond English and Polish is a target, named by its code ('de'), and so is the conversation's own and either of the two; the result's place names the language in the interface language", seen);
  }
  {
    const { p, b } = await trans(EN, ["en", "pl", "de", "uk", "qx"]);
    const unnamed = b.labels[4];
    const nonEmpty = b.labels.every(x => x.length > 0);
    await p.close();
    const pl = await trans(PLD, ["en", "qx", "pl"]);
    const labelsPl = pl.b.labels;
    await pl.p.close();
    check(unnamed === "QX" && nonEmpty && labelsPl.join() === "Polski,Angielski,QX",
      "pr18c a code the browser cannot name shows as the code in capitals, never an empty button, in either interface language", { unnamed, labels: b.labels, labelsPl });
  }
  {
    const { p } = await trans(EN, ["en", "pl", "de"]);
    const f0 = (await bubOf(p)).focus;
    await key(p, "ArrowRight");
    const f1 = (await bubOf(p)).focus;
    await key(p, "ArrowDown");
    const f2 = (await bubOf(p)).focus;
    await key(p, "ArrowLeft");
    const f3 = (await bubOf(p)).focus;
    await key(p, "ArrowLeft");
    const f4 = (await bubOf(p)).focus;
    await key(p, "Escape");
    const closed = await bubOf(p), backOn = await p.evaluate(() => document.activeElement.getAttribute("data-kind")), none = await sentOf(p);
    await key(p, "Space");
    await sleep(60);
    await key(p, "ArrowDown");
    await key(p, "Enter");
    await sleep(60);
    const sent = await sentOf(p);
    await p.close();
    check(f0 === 0 && f1 === 1 && f2 === 2 && f3 === 1 && f4 === 0 && closed.open === "" && backOn === "translate" && none.length === 0 && sent.length === 1 && sent[0].act === "translate" && sent[0].to === "de",
      "pr18d from the keyboard in Translate the first language has the focus, Right and Down move by where the buttons stand and Left wraps to the one before, Esc closes with the focus on Translate and sends nothing, Enter on a language sends it", { f0, f1, f2, f3, f4, backOn, none, sent });
  }

  /* pr19 the plants: each turns its leg red */
  const plantMark = async (name, mark, from, to, legCheck) => {
    if (PLANTS_OFF) { skip(name + " (ETIUDA_PLANTS=off)"); return; }
    const line = MAIN_SRC.split("\n").filter(l => l.indexOf("plant:" + mark) >= 0);
    const planted = MAIN_SRC.split("\n").map(l => l.indexOf("plant:" + mark) >= 0 ? l.replace(from, to) : l).join("\n");
    const url = pickerDocFile(planted, "quick-replies-" + mark + ".html");
    const got = await legCheck(url);
    check(line.length === 1 && planted !== MAIN_SRC && got, name, { marks: line.length, got });
  };
  await plantMark("pr19a with plant:pick-natural, More natural dropped from the tones, pr10 would be red", "pick-natural", '["natural", words.rwNatural], ', "", async url => {
    const p = await win(withRw(EN, { selected: SEL, editable: null }), { url });
    await openB(p, "paraphrase");
    const b = await bubOf(p);
    await p.close();
    return b.labels.indexOf("More natural") < 0;
  });
  await plantMark("pr19b with plant:pick-lang-first, the conversation's language left where the catalog declares it, pr18a would be red", "pick-lang-first", "return l.indexOf(rwLang) > 0 ? [rwLang].concat(l.filter(c => c !== rwLang)) : l;", "return l;", async url => {
    const p = await win(withRw(withLangs(PLD, ["en", "pl"]), { selected: SEL, editable: null }), { url });
    await openB(p, "translate");
    const b = await bubOf(p);
    await p.close();
    return b.labels[0] !== "Polski";
  });
  await plantMark("pr19c with plant:pick-lang-code, the code of a language the browser cannot name left empty, pr18c would be red", "pick-lang-code", "String(code).toUpperCase()", '""', async url => {
    const p = await win(withRw(withLangs(EN, ["en", "qx"]), { selected: SEL, editable: null }), { url });
    await openB(p, "translate");
    const b = await bubOf(p);
    await p.close();
    return b.labels[1] !== "QX";
  });

  /* pr20 to pr24 the bubble in the window's own growth: under the row, back exactly, above at the bottom edge, on the display it stands on */
  const geo = p => p.evaluate(() => {
    const rect = el => { if (!el || !el.getClientRects().length) return null; const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right }; };
    const bub = rect(document.getElementById("rwp")) || rect(document.getElementById("rwl"));
    const keys = document.getElementById("keys");
    return { hints: getComputedStyle(keys).visibility + ":" + (keys.textContent.trim() ? "text" : "empty"), vh: innerHeight, bodyH: document.body.style.height, grown: document.documentElement.classList.contains("grown"), bub,
      row: rect([...document.querySelectorAll(".rw-acts")].filter(e => e.getClientRects().length)[0]),
      list: (() => { const box = document.getElementById("rows").getBoundingClientRect(); return [...document.querySelectorAll("#rows li")].map(rect).filter(r => r && r.bottom > box.top && r.top < box.bottom)
        .map(r => ({ top: Math.max(r.top, box.top), bottom: Math.min(r.bottom, box.bottom), left: r.left, right: r.right })); })(),
      words: [".rw-words", ".rw-lab"].map(sel => rect(document.querySelector("#rwo " + sel))).filter(Boolean), box: rect(document.getElementById("q")) };
  });
  const meets = (a, b) => !!a && !!b && a.top < b.bottom && a.bottom > b.top && a.left < b.right && a.right > b.left;
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const WA = D1.workArea;
  {
    const seen = {};
    for (const [name, ed, kind, y] of [["foot-paraphrase", null, "paraphrase", 100], ["foot-translate", null, "translate", 100], ["only-paraphrase", true, "paraphrase", 100]]) {
      const m = ed ? onlyModel(y) : { bounds: { x: 100, y, width: 600, height: 424 }, displays: [D1] };
      const was = Object.assign({}, m.bounds);
      const p = await win(withLangs(withRw(EN, { selected: SEL, editable: ed }), ["en", "pl", "de", "uk", "qx"]), { height: was.height, model: m });
      const g0 = await geo(p);
      if (ed) await key(p, kind === "paraphrase" ? "Digit2" : "Digit3", ["Control"]); else await openB(p, kind);
      const b = await bubOf(p), g1 = await geo(p), grown = Object.assign({}, p.__model.bounds);
      await shot(p, "g1-" + name + "-open");
      await key(p, "Escape");
      const g2 = await geo(p), back = Object.assign({}, p.__model.bounds), calls2 = p.__model.calls.slice();
      seen[name] = { grown, back, was, side: b.side, vh: g1.vh, calls: calls2, bubTop: g1.bub && g1.bub.top, rowBottom: g1.row && g1.row.bottom, bubBottom: g1.bub && g1.bub.bottom,
        coversRow: g1.list.some(r => meets(g1.bub, r)), coversWords: g1.words.some(r => meets(g1.bub, r)), coversBox: meets(g1.bub, g1.box),
        pinned: g1.bodyH, hintsOpen: g1.hints, hintsBefore: g0.hints, hintsAfter: g2.hints, unpinned: g2.bodyH === "" && !g2.grown && g2.vh === was.height, listSame: same(g0.list, g2.list) && same(g0.row, g2.row), tipGap: b.tipGap, inside: b.inside };
      await p.close();
    }
    const ok = v => v.side === "below" && v.grown.height > v.was.height && v.grown.y === v.was.y && v.grown.x === v.was.x && v.grown.width === v.was.width && v.vh === v.grown.height
      && v.bubTop >= v.rowBottom && v.bubBottom <= v.vh && !v.coversRow && !v.coversWords && !v.coversBox && v.pinned === v.was.height + "px"
      && v.tipGap >= 0 && v.tipGap <= 2 && v.inside && same(v.back, v.was) && v.unpinned && v.listSame && v.calls.join() === "open,close"
      && v.hintsBefore === "visible:text" && v.hintsOpen === "hidden:text" && v.hintsAfter === "visible:text";
    check(Object.values(seen).every(ok),
      "pr20 a Paraphrase or Translate bubble makes the window taller downward by what it needs, in the foot and in the reworder alone: the bubble hangs under the row, its pointer up and touching its button, "
      + "covering no list row, no selected word and not the box, the page's content where it was, the footer's key hints hidden while it stands and back after; Esc shrinks the window back to the very bounds it had", seen);
  }
  {
    const seen = {};
    for (const [name, ed, y, kind] of [["only", true, WA.y + WA.height - ONLY_H, "paraphrase"], ["foot", null, WA.y + WA.height - 424, "paraphrase"], ["foot-translate", null, WA.y + WA.height - 424, "translate"]]) {
      const m = ed ? onlyModel(y) : { bounds: { x: 100, y, width: 600, height: 424 }, displays: [D1] };
      const was = Object.assign({}, m.bounds);
      const p = await win(withLangs(withRw(EN, { selected: SEL, editable: ed }), ["en", "pl", "de", "uk", "qx"]), { height: was.height, model: m });
      const row0 = (await geo(p)).row.bottom;
      if (ed) await key(p, kind === "paraphrase" ? "Digit2" : "Digit3", ["Control"]); else await openB(p, kind);
      const b = await bubOf(p), g1 = await geo(p), grown = Object.assign({}, p.__model.bounds);
      await shot(p, "g2-" + name + "-above");
      const op = await p.evaluate(() => { const r = document.querySelector('.rw-acts button[aria-expanded="true"]').getBoundingClientRect(); return { top: r.top }; });
      await key(p, "Escape");
      const back = Object.assign({}, p.__model.bounds);
      seen[name] = { was, grown, side: b.side, bubBottom: g1.bub && g1.bub.bottom, opTop: op.top, inside: b.inside, tipGap: b.tipGap, vh: g1.vh, back, bottomKept: grown.y + grown.height === was.y + was.height,
        roomBelow: was.y + was.height + Math.max(0, Math.ceil(row0 + 9 + (g1.bub.bottom - g1.bub.top) + 8 - was.height)) <= WA.y + WA.height };
      await p.close();
    }
    const ok = v => v.side === "above" && !v.roomBelow && v.grown.y >= WA.y && v.grown.y + v.grown.height <= WA.y + WA.height && v.bottomKept && v.grown.height >= v.was.height && v.vh === v.grown.height
      && v.bubBottom <= v.opTop && v.inside && v.tipGap >= 0 && v.tipGap <= 2 && same(v.back, v.was);
    check(Object.values(seen).every(ok) && seen.only.grown.y < seen.only.was.y && seen.only.grown.height > seen.only.was.height,
      "pr21 where the work area has no room below the window the bubble goes above the row, its pointer down and touching its button, the window grown upward instead with its bottom edge kept, never past the work area, and shrunk back exactly; above only where the bubble does not fit below inside the work area", seen);
  }
  {
    const m = { bounds: { x: 100, y: 100, width: 600, height: 424 }, displays: [D1] };
    const p = await win(withRw(EN, { selected: SEL, editable: null }), { model: m });
    await openB(p, "paraphrase");
    const grown = Object.assign({}, p.__model.bounds), sideNow = (await bubOf(p)).side;
    await key(p, "Escape");
    const mid = await calls(p), midBounds = Object.assign({}, p.__model.bounds), midCalls = p.__model.calls.slice();
    const on = await p.evaluate(() => document.activeElement.getAttribute("data-kind"));
    await key(p, "Escape");
    const end = await calls(p), endCalls = p.__model.calls.slice();
    check(sideNow === "below" && grown.height > 424 && mid.indexOf("close") < 0 && same(midBounds, m.bounds) && midBounds.height === 424 && midCalls.join() === "open,close" && on === "paraphrase"
      && end.indexOf("close") > -1 && endCalls.join() === "open,close",
      "pr22 the first Esc closes the bubble only, the window shrinking back at once and the focus returning to its button with the picker still open; the second Esc closes the picker", { grown, mid, midCalls, on, end });
    await p.close();
  }
  {
    const D2 = { workArea: { x: 1920, y: 0, width: 1280, height: 680 }, scaleFactor: 1.5 }, D3 = { workArea: { x: -1280, y: 100, width: 1280, height: 900 }, scaleFactor: 1 };
    const geom = { rowTop: 62, rowBottom: 88, h: 180, gap: 9, edge: 8 }, all = [D1, D2, D3];
    const cases = { low2: { x: 2000, y: 680 - 264, width: 600, height: 264 }, high2: { x: 2000, y: 50, width: 600, height: 264 }, across: { x: 1800, y: 40, width: 600, height: 264 },
      exact: { x: 100, y: 755, width: 600, height: 264 }, over: { x: 100, y: 756, width: 600, height: 264 }, low3: { x: -1000, y: 1000 - 264, width: 600, height: 264 }, mid3: { x: -1000, y: 300, width: 600, height: 264 }, top: { x: 100, y: 0, width: 600, height: 40 } };
    const got = {};
    for (const [k, b] of Object.entries(cases)) got[k] = PLAN(b, all, geom);
    const inA = (r, a) => r.x >= a.x && r.x + r.width <= a.x + a.width && r.y >= a.y && r.y + r.height <= a.y + a.height;
    const whole = r => [r.x, r.y, r.width, r.height].every(Number.isInteger);
    check(got.low2.side === "above" && inA(got.low2.bounds, D2.workArea) && got.low2.bounds.y + got.low2.bounds.height === 680
      && got.high2.side === "below" && got.high2.bounds.y === 50 && inA(got.high2.bounds, D2.workArea)
      && got.across.side === "below" && got.across.bounds.height > 264 && inA(got.across.bounds, D2.workArea) === false && got.across.bounds.y + got.across.bounds.height <= 680
      && got.low3.side === "above" && inA(got.low3.bounds, D3.workArea) && got.mid3.side === "below" && inA(got.mid3.bounds, D3.workArea)
      && got.exact.side === "below" && got.exact.bounds.y + got.exact.bounds.height === 1040 && got.over.side === "above"
      && got.top.side === "below" && Object.values(got).every(v => whole(v.bounds) && Number.isInteger(v.extra) && Number.isInteger(v.shift)),
      "pr23 on a second display and on a display scaled to 150% (a fake display list, units as the shell's bounds): the room below and above is the work area of the display holding most of the window, "
      + "never the union of the screen; a window low on its display grows upward, one with room grows downward, one across two displays follows the display holding most of it, all in whole units", got);
    const m = { bounds: { x: 2000, y: 680 - 264, width: 600, height: 264 }, displays: all };
    const p = await win(withRw(EN, { selected: SEL, editable: true }), { height: 264, model: m });
    await key(p, "Digit2", ["Control"]);
    const b = await bubOf(p), g = await geo(p), grown = Object.assign({}, p.__model.bounds);
    await shot(p, "g3-second-display-above");
    await key(p, "Escape");
    const back = Object.assign({}, p.__model.bounds);
    check(b.side === "above" && grown.y < 416 && grown.y + grown.height === 680 && grown.y >= 0 && b.inside && g.bub.bottom <= g.row.top && same(back, { x: 2000, y: 416, width: 600, height: 264 }),
      "pr23b the page on that second display, low on it: the bubble above the row, the window grown upward inside that display's work area and back exactly", { b: b.side, grown, back });
    await p.close();
  }
  {
    const seen = {};
    {
      const p = await win(withRw(EN, { selected: SEL, editable: null }), { height: 424 });
      await openB(p, "paraphrase");
      const b = await bubOf(p);
      seen.foot = { side: b.side, inside: b.inside };
      await p.close();
    }
    {
      const p = await win(withRw(EN, { selected: SEL, editable: true }), { height: 400 });
      await key(p, "Digit2", ["Control"]);
      const b = await bubOf(p);
      seen.only = { side: b.side, inside: b.inside };
      await p.close();
    }
    check(seen.only.side === "below" && seen.only.inside && seen.foot.side === "above" && seen.foot.inside,
      "pr25 with no plan from the shell the page too stands the bubble under its button where the window has room (the reworder alone in a tall window), and above it only where it has none (the foot, its row at the window's bottom)", seen);
  }
  if (PLANTS_OFF) { skip("pr24a plant:pick-bubble-close (ETIUDA_PLANTS=off)"); skip("pr24b plant:bubble-plan-below (ETIUDA_PLANTS=off)"); skip("pr24c plant:pick-hints-hidden (ETIUDA_PLANTS=off)"); skip("pr24d plant:bubble-plan-above (ETIUDA_PLANTS=off)"); }
  else {
    {
      const line = MAIN_SRC.split("\n").filter(l => l.indexOf("plant:pick-hints-hidden") >= 0);
      const planted = MAIN_SRC.split("\n").map(l => l.indexOf("plant:pick-hints-hidden") >= 0 ? l.replace('.add("rwb")', ".add(\"rwbx\")") : l).join("\n");
      const m = { bounds: { x: 100, y: 100, width: 600, height: 424 }, displays: [D1] };
      const p = await win(withRw(EN, { selected: SEL, editable: null }), { model: m, url: pickerDocFile(planted, "quick-replies-hints.html") });
      await openB(p, "paraphrase");
      const open = (await geo(p)).hints;
      await p.close();
      check(line.length === 1 && planted !== MAIN_SRC && open === "visible:text",
        "pr24c with plant:pick-hints-hidden, the footer's key hints stay drawn under the bubble and pr20 would be red", { marks: line.length, open });
    }
    {
      const line = MAIN_SRC.split("\n").filter(l => l.indexOf("plant:pick-bubble-close") >= 0);
      const planted = MAIN_SRC.split("\n").map(l => l.indexOf("plant:pick-bubble-close") >= 0 ? l.replace('P.bubble({ op: "close" })', "0") : l).join("\n");
      const m = { bounds: { x: 100, y: 100, width: 600, height: 424 }, displays: [D1] };
      const p = await win(withRw(EN, { selected: SEL, editable: null }), { model: m, url: pickerDocFile(planted, "quick-replies-bubble-close.html") });
      await openB(p, "paraphrase");
      await key(p, "Escape");
      const left = p.__model.bounds.height;
      await p.close();
      check(line.length === 1 && planted !== MAIN_SRC && left > 424,
        "pr24a with plant:pick-bubble-close, the page never asks for the shrink and the window stays grown, so pr20 and pr22 would be red", { marks: line.length, left });
    }
    {
      const line = MAIN_SRC.split("\n").filter(l => l.indexOf("plant:bubble-plan-above") >= 0);
      const planted = MAIN_SRC.split("\n").map(l => l.indexOf("plant:bubble-plan-above") >= 0 ? l.replace("base.y + base.height + down <= area.y + area.height", "false") : l).join("\n");
      const m = { bounds: { x: 100, y: 100, width: 600, height: 424 }, displays: [D1], plan: planFrom(planted) };
      const p = await win(withRw(EN, { selected: SEL, editable: null }), { model: m });
      await openB(p, "paraphrase");
      const b = await bubOf(p);
      await p.close();
      check(line.length === 1 && planted !== MAIN_SRC && b.side === "above",
        "pr24d with plant:bubble-plan-above, the bubble goes above the row though the screen has room below and pr20 and pr22 would be red", { marks: line.length, side: b.side });
    }
    {
      const line = MAIN_SRC.split("\n").filter(l => l.indexOf("plant:bubble-plan-below") >= 0);
      const planted = MAIN_SRC.split("\n").map(l => l.indexOf("plant:bubble-plan-below") >= 0 ? l.replace("base.y + base.height + down <= area.y + area.height", "true") : l).join("\n");
      const m = { bounds: { x: 100, y: WA.y + WA.height - ONLY_H, width: 600, height: ONLY_H }, displays: [D1], plan: planFrom(planted) };
      const p = await win(withRw(EN, { selected: SEL, editable: true }), { height: ONLY_H, model: m });
      await key(p, "Digit2", ["Control"]);
      const b = await bubOf(p), grown = Object.assign({}, p.__model.bounds);
      await p.close();
      check(line.length === 1 && planted !== MAIN_SRC && grown.y + grown.height > WA.y + WA.height && b.side === "below",
        "pr24b with plant:bubble-plan-below, the plan always goes under the row and the window leaves the work area, so pr21 would be red", { marks: line.length, grown });
    }
  }

  /* The window grown for each bubble, for the designer's eye: Paraphrase with its five tones, Translate with one, two and five languages, in both languages. */
  if (SHOTS) {
    for (const [tag, desk] of [["en", EN], ["pl", Object.assign({}, PL, { lang: "pl" })]]) {
      for (const [name, kind, langs] of [["paraphrase", "paraphrase", ["en", "pl"]], ["translate-1", "translate", [desk.lang === "pl" ? "pl" : "en"]], ["translate-2", "translate", ["en", "pl"]], ["translate-5", "translate", ["en", "pl", "de", "uk", "qx"]]]) {
        const m = { bounds: { x: 100, y: 100, width: 600, height: 424 }, displays: [D1] };
        const p = await win(withLangs(withRw(desk, { selected: SEL, editable: null }), langs), { model: m });
        await openB(p, kind);
        await shot(p, "grow-" + tag + "-" + name + "-light");
        await p.close();
      }
    }
  }

  /* Stills in the dark theme, for the designer's eye. */
  if (SHOTS) {
    for (const [name, o, h, act] of [["q2-cannot-tell-before-dark", { editable: null }, 424, 0], ["q4-cannot-tell-after-dark", { editable: null }, 424, 1],
      ["q3-own-draft-before-dark", { editable: true }, 264, 0], ["q6-own-draft-after-dark", { editable: true }, 336, 1], ["q1-customer-message-dark", { editable: false }, 424, 0]]) {
      const p = await win(withRw(DARK, Object.assign({ selected: SEL }, o)), { height: h });
      if (act && o.editable === null) { await p.click("#rw .rw-acts button:nth-child(" + act + ")"); await sleep(60); }
      if (act && o.editable === true) { await key(p, "Enter"); }
      await shot(p, name);
      await p.close();
    }
  }

  /* pr9b the plant: a placeholder put back */
  if (PLANTS_OFF) skip("pr9b a placeholder put back in the built page (ETIUDA_PLANTS=off)");
  else {
    const KEY = "No result came back from {ADDRESS}. Your words are as you wrote them.";
    const built = fs.readFileSync(path.join(lab, "etiuda.html"), "utf8");
    const n = built.split(KEY).length - 1;
    fs.writeFileSync(path.join(lab, "etiuda-planted.html"), built.split(KEY).join("No answer from {ADDRESS}. Your words are as you wrote them."));
    const o = n > 0 ? await deskOpen("en", "light", "file:///" + path.join(lab, "etiuda-planted.html").split("\\").join("/")) : { words: {} };
    const w2 = o.words || {};
    check(n > 0 && String(w2.rwNone || "").split("{ADDRESS}").join(HOST) !== WORDS.en.none,
      "pr9b with the old placeholder put back in the built page, the failure's line no longer is her sentence and pr6b would be red", { found: n, none: w2.rwNone });
  }

  /* pr9c the plant: a nothing-sent line put back as the generic one */
  if (PLANTS_OFF) skip("pr9c a nothing-sent line put back as 'No result came back' in the built page (ETIUDA_PLANTS=off)");
  else {
    const KEY = "Paraphrasing and translation are turned off on this computer, so nothing was sent. Your words are as you wrote them.";
    const built = fs.readFileSync(path.join(lab, "etiuda.html"), "utf8");
    const n = built.split(KEY).length - 1;
    fs.writeFileSync(path.join(lab, "etiuda-planted2.html"), built.split(KEY).join("No result came back from {ADDRESS}. Your words are as you wrote them."));
    const o = n > 0 ? await deskOpen("en", "light", "file:///" + path.join(lab, "etiuda-planted2.html").split("\\").join("/")) : { words: {} };
    check(n > 0 && String((o.words || {}).rwSwitch || "").split("{ADDRESS}").join(HOST) !== WORDS.en.switch,
      "pr9c with the switch-off line put back as the generic one in the built page, it no longer is her sentence and pr6d would be red", { found: n });
  }

  /* pr9 the plant */
  if (PLANTS_OFF) skip("pr9 plant:pick-reword-mode rewritten to the foot alone (ETIUDA_PLANTS=off)");
  else {
    const line = MAIN_SRC.split("\n").filter(l => l.indexOf("plant:pick-reword-mode") >= 0);
    const planted = MAIN_SRC.split("\n").map(l => l.indexOf("plant:pick-reword-mode") >= 0 ? l.replace(/rwMode = .*;/, "rwMode = !reword ? \"\" : \"foot\";") : l).join("\n");
    const p = await win(withRw(EN, { selected: SEL, editable: true }), { height: ONLY_H, url: pickerDocFile(planted, "quick-replies-planted.html") });
    const f = await face(p);
    await p.close();
    check(line.length === 1 && planted !== MAIN_SRC && !(f.only && !f.rows && !f.box),
      "pr9 with plant:pick-reword-mode rewritten to the foot alone, editable words open the replies and pr2b's leg would be red", { marks: line.length, only: f.only, rows: f.rows });
  }

  /* pr15 the plant: the field's cap lifted */
  if (PLANTS_OFF) skip("pr15 plant:pick-how-cap lifted (ETIUDA_PLANTS=off)");
  else {
    const line = MAIN_SRC.split("\n").filter(l => l.indexOf("plant:pick-how-cap") >= 0);
    const planted = MAIN_SRC.split("\n").map(l => l.indexOf("plant:pick-how-cap") >= 0 ? l.replace(' maxlength="200"', "") : l).join("\n");
    const p = await win(withRw(EN, { selected: SEL, editable: true }), { height: 300, url: pickerDocFile(planted, "quick-replies-planted2.html") });
    await key(p, "Digit2", ["Control"]);
    await p.focus("#rwp .rw-how");
    await p.keyboard.type("x".repeat(230));
    const held = (await howOf(p)).field.value.length;
    await p.close();
    check(line.length === 1 && planted !== MAIN_SRC && held > 200,
      "pr15 with plant:pick-how-cap lifted, the field takes more than 200 characters and pr12 would be red", { marks: line.length, held });
  }
} catch (e) {
  fails++;
  console.log("  FAIL the run stopped: " + String(e && e.stack || e).split("\n").slice(0, 3).join(" | "));
} finally {
  if (browser) await browser.close().catch(() => {});
  try { fs.rmSync(lab, { recursive: true, force: true }); } catch (e) {}
}
const done = checks + notRun === EXPECTED;
if (!done) console.log("  FAIL the file ran " + (checks + notRun) + " checks, not the " + EXPECTED + " it declares");
console.log("#counts checks=" + checks + " failed=" + fails + " notRun=" + notRun + " expected=" + EXPECTED);
console.log(fails === 0 && done ? "RESULT: ok " + checks + " check(s)" + (notRun ? ", " + notRun + " NOT RUN" : "") : "RESULT: FAIL " + fails + " of " + checks);
process.exit(Math.min(63, fails + (done ? 0 : 1)));
