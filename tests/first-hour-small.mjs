/* THREE SMALL THINGS A FIRST HOUR AT THE DESK SHOWED, each driven on the real thing it was seen on.
 *
 *   node tests/first-hour-small.mjs
 *   ETIUDA_PLANTS=off node tests/first-hour-small.mjs      (the plant proofs are skipped, NOT RUN)
 *   FIRST_HOUR_ONLY=<id> node tests/first-hour-small.mjs   (one check, which is how a plant's scratch copy runs)
 *
 * fh31  The tour's Search step names a word as its example and says Enter picks the marked intent. On the shipped
 *       sample, typing THAT word and pressing Enter must pick the plain request the tour means, in each language:
 *       a tour that promises "refund" and lands on "refund for a broken piece" teaches a pick the reader did not
 *       ask for. Chrome, headless, no window; the engine is built from the tree and the sample is the one that ships.
 *
 * fh36 The empty desk has one starter category, key "gen", and its label is drawn in the interface's language: the
 *       Polish desk shows the word the desk already has for it, never "General". Once a catalog speaks, the
 *       catalog's own label is its own and is not translated by the engine.
 *
 * fh37 A conversation's tab is named with the customer's name as the reply's {PAX} writes it, "Jan" and not the "JAN"
 *       or "anna" the chat gave, and it is the same name the timeline's title carries. The real tabs module in bare node.
 *
 * Every check has a control that shows it can see the fault, and a plant (the tour's own line put back as it was,
 * in a scratch copy of the tree, rebuilt) that turns it red. Exit code is the number of failed checks.
 *
 * NO CONTENT. The only catalog is the sample the tree ships.
 */
process.removeAllListeners("warning");
process.on("warning", () => {});

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { plantsTree, dropPlantsTree } from "./plants-tree.mjs";

const require = createRequire(import.meta.url);
const E = require("./engine.js");
const { seatPage } = require("./seat-page.js");

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const PLANTS_OFF = process.env.ETIUDA_PLANTS === "off";
const ONLY = process.env.FIRST_HOUR_ONLY || "";
const NO_VERDICT = 78;
const want = (id) => !ONLY || ONLY === id;

let asserted = 0, failed = 0, EXPECTED = 0;
const check = (ok, what, detail) => {
  asserted++;
  console.log((ok ? "  ok   " : "  FAIL ") + what + (!ok && detail !== undefined ? ": " + JSON.stringify(detail) : ""));
  if (!ok) failed++;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/* The rail and the box fold case and diacritics, so the check does. */
const fold = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ł/g, "l");

/* ---- fh31 ---------------------------------------------------------------------------------------------------------------------------- */
const SAMPLE_TEXT = fs.readFileSync(path.join(ROOT, "shell", "sample-catalog.ec"), "utf8");

/* One page on the sample, the desk language set; the tour is held back until asked for. */
async function samplePage(browser, url, lang) {
  const ctx = await browser.createBrowserContext();
  const p = await ctx.newPage();
  p.on("dialog", (d) => { d.dismiss().catch(() => {}); });
  await p.setViewport({ width: 1280, height: 860 });
  await p.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  await p.evaluateOnNewDocument((l) => {
    try {
      localStorage.setItem("eUiLang", l);
      localStorage.setItem("eAgent", "Anna");
      localStorage.setItem("eNameAsked", "1");
      if (!localStorage.getItem("__fhTour")) {
        localStorage.setItem("eTourDone_v3", "1");
        localStorage.setItem("eFirstSigninSeen", "1");
      }
    } catch (e) {}
  }, lang);
  await seatPage(p);
  await E.seedCatalog(p, SAMPLE_TEXT);
  await p.goto(url, { waitUntil: "load", timeout: 60000 });
  await p.waitForFunction(() => !!document.getElementById("ecYes") || document.querySelectorAll("#list .card").length > 0, { timeout: 30000 });
  if (await p.$("#ecYes")) await p.click("#ecYes");
  await p.waitForFunction(
    () => document.querySelectorAll("#list .card").length > 0 && !document.getElementById("ecYes") && !document.querySelector(".e-launch-veil"),
    { timeout: 30000 });
  return p;
}
const closePage = (p) => {
  const ctx = p && p.browserContext ? p.browserContext() : null;
  const target = ctx && ctx !== p.browser().defaultBrowserContext() ? ctx : p;
  return Promise.race([target.close().catch(() => {}), sleep(5000)]);
};

