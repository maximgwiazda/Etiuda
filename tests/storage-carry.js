/* Leftover 1.x keys are ignored at boot, and a 2.x desk that was never 1.x is unchanged, driven
 * in a browser:
 *
 *   node tests/storage-carry.js            Chrome
 *
 * The 1.x carry (eCarryOldKeys(), checks 1 to 6: copying 1.16.7 pb* keys under e* and marking
 * e~carried) is retired with the function; no 1.x personal state is carried.
 *
 * The re-key of a layer from positions to tag ids (checks 7 and 8, over a stored catalog) is retired with
 * the code it drove; module-calls 14a2 holds that such a layer is now read as it stands.
 *
 * WHAT THIS PROVES now, in this order:
 *   1  no eCarryOldKeys helper is exported on the page
 *   2  seeded 1.16.7 pb* keys stay untouched, no e* copy and no e~carried marker are written
 *   3  foreign keys stay untouched with no copy
 *   4  a desk that was never 1.x (seeded e* keys, even beside leftover pb* keys) comes up with its
 *      e* theme, interface language and rail width intact, and still writes no e~carried marker
 *
 * Exit code is the number of failed checks, capped at 63 (E.exitOf), 78 where the run produced no verdict at all.
 * The browser is closed in a finally: an orphaned headless browser wedges the Claude app. */
"use strict";
const puppeteer = require("puppeteer-core");
const E = require("./engine.js");
const { seatPage } = require("./seat-page.js");
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* A 1.16.7 desk, as `node tests/storage-keys.js` inventories it: preferences bare, this
   engine's own catalog layers under the bare prefix, and one more build's layers under a
   hashed one. Values are shaped like the real ones so that boot can actually use them. */
const OLD = {
  pbTheme: "dark",
  pbUiLang: "pl",
  pbLang: "pl",
  pbAgent: "Tester",
  pbRailW: "320",
  pbRailLock: "1",
  pbPills: "1",
  pbNoteHover: "0",
  pbCollapsed: '[":fav"]',
  pbFactsW: "420px",
  pbFactsH: "300px",
  pbShortcuts: '{"KeyJ":"down"}',
  pbTourDone_v1: "1",
  pbPack: '{"custom":[],"overrides":{},"hidden":[],"favourites":[]}',
  pbCatOrder: '["one","two"]',
  "pb1abc~Pack": '{"custom":[]}'          // a neighbouring build's layer, namespaced
};
/* Keys no version of this engine wrote. The shape rule must leave every one of them alone,
   which is the whole reason the sweeps match a shape rather than a letter. */
const FOREIGN = { editorDraft: "not ours", pb: "not ours", pblower: "not ours", e: "not ours" };
const MARKER = "e~carried";

let b; let fails = 0; let checks = 0; let reachedEnd = false;
const check = (ok, what) => { checks++; console.log((ok ? "  ok   " : "  FAIL ") + what); if (!ok) fails++; };

const RUN = E.runFolder();
const t0 = Date.now();

