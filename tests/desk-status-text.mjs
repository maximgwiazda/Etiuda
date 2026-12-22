/* The desk's status text: words over the foot of the page, in place of the green message, for what nobody pressed for.
 *
 *   node tests/desk-status-text.mjs
 *
 * Headless Chrome on the built engine page and the shipped sample, under a stand-in desk host that answers as the shell would and
 * tells the page what the sync put on the desk (the pattern of tests/desk-synced.mjs).
 *   st1  a change that arrived from another computer is said in the status text, in the copywriter's words, and the green message
 *        stays down: none is said in both
 *   st2  the place and the type: from the window's left margin (20px), 7px from its bottom, 12.5px on 17px, over the side list
 *   st3  behind the words only: a ::before 8px beyond them above and below and 16px at the sides, blur(2.5px), --bg at 84 per
 *        cent, masked on all four sides by two gradients intersected, no border; the words carry the two-step shadow
 *   st4  it takes no pointer; the round buttons stay at 22px from the bottom, and nothing of the text moves them
 *   st5  the lists end 28px or more below their last row
 *   st6  an event stays six seconds and goes out on the same tier; the pointer over it holds it, read from its place, and leaving
 *        lets it go
 *   st7  the same event again restarts the clock and does not blink; the newest replaces the last
 *   st8  a problem: the warning glyph, weight 600, the light and the dark ink; it stays until solved, and an event during it
 *        takes the line above, the problem not moving
 *   st9  "Changes since {TIME} are not saved." starts only when its bubble is dismissed, stays until the write that settles it,
 *        and "Your changes are saved again." is then an event, not a green message
 *   st10 dark and Polish: the dark ink, the Polish words
 *   st11 reduced motion: no fade in or out, and no entry animation for a problem; what a screen reader hears is a live region
 *        saying the same words, and the problem line takes no live region
 *   st12 what a press answers stays a green message, and the notice that a copy of the catalog was sent to the team with it
 *   sg1-sg10 the signature: at each opening the credit stands in the event's place for six seconds, a little dimmer than an
 *        event, in both languages, with the version as the page reads it and no "v" before it; the desk's footer is gone; any
 *        news or problem replaces it at once and it does not come back; under reduced motion it goes with no fade
 *   sg11 the credit is for the program's opening: a reload of the page in the same run does not show it again
 *   sg12 its six seconds start when the launch cover lifts: with a cover held for seven seconds the credit is not shown under it
 *        and is shown for the full six after
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const E = require("./engine.js");
const { seatPage } = require("./seat-page.js");
const puppeteer = require("puppeteer-core");

let fails = 0, checks = 0;
const check = (ok, what, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + what + (ok || detail === undefined ? "" : ": " + JSON.stringify(detail)));
  if (!ok) fails++;
};
const sleep = ms => new Promise(r => setTimeout(r, ms));
const EXPECTED = 48;

const lab = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-desk-status-"));
/* ETIUDA_STATUS_FORCE_REDUCED=1 makes the browser report reduced motion as a runner without animations does. */
/* ETIUDA_STATUS_PAGE names another built page to judge, as the leg's red is shown against the page before the change: a scratch copy
   of the old built engine page, which the credit's checks then judge one by one rather than crashing on. */
fs.writeFileSync(path.join(lab, "etiuda.html"), fs.readFileSync(process.env.ETIUDA_STATUS_PAGE || E.ENGINE_PATH, "utf8"));
const SEED_CATALOG = fs.readFileSync(path.join(E.ROOT, "shell", "sample-catalog.ec"), "utf8");
const url = "file:///" + path.join(lab, "etiuda.html").replace(/\\/g, "/");
let browser = null;

const ARRIVED = { en: "Changes made on another computer have arrived.", pl: "Dotarły zmiany z innego komputera." };
const SAVED_AGAIN = { en: "Your changes are saved again.", pl: "Zmiany są już bezpiecznie zapisane." };