/* The word the Search step gives as its example: the one quoted word in its body, as the tour shows it. */
async function tourExample(browser, url, lang) {
  const p = await samplePage(browser, url, lang);
  try {
    await p.evaluate(() => {
      localStorage.setItem("__fhTour", "1");
      localStorage.removeItem("eTourDone_v3");
      localStorage.removeItem("eTourInvite_v3");
      sessionStorage.setItem("eTourAt", "search");
    });
    await p.reload({ waitUntil: "load", timeout: 60000 });
    await p.waitForFunction(() => !!document.querySelector("#tourRoot.on") && sessionStorage.getItem("eTourAt") === "search", { timeout: 20000 });
    await sleep(200);
    const body = await p.evaluate(() => (document.getElementById("tourBody") || {}).textContent || "");
    const m = /['‘“"]([^'’”"]{2,30})['’”"]/.exec(body);
    return { word: m ? m[1] : "", body };
  } finally { await closePage(p); }
}

/* The intent Enter picks when this word is typed in the search box on the sample: the rail's picked row. */
async function pickedBy(browser, url, lang, word) {
  const p = await samplePage(browser, url, lang);
  try {
    await p.click("#intent");
    await p.keyboard.type(word, { delay: 15 });
    await sleep(600);
    await p.keyboard.press("Enter");
    await sleep(600);
    return await p.evaluate(() =>
      [...document.querySelectorAll("#intentRail .rail-item.picked, #intentRail .rail-item.on, #intentRail .rail-item[aria-selected=true]")]
        .map((x) => x.textContent.trim()));
  } finally { await closePage(p); }
}

/* THE INTENT THE TOUR MEANS, written as the sample's own request and read from the sample, never from the desk: the
   tour says "a word near what the customer means", so its example is a word for the plain request of the sample's
   shelf of returns, not for a circumstance of one. The sample has no request named "refund" alone: "refund" lands
   on the refund of a broken piece, and a first reader pastes a reply about a broken piece for a plain return. */
const MEANT_ID = "t-return-an-item";
const MEANT = (() => {
  const row = JSON.parse(SAMPLE_TEXT).tags.find((x) => x.id === MEANT_ID);
  return row ? { en: row.topic.en, pl: row.topic.pl } : null;
})();

async function fh31() {
  const puppeteer = require("puppeteer-core");
  const lab = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-first-hour-"));
  let browser = null;
  try {
    fs.copyFileSync(E.ENGINE_PATH, path.join(lab, "etiuda.html"));
    const url = "file:///" + path.join(lab, "etiuda.html").split(path.sep).join("/");
    browser = await puppeteer.launch({ executablePath: E.browserPath("chrome"), headless: true, args: ["--hide-scrollbars"], protocolTimeout: 120000 });
    check(!!MEANT, "fh31a the sample still holds the request the tour means, " + MEANT_ID);
    const agrees = async (lang, word) => {
      const picked = await pickedBy(browser, url, lang, word);
      return { ok: !!MEANT && picked.length === 1 && fold(picked[0]) === fold(MEANT[lang]), picked };
    };
    for (const lang of ["en", "pl"]) {
      const ex = await tourExample(browser, url, lang);
      const r = ex.word ? await agrees(lang, ex.word) : { ok: false, picked: [] };
      check(r.ok, "fh31 (" + lang + ") the tour's Search example, " + JSON.stringify(ex.word) + ", picks " + JSON.stringify(MEANT && MEANT[lang]) + " on the sample",
        { word: ex.word, picked: r.picked, body: ex.body.slice(0, 120) });
    }
    /* CONTROL: the finding's own case. "refund" is what the tour gave before, and the same test reads it as red. */
    const old = await agrees("en", "refund");
    check(!old.ok && old.picked[0] === "refund for a broken piece",
      "fh31c CONTROL: the word the tour gave before, \"refund\", picks " + JSON.stringify(old.picked[0]) + " and the test reads it red", old);
  } finally {
    if (browser) await Promise.race([browser.close().catch(() => {}), sleep(8000)]);
    try { fs.rmSync(lab, { recursive: true, force: true }); } catch (e) { /* the temp folder is the OS's to sweep */ }
  }
}

if (want("fh31")) { EXPECTED += 4; await fh31(); }

