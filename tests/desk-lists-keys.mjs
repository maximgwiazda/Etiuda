/* The Library's three lists answer the arrows and the right click: Categories & replies, Scenarios and ROLE suggestions.
 *
 *   node tools/gate-run.mjs file tests/desk-lists-keys.mjs
 *
 * Headless Chrome on the built engine page and the shipped sample catalog.
 *   k1 ROLE suggestions: the names stand as one stop in the Tab order, and the arrows, Home and End walk them
 *   k2 Scenarios: the same for the rows
 *   k3 Categories & replies: the same for the category rows and the reply rows of an open category
 *   e1 Enter does what a click does: a category row folds or unfolds, a reply's or a scenario's row opens its editor, a name is marked
 *   d1 a double click on a row, never on a button, does the same harmless act as Enter
 *   d2 the second click of a double click on a removing button removes nothing
 *   m1 a right click on a row offers the words of its own buttons, in that order; a name offers Move up (not the first), Move down (not the last), then taking it off the wheel
 *   m2 anything that removes is the last row, under a line
 *   m3 the Menu key's event, on a focused row, opens the list with its first row focused, and Escape gives the focus back
 *   m5 a switch in a list carries a tick when it is on (Supporting category), as a checkable menu item, and nothing else is checkable
 *   m4 a row of the list does what its button does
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

const lab = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-lists-keys-"));
fs.copyFileSync(E.ENGINE_PATH, path.join(lab, "etiuda.html"));
const SEED_CATALOG = fs.readFileSync(path.join(E.ROOT, "shell", "sample-catalog.ec"), "utf8");
const url = "file:///" + path.join(lab, "etiuda.html").replace(/\\/g, "/");
let browser = null;

async function boot() {
  const page = await browser.newPage();
  await page.setViewport({ width: 1600, height: 1000, deviceScaleFactor: 1 });
  await page.evaluateOnNewDocument(() => {
    try {
      for (const [k, v] of [["eTourDone_v3", "1"], ["eTourInvite_v3", "1"], ["eFirstSigninSeen", "1"], ["eAgent", "Bench Agent"], ["eNameAsked", "1"],
        ["eTheme", "light"], ["eRail", "1"]]) localStorage.setItem(k, v);
    } catch (e) {}
  });
  await seatPage(page);
  await E.seedCatalog(page, SEED_CATALOG);
  await page.goto(url, { waitUntil: "load", timeout: 60000 });
  await page.waitForFunction(() => !!document.getElementById("ecYes") || document.querySelectorAll("#list .card").length > 0, { timeout: 30000 });
  const yes = await page.$("#ecYes");
  if (yes) await page.click("#ecYes");
  await page.waitForFunction(() => document.querySelectorAll("#list .card").length > 0 && !document.getElementById("ecYes")
    && !document.querySelector(".e-launch-veil"), { timeout: 30000 });
  await page.keyboard.press("Escape");
  await sleep(300);
  return page;
}
async function section(page, lm) {
  await page.evaluate(s => { openManage(); const e = document.querySelector('.sx-sec[data-lm="' + s + '"]'); if (e) e.click(); }, lm);
  await sleep(250);
}
/* Focus by script after a key, as Tab would leave it: Chromium then treats the focus as the keyboard's. */
async function focusOn(page, sel) {
  await page.keyboard.press("Shift");
  return page.evaluate(s => { const e = document.querySelector(s); if (!e) return false; e.focus(); return document.activeElement === e; }, sel);
}
const modalOpen = page => page.evaluate(() => !document.getElementById("modal").hidden);
async function closeEditor(page) {
  await page.keyboard.press("Escape");
  await sleep(500);
  await page.waitForFunction(() => document.getElementById("modal").hidden, { timeout: 5000 }).catch(() => {});
}
/* The rows of a list the arrows walk, in the order they stand, drawn only. */
const ROWS = {
  who: '.lw-name[data-wrow]',
  intents: '.mg-int[data-introw]',
  catmac: '.mg-cat-row[data-crow], .mg-card-row[data-cardrow]',
};
const rowsOf = (page, lm) => page.evaluate(sel => [...document.querySelectorAll(sel)].filter(r => !r.closest("[hidden]")).map(r => ({
  key: r.getAttribute("data-wrow") || r.getAttribute("data-introw") || r.getAttribute("data-crow") || r.getAttribute("data-cardrow"),
  tab: r.tabIndex,
})), ROWS[lm]);
const ATTR = { who: ".lw-name[data-wrow", intents: ".mg-int[data-introw", catmac: ".mg-cat-row[data-crow" };
const activeKey = page => page.evaluate(() => {
  const a = document.activeElement;
  return a && a.getAttribute ? (a.getAttribute("data-wrow") || a.getAttribute("data-introw") || a.getAttribute("data-crow") || a.getAttribute("data-cardrow")) : null;
});
async function walk(page, lm, first) {
  const rows = await rowsOf(page, lm);
  const out = { n: rows.length, stops: rows.filter(r => r.tab === 0).length };
  if (rows.length < 3) return out;
  const at = async k => (await activeKey(page)) === k;
  await focusOn(page, ATTR[lm] + "=\"" + first + "\"]");
  await page.keyboard.press("ArrowDown");
  out.down = await at(rows[1].key);
  out.stopsAfter = (await rowsOf(page, lm)).filter(r => r.tab === 0).map(r => r.key).join() === rows[1].key;
  await page.keyboard.press("ArrowDown");
  out.down2 = await at(rows[2].key);
  await page.keyboard.press("ArrowUp");
  out.up = await at(rows[1].key);
  await page.keyboard.press("End");
  out.end = await at(rows[rows.length - 1].key);
  await page.keyboard.press("ArrowDown");
  out.edge = await at(rows[rows.length - 1].key);
  await page.keyboard.press("Home");
  out.home = await at(rows[0].key);
  return out;
}
const walked = w => w.n > 2 && w.stops === 1 && w.down && w.stopsAfter && w.down2 && w.up && w.end && w.edge && w.home;

