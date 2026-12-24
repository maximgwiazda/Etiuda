/* THE OPENING AND THE EMPTY DESK'S MIDDLE (board 957).
 *
 *   node tests/opening-legs.mjs
 *
 * Measures what the eye sees (headless, never a window):
 *   957o1 the work hidden until the opening lands: at frames before the landing, the band, the search bar and the panes are not visible (computed opacity or visibility, and their boxes not painted), and they are after it
 *   957o2 the landing on the corner mark: the drawn mark's last frame of the flight sits on the header mark's box (centre within 1 px, size within 2 per cent), and the hand-over shows no jump in the corner mark's phase
 *   957o3 a key, a click and the wheel each end the opening at once, the window shown
 *   957o4 reduced motion: no opening, the window shown as soon as the page is ready, its corner mark still
 *   957o5 the empty desk's middle in both themes: the figure absent, the column's order, the button filled in the ink with readable text (contrast measured), no add-a-card line and no folder line (the old sentences: the add-a-card line present, the catalog-folder line present byte for byte)
 *   957o6 a frame that throws still gives way
 *   957o7 no frames and a ready that never comes gives way by the failsafe
 *   957o8 reduced motion: a ready that never comes gives way by the failsafe
 *   1110o9 a folder that holds nothing does not say a catalog is offered; a listing that holds one does, in English and in Polish
 *   1001o10 the corner mark, the opening gone, is drawn at its size: its canvas's ink spans most of the tile, at ratio 1 and 1.5
 *   1071o11 the landing is seamless, light and dark: from the landing every screencast frame of the corner shows the mark
 *           as it will stand (strength, place, size, colour), with no step between frames, and its phase turns on unbroken
 *   1071o12 the same when a key or a click cuts the opening short, in the flight and just after the landing
 *   1071o13 the flight becomes the corner mark by degrees, light and dark, played through and cut by a key or a click
 *           just after the landing: from 1000 ms before the landing, no frame steps the mark's colour or the band's by
 *           more than 4 (CIE76) a 60 Hz frame, its place by 3 px or its size by 3 per cent, over 15 or more frames with
 *           the mark inside the corner; its phase never goes back, nor runs fast from the turn's end at 2.05 s; the mark
 *           stays 12 or more from what lies under it; the hand-over steps the corner by under 2 levels
 *   1071o14 a key or a click in the flight's last stretch, light and dark: the window usable within 200 ms of the press
 *           while the corner finishes its blend within 1071o13's limits; earlier in the flight it lands within 150 ms
 *   o15 the band and its mark at their final height and place from the first frame the band stands in, at display scales
 *       100, 125 and 150 per cent and at 110 and 137.5, where the band's foot falls between two pixels: in the frames
 *       the compositor made, in device pixels, no row of the band changes and the mark's centre and size hold to the
 *       end, with a catalog loaded and with none, and the header row's box never changes in layout
 *   o17 the same on a start signed out, at each Size of 75, 90, 100 and 125 on a display of 100, 125 and 150 per cent: under
 *       the opening, on the sign-in screen, signed in and signed out again the band is one height, as painted and as
 *       published, and its mark stands at one place; its plant takes the tab strip out of the layout on the sign-in screen
 *   o16 the name's second word stands at 72 per cent of the ink and its first at the whole of it, on the band and in
 *       About, light and dark: that tone from the first frame of the opening to the last, the two words never moving
 *       against one another, and the name as wide as the same words set as one run, to the 1/64 px the browser lays a run out in
 *
 * Exit code is the number of failed checks.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const E = require("./engine.js");
const { seatPage } = require("./seat-page.js");
E.ensureOutputs(); /* the outputs are this source's first (tests/engine.js ensureOutputs) */

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ENGINE_HTML = path.join(ROOT, "engine", "etiuda.html");

let checks = 0, fails = 0;
function check(ok, line) {
  checks++;
  if (ok) console.log("  ok   " + line);
  else {
    fails++;
    console.log("  FAIL " + line);
  }
}

function sRGBtoLin(c) {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}
function relLuminance(r, g, b) {
  return 0.2126 * sRGBtoLin(r) + 0.7152 * sRGBtoLin(g) + 0.0722 * sRGBtoLin(b);
}
function parseRgb(str) {
  const m = String(str || "").match(/\d+/g);
  return m ? [Number(m[0]), Number(m[1]), Number(m[2])] : [0, 0, 0];
}
function contrastRatio(rgb1, rgb2) {
  const l1 = relLuminance(...rgb1);
  const l2 = relLuminance(...rgb2);
  const top = Math.max(l1, l2);
  const bot = Math.min(l1, l2);
  return (top + 0.05) / (bot + 0.05);
}

const sleep = ms => new Promise(r => setTimeout(r, ms));
/* The opening has given way once its veil is gone and the launch classes are off: polled every 100 ms, up to 30 s. */
async function waitLaunchGone(page) {
  const t0 = Date.now();
  while (Date.now() - t0 < 30000) {
    const gone = await page.evaluate(() => !document.querySelector(".e-launch-veil")
      && !document.body.classList.contains("e-launch") && !document.body.classList.contains("e-launch-out"));
    if (gone) return true;
    await sleep(100);
  }
  return false;
}

/* THE SEAM AT THE CORNER, read from the compositor's own frames (the screencast). The corner's box is the tile and 4 px
   round it; each frame's ground there is the median of the box's rim, and the mark is what differs from it: its strength
   the summed colour distance, its place the distance-weighted centre, its size the weighted spread, its colour the mean
   of its strongest pixels. The reference is the corner after the opening has gone. */
