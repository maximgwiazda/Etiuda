/* HIDING AND SHOWING THE CATEGORY BAR LEAVES NOTHING DRAWN OVER IT, AND THE BAR DRAWS OVER NOTHING. Chrome, headless, fixtures, no window.
 *
 *   node tests/pills-toggle.mjs [--toggles <n>] [--seed <n>] [--engine <file>]
 *
 * A desk was seen once with the intents heading, an intent's title and a stack's lines painted over the pills, which
 * stood in two rows; hiding and showing the bar again put it right. The leg hunts that state: it presses the menu's
 * Hide categories / Show categories control (the control's own handler, #menuPills) over and over, with two intents
 * chosen so a stack is on the page and the docked rail is up, at window widths where the bar wraps to one or two rows
 * and past two, at spacings from none to past a transition's length, and reads the page once it has settled.
 *
 * WHAT IS COUNTED. A toggle is one press of the control. A run is a chain of 2, 4 or 6 presses that ends with the bar
 * shown, its gaps drawn from a seeded list (none, one frame, two frames, 60 ms, 120 ms, 180 ms, 260 ms), read 700 ms
 * after the last press. Its read is red when any of these holds:
 *   - a pill's drawn box meets the box of any element in the rail, the card column or the header outside the bar, or
 *     the topmost element at a point of a pill is not part of the bar, or the bar's own box is not the topmost at a
 *     point of a rail or card element that lies inside it (the reverse);
 *   - the rail's published top is not the header's foot plus 8, so the panel stands where the bar was;
 *   - the glide left a trace: a translate on the card column, the rail or the dot ground, a clone of the bar still in
 *     the body, an inline transform, opacity, clip or height on the slot, or the retreat class on the body.
 * Every red names the run, the width, the gaps, the elements and their boxes.
 * A control in the same launch plants a rail pushed up under the bar, and the read must name it.
 * Exit code is the number of failed checks; 78 when the run could not complete.
 */
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const E = require("./engine.js");
const { seatPage } = require("./seat-page.js");
const puppeteer = require("puppeteer-core");

const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const TOGGLES = Number(arg("--toggles", 60));
const SEED = Number(arg("--seed", 1));
const WIDTHS = [2600, 2000, 1600, 1350, 1150, 1000, 880, 760];
const GAPS = [0, "f", "ff", 60, 120, 180, 260];
const SETTLE = 700;

let fails = 0, checks = 0, done = false;
const check = (ok, what, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + what + (ok || detail === undefined ? "" : ": " + JSON.stringify(detail)));
  if (!ok) fails++;
};
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PRIO = E.belowNormal();
console.log("       this run at " + (PRIO.below ? "below-normal" : "priority " + PRIO.priority) + " priority");