async function boot({ theme = "light", lang = "en", still = false, watch = false, stim = "" } = {}) {
  const page = await browser.newPage();
  /* The motion the leg judges is pinned, not left to the runner: a machine reporting reduced motion (a hosted runner with no
     animations) zeroes every tier by design, so a fade is only claimed where the page was told it may fade. */
  await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: still ? "reduce" : "no-preference" }]);
  await page.setViewport({ width: 1280, height: 860, deviceScaleFactor: 1 });
  await page.evaluateOnNewDocument((theme, lang, still) => {
    const desk = { eTourDone_v3: "1", eTourInvite_v3: "1", eFirstSigninSeen: "1", eAgent: "Bench Agent", eNameAsked: "1", eTheme: theme,
      eUiLang: lang, eRail: "1" };
    if (still) desk.eMotionOff = "1";
    window.__desk = { tell: null, fail: false };
    window.E_HOST = {
      deskRead: () => JSON.stringify(desk),
      deskSave: t => { Object.assign(desk, JSON.parse(t)); return true; },
      deskWrite: t => { Object.assign(desk, JSON.parse(t)); return Promise.resolve(true); },
      deskPatch: (t, now) => {
        if (window.__desk.fail) return now ? false : Promise.resolve(false);
        const p = JSON.parse(t); Object.keys(p).forEach(k => { if (p[k] === null) delete desk[k]; else desk[k] = p[k]; });
        return now ? true : Promise.resolve(true);
      },
      onDeskSynced: fn => { window.__desk.tell = fn; },
      catalogNewer: null,
      onCatalogFile: () => {},
      onCatalogNewer: fn => { window.__desk.newer = fn; },
    };
  }, theme, lang, still);
  if (watch) await page.evaluateOnNewDocument(stim => {
    /* Every change to the event's place, stamped from the document's own start: the signature is judged by when it came and went,
       not by when this leg looked, since a seated page may take longer to settle than the signature stays. Seven tenths of a second
       after it first shows, its look is kept and the leg's stimulus, if any, is raised: news arrives while it stands. */
    window.__log = []; window.__look = null; window.__stim = null;
    /* The page's own script runs before DOMContentLoaded, so the watch is laid the moment the element is parsed. */
    const watch = el => {
      let armed = false;
      new MutationObserver(() => {
        window.__log.push({ t: performance.now(), text: el.textContent, on: el.classList.contains("on") });
        if (armed || !el.textContent || !el.classList.contains("on")) return;
        armed = true;
        setTimeout(() => {
          const p = document.createElement("i");
          p.style.color = "var(--bg)"; document.body.appendChild(p); const bg = getComputedStyle(p).color; p.remove();
          window.__look = { color: getComputedStyle(el).color, bg, text: el.textContent, html: el.innerHTML };
          if (stim === "event") {
            window.statusEvent("News.");
            /* Read in the page, three tenths of a second on, since a seated page may settle only after the news has run its time. */
            setTimeout(() => {
              const q = document.createElement("i");
              q.style.color = "var(--ink)"; document.body.appendChild(q); const ink = getComputedStyle(q).color; q.remove();
              window.__after = { text: el.textContent, on: el.classList.contains("on"), color: getComputedStyle(el).color, ink };
            }, 300);
          }
          if (stim === "problem") window.statusProblem("sig", "A trouble.", "say");
          window.__stim = performance.now();
        }, 700);
      }).observe(el, { attributes: true, childList: true, characterData: true, subtree: true });
    };
    const found = new MutationObserver(() => {
      const el = document.getElementById("stxEvent");
      if (el) { found.disconnect(); watch(el); }
    });
    found.observe(document, { childList: true, subtree: true });
  }, stim);
  await seatPage(page);
  await E.seedCatalog(page, SEED_CATALOG);
  await page.goto(url, { waitUntil: "load", timeout: 60000 });
  await page.waitForFunction(() => !!document.getElementById("ecYes") || document.querySelectorAll("#list .card").length > 0, { timeout: 30000 });
  if (await page.$("#ecYes")) {
    await page.click("#ecYes");
    await page.waitForNavigation({ waitUntil: "load", timeout: 15000 }).catch(() => null);
  }
  await page.waitForFunction(() => document.querySelectorAll("#list .card").length > 0 && !document.getElementById("ecYes")
    && !document.querySelector(".e-launch-veil"), { timeout: 30000 });
  await page.mouse.move(640, 300);
  await sleep(300);
  return page;
}
/* What another computer's edit to a reply puts on the desk, told as the shell tells it. */
let titled = 0;
async function arrive(page) {
  await page.evaluate(n => {
    const el = document.querySelectorAll("#list .card[data-id]")[0], key = window.eLayer() + "Pack";
    let p = {};
    try { p = JSON.parse(window.lsGet(key) || "{}") || {}; } catch (e) {}
    p.overrides = Object.assign({}, p.overrides, { [el.dataset.id]: { t: "Edited elsewhere " + n } });
    window.__desk.tell(JSON.stringify({ [key]: JSON.stringify(p) }));
  }, ++titled);
}
const line = page => page.evaluate(() => {
  const el = document.getElementById("stxEvent") || document.createElement("div"), t = document.getElementById("toast");
  return { text: el.textContent, on: el.classList.contains("on"), opacity: +getComputedStyle(el).opacity,
    toast: t.classList.contains("show") ? t.textContent : "" };
});
const problemLine = page => page.evaluate(() => {
  const el = document.querySelector("#stxProblems .stx-bad");
  if (!el) return null;
  const cs = getComputedStyle(el), r = el.getBoundingClientRect();
  return { text: el.textContent, weight: cs.fontWeight, color: cs.color, glyph: !!el.querySelector("svg"), top: r.top, bottom: r.bottom, live: el.getAttribute("aria-live") };
});
/* Every frame's host opacity, patch opacity and patch backdrop-filter, from `sample(page)` until `unsample(page)` gives them back. */
const sample = page => page.evaluate(() => {
  const el = document.getElementById("stxEvent"); window.__run = true; window.__frames = [];
  const tick = () => { if (!window.__run) return; const b = getComputedStyle(el, "::before"); window.__frames.push([+getComputedStyle(el).opacity, +b.opacity, b.backdropFilter, el.textContent.length]); requestAnimationFrame(tick); };
  tick();
});
const unsample = page => page.evaluate(() => { window.__run = false; return window.__frames; });
const shut = page => page.evaluate(() => { document.getElementById("stxProblems").textContent = ""; });

/* st13: every statusProblem call in the tree names how its words are spoken: a clearing call, or a route that is "say" (heard
   through the live region) or "bubble", and then the call sits inside an eNotice(...) call's own arguments or in the same
   top-level function as one: a notice raised elsewhere in the file covers nothing. */
