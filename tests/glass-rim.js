/* The glass rim: a 1px line of light round a macro, the scenario panel and a dialog, in the dark themes only, falling from
 * above: one vertical gradient (.22 at the top, .09 at 16px, .07 from 16px above the foot, .04 at the foot), the same on
 * the left and the right, static.
 *
 * (Before 29 November the rim was a radial catch at the top's left and one at the bottom's right with a line along the
 * top and a quieter one along the foot, the top at --rim-foot, a fifth, the sides nearly dark. Only the dark rims
 * changed, light mode and field borders stay. The thresholds below moved to the new value and each says so with
 * the old one beside it; the light checks (9gr6, 9gr7, 9gr18) are as they were.)
 *
 *   ETIUDA_FIXTURES=<folder> node tests/glass-rim.js
 *
 * The page is the engine beside the fixtures folder's format 2 catalog, in headless Chrome.
 *
 * WHAT IS MEASURED. Computed style says the ring is painted and the old bevel is off, per theme, on every
 * macro and on the panel and a dialog. The eye's part is pixels: three lone slabs are photographed whole at 1:1
 * and the brightness of each edge row at 30 px from the top-left corner along the top is read against the same
 * distance down the left edge, and the bottom-right corner likewise, each less the edge's resting level (the left
 * edge's middle, which the new gradient lights at .07).
 * A top above that level, a side at it and a foot below it, the same at both ends, is the claim, and so is a peak
 * below the first pass's (bdf6120). (Before: a lit top and bottom and a dark side.)
 * A 1px line reads thicker the brighter it is, so thickness is read as brightness at both ends of the top and of
 * the bottom (30 px in from each corner): an edge's dimmer end must hold at least 60 per cent of its brighter
 * end, and the foot must read as the top at a fifth, end for end (the bottom-right against the top-left, the
 * bottom-left against the top-right): between 15 and 25 per cent of it. The row profile is read on the same slab
 * as the 1.25 case, at a device pixel ratio of 1 and of 2, each with the top on a whole CSS pixel: one row, no
 * second line under the rim.
 *
 * THE FRACTIONAL RATIOS (125 and 150 per cent displays). A masked ring is not snapped to device pixels, so it split
 * the line over two rows, differently at the top and the bottom, and only where an edge lands between device pixels.
 * The ring is now a real 1px border, which is snapped. Each ratio gets its own headless Chrome with
 * --force-device-scale-factor (the emulated ratio does not snap borders the way a real display does, so it would prove
 * nothing). The slab is photographed whole at the device's own pixels, and at three places along the top and the
 * bottom (30 px in from each end and the middle) the rows are read: one CSS pixel is one row (the device rows at or
 * above half of the line's own peak; two device pixels of a 1px border at a ratio of 2 are one row), and the
 * equivalent width (that light over the peak, in CSS pixels) within 0.1 of a pixel between them. Light below half
 * the peak is not the line. The control is the previous pass's masked ring injected in
 * the same launch, which must read the two apart. THE ROWS ARE READ WITH THE FOOT AT THE TOP'S STRENGTH
 * (--rim-foot:1 injected in those launches): how a ring snaps is its geometry, the same border at any strength, and
 * a split of the line over two rows cannot be told from 8-bit noise at a fifth of the light. The foot's own strength
 * is 9gr13's. It centres the lone slab whose top or bottom, times the ratio, has
 * a fractional part nearest one half. At 1.25 and 1.5 the box stays at that centred position, since those
 * reads are about an edge between device pixels. At 1.25 that same slab is also read at ratios 1 and 2, after the top has been moved onto a whole CSS pixel.
 *
 * THE OTHER RAISED SURFACES. The menus, Quick facts, the opened pill bar and the peeking scenario panel wear the same ring
 * as one line laid over their border, and their bevel is off, in dark; in light none of them does. The menu, a dialog,
 * Quick facts and the peeking panel paint it on their own transparent border (background-clip:border-area); the opened
 * pill bar's is its slot's ::after (tests/desk-one-line.mjs holds the one line, its box and the foot's strength on all
 * six surfaces). Each is opened in a launch of its own and read twice: computed style (the ring painted, the bevel's
 * bright line gone), and pixels (the bottom edge's right end, 30 px in, against the row 9 px inside it: lit by the
 * rim's foot, darkened by the old bevel's foot). The old look (the ring's gradient made transparent, the bevel back)
 * is injected in the same launch as the control. The small controls (a pill, a
 * button, the add button, the toast) must paint no ring. A click must reach what is inside each ring: the centre of a
 * leaf inside a macro, a dialog and those four is hit-tested and must resolve inside the surface, not to it.
 *
 * THE CONTROLS, IN THE SAME LAUNCH. The pixel read is run again with the first pass's gradient (360 x 58, peak
 * .92) and with the first draft's (240 x 96, which lit the sides nearly as far): the first pass must read the
 * brighter peak, and the draft the lower ratio, so a read that cannot tell them apart goes red. The previous
 * pass's (9e44127, peak .58 top and .46 bottom, a faint .05 line) must fail the ends read and the foot read (its foot is nearly as bright as its top). The light theme is photographed the same way and must show no lift, which also
 * proves the read sees a ring when there is one.
 *
 * Exit code is the number of failed checks, capped at 63 (E.exitOf), 78 where the run produced no verdict. */
"use strict";
const puppeteer = require("puppeteer-core");
const E = require("./engine.js");
const { seatPage } = require("./seat-page.js");
const sleep = ms => new Promise(r => setTimeout(r, ms));

const PRIO = E.belowNormal();
console.log("       this run at " + (PRIO.below ? "below-normal" : "priority " + PRIO.priority) + " priority");

const EXPECTED = 31;   /* before the group borders: 24 */
const D = 30;
const OFF = "rgba(0, 0, 0, 0) 0px 0px 0px 0px";
const ROUND = "radial-gradient(240px 96px at 0 0,rgba(255,255,255,.92),rgba(255,255,255,.26) 38%,transparent 72%),"
  + "radial-gradient(240px 96px at 100% 100%,rgba(255,255,255,.72),rgba(255,255,255,.18) 38%,transparent 72%),"
  + "linear-gradient(rgba(255,255,255,.02),rgba(255,255,255,.02))";
const PASS1 = "radial-gradient(360px 58px at 0 0,rgba(255,255,255,.92),rgba(255,255,255,.26) 38%,transparent 72%),"
  + "radial-gradient(360px 58px at 100% 100%,rgba(255,255,255,.72),rgba(255,255,255,.18) 38%,transparent 72%),"
  + "linear-gradient(rgba(255,255,255,.02),rgba(255,255,255,.02))";
const PASS2 = "radial-gradient(520px 36px at 0 0,rgba(255,255,255,.58),rgba(255,255,255,.2) 40%,transparent 85%),"
  + "radial-gradient(520px 36px at 100% 100%,rgba(255,255,255,.46),rgba(255,255,255,.15) 40%,transparent 85%),"
  + "linear-gradient(rgba(255,255,255,.05),transparent 14px calc(100% - 14px),rgba(255,255,255,.05)),"
  + "linear-gradient(rgba(255,255,255,.02),rgba(255,255,255,.02))";
/* The previous pass's ring (eacc361), forced back over the real border: a 1px padding cut out by a mask, 1px outside the macro. */
const MASKED = ":root:not([data-theme=light]) .txt::after{inset:-1px!important;padding:1px!important;border:0!important;"
  + "background-origin:padding-box!important;background-clip:border-box!important;"
  + "-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0)!important;-webkit-mask-composite:xor!important;"
  + "mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0)!important;mask-composite:exclude!important}";
/* The row reads' foot at the top's strength: see THE FRACTIONAL RATIOS above. The new rim has no --rim-foot (its foot is
   .04 of light, under what 8-bit rows can read as a line), so the same read is made with the whole ring at the top's
   .22: the border's geometry is the same at any strength. (Before: ":root:not([data-theme=light]){--rim-foot:1!important}".) */