/* The words a row's own buttons carry, in the order the list is to offer them, and the removing button's apart. */
const WORDS = {
  cat: `(row) => {
    const cat = row.closest(".mg-cat"), b = s => cat.querySelector(".mg-cat-row " + s);
    const tw = b("[data-toggle]"), ed = b("[data-editcat]"), ro = b("[data-role-always]"), ad = b("[data-add-card]"), dl = b("[data-delcat]");
    return { main: [ed && ed.getAttribute("aria-label"), ad && ad.getAttribute("aria-label"), ro && ro.getAttribute("aria-label"), tw && tw.title].filter(Boolean),
      gone: dl ? [dl.getAttribute("aria-label")] : [] };
  }`,
  card: `(row) => {
    const b = s => row.querySelector(s);
    const ed = b("[data-edit-card]"), fv = b("[data-fav-card]"), hs = b("[data-hide-card],[data-show-card]"), dl = b("[data-remove-card]");
    return { main: [ed, fv, hs].filter(Boolean).map(x => x.getAttribute("aria-label")), gone: dl ? [dl.getAttribute("aria-label")] : [] };
  }`,
  intent: `(row) => {
    const b = s => row.querySelector(s);
    const ed = b("[data-edit-intent-mg]"), fv = b("[data-fav-intent-mg]"), hs = b("[data-hide-intent],[data-show-intent]"), dl = b("[data-remove-intent]");
    const more = b("[data-chips-more]:not([hidden])");
    return { main: [ed, fv, hs].filter(Boolean).map(x => x.getAttribute("aria-label")).concat(more ? [more.title] : []), gone: dl ? [dl.getAttribute("aria-label")] : [] };
  }`,
  who: `(row) => {
    const rows = [...document.querySelectorAll(".lw-names .lw-name[data-wrow]:not(.add)")], i = rows.indexOf(row);
    const dl = row.querySelector(".lw-del"), main = [];
    if (i > 0) main.push("Move up");
    if (i < rows.length - 1) main.push("Move down");
    return { main, gone: dl ? [dl.getAttribute("aria-label")] : [] };
  }`,
};
/* What the list offers on a right click on the row: the words, with "-" for a line. */
const menuOn = (page, sel, button) => page.evaluate(async (s, bt) => {
  const row = document.querySelector(s);
  if (!row) return null;
  if (bt === 0) row.focus();
  row.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, button: bt, clientX: 300, clientY: 300 }));
  await new Promise(r => setTimeout(r, 80));
  const menu = [...document.querySelectorAll(".e-ctx")].pop();
  if (!menu) return { kids: null };
  return { kids: [...menu.children].map(k => k.classList.contains("menu-sep") ? "-" : k.textContent.trim()),
    focusIsFirst: document.activeElement === menu.querySelector("button[role=menuitem]") };
}, sel, button);
const wordsOf = (page, kind, sel) => page.evaluate(`(${WORDS[kind]})(document.querySelector(${JSON.stringify(sel)}))`);