function callsIn(src, f, out) {
  for (let i = src.indexOf("statusProblem("); i >= 0; i = src.indexOf("statusProblem(", i + 1)) {
    let depth = 0, j = i + "statusProblem".length, from = j + 1; const args = [];
    for (; j < src.length; j++) {
      const c = src[j];
      if (c === "(") depth++;
      else if (c === ")") { depth--; if (!depth) { args.push(src.slice(from, j)); break; } }
      else if (c === "," && depth === 1) { args.push(src.slice(from, j)); from = j + 1; }
    }
    out.n++;
    const route = (args[2] || "").trim();
    const fnFrom = src.lastIndexOf("\nfunction ", i), fnTo = src.indexOf("\nfunction ", i), fn = src.slice(Math.max(0, fnFrom), fnTo < 0 ? src.length : fnTo);
    const ok = (args.length === 2 && args[1].trim() === '""') || (args.length === 3 && (route === '"say"' || (route === '"bubble"' && fn.indexOf("eNotice(") >= 0)));
    if (!ok) out.bad.push(f + ": " + src.slice(i, j + 1).slice(0, 90));
  }
  return out;
}
function problemCallers() {
  const dir = path.join(E.ROOT, "src", "modules"), out = { n: 0, bad: [] };
  for (const f of fs.readdirSync(dir)) if (f !== "status-text.js") callsIn(fs.readFileSync(path.join(dir, f), "utf8"), f, out);
  return out;
}

/* The luminance of an "rgb(...)" colour, and how far it stands from the page: the measure of how loud words are. */
const lum = c => { const m = /(\d+)[, ]+(\d+)[, ]+(\d+)/.exec(c) || [0, 0, 0, 0]; return [m[1], m[2], m[3]].map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0); };
/* An "rgb(...)", "rgba(...)" or "color(srgb r g b / a)" colour laid over `bg`: the colour the eye gets, and its alpha. */
const alphaOf = c => { if (/^rgb\(/.test(c || "")) return 1; const m = /\/\s*([\d.]+)\s*\)|,\s*([\d.]+)\)$/.exec(c || ""); return m ? +(m[1] || m[2]) : 1; };
const seen = (c, bg) => { const a = alphaOf(c), m = /(-?[\d.]+)[, ]+(-?[\d.]+)[, ]+(-?[\d.]+)/.exec(c || ""), b = /(\d+)[, ]+(\d+)[, ]+(\d+)/.exec(bg || "");
  if (!m || !b) return "rgb(0, 0, 0)";
  const scale = /^color\(/.test(c) ? 255 : 1;
  return "rgb(" + [1, 2, 3].map(i => Math.round(a * m[i] * scale + (1 - a) * b[i])).join(", ") + ")"; };
const loud = (c, bg) => Math.abs(lum(seen(c, bg)) - lum(bg));
const VERSION = /const E_VERSION="([^"]+)"/.exec(fs.readFileSync(path.join(E.ROOT, "src", "modules", "env.js"), "utf8"))[1];
const SIGN = { en: "Created by Max Gwiazda © 2026 · Etiuda Desk " + VERSION + " · Etiuda Source-Available Licence 1.0",
  pl: "Autorstwa Maksa Gwiazdy © 2026 · Etiuda Desk " + VERSION + " · Etiuda Source-Available Licence 1.0" };
const colours = page => page.evaluate(() => { const el = document.getElementById("stxEvent"), p = document.createElement("i");
  p.style.color = "var(--bg)"; document.body.appendChild(p); const bg = getComputedStyle(p).color; p.style.color = "var(--ink)"; const ink = getComputedStyle(p).color; p.remove();
  return { color: getComputedStyle(el).color, bg, ink, now: performance.now(), text: el.textContent, on: el.classList.contains("on") }; });
/* Until the credit has shown and been taken down again, and its words cleared. */
const settled = page => page.waitForFunction(() => { const l = window.__log, i = l.findIndex(e => e.on && e.text); return i >= 0 && l.slice(i).some(e => !e.on); },
  { timeout: 9000, polling: 100 }).then(() => sleep(500), () => sleep(100));
/* A wait on something the page may never do: it answers false after `ms`, so the check that wanted it goes red by name. */
const happens = (page, fn, ms) => page.waitForFunction(fn, { timeout: ms, polling: 50 }).then(() => true, () => false);