const FOOT_FULL = ":root:not([data-theme=light]){--rim:linear-gradient(rgba(255,255,255,.22),rgba(255,255,255,.22))!important}";
/* The rim as written in src/template.html, and as the browser serialises it (set from the first page): a surface paints
   the rim when its computed background holds that text. (Before: a count of two radial catches in the background.) */
const RIM_NOW = "linear-gradient(180deg,rgba(255,255,255,.22),rgba(255,255,255,.09) 16px,rgba(255,255,255,.07) calc(100% - 16px),rgba(255,255,255,.04))";
let RIM_SER = "";
const serialise = pg => pg.evaluate(css => {
  const d = document.createElement("div");
  d.style.backgroundImage = css;
  document.body.appendChild(d);
  const v = getComputedStyle(d).backgroundImage;
  d.remove();
  return v;
}, RIM_NOW);
const hasRim = bg => !!RIM_SER && RIM_SER !== "none" && String(bg).includes(RIM_SER);
let b; let fails = 0; let checks = 0; let reachedEnd = false;
const check = (ok, what) => { checks++; console.log((ok ? "  ok   " : "  FAIL ") + what); if (!ok) fails++; };
const errs = [];

async function bootAndDismiss(pg, url) {
  await seatPage(pg);
  await pg.goto(url, { waitUntil: "load", timeout: 90000 });
  await require("./launch-wait.js").waitLaunchGone(pg, { who: "tests/glass-rim.js bootAndDismiss" });
  const press = (rx, sc) => pg.evaluate((r, s) => {
    const el = [...document.querySelectorAll(s + " button")].filter(x => x.offsetWidth > 0)
      .find(x => new RegExp(r, "i").test(x.textContent));
    if (!el) return null;
    el.click();
    return el.textContent.replace(/\s+/g, " ").trim();
  }, rx, sc);
  await pg.waitForFunction(() => document.querySelectorAll(".card").length > 0 || !!document.querySelector("#eCatalogOffer")
    || [...document.querySelectorAll("#tourRoot button")].some(x => x.offsetWidth > 0), { timeout: 30000 }).catch(() => {});
  for (const [sc, rx, n] of [["#tourRoot", "skip|not now|close|pomi", 1],
                             ["#eCatalogOffer", "^(load|yes|tak|confirm|potwierdź)([^a-z]|$)|load it|load the catalog|sample catalog|update", 4],
                             ["#tourRoot", "skip|not now|close|pomi", 3]]) {
    if (sc === "#eCatalogOffer") await pg.waitForSelector(sc, { timeout: 2500 }).catch(() => {});
    for (let i = 0; i < n; i++) { if (!(await press(rx, sc))) break; await sleep(1200); }
  }
  await pg.keyboard.press("Escape");
  await pg.waitForFunction(() => document.querySelectorAll(".txt").length > 0, { timeout: 30000 });
  await pg.evaluate(() => { const m = document.getElementById("eAgentModal"); if (m) m.remove(); });
  await sleep(800);
}

/* The theme is set on the root as the boot script does, with every transition off so a read never lands
   mid-crossfade; the same call clears the first-run clutter that would sit over the card. */
const setTheme = (pg, t) => pg.evaluate(async theme => {
  if (!document.getElementById("rimProbeStill")) {
    const s = document.createElement("style");
    s.id = "rimProbeStill";
    s.textContent = "*,*::before{transition:none!important;animation:none!important}"
      + ".txt::before{display:none!important}.txt{color:transparent!important}";
    document.head.appendChild(s);
  }
  document.documentElement.setAttribute("data-theme", theme);
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
}, t);

/* The surfaces' computed style: the ring's pseudo and the shadow that carried the bevel. */
const styles = (pg, sel) => pg.evaluate(s => [...document.querySelectorAll(s)].map(el => {
  const a = getComputedStyle(el, "::after"), c = getComputedStyle(el);
  return { rim: a.content !== "none" && a.content !== "normal", pos: a.position,
           bg: a.backgroundImage, shadow: c.boxShadow };
}), sel);

/* A lone slab is the only macro on its card, the first reply, not a tucked deck reply, and in the first column.
   The first column is the column box at the list's left edge. A list that has no columns is that one column.
   The height floor is the pixel leg's own (at least 70). Off-screen cards report a stand-in size until measured. */
async function loneSlabs(pg) {
  return pg.evaluate(async () => {
    document.querySelectorAll("[data-rim-ord]").forEach(x => x.removeAttribute("data-rim-ord"));
    for (const e of document.querySelectorAll(".txt")) void e.offsetHeight;
    const cols = [...document.querySelectorAll("#list > .col")];
    const left0 = cols.length ? Math.min(...cols.map(c => c.offsetLeft)) : 0;
    let otherCol = 0, otherTall = 0;
    const found = [...document.querySelectorAll("#list .txt")].filter(e => {
      if (e.classList.contains("deck-back") || e.getAttribute("data-v") !== "0") return false;
      const card = e.closest(".card");
      if (!card || card.querySelectorAll(".txt").length !== 1) return false;
      if (e.offsetHeight < 70) return false;
      if (!cols.length) return true;
      const col = card.closest(".col");
      const inFirst = !!col && Math.abs(col.offsetLeft - left0) <= 1;
      if (!inFirst) { otherCol++; if (e.offsetHeight > otherTall) otherTall = e.offsetHeight; return false; }
      return true;
    });
    const placed = [];
    for (let i = 0; i < found.length; i++) {
      const el = found[i];
      let q = null, h = 0, wholly = false;
      for (let go = 0; go < 4 && !wholly; go++) {
        el.scrollIntoView({ block: "center" });
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
        q = el.getBoundingClientRect();
        h = el.offsetHeight;
        wholly = h >= 70 && q.top > 60 && q.bottom < innerHeight - 40;
      }
      if (!wholly) continue;
      el.setAttribute("data-rim-ord", String(i));
      placed.push({ ord: i, h: h, top: q.top, bottom: q.bottom, w: Math.round(q.width) });
    }
    placed.sort((a, b) => (a.h - b.h) || (a.ord - b.ord));
    return { seen: found.length, placed: placed, otherCol: otherCol, otherTall: otherTall };
  });
}

/* Shortest, lower median, tallest. The lower median is the earlier of the two central slabs when the count is even. */
function threeSlabs(packed) {
  const rows = packed && packed.placed;
  if (!rows || rows.length < 3) return null;
  const mid = Math.floor((rows.length - 1) / 2);
  return [rows[0], rows[mid], rows[rows.length - 1]];
}

/* Fractional part of an edge in device pixels, and how near it is to the half pixel where a masked ring splits. */
function fracPart(edge, ratio) {
  const x = edge * ratio;
  return x - Math.floor(x);
}
function halfEdge(row, ratio) {
  let best = null;
  for (const which of ["top", "bottom"]) {
    const frac = fracPart(row[which], ratio);
    const dist = Math.abs(frac - 0.5);
    if (!best || dist < best.dist) best = { which: which, frac: frac, dist: dist };
  }
  return best;
}
/* The nearest to the half pixel, among slabs whose height is not a whole number of device pixels. The masked ring is one CSS
   pixel thick at both edges, so where the height in device pixels is whole the top's ring and the bottom's land on the same
   fractions and raster alike, whatever the edge's own fraction: the control then reads the real ring and the masked one the
   same (a coin toss, as at 1.5 on 86 px). A slab whose height leaves a fifth to four fifths of a device pixel keeps the two
   apart. With no such slab, the nearest as before. */