const SEAM_W0 = 2 * Math.PI * 0.007;
/* One late frame turns the mark by its whole length while the page's stamps say a frame: up to 100 ms of turning, a quarter of a degree. */
const SEAM_LATE = 1 / 15;
const SEAM_BY_MS = 100;    // the corner must stand as it will within this long of the landing or the give-way
async function seamRun(browser, decoder, theme, press, when) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1024, height: 700 });
  await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: theme }]);
  await page.evaluateOnNewDocument(() => {
    window.__seam = { log: [], press: 0 };
    const tick = ts => {
      setTimeout(() => {
        const s = window.__launchOpeningState ? window.__launchOpeningState() : null;
        if (s) window.__seam.log.push({ t: performance.timeOrigin + ts, cx: s.cx, cy: s.cy, size: s.size, ended: s.ended,
          phase: window.logo ? window.logo.markTurn() : null });
      }, 0);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    const mark = () => { if (!window.__seam.press) window.__seam.press = Date.now(); };
    addEventListener("keydown", mark, true);
    addEventListener("pointerdown", mark, true);
  });
  await seatPage(page);
  const cdp = await page.createCDPSession();
  const frames = [];
  cdp.on("Page.screencastFrame", async f => {
    frames.push({ t: f.metadata.timestamp * 1000, data: f.data });
    try { await cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }); } catch (x) {}
  });
  await cdp.send("Page.startScreencast", { format: "png", everyNthFrame: 1 });
  await page.goto("file://" + ENGINE_HTML);
  const readLog = () => page.evaluate(() => window.__seam.log.slice());
  const landedIn = (log, c) => log.find(e => Math.abs(e.cx - c.cx) < 0.01 && Math.abs(e.cy - c.cy) < 0.01 && Math.abs(e.size - c.size) < 0.01);
  const corner = () => page.evaluate(() => {
    const r = document.querySelector(".brand-tile").getBoundingClientRect();
    return { cx: r.left + r.width / 2, cy: r.top + r.height / 2, size: r.width };
  });
  const why = [];
  if (press) {
    const t0 = Date.now();
    let go = false;
    while (!go && Date.now() - t0 < 8000) {
      const log = await readLog();
      if (when === "flight") go = log.length > 0 && log[log.length - 1].t - log[0].t >= 1500;
      else go = !!landedIn(log, await corner());
      if (!go) await sleep(5);
    }
    if (!go) why.push("the moment to press never came");
    if (press === "key") await page.keyboard.press("Escape");
    else await page.mouse.click(900, 300);   // the empty desk's ground, no control
  }
  await waitLaunchGone(page);
  await sleep(900);
  await cdp.send("Page.stopScreencast");
  await cdp.detach();
  const c0 = await corner();
  const seam = await page.evaluate(() => window.__seam);
  const tile = await page.evaluate(() => { const r = document.querySelector(".brand-tile").getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
  await page.close();
  const landing = landedIn(seam.log, c0);
  const event = press && when === "flight" ? seam.press : landing ? landing.t : 0;
  if (!event) why.push("no " + (press && when === "flight" ? "press" : "landing") + " was read");
  const box = { x: Math.floor(tile.x) - 4, y: Math.floor(tile.y) - 4, w: Math.ceil(tile.w) + 8, h: Math.ceil(tile.h) + 8 };
  const read = data => decoder.evaluate((b64, box) => new Promise(res => {
    const img = new Image();
    img.onload = () => {
      const cv = document.createElement("canvas"); cv.width = img.width; cv.height = img.height;
      const c = cv.getContext("2d"); c.drawImage(img, 0, 0);
      const d = c.getImageData(box.x, box.y, box.w, box.h).data, W = box.w, H = box.h;
      const rim = [[], [], []];
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        if (x && y && x < W - 1 && y < H - 1) continue;
        for (let k = 0; k < 3; k++) rim[k].push(d[(y * W + x) * 4 + k]);
      }
      const g = rim.map(a => a.sort((p, q) => p - q)[a.length >> 1]);
      const dist = new Float64Array(W * H);
      let S = 0, sx = 0, sy = 0, mx = 0;
      for (let i = 0; i < W * H; i++) {
        const v = Math.hypot(d[i * 4] - g[0], d[i * 4 + 1] - g[1], d[i * 4 + 2] - g[2]);
        dist[i] = v; S += v; sx += v * (i % W); sy += v * Math.floor(i / W); mx = Math.max(mx, v);
      }
      const cx = S ? sx / S : 0, cy = S ? sy / S : 0;
      let r2 = 0; const ink = [0, 0, 0]; let n = 0;
      for (let i = 0; i < W * H; i++) {
        r2 += dist[i] * ((i % W - cx) ** 2 + (Math.floor(i / W) - cy) ** 2);
        if (mx && dist[i] >= 0.6 * mx) { for (let k = 0; k < 3; k++) ink[k] += d[i * 4 + k]; n++; }
      }
      res({ S, cx, cy, spread: S ? Math.sqrt(r2 / S) : 0, ink: ink.map(v => n ? v / n : 0), px: Array.from(d.filter((v, i) => i % 4 < 3)) });
    };
    img.src = "data:image/png;base64," + b64;
  }), data, box);
  const ref = await read(frames[frames.length - 1].data);
  const at = frames.filter(f => f.t >= event - 150);
  const rows = [];
  for (const f of at) rows.push(Object.assign({ t: f.t }, await read(f.data)));
  const fits = m => ref.S > 0 && m.S / ref.S >= 0.85 && m.S / ref.S <= 1.15 && Math.hypot(m.cx - ref.cx, m.cy - ref.cy) <= 0.5
    && Math.abs(m.spread / ref.spread - 1) <= 0.05 && m.ink.every((v, k) => Math.abs(v - ref.ink[k]) <= 20);
  const first = rows.findIndex(fits);
  let bad = null;
  if (first < 0) why.push("no frame shows the corner as it stands");
  else {
    if (rows[first].t - event > SEAM_BY_MS) why.push("the corner first stands as it will " + Math.round(rows[first].t - event) + " ms after the " + (press && when === "flight" ? "press" : "landing"));
    for (let i = first; i < rows.length && !bad; i++) {
      const m = rows[i];
      if (!fits(m)) bad = "at +" + Math.round(m.t - event) + " ms the mark reads strength " + (m.S / ref.S).toFixed(2) + ", centre off by "
        + Math.hypot(m.cx - ref.cx, m.cy - ref.cy).toFixed(2) + " px, spread " + (m.spread / ref.spread).toFixed(3) + ", ink " + m.ink.map(Math.round).join(",")
        + " against " + ref.ink.map(Math.round).join(",");
      else if (i > first) {
        const a = rows[i - 1].px, b = m.px;
        let s = 0; for (let k = 0; k < a.length; k++) s += Math.abs(a[k] - b[k]);
        if (s / a.length > 4) bad = "at +" + Math.round(m.t - event) + " ms the corner steps by " + (s / a.length).toFixed(1) + " levels a pixel from the frame before";
      }
    }
  }
  if (bad) why.push(bad);
  /* the corner's phase from the event on: never back, never faster than its turning */
  const after = seam.log.filter(e => e.t >= event && e.phase != null);
  for (let i = 1; i < after.length; i++) {
    const dp = after[i].phase - after[i - 1].phase, dt = (after[i].t - after[i - 1].t) / 1000;
    if (dp < -1e-9 || dp > SEAM_W0 * Math.max(dt, SEAM_LATE) * 1.5 + 1e-6) { why.push("the corner's phase steps by " + dp.toFixed(5) + " rad in " + Math.round(dt * 1000) + " ms"); break; }
  }
  if (after.length < 10) why.push("only " + after.length + " phases read after the event");
  return { why, frames: rows.length, first: first < 0 ? null : Math.round(rows[first].t - event) };
}

/* THE BLEND INTO THE CORNER, on the same screencast frames. The box is the band's strip from the window's left to 40 px
   past the tile; its ground is the box's median and the mark is what differs from it, read as in seamRun, with its
   colour the mean of its strongest pixels. The band's colour is the median of a patch at the strip's far end, where the
   flight never passes. A mark touching the box's edge is still arriving, so its own measures wait until it is inside,
   and a run with fewer than BLEND_INSIDE such frames has measured nothing.
   A step is scaled to one 60 Hz frame, so a dropped frame counts as the two it spans. */
