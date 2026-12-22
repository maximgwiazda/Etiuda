/* The editors and the screens' headings, as the product owner's notes of 2026-12-16 ask (items 8, 15, 16, 19 and 25).
 *
 *   node tests/desk-editors-crumbs.mjs
 *
 * Headless Chrome on the built engine page and the shipped sample catalog. What the eye and the hand find:
 *   ec1 the supporting-category control keeps its place in the category editor alone, beside another category editor
 *       minimised, and with two standing side by side: under the names, the same distance below them each time
 *   ec2 it is a tick box beside the words Supporting category, its tooltip the desk's own sentence; a press on the words
 *       ticks it, Save writes the flag and Cancel leaves it
 *   ec3 the icons stand as Studio's tiles on the designer's fixed grid of 13 columns, the 46 icons in four rows: each tile
 *       34 px high, 6 px apart both ways, a 1 px edge, and no well around the grid
 *   ec4 a tile under the pointer changes its ground and edge, never to the chosen fill, and a pressed tile is chosen,
 *       filled and previewed
 *   ec5 the reply editor's category section is named Category, and in Polish by its Polish name
 *   ec6 in the showcase of minimised editors each one carries the designer's 40 px disc, its centre on the editor's own X
 *       and standing a little outside the corner, named Close this editor as every editor's own X is; the head's small
 *       controls, which do nothing there, are hidden
 *   ec7 the X closes that editor alone: the showcase stays while two remain, and with one left it ends, the desk in front
 *   ec8 the X on an editor holding typing closes it and offers the Undo, which brings it back with the typing
 *   ec8n a new entry of each kind left by Cancel, the X or Escape offers the same Undo, and says nothing where nothing was typed
 *   ec9 no crumb stands above the title in Settings (the one page, a section, a search), the Library (a section, a search)
 *       or Maintenance (a page, a search): the title is the page's first line
 *   ec11 the icons' tooltips are the designer's names, in English and in Polish
 *   ec12 the colour swatches' tooltips are the designer's colour names, in English and in Polish
 *   ec13 two category editors side by side: each one's preview follows its own typing, and the other's preview stays as
 *        it was
 *   ec14 the icon grid and the colours each open with Automatic, three columns wide in the first place; a category with no
 *        pick of its own opens on it, and pressing it after a saved pick previews the automatic look and, at Save alone,
 *        takes that pick away without Reset
 *   ec15 the chosen colour is ringed in the accent, as Studio rings it
 *   ec16 one mark: with Automatic chosen it alone is marked in each grid, with the icon tiles' blue fill, and the chip shows
 *        the guess; a picked icon takes the same fill and Automatic goes plain; keyboard focus shows a ring, never the fill
 *   ec17 two category editors and the tick box: no id stands twice, ticking one leaves the other's box and both flags alone, Save writes only its
 *        own flag, the other keeps its tick while minimised, and brought forward and cancelled it writes nothing
 *   ec18 staged until Save: the flag and the pack are unchanged while a tile, a colour and the tick are chosen; Automatic then
 *        Cancel keeps the pick on reopening; the X and Escape discard as Cancel does, and a press outside the editor, which
 *        sets it down rather than closing it, writes nothing either
 *   ec19 colour slot 0, Blue, is written by Save and taken away by Automatic and Save
 *   ec20 a pick pinned by an earlier build, equal to the guess, opens on its own tile and swatch and survives a Save
 *   ec21 Reset is off with no pick and with a pick equal to the catalog's; after another pick it is on, and it hands the
 *        category back to Automatic
 *   ec22 in the dark the chosen colour is ringed in the accent, an unchosen one is not, and Automatic chosen wears the fill and
 *        no ring
 *   ec23 what the page's session carries of an editor's typing goes as the editor closes, by Escape and by Save, comes back
 *        with the Undo, and a page loaded again opens the editor with it; what is typed in Quick facts goes by Escape
 *   ec24 Escape from another field than the one typed in, where the page is told of no change, takes the typing out of the session too,
 *        an editor's and the Quick facts'
 *   ec10 at 546 px and at 1280 px the side lists of Settings, the Library and Maintenance stay on screen, and Settings' All settings row
 *       takes a section back to the one page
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

const EXPECTED = 26;
let fails = 0, checks = 0;
const check = (ok, what, seen) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + what + (ok || seen === undefined ? "" : "\n         saw " + JSON.stringify(seen)));
  if (!ok) fails++;
};
const sleep = ms => new Promise(r => setTimeout(r, ms));

const lab = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-editors-crumbs-"));
fs.copyFileSync(E.ENGINE_PATH, path.join(lab, "etiuda.html"));
const SEED_CATALOG = fs.readFileSync(path.join(E.ROOT, "shell", "sample-catalog.ec"), "utf8");
const url = "file:///" + path.join(lab, "etiuda.html").replace(/\\/g, "/");
let browser = null;

async function boot(viewport, more = []) {
  const page = await browser.newPage();
  await page.setViewport({ ...viewport, deviceScaleFactor: 1 });
  await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  await page.evaluateOnNewDocument((more) => {
    try {
      for (const [k, v] of [["eTourDone_v3", "1"], ["eTourInvite_v3", "1"], ["eFirstSigninSeen", "1"], ["eAgent", "Bench Agent"],
        ["eNameAsked", "1"], ["eTheme", "light"], ["eRail", "1"], ["eUiLang", "en"], ...more]) localStorage.setItem(k, v);
    } catch (e) {}
  }, more);
  await seatPage(page);
  await E.seedCatalog(page, SEED_CATALOG);
  await page.goto(url, { waitUntil: "load", timeout: 60000 });
  await page.waitForFunction(() => !!document.getElementById("ecYes") || document.querySelectorAll("#list .card").length > 0, { timeout: 30000 });
  if (await page.$("#ecYes")) await page.click("#ecYes");
  await page.waitForFunction(() => document.querySelectorAll("#list .card").length > 0 && !document.getElementById("ecYes")
    && !document.querySelector(".e-launch-veil"), { timeout: 30000 });
  await page.keyboard.press("Escape");
  await sleep(300);
  return page;
}

/* The icons and the colours stand in the category editor's Appearance section. */
const toLook = page => page.evaluate(() => document.querySelector('#modalCard .edp-s[data-sec="look"]').click());
/* Where the supporting-category control stands in the editor in hand, against the last name field. */
const supPlace = page => page.evaluate(() => {
  const card = document.getElementById("modalCard");
  const c = card.querySelector("#ceAlways"), names = card.querySelectorAll('input[id^="ce_name_"]');
  if (!c || !names.length) return null;
  const box = (c.closest("label") || c).getBoundingClientRect(), nr = names[names.length - 1].getBoundingClientRect();
  return { below: Math.round(box.top - nr.bottom), h: Math.round(box.height) };
});