const WHOLE_CLEAR = 0.2;
const heightSplits = (row, ratio) => { const f = fracPart(row.h, ratio); return f >= WHOLE_CLEAR && f <= 1 - WHOLE_CLEAR; };
function splitSlab(rows, ratio) {
  let best = null;
  const apart = rows.some(row => heightSplits(row, ratio));
  for (const row of rows) {
    if (apart && !heightSplits(row, ratio)) continue;
    const edge = halfEdge(row, ratio);
    const cand = { ord: row.ord, h: row.h, which: edge.which, frac: edge.frac, dist: edge.dist };
    if (!best || cand.dist < best.dist - 1e-9 || (Math.abs(cand.dist - best.dist) <= 1e-9 && cand.ord < best.ord)) best = cand;
  }
  return best;
}

async function markSlab(pg, ord) {
  const ok = await pg.evaluate(ord => {
    document.querySelectorAll("[data-rim-probe]").forEach(x => x.removeAttribute("data-rim-probe"));
    const el = document.querySelector('#list .txt[data-rim-ord="' + ord + '"]');
    if (!el) return false;
    el.setAttribute("data-rim-probe", "1");
    return true;
  }, ord);
  if (!ok) throw new Error("the marked slab is not on the page");
}

/* Ratios 1 and 2 read an on-grid box. A centred top can fall on a half pixel, which is not a claim the rim
   makes, so the top is moved by that fractional part until it is a whole CSS pixel. The scroller is asked
   first. At a ratio of 2 a half pixel is one device pixel and the scroll keeps it. At a ratio of 1 the
   scroller rounds a half pixel away, so the scroll is put back and the same part is taken off the card's
   top margin, which moves the box and the painted line together. The top is printed either way. */
async function sitWhole(pg) {
  const moved = await pg.evaluate(async () => {
    const el = document.querySelector("[data-rim-probe]");
    const sc = document.getElementById("pageScroll") || document.scrollingElement;
    const before = el.getBoundingClientRect().top;
    const frac = before - Math.floor(before);
    if (frac < 0.01) return { top: before, how: "already" };
    const s0 = sc.scrollTop;
    sc.scrollTop = s0 + frac;
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    const stuck = Math.abs(sc.scrollTop - (s0 + frac)) < 0.02;
    let top = el.getBoundingClientRect().top;
    if (stuck && Math.abs(top - Math.round(top)) < 0.01) return { top: top, how: "scroll", from: before };
    sc.scrollTop = s0;
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    const card = el.closest(".card") || el;
    const had = parseFloat(getComputedStyle(card).marginTop) || 0;
    card.style.marginTop = (had - frac) + "px";
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))));
    top = el.getBoundingClientRect().top;
    return { top: top, how: "margin", from: before };
  });
  console.log("       top after the nudge " + moved.top.toFixed(3) + (moved.how === "already" ? "" : ", " + moved.how));
  return moved.top;
}

/* The list lays out lazily, so one scroll can land short: bring the marked slab to the middle again until it is
   wholly in the window and its box has held still for ten frames. */
async function settle(pg) {
  const inView = await pg.evaluate(async () => {
    const el = document.querySelector("[data-rim-probe]");
    if (!el) return false;
    for (let go = 0; go < 8; go++) {
      el.scrollIntoView({ block: "center" });
      let last = "", same = 0;
      while (same < 10) {
        await new Promise(r => requestAnimationFrame(r));
        const q = el.getBoundingClientRect(), now = q.left + "," + q.top;
        same = now === last ? same + 1 : 0;
        last = now;
      }
      const q = el.getBoundingClientRect();
      if (q.top > 60 && q.bottom < innerHeight - 40) return true;
    }
    return false;
  });
  if (!inView) throw new Error("the macro never came wholly into the window");
}

/* captureBeyondViewport is off because a clipped shot that resizes the page moves a lazily laid list
   under the very rectangle it was asked for.

   Edge-row brightness, 1:1: the red channel of the border row at D px along the top, and of the border
   column at D px down the left side, each less the resting level read at the left edge's middle. Ratios 1 and 2
   sit the box on a whole CSS pixel first, and the read says if the top was not one. */
async function lift(pg) {
  await settle(pg);
  await sitWhole(pg);
  const r = await pg.evaluate(() => {
    const el = document.querySelector("[data-rim-probe]");
    const q = el.getBoundingClientRect();
    return { x: q.left, y: q.top, w: q.width, h: q.height };
  });
  const x0 = Math.round(r.x), y0 = Math.round(r.y);
  const png = await pg.screenshot({ clip: { x: x0 - 2, y: y0 - 2, width: Math.round(r.w) + 4, height: Math.round(r.h) + 4 }, captureBeyondViewport: false, encoding: "base64" });
  const read = await pg.evaluate(async (b64, h, w, d) => {
    const img = new Image();
    img.src = "data:image/png;base64," + b64;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = img.width; c.height = img.height;
    const g = c.getContext("2d");
    g.drawImage(img, 0, 0);
    const px = (x, y) => g.getImageData(x, y, 1, 1).data[0];
    const W = Math.round(w), H = Math.round(h);
    return { top: px(2 + d, 2), side: px(2, 2 + d), rest: px(2, 2 + Math.round(h / 2)),
             peak: Math.max(px(2 + 10, 2), px(2 + 20, 2), px(2 + 30, 2)),
             far: px(2 + 120, 2), mid: px(2 + Math.round(w / 2), 2),
             bot: px(W + 1 - d, H + 1), bside: px(W + 1, H + 1 - d),
             tr: px(W + 1 - d, 2), bl: px(2 + d, H + 1) };
  }, png, r.h, r.w, D);
  const L = k => read[k] - read.rest;
  return { top: L("top"), side: L("side"), rest: read.rest, peak: L("peak"), far: L("far"), mid: L("mid"),
           bot: L("bot"), bside: L("bside"), tr: L("tr"), bl: L("bl"),
           whole: Math.abs(r.x - x0) < 0.01 && Math.abs(r.y - y0) < 0.01, h: r.h, y: r.y };
}

/* The rows across the top edge and the bottom edge of the probe macro at the device's own pixels: the whole window is
   photographed (no clip to round), the edge rows are the box's rounded top and bottom, and at three places along each
   the red channel is read from outside to inside (top) and inside to outside (bottom). The card's own level inside is
   the rest; the page outside is darker than it, so only brightness above the rest counts. A row is one CSS pixel of
   the line: the device rows at or above half the line's own peak, and the two device pixels of a 1px border at a
   ratio of 2 share one. The width is that light over the peak, in CSS pixels. Light below half the peak is not the
   line, so dividing the whole window by the peak is not a width. */
async function edgeRows(pg, ratio, onGrid) {
  await settle(pg);
  if (onGrid) await sitWhole(pg);
  const r = await pg.evaluate(() => {
    const q = document.querySelector("[data-rim-probe]").getBoundingClientRect();
    return { t: q.top, b: q.bottom, l: q.left, r: q.right };
  });
  const png = await pg.screenshot({ captureBeyondViewport: false, encoding: "base64" });
  return pg.evaluate(async (b64, r, d, dist) => {
    const img = new Image();
    img.src = "data:image/png;base64," + b64;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = img.width; c.height = img.height;
    const g = c.getContext("2d");
    g.drawImage(img, 0, 0);
    const px = (x, y) => g.getImageData(x, y, 1, 1).data[0];
    const topRow = Math.round(r.t * d), botRow = Math.round(r.b * d) - 1, span = Math.ceil(2 * d) + 2;
    const xs = [Math.round((r.l + dist) * d), Math.round((r.l + r.r) / 2 * d), Math.round((r.r - dist) * d)];
    const read = (x, y0, dy) => {
      const a = [];
      for (let i = -span; i <= span; i++) a.push(px(x, y0 + dy * i));   /* i < 0 is outside the card, i >= 0 inside */
      const rest = a[a.length - 1];
      const e = a.map(v => Math.max(0, v - rest));
      const peak = Math.max(...e);
      const on = [];
      for (let i = 0; i < e.length; i++) if (e[i] > 0 && e[i] >= peak / 2) on.push(i);
      const css = new Set(on.map(i => Math.floor((y0 + dy * (i - span)) / d)));
      const sum = on.reduce((p, i) => p + e[i], 0);
      return { peak, rows: css.size, width: sum / Math.max(peak, 1) / d };
    };
    return { ratio: d, top: xs.map(x => read(x, topRow, 1)), bot: xs.map(x => read(x, botRow, -1)) };
  }, png, r, ratio, D);
}
const edgeLine = e => "top rows " + e.top.map(x => x.rows).join("/") + " widths " + e.top.map(x => x.width.toFixed(2)).join("/")
  + ", bottom rows " + e.bot.map(x => x.rows).join("/") + " widths " + e.bot.map(x => x.width.toFixed(2)).join("/") + " (CSS px, ends and middle)";