async function main() {
  const callers = problemCallers();
  // At least the save trouble's two, or the scan has found nothing to read.
  check(callers.n >= 2 && !callers.bad.length, "st13 every statusProblem call is a clearing one or names its route: a bubble that spoke it, or the live region", callers);
  /* The scan shown red on invented sources: a notice raised in another function covers nothing, one in the same function or in the call's own arguments does. */
  const toy = src => callsIn(src, "toy.js", { n: 0, bad: [] }).bad.length;
  check(toy('function a(){ eNotice("x",t,b,()=>{ statusProblem("k",m,"bubble"); }); }') === 0
    && toy('function a(){ eNotice("x",t,b); statusProblem("k",m,"bubble"); }') === 0
    && toy('function a(){ eNotice("x",t,b); }\nfunction b(){ statusProblem("k",m,"bubble"); }') === 1
    && toy('function a(){ statusProblem("k",m); }') === 1 && toy('function a(){ statusProblem("k",m,"say"); statusProblem("k",""); }') === 0,
    "st13 the scan bites: a bubble route needs a notice raised in the same function or by the call's own arguments, and no route at all is refused");
  browser = await puppeteer.launch({ executablePath: E.browserPath("chrome"), headless: true, args: ["--hide-scrollbars"].concat(process.env.ETIUDA_STATUS_FORCE_REDUCED === "1" ? ["--force-prefers-reduced-motion"] : []), protocolTimeout: 120000 });
  {
    const page = await boot();
    try {
      const fab0 = await page.evaluate(() => { const r = document.getElementById("fabStack").getBoundingClientRect(); return [r.right, r.bottom, getComputedStyle(document.getElementById("fabStack")).bottom]; });
      const t0 = Date.now();
      await arrive(page);
      await sleep(400);
      const s1 = await line(page);
      check(s1.text === ARRIVED.en && s1.on && s1.opacity === 1 && s1.toast === "",
        "st1 a change that arrived from another computer is said in the status text, and the green message stays down", s1);

      const g = await page.evaluate(() => {
        const el = document.getElementById("stxEvent"), r = el.getBoundingClientRect(), cs = getComputedStyle(el), box = getComputedStyle(document.getElementById("stx"));
        const rail = document.getElementById("intentRail"), rr = rail.getBoundingClientRect();
        const probe = document.createElement("i"); probe.style.color = "var(--bg)"; document.body.appendChild(probe);
        const bg = getComputedStyle(probe).color; probe.remove();
        const b = getComputedStyle(el, "::before");
        return { left: r.left, gap: innerHeight - r.bottom, size: cs.fontSize, lh: cs.lineHeight, pos: box.position,
          railOver: rr.left < 20 && rr.right > 20 && document.body.classList.contains("rail-on"), z: +box.zIndex, railZ: +getComputedStyle(rail).zIndex,
          events: [box.pointerEvents, cs.pointerEvents, b.pointerEvents], shadow: cs.textShadow, bg,
          before: { top: b.top, bottom: b.bottom, left: b.left, right: b.right, w: parseFloat(b.width), h: parseFloat(b.height), filter: b.backdropFilter,
            color: b.backgroundColor, composite: b.maskComposite, mask: b.maskImage, border: b.borderTopWidth + "/" + b.borderLeftWidth }, w: r.width, h: r.height,
          under: (() => { const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!e && !e.closest("#stx"); })() };
      });
      check(Math.abs(g.left - 20) < 0.5 && Math.abs(g.gap - 7) < 0.5 && g.size === "12.5px" && g.lh === "17px" && g.pos === "fixed",
        "st2 the words stand 20px from the left, 7px from the bottom, 12.5px on 17px", { left: g.left, gap: g.gap, size: g.size, lh: g.lh, pos: g.pos });
      check(g.railOver && g.z > g.railZ, "st2 the words run over the side list, in front of it", { railOver: g.railOver, z: g.z, railZ: g.railZ });
      check(g.before.top === "-8px" && g.before.bottom === "-8px" && g.before.left === "-16px" && g.before.right === "-16px"
        && Math.abs(g.before.w - (g.w + 32)) < 1 && Math.abs(g.before.h - (g.h + 16)) < 1 && g.before.border === "0px/0px",
        "st3 the patch is 8px beyond the words above and below and 16px at the sides, with no border", g.before);
      const alpha = /(?:\/\s*|,\s*)([\d.]+)\)$/.exec(g.before.color);
      check(g.before.filter === "blur(2.5px)" && alpha && Math.abs(+alpha[1] - 0.84) < 0.005,
        "st3 it blurs by 2.5px and lays --bg at 84 per cent", { filter: g.before.filter, color: g.before.color });
      check(g.before.composite.split(/,\s*/).every(v => v === "intersect") && (g.before.mask.match(/linear-gradient\(/g) || []).length === 2 && /rgba\(0, 0, 0, 0\)/.test(g.before.mask),
        "st3 it fades on all four sides: two gradients, intersected", { composite: g.before.composite, mask: g.before.mask.slice(0, 120) });
      check((g.shadow.match(/rgb/g) || []).length === 2 && /0px 0px 2px/.test(g.shadow) && /0px 0px 4px/.test(g.shadow) && g.shadow.indexOf(g.bg) >= 0,
        "st3 the words carry the shadow 0 0 2px and 0 0 4px in --bg", { shadow: g.shadow, bg: g.bg });
      check(g.events.every(v => v === "none") && g.under, "st4 the text takes no pointer: what lies under its words answers", { events: g.events, under: g.under });
      const fab1 = await page.evaluate(() => { const r = document.getElementById("fabStack").getBoundingClientRect(); return [r.right, r.bottom, getComputedStyle(document.getElementById("fabStack")).bottom]; });
      check(fab1[2] === "22px" && fab1.join() === fab0.join() && Math.abs(860 - fab1[1] - 22) < 0.5,
        "st4 the round buttons stay at 22px from the bottom, and the text moves nothing", { before: fab0, shown: fab1 });
      const room = await page.evaluate(() => ({ rail: parseFloat(getComputedStyle(document.getElementById("intentRailList")).paddingBottom),
        list: parseFloat(getComputedStyle(document.getElementById("list")).marginBottom) }));
      const need = g.h + g.gap;
      check(room.rail >= need && room.list >= need, "st5 the side list and the list of replies end below their last row by the status line's own height and its gap, so a lasting problem scrolls clear", { need, room });

      // st7: the same event again, three seconds in: no write to the line, so nothing blinks, and the clock is whole again.
      await sleep(Math.max(0, 3000 - (Date.now() - t0)));
      await page.evaluate(() => { window.__mut = 0; new MutationObserver(m => { window.__mut += m.length; }).observe(document.getElementById("stxEvent"),
        { attributes: true, childList: true, characterData: true, subtree: true }); });
      await arrive(page);
      await sleep(150);
      const s2 = await line(page), muts = await page.evaluate(() => window.__mut);
      check(s2.on && s2.opacity === 1 && muts === 0, "st7 the same event again does not blink: the line is not written to", { s2, muts });
      await sleep(Math.max(0, 7300 - (Date.now() - t0)));
      const s3 = await line(page);
      check(s3.on && s3.text === ARRIVED.en, "st7 and it restarts the clock: still shown past the first six seconds", s3);
      await sleep(Math.max(0, 9700 - (Date.now() - t0)));
      const s4 = await line(page);
      check(!s4.on && s4.text === "", "st6 and it goes out when the restarted clock runs down", s4);

      // st12: a press's answer is a green message, and the team copy notice stays one.
      await page.evaluate(() => { window.toast("Category added"); });
      await sleep(250);
      const pressed = await page.evaluate(() => { const t = document.getElementById("toast"); return { show: t.classList.contains("show"), text: t.textContent, status: document.getElementById("stxEvent").textContent }; });
      await page.evaluate(() => { window.noteCatalogCopy({ lead: false }); });
      await sleep(250);
      const copy = await page.evaluate(() => { const t = document.getElementById("toast"); return { show: t.classList.contains("show"), text: t.textContent, status: document.getElementById("stxEvent").textContent }; });
      check(pressed.show && pressed.status === "" && copy.show && /a copy of the catalog in use here was sent to the team/.test(copy.text) && copy.status === "",
        "st12 what a press answers stays a green message, and so does the notice of a copy sent to the team", { pressed, copy });
    } catch (e) { check(false, "the scene crashed: " + String(e && e.message).slice(0, 160)); } finally { await page.close(); }
  }
  {
    const page = await boot();
    try {
      const t0 = Date.now();
      await sample(page);
      await page.evaluate(() => { window.statusEvent("One of the desk's own words."); });
      await sleep(500);
      const fin = await unsample(page);
      await sleep(5400 - (Date.now() - t0));
      const a = await line(page);
      await sleep(5900 - (Date.now() - t0));
      await sample(page);
      await sleep(6500 - (Date.now() - t0));
      const fout = await unsample(page);
      await sleep(6700 - (Date.now() - t0));
      const b = await line(page);
      const steady = all => { const frames = all.filter(f => f[3] > 0); return frames.length > 3 && frames.every(f => f[0] === 1 && f[2] === "blur(2.5px)") && frames.some(f => f[1] > 0 && f[1] < 1); };
      check(steady(fin) && steady(fout), "st6 through the fade, in and out, the host's opacity is 1 and the patch's backdrop-filter is present, the patch itself fading",
        { in: [fin.length, fin.some(f => f[1] > 0 && f[1] < 1), [...new Set(fin.map(f => f[0] + "/" + f[2]))]], out: [fout.length, fout.some(f => f[1] > 0 && f[1] < 1), [...new Set(fout.map(f => f[0] + "/" + f[2]))]] });
      check(a.on && a.opacity === 1 && !b.on && b.text === "",
        "st6 an event stays six seconds and goes out on the surface tier", { at5_4: a, at6_7: b });
      const tier = await page.evaluate(() => getComputedStyle(document.getElementById("stxEvent")).transitionDuration);
      check(tier === "0.18s, 0.18s", "st6 in and out on the surface tier", tier);

      await page.evaluate(() => { window.statusEvent("First words."); window.statusEvent("Second words."); });
      await sleep(250);
      const n = await page.evaluate(() => ({ count: document.querySelectorAll("#stxEvent").length, text: document.getElementById("stxEvent").textContent }));
      check(n.count === 1 && n.text === "Second words.", "st7 the newest event replaces the last", n);
      await sleep(6400);

      // st6: the pointer, resting on the words at the end of the six seconds, holds them; leaving lets them go.
      await page.evaluate(() => { window.statusEvent("Held by the pointer."); });
      await sleep(300);
      const at = await page.evaluate(() => { const r = document.getElementById("stxEvent").getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
      await page.mouse.move(at[0], at[1]);
      await sleep(7000);
      const held = await line(page);
      await page.mouse.move(640, 300);
      await sleep(500);
      const left = await line(page);
      check(held.on && held.text === "Held by the pointer." && !left.on && left.text === "",
        "st6 the pointer resting on it holds it past its time, and leaving lets it go", { held, left });
    } catch (e) { check(false, "the scene crashed: " + String(e && e.message).slice(0, 160)); } finally { await page.close(); }
  }
  {
    const page = await boot();
    try {
      // st9: the first telling is the bubble; the status text starts only when it is dismissed.
      await page.evaluate(() => { window.__desk.fail = true; window.lsSet("eProbeKey", "1"); });
      await sleep(300);
      const first = await page.evaluate(() => ({ bubble: !!document.getElementById("eSaveWarn"), problems: document.querySelectorAll("#stxProblems .stx-bad").length,
        lead: (document.querySelector("#eSaveWarn b") || {}).textContent }));
      check(first.bubble && first.problems === 0 && /^Changes since \d{1,2} [A-Z][a-z]{2}, \d\d:\d\d are not saved\.$/.test(first.lead || ""),
        "st9 the first telling is the bubble, and the status text says nothing of it yet", first);
      await page.evaluate(() => { document.querySelector("#eSaveWarn .tour-actions .btn:last-child").click(); });
      await sleep(300);
      const p = await problemLine(page), toast = (await line(page)).toast;
      check(p && /^Changes since \d{1,2} [A-Z][a-z]{2}, \d\d:\d\d are not saved\.$/.test(p.text) && p.glyph && toast === "" && !(await page.$("#eSaveWarn")),
        "st9 once the bubble is dismissed the same words stand as a problem, and no green message says them", { p, toast });
      check(p && p.weight === "600" && p.color === "rgb(163, 74, 8)" && p.live === null,
        "st8 a problem: weight 600, the light ink #a34a08, and no live region of its own", p && { weight: p.weight, color: p.color, live: p.live });

      // st8: an event during the problem takes the line above; the problem stays and does not move.
      await page.evaluate(() => { window.statusEvent("Something the desk did."); });
      await sleep(400);
      const above = await page.evaluate(() => { const e = document.getElementById("stxEvent").getBoundingClientRect(); return { bottom: e.bottom }; });
      const p2 = await problemLine(page);
      check(p2 && above.bottom <= p2.top && p2.top === p.top && p2.bottom === p.bottom, "st8 an event during a problem takes the line above it, and the problem does not move", { above, p, p2 });
      await sleep(6400);
      const stays = await problemLine(page);
      check(!!stays, "st8 a problem stays until it is solved, past an event's six seconds", stays);

      await page.evaluate(() => { window.__desk.fail = false; window.lsSet("eProbeKey", "2"); });
      await sleep(300);
      const solved = await problemLine(page), said = await line(page);
      check(!solved && said.text === SAVED_AGAIN.en && said.on && said.toast === "",
        "st9 solved, the problem goes and \"Your changes are saved again.\" is an event, not a green message", { solved, said });

      // st13: a problem with no bubble of its own is heard through the marks' live region, once; one a bubble has said is not said twice.
      const heard = await page.evaluate(() => {
        const say = document.getElementById("eSay"), out = [];
        say.textContent = "";
        window.statusProblem("silent", "A problem nobody has spoken.");
        out.push(say.textContent);
        say.textContent = "";
        window.statusProblem("spoken", "A problem a bubble has spoken.", "bubble");
        out.push(say.textContent);
        window.statusProblem("silent", ""); window.statusProblem("spoken", "");
        return out;
      });
      check(heard[0] === "A problem nobody has spoken." && heard[1] === "", "st13 a problem handed no route is heard through the live region, and one a bubble has spoken is not heard twice", heard);

      // st14: the wait for a newer Etiuda is a word beside the catalog's name for as long as it lasts, and one bubble, heard as every
      // bubble is (role="status"); the host saying there is none takes both down.
      await page.evaluate(() => { window.__desk.newer({ name: "lamp.ec", version: "9.9.9" }); });
      const stood = await happens(page, () => !!document.getElementById("eRevNews"), 6000);
      const atName = () => page.evaluate(() => { const b = document.querySelector("#eRevNews:not(.e-gone)"), chip = document.querySelector("#catNow .cn-chip");
        return { chip: chip && chip.offsetWidth > 0 ? chip.textContent : "", role: b ? b.getAttribute("role") : "", bubble: b ? b.innerText.replace(/\s+/g, " ").trim() : "",
          line: !!document.querySelector("#stxProblems .stx-bad"), toast: document.getElementById("toast").classList.contains("show") }; });
      const nw = await atName();
      await page.evaluate(() => { const c = document.querySelector('#eRevNews [data-rv-act="0"]'); if (c) c.click(); window.__desk.newer({ name: "lamp.ec", version: "9.9.9" }); });
      await sleep(1500);
      const closed = await atName();
      await page.evaluate(() => { window.__desk.newer(null); });
      await sleep(300);
      const nwGone = await atName();
      check(stood && nw.chip === "update needed" && nw.role === "status" && nw.bubble.indexOf("The next revision needs Etiuda Desk 9.9.9") === 0
        && nw.bubble.indexOf("after Etiuda Desk is updated") > -1 && !nw.line && !nw.toast
        && closed.chip === "update needed" && !closed.bubble && !nwGone.chip && !nwGone.bubble,
        "st14 the wait for a newer Etiuda is a word beside the catalog's name for as long as it lasts and one bubble, said once, and both go when the host says there is none", { stood, nw, closed, nwGone });
    } catch (e) { check(false, "the scene crashed: " + String(e && e.message).slice(0, 160)); } finally { await page.close(); }
  }
  {
    const page = await boot({ theme: "dark", lang: "pl" });
    try {
      await arrive(page);
      await sleep(400);
      const s = await line(page);
      await page.evaluate(() => { window.__desk.fail = true; window.lsSet("eProbeKey", "1"); });
      await sleep(200);
      await page.evaluate(() => { document.querySelector("#eSaveWarn .tour-actions .btn:last-child").click(); });
      await sleep(300);
      const p = await problemLine(page);
      check(s.text === ARRIVED.pl && s.on && s.toast === "", "st10 in Polish, the arrival says the copywriter's Polish, in the status text", s);
      check(p && p.color === "rgb(245, 166, 35)" && p.weight === "600" && /^Zmiany od \d{1,2} [a-zź]{3}, \d\d:\d\d nie są zapisane\.$/.test(p.text),
        "st10 in the dark theme a problem takes #f5a623, and says the Polish", p);
      await page.evaluate(() => { window.__desk.fail = false; window.lsSet("eProbeKey", "2"); });
      await sleep(300);
      check((await line(page)).text === SAVED_AGAIN.pl, "st10 the Polish of the settled problem is an event too", await line(page));
      // A trouble that began on another day carries the date.
      await page.evaluate(() => { const set = Map.prototype.set; window.__mapSet = set;
        Map.prototype.set = function (k, v) { return set.call(this, k, k === "eProbeKey2" && v > 1e12 ? v - 2 * 864e5 : v); }; });
      await page.evaluate(() => { window.__desk.fail = true; window.lsSet("eProbeKey2", "1"); });
      await sleep(300);
      await page.evaluate(() => { Map.prototype.set = window.__mapSet; document.querySelector("#eSaveWarn .tour-actions .btn:last-child").click(); });
      await sleep(300);
      const old = await problemLine(page);
      check(old && /^Zmiany od \d{1,2} [a-zź]{3}, \d\d:\d\d nie są zapisane\.$/.test(old.text), "st10 a trouble from another day carries its date and time, in Polish", old);
    } catch (e) { check(false, "the scene crashed: " + String(e && e.message).slice(0, 160)); } finally { await page.close(); }
  }
  {
    const page = await boot({ still: true });
    try {
      await page.evaluate(() => { window.__desk.fail = true; window.lsSet("eProbeKey", "1"); });
      await sleep(300);
      await page.evaluate(() => { document.querySelector("#eSaveWarn .tour-actions .btn:last-child").click(); });
      await sleep(100);
      const d = await page.evaluate(() => {
        const e = document.getElementById("stxEvent");
        const b = document.querySelector("#stxProblems .stx-bad");
        return { still: document.documentElement.classList.contains("e-still"), fade: getComputedStyle(e).transitionDuration, entry: getComputedStyle(b).animationName,
          role: e.getAttribute("role"), live: e.getAttribute("aria-live"), toast: [document.getElementById("toast").getAttribute("role"), document.getElementById("toast").getAttribute("aria-live")] };
      });
      check(d.still && d.fade === "0s, 0s" && d.entry === "none", "st11 under reduced motion the text comes and goes with no fade, and a problem has no entry animation", d);
      const t0 = Date.now();
      await page.evaluate(() => { window.statusEvent("Quiet words."); });
      await sleep(6150 - (Date.now() - t0));
      const gone = await line(page);
      check(!gone.on && gone.text === "", "st11 under reduced motion the words are gone the moment the six seconds are", gone);
      check(d.role === "status" && d.live === "polite" && d.toast.join() === "status,polite",
        "st11 a screen reader hears an event from a polite live region, as it heard the green message", d);
    } catch (e) { check(false, "the scene crashed: " + String(e && e.message).slice(0, 160)); } finally { await page.close(); }
  }
  {
    // sg1-sg5: the credit at opening, light and English.
    const page = await boot({ watch: true });
    try {
      const gone = await page.evaluate(() => ({ footer: !!document.querySelector("footer"), ever: !!document.getElementById("eVer") }));
      await happens(page, () => !!window.__look, 3000);
      const look = (await page.evaluate(() => window.__look)) || { color: "", bg: "", html: "" };
      await settled(page);
      const log = await page.evaluate(() => window.__log), after = await line(page);
      const shown = log.find(e => e.on && e.text), off = log.find(e => !e.on && e.t > (shown ? shown.t : 0));
      check(!!shown && shown.text === SIGN.en && !/ v\d/.test(shown.text)
        && look.html === "Created by <b>Max Gwiazda</b> © 2026 · Etiuda Desk <b>" + VERSION + "</b> · <b>Etiuda Source-Available Licence 1.0</b>",
        "sg1 at opening the credit stands in the event's place, with the version as the page reads it and no v before it, the three proper nouns in bold", { shown, look, version: VERSION });
      check(!gone.footer && !gone.ever, "sg2 the desk's footer is gone, and with it the line that held the version", gone);
      check(!!shown && !!off && off.t - shown.t > 5800 && off.t - shown.t < 6400 && !after.on && after.text === "",
        "sg3 it stays six seconds, goes out, and leaves the place empty", { shown: shown && shown.t, off: off && off.t, after });
      await page.evaluate(() => { window.statusEvent("An event."); });
      await sleep(400);
      const ev = await colours(page);
      check(look.color !== "" && Math.abs(alphaOf(look.color) - 0.78) < 0.01 && loud(look.color, look.bg) < loud(ev.color, ev.bg) && loud(look.color, look.bg) > 0.4 * loud(ev.color, ev.bg),
        "sg4 it is the event's ink at 78 per cent, so a little dimmer than an event, and still readable", { sign: [look.color, loud(look.color, look.bg)], event: [ev.color, loud(ev.color, ev.bg)] });
      await sleep(6500);
      const again = await line(page), n = (await page.evaluate(() => window.__log)).filter(e => e.text === SIGN.en && e.t > (off ? off.t : 0)).length;
      check(again.text === "" && !again.on && n === 0, "sg5 once it has gone it does not come back in the session", { again, n });
    } catch (e) { check(false, "the scene crashed: " + String(e && e.message).slice(0, 160)); } finally { await page.close(); }
  }
  {
    // sg6-sg8: dark and Polish; news takes the place at once, and the credit stays away.
    const page = await boot({ theme: "dark", lang: "pl", watch: true, stim: "event" });
    try {
      await happens(page, () => !!window.__stim, 3000);
      await happens(page, () => !!window.__after, 3000);
      const c = (await page.evaluate(() => window.__after)) || { text: "", color: "", ink: "-" };
      const first = (await page.evaluate(() => window.__log)).find(e => e.text);
      await sleep(6600);
      const log = await page.evaluate(() => window.__log), end = await line(page);
      const nIdx = log.findIndex(e => e.text === "News."), back = log.slice(nIdx + 1).some(e => e.text === SIGN.pl);
      check(!!first && first.text === SIGN.pl && !/ v\d/.test(first.text), "sg6 in Polish the credit is the whole Polish phrase, the licence keeping its English name", first);
      check(nIdx > 0 && c.text === "News." && c.color === c.ink, "sg7 news replaces the credit at once, in the event's own ink", c);
      check(!back && end.text === "" && !end.on, "sg8 and the credit does not return when the news has gone", { back, end });
    } catch (e) { check(false, "the scene crashed: " + String(e && e.message).slice(0, 160)); } finally { await page.close(); }
  }
  {
    // sg9: under reduced motion the credit is shown the same time and goes with no fade.
    const page = await boot({ still: true, watch: true });
    try {
      const tier = await page.evaluate(() => getComputedStyle(document.getElementById("stxEvent")).transitionDuration);
      await settled(page);
      const log = await page.evaluate(() => window.__log), shown = log.find(e => e.on && e.text), off = log.find(e => !e.on && shown && e.t > shown.t);
      check(tier === "0s, 0s" && !!shown && shown.text === SIGN.en && !!off && off.t - shown.t > 5800 && off.t - shown.t < 6400 && (await line(page)).text === "",
        "sg9 under reduced motion the credit comes and goes with no fade, in the same six seconds", { tier, shown: shown && shown.t, off: off && off.t });
    } catch (e) { check(false, "the scene crashed: " + String(e && e.message).slice(0, 160)); } finally { await page.close(); }
  }
  {
    // sg10: a problem takes the credit's place at once, and the credit is not there when the problem is solved.
    const page = await boot({ watch: true, stim: "problem" });
    try {
      await happens(page, () => !!window.__stim, 3000);
      await sleep(450);
      const during = await line(page), prob = await problemLine(page);
      await page.evaluate(() => { window.statusProblem("sig", ""); });
      await sleep(450);
      const after = await line(page), log = await page.evaluate(() => window.__log), shownOnce = log.some(e => e.text === SIGN.en);
      check(shownOnce && !!prob && during.text === "" && !during.on && !!prob && after.text === "" && !after.on,
        "sg10 a problem takes the credit's place at once, and the credit does not return when it is solved", { during, prob, after });
    } catch (e) { check(false, "the scene crashed: " + String(e && e.message).slice(0, 160)); } finally { await page.close(); }
  }
  {
    // sg11: the credit is for the program's opening; a reload of the page in the same run does not show it again.
    const page = await boot({ watch: true });
    try {
      await happens(page, () => !!window.__look, 3000);
      const first = (await page.evaluate(() => window.__log)).some(e => e.text === SIGN.en);
      await page.reload({ waitUntil: "load", timeout: 60000 });
      await happens(page, () => document.querySelectorAll("#list .card").length > 0, 40000);
      await sleep(1500);
      const again = (await page.evaluate(() => window.__log)).filter(e => e.text);
      check(first && again.length === 0, "sg11 shown at the opening, and not again when the page is reloaded within the same run", { first, again: again.length });
    } catch (e) { check(false, "the scene crashed: " + String(e && e.message).slice(0, 160)); } finally { await page.close(); }
  }
  {
    // sg12: the six seconds start when the launch cover lifts. A cover is held for seven seconds on the next opening, longer than the six.
    const page = await boot({ watch: true });
    try {
      await happens(page, () => !!window.__look, 3000);
      await page.evaluate(() => sessionStorage.clear());
      await page.evaluateOnNewDocument(() => {
        const lay = () => {
          const v = document.createElement("div");
          v.className = "e-launch-veil";
          document.body.appendChild(v);
          setTimeout(() => v.remove(), Math.max(0, 7000 - performance.now()));
        };
        const found = new MutationObserver(() => { if (document.body) { found.disconnect(); lay(); } });
        found.observe(document, { childList: true, subtree: true });
      });
      await page.reload({ waitUntil: "load", timeout: 60000 });
      await happens(page, () => { const l = window.__log, i = l.findIndex(e => e.on && e.text); return i >= 0 && l.slice(i).some(e => !e.on); }, 20000);
      await sleep(500);
      const log = await page.evaluate(() => window.__log), shown = log.find(e => e.on && e.text), off = log.find(e => !e.on && shown && e.t > shown.t);
      const under = log.filter(e => e.text && e.t < 7000).length;
      check(!!shown && !!off && under === 0 && shown.t >= 7000 && off.t - shown.t > 5800 && off.t - shown.t < 6400,
        "sg12 under a launch cover held seven seconds the credit waits, then stands the full six seconds", { shown: shown && shown.t, off: off && off.t, under });
    } catch (e) { check(false, "the scene crashed: " + String(e && e.message).slice(0, 160)); } finally { await page.close(); }
  }
}

try { await main(); }
catch (e) { check(false, "run crashed: " + (e && e.stack ? e.stack : e)); }
finally {
  if (browser) await browser.close();
  try { fs.rmSync(lab, { recursive: true, force: true }); } catch (e) {}
}
console.log("#counts checks=" + checks + " failed=" + fails + " expected=" + EXPECTED);
console.log("RESULT checks=" + checks + " failed=" + fails);
process.exit(fails || checks !== EXPECTED ? 1 : 0);