/* Runs in the page. Returns the faults of the settled page, or [] . */
function readInPage(hand) {
  const popover = !!hand && document.getElementById("pillsSlot").matches(":hover");
  const faults = [];
  const box = el => { const r = el.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)]; };
  const name = el => el.tagName.toLowerCase() + (el.id ? "#" + el.id : "") + (el.className && typeof el.className === "string" ? "." + el.className.trim().split(/\s+/).slice(0, 2).join(".") : "")
    + ((el.childElementCount === 0 && el.textContent.trim()) ? " \"" + el.textContent.trim().slice(0, 24) + "\"" : "");
  const slot = document.getElementById("pillsSlot"), bar = document.getElementById("pills");
  if (!slot || !bar || getComputedStyle(slot).display === "none") return [{ what: "the bar is not shown" }];
  const barBox = bar.getBoundingClientRect(), slotBox = slot.getBoundingClientRect();
  /* A slot shorter than a bar that is not clipped reserves no room for it: the pills hang over what is below. */
  const noRoom = !slot.classList.contains("pills-overflow") && slotBox.height < barBox.height - 1;
  const barR = popover || noRoom ? barBox : slotBox;   // closed, the slot is what the bar's clip leaves visible; hovered, the bar hangs open over the cards by design
  const shown = el => { const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
    return r.width > 1 && r.height > 1 && cs.visibility !== "hidden" && cs.display !== "none" && Number(cs.opacity) > 0.05; };
  const clipTo = (r, c) => ({ left: Math.max(r.left, c.left), top: Math.max(r.top, c.top), right: Math.min(r.right, c.right), bottom: Math.min(r.bottom, c.bottom) });
  const pills = [...bar.querySelectorAll(".pill")].filter(shown).map(el => ({ el, r: clipTo(el.getBoundingClientRect(), barR) })).filter(p => p.r.right - p.r.left > 4 && p.r.bottom - p.r.top > 4);
  const rows = new Set([...bar.querySelectorAll(".pill")].map(el => el.offsetTop)).size;
  const others = [];
  const leafy = root => root && root.querySelectorAll("*").forEach(el => {
    if (bar.contains(el) || el.contains(bar) || slot.contains(el)) return;
    const own = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
    if (el.childElementCount && !own) return;
    if (!shown(el)) return;
    others.push(el);
  });
  leafy(document.getElementById("intentRail"));
  leafy(document.querySelector("main"));
  document.querySelectorAll("header > *").forEach(h => { if (h === slot || h.contains(slot) || !shown(h)) return; others.push(h); });
  const hdr = document.querySelector("header").getBoundingClientRect();
  for (const o of popover ? [] : others) {
    const r = o.getBoundingClientRect();
    /* what the header's own foot clips or the scrolled card column hides under it is not drawn there */
    for (const p of pills) {
      if (r.left < p.r.right && p.r.left < r.right && r.top < p.r.bottom && p.r.top < r.bottom) {
        faults.push({ what: "box meets a pill", el: name(o), box: box(o), pill: name(p.el), pillBox: box(p.el) });
        break;
      }
    }
  }
  for (const p of pills) {
    const pts = [[0.5, 0.5], [0.15, 0.5], [0.85, 0.5]];
    for (const [fx, fy] of pts) {
      const x = p.r.left + (p.r.right - p.r.left) * fx, y = p.r.top + (p.r.bottom - p.r.top) * fy;
      const top = document.elementFromPoint(x, y);
      if (top && !bar.contains(top) && !top.contains(bar)) { faults.push({ what: "topmost at a pill is not the bar", at: [Math.round(x), Math.round(y)], top: name(top), box: box(top), pill: name(p.el) }); break; }
    }
  }
  for (const o of popover ? [] : others) {
    if (o.closest("header")) continue;
    const r = o.getBoundingClientRect();
    if (r.left >= barR.left && r.right <= barR.right && r.top >= barR.top && r.bottom <= barR.bottom) {
      const top = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2);
      if (top && bar.contains(top)) faults.push({ what: "the bar is drawn over an element lying inside it", el: name(o), box: box(o) });
    }
  }
  const rt = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--rail-top"));
  if (document.body.classList.contains("rail-on") && Math.abs(rt - (Math.ceil(hdr.bottom) + 8)) > 1)
    faults.push({ what: "the rail's top is not the header's foot plus 8", railTop: rt, headerBottom: hdr.bottom });
  for (const id of ["main", "intentRail", "dotField"]) {
    const el = id === "main" ? document.querySelector("main") : document.getElementById(id);
    if (el && el.style.translate && el.style.translate !== "none") faults.push({ what: "a translate is left on " + id, translate: el.style.translate });
  }
  const ghosts = [...document.body.children].filter(c => c !== slot && c.classList && c.classList.contains("pills-slot"));
  if (ghosts.length) faults.push({ what: "a clone of the bar is left in the body", n: ghosts.length });
  for (const k of ["transform", "opacity", "clipPath", "height"]) if (slot.style[k]) faults.push({ what: "inline " + k + " left on the slot", value: slot.style[k] });
  if (noRoom) faults.push({ what: "the bar reserves no room", slotHeight: Math.round(slotBox.height), barHeight: Math.round(barBox.height), inlineHeight: slot.style.height });
  if (document.body.classList.contains("e-pills-retreat")) faults.push({ what: "the retreat class is left on the body" });
  faults.rows = rows;
  return { faults, rows, pills: pills.length };
}

