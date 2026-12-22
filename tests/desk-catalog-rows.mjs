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
 *   x1 on a desk whose host lists the person's own files, those rows offer Delete as their last button and as the menu's last row,
 *      under a line, and the shipped sample's and a team's rows do not
 *   x2 Delete asks first, on its button: the file's name, where it goes, Cancel holding the focus; Cancel asks the host nothing
 *   x3 confirmed on a row not in use, the host is asked to delete that file, nothing is ejected, and the toast says where it went
 *   x4 the Delete key on the catalog in use asks on the row, says it is ejected first; confirmed, the host is asked to delete it and
 *      let it go, and only then is it put down, with no Undo
 *   x6 the right-click list reads Load or Eject; a line, Show in folder and Copy the path for a file in a folder; a line, Delete
 *      for one of the person's own; the shipped sample has no file acts; the two file acts ask the host by the file's name
 *   x5 where the host refuses, the toast says the file stays where it is, and the catalog in use is not put down
 *   x7 a catalog the desk also keeps on its list (one taken from elsewhere, as a sealed one is) and deleted while not in use is
 *      gone from the Library after a restart; put back in the folder, it is listed as a file again and loads from it
 *   s1 a search in the Library shows only what matches: of the catalogs the rows that hold the words and the groups that have one,
 *      of the replies the rows that hold them
 *   f1 Team catalogs folds by its row, the arrows pass over its rows, a search opens it, and its chevron opens it again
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

