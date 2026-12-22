/* The Library's Saved copies as a bubble hung from its button, under the pointer and the keys.
 *
 *   node tools/gate-run.mjs file tests/desk-saved-copies.mjs
 *
 * Headless Chrome on the built engine page, no window of the desk's own. The host is a stand-in that keeps invented saved
 * copies of the sample catalog, and writes down what it is asked.
 *   sc1  Saved copies… opens a blue bubble hung from its button, not a page: the Library's list stays, with no Back to the
 *        Library and no second crumb; the bubble holds its title, the list and Close
 *   sc2  560 px wide at most and 24 px less than the window at least; its height follows the list, 560 px at most
 *   sc3  a list longer than the bubble scrolls, fading at its foot while more is below and not at the end
 *   sc4  below the button where 320 px or more is free there, else above it, and never over the title band
 *   sc5  Open is a button with its word and its title, in English and in Polish
 *   sc6  with nothing kept the bubble says there are no copies yet, then the one sentence, in English and in Polish
 *   sc7  one Tab stop: the focus starts on the first row, and Tab goes on into that row's buttons and then to Close
 *   sc8  Up and Down walk the copies across every file's group, Home and End go to the ends, the walked row in view
 *   sc9  the ring of the walked row is white, 2 px, inside the row
 *   sc10 a click walks to the row and opens nothing
 *   sc11 a double click on a row presses Open, never Put back
 *   sc12 Enter on a row presses Open, never Put back
 *   sc13 a double click's second press, and Enter's repeat, never reach the offer's Confirm
 *   sc14 Put back keeps the bubble open, repaints it and offers Undo; Undo puts the replaced bytes back
 *   sc15 Escape, Close and a press outside each close the bubble, and the focus returns to the button
 *   sc16 right click on a row: Open, Put back where the row has it, Export…; the list stands above the bubble
 *   sc17 Escape closes the list first, then the bubble
 *   sc18 Shift+F10 and the Menu key open the same list
 *   sc19 Export… saves that copy as a catalog file without loading it, and a press in the list keeps the bubble open
 *   sc20 Open from the list closes the bubble and shows the offer
 *   sc21 in a low window a walked row scrolls clear of the fade at the list's foot
 *   sc22 the row the right-click list was asked on keeps its ring while the list is open, and only then
 *   sc23 the lines between rows are straight, from the text's left edge to the buttons' right edge
 * No content: the shipped sample catalog, and invented file names.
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

const lab = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-savedcopies-"));
fs.copyFileSync(E.ENGINE_PATH, path.join(lab, "etiuda.html"));
const SEED_CATALOG = fs.readFileSync(path.join(E.ROOT, "shell", "sample-catalog.ec"), "utf8");
/* A saved copy differs from the catalog in use, so opening it asks. */
const COPY = (() => { const d = JSON.parse(SEED_CATALOG); d.rev = (+d.rev || 1) + 1; return JSON.stringify(d, null, 1) + "\n"; })();
const url = "file:///" + path.join(lab, "etiuda.html").replace(/\\/g, "/");
let browser = null;

const DAY = 864e5, T0 = Date.UTC(2026, 11, 15, 17, 20);
/* Two files' groups: the desk's own with four copies, the newest current and three that go back in place, and a file
   elsewhere whose copies open only. `more` copies of the second make the list longer than the bubble. */
function savedList(more) {
  const own = { path: "C:/lab/catalogs/harbour-lamps-0a1b2c3d.ec", name: "harbour-lamps-0a1b2c3d.ec", place: "own" };
  const other = { path: "D:/elsewhere/garden.ec", name: "garden.ec", place: "other", dir: "D:/elsewhere" };
  const v = (f, i, extra) => Object.assign({}, f, { sha: (f.place === "own" ? "a" : "b") + i, first: T0 - i * DAY, rev: 7 - i, date: "",
    cards: 248, macros: 300, intents: 75, cats: 17 }, extra);
  const list = [v(own, 0, { current: true, mine: true }), v(own, 1, { put: true, mine: true }), v(own, 2, { put: true, mine: true }), v(own, 3, { put: true, mine: true })];
  for (let i = 0; i < 3 + (more || 0); i++) list.push(v(other, 10 + i, {}));
  return list;
}