(async () => {
  b = await puppeteer.launch({ executablePath: E.browserPath("chrome"), headless: true,
                               args: ["--hide-scrollbars"], protocolTimeout: 120000 });
  const p = await b.newPage();
  const errs = [];
  p.on("dialog", d => d.accept());
  p.on("pageerror", e => errs.push("pageerror: " + String(e.message || e)));
  p.on("console", m => { if (m.type() === "error" && !/ERR_FILE_NOT_FOUND/.test(m.text())) errs.push("console: " + m.text().slice(0, 160)); });
  /* Before the template's boot script, which is itself before the app: this is the only way to
     hand the page a storage area that already holds a previous version's keys. */
  await p.evaluateOnNewDocument(seed => {
    try { for (const k of Object.keys(seed)) localStorage.setItem(k, seed[k]); } catch (x) {}
  }, Object.assign({}, OLD, FOREIGN));

  console.log("CHROME  " + RUN.url);
  console.log("  engine/etiuda.html sha256 " + RUN.engineSha + (RUN.engineSha === RUN.copySha ? "" : "  COPY DIFFERS: " + RUN.copySha));

  await seatPage(p);
  await p.goto(RUN.url, { waitUntil: "load", timeout: 90000 });
  await require("./launch-wait.js").waitLaunchGone(p, { who: "tests/storage-carry.js" });
  await sleep(2000);
  const dump = () => p.evaluate(() => {
    const out = {};
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); out[k] = localStorage.getItem(k); }
    return { store: out, hasCarryFn: typeof window.eCarryOldKeys,
             theme: document.documentElement.dataset.theme || null,
             htmlLang: document.documentElement.lang || null,
             rail: getComputedStyle(document.documentElement).getPropertyValue("--rail-max").trim() };
  });
  const after = await dump();

  check(after.hasCarryFn === "undefined",
    "eCarryOldKeys is gone from the page (typeof " + after.hasCarryFn + ")");

  const names = Object.keys(OLD);
  const copied = names.filter(k => after.store["e" + k.slice(2)] === OLD[k]);
  const strayCopies = names.filter(k => k !== "pbLang" && ("e" + k.slice(2)) in after.store);
  check(copied.length === 0 && strayCopies.length === 0 && after.store[MARKER] === undefined,
    "leftover 1.16.7 keys are ignored, not migrated: " + copied.length + " of " + names.length
    + " copied" + (copied.length ? " (" + copied.join(", ") + ")" : "")
    + (strayCopies.length ? ", stray: " + strayCopies.join(", ") : "")
    + ", marker " + JSON.stringify(after.store[MARKER]));
  const kept = names.filter(k => after.store[k] === OLD[k]);
  check(kept.length === names.length, kept.length + " of " + names.length
    + " leftover 1.x keys left untouched in storage");

  const foreignKept = Object.keys(FOREIGN).filter(k => after.store[k] === FOREIGN[k]);
  const foreignCopied = Object.keys(FOREIGN).filter(k => k.slice(0, 2) === "pb"
    && !(("e" + k.slice(2)) in FOREIGN) && ("e" + k.slice(2)) in after.store);
  check(foreignKept.length === Object.keys(FOREIGN).length && foreignCopied.length === 0,
    "no foreign key was touched or copied (" + foreignKept.length + " of "
    + Object.keys(FOREIGN).length + " intact, " + foreignCopied.length + " copied)");

  /* Nothing changes for a desk that was never 1.x: its own e* keys govern the desk, even when
     leftover pb* keys sit beside them. */
  const p2 = await b.newPage();
  p2.on("dialog", d => d.accept());
  p2.on("pageerror", e => errs.push("pageerror: " + String(e.message || e)));
  p2.on("console", m => { if (m.type() === "error" && !/ERR_FILE_NOT_FOUND/.test(m.text())) errs.push("console: " + m.text().slice(0, 160)); });
  await p2.evaluateOnNewDocument(() => {
    try {
      localStorage.setItem("eTheme", "dark");
      localStorage.setItem("eUiLang", "pl");
      localStorage.setItem("eRailW", "320");
      localStorage.setItem("pbTheme", "light");
      localStorage.setItem("pbUiLang", "en");
      localStorage.setItem("pbRailW", "240");
    } catch (x) {}
  });
  await seatPage(p2);
  await p2.goto(RUN.url, { waitUntil: "load", timeout: 90000 });
  await require("./launch-wait.js").waitLaunchGone(p2, { who: "tests/storage-carry.js v2" });
  await sleep(1500);
  const desk2 = await p2.evaluate(m => ({
    theme: document.documentElement.dataset.theme || null,
    htmlLang: document.documentElement.lang || null,
    rail: getComputedStyle(document.documentElement).getPropertyValue("--rail-max").trim(),
    marker: localStorage.getItem(m),
    pbTheme: localStorage.getItem("pbTheme"),
  }), MARKER);
  check(desk2.theme === "dark" && desk2.htmlLang === "pl" && desk2.rail === "320px"
    && desk2.marker === null && desk2.pbTheme === "light",
    "a desk that was never 1.x comes up as its e* keys ask (" + desk2.theme + ", " + desk2.htmlLang
    + ", " + desk2.rail + "), ignoring leftover pb* keys and writing no marker (" + JSON.stringify(desk2.marker) + ")");

  check(errs.length === 0, "no page or console error over the run" + (errs.length ? " - " + errs.join(" | ") : ""));

  reachedEnd = true;
})().catch(e => {
  console.error("  FAIL " + String(e && e.stack || e));
  fails++;
}).finally(async () => {
  try { if (b) await b.close(); } catch (x) {}
  RUN.drop();
  console.log((reachedEnd ? "" : "  INCOMPLETE - ") + checks + " check(s), " + fails
    + " failed, " + Math.round((Date.now() - t0) / 1000) + "s");
  process.exit(reachedEnd ? E.exitOf(fails) : (fails ? E.exitOf(fails) : E.NO_VERDICT));
});