const RUN = E.runFolder("catalogV2", "sampleV2");
let browser = null;
try {
  browser = await puppeteer.launch({ executablePath: E.browserPath("chrome"), headless: true, args: ["--hide-scrollbars"], protocolTimeout: 300000 });
  const page = await browser.newPage();
  await page.setViewport({ width: 1600, height: 1000, deviceScaleFactor: 1 });
  await page.evaluateOnNewDocument(() => {
    try { for (const [k, v] of [["eTourDone_v3", "1"], ["eTourInvite_v3", "1"], ["eFirstSigninSeen", "1"], ["eAgent", "Bench Agent"], ["eNameAsked", "1"]]) localStorage.setItem(k, v); } catch (e) {}
  });
  const errors = [];
  page.on("pageerror", e => errors.push(String(e && e.message || e)));
  await seatPage(page);
  await RUN.seed(page);
  await page.goto(RUN.url, { waitUntil: "load", timeout: 60000 });
  await require("./launch-wait.js").waitLaunchGone(page, { who: "tests/pills-toggle.mjs" });
  await page.waitForFunction(() => !!document.getElementById("ecYes") || document.querySelectorAll("#list .card").length > 0, { timeout: 30000 });
  if (await page.$("#ecYes")) await page.click("#ecYes");
  await page.waitForFunction(() => document.querySelectorAll("#list .card").length > 0 && !document.getElementById("ecYes"), { timeout: 30000 });
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => document.body.classList.contains("rail-on") && document.body.classList.contains("rail-ready")
    && document.querySelectorAll("#intentRailList .rail-item[data-si]").length > 4, { timeout: 30000 });
  await sleep(1500);
  /* two intents chosen the way a hand chooses them, so a stack of cards is on the page */
  await page.evaluate(() => document.querySelectorAll("#intentRailList .rail-item[data-si]:not(.on)")[1].click());
  await sleep(500);
  await page.evaluate(() => document.querySelectorAll("#intentRailList .rail-item[data-si]:not(.on)")[2]
    .dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, ctrlKey: true })));
  await sleep(700);
  await page.mouse.move(2, 990);

  const SRC = readInPage.toString();
  const runChain = (width, seed, n) => page.evaluate(async (SRC, GAPS, SETTLE, seed, n) => {
    const read = eval("(" + SRC + ")");
    let s = seed >>> 0;
    const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    const wait = g => g === 0 ? Promise.resolve() : g === "f" ? new Promise(r => requestAnimationFrame(() => r()))
      : g === "ff" ? new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r()))) : new Promise(r => setTimeout(r, g));
    const press = () => document.getElementById("menuPills").click();
    const out = [];
    for (let i = 0; i < n; i++) {
      const presses = 2 * (1 + Math.floor(rnd() * 3));
      const gaps = [];
      for (let k = 0; k < presses; k++) {
        press();
        if (k < presses - 1) { const g = GAPS[Math.floor(rnd() * GAPS.length)]; gaps.push(g); await wait(g); }
      }
      await new Promise(r => setTimeout(r, SETTLE));
      const res = read();
      out.push({ i, presses, gaps, faults: res.faults || res, rows: res.rows, pills: res.pills, wanted: localStorage.getItem("ePills") });
    }
    return out;
  }, SRC, GAPS, SETTLE, seed, n);

  const perWidth = Math.max(2, Math.ceil(TOGGLES / WIDTHS.length / 4));
  let total = 0, reds = [], rowsSeen = new Set();
  const first = {};
  for (const w of WIDTHS) {
    await page.setViewport({ width: w, height: 1000, deviceScaleFactor: 1 });
    await sleep(900);
    await page.mouse.move(2, 990);
    const res = await runChain(w, SEED * 1000 + w, perWidth);
    for (const r of res) {
      total += r.presses;
      rowsSeen.add(w + ":" + r.rows);
      if (r.faults.length) { reds.push({ width: w, ...r }); if (!first[w]) first[w] = { width: w, ...r }; }
    }
    if (res.some(r => r.wanted !== "1")) reds.push({ width: w, what: "the preference is not shown at the chain's end" });
  }
  console.log("       toggles pressed: " + total + "; chains read: " + (perWidth * WIDTHS.length) + "; rows seen per width: " + [...rowsSeen].join(" "));
  const rowSet = new Set([...rowsSeen].map(x => x.split(":")[1]));
  check([...rowSet].some(r => Number(r) <= 2) && [...rowSet].some(r => Number(r) >= 3), "pt0 the widths cover the bar in one or two rows and in three or more (clipped to two)", [...rowsSeen]);
  check(reds.length === 0, "pt1 after " + total + " presses in " + (perWidth * WIDTHS.length) + " chains, no read finds anything drawn over the bar, the bar over anything, or a trace of the glide", reds.slice(0, 3));
  check(errors.length === 0, "pt2 no page error", errors.slice(0, 3));


  /* THE HAND: the menu opened and pressed with the real pointer, the pointer then resting on a pill so the bar hangs open
     over the cards, as at a desk. Only what the eye would see wrong is read: something not the bar on top at a pill. */
  const hand = [];
  let handPresses = 0;
  const pressMenu = async () => {
    if (await page.evaluate(() => document.getElementById("settingsMenu").hidden)) await page.click("#settingsBtn");
    await page.waitForFunction(() => !document.getElementById("settingsMenu").hidden, { timeout: 5000 });
    await page.click("#menuPills");
    handPresses++;
  };
  for (const w of [2000, 1350, 1000]) {
    await page.setViewport({ width: w, height: 1000, deviceScaleFactor: 1 });
    await sleep(900);
    for (let i = 0; i < Math.max(2, Math.ceil(TOGGLES / 100)); i++) {
      const gap = GAPS.filter(g => typeof g === "number")[(i + w) % 6];
      await pressMenu(); await sleep(gap);
      await pressMenu();
      const pt = await page.evaluate(() => { const b = document.querySelector("#pills .pill"); if (!b) return null; const r = b.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
      await page.keyboard.press("Escape");
      if (await page.evaluate(() => !document.getElementById("settingsMenu").hidden)) await page.click("#settingsBtn");
      await sleep(150);
      if (pt) await page.mouse.move(pt[0], pt[1], { steps: 4 });
      await sleep(SETTLE);
      const got = await page.evaluate(SRC => eval("(" + SRC + ")")(true), SRC);
      const popover = await page.evaluate(() => document.getElementById("pillsSlot").matches(":hover"));
      const bad = (got.faults || []).filter(f => popover ? !/^box meets/.test(f.what) : true);
      if (bad.length) hand.push({ width: w, i, gap, bad });
      await page.mouse.move(2, 990);
    }
  }
  check(hand.length === 0, "pt4 after " + handPresses + " presses with the real pointer, the bar hanging open under the resting pointer, nothing is drawn over it and no glide is left", hand.slice(0, 3));


  /* A SCREEN TAB IN FRONT: the menu's press while Settings or the Library covers the chat, then back on the chat tab.
     The slot is not drawn under a screen, and a press taken there must still leave the bar its room on return. */
  await page.setViewport({ width: 2000, height: 1000, deviceScaleFactor: 1 });
  await sleep(900);
  const screens = [];
  let screenPresses = 0;
  const chatTab = async () => { await page.click("#tabsBar .tab:not(.screen) .tab-label"); await sleep(500); };
  const pressAny = async (via) => {
    screenPresses++;
    if (via === "shortcut") { await page.evaluate(() => window.runShortcut("togglePills")); return "shortcut"; }
    const ok = await page.evaluate(() => { const b = document.getElementById("settingsBtn"); return !!b && b.getBoundingClientRect().width > 0; });
    if (!ok) { await page.evaluate(() => document.getElementById("menuPills").click()); return "dom"; }
    if (await page.evaluate(() => document.getElementById("settingsMenu").hidden)) await page.click("#settingsBtn");
    await page.waitForFunction(() => !document.getElementById("settingsMenu").hidden, { timeout: 5000 });
    await page.click("#menuPills");
    await page.keyboard.press("Escape");
    if (await page.evaluate(() => !document.getElementById("settingsMenu").hidden)) await page.click("#settingsBtn");
    return "menu";
  };
  const mend = async () => {
    for (let k = 0; k < 4; k++) {
      const st = await page.evaluate(() => ({ on: localStorage.getItem("ePills") !== "0", h: document.getElementById("pillsSlot").style.height }));
      if (st.on && !st.h && k > 0) break;
      await pressAny(); await sleep(400);
    }
    await sleep(500);
  };
  for (const via of ["menu", "shortcut"]) for (const screen of ["settings", "library"]) {
    for (const seq of ["hide", "hide then show"]) {
      await chatTab(); await mend();
      await page.evaluate(s => { window.openScreenTab(s === "settings" ? "settings" : "library"); if (s === "library") window.openManage(); }, screen);
      await sleep(900);
      const how = await pressAny(via);
      if (seq !== "hide") { await sleep(350); await pressAny(via); }
      await sleep(500);
      await chatTab(); await sleep(SETTLE);
      const got = await page.evaluate(SRC => eval("(" + SRC + ")")(), SRC);
      const f = (got.faults || got);
      const pref = await page.evaluate(() => localStorage.getItem("ePills"));
      const hidden = pref === "0";
      /* a hidden bar is nothing to read; a shown one must be faultless */
      if (!hidden && f.length) {
        const by = {};
        for (const x of f) { const k = x.what; by[k] = by[k] || { n: 0, first: x }; by[k].n++; }
        screens.push({ screen, seq, how, faults: Object.entries(by).map(([k, v]) => k + " x" + v.n + (v.first.inlineHeight !== undefined ? " (slot " + v.first.slotHeight + "px of " + v.first.barHeight + ", inline height " + JSON.stringify(v.first.inlineHeight) + ")" : v.first.value !== undefined ? " (" + v.first.value + ")" : "") + (v.first.el ? " e.g. " + v.first.el + " " + JSON.stringify(v.first.box) : "")) });
      }
      if (hidden && !(seq === "hide")) screens.push({ screen, seq, how, what: "hide then show left the bar hidden" });
    }
  }
  check(screens.length === 0, "pt5 with Settings or the Library in front, a press from the menu or the shortcut (hide; hide then show) and back on the chat tab leave the bar its room and nothing over it, after " + screenPresses + " presses", screens.slice(0, 8));

  /* THE NEW CATEGORY'S FIELD: opened from the + with the bar hanging open, it stays drawn when the pointer goes. */
  await page.setViewport({ width: 880, height: 1000, deviceScaleFactor: 1 });
  await chatTab(); await mend(); await sleep(900);
  const over = await page.evaluate(() => { const r = document.querySelector("#pills .pill").getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
  await page.mouse.move(over[0], over[1], { steps: 4 }); await sleep(SETTLE);
  await page.click("#pills .pill-add"); await sleep(150);
  await page.mouse.move(2, 990); await sleep(SETTLE);
  const field = await page.evaluate(() => {
    const i = document.querySelector("#pills .pill-new input");
    if (!i) return null;
    const r = i.getBoundingClientRect();
    return { overflow: document.getElementById("pillsSlot").classList.contains("pills-overflow"), drawn: document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === i };
  });
  await page.keyboard.press("Escape"); await sleep(SETTLE);
  check(!!field && field.overflow && field.drawn, "pt6 the new category's field stays drawn in an overflowing bar when the pointer leaves", field);

  /* THE CONTROL: the rail pushed up under the bar must be named by the same read. */
  await page.setViewport({ width: 1150, height: 1000, deviceScaleFactor: 1 });
  await sleep(900);
  const planted = await page.evaluate(async (SRC) => {
    const read = eval("(" + SRC + ")");
    const root = document.documentElement, was = root.style.getPropertyValue("--rail-top");
    root.style.setProperty("--rail-top", "40px");
    await new Promise(r => setTimeout(r, 300));
    const got = read();
    root.style.setProperty("--rail-top", was);
    return got.faults.map(f => f.what);
  }, SRC);
  check(planted.some(w => /rail's top|meets a pill|topmost/.test(w)), "pt3 THE CONTROL: a rail pushed up under the bar is named by the read", planted);
  done = true;
} catch (e) {
  console.log("  FAIL the run stopped: " + String(e && e.message || e));
  fails++;
} finally {
  if (browser) await browser.close();
  try { RUN.drop(); } catch (e) {}
}
console.log((fails ? "FAIL " : "PASS ") + "pills-toggle: " + (checks - fails) + "/" + checks + " checks" + (done ? "" : " - SUITE DID NOT COMPLETE"));
process.exit(done ? E.exitOf(fails) : 78);