/* ---- fh36 ---------------------------------------------------------------------------------------------------------------------------- */
/* The real modules through node's own loader, no bundle and no DOM, the smallest set of globals that lets them load. */
const MODDIR = path.join(ROOT, "src", "modules");
const MOD = (n) => pathToFileURL(path.join(MODDIR, n)).href;
let modulesReady = false;
async function modules() {
  if (!modulesReady) {
    globalThis.window = globalThis.window || { innerWidth: 1280, innerHeight: 800 };
    globalThis.requestAnimationFrame = globalThis.requestAnimationFrame || ((fn) => setTimeout(fn, 0));
    globalThis.cancelAnimationFrame = globalThis.cancelAnimationFrame || ((id) => clearTimeout(id));
    /* THE SYSTEM'S LANGUAGE IS PINNED, because the interface follows it where nothing is stored and node answers with this machine's own. */
    Object.defineProperty(globalThis, "navigator", { configurable: true, value: { language: "en-US", languages: ["en-US"] } });
    modulesReady = true;
  }
  const [ST, CM, PK, CS, HK, CAT] = await Promise.all(["storage.js", "content-model.js", "pack.js", "cat-set.js", "hooks.js", "catalog.js"].map((n) => import(MOD(n))));
  return { ST, CM, PK, CS, HK, CAT };
}

async function fh36() {
  const { ST, CM, PK, CS, HK, CAT } = await modules();
  const hadHooks = Object.assign({}, HK.hooks), hadCats = Object.assign({}, CM.CATS), hadBase = Object.assign({}, PK.BASE_CATS), hadLangs = CM.CONTENT_LANGS.slice();
  HK.hooks.syncSampleMark = HK.hooks.syncSampleMark || (() => {});
  const labelIn = (ui, { catalog }) => {
    ST.lsSet("eUiLang", ui);
    CM.resetContent();                                     /* the empty desk, as every restart applies it before its catalog */
    Object.keys(PK.BASE_CATS).forEach((k) => { delete PK.BASE_CATS[k]; });
    Object.assign(PK.BASE_CATS, CM.CATS);
    if (catalog) CAT.eApplyCatalog({ categories: { gen: "General" }, langs: [{ code: "en" }, { code: "pl" }] });   /* a catalog speaks: the real path, and its categories are its own words */
    CS.applyCatsToGlobal();
    return { gen: CM.CATS.gen, keys: Object.keys(CM.CATS).join(","), base: PK.BASE_CATS.gen };
  };
  try {
    const pl = labelIn("pl", { catalog: false }), en = labelIn("en", { catalog: false });
    check(pl.gen === "Ogólne" && pl.keys === "gen" && pl.base === "General",
      "fh36 (pl) the empty desk's starter category reads \"Ogólne\", its key is still \"gen\" and its canonical name is still \"General\"", pl);
    check(en.gen === "General" && en.keys === "gen", "fh36 (en) the same desk in English reads \"General\"", en);
    /* CONTROL: a catalog's own category named "General" is the catalog's word, and the engine translates nothing a person wrote. */
    const own = labelIn("pl", { catalog: true });
    check(own.gen === "General", "fh36c CONTROL: with a catalog speaking, its own \"General\" stays as written in the Polish desk", own);
  } finally {
    ST.lsDel("eUiLang"); CM.setStarterDesk(true);
    Object.keys(CM.CATS).forEach((k) => { delete CM.CATS[k]; }); Object.assign(CM.CATS, hadCats);
    Object.keys(PK.BASE_CATS).forEach((k) => { delete PK.BASE_CATS[k]; }); Object.assign(PK.BASE_CATS, hadBase);
    CM.setContentLangs(hadLangs);
    Object.keys(HK.hooks).forEach((k) => { if (!(k in hadHooks)) delete HK.hooks[k]; });
  }
}

if (want("fh36")) { EXPECTED += 3; await fh36(); }

/* ---- fh37 ---------------------------------------------------------------------------------------------------------------------------- */
async function fh37() {
  await modules();
  const ST = await import(MOD("storage.js")), T = await import(MOD("tabs.js"));
  ST.lsSet("eUiLang", "en");
  try {
    const cases = [["JAN KOWALSKI", "Jan"], ["anna", "Anna"], ["  mary-jane   doe ", "Mary-Jane"], ["Jan", "Jan"]];
    const got = cases.map(([pasted]) => T.tabLabel({ pax: pasted }));
    check(got.every((g, i) => g === cases[i][1]),
      "fh37 a tab is named as the customer's name is written in a reply: " + cases.map((c, i) => JSON.stringify(c[0]) + " reads " + JSON.stringify(got[i])).join(", "),
      cases.map((c, i) => [c[0], got[i], c[1]]).filter((r, i) => got[i] !== cases[i][1]));
    check(T.tabLabel({ pax: "   " }) === "New chat" && T.tabLabel({ pax: "JAN", customName: "Mine" }) === "Mine" && T.tabLabel(null) === "New chat",
      "fh37c CONTROL: a blank name is still New chat and a name the person typed on the tab is still theirs, as written",
      [T.tabLabel({ pax: "   " }), T.tabLabel({ pax: "JAN", customName: "Mine" }), T.tabLabel(null)]);
  } finally { ST.lsDel("eUiLang"); }
}