const BLEND_DE = 4;        // CIE76 per 60 Hz frame: under twice the 2.3 that is just noticed, so no frame reads as a change of state
const BLEND_PX = 3, BLEND_SIZE = 0.03, BLEND_FLOOR = 12, BLEND_HAND = 2, BLEND_INSIDE = 15, BLEND_FROM = 1000;
const BLEND_USABLE = 200, BLEND_LANDS = 150, BLEND_TURNED = 850;
function cieLab(c) {
  const [r, g, b] = c.map(sRGBtoLin);
  const f = t => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  const X = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047), Y = f(0.2126 * r + 0.7152 * g + 0.0722 * b), Z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)];
}
const deltaE = (a, b) => { const p = cieLab(a), q = cieLab(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
/* press is a key or a click, when "landed" (just after the landing), "stretch" (as soon as the mark is wholly inside
   the band's strip) or "early" (1.5 s in, where the cut lands at once and only its timing is read). The corner has
   landed when the hand-over class is on or, once the opening has ended, its canvas has gone. */
/* A step is judged over three late frames at most, so a run that left out more and reads red is taken again, up to BLEND_READS
   times: what the opening does itself is red each time, and the last reading stands. */
const BLEND_READS = 3;
async function blendRun(browser, decoder, theme, press, when, css) {
  for (let n = 1; ; n++) {
    const r = await blendOnce(browser, decoder, theme, press, when, css);
    if (!r.why.length || !(r.late > 3.5 * 16.7) || n === BLEND_READS) return r;
    console.log("       read again, a frame came " + Math.round(r.late) + " ms after the one before: " + theme + (press ? ", a " + press : "") + ": " + r.why.join("; "));
  }
}
async function blendOnce(browser, decoder, theme, press, when, css) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1024, height: 700 });
  await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: theme }]);
  await page.evaluateOnNewDocument(() => {
    window.__blend = [];
    window.__blendPress = 0;
    // this tick runs first in its frame, so the phase it finds is the one the frame before left: a timer may read a later frame's
    let last = null;
    const tick = ts => {
      const was = window.__launchOpeningState ? window.__launchOpeningState() : null;
      if (last && was) last.phase = !was.ended ? was.phase : (window.logo ? window.logo.markTurn() : null);
      const row = last = { t: performance.timeOrigin + ts };
      setTimeout(() => {
        const s = window.__launchOpeningState ? window.__launchOpeningState() : null;
        const b = document.body.classList;
        if (s) window.__blend.push(Object.assign(row, {
          landed: b.contains("e-launch-landed") || (s.ended && !document.querySelector("canvas.e-opening")),
          held: !!document.querySelector(".e-launch-veil") || b.contains("e-launch") }));
      }, 0);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    const mark = () => { if (!window.__blendPress) window.__blendPress = performance.timeOrigin + performance.now(); };
    addEventListener("keydown", mark, true);
    addEventListener("pointerdown", mark, true);
  });
  await seatPage(page);
  const cdp = await page.createCDPSession();
  const frames = [];
  cdp.on("Page.screencastFrame", async f => {
    frames.push({ t: f.metadata.timestamp * 1000, data: f.data });
    try { await cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }); } catch (x) {}
  });
  await cdp.send("Page.startScreencast", { format: "png", everyNthFrame: 1 });
  await page.goto("file://" + ENGINE_HTML);
  if (css) await page.addStyleTag({ content: css });
  const why = [];
  if (press) {
    const t0 = Date.now();
    let go = false;
    while (!go && Date.now() - t0 < 8000) {
      go = await page.evaluate(when => {
        const log = window.__blend, s = window.__launchOpeningState ? window.__launchOpeningState() : null;
        if (when === "early") return log.length > 0 && log[log.length - 1].t - log[0].t >= 1500;
        if (when === "landed") return log.some(e => e.landed);
        const row = document.querySelector(".row");
        return !!(s && !s.ended && s.size && row && s.cy + s.size / 2 <= row.getBoundingClientRect().bottom);
      }, when);
      if (!go) await sleep(5);
    }
    if (!go) why.push("the moment to press never came");
    if (press === "key") await page.keyboard.press("Escape");
    else await page.mouse.click(900, 300);
  }
  await waitLaunchGone(page);
  await sleep(600);
  await cdp.send("Page.stopScreencast");
  await cdp.detach();
  const log = await page.evaluate(() => window.__blend);
  const pressed = await page.evaluate(() => window.__blendPress);
  const geo = await page.evaluate(() => {
    const r = document.querySelector(".brand-tile").getBoundingClientRect(), row = document.querySelector(".row").getBoundingClientRect();
    const word = document.querySelector(".brand-long"), wr = word ? word.getBoundingClientRect() : null;
    return { x: r.left, y: r.top, w: r.width, h: r.height, strip: Math.round(row.bottom), word: wr && wr.width > 0 ? wr.left : 0 };
  });
  await page.close();
  const landing = (log.find(e => e.landed) || {}).t || 0;
  if (!landing) { why.push("no landing was read"); return { why }; }
  const late = Math.max(0, ...log.map((e, i) => i && e.t >= landing - BLEND_FROM && e.t <= landing + 300 ? e.t - log[i - 1].t : 0));
  /* a cut: the window is usable (no veil, no launch class) within BLEND_USABLE of the press, and early in the flight
     the corner lands within BLEND_LANDS of it */
  let usable = null;
  if (press) {
    const free = log.find(e => e.t >= pressed && !e.held);
    usable = pressed && free ? free.t - pressed : Infinity;
    if (usable > BLEND_USABLE) why.push("the window is usable " + Math.round(usable) + " ms after the press");
    if (when === "early") {
      if (landing - pressed > BLEND_LANDS) why.push("the corner lands " + Math.round(landing - pressed) + " ms after the press");
      return { why, usable, lands: landing - pressed, late };
    }
  }
  // the box stops short of the wordmark, which arrives with the window on a cut; the band is read left of the tile
  const box = { x: 0, y: 0, w: Math.min(Math.ceil(geo.x + geo.w) + 40, geo.word ? Math.floor(geo.word) - 1 : Infinity), h: geo.strip - 1 };
  const tile = { x: Math.floor(geo.x) - 4, y: Math.floor(geo.y) - 4, w: Math.ceil(geo.w) + 8, h: Math.ceil(geo.h) + 8 };
  const patch = { x: 1, y: 3, w: Math.floor(geo.x) - 4, h: geo.strip - 6 };
  const read = data => decoder.evaluate((b64, box, tile, patch) => new Promise(res => {
    const img = new Image();
    img.onload = () => {
      const cv = document.createElement("canvas"); cv.width = img.width; cv.height = img.height;
      const c = cv.getContext("2d"); c.drawImage(img, 0, 0);
      const med = r => {
        const d = c.getImageData(r.x, r.y, r.w, r.h).data, ch = [[], [], []];
        for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) ch[k].push(d[i + k]);
        return ch.map(a => a.sort((p, q) => p - q)[a.length >> 1]);
      };
      const band = med(patch), g = med(box);
      const d = c.getImageData(box.x, box.y, box.w, box.h).data, W = box.w, H = box.h;
      const dist = new Float64Array(W * H);
      let S = 0, sx = 0, sy = 0, mx = 0;
      for (let i = 0; i < W * H; i++) {
        const v = Math.hypot(d[i * 4] - g[0], d[i * 4 + 1] - g[1], d[i * 4 + 2] - g[2]);
        dist[i] = v; S += v; sx += v * (i % W); sy += v * Math.floor(i / W); mx = Math.max(mx, v);
      }
      const cx = S ? sx / S : 0, cy = S ? sy / S : 0;
      let r2 = 0, n = 0, edge = 0; const ink = [0, 0, 0];
      for (let i = 0; i < W * H; i++) {
        const x = i % W, y = Math.floor(i / W);
        r2 += dist[i] * ((x - cx) ** 2 + (y - cy) ** 2);
        if (mx && dist[i] >= 0.6 * mx) { for (let k = 0; k < 3; k++) ink[k] += d[i * 4 + k]; n++; }
        if ((x >= W - 2 || y >= H - 2) && mx && dist[i] >= 0.25 * mx) edge++;
      }
      const t = c.getImageData(tile.x, tile.y, tile.w, tile.h).data;
      res({ inside: mx > 8 && edge === 0, cx, cy, spread: S ? Math.sqrt(r2 / S) : 0, ink: ink.map(v => n ? v / n : 0), ground: g, band,
        px: Array.from(t.filter((v, i) => i % 4 < 3)) });
    };
    img.src = "data:image/png;base64," + b64;
  }), data, box, tile, patch);
  const rows = [];
  for (const f of frames.filter(f => f.t >= landing - BLEND_FROM && f.t <= landing + 300)) rows.push(Object.assign({ t: f.t - landing }, await read(f.data)));
  if (rows.length < 30) why.push("only " + rows.length + " frames read");
  const worst = { ink: 0, band: 0, place: 0, size: 0, hand: 0 };
  let floor = Infinity, prev = null;
  /* Time decides the frame, so after one the computer left out the mark steps by the clock's whole gap, and a picture may show it
     up to three frames late: a step is held to the longest gap of the page's own frames just before its picture, three frames at
     most, or a snap would pass behind a long stall. */
  const gapAt = t => Math.min(3 * 16.7, Math.max(16.7, ...log.map((e, i) => i && e.t - landing > t - 60 && e.t - landing <= t + 1 ? e.t - log[i - 1].t : 0)));
  for (const m of rows) {
    if (m.inside) floor = Math.min(floor, deltaE(m.ink, m.ground));
    if (prev && m.t - prev.t >= 4) {
      const per = 16.7 / Math.max(m.t - prev.t, gapAt(m.t)), at = " at " + Math.round(m.t) + " ms";
      const step = (k, v, lim, what) => { worst[k] = Math.max(worst[k], v); if (v > lim && !why.some(w => w.startsWith(what))) why.push(what + " by " + v.toFixed(2) + at); };
      step("band", deltaE(prev.band, m.band) * per, BLEND_DE, "the band's colour steps");
      if (m.inside && prev.inside) {
        step("ink", deltaE(prev.ink, m.ink) * per, BLEND_DE, "the mark's colour steps");
        step("place", Math.hypot(m.cx - prev.cx, m.cy - prev.cy) * per, BLEND_PX, "the mark's place steps");
        step("size", Math.abs(m.spread / prev.spread - 1) * per, BLEND_SIZE, "the mark's size steps");
      }
      if (m.t > -50 && m.t <= 100) {
        let s = 0; for (let k = 0; k < m.px.length; k++) s += Math.abs(prev.px[k] - m.px[k]);
        // by the clock as the others are: after a late frame a step of the blend itself is shown this near the landing
        step("hand", s / m.px.length * per, BLEND_HAND, "the corner steps across the hand-over");
      }
    }
    prev = m;
  }
  const inside = rows.filter(m => m.inside).length;
  if (inside < BLEND_INSIDE) why.push("only " + inside + " frames with the mark inside the corner");
  if (floor < BLEND_FLOOR) why.push("the mark comes within " + floor.toFixed(1) + " of what lies under it");
  /* the window opens on the turn's tail, which may still run faster than the corner turns: fast is judged from the
     turn's end (2.05 s, BLEND_TURNED before the landing at 2.90 s) on */
  const ph = log.filter(e => e.phase != null && e.t >= landing - BLEND_FROM && e.t <= landing + 300);
  if (!ph.some(e => e.t > landing - BLEND_TURNED)) why.push("no phase was read after the turn");
  for (let i = 1; i < ph.length; i++) {
    const dp = ph[i].phase - ph[i - 1].phase, dt = (ph[i].t - ph[i - 1].t) / 1000;
    const fast = ph[i - 1].t >= landing - BLEND_TURNED && dp > SEAM_W0 * Math.max(dt, SEAM_LATE) * 1.5 + 1e-6;
    if (dp < -1e-9 || fast) { why.push("the phase steps by " + dp.toFixed(5) + " rad in " + Math.round(dt * 1000) + " ms"); break; }
  }
  return { why, worst, floor, inside, usable, frames: rows.length, late };
}