/* One row at the top and one at the bottom, both as wide as each other, at every place read. */
const sameRows = e => e.top.every((t, i) => t.peak >= 30 && e.bot[i].peak >= 30 && t.rows === e.bot[i].rows && t.rows === 1
  && Math.abs(t.width - e.bot[i].width) <= 0.1);
/* The previous ring is seen apart when any place has a different number of rows or a width gap past two tenths. */
const seenApart = e => e.top.some((t, i) => t.rows !== e.bot[i].rows || Math.abs(t.width - e.bot[i].width) > 0.2);

/* A launch of its own at a real device pixel ratio, the page booted the way the main read is.
   "masked" photographs the real ring and then the masked ring, on the slab whose edge at this ratio is nearest a half pixel.
   "real" photographs the real ring only, on the slab chosen by that same rule at 1.25, which is the control's slab. */
async function atRatio(ratio, mode) {
  const RUN2 = E.runFolder("catalogV2", "sampleV2");
  let b2;
  try {
    b2 = await puppeteer.launch({ executablePath: E.browserPath("chrome"), headless: true, defaultViewport: null,
      args: ["--hide-scrollbars", "--force-device-scale-factor=" + ratio, "--window-size=1500,950"], protocolTimeout: 120000 });
    const q = await b2.newPage();
    q.on("dialog", d => d.accept());
    await RUN2.seed(q);
    await bootAndDismiss(q, RUN2.url);
    await q.addStyleTag({ content: FOOT_FULL });
    await setTheme(q, "dark");
    const packed = await loneSlabs(q);
    const pickAt = mode === "real" ? 1.25 : ratio;
    const best = splitSlab(packed.placed, pickAt);
    if (!best) throw new Error("no lone slab wholly in the window at ratio " + ratio);
    console.log("       ratio " + ratio + ", " + packed.placed.length + " lone slabs wholly in the window (" + packed.seen + " centred), pick at "
      + pickAt + ": " + best.h + " px, " + best.which + " fractional part " + best.frac.toFixed(3) + " (distance " + best.dist.toFixed(3) + ")");
    await markSlab(q, best.ord);
    const dpr = await q.evaluate(() => devicePixelRatio);
    const now = await edgeRows(q, dpr, mode === "real");
    const photo = await q.evaluate(() => {
      const r = document.querySelector("[data-rim-probe]").getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, h: r.height };
    });
    const photoFrac = fracPart(photo[best.which], pickAt);
    console.log("       ratio " + ratio + " photographed " + Math.round(photo.h) + " px, " + best.which + " times " + pickAt
      + " fractional part " + photoFrac.toFixed(3));
    let old = null;
    if (mode !== "real") {
      await q.addStyleTag({ content: MASKED });
      await setTheme(q, "dark");
      old = await edgeRows(q, dpr, false);
    }
    return { dpr, now, old, best, photoFrac, photoH: photo.h };
  } finally {
    try { if (b2) await b2.close(); } catch (x) {}
    RUN2.drop();
  }
}

/* The other raised surfaces. Each is opened, then read: the ring's pseudo and the shadow, and the bottom edge's right end
   (30 px in) less the row 9 px inside it, at 1:1 in the page's own pixels. The reads are named by the surface. */
const OLD_BEVEL = "inset 0 1px 0 rgba(255,255,255,.16),inset 0 -1px 0 rgba(0,0,0,.38),inset 1px 0 0 rgba(255,255,255,.05)";
/* The ring is one gradient wherever it is drawn, so making it transparent hides it on every surface at once and leaves
   each surface's own border line; the bevel goes back on the two that had one. */
const OLD_LOOK = ":root:not([data-theme=light]){--rim:linear-gradient(transparent,transparent)!important}"
  + ":root:not([data-theme=light]) .facts-panel,:root:not([data-theme=light]) .pills-slot.pills-overflow .pills{--bevel:" + OLD_BEVEL + "!important}";
/* Name, the surface, and where its ring is painted: on the surface's own border (no third entry), or on a host's pseudo. */
const RAISED = [["menu", "#settingsMenu"], ["facts", "#factsPanel"], ["pills", "#pills", "#pillsSlot", "::after"], ["peek", "#intentRail"]];

/* A click passes through the ring: the centre of a leaf inside the surface must resolve to something inside it. A ring that
   takes pointer events lands the point on the surface itself, since a pseudo-element's box answers for its element. */
const hitThrough = (pg, sel) => pg.evaluate(sel => {
  const inView = e => { const q = e.getBoundingClientRect(); return q.width > 0 && q.height > 0 && q.left >= 0 && q.top >= 0 && q.right <= innerWidth && q.bottom <= innerHeight; };
  const el = [...document.querySelectorAll(sel)].find(inView);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  const child = [...el.querySelectorAll("*")].find(c => {
    if (c.children.length || getComputedStyle(c).pointerEvents === "none") return false;
    const q = c.getBoundingClientRect(), x = q.left + q.width / 2, y = q.top + q.height / 2;
    return q.width >= 6 && q.height >= 6 && x > r.left && x < r.right && y > r.top && y < r.bottom && x < innerWidth && y < innerHeight;
  });
  if (!child) return { ok: false, child: "no leaf to aim at", hit: "-" };
  const q = child.getBoundingClientRect(), hit = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2);
  return { ok: !!hit && hit !== el && el.contains(hit), child: child.tagName.toLowerCase(),
           hit: hit ? hit.tagName.toLowerCase() + (hit === el ? " (the surface itself)" : "") : "nothing" };
}, sel);

const surfaceRead = (pg, sel, host, pseudo) => pg.evaluate(async (sel, host, pseudo) => {
  const el = document.querySelector(sel);
  if (!el) return null;
  const at = host ? document.querySelector(host) : el;
  if (!at) return null;
  const a = getComputedStyle(at, pseudo || null), q = el.getBoundingClientRect();
  const painted = pseudo ? a.content !== "none" && a.content !== "normal" && +a.opacity > 0.5 : /border-area/.test(a.backgroundClip);
  return { rim: painted, bg: a.backgroundImage, clip: a.backgroundClip,
           shadow: getComputedStyle(el).boxShadow, x: q.left, y: q.top, w: q.width, h: q.height };
}, sel, host || null, pseudo || null);

async function surfaceLift(pg, r) {
  const png = await pg.screenshot({ captureBeyondViewport: false, encoding: "base64" });
  return pg.evaluate(async (b64, r, d) => {
    const img = new Image();
    img.src = "data:image/png;base64," + b64;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = img.width; c.height = img.height;
    const g = c.getContext("2d");
    g.drawImage(img, 0, 0);
    const px = (x, y) => g.getImageData(x, y, 1, 1).data[0];
    /* A box that is not on the pixel grid ends between two rows, so the ring is the brightest of the last three. */
    const x = Math.round(r.x + r.w) - d, y = Math.round(r.y + r.h) - 1;
    return Math.max(px(x, y), px(x, y - 1), px(x, y - 2)) - px(x, y - 9);
  }, png, r, D);
}