if (want("fh37")) { EXPECTED += 2; await fh37(); }

/* ---- plants: the deciding line put back as it was, in a scratch copy, and the check named red -------------------------------------------- */
const PLANTS = [
  { name: "tour-search-word", leg: "fh31", rel: "src/modules/tour.js", build: true,
    line: "    body:\"A word near what the customer means, such as 'refund', is enough: the intents on the left rank themselves and the cards narrow to match, in both languages. <kbd>Enter</kbd> picks the marked intent, and <kbd>Esc</kbd> clears the box.\"," },
  { name: "starter-label", leg: "fh36", rel: "src/modules/cat-set.js", build: false,
    line: "            || pack.catLabels[k] || BASE_CATS[k];" },
  { name: "tab-pax-form", leg: "fh37", rel: "src/modules/tabs.js", build: false,
    line: "function tabCustomerName(tb){ return tb ? String(tb.pax||\"\").trim().split(/\s+/)[0] : \"\"; }" },
];
if (ONLY) { /* one check, run by a plant's scratch copy */ }
else if (PLANTS_OFF) {
  PLANTS.forEach((p) => { console.log("  NOT RUN plant:" + p.name + " turns " + p.leg + " red (ETIUDA_PLANTS=off)"); asserted++; });
} else {
  let copy = null;
  try {
    copy = plantsTree(ROOT, "first-hour");
    const child = path.join(copy, "tests", "first-hour-small.mjs");
    for (const pl of PLANTS) {
      const file = path.join(copy, pl.rel), buf = fs.readFileSync(file), text = buf.toString("utf8");
      const nl = text.indexOf("\r\n") >= 0 ? "\r\n" : "\n", lines = text.split(nl), tag = "/* plant:" + pl.name + " */";
      const hits = lines.map((l, i) => (l.indexOf(tag) >= 0 ? i : -1)).filter((i) => i >= 0);
      if (hits.length !== 1) { check(false, "fhp plant " + pl.name + " is on " + hits.length + " lines of " + pl.rel + ", not one"); continue; }
      lines[hits[0]] = pl.line;
      let out = "", status = null;
      try {
        fs.writeFileSync(file, lines.join(nl));
        if (pl.build) {
          const b = spawnSync(process.execPath, [path.join(copy, "tools", "build.mjs")], { cwd: copy, encoding: "utf8", timeout: 120000 });
          if (b.status !== 0) { check(false, "fhp plant " + pl.name + ": the scratch copy did not build: " + String(b.stderr || b.stdout).slice(-200)); continue; }
        }
        const r = spawnSync(process.execPath, [child], { cwd: copy, encoding: "utf8", timeout: 240000, maxBuffer: 1 << 26,
          env: Object.assign({}, process.env, { ETIUDA_PLANTS: "off", FIRST_HOUR_ONLY: pl.leg }) });
        out = String(r.stdout || "") + String(r.stderr || ""); status = r.status;
      } finally { fs.writeFileSync(file, buf); }
      const red = status !== 0 && status !== null && out.indexOf("FAIL " + pl.leg) >= 0;
      check(red, "fhp plant " + pl.name + " turns " + pl.leg + " red in a scratch copy: red=" + red + (red ? "" : " status=" + status + " tail=" + out.slice(-240).replace(/\s+/g, " ")));
    }
  } finally { if (copy) dropPlantsTree(copy, ROOT); }
}

const EXPECTED_ALL = EXPECTED + (ONLY ? 0 : PLANTS.length);
const complete = ONLY ? true : asserted >= EXPECTED_ALL;
console.log("\n#counts checks=" + asserted + " failed=" + failed + " expected=" + (ONLY ? asserted : EXPECTED_ALL));
console.log(complete && !failed ? "RESULT: ok " + asserted + " check(s)"
  : "RESULT: FAIL " + failed + " failed" + (complete ? "" : ", and only " + asserted + " of " + EXPECTED_ALL + " ran"));
process.exit(Math.min(63, failed + (complete ? 0 : 1)));