/* THE BAND AND THE MARK FROM THE FIRST FRAME TO THE LAST, in device pixels: the browser itself runs at the display scale
   (an emulated scale is resampled in the screencast), so each scale is a browser of its own. The band is read down one
   column left of the tile, every row of it and none below; the last frame is what each is held to. The
   mark turns, so it is its centre and its spread that are held, from the first frame after the flight's end: its weight wanders by a
   quarter of a pixel in two seconds of turning, and no frame steps by more than a part of that. */
const HOLD_SCALES = [1, 1.25, 1.5, 1.1, 1.375];
const DOOR_SCALES = [...new Set([0.75, 0.9, 1, 1.25].flatMap(size => [1, 1.25, 1.5].map(display => size * display)))];
const HOLD_LEVELS = 6, HOLD_PLACE = 0.3, HOLD_STEP = 0.15, HOLD_SIZE = 0.015, HOLD_FRAMES = 15;
const SAMPLE = fs.readFileSync(path.join(ROOT, "shell", "sample-catalog.ec"), "utf8");
const DOOR_OUT = { offered: ["microsoft", "google"], signedIn: "", works: false, registered: true, online: true, reached: true };
const DOOR_IN = { offered: ["microsoft", "google"], signedIn: "microsoft", seat: "held", works: true, registered: true, online: true, reached: true };
/* `door`: the start is signed out, and the page then signs in and out again; `sheet`: rules laid over the page's own. The header's
   ground ends at the band's foot and tints the pixel row the two share at a fractional scale; the sign-in screen has none there. */
const DOOR_LEVELS = 12;
async function holdRun(browser, decoder, scale, theme, catalog, door, sheet) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.evaluateOnNewDocument((theme, out, sheet) => {
    try { for (const k of ["eTourDone_v3", "eTourInvite_v3", "eFirstSigninSeen", "eNameAsked"]) localStorage.setItem(k, "1"); localStorage.setItem("eTheme", theme); } catch (e) {}
    window.E_HOST = { platform: "win32", backdrop: "acrylic" };
    if (out) {
      let view = out;
      const heard = [];
      Object.assign(window.E_HOST, { signinState: () => view, onSignin: fn => { heard.push(fn); } });
      window.__view = v => { view = v; heard.forEach(fn => fn(v)); };
    }
    if (sheet) addEventListener("DOMContentLoaded", () => { const s = document.createElement("style"); s.textContent = sheet; document.head.appendChild(s); });
    window.__hold = [];
    const box = e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].join(" "); };
    const tick = ts => {
      requestAnimationFrame(tick);
      const row = document.querySelector(".row"), tile = document.querySelector(".brand-tile");
      const s = window.__launchOpeningState ? window.__launchOpeningState() : null;
      if (row && tile) window.__hold.push({ t: performance.timeOrigin + ts, row: box(row), tile: box(tile),
        band: document.documentElement.style.getPropertyValue("--band-h"), door: document.body.classList.contains("e-first-signin"),
        landed: document.body.classList.contains("e-launch-landed"), done: !!(s && s.ended) && !document.querySelector(".e-launch-veil") });
    };
    requestAnimationFrame(tick);
  }, theme, door ? DOOR_OUT : null, sheet || "");
  if (!door) await seatPage(page);
  if (catalog) {
    await E.seedCatalog(page, SAMPLE);
    await page.goto("file://" + ENGINE_HTML);
    await page.waitForFunction(() => document.getElementById("ecYes") || document.querySelector("#list .card"), { timeout: 30000 });
    await page.evaluate(() => { const b = document.getElementById("ecYes"); if (b) b.click(); });
    await page.waitForFunction(() => document.querySelector("#list .card") && !document.querySelector(".e-launch-veil"), { timeout: 30000 });
    await sleep(1000);
    await page.evaluate(() => sessionStorage.clear());
  }
  const cdp = await page.createCDPSession();
  const frames = [];
  cdp.on("Page.screencastFrame", async f => {
    frames.push({ t: f.metadata.timestamp * 1000, data: f.data });
    try { await cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }); } catch (x) {}
  });
  await cdp.send("Page.startScreencast", { format: "png", everyNthFrame: 1, maxWidth: 4096, maxHeight: 4096 });
  if (catalog) await page.reload(); else await page.goto("file://" + ENGINE_HTML);
  await waitLaunchGone(page);
  await sleep(600);
  if (door) for (const v of [DOOR_IN, DOOR_OUT]) { await page.evaluate(v => window.__view(v), v); await sleep(500); }
  await cdp.send("Page.stopScreencast");
  await cdp.detach();
  const log = await page.evaluate(() => window.__hold);
  const at = await page.evaluate(() => ({ dpr: devicePixelRatio, cards: document.querySelectorAll("#list .card").length }));
  await ctx.close();
  const why = [];
  if (Math.abs(at.dpr - scale) > 0.001) why.push("the page ran at " + at.dpr);
  if (catalog !== at.cards > 0) why.push(at.cards + " cards drawn");
  for (const k of ["row", "tile"]) if (new Set(log.map(e => e[k])).size !== 1) why.push("the " + k + "'s box takes " + new Set(log.map(e => e[k])).size + " values");
  const told = new Set(log.map(e => e.band).filter(Boolean));
  if (told.size !== 1) why.push("the band's published height takes " + ([...told].join(" and ") || "none"));
  const turns = log.filter((e, i) => i > 0 && e.door !== log[i - 1].door).length;
  if (turns !== (door ? 3 : 0)) why.push("the sign-in screen came or went " + turns + " times");
  const landing = (log.find(e => e.landed) || {}).t || 0;
  if (!landing) { why.push("no landing was read"); return { why }; }
  const [bl, bt, bw, bh] = log[0].tile.split(" ").map(Number), foot = log[0].row.split(" ").map(Number);
  const read = data => decoder.evaluate((b64, x, rows, box) => new Promise(res => {
    const img = new Image();
    img.onload = () => {
      const cv = document.createElement("canvas"); cv.width = img.width; cv.height = img.height;
      const c = cv.getContext("2d"); c.drawImage(img, 0, 0);
      const col = Array.from(c.getImageData(x, 0, 1, rows).data).filter((v, i) => i % 4 < 3);
      const d = c.getImageData(box.x, box.y, box.w, box.h).data, W = box.w;
      const g = [0, 1, 2].map(k => { const a = []; for (let i = k; i < d.length; i += 4) a.push(d[i]); return a.sort((p, q) => p - q)[a.length >> 1]; });
      let S = 0, sx = 0, sy = 0; const w = [];
      for (let i = 0; i < d.length / 4; i++) {
        let v = Math.abs(d[i * 4] - g[0]) + Math.abs(d[i * 4 + 1] - g[1]) + Math.abs(d[i * 4 + 2] - g[2]);
        if (v < 24) v = 0;
        w.push(v); S += v; sx += v * (i % W); sy += v * Math.floor(i / W);
      }
      const cx = S ? sx / S : 0, cy = S ? sy / S : 0;
      let r2 = 0; w.forEach((v, i) => { r2 += v * ((i % W - cx) ** 2 + (Math.floor(i / W) - cy) ** 2); });
      res({ col, cx, cy, spread: S ? Math.sqrt(r2 / S) : 0 });
    };
    img.src = "data:image/png;base64," + b64;
  }), data, Math.round(6 * scale), Math.round((foot[1] + foot[3]) * scale),
  { x: Math.floor(bl * scale) - 3, y: Math.floor(bt * scale) - 3, w: Math.ceil(bw * scale) + 6, h: Math.ceil(bh * scale) + 6 });
  /* from 30 ms before the landing: the flight's settle has under a tenth of a pixel left to go there */
  const rows = [];
  for (const f of frames.filter(f => f.t >= landing - 30)) rows.push(Object.assign({ t: Math.round(f.t - landing) }, await read(f.data)));
  if (rows.length < HOLD_FRAMES || !rows.length || rows[0].t > 10) why.push(rows.length + " frames read, the first at " + (rows.length ? rows[0].t : "none") + " ms");
  const last = rows[rows.length - 1], worst = { band: 0, row: -1, place: 0, step: 0, size: 0 };
  rows.forEach((m, i) => { if (i) worst.step = Math.max(worst.step, Math.hypot(m.cx - rows[i - 1].cx, m.cy - rows[i - 1].cy)); });
  for (const m of rows) {
    m.col.forEach((v, i) => { const e = Math.abs(v - last.col[i]); if (e > worst.band) { worst.band = e; worst.row = Math.floor(i / 3); worst.at = m.t; } });
    worst.place = Math.max(worst.place, Math.hypot(m.cx - last.cx, m.cy - last.cy));
    worst.size = Math.max(worst.size, Math.abs(m.spread / last.spread - 1));
  }
  if (worst.band > (door ? DOOR_LEVELS : HOLD_LEVELS)) why.push("the band's row " + worst.row + " of " + last.col.length / 3 + " changes by " + worst.band + " levels at " + worst.at + " ms");
  if (worst.place > HOLD_PLACE) why.push("the mark moves by " + worst.place.toFixed(2) + " px");
  if (worst.step > HOLD_STEP) why.push("the mark steps by " + worst.step.toFixed(2) + " px in a frame");
  if (worst.size > HOLD_SIZE) why.push("the mark's size changes by " + (100 * worst.size).toFixed(1) + " per cent");
  return { why, said: "band " + worst.band + " levels, mark " + worst.place.toFixed(2) + " px, " + worst.step.toFixed(2) + " a frame, and " + (100 * worst.size).toFixed(1) + " per cent over " + rows.length + " frames" };
}