/* Open one surface, read it, put it away. The peek needs a window too narrow to dock the panel, and the pill bar one too narrow
   to hold the categories in two rows: a bar that does not overflow has no opened state to ring. */
async function openAndRead(pg, name, sel, lift, host, pseudo) {
  if (name === "menu") { await pg.click("#settingsBtn"); await sleep(900); }
  else if (name === "facts") { await pg.click("#factsBtn"); await sleep(900); }
  else if (name === "pills") {
    await pg.setViewport({ width: 1100, height: 950, deviceScaleFactor: 1 }); await sleep(1200);
    const b = await pg.evaluate(() => { const q = document.getElementById("pills").getBoundingClientRect(); return { x: q.left + 40, y: q.top + 10 }; });
    await pg.mouse.move(b.x, b.y); await sleep(1400);
  } else if (name === "peek") {
    await pg.setViewport({ width: 760, height: 900, deviceScaleFactor: 1 }); await sleep(1200);
    await pg.mouse.move(2, 400); await sleep(1400);
  }
  const r = await surfaceRead(pg, sel, host, pseudo);
  if (r && lift) { r.hit = await hitThrough(pg, sel); r.lift = await surfaceLift(pg, r); }
  if (name === "menu") await pg.keyboard.press("Escape");
  else if (name === "facts") await pg.evaluate(() => { const b = document.getElementById("factsBtn"); if (b.getAttribute("aria-expanded") === "true") b.click(); });
  else if (name === "pills") { await pg.mouse.move(700, 700); await pg.setViewport({ width: 1500, height: 950, deviceScaleFactor: 1 }); }
  else if (name === "peek") { await pg.mouse.move(700, 700); await pg.setViewport({ width: 1500, height: 950, deviceScaleFactor: 1 }); }
  await sleep(900);
  return r;
}

async function surfaces() {
  const RUN3 = E.runFolder("catalogV2", "sampleV2");
  let b3;
  try {
    b3 = await puppeteer.launch({ executablePath: E.browserPath("chrome"), headless: true, args: ["--hide-scrollbars"], protocolTimeout: 120000 });
    const q = await b3.newPage();
    await q.setViewport({ width: 1500, height: 950, deviceScaleFactor: 1 });
    q.on("dialog", d => d.accept());
    await RUN3.seed(q);
    await bootAndDismiss(q, RUN3.url);
    const out = { dark: {}, old: {}, light: {}, small: [] };
    await setTheme(q, "dark");
    for (const [n, sel, host, pseudo] of RAISED) out.dark[n] = await openAndRead(q, n, sel, true, host, pseudo);
    out.small = (await q.evaluate(() => [".pill", ".btn", "#addCardFab", "#toast", ".seg button"].map(s => {
      const el = [...document.querySelectorAll(s)].find(e => e.offsetWidth > 0) || document.querySelector(s);
      const a = el && getComputedStyle(el, "::after");
      return { s, rim: !!a && a.content !== "none" && a.content !== "normal", bg: a ? a.backgroundImage : "" };
    }))).map(x => ({ s: x.s, rim: x.rim && hasRim(x.bg) }));
    await q.addStyleTag({ content: OLD_LOOK });
    await setTheme(q, "dark");
    for (const [n, sel, host, pseudo] of RAISED) out.old[n] = await openAndRead(q, n, sel, true, host, pseudo);
    await setTheme(q, "light");
    for (const [n, sel, host, pseudo] of RAISED) out.light[n] = await openAndRead(q, n, sel, false, host, pseudo);
    return out;
  } finally {
    try { if (b3) await b3.close(); } catch (x) {}
    RUN3.drop();
  }
}
const liftLine = o => RAISED.map(([n]) => n + " " + (o[n] ? o[n].lift + " [" + Math.round(o[n].x) + "," + Math.round(o[n].y) + " " + Math.round(o[n].w) + "x" + Math.round(o[n].h) + "]" : "none")).join(", ");

/* The thickness reads: each edge's dimmer end against its brighter. The foot over the top end for end is printed only,
   since the falling gradient's foot is judged by footHeld below. (Before: --rim-foot set it at a fifth of the top, the
   bottom-right against the top-left and the bottom-left against the top-right, and the leg held it between 15 and 25 per cent.) */
/* Moved to the falling gradient: the foot is read below the side's level, not as a fraction of the top (before: between
   15 and 25 per cent of the top, end for end). */
const FOOT_LOW = 4, FOOT_HIGH = 20, TOP_LOW = 20;
const ends = m => ({
  topRatio: Math.min(m.top, m.tr) / Math.max(m.top, m.tr, 1),
  botRatio: Math.min(m.bot, m.bl) / Math.max(m.bot, m.bl, 1),
  footNear: m.bot / Math.max(m.top, 1), footFar: m.bl / Math.max(m.tr, 1) });
const footHeld = (e, m) => m.top >= TOP_LOW && m.tr >= TOP_LOW && -m.bot >= FOOT_LOW && -m.bot <= FOOT_HIGH && -m.bl >= FOOT_LOW && -m.bl <= FOOT_HIGH;
const endsLine = (m, e) => "top " + m.top + " and " + m.tr + " (ratio " + e.topRatio.toFixed(2) + "), bottom " + m.bot + " and " + m.bl
  + " (ratio " + e.botRatio.toFixed(2) + "), the foot over the top, end for end (negative where the foot is under the side's level) " + e.footNear.toFixed(2) + " and " + e.footFar.toFixed(2);
const liftLog = (label, m) => console.log("       " + label + ", " + D + " px from the corner, less the edge at rest (" + m.rest + "): top " + m.top + ", side " + m.side
  + ", peak (best of 10, 20, 30 px) " + m.peak + ", top at 120 px " + m.far + ", top at the middle " + m.mid
  + ", bottom " + m.bot + ", right side " + m.bside + ", macro " + Math.round(m.h) + " px high, top edge " + m.y.toFixed(3) + ", grid " + m.whole);
const slabVerdict = (ms, pred) => ms.length === 3
  ? ms.map(m => Math.round(m.h) + " px " + (pred(m) ? "held" : "red")).join(", ")
  : "no three slabs";
const pairVerdict = (darks, others, pred) => (darks.length === 3 && others.length === 3)
  ? darks.map((m, i) => Math.round(m.h) + " px " + (pred(m, others[i]) ? "held" : "red")).join(", ")
  : "no three slabs";
async function readMarked(pg, three, label) {
  const out = [];
  for (const s of three) {
    await markSlab(pg, s.ord);
    const m = await lift(pg);
    out.push(m);
    liftLog(label + ", slab " + Math.round(m.h) + " px", m);
  }
  return out;
}

/* THE GROUP BORDERS. The rim also lies over the hairline of each group surface the Settings-built pages draw (dark only):
   Settings' groups (.sx-card, the .sx-tri and .sc-card forms with it) and the account panel (.sgn-top), Maintenance's groups
   (.mt-sec) and Health tiles (.mt-h), and Library's ROLE suggestions (.lw-ct, .lw-wheel). A card that draws no edge today (an
   invisible wrapper, as on the Settings pages of rows as tiles) gets none, so the read is "the rim is painted exactly where an
   edge is drawn": a border, or the inset ring of the "All settings" group. The rim is the computed background holding the
   falling gradient (RIM_SER), on the surface itself or on its ::after. One launch walks the pages in dark, then again with the
   rim hidden (the control), then in light. */
