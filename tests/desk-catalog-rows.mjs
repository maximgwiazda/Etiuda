/* A scenario door for a desk with no catalog, and the Library's catalog rows under the pointer and the keys.
 *
 *   node tools/gate-run.mjs file tests/desk-catalog-rows.mjs
 *
 * Headless Chrome on the built engine page, no window of the desk's own.
 *   n1 a desk with no catalog offers "Add a scenario" under the empty line of the scenario panel, as it offers a category
 *      and a reply
 *   n2 pressing it opens the scenario editor, and saving a scenario written there puts a row in the panel and keeps the door
 *   r1 a catalog's row in the Library's Catalog & data answers a right click with its own buttons' words
 *   r2 and a double click on it does what its first button does (the catalog in use is ejected)
 *   r3 the rows stand as one stop in the Tab order, and the arrows, Home and End walk them
 *   r4 Enter on a row does what the double click does
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const E = require("./engine.js");
const { seatPage } = require("./seat-page.js");
const puppeteer = require("puppeteer-core");

const PRIO = E.belowNormal();
console.log("       this run at " + (PRIO.below ? "below-normal" : "priority " + PRIO.priority) + " priority");

let fails = 0, checks = 0;
const check = (ok, what, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + what + (ok || detail === undefined ? "" : ": " + JSON.stringify(detail)));
  if (!ok) fails++;
};
const sleep = ms => new Promise(r => setTimeout(r, ms));

const lab = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-catrows-"));
fs.copyFileSync(E.ENGINE_PATH, path.join(lab, "etiuda.html"));
const SEED_CATALOG = fs.readFileSync(path.join(E.ROOT, "shell", "sample-catalog.ec"), "utf8");
const url = "file:///" + path.join(lab, "etiuda.html").replace(/\\/g, "/");
let browser = null;

async function boot(withCatalog) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: 1280, height: 900, deviceScaleFactor: 1 });
  await page.evaluateOnNewDocument(() => {
    try {
      for (const [k, v] of [
        ["eTourDone_v3", "1"], ["eTourInvite_v3", "1"], ["eFirstSigninSeen", "1"], ["eAgent", "Bench Agent"],
        ["eNameAsked", "1"], ["eTheme", "light"], ["eRail", "1"],
      ]) localStorage.setItem(k, v);
    } catch (e) {}
  });
  await seatPage(page);
  if (withCatalog) await E.seedCatalog(page, SEED_CATALOG);
  await page.goto(url, { waitUntil: "load", timeout: 60000 });
  if (withCatalog) {
    await page.waitForFunction(() => !!document.getElementById("ecYes") || document.querySelectorAll("#list .card").length > 0, { timeout: 30000 });
    const yes = await page.$("#ecYes");
    if (yes) await page.click("#ecYes");
    await page.waitForFunction(() => document.querySelectorAll("#list .card").length > 0 && !document.getElementById("ecYes")
      && !document.querySelector(".e-launch-veil"), { timeout: 30000 });
  } else {
    await page.waitForFunction(() => !!document.querySelector("#intentRailList .rail-empty") && !document.querySelector(".e-launch-veil"), { timeout: 30000 });
  }
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => document.body.classList.contains("rail-on") && document.body.classList.contains("rail-ready")
    && getComputedStyle(document.getElementById("intentRail")).opacity === "1", { timeout: 30000 });
  return page;
}

try {
  browser = await puppeteer.launch({ executablePath: E.browserPath("chrome"), headless: true, args: ["--hide-scrollbars"], protocolTimeout: 120000 });

  /* ---- the desk with no catalog ---- */
  try {
  const bare = await boot(false);
  const n1 = await bare.evaluate(() => {
    const box = document.getElementById("intentRailList"), add = document.getElementById("railAddIntent");
    return { empty: !!box.querySelector(".rail-empty"), inBox: !!add && box.contains(add), text: add ? add.textContent.trim() : "", rows: box.querySelectorAll(".rail-item").length };
  });
  check(n1.empty && n1.inBox && n1.rows === 0 && n1.text.indexOf("Add a scenario") >= 0, "n1 with no catalog the scenario panel says it is empty and offers Add a scenario", n1);

  await bare.click("#railAddIntent");
  await bare.waitForSelector("#ieSave", { timeout: 10000 });
  const title = await bare.evaluate(() => (document.querySelector("#modal .modal-card h2, #modal h2, #modal .dlg-title") || {}).textContent || "");
  const field = await bare.evaluate(() => { const f = document.querySelector('[id^="ie_clause_"]'); return f ? f.id : ""; });
  await bare.type("#" + field, "a delayed order");
  await bare.click("#ieSave");
  await sleep(400);
  const n2 = await bare.evaluate(() => {
    const box = document.getElementById("intentRailList");
    return { rows: box.querySelectorAll(".rail-item").length, door: !!document.getElementById("railAddIntent"), title: (document.querySelector("#modal h2") || {}).textContent || "" };
  });
  check(/new scenario/i.test(title) && n2.rows === 1 && n2.door, "n2 Add a scenario opens the scenario editor, and the one saved there stands in the panel with the door below it", { title, field, ...n2 });
  await bare.close();
  } catch (e) { check(false, "n2 the scenario door: " + e.message); }

  /* ---- the Library's catalog rows ---- */
  const page = await boot(true);
  await page.evaluate(() => window.openManage());
  await page.waitForSelector("#mgCatList .ec-row", { timeout: 15000 });
  await sleep(300);

  const r1 = await page.evaluate(async () => {
    const row = document.querySelector("#mgCatList .ec-row");
    const acts = [...row.querySelectorAll("button.ec-act")].map(b => b.getAttribute("aria-label"));
    row.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, button: 2, clientX: 200, clientY: 200 }));
    await new Promise(r => setTimeout(r, 50));
    const menu = [...document.querySelectorAll(".e-ctx button[role=menuitem]")].map(b => b.textContent.trim());
    return { acts, menu };
  });
  check(r1.acts.length > 0 && JSON.stringify(r1.acts) === JSON.stringify(r1.menu), "r1 a right click on a catalog's row offers the words of its own buttons", r1);
  await page.keyboard.press("Escape");

  /* a second row to walk to: a copy of the first, standing under it */
  const r3 = await page.evaluate(async () => {
    const box = document.getElementById("mgCatList"), first = box.querySelector(".ec-row");
    const copy = first.cloneNode(true);
    copy.classList.remove("is-loaded");
    first.after(copy);
    const rows = [...box.querySelectorAll(".ec-row")];
    rows.forEach((r, i) => { r.tabIndex = i ? -1 : 0; });
    const key = (el, k) => el.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }));
    first.focus();
    const stops = () => rows.filter(r => r.tabIndex === 0).length;
    key(first, "ArrowDown");
    const afterDown = document.activeElement === rows[1];
    const stopsAfter = stops() === 1 && rows[1].tabIndex === 0;
    key(rows[1], "ArrowUp");
    const afterUp = document.activeElement === rows[0];
    key(rows[0], "End");
    const afterEnd = document.activeElement === rows[rows.length - 1];
    key(rows[rows.length - 1], "Home");
    const afterHome = document.activeElement === rows[0];
    copy.remove();
    return { afterDown, stopsAfter, afterUp, afterEnd, afterHome, rows: rows.length };
  });
  check(r3.rows === 2 && r3.afterDown && r3.stopsAfter && r3.afterUp && r3.afterEnd && r3.afterHome, "r3 the arrows, Home and End walk the rows, and one row is the Tab stop", r3);

  const r2 = await page.evaluate(async () => {
    const row = document.querySelector("#mgCatList .ec-row.is-loaded");
    if (!row) return { loaded: false };
    window.__ejected = 0;
    const name = row.querySelector(".ec-title b").textContent;
    row.querySelector(".ec-title b").dispatchEvent(new MouseEvent("dblclick", { bubbles: true, cancelable: true, detail: 2 }));
    await new Promise(r => setTimeout(r, 600));
    const toast = [...document.querySelectorAll("#toast, .toast, [role=status]")].map(x => x.textContent).join("|");
    return { loaded: true, name, toast, cards: document.querySelectorAll("#list .card").length, loadedRows: document.querySelectorAll("#mgCatList .ec-row.is-loaded").length };
  });
  check(r2.loaded && r2.loadedRows === 0 && /ejected/i.test(r2.toast), "r2 a double click on the catalog in use ejects it", r2);
  await page.close();

  const keyed = await boot(true);
  await keyed.evaluate(() => window.openManage());
  await keyed.waitForSelector("#mgCatList .ec-row.is-loaded", { timeout: 15000 });
  await sleep(300);
  const r4 = await keyed.evaluate(async () => {
    const row = document.querySelector("#mgCatList .ec-row.is-loaded");
    row.focus();
    row.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
    await new Promise(r => setTimeout(r, 600));
    const toast = [...document.querySelectorAll("#toast, .toast, [role=status]")].map(x => x.textContent).join("|");
    return { toast, loadedRows: document.querySelectorAll("#mgCatList .ec-row.is-loaded").length };
  });
  check(r4.loadedRows === 0 && /ejected/i.test(r4.toast), "r4 Enter on the row of the catalog in use does what the double click does", r4);
  await keyed.close();
} catch (e) {
  check(false, "run crashed: " + e.message, e.stack);
} finally {
  if (browser) await browser.close();
  try { fs.rmSync(lab, { recursive: true, force: true }); } catch (e) {}
}

console.log("#counts checks=" + checks + " skipped=0 failed=" + fails + " expected=6");
console.log(checks + " checks, " + fails + " failed");
process.exit(fails || checks !== 6 ? 1 : 0);
