/* Board 982: Settings, the one page and a section opened alone (finding 6).
 *
 *   node tests/desk-982w-settings.mjs
 *
 * Headless Chrome on the built engine page and the shipped sample catalog.
 * What the eye or the hand finds:
 *   s1 at 546, 900, 1280, 2000 and 2560, on the one page and on Appearance and General
 *      opened alone: no horizontal scrollbar, and no row reaches past its column
 *   s2 the one page shows every section heading, in 3 columns at 2000, 2 at 1280 and 1 at 900, each section in
 *      turn in the column standing shortest, the leftmost on a tie, right under the section above it;
 *      the rail's chosen row is All settings and no section row is chosen
 *   s3 on the one page every row is as wide as its column, within 2 px
 *   s4 Appearance opened alone keeps its rows on the left, between 440 px and half the page,
 *      with As the desk will look on the right; Notifications' rows sit side by side at 2000
 *   s5 the picture's ground follows Dark, its blur follows the system's transparency setting, its cards follow
 *      Columns, and it takes no click and no Tab stop
 *   s6 a section heading opens that section, its title the page's first line with no crumb above it (none on the one page
 *      either); All settings and Escape return
 *   s9 from 1100 to 2560 px no row's words run under its control, on the one page and three sections opened alone
 *   s10 sections on the one page read left to right with no hole under one, at every column count (1, 2, 3 and 5 columns)
 *   s7 a search in the header's bar on the one page leaves only the matching rows, each under its heading
 *   s8 openSettings("general") opens General alone, and the agent's name is in Account, not General; openSettings("all") opens the one page
 *   s11 in Polish, 546 to 2560 px: a row's words keep 260 px beside their control or the control stands under them at
 *       the row's width, its options one line in equal shares; nothing scrolls sideways
 *   s12 Account's sign-in card at 560 px in Polish, wherever the providers' buttons stand (not signed in, the preview's press,
 *       the renewal that asks): nothing in the card reaches past it, nothing in it is cut, and buttons on lines of their own
 *       take the card's width; at 1280 in English the two stand side by side at their own widths
 *   s13 in English at 1440 px, in Appearance and Notifications, each choice whose row is wide enough stands at its row's
 *       right, its middle and its icon's within 1.5 px of the middle of the words' first line, its right edge at the row's right padding;
 *       at 546 px in Polish the same choices still stand under their words
 *   s13p lifting plant:settings-row-top in a scratch copy turns s13 red (skipped under ETIUDA_PLANTS=off)
 *   s14 Keyboard shortcuts form columns as the width allows (2 at 1024 and 1280, 3 at 1600) and Quick replies matches their row width
 *   s15 with a section open, Escape on the focused Undo toast puts the toast away and the section stays (the section's own
 *       Escape, taken first on the document, leaves the toast its key)
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const E = require("./engine.js");
const { seatPage, seatedView } = require("./seat-page.js");
const puppeteer = require("puppeteer-core");

const PRIO = E.belowNormal();
console.log("       this run at " + (PRIO.below ? "below-normal" : "priority " + PRIO.priority) + " priority");

const EXPECTED = 16;
const PLANTS_OFF = process.env.ETIUDA_PLANTS === "off";
let fails = 0, checks = 0, skipped = 0;
const check = (ok, what, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + what + (ok || detail === undefined ? "" : ": " + JSON.stringify(detail)));
  if (!ok) fails++;
};
const skip = what => { skipped++; console.log("  NOT RUN " + what); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

const lab = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-982w-"));
fs.copyFileSync(E.ENGINE_PATH, path.join(lab, "etiuda.html"));
const SEED_CATALOG = fs.readFileSync(path.join(E.ROOT, "shell", "sample-catalog.ec"), "utf8");
const url = "file:///" + path.join(lab, "etiuda.html").replace(/\\/g, "/");
let browser = null;

async function boot(viewport = { width: 1280, height: 900 }, more = [], pageUrl = url) {
  const page = await browser.newPage();
  await page.setViewport({ ...viewport, deviceScaleFactor: 1 });
  await page.evaluateOnNewDocument((more) => {
    try {
      for (const [k, v] of [
        ["eTourDone_v3", "1"],
        ["eTourInvite_v3", "1"],
        ["eFirstSigninSeen", "1"],
        ["eAgent", "Bench Agent"],
        ["eNameAsked", "1"],
        ["eTheme", "light"],
        ["eRail", "1"],
        ...more,
      ]) localStorage.setItem(k, v);
    } catch (e) {}
  }, more);
  await seatPage(page);
  await E.seedCatalog(page, SEED_CATALOG);
  await page.goto(pageUrl, { waitUntil: "load", timeout: 60000 });
  await page.waitForFunction(() => !!document.getElementById("ecYes") || document.querySelectorAll("#list .card").length > 0, { timeout: 30000 });
  const yes = await page.$("#ecYes");
  if (yes) await page.click("#ecYes");
  await page.waitForFunction(() => document.querySelectorAll("#list .card").length > 0 && !document.getElementById("ecYes")
    && !document.querySelector(".e-launch-veil"), { timeout: 30000 });
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => document.body.classList.contains("rail-on")
    && document.body.classList.contains("rail-ready")
    && getComputedStyle(document.getElementById("intentRail")).opacity === "1", { timeout: 30000 });
  return page;
}

/* The page's own reading: headings a person sees, the rail's chosen row, the scrolling box. */
async function readPage(page) {
  return page.evaluate(() => {
    const box = document.getElementById("setBody");
    const nav = document.querySelector('nav[aria-label="Settings"]');
    const heads = box ? [...box.querySelectorAll("h3")].map(h => ({
      name: h.textContent.trim(),
      left: h.parentElement.getBoundingClientRect().left,
      top: h.parentElement.getBoundingClientRect().top,
      bottom: h.parentElement.getBoundingClientRect().bottom,
      width: h.parentElement.getBoundingClientRect().width,
    })).filter(h => h.name && h.name === h.name.replace(/\s+/g, " ")) : [];
    const sectionNames = ["Account", "General", "Appearance", "Keyboard shortcuts", "Notifications",
      "Teams" /* was "Teams and keys" */, "Reset defaults" /* was "Data and defaults", before AI and Reset defaults became sections of their own */, "About", "AI"];
    const blocks = heads.filter(h => sectionNames.indexOf(h.name) >= 0);
    const h2 = box && box.querySelector("h2");
    const lede = box && box.querySelector("p");
    const current = nav ? [...nav.querySelectorAll("button")].filter(b => b.getAttribute("aria-current") === "page") : [];
    const rail = nav ? [...nav.querySelectorAll("button")].map(b => b.textContent.trim()).filter(t => t && t.indexOf("Maintenance") !== 0 && t !== "Library") : [];
    return {
      h2: h2 ? h2.textContent.trim() : "",
      lede: lede ? lede.textContent.trim() : "",
      blocks,
      rail,
      chosen: current.map(b => b.textContent.trim()),
      sw: box ? box.scrollWidth : 0,
      cw: box ? box.clientWidth : 0,
      docSw: document.documentElement.scrollWidth,
      docCw: document.documentElement.clientWidth,
    };
  });
}

