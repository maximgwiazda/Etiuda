/* A PROBE OF CANDIDATE FAULTS WHERE THE STORE'S SYNC MEETS THE OPEN PAGE: each leg states the right behaviour, so it is red while its
 * fault stands and turns green with the mend. Headless Chrome on the built engine page and the shipped sample, under the stand-in desk
 * host tests/desk-synced.mjs uses, which tells the page what the sync put in place as the shell's storeSyncApply does.
 *
 *   node tests/store-sync-faults-page.mjs
 *
 *   sfp1 an own intent selected, and an own intent before it deleted on another computer: the same intent stays selected
 *   sfp2 an edit made on another computer to a card this desk's edition no longer has, with the card it was made against: shown at
 *        once as an own card, as the next start would show it
 *   sfp3 a layer taken from another computer for a catalog never opened here: Clear local changes takes it, and the export of own
 *        work carries it
 *   sfp1c, sfp3c their controls, green today: the deletion made on this desk, and the layer once listed
 *
 * Red while the faults stand, so a helper in tests/chain-split.mjs and on no chain; a leg joins the chain with its fix. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const E = require("./engine.js");
const { seatPage } = require("./seat-page.js");
const puppeteer = require("puppeteer-core");

const EXPECTED = 5;
let fails = 0, checks = 0;
const check = (ok, what, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + what + (detail === undefined ? "" : ": " + JSON.stringify(detail)));
  if (!ok) fails++;
};

const lab = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-store-sync-faults-"));
fs.writeFileSync(path.join(lab, "etiuda.html"), fs.readFileSync(E.ENGINE_PATH, "utf8"));
const SEED_CATALOG = fs.readFileSync(path.join(E.ROOT, "shell", "sample-catalog.ec"), "utf8");
const urlOf = name => "file:///" + path.join(lab, name).replace(/\\/g, "/");
let browser = null;

/* The desk as the shell keeps it, as tests/desk-synced.mjs stands it in. */
async function boot() {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 860, deviceScaleFactor: 1 });
  await page.evaluateOnNewDocument(() => {
    const K = "__deskStand";
    let desk = null;
    try { desk = JSON.parse(localStorage.getItem(K) || "null"); } catch (e) {}
    if (!desk) desk = { eTourDone_v3: "1", eTourInvite_v3: "1", eFirstSigninSeen: "1", eAgent: "Bench Agent", eNameAsked: "1", eTheme: "light", eUiLang: "en",
      eStill: "1", eRail: "1" };
    const put = () => { try { localStorage.setItem(K, JSON.stringify(desk)); } catch (e) {} };
    const patch = t => { const p = JSON.parse(t); Object.keys(p).forEach(k => { if (p[k] === null) delete desk[k]; else desk[k] = p[k]; }); put(); return p; };
    window.__desk = { tell: null, get: () => desk };
    window.E_HOST = {
      deskRead: () => JSON.stringify(desk),
      deskSave: t => { desk = JSON.parse(t); put(); return true; },
      deskWrite: t => { desk = JSON.parse(t); put(); return Promise.resolve(true); },
      deskPatch: t => { patch(t); return Promise.resolve(true); },
      onDeskSynced: fn => { window.__desk.tell = fn; },
    };
  });
  await seatPage(page);
  await E.seedCatalog(page, SEED_CATALOG);
  await page.goto(urlOf("etiuda.html"), { waitUntil: "load", timeout: 60000 });
  await page.waitForFunction(() => !!document.getElementById("ecYes") || document.querySelectorAll("#list .card").length > 0, { timeout: 30000 });
  if (await page.$("#ecYes")) {
    await page.click("#ecYes");
    await page.waitForNavigation({ waitUntil: "load", timeout: 15000 }).catch(() => null);
  }
  await page.waitForFunction(() => document.querySelectorAll("#list .card").length > 0 && !document.getElementById("ecYes")
    && !document.querySelector(".e-launch-veil"), { timeout: 30000 });
  await page.evaluate(() => { document.documentElement.classList.add("e-still"); });
  return page;
}
/* The sync's word to the page, as the shell sends it: the desk changed first, then the keys told. */
async function arrive(page, keys) {
  await page.evaluate(keys => {
    const d = window.__desk.get();
    Object.keys(keys).forEach(k => { if (keys[k] === null) delete d[k]; else d[k] = keys[k]; });
    if (window.__desk.tell) window.__desk.tell(JSON.stringify(keys));
  }, keys);
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 30)))));
}
/* The layer in view's Pack, changed by `fn` in the page, as text with its key. */
const packWith = (page, fn) => page.evaluate(src => {
  const key = window.eLayer() + "Pack";
  let p = {};
  try { p = JSON.parse(window.lsGet(key) || "{}") || {}; } catch (e) {}
  (0, eval)("(" + src + ")")(p);
  return { key, text: JSON.stringify(p) };
}, fn.toString());