try {
  browser = await puppeteer.launch({ executablePath: E.browserPath("chrome"), headless: true,
    args: ["--hide-scrollbars"], protocolTimeout: 120000 });

  /* ---- The category editor (items 15 and 16). */
  const p = await boot({ width: 1600, height: 1000 });
  const ks = await p.evaluate(() => catOrder.filter(k => CATS[k]).slice(0, 4));
  const place = {};
  await p.evaluate(k => openCategoryEditor(k, true), ks[0]); await sleep(250);
  place.alone = await supPlace(p);
  await p.click("#modalMin"); await sleep(400);
  await p.evaluate(k => openCategoryEditor(k, true), ks[1]); await sleep(250);
  place.besideMinimised = await supPlace(p);
  await p.evaluate(k => openCategoryEditor(k, true), ks[2]); await sleep(250);
  place.sideBySide = await supPlace(p);
  const ps = Object.values(place);
  check(ps.every(x => x && x.below >= 0 && x.h > 0) && ps.every(x => Math.abs(x.below - ps[0].below) <= 1),
    "ec1 the supporting-category control keeps its place under the names: alone, beside a minimised editor, side by side", place);
  await p.evaluate(() => closeAllDialogs()); await sleep(300);

  const was = await p.evaluate(k => isAlwaysCat(k), ks[3]);
  await p.evaluate(k => openCategoryEditor(k, true), ks[3]); await sleep(250);
  const tick = await p.evaluate(() => {
    const c = document.querySelector("#modalCard #ceAlways"), l = c && c.closest("label");
    return c ? { type: c.type, checked: c.checked, words: l ? l.textContent.trim() : "", tip: l ? l.title : "" } : null;
  });
  await p.evaluate(() => { const c = document.querySelector("#modalCard #ceAlways"), l = c && c.closest("label"), w = l && l.querySelector("span");
    if (w) w.click(); });
  const after = await p.evaluate(() => {
    const c = document.querySelector("#modalCard #ceAlways"), l = c && c.closest("label");
    return { checked: !!c && c.checked, tip: l ? l.title : "" };
  });
  await p.click("#ceCancel"); await sleep(250);
  const kept = await p.evaluate(k => isAlwaysCat(k), ks[3]);
  await p.evaluate(k => openCategoryEditor(k, true), ks[3]); await sleep(250);
  await p.evaluate(() => { const c = document.querySelector("#modalCard #ceAlways"); if (c) c.click(); document.getElementById("ceSave").click(); });
  await sleep(250);
  const saved = await p.evaluate(k => isAlwaysCat(k), ks[3]);
  check(!!tick && tick.type === "checkbox" && tick.checked === was && tick.words === "Supporting categoryIts replies suit every scenario: a greeting, a goodbye."
    && tick.tip === "Make this a supporting category, relevant regardless of the scenario" && after.tip === tick.tip
    && after.checked === !was && kept === was && saved === !was,
    "ec2 a tick box beside the words Supporting category, with the desk's tooltip: the words tick it, Cancel leaves the flag and Save writes it",
    { was, tick, after, kept, saved });

  await toLook(p); await sleep(150);
  const grid = await p.evaluate(() => {
    const g = document.querySelector("#modalCard #ceIcons"), tiles = [...g.querySelectorAll(".ic-opt:not(.ic-auto)")];
    const gs = getComputedStyle(g), rs = tiles.map(t => t.getBoundingClientRect());
    const tops = [...new Set([...g.querySelectorAll(".ic-opt")].map(t => Math.round(t.getBoundingClientRect().top)))].sort((a, b) => a - b);
    const row1 = rs.filter(r => Math.round(r.top) === tops[1]);
    const gapsX = row1.slice(1).map((r, i) => r.left - row1[i].right);
    const gapY = tops.length > 1 ? Math.round(tops[1] - (tops[0] + rs[0].height)) : null;
    const ts = getComputedStyle(tiles[0]);
    const cg = document.querySelector("#modalCard #ceCols"), sw = cg.querySelector(".col-opt:not(.col-auto)").getBoundingClientRect();
    const colCols = getComputedStyle(cg).gridTemplateColumns.split(" ").filter(Boolean).length;
    const swAlign = Math.round(Math.abs((sw.left + sw.right) / 2 - (row1[3].left + row1[3].right) / 2));
    return { colCols, swAlign, display: gs.display, well: gs.borderTopWidth + " " + gs.backgroundColor, n: tiles.length, rows: tops.length,
      cols: gs.gridTemplateColumns.split(" ").filter(Boolean).length, row1: row1.length,
      heights: [...new Set(rs.map(r => Math.round(r.height)))], minW: Math.round(Math.min(...rs.map(r => r.width))),
      gapsX: [Math.min(...gapsX), Math.max(...gapsX)].map(v => Math.round(v * 10) / 10), gapY, edge: ts.borderTopWidth + " " + ts.borderTopStyle };
  });
  check(grid.colCols === 13 && grid.swAlign <= 1 && grid.display === "grid" && grid.cols === 13 && grid.row1 === 13 && grid.n === 46 && grid.rows === 4 && grid.heights.join() === "34" && grid.minW >= 30
    && grid.gapsX[0] >= 5.5 && grid.gapsX[1] <= 6.5 && grid.gapY === 6 && grid.edge === "1px solid" && /^0px rgba\(0, 0, 0, 0\)$/.test(grid.well),
    "ec3 the 46 icons stand as Studio's tiles on a grid of 13 columns, in four rows, the colours on the same 13 columns: 34 px high, 6 px apart both ways, a 1 px edge, no well", grid);

  const look = sel => p.evaluate(s => { const t = getComputedStyle(document.querySelector(s));
    return [t.color, t.backgroundColor, t.borderTopColor].join(" | "); }, sel);
  const target = await p.evaluate(() => { const t = [...document.querySelectorAll("#modalCard #ceIcons .ic-opt")].filter(b => !b.classList.contains("on"))[3];
    return t.getAttribute("data-ic"); });
  const tSel = '#modalCard #ceIcons .ic-opt[data-ic="' + target + '"]';
  await p.mouse.move(5, 5); await sleep(100);
  const rest = await look(tSel);
  await p.hover(tSel); await sleep(150);
  const hover = await look(tSel);
  await p.click(tSel); await sleep(150);
  const chosen = await p.evaluate(s => { const b = document.querySelector(s), st = getComputedStyle(b);
    const prev = document.querySelector("#modalCard #cePrev .pill svg");
    return { on: b.classList.contains("on"), pressed: b.getAttribute("aria-pressed"), ring: st.boxShadow,
      preview: !!prev && prev.innerHTML === b.querySelector("svg").innerHTML }; }, tSel);
  const parts = s => s.split(" | ");
  const chosenLook = await look(tSel);
  check(parts(rest)[1] !== parts(hover)[1] && parts(rest)[2] !== parts(hover)[2] && parts(hover)[1] !== parts(chosenLook)[1]
    && parts(chosenLook)[1] !== parts(rest)[1] && chosen.on && chosen.pressed === "true" && chosen.preview,
    "ec4 a tile under the pointer changes its ground and edge, never to the chosen fill; a pressed tile is chosen, filled and previewed",
    { rest, hover, chosenLook, chosen });
  const iconNames = pg => pg.evaluate(() => Object.fromEntries(["notehead", "fork", "seat", "key", "note", "broken"].map(k => {
    const b = document.querySelector('#modalCard #ceIcons .ic-opt[data-ic="' + k + '"]');
    return [k, b ? b.title + " / " + b.getAttribute("aria-label") : null]; })));
  const en11 = await iconNames(p);
  const hueNames = pg => pg.evaluate(() => [...document.querySelectorAll("#modalCard #ceCols .col-opt:not(.col-auto)")]
    .sort((a, b) => +a.getAttribute("data-col") - +b.getAttribute("data-col"))
    .map(b => b.title === b.getAttribute("aria-label") ? b.title : b.title + " / " + b.getAttribute("aria-label")).join(","));
  const en12 = await hueNames(p);
  await p.evaluate(() => closeAllDialogs()); await sleep(300);

  /* Two category editors side by side, the second in hand: its typing moves its preview alone; then the first, taken in
     hand by a press, does the same. */
  const preview = () => p.evaluate(() => {
    const lab = el => { const x = el && el.querySelector(".pill-lab"); return x ? x.textContent : null; };
    return { hand: lab(document.querySelector("#modalCard #cePrev")), aside: lab(document.querySelector('.modal-card.ed-shell [data-ed-id="cePrev"]')) };
  });
  const typeFirst = w => p.evaluate(w => { const n = document.querySelector('#modalCard input[id^="ce_name_"]'); n.value = w; n.dispatchEvent(new Event("input", { bubbles: true })); }, w);
  await p.evaluate(k => openCategoryEditor(k, true), ks[0]); await sleep(250);
  await p.evaluate(k => openCategoryEditor(k, true), ks[1]); await sleep(300);
  const t13 = {};
  t13.before = await preview();
  await typeFirst("Second, typed"); await sleep(100);
  t13.second = await preview();
  const firstHead = await p.evaluate(() => { const b = document.querySelector(".modal-card.ed-shell .modal-name").getBoundingClientRect();
    return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; });
  await p.mouse.click(firstHead.x, firstHead.y); await sleep(250);
  await typeFirst("First, typed"); await sleep(100);
  t13.first = await preview();
  check(t13.second.hand === "Second, typed" && t13.second.aside === t13.before.aside && t13.first.hand === "First, typed" && t13.first.aside === "Second, typed",
    "ec13 two category editors side by side: each preview follows its own typing, and the other's stays", t13);
  await p.evaluate(() => closeAllDialogs()); await sleep(300);
  await p.evaluate(() => { const x = document.getElementById("eUndoX"); if (x) x.click(); }); await sleep(300);

  /* Automatic, on a category with no pick of its own. */
  const k14 = ks[2];
  await p.evaluate(k => openCategoryEditor(k, true), k14); await sleep(250);
  await toLook(p); await sleep(150);
  /* One mark, read with the pointer away: every tile's computed look, and which differ from a plain tile's. */
  await p.mouse.move(5, 5); await sleep(100);
  const marks = () => p.evaluate(() => {
    const lk = b => { const st = getComputedStyle(b); return [st.color, st.backgroundColor, st.borderTopColor, st.boxShadow, st.outlineStyle].join(" | "); };
    const plain = lk([...document.querySelectorAll("#modalCard #ceIcons .ic-opt:not(.ic-auto):not(.on)")][0]);
    const sw = [...document.querySelectorAll("#modalCard #ceCols .col-opt:not(.col-auto):not(.on)")], swPlain = lk(sw[0]);
    const icons = [...document.querySelectorAll("#modalCard #ceIcons .ic-opt")].filter(b => lk(b) !== plain).map(b => b.getAttribute("data-ic") || "auto");
    const cols = [document.querySelector("#modalCard .col-auto")].filter(b => lk(b) !== plain).map(() => "auto")
      .concat(sw.filter(b => lk(b) !== swPlain).map(b => b.getAttribute("data-col")));
    const look = b => b ? lk(b) : null;
    const pill = document.querySelector("#modalCard #cePrev .pill svg");
    return { icons, cols,
      autoIc: look(document.querySelector("#modalCard .ic-auto")), autoCol: look(document.querySelector("#modalCard .col-auto")),
      onIc: look(document.querySelector("#modalCard #ceIcons .ic-opt.on:not(.ic-auto)")), chip: pill && pill.innerHTML };
  });
  const s16 = { auto: await marks() };
  s16.guess = await p.evaluate(k => { const g = document.createElementNS("http://www.w3.org/2000/svg", "svg"); g.innerHTML = catIconInner(catIconAuto(k));
    return g.innerHTML; }, k14).catch(e => "no catIconAuto: " + e.message);
  await p.focus("#modalCard .ic-auto"); await p.keyboard.press("Tab"); await sleep(100);
  s16.focus = await p.evaluate(() => { const b = document.activeElement, st = getComputedStyle(b);
    return { ic: b.getAttribute("data-ic"), visible: b.matches(":focus-visible"), outline: st.outlineStyle + " " + st.outlineWidth, ground: st.backgroundColor,
      plain: getComputedStyle(b.nextElementSibling).backgroundColor }; });
  await p.evaluate(() => document.activeElement.blur());
  const look14 = () => p.evaluate(() => { const pill = document.querySelector("#modalCard #cePrev .pill");
    return { ec: pill && pill.getAttribute("data-ec"), svg: pill && pill.querySelector("svg").innerHTML }; });
  const autoOf = () => p.evaluate(() => {
    const g = document.querySelector("#modalCard #ceIcons"), a = g && g.querySelector(".ic-auto"), t = g && g.querySelector(".ic-opt:not(.ic-auto)");
    const c = document.querySelector("#modalCard #ceCols"), ca = c && c.querySelector(".col-auto");
    if (!a || !ca) return null;
    const ar = a.getBoundingClientRect(), gr = g.getBoundingClientRect(), tr = t.getBoundingClientRect(), cr = ca.getBoundingClientRect(), cg = c.getBoundingClientRect();
    return { words: a.textContent.trim() + " / " + ca.textContent.trim(), first: g.firstElementChild === a && c.firstElementChild === ca,
      span: Math.round(ar.width - (3 * tr.width + 12)), colSpan: Math.round(cr.width - ar.width), atLeft: Math.round(ar.left - gr.left) + "," + Math.round(cr.left - cg.left),
      on: a.classList.contains("on") + "," + ca.classList.contains("on") };
  });
  const s14 = { open: await autoOf(), autoLook: await look14() };
  const pick = await p.evaluate(() => { const b = [...document.querySelectorAll("#modalCard #ceIcons .ic-opt:not(.ic-auto):not(.on)")][5]; b.click(); b.blur();
    const c = document.querySelector('#modalCard #ceCols .col-opt[data-col="2"]'); c.click();
    const probe = document.createElement("i"); probe.style.color = "var(--accent)"; document.getElementById("modalCard").appendChild(probe);
    const accent = getComputedStyle(probe).color; probe.remove();
    return { ic: b.getAttribute("data-ic"), ring: getComputedStyle(c).borderTopColor, accent }; });
  await p.mouse.move(5, 5); await sleep(100);
  s16.picked = await marks();
  await p.evaluate(() => document.getElementById("ceSave").click()); await sleep(250);
  s14.saved = await p.evaluate(k => ({ ic: (pack.catIcons || {})[k], col: (pack.catColors || {})[k] }), k14);
  s14.afterSave = await autoOf();
  await p.evaluate(() => { const a = document.querySelector("#modalCard .ic-auto"), c = document.querySelector("#modalCard .col-auto"); if (a) a.click(); if (c) c.click(); });
  await sleep(150);
  s14.pressed = await autoOf();
  s14.pressedLook = await look14();
  s14.staged = await p.evaluate(k => ({ ic: (pack.catIcons || {})[k], col: (pack.catColors || {})[k] }), k14);
  await p.evaluate(() => document.getElementById("ceSave").click()); await sleep(250);
  s14.cleared = await p.evaluate(k => ({ ic: (pack.catIcons || {})[k] === undefined, col: (pack.catColors || {})[k] === undefined }), k14);
  await p.evaluate(() => closeAllDialogs()); await sleep(300);
  check(!!s14.open && s14.open.words === "Automatic / Automatic" && s14.open.first && Math.abs(s14.open.span) <= 1 && Math.abs(s14.open.colSpan) <= 1
    && s14.open.atLeft === "0,0" && s14.open.on === "true,true"
    && s14.saved.ic === pick.ic && s14.saved.col === 2 && s14.afterSave.on === "false,false"
    && s14.pressed.on === "true,true" && s14.pressedLook.ec === s14.autoLook.ec && s14.pressedLook.svg === s14.autoLook.svg
    && s14.staged.ic === pick.ic && s14.staged.col === 2 && s14.cleared.ic && s14.cleared.col,
    "ec14 Automatic opens the icons and the colours, three columns wide; it is chosen with no pick of its own, previews the automatic look, and Save alone takes a pick away",
    { s14, pick: pick.ic });
  check(pick.ring === pick.accent, "ec15 the chosen colour is ringed in the accent, as Studio rings it", pick);
  const a16 = s16.auto, p16 = s16.picked;
  check(a16.icons.join() === "auto" && a16.cols.join() === "auto" && a16.autoIc === a16.autoCol && a16.chip === s16.guess
    && !!p16 && p16.icons.join() === pick.ic && p16.cols.join() === "" && p16.onIc === a16.autoIc
    && s16.focus.visible && /^solid [1-9]/.test(s16.focus.outline) && s16.focus.ground === s16.focus.plain,
    "ec16 one mark: Automatic alone is marked in each grid with the icon tiles' fill and the chip shows the guess; a picked icon takes that fill; focus is a ring",
    s16);

  /* ---- Staging, with two editors and alone. Each category here is used by one check only. */
  const more = await p.evaluate(() => catOrder.filter(k => CATS[k]).slice(4, 9));
  const flags = (...k) => p.evaluate(k => k.map(x => isAlwaysCat(x)), k);
  const picks = k => p.evaluate(k => ({ ic: (pack.catIcons || {})[k] ?? null, col: (pack.catColors || {})[k] ?? null }), k);
  const onNow = () => p.evaluate(() => ({ ic: (document.querySelector("#modalCard #ceIcons .ic-opt.on") || {}).getAttribute?.("data-ic") ?? null,
    col: (document.querySelector("#modalCard #ceCols .col-opt.on") || {}).getAttribute?.("data-col") ?? null }));
  const clickIn = sel => p.evaluate(sel => document.querySelector("#modalCard " + sel).click(), sel);
  const undoAway = () => p.evaluate(() => { const x = document.getElementById("eUndoX"); if (x) x.click(); });
  const nameIn = () => p.evaluate(() => (document.querySelector("#modalCard .modal-name") || {}).textContent);

  /* ec17: A ticked, then B opened beside it and ticked; B saved; A brought forward and cancelled. */
  const [A, B, C, D, F] = more;
  const s17 = { was: await flags(A, B) };
  await p.evaluate(k => openCategoryEditor(k, true), A); await sleep(250);
  const nameA = await nameIn();
  await clickIn("#ceAlways");
  await p.evaluate(k => openCategoryEditor(k, true), B); await sleep(300);
  await clickIn("#ceAlways");
  /* Read by place, never by id: the ids a set-aside editor carries are what a fault would change. */
  const boxes = () => p.evaluate(() => ({ aside: [...document.querySelectorAll('.modal-card.ed-shell .ce-sup input[type="checkbox"]')].map(c => c.checked),
    hand: (document.querySelector('#modalCard .ce-sup input[type="checkbox"]') || {}).checked }));
  /* Two editors of one kind stand together, so the page must still hold every id once: the one aside carries none. */
  s17.twice = await p.evaluate(() => { const seen = {}; document.querySelectorAll("#modal [id]").forEach(e => { seen[e.id] = (seen[e.id] || 0) + 1; });
    return Object.keys(seen).filter(k => seen[k] > 1); });
  s17.mid = { boxes: await boxes(), flags: await flags(A, B) };
  await clickIn("#ceSave"); await sleep(250);
  s17.saved = { boxes: await boxes(), flags: await flags(A, B) };
  const atA = await p.evaluate(() => { const n = document.querySelector(".modal-card.ed-shell .modal-name"); if (!n) return null;
    const r = n.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  if (atA) { await p.mouse.click(atA.x, atA.y); await sleep(300); }
  s17.front = { name: await nameIn(), boxes: await boxes() };
  await clickIn("#ceCancel"); await sleep(250);
  s17.cancelled = await flags(A, B);
  await p.evaluate(() => closeAllDialogs()); await sleep(250);
  const [wA, wB] = s17.was;
  check(s17.twice.length === 0 && s17.mid.boxes.aside.join() === String(!wA) && s17.mid.boxes.hand === !wB && s17.mid.flags.join() === [wA, wB].join()
    && s17.saved.flags.join() === [wA, !wB].join() && s17.saved.boxes.aside.join() === String(!wA)
    && s17.front.name === nameA && s17.front.boxes.hand === !wA && s17.cancelled.join() === [wA, !wB].join(),
    "ec17 two category editors: no id stands twice, ticking one leaves the other's box and flags alone, Save writes its own flag only, the other keeps its tick minimised and cancelled writes nothing",
    { s17, nameA });
  /* B's flag back as it was. */
  await p.evaluate(k => openCategoryEditor(k, true), B); await sleep(250);
  await clickIn("#ceAlways"); await clickIn("#ceSave"); await sleep(250);
  await p.evaluate(() => closeAllDialogs()); await sleep(250);

  /* ec18: read in the middle, Automatic then Cancel, and the three other ways out. */
  const s18 = { before: await picks(C), flag: (await flags(C))[0] };
  await p.evaluate(k => openCategoryEditor(k, true), C); await sleep(250);
  const tC = await p.evaluate(() => { const b = [...document.querySelectorAll("#modalCard #ceIcons .ic-opt:not(.ic-auto):not(.on)")][7]; b.click(); return b.getAttribute("data-ic"); });
  await clickIn('#ceCols .col-opt[data-col="3"]'); await clickIn("#ceAlways");
  s18.mid = { picks: await picks(C), flag: (await flags(C))[0] };
  await clickIn("#ceCancel"); await sleep(250);
  s18.cancelled = { picks: await picks(C), flag: (await flags(C))[0] };
  await p.evaluate(k => openCategoryEditor(k, true), C); await sleep(250);
  await clickIn('#ceIcons .ic-opt[data-ic="' + tC + '"]'); await clickIn('#ceCols .col-opt[data-col="3"]'); await clickIn("#ceSave"); await sleep(250);
  await p.evaluate(() => closeAllDialogs()); await sleep(250);
  s18.saved = await picks(C);
  await p.evaluate(k => openCategoryEditor(k, true), C); await sleep(250);
  await clickIn(".ic-auto"); await clickIn(".col-auto");
  await clickIn("#ceCancel"); await sleep(250);
  await p.evaluate(k => openCategoryEditor(k, true), C); await sleep(250);
  s18.reopened = { on: await onNow(), picks: await picks(C) };
  s18.ways = {};
  for (const way of ["x", "escape", "backdrop"]) {
    if (way !== "x") { await p.evaluate(k => openCategoryEditor(k, true), C); await sleep(250); }
    await clickIn(".ic-auto"); await clickIn(".col-auto"); await clickIn("#ceAlways");
    if (way === "x") await clickIn("#modalX");
    else if (way === "escape") { await p.focus('#modalCard input[id^="ce_name_"]'); await p.keyboard.press("Escape"); }
    else {
      const at = await p.evaluate(() => { const m = document.getElementById("modal"), r = m.getBoundingClientRect();
        for (const [x, y] of [[r.left + 8, r.bottom - 8], [r.right - 8, r.bottom - 8], [r.left + 8, r.top + 8]]) if (document.elementFromPoint(x, y) === m) return { x, y };
        return null; });
      if (at) await p.mouse.click(at.x, at.y);
    }
    await sleep(300);
    s18.ways[way] = { open: await p.evaluate(() => !!document.querySelector("#modalCard #ceIcons")), rest: await p.evaluate(() => document.getElementById("modal").classList.contains("ed-rest")),
      picks: await picks(C), flag: (await flags(C))[0] };
    await undoAway(); await p.evaluate(() => closeAllDialogs()); await sleep(250);
  }
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  check(same(s18.mid.picks, s18.before) && s18.mid.flag === s18.flag && same(s18.cancelled.picks, s18.before) && s18.cancelled.flag === s18.flag
    && s18.saved.ic === tC && s18.saved.col === 3 && s18.reopened.on.ic === tC && s18.reopened.on.col === "3" && same(s18.reopened.picks, s18.saved)
    && Object.values(s18.ways).every(w => same(w.picks, s18.saved) && w.flag === s18.flag) && !s18.ways.x.open && !s18.ways.escape.open,
    "ec18 staged until Save: flag and pack unchanged mid-edit; Automatic then Cancel keeps the pick; the X and Escape discard as Cancel does, and a press outside writes nothing",
    { s18, tC });

  /* ec19: Blue is slot 0. */
  await p.evaluate(k => openCategoryEditor(k, true), C); await sleep(250);
  await clickIn('#ceCols .col-opt[data-col="0"]'); await clickIn("#ceSave"); await sleep(250);
  const s19 = { written: await picks(C), on: await onNow() };
  await p.evaluate(() => closeAllDialogs()); await sleep(250);
  await p.evaluate(k => openCategoryEditor(k, true), C); await sleep(250);
  s19.reopened = await onNow();
  await clickIn(".col-auto"); await clickIn(".ic-auto"); await clickIn("#ceSave"); await sleep(250);
  s19.taken = await picks(C);
  await p.evaluate(() => closeAllDialogs()); await sleep(250);
  check(s19.written.col === 0 && s19.on.col === "0" && s19.reopened.col === "0" && s19.taken.col === null && s19.taken.ic === null,
    "ec19 colour slot 0, Blue, is written by Save, opens chosen, and Automatic with Save takes it away", s19);

  /* ec20: what an earlier build wrote at every Save, the resolved look, pinned. */
  const pinned = await p.evaluate(k => { const ic = catIconKey(k), col = catSlot(k);
    pack.catIcons = pack.catIcons || {}; pack.catColors = pack.catColors || {}; pack.catIcons[k] = ic; pack.catColors[k] = col;
    savePack(); applyCatsToGlobal(); return { ic, col }; }, D);
  await p.evaluate(k => openCategoryEditor(k, true), D); await sleep(250);
  const s20 = { on: await onNow(), auto: await p.evaluate(() => document.querySelector("#modalCard .ic-auto").classList.contains("on") + "," + document.querySelector("#modalCard .col-auto").classList.contains("on")) };
  await clickIn("#ceSave"); await sleep(250);
  s20.after = await picks(D);
  await p.evaluate(() => closeAllDialogs()); await sleep(250);
  check(s20.on.ic === pinned.ic && s20.on.col === String(pinned.col) && s20.auto === "false,false" && s20.after.ic === pinned.ic && s20.after.col === pinned.col,
    "ec20 a pick pinned by an earlier build opens on its own tile and swatch, Automatic plain, and survives a Save", { pinned, s20 });
  await p.evaluate(k => { delete pack.catIcons[k]; delete pack.catColors[k]; savePack(); applyCatsToGlobal(); }, D);

  /* ec21: Reset with nothing to give back, twice, then with a pick. */
  const resetOff = () => p.evaluate(() => { const b = document.querySelector("#modalCard #ceReset"); return b ? b.disabled : null; });
  const s21 = { declared: await p.evaluate(k => CAT_ICONS_CATALOG[k] || null, F) };
  await p.evaluate(k => openCategoryEditor(k, true), F); await sleep(250);
  s21.none = await resetOff();
  await p.evaluate(() => closeAllDialogs()); await sleep(250);
  await p.evaluate(k => { pack.catIcons = pack.catIcons || {}; pack.catIcons[k] = CAT_ICONS_CATALOG[k]; savePack(); applyCatsToGlobal(); }, F);
  await p.evaluate(k => openCategoryEditor(k, true), F); await sleep(250);
  s21.equal = await resetOff();
  const other = await p.evaluate(() => { const b = [...document.querySelectorAll("#modalCard #ceIcons .ic-opt:not(.ic-auto):not(.on)")][9]; b.click(); return b.getAttribute("data-ic"); });
  await clickIn("#ceSave"); await sleep(250);
  s21.picked = await resetOff();
  await clickIn("#ceReset"); await sleep(300);
  s21.reset = { picks: await picks(F), on: await onNow(), off: await resetOff() };
  await undoAway(); await p.evaluate(() => closeAllDialogs()); await sleep(250);
  check(!!s21.declared && s21.none === true && s21.equal === true && s21.picked === false && s21.reset.picks.ic === null && s21.reset.on.ic === "" && s21.reset.off === true,
    "ec21 Reset is off with no pick and with the catalog's own pick, on after another pick, and hands the category back to Automatic", { s21, other });

  /* ---- The reply editor (item 19), in English and in Polish. */
  const foldName = pg => pg.evaluate(() => { openCardEditor(cards[0].id); return new Promise(r => setTimeout(() => {
    const d = document.querySelector('#modalCard .edp-s[data-sec="cat"] .edp-lab'); r(d ? d.textContent.trim() : null); }, 250)); });
  const en19 = await foldName(p);
  await p.evaluate(() => closeAllDialogs()); await sleep(200);

  /* ---- The showcase's X (item 8): three editors minimised, then shown side by side to pick from. */
  const three = ks.slice(0, 3);
  for (const k of three) {
    await p.evaluate(k => openCategoryEditor(k, true), k); await sleep(200);
  }
  await p.evaluate(() => document.querySelector("#modalCard #ceIcons .ic-opt:not(.on)").click());
  await p.evaluate(() => { const n = document.querySelector('#modalCard input[id^="ce_name_"]'); n.value = n.value + " typed"; n.dispatchEvent(new Event("input", { bubbles: true })); });
  const showcase = async () => {
    await p.evaluate(() => { for (let i = 0; i < 9 && document.getElementById("modalMin") && !document.querySelector("#modal.ed-rest"); i++) document.getElementById("modalMin").click(); });
    await sleep(400);
    await p.click("#edFab"); await sleep(400);
  };
  /* The control: in hand, with no showcase, the head's X and minimise stand visible. */
  const small6 = await p.evaluate(() => ["#modalX", "#modalMin"].map(s => { const b = document.querySelector("#modalCard " + s);
    return b && b.getClientRects().length && getComputedStyle(b).visibility === "visible" ? 1 : 0; }).join(""));
  await showcase();
  const xs = () => p.evaluate(() => {
    const m = document.getElementById("modal");
    const cards = [...m.querySelectorAll(".modal-card.ed-min")].filter(c => c.getClientRects().length);
    return { show: m.classList.contains("ed-show"), n: cards.length, names: cards.map(c => (c.querySelector(".modal-name") || {}).textContent),
      xs: cards.map(c => { const x = c.querySelector(":scope > .ed-show-x"), r = c.getBoundingClientRect(), b = x && x.getBoundingClientRect();
        const own = c.querySelector('#modalX, [data-ed-id="modalX"]');
        const o = own && own.getBoundingClientRect();
        const small = [...c.querySelectorAll("h2 .modal-x")].filter(m => getComputedStyle(m).visibility !== "hidden").length;
        return b ? { label: x.getAttribute("aria-label"), own: own && own.getAttribute("aria-label"), small, w: Math.round(b.width), h: Math.round(b.height),
          off: o ? Math.round(Math.hypot(b.left + b.width / 2 - o.left - o.width / 2, b.top + b.height / 2 - o.top - o.height / 2) * 10) / 10 : null,
          out: Math.round(Math.max(b.right - r.right, r.top - b.top)),
          hit: document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2) === x || x.contains(document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)) } : null; }) };
  });
  const s6 = await xs();
  s6.small6 = small6;
  check(small6 === "11" && s6.show && s6.n === 3 && s6.xs.every(x => x && Math.abs(x.w - 40) <= 1 && Math.abs(x.h - 40) <= 1 && x.off !== null && x.off <= 1
    && x.out > 0 && x.out <= 20 && x.hit && x.label === "Close this editor" && x.own === "Close this editor" && x.small === 0),
    "ec6 in the showcase each minimised editor carries a 40 px disc centred on its own X, a little outside the corner, under the pointer and named Close this editor as its own X is; the head's small controls are hidden", s6);

  /* The middle one, which holds no typing, then one of the two left. */
  const pressX = async i => {
    const at = await p.evaluate(i => { const c = [...document.querySelectorAll("#modal .modal-card.ed-min")].filter(c => c.getClientRects().length)[i];
      const x = c && c.querySelector(":scope > .ed-show-x");
      if (!x) return null;
      const b = x.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2, name: (c.querySelector(".modal-name") || {}).textContent }; }, i);
    if (!at) return null;
    await p.mouse.click(at.x, at.y); await sleep(400);
    return at.name;
  };
  const named = await p.evaluate(() => [...document.querySelectorAll("#modal .modal-card.ed-min")].filter(c => c.getClientRects().length)
    .map((c, i) => ({ i, typed: !!c.querySelector('input[id^="ce_name_"], input[data-ed-id^="ce_name_"]') && [...c.querySelectorAll("input")].some(n => / typed$/.test(n.value)) })));
  const clean = named.filter(x => !x.typed).map(x => x.i), typedAt = named.filter(x => x.typed).map(x => x.i)[0];
  const gone1 = await pressX(clean[0]);
  const s7a = await xs();
  const s7aWins = await p.evaluate(() => ({ fab: (document.querySelector("#edFab .fab-badge") || {}).textContent }));
  /* Of the two left, the one without typing. */
  const left = await p.evaluate(() => [...document.querySelectorAll("#modal .modal-card.ed-min")].filter(c => c.getClientRects().length)
    .map(c => [...c.querySelectorAll("input")].some(n => / typed$/.test(n.value))));
  const gone2 = await pressX(left.indexOf(false));
  const s7b = await p.evaluate(() => ({ show: document.getElementById("modal").classList.contains("ed-show"),
    rest: document.getElementById("modal").classList.contains("ed-rest"), fab: (document.querySelector("#edFab .fab-badge") || {}).textContent,
    fabUp: !document.getElementById("edFab").hidden, toast: !!document.getElementById("eUndo") }));
  check(s7a.show && s7a.n === 2 && s7a.names.indexOf(gone1) < 0 && s7aWins.fab === "2" && s7b.show === false && s7b.rest && s7b.fab === "1" && s7b.fabUp && !s7b.toast,
    "ec7 the X closes that editor alone: the showcase stays with two, and with one left it ends, the desk in front and the button showing 1",
    { gone1, s7a, s7aWins, gone2, s7b, typedAt });

  /* The last one holds typing: shown again with two more, and its X pressed. */
  for (const k of [ks[1], ks[3]]) { await p.evaluate(k => openCategoryEditor(k, true), k); await sleep(200); }
  await showcase();
  const typedNow = await p.evaluate(() => [...document.querySelectorAll("#modal .modal-card.ed-min")].filter(c => c.getClientRects().length)
    .map(c => [...c.querySelectorAll("input")].some(n => / typed$/.test(n.value))).indexOf(true));
  const gone3 = await pressX(typedNow);
  const s8 = await p.evaluate(() => ({ n: [...document.querySelectorAll("#modal .modal-card")].filter(c => [...c.querySelectorAll("input")].some(n => / typed$/.test(n.value))).length,
    toast: !!document.getElementById("eUndo"), words: ((document.getElementById("eUndo") || {}).textContent || "").trim().slice(0, 60) }));
  await p.evaluate(() => { const u = document.getElementById("eUndoBtn"); if (u) u.click(); }); await sleep(400);
  const s8back = await p.evaluate(() => ({ typed: [...document.querySelectorAll("#modalCard input")].some(n => / typed$/.test(n.value)),
    name: (document.querySelector("#modalCard .modal-name") || {}).textContent }));
  check(typedNow >= 0 && s8.n === 0 && s8.toast && s8back.typed && s8back.name === gone3,
    "ec8 the X on an editor holding typing closes it and offers the Undo, which brings it back with the typing", { typedNow, gone3, s8, s8back });
  await p.evaluate(() => closeAllDialogs()); await sleep(300);

  /* A new entry of each kind, left by Cancel, by its X and by Escape: with nothing typed, then with words. */
  const NEW = [
    { open: () => openCardEditor(null, catOrder[0]), field: "#me_t_en", spot: "#me_k", sec: "keys", cancel: "#meCancel" },
    { open: () => openIntentEditor(null), field: "#ie_topic_en", spot: "#ie_topic_en", cancel: "#ieCancel" },
    { open: () => openCategoryEditor(null, true), field: "#ce_name_en", spot: "#ce_name_en", cancel: "#ceCancel" }];
  const leave = async (how, k) => {
    if (how === "escape") await p.keyboard.press("Escape");
    else await p.click(how === "x" ? "#modalX" : k.cancel);
    await sleep(350);
    return p.evaluate(() => ({ shut: document.getElementById("modal").hidden, said: (document.querySelector("#eUndo p") || {}).textContent || "" }));
  };
  const held = k => p.evaluate((field, spot) => { const card = document.getElementById("modalCard"), at = document.activeElement;
    return { open: !document.getElementById("modal").hidden, sec: (card.querySelector(".edp-s.edp-on") || { getAttribute: () => "" }).getAttribute("data-sec"),
      words: (card.querySelector(field) || {}).value || "", more: (card.querySelector(spot) || {}).value || "",
      at: at && card.contains(at) ? at.id : "", caret: at && typeof at.selectionStart === "number" ? at.selectionStart : -1 }; }, k.field, k.spot);
  const dropToast = () => p.evaluate(() => { const x = document.getElementById("eUndoX"); if (x) x.click(); });
  const news = [];
  await dropToast();
  for (const [i, k] of NEW.entries()) {
    const r = { bare: [], back: [] };
    for (const how of ["cancel", "x", "escape"]) {
      await p.evaluate(k.open); await sleep(300);
      r.bare.push(await leave(how, k));
      await p.evaluate(k.open); await sleep(300);
      await p.type(k.field, "Lantern " + i);
      if (k.sec) { await p.click('#modalCard .edp-s[data-sec="' + k.sec + '"]'); await p.type(k.spot, "harbour quay"); }
      await p.$eval(k.spot, el => { el.focus(); el.setSelectionRange(3, 3); el.dispatchEvent(new KeyboardEvent("keyup", { key: "ArrowLeft", bubbles: true })); });
      const was = await held(k);
      const said = await leave(how, k);
      await p.evaluate(() => { const u = document.getElementById("eUndoBtn"); if (u) u.click(); }); await sleep(400);
      r.back.push({ how, said, was, now: await held(k) });
      await p.evaluate(() => closeAllDialogs()); await sleep(300);
      await dropToast();
    }
    news.push(r);
  }
  /* A scenario begun from a new reply is still that reply's after the Undo. */
  const ticks = () => p.evaluate(() => document.querySelectorAll("#modalCard #meIntents input:checked").length);
  await p.evaluate(() => openCardEditor(null, catOrder[0])); await sleep(300);
  await p.click('#modalCard .edp-s[data-sec="scn"]');
  const ticks0 = await ticks();
  await p.click("#meNewScn"); await sleep(300);
  await p.type("#ie_topic_en", "Harbour quay");
  await p.click("#ieCancel"); await sleep(350);
  await p.evaluate(() => { const u = document.getElementById("eUndoBtn"); if (u) u.click(); }); await sleep(400);
  await p.click("#ieSave"); await sleep(400);
  await p.click("#modalX"); await sleep(400);
  const filed = { ticks0, ticks1: await ticks() };
  await p.evaluate(() => closeAllDialogs()); await sleep(300);
  await dropToast();
  check(filed.ticks1 === filed.ticks0 + 1 && news.every(r => r.bare.every(b => b.shut && !b.said)
    && r.back.every(b => b.said.shut && b.said.said === "Changes not saved" && b.now.open && b.was.caret === 3 && b.was.at
      && ["sec", "words", "more", "at", "caret"].every(f => b.now[f] === b.was[f]))),
    "ec8n a new reply, scenario and category left by Cancel, the X or Escape: with nothing typed it closes and says nothing; with words the Undo brings the editor back with them, in its section, the caret in its place; one begun from a reply still files there", { filed, news });
  await p.close();
  /* In Polish only once the English page is closed: the language is stored, and a page still open follows it. */
  const ppl = await boot({ width: 1280, height: 900 }, [["eUiLang", "pl"]]);
  const pl19 = await foldName(ppl);
  await ppl.evaluate(() => closeAllDialogs()); await sleep(200);
  await ppl.evaluate(() => openCategoryEditor(catOrder.filter(k => CATS[k])[0], true)); await sleep(250);
  const pl11 = await iconNames(ppl);
  const pl12 = await hueNames(ppl);
  const plWords = await ppl.evaluate(() => { const l = document.querySelector("#modalCard #ceAlways").closest("label");
    return { auto: document.querySelector("#modalCard .ic-auto").textContent.trim() + " / " + document.querySelector("#modalCard .col-auto").textContent.trim(),
      tick: l.textContent.trim(), tip: l.title }; });
  await ppl.close();
  check(plWords.auto === "Automatycznie / Automatycznie" && plWords.tick === "Kategoria wspierającaJej odpowiedzi pasują do każdej sytuacji: powitanie, pożegnanie."
    && plWords.tip === "Ustaw jako kategorię wspierającą, przydatną niezależnie od wybranej sytuacji",
    "ec5b in Polish Automatic reads Automatycznie in both grids, and the tick box carries its Polish words and tooltip", plWords);
  check(en19 === "Category" && pl19 === "Kategoria",
    "ec5 the reply editor's category section is named Category, and in Polish by its Polish name", { en19, pl19 });
  const both = o => Object.values(o).map(v => (v || "").split(" / ")[0]).join(",") + (Object.values(o).every(v => v && v.split(" / ")[0] === v.split(" / ")[1]) ? "" : " (label differs)");
  check(both(en11) === "Note,Tuning fork,Seat,Key,Sticky note,Broken" && both(pl11) === "Nuta,Kamerton,Fotel,Klucz,Karteczka,Stłuczone",
    "ec11 the icons' tooltips are the designer's names, in English and in Polish", { en11, pl11 });
  /* By slot, as the swatches are numbered (icons.js E_HUE_NAMES); pink is named but no longer offered. */
  check(en12 === "Blue,Orange,Green,Red,Violet,Magenta,Cyan" && pl12 === "Niebieski,Pomarańczowy,Zielony,Czerwony,Fioletowy,Magenta,Cyjan",
    "ec12 the colour swatches' tooltips are the designer's colour names, in English and in Polish", { en12, pl12 });

  /* ---- The colours' marks in the dark. */
  const dk = await boot({ width: 1280, height: 900 }, [["eTheme", "dark"]]);
  await dk.evaluate(() => openCategoryEditor(catOrder.filter(k => CATS[k])[1], true)); await sleep(250);
  const ringRead = () => dk.evaluate(() => {
    const probe = document.createElement("i"); probe.style.color = "var(--accent)"; document.getElementById("modalCard").appendChild(probe);
    const accent = getComputedStyle(probe).color; probe.remove();
    const st = s => getComputedStyle(document.querySelector("#modalCard " + s));
    return { dark: document.documentElement.getAttribute("data-theme") || document.body.className, accent,
      chosen: st(".col-opt.on:not(.col-auto)") ? st(".col-opt.on:not(.col-auto)").borderTopColor : null,
      unchosen: st('.col-opt:not(.on):not(.col-auto)').borderTopColor,
      auto: { ground: st(".col-auto").backgroundColor, ring: st(".col-auto").boxShadow, on: document.querySelector("#modalCard .col-auto").classList.contains("on") } };
  });
  await dk.evaluate(() => document.querySelector('#modalCard #ceCols .col-opt[data-col="2"]').click());
  await dk.mouse.move(5, 5); await sleep(100);
  const r22 = { picked: await ringRead() };
  await dk.evaluate(() => document.querySelector("#modalCard .col-auto").click()); await dk.mouse.move(5, 5); await sleep(100);
  r22.auto = await dk.evaluate(() => { const a = getComputedStyle(document.querySelector("#modalCard .col-auto"));
    return { ground: a.backgroundColor, ring: a.boxShadow, swatchOn: !!document.querySelector("#modalCard .col-opt.on:not(.col-auto)") }; });
  await dk.close();
  const clear = c => /rgba\(0, 0, 0, 0\)|transparent/.test(c);
  check(r22.picked.chosen === r22.picked.accent && r22.picked.unchosen !== r22.picked.accent && clear(r22.picked.unchosen)
    && !r22.picked.auto.on && clear(r22.picked.auto.ground) && r22.picked.auto.ring === "none"
    && !clear(r22.auto.ground) && r22.auto.ring === "none" && !r22.auto.swatchOn,
    "ec22 in the dark the chosen colour is ringed in the accent, an unchosen one is not, and Automatic chosen wears the fill with no ring", r22);

  /* ---- The typing the session carries, which the shell keeps on the disk. */
  const ty = await boot({ width: 1280, height: 900 });
  const NAME = '#modalCard input[id^="ce_name_"]', key23 = await ty.evaluate(() => catOrder.filter(k => CATS[k])[1]);
  const carried = async (words = "Typed here") => { await sleep(600); return ty.evaluate(words => { const s = JSON.parse(sessionStorage.getItem("eSessionTabs") || "null");
    return JSON.stringify((s && s.typing) || "").indexOf(words) >= 0; }, words); };
  const typeName = async (words = "Typed here") => { await ty.evaluate(k => openCategoryEditor(k, true), key23); await sleep(250);
    await ty.evaluate(q => { const f = document.querySelector(q); f.focus(); f.select(); }, NAME); await ty.keyboard.type(words); };
  const r23 = {};
  await typeName(); r23.typed = await carried();
  await ty.keyboard.press("Escape"); r23.escaped = await carried();
  await ty.evaluate(() => { const u = document.getElementById("eUndoBtn"); if (u) u.click(); }); r23.undone = await carried();
  await ty.reload({ waitUntil: "load" });
  r23.again = await ty.waitForFunction(q => { const f = document.querySelector(q); return !!f && f.value === "Typed here"; }, { timeout: 8000 }, NAME).then(() => true, () => false);
  if (r23.again) await ty.evaluate(() => document.querySelector("#modalCard #ceSave").click());
  r23.saved = await carried();
  await ty.evaluate(() => { toggleFactsPanel(); document.getElementById("factsEditBtn").click(); const f = document.getElementById("factsEdit"); f.focus(); f.select(); });
  await ty.keyboard.type("Typed here"); r23.facts = await carried();
  await ty.keyboard.press("Escape"); r23.factsEscaped = await carried();
  const r24 = {};
  await ty.evaluate(() => closeFactsPanel()); /* or the first Escape is the panel's */
  await typeName("Typed again");
  await ty.evaluate(q => { const f = [...document.querySelectorAll(q)]; f[1].focus(); }, NAME);
  r24.typed = await carried("Typed again");
  await ty.keyboard.press("Escape"); r24.escaped = await carried("Typed again");
  await ty.evaluate(() => { if (!factsPanelOpen()) toggleFactsPanel(); document.getElementById("factsEditBtn").click(); const f = document.getElementById("factsEdit"); f.focus(); f.select(); });
  await ty.keyboard.type("Typed here");
  await ty.evaluate(() => document.getElementById("factsSaveBtn").focus()); r24.facts = await carried();
  await ty.keyboard.press("Escape"); r24.factsEscaped = await carried();
  await ty.close();
  check(r23.typed && !r23.escaped && r23.undone && r23.again && !r23.saved && r23.facts && !r23.factsEscaped,
    "ec23 an editor's typing leaves the session as the editor closes by Escape or Save, comes back with the Undo, and opens with a page loaded again; the Quick facts' goes by Escape", r23);

  check(r24.typed && !r24.escaped && r24.facts && !r24.factsEscaped,
    "ec24 Escape pressed in another field than the one typed in takes the typing out of the session, an editor's and the Quick facts'", r24);

  /* ---- The screens' headings (item 25). */
  const q = await boot({ width: 1500, height: 950 });
  const firstLine = (sel) => q.evaluate(sel => {
    const page = document.querySelector(sel);
    if (!page) return { missing: sel };
    const crumb = page.querySelector(".sx-crumb, .sx-back");
    const shown = [...page.querySelectorAll("*")].filter(el => el.children.length === 0 && el.textContent.trim() && el.getClientRects().length
      && getComputedStyle(el).visibility !== "hidden" && !el.closest(".sx-card, .mt-grid, .sx-all, .sx-tiles"));
    const top = shown.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)[0];
    return { crumb: !!crumb, first: top ? top.tagName + ":" + top.textContent.trim().slice(0, 30) : "", inTitle: !!(top && top.closest("h2")) };
  }, sel);
  const seen = {};
  await q.evaluate(() => openSettings("all")); await sleep(300);
  seen.settingsAll = await firstLine("#setBody");
  await q.evaluate(() => openSettings("general")); await sleep(300);
  seen.settingsSection = await firstLine("#setBody");
  await q.focus("#intent"); await q.keyboard.type("column", { delay: 5 }); await sleep(400);
  seen.settingsFound = await firstLine("#setBody");
  await q.evaluate(() => openManage()); await sleep(400);
  seen.library = await firstLine("#libPage");
  await q.focus("#intent"); await q.keyboard.type("lo", { delay: 5 }); await sleep(400);
  seen.libraryFound = await firstLine("#libPage");
  await q.evaluate(() => openMaintenance()); await sleep(400);
  seen.maintenance = await firstLine("#mtPage");
  await q.focus("#intent"); await q.keyboard.type("catalog", { delay: 5 }); await sleep(400);
  seen.maintenanceFound = await firstLine("#mtPage");
  check(Object.values(seen).every(s => !s.missing && !s.crumb && s.inTitle),
    "ec9 no crumb above the title in Settings, the Library and Maintenance, on a page and on a search: the title is the first line", seen);
  await q.close();

  const sidesAt = async width => {
    const n = await boot({ width, height: 800 });
    const sides = {};
    const side = (sel) => n.evaluate(sel => { const nav = document.querySelector(sel), r = nav && nav.getBoundingClientRect();
      return r ? { w: Math.round(r.width), left: Math.round(r.left), rows: [...nav.querySelectorAll(".sx-sec")].filter(b => b.getClientRects().length).length } : null; }, sel);
    await n.evaluate(() => openSettings("appearance")); await sleep(300);
    sides.settings = await side('#screenHost nav[aria-label="Settings"]');
    await n.click('#sxSecs [data-sx="all"]'); await sleep(300);
    sides.back = await n.evaluate(() => ({ onePage: !!document.querySelector("#setBody .sx-all") || document.querySelectorAll("#setBody [data-open]").length > 3,
      chosen: (document.querySelector('#sxSecs [aria-current="page"]') || {}).textContent }));
    await n.evaluate(() => openManage()); await sleep(400);
    sides.library = await side("#screenHost .lib-list .sx-nav");
    await n.evaluate(() => openMaintenance()); await sleep(400);
    sides.maintenance = await side("#screenHost .mt-screen .sx-nav");
    await n.close();
    return sides;
  };
  const sidesOk = sides => ["settings", "library", "maintenance"].every(k => sides[k] && sides[k].w >= 150 && sides[k].left >= 0 && sides[k].rows >= 3)
    && sides.back.onePage && /All settings/.test(sides.back.chosen || "");
  const at546 = await sidesAt(546), at1280 = await sidesAt(1280);
  check(sidesOk(at546) && sidesOk(at1280),
    "ec10 at 546 px and at 1280 px the side lists of Settings, the Library and Maintenance stay, and All settings takes a section back to the one page",
    { at546, at1280 });
} catch (e) {
  check(false, "run crashed: " + (e && e.stack ? e.stack : e));
} finally {
  if (browser) await browser.close();
  try { fs.rmSync(lab, { recursive: true, force: true }); } catch (e) {}
}

console.log("RESULT checks=" + checks + " failed=" + fails);
console.log("#counts checks=" + checks + " skipped=0 failed=" + fails + " expected=" + EXPECTED);
process.exit(fails || checks !== EXPECTED ? 1 : 0);