function edgesOf(blocks) {
  return [...new Set(blocks.map(b => Math.round(b.left / 4) * 4))].sort((a, b) => a - b);
}
/* The flow All settings and the Library's All sections share: the first sections across the top, left to right, and each
   later one in the column standing shortest (any within 2 px of it), one gap under the section above it. */
function flowFaults(blocks, gap) {
  const cols = edgesOf(blocks), foot = cols.map(() => null), bad = [];
  blocks.forEach((b, i) => {
    const col = cols.findIndex(e => Math.abs(Math.round(b.left / 4) * 4 - e) <= 4);
    const low = Math.min(...foot.map(f => f == null ? -Infinity : f));
    const free = cols.map((_, c) => c).filter(c => (foot[c] == null ? -Infinity : foot[c]) <= low + 2);
    const want = foot[col] == null ? blocks[0].top : foot[col] + gap;
    if (free.indexOf(col) < 0 || Math.abs(b.top - want) > 2) bad.push({ i, name: b.name, col, free, top: Math.round(b.top), want: Math.round(want) });
    foot[col] = b.bottom;
  });
  return bad;
}

try {
  browser = await puppeteer.launch({
    executablePath: E.browserPath("chrome"),
    headless: true,
    args: ["--hide-scrollbars"],
    protocolTimeout: 120000,
  });

  const page = await boot({ width: 2000, height: 900 });
  await page.evaluate(() => openSettings("all"));
  await sleep(200);

  /* s1. The one page, Appearance alone and General alone, at each window width. */
  const widths = [546, 900, 1280, 2000, 2560];
  const s1bad = [];
  for (const w of widths) {
    await page.setViewport({ width: w, height: 900, deviceScaleFactor: 1 });
    await sleep(120);
    for (const mode of ["all", "appearance", "general"]) {
      await page.evaluate(m => { if (m === "all") openSettings("all"); else openSettings(m); }, mode);
      await sleep(80);
      const fit = await page.evaluate(() => {
        const box = document.getElementById("setBody");
        if (!box) return { ok: false, why: "no page" };
        const pageScroll = box.scrollWidth <= box.clientWidth + 1 && document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1;
        const names = ["General", "Appearance", "Keyboard shortcuts", "Notifications", "Teams" /* was "Teams and keys" */, "Reset defaults", "About", "AI"];
        const blocks = [...box.querySelectorAll("h3")].filter(h => names.indexOf(h.textContent.trim()) >= 0);
        const h2 = box.querySelector("h2");
        const onePage = blocks.length >= 3 && !!h2 && h2.textContent.trim() === "Settings";
        const rows = [...box.querySelectorAll(".set-row, .sc-row")];
        const past = [];
        for (const r of rows) {
          const sec = r.closest("section");
          const col = sec || r.parentElement;
          if (!col) continue;
          if (r.getBoundingClientRect().right > col.getBoundingClientRect().right + 1)
            past.push((r.innerText || "").split("\n")[0].slice(0, 40));
        }
        return { pageScroll, past: past.slice(0, 4), sw: box.scrollWidth, cw: box.clientWidth, onePage, n: blocks.length };
      });
      const needPage = mode === "all";
      const ok = fit && fit.pageScroll && !(fit.past && fit.past.length) && (!needPage || fit.onePage);
      if (!ok) s1bad.push({ w, mode, sw: fit && fit.sw, cw: fit && fit.cw, past: fit && fit.past, onePage: fit && fit.onePage, n: fit && fit.n });
    }
  }
  check(!s1bad.length, "s1 at 546, 900, 1280, 2000 and 2560 the one page, Appearance and General have no horizontal scrollbar and no row past its column", s1bad.slice(0, 6));

  /* s2. Columns and the chosen rail row. */
  const s2 = [];
  for (const w of [2000, 1280, 900]) {
    await page.setViewport({ width: w, height: 900, deviceScaleFactor: 1 });
    await sleep(120);
    await page.evaluate(() => openSettings("all"));
    await sleep(80);
    const st = await readPage(page);
    const edges = edgesOf(st.blocks);
    const want = w === 2000 ? 3 : w === 1280 ? 2 : 1;
    const flow = flowFaults(st.blocks, 26);
    const rowOrderOk = edges.length === want && !flow.length;
    const railSections = st.rail.filter(n => n !== "All settings");
    const shown = st.blocks.map(b => b.name);
    const every = railSections.length > 0 && railSections.every(n => shown.indexOf(n) >= 0) && shown.length === railSections.length;
    const chosenOk = st.chosen.length === 1 && st.chosen[0] === "All settings";
    s2.push({ w, edges: edges.length, want, rowOrderOk, flow: flow.slice(0, 3), chosenOk, chosen: st.chosen, every, h2: st.h2 });
  }
  check(s2.every(r => r.edges === r.want && r.rowOrderOk && r.chosenOk && r.every && r.h2 === "Settings"),
    "s2 opening Settings shows every section heading, 3 columns at 2000, 2 at 1280 and 1 at 900, each section in the column standing shortest right under the one above, and All settings is the only chosen row", s2);

  /* s3. Row width against its column, on the one page at 2000. */
  await page.setViewport({ width: 2000, height: 900, deviceScaleFactor: 1 });
  await sleep(100);
  await page.evaluate(() => openSettings("all"));
  const s3res = await page.evaluate(() => {
    const box = document.getElementById("setBody");
    const names = ["General", "Appearance", "Keyboard shortcuts", "Notifications", "Reset defaults", "About"];
    const blocks = [...box.querySelectorAll("h3")].filter(h => names.indexOf(h.textContent.trim()) >= 0);
    if (blocks.length < 3) return { ok: false, why: "not the one page", n: blocks.length };
    const bad = [];
    for (const h of blocks) {
      const sec = h.parentElement;
      const rows = [...sec.querySelectorAll(".set-row, .sc-row")];
      for (const r of rows) {
        const d = Math.abs(r.getBoundingClientRect().width - sec.getBoundingClientRect().width);
        if (d > 2) bad.push({ name: h.textContent.trim(), row: (r.innerText || "").split("\n")[0].slice(0, 32), d: Math.round(d * 10) / 10 });
      }
    }
    return { ok: bad.length === 0 && blocks.length >= 3, bad: bad.slice(0, 5), rows: box.querySelectorAll(".set-row, .sc-row").length };
  });
  check(s3res && s3res.ok, "s3 on the one page every row is as wide as its column, within 2 px", s3res);

  /* s4. Appearance with the picture, Notifications as tiles, at 2000: General keeps one row in a browser since the name left it. */
  await page.evaluate(() => openSettings("appearance"));
  await sleep(80);
  const s4app = await page.evaluate(() => {
    const box = document.getElementById("setBody");
    const h = [...box.querySelectorAll("h3")].find(x => x.textContent.trim() === "As the desk will look");
    if (!h) return { ok: false, why: "no picture heading" };
    const picture = h.nextElementSibling;
    const rowsBox = h.parentElement.previousElementSibling;
    if (!picture || !rowsBox) return { ok: false, why: "picture or rows missing" };
    const w = rowsBox.getBoundingClientRect().width;
    const half = box.clientWidth / 2;
    const beside = picture.getBoundingClientRect().left >= rowsBox.getBoundingClientRect().right - 2;
    return { ok: w >= 440 && w <= half + 1 && beside, w: Math.round(w), half: Math.round(half), beside, page: box.clientWidth };
  });
  await page.evaluate(() => openSettings("notifications"));
  await sleep(80);
  const s4gen = await page.evaluate(() => {
    const box = document.getElementById("setBody");
    const rows = [...box.querySelectorAll(".set-row")].map(r => r.getBoundingClientRect());
    let side = 0;
    for (let i = 0; i < rows.length; i++) for (let j = i + 1; j < rows.length; j++) {
      if (Math.abs(rows[i].top - rows[j].top) < 8 && Math.abs(rows[i].left - rows[j].left) > 80) side++;
    }
    const h2 = (box.querySelector("h2") || {}).textContent || "";
    return { ok: side >= 1 && h2.trim() === "Notifications", side, n: rows.length, h2: h2.trim() };
  });
  /* The Notifications clause is as it was: its two rows, the master's and the team's, sit side by side at 2000. In between it read the heading and the
     two rows, while the team's row stood alone under "Tell me when" and no two rows shared a line; folding that row into the group above put it back. */
  check(s4app && s4app.ok && s4gen && s4gen.ok, "s4 Appearance keeps its rows on the left between 440 px and half the page, with As the desk will look beside them, and Notifications' rows sit side by side at 2000", { appearance: s4app, notifications: s4gen });

  /* s5. The picture follows the settings and takes no click or Tab. */
  await page.evaluate(() => openSettings("appearance"));
  await sleep(80);
  const s5before = await page.evaluate(() => {
    const box = document.getElementById("setBody");
    const h = [...box.querySelectorAll("h3")].find(x => x.textContent.trim() === "As the desk will look");
    const picture = h && h.nextElementSibling;
    if (!picture) return { ok: false, why: "no picture" };
    const ground = getComputedStyle(picture).backgroundColor;
    const blurs = [...picture.querySelectorAll("*")].filter(el => {
      const f = getComputedStyle(el).backdropFilter || "";
      return f && f !== "none";
    }).length;
    return { ground, blurs };
  });
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('#setBody [data-seg="theme"] button')].find(x => x.textContent.trim() === "Dark");
    if (b) b.click();
  });
  await sleep(80);
  const s5dark = await page.evaluate(() => {
    const box = document.getElementById("setBody");
    const h = [...box.querySelectorAll("h3")].find(x => x.textContent.trim() === "As the desk will look");
    const picture = h && h.nextElementSibling;
    const ground = picture ? getComputedStyle(picture).backgroundColor : "";
    const host = getComputedStyle(document.getElementById("screenHost")).backgroundColor;
    return { ground, host, same: ground === host };
  });
  const cdp = await page.createCDPSession();
  const transparency = v => cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-transparency", value: v }] });
  await transparency("reduce");
  await page.waitForFunction(() => document.body.classList.contains("glass-off"), { timeout: 5000 }).catch(() => {});
  const s5blur = await page.evaluate(() => {
    const box = document.getElementById("setBody");
    const h = [...box.querySelectorAll("h3")].find(x => x.textContent.trim() === "As the desk will look");
    const picture = h && h.nextElementSibling;
    const blurs = picture ? [...picture.querySelectorAll("*")].filter(el => {
      const f = getComputedStyle(el).backdropFilter || "";
      return f && f !== "none";
    }).length : -1;
    return { blurs, off: document.body.classList.contains("glass-off") };
  });
  async function cardCols() {
    return page.evaluate(() => {
      const box = document.getElementById("setBody");
      const h = [...box.querySelectorAll("h3")].find(x => x.textContent.trim() === "As the desk will look");
      const picture = h && h.nextElementSibling;
      if (!picture) return { n: 0 };
      const cards = [...picture.querySelectorAll("b")];
      const lefts = [...new Set(cards.map(c => Math.round(c.getBoundingClientRect().left)))];
      return { n: lefts.length, cards: cards.length };
    });
  }
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('#setBody [data-seg="cols"] button')].find(x => x.getAttribute("data-val") === "2");
    if (b) b.click();
  });
  await sleep(100);
  const cols2 = await cardCols();
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('#setBody [data-seg="cols"] button')].find(x => x.getAttribute("data-val") === "1");
    if (b) b.click();
  });
  await sleep(100);
  const cols1 = await cardCols();
  await page.evaluate(() => openSettings("appearance"));
  await sleep(60);
  const s5hand = await page.evaluate(() => {
    const box = document.getElementById("setBody");
    const h = [...box.querySelectorAll("h3")].find(x => x.textContent.trim() === "As the desk will look");
    const picture = h && h.nextElementSibling;
    if (!picture) return { ok: false, why: "no picture" };
    const r = picture.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + Math.min(r.height / 2, 40));
    const inside = !!(hit && picture.contains(hit));
    const stops = picture.querySelectorAll("a, button, input, select, textarea, [tabindex]").length;
    const note = h.parentElement.querySelector("p");
    return { inside, stops, note: note ? note.textContent.trim() : "", hidden: picture.getAttribute("aria-hidden") };
  });
  let tabHit = false;
  await page.focus("#sxSecs .sx-sec.on");
  for (let i = 0; i < 30 && !tabHit; i++) {
    await page.keyboard.press("Tab");
    tabHit = await page.evaluate(() => {
      const box = document.getElementById("setBody");
      const h = [...box.querySelectorAll("h3")].find(x => x.textContent.trim() === "As the desk will look");
      const picture = h && h.nextElementSibling;
      return !!(picture && document.activeElement && picture.contains(document.activeElement));
    });
  }
  const s5ok = s5before && s5before.blurs > 0 && s5dark && s5dark.same && s5dark.ground !== s5before.ground
    && s5blur && s5blur.blurs === 0 && cols2.n === 2 && cols1.n === 1
    && s5hand && !s5hand.inside && s5hand.stops === 0 && !tabHit
    && s5hand.note === "A drawing that follows these settings as they change." /* was "... It is only for looking at." */;
  check(s5ok, "s5 the picture follows Dark, the system's transparency setting and Columns, and it takes no click and no Tab stop",
    { before: s5before, dark: s5dark, blur: s5blur, cols2, cols1, hand: s5hand, tabHit });
  await page.evaluate(() => {
    const light = [...document.querySelectorAll('#setBody [data-seg="theme"] button')].find(x => x.textContent.trim() === "Light");
    if (light) light.click();
    const auto = [...document.querySelectorAll('#setBody [data-seg="cols"] button')].find(x => x.getAttribute("data-val") === "auto");
    if (auto) auto.click();
  });
  await transparency("no-preference");

  /* s6. Heading, no crumb, All settings, Escape. */
  await page.setViewport({ width: 1280, height: 900, deviceScaleFactor: 1 });
  await page.evaluate(() => openSettings("all"));
  await sleep(80);
  const s6open = await page.evaluate(() => {
    const box = document.getElementById("setBody");
    const btn = [...box.querySelectorAll("h3 button")].find(b => b.textContent.trim() === "Appearance");
    if (!btn) return { ok: false, why: "no Appearance heading" };
    const title = btn.getAttribute("title") || "";
    btn.click();
    const h2 = (box.querySelector("h2") || {}).textContent || "";
    const still = [...box.querySelectorAll("h3")].some(h => h.textContent.trim() === "General");
    return { title, h2: h2.trim(), still };
  });
  const s6crumb = await page.evaluate(() => {
    const box = document.getElementById("setBody");
    return { first: (box.firstElementChild || {}).tagName, crumb: !!box.querySelector(".sx-crumb, a.sx-back"),
      links: [...box.querySelectorAll("a")].filter(x => x.textContent.trim() === "All settings").length };
  });
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('nav[aria-label="Settings"] button')].find(x => x.textContent.trim() === "Appearance");
    if (b) b.click();
  });
  const s6all = await page.evaluate(() => {
    const b = [...document.querySelectorAll('nav[aria-label="Settings"] button')].find(x => x.textContent.trim() === "All settings");
    if (!b) return { why: "no All settings row" };
    b.click();
    const box = document.getElementById("setBody");
    const h2 = (box.querySelector("h2") || {}).textContent || "";
    return { h2: h2.trim(), first: (box.firstElementChild || {}).tagName, crumb: !!box.querySelector(".sx-crumb, a.sx-back") };
  });
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('nav[aria-label="Settings"] button')].find(x => x.textContent.trim() === "General");
    if (b) b.click();
  });
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('nav[aria-label="Settings"] button')].find(x => x.textContent.trim() === "General");
    if (b) b.focus();
  });
  await page.keyboard.press("Escape");
  await sleep(80);
  const s6esc = await readPage(page);
  const s6ok = s6open && s6open.title === "Opens this section alone" && s6open.h2 === "Appearance" && !s6open.still
    && s6crumb && s6crumb.first === "H2" && !s6crumb.crumb && s6crumb.links === 0
    && s6all && s6all.h2 === "Settings" && s6all.first === "H2" && !s6all.crumb
    && s6esc.h2 === "Settings" && s6esc.chosen.length === 1 && s6esc.chosen[0] === "All settings";
  check(s6ok, "s6 a section heading opens that section with no crumb above its title, and All settings and Escape each return to the one page",
    { open: s6open, crumb: s6crumb, all: s6all, esc: { h2: s6esc.h2, chosen: s6esc.chosen } });
  /* s9: "A row's words wrap before its control, never under it, at every column
     width." Every line of a row's words ends left of its control wherever the two share a band, on the one page and
     on Appearance and General opened alone. s10: categories flow row by row, left to right, across however
     many columns the width allows (3 columns: Account, General, Appearance on row 1). */
  const s9bad = [];
  for (const sec of ["", "appearance", "general"]) {
    for (const w of [1100, 1280, 1440, 1700, 2000, 2560]) {
      await page.setViewport({ width: w, height: 1000, deviceScaleFactor: 1 });
      await page.evaluate(x => (x ? openSettings(x) : openSettings("all")), sec);
      await sleep(80);
      const bad = await page.evaluate(() => {
        const out = [];
        for (const row of document.querySelectorAll("#setBody .set-row")) {
          const lab = row.querySelector(".set-label"), ctl = row.querySelector(".set-ctl");
          if (!lab || !ctl || !ctl.offsetParent) continue;
          const c = ctl.getBoundingClientRect(), r = document.createRange(); r.selectNodeContents(lab);
          for (const b of r.getClientRects()) if (b.bottom > c.top + 1 && b.top < c.bottom - 1 && b.right > c.left + 0.5) { out.push(row.getAttribute("data-row")); break; }
        }
        return out;
      });
      if (bad.length) s9bad.push({ sec: sec || "all", w, rows: bad });
    }
  }
  check(!s9bad.length, "s9 on the one page and on Appearance and General opened alone, from 1100 to 2560 px, no row's words run under its control", s9bad.slice(0, 4));
  const s10 = [];
  for (const w of [900, 1280, 2000, 2560]) {
    await page.setViewport({ width: w, height: 900, deviceScaleFactor: 1 });
    await page.evaluate(() => openSettings("all"));
    await sleep(80);
    const got = await page.evaluate(() => {
      const grid = document.querySelector("#setBody .sx-all");
      const blocks = [...document.querySelectorAll("#setBody .sx-block")].map(b => ({
        name: b.getAttribute("data-sec"),
        left: b.getBoundingClientRect().left,
        top: b.getBoundingClientRect().top,
        bottom: b.getBoundingClientRect().bottom,
      }));
      return { blocks, gap: grid ? parseFloat(getComputedStyle(grid).rowGap) : -1 };
    });
    const cols = edgesOf(got.blocks);
    const row1 = got.blocks.slice(0, cols.length);
    s10.push({ w, cols: cols.length, gap: got.gap, row1: row1.map(b => b.name), row1SameTop: row1.every(b => Math.abs(b.top - row1[0].top) <= 2),
      faults: flowFaults(got.blocks, got.gap).slice(0, 3) });
  }
  const s10Ok = s10.every(r => r.row1SameTop && !r.faults.length && r.gap === 26)
    && s10.map(r => r.cols).join(",") === "1,2,3,5"
    && s10.find(r => r.w === 2000).row1.join(",") === "account,general,appearance";
  check(s10Ok,
    "s10 sections on the one page read left to right with no hole under one: Account, General, Appearance across the top at 3 columns, each later one in the column standing shortest, one gap under the section above, at 1, 2, 3 and 5 columns", s10);

  /* s7. Search on the one page. */
  await page.evaluate(() => openSettings("all"));
  await sleep(40);
  const s7before = await readPage(page);
  await page.click("#intent");
  await page.keyboard.type("animations");
  await sleep(80);
  const s7res = await page.evaluate(() => {
    const box = document.getElementById("setBody");
    const heads = [...box.querySelectorAll("h3")].map(h => h.textContent.trim());
    const rows = [...box.querySelectorAll(".set-row")].map(r => (r.innerText || "").split("\n")[0].trim());
    const hit = rows.filter(t => t.indexOf("Animations") >= 0);
    const theme = rows.filter(t => t === "Theme" || t.indexOf("Theme") === 0);
    const under = (() => {
      const h = [...box.querySelectorAll("h3")].find(x => x.textContent.trim() === "Appearance");
      if (!h) return false;
      return [...h.parentElement.querySelectorAll(".set-row")].some(r => (r.innerText || "").indexOf("Animations") >= 0);
    })();
    return { heads, rows, hit: hit.length, theme: theme.length, under };
  });
  const s7ok = s7before.h2 === "Settings" && s7before.chosen[0] === "All settings" && s7before.blocks.length >= 3
    && s7res.hit >= 1 && s7res.theme === 0 && s7res.under && s7res.heads.indexOf("Appearance") >= 0
    && s7res.heads.indexOf("General") < 0;
  check(s7ok, "s7 typing in the header's bar on the one page leaves only the matching rows, each under its section heading",
    { before: { h2: s7before.h2, chosen: s7before.chosen, n: s7before.blocks.length }, after: s7res });

  /* s8. openSettings with a section, and with All named; a road naming none keeps an open tab as it was (desk-search-bar sb29). */
  const s8res = await page.evaluate(() => {
    openSettings("general");
    const aloneBox = document.getElementById("setBody");
    const aloneH2 = (aloneBox.querySelector("h2") || {}).textContent.trim();
    const aloneHeads = [...aloneBox.querySelectorAll("h3")].map(h => h.textContent.trim());
    const nameInGeneral = !!aloneBox.querySelector("#setAgentName");
    openSettings("account");
    const name = !nameInGeneral && !!document.getElementById("setBody").querySelector("#setAgentName");
    openSettings("all");
    const allBox = document.getElementById("setBody");
    const allH2 = (allBox.querySelector("h2") || {}).textContent.trim();
    const lede = (allBox.querySelector("p") || {}).textContent.trim();
    const heads = [...allBox.querySelectorAll("h3")].map(h => h.textContent.trim());
    const chosen = [...document.querySelectorAll('nav[aria-label="Settings"] button')]
      .filter(b => b.getAttribute("aria-current") === "page").map(b => b.textContent.trim());
    return { aloneH2, aloneHeads, name, allH2, lede, heads, chosen };
  });
  const s8ok = s8res && s8res.aloneH2 === "General" && s8res.name
    && s8res.aloneHeads.indexOf("Appearance") < 0 && s8res.aloneHeads.indexOf("General") < 0
    && s8res.allH2 === "Settings" && s8res.lede === "Every setting Etiuda Desk has, on one page."
    && s8res.heads.indexOf("General") >= 0 && s8res.heads.indexOf("Appearance") >= 0
    && s8res.chosen.length === 1 && s8res.chosen[0] === "All settings";
  check(s8ok, "s8 openSettings(\"general\") opens General alone, the agent's name is in Account and not General, and openSettings(\"all\") opens the one page", s8res);

  /* s11: in Polish, on the one page and every section alone, from 546 to 2560 px (the designer). A choice of two or three, Size
     apart, is the small control at the row's right at its own width, its words 160 px or more beside it or over it. Any other
     control leaves its words 260 px beside it or stands under them spanning the row. Options sit on one line in equal shares
     with their words whole; nothing scrolls sideways. */
  const pl = await boot({ width: 1280, height: 1000 }, [["eUiLang", "pl"], ["eTheme", "dark"]]);
  const s11bad = [];
  for (const w of [546, 900, 1100, 1280, 1440, 2000, 2560]) {
    await pl.setViewport({ width: w, height: 1000, deviceScaleFactor: 1 });
    for (const sec of ["", "general", "appearance", "notifications", "teams", "reset", "about", "ai"]) {
      await pl.evaluate(x => (x ? openSettings(x) : openSettings("all")), sec);
      await sleep(60);
      const bad = await pl.evaluate(() => {
        const out = [];
        const box = document.getElementById("setBody");
        if (!box) return ["no page"];
        if (box.scrollWidth > box.clientWidth + 1 || document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)
          out.push("scrolls sideways " + box.scrollWidth + ">" + box.clientWidth);
        for (const row of box.querySelectorAll(".set-row")) {
          const lab = row.querySelector(".set-label"), ctl = row.querySelector(".set-ctl");
          if (!lab || !ctl || !ctl.offsetParent) continue;
          const id = row.getAttribute("data-row") || (lab.textContent || "").trim().slice(0, 20);
          const l = lab.getBoundingClientRect(), c = ctl.getBoundingClientRect(), r = row.getBoundingClientRect(), cs = getComputedStyle(row);
          const under = c.top >= l.bottom - 1;
          /* A choice of two or three, Size apart, is the small control at the row's right, and its words give way first. */
          const small = id !== "size" && ctl.querySelector(':scope>.set-seg:is([data-n="2"],[data-n="3"])');
          if (!under && l.width < (small ? 159.5 : 259.5)) { out.push(id + ": words " + Math.round(l.width) + " px beside the control"); continue; }
          if (small) {
            const f = small.getBoundingClientRect(), copy = small.cloneNode(true);
            const inR = r.right - parseFloat(cs.paddingRight) - parseFloat(cs.borderRightWidth);
            copy.style.cssText = "position:fixed;visibility:hidden;width:max-content;flex:none";
            row.appendChild(copy);
            const own = copy.getBoundingClientRect().width;
            copy.remove();
            if (Math.abs(f.right - inR) > 2 || f.width > own + 1) out.push(id + ": " + Math.round(f.width) + " px of its own " + Math.round(own) + ", " + Math.round(inR - f.right) + " px short of the right");
          }
          const field = small ? null : ctl.querySelector(":scope>.set-seg,:scope>select,:scope>input[type=text]");
          if (under && field) {
            const f = field.getBoundingClientRect();
            const inL = r.left + parseFloat(cs.paddingLeft) + parseFloat(cs.borderLeftWidth), inR = r.right - parseFloat(cs.paddingRight) - parseFloat(cs.borderRightWidth);
            if (Math.abs(f.left - inL) > 2 || Math.abs(f.right - inR) > 2) out.push(id + ": under its words but " + Math.round(f.width) + " of " + Math.round(inR - inL) + " px");
          }
          const opts = [...ctl.querySelectorAll(".set-seg>button")];
          if (opts.length) {
            const tops = new Set(opts.map(b => Math.round(b.getBoundingClientRect().top)));
            const ws = opts.map(b => b.getBoundingClientRect().width);
            const cut = opts.filter(b => { const g = document.createRange(); g.selectNodeContents(b); const k = g.getBoundingClientRect(), q = b.getBoundingClientRect(); return k.left < q.left - 0.5 || k.right > q.right + 0.5; });
            if (tops.size > 1) out.push(id + ": options on " + tops.size + " lines");
            if (Math.max(...ws) - Math.min(...ws) > 1) out.push(id + ": options " + ws.map(Math.round).join("/") + " px");
            if (cut.length) out.push(id + ": " + cut.map(b => b.textContent.trim()).join(", ") + " cut");
          }
        }
        return out;
      });
      if (bad.length) s11bad.push({ w, sec: sec || "all", bad: bad.slice(0, 3) });
    }
  }
  /* her instance of it: on the one page at 1280 Theme stands under its words; Animations, now two short options,
     and the interface language, short words beside a short list, stay beside theirs */
  await pl.setViewport({ width: 1280, height: 1000, deviceScaleFactor: 1 });
  await pl.evaluate(() => openSettings("all"));
  await sleep(60);
  const at1280 = await pl.evaluate(() => Object.fromEntries(["theme", "motion", "uilang"].map(k => {
    const row = document.querySelector('#setBody .set-row[data-row="' + k + '"]');
    if (!row) return [k, "missing"];
    const l = row.querySelector(".set-label").getBoundingClientRect(), c = row.querySelector(".set-ctl").getBoundingClientRect();
    return [k, c.top >= l.bottom - 1 ? "under" : "beside"];
  })));
  if (!(at1280.theme === "under" && at1280.motion === "beside" && at1280.uilang === "beside")) s11bad.push({ w: 1280, sec: "all", rows: at1280 });
  await pl.close();
  check(!s11bad.length, "s11 in Polish, 546 to 2560 px: a choice of two or three keeps its own size at the row's right, another control leaves its words 260 px or stands under them at the row's width, options one line in equal shares, no sideways scroll", s11bad.slice(0, 5));

  /* s12 (the designer, of the sweep at 560 px in Polish): "the block never wider than the card (min-width 0,
     max-width 100%); each provider button the card's full width when the two do not fit side by side, its label wrapping to a
     second line if it must; the captions wrap." The sign-in's view is a stand-in host's, as the shell would give it. */
  const SGN = { offered: ["microsoft", "google"] }, SGN_IN = { ...SGN, signedIn: "microsoft", code: "7K3MQ9TV2XRBHN4W", seat: "held", at: Date.now(), reached: true };
  const s12bad = [];
  const s12Seat = seatedView();
  const sp = await browser.newPage();
  await sp.evaluateOnNewDocument((seat) => {
    try { for (const [k, v] of [["eTourDone_v3", "1"], ["eTourInvite_v3", "1"], ["eFirstSigninSeen", "1"], ["eNameAsked", "1"], ["eTheme", "dark"], ["eUiLang", "pl"]]) localStorage.setItem(k, v); } catch (e) {}
    window.E_HOST = { signinState: () => window.sgnView || seat, signIn: async () => window.sgnView || seat };
  }, s12Seat);
  await sp.setViewport({ width: 560, height: 900, deviceScaleFactor: 1 });
  await E.seedCatalog(sp, SEED_CATALOG);
  await sp.goto(url, { waitUntil: "load", timeout: 60000 });
  await sp.waitForFunction(() => typeof openSettings === "function" && !!document.getElementById("list"), { timeout: 30000 });
  const sgnRead = (sp, view, w, lang) => sp.evaluate((view, lang) => {
    try { localStorage.setItem("eUiLang", lang); } catch (e) {}
    window.sgnView = view;
    openSettings("account");
    const card = document.querySelector("#setBody .sgn-top");
    if (!card) return { why: "no card" };
    const c = card.getBoundingClientRect(), cs = getComputedStyle(card);
    const inner = c.width - parseFloat(cs.borderLeftWidth) - parseFloat(cs.borderRightWidth) - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const past = [...card.querySelectorAll("*")].filter(e => e.getClientRects().length && e.getBoundingClientRect().right > c.right + 0.5)
      .map(e => (e.className && e.className.baseVal === undefined ? e.className + ": " : "") + (e.textContent || e.tagName).trim().slice(0, 30));
    const cut = [...card.querySelectorAll("*")].filter(e => e.getClientRects().length && !e.children.length && e.tagName !== "INPUT"
      && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX !== "visible").map(e => (e.textContent || e.tagName).trim().slice(0, 30));
    const btns = [...card.querySelectorAll(".sgn-p")].map(b => { const r = b.getBoundingClientRect(); return { top: Math.round(r.top), w: r.width }; });
    return { inner, past: past.slice(0, 5), cut: cut.slice(0, 5), btns, label: (card.querySelector(".sgn-p span") || {}).textContent || "" };
  }, view, lang);
  for (const [name, view] of [["before", SGN], ["pv-press", { ...SGN, preview: true, said: "signin-preview" }], ["ask", { ...SGN_IN, ask: true }]]) {
    const r = await sgnRead(sp, view, 560, "pl");
    const stacked = r.btns && r.btns.length === 2 && r.btns[0].top !== r.btns[1].top;
    if (r.why || r.past.length || r.cut.length || !stacked || !r.btns.every(b => Math.abs(b.w - r.inner) <= 1) || !/Microsoft/.test(r.label)) s12bad.push({ name, ...r });
  }
  await sp.setViewport({ width: 1280, height: 900, deviceScaleFactor: 1 });
  await sleep(120);
  const wide = await sgnRead(sp, SGN, 1280, "en");
  if (wide.why || wide.past.length || wide.btns.length !== 2 || wide.btns[0].top !== wide.btns[1].top || wide.btns[0].w + wide.btns[1].w + 10 >= wide.inner - 1) s12bad.push({ name: "wide", ...wide });
  await sp.close();
  check(!s12bad.length, "s12 Account's sign-in card at 560 px in Polish (not signed in, the preview's press, the renewal that asks): nothing past the card, nothing cut, the buttons each on a line of their own at the card's width; at 1280 in English side by side at their own widths", s12bad);

  /* s13: at 1440 px in English, in Appearance and Notifications, each choice whose row is wide enough stands at its row's
     right, its middle and the row's icon's middle within 1.5 px of the middle of the row's words' first line (the designer:
     centred on that line, not top to top), and its right edge at the row's right padding; at 546 px in Polish those same
     choices keep their own size and the right edge. */
  async function readChoicesAt1440(p) {
    const bad = [], wide = [];
    for (const sec of ["appearance", "notifications"]) {
      await p.evaluate(s => openSettings(s), sec);
      await sleep(80);
      const res = await p.evaluate(sec => {
        const out = [], seenWide = [];
        for (const row of document.querySelectorAll("#setBody .set-row")) {
          const seg = row.querySelector(".set-seg"), lab = row.querySelector(".set-label"), ctl = row.querySelector(".set-ctl");
          if (!seg || !lab || !ctl || !ctl.offsetParent) continue;
          const id = row.getAttribute("data-row") || "";
          const r = row.getBoundingClientRect(), cs = getComputedStyle(row);
          const inL = r.left + parseFloat(cs.paddingLeft) + parseFloat(cs.borderLeftWidth);
          const inR = r.right - parseFloat(cs.paddingRight) - parseFloat(cs.borderRightWidth);
          const inW = inR - inL;
          const clone = seg.cloneNode(true);
          clone.style.cssText = "position:fixed;visibility:hidden;width:max-content;flex:none";
          row.appendChild(clone);
          const natW = clone.getBoundingClientRect().width;
          clone.remove();
          const wideEnough = inW - 42 - 14 - natW >= 259.5;
          if (!wideEnough) continue;
          seenWide.push(sec + ":" + id);
          const l = lab.getBoundingClientRect(), c = ctl.getBoundingClientRect(), s = seg.getBoundingClientRect();
          const range = document.createRange();
          range.selectNodeContents(lab.firstChild || lab);
          const rects = range.getClientRects();
          const firstMid = rects.length ? rects[0].top + rects[0].height / 2 : l.top + l.height / 2;
          const ic = row.querySelector(".sx-ic"), ir = ic ? ic.getBoundingClientRect() : null;
          const dIc = ir ? Math.round((ir.top + ir.height / 2 - firstMid) * 10) / 10 : 0;
          const under = c.top >= l.bottom - 1;
          const dy = Math.round((s.top + s.height / 2 - firstMid) * 10) / 10;
          const rDiff = Math.round((inR - s.right) * 10) / 10;
          if (under || c.left < l.right - 1 || Math.abs(dy) > 1.5 || Math.abs(dIc) > 1.5 || Math.abs(rDiff) > 2)
            out.push({ sec, id, under, dy, dIc, rDiff, inW: Math.round(inW), natW: Math.round(natW) });
        }
        return { out, seenWide };
      }, sec);
      bad.push(...res.out);
      wide.push(...res.seenWide);
    }
    return { bad, wide };
  }
  const s13en = await boot({ width: 1440, height: 900 }, [["eUiLang", "en"], ["eTheme", "light"]]);
  const s13wide = await readChoicesAt1440(s13en);
  await s13en.close();
  const s13pl = await boot({ width: 1280, height: 900 }, [["eUiLang", "pl"], ["eTheme", "dark"]]);
  await s13pl.setViewport({ width: 546, height: 900, deviceScaleFactor: 1 });
  await sleep(100);
  const s13narrow = [];
  for (const sec of ["appearance", "notifications"]) {
    await s13pl.evaluate(s => openSettings(s), sec);
    await sleep(80);
    const res = await s13pl.evaluate(sec => {
      const out = [], seen = [];
      for (const row of document.querySelectorAll("#setBody .set-row")) {
        const seg = row.querySelector(".set-seg"), lab = row.querySelector(".set-label"), ctl = row.querySelector(".set-ctl");
        if (!seg || !lab || !ctl || !ctl.offsetParent) continue;
        const id = row.getAttribute("data-row") || "";
        seen.push(sec + ":" + id);
        const l = lab.getBoundingClientRect(), c = ctl.getBoundingClientRect(), s = seg.getBoundingClientRect();
        const r = row.getBoundingClientRect(), cs = getComputedStyle(row);
        const inL = r.left + parseFloat(cs.paddingLeft) + parseFloat(cs.borderLeftWidth);
        const inR = r.right - parseFloat(cs.paddingRight) - parseFloat(cs.borderRightWidth);
        const copy = seg.cloneNode(true);
        copy.style.cssText = "position:fixed;visibility:hidden;width:max-content;flex:none";
        row.appendChild(copy);
        const own = copy.getBoundingClientRect().width;
        copy.remove();
        if (s.left < inL - 2 || Math.abs(s.right - inR) > 2 || s.width > own + 1 || (c.top < l.bottom - 1 && l.width < 159.5))
          out.push({ sec, id, lW: Math.round(l.width), sW: Math.round(s.width), own: Math.round(own), short: Math.round(inR - s.right) });
      }
      return { out, seen };
    }, sec);
    s13narrow.push(...res.out);
  }
  await s13pl.close();
  /* MOVED: at least five wide choices, which counted the edition's switch; the three that remain are the motion choice and the two notification switches. */
  check(s13wide.wide.length >= 3 && !s13wide.bad.length && !s13narrow.length,
    "s13 at 1440 px in English each wide-enough choice in Appearance and Notifications stands at the row's right aligned with the words' first line, and at 546 px in Polish keeps its own size at the right",
    { wide: s13wide.wide, wideBad: s13wide.bad, narrowBad: s13narrow });

  if (PLANTS_OFF) {
    skip("s13p lifting plant:settings-row-top turns s13 red (ETIUDA_PLANTS=off)");
  } else {
    const marker = "plant:settings-row-top";
    const builtHtml = fs.readFileSync(E.ENGINE_PATH, "utf8");
    const cutHtml = builtHtml.split("\n").filter(l => l.indexOf(marker) < 0).join("\n");
    const plantedFile = path.join(lab, "etiuda-planted.html");
    fs.writeFileSync(plantedFile, cutHtml);
    const plantedUrl = "file:///" + plantedFile.replace(/\\/g, "/");
    const pp = await boot({ width: 1440, height: 900 }, [["eUiLang", "en"], ["eTheme", "light"]], plantedUrl);
    const planted = await readChoicesAt1440(pp);
    await pp.close();
    check(builtHtml.indexOf(marker) >= 0 && cutHtml !== builtHtml && planted.bad.length > 0,
      "s13p lifting plant:settings-row-top in a scratch copy turns s13 red",
      { hasMarker: builtHtml.indexOf(marker) >= 0, bad: planted.bad });
  }

  /* s14. Keyboard shortcuts form columns as the width allows, and Quick replies lays out like every other shortcut row. */
  await page.evaluate(() => {
    window.E_HOST = Object.assign({}, window.E_HOST || {}, {
      hotkeyState: () => ({ accel: "Control+Shift+Space", taken: false, def: "Control+Shift+Space" }),
      setHotkey: () => Promise.resolve({ ok: true }),
      pauseHotkey: () => {},
    });
  });
  const s14 = [];
  for (const [w, wantCols] of [[900, 1], [1024, 2], [1280, 2], [1600, 3], [2000, 4]]) {
    await page.setViewport({ width: w, height: 900, deviceScaleFactor: 1 });
    await page.evaluate(() => openSettings("keys"));
    await sleep(80);
    const got = await page.evaluate(() => {
      const hk = document.getElementById("setHotkeyRow");
      const scRows = [...document.querySelectorAll('#scListInline .sc-group:first-child .sc-row')];
      const scCols = new Set(scRows.map(r => Math.round(r.getBoundingClientRect().left / 4) * 4)).size;
      const hkW = hk ? Math.round(hk.getBoundingClientRect().width) : 0;
      const scW = scRows[0] ? Math.round(scRows[0].getBoundingClientRect().width) : 0;
      return { scCols, hkW, scW, sameW: Math.abs(hkW - scW) <= 2 };
    });
    s14.push({ w, wantCols, ...got });
  }
  check(s14.every(r => r.scCols === r.wantCols && r.sameW && r.hkW > 0),
    "s14 Keyboard shortcuts form 1/2/3/4 columns as width allows and Quick replies has the same row width as other shortcuts", s14);

  /* s15. Reset defaults offers its Undo at once; with the focus on the toast's close control, Escape is the toast's. */
  const up = await boot({ width: 1280, height: 900 }, [["eUiLang", "en"], ["eTheme", "light"]]);
  await up.evaluate(() => openSettings("reset"));
  await sleep(80);
  const s15before = await up.evaluate(() => {
    const b = document.getElementById("setReset");
    if (b) b.click();
    const x = document.getElementById("eUndoX");
    if (x) x.focus();
    return { toast: !!document.getElementById("eUndo"), focused: document.activeElement === x, h2: ((document.querySelector("#setBody h2") || {}).textContent || "").trim() };
  });
  await up.keyboard.press("Escape");
  await sleep(120);
  const s15after = await up.evaluate(() => ({ toast: !!document.getElementById("eUndo"), h2: ((document.querySelector("#setBody h2") || {}).textContent || "").trim() }));
  await up.close();
  check(s15before.toast && s15before.focused && s15before.h2 !== "Settings" && !s15after.toast && s15after.h2 === s15before.h2,
    "s15 with a section open, Escape on the focused Undo toast puts the toast away and the section stays", { before: s15before, after: s15after });

} catch (e) {
  check(false, "run crashed: " + (e && e.message ? e.message : e));
} finally {
  if (browser) await browser.close();
  try { fs.rmSync(lab, { recursive: true, force: true }); } catch (e) {}
}

console.log("RESULT checks=" + checks + " failed=" + fails);
console.log("#counts checks=" + checks + " skipped=" + skipped + " failed=" + fails + " expected=" + EXPECTED);
process.exit(fails || checks + skipped !== EXPECTED ? 1 : 0);