/* sfp1: three own intents arrive; the second is selected; the first is deleted on the other computer and the pack arrives again. */
/* The control (here): the first deleted on this desk, which shifts the selection (favourites.js shiftIntentIdxAfterRemoval). */
async function intentScene(here) {
  const page = await boot();
  try {
    const clause = await page.evaluate(() => window.intentFieldKey("clause", window.CONTENT_LANGS[0]));
    const three = await packWith(page, new Function("p", "p.intentCustom=[{id:'ui:first',\"" + clause + "\":'First own clause'},{id:'ui:second',\"" + clause
      + "\":'Second own clause'},{id:'ui:third',\"" + clause + "\":'Third own clause'}];"));
    await arrive(page, { [three.key]: three.text });
    const chosen = await page.evaluate(() => { window.intentIdxs = [window.intentIdxFromId("ui:second")]; return window.intentIdxs.map(i => window.intentIdAt(i)); });
    if (here) await page.evaluate(() => { window.removeIntent("ui:first"); });
    else {
      const two = await packWith(page, p => { p.intentCustom = p.intentCustom.filter(x => x.id !== "ui:first"); });
      await arrive(page, { [two.key]: two.text });
    }
    const after = await page.evaluate(() => window.intentIdxs.map(i => window.intentIdAt(i)));
    return { ok: chosen.join() === "ui:second" && after.join() === "ui:second", detail: { chosen, after } };
  } finally { await page.close(); }
}

/* sfp2: a pack arrives with an edit to a card this edition lacks, and the card it was made against (editBases, as pack.js keeps it). */
async function departedScene() {
  const page = await boot();
  try {
    const p = await packWith(page, p => {
      const base = {};
      const m = window.BASE_M[0];
      Object.keys(m).forEach(k => { if (k.charAt(0) !== "_") base[k] = m[k]; });
      base.id = "gone-card-1";
      p.overrides = Object.assign({}, p.overrides, { "gone-card-1": { t: "Edited on the other computer" } });
      p.editBases = Object.assign({}, p.editBases, { "gone-card-1": base });
    });
    await arrive(page, { [p.key]: p.text });
    const shown = () => page.evaluate(() => [...document.querySelectorAll("#list .card")].some(c => c.textContent.indexOf("Edited on the other computer") >= 0));
    const live = await shown();
    await page.evaluate(() => window.restartDesk());
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => setTimeout(r, 30))));
    const afterStart = await shown();
    return { ok: live && afterStart, detail: { shownAtOnce: live, shownAfterAStart: afterStart } };
  } finally { await page.close(); }
}

/* sfp3: the other computer's layer for a catalog this desk never opened arrives; then Clear local changes, and the export of own work. */
/* The control (listed): the same layer once listed, as opening its catalog here lists it, is exported and cleared today. */
async function unopenedScene(listed) {
  const page = await boot();
  try {
    const ns = await page.evaluate(() => window.eNsFor("a-catalog-never-opened-here"));
    const text = JSON.stringify({ overrides: { c9: { t: "An edit made elsewhere" } }, custom: [{ id: "u:elsewhere", t: "An own card made elsewhere", cat: "info" }] });
    await arrive(page, { [ns + "Pack"]: text });
    if (listed) await page.evaluate(ns => { window.lsSet("eLayers", JSON.stringify(window.eLayers().concat([ns]))); }, ns);
    const r = await page.evaluate(ns => {
      const listed = window.eLayers().indexOf(ns) >= 0;
      let exported = null;
      try { exported = window.ownWorkFiles().some(f => JSON.stringify(f).indexOf("An own card made elsewhere") >= 0); } catch (e) { exported = "threw " + e.message; }
      window.clearLocalMemory();
      let p = null;
      try { p = JSON.parse(window.lsGet(ns + "Pack") || "null"); } catch (e) {}
      const cleared = !p || (!(p.overrides && Object.keys(p.overrides).length) && !(Array.isArray(p.custom) && p.custom.length));
      return { listed, exported, cleared };
    }, ns);
    return { ok: r.exported === true && r.cleared === true, detail: r };
  } finally { await page.close(); }
}

try {
  browser = await puppeteer.launch({ executablePath: E.browserPath("chrome"), headless: true, args: ["--hide-scrollbars"], protocolTimeout: 120000 });
  const legs = [
    ["sfp1", () => intentScene(false), "an own intent selected, an own intent before it deleted on another computer: the same intent stays selected"],
    ["sfp1c", () => intentScene(true), "the control, green today: the same deletion made on this desk keeps the same intent selected"],
    ["sfp2", departedScene, "an edit from another computer to a card this edition lacks, with its base: shown at once as an own card, as the next start shows it"],
    ["sfp3", () => unopenedScene(false), "a layer taken for a catalog never opened here: the export of own work carries it and Clear local changes takes it"],
    ["sfp3c", () => unopenedScene(true), "the control, green today: that layer listed as opening its catalog lists it is exported and cleared"],
  ];
  for (const [id, fn, line] of legs) {
    let r;
    try { r = await fn(); } catch (e) { r = { ok: false, detail: "threw " + (e && e.stack ? e.stack.split("\n").slice(0, 3).join(" / ") : e) }; }
    check(r.ok === true, id + " " + line, r.detail);
  }
} catch (e) { check(false, "run crashed: " + (e && e.stack ? e.stack : e)); }
finally {
  if (browser) await browser.close();
  try { fs.rmSync(lab, { recursive: true, force: true }); } catch (e) {}
}
if (checks !== EXPECTED) { fails++; console.log("  FAIL ran " + checks + " check(s), expected " + EXPECTED); }
console.log("RESULT checks=" + checks + " failed=" + fails);
process.exit(fails ? Math.min(fails, 63) : 0);