async function boot(withCatalog, host, before) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  if (before) await before(page);
  await page.setViewport({ width: 1280, height: 900, deviceScaleFactor: 1 });
  if (host) await page.evaluateOnNewDocument(host);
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

  /* ---- Delete, on a desk whose host lists the folder: the catalog in use (by its id), another of the person's own, the
     shipped sample and a team's catalog. What the host is asked is kept in order on window.__asked. ---- */
  const hostWith = refuse => () => {
    window.__asked = [];
    const rows = [
      { name: "mine.ec", mtime: 1767225600000, cards: 2, id: "mirabelka", rev: 1, own: true },
      { name: "other.ec", mtime: 1767225500000, cards: 2, id: "other-shop", rev: 1, own: true },
      { name: "team.ec", mtime: 1767225400000, cards: 2, id: "team-shop", rev: 1, own: false },
      { name: "sample-catalog.ec", mtime: 1767225300000, cards: 2, id: "sample-shop", rev: 1, builtIn: true, own: false },
    ];
    window.E_HOST = {
      catalogFolder: "C:/lab/catalogs",
      catalogFiles: () => Promise.resolve(rows),
      catalogEject: () => { window.__asked.push("eject"); },
      catalogFileAct: (name, act) => { window.__asked.push(act + " " + name); return Promise.resolve({ ok: true }); },
      deleteCatalogFile: (name, eject) => { window.__asked.push("delete " + name + (eject ? " let go" : ""));
        return Promise.resolve(window.__refuse ? { ok: false, reason: "failed" } : { ok: true }); },
    };
  };
  /* A file with no reply in it cannot be loaded, so its row says so and offers no Load, by pointer or by key. */
  const emptyHost = () => {
    const rows = [{ name: "bare.ec", mtime: 1767225700000, cards: 0, macros: 0, intents: 0, cats: 2, edition: "2026-12-01", id: "bare-shop", rev: 1, own: true },
      { name: "full.ec", mtime: 1767225600000, cards: 2, id: "full-shop", rev: 1, own: true }];
    window.E_HOST = { catalogFolder: "C:/lab/catalogs", catalogFiles: () => Promise.resolve(rows) };
  };
  const said = [];
  for (const [lang, words] of [["en", "No replies in it"], ["pl", "Nie zawiera odpowiedzi"]]) {
    const bare = await boot(true, emptyHost, p => p.evaluateOnNewDocument(l => { try { localStorage.setItem("eUiLang", l); } catch (e) {} }, lang));
    await bare.evaluate(() => window.openManage());
    await bare.waitForSelector('#mgCatList .ec-row[data-ec-file="bare.ec"]', { timeout: 15000 });
    await sleep(300);
    said.push(await bare.evaluate(words => {
      const row = n => document.querySelector('#mgCatList .ec-row[data-ec-file="' + n + '"]'), r = row("bare.ec");
      return { says: (r.querySelector(".ec-cnt") || {}).textContent === words, load: !!r.querySelector("[data-ec-load]"),
        del: !!r.querySelector("[data-ec-delete]"), full: !!row("full.ec").querySelector("[data-ec-load]"), cnt: (r.querySelector(".ec-cnt") || {}).textContent };
    }, words));
    await bare.close();
  }
  check(said.every(x => x.says && !x.load && x.del && x.full), "x8 a file with no replies says so in English and Polish and offers Delete but no Load, while a file with replies keeps Load", said);

  const hosted = await boot(true, hostWith(false));
  await hosted.evaluate(() => window.openManage());
  await hosted.waitForSelector('#mgCatList .ec-row[data-ec-file="other.ec"]', { timeout: 15000 });
  await sleep(300);
  const x1 = await hosted.evaluate(async () => {
    const row = n => document.querySelector('#mgCatList .ec-row[data-ec-file="' + n + '"]');
    const lastIsDel = n => { const acts = row(n) ? [...row(n).querySelectorAll("button.ec-act")] : []; return acts.length > 1 && acts[acts.length - 1].hasAttribute("data-ec-delete"); };
    const del = n => !!(row(n) && row(n).querySelector("button[data-ec-delete]"));
    row("other.ec").dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, button: 2, clientX: 200, clientY: 200 }));
    await new Promise(res => setTimeout(res, 50));
    const menu = [...document.querySelectorAll(".e-ctx")].pop();
    const kids = menu ? [...menu.children].map(k => k.classList.contains("menu-sep") ? "-" : k.textContent.trim()) : [];
    return { mine: lastIsDel("mine.ec"), other: lastIsDel("other.ec"), team: del("team.ec"), sample: del("sample-catalog.ec"),
      loaded: !!(row("mine.ec") && row("mine.ec").classList.contains("is-loaded")), menu: kids };
  });
  check(x1.mine && x1.other && !x1.team && !x1.sample && x1.loaded && x1.menu[x1.menu.length - 1] === "Delete" && x1.menu[x1.menu.length - 2] === "-",
    "x1 the person's own files offer Delete as the last button and the menu's last row under a line, the shipped sample's and a team's rows do not", x1);
  await hosted.keyboard.press("Escape");

  const x6 = await hosted.evaluate(async () => {
    const menuOf = async n => {
      const r = document.querySelector('#mgCatList .ec-row[data-ec-file="' + n + '"]');
      if (!r) return null;
      r.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, button: 2, clientX: 200, clientY: 200 }));
      await new Promise(res => setTimeout(res, 50));
      const menu = [...document.querySelectorAll(".e-ctx")].pop();
      const kids = menu ? [...menu.children].map(k => k.classList.contains("menu-sep") ? "-" : k.textContent.trim()) : [];
      return { menu, kids };
    };
    const shut = () => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    const out = {};
    for (const n of ["mine.ec", "other.ec", "team.ec", "sample-catalog.ec"]) { const m = await menuOf(n); out[n] = m ? m.kids : null; shut(); await new Promise(res => setTimeout(res, 50)); }
    window.__asked.length = 0;
    for (const word of ["Show in folder", "Copy the path"]) {
      const m = await menuOf("other.ec");
      const b = m && m.menu ? [...m.menu.querySelectorAll("button[role=menuitem]")].find(x => x.textContent.trim() === word) : null;
      if (b) b.click();
      await new Promise(res => setTimeout(res, 100));
    }
    out.asked = window.__asked.slice();
    window.__asked.length = 0;
    return out;
  });
  const fileActs = ["-", "Show in folder", "Copy the path"];
  check(JSON.stringify(x6["mine.ec"]) === JSON.stringify(["Eject"].concat(fileActs, ["-", "Delete"]))
    && JSON.stringify(x6["other.ec"]) === JSON.stringify(["Load"].concat(fileActs, ["-", "Delete"]))
    && JSON.stringify(x6["team.ec"]) === JSON.stringify(["Load"].concat(fileActs))
    && JSON.stringify(x6["sample-catalog.ec"]) === JSON.stringify(["Load"])
    && JSON.stringify(x6.asked) === JSON.stringify(["show other.ec", "copy other.ec"]),
    "x6 the right-click list: Load or Eject, then the file acts under a line, then Delete under its own; none for the shipped sample; the file acts ask the host by name", x6);
  await hosted.keyboard.press("Escape");

  const x2 = await hosted.evaluate(async () => {
    const b = document.querySelector('#mgCatList .ec-row[data-ec-file="other.ec"] button[data-ec-delete]');
    if (b) b.click();
    await new Promise(res => setTimeout(res, 300));
    const ask = document.getElementById("eDeleteAsk");
    const out = { title: ask ? ask.querySelector("h3").textContent : "", text: ask ? [...ask.querySelectorAll("p")].map(p => p.textContent) : [],
      focus: document.activeElement ? document.activeElement.id : "" };
    const stay = document.getElementById("eDeleteStay");
    if (stay) stay.click();
    await new Promise(res => setTimeout(res, 300));
    out.asked = window.__asked.slice();
    return out;
  });
  check(x2.title === "Delete other.ec?" && JSON.stringify(x2.text) === JSON.stringify(["The file goes to the Recycle Bin."]) && x2.focus === "eDeleteStay"
    && x2.asked.length === 0, "x2 Delete asks first, on its button, Cancel holding the focus, and Cancel asks the host nothing", x2);

  const x3 = await hosted.evaluate(async () => {
    document.querySelector('#mgCatList .ec-row[data-ec-file="other.ec"] button[data-ec-delete]').click();
    await new Promise(res => setTimeout(res, 300));
    const go = document.getElementById("eDeleteGo");
    if (go) go.click();
    await new Promise(res => setTimeout(res, 600));
    const toast = [...document.querySelectorAll("#toast, .toast, [role=status]")].map(x => x.textContent).join("|");
    return { asked: window.__asked.slice(), toast, loaded: document.querySelectorAll("#mgCatList .ec-row.is-loaded").length };
  });
  check(JSON.stringify(x3.asked) === JSON.stringify(["delete other.ec"]) && x3.toast.indexOf("other.ec is in the Recycle Bin.") > -1 && x3.loaded === 1,
    "x3 confirmed on a row not in use, the host deletes that file, nothing is ejected, and the toast says where it went", x3);

  const x4 = await hosted.evaluate(async () => {
    window.__asked.length = 0;
    const row = document.querySelector('#mgCatList .ec-row[data-ec-file="mine.ec"]');
    row.focus();
    row.dispatchEvent(new KeyboardEvent("keydown", { key: "Delete", bubbles: true, cancelable: true }));
    await new Promise(res => setTimeout(res, 300));
    const ask = document.getElementById("eDeleteAsk");
    const text = ask ? [...ask.querySelectorAll("p")].map(p => p.textContent) : [];
    const go = document.getElementById("eDeleteGo");
    if (go) go.click();
    await new Promise(res => setTimeout(res, 600));
    const toast = [...document.querySelectorAll("#toast, .toast, [role=status]")].map(x => x.textContent).join("|");
    return { text, asked: window.__asked.slice(), toast, undo: !!document.getElementById("eUndo") };
  });
  check(x4.text[0] === "It is ejected first, and the file goes to the Recycle Bin." && JSON.stringify(x4.asked) === JSON.stringify(["delete mine.ec let go", "eject"])
    && x4.toast.indexOf("mine.ec is in the Recycle Bin.") > -1 && !x4.undo,
    "x4 the Delete key on the catalog in use asks on the row; confirmed, the file goes first and the catalog is put down after, with no Undo", x4);
  await hosted.close();

  const refused = await boot(true, hostWith(true));
  await refused.evaluate(() => { window.__refuse = true; window.openManage(); });
  await refused.waitForSelector('#mgCatList .ec-row.is-loaded button[data-ec-delete]', { timeout: 15000 });
  await sleep(300);
  const x5 = await refused.evaluate(async () => {
    document.querySelector('#mgCatList .ec-row.is-loaded button[data-ec-delete]').click();
    await new Promise(res => setTimeout(res, 300));
    const go = document.getElementById("eDeleteGo");
    if (go) go.click();
    await new Promise(res => setTimeout(res, 600));
    const toast = [...document.querySelectorAll("#toast, .toast, [role=status]")].map(x => x.textContent).join("|");
    return { asked: window.__asked.slice(), toast, loaded: document.querySelectorAll("#mgCatList .ec-row.is-loaded").length, cards: document.querySelectorAll("#list .card").length };
  });
  check(JSON.stringify(x5.asked) === JSON.stringify(["delete mine.ec let go"]) && x5.toast.indexOf("mine.ec could not be moved to the Recycle Bin, so it stays where it is.") > -1
    && x5.loaded === 1 && x5.cards > 0, "x5 where the host refuses, the toast says the file stays where it is, and the catalog in use is not put down", x5);
  await refused.close();

  /* ---- x7: Delete takes the catalog off the desk's kept list too ---- */
  const seedDoc = JSON.parse(SEED_CATALOG), KEPT_ID = seedDoc.id;
  let labRows = [{ name: "kept.ec", mtime: 1767225600000, cards: seedDoc.cards.length, id: KEPT_ID, rev: seedDoc.rev, own: true }];
  const kept = JSON.stringify({ [KEPT_ID]: { id: KEPT_ID, at: 1767225000000, catalog: seedDoc, from: "kept.ec" } });
  const forgets = await boot(false, () => {
    window.__asked = [];
    window.E_HOST = {
      catalogFolder: "C:/lab/catalogs",
      catalogFiles: () => window.labRows(),
      catalogEject: () => {},
      readCatalogFile: name => window.labRead(name),
      deleteCatalogFile: (name, eject) => { window.__asked.push("delete " + name + (eject ? " let go" : "")); return window.labDelete(name); },
    };
  }, async pg => {
    await pg.exposeFunction("labRows", () => labRows);
    await pg.exposeFunction("labRead", name => (labRows.some(r => r.name === name) ? { name, text: SEED_CATALOG } : null));
    /* As the shell answers: the catalog's id with the yes, so the page can let go of what it keeps of it. */
    await pg.exposeFunction("labDelete", name => { labRows = labRows.filter(r => r.name !== name); return { ok: true, id: KEPT_ID }; });
    await pg.evaluateOnNewDocument(k => { try { if (localStorage.getItem("eKeptCatalogs") == null) localStorage.setItem("eKeptCatalogs", k); } catch (e) {} }, kept);
  });
  const libRows = async () => {
    await forgets.evaluate(() => window.openManage());
    await sleep(1500);
    return forgets.evaluate(() => [...document.querySelectorAll("#mgCatList .ec-row")].map(r =>
      (r.getAttribute("data-ec-file") ? "file:" + r.getAttribute("data-ec-file") : r.getAttribute("data-ec-kept") ? "kept:" + r.getAttribute("data-ec-kept") : "other")
      + (r.classList.contains("is-loaded") ? "+in-use" : "")));
  };
  const restart = async () => {
    await forgets.reload({ waitUntil: "load", timeout: 60000 });
    await forgets.waitForFunction(() => !document.querySelector(".e-launch-veil") && !!document.getElementById("settingsBtn"), { timeout: 30000 });
    await forgets.keyboard.press("Escape");
  };
  const before7 = await libRows();
  await forgets.evaluate(async () => {
    const b = document.querySelector('#mgCatList .ec-row[data-ec-file="kept.ec"] button[data-ec-delete]');
    if (b) b.click();
    await new Promise(res => setTimeout(res, 300));
    const go = document.getElementById("eDeleteGo");
    if (go) go.click();
    await new Promise(res => setTimeout(res, 600));
  });
  await restart();
  const afterRestart = await libRows();
  labRows = [{ name: "kept.ec", mtime: 1767226000000, cards: seedDoc.cards.length, id: KEPT_ID, rev: seedDoc.rev, own: true }];
  await restart();
  const restored = await libRows();
  await forgets.evaluate(async () => {
    const b = document.querySelector('#mgCatList .ec-row[data-ec-file="kept.ec"] button[data-ec-load]');
    if (b) b.click();
    await new Promise(res => setTimeout(res, 800));
    const yes = document.getElementById("ecYes");
    if (yes) yes.click();
    await new Promise(res => setTimeout(res, 1500));
  });
  await forgets.keyboard.press("Escape");
  const loadedRows = await libRows();
  const cards7 = await forgets.evaluate(() => document.querySelectorAll("#list .card").length);
  check(JSON.stringify(before7) === JSON.stringify(["file:kept.ec"])
    && JSON.stringify(afterRestart) === "[]"
    && JSON.stringify(restored) === JSON.stringify(["file:kept.ec"])
    && JSON.stringify(loadedRows) === JSON.stringify(["file:kept.ec+in-use"]) && cards7 > 0,
    "x7 a catalog the desk keeps on its list, deleted while not in use, is gone from the Library after a restart; put back in the folder it is a file row again and loads",
    { before: before7, afterRestart, restored, loadedRows, cards: cards7 });
  await forgets.close();

  /* ---- a search and the two folding groups, on a desk on a team ---- */
  const teamed = await boot(true, () => {
    const rows = [
      { name: "team.ec", mtime: 1767225400000, cards: 2, id: "team-shop", rev: 1, own: false, leadSigned: true },
      { name: "gadfly.ec", mtime: 1767225300000, cards: 2, id: "gadfly-shop", rev: 1, own: true },
      { name: "other.ec", mtime: 1767225200000, cards: 2, id: "other-shop", rev: 1, own: true },
    ];
    window.E_HOST = {
      catalogFolder: "C:/lab/catalogs",
      catalogFiles: () => Promise.resolve(rows),
      catalogEject: () => {},
      teamJoin: op => Promise.resolve(op === "content" ? { team: "t-1", told: true, private: [], listed: ["team-shop"], teamPins: [] } : { sealed: null, join: null, leads: [] }),
      onTeamJoin: () => {},
      onCatalogCopy: () => {},
    };
  });
  await teamed.evaluate(() => window.openManage());
  await teamed.waitForSelector('#mgCatList .ec-pn[data-ec-panel="Team catalogs"] .ec-row', { timeout: 15000 });
  await sleep(500);
  const seen = () => teamed.evaluate(() => {
    const shown = sel => [...document.querySelectorAll(sel)].filter(e => e.getClientRects().length);
    return { rows: shown("#mgCatList .ec-row").map(r => r.querySelector(".ec-title b").textContent),
      groups: shown("#mgCatList .ec-pn").map(p => p.getAttribute("data-ec-panel")),
      replies: shown("#libPage .mg-card-row").map(r => r.textContent), local: shown("#libPage .ec-here .set-row").length };
  });
  const find = async words => {
    await teamed.evaluate(() => { const i = document.getElementById("intent"); i.value = ""; i.dispatchEvent(new Event("input", { bubbles: true })); });
    if (words) await teamed.type("#intent", words);
    await sleep(600);
  };
  await find("gadfly");
  const s1 = await seen();
  await find("bowl");
  const s1b = await seen();
  await find("");
  const s1c = await seen();
  check(JSON.stringify(s1.rows) === '["gadfly.ec"]' && JSON.stringify(s1.groups) === '["Personal catalogs"]' && s1.local === 0
    && s1b.rows.length === 0 && s1b.replies.length > 0 && s1b.replies.every(x => /bowl/i.test(x)) && s1c.rows.length >= 3,
    "s1 a search shows only the catalog rows, groups and replies that match, and all come back when it is cleared",
    { gadfly: s1, bowl: { rows: s1b.rows, replies: s1b.replies.length, odd: s1b.replies.filter(x => !/bowl/i.test(x)).slice(0, 2) }, cleared: s1c.rows });

  await teamed.click('.sx-sec[data-lm="data"]');
  await sleep(300);
  const head = '#mgCatList .ec-pn[data-ec-panel="Team catalogs"] .ec-group';
  const expanded = () => teamed.evaluate(sel => (document.querySelector(sel + " button") || { getAttribute: () => null }).getAttribute("aria-expanded"), head);
  const open0 = await seen();
  await teamed.click(head + " > span");
  await sleep(200);
  const shut = await seen(), shutSaid = await expanded();
  await teamed.evaluate(() => [...document.querySelectorAll("#mgCatList .ec-row")].find(r => r.getClientRects().length).focus());
  await teamed.keyboard.press("Home");
  const home = await teamed.evaluate(() => { const r = document.activeElement.closest(".ec-pn"); return r && r.getAttribute("data-ec-panel"); });
  await find("team");
  const opened = await seen();
  await find("");
  await teamed.click('.sx-sec[data-lm="data"]');
  await sleep(300);
  const again = await seen();
  const chevron = await teamed.$(head + " button");
  if (chevron) await chevron.click();
  await sleep(200);
  const reopened = await seen();
  check(open0.rows.includes("team.ec") && !shut.rows.includes("team.ec") && shutSaid === "false" && home === "Personal catalogs"
    && opened.rows.includes("team.ec") && !again.rows.includes("team.ec") && reopened.rows.includes("team.ec") && (await expanded()) === "true",
    "f1 Team catalogs folds by its row and passes under the arrows, a search opens it, and its chevron opens it again",
    { open: open0.rows, shut: shut.rows, shutSaid, home, opened: opened.rows, again: again.rows, reopened: reopened.rows });
  await teamed.close();
} catch (e) {
  check(false, "run crashed: " + e.message, e.stack);
} finally {
  if (browser) await browser.close();
  try { fs.rmSync(lab, { recursive: true, force: true }); } catch (e) {}
}

console.log("#counts checks=" + checks + " skipped=0 failed=" + fails + " expected=16");
console.log(checks + " checks, " + fails + " failed");
process.exit(fails || checks !== 16 ? 1 : 0);