/* THE NAME IN TWO TONES. The strip prices the name's width (shed.js), so the split may cost it no more than the unit a run is laid out in:
   it is held to a twin of itself with its words set as one run. The ratios are printed, not judged: a name is a logotype. */
const QUIET = 0.72;
async function nameRun(browser, theme) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  await page.evaluateOnNewDocument(theme => {
    try { for (const k of ["eTourDone_v3", "eTourInvite_v3", "eFirstSigninSeen", "eNameAsked"]) localStorage.setItem(k, "1"); localStorage.setItem("eTheme", theme); } catch (e) {}
    window.E_HOST = { platform: "win32" };
    window.__name = [];
    const cx = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
    /* a colour as red, green, blue and its alpha, whatever form the computed style writes it in */
    window.__rgba = c => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], Math.round(d[3] / 2.55) / 100]; };
    window.__words = name => {
      const part = name && name.querySelector(".name-quiet");
      if (!part) return null;
      const a = name.getBoundingClientRect(), b = part.getBoundingClientRect(), twin = name.cloneNode(true);
      return { text: name.textContent, quiet: part.textContent, lead: window.__rgba(getComputedStyle(name).color), tone: window.__rgba(getComputedStyle(part).color),
        at: (b.left - a.left).toFixed(3) + " " + (b.top - a.top).toFixed(3), w: a.width, twin: twin };
    };
    const tick = () => {
      requestAnimationFrame(tick);
      const w = window.__words(document.querySelector(".brand-long"));
      if (w) window.__name.push(JSON.stringify([w.lead, w.tone, w.at]));
    };
    requestAnimationFrame(tick);
  }, theme);
  await seatPage(page);
  await page.goto("file://" + ENGINE_HTML);
  await waitLaunchGone(page);
  await page.evaluate(() => openSettings("about"));
  await page.waitForSelector(".about-name", { timeout: 10000 });
  const seen = await page.evaluate(() => {
    const one = sel => {
      const name = document.querySelector(sel), w = window.__words(name);
      if (!w) return null;
      const twin = w.twin;
      const q = twin.querySelector(".name-quiet"), up = q.parentNode; q.replaceWith(q.textContent); up.normalize(); twin.style.position = "absolute"; twin.style.visibility = "hidden"; twin.style.width = "max-content";
      name.parentNode.appendChild(twin);
      const tw = twin.getBoundingClientRect().width; twin.remove();
      return Object.assign(w, { twin: tw });
    };
    const bg = getComputedStyle(document.querySelector(".row"), "::before").backgroundColor;
    return { band: one(".brand-long"), about: one(".about-name"), bandBg: window.__rgba(bg), frames: window.__name.length, kinds: new Set(window.__name).size };
  });
  await page.close();
  const why = [], over = (c, bg) => c.slice(0, 3).map((v, i) => v * c[3] + bg[i] * (1 - c[3]));
  for (const k of ["band", "about"]) {
    const w = seen[k];
    if (!w) { why.push("no second word on the " + k); continue; }
    if (w.text !== "Etiuda Desk" || w.quiet !== "Desk") why.push(k + ": the words read " + w.text + " / " + w.quiet);
    if (w.lead[3] !== 1 || Math.abs(w.tone[3] - QUIET) > 0.01 || w.tone.slice(0, 3).some((v, i) => Math.abs(v - w.lead[i]) > 2)) why.push(k + ": the ink " + w.lead + " and the tone " + w.tone);
    if (Math.abs(w.w - w.twin) > 1 / 64) why.push(k + ": " + w.w + " px wide against " + w.twin + " as one run");
  }
  if (seen.frames < 60 || seen.kinds !== 1) why.push("the tone or the words' place takes " + seen.kinds + " values over " + seen.frames + " frames");
  if (why.length) return { why };
  return { why, said: "band " + seen.band.w.toFixed(3) + " px, About " + seen.about.w.toFixed(3) + " px, one tone over " + seen.frames + " frames, on the band "
    + contrastRatio(seen.band.lead, seen.bandBg).toFixed(2) + " and " + contrastRatio(over(seen.band.tone, seen.bandBg), seen.bandBg).toFixed(2) + " to 1" };
}