/* The host: what is asked is kept in order on window.__asked. Its list and the copy's text come in as arguments. */
const hostWith = (list, copy) => {
  window.__asked = [];
  window.__saved = list;
  window.E_HOST = {
    historyList: () => Promise.resolve(window.__saved),
    historyRead: (sha, p) => { window.__asked.push("read " + sha); return Promise.resolve({ name: p.split("/").pop(), text: copy }); },
    historyPut: (sha, p) => {
      window.__asked.push("put " + sha);
      const was = window.__saved.find(x => x.path === p && x.current);
      window.__saved = window.__saved.map(x => x.path !== p ? x : Object.assign({}, x, { current: x.sha === sha, put: x.sha !== sha }));
      return Promise.resolve({ ok: true, replaced: was ? was.sha : "" });
    },
    chooseCatalogSave: (title, name) => { window.__asked.push("choose " + name); return Promise.resolve({ name: "chosen.ec" }); },
    writeCatalogSave: (text, from) => { window.__asked.push("write " + text.length + (from ? " from " + from.id : "")); window.__written = text; return Promise.resolve({ name: "chosen.ec", ok: true, back: text }); },
  };
};

async function boot(o) {
  o = o || {};
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: o.width || 1280, height: o.height || 900, deviceScaleFactor: 1 });
  await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  await page.evaluateOnNewDocument(hostWith, o.list || savedList(0), COPY);
  await page.evaluateOnNewDocument(lang => {
    try {
      for (const [k, v] of [
        ["eTourDone_v3", "1"], ["eTourInvite_v3", "1"], ["eFirstSigninSeen", "1"], ["eAgent", "Bench Agent"],
        ["eNameAsked", "1"], ["eTheme", "light"], ["eRail", "1"], ["eUiLang", lang],
      ]) localStorage.setItem(k, v);
    } catch (e) {}
  }, o.lang || "en");
  await seatPage(page);
  await E.seedCatalog(page, SEED_CATALOG);
  await page.goto(url, { waitUntil: "load", timeout: 60000 });
  await page.waitForFunction(() => !!document.getElementById("ecYes") || document.querySelectorAll("#list .card").length > 0, { timeout: 30000 });
  if (await page.$("#ecYes")) await page.click("#ecYes");
  await page.waitForFunction(() => document.querySelectorAll("#list .card").length > 0 && !document.getElementById("ecYes")
    && !document.querySelector(".e-launch-veil"), { timeout: 30000 });
  await page.evaluate(() => document.documentElement.classList.add("e-still"));
  await page.keyboard.press("Escape");
  await page.evaluate(() => window.openManage());
  await page.waitForSelector('#screenHost .sx-sec[data-lm="data"]', { timeout: 15000 });
  await page.evaluate(() => document.querySelector('#screenHost .sx-sec[data-lm="data"]').click());
  await page.waitForSelector("#mgHistory", { timeout: 15000 });
  await page.evaluate(() => { const b = document.getElementById("mgHistory"); b.scrollIntoView({ block: "center" }); });
  await sleep(200);
  return page;
}
/* Press the button as a person does, and wait for the bubble. */
async function openBubble(page) {
  const b = await page.evaluate(() => { const r = document.getElementById("mgHistory").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await page.mouse.click(b.x, b.y);
  await page.waitForFunction(() => !!document.querySelector("#ehBub [data-eh-open], #ehBub .eh-empty, #ehView [data-eh-open]"), { timeout: 10000 }).catch(() => null);
  await sleep(250);
}
const shut = page => page.evaluate(() => !document.getElementById("ehBub") || !document.getElementById("ehBub").isConnected);
const focusIsButton = page => page.evaluate(() => document.activeElement === document.getElementById("mgHistory"));
const rowCentre = (page, i) => page.evaluate(i => {
  const r = document.querySelectorAll("#ehBub .eh-row")[i];
  if (!r) return null;
  r.scrollIntoView({ block: "nearest" });
  const b = r.querySelector(".ec-name").getBoundingClientRect();
  return { x: b.left + 4, y: b.top + b.height / 2 };
}, i);
const asked = page => page.evaluate(() => window.__asked.slice());
const offerUp = page => page.evaluate(() => !!document.getElementById("eCatalogOffer") && !!document.getElementById("ecYes"));
const menuRows = page => page.evaluate(() => { const m = [...document.querySelectorAll(".menu.e-ctx")].pop(); return m ? [...m.querySelectorAll("[role=menuitem]")].map(b => b.textContent.trim()) : []; });

try {
  browser = await puppeteer.launch({ executablePath: E.browserPath("chrome"), headless: true, args: ["--hide-scrollbars"], protocolTimeout: 120000 });

  /* ---- shape and place ---- */
  try {
    const page = await boot();
    await openBubble(page);
    const s1 = await page.evaluate(() => {
      const bub = document.getElementById("ehBub"), host = document.getElementById("screenHost");
      const crumb = host.querySelector(".sx-crumb");
      const all = host.textContent;
      /* The family's fill, as any bubble on this page wears it. */
      const probe = document.body.appendChild(document.createElement("div"));
      probe.className = "bub";
      const blue = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return { bubble: !!bub && bub.classList.contains("bub"), fill: bub ? getComputedStyle(bub).backgroundColor : "", blue,
        side: bub ? bub.getAttribute("data-side") : "", title: bub ? (bub.querySelector("h3") || {}).textContent : "",
        close: bub ? ((bub.querySelector("#ehClose") || {}).textContent || "").trim() : "", rows: bub ? bub.querySelectorAll(".eh-row").length : 0,
        list: !!host.querySelector("#mgCatList"), back: all.indexOf("Back to the Library") > -1, crumb: crumb ? crumb.textContent : "" };
    });
    check(s1.bubble && s1.fill === s1.blue && (s1.side === "below" || s1.side === "above") && s1.title === "Saved copies" && s1.close === "Close"
      && s1.rows === 7 && s1.list && !s1.back && s1.crumb.indexOf("Saved copies") < 0,
      "sc1 Saved copies… opens a blue bubble hung from its button over the Library's list, with its title, the copies and Close, and no page, Back or crumb", s1);

    const s2 = await page.evaluate(() => {
      const bub = document.getElementById("ehBub"), r = bub.getBoundingClientRect(), b = document.getElementById("mgHistory").getBoundingClientRect();
      const tip = bub.querySelector(".bub-tip").getBoundingClientRect(), tx = tip.left + tip.width / 2;
      return { w: Math.round(r.width), h: Math.round(r.height), below: r.top > b.bottom, tipOnButton: tx > b.left && tx < b.right, side: bub.getAttribute("data-side") };
    });
    check(s2.w === 560 && s2.h <= 560 && s2.h > 200 && s2.below && s2.side === "below" && s2.tipOnButton,
      "sc2 at 1280 px the bubble is 560 px wide, its height follows the list, and it hangs below its button with the pointer on it", s2);
    await page.close();

    const narrow = await boot({ width: 540, height: 900 });
    await openBubble(narrow);
    const s2b = await narrow.evaluate(() => { const r = document.getElementById("ehBub").getBoundingClientRect(); return { w: Math.round(r.width), left: Math.round(r.left), right: Math.round(innerWidth - r.right) }; });
    check(s2b.w === 516 && s2b.left >= 12 && s2b.right >= 12, "sc2 in a window 540 px wide the bubble is 24 px narrower than the window", s2b);
    await narrow.close();

    const long = await boot({ list: savedList(12) });
    await openBubble(long);
    const s3 = await long.evaluate(async () => {
      const bub = document.getElementById("ehBub"), sc = document.getElementById("ehView");
      const mask = () => getComputedStyle(sc).webkitMaskImage || getComputedStyle(sc).maskImage || "none";
      const at = { h: Math.round(bub.getBoundingClientRect().height), scrolls: sc.scrollHeight > sc.clientHeight + 4, top: mask() };
      sc.scrollTop = sc.scrollHeight;
      await new Promise(r => setTimeout(r, 150));
      at.end = mask();
      at.closeShown = (() => { const c = document.getElementById("ehClose").getBoundingClientRect(), b = bub.getBoundingClientRect(); return c.bottom <= b.bottom && c.top >= b.top; })();
      return at;
    });
    check(s3.h <= 560 && s3.scrolls && s3.top !== "none" && s3.end === "none" && s3.closeShown,
      "sc3 a long list scrolls between the title and Close, 560 px at most, fading at its foot while more is below and not at the end", s3);
    await long.close();

    const low = await boot({ height: 600 });
    await openBubble(low);
    const s4 = await low.evaluate(() => {
      const bub = document.getElementById("ehBub"), r = bub.getBoundingClientRect(), b = document.getElementById("mgHistory").getBoundingClientRect();
      const band = document.querySelector("header .row").getBoundingClientRect();
      return { side: bub.getAttribute("data-side"), free: Math.round(innerHeight - b.bottom), top: Math.round(r.top), band: Math.round(band.bottom),
        above: r.bottom <= b.top, h: Math.round(r.height) };
    });
    check(s4.free < 320 && s4.side === "above" && s4.above && s4.top >= s4.band && s4.h <= 560,
      "sc4 with less than 320 px free below its button the bubble hangs above it, and never over the title band", s4);
    await low.close();

    const short = await boot({ height: 560, list: savedList(6) });
    await openBubble(short);
    const clear = [];
    const n21 = await short.evaluate(() => document.querySelectorAll("#ehBub .eh-row").length);
    for (let i = 1; i < n21; i++) {
      await short.keyboard.press("ArrowDown");
      await sleep(60);
      clear.push(await short.evaluate(() => {
        const sc = document.getElementById("ehView"), r = document.activeElement.getBoundingClientRect(), s = sc.getBoundingClientRect();
        const end = sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 1;
        return end || r.bottom <= s.bottom - 25 ? 1 : Math.round(s.bottom - r.bottom);
      }));
    }
    check(n21 > 4 && clear.every(x => x === 1), "sc21 in a low window each walked row scrolls clear of the fade at the list's foot", { n21, clear });
    await short.close();
  } catch (e) { check(false, "sc1-sc4 the bubble's shape: " + e.message); }

  /* ---- words ---- */
  try {
    const page = await boot();
    await openBubble(page);
    const en = await page.evaluate(() => { const b = document.querySelector("#ehBub [data-eh-open]"); return { word: b.textContent.trim(), title: b.title }; });
    await page.close();
    const pl = await boot({ lang: "pl" });
    await openBubble(pl);
    const plw = await pl.evaluate(() => { const b = document.querySelector("#ehBub [data-eh-open]"), bub = document.getElementById("ehBub");
      return { word: b.textContent.trim(), title: b.title, head: bub.querySelector("h3").textContent, close: bub.querySelector("#ehClose").textContent.trim() }; });
    await pl.close();
    check(en.word === "Open" && en.title === "Open this copy" && plw.word === "Otwórz" && plw.title === "Otwórz tę kopię" && plw.head === "Zapisane kopie" && plw.close === "Zamknij",
      "sc5 Open is a button with its word and its title, in English and in Polish", { en, pl: plw });

    const none = await boot({ list: [] });
    await openBubble(none);
    const said = pg => pg.evaluate(() => { const b = document.getElementById("ehBub"); return b ? { text: ((b.querySelector("#ehView") || {}).textContent || "").replace(/\s+/g, " ").trim(), rows: b.querySelectorAll(".eh-row").length } : null; });
    const s6 = await said(none);
    await none.close();
    const nonePl = await boot({ list: [], lang: "pl" });
    await openBubble(nonePl);
    const s6pl = await said(nonePl);
    await nonePl.close();
    check(!!s6 && s6.rows === 0 && s6.text === "No copies yet. Each catalog file this desk opens or saves leaves a copy here, kept for 30 days."
      && !!s6pl && s6pl.text.indexOf("Nie ma jeszcze żadnych kopii. ") === 0 && s6pl.text.length > 40,
      "sc6 with nothing kept the bubble says there are no copies yet, then the one sentence, in English and in Polish", { s6, s6pl });
  } catch (e) { check(false, "sc5-sc6 the words: " + e.message); }

  /* ---- the keys ---- */
  try {
    const page = await boot({ list: savedList(12) });
    await openBubble(page);
    const s7a = await page.evaluate(() => {
      const rows = [...document.querySelectorAll("#ehBub .eh-row")];
      const stops = [...document.querySelectorAll("#ehBub .eh-row, #ehBub .eh-row button")].filter(x => x.tabIndex >= 0);
      return { first: document.activeElement === rows[0], stops: stops.map(x => x.classList.contains("eh-row") ? "row" + rows.indexOf(x) : "button" + rows.indexOf(x.closest(".eh-row"))) };
    });
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Tab");
    const t1 = await page.evaluate(() => { const a = document.activeElement, rows = [...document.querySelectorAll("#ehBub .eh-row")]; return { tag: a.tagName, row: rows.indexOf(a.closest(".eh-row")), word: a.textContent.trim().slice(0, 40) }; });
    await page.keyboard.press("Tab");
    const t2 = await page.evaluate(() => { const a = document.activeElement, rows = [...document.querySelectorAll("#ehBub .eh-row")]; return { row: rows.indexOf(a.closest(".eh-row")), word: a.textContent.trim().slice(0, 40) }; });
    await page.keyboard.press("Tab");
    const t3 = await page.evaluate(() => document.activeElement.id);
    check(s7a.first && JSON.stringify(s7a.stops) === JSON.stringify(["row0", "button0"]) && t1.tag === "BUTTON" && t1.row === 1 && t1.word === "Put back"
      && t2.row === 1 && t2.word === "Open" && t3 === "ehClose",
      "sc7 the focus starts on the first row, the rows are one Tab stop, and Tab goes into the walked row's buttons and then to Close", { s7a, t1, t2, t3 });

    await page.evaluate(() => document.querySelectorAll("#ehBub .eh-row")[0].focus());
    const walk = [];
    for (const k of ["ArrowDown", "ArrowDown", "ArrowDown", "ArrowDown", "ArrowUp", "End", "Home"]) {
      await page.keyboard.press(k);
      walk.push(await page.evaluate(() => [...document.querySelectorAll("#ehBub .eh-row")].indexOf(document.activeElement)));
      if (k === "End") {
        walk.push(await page.evaluate(() => { const r = document.activeElement.getBoundingClientRect(), s = document.getElementById("ehView").getBoundingClientRect(); return r.top >= s.top - 1 && r.bottom <= s.bottom + 1; }));
      }
    }
    const n = await page.evaluate(() => document.querySelectorAll("#ehBub .eh-row").length);
    check(JSON.stringify(walk) === JSON.stringify([1, 2, 3, 4, 3, n - 1, true, 0]),
      "sc8 Down walks from the last copy of one file to the first of the next, Up back, End and Home to the ends, the walked row scrolled into view", { walk, n });

    await page.keyboard.press("ArrowDown");
    const s9 = await page.evaluate(() => { const cs = getComputedStyle(document.activeElement); return { style: cs.outlineStyle, width: cs.outlineWidth, color: cs.outlineColor, offset: parseFloat(cs.outlineOffset) }; });
    check(s9.style === "solid" && s9.width === "2px" && s9.color === "rgb(255, 255, 255)" && s9.offset <= -2,
      "sc9 the walked row's ring is white, 2 px, inside the row", s9);
    await page.close();
  } catch (e) { check(false, "sc7-sc9 the keys: " + e.message); }

  /* ---- the pointer: click, double click, Enter ---- */
  try {
    const page = await boot();
    await openBubble(page);
    const c2 = await rowCentre(page, 2);
    await page.mouse.click(c2.x, c2.y);
    await sleep(300);
    const s10 = await page.evaluate(() => ({ at: [...document.querySelectorAll("#ehBub .eh-row")].indexOf(document.activeElement), asked: window.__asked.slice() }));
    check(s10.at === 2 && s10.asked.length === 0 && !(await shut(page)), "sc10 a click walks to the row and opens nothing", s10);

    await page.mouse.click(c2.x, c2.y, { count: 2 });
    await sleep(700);
    const s11 = { asked: await asked(page), shut: await shut(page), offer: await offerUp(page) };
    check(JSON.stringify(s11.asked) === JSON.stringify(["read a2"]) && s11.shut && s11.offer,
      "sc11 a double click on a row with Put back presses Open: the copy is read and offered, the bubble closes, nothing is put back", s11);
    await page.close();

    const keyed = await boot();
    await openBubble(keyed);
    await keyed.keyboard.press("ArrowDown");
    await keyed.keyboard.press("Enter");
    await sleep(700);
    const s12 = { asked: await asked(keyed), shut: await shut(keyed), offer: await offerUp(keyed) };
    check(JSON.stringify(s12.asked) === JSON.stringify(["read a1"]) && s12.shut && s12.offer,
      "sc12 Enter on a row with Put back presses Open, never Put back", s12);
    await keyed.close();
  } catch (e) { check(false, "sc10-sc12 the pointer: " + e.message); }

  /* ---- the second press ---- */
  try {
    const page = await boot();
    await openBubble(page);
    const cdp = await page.createCDPSession();
    const press = async (x, y, n) => {
      await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
      await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", buttons: 1, clickCount: n });
      await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", buttons: 0, clickCount: n });
    };
    const ob = await page.evaluate(() => { const r = document.querySelectorAll("#ehBub [data-eh-open]")[1].getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await press(ob.x, ob.y, 1);
    await page.waitForSelector("#ecYes", { timeout: 5000 });
    const yes = await page.evaluate(() => { const r = document.getElementById("ecYes").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await press(yes.x, yes.y, 2);
    await sleep(500);
    const mouse = { offer: await offerUp(page), asked: await asked(page) };
    await page.close();

    const keyed = await boot();
    await openBubble(keyed);
    await keyed.keyboard.down("Enter");
    await keyed.waitForSelector("#ecYes", { timeout: 5000 });
    await sleep(100);
    const onYes = await keyed.evaluate(() => document.activeElement && document.activeElement.id);
    await keyed.keyboard.down("Enter");
    await keyed.keyboard.down("Enter");
    await keyed.keyboard.up("Enter");
    await sleep(500);
    const key = { onYes, offer: await offerUp(keyed) };
    await keyed.close();
    check(mouse.offer && JSON.stringify(mouse.asked) === JSON.stringify(["read a1"]) && key.onYes === "ecYes" && key.offer,
      "sc13 the second press of a double click on Open, landing on the offer's Confirm, and Enter's repeat on it, leave the offer standing", { mouse, key });
  } catch (e) { check(false, "sc13 the second press: " + e.message); }

  /* ---- Put back ---- */
  try {
    const page = await boot();
    await openBubble(page);
    await page.keyboard.press("ArrowDown");
    const put = await page.evaluate(() => { const r = document.querySelectorAll("#ehBub .eh-row")[1].querySelector("[data-eh-put]").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await page.mouse.click(put.x, put.y);
    await sleep(500);
    const s14 = await page.evaluate(() => {
      const rows = [...document.querySelectorAll("#ehBub .eh-row")];
      const undo = document.getElementById("eUndoBtn");
      return { open: !!document.getElementById("ehBub"), current: rows.findIndex(r => r.classList.contains("is-current")), puts: rows.filter(r => r.querySelector("[data-eh-put]")).length,
        focus: rows.indexOf(document.activeElement), undo: !!undo, asked: window.__asked.slice() };
    });
    await page.evaluate(() => document.getElementById("eUndoBtn") && document.getElementById("eUndoBtn").click());
    await sleep(500);
    const back = await page.evaluate(() => ({ open: !!document.getElementById("ehBub"), current: [...document.querySelectorAll("#ehBub .eh-row")].findIndex(r => r.classList.contains("is-current")), asked: window.__asked.slice() }));
    check(s14.open && s14.current === 1 && s14.puts === 3 && s14.focus === 1 && s14.undo && JSON.stringify(s14.asked) === JSON.stringify(["put a1"])
      && back.open && back.current === 0 && JSON.stringify(back.asked) === JSON.stringify(["put a1", "put a0"]),
      "sc14 Put back keeps the bubble open and repainted with the focus on its row, and Undo puts the replaced copy back", { s14, back });
    await page.close();
  } catch (e) { check(false, "sc14 Put back: " + e.message); }

  /* ---- closing ---- */
  try {
    const page = await boot();
    await openBubble(page);
    await page.keyboard.press("Escape");
    await sleep(200);
    const esc = { shut: await shut(page), focus: await focusIsButton(page) };
    await openBubble(page);
    await page.click("#ehClose");
    await sleep(200);
    const close = { shut: await shut(page), focus: await focusIsButton(page) };
    await openBubble(page);
    await page.mouse.click(600, 860);
    await sleep(200);
    const out = { shut: await shut(page), focus: await focusIsButton(page) };
    check(esc.shut && esc.focus && close.shut && close.focus && out.shut && out.focus,
      "sc15 Escape, Close and a press outside each close the bubble, and the focus returns to the button", { esc, close, out });
    await page.close();
  } catch (e) { check(false, "sc15 closing: " + e.message); }

  /* ---- the list ---- */
  try {
    const page = await boot();
    await openBubble(page);
    const lines = await page.evaluate(() => {
      const r = document.querySelectorAll("#ehBub .eh-row")[1], cs = getComputedStyle(r), b = getComputedStyle(r, "::before");
      return { own: cs.borderTopWidth, line: b.borderTopWidth, left: b.left, right: b.right, padL: cs.paddingLeft, padR: cs.paddingRight, radius: b.borderTopLeftRadius };
    });
    check(lines.own === "0px" && lines.line === "1px" && lines.left === lines.padL && lines.right === lines.padR && lines.radius === "0px",
      "sc23 the line above a row is straight, from the text's left edge to the buttons' right edge", lines);
    const ring = () => page.evaluate(() => { const cs = getComputedStyle(document.querySelectorAll("#ehBub .eh-row")[1]); return cs.outlineStyle + " " + cs.outlineWidth + " " + cs.outlineColor; });
    const c1 = await rowCentre(page, 1);
    await page.mouse.click(c1.x, c1.y);
    const before = await ring();
    await page.mouse.click(c1.x, c1.y, { button: "right" });
    await sleep(200);
    const during = await ring();
    const head = await page.evaluate(() => { const r = document.querySelector("#ehBub h3").getBoundingClientRect(); return { x: r.left + 10, y: r.top + r.height / 2 }; });
    await page.mouse.click(head.x, head.y);
    await sleep(200);
    const after = { ring: await ring(), menu: await page.evaluate(() => !!document.querySelector(".menu.e-ctx")), bubble: await page.evaluate(() => !!document.getElementById("ehBub")) };
    check(/^none/.test(before) && during === "solid 2px rgb(255, 255, 255)" && /^none/.test(after.ring) && !after.menu && after.bubble,
      "sc22 the row the list was asked on keeps its ring while the list is open, and loses it when the list closes", { before, during, after });
    await page.mouse.click(c1.x, c1.y, { button: "right" });
    await sleep(200);
    const withPut = await menuRows(page);
    const above = await page.evaluate(() => {
      const m = [...document.querySelectorAll(".menu.e-ctx")].pop(), r = m.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return !!hit && m.contains(hit) && document.getElementById("ehBub").getBoundingClientRect().right > r.left;
    });
    await page.keyboard.press("Escape");
    await sleep(150);
    const afterOne = await page.evaluate(() => ({ menu: !!document.querySelector(".menu.e-ctx"), bubble: !!document.getElementById("ehBub"), at: [...document.querySelectorAll("#ehBub .eh-row")].indexOf(document.activeElement) }));
    const c5 = await rowCentre(page, 5);
    await page.mouse.click(c5.x, c5.y, { button: "right" });
    await sleep(200);
    const openOnly = await menuRows(page);
    check(JSON.stringify(withPut) === JSON.stringify(["Open", "Put back", "Export…"]) && JSON.stringify(openOnly) === JSON.stringify(["Open", "Export…"]) && above,
      "sc16 right click on a row lists Open, Put back where it has it, and Export…, standing above the bubble", { withPut, openOnly, above });
    await page.keyboard.press("Escape");
    await sleep(150);
    await page.keyboard.press("Escape");
    await sleep(200);
    const afterTwo = { shut: await shut(page), focus: await focusIsButton(page) };
    check(!afterOne.menu && afterOne.bubble && afterOne.at === 1 && afterTwo.shut && afterTwo.focus,
      "sc17 Escape closes the list first, the focus back on its row, then the bubble", { afterOne, afterTwo });

    await openBubble(page);
    await page.keyboard.press("ArrowDown");
    await page.keyboard.down("Shift"); await page.keyboard.press("F10"); await page.keyboard.up("Shift");
    await sleep(200);
    const byF10 = await menuRows(page);
    await page.keyboard.press("Escape");
    await sleep(150);
    await page.keyboard.press("ContextMenu");
    await sleep(200);
    const byMenu = await menuRows(page);
    check(JSON.stringify(byF10) === JSON.stringify(["Open", "Put back", "Export…"]) && JSON.stringify(byMenu) === JSON.stringify(byF10),
      "sc18 Shift+F10 and the Menu key on a row open the same list", { byF10, byMenu });

    const exp = await page.evaluate(() => { const b = [...[...document.querySelectorAll(".menu.e-ctx")].pop().querySelectorAll("[role=menuitem]")].find(x => x.textContent.trim() === "Export…"); const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await page.mouse.click(exp.x, exp.y);
    await sleep(700);
    const s19 = await page.evaluate(copy => ({ asked: window.__asked.slice(), same: window.__written === copy, offer: !!document.getElementById("eCatalogOffer"),
      bubble: !!document.getElementById("ehBub"), toast: [...document.querySelectorAll("#toast, .toast, [role=status]")].map(x => x.textContent).join("|") }), COPY);
    check(s19.asked.length === 3 && s19.asked[0] === "read a1" && /^choose harbour-lamps\.ec$/.test(s19.asked[1]) && /^write \d+ from mirabelka$/.test(s19.asked[2])
      && s19.same && !s19.offer && s19.bubble && /Exported chosen\.ec/.test(s19.toast),
      "sc19 Export… saves that copy where the person chooses, as it was kept, without loading it, and the press in the list keeps the bubble open", s19);

    await page.evaluate(() => document.querySelectorAll("#ehBub .eh-row")[3].focus());
    await page.keyboard.press("ContextMenu");
    await sleep(200);
    await page.keyboard.press("Enter");
    await sleep(700);
    const s20 = { asked: await asked(page), shut: await shut(page), offer: await offerUp(page) };
    check(s20.asked[s20.asked.length - 1] === "read a3" && s20.asked.filter(x => /^put/.test(x)).length === 0 && s20.shut && s20.offer,
      "sc20 Open from the list closes the bubble and shows the offer", s20);
    await page.close();
  } catch (e) { check(false, "sc16-sc20 the list: " + e.message); }
} catch (e) {
  check(false, "the run: " + (e && e.stack || e));
} finally {
  if (browser) await browser.close().catch(() => {});
  try { fs.rmSync(lab, { recursive: true, force: true }); } catch (e) {}
}

console.log("\n" + (checks - fails) + "/" + checks + " passed");
process.exit(Math.min(fails, 63));