const GROUP_SEL = ".sx-card,.sgn-top,.mt-sec,.mt-h,.lw-ct,.lw-wheel";
/* [screen the menu opens, the section button's attribute, the section]: Settings by data-sx, Library by data-lm, Maintenance by data-mt. */
const GROUP_PAGES = [["settings", "data-sx", "all"], ["settings", "data-sx", "appearance"], ["settings", "data-sx", "keys"],
  ["settings", "data-sx", "account"], ["manage", "data-lm", "who"], ["maint", "data-mt", "health"], ["maint", "data-mt", "engine"]];
const groupRead = (pg, rimSer) => pg.evaluate(ser => {
  const out = [];
  for (const e of document.querySelectorAll(".sx-card,.sgn-top,.mt-sec,.mt-h,.lw-ct,.lw-wheel")) {
    const q = e.getBoundingClientRect();
    if (q.width < 4 || q.height < 4) continue;
    let hidden = false;
    for (let p = e; p; p = p.parentElement) { const c = getComputedStyle(p); if (c.display === "none" || c.visibility === "hidden") { hidden = true; break; } }
    if (hidden) continue;
    const cs = getComputedStyle(e), af = getComputedStyle(e, "::after");
    out.push({ kind: e.classList.contains("sx-card") ? "sx-card" : [...e.classList].find(c => /^(sgn-top|mt-sec|mt-h|lw-ct|lw-wheel)$/.test(c)),
      edge: parseFloat(cs.borderTopWidth) > 0 || /inset/.test(cs.boxShadow) && cs.boxShadow !== "none",
      rim: cs.backgroundImage.includes(ser) || af.backgroundImage.includes(ser), bg: cs.backgroundImage, shadow: cs.boxShadow, ring: /inset/.test(cs.boxShadow) });
  }
  return out;
}, rimSer);
async function groupPages(pg, theme, extra) {
  const res = {};
  await setTheme(pg, theme);
  if (extra) await pg.addStyleTag({ content: extra });
  for (const [screen, attr, sec] of GROUP_PAGES) {
    if (screen === "maint") {
      await pg.keyboard.down("Control"); await pg.keyboard.down("Shift"); await pg.keyboard.press("KeyM"); await pg.keyboard.up("Shift"); await pg.keyboard.up("Control");
    } else {
      await pg.evaluate(() => document.getElementById("settingsBtn").click()); await sleep(500);
      await pg.evaluate(a => document.querySelector('#settingsMenu [data-act="' + a + '"]').click(), screen);
    }
    await sleep(1600);
    await pg.evaluate((a, s) => { const e = document.querySelector('.sx-sec[' + a + '="' + s + '"]'); if (e) e.click(); }, attr, sec);
    await sleep(1200);
    res[screen + "/" + sec] = await groupRead(pg, RIM_SER);
    if (screen === "manage" && theme === "dark" && !extra) {
      const hov = await pg.evaluate(async () => {
        const e = document.querySelector(".lw-ct"); if (!e) return null;
        const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      });
      if (hov) { await pg.mouse.move(hov.x, hov.y); await sleep(500); res.hover = await pg.evaluate(() => getComputedStyle(document.querySelector(".lw-ct:hover") || document.body).backgroundImage); await pg.mouse.move(2, 2); }
    }
  }
  return res;
}
async function groups() {
  const RUN4 = E.runFolder("catalogV2", "sampleV2");
  let b4;
  try {
    b4 = await puppeteer.launch({ executablePath: E.browserPath("chrome"), headless: true, args: ["--hide-scrollbars"], protocolTimeout: 120000 });
    const q = await b4.newPage();
    await q.setViewport({ width: 1280, height: 820, deviceScaleFactor: 1 });
    q.on("dialog", d => d.accept());
    await RUN4.seed(q);
    await bootAndDismiss(q, RUN4.url);
    const dark = await groupPages(q, "dark", "");
    const hidden = await groupPages(q, "dark", ":root:not([data-theme=light]){--rim:linear-gradient(transparent,transparent)!important}");
    const light = await groupPages(q, "light", "");
    return { dark, hidden, light };
  } finally {
    try { if (b4) await b4.close(); } catch (x) {}
    RUN4.drop();
  }
}
const groupAll = r => Object.entries(r).filter(([k]) => k !== "hover").flatMap(([, v]) => v);
/* The rim is painted exactly where an edge is drawn: every card with an edge carries it, every one without carries none. */
const groupExact = rows => rows.length > 0 && rows.every(x => x.rim === x.edge);
const groupKind = (rows, k) => rows.filter(x => x.kind === k);