try {
  browser = await puppeteer.launch({ executablePath: E.browserPath("chrome"), headless: true, args: ["--hide-scrollbars"], protocolTimeout: 120000 });
  const page = await boot();

  /* k1, k2, k3 */
  await section(page, "who");
  const who = await rowsOf(page, "who");
  const w1 = await walk(page, "who", who[0] && who[0].key);
  check(walked(w1), "k1 the ROLE names stand as one Tab stop and the arrows, Home and End walk them", w1);

  await section(page, "intents");
  const ints = await rowsOf(page, "intents");
  const w2 = await walk(page, "intents", ints[0] && ints[0].key);
  check(walked(w2), "k2 the scenario rows stand as one Tab stop and the arrows, Home and End walk them", w2);

  await section(page, "catmac");
  await page.evaluate(() => { document.querySelectorAll(".mg-cat.is-open [data-toggle]").forEach(b => b.click()); });
  await sleep(300);
  const cats = await rowsOf(page, "catmac");
  const w3 = await walk(page, "catmac", cats[0] && cats[0].key);
  /* a category opened with Enter puts its replies between it and the next category, and the arrows walk them */
  await focusOn(page, '.mg-cat-row[data-crow="' + cats[0].key + '"]');
  await page.keyboard.press("Enter");
  await sleep(400);
  await page.keyboard.press("ArrowDown");
  w3.intoReplies = await page.evaluate(() => { const a = document.activeElement; return !!(a && a.classList && a.classList.contains("mg-card-row")); });
  check(walked(w3) && w3.intoReplies, "k3 the category rows and the replies of an open category stand as one Tab stop and the arrows, Home and End walk them", w3);

  /* e1: Enter on the category row folds it again, on a reply's row opens its editor */
  const e1 = {};
  await focusOn(page, '.mg-cat-row[data-crow="' + cats[0].key + '"]');
  await page.keyboard.press("Enter");
  await sleep(400);
  e1.folded = await page.evaluate(k => !document.querySelector('.mg-cat[data-cat="' + k + '"]').classList.contains("is-open"), cats[0].key);
  await page.keyboard.press("Enter");
  await sleep(400);
  e1.unfolded = await page.evaluate(k => document.querySelector('.mg-cat[data-cat="' + k + '"]').classList.contains("is-open"), cats[0].key);
  await page.evaluate(k => { const c = document.querySelector('.mg-cat[data-cat="' + k + '"]'); if (!c.classList.contains("is-open")) c.querySelector("[data-toggle]").click(); }, cats[0].key);
  await sleep(400);
  const card = await page.evaluate(() => { const r = document.querySelector(".mg-cat.is-open .mg-card-row"); return r ? r.getAttribute("data-cardrow") : ""; });
  await focusOn(page, '.mg-card-row[data-cardrow="' + card + '"]');
  await page.keyboard.press("Enter");
  await sleep(600);
  e1.card = await modalOpen(page);
  await closeEditor(page);
  await section(page, "intents");
  const iid = ints[0].key;
  await focusOn(page, '.mg-int[data-introw="' + iid + '"]');
  await page.keyboard.press("Enter");
  await sleep(600);
  e1.intent = await modalOpen(page);
  await closeEditor(page);
  await section(page, "who");
  await focusOn(page, '.lw-name[data-wrow="' + who[1].key + '"]');
  await page.keyboard.press("Enter");
  await sleep(300);
  e1.marked = await page.evaluate(() => (document.querySelector(".lw-name.on") || {}).dataset ? document.querySelector(".lw-name.on").dataset.wrow : null);
  check(e1.folded && e1.unfolded && e1.card && e1.intent && e1.marked === who[1].key,
    "e1 Enter folds or unfolds a category, opens a reply's or a scenario's editor, and marks a name", e1);

  /* d1: a double click on a row, away from its buttons */
  const d1 = {};
  await section(page, "catmac");
  const dbl = async sel => { await page.click(sel, { count: 2 }); await sleep(600); };
  const open0 = await page.evaluate(k => document.querySelector('.mg-cat[data-cat="' + k + '"]').classList.contains("is-open"), cats[0].key);
  /* a point of the row just before its buttons, which no control covers */
  const gap = await page.evaluate(k => { const r = document.querySelector('.mg-cat-row[data-crow="' + k + '"]'), b = r.querySelector(".mg-cat-acts").getBoundingClientRect(), rb = r.getBoundingClientRect();
    return { x: b.left - 12, y: rb.top + rb.height / 2 }; }, cats[0].key);
  await page.mouse.click(gap.x, gap.y, { count: 2 });
  await sleep(600);
  d1.cat = await page.evaluate(k => document.querySelector('.mg-cat[data-cat="' + k + '"]').classList.contains("is-open"), cats[0].key) !== open0;
  await page.evaluate(k => { const c = document.querySelector('.mg-cat[data-cat="' + k + '"]'); if (!c.classList.contains("is-open")) c.querySelector("[data-toggle]").click(); }, cats[0].key);
  await sleep(400);
  await dbl('.mg-card-row[data-cardrow="' + card + '"] .mg-card-lab');
  d1.card = await modalOpen(page);
  await closeEditor(page);
  await section(page, "intents");
  await dbl('.mg-int[data-introw="' + iid + '"] .mg-int-n');
  d1.intent = await modalOpen(page);
  await closeEditor(page);
  check(d1.cat && d1.card && d1.intent, "d1 a double click on a category's row folds it, and on a reply's or a scenario's row opens its editor", d1);

  /* d2: the second click of a double click, on each button that removes, removes nothing; the first does */
  await section(page, "catmac");
  await page.evaluate(k => { const c = document.querySelector('.mg-cat[data-cat="' + k + '"]'); if (!c.classList.contains("is-open")) c.querySelector("[data-toggle]").click(); }, cats[0].key);
  await sleep(400);
  const d2 = await page.evaluate(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const click = (el, detail) => el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail }));
    const out = {};
    const nCards = () => document.querySelectorAll(".mg-card-row").length, nInts = () => document.querySelectorAll(".mg-int").length;
    const c0 = nCards(); click(document.querySelector("[data-remove-card]"), 2); await wait(500); out.cardSecond = nCards() === c0;
    const i0 = nInts(); click(document.querySelector("[data-remove-intent]"), 2); await wait(500); out.intentSecond = nInts() === i0;
    const n0 = document.querySelectorAll(".lw-name[data-wrow]").length; click(document.querySelector(".lw-name[data-wrow] .lw-del"), 2); await wait(500);
    out.nameSecond = document.querySelectorAll(".lw-name[data-wrow]").length === n0;
    click(document.querySelector("[data-remove-card]"), 1); await wait(500); out.cardFirst = nCards() === c0 - 1;
    click(document.querySelector("[data-remove-intent]"), 1); await wait(500); out.intentFirst = nInts() === i0 - 1;
    return out;
  });
  check(d2.cardSecond && d2.intentSecond && d2.nameSecond && d2.cardFirst && d2.intentFirst,
    "d2 the second click of a double click on a removing button removes nothing, and the first removes one", d2);

  /* m1, m2: the words of the buttons, in order, removals last under a line */
  const m = {};
  /* the first name has no Move up, one between has both, the last has no Move down */
  const kinds = [
    ["cat", "cat", "catmac", '.mg-cat-row[data-crow]'], ["card", "card", "catmac", '.mg-card-row[data-cardrow]'],
    ["intent", "intent", "intents", '.mg-int[data-introw]'], ["who", "who", "who", '.lw-names > .lw-name:nth-child(1)'],
    ["whoMid", "who", "who", '.lw-names > .lw-name:nth-child(2)'], ["whoLast", "who", "who", '.lw-names > .lw-name:not(.add):nth-last-child(2)'],
  ];
  /* a category with replies in it has no removing button; one is added to the row, as an empty category carries it */
  await section(page, "catmac");
  await page.evaluate(() => {
    const row = document.querySelector(".mg-cat-row[data-crow]");
    const b = document.createElement("button");
    b.type = "button"; b.setAttribute("data-delcat", "x"); b.setAttribute("aria-label", "Delete category");
    row.querySelector(".mg-cat-acts").appendChild(b);
  });
  let shown = "catmac";
  for (const [key, kind, lm, sel] of kinds) {
    if (lm !== shown) { await section(page, lm); shown = lm; }
    const words = await wordsOf(page, kind, sel);
    const got = await menuOn(page, sel, 2);
    const want = words.main.concat(words.gone.length ? (words.main.length ? ["-"] : []).concat(words.gone) : []);
    m[key] = { want, got: got && got.kids, gone: words.gone };
    await page.keyboard.press("Escape");
    await sleep(80);
  }
  const m1 = kinds.every(([k]) => m[k].got && JSON.stringify(m[k].got) === JSON.stringify(m[k].want) && m[k].want.length > 0);
  check(m1, "m1 a right click on a category, a reply, a scenario and a name offers the words of the row's own buttons, in order", m);
  const m2 = kinds.every(([k]) => m[k].got && m[k].gone.length === 1 && m[k].got[m[k].got.length - 1] === m[k].gone[0]
    && (m[k].got.length === 1 || m[k].got[m[k].got.length - 2] === "-"));
  check(m2, "m2 what removes is the last row of each list, under a line", m);

  /* m3: the Menu key's event on a focused row */
  await section(page, "catmac");
  const k0 = await page.evaluate(() => document.querySelector(".mg-card-row[data-cardrow]").getAttribute("data-cardrow"));
  const cardSel = '.mg-card-row[data-cardrow="' + k0 + '"]';
  await focusOn(page, cardSel);
  const byKey = await menuOn(page, cardSel, 0);
  await page.keyboard.press("Escape");
  await sleep(150);
  const back = await page.evaluate(s => document.activeElement === document.querySelector(s), cardSel);
  check(byKey && byKey.kids && byKey.kids.length > 0 && byKey.focusIsFirst && back,
    "m3 the Menu key's event on a focused row opens its list with the first row focused, and Escape gives the focus back to the row", { byKey, back });

  /* m4: a row does what its button does */
  const m4 = {};
  const pick = (label) => page.evaluate(async l => {
    const b = [...document.querySelectorAll(".e-ctx button[role=menuitem]")].find(x => x.textContent.trim() === l);
    if (!b) return false;
    b.click();
    await new Promise(r => setTimeout(r, 500));
    return true;
  }, label);
  await menuOn(page, cardSel, 2);
  m4.edit = (await pick("Edit reply")) && await modalOpen(page);
  await closeEditor(page);
  await section(page, "catmac");
  const starred = () => page.evaluate(s => document.querySelector(s + " [data-fav-card]").getAttribute("aria-pressed"), cardSel);
  const s0 = await starred();
  await menuOn(page, cardSel, 2);
  const favWord = s0 === "true" ? "Remove from Favourites" : "Add to Favourites";
  m4.fav = (await pick(favWord)) && (await starred()) !== s0;
  await section(page, "catmac");
  const openCat = () => page.evaluate(k => document.querySelector('.mg-cat[data-cat="' + k + '"]').classList.contains("is-open"), cats[0].key);
  const o0 = await openCat();
  await menuOn(page, '.mg-cat-row[data-crow="' + cats[0].key + '"]', 2);
  m4.toggle = (await pick(o0 ? "Collapse" : "Expand")) && (await openCat()) !== o0;
  await section(page, "who");
  const names0 = (await rowsOf(page, "who")).map(r => r.key);
  await menuOn(page, '.lw-name[data-wrow="' + names0[0] + '"]', 2);
  m4.down = (await pick("Move down")) && (await rowsOf(page, "who")).map(r => r.key).slice(0, 2).join() === [names0[1], names0[0]].join();
  await menuOn(page, '.lw-name[data-wrow="' + names0[0] + '"]', 2);
  m4.up = (await pick("Move up")) && (await rowsOf(page, "who")).map(r => r.key).join() === names0.join();
  const n1 = names0.length;
  const victim = names0[0];
  await menuOn(page, '.lw-name[data-wrow="' + victim + '"]', 2);
  m4.take = (await pick("Take " + victim + " off the wheel")) && (await rowsOf(page, "who")).length === n1 - 1;
  check(m4.edit && m4.fav && m4.toggle && m4.down && m4.up && m4.take, "m4 a row of the list does what its button does: edit, star, fold, move a name down and up, take off the wheel", m4);
  /* m5: the supporting-category switch, on one category and off in another */
  await section(page, "catmac");
  const rowsC = await page.evaluate(() => [...document.querySelectorAll(".mg-cat-row[data-crow]")].map(r => ({ k: r.getAttribute("data-crow"), on: r.querySelector("[data-role-always]").getAttribute("aria-pressed") })));
  const onCat = rowsC.find(r => r.on === "true"), offCat = rowsC.find(r => r.on === "false");
  const tickOf = async k => { await menuOn(page, '.mg-cat-row[data-crow="' + k + '"]', 2);
    const r = await page.evaluate(() => { const m = [...document.querySelectorAll(".e-ctx")].pop(), items = [...m.querySelectorAll("button[role^=menuitem]")];
      const sw = items.find(b => b.textContent.trim() === "Supporting category");
      return { role: sw && sw.getAttribute("role"), checked: sw && sw.getAttribute("aria-checked"), tick: !!(sw && sw.querySelector(".ctx-tick svg")), others: items.filter(b => b !== sw && b.hasAttribute("aria-checked")).length,
        /* the words stand in one column at the left, beside the tick, not spread across the row */
        lefts: [...new Set(items.map(b => Math.round(b.querySelector("span:last-of-type").getBoundingClientRect().left)))].length, near: sw.querySelector("span:last-of-type").getBoundingClientRect().left - sw.getBoundingClientRect().left < 40 }; });
    await page.keyboard.press("Escape"); await sleep(80); return r; };
  const m5 = { on: onCat && await tickOf(onCat.k), off: offCat && await tickOf(offCat.k) };
  check(m5.on && m5.off && m5.on.role === "menuitemcheckbox" && m5.on.checked === "true" && m5.on.tick && m5.off.role === "menuitemcheckbox"
    && m5.off.checked === "false" && !m5.off.tick && m5.on.others === 0 && m5.off.others === 0 && m5.on.lefts === 1 && m5.on.near && m5.off.lefts === 1 && m5.off.near,
    "m5 Supporting category is a checkable item, ticked where the category has it on and not where it has it off, and no other row is checkable", m5);
} catch (e) {
  check(false, "run crashed: " + (e && e.message ? e.message : e));
} finally {
  if (browser) await browser.close();
  try { fs.rmSync(lab, { recursive: true, force: true }); } catch (e) {}
}

console.log("#counts checks=" + checks + " skipped=0 failed=" + fails + " expected=11");
process.exit(fails || checks !== 11 ? 1 : 0);