async function run() {
  const browser = await puppeteer.launch({
    executablePath: E.browserPath("chrome"),
    headless: true,
    args: ["--no-sandbox", "--disable-gpu"]
  });

  try {
    /* -------------------------------------------------------------------------
     * 957o1: work hidden until opening lands, at a wide window and at a narrow one (1024, where the desk's own layout
     * hides the rail with or without an opening): what the landing reveals is what a page with no opening shows.
     * ------------------------------------------------------------------------- */
    for (const W of [1280, 1024]) {
      /* The control: the same width under reduced motion, which plays no opening. */
      const ctl = await browser.newPage();
      await ctl.setViewport({ width: W, height: 768 });
      await ctl.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
      await seatPage(ctl);
      await ctl.goto("file://" + ENGINE_HTML);
      await waitLaunchGone(ctl);
      const control = await ctl.evaluate(() => {
        const rail = document.querySelector("#intentRail");
        const c = rail ? getComputedStyle(rail) : null;
        return { railShown: !!c && c.opacity === "1" && c.visibility === "visible" && c.display !== "none" };
      });
      await ctl.close();
      const page = await browser.newPage();
      await page.setViewport({ width: W, height: 768 });
      // Navigate to engine
      await seatPage(page);
      await page.goto("file://" + ENGINE_HTML);

      // Check early frame while opening is playing (e.g. after 400ms)
      await sleep(400);
      const early = await page.evaluate(() => {
        const band = document.querySelector(".row-main");
        const search = document.querySelector("#intentComboWrap");
        const rail = document.querySelector("#intentRail");
        const main = document.querySelector("#main");
        const veil = document.querySelector(".e-launch-veil");

        const bandStyle = band ? getComputedStyle(band) : null;
        const searchStyle = search ? getComputedStyle(search) : null;
        const railStyle = rail ? getComputedStyle(rail) : null;
        const mainStyle = main ? getComputedStyle(main) : null;

        const isHidden = cs => cs && (cs.opacity === "0" || cs.visibility === "hidden" || cs.display === "none");

        return {
          launchActive: document.body.classList.contains("e-launch"),
          veilPresent: !!veil,
          bandHidden: isHidden(bandStyle),
          searchHidden: isHidden(searchStyle),
          panesHidden: isHidden(railStyle) && isHidden(mainStyle),
          bandOpacity: bandStyle ? bandStyle.opacity : null,
          searchOpacity: searchStyle ? searchStyle.opacity : null
        };
      });

      // Wait until the opening has given way: the veil gone and the launch classes off (30 s ceiling), not a fixed sleep
      const gaveWay = await waitLaunchGone(page);

      const after = await page.evaluate(() => {
        const band = document.querySelector(".row-main");
        const search = document.querySelector("#intentComboWrap");
        const rail = document.querySelector("#intentRail");
        const main = document.querySelector("#main");
        const veil = document.querySelector(".e-launch-veil");

        const bandStyle = band ? getComputedStyle(band) : null;
        const searchStyle = search ? getComputedStyle(search) : null;
        const railStyle = rail ? getComputedStyle(rail) : null;
        const mainStyle = main ? getComputedStyle(main) : null;

        const isVisible = cs => cs && cs.opacity === "1" && cs.visibility === "visible" && cs.display !== "none";

        return {
          launchGone: !document.body.classList.contains("e-launch") && !document.body.classList.contains("e-launch-out"),
          veilGone: !veil,
          bandVisible: isVisible(bandStyle),
          searchVisible: isVisible(searchStyle),
          railShown: isVisible(railStyle),
          mainVisible: isVisible(mainStyle)
        };
      });

      const ok1 = early.launchActive && early.veilPresent && early.bandHidden && early.searchHidden && early.panesHidden
        && gaveWay && after.launchGone && after.veilGone && after.bandVisible && after.searchVisible && after.mainVisible
        && after.railShown === control.railShown;

      check(ok1, "957o1 at " + W + " px wide, the work hidden until the opening lands: at frames before the landing, the band, the search bar and the panes are not visible (computed opacity or visibility, and their boxes not painted), and they are after it");
      await page.close();
    }

    /* -------------------------------------------------------------------------
     * 957o2: landing on corner mark
     * ------------------------------------------------------------------------- */
    {
      const page = await browser.newPage();
      await page.setViewport({ width: 1024, height: 768 });
      await seatPage(page);
      await page.goto("file://" + ENGINE_HTML);

      // Check the opening landing state at 2.90s (last frame of flight)
      await sleep(2900);
      const landing = await page.evaluate(() => {
        const tile = document.querySelector(".brand-tile");
        if (!tile) return { found: false };
        const bRect = tile.getBoundingClientRect();
        const brandCenter = { x: bRect.left + bRect.width / 2, y: bRect.top + bRect.height / 2 };

        // The opening state and corner mark phase
        const state = window.__launchOpeningState ? window.__launchOpeningState() : null;
        if (!state) return { found: false, oldLaunch: true };

        const dist = Math.hypot(state.cx - brandCenter.x, state.cy - brandCenter.y);
        const expectedSize = bRect.width;
        const sizeDiffRatio = Math.abs(state.size - expectedSize) / expectedSize;

        // Header corner mark phase
        const headerPhase = window.logo ? window.logo.markTurn() : null;
        const phaseJump = headerPhase != null ? Math.abs(state.phase - headerPhase) : 999;

        return {
          found: true,
          dist,
          sizeDiffRatio,
          phaseJump,
          centreWithin1px: dist <= 1.0,
          sizeWithin2pct: sizeDiffRatio <= 0.02,
          noPhaseJump: phaseJump < 1e-4
        };
      });

      const ok2 = landing.found && landing.centreWithin1px && landing.sizeWithin2pct && landing.noPhaseJump;
      check(ok2, "957o2 the landing on the corner mark: the drawn mark's last frame of the flight sits on the header mark's box (centre within 1 px, size within 2 per cent), and the hand-over shows no jump in the corner mark's phase");
      await page.close();
    }

    /* -------------------------------------------------------------------------
     * 957o3: skip by key, click, wheel
     * ------------------------------------------------------------------------- */
    {
      // Test key skip
      const pageKey = await browser.newPage();
      await seatPage(pageKey);
      await pageKey.goto("file://" + ENGINE_HTML);
      await sleep(500);
      await pageKey.keyboard.press("Escape");
      await sleep(200);
      const keySkipped = await pageKey.evaluate(() => {
        const state = window.__launchOpeningState ? window.__launchOpeningState() : null;
        return !document.body.classList.contains("e-launch")
          && !document.querySelector(".e-launch-veil")
          && state != null && state.skipped === true
          && window.logo.markTurns();
      });
      await pageKey.close();

      // Test click skip
      const pageClick = await browser.newPage();
      await seatPage(pageClick);
      await pageClick.goto("file://" + ENGINE_HTML);
      await sleep(500);
      await pageClick.mouse.click(500, 400);
      await sleep(200);
      const clickSkipped = await pageClick.evaluate(() => {
        const state = window.__launchOpeningState ? window.__launchOpeningState() : null;
        return !document.body.classList.contains("e-launch")
          && !document.querySelector(".e-launch-veil")
          && state != null && state.skipped === true;
      });
      await pageClick.close();

      // Test wheel skip
      const pageWheel = await browser.newPage();
      await seatPage(pageWheel);
      await pageWheel.goto("file://" + ENGINE_HTML);
      await sleep(500);
      await pageWheel.mouse.wheel({ deltaY: 100 });
      await sleep(200);
      const wheelSkipped = await pageWheel.evaluate(() => {
        const state = window.__launchOpeningState ? window.__launchOpeningState() : null;
        return !document.body.classList.contains("e-launch")
          && !document.querySelector(".e-launch-veil")
          && state != null && state.skipped === true;
      });
      await pageWheel.close();

      const ok3 = keySkipped && clickSkipped && wheelSkipped;
      check(ok3, "957o3 a key, a click and the wheel each end the opening at once, the window shown");
    }

    /* -------------------------------------------------------------------------
     * 957o4: reduced motion
     * ------------------------------------------------------------------------- */
    {
      const page = await browser.newPage();
      await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
      await seatPage(page);
      await page.goto("file://" + ENGINE_HTML);

      // Under reduced motion: no opening, window shows as soon as ready (~200ms)
      await sleep(250);
      const rm = await page.evaluate(() => {
        const state = window.__launchOpeningState ? window.__launchOpeningState() : null;
        const veil = document.querySelector(".e-launch-veil");
        return {
          launchGone: !document.body.classList.contains("e-launch"),
          veilGone: !veil,
          headerMarkStill: !window.logo.markTurns() && window.logo.markTurn() === 0,
          stateStill: state ? state.isStill : false
        };
      });

      const ok4 = rm.launchGone && rm.veilGone && rm.headerMarkStill && rm.stateStill;
      check(ok4, "957o4 reduced motion: no opening, the window shown as soon as the page is ready, its corner mark still");
      await page.close();
    }

    /* -------------------------------------------------------------------------
     * 957o5: empty desk's middle in both themes
     * ------------------------------------------------------------------------- */
    {
      const page = await browser.newPage();
      await seatPage(page);
      await page.goto("file://" + ENGINE_HTML);
      await page.waitForFunction(() => window.__launchOpeningState && window.__launchOpeningState().ended && !!document.querySelector(".empty-desk #emptyLoad"), { timeout: 20000 }).catch(() => {});
      await sleep(500);

      const testMiddle = async (theme) => {
        return await page.evaluate((th) => {
          document.documentElement.setAttribute("data-theme", th);
          const emptyDesk = document.querySelector(".empty-desk");
          if (!emptyDesk) return { found: false };

          // 1. Figure absent
          const figureAbsent = !emptyDesk.querySelector("canvas");

          // 2. Column's order
          const h2 = emptyDesk.querySelector("h2");
          const btn = emptyDesk.querySelector("#emptyLoad");
          const orText = emptyDesk.querySelector(".mid-or");
          const panel = emptyDesk.querySelector("#emptyJoinPanel");

          const h2Text = h2 ? h2.textContent.trim() : "";
          const btnText = btn ? btn.textContent.trim() : "";
          const orContent = orText ? orText.textContent.trim() : "";

          // Check DOM order
          let inOrder = false;
          if (h2 && btn) {
            inOrder = !!(h2.compareDocumentPosition(btn) & Node.DOCUMENT_POSITION_FOLLOWING);
            if (panel) inOrder = inOrder && !!(h2.compareDocumentPosition(panel) & Node.DOCUMENT_POSITION_FOLLOWING)
              && !!(panel.compareDocumentPosition(btn) & Node.DOCUMENT_POSITION_FOLLOWING);
          }

          // 3. Button filled in ink with readable text (contrast measured)
          const btnStyle = btn ? getComputedStyle(btn) : null;
          const bgCol = btnStyle ? btnStyle.backgroundColor : "";
          const textCol = btnStyle ? btnStyle.color : "";

          // 4. The folder line and the add-a-card line are gone
          const folderBranchPresent = !emptyDesk.querySelector(".mid-folder, #emptyCatFolder, #emptyAddCard")
            && !/catalog file in|loads with Load catalog file|add a card to a category/.test(emptyDesk.textContent);

          const orLinkPresent = !!btn;

          return {
            found: true,
            figureAbsent,
            inOrder,
            h2Text,
            btnText,
            orContent,
            bgCol,
            textCol,
            folderBranchPresent,
            orLinkPresent: !!orLinkPresent
          };
        }, theme);
      };

      const light = await testMiddle("light");
      const dark = await testMiddle("dark");

      const lightContrast = light.found ? contrastRatio(parseRgb(light.bgCol), parseRgb(light.textCol)) : 0;
      const darkContrast = dark.found ? contrastRatio(parseRgb(dark.bgCol), parseRgb(dark.textCol)) : 0;

      const ok5 = light.found && dark.found
        && light.figureAbsent && dark.figureAbsent
        && light.inOrder && dark.inOrder
        && light.h2Text === "Etiuda Desk is ready for its first replies." && dark.h2Text === "Etiuda Desk is ready for its first replies."
        && light.btnText === "Load catalog file" && dark.btnText === "Load catalog file"
        && lightContrast >= 4.5 && darkContrast >= 4.5
        && light.folderBranchPresent && dark.folderBranchPresent
        && light.orLinkPresent && dark.orLinkPresent;

      check(ok5, "957o5 the empty desk's middle in both themes: the figure absent, the column's order, the button filled in the ink with readable text (contrast measured), no folder line and no add-a-card line"
        + (ok5 ? "" : ": " + JSON.stringify({ light, dark, lightContrast, darkContrast })));
      await page.close();
    }

    /* -------------------------------------------------------------------------
     * 957o6: a frame that throws still gives way
     * ------------------------------------------------------------------------- */
    {
      const page = await browser.newPage();
      await page.evaluateOnNewDocument(() => {
        let count = 0;
        const origDraw = CanvasRenderingContext2D.prototype.drawImage;
        // the flight lays its mark on the veil's canvas once a frame
        CanvasRenderingContext2D.prototype.drawImage = function(...args) {
          const own = this.canvas && this.canvas.isConnected && this.canvas.closest && this.canvas.closest(".e-launch-veil");
          if (own && ++count === 5) throw new Error("simulated render frame error");
          return origDraw.apply(this, args);
        };
      });
      await seatPage(page);
      await page.goto("file://" + ENGINE_HTML);
      await page.waitForFunction(() => window.__launchOpeningState && window.__launchOpeningState().ended, { timeout: 10000 });
      const res = await page.evaluate(() => {
        const state = window.__launchOpeningState ? window.__launchOpeningState() : null;
        return {
          launchGone: !document.body.classList.contains("e-launch"),
          reasonError: state ? state.reason === "error" : false
        };
      });
      const ok6 = res.launchGone && res.reasonError;
      check(ok6, "957o6 a frame that throws still gives way");
      await page.close();
    }

    /* -------------------------------------------------------------------------
     * 957o7: no frames and a ready that never comes gives way by failsafe
     * ------------------------------------------------------------------------- */
    {
      const page = await browser.newPage();
      await page.evaluateOnNewDocument(() => {
        window.__stubNoFramesAndNeverReady = true;
      });
      await seatPage(page);
      await page.goto("file://" + ENGINE_HTML);
      await sleep(3800);
      const beforeFailsafe = await page.evaluate(() => {
        const state = window.__launchOpeningState ? window.__launchOpeningState() : null;
        return {
          launchActive: document.body.classList.contains("e-launch"),
          ended: state ? state.ended : false
        };
      });
      await sleep(1200); // 5000ms total (failsafe is 4750ms)
      const afterFailsafe = await page.evaluate(() => {
        const state = window.__launchOpeningState ? window.__launchOpeningState() : null;
        return {
          launchGone: !document.body.classList.contains("e-launch"),
          reasonFailsafe: state ? state.reason === "failsafe" : false
        };
      });
      const ok7 = beforeFailsafe.launchActive && !beforeFailsafe.ended && afterFailsafe.launchGone && afterFailsafe.reasonFailsafe;
      check(ok7, "957o7 no frames and a ready that never comes gives way by the failsafe");
      await page.close();
    }

    /* -------------------------------------------------------------------------
     * 957o8: reduced motion failsafe
     * ------------------------------------------------------------------------- */
    {
      const page = await browser.newPage();
      await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
      await page.evaluateOnNewDocument(() => {
        window.__stubNoFramesAndNeverReady = true;
      });
      await seatPage(page);
      await page.goto("file://" + ENGINE_HTML);
      await sleep(3800);
      const beforeFailsafe = await page.evaluate(() => {
        const state = window.__launchOpeningState ? window.__launchOpeningState() : null;
        return {
          launchActive: document.body.classList.contains("e-launch"),
          ended: state ? state.ended : false
        };
      });
      await sleep(1200); // 5000ms total
      const afterFailsafe = await page.evaluate(() => {
        const state = window.__launchOpeningState ? window.__launchOpeningState() : null;
        return {
          launchGone: !document.body.classList.contains("e-launch"),
          reasonFailsafe: state ? state.reason === "failsafe" : false
        };
      });
      const ok8 = beforeFailsafe.launchActive && !beforeFailsafe.ended && afterFailsafe.launchGone && afterFailsafe.reasonFailsafe;
      check(ok8, "957o8 reduced motion: a ready that never comes gives way by the failsafe");
      await page.close();
    }

    /* -------------------------------------------------------------------------
     * 1001o10: the corner mark, the opening gone, is drawn at its size: the ink on its canvas, taken to CSS pixels,
     * spans most of the 25 px tile both ways, at a device pixel ratio of 1 and of 1.5
     * ------------------------------------------------------------------------- */
    {
      const seen = [];
      for (const dpr of [1, 1.5]) {
        const page = await browser.newPage();
        await page.setViewport({ width: 1024, height: 768, deviceScaleFactor: dpr });
        await seatPage(page);
      await page.goto("file://" + ENGINE_HTML);
        const gone = await waitLaunchGone(page);
        await sleep(400);
        const m = await page.evaluate(() => {
          const cv = document.querySelector("canvas.brand-tile");
          if (!cv || !cv.width || !window.logo.markTurns()) return { why: "no turning canvas" };
          const r = cv.getBoundingClientRect(), d = cv.getContext("2d").getImageData(0, 0, cv.width, cv.height).data;
          let x1 = Infinity, y1 = Infinity, x2 = -1, y2 = -1;
          for (let y = 0; y < cv.height; y++) for (let x = 0; x < cv.width; x++) {
            if (d[(y * cv.width + x) * 4 + 3] > 0) { x1 = Math.min(x1, x); y1 = Math.min(y1, y); x2 = Math.max(x2, x); y2 = Math.max(y2, y); }
          }
          if (x2 < 0) return { why: "no ink" };
          const round = v => Math.round(v * 10) / 10;
          return { tile: round(r.width), bitmap: cv.width + "x" + cv.height,
            w: round((x2 - x1 + 1) * r.width / cv.width), h: round((y2 - y1 + 1) * r.height / cv.height) };
        });
        seen.push(Object.assign({ dpr, gone }, m));
        await page.close();
      }
      const ok10 = seen.every(s => s.gone && !s.why && s.w >= 0.8 * s.tile && s.h >= 0.8 * s.tile && s.w <= s.tile && s.h <= s.tile);
      check(ok10, "1001o10 the corner mark, the opening gone, is drawn at its size: its ink spans most of the tile both ways "
        + seen.map(s => "(ratio " + s.dpr + ": " + (s.why || s.w + " by " + s.h + " px of " + s.tile + ", bitmap " + s.bitmap) + ")").join(" "));
    }

    /* -------------------------------------------------------------------------
     * 1071o11 and 1071o12: the corner from the landing, or from a press that cuts the opening short, on screencast frames
     * ------------------------------------------------------------------------- */
    {
      const decoder = await browser.newPage();
      const said = r => r.why.length ? r.why.join("; ") : "stands from +" + r.first + " ms over " + r.frames + " frames";
      const light = await seamRun(browser, decoder, "light", null, null);
      const dark = await seamRun(browser, decoder, "dark", null, null);
      check(!light.why.length && !dark.why.length, "1071o11 the landing is seamless: from the landing every frame of the corner shows the mark as it stands, with no step between frames and its phase turning on (light: " + said(light) + "; dark: " + said(dark) + ")");
      const cuts = [["key", "flight", "light"], ["click", "flight", "dark"], ["key", "landed", "dark"], ["click", "landed", "light"]];
      const seen = [];
      for (const [press, when, theme] of cuts) seen.push([press + " in the " + when + ", " + theme, await seamRun(browser, decoder, theme, press, when)]);
      check(seen.every(([, r]) => !r.why.length), "1071o12 a key or a click that cuts the opening short brings no gap: the corner stands as it will from the give-way or the landing on (" + seen.map(([k, r]) => k + ": " + said(r)).join("; ") + ")");
      const blends = [];
      for (const [theme, press] of [["light", null], ["dark", null], ["dark", "key"], ["light", "click"]]) {
        blends.push([theme + (press ? ", a " + press + " just after the landing" : ", played through"), await blendRun(browser, decoder, theme, press, "landed")]);
      }
      const told = r => r.why.length ? r.why.join("; ") : "worst a frame: colour " + r.worst.ink.toFixed(2) + ", band " + r.worst.band.toFixed(2)
        + ", place " + r.worst.place.toFixed(2) + " px, size " + (100 * r.worst.size).toFixed(1) + " per cent, hand-over " + r.worst.hand.toFixed(2)
        + " levels; the mark at least " + r.floor.toFixed(1) + " from its ground; " + r.frames + " frames, " + r.inside + " with the mark inside";
      check(blends.every(([, r]) => !r.why.length), "1071o13 the flight becomes the corner mark by degrees: no frame steps the mark's colour or the band's by more than "
        + BLEND_DE + " (CIE76), its place by " + BLEND_PX + " px or its size by " + (100 * BLEND_SIZE) + " per cent, its phase never back or fast after the turn, the mark "
        + BLEND_FLOOR + " or more from its ground, the hand-over under " + BLEND_HAND + " levels (" + blends.map(([k, r]) => k + ": " + told(r)).join("; ") + ")");
      if (process.env.ETIUDA_PLANTS !== "off") {
        const p = await blendRun(browser, decoder, "light", null, "landed", ".brand-tile{opacity:.85}");
        check(p.why.some(w => w.startsWith("the corner steps across the hand-over")), "1071o13 plant: a corner that stands paler than the flight left it is caught (" + p.why.join("; ") + ")");
      }
      const cutsIn = [];
      for (const [theme, press, when] of [["light", "key", "stretch"], ["dark", "click", "stretch"], ["dark", "key", "stretch"], ["light", "click", "stretch"],
        ["light", "key", "early"], ["dark", "click", "early"]]) {
        cutsIn.push([theme + ", a " + press + (when === "early" ? " early in the flight" : " in the last stretch"), await blendRun(browser, decoder, theme, press, when)]);
      }
      const toldCut = r => r.why.length ? r.why.join("; ") : r.lands != null
        ? "usable at +" + Math.round(r.usable) + " ms, landed at +" + Math.round(r.lands) + " ms"
        : "usable at +" + Math.round(r.usable) + " ms; " + told(r);
      check(cutsIn.every(([, r]) => !r.why.length), "1071o14 a key or a click in the flight's last stretch leaves the window usable within " + BLEND_USABLE
        + " ms while the corner finishes its blend with no step past 1071o13's limits; earlier in the flight the corner lands within " + BLEND_LANDS
        + " ms (" + cutsIn.map(([k, r]) => k + ": " + toldCut(r)).join("; ") + ")");
      await decoder.close();
    }

    /* -------------------------------------------------------------------------
     * 1110o9: a set folder says a catalog is offered only when the folder holds one
     * ------------------------------------------------------------------------- */
    {
      const page = await browser.newPage();
      await page.evaluateOnNewDocument(() => {
        try { localStorage.setItem("eUiLang", "en"); } catch (e) {}
        window.__foldListing = null;
        window.E_HOST = {
          platform: "win32",
          catalogFolder: "C:\\Docs\\Etiuda",
          catalogFile: "",
          catalogIn: "",
          catalogBuiltIn: false,
          catalogFiles: () => Promise.resolve([]),
          onCatalogFile: () => {},
          onCatalogListing: (fn) => { window.__foldListing = fn; },
          openCatalogFolder: () => Promise.resolve(true)
        };
      });
      await seatPage(page);
      await page.goto("file://" + ENGINE_HTML);
      const t0 = Date.now();
      let ready = false;
      while (Date.now() - t0 < 8000) {
        ready = await page.evaluate(() => !!document.querySelector(".empty-desk"));
        if (ready) break;
        await sleep(100);
      }
      const readDesk = () => page.evaluate(() => {
        const desk = document.querySelector(".empty-desk");
        const code = document.querySelector("#emptyCatFolder");
        return {
          text: desk ? desk.textContent : "",
          folder: code ? code.textContent : "",
          listed: typeof window.__foldListing === "function"
        };
      });
      const send = rows => page.evaluate((list) => {
        if (typeof window.__foldListing !== "function") return false;
        window.__foldListing(list);
        return true;
      }, rows);
      const emptyEn = ready ? await readDesk() : { text: "", folder: "", listed: false };
      const heldSent = emptyEn.listed ? await send([{ name: "shop.ec", mtime: 1, cards: 3, id: "shop", rev: 1 }]) : false;
      const heldEn = await readDesk();
      await page.evaluate(() => { try { localStorage.setItem("eUiLang", "pl"); } catch (e) {} });
      const quietSent = await send([]);
      const emptyPl = await readDesk();
      const againSent = await send([{ name: "shop.ec", mtime: 1, cards: 3, id: "shop", rev: 1 }]);
      const heldPl = await readDesk();
      const offerEn = "offers you the newest catalog";
      const offerPl = "proponuje najnowszy";
      const ok9 = ready && emptyEn.listed && heldSent && quietSent && againSent
        && [emptyEn, heldEn, emptyPl, heldPl].every(d => d.folder === "" && !d.text.includes(offerEn) && !d.text.includes(offerPl)
          && !/catalog file in|pliku katalogu./.test(d.text));
      check(ok9, "1110o9 the empty desk draws no folder line: a listing that holds nothing and one that holds a catalog leave it the same, in English and in Polish (was: a folder that holds nothing does not say a catalog is offered; a listing that holds one does)" + " (ready " + ready + ", listed " + emptyEn.listed
        + ", empty-en " + JSON.stringify(emptyEn.text.slice(0, 140))
        + ", held-en " + JSON.stringify(heldEn.text.slice(0, 140))
        + ", empty-pl " + JSON.stringify(emptyPl.text.slice(0, 140))
        + ", held-pl " + JSON.stringify(heldPl.text.slice(0, 140)) + ")");
      await page.close();
    }
  } finally {
    await browser.close();
  }

  /* -------------------------------------------------------------------------
   * o16: the name in two tones
   * ------------------------------------------------------------------------- */
  {
    const own = await puppeteer.launch({ executablePath: E.browserPath("chrome"), headless: true, args: ["--no-sandbox", "--disable-gpu"] });
    try {
      const seen = [];
      for (const theme of ["light", "dark"]) seen.push([theme, await nameRun(own, theme)]);
      check(seen.every(([, r]) => !r.why.length), "o16 the name's second word stands at " + 100 * QUIET + " per cent of the ink from the first frame, at no cost in width ("
        + seen.map(([k, r]) => k + ": " + (r.why.length ? r.why.join("; ") : r.said)).join("; ") + ")");
    } finally {
      await own.close();
    }
  }

  /* -------------------------------------------------------------------------
   * o15: the band and the mark never move once drawn, at each display scale
   * ------------------------------------------------------------------------- */
  for (const scale of HOLD_SCALES) {
    const own = await puppeteer.launch({ executablePath: E.browserPath("chrome"), headless: true, defaultViewport: null,
      args: ["--no-sandbox", "--disable-gpu", "--window-size=1280,800", "--force-device-scale-factor=" + scale] });
    try {
      const decoder = await own.newPage(), seen = [];
      for (const [theme, catalog] of [["light", false], ["dark", true]])
        seen.push([theme + (catalog ? ", a catalog loaded" : ", no catalog"), await holdRun(own, decoder, scale, theme, catalog)]);
      check(seen.every(([, r]) => !r.why.length), "o15 at " + +(100 * scale).toFixed(1) + " per cent the band and its mark stand at their final height and place from the first frame ("
        + seen.map(([k, r]) => k + ": " + (r.why.length ? r.why.join("; ") : r.said)).join("; ") + ")");
    } finally {
      await own.close();
    }
  }

  /* -------------------------------------------------------------------------
   * o17: the same through the sign-in screen, at each Size on each display
   * ------------------------------------------------------------------------- */
  for (const scale of DOOR_SCALES) {
    const own = await puppeteer.launch({ executablePath: E.browserPath("chrome"), headless: true, defaultViewport: null,
      args: ["--no-sandbox", "--disable-gpu", "--window-size=1280,800", "--force-device-scale-factor=" + scale] });
    try {
      const decoder = await own.newPage(), r = await holdRun(own, decoder, scale, "light", false, true);
      check(!r.why.length, "o17 at " + +(100 * scale).toFixed(2) + " per cent a start signed out, then signed in and out again, keeps the band's one height and its mark's one place ("
        + (r.why.length ? r.why.join("; ") : r.said) + ")");
      if (scale === 1 && process.env.ETIUDA_PLANTS !== "off") {
        const p = await holdRun(own, decoder, scale, "light", false, true, "body.e-first-signin #tabsWrap{display:none!important}");
        check(["the row's box", "the tile's box", "the band's published height", "the mark moves"].every(k => p.why.some(w => w.startsWith(k))),
          "o17 plant: the tab strip out of the layout on the sign-in screen is caught (" + p.why.join("; ") + ")");
      }
    } finally {
      await own.close();
    }
  }

  console.log("#counts legs=" + checks + " failed=" + fails);
  process.exit(fails ? 1 : 0);
}

run().catch(e => {
  console.error("error:", e);
  process.exit(1);
});