(async () => {
  const RUN = E.runFolder("catalogV2", "sampleV2");
  try {
    b = await puppeteer.launch({ executablePath: E.browserPath("chrome"), headless: true, args: ["--hide-scrollbars"], protocolTimeout: 120000 });
    const p = await b.newPage();
    await p.setViewport({ width: 1500, height: 950, deviceScaleFactor: 1 });
    p.on("dialog", d => d.accept());
    p.on("pageerror", e => errs.push("pageerror: " + String(e.message || e)));
    p.on("console", m => { if (m.type() === "error" && !/ERR_FILE_NOT_FOUND/.test(m.text())) errs.push("console: " + m.text().slice(0, 160)); });
    await RUN.seed(p);
    await bootAndDismiss(p, RUN.url);
    console.log("  engine/etiuda.html sha256 " + RUN.engineSha.slice(0, 12) + ", " + await p.evaluate(() => document.querySelectorAll(".txt").length) + " macros");

    await setTheme(p, "dark");
    RIM_SER = await serialise(p);
    const dk = await styles(p, ".txt");
    check(dk.length >= 10 && dk.every(s => s.rim && s.pos === "absolute" && hasRim(s.bg)),
      "9gr1 dark: every macro (" + dk.length + ") paints the rim, the falling gradient on a ring (before: two radial catches on a ring)");
    check(dk.length >= 10 && dk.every(s => s.shadow === OFF),
      "9gr2 dark: the macro's bevel is off wherever the rim is on");

    const hitMacro = await hitThrough(p, ".txt");
    const rail = (await styles(p, "#intentRail"))[0];
    check(!!rail && !rail.rim && rail.shadow === "none",
      "9gr3 dark: the docked intent rail stands on the ground, a column with no rim, bevel or lift (the peek's ring is 9gr16)");

    /* Settings and About are screens now, so the rim is read on a dialog that still opens as a modal: the new card's editor,
       opened by the add button. */
    await p.evaluate(() => document.getElementById("addCardFab").click());
    await p.waitForSelector(".modal:not([hidden]) .modal-card", { visible: true, timeout: 10000 }).catch(() => {});
    await sleep(600);
    const dlg = await p.evaluate(() => {
      const card = document.querySelector(".modal:not([hidden]) .modal-card");
      if (!card) return null;
      const a = getComputedStyle(card);
      return { rim: /border-area/.test(a.backgroundClip), bg: a.backgroundImage,
               w: card.offsetWidth, h: card.offsetHeight };
    });
    const hitDialog = await hitThrough(p, ".modal:not([hidden]) .modal-card");
    await p.keyboard.press("Escape");
    await p.waitForFunction(() => !document.querySelector(".modal:not([hidden])"), { timeout: 10000 }).catch(() => {});
    await sleep(600);
    check(!!dlg && dlg.rim && hasRim(dlg.bg) && dlg.w > 200 && dlg.h > 100,
      "9gr4 dark: a dialog, open (" + (dlg && dlg.w) + " x " + (dlg && dlg.h) + "), paints the rim on its own border (the falling gradient; before: two radial catches)");

    const packed = await loneSlabs(p);
    const three = threeSlabs(packed);
    console.log("       lone slabs in the first column, at least 70 px, wholly in the window after centring: "
      + packed.placed.length + " of " + packed.seen + "; other columns " + packed.otherCol + ", tallest there " + packed.otherTall + " px");
    console.log("       picks, shortest, lower median, tallest: " + (three ? three.map(s => s.h + " px (top " + s.top.toFixed(3) + ")").join(", ") : "fewer than three"));
    let darks = [];
    if (three) darks = await readMarked(p, three, "dark");
    for (const m of darks) console.log("       the line's ends, slab " + Math.round(m.h) + " px, brightness above rest: " + endsLine(m, ends(m)));
    const mine = darks[1] || { top: 0, side: 1, peak: 0 };
    /* Moved to the falling gradient: the reads are less the left edge's middle, which it lights at .07, so the top (.22)
       reads +30, the side at 30 px down the same level (0 to 2), and the foot (.04) under it (-9). */
    const pred5 = m => m.whole && m.h >= 70 && m.top >= 20 && m.top >= 4 * Math.max(m.side, 1);   /* before: top >= 50, and four times the side */
    const pred10 = m => m.bot <= -4 && Math.abs(m.bside) <= 4 && m.far >= 20 && m.mid >= 20;   /* before: bottom >= 8 and four times its side, 120 px >= 10, middle >= 4 */
    const pred12 = m => { const e = ends(m); return m.whole && e.topRatio >= 0.6 && Math.abs(m.bot - m.bl) <= 3; };   /* before: the bottom's ends held 60 per cent of each other too */
    const pred13 = m => m.whole && footHeld(ends(m), m);
    check(darks.length === 3 && darks.every(pred5),
      "9gr5 dark: along the top the rim is at least 20 above the side's level and at least four times its brightness down the side, at " + D + " px, on " + slabVerdict(darks, pred5)
      + " (before: at least 50 and four times the side)");
    check(darks.length === 3 && darks.every(pred10),
      "9gr10 dark: the foot is under the side's level (at least 4 below it), the side at the foot holds that level, and the line holds along the top (120 px, middle, at least 20 above it), on " + slabVerdict(darks, pred10)
      + " (before: the bottom's right lit, at least 8, and its side dark, 120 px at least 10 and the middle at least 4)");
    check(darks.length === 3 && darks.every(pred12),
      "9gr12 dark: along the top the dimmer end holds at least 60 per cent of the brighter, and the foot's two ends read within 3 of each other, so the line is the same left and right, on " + slabVerdict(darks, pred12)
      + " (before: the dimmer end held 60 per cent of the brighter along the bottom too)");
    check(darks.length === 3 && darks.every(pred13),
      "9gr13 dark: the light falls, the top at least 20 above the side's level and the foot 4 to 20 below it, at both ends, on " + slabVerdict(darks, pred13)
      + " (before: the foot line was the top line at a fifth, end for end, between 15 and 25 per cent of it)");

    await p.addStyleTag({ content: ":root:not([data-theme=light]){--rim:" + PASS1 + "!important}" });
    await setTheme(p, "dark");
    let pass1 = null;
    if (three) {
      await markSlab(p, three[1].ord);
      pass1 = await lift(p);
      console.log("       dark with the first pass's gradient (bdf6120), slab " + Math.round(pass1.h) + " px: top " + pass1.top + ", side " + pass1.side + ", peak " + pass1.peak);
    }
    check(!!pass1 && pass1.peak > 100 && mine.peak <= 0.75 * pass1.peak && mine.peak >= 20,
      "9gr11 dark: the peak (" + mine.peak + ") is quieter than the first pass's (" + (pass1 ? pass1.peak : "none") + "), at most three quarters of it, and still a line (at least 20; before: at least a quarter of the first pass's)");
    await p.addStyleTag({ content: ":root:not([data-theme=light]){--rim:" + ROUND + "!important}" });
    await setTheme(p, "dark");
    const rounds = three ? await readMarked(p, three, "dark with the first draft's 240 x 96 catch") : [];
    const predGR5 = (mine, round) => round.top > 0 && mine.top / Math.max(mine.side, 1) >= 1.5 * (round.top / Math.max(round.side, 1));
    check(darks.length === 3 && rounds.length === 3 && darks.every((m, i) => predGR5(m, rounds[i])),
      "9GR5 control: the first draft's round catch gives a ratio at most two thirds of the tilted one's, on " + pairVerdict(darks, rounds, predGR5));

    await p.addStyleTag({ content: ":root:not([data-theme=light]){--rim:" + PASS2 + "!important}" });
    await setTheme(p, "dark");
    const pass2s = three ? await readMarked(p, three, "dark with the previous pass's gradient (9e44127)") : [];
    for (const m of pass2s) console.log("       previous pass, slab " + Math.round(m.h) + " px: " + endsLine(m, ends(m)));
    const predGR12 = (mine, pass2) => {
      const e2 = ends(pass2);
      return e2.topRatio < 0.5 && e2.botRatio < 0.5 && !footHeld(e2, pass2) && footHeld(ends(mine), mine);
    };
    check(darks.length === 3 && pass2s.length === 3 && darks.every((m, i) => predGR12(m, pass2s[i])),
      "9GR12 control: the previous pass's gradient fails both reads (ends under half, a foot not under the side's level), so they can tell it from this one, on " + pairVerdict(darks, pass2s, predGR12));

    const f125 = await atRatio(1.25, "masked");
    const f1 = await atRatio(1, "real");
    const f2 = await atRatio(2, "real");
    console.log("       ratio " + f125.dpr + ", this ring: " + edgeLine(f125.now));
    console.log("       ratio " + f125.dpr + ", the masked ring (eacc361): " + edgeLine(f125.old));
    console.log("       ratio " + f1.dpr + ", this ring: " + edgeLine(f1.now));
    console.log("       ratio " + f2.dpr + ", this ring: " + edgeLine(f2.now));
    check(f125.dpr === 1.25 && sameRows(f125.now) && f1.dpr === 1 && sameRows(f1.now) && f2.dpr === 2 && sameRows(f2.now),
      "9gr14 dark at a device pixel ratio of 1.25, the foot at the top's strength for the read: the top and the bottom line are one row each, as wide as each other (within 0.1 px) at both ends and the middle, on the "
      + Math.round(f125.photoH) + " px slab (fractional part " + f125.photoFrac.toFixed(3) + "), and at ratios 1 (" + Math.round(f1.photoH) + " px) and 2 (" + Math.round(f2.photoH) + " px)");
    check(f125.dpr === 1.25 && seenApart(f125.old),
      "9GR14 control at 1.25: the masked ring of eacc361 reads the top and the bottom apart, so the read can tell it from this one, on the "
      + Math.round(f125.photoH) + " px slab whose " + f125.best.which + " times 1.25 has fractional part " + f125.photoFrac.toFixed(3));
    const f150 = await atRatio(1.5, "masked");
    console.log("       ratio " + f150.dpr + ", this ring: " + edgeLine(f150.now));
    console.log("       ratio " + f150.dpr + ", the masked ring (eacc361): " + edgeLine(f150.old));
    check(f150.dpr === 1.5 && sameRows(f150.now),
      "9gr15 dark at a device pixel ratio of 1.5, the foot at the top's strength for the read: the top and the bottom line are one row each, as wide as each other (within 0.1 px) at both ends and the middle, on the "
      + Math.round(f150.photoH) + " px slab");
    check(f150.dpr === 1.5 && seenApart(f150.old),
      "9GR15 control at 1.5: the masked ring of eacc361 reads the top and the bottom apart, so the read can tell it from this one, on the "
      + Math.round(f150.photoH) + " px slab whose " + f150.best.which + " times 1.5 has fractional part " + f150.photoFrac.toFixed(3));

    const sf = await surfaces();
    const names = RAISED.map(([n]) => n);
    console.log("       dark, the bottom edge's right end less the row 9 px inside: " + liftLine(sf.dark));
    console.log("       dark with the old look injected (ring hidden, bevel back): " + liftLine(sf.old));
    check(names.every(n => sf.dark[n] && sf.dark[n].rim && hasRim(sf.dark[n].bg)
        && !/255, 255, 255, 0\.16\) 0px 1px 0px 0px inset/.test(sf.dark[n].shadow)),
      "9gr16 dark: the menu, Quick facts, the opened pill bar and the peeking scenario panel each paint the ring (the falling gradient; before: two radial catches), and the bevel's bright top line is off");
    /* Moved to the falling gradient, whose foot is .04 (the old foot was a fifth of a .2 catch): the four read 18 to 21. */
    check(names.every(n => sf.dark[n] && sf.dark[n].lift >= 15),
      "9gr17 dark: at the right end of the bottom edge of each of those four the rim's quieter foot lifts the row at least 15 above the row 9 px inside it (before: at least 20)");
    check(names.every(n => sf.old[n] && sf.old[n].lift < 15) && names.every(n => sf.dark[n] && sf.old[n] && sf.dark[n].lift - sf.old[n].lift >= 6),
      "9GR17 control: with the ring hidden and the old bevel back the same read is under 15 on each, at least 6 below this one's, so it can tell the old look from the new (before: under 20 and 12 below)");
    check(names.every(n => sf.light[n] && !sf.light[n].rim) && sf.light.facts && /255, 255, 255\)/.test(sf.light.facts.shadow),
      "9gr18 light: none of the four paints the ring, and Quick facts keeps its bevel");
    check(sf.small.length === 5 && sf.small.every(x => !x.rim),
      "9gr19 dark: a pill, a button, the add button, the toast and a switch's button paint no ring (" + sf.small.map(x => x.s).join(" ") + ")");
    const hits = [["a macro", hitMacro], ["a dialog", hitDialog], ...RAISED.map(([n]) => [n, sf.dark[n] && sf.dark[n].hit])];
    check(hits.every(([, h]) => h && h.ok),
      "9gr20 dark: the centre of a leaf inside each rimmed surface resolves inside it, so a click passes through the ring ("
      + hits.map(([n, h]) => n + ": " + (h ? h.child + " to " + h.hit : "not found")).join(", ") + ")");

    const gr = await groups();
    const gd = groupAll(gr.dark), gh = groupAll(gr.hidden), gl = groupAll(gr.light);
    const gset = rows => ["sx-card", "sgn-top", "mt-sec", "mt-h", "lw-ct", "lw-wheel"].map(k => k + " " + groupKind(rows, k).filter(x => x.rim).length + "/" + groupKind(rows, k).length).join(", ");
    console.log("       dark, group surfaces carrying the rim / seen (all seven pages): " + gset(gd));
    console.log("       dark, per page (cards seen): " + Object.entries(gr.dark).filter(([k]) => k !== "hover").map(([k, v]) => k + " " + v.length).join(", "));
    for (const x of groupKind(gd, "sx-card").filter(x => x.rim !== x.edge)) console.log("       sx-card edge " + x.edge + " rim " + x.rim + " bg " + String(x.bg).slice(0, 90));
    console.log("       dark with the rim hidden: " + gset(gh) + "; light: " + gset(gl));
    check(groupKind(gd, "sx-card").length >= 20 && groupKind(gd, "sx-card").some(x => !x.edge) && groupExact(groupKind(gd, "sx-card")),
      "9gr21 dark: Settings' groups paint the rim exactly where they draw an edge, a border or the inset ring, and an invisible wrapper none, on All settings, Appearance, Keys and Account ("
      + groupKind(gd, "sx-card").filter(x => x.rim).length + " of " + groupKind(gd, "sx-card").length + " cards)");
    check(groupKind(gd, "sgn-top").length >= 1 && groupKind(gd, "sgn-top").every(x => x.rim),
      "9gr22 dark: the account panel (.sgn-top) paints the rim (" + groupKind(gd, "sgn-top").length + ")");
    check(groupKind(gd, "mt-sec").length >= 2 && groupKind(gd, "mt-sec").every(x => x.rim) && groupKind(gd, "mt-h").length >= 2 && groupKind(gd, "mt-h").every(x => x.rim),
      "9gr23 dark: Maintenance's groups (.mt-sec, " + groupKind(gd, "mt-sec").length + ") and the Health tiles (.mt-h, " + groupKind(gd, "mt-h").length + ") paint the rim");
    check(groupKind(gd, "lw-ct").length >= 1 && groupKind(gd, "lw-ct").every(x => x.rim) && groupKind(gd, "lw-wheel").length >= 1 && groupKind(gd, "lw-wheel").every(x => x.rim)
        && /rgb\(58, 64, 72\)/.test(gr.dark.hover || ""),
      "9gr24 dark: ROLE suggestions' cards (.lw-ct, " + groupKind(gd, "lw-ct").length + ") and wheel (.lw-wheel, " + groupKind(gd, "lw-wheel").length + ") paint the rim, and a hovered card keeps the stronger hairline under it");
    /* MOVED: the floors are 36 and the Health tiles 2, the quiet desk drawing only Catalog and Saving. Was: 40 surfaces and at least 6 Health tiles,
       when a tile with nothing to report was drawn too. */
    check(gl.length >= 36 && gl.every(x => !x.rim),
      "9gr25 light: none of the " + gl.length + " group surfaces paints the rim");
    /* In light the same surfaces carry the reply's own soft shadow (0 1px 2px at .05, --card-shadow), so a group's edge reads as a reply's:
       exactly where an edge is drawn (an invisible wrapper none), and the "All settings" group keeps its inset ring beside it. */
    const SOFT = /rgba\(15, 23, 42, 0\.05\) 0px 1px 2px 0px/;
    const gsoft = x => x.edge === SOFT.test(x.shadow) && (!x.ring || /inset/.test(x.shadow) && SOFT.test(x.shadow));
    check(gl.length >= 36 && gl.every(gsoft) && gl.filter(x => x.edge).length >= 30,
      "9gr26 light: every group surface that draws an edge carries the reply's soft shadow, the inset ring kept beside it on the Settings group, and an invisible wrapper none ("
      + gl.filter(x => x.edge && SOFT.test(x.shadow)).length + " of " + gl.filter(x => x.edge).length + " edges)");
    check(gh.length >= 36 && gh.every(x => !x.rim) && gd.length === gh.length,
      "9GR21 control: with the rim hidden the same reads find it on none of the " + gh.length + " surfaces, so 9gr21 to 9gr24 can tell a rim from none");
    await setTheme(p, "light");
    const lt = await styles(p, ".txt");
    const lrail = (await styles(p, "#intentRail"))[0];
    check(lt.length >= 10 && lt.every(s => !s.rim && s.shadow !== OFF) && !!lrail && !lrail.rim && lrail.shadow === "none",
      "9gr6 light: no macro paints the rim and their bevel and lift stand as before; the docked rail paints neither");
    let lit = { top: 99, side: 99 };
    if (three) { await markSlab(p, three[1].ord); lit = await lift(p); }
    console.log("       light: top " + lit.top + ", side " + lit.side);
    check(lit.top < 10 && lit.side < 10,
      "9gr7 light: no lift along the top or the side, the read that saw " + mine.top + " in dark");
    await setTheme(p, "dark");
    check(errs.length === 0, "9gr8 the page raised no errors" + (errs.length ? " - " + errs.join(" | ") : ""));
    reachedEnd = true;
  } catch (e) {
    check(false, "9gr9 the run reached its end - " + String(e && e.stack || e).slice(0, 300));
  } finally {
    try { if (b) await b.close(); } catch (x) {}
    RUN.drop();
  }
  const declared = checks === EXPECTED;
  console.log("  " + (checks - fails) + "/" + checks + " checks passed" + (declared ? "" : ", NOT the declared " + EXPECTED));
  if (!reachedEnd || !declared) { console.log("  SUITE DID NOT COMPLETE"); process.exitCode = E.NO_VERDICT; return; }
  process.exitCode = E.exitOf(fails);
})();
