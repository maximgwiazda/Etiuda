/* Smoke run - the acceptance test. test.js guards invariants; this drives the interface, because
 * every bug the 2026-09 audit found was one nothing drove: dots under a fade, pinned rows
 * displaced by a drag, an eraser that left the panel stale. It boots engine/etiuda.html in a run
 * folder outside this tree with the fixtures beside it, collects every page and console error
 * from the first byte, and walks: every menu action, the tour, both interface languages, both
 * themes and glass off, the breakpoints for horizontal overflow and the cut-text rule, the intent
 * panel (pick, pin, wheel, drag, clear), the fields' fades, Quick facts, the search box's exits,
 * the three dialogs' folds and the editor's Save, the tab strip, and the public first run: a
 * folder holding nothing but the engine and the sample, in a fresh context.
 *
 *   ETIUDA_FIXTURES=<folder> node tests/smoke.js            Chrome
 *   ETIUDA_FIXTURES=<folder> node tests/smoke.js firefox    Firefox
 *
 * Exit code is the number of failed checks, capped at 63 (E.exitOf), so a caller can gate on it - and 78 where the run
 * produced no verdict at all, which is a different fact and reads as one. See tests/README.md.
 * Everything happens in the browser's own temporary profile: nothing here touches the desk's
 * storage. The browser is closed in a finally - an orphaned headless browser wedges the Claude
 * app (see the rulebook). */
"use strict";
const puppeteer = require("puppeteer-core");
const path = require("path");
const fs = require("fs");
const os = require("os");
const zlib = require("zlib");
const E = require("./engine.js");
const { seatPage } = require("./seat-page.js");
const CH = require("./catalog-host.js");
const MOTION = require("./motion.js");
const TW = require("./tour-walk.js");
const BADGE = require("./badge-room.js");
const sleep = ms => new Promise(r => setTimeout(r, ms));
/* Two screenshots of one strip differ where a pixel moves by more than one level of one channel: the same state photographed
   twice can drift by one level in a 1 px column. Only 8-bit RGB or RGBA is read; anything else throws, so it cannot pass unread. */
const pngPixels = b64 => {
  const buf = Buffer.from(b64, "base64"), idat = []; let at = 8, w = 0, h = 0, bpp = 0;
  while (at < buf.length) {
    const n = buf.readUInt32BE(at), t = buf.toString("latin1", at + 4, at + 8);
    if (t === "IHDR") {
      w = buf.readUInt32BE(at + 8); h = buf.readUInt32BE(at + 12);
      if (buf[at + 16] !== 8 || (buf[at + 17] !== 2 && buf[at + 17] !== 6) || buf[at + 20] !== 0) throw new Error("png: not 8-bit RGB or RGBA, or interlaced");
      bpp = buf[at + 17] === 6 ? 4 : 3;
    }
    if (t === "IDAT") idat.push(buf.subarray(at + 8, at + 8 + n));
    at += 12 + n;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat)), stride = w * bpp, out = Buffer.alloc(stride * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? out[y * stride + x - bpp] : 0, b = y ? out[(y - 1) * stride + x] : 0,
        c = x >= bpp && y ? out[(y - 1) * stride + x - bpp] : 0;
      let p = 0;
      if (f === 1) p = a; else if (f === 2) p = b; else if (f === 3) p = (a + b) >> 1;
      else if (f === 4) { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); p = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      else if (f !== 0) throw new Error("png: filter " + f);
      out[y * stride + x] = (raw[y * (stride + 1) + 1 + x] + p) & 255;
    }
  }
  return { w: w, h: h, px: out };
};
const pngDiffers = (a, b) => {
  if (a === b) return false;
  const A = pngPixels(a), B = pngPixels(b);
  if (A.w !== B.w || A.h !== B.h) return true;
  for (let i = 0; i < A.px.length; i++) if (Math.abs(A.px[i] - B.px[i]) > 1) return true;
  return false;
};
const WHICH = (process.argv[2] || "chrome").toLowerCase();
/* THE DECLARED NUMBER OF CHECKS, and why a tally is not a verdict without one. A section that
   throws takes the rest of its checks with it, the catch writes one FAIL, and the line at the
   foot reads "159/160 checks passed" - a number that looks like a result and is really a
   different suite. That happened on 2026-09-14 and the tell was the total, 160 where 163 was
   normal, which nothing in this file was watching. It is watched now: the run says so when the
   count is not the declared one, in either direction, and exits without a verdict. The remedy
   for a legitimate change is this one line, written deliberately.
   Chrome only. Firefox has never been counted here and a number nobody measured is worse than
   no number, so that run says out loud that it has none. */
/* 308 since ArrowUp during a shortcut recording is named fixed, the row stays open and
   nothing is stored (one check);
   303 since a pointer move off the list is judged to hand the keyboard's deck back (one check);
   302 since an address form picked through the override is shown, saved and read back after
   a reload (three checks); 299 since a macro's text keeps out from under its badge (four checks and its clean) and the
   dot field's extent (two checks and its clean); 291 since About closes on the trademark notice
   (two checks and its clean); 288 since the theme
   crossfades (two checks and its clean); 285 since a copy lays only the wash over its block and
   greens only that block's spine, a card's title has the row while its controls wait, the
   scrollbar's thumb is opaque, every theme has one blue, an idle tab's dot is the band's ink, and
   Maintenance fits its window unscrolled; 278 was the tour's walk by its acts. */
const EXPECTED = { chrome: 310 };
/* Hook coverage, board 341, opt-in and inert without the variable. The one-way valve's slots are
   CALLED and never imported, so no graph of import statements can say one was ever exercised.
   wireHooks freezes the object as its last act, so a driver that stands in front of
   Object.freeze is the one place every slot can be wrapped with a counter without a line of
   src/ changing. Read by tools/split-guard/hooks-coverage.mjs, which owns the verdict. */
const HOOKCOV = process.env.ETIUDA_HOOK_COVERAGE || "";
const hookCov = { wrapped: [], hits: {} };
const hookInject = () => {
  const real = Object.freeze;
  /* Carried across a reload in window.name, which is the one thing on a page that survives a
     same-tab navigation, is synchronous to write, and no line of this engine reads: measured
     2026-09-14, loading a catalog ends in location.reload(), the empty-catalog screen calls
     sampleReady eight times before it, and both a fresh-document counter and a pagehide flush
     through an exposed function reported zero - the flush never arrived, because the binding
     call is delivered asynchronously and the document was already gone. */
  const CARRY = "__etiudaHookHits=";
  let seed = Object.create(null);
  try {
    const at = window.name.indexOf(CARRY);
    if (at >= 0) seed = JSON.parse(window.name.slice(at + CARRY.length)) || Object.create(null);
  } catch (x) {}
  window.__hookHits = Object.assign(Object.create(null), seed);
  window.__hookWrapped = [];
  addEventListener("beforeunload", () => { try { window.name = CARRY + JSON.stringify(window.__hookHits); } catch (x) {} });
  Object.freeze = function (o) {
    if (o && typeof o === "object" && Object.getPrototypeOf(o) === null && !window.__hookWrapped.length) {
      const keys = Object.keys(o);
      if (keys.length >= 10 && keys.every(k => typeof o[k] === "function")) {
        for (const k of keys) {
          const f = o[k];
          o[k] = function () { window.__hookHits[k] = (window.__hookHits[k] || 0) + 1; return f.apply(this, arguments); };
        }
        window.__hookWrapped = keys;
      }
    }
    return real(o);
  };
};
/* Every page that settle() waits on carries the timer watch from its first byte. */
const watchTimers = pg => pg.evaluateOnNewDocument(timerWatch, TIMER_DUE_MS, QUIET_FRAMES);
const hookInstall = async pg => {
  await watchTimers(pg);
  if (HOOKCOV) await pg.evaluateOnNewDocument(hookInject);
};
const hookMerge = got => {
  if (!got) return;
  for (const k of got.wrapped) if (hookCov.wrapped.indexOf(k) < 0) hookCov.wrapped.push(k);
  for (const k of Object.keys(got.hits)) hookCov.hits[k] = (hookCov.hits[k] || 0) + got.hits[k];
};
/* Drained from every page BEFORE it is closed: the public first run happens in its own browser
   context, closed inside its own finally, and a context closed is a document nobody read. */
const hookDrain = async (target, label) => {
  if (!HOOKCOV || !target) return;
  let pages = 0, names = 0, why = "";
  try {
    for (const pg of await target.pages()) {
      pages++;
      const got = await pg.evaluate(() => ({ wrapped: window.__hookWrapped || [], hits: Object.assign({}, window.__hookHits) })).catch(x => { why = String(x && x.message || x).slice(0, 60); return null; });
      if (got) { names += Object.keys(got.hits).length; hookMerge(got); }
    }
  } catch (x) { why = String(x && x.message || x).slice(0, 60); }
  /* A drain that silently drains nothing is the vacuous ok this whole leg exists to refuse, so
     it says what it got every time. */
  console.log("  hook coverage drained " + label + ": " + pages + " page(s), " + names + " slot name(s)" + (why ? " - " + why : ""));
};

/* Resolved before the browser starts, so a missing fixture costs nothing and is refused where
   the reason is still obvious. The run folder is the engine's only workable shape: it loads its
   catalog as a sibling, and no catalog may sit beside engine/etiuda.html in a public tree. */
const RUN = E.runFolder("catalogV2", "sampleV2");
const ENGINE = RUN.url;
const EXE = { chrome: () => E.browserPath("chrome"), firefox: () => E.browserPath("firefox") };

/* ---- ONE BOOT AND DISMISS, ON CONDITIONS, board item 630 -------------------------------------
 *
 * The dance that gets a fresh page from `goto` to a drawn catalog - take the offer to load the
 * sibling, skip the tour, press Escape, wait for cards - was written twice in this file: once
 * for the main page with four sleeps in it, and once inside the 571 helper, which 573 moved onto
 * conditions. Two copies of a dance drift, and the copy with the sleeps is the one that flakes
 * on a slow desk: 2.4 s after load, 1.9 s per offer, 0.5 s per skip, 0.8 s after Escape are a
 * guess at how fast this machine is.
 *
 * `waitForFunction` polls INSIDE the page, so each wait ends at the first moment its condition
 * holds. A timeout is recorded rather than thrown - the caller decides whether a thing that did
 * not arrive is a failure, and one of them, the catalog offer on a page that may never raise it,
 * is not - and every name that timed out travels back to the caller, so a slow desk reddens with
 * a sentence rather than reading a half-drawn page.
 *
 * The interactions after boot wait on settle(), below, which names each wait.
 */
const until = async (pg, fn, what, late, ms) => {
  try { await pg.waitForFunction(fn, { timeout: ms || 20000, polling: 100 }); return true; }
  catch (e) { late.push(what); return false; }
};

/* ---- WAITING FOR A WIDTH, ON A CONDITION, board item 630 -------------------------------------
 *
 * THE WAITS THAT FOLLOW A setViewport, two of them inside loops, over eleven breakpoints and over
 * a sweep from 620px down in steps of two.
 *
 * WHAT THE SLEEP WAS FOR. A viewport change raises one resize event, and src/main.js answers it
 * with one listener whose members are either cheap flags or requestAnimationFrame-debounced
 * geometry: the pill bar's two-line measure, the rail's top and dock threshold, the facts panel,
 * the tab labels, the cut-text scan. None of them is on a timer, so the settling is over in a
 * frame or two of the resize event - and 900 ms is not a measurement of that, it is a guess at
 * how fast this desk is, which is the definition of a flake on a slower one.
 *
 * THE CONDITION IS IN THREE PARTS, in order, and each is necessary:
 *   - the resize event was SEEN. The listener that counts it is installed by this file AFTER the
 *     engine's own, so same-phase order puts it second and a tick of the counter means the
 *     engine's listener has already run and scheduled its frames. Without this part, the two
 *     parts below are true of the page as it was BEFORE the resize, which is the whole family of
 *     conditions that are worse than the sleep they replaced.
 *   - the width the PAGE reports has moved, or is exactly the one asked for, since the driver's
 *     own promise resolves on the protocol's answer and not on the page's layout.
 *   - the GEOMETRY holds still: the rectangle of every element with an id, unchanged for six
 *     consecutive animation frames. SIX IS A MEASUREMENT AND NOT A HABIT, and the first attempt
 *     at this helper had it at two, which was wrong: sampling this engine's own frames after a
 *     resize, 1500px to 900px with the 258-card sample, the geometry differs at frames 13 to 19,
 *     then 21, 24, 27, 28, 32 to 35, 40, 41, 44, 45, 47 and 48, the last of them 316 ms in. The
 *     gaps INSIDE that are up to four quiet frames wide, so a loop that stopped at two quiet
 *     frames stopped at frame 30 and read a page with a third of its settling still to come.
 *     Six is four with margin, and 430px and 1500px settle by frames 17 and 18 respectively and
 *     are unaffected. THE SUITE CANNOT SEE THIS: with the wait removed altogether not one leg
 *     but this helper's own goes red, so the number is set by the measurement and there is no
 *     leg holding it. Re-measure it when the resize listener gains a member.
 *
 * THE CEILING IS THE SLEEP IT REPLACED, so no site here can be slower than it was, and a site
 * that does not settle inside its old budget is recorded BY NAME and asserted at the end of the
 * run. That check is what makes this a replacement rather than a hope: a condition that is wrong
 * in the never-settles direction reddens it, and a condition that is wrong in the ends-too-early
 * direction reddens the legs downstream, which is where the sleeps were load-bearing.
 */
/* Six consecutive unchanged frames, measured rather than picked; the note above says how. */
const QUIET_FRAMES = 6;
const VIEWPORT_WAITS = { n: 0, settled: 0, ms: 0, slept: 0, worst: 0, worstAt: "", out: [] };

/** setViewport, then wait for the page to have finished answering it. `cap` is the ceiling on
 *  the wait, in milliseconds. */
async function sized(pg, width, height, label, cap) {
  const budget = cap || 30000;
  const before = await pg.evaluate(() => {
    if (typeof window.__smokeResizeSeen !== "number") {
      window.__smokeResizeSeen = 0;
      addEventListener("resize", () => { window.__smokeResizeSeen++; }, { passive: true });
    }
    return { seen: window.__smokeResizeSeen, width: innerWidth };
  });
  const t0 = Date.now();
  await pg.setViewport({ width, height });
  /* A viewport set to the width it already has raises no resize event at all, so the counter is
     only required to move where the width did. */
  const r = await pg.evaluate(async (want, seenWas, widthWas, widthMoves, ms, quiet) => {
    const deadline = Date.now() + ms;
    const frame = () => new Promise(res => requestAnimationFrame(res));
    /* THE COUNTER IS THE SIGNAL and the width is the confirmation, not the other way round: a
       page with a classic scrollbar reports an innerWidth that is not the width the driver set,
       and a condition written on the equality alone would wait out its whole ceiling there and
       report a page that had in fact settled. So the width is asked to have MOVED, or to be
       exactly the one asked for, and the event is what says the engine has been told. */
    let sawResize = false;
    while (Date.now() <= deadline) {
      if ((!widthMoves || window.__smokeResizeSeen > seenWas)
          && (innerWidth === want || innerWidth !== widthWas || !widthMoves)) {
        sawResize = true;
        break;
      }
      await frame();
    }
    const shot = () => {
      const de = document.documentElement;
      let s = de.clientWidth + "x" + de.clientHeight + "/" + de.scrollWidth + "x" + de.scrollHeight;
      for (const el of document.querySelectorAll("[id]")) {
        const b = el.getBoundingClientRect();
        if (b.width || b.height) {
          s += "|" + el.id + " " + (b.x | 0) + "," + (b.y | 0) + "," + (b.width | 0) + "," + (b.height | 0);
        }
      }
      return s;
    };
    let last = null, same = 0, still = false, frames = 0;
    while (Date.now() <= deadline) {
      await frame();
      frames++;
      const now = shot();
      if (now === last) { if (++same >= quiet - 1) { still = true; break; } } else same = 0;
      last = now;
    }
    return { sawResize, still, frames };
  }, width, before.seen, before.width, before.width !== width, budget, QUIET_FRAMES);
  const ms = Date.now() - t0;
  VIEWPORT_WAITS.n++;
  VIEWPORT_WAITS.ms += ms;
  VIEWPORT_WAITS.slept += budget;
  if (r.sawResize && r.still) VIEWPORT_WAITS.settled++;
  else VIEWPORT_WAITS.out.push(label + " at " + width + "px"
    + (r.sawResize ? "" : ", the resize was never seen") + (r.still ? "" : ", the geometry never held still"));
  if (ms > VIEWPORT_WAITS.worst) { VIEWPORT_WAITS.worst = ms; VIEWPORT_WAITS.worstAt = label + " at " + width + "px"; }
  return ms;
}

/* THE PAGE HAS SETTLED when no timer it set for 1000 ms or less is due, no finite animation runs, and
   the geometry `sized` reads has held for QUIET_FRAMES frames; a longer timer is a lifetime, not an
   answer. The timers are watched from the first byte, so the act's own timer is counted already. */
const TIMER_DUE_MS = 1000;
const timerWatch = (dueMs, quietFrames) => {
  const due = new Map();
  const set = window.setTimeout, clear = window.clearTimeout, clearEvery = window.clearInterval;
  window.setTimeout = function (fn, ms) {
    const d = Number(ms) || 0;
    if (typeof fn !== "function" || d > dueMs) return set.apply(window, arguments);
    const rest = Array.prototype.slice.call(arguments, 2);
    const id = set.call(window, function () { due.delete(id); return fn.apply(this, rest); }, ms);
    due.set(id, d);
    return id;
  };
  /* The two clears share one pool of ids, so either takes a timer off the list. */
  window.clearTimeout = function (id) { due.delete(id); return clear.call(window, id); };
  window.clearInterval = function (id) { due.delete(id); return clearEvery.call(window, id); };
  const moving = () => document.getAnimations().filter(a => a.playState === "running" && a.effect
    && isFinite(a.effect.getComputedTiming().endTime)).length;
  const shot = () => {
    const de = document.documentElement;
    let s = de.clientWidth + "x" + de.clientHeight + "/" + de.scrollWidth + "x" + de.scrollHeight;
    for (const el of document.querySelectorAll("[id]")) {
      const b = el.getBoundingClientRect();
      if (b.width || b.height) s += "|" + el.id + " " + (b.x | 0) + "," + (b.y | 0) + "," + (b.width | 0) + "," + (b.height | 0);
    }
    return s;
  };
  /* A wait made inside the page names itself, and settle() carries its outcome into the record. */
  window.__smokeIn = [];
  window.__smokeSettle = async (ms, label) => {
    const deadline = performance.now() + ms, t0 = performance.now();
    const frame = () => new Promise(r => requestAnimationFrame(r));
    let last = null, same = 0, r = null;
    while (performance.now() <= deadline) {
      await frame();
      const now = shot();
      if (!due.size && !moving() && now === last) { if (++same >= quietFrames - 1) { r = { ok: true, ms: Math.round(performance.now() - t0) }; break; } }
      else same = 0;
      last = now;
    }
    if (!r) r = { ok: false, ms: Math.round(performance.now() - t0), due: Array.from(due.values()), moving: moving(), still: same };
    if (label) window.__smokeIn.push(Object.assign({ label: label }, r));
    return r;
  };
};
/* A wait that reaches its ceiling is recorded by name, with what was still due, and asserted with
   the viewport waits at the end of the run. */
const SETTLE_WAITS = { n: 0, settled: 0, ms: 0, worst: 0, worstAt: "", out: [] };
const SETTLE_CEILING_MS = 10000;
const NAVIGATED = /Execution context was destroyed|Cannot find context|detached Frame|Navigating frame was detached/i;

/** Wait until the page has finished answering the act just done. `label` names what is awaited.
 *  A navigation during the wait (an act that reloads) waits on the new document instead. */
async function settle(pg, label, cap) {
  const t0 = Date.now(), ceiling = cap || SETTLE_CEILING_MS;
  let r;
  for (;;) {
    r = await pg.evaluate(async ms => {
      if (!window.__smokeSettle) return { ok: false, none: true, inPage: [] };
      const got = await window.__smokeSettle(ms);
      return Object.assign(got, { inPage: window.__smokeIn.splice(0) });
    }, Math.max(1, ceiling - (Date.now() - t0))).catch(x => ({ ok: false, threw: String(x && x.message || x).slice(0, 80), inPage: [] }));
    if (!(r.threw && NAVIGATED.test(r.threw) && Date.now() - t0 < ceiling)) break;
    await pg.waitForFunction(() => document.readyState === "complete" && !!window.__smokeSettle, { timeout: Math.max(1, ceiling - (Date.now() - t0)), polling: 50 }).catch(() => {});
  }
  r.inPage.forEach(settled);
  settled(Object.assign(r, { label: label, ms: Date.now() - t0 }));
  return r.ok;
}
/** One wait's outcome into the record, made here or inside the page. */
function settled(r) {
  SETTLE_WAITS.n++;
  SETTLE_WAITS.ms += r.ms;
  if (r.ok) SETTLE_WAITS.settled++;
  else SETTLE_WAITS.out.push(r.label + (r.none ? ", no timer watch on this page" : r.threw ? ", " + r.threw
    : " (still due: timers " + JSON.stringify(r.due) + ", " + r.moving + " animation(s) running, " + r.still + " quiet frame(s))"));
  if (r.ms > SETTLE_WAITS.worst) { SETTLE_WAITS.worst = r.ms; SETTLE_WAITS.worstAt = r.label; }
}

const BOOT_OFFER = /^(load|yes|tak)([^a-z]|$)|load it|load the catalog|sample catalog|update/;
const BOOT_SKIP = /skip|not now|close|pomi/;

/** goto, through the offers and the tour, to a page with cards on it. Returns the names of the
 *  conditions that timed out, empty on a clean boot. */
async function bootAndDismiss(pg, url, label) {
  const late = [];
  await seatPage(pg);
  await pg.goto(url, { waitUntil: "load", timeout: 90000 });
  await require("./launch-wait.js").waitLaunchGone(pg, { who: "tests/smoke.js bootAndDismiss " + label });
  /* The page is up when it has drawn something: the cards, the offer to load the sibling
     catalog, or a first run's tour, which the offer waits behind. Whichever comes first ends the
     wait. */
  await until(pg, () => document.querySelectorAll(".card").length > 0
    || !!document.querySelector("#eCatalogOffer")
    || [...document.querySelectorAll("#tourRoot button")].some(x => x.offsetWidth > 0),
    label + ": cards, the catalog offer or the tour", late, 30000);
  /* Returns the text of the button it pressed, so the wait after it can name that button and
     not its family. Only inside `scope`: the empty desk's own "load a catalog" would answer the
     offer's words, and "Not now" is the offer's as well as a skip. */
  const clickVisible = (rx, scope) => pg.evaluate((r, sc) => {
    const el = [...document.querySelectorAll(sc + " button")].filter(x => x.offsetWidth > 0)
      .find(x => new RegExp(r, "i").test(x.textContent));
    if (!el) return null;
    const was = el.textContent.replace(/\s+/g, " ").trim();
    el.click();
    return was;
  }, rx.source, scope);
  /* THE WAIT IS ON THE BUTTON THAT WAS PRESSED, not on every button that matches, and that
     distinction was measured rather than reasoned on 2026-09-20. The main page raises TWO offers
     at once - `#emptySample` "load a sample catalog" and `#ecYes` "Load catalog" - so a wait for
     the family to empty never ends after the first press, the loop broke, `#ecYes` was never
     pressed, and the run went on with the 29-card sample where the catalog has 258. Three legs
     downstream went red and the boot's own sentence said WAITED OUT: the catalog offer to close.
     The 571 lab raises one offer, which is why the copy this helper came from was right there and
     wrong here. Text rather than the element: `#ecYes` stays and changes its own words. */
  const goneText = (rx, was) => pg.waitForFunction((r, t) => ![...document.querySelectorAll("button")]
    .filter(x => x.offsetWidth > 0)
    .some(x => new RegExp(r, "i").test(x.textContent)
               && x.textContent.replace(/\s+/g, " ").trim() === t),
    { timeout: 20000, polling: 100 }, rx.source, was);
  /* Each press is followed by the disappearance of the words it pressed, which is the event the
     old 1.9 s was standing in for. The loop bound stays: an offer that reappears for ever is a
     fault and not something to wait on. */
  for (const step of [{ rx: BOOT_SKIP, n: 1, what: "the first run's tour to close", scope: "#tourRoot" },
                      { rx: BOOT_OFFER, n: 4, what: "the catalog offer to close", scope: "#eCatalogOffer",
                        wait: 2500 },
                      { rx: BOOT_SKIP, n: 3, what: "the tour to close", scope: "#tourRoot" }]) {
    /* The offer a first run holds back rises as the tour is skipped, a moment after it. */
    if (step.wait) await pg.waitForSelector(step.scope, { timeout: step.wait }).catch(() => {});
    for (let i = 0; i < step.n; i++) {
      const was = await clickVisible(step.rx, step.scope);
      if (was === null) break;
      let gone = true;
      await goneText(step.rx, was).catch(() => { gone = false; });
      if (!gone) { late.push(label + ": " + step.what + " (" + JSON.stringify(was) + ")"); break; }
    }
  }
  await pg.keyboard.press("Escape");
  /* The cards are the condition Escape was being given 0.8 s to produce. */
  await until(pg, () => document.querySelectorAll(".card").length > 0,
    label + ": the cards", late, 30000);
  return late;
}

/* The choice one card kept, read from the pack text the desk stores. `found` is false when
   that card has no override. A switch stored off is returned as it was stored. */
function addressKept(packText, cardId) {
  let pack = null;
  try { pack = JSON.parse(String(packText == null ? "" : packText)); }
  catch (e) { return { read: false, found: false, why: "unreadable", addressPl: "", addressEn: "", paxOwn: null }; }
  const ov = pack && pack.overrides && typeof pack.overrides === "object" ? pack.overrides[cardId] : null;
  if (!ov || typeof ov !== "object") {
    return { read: true, found: false, why: "no override", addressPl: "", addressEn: "", paxOwn: null };
  }
  return {
    read: true, found: true, why: "",
    addressPl: ov.addressPl == null ? "" : String(ov.addressPl),
    addressEn: ov.addressEn == null ? "" : String(ov.addressEn),
    paxOwn: ov.paxOwn == null ? null : ov.paxOwn
  };
}
/* The form this leg picks: Pani or Pan with the first name, and nothing in the other language.
   A switch stored off keeps that form from applying, so it is not held. */
function addressChoiceHeld(kept) {
  return !!(kept && kept.found && kept.addressPl === "titleFirst" && kept.addressEn === ""
    && !(kept.paxOwn != null && !+kept.paxOwn));
}
/* Which of the three the leg reports, in the order a person meets them. */
function addressLegBroke(shown, saved, back) {
  const broke = [];
  if (!shown) broke.push("picking a form does not change what the desk shows");
  if (!saved) broke.push("the choice is not saved where the desk keeps it");
  if (!back) broke.push("it is not read back after a reload");
  return broke;
}
/* Where {PAX} sits among the marks of one block: how many tokens stand before it, or -1. */
function paxMarkIndex(block) {
  const text = String(block == null ? "" : block);
  const at = text.indexOf("{PAX}");
  if (at < 0) return -1;
  const before = text.slice(0, at).match(/\{[A-Z][A-Z0-9]*/g);
  return before ? before.length : 0;
}
/* address-kept:end */

let b; let fails = 0; let checks = 0; let reachedEnd = false;
const errs = [];
const check = (ok, what) => { checks++; console.log((ok ? "  ok   " : "  FAIL ") + what); if (!ok) fails++; };
const t0 = Date.now();

(async () => {
  b = await puppeteer.launch(WHICH === "firefox"
    ? { browser: "firefox", executablePath: EXE.firefox(), headless: true, protocolTimeout: 300000 }
    : { executablePath: EXE.chrome(), headless: true, args: ["--hide-scrollbars"], protocolTimeout: 300000 });
  const p = await b.newPage();
  await p.setViewport({ width: 1500, height: 950 });
  p.on("dialog", d => d.accept());
  p.on("pageerror", e => errs.push("pageerror: " + String(e.message || e)));
  p.on("console", m => { if (m.type() === "error" && !/ERR_FILE_NOT_FOUND/.test(m.text())) errs.push("console: " + m.text().slice(0, 160)); });
  await hookInstall(p);
  const since = () => { const n = errs.length; return () => errs.slice(n); };
  const clean = (e, what) => check(e().length === 0, what + " without errors" + (e().length ? " - " + e().join(" | ") : ""));

  /* Boot and adoption. */
  let e = since();
  await RUN.seed(p);
  const bootLate = await bootAndDismiss(p, ENGINE, "the main page");
  console.log(WHICH.toUpperCase() + "  " + ENGINE);
  console.log("  engine/etiuda.html sha256 " + RUN.engineSha + (RUN.engineSha === RUN.copySha ? "" : "  COPY DIFFERS: " + RUN.copySha));
  const boot = await p.evaluate(() => ({ v: typeof E_VERSION === "string" ? E_VERSION : null, cards: document.querySelectorAll(".card").length,
    rows: document.querySelectorAll("#intentRailList .rail-item").length, pills: document.querySelectorAll("#pills .pill").length }));
  /* A name that timed out is carried into the sentence rather than into a check of its own: a
     boot that did not finish reddens here already, and this says which wait it was. */
  check(!!boot.v, "engine " + boot.v + " booted"
    + (bootLate.length ? " - WAITED OUT: " + bootLate.join("; ")
                       : ", waited onto the screen by conditions and none timed out"));
  check(boot.cards > 0 && boot.rows > 0 && boot.pills > 0, "catalog on screen: " + boot.cards + " cards, " + boot.rows + " intents, " + boot.pills + " pills");
  clean(e, "boot and adoption");

  /* WHAT BOOT DOES ONCE THE SCREEN EXISTS, which nothing else in either repository asked.
     src/modules/on-open.js has two exported functions and both are wiring, so no unit gate can
     reach it: on 2026-09-21 it was switched off completely and npm test, split-guard and this
     file all stayed green. Its one visible act is the cursor - the first copyable block carries
     the mark on open, so the arrow keys work before anything is clicked. Read as the element
     rather than as a count: "one block is marked" is true of the wrong block too. */
  const onOpen = await p.evaluate(() => {
    const marked = Array.prototype.slice.call(document.querySelectorAll("#list .txt.sel"));
    const first = document.querySelector("#list .card[data-id] .txt[data-v]");
    return { n: marked.length, onFirst: marked.length === 1 && marked[0] === first,
      where: marked.length === 1 ? String(marked[0].dataset.v) : "" };
  });
  check(onOpen.onFirst, "on open the mark sits on the first copyable block, so the arrows work at once"
    + " (" + onOpen.n + " marked" + (onOpen.where ? ", block " + onOpen.where : "") + ")");

  /* THE TOOLS ROW STANDS AT ONE HEIGHT, board 452, and the switcher is the one that sets it:
     read as four boxes rather than as a rule, because the rule is padding and what was wrong
     was the height it produced. Tops to half a pixel - three of the four are centred inside a
     wrapper of their own. */
  const toolsH = await p.evaluate(() => {
    const out = {};
    ["seg", "factsBtn", "theme", "settingsBtn"].forEach(id => {
      const r = document.getElementById(id).getBoundingClientRect();
      out[id] = [+r.height.toFixed(2), +r.top.toFixed(2)];
    });
    return out;
  });
  const hs = Object.keys(toolsH).map(k => toolsH[k][0]), tops = Object.keys(toolsH).map(k => toolsH[k][1]);
  check(hs.every(h => h === hs[0]) && Math.max.apply(null, tops) - Math.min.apply(null, tops) <= 0.5,
    "the band's tools stand at the language switcher's height: " + JSON.stringify(toolsH));

  /* KEYBOARD FOCUS WEARS THE HOVER LOOK, board 452, AND THE DESK'S ONE RING (2 px solid, the focus ring's
     rule: tests/desk-focus-ring.mjs), which a button at rest or under the pointer does not wear.
     Three reads of one button: at rest with the pointer away, under the pointer, and focused
     from the keyboard. The keyboard part is a key press before the focus() call, because
     Chromium decides :focus-visible from the last input it saw, and the element is asked
     whether it matches rather than trusted to. */
  const focusLook = async () => {
    const read = () => { const el = document.getElementById("theme"), c = getComputedStyle(el);
      return { bg: c.backgroundColor, ink: c.color, out: c.outlineStyle + " " + c.outlineWidth,
               fv: el.matches(":focus-visible") }; };
    const box = await p.evaluate(() => { const r = document.getElementById("theme").getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    await p.mouse.move(4, 940);
    await p.evaluate(() => { if (document.activeElement) document.activeElement.blur(); });
    await settle(p, "s1 evaluate(() => { if (document.activeElement) document.activeElement.b...");
    const rest = await p.evaluate(read);
    await p.mouse.move(box.x, box.y); await settle(p, "s2 mouse.move(box.x, box.y)");
    const hover = await p.evaluate(read);
    await p.mouse.move(4, 940); await settle(p, "s3 mouse.move(4, 940)");
    await p.keyboard.down("Shift"); await p.keyboard.up("Shift");
    await p.evaluate(() => document.getElementById("theme").focus());
    await settle(p, "s4 evaluate(() => document.getElementById('theme').focus())");
    const focus = await p.evaluate(read);
    await p.evaluate(() => { if (document.activeElement) document.activeElement.blur(); });
    return { rest, hover, focus };
  };
  const look = await focusLook();
  check(look.focus.fv && look.focus.bg === look.hover.bg && look.focus.ink === look.hover.ink
        && look.hover.bg !== look.rest.bg && look.focus.out === "solid 2px"
        && /^(none|hidden)/.test(look.rest.out) && /^(none|hidden)/.test(look.hover.out),
    "a button focused from the keyboard wears its hover look and the desk's ring, and no ring at rest or under the pointer: " + JSON.stringify(look));

  /* Every menu action once; the toggles a second time to put things back; the tour separately. */
  e = since();
  const acts = await p.evaluate(() => [...document.querySelectorAll("#settingsMenu [data-act]")].map(x => x.getAttribute("data-act")));
  const toggles = new Set(["rail", "pills"]);
  let opened = 0;
  for (const act of acts.filter(a => a !== "tour")) {
    await p.evaluate(a => { const x = document.querySelector('[data-act="' + a + '"]'); if (x) x.click(); }, act); await settle(p, "s5 evaluate(a => { const x = document.querySelector('[data-act='' + a +...");
    const modal = await p.evaluate(() => {
      const m = document.getElementById("modalCard");
      const dialog = !!(m && m.offsetParent);
      const tab = document.body.classList.contains("screen-on");
      return dialog || tab;
    });
    if (modal) opened++;
    await p.keyboard.press("Escape"); await settle(p, "s6 keyboard.press('Escape')");
    await p.evaluate(() => { if (screenOn) closeScreenTab(screenOn); });
    if (toggles.has(act)) { await p.evaluate(a => { const x = document.querySelector('[data-act="' + a + '"]'); if (x) x.click(); }, act); await settle(p, "s7 if (toggles.has(act)) { evaluate(a => { const x = document.querySelec..."); await p.keyboard.press("Escape"); await settle(p, "s8 keyboard.press('Escape')"); }
  }
  check(acts.length >= 6 && opened >= 2, acts.length + " menu actions exercised, " + opened + " opened a dialog");
  clean(e, "menu actions");

  /* The maintenance panel, which nothing above opens. It is not a menu item - the loop over
     [data-act] walks straight past it - and until 2026-09-13 no check in this file touched it:
     `grep -iE "mt-|maintenance"` over any smoke log returned nothing. Ctrl+Shift+M is the way in
     a person has, so it is the way in here.

     It earns its own checks for one reason. Every reading in the panel is wrapped in mtSafe,
     which turns any throw into the literal string "unavailable" and prints it in the cell.
     A reading that stops working therefore leaves a panel that is still readable, an app that
     still runs, and a suite that is still green - the same shape as the missing accessor of
     board item 258, and the reason that one went unseen twice.

     And this panel is the widest single reader of the module bridge in the app: mtReadings
     reaches five modules and about a dozen names the monolith still declares, in one pass and
     with no branch, so a name that stops crossing surfaces here before it surfaces anywhere a
     person would look.

     COUNTS AND VERDICTS ONLY. The readings name the catalog, its edition and its languages, and
     none of that text is read, printed or compared. The unavailable count is taken by asking
     the engine what its own word for it renders as in the current language and counting cells
     equal to that, so no wording is written down here either. */
  e = since();
  await p.keyboard.down("Control"); await p.keyboard.down("Shift");
  await p.keyboard.press("KeyM");
  await p.keyboard.up("Shift"); await p.keyboard.up("Control");
  await settle(p, "s9 keyboard.up('Shift'); keyboard.up('Control')");
  const mt = await p.evaluate(() => {
    const host = document.getElementById("screenHost");
    const grid = host && !host.hidden && host.querySelector(".mt-grid");
    if (!grid) return { open: false, secs: 0, rows: 0, unavailable: -1, blank: -1, present: [], gone: [], moved: false };
    const word = (typeof tc === "function") ? tc("maintenance", "unavailable") : "unavailable";
    const vals = [...grid.querySelectorAll(".mt-row .v")].map(x => (x.textContent || "").trim());
    return { open: true,
      secs: grid.querySelectorAll(".mt-sec").length,
      rows: vals.length,
      unavailable: vals.filter(v => v === word).length,
      blank: vals.filter(v => v === "-").length,
      present: ["mtCopy"].filter(id => !!document.getElementById(id)),
      gone: ["mtShortcuts", "mtClear"].filter(id => !!document.getElementById(id)),
      moved: !document.getElementById("mtMoved") };
  });
  /* Floors rather than the measured 7 and 38: a reading added on purpose must not fail a run,
     and a section or a whole block of readings going missing must. */
  check(mt.open && mt.secs >= 6 && mt.rows >= 30,
    "maintenance panel opens on Ctrl+Shift+M: " + mt.secs + " sections, " + mt.rows + " readings");
  /* The one that is the point. Zero, not a floor: mtSafe has exactly one way to print this. */
  check(mt.open && mt.unavailable === 0,
    "every maintenance reading answered: " + mt.unavailable + " unavailable, " + mt.blank + " blank");
  check(mt.present.join(",") === "mtCopy" && mt.gone.length === 0 && mt.moved,
    "the panel's copy is wired, and nothing in it points to where Reset and Clear local memory went: "
    + JSON.stringify({ present: mt.present, gone: mt.gone, moved: mt.moved }));
  /* At 1280 x 880 the panel still fits on one screen: the screen host's scroll height against
     its client height. At 959 x 586, which is a 1438 x 879 window
     at 150 per cent, the Maintenance tab is a page. Its own scroll container, the first
     ancestor of the last action whose overflow scrolls, is taken to the end, and that action
     sits inside the container's visible area. The panel rebuilds itself on a resize. */
  await sized(p, 1280, 880, "maintenance 1280x880");
  await settle(p, "s10 sized(p, 1280, 880, 'maintenance 1280x880')");
  const mtWide = await p.evaluate(() => {
    const host = document.getElementById("screenHost");
    return host && !host.hidden ? [innerWidth, innerHeight, host.scrollHeight, host.clientHeight] : null;
  });
  await sized(p, 959, 586, "maintenance 959x586");
  await settle(p, "s11 sized(p, 959, 586, 'maintenance 959x586')");
  const mtFloor = await p.evaluate(() => {
    const host = document.getElementById("screenHost");
    const page = host && !host.hidden ? host.querySelector(".mt-screen") : null;
    const last = page ? page.querySelector("#mtCopy") : null;
    if (!page || !last) return { ok: false, why: "no page" };
    let sc = last.parentElement;
    while (sc && sc !== document.documentElement) {
      const oy = getComputedStyle(sc).overflowY;
      if (oy === "auto" || oy === "scroll") break;
      sc = sc.parentElement;
    }
    if (!sc || sc === document.documentElement) {
      const w = last.getBoundingClientRect();
      return { ok: w.width > 0 && w.top >= 0 && w.bottom <= innerHeight && w.left >= 0 && w.right <= innerWidth, id: "window", btn: last.id,
        b: [Math.round(w.top), Math.round(w.bottom)], vis: [0, innerHeight] };
    }
    sc.scrollTop = sc.scrollHeight;
    const b = last.getBoundingClientRect();
    const r = sc.getBoundingClientRect();
    const st = getComputedStyle(sc);
    const top = r.top + (parseFloat(st.borderTopWidth) || 0);
    const left = r.left + (parseFloat(st.borderLeftWidth) || 0);
    const bottom = top + sc.clientHeight;
    const right = left + sc.clientWidth;
    const inside = b.width > 0 && b.height > 0 && b.top >= top - 1 && b.bottom <= bottom + 1
      && b.left >= left - 1 && b.right <= right + 1;
    return { ok: inside, id: sc.id || "", oy: st.overflowY,
      top: Math.round(sc.scrollTop), max: Math.round(sc.scrollHeight - sc.clientHeight),
      box: [innerWidth, innerHeight, sc.scrollHeight, sc.clientHeight],
      btn: last.id || "",
      b: [Math.round(b.top), Math.round(b.bottom)],
      vis: [Math.round(top), Math.round(bottom)] };
  });
  await sized(p, 1500, 950, "maintenance back");
  check(!!mtWide && mtWide[2] <= mtWide[3] + 1 && !!mtFloor && mtFloor.ok,
    "the maintenance panel fits at 1280 x 880 without scrolling, and at 959 x 586 its own scroll reaches the last action: "
    + JSON.stringify({ wide: mtWide, floor: mtFloor }));
  await p.evaluate(() => { const x = document.querySelector("#tabsBar .tab.on .tab-x"); if (x) x.click(); });
  await settle(p, "s12 evaluate(() => { const x = document.querySelector('#tabsBar .tab.on ....");
  clean(e, "the maintenance panel");

  /* THE TOUR, WALKED AS A PERSON WALKS IT, and watched through what a person sees.

     Next stands on every step but the load step, where it is held back (Maxim, 2026-09-28 22:20);
     a step that opens a window is left by the person's click or by Next, which opens the window for
     them (22:22); inside a window, Next closes it and Back closes it and returns to the step that
     opens it. The numbering is gone, and the tour stays restartable from the Menu. So this walk
     takes one of those ways on each step, with the mouse and the keyboard, at the place the step's
     ring is drawn, and takes each way at least once; tests/tour-walk.js holds one row per step, and
     tests/test.js holds those rows to the step table in tour.js, so the walk cannot drift from the
     tour it walks.

     IN A CONTEXT OF ITS OWN. The walk types the agent's name and opens and closes the card editor,
     Quick facts, the Library and Settings. Every later leg of this file reads the main page, so the
     walk runs on a desk of its own over the same run folder and catalog, and nothing it did
     survives it.

     The history this replaces, kept because it is why the overlay is what is read. Until
     2026-09-13 these lines read TOUR_STEPS and tourRunning off the page and checked the tour's own
     opinion that it had ended; against an engine whose endTour cleared the flag and skipped hiding
     the root, that check printed ok with the overlay still covering the viewport. So the end is
     read as the overlay's own geometry: #tourRoot is position:fixed, so display and width are what
     say. Where the tour stands is read from sessionStorage.eTourAt, which the tour writes so that a
     load's reload can resume it: a person-visible fact, since it is where the tour comes back.
     The counter, which this file read as two numbers until 2026-09-27, is asserted gone.

     BOARD 344. Opened from the Menu's item, not by calling the global startTour(): that item is
     the only thing in src/ that reaches hooks.startTour. Finish ends the tour from inside tour.js,
     and Escape inside the bubble ends it through header-menus.js, the only caller of
     hooks.endTour; both doors are driven below. */
  e = since();
  const tourShot = () => p.evaluate(() => {
    const r = document.getElementById("tourRoot");
    const w = r ? Math.round(r.getBoundingClientRect().width) : 0;
    return { up: !!(r && getComputedStyle(r).display !== "none" && w > 0), w, at: sessionStorage.getItem("eTourAt") };
  });
  const menuTour = pg => pg.evaluate(() => {
    const btn = document.getElementById("settingsBtn");
    if (btn) btn.click();
    const item = document.querySelector('#settingsMenu [data-act="tour"]');
    if (!item) return false;
    item.click();
    return true;
  });
  let walkCtx = null, walk = [], walkStart = null, walkEnd = null, walkLate = [];
  try {
    walkCtx = b.createBrowserContext ? await b.createBrowserContext() : await b.createIncognitoBrowserContext();
    const w = await walkCtx.newPage();
    await hookInstall(w);
    await w.setViewport({ width: 1500, height: 950 });
    w.on("dialog", d => d.accept());
    w.on("pageerror", x => errs.push("pageerror: " + String(x.message || x)));
    w.on("console", m => { if (m.type() === "error" && !/ERR_FILE_NOT_FOUND/.test(m.text())) errs.push("console: " + m.text().slice(0, 160)); });
    await RUN.seed(w);
    walkLate = await bootAndDismiss(w, ENGINE, "the tour's own desk");
    const opened = await menuTour(w);
    await w.waitForFunction(() => sessionStorage.getItem("eTourAt") === "name", { timeout: 30000, polling: 100 }).catch(() => {});
    walkStart = { opened, at: await TW.at(w) };
    walk = await TW.walkTour(w, { loaded: true });
    await settle(w, "s13 walk = TW.walkTour(w, { loaded: true })");
    walkEnd = await w.evaluate(TW.LOOK);
  } catch (x) {
    walkLate.push("the walk threw: " + String(x && x.message || x).slice(0, 160));
  } finally {
    await hookDrain(walkCtx, "the tour walk");
    if (walkCtx) await walkCtx.close().catch(() => {});
  }
  /* What the walk should meet: every row of the plan but the load, which only an empty desk shows, a
     step visited again where the walk went back from its window. */
  const planned = TW.route(true);
  const windowed = TW.PLAN.filter(r => r.inside).map(r => r.id);
  const walkedIds = walk.map(r => r.id);
  check(!!walkStart && walkStart.opened && walkStart.at === "name" && walk.length > 0 && walk[0].look.up
        && walk.every(r => !r.look.counter),
    "the tour opens from the Menu on its first step, and no step of it shows a counter: " + JSON.stringify({ start: walkStart,
      late: walkLate, counted: walk.filter(r => r.look.counter).map(r => r.id) }));
  /* "Next" should be present on all tour steps, greyed out only for "load catalog" (Maxim, 22:20),
     which a desk holding a catalog passes over. */
  const noNext = walk.filter(r => !r.look.next || r.look.held).map(r => r.id);
  check(walkedIds.join(",") === planned.join(",") && noNext.length === 0,
    "Next stands on every step and is held back on none of them: " + JSON.stringify(noNext) + ", over " + walk.length + " of " + planned.length + " steps");
  /* A step says what to do and points at it: the control the act uses answers a point inside the ring. */
  const missed = walk.filter(r => r.aims.some(a => !a.ok))
    .map(r => r.id + " " + r.aims.filter(a => !a.ok).map(a => a.sel + " (" + a.found + " matched)").join("; "));
  check(walk.length === planned.length && missed.length === 0,
    "every act was done at the step's ring, on a point the page answers with the control the step asks for"
    + (missed.length ? ": " + JSON.stringify(missed) : " (" + walk.reduce((n, r) => n + r.aims.length, 0) + " presses)"));
  /* Each step moving on the way its row takes, and by one step: the table's order, to the end. */
  const wrong = walk.filter(r => r.to !== r.want)
    .map(r => r.id + " went to " + r.to + ", wanted " + r.want + (r.asked ? ", with a question standing" : ""));
  check(walkedIds.join(",") === planned.join(",") && wrong.length === 0,
    "each click, Next and Back moves the tour on by one step, in the table's order, to the end"
    + (wrong.length ? ": " + JSON.stringify(wrong) : " (" + walk.length + " steps, " + Math.round(walk.reduce((n, r) => n + r.ms, 0) / 1000) + " s)"));
  /* A WINDOW OPENS BY THE PERSON'S CLICK OR BY NEXT (Maxim, 22:22), and the step inside it stands in
     front of it with Next and Back. No step outside a window is ever met with a window or Quick facts
     standing, so Next and Back closed every window they left. */
  const inside = walk.filter(r => windowed.indexOf(r.id) > -1);
  const badIn = inside.filter(r => !r.look.next || r.look.held || !r.look.back || r.look.z !== "240" || r.look.behind || !(r.look.window || r.look.facts || r.look.screen))
    .map(r => r.id + " " + JSON.stringify({ next: r.look.next, back: r.look.back, z: r.look.z, open: r.look.window || r.look.facts || r.look.screen }));
  const stood = walk.filter(r => windowed.indexOf(r.id) < 0 && (r.look.window || r.look.facts)).map(r => r.id);
  check(inside.map(r => r.id).join(",") === planned.filter(id => windowed.indexOf(id) > -1).join(",") && badIn.length === 0 && stood.length === 0,
    "each window opens by the click or by Next, and the tour goes into it, in front of it with Next and Back,"
    + " and leaves no window standing behind it: " + JSON.stringify({ inside: inside.map(r => r.id), badIn, stood }));
  /* The Menu: Next on the Menu step opens it and brings the Library step with the menu open and the
     bubble beside it, never over its rows; Back inside the Library closes it and stands on the Library
     step again; Next there opens the Library for the person; "then the same with Settings". */
  const lib = walk.find(r => r.id === "library"), libAgain = walk.find(r => r.id === "library" && r.visit === 2);
  const chain = ["menu", "library", "libraryIn", "libraryRail", "libraryList", "settings", "settingsIn", "settingsRail"].map(id => walk.filter(r => r.id === id))
    .every(rs => rs.length > 0 && rs.every(r => r.to === r.want));
  check(!!lib && lib.look.menu && lib.look.clear && !!libAgain && !libAgain.look.screen && chain,
    "the Menu step's Next brings the Library step with the menu open and the bubble clear of its rows, Back inside"
    + " the Library closes it onto that step, and Library and Settings each take the tour inside: "
    + JSON.stringify(lib ? { menu: lib.look.menu, clear: lib.look.clear, backClosed: !!libAgain && !libAgain.look.screen, chain } : null));
  const last = walk[walk.length - 1];
  check(!!walkEnd && !walkEnd.up && !!last && last.id === "done" && last.to === null,
    "and Finish on the last step takes the overlay off the screen, rather than only flagging the tour done");
  /* The second door out: Escape while the keyboard is in the bubble, from the Menu's route. The first
     step takes the keyboard for its name field, so that is where it is. */
  await menuTour(p); await settle(p, "s14 menuTour(p)");
  const tourAgain = await tourShot();
  await p.keyboard.press("Escape"); await settle(p, "s15 keyboard.press('Escape')");
  const tourEsc = await tourShot();
  check(tourAgain.up && tourAgain.at === "name" && !tourEsc.up, "Escape in the bubble takes the tour down again, opened from the"
    + " menu's own route (" + tourAgain.at + " up, " + tourEsc.w + "px after)");
  await p.keyboard.press("Escape"); await settle(p, "s16 keyboard.press('Escape')");
  /* THE PAGE STAYS USABLE UNDER THE TOUR (Maxim, 2026-09-26): nothing darkens it or holds its
     clicks, a click on it never takes the bubble down, and Escape outside the bubble is the page's.
     The search box is what is clicked, because a click there changes nothing another leg reads.
     A window opened over the page takes the bubble behind it, and closing the window brings the
     bubble back: read as the tour's own stacking against the dialogs' 200. */
  await menuTour(p); await settle(p, "s17 menuTour(p)");
  const under = await p.evaluate(() => {
    /* The first step's bubble hangs below the mark and may cover the box's left end, and the clear
       button and the placeholder sit on it too, so the point is the first one along the box, right to
       left, that the box itself answers. */
    const r = document.getElementById("intent").getBoundingClientRect(), y = Math.round(r.top + r.height / 2);
    for (let x = Math.round(r.right - 12); x > r.left; x -= 20) {
      const top = document.elementFromPoint(x, y);
      if (top && top.id === "intent") return { x, y, page: true };
    }
    return { x: 0, y: 0, page: false };
  });
  /* The two sleeps here are the window in which the bubble must NOT come down: an absence, kept as a length of time. */
  await p.mouse.click(under.x, under.y); await sleep(300);
  const took = await p.evaluate(() => document.activeElement && document.activeElement.id);
  await p.keyboard.press("Escape"); await sleep(400);
  const kept = await tourShot();
  await p.evaluate(() => { openCardEditor(null); });
  await settle(p, "s20 evaluate(() => { openCardEditor(null); })");
  const behind = await p.evaluate(() => ({ lib: !document.getElementById("modal").hidden,
    z: getComputedStyle(document.getElementById("tourRoot")).zIndex }));
  await p.evaluate(() => closeModal()); await settle(p, "s21 evaluate(() => closeModal())");
  const front = await p.evaluate(() => getComputedStyle(document.getElementById("tourRoot")).zIndex);
  await p.evaluate(() => { const k = document.getElementById("tourSkip"); if (k) k.click(); });
  await settle(p, "s22 evaluate(() => { const k = document.getElementById('tourSkip'); if (k...");
  check(under.page && took === "intent" && kept.up && kept.at === "name",
    "the page stays usable under the tour: the search box is what a click there lands on and it takes the"
    + " keyboard, and the click and an Escape there leave the bubble up on its step (" + JSON.stringify({ under: under.page, took, up: kept.up, at: kept.at }) + ")");
  check(behind.lib && behind.z === "190" && front === "240",
    "a window opened over the page takes the bubble behind it, and closing it brings the bubble back (z "
    + behind.z + " with an editor open, " + front + " after)");
  clean(e, "the tour");

  /* Interface language both ways, with the dialogs opened in Polish.

     The four chrome-side facts here - the flag, a translated chrome string, two dialogs that
     open clean, and English back - are necessary and not sufficient, and what they leave out
     is board item 146. applyUiLang redraws the catalog-derived surfaces through a loop of
     window[fn] lookups, and a top-level function in a module is not a property of window, so
     the module split kills that loop without an error. Measured on 2026-09-12 against a
     scratch engine with the loop dead: all four passed, this suite returned 106/106 and
     reported no page or console error, and not one pill, rail row, tab or card left English.

     So the ink is measured too. Six surfaces, one for each function in that loop, attributed
     by dropping each name from the loop in turn and seeing exactly one surface stop moving:
     CATS is applyCatsToGlobal's, the rail rows drawIntentRail's, the pills drawPills', the tab
     labels drawTabs', the role drum syncRoleDrum's and the card text render's. Each has to
     differ in Polish and come back in English. It holds with the sample catalog as well as
     with a deployment one, so a fresh clone passes it. Lengths and verdicts are printed and
     the text never is: the text is the catalog's. */
  e = since();
  const surfaces = () => p.evaluate(() => {
    const txt = sel => [...document.querySelectorAll(sel)].map(x => (x.textContent || "").trim()).join("\u0001");
    return { CATS: (typeof CATS !== "undefined" && CATS) ? JSON.stringify(CATS) : "",
      rail: txt("#intentRailList .rail-item"), pills: txt("#pills .pill"),
      tabs: txt("#tabsBar .tab-label"), roleDrum: txt("#roleDrum"), cards: txt(".card") };
  });
  const REPAINT = { CATS: "applyCatsToGlobal", rail: "drawIntentRail", pills: "drawPills",
    tabs: "drawTabs", roleDrum: "syncRoleDrum", cards: "render" };
  const en0 = await surfaces();
  const pl = await p.evaluate(async () => { setUiLang("pl"); await __smokeSettle(10000, "i1 const pl = p.evaluate(async () => { setUiLang('pl')");
    const l = uiLang(); const en = t("Settings"); return { l, translated: en !== "Settings" }; });
  await settle(p, "s23 const l = uiLang(); const en = t('Settings'); return { l, translated:...");
  const plSurf = await surfaces();
  check(pl.l === "pl" && pl.translated, "interface switched to Polish and a chrome string followed");
  for (const k of Object.keys(REPAINT)) {
    check(en0[k].length > 0 && plSurf[k] !== en0[k], "and the " + k + " surface repainted, so "
      + REPAINT[k] + " ran (" + en0[k].length + " chars to " + plSurf[k].length + ")");
  }
  for (const act of ["settings", "manage"]) { await p.evaluate(a => document.querySelector('[data-act="' + a + '"]').click(), act); await settle(p, "s24 for (const act of ['settings', 'manage']) { evaluate(a => document.qu..."); await p.keyboard.press("Escape"); await settle(p, "s25 keyboard.press('Escape')"); await p.evaluate(() => { if (screenOn) closeScreenTab(screenOn); }); await settle(p, "s26 evaluate(() => { if (screenOn) closeScreenTab(screenOn); })"); }
  await p.evaluate(async () => { setUiLang("en"); await __smokeSettle(10000, "i2 p.evaluate(async () => { setUiLang('en')"); });
  await settle(p, "s27 the interface back in English");
  const en1 = await surfaces();
  check(await p.evaluate(() => uiLang() === "en"), "and back to English");
  for (const k of Object.keys(REPAINT)) {
    check(en1[k] === en0[k], "and the " + k + " surface came back unchanged (" + en1[k].length + " chars)");
  }
  clean(e, "language switch");

  /* The theme through its own control. The block below sets data-theme by hand, which proves the
     stylesheet and says nothing about the switch: measured 2026-09-13 against an engine whose
     $("#theme").onclick returns at its first line, all three of its checks still passed. The
     button on the second row is the only route to it now, so this presses that,
     and what is read back is on screen or on disk - the attribute the stylesheet keys off, the
     key a reload reads, and the ground's own colour. The flip is what bites; the return is a
     second fact and passes on its own against a switch that does nothing, so it is never quoted
     alone. The stored key is put back as it was found, so nothing downstream inherits a pin. */
  e = since();
  const themeSnap = () => p.evaluate(() => ({ attr: document.documentElement.dataset.theme || null,
    key: localStorage.getItem("eTheme"), bg: getComputedStyle(document.body).backgroundColor }));
  const th0 = await themeSnap();
  await p.evaluate(() => document.getElementById("theme").click()); await settle(p, "s28 evaluate(() => document.getElementById('theme').click())");
  const th1 = await themeSnap();
  await p.evaluate(() => document.getElementById("theme").click()); await settle(p, "s29 evaluate(() => document.getElementById('theme').click())");
  const th2 = await themeSnap();
  await p.evaluate(k => { if (k === null) localStorage.removeItem("eTheme"); else localStorage.setItem("eTheme", k); }, th0.key);
  check(th1.attr !== th0.attr && (th1.attr === "dark" || th1.attr === "light"),
    "the theme control flips the theme (" + th0.attr + " to " + th1.attr + ")");
  check(th1.key === th1.attr, "and pins the choice where a reload reads it (" + th1.key + ")");
  check(th1.bg !== th0.bg, "and the ground repaints (" + th0.bg + " to " + th1.bg + ")");
  check(th2.attr === th0.attr && th2.bg === th0.bg, "and a second press returns both");
  clean(e, "the theme control");

  /* THE DOT FIELD STANDS STILL WHILE THE CARDS SCROLL (Maxim, 2026-09-26). One patch of the page,
     photographed, the list scrolled by 7 px - not a multiple of the field's 16 px pitch, so a field
     riding the scroll cannot come back to the same picture - and the same patch photographed again.
     The cards are hidden for the three pictures and keep their boxes, so the patch is the field
     alone and a card sliding through it cannot pass for dots that moved; the card's own rectangle is
     the control that the scroll happened. The third picture, with the field switched off, is the
     control that the patch holds dots at all. Shots of one still state are byte-identical. */
  e = since();
  await p.evaluate(() => { const s = document.createElement("style"); s.id = "__stillHide";
    s.textContent = "#list > *{visibility:hidden!important}"; document.head.appendChild(s);
    document.getElementById("pageScroll").scrollTop = 0; });
  await settle(p, "s30 document.getElementById('pageScroll').scrollTop = 0; })");
  const stillBox = await p.evaluate(() => { const sc = document.getElementById("pageScroll").getBoundingClientRect(),
    m = document.querySelector("main").getBoundingClientRect();
    return { x: Math.round(m.left + 40), y: Math.round(sc.top + sc.height / 2), width: 48, height: 48 }; });
  const stillShot = () => p.screenshot({ clip: stillBox, captureBeyondViewport: false, encoding: "base64" });
  const cardTop = () => p.evaluate(() => { const c = document.querySelector("#list .card"); return c ? c.getBoundingClientRect().top : null; });
  const still0 = await stillShot(), top0 = await cardTop();
  await p.evaluate(() => { document.getElementById("pageScroll").scrollTop += 7; }); await settle(p, "s31 evaluate(() => { document.getElementById('pageScroll').scrollTop += 7...");
  const still1 = await stillShot(), top1 = await cardTop();
  const scrolled = await p.evaluate(() => document.getElementById("pageScroll").scrollTop);
  await p.evaluate(() => { document.querySelector("#dotField > div").style.backgroundImage = "none"; }); await settle(p, "s32 evaluate(() => { document.querySelector('#dotField > div').style.back...");
  const stillOff = await stillShot();
  await p.evaluate(() => { document.querySelector("#dotField > div").style.backgroundImage = "";
    const s = document.getElementById("__stillHide"); if (s) s.remove();
    document.getElementById("pageScroll").scrollTop = 0; });
  await settle(p, "s33 document.getElementById('pageScroll').scrollTop = 0; })");
  check(scrolled === 7 && top0 !== null && Math.round(top0 - top1) === 7 && still0 === still1 && stillOff !== still1,
    "the dot field stands still while the cards scroll: the list moved " + (top0 === null ? "no card" : Math.round(top0 - top1)
    + " px") + " at scrollTop " + scrolled + ", and the patch of field at " + stillBox.x + "," + stillBox.y + " is "
    + (still0 === still1 ? "byte-identical" : "different") + " before and after (" + still0.length + " and " + still1.length
    + " base64 chars), against " + stillOff.length + " with the field switched off");
  clean(e, "the still dot field");

  /* THE DOT FIELD STANDS BEHIND THE CARDS AND NOWHERE ELSE (Maxim, 2026-10-03 11:49: "It should only
     span the background behind the cards segment, while in the latest Etiuda build it spans all the
     background below the catpill header, including intent rail and the scrollbar."). The still field
     had moved onto the scroller, which is the whole width below the header, so it also stood in the
     app padding, in the strip above the list, beside a docked intent panel and in the scrollbar lane.
     THE MEASURE IS INK IN A STRIP, whichever element carries the field: the cards are hidden (their
     boxes kept), a strip of the window outside main's column is photographed, the field is switched
     off wherever it is painted and the same strip is photographed again, and a strip that holds
     any dot differs from its twin by more than one level of a channel. A strip is at least 12 px each way, the field's reach past the cards. The pitch is 16 px, so a band this narrow can miss a dot.
     The control is the same photograph of a patch INSIDE
     main, which must differ: a leg that sees no dots anywhere passes every strip for free. Four
     states, each with the intent panel docked or not, and with the shell's backdrop class or not -
     under it the ground is the field's layer and the field has to stand above it, which a
     browser does not do by itself. The strip below is the window's bottom edge (Maxim, 2026-10-03 12:37:
     "There should be a margin there, similar to the margin on the right side."). The scrollbar lane is a strip only where this browser draws one;
     the run is launched with scrollbars hidden, so the lane is covered by the strip right of main. */
  e = since();
  await p.evaluate(() => { const s = document.createElement("style"); s.id = "__extentHide";
    s.textContent = "#list > *{visibility:hidden!important}"; document.head.appendChild(s);
    document.getElementById("pageScroll").scrollTop = 0; });
  const extentRail = () => p.evaluate(() => document.body.classList.contains("rail-on"));
  const railWas = await extentRail();
  const extentStates = [];
  for (const rail of [false, true]) {
    if ((await extentRail()) !== rail) {
      await p.evaluate(() => document.querySelector('[data-act="rail"]').click()); await settle(p, "s34 evaluate(() => document.querySelector('[data-act='rail']').click())");
    }
    for (const backdrop of [false, true]) {
      await p.evaluate(on => document.body.classList.toggle("e-backdrop", on), backdrop); await settle(p, "s35 evaluate(on => document.body.classList.toggle('e-backdrop', on), back...");
      const at = await p.evaluate(() => {
        const sc = document.getElementById("pageScroll").getBoundingClientRect(),
          m = document.querySelector("main").getBoundingClientRect(), w = innerWidth,
          y = Math.round(sc.top + sc.height / 2), clip = (x, yy, wd, ht) => ({ x: x, y: yy, width: wd, height: ht });
        /* The field reaches 12 px past main on each side: leftBand and rightBand are that reach and
           hold dots; left and right are what lies beyond it, to the window's edge, and hold none.
           The pitch is 16 px, so the right band can miss a dot. */
        return { inside: clip(Math.round(m.left + 40), y, 48, 48),
          leftBand: clip(Math.round(m.left) - 12, y, 12, 48),
          left: clip(0, y, Math.min(Math.round(m.left) - 12, 600), 48),
          rightBand: clip(Math.ceil(m.right), y, 12, 48),
          right: clip(Math.ceil(m.right) + 12, y, Math.floor(w - m.right) - 12, 48),
          above: clip(Math.round(m.left + 40), Math.ceil(sc.top), 48, Math.floor(m.top - sc.top)),
          below: clip(Math.round(m.left + 40), Math.floor(sc.bottom) - 14, 48, 14) };
      });
      const names = Object.keys(at);
      /* The two outer strips can be narrower than a pitch (2 px beside the window's edge): a dot cannot fall in
         them, which is the point, so they only need to exist. */
      const shoot = async () => { const o = {};
        for (const n of names) o[n] = at[n].width >= (n === "left" || n === "right" ? 1 : 12) && at[n].height >= 12
          ? await p.screenshot({ clip: at[n], captureBeyondViewport: false, encoding: "base64" }) : null;
        return o; };
      /* The twin switches the field off wherever it is painted: on the three layers it has stood on, and on every
         other element or pseudo-element whose computed image holds the field's own, so a copy laid on a layer this
         leg never named (the stage, the body) is switched off in the twin too and read as ink. The marks are set
         before the photograph and change nothing in it, so the two photographs stay as close in time as they were. */
      await p.evaluate(() => {
        const was = getComputedStyle(document.querySelector("#dotField>div")).backgroundImage;
        const carries = (el, pe) => was !== "none" && getComputedStyle(el, pe).backgroundImage.indexOf(was) > -1;
        for (const el of document.querySelectorAll("*")) {
          if (carries(el)) el.setAttribute("data-extent-off", "");
          if (carries(el, "::before")) el.setAttribute("data-extent-off-before", "");
          if (carries(el, "::after")) el.setAttribute("data-extent-off-after", "");
        }
      });
      const on = await shoot();
      await p.evaluate(() => { const s = document.createElement("style"); s.id = "__extentOff";
        s.textContent = "#dotField>div,#pageScroll,main,[data-extent-off],[data-extent-off-before]::before,"
          + "[data-extent-off-after]::after{background-image:none!important}"; document.head.appendChild(s); });
      await settle(p, "s36 the dot layers turned off");
      const off = await shoot();
      await p.evaluate(() => { const s = document.getElementById("__extentOff"); if (s) s.remove();
        for (const el of document.querySelectorAll("[data-extent-off],[data-extent-off-before],[data-extent-off-after]"))
          for (const n of ["data-extent-off", "data-extent-off-before", "data-extent-off-after"]) el.removeAttribute(n); });
      await settle(p, "s37 for (const n of ['data-extent-off', 'data-extent-off-before', 'data-e...");
      extentStates.push({ rail: rail, backdrop: backdrop, at: at,
        small: names.filter(n => on[n] === null),
        holds: names.filter(n => on[n] !== null && pngDiffers(on[n], off[n])) });
    }
    await p.evaluate(() => document.body.classList.remove("e-backdrop"));
  }
  await p.evaluate(() => { document.body.classList.remove("e-backdrop");
    const s = document.getElementById("__extentHide"); if (s) s.remove();
    document.getElementById("pageScroll").scrollTop = 0; });
  if ((await extentRail()) !== railWas) {
    await p.evaluate(() => document.querySelector('[data-act="rail"]').click()); await settle(p, "s38 evaluate(() => document.querySelector('[data-act='rail']').click())");
  }
  const extentSaid = extentStates.map(s => "rail " + (s.rail ? "docked" : "hidden") + (s.backdrop ? " + backdrop" : "")
    + ": dots in [" + s.holds.join(",") + "]" + (s.small.length ? ", too small to read [" + s.small.join(",") + "]" : "")).join("; ");
  const extentBand = ["inside", "leftBand", "rightBand"];
  check(extentStates.length === 4 && extentStates.every(s => s.small.length === 0
      && s.holds.every(n => extentBand.indexOf(n) > -1) && s.holds.indexOf("leftBand") > -1 && s.holds.indexOf("rightBand") > -1),
    "the dot field reaches 12 px past the cards on the left and on the right and no further: dots in both bands,"
    + " none beyond them, above the list, beside a docked intent panel, in the scrollbar lane or at the window's bottom edge: " + extentSaid);
  check(extentStates.length === 4 && extentStates.every(s => s.holds.indexOf("inside") > -1),
    "and the leg still sees the dots where they belong: a 48x48 patch inside the cards' column holds"
    + " them in all four states, so the strips above were read by a leg that can see a dot");
  clean(e, "the dot field's extent");

  /* THE THEME LANDS AS STUDIO'S DOES, board 952 (Max, 2026-11-01 17:50: "Yes, lets bring desk to studio
     method"), replacing board 452's single frame: the root wears the new theme in the press's first frame
     and each control eases its own colour on its tier. Sampled per frame through a real press with the
     pointer resting on the tile: the tile reaches its resting colour within 250 ms of that frame, and the
     icon turns. The sampler's 420 ms count from the first frame that wears the new theme, never from its own
     start: on a loaded machine the press reached the page after a window counted from the start had closed
     (twice on 2026-11-16, "in null ms ... over 102 frame(s)"), and the leg read its own lateness as the
     desk's. A press that never lands is still a failure: the sampler gives up after five seconds with no
     first frame. */
  e = since();
  const tileR = await p.evaluate(() => document.getElementById("theme").getBoundingClientRect().toJSON());
  await p.mouse.move(tileR.x + tileR.width / 2, tileR.y + tileR.height / 2); await settle(p, "s39 mouse.move(tileR.x + tileR.width / 2, tileR.y + tileR.height / 2)");
  /* The press needs the tile itself under the pointer, so the wait is for that, recorded with the settle waits. */
  const t39 = Date.now();
  const onTile = await p.waitForFunction(r => { const el = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return !!el && !!el.closest("#theme"); }, { timeout: SETTLE_CEILING_MS, polling: "raf" }, tileR).then(() => true, () => false);
  settled({ ok: onTile, label: "s39b the theme tile under the pointer", ms: Date.now() - t39, threw: onTile ? "" : "never came" });
  const flashRun = p.evaluate(() => new Promise(res => {
    const t0 = performance.now(), from = document.documentElement.dataset.theme, f = [];
    const motion = localStorage.getItem("eMotionOff") !== "1"
      && !matchMedia("(prefers-reduced-motion:reduce)").matches;
    let landed = null;
    const read = () => {
      const now = performance.now() - t0, theme = document.documentElement.dataset.theme;
      f.push({ t: now, theme: theme,
               bg: getComputedStyle(document.getElementById("theme")).backgroundColor,
               turn: getComputedStyle(document.querySelector("#theme svg")).transform });
      if (landed === null && theme !== from) landed = now;
      if (landed === null ? now < 5000 : now - landed < 420) requestAnimationFrame(read);
      else { const last = f[f.length - 1], first = f.filter(x => x.theme !== from)[0] || null;
        const rest = f.filter(x => x.theme !== from && x.bg === last.bg)[0] || null;
        res({ motion, n: f.length, first, last, eased: first && rest ? Math.round(rest.t - first.t) : null }); }
    };
    requestAnimationFrame(read);
  }));
  await p.mouse.down(); await p.mouse.up();
  const flash = await flashRun;
  await p.mouse.move(4, 900); await settle(p, "s40 mouse.move(4, 900)");
  check(!!flash.first && flash.eased != null && flash.eased <= 250
        && (!flash.motion || flash.first.turn !== flash.last.turn),
    "the theme lands at once and the tile eases to its resting colour " + flash.last.bg + " in "
    + flash.eased + " ms from the first frame of the new theme, over " + flash.n + " frame(s), while the icon turns from "
    + (flash.first || {}).turn + " to " + flash.last.turn);
  await p.evaluate(() => document.getElementById("theme").click()); await settle(p, "s41 evaluate(() => document.getElementById('theme').click())");
  await p.evaluate(k => { if (k === null) localStorage.removeItem("eTheme"); else localStorage.setItem("eTheme", k); }, th0.key);
  clean(e, "the theme flip");

  /* NO CROSSFADE, read in pixels: the window outside the theme button, whose icon turns only with motion.
     Reduced motion is the reference, instant. Under motion a press opens no view transition, and once the
     controls' own colours have eased the window is pixel-identical to the same theme reached instantly.
     THE HEADER MARK TURNS (fifth.js), so its drawing is held out of every shot (visibility only); the
     rest of the band is compared. */
  if (WHICH === "chrome") {
    e = since();
    const isVt = a => a.effect && /^::view-transition/.test(a.effect.pseudoElement || "");
    const vtNow = () => p.evaluate(f => document.getAnimations().filter(new Function("return " + f)()).length, isVt.toString());
    const shot = async () => {
      const r = await p.evaluate(() => { if (document.activeElement) document.activeElement.blur();
        const b = document.getElementById("theme").getBoundingClientRect();
        return { W: innerWidth, H: innerHeight, t: Math.floor(b.top), bo: Math.ceil(b.bottom), l: Math.floor(b.left), r: Math.ceil(b.right) }; });
      const clips = [{ x: 0, y: 0, width: r.W, height: r.t }, { x: 0, y: r.bo, width: r.W, height: r.H - r.bo },
                     { x: 0, y: r.t, width: r.l, height: r.bo - r.t }, { x: r.r, y: r.t, width: r.W - r.r, height: r.bo - r.t }];
      const out = [];
      for (const clip of clips.filter(c => c.width > 0 && c.height > 0))
        out.push(await p.screenshot({ clip, encoding: "base64", captureBeyondViewport: false }));
      return out.join("|");
    };
    const pressTheme = () => p.evaluate(() => { document.getElementById("theme").click(); return document.documentElement.dataset.theme; });
    await p.mouse.move(4, 900);
    await p.evaluate(() => { const s = document.createElement("style"); s.id = "__markHold";
      s.textContent = ".brand-tile svg path,.brand-tile canvas.brand-fifth{visibility:hidden!important}"; document.head.appendChild(s); });
    await p.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
    await settle(p, "s42 emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduc...");
    const from = await shot();
    await pressTheme();
    const instant = { anims: await vtNow(), first: await shot() };
    await settle(p, "s43 const instant = { anims: vtNow(), first: shot() }");
    const to = await shot();
    await pressTheme(); await settle(p, "s44 pressTheme()");
    await p.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "no-preference" }]);
    await pressTheme();
    const moving = await vtNow();
    /* SETTLED IS TWO EQUAL SHOTS IN A ROW, inside a ceiling of 3 s, and not a fixed wait (the test architect, 2026-11-01 20:23):
       on 2026-11-01 one card's edges were still easing at 700 ms (26 pixels, a delta of 5) and gone by 2.2 s. Equal shots alone
       would pass a theme stuck halfway, so the settled window is still held to the instant reference below; and two equal
       shots that never come within the ceiling are the fault, named by clip. */
    const settleBy = Date.now() + 3000;
    let settled = await shot(), steady = false;
    while (Date.now() < settleBy) {
      await sleep(150);
      const next = await shot();
      if (next === settled) { steady = true; break; }
      settled = next;
    }
    const left = await vtNow();
    const clipsOff = settled.split("|").map((x, i) => (x === to.split("|")[i] ? 0 : 1));
    await pressTheme(); await settle(p, "s45 pressTheme()");
    await p.evaluate(k => { const h = document.getElementById("__markHold"); if (h) h.remove();
      if (k === null) localStorage.removeItem("eTheme"); else localStorage.setItem("eTheme", k); }, th0.key);
    check(moving === 0 && left === 0 && steady && settled === to && from !== to,
      "the theme opens no crossfade under motion (" + moving + " transition animation(s) at the press) and at rest the window is "
      + (!steady ? "still changing at the 3 s ceiling" : settled === to ? "pixel-identical to" : "NOT identical to")
      + " the same theme reached instantly" + (settled === to ? "" : " (clips off " + JSON.stringify(clipsOff) + ")"));
    check(instant.anims === 0 && instant.first === to,
      "and under reduced motion it switches instantly: " + instant.anims + " transition animation(s), the first"
      + " shot after the press " + (instant.first === to ? "already identical to" : "NOT yet") + " the settled theme");
    clean(e, "the theme without a crossfade");
  }

  /* Themes and glass. */
  e = since();
  const themes = await p.evaluate(async () => {
    const bg = () => getComputedStyle(document.body).backgroundColor;
    document.documentElement.dataset.theme = "dark"; await __smokeSettle(10000, "i3 document.documentElement.dataset.theme = 'dark'"); const d = bg();
    document.documentElement.dataset.theme = "light"; await __smokeSettle(10000, "i4 document.documentElement.dataset.theme = 'light'"); const l = bg();
    document.body.classList.add("glass-off"); await __smokeSettle(10000, "i5 document.body.classList.add('glass-off')");
    const off = getComputedStyle(document.body).getPropertyValue("--glass-mid-filter").trim();   // the docked panel is solid, so the token the switch sets on body is what to read
    openCardEditor(null); await __smokeSettle(10000, "i6 openCardEditor(null)");
    const scrimOff = getComputedStyle(document.querySelector(".modal-bg")).backdropFilter;
    document.body.classList.remove("glass-off"); await __smokeSettle(10000, "i7 document.body.classList.remove('glass-off')");
    const scrimOn = getComputedStyle(document.querySelector(".modal-bg")).backdropFilter;
    dismissModal(); delete document.documentElement.dataset.theme;
    return { d, l, off, scrimOff, scrimOn, mark: getComputedStyle(document.documentElement).getPropertyValue("--mark-filter").trim() };
  });
  check(themes.d !== themes.l, "dark and light paint different grounds");
  check(themes.off === "none", "blur off removes the panel blur (" + themes.off + ")");
  check(themes.scrimOff === "none" && themes.scrimOn !== "none" && themes.mark !== "none", "and the dialog scrim's, which returns with it (" + themes.scrimOn + ")");
  clean(e, "themes");

  /* The About dialog's mark stands on nothing. It used to sit on a blue plate, which is a tile,
     and the plate is what a phone's icon wants rather than a desktop's. Both halves are read:
     that no ground element or fill is left, and that the drawing takes its colour from the theme
     - the thing a page can do and an .ico cannot, which is why the two diverged. */
  e = since();
  const aboutMark = await p.evaluate(async () => {
    const read = async theme => {
      document.documentElement.dataset.theme = theme; await __smokeSettle(10000, "i8 document.documentElement.dataset.theme = theme");
      openSettings("about"); await __smokeSettle(10000, "i9 openSettings('about')");
      const el = document.querySelector(".about-tile"), svg = el.querySelector("svg");
      const out = { bg: getComputedStyle(el).backgroundColor,
        grounds: svg.querySelectorAll("rect,circle,ellipse,polygon").length,
        paths: svg.querySelectorAll("path").length,
        fill: getComputedStyle(svg.querySelector("path")).fill };
      closeScreenTab("settings"); await __smokeSettle(10000, "i10 closeScreenTab('settings')");
      return out;
    };
    const dark = await read("dark"), light = await read("light");
    delete document.documentElement.dataset.theme;
    return { dark, light };
  });
  const bare = m => (m.bg === "rgba(0, 0, 0, 0)" || m.bg === "transparent") && m.grounds === 0 && m.paths === 1;
  check(bare(aboutMark.dark) && bare(aboutMark.light), "the About mark stands on no plate in either theme (background "
    + aboutMark.dark.bg + ", ground elements " + aboutMark.dark.grounds + ", paths " + aboutMark.dark.paths + ")");
  check(aboutMark.dark.fill === "rgb(255, 255, 255)" && aboutMark.light.fill === "rgb(14, 103, 216)",
    "and takes the theme's own mark colour (dark " + aboutMark.dark.fill + ", light " + aboutMark.light.fill + ")");
  clean(e, "the About mark");

  /* THE THEMES' COLOURS, read resolved on the page in each theme: the unset attribute (the dark
     default before boot writes one), dark and light. Every value is a computed colour, so a
     colour-mix or a variable is judged by what it paints. */
  const themeColours = await p.evaluate(async () => {
    const was = document.documentElement.dataset.theme;
    /* Painted into one canvas pixel and read back, so any serialisation (rgb, color(srgb ...))
       comes out as 0 to 255 and an alpha of 0 to 1. */
    const cx = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
    const px = c => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = "#000"; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1);
      const d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], Math.round(d[3] / 255 * 100) / 100]; };
    const res = v => { const i = document.createElement("i"); i.style.color = v; document.body.appendChild(i);
      const c = px(getComputedStyle(i).color); i.remove(); return c; };
    const out = {};
    for (const th of ["unset", "dark", "light"]) {
      if (th === "unset") delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = th;
      await __smokeSettle(10000, "i11 if (th === 'unset') delete document.documentElement.datas...");
      const sc = getComputedStyle(document.querySelector(".scroller")).scrollbarColor, cut = sc.indexOf(")") + 1;
      out[th] = { bg: res("var(--bg)"), thumb: res("var(--scroll-thumb)"), hover: res("var(--scroll-thumb-hover)"),
        bar: px(sc.slice(0, cut)), track: px(sc.slice(cut).trim()), accent: res("var(--accent)"), bub: res("var(--bub)") };
      /* Settings' Appearance holds the segmented switches the blue was judged by. The screen has no Close. */
      hooks.openSettings(); await __smokeSettle(10000, "i12 hooks.openSettings()");
      const app = document.querySelector('#screenHost [data-sx="appearance"]');
      if (app) app.click();
      await __smokeSettle(10000, "i13 if (app) app.click()");
      const page = document.getElementById("setBody");
      out[th].segs = [...page.querySelectorAll(".seg")].map(s => px(getComputedStyle(s, "::before").backgroundColor));
      closeScreenTab("settings"); await __smokeSettle(10000, "i14 closeScreenTab('settings')");
      /* A FILL, painted: a selected pill is a solid fill under white words. Put on the page for the reading and
         taken out again. */
      const paint = (cls, tag) => { const el = document.createElement(tag); el.className = cls; document.body.appendChild(el);
        const cs = getComputedStyle(el), r = { color: px(cs.color), bg: px(cs.backgroundColor) }; el.remove(); return r; };
      out[th].fill = res("var(--accent-fill)");
      out[th].pill = paint("pill on", "span").bg;
    }
    if (was) document.documentElement.dataset.theme = was; else delete document.documentElement.dataset.theme;
    await __smokeSettle(10000, "i15 if (was) document.documentElement.dataset.theme = was; el...");
    return out;
  });
  /* The thumb reads as the see-through grey did over the canvas: the grey at its share, laid over
     --bg, to a unit per channel. The shares are the ones the sheet mixes; the grey is light's
     slate on a light canvas and dark's on a dark one. */
  const over = (g, a, bg) => g.map((c, i) => c * a + bg[i] * (1 - a));
  const near = (x, y) => x.slice(0, 3).every((c, i) => Math.abs(c - y[i]) <= 1);
  const thumbOk = s => { const dark = s.bg[0] < 128, g = dark ? [152, 162, 179] : [71, 85, 105];
    return s.thumb[3] === 1 && s.hover[3] === 1 && near(s.thumb, over(g, .4, s.bg)) && near(s.hover, over(g, dark ? .75 : .65, s.bg))
      && s.track[3] === 0 && near(s.bar, s.thumb) && s.bar[3] === 1; };
  check(["unset", "dark", "light"].every(th => thumbOk(themeColours[th])),
    "the scrollbar's thumb is opaque in every theme, hover included, and reads as the see-through grey over the canvas; the track stays clear ("
    + JSON.stringify(["unset", "dark", "light"].map(th => [themeColours[th].thumb, themeColours[th].hover, themeColours[th].track[3]])) + ")");
  /* TWO BLUES IN THE DARK THEMES, ONE IN LIGHT (Maxim, 2026-10-03 19:09 and 19:10): "we should revert to the former
     blue in case of marks of all sort, and in case of Etiuda logo in empty state", and solid blue buttons and
     such keep the darker one; "I meant the dark mode specifically. In light mode colors are peachy". So in
     the dark themes the accent is the mark blue, 64,154,252 (M Kin, the middle pick of 2026-10-05), while every
     segmented switch's thumb in Settings, a selected pill and the fill token paint the
     bubbles' blue, which white on reads 4.5:1 or better (WCAG's relative luminance). Light has one blue. No mark
     is sampled since board 957: the empty desk lost its mark, About's is white in dark on purpose (417) and the
     opening's ink is a fixed #2881ea, so the accent is the one thing left to carry the mark blue. */
  const lum = c => c.slice(0, 3).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); })
    .reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0);
  const whiteOn = c => 1.05 / (lum(c) + .05);
  const MARK_BLUE = [64, 154, 252];
  const twoBlues = s => { const mark = s.bg[0] < 128 ? MARK_BLUE : s.bub;
    return near(s.accent, mark) && s.accent[3] === 1
      && [s.fill, s.pill].concat(s.segs).every(c => near(c, s.bub) && c[3] === 1) && s.segs.length > 0
      && whiteOn(s.bub) >= 4.5; };
  check(["unset", "dark", "light"].every(th => twoBlues(themeColours[th])),
    "the dark themes' accent is the mark blue while the switches, a selected pill and the fill token keep the bubbles' blue, light has one blue, white on the fill at "
    + whiteOn(themeColours.dark.bub).toFixed(2) + ":1 (" + JSON.stringify(["unset", "dark", "light"].map(th =>
      [themeColours[th].accent, themeColours[th].fill, themeColours[th].pill, themeColours[th].segs.length,
        themeColours[th].segs.filter(c => !near(c, themeColours[th].bub)).length])) + ")");

  /* AN INACTIVE TAB'S DOT, with no category on it, is the band's ink: white on the cobalt band of
     both themes, with the host's backdrop (body.e-backdrop, set here as the host sets it) and
     without it. Read off a copy of the selected tab without its selection or category, put on the
     page for the reading and taken out again. */
  const tabDots = await p.evaluate(async () => {
    const cx = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
    const px = c => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = "#000"; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1);
      const d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], Math.round(d[3] / 255 * 100) / 100]; };
    const res = v => { const i = document.createElement("i"); i.style.color = v; document.body.appendChild(i);
      const c = px(getComputedStyle(i).color); i.remove(); return c; };
    const on = document.querySelector(".tab.on");
    if (!on) return null;
    const was = document.documentElement.dataset.theme, bd = document.body.classList.contains("e-backdrop");
    const off = on.cloneNode(true);
    off.classList.remove("on"); off.removeAttribute("data-ec"); off.removeAttribute("style"); off.removeAttribute("id");
    off.setAttribute("aria-hidden", "true");
    document.body.appendChild(off);
    const out = [];
    for (const [th, back] of [["light", true], ["dark", true], ["light", false], ["dark", false]]) {
      document.documentElement.dataset.theme = th; document.body.classList.toggle("e-backdrop", back);
      await __smokeSettle(10000, "i16 document.documentElement.dataset.theme = th; document.bod...");
      out.push({ th, back, dot: px(getComputedStyle(off.querySelector(".tab-label"), "::before").backgroundColor),
        ink: res("var(--ink)"), band: res("var(--band-ink)") });
    }
    off.remove();
    document.body.classList.toggle("e-backdrop", bd);
    if (was) document.documentElement.dataset.theme = was; else delete document.documentElement.dataset.theme;
    await __smokeSettle(10000, "i17 if (was) document.documentElement.dataset.theme = was; el...");
    return out;
  });
  const white = c => c[0] === 255 && c[1] === 255 && c[2] === 255;
  check(!!tabDots && tabDots.every(r => near(r.dot, r.band) && r.dot[3] === 1 && white(r.dot)),
    "an inactive tab's dot is the band's ink, white on the cobalt band in both themes, with the backdrop and without it ("
    + JSON.stringify(tabDots && tabDots.map(r => [r.th, r.back, r.dot])) + ")");

  /* THE TRADEMARK NOTICE sits third from last in About's credit, after the copyright, once, in the interface's language,
     the licensor line follows it, and the maker line closes it, exact and once; the working screen carries neither. The notice's
     shape is asked rather than its sentence, so the word a registration adds leaves this leg standing. */
  e = since();
  const tm = await p.evaluate(async () => {
    const read = async l => {
      setUiLang(l); await __smokeSettle(10000, "i18 setUiLang(l)");
      const screen = document.body.innerText;
      openAbout(); await __smokeSettle(10000, "i19 openAbout()");
      const sub = (document.querySelector(".about-in .about-credit").innerText || "").split("\n");
      const all = document.querySelector(".about-in").innerText;
      closeScreenTab("settings"); await __smokeSettle(10000, "i20 closeScreenTab('settings')");
      return { screen, last: (sub[sub.length - 3] || "").trim(), licensor: (sub[sub.length - 2] || "").trim(),
        maker: sub[sub.length - 1].trim(), all };
    };
    const en = await read("en"), pl = await read("pl");
    setUiLang("en"); await __smokeSettle(10000, "i21 setUiLang('en')");
    return { en, pl };
  });
  /* About names the person as he is known, Max Gwiazda, in the © line and the trademark sentence alike (Max, 2026-11-11);
     the installer's licences keep the registered owner, and tests/test.js holds those. */
  const TM_EN = /^© 2026 Max Gwiazda\. Etiuda is a (registered )?trademark of Max Gwiazda\.$/,
    TM_PL = /^© 2026 Max Gwiazda\. Etiuda jest (zarejestrowanym )?znakiem towarowym Maxa Gwiazdy\.$/;
  const hits = (s, w) => s.split(w).length - 1;
  check(TM_EN.test(tm.en.last) && hits(tm.en.all, "trademark") === 1 && TM_PL.test(tm.pl.last)
        && hits(tm.pl.all, "znakiem towarowym") === 1 && hits(tm.pl.all, "trademark") === 0
        && tm.en.maker === "Made by Stardust." && hits(tm.en.all, "Made by Stardust.") === 1
        && tm.pl.maker === "Etiuda. Tworzy ją Stardust." && hits(tm.pl.all, "Etiuda. Tworzy ją Stardust.") === 1
        && tm.en.licensor === "Licensor: Stardust Maxim Gwiazda, NIP" + String.fromCharCode(160) + "5242711262, Poland."
        && tm.pl.licensor === "Licencjodawca: Stardust Maxim Gwiazda, NIP" + String.fromCharCode(160) + "5242711262, Polska.",
    "About's credit has the trademark notice third from last, the licensor line second and the maker line last, once each, in each language ("
    + JSON.stringify([tm.en.last, tm.en.licensor, tm.en.maker]) + ", " + JSON.stringify([tm.pl.last, tm.pl.licensor, tm.pl.maker]) + ")");
  check([tm.en.screen, tm.pl.screen].every(s => hits(s, "trademark") + hits(s, "znakiem towarowym")
          + hits(s, "Made by Stardust.") + hits(s, "Etiuda. Tworzy ją Stardust.") === 0)
        && tm.en.screen.length > 0 && tm.pl.screen.length > 0,
    "control: the working screen behind it carries neither the notice nor the maker line, in either language (" + tm.en.screen.length
    + " and " + tm.pl.screen.length + " characters read)");
  clean(e, "the trademark notice");

  /* Breakpoints: no horizontal overflow, and the cut-text rule at every width. */
  for (const w of [1600, 1400, 1200, 1000, 900, 800, 700, 600, 500, 430, 390]) {
    e = since();
    await sized(p, w, 950, "the breakpoint sweep", 30000);
    const r = await p.evaluate(() => {
      const de = document.documentElement;
      const all = [...document.querySelectorAll(CUT_SEL)].filter(el => { if (!el.getClientRects().length) return false;
        const card = el.closest(".card"), b = (card || el).getBoundingClientRect(); return b.bottom > 0 && b.top < innerHeight; });
      let dots = 0, bare = 0;
      all.forEach(el => { const cs = getComputedStyle(el); if (cs.textOverflow !== "clip") dots++;
        const c = cutSides(el); if ((c.l || c.r) && cs.maskImage === "none" && cs.webkitMaskImage === "none") bare++; });
      const fw = id => Math.round(document.getElementById(id).getBoundingClientRect().width);
      return { over: de.scrollWidth - de.clientWidth, dots, bare, n: all.length, pax: fw("pax"), search: fw("intent") };
    });
    check(r.over <= 0, w + "px: no horizontal overflow (" + r.over + "px)");
    check(r.dots === 0 && r.bare === 0, w + "px: " + r.n + " lines, none dotted, every cut one fades");
    check(r.search >= r.pax, w + "px: the search box is never the narrowest field (pax " + r.pax + ", search " + r.search + ")");
    clean(e, w + "px");
  }

  /* ---- THE FOOTER AND THE ADD BUTTON, board item 300 ---------------------------------------
     The centred line has no gutter of its own, so at a narrow window it runs under #addCardFab.
     The sheet keeps the clearance on the footer: the line's box, as the client rects of a Range
     over it, must not meet the button. 1500px is the control, where they never met; 390px is
     the narrowest this suite drives, below the shed floor. Polish is the longer line. */
  e = since();
  const footerGap = async (w, lang) => {
    await p.setViewport({ width: w, height: 950 });
    await p.evaluate(l => setUiLang(l), lang);
    await settle(p, "s46 evaluate(l => setUiLang(l), lang)");
    return p.evaluate(() => {
      const foot = document.querySelector("footer"), fab = document.getElementById("addCardFab");
      if (!foot || !fab || fab.hidden) return { hit: true, gap: null };
      foot.scrollIntoView({ block: "end" });
      const range = document.createRange();
      range.selectNodeContents(foot);
      let rgt = 0, lft = Infinity, bot = 0, top = Infinity;
      for (const r of range.getClientRects()) {
        if (!r.width && !r.height) continue;
        rgt = Math.max(rgt, r.right); lft = Math.min(lft, r.left);
        bot = Math.max(bot, r.bottom); top = Math.min(top, r.top);
      }
      const b = fab.getBoundingClientRect();
      const hit = rgt > b.left && lft < b.right && bot > b.top && top < b.bottom;
      return { hit, gap: +(b.left - rgt).toFixed(1) };
    });
  };
  const footWide = await footerGap(1500, "en");
  const footNarrow = await footerGap(390, "pl");
  await p.evaluate(() => setUiLang("en"));
  await sized(p, 1500, 950, "the footer and the add button", 30000);
  check(!footWide.hit && footWide.gap > 0,
    "1500px: the footer line clears the add button (gap " + footWide.gap + "px)");
  check(!footNarrow.hit && footNarrow.gap >= 0,
    "390px: the footer line stays clear of the add button in Polish (gap " + footNarrow.gap + "px)");
  clean(e, "the footer and the add button");

  /* ---- THE SECOND ROW'S SHED, board item 459 -----------------------------------------------
     The covenant is the two fields' floors, and the floors are the sheet's own flex bases, so
     this leg reads them off the page rather than carrying numbers of its own: what is asserted
     is the RELATION between a field and its floor, which stays true if a token is retuned.
     The sweep is the measurement - the retreat width is wherever the ladder puts it - and the
     two readings either side of it are what the check is about. */
  e = since();
  const rowShed = () => p.evaluate(() => {
    const fills = [...document.querySelectorAll(".fills > .fill")];
    const basis = el => Math.round(parseFloat(getComputedStyle(el).flexBasis) || 0);
    const wide = el => Math.round(el.getBoundingClientRect().width);
    const shown = sel => { const el = document.querySelector(sel); return !!el && getComputedStyle(el).display !== "none"; };
    const de = document.documentElement;
    return {
      pax: wide(fills[0]), paxFloor: basis(fills[0]), find: wide(fills[1]), findFloor: basis(fills[1]),
      theme: shown("#theme"), facts: shown("#factsBtn"), seg: shown("#seg"),
      segBoth: [...document.querySelectorAll("#seg button")].every(b => getComputedStyle(b).display !== "none"),
      chevron: !document.querySelector("#moreWrap").hidden,
      rows: ["moreFacts", "moreTheme", "moreLang"].filter(id => !document.getElementById(id).hidden),
      over: de.scrollWidth - de.clientWidth,
    };
  });
  /* WIDE FIRST, and it is not a formality: the ladder has hysteresis - a control comes back only
     once the row can hold it with room to spare - so a sweep that starts where the last leg left
     the window (390px) reads a shed state at widths that are perfectly roomy on the way down.
     The subject is the retreat, so the sweep starts above every rung and walks down. */
  await sized(p, 1500, 950, "the second row's shed, wide first", 30000);
  let shedAt = 0, roomy = null, pinch = null;
  /* FROM 900px, not 620: the seated desk carries the sign-in button in this row, 40px more than the
     unseated page, so its ladder has already retreated by 620px and a sweep starting there never
     sees a roomy width. Wider, the sweep finds the width the seated desk is roomy at. The relations
     below are unchanged. */
  for (let w = 900; w >= 470 && !shedAt; w -= 2) {
    await sized(p, w, 950, "the second row's shed sweep", 30000);
    const r = await rowShed();
    if (r.theme && r.facts) roomy = Object.assign({ w }, r);
    else { shedAt = w; pinch = Object.assign({ w }, r); }
  }
  /* AND IT SHEDS WHILE THE SEARCH BOX STILL HAS ROOM, ruled 2026-09-17: the trigger is no longer
     a field UNDER its floor but one within a margin of it, so the width the chevron frees lands
     in the box somebody is typing in rather than arriving after it is already pinched. Read as
     the relation rather than as the margin: the last roomy width has room above the floor, and
     the retreat adds to it. */
  const roomOf = r => r.find - r.findFloor;
  /* NO ROOMY WIDTH AT ALL: the first width tried (620px) already stands shed, so there is no
     roomy reading to compare the retreat with. That is a failure of the check, recorded with what
     stood at the widest width tried, and the run goes on to its end rather than throwing. */
  if (!roomy) {
    check(false, "the second row has no roomy width in the sweep: at " + (pinch ? pinch.w : "no") + "px, the widest tried, "
      + JSON.stringify(pinch));
  } else
  check(!!shedAt && !!roomy && !pinch.theme && !pinch.facts && pinch.chevron
        && pinch.rows.join(",") === "moreFacts,moreTheme"
        && roomy.theme && roomy.facts && !roomy.chevron
        && roomy.pax >= roomy.paxFloor && pinch.pax >= pinch.paxFloor
        && pinch.find >= pinch.findFloor && pinch.over <= 0
        && roomOf(roomy) >= 20 && roomOf(pinch) >= roomOf(roomy) + 20,
    "the second row sheds at " + shedAt + "px, while the search box still has "
    + roomOf(roomy) + "px above the floor the sheet gives it: at " + roomy.w
    + "px both fields stand on their floors (pax " + roomy.pax
    + "/" + roomy.paxFloor + ", search " + roomy.find + "/" + roomy.findFloor + ") with nothing in"
    + " the chevron, and at " + shedAt + "px the theme and Quick facts are behind it as a pair ("
    + pinch.rows.join(", ") + "), the floors hold (pax " + pinch.pax + "/" + pinch.paxFloor
    + ", search " + pinch.find + "/" + pinch.findFloor + ", overflow " + pinch.over + ") and the"
    + " search box is " + roomOf(pinch) + "px above its floor");
  clean(e, "the second row's shed");

  /* And that a control behind the door is still the control. Each row delegates with .click() to
     a button that is display:none, so what is driven here is the chevron and what is read is the
     state the hidden control owns. 430px is below the last rung, where all three have retreated. */
  e = since();
  await sized(p, 430, 950, "a control behind the door", 30000);
  const behindDoor = await p.evaluate(async () => {
    const open = async () => { document.getElementById("moreBtn").click(); await __smokeSettle(10000, "i22 const open = async () => { document.getElementById('moreB..."); };
    const row = id => document.getElementById(id);
    const out = { hidden: ["#theme", "#factsBtn", "#seg"].every(s => getComputedStyle(document.querySelector(s)).display === "none"),
                  rows: ["moreFacts", "moreTheme", "moreLang"].filter(id => !row(id).hidden) };
    await open();
    out.menuUp = !document.getElementById("moreMenu").hidden;
    out.themeWas = document.documentElement.dataset.theme || null;
    row("moreTheme").click(); await __smokeSettle(10000, "i23 row('moreTheme').click()");
    out.themeNow = document.documentElement.dataset.theme || null;
    out.closedAfter = document.getElementById("moreMenu").hidden;
    await open();
    row("moreFacts").click(); await __smokeSettle(10000, "i24 row('moreFacts').click()");
    out.factsUp = !document.getElementById("factsPanel").hidden;
    document.getElementById("factsBtn").click(); await __smokeSettle(10000, "i25 document.getElementById('factsBtn').click()");
    await open();
    out.langWas = (document.querySelector("#seg button.on") || {}).dataset.l;
    out.badgeWas = document.getElementById("moreLangBadge").textContent;
    row("moreLang").click(); await __smokeSettle(10000, "i26 row('moreLang').click()");
    out.langNow = (document.querySelector("#seg button.on") || {}).dataset.l;
    return out;
  });
  check(behindDoor.hidden && behindDoor.menuUp && behindDoor.rows.length === 3
        && behindDoor.themeNow !== behindDoor.themeWas && behindDoor.closedAfter
        && behindDoor.factsUp && behindDoor.langNow !== behindDoor.langWas
        && behindDoor.badgeWas === String(behindDoor.langWas || "").toUpperCase(),
    "at 430px all three tools are behind the chevron and each still works from it: the theme went "
    + behindDoor.themeWas + " to " + behindDoor.themeNow + " and the menu shut behind it ("
    + behindDoor.closedAfter + "), Quick facts opened (" + behindDoor.factsUp + "), and the"
    + " language went " + behindDoor.langWas + " to " + behindDoor.langNow + " from a row whose"
    + " badge read " + behindDoor.badgeWas + ", the language it was in");
  clean(e, "the tools behind the chevron");

  /* THE PAX BOX'S OWN FLOOR, ruled 2026-09-17. It is the box that gives way, and below the last
     rung it had nothing to stop it: at 300px it was 59px wide and still narrowing with the
     window. THE CONTROL IS THE FLOOR SWITCHED OFF in the same window at the same width, which is
     what the box did yesterday, so this is a measurement of the rule and not of the layout. */
  e = since();
  await sized(p, 300, 950, "the PAX box's own floor", 30000);
  const paxFloor = await p.evaluate(async () => {
    const pax = document.querySelector(".fills > .fill");
    const find = document.querySelectorAll(".fills > .fill")[1];
    const wide = el => Math.round(el.getBoundingClientRect().width);
    const out = { min: Math.round(parseFloat(getComputedStyle(pax).minWidth) || 0),
                  searchFloor: Math.round(parseFloat(getComputedStyle(find).flexBasis) || 0),
                  on: wide(pax) };
    pax.style.minWidth = "0"; await __smokeSettle(10000, "i27 pax.style.minWidth = '0'");
    out.off = wide(pax);
    pax.style.minWidth = ""; await __smokeSettle(10000, "i28 pax.style.minWidth = ''");
    out.back = wide(pax);
    return out;
  });
  check(paxFloor.min > 0 && paxFloor.min < paxFloor.searchFloor && paxFloor.on === paxFloor.min
        && paxFloor.off < paxFloor.min && paxFloor.back === paxFloor.min,
    "at 300px the PAX box stands on a floor of its own, a little under the search box's "
    + paxFloor.searchFloor + "px: " + paxFloor.on + "px against " + paxFloor.off
    + " with the floor switched off in the same window, and " + paxFloor.back + " with it back");
  clean(e, "the PAX box's floor");

  await sized(p, 1500, 950, "back to wide after the floor", 30000);

  /* The intent panel: pick, add a second, pinned above the list, wheel over it, drag a plain row, clear. */
  e = since();
  /* THE CARD POOL ACROSS A PICK AND A COPY: a card whose markup the act does not change is the
     same node afterwards. Counted over cards carrying no token (cardFillKey ""), because a token
     card's fill may follow the intent and is rebuilt by right. A count that bumped ePackEpoch
     rebuilt every one of them. */
  const poolMark = () => p.evaluate(() => { window.__poolWas = new Map([...document.querySelectorAll("#list .card[data-id]")].map(el => [el.getAttribute("data-id"), el])); });
  const poolKept = () => p.evaluate(() => { const was = window.__poolWas || new Map(); let common = 0, kept = 0;
    document.querySelectorAll("#list .card[data-id]").forEach(el => { const id = el.getAttribute("data-id"), m = findCard(id);
      if (!m || cardFillKey(m) !== "" || !was.has(id)) return; common++; if (was.get(id) === el) kept++; });
    return { common, kept }; });
  const poolOk = r => r.common >= 10 && r.kept >= 0.9 * r.common;
  await poolMark();
  await p.evaluate(() => [...document.querySelectorAll("#intentRailList .rail-item")][6].click()); await settle(p, "s47 evaluate(() => [...document.querySelectorAll('#intentRailList .rail-i...");
  const poolPick = await poolKept();
  check(poolOk(poolPick), "an intent pick keeps the cards it does not change: " + poolPick.kept + " of "
    + poolPick.common + " untokened cards on screen before and after are the same nodes");
  await poolMark();
  await p.evaluate(() => { const el = document.querySelector("#list .card[data-id]"); bumpUseCount(el.getAttribute("data-id"), "en"); render(); }); await settle(p, "s48 evaluate(() => { const el = document.querySelector('#list .card[data-...");
  const poolCopy = await poolKept();
  check(poolOk(poolCopy), "and a copy's count keeps them through the next render: " + poolCopy.kept + " of "
    + poolCopy.common + " the same nodes");
  await p.evaluate(() => [...document.querySelectorAll("#intentRailList .rail-item:not(.on)")][2].dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, ctrlKey: true }))); await settle(p, "s49 evaluate(() => [...document.querySelectorAll('#intentRailList .rail-i...");
  const rail = await p.evaluate(() => { const box = document.getElementById("intentRailList"), on = [...box.querySelectorAll(".rail-item.on")];
    const t0 = on[0] && on[0].getBoundingClientRect(), first = box.querySelector(".rail-item:not(.on)"), f = first && first.getBoundingClientRect();
    return { pinned: on.length, docked: document.body.classList.contains("rail-on"), aboveList: !!t0 && t0.bottom <= box.getBoundingClientRect().top + 0.5,
             plainInside: !!f && f.top >= box.getBoundingClientRect().top - 0.01, pos: on[0] && getComputedStyle(on[0]).position,
             x: t0 ? t0.left + t0.width / 2 : 0, y: t0 ? t0.top + t0.height / 2 : 0 }; });
  check(rail.pinned === 2 && rail.pos === "absolute" && rail.aboveList && rail.plainInside, "two picked intents pinned above the list, plain rows inside it");
  await p.mouse.move(rail.x, rail.y); await p.mouse.wheel({ deltaY: 120 }); await settle(p, "s50 mouse.move(rail.x, rail.y); mouse.wheel({ deltaY: 120 })");
  check((await p.evaluate(() => document.getElementById("intentRailList").scrollTop)) > 0, "wheel over a pinned row scrolls the list");
  await p.evaluate(() => { document.getElementById("intentRailList").scrollTop = 0; });
  const before = await p.evaluate(() => JSON.stringify(intentOrder));
  const rows = await p.evaluate(() => [...document.querySelectorAll("#intentRailList .rail-item:not(.on)")].slice(0, 3).map(el => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }));
  /* The sleeps inside a drag are its pacing, part of the gesture, and wait for nothing. */
  await p.mouse.move(rows[0].x, rows[0].y); await p.mouse.down(); await sleep(120);
  for (let i = 1; i <= 8; i++) { await p.mouse.move(rows[0].x, rows[0].y + (rows[2].y - rows[0].y) * i / 8); await sleep(40); }
  await sleep(250); await p.mouse.up(); await settle(p, "s51 the intent row dropped after its drag");
  check((await p.evaluate(() => JSON.stringify(intentOrder))) !== before, "dragging a plain row reorders the intents");
  /* The clear-intents door beside the add button: there while something is picked, gone after. */
  const fabOn = await p.evaluate(() => { const f = document.getElementById("clearIntentsFab"); const cs = getComputedStyle(f);
    return { on: f.classList.contains("on"), many: f.classList.contains("many"), n: f.querySelector(".fab-n").textContent, op: cs.opacity, vis: cs.visibility, title: f.title }; });
  check(fabOn.on && fabOn.many && fabOn.n === "2" && fabOn.op === "1" && fabOn.vis === "visible", "the clear-intents button shows for two picked intents with their count (" + JSON.stringify(fabOn.title) + ")");
  await p.evaluate(() => { document.getElementById("intentRailList").scrollTop = 400; });
  await p.evaluate(() => document.getElementById("clearIntentsFab").click()); await settle(p, "s52 evaluate(() => document.getElementById('clearIntentsFab').click())");
  const fabOff = await p.evaluate(() => { const f = document.getElementById("clearIntentsFab"); return { on: f.classList.contains("on"), picked: document.querySelectorAll("#intentRailList .rail-item.on").length, vis: getComputedStyle(f).visibility, top: document.getElementById("intentRailList").scrollTop }; });
  check(!fabOff.on && fabOff.picked === 0 && fabOff.vis === "hidden", "clicking it clears the intents and it fades away");
  check(fabOff.top === 0, "and the clear scrolls the panel to its top (scrollTop " + fabOff.top + ")");
  await p.evaluate(() => { const rows = document.querySelectorAll("#intentRailList .rail-item[data-si]"); rows[0].click(); }); await settle(p, "s53 evaluate(() => { const rows = document.querySelectorAll('#intentRailL...");
  await p.evaluate(() => { const rows = document.querySelectorAll("#intentRailList .rail-item[data-si]:not(.on)"); rows[0].dispatchEvent(new MouseEvent("click", { bubbles: true, ctrlKey: true })); }); await settle(p, "s54 evaluate(() => { const rows = document.querySelectorAll('#intentRailL...");
  await p.evaluate(() => document.getElementById("intentRailClear").click()); await settle(p, "s55 evaluate(() => document.getElementById('intentRailClear').click())");
  check((await p.evaluate(() => document.querySelectorAll("#intentRailList .rail-item.on").length)) === 0, "the clear button unpins everything");
  clean(e, "the intent panel");

  /* The fields: a long name fades behind the caret, then on the other side when the caret goes home. */
  e = since();
  await p.evaluate(() => document.querySelector("#pax").focus());
  await p.keyboard.type("Wojciechowska-Nowakowska", { delay: 8 }); await settle(p, "s56 keyboard.type('Wojciechowska-Nowakowska', { delay: 8 })");
  const f1 = await p.evaluate(() => { const c = document.querySelector("#pax").classList; return { l: c.contains("cut-l"), r: c.contains("cut-r") }; });
  await p.keyboard.press("Home"); await settle(p, "s57 keyboard.press('Home')");
  const f2 = await p.evaluate(() => { const c = document.querySelector("#pax").classList; return { l: c.contains("cut-l"), r: c.contains("cut-r") }; });
  check(f1.l && !f1.r && f2.r && !f2.l, "PAX fades left while typing and right after Home");
  await p.evaluate(() => document.getElementById("paxClear").click()); await settle(p, "s58 evaluate(() => document.getElementById('paxClear').click())");
  check(await p.evaluate(() => document.querySelector("#pax").value === ""), "the PAX eraser empties the field");
  clean(e, "the fields");

  /* Quick facts open and close. */
  e = since();
  await p.evaluate(() => document.getElementById("factsBtn").click()); await settle(p, "s59 evaluate(() => document.getElementById('factsBtn').click())");
  const facts = await p.evaluate(() => { const f = document.querySelector(".facts-panel"); return !!f && f.offsetParent !== null; });
  await p.keyboard.press("Escape"); await settle(p, "s60 keyboard.press('Escape')");
  check(facts, "Quick facts opens and Escape closes it");
  clean(e, "Quick facts");

  /* Search: a query narrows the list and greys the panel; the eraser and Escape both leave it whole. */
  e = since();
  const all = await p.evaluate(() => document.querySelectorAll("#list .card").length);
  await p.evaluate(() => { document.getElementById("intentRailList").scrollTop = 240; document.querySelector("#intent").focus(); });
  await p.keyboard.type("refund", { delay: 10 }); await settle(p, "s61 keyboard.type('refund', { delay: 10 })");
  const q = await p.evaluate(() => { const box = document.getElementById("intentRailList"); const first = box.querySelector(".rail-item:not(.on)");
    return { cards: document.querySelectorAll("#list .card").length, grey: box.querySelectorAll(".rail-nohit").length, top: box.scrollTop, firstGrey: !!first && first.classList.contains("rail-nohit") }; });
  check(q.top === 0 && !q.firstGrey, "the settle scrolls the panel to the top, a match first (scrollTop " + q.top + ")");
  await p.evaluate(() => document.getElementById("intentClear").click()); await settle(p, "s62 evaluate(() => document.getElementById('intentClear').click())");
  const after = await p.evaluate(() => ({ cards: document.querySelectorAll("#list .card").length, grey: document.querySelectorAll("#intentRailList .rail-nohit").length, v: document.querySelector("#intent").value }));
  check(q.cards < all && q.grey > 0, "a query narrows the list (" + all + " to " + q.cards + ") and greys " + q.grey + " rows");
  check(after.v === "" && after.grey === 0 && after.cards === all, "the eraser restores the list and un-greys the panel");
  /* BOARD 344, the OTHER way out of a query, and the one a hand reaches for. The eraser above
     is #intentClear; Escape from inside the box climbs the ladder at search-box.js:88 and
     sheds the query through hooks.clearSearchQuery (escape-ladder.js:31), a rung nothing in
     this file had ever stood on. One rung: the query goes and anything else survives. */
  await p.evaluate(() => document.querySelector("#intent").focus());
  await p.keyboard.type("refund", { delay: 10 }); await settle(p, "s63 keyboard.type('refund', { delay: 10 })");
  const qe0 = await p.evaluate(() => ({ v: document.querySelector("#intent").value, cards: document.querySelectorAll("#list .card").length }));
  await p.keyboard.press("Escape"); await settle(p, "s64 keyboard.press('Escape')");
  const qe1 = await p.evaluate(() => ({ v: document.querySelector("#intent").value, cards: document.querySelectorAll("#list .card").length }));
  check(qe0.cards < all && qe1.v === "" && qe1.cards === all,
    "and Escape sheds the query by its own rung (" + all + " to " + qe0.cards + " to " + qe1.cards + ")");
  clean(e, "search");

  /* The dialogs' folds and the editor's Save. */
  e = since();
  await p.evaluate(() => document.querySelector('[data-act="settings"]').click()); await settle(p, "s65 evaluate(() => document.querySelector('[data-act='settings']').click())");
  const acc = await p.evaluate(async () => {
    const nav = [...document.querySelectorAll("#screenHost [data-sx]")];
    if (nav.length < 2) return { n: nav.length };
    /* The name lives in Account since the desk's sign-in became the person's own (Max, 2026-11-12 02:07: the agent name "to
       Account"). The tab reopens at the section last shown (the theme leg leaves it at Appearance), and each click redraws the list. */
    const account = document.querySelector('#screenHost [data-sx="account"]');
    if (account) account.click();
    await __smokeSettle(10000, "i29 if (account) account.click()");
    const hadName = !!document.getElementById("setAgentName");
    document.querySelector('#screenHost [data-sx="appearance"]').click();
    await __smokeSettle(10000, "i30 document.querySelector('#screenHost [data-sx='appearance'...");
    const appOn = !!document.querySelector('#screenHost [data-sx="appearance"].on');
    const nameGone = !document.getElementById("setAgentName");
    const glass = !!document.querySelector('#setBody [data-seg="glass"]');
    const back = document.querySelector('#screenHost [data-sx="general"]');
    if (back) back.click();
    await __smokeSettle(10000, "i31 if (back) back.click()");
    return { n: nav.length, hadName, appOn, nameGone, glass,
      genOn: !!document.querySelector('#screenHost [data-sx="general"].on'),
      nameOnlyInAccount: !document.getElementById("setAgentName") };
  });
  check(acc.n >= 2 && acc.hadName && acc.appOn && acc.nameGone && acc.glass && acc.genOn && acc.nameOnlyInAccount,
    "Settings shows one section at a time: the name in Account and not in General, and Appearance is the one that holds Blur ("
    + acc.n + " sections)");
  /* WHAT THE SCREEN IS MADE OF, board 452: the sections it holds, in order, and the two rows the
     first of them holds. Read as a list rather than asserted one at a time, so a section
     arriving as well as a section leaving is a failure. A section with no row is left out of
     the screen, which is why Teams and AI are not in this list. */
  const setSecs = await p.evaluate(() => {
    const nav = [...document.querySelectorAll("#screenHost [data-sx]")];
    const rows = [...document.querySelectorAll("#setBody .set-row")];
    const h2 = document.querySelector("#setBody h2");
    return { ids: nav.map(d => d.getAttribute("data-sx")),
             title: h2 ? h2.textContent : "",
             rows: rows.map(r => (r.querySelector("input,select") || {}).id || "").filter(Boolean) };
  });
  check(setSecs.ids.join(",") === "all,account,general,appearance,layout,keys,notifications,reset,about" /* was ...,notifications,data,about: Data and defaults became Reset defaults */ && setSecs.title === "General"
        && setSecs.rows.join(",") === "setUiLang" && setSecs.ids.indexOf("catalog") < 0,
    "Settings holds All settings, then Account, General, Appearance, Layout, Keyboard shortcuts, Notifications, Reset defaults and About (was Data and defaults),"
    + " General holding the language (the name moved to Account) and nothing about catalogs: " + JSON.stringify(setSecs));
  await p.evaluate(() => closeScreenTab("settings")); await settle(p, "s66 evaluate(() => closeScreenTab('settings'))");
  /* THE LIBRARY'S PAGES. Each section is a page, its fold's summary hidden, so a page whose fold is shut shows its
     title and nothing under it (Max's finding of 2026-11-09). What is asserted is what is on screen after a redraw:
     the page left on is the page again, open, and a page whose fold a script shut is open when drawn. */
  await p.evaluate(() => document.querySelector('[data-act="manage"]').click()); await settle(p, "s67 evaluate(() => document.querySelector('[data-act='manage']').click())");
  const shownPage = () => p.evaluate(() => { const d = [...document.querySelectorAll("#screenHost details[data-mg]")].filter(x => !x.hidden);
    return d.length === 1 ? { key: d[0].getAttribute("data-mg"), open: d[0].open } : { key: null, n: d.length }; });
  const mgKey = await p.evaluate(async () => { const ds = [...document.querySelectorAll("#screenHost details[data-mg]")];
    const d = ds.find(x => x.hidden) || ds.find(x => x.getAttribute("data-mg") === "catmac") || ds[0]; if (!d) return { n: ds.length, key: null };
    const key = d.getAttribute("data-mg");
    document.querySelector('#screenHost .sx-sec[data-lm="' + key + '"]').click(); await __smokeSettle(10000, "i32 document.querySelector('#screenHost .sx-sec[data-lm='' +...");
    const now = document.querySelector('#screenHost details[data-mg="' + key + '"]');
    return { n: ds.length, key, toggled: !!now && !now.hidden && now.open }; });
  const reopen = () => p.evaluate(async () => { closeScreenTab("library"); await __smokeSettle(10000, "i33 const reopen = () => p.evaluate(async () => { closeScreen...");
    document.querySelector('[data-act="manage"]').click(); await __smokeSettle(10000, "i34 document.querySelector('[data-act='manage']').click()"); });
  if (mgKey.key !== null) await reopen();
  const mgAfter = mgKey.key === null ? null : await shownPage();
  if (mgKey.key !== null) await p.evaluate(async key => { const d = document.querySelector('#screenHost details[data-mg="' + key + '"]');
    if (d && d.open) d.open = false; await __smokeSettle(10000, "i35 if (d && d.open) d.open = false"); }, mgKey.key);
  if (mgKey.key !== null) await reopen();
  const mgBack = mgKey.key === null ? null : await shownPage();
  check(mgKey.n > 0 && mgKey.key !== null && mgKey.toggled === true,
    "a Library section click shows its page, open (" + mgKey.n + " sections)");
  check(!!mgAfter && mgAfter.key === mgKey.key && mgAfter.open === true,
    "and that page is the one shown, open, when the Library is drawn again (" + JSON.stringify(mgAfter) + ")");
  check(!!mgBack && mgBack.key === mgKey.key && mgBack.open === true,
    "and a page whose fold was shut is open when drawn, a page having no summary to open it by (" + JSON.stringify(mgBack) + ")");

  /* THE SAME LIST A DESK HAS, in a browser that has no folder to read: one row, the catalog this
     page is holding, marked and offering Eject. The file-backed rows are the host's, so what is
     asserted here is that there are none of them and that the one row is still drawn. */
  const mgList = await p.evaluate(async () => {
    dismissModal(); closeScreenTab("library"); await __smokeSettle(10000, "i36 dismissModal(); closeScreenTab('library')");
    document.querySelector('[data-act="manage"]').click(); await __smokeSettle(10000, "i37 document.querySelector('[data-act='manage']').click()");
    const d = document.querySelector('#screenHost details[data-mg="data"]');
    if (!d) return { step: "no data fold" };
    if (!d.open) d.querySelector("summary").click();
    await __smokeSettle(10000, "i38 if (!d.open) d.querySelector('summary').click()");
    const rows = [...document.querySelectorAll("#mgCatList .ec-row")];
    const out = { step: "open", n: rows.length,
                  open: !!document.getElementById("mgCatOpen"),
                  change: !!document.getElementById("mgCatFolder"),
                  name: rows[0] ? (rows[0].querySelector(".ec-name b") || {}).textContent : null,
                  loaded: !!rows[0] && rows[0].classList.contains("is-loaded"),
                  act: rows[0] ? [...rows[0].querySelectorAll("button.btn")].map(x => x.getAttribute("aria-label") || x.textContent).join("|") : null,
                  meta: rows[0] ? (rows[0].querySelector(".ec-meta") || {}).textContent : null,
                  hosted: !!window.E_HOST };
    /* EXPORT COMES WHEN THERE IS SOMETHING TO EXPORT, ruled 2026-09-17: nothing has been edited
       on top of this catalog, so the file it came from holds every word an export would write.
       One edit through the product's own save, and the row is asked again. */
    window.pack.who = "Ada"; window.savePack(); window.paintCatalogList();
    await __smokeSettle(10000, "i39 window.pack.who = 'Ada'; window.savePack(); window.paintC...");
    const after = [...document.querySelectorAll("#mgCatList .ec-row")][0];
    out.actEdited = after ? [...after.querySelectorAll("button.btn")].map(x => x.getAttribute("aria-label") || x.textContent).join("|") : null;
    delete window.pack.who; window.savePack(); window.paintCatalogList();
    await __smokeSettle(10000, "i40 delete window.pack.who; window.savePack(); window.paintCa...");
    closeScreenTab("library"); await __smokeSettle(10000, "i41 closeScreenTab('library')");
    return out;
  });
  check(mgList.step === "open" && mgList.n === 1 && mgList.loaded && mgList.act === "Eject"
        && mgList.actEdited === "Export…|Eject"
        && mgList.name === "Unnamed catalog" && !mgList.open && !mgList.change
        && /card/.test(mgList.meta || ""),
    "the Library lists the catalog this browser holds as its one row, marked and carrying Eject -"
    + " and Export beside it the moment there is an edit to export - with none of the host's file"
    + " rows and no folder on the title line, left unnamed because the catalog has no file of its own ("
    + JSON.stringify({ hosted: mgList.hosted, name: mgList.name, n: mgList.n, loaded: mgList.loaded, act: mgList.act, meta: mgList.meta,
                       open: mgList.open, change: mgList.change }) + ")");

  /* 2s9x: CATALOG AND DATA'S ROWS ON A NARROW WINDOW, in Polish, its longest. A browser has no host,
     so Join a team and Saved copies are added as the desk draws them. At 600 and at 1280 by 880 every
     button lies inside the card and is the element under its own centre, read by hit test. */
  const libBar = async (width) => {
    await p.setViewport({ width, height: 880 }); await settle(p, "s68 setViewport({ width, height: 880 })");
    return p.evaluate(async () => {
      closeScreenTab("library"); await __smokeSettle(10000, "i42 closeScreenTab('library')");
      setUiLang("pl"); await __smokeSettle(10000, "i43 setUiLang('pl')");
      document.querySelector('[data-act="manage"]').click(); await __smokeSettle(10000, "i44 document.querySelector('[data-act='manage']').click()");
      const page = document.querySelector('#screenHost .sx-sec[data-lm="data"]');
      if (page) { page.click(); await __smokeSettle(10000, "i45 if (page) { page.click()"); }
      const card = document.querySelector("#screenHost .lib-list"), load = document.getElementById("mgImportCatalog");
      const acts = card && card.querySelector(".mg-data-acts");
      if (!acts || !load) return { step: "missing" };
      for (const [id, label] of [["mgJoinTeam", "Dołącz do zespołu"], ["mgHistory", "Zapisane kopie…"]]) {
        if (document.getElementById(id)) continue;
        const b = document.createElement("button"); b.type = "button"; b.className = "btn"; b.id = id; b.textContent = label;
        load.parentNode.appendChild(b);
      }
      await __smokeSettle(10000, "i46 the two buttons added to the bar");
      const c = card.getBoundingClientRect();
      const btns = [...acts.querySelectorAll("button")].filter(b => b.offsetParent);
      const out = btns.map(b => {
        const r = b.getBoundingClientRect();
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return { id: b.id, inside: r.left >= c.left - 0.5 && r.right <= c.right + 0.5
          && r.top >= c.top - 0.5 && r.bottom <= c.bottom + 0.5, hit: !!(hit && (hit === b || b.contains(hit))) };
      });
      const rows = new Set(btns.map(b => Math.round(b.getBoundingClientRect().top))).size;
      const res = { step: "read", width: innerWidth, lang: document.documentElement.lang, n: out.length, rows, out };
      closeScreenTab("library"); await __smokeSettle(10000, "i47 closeScreenTab('library')");
      setUiLang("en"); await __smokeSettle(10000, "i48 setUiLang('en')");
      return res;
    });
  };
  const bar600 = await libBar(600), bar1280 = await libBar(1280);
  await p.setViewport({ width: 1500, height: 950 }); await settle(p, "s69 setViewport({ width: 1500, height: 950 })");
  check(bar600.step === "read" && bar600.width === 600 && bar600.lang === "pl" && bar600.n === 4
        && bar600.out.every(b => b.inside && b.hit)
        && bar1280.step === "read" && bar1280.width === 1280 && bar1280.n === 4 && bar1280.out.every(b => b.inside && b.hit),
    "2s9x Catalog and data's rows in Polish: at 600px and at 1280px every button lies inside the card and is the"
    + " element under its own centre: " + JSON.stringify({ bar600, bar1280: { n: bar1280.n } }));

  /* THE AWAITING MARK ON THE LIBRARY ROW, board 571. A whole catalog never draws it. The
     catalog is the invented sample with every key named pl taken off, langs still declaring
     that language, handed to the page as the desk hands one, never written into the tree. The
     control is the same sample left whole. */
  const sampleData = JSON.parse(fs.readFileSync(path.join(RUN.dir, E.SIBLING_AS.sampleV2), "utf8"));
  const stripNamed = (v, name) => {
    if (Array.isArray(v)) return v.map(x => stripNamed(x, name));
    if (v && typeof v === "object") {
      const o = {};
      Object.keys(v).forEach(k => { if (k !== name) o[k] = stripNamed(v[k], name); });
      return o;
    }
    return v;
  };
  const oneLangData = stripNamed(sampleData, "pl");
  delete oneLangData.hash;
  const asDoc = c => JSON.stringify(c);
  /* A CONDITION WITH A DEADLINE, NEVER A SLEEP, board item 573. This leg arrived waiting by the
     clock - 2.4 s after load, 1.9 s and 0.5 s guessing at buttons, 0.8 s between interactions -
     which is a guess at how fast this desk is and a flake on a slower one. waitForFunction polls
     inside the page, so each wait ends at the first moment its condition holds. The name travels
     with it and a timeout is recorded rather than thrown: the caller decides whether a thing
     that did not arrive is a failure, and one of them, the catalog offer on a page that may
     never raise it, is not. Every name that timed out reaches the leg's own message, so a slow
     desk reddens with a sentence instead of reading a half-drawn page. */
  const lateFor = [];
  /* The same wait as the shared helper's, bound to this leg's own list of names. */
  const untilHere = (pg, fn, what, ms) => until(pg, fn, what, lateFor, ms);
  const readLibraryAwaiting = async (body, label) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-571-"));
    let ctx = null;
    try {
      fs.copyFileSync(RUN.page, path.join(dir, "etiuda.html"));
      ctx = b.createBrowserContext ? await b.createBrowserContext()
        : await b.createIncognitoBrowserContext();
      const q = await ctx.newPage();
      await hookInstall(q);
      await q.setViewport({ width: 1500, height: 950 });
      q.on("dialog", d => d.accept());
      q.on("pageerror", x => errs.push("pageerror: " + String(x.message || x)));
      await E.seedCatalog(q, body);
      /* Board item 630: the boot dance is the shared helper's, the same one the main page
         uses, so the two copies cannot drift apart again. Whatever it waited out comes back
         here and reaches this leg's own sentence. */
      lateFor.push.apply(lateFor, await bootAndDismiss(q,
        "file:///" + path.join(dir, "etiuda.html").replace(/\\/g, "/"), label));
      /* Three steps, each waited on by what it produces. They were one evaluate with three
         sleeps inside it, where a slow desk read a modal that had not finished opening. */
      await q.evaluate(() => { if (typeof dismissModal === "function") dismissModal(); });
      /* THE THING THAT MOVES, measured rather than guessed on 2026-09-20: #modalCard is on the
         page from the first paint at offsetWidth 0, so waiting for it to go never ends, and the
         question dismissModal was closing is #eCatalogOffer. The door below is asked for by EXISTENCE
         and not by visibility, for the same reason: it sits in a menu that is closed until it is
         opened, so its offsetWidth is 0 on a page where clicking it works perfectly. Both wrong
         conditions were caught by this leg going red with a sentence naming the wait, which is
         what the change is for. */
      await untilHere(q, () => { const m = document.querySelector("#eCatalogOffer");
                             return !m || m.offsetWidth === 0; },
                  label + ": the catalog dialog to close", 10000);
      const canManage = await untilHere(q, () => !!document.querySelector('[data-act="manage"]'),
                                    label + ": the Manage door", 20000);
      if (!canManage) return { step: "no manage" };
      await q.evaluate(() => document.querySelector('[data-act="manage"]').click());
      if (!await untilHere(q, () => !!document.querySelector('#screenHost details[data-mg="data"]'),
                       label + ": the data fold", 20000))
        return { step: "no data fold" };
      await q.evaluate(() => {
        const fold = document.querySelector('#screenHost details[data-mg="data"]');
        if (fold && !fold.open) fold.querySelector("summary").click();
      });
      await untilHere(q, () => document.querySelectorAll("#mgCatList .ec-row").length > 0,
                  label + ": a Library row", 20000);
      return await q.evaluate(() => {
        const row = document.querySelector("#mgCatList .ec-row.is-loaded")
          || document.querySelector("#mgCatList .ec-row");
        if (!row) return { step: "no row",
          n: document.querySelectorAll("#mgCatList .ec-row").length };
        const sel = 'svg circle[cx="12.5"][cy="12.5"][r="8"]';
        const mark = row.querySelector(sel);
        const svg = mark && mark.closest("svg");
        const box = svg ? svg.getBoundingClientRect() : null;
        const awaitEl = row.querySelector(".ec-await");
        return {
          step: "open",
          n: document.querySelectorAll("#mgCatList .ec-row").length,
          marks: row.querySelectorAll(sel).length,
          inAwait: !!(awaitEl && awaitEl.querySelector(sel)),
          w: box ? +box.width.toFixed(2) : 0,
          h: box ? +box.height.toFixed(2) : 0,
          meta: ((row.querySelector(".ec-meta") || {}).textContent || "")
            .replace(/\s+/g, " ").trim(),
          cards: (typeof cards !== "undefined" && cards && cards.length) || 0
        };
      });
    } finally {
      await hookDrain(ctx, label);
      if (ctx) await ctx.close().catch(() => {});
      fs.rmSync(dir, { recursive: true, force: true });
    }
  };
  const missingSecond = await readLibraryAwaiting(asDoc(oneLangData),
    "571 a catalog missing its second language");
  const wholeSample = await readLibraryAwaiting(asDoc(sampleData),
    "571 the whole sample");
  const awaitPhrase = /\d+ cards? awaiting PL/i;
  check(missingSecond.step === "open" && missingSecond.marks === 1 && missingSecond.inAwait
        && Math.round(missingSecond.w) === 14 && Math.round(missingSecond.h) === 14
        && awaitPhrase.test(missingSecond.meta || "")
        && missingSecond.cards === (sampleData.cards || []).length,
    "571a the Library row on a catalog missing its second language shows the awaiting count"
    + " with the approved mark at 14 px (" + JSON.stringify(missingSecond) + ")"
    + (lateFor.length ? " - WAITED OUT: " + lateFor.join("; ") : ", every step waited on a"
       + " condition and none timed out"));
  check(wholeSample.step === "open" && wholeSample.marks === 0 && !wholeSample.inAwait
        && !awaitPhrase.test(wholeSample.meta || ""),
    "571b the same row on the whole sample finds neither the count nor the mark ("
    + JSON.stringify(wholeSample) + ")");

  /* ---- ONE DECLARED LANGUAGE, board 649 ------------------------------------------------------
   *
   * The spec decided on 2026-09-04 that one declared language is legal and that the control does
   * not act: at one it is "the code, rendered in the same box, inert". The runtime did not do it -
   * the header's control was two static buttons in the markup and nothing ever rebuilt them, so a
   * catalog declaring one language got a button selecting a language with no text in it - and the
   * finding that said so was an exhaustive search of src/, which is a reading and not a
   * measurement. THIS IS THE MEASUREMENT, and it is the control on the fix.
   *
   * THE STORED LANGUAGE IS SEEDED BEFORE THE FIRST LINE OF THE ENGINE RUNS, because the question
   * is not only what the box shows: boot seeds the first tab from "eLang", so a desk that had a
   * bilingual catalog and loads a one-language one arrives holding a language the catalog does not
   * speak. Seeding it is what makes this leg ask that, and it is where the defect was worst - the
   * language was not only selectable, it was already selected and written back to storage.
   *
   * WHY EN IS THE SINGLE LANGUAGE HERE, and it is a finding rather than a preference. A catalog
   * declaring pl alone does not reach this screen at all: normaliseCatalog validates every card
   * through parseMacrosData, which requires the v1 flat keys `t` and `en` by name, while
   * setContentLangs has not run yet - so a pl-only catalog throws "card 1: title (t) is required"
   * inside eCatalog()'s try, the sibling becomes null and the desk shows the empty screen with no
   * word said. Measured 2026-09-21 in bare node and in a window. That is a defect of its own and
   * has a board row; the one this leg holds is the control, which is reachable today.
   */
  const enOnlyData = stripNamed(sampleData, "pl");
  enOnlyData.langs = (sampleData.langs || []).filter(l => l && l.code === "en");
  enOnlyData.commentLang = "en";
  delete enOnlyData.hash;
  /* WHICH BLOCKS OUGHT TO BE TINTED, per declared language, written from the spec and read from
     the catalog the lab is given rather than from the page (2026-09-25). Spec 2.6: the primary is
     untinted and every other language shares the secondary tint; a card pinned to a language
     shows that language whatever the toggle says; a card with no body in the wanted language
     shows the primary. So a block is tinted exactly when the language ITS CARD SHOWS is not the
     first declared one. The leg used to count tinted blocks and want none while the primary
     showed, which held only for a sample whose pinned cards were pinned to the primary: the
     letters set pins two cards to English, Mirabelka pins two to Polish. The answer is
     `{ code: { cardId: tinted } }`. */
  const tintMaps = data => {
    const codes = (data.langs || []).map(l => l && l.code).filter(Boolean);
    const has = (c, l) => !!(c.body && c.body[l] != null && String(c.body[l]) !== "");
    const out = {};
    codes.forEach(x => {
      const m = {};
      (data.cards || []).forEach(c => {
        const want = codes.indexOf(c.lockLang) > -1 ? c.lockLang : x;
        m[c.id] = (has(c, want) ? want : codes[0]) !== codes[0];
      });
      out[x] = m;
    });
    return out;
  };
  /** Boot a lab on `body` with `seed` already written into "eLang", read the header's language
   *  control, press it, and read it again. Given `data`, the catalog `body` holds, each read also
   *  counts the blocks whose tint disagrees with tintMaps(data) for the language on screen, and a
   *  press that switches is WAITED ON: the list re-tints in chunks of 28 cards a frame after a
   *  200 ms tail, measured at about 760 to 920 ms over Mirabelka's 273 blocks, so the read waits
   *  for the state the spec names, with a deadline, rather than for a guess at this desk's speed. */
  const readLangControl = async (body, label, seed, data) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-649-"));
    let ctx = null;
    try {
      fs.copyFileSync(RUN.page, path.join(dir, "etiuda.html"));
      ctx = b.createBrowserContext ? await b.createBrowserContext()
        : await b.createIncognitoBrowserContext();
      const q = await ctx.newPage();
      await hookInstall(q);
      await q.setViewport({ width: 1500, height: 950 });
      q.on("dialog", d => d.accept());
      q.on("pageerror", x => errs.push("pageerror: " + String(x.message || x)));
      await q.evaluateOnNewDocument(l => { try { localStorage.setItem("eLang", l); } catch (e) {} }, seed);
      await E.seedCatalog(q, body);
      lateFor.push.apply(lateFor, await bootAndDismiss(q,
        "file:///" + path.join(dir, "etiuda.html").replace(/\\/g, "/"), label));
      const maps = data ? tintMaps(data) : null;
      /* The disagreement with the spec for the language on screen, as counts: blocks tinted
         wrongly, cards with blocks the catalog does not name, and cards the map could judge. */
      const judge = (M) => {
        const m = M && (typeof lang !== "undefined") ? M[lang] : null;
        if (!m) return null;
        let wrong = 0, unknown = 0, judged = 0, expect = 0;
        document.querySelectorAll(".card[data-id]").forEach(card => {
          const bs = card.querySelectorAll(".txt");
          if (!bs.length) return;
          const id = card.getAttribute("data-id");
          if (!(id in m)) { unknown++; return; }
          judged++;
          bs.forEach(x => { if (m[id]) expect++; if (x.classList.contains("plx") !== m[id]) wrong++; });
        });
        return { wrong, unknown, judged, expect };
      };
      /* Installed through the protocol, which the page's own policy does not govern, so that the
         read and the wait below count by one function rather than two copies of it. */
      if (maps) await q.evaluate("window.__smokeTint = " + judge.toString() + ";");
      const read = () => q.evaluate(M => {
        const bs = [...document.querySelectorAll("#seg button")];
        const box = document.querySelector("#seg");
        return {
          spec: M ? window.__smokeTint(M) : null,
          codes: bs.map(x => x.dataset.l),
          text: bs.map(x => x.textContent.trim()),
          on: bs.filter(x => x.classList.contains("on")).map(x => x.dataset.l),
          declared: (typeof CONTENT_LANGS !== "undefined") ? CONTENT_LANGS.slice() : null,
          lang: (typeof lang !== "undefined") ? lang : null,
          eLang: (() => { try { return localStorage.getItem("eLang"); } catch (e) { return "?"; } })(),
          cards: document.querySelectorAll(".card").length,
          blocks: document.querySelectorAll(".card .txt").length,
          tinted: [...document.querySelectorAll(".card .txt")]
            .filter(x => x.classList.contains("plx")).length,
          w: box ? Math.round(box.getBoundingClientRect().width) : 0
        };
      }, maps);
      /* THE SPEC'S STATE, WAITED FOR. It cannot be met part way: a card the chunks have not reached
         yet still carries the other language's tint unless it is pinned, and a pinned card is the
         same either way, so "no block disagrees" holds only once every card that changes has
         changed. A timeout is recorded, never thrown, and the read after it says how far off. */
      const specHolds = (want) => q.waitForFunction((M, w) => {
        if (w && lang !== w) return false;
        const s = window.__smokeTint(M);
        return !!s && s.wrong === 0 && s.unknown === 0 && s.judged > 0;
      }, { timeout: 15000, polling: 50 }, maps, want).then(() => true, () => false);
      if (maps && !await specHolds(null)) lateFor.push(label + ": the tint the spec names, at boot");
      const before = await read();
      /* A REAL POINTER AT THE RECT'S CENTRE. el.click() fires no pointerdown and reaches through
         a scrim, so it is not the interaction being asked about. The target is the button that is
         NOT lit where there are two, and the only one there is where there is one. */
      const target = await q.evaluate(() => {
        const bs = [...document.querySelectorAll("#seg button")];
        const el = bs.find(x => !x.classList.contains("on")) || bs[0];
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { l: el.dataset.l, x: r.x + r.width / 2, y: r.y + r.height / 2 };
      });
      if (target) await q.mouse.click(target.x, target.y);
      if (maps && target && target.l !== before.lang) {
        /* A press that is meant to switch is waited on by the state it must reach. */
        if (!await specHolds(target.l))
          lateFor.push(label + ": the tint the spec names after pressing " + target.l);
      } else {
        /* THE ONE PLACE A CONDITION CANNOT BE WRITTEN, and it is said out loud rather than dressed
           up: half of what this leg asserts is that NOTHING happened, and an absence has no event
           to wait for. The budget is setLang's own deferred tail - 200 ms after the thumb's glide -
           with three times that as margin, so a switch that was going to happen has happened. */
        await sleep(700);
      }
      const after = await read();
      return { before, after, target };
    } finally {
      await hookDrain(ctx, label);
      if (ctx) await ctx.close().catch(() => {});
      fs.rmSync(dir, { recursive: true, force: true });
    }
  };
  const one = await readLangControl(asDoc(enOnlyData),
    "649 a catalog declaring one language", "pl");
  const two = await readLangControl(asDoc(sampleData), "649 the whole sample", "pl", sampleData);
  const same = (a, x) => JSON.stringify(a) === JSON.stringify(x);
  check(same(one.before.declared, ["en"]) && same(one.before.codes, ["en"])
        && same(one.before.on, ["en"]) && one.before.cards > 0,
    "649a a catalog declaring one language shows that one code in the header and no other ("
    + JSON.stringify(one.before) + ")");
  check(one.before.lang === "en" && one.before.eLang === "en",
    "649b the language on screen is the declared one although this browser had stored the other"
    + " (lang " + JSON.stringify(one.before.lang) + ", eLang " + JSON.stringify(one.before.eLang) + ")");
  /* The button pressed is the one that is not lit where there are two, so at one language the
     target must BE the lit one: that clause is what gives this check teeth of its own rather
     than passing because 649a's two buttons happened to leave the desk where it started. */
  check(!!one.target && one.target.l === (one.before.on[0] || null)
        && one.after.lang === "en" && one.after.eLang === "en"
        && same(one.after.on, ["en"]) && one.after.cards === one.before.cards,
    "649c pressing that control does not act: " + JSON.stringify(one.target && one.target.l)
    + " pressed at its centre and " + JSON.stringify(one.after));
  check(same(two.before.declared, ["en", "pl"]) && same(two.before.codes, ["en", "pl"])
        && same(two.before.on, ["pl"]) && two.before.lang === "pl"
        && two.after.lang === "en" && same(two.after.on, ["en"]),
    "649d the control: two declared languages keep two codes, the stored one is honoured, and"
    + " pressing the other still switches (" + JSON.stringify([two.before.on, two.after.on]) + ")");

/* ---- ANY SET OF DECLARED LANGUAGES, board 646 ----------------------------------------------
   *
   * Maxim ruled on 2026-09-21 that the desk accepts a catalog declaring any set of languages, of
   * any size and any codes, including one that excludes English and Polish entirely. The runtime
   * read exactly `en` and `pl`, so English with German was refused as firmly as three languages
   * were; the columns are derived now, and this is the measurement in a window rather than in
   * bare node, on the same lab 649 uses.
   *
   * THE CODES ARE RENAMED RATHER THAN INVENTED, so the catalog under the desk is the shipped
   * sample in every other respect - the cards, the shelves, the requests and the block shapes
   * are a real catalog's, and what differs is the two letters naming each column.
   */
  const LANG_KEYED = new Set(["title", "body", "note", "label", "clause", "action", "topic",
                              "greet", "stop"]);
  const renameLangs = (data, map) => {
    const walk = (v, key) => {
      if (Array.isArray(v)) return v.map(x => walk(x, key));
      if (!v || typeof v !== "object") return v;
      const o = {};
      Object.keys(v).forEach(k => {
        o[(LANG_KEYED.has(key) && map[k]) ? map[k] : k] = walk(v[k], k);
      });
      return o;
    };
    const out = walk(JSON.parse(JSON.stringify(data)), null);
    out.langs = (data.langs || []).map(l => ({ code: map[l.code] || l.code,
                                               label: (map[l.code] || l.code).toUpperCase() }));
    out.commentLang = map[data.commentLang] || data.commentLang;
    (out.cards || []).forEach(c => { if (c.lockLang && map[c.lockLang]) c.lockLang = map[c.lockLang]; });
    delete out.hash;
    delete out.sig;
    return out;
  };
  const plOnlyData = stripNamed(sampleData, "en");
  plOnlyData.langs = (sampleData.langs || []).filter(l => l && l.code === "pl");
  plOnlyData.commentLang = "pl";
  delete plOnlyData.hash;
  const foreignData = renameLangs(sampleData, { en: "de", pl: "uk" });

  const solo = await readLangControl(asDoc(plOnlyData),
    "646 a catalog declaring Polish alone", "en");
  check(same(solo.before.declared, ["pl"]) && same(solo.before.codes, ["pl"])
        && solo.before.lang === "pl" && solo.before.cards > 0,
    "646m a catalog declaring Polish alone reaches the screen at all, which it did not: the"
    + " whitelist asked the live language list before the catalog had set it and threw on a"
    + " missing `t`, so the desk showed the empty screen with nothing said ("
    + JSON.stringify(solo.before) + ")");

  /* `two` above read the same sample under en and pl with "pl" stored, so it arrived showing pl
     and pressing took it to en. The renamed copy arrives showing de - the column en was renamed
     to - and pressing takes it to uk, which was pl. So the two runs are the same two views under
     different names, and the counts must match ACROSS the swap. */
  const foreign = await readLangControl(asDoc(foreignData),
    "646 a catalog declaring neither founding code", "en", foreignData);
  check(same(foreign.before.declared, ["de", "uk"]) && same(foreign.before.codes, ["de", "uk"])
        && same(foreign.before.on, ["de"]) && foreign.before.cards === two.before.cards
        && foreign.before.blocks === two.after.blocks
        && foreign.after.blocks === two.before.blocks,
    "646n a catalog declaring neither English nor Polish loads whole and renders what the sample"
    + " it was renamed from renders: " + foreign.before.cards + " card(s), "
    + foreign.before.blocks + " block(s) showing de against " + two.after.blocks + " showing en,"
    + " and " + foreign.after.blocks + " showing uk against " + two.before.blocks + " showing pl."
    + " The header names its own two codes " + JSON.stringify(foreign.before.codes)
    + ". Before this the reader refused the catalog outright");
  /* THE TINT IS THE EYE'S HALF and it is measured rather than assumed: the spec's rule is that
     the primary is untinted and every other language shares the secondary tint, and it was
     written as "is it Polish", which tints nothing at all on a desk whose codes are de and uk.
     WHAT THIS LEG GUARDS, on any sample: every block's tint agrees with the language ITS CARD
     shows, which is the toggle's unless the card is pinned (tintMaps above), in all four views,
     each read once the list has reached that state. It asked "none tinted while the primary
     shows", which is the same rule only for a sample with no card pinned to a secondary, and it
     read 700 ms after the press, which is the switch's end only for a short list; Mirabelka
     broke both on 2026-09-25 with the engine right. "Tinted more than none" in the secondary
     stays, so a sample made all of pinned cards cannot pass it by agreeing with an empty map. */
  const tintOk = v => !!v.spec && v.spec.wrong === 0 && v.spec.unknown === 0
    && v.spec.judged === v.cards && v.tinted === v.spec.expect;
  const tintSays = v => v.tinted + " tinted of " + v.blocks + " (the spec: " + (v.spec ? v.spec.expect
    + ", " + v.spec.wrong + " disagreeing, " + v.spec.unknown + " unknown, " + v.spec.judged
    + " of " + v.cards + " cards judged" : "not judged") + ")";
  check(tintOk(foreign.before) && foreign.before.lang === "de"
        && tintOk(foreign.after) && foreign.after.on[0] === "uk" && foreign.after.tinted > 0
        && tintOk(two.before) && two.before.lang === "pl" && two.before.tinted > 0
        && tintOk(two.after) && two.after.lang === "en",
    "646o pressing the second code switches to it, and every block's tint follows the PRIMARY"
    + " rather than Polish, a pinned card's by the language it is pinned to: showing de "
    + tintSays(foreign.before) + ", showing uk " + tintSays(foreign.after) + "."
    + " THE CONTROL, the same catalog under its own names: showing pl " + tintSays(two.before)
    + ", showing en " + tintSays(two.after)
    + (lateFor.length ? " - WAITED OUT: " + lateFor.join("; ") : ""));

  /* THE OFFER THAT REPLACES ONE CATALOG WITH ANOTHER, ruled 2026-09-17: it is the mirror of
     Load catalog? and carries no sentence under its heading, only the location line the other
     one has. Raised here rather than found, because a browser has no folder to find a second
     catalog in; the dialog is the same function all five channels end in, and Escape closes it
     without recording a refusal. The heading is checked against the pair for the language the
     run is in, which is what says the Polish half arrived with the English. */
  const HEAD_REPLACE = { en: "Replace catalog?", pl: "Zastąpić katalog?" };
  const offer2 = await p.evaluate(async () => {
    /* A name planted inside the catalog, which the offer must not show: it names the file. */
    const shown = eOfferCatalogDialog(
      { id: "probe-second-catalog", name: "Second catalog", cards: [],
        intents: { en: ["a"] }, categories: { gen: "General" } },
      { file: "second.ec", foundHtml: '<code>second.ec</code>', force: true, asked: true, accept: () => false });
    const card = document.querySelector("#eCatalogOffer");
    const out = { shown: shown, lang: document.documentElement.getAttribute("lang") || "",
                  h2: card ? card.querySelector("h3").textContent : "",
                  subs: card ? [...card.querySelectorAll("p.ec-sub")].map(x => x.textContent) : [],
                  acts: card ? [...card.querySelectorAll(".tour-actions .btn")].length : 0,
                  name: card ? (card.querySelector(".ec-what b") || {}).textContent : "",
                  focus: !!card && card.contains(document.activeElement) };
    (document.activeElement || document).dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await __smokeSettle(10000, "i49 (document.activeElement || document).dispatchEvent(new Ke...");
    out.gone = !document.getElementById("eCatalogOffer");
    return out;
  });
  check(offer2.shown && offer2.h2 === HEAD_REPLACE[offer2.lang] && offer2.subs.length === 1
        && offer2.subs[0].indexOf("second.ec") > -1 && offer2.acts === 2
        && offer2.name === "second.ec" /* was "second": the offer names a catalog by its file, extension and all, as the top bar and the Library do */ && offer2.focus && offer2.gone,
    "a different catalog offered over the loaded one asks " + JSON.stringify(offer2.h2)
    + " in " + offer2.lang + " and says nothing else: " + offer2.subs.length
    + " paragraph(s) under it, " + JSON.stringify(offer2.subs) + ", the catalog named "
    + JSON.stringify(offer2.name) + " over its counts and " + offer2.acts + " buttons");
  /* THE PATH IS TRIMMED AT ITS FRONT, board 452, so the folder that identifies it stays readable.
     Only a desk has a folder, so the host is faked here for the width question alone - the answer
     is the stylesheet's, and the fake is removed before anything else reads it. The control is the
     same read with a short path, which must not be trimmed at all. */
  const trim = await p.evaluate(async () => {
    /* The seated page's own host, taken once out here: the restore below stands outside read(). */
    const wasHost = window.E_HOST;
    const read = async (folder) => {
      window.E_HOST = { catalogFolder: folder, catalogFile: "", openCatalogFolder: () => true,
                        catalogFiles: () => [], signinState: wasHost && wasHost.signinState };
      closeScreenTab("library"); await __smokeSettle(10000, "i50 closeScreenTab('library')");
      document.querySelector('[data-act="manage"]').click(); await __smokeSettle(10000, "i51 document.querySelector('[data-act='manage']').click()");
      /* The path lives on the Catalog and data page. Open that page before measuring it. */
      const nav = document.querySelector('#screenHost .sx-sec[data-lm="data"]');
      if (nav) nav.click();
      await __smokeSettle(10000, "i52 if (nav) nav.click()");
      const el = document.getElementById("mgCatFolderPath");
      if (!el) return null;
      const cs = getComputedStyle(el), card = document.querySelector("#screenHost .lib-list");
      return { over: el.scrollWidth - Math.round(el.getBoundingClientRect().width),
               dir: cs.direction, ell: cs.textOverflow, fade: el.classList.contains("cut-l"), txt: el.textContent,
               cardOver: card.scrollWidth - card.clientWidth };
    };
    const short = await read("C:\\Users\\x\\Documents\\Etiuda");
    /* The title line spans the Library's tab, so the long folder is long against a full window. */
    const long = await read("C:\\Users\\x\\Documents\\Company catalogues and archives 2026 and later, kept for every desk of the support team"
      + " in each of its offices\\Etiuda live desk for the whole team and every colleague who answers by telephone, by chat and by mail");
    closeScreenTab("library"); await __smokeSettle(10000, "i53 closeScreenTab('library')");
    window.E_HOST = wasHost;
    return { short, long };
  });
  /* MOVED FOR BOARD 1019 (7), the catalog rows redrawn to the designer's sheet: the folder line shows the whole path and wraps.
     Old: "a folder too long for the title line is trimmed at its front, faded there with no ellipsis, and widens nothing".
     New: the whole path is shown, long or short, nothing trimmed or faded, and it widens nothing. */
  const LONG_DIR = "C:\\Users\\x\\Documents\\Company catalogues and archives 2026 and later, kept for every desk of the support team"
    + " in each of its offices\\Etiuda live desk for the whole team and every colleague who answers by telephone, by chat and by mail";
  check(!!trim.long && trim.long.txt === LONG_DIR && trim.long.over <= 0 && !trim.long.fade && trim.long.cardOver === 0
        && !!trim.short && trim.short.txt === "C:\\Users\\x\\Documents\\Etiuda" && trim.short.over <= 0 && !trim.short.fade && trim.short.cardOver === 0,
    "a folder of any length is shown whole on its line, nothing trimmed or faded, and widens nothing: "
    + JSON.stringify(trim));
  await p.keyboard.press("Escape"); await settle(p, "s70 keyboard.press('Escape')");
  await p.keyboard.press("Escape"); await settle(p, "s71 keyboard.press('Escape')");
  const edit = await p.evaluate(() => { const btn = [...document.querySelectorAll(".card .cacts button")].find(x => /edit|edytuj|full editor/i.test((x.title || "") + " " + (x.getAttribute("aria-label") || ""))); if (!btn) return false; btn.click(); return true; });
  await settle(p, "s72 const edit = evaluate(() => { const btn = [...document.querySelectorA...");
  const ed = await p.evaluate(async () => { const ds = [...document.querySelectorAll("#modalCard details.mf-fold")]; const d = ds.find(x => !x.open) || ds[0]; if (!d) return { n: 0 };
    const was = d.open; d.querySelector("summary").click(); await __smokeSettle(10000, "i54 const was = d.open; d.querySelector('summary').click()"); const s = document.getElementById("meSave"); if (s) s.click(); await __smokeSettle(10000, "i55 const s = document.getElementById('meSave'); if (s) s.cli...");
    return { n: ds.length, toggled: d.open !== was, saved: !!s }; });
  check(edit && ed.n > 0 && ed.toggled && ed.saved, "the card editor opens, a fold toggles, Save runs (" + ed.n + " folds)");
  await p.keyboard.press("Escape"); await settle(p, "s73 keyboard.press('Escape')");
  /* Board item 324. OPENING THE EDITOR IS NOT THE EDITOR FINDING THE CARD. openCardEditor falls
     back to an empty template when findCard() returns null, so every word of the check above is
     still true over a blank dialog: the folds are there, one toggles, Save runs. The negative
     control of stage 31 did exactly that - the editor opened with an empty field - and this file
     logged nothing. So what is read back here is the VALUE in a box, against the title the list
     drew in its own pass: two renderings of one fact, neither of them a module internal.
     Language is why it is a some() over the boxes rather than an equality on one. The list shows
     cardTitle(), which falls back to the primary content language; a title box holds that one
     language and nothing else, so the card whose title exists in one language only has an empty
     box in the other and both are right.
     NOTHING FROM THE CATALOG IS PRINTED. The title is a customer's wording, so the line carries
     its length and which box matched, never the text. */
  const fill = await p.evaluate(async () => {
    if (typeof dismissModal === "function") dismissModal();
    await __smokeSettle(10000, "i56 if (typeof dismissModal === 'function') dismissModal()");
    const card = document.querySelector("#list .card[data-id]");
    if (!card) return { why: "no card in the list" };
    const ct = card.querySelector(".ctitle");
    const listTitle = (ct ? ct.textContent : "").trim();
    const btn = card.querySelector('[data-act="edit"]');
    if (!btn) return { why: "no edit button on the first card" };
    btn.click();
    await __smokeSettle(10000, "i57 btn.click()");
    const boxes = [...document.querySelectorAll("#modalCard .mf input[id]")]
      .filter(i => /^me_t(_|$)/.test(i.id)).map(i => String(i.value).trim());
    const nm = document.querySelector("#modalCard .modal-name");
    return { listTitle, boxes, modalName: (nm ? nm.textContent : "").trim() };
  });
  const fillAt = fill.boxes ? fill.boxes.indexOf(fill.listTitle) : -1;
  check(!fill.why && fill.listTitle.length > 0 && fill.boxes.length > 0 && fillAt >= 0
        && fill.modalName.length > 0,
    "and it is filled from the card it was opened on: a title box holds the list's own title ("
    + (fill.why || (fill.boxes.length + " title box(es), box " + fillAt + " of them carries the "
       + fill.listTitle.length + " characters the list drew, dialog names a card: "
       + (fill.modalName.length > 0))) + ")");
  await p.keyboard.press("Escape"); await settle(p, "s74 keyboard.press('Escape')");
  await p.evaluate(() => { const b = [...document.querySelectorAll("#modalCard button")].find(x => /discard|odrzu/i.test(x.textContent)); if (b) b.click(); }); await settle(p, "s75 evaluate(() => { const b = [...document.querySelectorAll('#modalCard...");
  await p.keyboard.press("Escape"); await settle(p, "s76 keyboard.press('Escape')");
  clean(e, "the dialogs");

  /* An editor's text input with a value longer than its box fades behind the caret, on a wrap
     that keeps the border and the fill. */
  e = since();
  await p.evaluate(() => document.querySelector('#list .card [data-act="edit"]').click()); await settle(p, "s77 evaluate(() => document.querySelector('#list .card [data-act='edit']'...");
  const inpSel = await p.evaluate(() => { const i = document.querySelector('#modalCard .mf input:not([type])'); i.id = i.id || "smokeInp"; return "#" + i.id; });
  await p.click(inpSel); await p.keyboard.down("Control"); await p.keyboard.press("KeyA"); await p.keyboard.up("Control");
  await p.keyboard.type("A title long enough to run past the end of any box on any screen, and then some more words after that", { delay: 3 }); await settle(p, "s78 keyboard.type('A title long enough to run past the end of any box on...");
  const fade = await p.evaluate(sel => { const i = document.querySelector(sel), w = i.parentElement, cs = getComputedStyle(i), ws = getComputedStyle(w);
    return { wrapped: w.classList.contains("field-wrap"), cut: i.classList.contains("is-cut") && i.classList.contains("cut-l"), masked: (cs.maskImage || cs.webkitMaskImage) !== "none", naked: cs.borderTopWidth === "0px" && cs.backgroundColor === "rgba(0, 0, 0, 0)", wrapBorder: ws.borderTopWidth === "1px" && ws.backgroundColor !== "rgba(0, 0, 0, 0)" }; }, inpSel);
  check(fade.wrapped && fade.cut && fade.masked && fade.naked && fade.wrapBorder, "an editor input fades its long value on a wrap that keeps the chrome (" + JSON.stringify(fade) + ")");
  await p.keyboard.press("Escape"); await settle(p, "s79 keyboard.press('Escape')");
  await p.evaluate(() => { const b = [...document.querySelectorAll("#modalCard button")].find(x => /discard|odrzu/i.test(x.textContent)); if (b) b.click(); }); await settle(p, "s80 evaluate(() => { const b = [...document.querySelectorAll('#modalCard...");
  await p.keyboard.press("Escape"); await settle(p, "s81 keyboard.press('Escape')");
  clean(e, "the editor's fade");

  /* The internal note: an i on the cards that carry one, a callout beside the card with an
     arrow, closed by Escape. Then a dialog input with a long value fades instead of clipping. */
  e = since();
  /* Drive the scroller, and CONVERGE: the column count follows the window, so one scroll aimed
     at a list still settling lands nowhere near the card. Re-read and correct until it holds. */
  const noteBtn = await p.evaluate(() => !!document.querySelector('#list .card [data-act="note"]'));
  for (let i = 0; i < 6; i++) {
    const done = await p.evaluate(() => {
      const b = document.querySelector('#list .card [data-act="note"]');
      if (!b) return true;
      const card = b.closest(".card"), r = card.getBoundingClientRect();
      if (r.top > 60 && r.top < innerHeight - 120) return true;
      const sc = document.getElementById("pageScroll") || document.scrollingElement;
      sc.scrollTop += r.top - 90;
      return false;
    });
    if (done) break;
    await settle(p, "s82 if (done) break");
  }
  await settle(p, "s83 the scroll onto the noted card");
  /* Hover first, the default: the pointer rests on a noted card and the note opens by itself; the
     i is not shown; leaving the card closes it. */
  const hoverOn = await p.evaluate(() => document.body.classList.contains("note-hover") && matchMedia("(hover:hover)").matches);
  await settle(p, "s84 const hoverOn = evaluate(() => document.body.classList.contains('note...");   // the scroll above is smooth; a rectangle read before it settles points at the wrong card
  /* LOOK FOR THE CARD, do not assume where it is: the column count follows the window and the
     floor, so a fixed offset from the top can land on the sticky separator above it. */
  const hc = await p.evaluate(() => { const c = document.querySelector('#list .card [data-act="note"]').closest(".card"), r = c.getBoundingClientRect();
    const x = r.left + r.width / 2;
    let y = 0, onCard = false;
    for (const dy of [10, 18, 26, 34, r.height / 2]) {
      const u = document.elementFromPoint(x, r.top + dy);
      if (u && u.closest(".card") === c) { y = r.top + dy; onCard = true; break; }
    }
    return { x, y: y || r.top + 10, onCard, btnShown: c.querySelector('[data-act="note"]').offsetWidth > 0 }; });
  await p.mouse.move(hc.x, hc.y); await settle(p, "s85 mouse.move(hc.x, hc.y)");
  const hovered = await p.evaluate(() => !!document.getElementById("notePane"));
  await p.mouse.move(5, 5); await settle(p, "s86 mouse.move(5, 5)");
  const left = await p.evaluate(() => !document.getElementById("notePane"));
  check(hoverOn && hc.onCard && !hc.btnShown && hovered && left, "with notes on hover the pointer opens the note, the i is hidden, leaving closes it (" + JSON.stringify({ hoverOn, onCard: hc.onCard, hovered, left }) + ")");
  /* Then the switch off: the i returns and opens the note on a click. */
  await p.evaluate(() => { document.body.classList.remove("note-hover"); }); await settle(p, "s87 evaluate(() => { document.body.classList.remove('note-hover'); })");
  check(await p.evaluate(() => document.querySelector('#list .card [data-act="note"]').offsetWidth > 0), "with the switch off the i is back");
  await p.evaluate(() => document.querySelector('#list .card [data-act="note"]').click()); await settle(p, "s88 evaluate(() => document.querySelector('#list .card [data-act='note']'...");
  /* THE POINTER IS THE CLAIM, not the arrow: the bubble names the side it hangs from, and the
     pointer has to sit ON that edge. Measured off the two rects rather than read off the style,
     because the offset is written in JS and the side is written in CSS, and a mismatch between
     them is exactly the fault a pointer-shaped element can have. */
  const np = await p.evaluate(() => { const pane = document.getElementById("notePane"), card = document.querySelector('#list .card [data-act="note"]').closest(".card");
    const tip = pane && pane.querySelector(".bub-tip");
    const pr = pane && pane.getBoundingClientRect(), cr = card.getBoundingClientRect(), tr = tip && tip.getBoundingClientRect();
    const overlap = pr && !(pr.right < cr.left || pr.left > cr.right || pr.bottom < cr.top || pr.top > cr.bottom);
    const side = pane && pane.getAttribute("data-side");
    const near = (a, b) => Math.abs(a - b) < 9;
    const onEdge = !!(pr && tr) && (side === "below" ? near(tr.top + tr.height / 2, pr.top) : side === "above" ? near(tr.top + tr.height / 2, pr.bottom)
      : side === "right" ? near(tr.left + tr.width / 2, pr.left) : side === "left" ? near(tr.left + tr.width / 2, pr.right) : false);
    return { pane: !!pane, title: pane && pane.querySelector("h3").textContent === card.querySelector(".ctitle").textContent,
      tip: !!tr && tr.width > 0, side, onEdge, overlap, opacity: pane && getComputedStyle(pane).opacity,
      voice: pane && (pane.classList.contains("paper") ? "paper" : "blue") }; });
  check(!!noteBtn && np.pane && np.title && np.tip && np.onEdge && !np.overlap && np.opacity === "1", "the i opens the note bubble clear of its card, titled, the pointer on the edge it names (" + JSON.stringify({ side: np.side, overlap: np.overlap, voice: np.voice }) + ")");
  await p.keyboard.press("Escape"); await settle(p, "s89 keyboard.press('Escape')");
  check(await p.evaluate(() => !document.getElementById("notePane") && !document.querySelector(".note-pane .bub-tip")), "Escape closes the bubble and takes its pointer with it");
  clean(e, "the internal note");

  /* Tabs: add one, then the chords. Ctrl+Tab steps the strip, the box's text travels with its
     tab and focus stays put. Slash types itself in the box and toggles the language outside it. Ctrl+T opens a tab.
     Chrome never delivers Ctrl+Tab or Ctrl+T to a page, so these are events the page listens
     for, the same shape the shell forwards. Then back to where the strip started. */
  e = since();
  const n0 = await p.evaluate(() => document.querySelectorAll(".tab").length);
  await p.evaluate(() => document.querySelector(".tab-add").click()); await settle(p, "s90 evaluate(() => document.querySelector('.tab-add').click())");
  const n1 = await p.evaluate(() => document.querySelectorAll(".tab").length);
  const onIdx = () => p.evaluate(() => [...document.querySelectorAll(".tab")].findIndex(t => t.classList.contains("on")));
  const chord = (code, key, shift) => p.evaluate((c) => {
    window.dispatchEvent(new KeyboardEvent("keydown", {
      key: c.key, code: c.code, ctrlKey: true, shiftKey: !!c.shift, bubbles: true, cancelable: true
    }));
  }, { code, key, shift: !!shift });
  await p.click("#intent"); await p.keyboard.type("probe", { delay: 20 }); await settle(p, "s91 click('#intent'); keyboard.type('probe', { delay: 20 })");
  const i0 = await onIdx();
  await chord("Tab", "Tab", false); await settle(p, "s92 chord('Tab', 'Tab', false)");
  const i1 = await onIdx();
  const away = await p.evaluate(() => ({ v: document.querySelector("#intent").value, focus: document.activeElement && document.activeElement.id }));
  await chord("Tab", "Tab", false); await settle(p, "s93 chord('Tab', 'Tab', false)");
  const i2 = await onIdx();
  const back = await p.evaluate(() => document.querySelector("#intent").value);
  check(i0 === n1 - 1 && i1 === 0 && i2 === i0 && away.v === "" && away.focus === "intent" && back === "probe",
    "Ctrl+Tab steps round the strip (" + i0 + " > " + i1 + " > " + i2 + "), the query travels with its tab and focus stays in the box");

  /* hooks.intentPickedLine (tabs.js:181). A rail click toasts the line and marks it heard
     (rail-list.js), so the polite region is not where that click speaks. The slot speaks when
     the person leaves the tab and comes back: #eSay then names the tab, the language and the
     same line. The pick drops the query, because the box is a search and the pick is not, and
     the query is put back so the slash checks below still read it. */
  const queryBefore = await p.evaluate(() => document.querySelector("#intent").value);
  const langBefore = await p.evaluate(() => lang);
  const catsBefore = await p.evaluate(() => cats.slice());
  const rowPicked = await p.evaluate(() => {
    const r = document.querySelector("#intentRailList .rail-item:not(.on)");
    if (!r) return false;
    r.click();
    return true;
  });
  await settle(p, "s94 the picked intent said");
  const toastPicked = await p.evaluate(() => ((document.getElementById("toast") || {}).textContent || "").trim());
  await chord("Tab", "Tab", false); await settle(p, "s95 chord('Tab', 'Tab', false)");
  await chord("Tab", "Tab", false); await settle(p, "s96 chord('Tab', 'Tab', false)");
  const sayReturned = await p.evaluate(() => (document.getElementById("eSay") || {}).textContent || "");
  const line = /Intent:|Intencja:/.test(toastPicked);
  const heard = line && sayReturned.indexOf(toastPicked) >= 0;
  await p.evaluate(() => { const b = document.getElementById("intentRailClear"); if (b) b.click(); });
  await settle(p, "s97 evaluate(() => { const b = document.getElementById('intentRailClear')...");
  const saidCleared = await p.evaluate(() => /cleared|Wyczyszczono/i.test((document.getElementById("toast") || {}).textContent || ""));
  const restored = await p.evaluate((q, catsWas) => {
    if (catsWas.length && cats.slice().join("\n") !== catsWas.join("\n")) {
      cats = catsWas.slice();
      drawPills();
      hooks.render();
    }
    const box = document.querySelector("#intent");
    if (box) { box.value = q; box.focus(); }
    scheduleTabSave();
    return { q: box ? box.value : "", intents: intentIdxs.length, lang: lang, focus: document.activeElement && document.activeElement.id };
  }, queryBefore, catsBefore);
  check(rowPicked && heard && saidCleared && restored.q === queryBefore && restored.intents === 0
    && restored.lang === langBefore && restored.focus === "intent",
    "an intent picked on the rail speaks its line into the live region on returning to the tab, and clearing speaks cleared ("
    + JSON.stringify({ picked: rowPicked, heard: heard, cleared: saidCleared, query: restored.q === queryBefore, intents: restored.intents, focus: restored.focus }) + ")");

  const l0 = await p.evaluate(() => lang);
  await p.keyboard.press("Slash"); await settle(p, "s98 keyboard.press('Slash')");
  const typed = await p.evaluate(() => ({ l: lang, v: document.querySelector("#intent").value }));
  await p.keyboard.press("Backspace"); await settle(p, "s99 keyboard.press('Backspace')");
  await p.evaluate(() => document.activeElement && document.activeElement.blur());
  await p.keyboard.press("Slash"); await settle(p, "s100 keyboard.press('Slash')");
  const l1 = await p.evaluate(() => ({ l: lang, v: document.querySelector("#intent").value }));
  await p.keyboard.press("Slash"); await settle(p, "s101 keyboard.press('Slash')");
  const l2 = await p.evaluate(() => lang);
  check(typed.l === l0 && typed.v === "probe/" && l1.l !== l0 && l2 === l0 && l1.v === "probe",
    "slash types itself inside the box (" + JSON.stringify(typed.v) + ") and toggles the language outside it (" + l0 + " > " + l1.l + " > " + l2 + ")");
  await p.keyboard.press("Backquote"); await settle(p, "s102 keyboard.press('Backquote')");
  const l3 = await p.evaluate(() => ({ l: lang, v: document.querySelector("#intent").value }));
  await p.keyboard.press("Backquote"); await settle(p, "s103 keyboard.press('Backquote')");
  const l4 = await p.evaluate(() => lang);
  const keyRows = await p.evaluate(() => { openSettings("keys"); return __smokeSettle(10000, "i97 the shortcuts list opened").then(() => { const altN =document.querySelectorAll("#setBody .sc-row .sc-bind.sc-alt").length, fixedN = document.querySelectorAll("#setBody .sc-row .sc-bind.fixed").length, tilde = [...document.querySelectorAll('#setBody .sc-row[data-sc="langToggle"] .sc-bind')].map(b => b.textContent.trim()); closeScreenTab("settings"); return { alt: altN, fixed: fixedN, tilde }; }); });
  check(l3.l !== l0 && l4 === l0 && l3.v === "probe" && keyRows.alt > 10 && keyRows.tilde.join(" ") === "/ ~", "the tilde is the language toggle's alternative, every rebindable row has an alternative slot (" + keyRows.alt + "), fixed rows none (" + keyRows.fixed + " fixed, " + JSON.stringify(keyRows.tilde) + ")");
  await chord("KeyT", "t", false); await settle(p, "s104 chord('KeyT', 't', false)");
  const n2 = await p.evaluate(() => document.querySelectorAll(".tab").length);
  await p.evaluate(() => openSettings("keys")); await settle(p, "s105 evaluate(() => openSettings('keys'))");
  const grab = await p.evaluate(() => {
    const b = document.querySelector('[data-bind="focusPax"][data-slot="1"]');
    if (!b || b.disabled) return null;
    b.click();
    return { armed: !!scCaptureId, before: JSON.stringify(scMap.focusPax) };
  });
  if (grab) {
    await p.keyboard.press("Enter"); await settle(p, "s106 keyboard.press('Enter')");
    const kept = await p.evaluate(() => ({
      after: JSON.stringify(scMap.focusPax),
      still: !!scCaptureId,
      said: (document.getElementById("toast") || {}).textContent || ""
    }));
    /* Enter is fixed, and a field needs it for typing. The typing refusal comes first, so the
       recording ends, the binding stays, and the line names typing. */
    check(grab.armed && kept.after === grab.before && !kept.still
      && kept.said.indexOf("Enter is needed for typing") === 0,
      "a capture refuses Enter, which a field needs for typing, and says which (" + JSON.stringify(kept.said.slice(0, 48)) + ")");
    /* ArrowUp is fixed. Enter has ended the recording, so the row is armed again. The line
       names the key, the same row stays open, and nothing is rebound or stored. */
    const up = await p.evaluate(() => {
      const b = document.querySelector('[data-bind="focusPax"][data-slot="1"]');
      if (!b || b.disabled) return null;
      b.click();
      return { armed: scCaptureId === "focusPax" && scCaptureSlot === 1,
        before: JSON.stringify(scMap.focusPax), store: localStorage.getItem("eShortcuts") };
    });
    if (up && up.armed) {
      await p.keyboard.press("ArrowUp"); await settle(p, "s107 keyboard.press('ArrowUp')");
      const held = await p.evaluate(() => ({
        after: JSON.stringify(scMap.focusPax),
        still: !!scCaptureId,
        row: scCaptureId,
        slot: scCaptureSlot,
        store: localStorage.getItem("eShortcuts"),
        said: (document.getElementById("toast") || {}).textContent || ""
      }));
      check(up.before === held.after && held.still && held.row === "focusPax" && held.slot === 1
        && held.store === up.store
        && held.said.indexOf("↑ is fixed and keeps its own meaning") === 0,
        "a capture names ArrowUp as fixed, keeps the same row open and stores nothing ("
        + JSON.stringify({ still: held.still, row: held.row, slot: held.slot,
          same: up.before === held.after, stored: held.store !== up.store,
          said: held.said.slice(0, 48) }) + ")");
    } else check(false, "the shortcuts list offered no second capture for ArrowUp");
    await p.keyboard.press("Escape"); await settle(p, "s108 keyboard.press('Escape')");
  } else check(false, "the shortcuts list offered no capture to arm");
  await p.evaluate(() => { if (screenOn === "settings") closeScreenTab("settings"); }); await settle(p, "s109 evaluate(() => { if (screenOn === 'settings') closeScreenTab('setting...");

  check(n2 === n1 + 1, "Ctrl+T opens a tab (" + n1 + " > " + n2 + ")");
  for (let k = n2; k > n0; k--) {
    await p.evaluate(() => document.querySelectorAll(".tab")[0].click()); await settle(p, "s110 evaluate(() => document.querySelectorAll('.tab')[0].click())");
    await p.evaluate(() => { const tabs = document.querySelectorAll(".tab"); const x = tabs[tabs.length - 1].querySelector(".tab-x"); if (x) x.click(); }); await settle(p, "s111 evaluate(() => { const tabs = document.querySelectorAll('.tab'); cons...");
  }
  const n3 = await p.evaluate(() => document.querySelectorAll(".tab").length);
  check(n1 === n0 + 1 && n3 === n0, "tabs added, switched away from and closed (" + n0 + " > " + n1 + " > " + n2 + " > " + n3 + ")");

  /* The tab's accent dot, which exists only because drawPills and drawTabs are reassigned at
     load to wrap themselves around syncTabAccent. Nothing else in the file calls syncTabAccent
     at all, and an imported binding is read-only, so a module split cannot keep that wrap - it
     is the one genuine load-time forward reference in the engine. Measured on 2026-09-12 with
     the two wrapping lines deleted: this suite returned 118/118 with no page or console error,
     and the active tab never took data-ec at all.

     So the attribute is read, and read against the engine's own answer rather than against a
     constant: with a category filtered the tab carries that category's slot number, and with
     the filter off it carries nothing. Which pill is which is never assumed - the first pill
     is the one that selects nothing, and an earlier draft of this check failed on the sound
     engine for assuming otherwise. The gradient needs two categories at once and is not
     asserted, because how many a catalog offers is the catalog's business. */
  const accent = await p.evaluate(async () => {
    const tab = () => document.querySelector(".tab.on") || document.querySelector(".tab");
    const ec = () => { const d = tab().dataset.ec; return d === undefined ? null : d; };
    const nCats = () => (typeof cats !== "undefined" && cats) ? cats.length : -1;
    const wait = () => __smokeSettle(10000, "i96 a pill pressed");
    const pills = [...document.querySelectorAll("#pills .pill")].filter(x => x.offsetWidth > 0);
    const out = { pills: pills.length, start: ec(), want: null, filtered: null, catsAfter: null, cleared: null };
    for (const pill of pills) { pill.click(); await wait(); if (nCats() > 0) break; }
    if (nCats() <= 0) return out;
    out.want = (typeof catSlot === "function") ? String(catSlot(cats[0])) : null;
    out.filtered = ec();
    for (const pill of pills) { pill.click(); await wait(); if (nCats() === 0) break; }
    out.catsAfter = nCats();
    out.cleared = ec();
    return out;
  });
  check(accent.want !== null && accent.filtered === accent.want
    && accent.catsAfter === 0 && accent.cleared === null,
    "a filtered category paints the tab's accent with its own slot and clearing it takes the accent off ("
    + JSON.stringify(accent) + ")");
  clean(e, "the tab strip");

  /* A tab drag, which nothing drove until 2026-09-13. The strip reorders on pointer events, not
     on HTML5 drag-and-drop, so the real pointer is what drives it here: down on a tab, past the
     five-pixel threshold, then across to three quarters of the way into a tab two along, which is
     past the quarter tabDragCheck asks for. A 120ms swap lock bounds the rate, so one traverse
     moves the tab one place and the assertion is that it lands PAST where it began rather than on
     any particular index.

     THE CONTROL CAME FIRST, and it is what says which of these four checks is worth anything.
     Against an engine whose moveTab returns at its first line - the drop handler dead, everything
     else alive - three of the four still pass: the root class, the .dragging class and the
     release all behave exactly as they do on a healthy engine, because they are the drag's own
     state and have nothing to do with the drop. Only the landing check falls, 0 to 0 of 3. So the
     landing is the check; the other three say the drag began and ended and are worth exactly
     that. Measured 2026-09-13. */
  e = since();
  const tabOrder = () => p.evaluate(() => [...document.querySelectorAll("#tabsBar .tab[data-tid]")].map(x => x.dataset.tid));
  const tabBox = tid => p.evaluate(t => { const el = document.querySelector('#tabsBar .tab[data-tid="' + t + '"]');
    const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, l: r.left, w: r.width }; }, tid);
  await p.evaluate(() => { addTab(); }); await settle(p, "s112 evaluate(() => { addTab(); })");
  await p.evaluate(() => { addTab(); }); await settle(p, "s113 evaluate(() => { addTab(); })");
  const o0 = await tabOrder();
  if (o0.length < 3) check(false, "three tabs to drag among (" + o0.length + ")");
  else {
    const ta = await tabBox(o0[0]), tc = await tabBox(o0[2]);
    await p.mouse.move(ta.x, ta.y);
    await p.mouse.down();
    /* the drag's own pacing, part of the gesture */
    await p.mouse.move(ta.x + 8, ta.y, { steps: 2 }); await sleep(120);
    const dragOn = await p.evaluate(t => ({ root: document.documentElement.classList.contains("tabdrag"),
      dragging: !!document.querySelector('#tabsBar .tab[data-tid="' + t + '"].dragging') }), o0[0]);
    await p.mouse.move(tc.l + tc.w * 0.75, tc.y, { steps: 12 }); await sleep(300);
    await p.mouse.up(); await settle(p, "s114 mouse.up()");
    const o1 = await tabOrder();
    const dragOff = await p.evaluate(t => ({ root: document.documentElement.classList.contains("tabdrag"),
      dragging: !!document.querySelector('#tabsBar .tab[data-tid="' + t + '"].dragging') }), o0[0]);
    check(dragOn.root && dragOn.dragging, "a press and a move put the strip into a drag (" + JSON.stringify(dragOn) + ")");
    check(o1.indexOf(o0[0]) > 0, "and the dragged tab lands past where it began (0 to "
      + o1.indexOf(o0[0]) + " of " + o1.length + ")");
    check(o1.length === o0.length && o1.slice().sort().join() === o0.slice().sort().join(),
      "with the same tabs in the strip (" + o1.length + ")");
    check(!dragOff.root && !dragOff.dragging, "and the release clears the drag (" + JSON.stringify(dragOff) + ")");
  }
  clean(e, "the tab drag");

  /* An empty category: its own icon over the message, the key named, the add button ringed, and
     the supporting flag reaching the editor. The category is made and removed here. */
  e = since();
  /* BOARD 344. The category is made from the pill strip's own + and chosen by clicking its
     pill, rather than by calling the globals ensureCustomCat, cats, drawPills and render.
     pills-bar.js:158 is the only line in src/ that reaches hooks.ensureCustomCat, and the
     global call left that route dead while every check below passed. The inline field returns
     no key, so the key is read as the data-k the strip did not carry a moment earlier. */
  const kBefore = await p.evaluate(() => [...document.querySelectorAll("#pills .pill[data-k]")].map(x => x.dataset.k));
  await p.evaluate(() => { const a = document.querySelector("#pills .pill-add"); if (a) a.click(); });
  await settle(p, "s115 evaluate(() => { const a = document.querySelector('#pills .pill-add')...");
  await p.evaluate(() => { const i = document.querySelector("#pills .pill-new input"); if (i) i.focus(); });
  await p.keyboard.type("Smoke shelf", { delay: 10 });
  await p.keyboard.press("Enter"); await settle(p, "s116 keyboard.press('Enter')");
  const emptyCat = await p.evaluate(before => {
    const now = [...document.querySelectorAll("#pills .pill[data-k]")].map(x => x.dataset.k);
    return now.find(k => before.indexOf(k) < 0) || null;
  }, kBefore);
  check(!!emptyCat, "the pill strip's own + adds a category (" + JSON.stringify(emptyCat) + ")");
  await p.evaluate(k => { const b = k && document.querySelector('#pills .pill[data-k="' + CSS.escape(k) + '"]'); if (b) b.click(); }, emptyCat);
  await settle(p, "s117 evaluate(k => { const b = k && document.querySelector('#pills .pill[d...");
  const es = await p.evaluate(() => { const el = document.querySelector("#list .empty"), fab = document.getElementById("addCardFab");
    return { text: (el && el.textContent || "").replace(/\s+/g, " ").trim(), icon: !!(el && el.querySelector("svg.empty-ic")), before: el && getComputedStyle(el, "::before").content,
             key: el && [...el.querySelectorAll("kbd")].map(k => k.textContent).join("+"), nudge: fab.classList.contains("nudge"), ring: getComputedStyle(fab, "::after").animationName }; });
  check(es.icon && es.before === "none" && /empty/i.test(es.text) && es.key === "Alt+N" && es.nudge && es.ring === "fabNudge",
    "an empty category shows its own icon, names the key and rings the add button (" + JSON.stringify({ key: es.key, icon: es.icon, nudge: es.nudge }) + ")");
  /* How the ring rests is read from paint, not from getAnimations(): an animation with no fill
     mode is gone from that list once it ends, and the ::after then falls back to its static
     style, a solid full-opacity ring, which is a cut the eye sees. finish() puts the ring where
     its third ask ends, 6 s in, without waiting for it. */
  const ringRest = await p.evaluate(() => { const fab = document.getElementById("addCardFab");
    const a = document.getAnimations().find(x => x.animationName === "fabNudge");
    if (!a) return { found: false };
    a.finish();
    return { found: true, opacity: getComputedStyle(fab, "::after").opacity, fill: getComputedStyle(fab, "::after").animationFillMode }; });
  check(ringRest.found && ringRest.opacity === "0",
    "the add button's ring rests unseen after its third ask, with no cut back to a solid ring (" + JSON.stringify(ringRest) + ")");
  const shut = await p.evaluate(() => !document.getElementById("modalCard").offsetParent);
  await p.keyboard.down("Alt"); await p.keyboard.press("KeyN"); await p.keyboard.up("Alt"); await settle(p, "s118 keyboard.down('Alt'); keyboard.press('KeyN'); keyboard.up('Alt')");
  const editorUp = await p.evaluate(() => { const m = document.getElementById("modalCard"); return { on: !!(m && m.offsetParent), title: m ? m.textContent.slice(0, 40) : "" }; });
  await p.keyboard.press("Escape"); await settle(p, "s119 keyboard.press('Escape')");
  check(shut && editorUp.on, "Alt+N opens the card editor (" + JSON.stringify(editorUp.title.trim().slice(0, 20)) + ")");
  /* BOARD 344: the pencil inside the pill, not the global. pills-bar.js:82 is the only route
     in src/ to hooks.openCategoryEditor; clicking the pencil bubbles to the pill's own
     handler with the pencil as the target, which is what a Ctrl-held click lands on. */
  const pencil = await p.evaluate(k => { const b = k && document.querySelector('#pills .pill[data-k="' + CSS.escape(k) + '"] [data-editcat]');
    if (!b) return false; b.click(); return true; }, emptyCat);
  await settle(p, "s120 if (!b) return false; b.click(); return true; }, emptyCat)");
  const sup = await p.evaluate(k => { const c = document.getElementById("ceAlways"); if (!c) return { present: false };
    const was = isAlwaysCat(k);   // read BEFORE the save, or the check asserts nothing
    c.click(); const lit = c.classList.contains("on"); document.getElementById("ceSave").click();
    return { present: true, was, lit }; }, emptyCat);
  await settle(p, "s121 return { present: true, was, lit }; }, emptyCat)");
  check(pencil && sup.present && !sup.was && sup.lit && await p.evaluate(k => isAlwaysCat(k), emptyCat), "the pill's pencil opens the category editor, and its asterisk lights and saves");
  const round = await p.evaluate(() => {
    const m = cards.find(c => /\{GREET\}/.test(c.en || "") && /\{GREET\}/.test(c.pl || "")) || cards[0];
    const en = fill("{GREET}", m, 0, "en"), pl = fill("{GREET}", m, 0, "pl");
    const c = { format: 2, kind: "etiuda-catalog", id: "round-trip", name: "Round trip", rev: 1,
      langs: [{ code: "en", label: "EN" }, { code: "pl", label: "PL" }],
      tags: [{ id: "t-open", kind: "shelf", label: { en: "Open" } },
             { id: "t-r0", kind: "request", clause: { en: "one", pl: "jeden" } }],
      cards: [{ id: "c-open-english-only", shelf: "t-open", bodyShape: "plain",
                title: { en: "English only" }, body: { en: "Hello there." } }] };
    let imported = null;
    try { imported = (parseCatalogFile(JSON.stringify(c)).cards || []).length; }
    catch (e) { imported = "threw: " + (e.message || e); }
    return { en, pl, imported };
  });
  check(round.en !== round.pl && !!round.en && !!round.pl, "a token fills in the language it is handed, not the one on screen (" + JSON.stringify([round.en, round.pl]) + ")");
  check(round.imported === 1, "a card with no Polish imports (" + JSON.stringify(round.imported) + ")");

  /* {Z} IS POLISH GRAMMAR AND NOTHING ELSE, board 649. The token alternates z and ze by what
     follows it, which is agreement in one language; it was applied with no language test at all,
     so an English card carrying it already rendered a Polish preposition. The engine's own rule
     for a language it has no grammar for is to do nothing, explicitly and visibly - the doctrine
     written beside {DAYPART}: the engine supplies the decision and the catalog every word.
     Driven rather than sliced: this calls the page's own fill() with the language handed in, so
     what is measured is the module the app is running and not a copy of its source. */
  const zTok = await p.evaluate(() => {
    const m = cards[0];
    return { en: fill("{Z} {INTENT}", m, 0, "en").trim(),
             pl: fill("{Z} {INTENT}", m, 0, "pl").trim() };
  });
  check(/^(z|ze)\b/.test(zTok.pl), "{Z} still governs the Polish clause ("
    + JSON.stringify(zTok.pl) + ")");
  check(!/^(z|ze)\b/.test(zTok.en), "{Z} gives a card that is not Polish no Polish preposition ("
    + JSON.stringify(zTok.en) + ")");

  /* The export, driven from the Manage button a person would use.

     Until 2026-09-13 the quick-facts rule was read off currentCatalog(), a name catalog-file.js
     exported for this check and for nothing else, which asserted the builder's opinion of what
     it would write. The rule is a property of the FILE, so the file is what this reads, and on
     the way it walks the one path nothing else in the suite touches: Manage, the export button,
     the save route.

     The save dialog is the host's, stood in for at the E_HOST boundary (tests/catalog-host.js)
     for these two exports and taken away after: it answers with a name of its own, "Smoke.ec",
     as a person renaming the file in the dialog would, records the name it was offered and keeps
     the text the page hands it to write.

     NO QUESTION BEFORE THE SAVE DIALOG (Maxim, 2026-09-26): the file's name names the catalog and
     the edition is automatic, so the button goes straight to the dialog, which offers .ec.

     COUNTS AND VERDICTS ONLY. What comes back is the catalog, so what is printed is a byte
     count, a card count, the type and length of one field, and whether it equals the built-in. */
  e = since();
  await CH.onPage(p, { saveAs: "Smoke.ec" });
  const saveCatalog = async () => {
    const before = await p.evaluate(() => window.__catalogHost.saved.length);
    await p.evaluate(() => document.querySelector('[data-act="manage"]').click()); await settle(p, "s122 evaluate(() => document.querySelector('[data-act='manage']').click())");
    const btn = await p.evaluate(() => { const x = document.getElementById("mgExportCatalog");
      if (!x) return false; x.click(); return true; }); await settle(p, "s123 if (!x) return false; x.click(); return true; })");
    const asked = await p.evaluate(() => !!document.getElementById("eNameModal"));
    const out = await p.evaluate(async n => {
      /* Named zeroes rather than an absent field: this is the branch a dead export button
         lands on, and a FAIL line reading "undefined bytes" says less than "0 bytes". */
      const host = window.__catalogHost;
      if (host.saved.length <= n)
        return { saved: 0, bytes: 0, cards: -1, factsType: "none", factsLen: -1, builtIn: false };
      const text = host.saved[host.saved.length - 1];
      let facts = null, cards = -1, date = null, rev = null, name = null, kind = null, format = null, id = null;
      /* The whole text parses as JSON: an .ec is the document itself, with no wrapper round it. */
      try { const o = JSON.parse(text);
            facts = o.facts; cards = (o.cards || []).length; name = o.name; kind = o.kind; format = o.format; id = o.id;
            date = o.date == null ? null : String(o.date); rev = o.rev == null ? null : +o.rev;
      } catch (err) { facts = null; cards = -2; }
      return { saved: host.saved.length - n, bytes: text.length, cards, date, rev, name, kind, format, id,
               factsType: typeof facts, factsLen: typeof facts === "string" ? facts.length : -1,
               builtIn: typeof FACTS === "string" && facts === FACTS,
               offered: host.offered[host.offered.length - 1] || null,
               loadedFile: nsGet("CatalogFrom") || null };
    }, before);
    await p.keyboard.press("Escape"); await settle(p, "s124 keyboard.press('Escape')");
    await p.keyboard.press("Escape"); await settle(p, "s125 keyboard.press('Escape')");
    return Object.assign({ btn, asked }, out);
  };
  // What the edition must be: a new catalog's first, from the engine's own rule.
  const proposed = await p.evaluate(() => todayEdition());
  await p.evaluate(() => { window.__pbFactsKeep = pack.facts; pack.facts = ""; });
  const blankFile = await saveCatalog();
  await p.evaluate(() => { pack.facts = null; });
  const unsetFile = await saveCatalog();
  await p.evaluate(() => { pack.facts = window.__pbFactsKeep; });
  await CH.offPage(p);
  const offered = blankFile.offered || {};
  /* MOVED: the dialog is the host's, which is handed the name and the label and draws its own filter. Was: the
     browser's picker, "which offers the loaded catalog's own file as an .ec", read off its types (.ec in, .js out). */
  check(blankFile.btn && !blankFile.asked && blankFile.saved === 1 && blankFile.cards > 0
        && blankFile.kind === "etiuda-catalog" && blankFile.format === 2 && blankFile.name == null
        && offered.name === (blankFile.loadedFile ? blankFile.loadedFile.replace(/\.(ec|json)$/i, "") + ".ec" : "Etiuda catalog.ec"),
    "Manage > Export catalog goes straight to the save dialog, which is offered the loaded catalog's own file"
    + " as an .ec, or \"Etiuda catalog.ec\" where a seated desk holds the catalog with no file of its own (" + JSON.stringify(offered.name) + " for " + JSON.stringify(blankFile.loadedFile) + ", labelled " + JSON.stringify(offered.label)
    + "), and writes the .ec document with no name inside it: "
    + blankFile.bytes + " bytes, " + blankFile.cards + " cards, name " + JSON.stringify(blankFile.name)
    + ", a name dialog " + (blankFile.asked ? "shown" : "never shown"));
  check(blankFile.factsType === "string" && blankFile.factsLen === 0,
    "an emptied quick-facts exports empty (" + blankFile.factsType + ", " + blankFile.factsLen + " chars)");
  check(unsetFile.saved === 1 && unsetFile.builtIn && unsetFile.factsLen > 0,
    "and an unwritten one exports the built-in (" + unsetFile.factsLen + " chars, equal to FACTS: "
    + unsetFile.builtIn + ")");

  /* EXPORT MAKES A NEW CATALOG (Maxim, 2026-09-28 23:00): a new random id every time, the first of
     its own editions dated today, never the loaded catalog's id or its next counter. */
  const was = await p.evaluate(() => { const c = storedCatalog() || {};
    return { date: c.version == null ? null : String(c.version), rev: c.rev == null ? null : +c.rev, id: c.id || null }; });
  const today = (() => { const d = new Date(), q = v => String(v).padStart(2, "0");
    return d.getFullYear() + "-" + q(d.getMonth() + 1) + "-" + q(d.getDate()); })();
  check(/^[0-9]{4}-[0-9]{2}-[0-9]{2}[a-z]*$/.test(proposed || "")
        && blankFile.date === proposed && proposed.indexOf(today) === 0,
    "the export sets the edition by itself, in the one orderable form: the file carries "
    + JSON.stringify(blankFile.date) + ", the engine's own proposal " + JSON.stringify(proposed)
    + ", against this process's today " + JSON.stringify(today)
    + " and the loaded catalog's " + JSON.stringify(was.date));
  check(blankFile.rev === 1 && unsetFile.rev === 1 && /^[a-z0-9][a-z0-9-]{2,63}$/.test(blankFile.id || "")
        && /^[a-z0-9][a-z0-9-]{2,63}$/.test(unsetFile.id || "") && blankFile.id !== was.id && unsetFile.id !== was.id
        && blankFile.id !== unsetFile.id,
    "and each export is a new catalog: its own random id of the format's shape, never the loaded one's, and its first"
    + " edition, rev 1 (loaded id kept out: " + (blankFile.id !== was.id) + ", the two exports differ: "
    + (blankFile.id !== unsetFile.id) + ", revs " + blankFile.rev + " and " + unsetFile.rev + ")");
  clean(e, "the catalog export");

  const tip = await p.evaluate(k => {
    openCategoryEditor(k);
    const c = document.getElementById("ceAlways");
    const one = c.title; c.click();
    return { one, two: c.title };
  }, emptyCat); await settle(p, "s126 the asterisk flipped twice");
  check(!!tip.one && !!tip.two && tip.one !== tip.two, "the asterisk's tooltip follows the flag");
  await p.keyboard.press("Escape"); await settle(p, "s127 keyboard.press('Escape')");

  /* A CATALOG category, not the one made above: only a category the catalog declared has a
     version to go back to, which is what Reset means here. */
  const baseCat = await p.evaluate(() => Object.keys(BASE_CATS)[0] || null);
  if (baseCat) {
    const roll = await p.evaluate(k => {
      const declared = CATALOG_ROLES.always.indexOf(k) > -1;
      openCategoryEditor(k);
      document.getElementById("ceAlways").click();
      document.getElementById("ceSave").click();
      return { declared, flipped: isAlwaysCat(k) };
    }, baseCat); await settle(p, "s128 the catalog category flag flipped");
    const back = await p.evaluate(k => {
      openCategoryEditor(k);
      const r = document.getElementById("ceReset");
      const offered = !!r && !r.disabled;
      if (offered) r.click();
      return { offered, role: !!((pack.catRoles || {})[k]), now: isAlwaysCat(k) };
    }, baseCat); await settle(p, "s129 Reset pressed on the flag");
    check(roll.flipped === !roll.declared && back.offered && !back.role && back.now === roll.declared,
      "Reset offers itself for the flag alone and puts the catalog's back (" + JSON.stringify({ declared: roll.declared, offered: back.offered, now: back.now }) + ")");
    await p.keyboard.press("Escape"); await settle(p, "s130 keyboard.press('Escape')");
  } else check(false, "no catalog category to test Reset against");

  /* The export opens the Library, and Escape leaves a screen open. Closing that screen puts
     back the filter it snapshotted on open, which is this empty category, so the desk would
     show nothing after the removal had already cleared the filter. Close it first. The removal
     then clears the filter on the desk, and the next open snapshots a whole list. The counts
     below are the same assertions as before. */
  await p.evaluate(() => { if (screenOn === "library") closeScreenTab("library"); });
  await settle(p, "s131 evaluate(() => { if (screenOn === 'library') closeScreenTab('library'...");
  await p.evaluate(k => { removeCategory(k); cats = []; rebuildCards(); drawPills(); render(); }, emptyCat); await settle(p, "s132 evaluate(k => { removeCategory(k); cats = []; rebuildCards(); drawPil...");
  clean(e, "the empty category");

  /* The star, the hide and the removal - the three things a person does to a card that change
     what is on the desk, and until 2026-09-13 nothing in this file pressed any of them. The
     static suite has ordering tests, but tests/test.js supplies its OWN isFavourite over its own
     Set (see the note at its [5/5]), so what it proves is the comparator, not the app's state.

     Read from the screen throughout: aria-pressed and the classes on the star's own button, the
     card's index in #list, and the list's length. Nothing here reads pack, isFavourite or any
     other module name.

     It goes last of the blocks that share this context because the removal is the one thing in
     the file that cannot be undone: a removed catalog card is gone for the rest of the session.
     Everything above has finished with its counts, the created category is gone and cats is
     empty, so the list is whole. Controls, 2026-09-13, each against a rebuilt engine: with
     toggleFavourite returning at its first line the three star checks fail and the other five
     pass; with hideCard and removeCard returning likewise, the four below fail and the three
     above pass. */
  e = since();
  await p.keyboard.press("Escape"); await settle(p, "s133 keyboard.press('Escape')");
  const pick = await p.evaluate(() => { const cs = [...document.querySelectorAll("#list .card")];
    const c = cs[Math.min(40, cs.length - 1)];
    return { id: c ? c.getAttribute("data-id") : null, n: cs.length }; });
  const readStar = id => p.evaluate(i => { const c = document.querySelector('#list .card[data-id="' + CSS.escape(i) + '"]');
    const b = c && c.querySelector('[data-act="fav"]');
    const cs = [...document.querySelectorAll("#list .card")];
    return { present: !!c, pressed: b && b.getAttribute("aria-pressed"), on: !!(b && b.classList.contains("on")),
      fill: !!(b && b.querySelector("svg.ic-fill")), idx: c ? cs.indexOf(c) : -1, n: cs.length }; }, id);
  const press = (id, act) => p.evaluate((i, a) => document.querySelector('#list .card[data-id="' + CSS.escape(i) + '"] [data-act="' + a + '"]').click(), id, act);
  /* The card draws no Hide control; the mechanic and its click branch stay, so a control made here is pressed. */
  const pressHide = id => p.evaluate(i => { const acts = document.querySelector('#list .card[data-id="' + CSS.escape(i) + '"] .cacts');
    const b = document.createElement("button"); b.type = "button"; b.setAttribute("data-act", "hide"); acts.appendChild(b); b.click(); }, id);
  const s0 = await readStar(pick.id);
  await press(pick.id, "fav"); await settle(p, "s134 press(pick.id, 'fav')");
  const s1 = await readStar(pick.id);
  await press(pick.id, "fav"); await settle(p, "s135 press(pick.id, 'fav')");
  const s2 = await readStar(pick.id);
  check(s0.pressed === "false" && s1.pressed === "true" && s2.pressed === "false",
    "a star reports itself pressed and unpressed (" + s0.pressed + " to " + s1.pressed + " to " + s2.pressed + ")");
  check(!s0.on && s1.on && s1.fill && !s2.on && !s2.fill, "and fills and empties its own icon");
  check(s0.idx > 0 && s1.idx === 0 && s2.idx === s0.idx,
    "and carries the card to the head of the list and back (" + s0.idx + " to " + s1.idx + " to " + s2.idx + ")");
  /* 1123cf: the card's fold. Folded it is its title row alone (no block of text), in the place it held, and a second press restores it. */
  const readFold = id => p.evaluate(i => { const c = document.querySelector('#list .card[data-id="' + CSS.escape(i) + '"]');
    const b = c && c.querySelector('[data-act="fold"]'), cs = [...document.querySelectorAll("#list .card")];
    return { present: !!c, folded: !!(c && c.classList.contains("is-folded")), expanded: b && b.getAttribute("aria-expanded"), hideBtn: !!(c && c.querySelector('[data-act="hide"]')),
      blocks: c ? c.querySelectorAll(".txt").length : -1, title: c ? (c.querySelector(".ctitle") || {}).textContent : null, idx: c ? cs.indexOf(c) : -1, n: cs.length }; }, id);
  const fold0 = await readFold(pick.id);
  await press(pick.id, "fold"); await settle(p, "s136 press(pick.id, 'fold')");
  const fold1 = await readFold(pick.id);
  await press(pick.id, "fold"); await settle(p, "s137 press(pick.id, 'fold')");
  const fold2 = await readFold(pick.id);
  check(fold0.expanded === "true" && fold0.blocks > 0 && !fold0.hideBtn && fold1.folded && fold1.expanded === "false" && fold1.blocks === 0 && fold1.title === fold0.title
      && !fold2.folded && fold2.expanded === "true" && fold2.blocks === fold0.blocks,
    "1123cf a card's fold leaves its title alone and a second press restores its blocks exactly (" + fold0.blocks + " to " + fold1.blocks + " to " + fold2.blocks + ")");
  check(fold1.idx === fold0.idx && fold2.idx === fold0.idx && fold1.n === fold0.n && fold2.n === fold0.n,
    "1123cf and the card keeps its place and the list its length through the fold (" + fold0.idx + " to " + fold1.idx + " to " + fold2.idx + " of " + fold0.n + ")");
  const h0 = await readStar(pick.id);
  await pressHide(pick.id); await settle(p, "s138 pressHide(pick.id)");
  const h1 = await readStar(pick.id);
  check(h0.present && !h1.present && h1.n === h0.n - 1,
    "a hide takes the card off the desk (" + h0.n + " cards to " + h1.n + ")");
  /* Back through the Library, the only way back. Not the show-all button beside it: that one is
     a bulk unhide and would also raise cards the catalog itself put away. */
  const unhid = await p.evaluate(async i => {
    document.querySelector('[data-act="manage"]').click(); await __smokeSettle(10000, "i58 document.querySelector('[data-act='manage']').click()");
    const b = document.querySelector('#screenHost [data-show-card="' + CSS.escape(i) + '"]');
    if (!b) { closeScreenTab("library"); return { found: false }; }
    b.click(); await __smokeSettle(10000, "i59 b.click()");
    closeScreenTab("library"); await __smokeSettle(10000, "i60 closeScreenTab('library')");
    return { found: true }; }, pick.id);
  const h2 = await readStar(pick.id);
  check(unhid.found && h2.present && h2.n === h0.n, "and the Library puts it back (" + h2.n + " cards)");
  const r0 = await readStar(pick.id);
  const rm = await p.evaluate(async i => {
    document.querySelector('[data-act="manage"]').click(); await __smokeSettle(10000, "i61 document.querySelector('[data-act='manage']').click()");
    const b = document.querySelector('#screenHost [data-remove-card="' + CSS.escape(i) + '"]');
    if (!b) { closeScreenTab("library"); return { found: false }; }
    b.click(); await __smokeSettle(10000, "i62 b.click()");
    const still = !!document.querySelector('#screenHost [data-remove-card="' + CSS.escape(i) + '"]');
    closeScreenTab("library"); await __smokeSettle(10000, "i63 closeScreenTab('library')");
    return { found: true, still }; }, pick.id);
  const r1 = await readStar(pick.id);
  check(rm.found && !rm.still, "a removal takes the card out of the Library too");
  check(r0.present && !r1.present && r1.n === r0.n - 1,
    "and off the desk (" + r0.n + " cards to " + r1.n + ")");
  clean(e, "the star, the hide and the removal");

  /* NO NATIVE BOX IS RAISED (Maxim, 2026-09-26) AND NO WINDOW ASKS (2026-09-28 20:06): an act
     happens at once and a bubble offers Undo. window.confirm is counted rather than answered, so a
     native box anywhere on the way reads as a number. The card is deleted from its editor, as a
     person deletes one, and Undo puts back the same card; a card left with its title changed but
     unsaved is gone from at once, and Undo reopens it with the typing in place; Clear local memory
     clears at once, keeping the catalog, and its Undo gives back the name and the cards. */
  e = since();
  const undoLeg = await p.evaluate(async () => {
    let asked = 0; const real = window.confirm; window.confirm = () => { asked++; return true; };
    const list = () => [...document.querySelectorAll("#list .card")];
    const n0 = list().length, id = list()[3] ? list()[3].getAttribute("data-id") : null;
    openCardEditor(id); await __smokeSettle(10000, "i64 openCardEditor(id)");
    const del = document.getElementById("meDelete"); if (del) del.click(); await __smokeSettle(10000, "i65 const del = document.getElementById('meDelete'); if (del)...");
    const n1 = list().length, bubble = !!document.getElementById("eUndo");
    const u = document.getElementById("eUndoBtn"); if (u) u.click(); await __smokeSettle(10000, "i66 const u = document.getElementById('eUndoBtn'); if (u) u.c...");
    const n2 = list().length, back = list().some(c => c.getAttribute("data-id") === id);
    openCardEditor(id); await __smokeSettle(10000, "i67 openCardEditor(id)");
    // The title by its field id (langFieldId): a hidden box stands before it in the Content fold.
    const title = document.querySelector('#modalCard input[id^="me_t_"]');
    if (title) { title.value = title.value + " probe"; title.dispatchEvent(new Event("input", { bubbles: true })); }
    const typed = title ? title.value : null;
    const nx = document.getElementById("edNext"); if (nx && !nx.disabled) nx.click(); await __smokeSettle(10000, "i68 const nx = document.getElementById('edNext'); if (nx && !...");
    const moved = !!title && !document.body.contains(title);
    const u2 = document.getElementById("eUndoBtn"); if (u2) u2.click(); await __smokeSettle(10000, "i69 const u2 = document.getElementById('eUndoBtn'); if (u2) u...");
    const again = document.querySelector('#modalCard input[id^="me_t_"]');
    const retyped = !!again && again.value === typed;
    closeModal(); await __smokeSettle(10000, "i70 closeModal()");
    const hoverWas = lsGet("eNoteHover");
    lsSet("eNoteHover", "0");
    const had = { hover: lsGet("eNoteHover"), cards: list().length };
    /* A window or question standing, by what can put one up: a window not hidden, a bubble that
       asks, an alert; the Undo bubble is the act's receipt and a leaving copy is on its way out. */
    const standing = () => [...document.querySelectorAll(".modal:not([hidden]), .bub-ask, [role=alertdialog]")].filter(n => n.id !== "eUndo" && !n.closest(".e-gone")).map(n => n.id || n.className).sort().join("|");
    const was = standing();
    clearLocalMemory(); await __smokeSettle(10000, "i71 clearLocalMemory()");
    const cleared = { window: standing() !== was, standing: standing(),
      undo: !!document.getElementById("eUndoBtn"), hover: lsGet("eNoteHover"), cards: list().length };
    const u3 = document.getElementById("eUndoBtn"); if (u3) u3.click(); await __smokeSettle(10000, "i72 const u3 = document.getElementById('eUndoBtn'); if (u3) u...");
    const after = { hover: lsGet("eNoteHover") === had.hover, cards: list().length === had.cards };
    if (hoverWas === null) lsDel("eNoteHover"); else lsSet("eNoteHover", hoverWas);
    window.confirm = real;
    return { asked, n0, n1, n2, bubble, back, moved, retyped, cleared, after };
  });
  check(undoLeg.asked === 0 && undoLeg.n1 === undoLeg.n0 - 1 && undoLeg.bubble && undoLeg.n2 === undoLeg.n0 && undoLeg.back
        && undoLeg.moved && undoLeg.retyped,
    "a card deleted from its editor goes at once with no box and Undo brings the same one back, and an entry left"
    + " unsaved is left at once and Undo returns to it with the typing in place: " + JSON.stringify(undoLeg));
  check(undoLeg.asked === 0 && !undoLeg.cleared.window && undoLeg.cleared.undo && undoLeg.cleared.hover === "0"
        && undoLeg.cleared.cards > 0 && undoLeg.after.hover && undoLeg.after.cards,
    "and the clear itself, once asked, happens at once with no window, keeps the catalog and the settings, and its Undo gives back what it cleared: "
    + JSON.stringify({ asked: undoLeg.asked, cleared: undoLeg.cleared, after: undoLeg.after }));
  /* UNDO PUTS BACK THE ACT, NOT THE DESK AS IT STOOD (data-1): a star given while the Undo bubble
     is still up survives the Undo of the deletion before it. Read off the stored pack, and the
     star taken off again afterwards so the desk is left as found. */
  const undoAct = await p.evaluate(async () => {
    const read = () => JSON.parse(lyGet("Pack") || "{}");
    const ids = [...document.querySelectorAll("#list .card[data-id]")].map(c => c.getAttribute("data-id"));
    const gone = ids[4], star = ids.find((x, i) => i > 4 && (read().favourites || []).indexOf(x) < 0);
    if (!gone || !star) return { ready: false };
    removeCard(gone); await __smokeSettle(10000, "i73 removeCard(gone)");
    const bubble = !!document.getElementById("eUndoBtn");
    toggleFavourite(star); await __smokeSettle(10000, "i74 toggleFavourite(star)");
    const starred = (read().favourites || []).indexOf(star) > -1;
    const u = document.getElementById("eUndoBtn"); if (u) u.click(); await __smokeSettle(10000, "i75 const u = document.getElementById('eUndoBtn'); if (u) u.c...");
    const now = read();
    const out = { ready: true, bubble, starred, kept: (now.favourites || []).indexOf(star) > -1,
      back: (now.removed || []).indexOf(gone) < 0 && !!document.querySelector('#list .card[data-id="' + CSS.escape(gone) + '"]') };
    if (out.kept) toggleFavourite(star);
    await __smokeSettle(10000, "i76 if (out.kept) toggleFavourite(star)");
    return out;
  });
  check(undoAct.ready && undoAct.bubble && undoAct.starred && undoAct.back && undoAct.kept,
    "data-1 Undo of a deleted card puts that card back and keeps a star given to another card while the bubble stood: "
    + JSON.stringify(undoAct));
  /* A CATALOG SOMEBODY PICKED IS ASKED ABOUT EVEN WHILE A FOUND ONE WAITS (shell-2): the bubble a
     boot or a watch left standing gives way to the question about the file just chosen, and no
     toast says it matches the loaded catalog. Invented names; answered Keep current, so nothing
     loads. */
  const picked = await p.evaluate(async () => {
    const held = storedCatalog();
    if (!held) return { held: false };
    const mk = (id, name) => Object.assign(JSON.parse(JSON.stringify(held)), { id, name });
    const tst = document.getElementById("toast"); if (tst) tst.classList.remove("show");
    eOfferCatalogDialog(mk("hunt-found", "Found Probe"), { foundHtml: "", force: true });
    await __smokeSettle(10000, "i77 eOfferCatalogDialog(mk('hunt-found', 'Found Probe'), { fo...");
    const first = document.querySelectorAll("#eCatalogOffer").length;
    let accepted = 0;
    eOfferPickedCatalog(mk("hunt-picked", "Picked Probe"), "picked.ec", () => { accepted++; });
    await __smokeSettle(10000, "i78 eOfferPickedCatalog(mk('hunt-picked', 'Picked Probe'), 'p...");
    const offers = [...document.querySelectorAll("#eCatalogOffer")];
    const names = offers.map(o => (o.querySelector(".ec-what b") || {}).textContent || "");
    const said = !!tst && tst.classList.contains("show") && /matches/.test(tst.textContent);
    offers.forEach(o => { const n = o.querySelector("#ecNo"); if (n) n.click(); });
    await __smokeSettle(10000, "i79 offers.forEach(o => { const n = o.querySelector('#ecNo');...");
    return { held: true, first, n: offers.length, names, said, accepted, left: document.querySelectorAll("#eCatalogOffer").length };
  });
  check(picked.held && picked.first === 1 && picked.n === 1 && picked.names[0] === "picked.ec" /* was "picked": the file named whole */ && !picked.said
        && picked.accepted === 0 && picked.left === 0,
    "shell-2 a catalog picked while a found one's bubble stands is asked about in its place, with no word that it"
    + " matches the loaded one: " + JSON.stringify(picked));
  clean(e, "the undo and the question");

  /* BOARD 344. THE ROUTES THE DRIVES ABOVE WALKED AROUND.

     Every slot in src/modules/hooks.js that the run below reaches is reachable from exactly one
     place in src/, and until this block the acceptance run reached the FEATURE by another door
     and left the valve's own route dead: measured 2026-09-14 by tools/split-guard/hooks-coverage.mjs,
     38 of 54 slots called, and startTour, endTour, openIntentEditor, setIntentHidden,
     toggleIntentFavourite, railDecorate, listEntryEls, mgCardsIn and capturePills were among the
     16 that were not. A route nothing drives can be deleted or broken and every gate in this
     repository stays green.

     Each drive here carries an assertion. A drive with no assertion raises the coverage number
     and proves nothing, which is exactly the shape this file exists to refuse.

     It sits last among the blocks that share this browser context because it stars an intent,
     hides another, reorders the categories and resizes the window, and nothing below reads any
     of those. The window is put back at the foot. */
  e = since();
  await p.keyboard.press("Escape"); await settle(p, "s139 keyboard.press('Escape')");

  /* hooks.syncSaveNotice (storage.js:153, pack.js:173). Reached when a storage write fails
     (eUnsaved transitions from empty to non-empty), raising #eSaveWarn. Restoring the write
     and saving again drops the notice and toasts that changes are saved again. */
  const saveNotice = await p.evaluate(async () => {
    const realSetItem = localStorage.setItem.bind(localStorage);
    let warnUp = false, warnLead = "", warnDown = false, toasted = false;
    try {
      localStorage.setItem = () => { throw new Error("QuotaExceededError"); };
      window.savePack();
      await __smokeSettle(10000, "i80 window.savePack()");
      const warn = document.getElementById("eSaveWarn");
      warnUp = !!warn;
      warnLead = warn ? (warn.querySelector("b") || {}).textContent || "" : "";
      localStorage.setItem = realSetItem;
      window.savePack();
      await __smokeSettle(10000, "i81 window.savePack()");
      warnDown = !document.getElementById("eSaveWarn");
      const tst = document.getElementById("toast");
      toasted = !!tst && (tst.classList.contains("show") || (tst.textContent || "").indexOf("saved") > -1);
    } finally {
      localStorage.setItem = realSetItem;
      const warn = document.getElementById("eSaveWarn");
      if (warn) warn.remove();
      const tst = document.getElementById("toast");
      if (tst) tst.classList.remove("show");
    }
    return { warnUp, warnLead: /not saved|niezapisane/i.test(warnLead), warnDown, toasted };
  });
  check(saveNotice.warnUp && saveNotice.warnLead && saveNotice.warnDown && saveNotice.toasted,
    "hooks.syncSaveNotice shows #eSaveWarn when storage write fails and drops it with a toast when storage recovers ("
    + JSON.stringify(saveNotice) + ")");

  /* hooks.loadCatalogFromFolder (team-join.js, the admission on an empty or sample desk).
     The shell tells the page a team catalog can be opened, and the page asks before it puts
     that file down over one already loaded. The file has to be a catalog document: the runtime
     object is not one, and a file that will not parse never raises the offer. Keep current
     leaves the loaded catalog where it was. The sample flag is what lets the admission reach
     the slot on a desk that already has cards, and it is put back afterwards. */
  const folderCat = await p.evaluate(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const held = storedCatalog();
    const file = "probe-folder.ec";
    if (!held || typeof catalogToV2 !== "function" || typeof wireTeamJoin !== "function") {
      return { held: !!held, up: false, named: false, kept: false, left: 0, same: false, why: "missing" };
    }
    let doc = null;
    try { doc = catalogToV2(held, { id: "probe-folder-cat" }); }
    catch (e) { return { held: true, up: false, named: false, kept: false, left: 0, same: false, why: "convert" }; }
    const wasHost = window.E_HOST;
    const wasSample = nsGet("Sample");
    const wasNo = nsGet("CatalogNo");
    const wasNoAt = nsGet("CatalogNoAt");
    const wasId = String(held.id || "");
    let deliver = null;
    /* The seat is carried across: the offer is held while the desk does not work (deskWorks() false,
       doorHolds() true), which is what a host with no signinState reads as. Measured on the seated
       page: with the seat 'works' true and the door open, with this fake alone false and held. */
    window.E_HOST = {
      teamJoin: () => Promise.resolve({ sealed: null, join: null, leads: [] }),
      onTeamJoin: fn => { deliver = fn; },
      readCatalogFile: () => Promise.resolve({ name: file, text: JSON.stringify(doc) }),
      signinState: wasHost && wasHost.signinState
    };
    const restore = () => {
      if (wasSample == null) nsDel("Sample"); else nsSet("Sample", wasSample);
      if (wasNo == null) nsDel("CatalogNo"); else nsSet("CatalogNo", wasNo);
      if (wasNoAt == null) nsDel("CatalogNoAt"); else nsSet("CatalogNoAt", wasNoAt);
      if (typeof syncSampleMark === "function") syncSampleMark();
      if (wasHost) window.E_HOST = wasHost; else delete window.E_HOST;
      const bub = document.getElementById("eTeamJoin");
      if (bub) bub.remove();
      const stray = document.getElementById("eCatalogOffer");
      if (stray) stray.remove();
      const tst = document.getElementById("toast");
      if (tst) tst.classList.remove("show");
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    };
    try {
      wireTeamJoin();
      if (typeof deliver !== "function") {
        return { held: true, up: false, named: false, kept: false, left: 0, same: false, why: "no-deliver" };
      }
      if (wasSample !== "1") nsSet("Sample", "1");
      deliver({ joined: { file: file }, join: null, leads: [], sealed: null });
      for (let i = 0; i < 30 && !document.getElementById("eCatalogOffer"); i++) await wait(100);
      const offer = document.getElementById("eCatalogOffer");
      const title = offer ? ((offer.querySelector(".ec-what b") || {}).textContent || "") : "";
      const keep = offer ? ((offer.querySelector("#ecNo") || {}).textContent || "") : "";
      const noBtn = offer && offer.querySelector("#ecNo");
      if (noBtn) noBtn.click();
      await __smokeSettle(10000, "i82 if (noBtn) noBtn.click()");
      const left = document.querySelectorAll("#eCatalogOffer").length;
      const still = String((storedCatalog() || {}).id || "");
      return {
        held: true, up: !!offer, named: title === file,
        kept: /Keep current|Zachowaj obecny/.test(keep), left: left, same: still === wasId, why: ""
      };
    } finally {
      restore();
    }
  });
  check(folderCat.held && folderCat.up && folderCat.named && folderCat.kept && folderCat.left === 0 && folderCat.same,
    "hooks.loadCatalogFromFolder reads a catalog from the host folder, shows the offer dialog with its title, and Keep current dismisses it ("
    + JSON.stringify(folderCat) + ")");

  /* "+ Intent" at the foot of the panel, rail-list.js:488. The other route to
     hooks.openIntentEditor is a Ctrl-held click on a row's star, driven a few lines below. */
  const ieShut = await p.evaluate(() => !document.getElementById("modalCard").offsetParent);
  await p.evaluate(() => { const a = document.getElementById("railAddIntent"); if (a) a.click(); });
  await settle(p, "s140 evaluate(() => { const a = document.getElementById('railAddIntent');...");
  const ieUp = await p.evaluate(() => !!document.getElementById("modalCard").offsetParent);
  await p.keyboard.press("Escape"); await settle(p, "s141 keyboard.press('Escape')");
  check(ieShut && ieUp, "the panel's own + opens the intent editor (" + ieShut + " to " + ieUp + ")");

  /* The rail row's star, plain and with Shift held. rail-list.js:632 reads the modifier off the
     click and swaps which slot of the row acts, so one element carries three actions; the edit
     and hide glyphs are display:none until the modifier is down, which is why the handler is
     asked for them rather than the pointer aiming at them. A real mouse with a real modifier,
     because e.shiftKey is what the branch reads. */
  const railStar = () => p.evaluate(() => {
    const row = document.querySelector("#intentRailList .rail-item:not(.on)");
    const b = row && row.querySelector("[data-fav-intent],[data-show-intent]");
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { id: b.getAttribute("data-fav-intent") || b.getAttribute("data-show-intent"),
      pressed: b.getAttribute("aria-pressed"), shown: !!b.getAttribute("data-show-intent"),
      x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
  });
  /* Scrolled into view before its box is read: hiding a row drops it to the foot of the panel's
     own scroller, and a box read without this is the box of a row that is not on screen, so the
     pointer lands on whatever is. Measured 2026-09-14 - without the scroll the way back was
     never pressed and the row stayed hidden. behavior is auto, so the rect below is the settled
     one and needs no wait. */
  const starAt = id => p.evaluate(i => { const b = document.querySelector('[data-fav-intent="' + CSS.escape(i) + '"],[data-show-intent="' + CSS.escape(i) + '"]');
    if (!b) return null;
    const row = b.closest(".rail-item") || b;
    row.scrollIntoView({ block: "center" });
    const r = b.getBoundingClientRect();
    return { pressed: b.getAttribute("aria-pressed"), shown: b.hasAttribute("data-show-intent"),
      x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; }, id);
  const st0 = await railStar();
  if (!st0) check(false, "no plain rail row to drive the row's own slots from");
  else {
    await p.mouse.move(st0.x, st0.y); await settle(p, "s142 mouse.move(st0.x, st0.y)");
    await p.mouse.click(st0.x, st0.y); await settle(p, "s143 mouse.click(st0.x, st0.y)");
    const st1 = await starAt(st0.id);
    await p.mouse.move(st1.x, st1.y); await settle(p, "s144 mouse.move(st1.x, st1.y)");
    await p.mouse.click(st1.x, st1.y); await settle(p, "s145 mouse.click(st1.x, st1.y)");
    const st2 = await starAt(st0.id);
    check(st0.pressed === "false" && st1 && st1.pressed === "true" && st2 && st2.pressed === "false",
      "a rail row's own star reports itself pressed and unpressed (" + st0.pressed + " to "
      + (st1 && st1.pressed) + " to " + (st2 && st2.pressed) + ")");
    /* Shift turns the same click into the hide slot, and the hidden row then offers one thing
       only - "show again" - which is the second call of the same hook with the flag false. */
    const hs0 = await starAt(st0.id);
    await p.mouse.move(hs0.x, hs0.y); await settle(p, "s146 mouse.move(hs0.x, hs0.y)");
    await p.keyboard.down("Shift"); await settle(p, "s147 keyboard.down('Shift')");
    await p.mouse.click(hs0.x, hs0.y);
    await p.keyboard.up("Shift"); await settle(p, "s148 keyboard.up('Shift')");
    const hs1 = await starAt(st0.id);
    if (hs1) { await p.mouse.move(hs1.x, hs1.y); await settle(p, "s149 if (hs1) { mouse.move(hs1.x, hs1.y)"); await p.mouse.click(hs1.x, hs1.y); await settle(p, "s150 mouse.click(hs1.x, hs1.y)"); }
    const hs2 = await starAt(st0.id);
    check(!hs0.shown && hs1 && hs1.shown && hs2 && !hs2.shown,
      "and Shift on the same click hides the intent, which then offers only its way back ("
      + JSON.stringify([hs0.shown, hs1 && hs1.shown, hs2 && hs2.shown]) + ")");
  }

  /* A COPYABLE BLOCK IS PRESSED, which until now nothing in this file had ever done - the one
     action the whole engine exists for. A grep for the text-block class over this file before
     2026-09-14 returned nothing but two fixture copies. mark.js:33 routes every copy, keyboard or pointer,
     through hooks.railDecorate, so the app's commonest action was also an undriven valve route.

     THE CLIPBOARD IS READ BACK IN CHROME, because the claim is what a person gets on paste. This
     comment said until 2026-09-23 that over file:// isSecureContext is false and
     navigator.clipboard absent, so copy() fell to execCommand and nothing could be read. Measured
     that day in headless Chrome against engine/etiuda.html, it is false: isSecureContext is true,
     navigator.clipboard is present and writeText resolves with no grant at all, so copy() in
     mark.js takes its first branch. Only readText is refused, until the context grants
     clipboard-read. So the leg grants clipboard-read and nothing else - the write runs exactly as
     ungranted as it does on a desk - puts a sentinel on the clipboard, presses the block, and
     requires the clipboard to hold that block's text as the screen shows it, byte for byte. The
     headless clipboard is the browser's own: the Windows clipboard held no probe text after.
     The grant is setPermission, ONE permission, and not overridePermissions: that one denies
     every permission it does not list, so granting read alone refused the write, the sentinel and
     the engine's own writeText both, and the copy fell to execCommand. Measured the same day;
     this leg's first cut was red on the true build for exactly that reason.

     The oracle is the SCREEN, not fill(): the block's text with its tag and its empty-token
     chips taken out, which is fill(p, m, true) as card-body.js draws it, against the copy's own
     second call of fill(ps[vi], m) in list-pointer.js. It cannot see a fault inside fill() that
     both calls share; that is the screen being wrong, and it is other legs' question.

     FIREFOX IS UNMEASURED and keeps the old claim, the ring alone: its clipboard over file://
     has not been driven here, its launch having failed that night for a cause not established,
     and a grant nobody measured would be a leg written rather than tested. The ring stays in
     both, as the claim that the press reached the copy route and marked that block. */
  const marked = () => p.evaluate(() => { const els = [...document.querySelectorAll("#list .txt.sel")];
    const cards = [...document.querySelectorAll("#list .card[data-id]")];
    const el = els[0], c = el && el.closest(".card[data-id]");
    return { n: els.length, idx: c ? cards.indexOf(c) : -1, v: el ? el.dataset.v : null, cards: cards.length }; });
  const firstTxt = await p.evaluate(() => { const el = document.querySelector("#list .card[data-id] .txt[data-v]");
    if (!el) return null; el.scrollIntoView({ block: "center" }); const r = el.getBoundingClientRect();
    return { x: Math.round(r.left + Math.min(40, r.width / 2)), y: Math.round(r.top + r.height / 2) }; });
  if (!firstTxt) check(false, "no copyable block on the desk to press");
  else {
    const CLIP = WHICH === "chrome";
    const SENTINEL = "smoke-clipboard-sentinel-" + Date.now();
    let before = null;
    if (CLIP) {
      await b.defaultBrowserContext().setPermission("file://", { permission: { name: "clipboard-read" }, state: "granted" });
      before = await p.evaluate(async s => { try { await navigator.clipboard.writeText(s);
        return await navigator.clipboard.readText(); } catch (e) { return "refused: " + e.name + ": " + e.message; } }, SENTINEL);
    }
    /* THE NAME IS ASKED AT THE FIRST SIGNED COPY, and only then: the press on a block that signs
       with {AGENT} or {INIT} raises the question and the copy waits for the answer, and a block
       that does not sign copies at once. Answered here with an invented name, so the byte
       comparison below reads the signed reply. */
    const signs = await p.evaluate(() => { const el = document.querySelector("#list .card[data-id] .txt[data-v]");
      const c = el && el.closest(".card[data-id]"), m = c && findCard(c.dataset.id);
      return !!m && /{(AGENT|INIT)}/.test(parts(m, cardLang(m))[+el.dataset.v] || ""); });
    await p.mouse.click(firstTxt.x, firstTxt.y); await settle(p, "s151 mouse.click(firstTxt.x, firstTxt.y)");
    const asked = await p.evaluate(() => !!document.getElementById("eAgentAsk"));
    if (asked) {
      await p.type("#eAgentInp", "Invented Agent"); await settle(p, "s152 type('#eAgentInp', 'Invented Agent')");
      await p.click("#eAgentYes"); await settle(p, "s153 click('#eAgentYes')");
    }
    check(asked === signs && (!asked || await p.evaluate(() => lsGet("eAgent") === "Invented Agent" && lsGet("eNameAsked") === "1")),
      "the first press on a reply that signs asks for the name and copies once it is given; one that does not sign asks nothing ("
      + (signs ? "the first block signs" : "the first block does not sign") + ", asked " + asked + ")");
    const cp = await marked();
    check(cp.n === 1 && cp.idx === 0, "pressing a copyable block rings that block and no other ("
      + cp.n + " ringed, card " + cp.idx + " of " + cp.cards + ")");
    if (CLIP) {
      /* Lengths and the first differing code point only: the text is catalog wording and a log
         is no place for it. */
      const got = await p.evaluate(async () => {
        const el = document.querySelector("#list .card[data-id] .txt[data-v]");
        let shown = null;
        if (el) { const c = el.cloneNode(true); c.querySelectorAll(".tag, .fillmiss").forEach(n => n.remove()); shown = c.textContent; }
        let pasted = null, err = null;
        /* Chrome's clipboard on Windows reads a written LF back as CRLF (measured: 97,10,98 in,
           97,13,10,98 out), which is the platform's convention and not the engine's fault, so
           CRLF is folded to LF before comparing. A stray trailing newline still differs by one. */
        try { pasted = (await navigator.clipboard.readText()).replace(/\r\n/g, "\n"); } catch (e) { err = e.name; }
        return { shown, pasted, err };
      });
      await b.defaultBrowserContext().clearPermissionOverrides();
      const same = got.pasted !== null && got.shown !== null && got.pasted === got.shown && got.pasted.length > 0;
      let why = "";
      if (before !== SENTINEL) why = "the sentinel never reached the clipboard (" + String(before).slice(0, 120) + "), so nothing below means anything";
      else if (got.err) why = "readText refused: " + got.err;
      else if (got.pasted === SENTINEL) why = "the sentinel is still there: the press never wrote the clipboard";
      else if (!same) {
        const a = String(got.pasted), s = String(got.shown); let i = 0;
        while (i < a.length && i < s.length && a[i] === s[i]) i++;
        why = "pasted " + a.length + " chars against " + s.length + " shown, first difference at " + i
          + " (pasted U+" + (i < a.length ? a.charCodeAt(i).toString(16).padStart(4, "0") : "end")
          + ", shown U+" + (i < s.length ? s.charCodeAt(i).toString(16).padStart(4, "0") : "end") + ")";
      }
      check(before === SENTINEL && same && got.pasted !== SENTINEL,
        "and the clipboard then holds that block's text as the screen shows it, byte for byte ("
        + (why || got.pasted.length + " chars pasted, " + got.shown.length + " shown") + ")");
    }
    /* And the keyboard mark, which is the other half of mark.js: Shift+Down and Shift+Up run
       markEnd, the only caller of hooks.listEntryEls in src/. Fixed by the press above: the
       mark is on the first block, so Down must reach the foot and Up must come back. */
    await p.evaluate(() => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); });
    await p.keyboard.down("Shift"); await p.keyboard.press("ArrowDown"); await p.keyboard.up("Shift"); await settle(p, "s154 keyboard.down('Shift'); keyboard.press('ArrowDown'); keyboard.up('Shi...");
    const mk1 = await marked();
    await p.keyboard.down("Shift"); await p.keyboard.press("ArrowUp"); await p.keyboard.up("Shift"); await settle(p, "s155 keyboard.down('Shift'); keyboard.press('ArrowUp'); keyboard.up('Shift')");
    const mk2 = await marked();
    check(mk1.idx === mk1.cards - 1 && mk2.idx === 0 && mk1.n === 1 && mk2.n === 1,
      "and Shift+Down carries the mark to the foot of the list and Shift+Up to its head ("
      + mk1.idx + " then " + mk2.idx + " of " + mk1.cards + ")");
  }

  /* WHAT A COPY LEAVES OVER THE BLOCK. The press answers with the green wash and nothing else
     over the block: no ghost of the words rising off it. Every node the press adds to <body> is
     recorded as it arrives with the box it covers, and those covering the pressed block are
     named. Pressed on the second block of a card of alternatives holding two or more, none of
     them in the trace, so the trace's legs below can move it. Such a card is a deck, so the pointer
     rests on its front first and the second block is pressed where it stands dealt.
     THE KEYBOARD'S DECK IS HANDED BACK FIRST. The mark leg above leaves the keyboard's mark on the
     head card, and a deck holding it stands dealt over the cards below until a pointer move hands
     it back, unless the pointer rests on it (deck.js deckKbdSync). Pointed at a lower card's front,
     the pointer met that deck's dealt reply and held it open, and the press copied the head card's
     reply: the trace below read [null,null,null] in the run of 2026-10-14, as a headless replay of
     the legs before this one showed. So the pointer leaves the list and the press waits until no
     deck stands open, as a person's hand on the mouse would find the desk. */
  await p.mouse.move(4, 4); await sleep(50); await p.mouse.move(6, 6); /* two pointer moves, paced as a hand's: a gesture */
  const kbdHanded = await p.waitForFunction(() => !document.querySelector("#list .card.deck.deck-open"),
    { timeout: 3000, polling: 50 }).then(() => true, () => false);
  check(kbdHanded, "a pointer move off the list hands the keyboard's deck back within 3 s");
  const cpCard = await p.evaluate(() => {
    const card = [...document.querySelectorAll("#list .card[data-id]")].find(c =>
      c.querySelectorAll(".txt[data-v]").length >= 2 && !c.matches("[data-erec]") && !c.querySelector("[data-erec]")
      && (findCard(c.dataset.id) || {}).alt);
    if (!card) return null;
    card.querySelectorAll(".txt[data-v]")[1].scrollIntoView({ block: "center" });
    return card.dataset.id;
  });
  let cpAt = null;
  if (cpCard) {
    await settle(p, "s156 if (cpCard) {");
    const front = await p.evaluate(i => { const r = document.querySelector('#list .card[data-id="' + CSS.escape(i) + '"] .txt[data-v]').getBoundingClientRect();
      return { x: Math.round(r.left + Math.min(40, r.width / 2)), y: Math.round(r.top + Math.min(12, r.height / 2)) }; }, cpCard);
    await p.mouse.move(front.x, front.y); await settle(p, "s157 mouse.move(front.x, front.y)");
    cpAt = await p.evaluate(i => {
      const card = document.querySelector('#list .card[data-id="' + CSS.escape(i) + '"]');
      const el = card.querySelectorAll(".txt[data-v]")[1];
      const r = el.getBoundingClientRect();
      window.__cpOver = [];
      window.__cpObs = new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => {
        if (n.nodeType !== 1) return;
        const q = n.getBoundingClientRect();
        if (q.right > r.left && q.left < r.right && q.bottom > r.top && q.top < r.bottom) window.__cpOver.push(String(n.className));
      })));
      window.__cpObs.observe(document.body, { childList: true });
      return { id: card.dataset.id, x: Math.round(r.left + Math.min(40, r.width / 2)), y: Math.round(r.top + r.height / 2) };
    }, cpCard);
  }
  if (!cpAt) check(false, "a card with two copyable blocks and no trace, to press");
  else {
    await p.mouse.click(cpAt.x, cpAt.y); await settle(p, "s158 mouse.click(cpAt.x, cpAt.y)");
    const cpOver = await p.evaluate(() => { window.__cpObs.disconnect(); return window.__cpOver; });
    check(cpOver.length === 1 && cpOver[0] === "e-copy-wash",
      "a copy washes the block green and lays nothing else over it (" + JSON.stringify(cpOver) + ")");
    /* THE GREEN SPINE IS THE COPIED MACRO'S ALONE. Read as the eye reads it, the painted colour of
       each block's spine against --ok resolved on the page; and a drag of the copied block within
       its card carries the green with it, put back after. */
    const spines = id => p.evaluate(i => {
      const probe = document.createElement("i"); probe.style.color = "var(--ok)"; document.body.appendChild(probe);
      const ok = getComputedStyle(probe).color; probe.remove();
      const card = document.querySelector('#list .card[data-id="' + CSS.escape(i) + '"]');
      return card ? [...card.querySelectorAll(".txt[data-v]")].map(b => getComputedStyle(b, "::before").backgroundColor === ok) : null;
    }, id);
    const only = (g, at) => !!g && g.every((x, i) => x === (i === at));
    // Read out, not judged: a spine that fails with the trace missing here is a lost attribute, with it present a wrong paint.
    console.log("  spine trace before g0, the keyboard's deck handed back " + kbdHanded + ", each block's data-erec: " + JSON.stringify(await p.evaluate(i => {
      const card = document.querySelector('#list .card[data-id="' + CSS.escape(i) + '"]');
      return card ? [...card.querySelectorAll(".txt[data-v]")].map(b => b.getAttribute("data-erec")) : null;
    }, cpAt.id)));
    const g0 = await spines(cpAt.id);
    await p.evaluate(i => reorderMacroBlocks(i, 1, 0), cpAt.id); await settle(p, "s159 evaluate(i => reorderMacroBlocks(i, 1, 0), cpAt.id)");
    const g1 = await spines(cpAt.id);
    await p.evaluate(i => reorderMacroBlocks(i, 0, 1), cpAt.id); await settle(p, "s160 evaluate(i => reorderMacroBlocks(i, 0, 1), cpAt.id)");
    const g2 = await spines(cpAt.id);
    check(only(g0, 1) && only(g1, 0) && only(g2, 1),
      "the copied block's spine alone turns green, and follows the block when it is dragged within its card ("
      + JSON.stringify([g0, g1, g2]) + ")");
  }

  /* THE TITLE HAS THE ROW WHILE THE CONTROLS WAIT. On the card with the widest title on screen:
     with the pointer away the controls take no width and the title's room runs to the row's end,
     unfaded where the title fits it; under a real pointer, and again with the keyboard's focus on
     the pencil, they show and the title ends before them, fading where it is cut; the row's height
     never moves. */
  const tAt = await p.evaluate(() => {
    const rng = document.createRange(), wOf = t => { rng.selectNodeContents(t); return rng.getBoundingClientRect().width; };
    const ts = [...document.querySelectorAll("#list .card:not(.is-hidden) .ctitle")].filter(t => {
      const r = t.closest(".card").getBoundingClientRect(); return r.top > 60 && r.bottom < innerHeight - 20; })
      .sort((a, b) => wOf(b) - wOf(a));
    if (!ts.length) return null;
    const card = ts[0].closest(".card"), r = card.getBoundingClientRect();
    return { id: card.dataset.id, x: Math.round(r.left + r.width / 2), y: Math.round(r.bottom - 10), ay: innerHeight - 5 };
  });
  if (!tAt) check(false, "a card title on screen to measure");
  else {
    const tRead = () => p.evaluate(i => {
      const t = document.querySelector('#list .card[data-id="' + CSS.escape(i) + '"] .ctitle'), row = t.parentNode, a = row.querySelector(".cacts");
      const rs = getComputedStyle(row), rr = row.getBoundingClientRect(), gap = parseFloat(rs.columnGap) || 0;
      let end = rr.right - parseFloat(rs.paddingRight);
      for (let n = t.nextElementSibling; n && n !== a; n = n.nextElementSibling) end -= n.getBoundingClientRect().width + gap;
      const rng = document.createRange(); rng.selectNodeContents(t);
      const ink = rng.getBoundingClientRect().right, box = t.getBoundingClientRect().right, ar = a.getBoundingClientRect();
      const cs = getComputedStyle(t);
      return { end, ink, box, gap, aw: ar.width, al: ar.left, shown: getComputedStyle(a).opacity === "1",
        fades: cs.maskImage !== "none" || cs.webkitMaskImage !== "none", h: rr.height };
    }, tAt.id);
    await p.mouse.move(5, tAt.ay); await settle(p, "s161 mouse.move(5, tAt.ay)");
    const rest = await tRead();
    await p.mouse.move(tAt.x, tAt.y); await settle(p, "s162 mouse.move(tAt.x, tAt.y)");
    const hov = await tRead();
    await p.mouse.move(5, tAt.ay); await settle(p, "s163 mouse.move(5, tAt.ay)");
    await p.evaluate(i => document.querySelector('#list .card[data-id="' + CSS.escape(i) + '"] .cacts [data-act=edit]').focus(), tAt.id);
    await settle(p, "s164 evaluate(i => document.querySelector('#list .card[data-id='' + CSS.es...");
    const foc = await tRead();
    await p.evaluate(() => document.activeElement && document.activeElement.blur());
    const atRest = s => s.aw === 0 && !s.shown && s.box >= Math.min(s.ink, s.end) - 0.5 && !(s.fades && s.ink <= s.end + 0.5);
    const receded = s => s.shown && s.aw > 0 && s.box <= s.al - s.gap + 0.5 && (s.ink <= s.box + 0.5 || s.fades);
    const r1 = n => Math.round(n * 10) / 10;
    check(atRest(rest) && receded(hov) && receded(foc) && rest.h === hov.h && rest.h === foc.h,
      "a card's title runs the row while its controls wait, and recedes before them under the pointer and the keyboard ("
      + JSON.stringify([rest, hov, foc].map(s => [r1(s.box), r1(s.ink), r1(s.end), r1(s.al), r1(s.aw), s.shown, s.fades, s.h])) + ")");
  }

  /* The full editor opened from the Library, card-editor.js:584. From the main screen the
     card-to-card arrows walk what is on screen; from the Library they walk that ONE category,
     and hooks.mgCardsIn is what supplies that list. What is read back is the pair of arrows at
     the list's edge: opened on the first card of a category holding two or more, Back must be
     dead and Next must not. */
  const mgNav = await p.evaluate(async () => {
    document.querySelector('[data-act="manage"]').click(); await __smokeSettle(10000, "i83 document.querySelector('[data-act='manage']').click()");
    const cat = [...document.querySelectorAll("#screenHost .mg-cat")].find(c => c.querySelectorAll("[data-edit-card]").length >= 2);
    if (!cat) { closeScreenTab("library"); return { found: false }; }
    const tw = cat.querySelector("[data-toggle]");
    if (tw && tw.getAttribute("aria-expanded") !== "true") { tw.click(); await __smokeSettle(10000, "i84 if (tw && tw.getAttribute('aria-expanded') !== 'true') {..."); }
    const btns = [...cat.querySelectorAll("[data-edit-card]")];
    btns[0].click(); await __smokeSettle(10000, "i85 btns[0].click()");
    const prev = document.getElementById("edPrev"), next = document.getElementById("edNext");
    return { found: true, n: btns.length, up: !!document.getElementById("modalCard").offsetParent,
      prev: prev ? prev.disabled : null, next: next ? next.disabled : null };
  });
  // Escape takes the editor back to the Library's tab, and the tab is closed by its own act.
  await p.keyboard.press("Escape"); await settle(p, "s165 keyboard.press('Escape')");
  await p.evaluate(() => closeScreenTab("library")); await settle(p, "s166 evaluate(() => closeScreenTab('library'))");
  check(mgNav.found && mgNav.up && mgNav.prev === true && mgNav.next === false,
    "the Library's edit opens the card editor walking that category alone (" + JSON.stringify(mgNav) + ")");

  /* The pill strip reordered by hand, and put back by the double-click its own tooltip names.
     Both go through paint.js:109 animateReorder, the only caller of hooks.capturePills: the
     drag reaches it from movePill inside the pointermove swap, the double-click from
     pills-bar.js:117. The shape is the tab drag's, for the same reason - the strip reorders on
     pointer events, so a real pointer is what drives it. */
  const pillOrder = () => p.evaluate(() => [...document.querySelectorAll("#pills .pill[data-k]")].map(x => x.dataset.k).filter(k => k));
  const pillBox = k => p.evaluate(i => { const el = document.querySelector('#pills .pill[data-k="' + CSS.escape(i) + '"]');
    if (!el) return null; const r = el.getBoundingClientRect();
    return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), l: r.left, w: r.width }; }, k);
  const po0 = await pillOrder();
  const dragPill = async (fromK, toK) => {
    const a = await pillBox(fromK), c = await pillBox(toK);
    if (!a || !c) return null;
    await p.mouse.move(a.x, a.y);
    await p.mouse.down();
    /* the drag's own pacing, part of the gesture */
    await p.mouse.move(a.x + 8, a.y, { steps: 2 }); await sleep(120);
    await p.mouse.move(Math.round(c.l + c.w * 0.75), c.y, { steps: 12 }); await sleep(400);
    await p.mouse.up(); await settle(p, "s167 mouse.up()");
    return pillOrder();
  };
  if (po0.length < 5) check(false, "five categories to drag among (" + po0.length + ")");
  else {
    /* TWO PRESSES, NOT ONE PRESS CARRYING A COUNT. p.mouse.click(x, y, {clickCount: 2}) sends a
       single press and release whose count is two, and Chrome raises no dblclick for it at all:
       measured 2026-09-14 with a listener counting the event, 0 fired over two attempts, the
       handler present the whole time, and the order unchanged after each. The whole "reset"
       leg was driving nothing and would have passed on an engine that had no reset. A real
       first click followed by a second raises it, 1 fired, and the order moves. */
    const resetPills = async () => {
      const box = await p.evaluate(() => { const el = document.querySelector("#pills .pill"); const r = el.getBoundingClientRect();
        return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; });
      await p.mouse.move(box.x, box.y);
      await p.mouse.down({ clickCount: 1 }); await p.mouse.up({ clickCount: 1 });
      await p.mouse.down({ clickCount: 2 }); await p.mouse.up({ clickCount: 2 });
      await settle(p, "s168 mouse.down({ clickCount: 2 }); mouse.up({ clickCount: 2 })");
      return pillOrder();
    };
    const d1 = await dragPill(po0[0], po0[2]);
    check(d1 && d1.indexOf(po0[0]) > 0 && d1.length === po0.length
      && d1.slice().sort().join() === po0.slice().sort().join(),
      "a category pill dragged along the strip lands past where it began (0 to " + (d1 && d1.indexOf(po0[0])) + ")");
    /* WHAT IS ASSERTED IS CONVERGENCE, not "the order changed". The reset goes to the catalog's
       own declared order, and a single drag can land on that order by accident - one pill moved
       one place from the head does exactly that here - so "the double-click changed something"
       reads false on a perfectly healthy engine. Two different hand-made orders reset to the
       same place is the property the control actually has: a reset that did nothing fails it,
       because the two hand-made orders differ, and one that shuffled fails it too. */
    const r1 = await resetPills();
    const d2 = await dragPill(po0[1], po0[4]);
    const r2 = await resetPills();
    check(d1 && d2 && d1.join() !== d2.join() && r1.join() === r2.join()
      && r1.slice().sort().join() === po0.slice().sort().join(),
      "and a double-click on All resets two different hand-made orders to the same one ("
      + (d1 && d2 && d1.join() !== d2.join()) + " apart, " + (r1.join() === r2.join()) + " together)");
  }

  /* The header shed, tabs.js:643 and :746. The wordmark leaves the band when the tab strip runs
     out of room, and hooks.shedHolding and hooks.shedAnimate are called only on the frame the
     strip CROSSES that threshold - which is why a run that never narrows the window with tabs
     open never touched either. The window is what a person changes, so the window is what
     changes here; body.strip-tight is the flag the crossing sets, read on the screen.

     420px, and the width is measured rather than picked. The tools left the band for the second
     row, so the strip's reservoir grew by about 216px and the crossing moved with it: with the
     three tabs this block inherits it is loose at 460 and tight at 430, so 420 sits clear of the
     edge on the side that must flip and 1500 is clear of it on the side that must flip back.
     Re-measured by walking 1500, 900, 800, 760, 700, 640, 600, 560, 520, 500, 460, 430, 400 and
     390 with three tabs open. */
  const tight = () => p.evaluate(() => document.body.classList.contains("strip-tight"));
  const tg0 = await tight();
  await sized(p, 420, 950, "the tab strip going tight", 30000);
  const tg1 = await tight();
  await sized(p, 1500, 950, "the tab strip coming back", 30000);
  const tg2 = await tight();
  check(!tg0 && tg1 && !tg2, "narrowing the window with tabs open sheds the wordmark and widening it brings it back ("
    + JSON.stringify([tg0, tg1, tg2]) + ")");
  clean(e, "the routes through the valve");

  /* BOARD 411: THE MENU FROM THE KEYBOARD. Enter and Space act on the focused Menu button
     (2026-11-16: Space presses what Enter presses on a focused button); with no button focused,
     Space still switches between normal and paths mode and back. EVERY PRESS HERE IS A REAL ONE
     through the protocol: a synthesised el.click() says nothing about what a key does, which is
     the whole subject. */
  e = since();
  const menuOpen = () => p.evaluate(() => {
    const m = document.getElementById("settingsMenu");
    return !!m && !m.hidden;
  });
  const menuShut = async () => {
    await p.evaluate(() => { closeSettingsMenu(); });
    await settle(p, "s169 evaluate(() => { closeSettingsMenu(); })");
  };
  await menuShut();
  await p.evaluate(() => document.getElementById("settingsBtn").focus());
  await p.keyboard.press("Enter"); await settle(p, "s170 keyboard.press('Enter')");
  const byEnter = await menuOpen();
  await menuShut();
  const lanesUp = () => p.evaluate(() => document.body.classList.contains("e-lanes"));
  await p.evaluate(() => document.getElementById("settingsBtn").focus());
  await p.keyboard.press("Space"); await settle(p, "s171 keyboard.press('Space')");
  const bySpaceBtn = { menu: await menuOpen(), lanes: await lanesUp() };
  await menuShut();
  await p.evaluate(() => { const a = document.activeElement; if (a && a.blur) a.blur(); });
  await p.keyboard.press("Space"); await settle(p, "s172 keyboard.press('Space')");
  const bySpace = { menu: bySpaceBtn.menu, btnLanes: bySpaceBtn.lanes, lanes: await lanesUp() };
  /* And Space again takes the desk back, so the legs after this one find it in normal mode. */
  await p.keyboard.press("Space"); await settle(p, "s173 keyboard.press('Space')");
  bySpace.back = !(await lanesUp());
  if (await menuOpen()) await menuShut();
  check(byEnter && bySpace.menu && !bySpace.btnLanes && bySpace.lanes && bySpace.back,
    "411 Enter and Space act on the Menu button the keyboard is on instead of copying or switching views,"
    + " and with no button focused Space still switches to the lanes and back again (Enter " + byEnter
    + ", Space " + JSON.stringify(bySpace) + ")");
  /* From the search box, which is where the caret spends the day and where a menu key has to
     work or it is not a menu key. */
  await p.evaluate(() => document.getElementById("intent").focus());
  await p.keyboard.press("F10"); await settle(p, "s174 keyboard.press('F10')");
  const byF10 = await menuOpen();
  await menuShut();
  await p.evaluate(() => document.body.click());
  await p.keyboard.press("F10"); await settle(p, "s175 keyboard.press('F10')");
  const byF10Anywhere = await menuOpen();
  await menuShut();
  check(byF10 && byF10Anywhere,
    "411b F10 opens the Menu from the search box and with nothing focused (" + byF10 + ", "
    + byF10Anywhere + ")");
  /* THE CONTROL. Only Enter and Space moved: an ordinary printable key still leaves a focused
     button and lands in the search box, which is the behaviour the two are carved out of. */
  await p.evaluate(() => { const i = document.getElementById("intent"); i.value = "";
    i.dispatchEvent(new Event("input", { bubbles: true })); });
  await settle(p, "s176 i.dispatchEvent(new Event('input', { bubbles: true })); })");
  await p.evaluate(() => document.getElementById("settingsBtn").focus());
  await p.keyboard.press("z"); await settle(p, "s177 keyboard.press('z')");
  const sunk = await p.evaluate(() => ({
    v: document.getElementById("intent").value,
    focused: document.activeElement ? document.activeElement.id : null,
    open: !document.getElementById("settingsMenu").hidden }));
  await p.evaluate(() => { const i = document.getElementById("intent"); i.value = "";
    i.dispatchEvent(new Event("input", { bubbles: true })); });
  await settle(p, "s178 i.dispatchEvent(new Event('input', { bubbles: true })); })");
  check(sunk.v === "z" && sunk.focused === "intent" && !sunk.open,
    "411c control: an ordinary printable key still leaves the focused button for the search box,"
    + " so Enter and Space are carved out rather than the sink switched off: " + JSON.stringify(sunk));
  clean(e, "the Menu from the keyboard");

  /* BOARD 369: THE LADDER'S LAST RUNG. Escape sheds one thing per press, and once there is
     nothing left to shed the only thing still standing between a person and the beginning is how
     far down the cards they are. Driven through the door a person uses - real key presses into
     the page - and read back off the scroller's own scrollTop, never off a module's opinion.
     Placed last of the main walk because the deepest rung closes every tab. */
  e = since();
  const scrollNow = () => p.evaluate(() => {
    const el = document.getElementById("pageScroll");
    return el ? { top: Math.round(el.scrollTop), max: Math.round(el.scrollHeight - el.clientHeight) } : null;
  });
  const scrollDown = () => p.evaluate(() => {
    const el = document.getElementById("pageScroll");
    if (el) el.scrollTop = el.scrollHeight;            // clamps to the bottom
  });
  await scrollDown(); await settle(p, "s179 scrollDown()");
  const sc0 = await scrollNow();
  /* THE CONTROL, and it is a real press of a key the ladder does not own. Without it "it went to
     zero" says nothing about Escape: a list that re-rendered, or a reading taken at the wrong
     moment, would answer zero for reasons of its own. */
  await p.keyboard.press("F9"); await sleep(700); /* the window in which the cards must NOT move: an absence, kept */
  const sc1 = await scrollNow();
  check(!!sc0 && sc0.top > 0 && !!sc1 && sc1.top === sc0.top,
    "369 control: the cards scroll to " + (sc0 && sc0.top) + " of " + (sc0 && sc0.max)
    + " and a press of a key the ladder does not own leaves them exactly there ("
    + (sc1 && sc1.top) + ")");
  /* A query first, so the press that clears it is NOT the last rung and the view must survive it.
     This is what "the LAST step scrolls" means as a measurement rather than a description. */
  await p.evaluate(() => document.querySelector("#intent").focus());
  await p.keyboard.type("refund", { delay: 10 }); await settle(p, "s181 keyboard.type('refund', { delay: 10 })");
  await scrollDown(); await settle(p, "s182 scrollDown()");
  await p.keyboard.press("Escape"); await settle(p, "s183 keyboard.press('Escape')");
  const sc2 = await p.evaluate(() => {
    const el = document.getElementById("pageScroll");
    return { v: document.querySelector("#intent").value, top: Math.round((el && el.scrollTop) || 0) };
  });
  check(sc2.v === "" && sc2.top > 0,
    "369a the rung that sheds the query is not the last one: the query is gone (" + JSON.stringify(sc2.v)
    + ") and the view is still at " + sc2.top);
  /* Held. Six presses is past the deepest rung - the query, the intents, the tab wipe's asking
     press and the wipe itself - so the ladder is empty well before the last of them. */
  for (let i = 0; i < 6; i++) { await p.keyboard.press("Escape"); await settle(p, "s184 for (let i = 0; i < 6; i++) { keyboard.press('Escape')"); }
  const sc3 = await scrollNow();
  check(!!sc3 && sc3.top === 0,
    "369b and a held Escape ends at the very top of the cards, scrollTop " + (sc3 && sc3.top)
    + " of a scrollable " + (sc3 && sc3.max));
  clean(e, "the escape ladder's last rung");

  /* THE SAMPLE COMES IN THROUGH LOAD, as any file does: the empty desk draws no button of its own for
     it. The host's dialog is the route, stood in for the one press (tests/catalog-host.js), and the
     shipped document is the file chosen; an empty desk loads it at once. MOVED: Was: the page's
     plain file input, the browser's picker taken away so that Chrome fell to it. */
  const SAMPLE_EC = path.join(E.ROOT, E.TREE_FILE.sampleEc);
  const loadSample = async q => {
    await CH.onPage(q, { picks: [{ name: path.basename(SAMPLE_EC), text: fs.readFileSync(SAMPLE_EC, "utf8") }] });
    const nav = q.waitForNavigation({ waitUntil: "load", timeout: 4000 }).then(() => true, () => false);
    await q.click("#emptyLoad");
    const moved = await nav;
    await q.waitForFunction(() => document.querySelectorAll("#list .card[data-id]").length > 0, { timeout: 20000 }).catch(() => {});
    if (!moved) await CH.offPage(q);
    return !moved;
  };

  /* The public first run: a folder holding only the engine, with nothing handed over, as the README has a
     stranger start. The boot above never takes that path while the real catalog is beside this
     file, and a fresh context is what keeps the adopted catalog's storage out of it. */
  e = since();
  const pub = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-public-"));
  let ctx;
  /* Every step names itself, because this leg threw "Attempted to use detached Frame" once in
     three runs on 2026-09-14 and the log said only that: one line, no stack, no step, and the
     section's remaining checks silently not run. A flake nobody can place is a flake nobody can
     fix. */
  let at = "the start";
  const step = s => { at = s; };
  try {
    fs.copyFileSync(RUN.page, path.join(pub, "etiuda.html"));
    step("making the public context");
    ctx = b.createBrowserContext ? await b.createBrowserContext() : await b.createIncognitoBrowserContext();
    const q = await ctx.newPage();
    await hookInstall(q);
    await q.setViewport({ width: 1500, height: 950 });
    q.on("dialog", d => d.accept());
    q.on("pageerror", x => errs.push("pageerror: " + String(x.message || x)));
    q.on("console", m => { if (m.type() === "error" && !/ERR_FILE_NOT_FOUND/.test(m.text())) errs.push("console: " + m.text().slice(0, 160)); });
    const missing = [];
    q.on("requestfailed", r => missing.push(r.url().split("/").pop()));
    step("loading the public copy");
    await seatPage(q);
    await q.goto("file:///" + path.join(pub, "etiuda.html").replace(/\\/g, "/"), { waitUntil: "load", timeout: 90000 });
    await require("./launch-wait.js").waitLaunchGone(q, { who: "tests/smoke.js public first run" });
    await settle(q, "s185 require('./launch-wait.js').waitLaunchGone(q, { who: 'tests/smoke.js...");
    const offer = await q.evaluate(() => ({ cards: document.querySelectorAll(".card").length, real: typeof E_CATALOG !== "undefined",
      load: !!document.getElementById("emptyLoad"),
      btn: ((document.querySelector("#emptySample") || {}).textContent || "").trim() }));
    /* BOARD 344: the Import button beside the sample one, render.js:128, the only route in src/
       to hooks.importCatalogHere - and it is pressed HERE, on the empty screen, because that is
       the only screen that draws it. The host's dialog is stood in for and closed unanswered, the
       cancel the engine documents, which it acts on by doing nothing: the whole route runs, the
       desk is left as it was, and that is what is read back. MOVED: Was: the browser's picker,
       stubbed to reject with an AbortError that importCatalogPicked's catch read the same way. */
    step("the empty screen's Import, with the host's dialog closed");
    await CH.onPage(q, { picks: [] });
    const imp = await q.evaluate(async () => {
      const btn = document.getElementById("emptyLoad");
      if (btn) btn.click();
      await __smokeSettle(10000, "i86 if (btn) btn.click()");
      return { btn: !!btn, asked: window.__catalogHost.picks, cards: document.querySelectorAll(".card").length };
    });
    await CH.offPage(q);
    check(imp.btn && imp.cards === 0 && imp.asked === 1,
      "the empty screen's Import runs its own route and a dialog closed unanswered leaves the desk empty (" + JSON.stringify(imp) + ")");
    /* quiet-3: the empty rail says one line rather than standing bare beside the drawn empty
       desk. Lines are counted as the distinct tops of the text's own rects, not guessed from a
       height, at the rail's width now and at the narrowest the rail allows. */
    step("the empty rail's one line");
    const railLine = await q.evaluate(async () => {
      const read = () => { const box = document.getElementById("intentRailList"), el = box && box.querySelector(".rail-empty");
        if (!el) return { kids: box ? box.children.length : -1, lines: 0 };
        const r = document.createRange(); r.selectNodeContents(el);
        return { kids: box.children.length, items: box.querySelectorAll(".rail-item").length,
                 lines: new Set([...r.getClientRects()].map(x => Math.round(x.top))).size, text: el.textContent.length }; };
      const now = read();
      document.documentElement.style.setProperty("--rail-max", "200px"); dispatchEvent(new Event("resize")); await __smokeSettle(10000, "i87 document.documentElement.style.setProperty('--rail-max',...");
      const narrow = read();
      document.documentElement.style.removeProperty("--rail-max"); dispatchEvent(new Event("resize")); await __smokeSettle(10000, "i88 document.documentElement.style.removeProperty('--rail-max...");
      return { now, narrow };
    });
    check([railLine.now, railLine.narrow].every(x => x.kids === 1 && x.items === 0 && x.lines === 1 && x.text > 0),
      "quiet-3 the empty rail holds exactly one line of its own, at its width and at the narrowest (" + JSON.stringify(railLine) + ")");
    /* quiet-9, motion-10, pixels-20: on the empty desk, where the footer is on screen. A refusal
       wears its own ground and glyph, stands clear of the footer and rests with no transform; a
       second toast over it dips out (the lowest opacity sampled each frame) before its words. */
    step("the toast on the empty desk");
    const toasts = await q.evaluate(async () => {
      const el = document.getElementById("toast"), f = document.querySelector("footer");
      toastRefusal("invented.ec could not be read.");
      await __smokeSettle(10000, "i89 toastRefusal('invented.ec could not be read.')");
      const a = el.getBoundingClientRect(), b = f.getBoundingClientRect(), cs = getComputedStyle(el);
      const first = { refusal: el.classList.contains("refusal"), glyph: !!el.querySelector("svg"), ground: cs.backgroundColor,
        transform: cs.transform, clear: a.bottom <= b.top || a.top >= b.bottom || a.right <= b.left || a.left >= b.right };
      const op = [], t0 = performance.now();
      toast("An invented second message");
      await new Promise(res => { (function tick() { op.push(+getComputedStyle(el).opacity); if (performance.now() - t0 < 300) requestAnimationFrame(tick); else res(); })(); });
      const second = { dip: Math.min(...op), words: el.textContent === "An invented second message", refusal: el.classList.contains("refusal") };
      el.classList.remove("show");
      return { first, second };
    });
    check(toasts.first.refusal && toasts.first.glyph && toasts.first.ground === "rgb(194, 65, 12)" && toasts.first.transform === "none"
          && toasts.first.clear && toasts.second.dip < 0.2 && toasts.second.words && !toasts.second.refusal,
      "quiet-9 a refusal toast has its own ground and glyph, clears the footer and rests untransformed, and a toast over it dips before its words ("
      + JSON.stringify(toasts) + ")");
    /* ADOPTING THE SAMPLE RELOADS THE DOCUMENT - catalog-file.js ends on location.reload(),
       because a catalog arrives on a clean desk and the per-tab state has to go with it. The old
       shape here clicked through an evaluate and then went on driving whatever frame it had,
       which is a race against a navigation the instrument never mentioned. It is now waited for,
       and the wait is a check: the reload is the behaviour board 356 was about. */
    /* THE TOUR ASKS FOR A CATALOG ON THE EMPTY DESK and carries on past the load: its second step
       rings the empty desk's own Load button with its Next held back, and the reload a load ends in brings
       the tour back at the step after it. */
    step("the tour's load step on the empty desk");
    const loadStep = await q.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      for (let i = 0; i < 300 && document.getElementById("tourRoot").hidden; i++) await wait(100);
      const next = document.getElementById("tourNext");
      if (next) next.click();
      await __smokeSettle(10000, "i90 if (next) next.click()");
      const ring = document.getElementById("tourHole").getBoundingClientRect(), btn = document.getElementById("emptyLoad");
      const b = btn ? btn.getBoundingClientRect() : null;
      return { at: sessionStorage.getItem("eTourAt"), nextHeld: !!next && !next.hidden && next.disabled,
               rings: !!b && ring.left <= b.left && ring.right >= b.right && ring.top <= b.top && ring.bottom >= b.bottom };
    });
    step("loading the sample through Load, in place");
    const inPlace = await loadSample(q);
    const resumed = await q.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      for (let i = 0; i < 300 && document.getElementById("tourRoot").hidden; i++) await wait(100);
      return { up: !document.getElementById("tourRoot").hidden, at: sessionStorage.getItem("eTourAt") };
    });
    check(loadStep.at === "load" && loadStep.nextHeld && loadStep.rings && resumed.up && resumed.at === "pax",
      "on the empty desk the tour's second step rings the Load button and waits with its Next greyed out, and the load"
      + " takes the tour on to the step after it: " + JSON.stringify({ loadStep, resumed }));
    check(inPlace, "accepting the sample loads it in place, with no document loaded to do it");
    const rest = await q.evaluate(() => document.documentElement.className);
    check(!/e-arriv|e-veiled|e-leaving/.test(rest),
      "quiet-13 a load in place arrives under no cover: nothing is marked as arriving or veiled (" + JSON.stringify(rest) + ")");
    /* pixels-3, in the dark theme: white words on a selected pill and on a primary button stand at
       4.5:1 or better (WCAG's luminance ratio from the computed colours). */
    step("white on the fill");
    await q.evaluate(() => { document.documentElement.dataset.theme = "dark"; offerUndo("Invented act", () => {}); });
    await settle(q, "s186 evaluate(() => { document.documentElement.dataset.theme = 'dark'; off...");
    const onAccent = await q.evaluate(() => {
      const lum = c => { const m = c.match(/[0-9.]+/g).slice(0, 3).map(v => +v / 255).map(v => v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
        return 0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]; };
      const ratio = el => { if (!el) return 0; const cs = getComputedStyle(el), a = lum(cs.backgroundColor), b = lum(cs.color);
        return +((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)).toFixed(2); };
      return { pill: ratio(document.querySelector("#pills .pill.on")), primary: ratio(document.getElementById("eUndoBtn")) };
    });
    await q.evaluate(() => { const u = document.getElementById("eUndo");
      if (u) u.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
    check(onAccent.pill >= 4.5 && onAccent.primary >= 4.5,
      "pixels-3 white on the selected pill and on a primary button reads at 4.5:1 or better in dark (" + JSON.stringify(onAccent) + ")");
    step("waiting for the sample's cards");
    await q.waitForFunction(() => document.querySelectorAll(".card").length > 0, { timeout: 20000 }).catch(() => {});
    await settle(q, "s187 waitForFunction(() => document.querySelectorAll('.card').length > 0,...");
    step("dismissing the tour");
    for (let i = 0; i < 3; i++) { const hit = await q.evaluate(() => { const el = [...document.querySelectorAll("button")].filter(x => x.offsetWidth > 0).find(x => /skip|not now|close|pomi/i.test(x.textContent));
      if (el) { el.click(); return true; } return false; }); if (!hit) break; await settle(q, "s188 if (el) { el.click(); return true; } return false; }); if (!hit) break"); }
    step("reading the loaded sample back");
    const got = await q.evaluate(() => ({ cards: document.querySelectorAll(".card").length, rows: document.querySelectorAll("#intentRailList .rail-item").length, pills: document.querySelectorAll("#pills .pill").length,
      bar: ((document.querySelector("#catNow .cn-name:not([hidden])") || {}).textContent || "") }));
    /* MOVED: no sample script is laid beside the page any more, so that half is gone. Was: "with no deployment catalog
       and the old sample script beside the engine, the page reads no sample and the empty screen offers Load and no
       sample button". */
    check(!offer.real && offer.cards === 0 && offer.load && offer.btn === "",
      "with no catalog handed over, the page holds no cards and the empty screen offers Load and no sample button (" + JSON.stringify(offer) + ")");
    check(got.cards > 0 && got.rows > 0 && got.pills > 0 && got.bar === path.basename(SAMPLE_EC),
      "the sample loads: " + got.cards + " cards, " + got.rows + " intents, " + got.pills + " pills, and the top bar names its file "
      + JSON.stringify(got.bar));
    /* THE ROLE WHEEL WAITS on the sample until a reply naming somebody of the team is copied, and
       comes out with one line then; the main desk above, a team's, has driven it from the start. */
    step("the role wheel on the sample");
    const wheel = await q.evaluate(async () => {
      const shown = () => { const d = document.getElementById("roleDrum"); return !!d && d.offsetWidth > 0; };
      const before = shown();
      withAgentName("Odpowie {ROLE}.", () => {});
      await __smokeSettle(10000, "i91 withAgentName('Odpowie {ROLE}.', () => {})");
      return { before, after: shown(), seen: lsGet("eRoleSeen"), said: document.getElementById("toast").classList.contains("show") };
    });
    check(!wheel.before && wheel.after && wheel.seen === "1" && wheel.said,
      "the role wheel is out of sight on the sample until a reply naming somebody is copied, then comes out with one line ("
      + JSON.stringify(wheel) + ")");
    /* quiet-12: the offer names the catalog folder as the empty desk does, short, the full path on
       hover and the link that opens it. A stub host for the one call, taken away after it. */
    step("the offer's folder");
    const offerDir = await q.evaluate(async () => {
      const dir = ["C:", "Users", "Invented Person", "Documents", "Etiuda"].join(String.fromCharCode(92));
      let opened = 0;
      const wasHost = window.E_HOST;
      window.E_HOST = { catalogFolder: dir, catalogIn: dir, catalogFile: "invented.ec", openCatalogFolder() { opened++; return true; },
        signinState: wasHost && wasHost.signinState };
      try {
        const c = JSON.parse(JSON.stringify(storedCatalog())); c.id = "invented-other";
        eOfferCatalog(c, "invented.ec", dir, true, true);
        await __smokeSettle(10000, "i92 eOfferCatalog(c, 'invented.ec', dir, true, true)");
        const w = document.getElementById("eCatalogOffer"), codes = w ? [...w.querySelectorAll(".ec-sub code")] : [];
        const f = codes[codes.length - 1];
        if (!f) return { found: false };
        f.click();
        const r = document.createRange(); r.selectNodeContents(f);
        const got = { found: true, short: f.textContent === "Documents" + String.fromCharCode(92) + "Etiuda", full: f.title === dir,
          lines: new Set([...r.getClientRects()].map(x => Math.round(x.top))).size, cursor: getComputedStyle(f).cursor, opened };
        w.remove();
        return got;
      } finally { if (wasHost) window.E_HOST = wasHost; else delete window.E_HOST; }
    });
    check(offerDir.found && offerDir.short && offerDir.full && offerDir.lines === 1 && offerDir.cursor === "default" && offerDir.opened === 1,
      "quiet-12 the catalog offer names its folder short on one line, the full path on hover, and opens it under the arrow ("
      + JSON.stringify(offerDir) + ")");
    check(missing.every(m => /^etiuda-catalog\.js/.test(m)), "nothing looked for and missing but the deployment catalog (" + [...new Set(missing)].join(", ") + ")");
  } catch (x) {
    const where = String((x && x.stack || "").split(String.fromCharCode(10))[1] || "").trim();
    check(false, "the public first run could not run, at " + at + ": " + (x && x.message || x)
      + (where ? " | " + where : ""));
  }
  finally { await hookDrain(ctx, "the public first run"); if (ctx) await ctx.close().catch(() => {}); fs.rmSync(pub, { recursive: true, force: true }); }
  clean(e, "the public first run");

  /* ---- THE FIRST AFTERNOON'S BUG HUNT, the drives that want a desk of their own --------------
     Each drive in a fresh context of its own over a folder holding the engine, the public first
     run's shape; a context given `done` starts with the tour already seen. */
  e = since();
  const hunt = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-hunt-"));
  const huntCtx = [];
  let huntAt = "the start";
  fs.copyFileSync(RUN.page, path.join(hunt, "etiuda.html"));
  const huntUrl = dir => "file:///" + path.join(dir, "etiuda.html").replace(/\\/g, "/");
  const huntPage = async (dir, done, pre) => {
    const c = b.createBrowserContext ? await b.createBrowserContext() : await b.createIncognitoBrowserContext();
    huntCtx.push(c);
    const q = await c.newPage();
    await hookInstall(q);
    await q.setViewport({ width: 1500, height: 950 });
    q.on("dialog", d => d.accept());
    q.on("pageerror", x => errs.push("pageerror: " + String(x.message || x)));
    if (done) await q.evaluateOnNewDocument(() => { try { localStorage.setItem("eTourDone_v3", "1"); localStorage.setItem("eTourInvite_v3", "1"); localStorage.setItem("eFirstSigninSeen", "1"); } catch (x) {} });
    if (pre) await pre(q);
    await seatPage(q);
    await q.goto(huntUrl(dir), { waitUntil: "load", timeout: 90000 });
    await require("./launch-wait.js").waitLaunchGone(q, { who: "tests/smoke.js huntPage" });
    return q;
  };
  const upFor = (q, fn, ms) => q.waitForFunction(fn, { timeout: ms || 20000, polling: 100 }).then(() => true, () => false);
  try {
    /* first-light: THE FIRST RUN'S TOUR WAITS FOR THE LOGO TO LAND. Maxim, 2026-09-27 23:28: the logo forms
       as smoothly on the very first launch as later, "the first impression is the most important one";
       and the tour's first bubble comes once it has landed (tour.js, maybeStartTour: 200 ms after the
       landing and never before 1300 ms). The empty desk's mark is the launch's drawing since board 952,
       and a dialog no longer starts it again, so this reads the landing itself, through the page's own
       whenLaunchLanded asked as the canvas arrives, and the tour must come up at least 190 ms after it.
       The lab leg that tells a tour waiting for the landing from one on the floor alone is test.js 952f.
       Timed inside the page, by a MutationObserver installed before the document exists. */
    huntAt = "first-light";
    const qf = await huntPage(hunt, false, q => q.evaluateOnNewDocument(() => {
      const c = window.__firstLight = { mark: -1, landed: -1, tour: -1, err: "" };
      new MutationObserver(() => {
        const now = performance.now();
        if (c.mark < 0 && document.querySelector(".e-launch-veil>canvas.e-opening")) {
          c.mark = now;
          try { whenLaunchLanded(() => { c.landed = performance.now(); }); } catch (x) { c.err = String(x && x.message || x); }
        }
        const r = document.getElementById("tourRoot");
        if (c.tour < 0 && r && !r.hidden) c.tour = now;
      }).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] });
    }));
    const lit = await upFor(qf, () => !!window.__firstLight && window.__firstLight.tour >= 0, 12000);
    const fl = await qf.evaluate(() => Object.assign({}, window.__firstLight));
    const litAfter = fl.landed >= 0 && fl.tour >= 0 ? Math.round(fl.tour - fl.landed) : -1;
    check(lit && fl.mark >= 0 && litAfter >= 190,
      "first-light the first run's tour waits for the logo to land: it comes up " + litAfter + " ms after the empty desk's mark"
      + " has landed (the breath is 200)" + (fl.err ? " - " + fl.err : ""));

    /* flow-2: A NAME TYPED IN THE TOUR'S FIRST STEP IS KEPT whichever way the step is left: a
       catalog loaded through the empty desk's Load beside it, Skip, or a reload. */
    const kept = {};
    for (const route of ["load", "skip", "reload"]) {
      huntAt = "flow-2 by " + route;
      const q = await huntPage(hunt, false);
      const up = await upFor(q, () => !!document.querySelector("#tourName") && !!document.getElementById("emptyLoad"));
      if (up) {
        await q.type("#tourName", "Invented Agent"); await settle(q, "s189 type('#tourName', 'Invented Agent')");
        if (route === "load") await loadSample(q);
        else if (route === "skip") await q.click("#tourSkip");
        else await q.reload({ waitUntil: "load" });
        await settle(q, "s190 else reload({ waitUntil: 'load' })");
      }
      kept[route] = up && await q.evaluate(() => lsGet("eAgent") === "Invented Agent" && lsGet("eNameAsked") === "1");
    }
    check(kept.load && kept.skip && kept.reload,
      "flow-2 a name typed into the tour's first step is kept when the step is left by loading a catalog through Load, by Skip"
      + " and by a reload: " + JSON.stringify(kept));

    /* flow-1: THE NAME QUESTION AT THE TOUR'S CARDS STEP stands in front of the tour, which steps
       back behind it and comes forward again once it is answered. The name is left empty so the
       first signed copy asks; the block pressed is the first that signs. */
    huntAt = "flow-1";
    const q1 = await huntPage(hunt, false);
    await upFor(q1, () => !!document.querySelector("#tourName") && !!document.getElementById("emptyLoad"));
    await q1.click("#tourNext"); await settle(q1, "s191 click('#tourNext')");
    await loadSample(q1);
    await upFor(q1, () => document.querySelectorAll("#list .card").length > 0 && !document.getElementById("tourRoot").hidden);
    /* The steps before Cards are walked by the rows of tests/tour-walk.js, which press their Next. */
    const walked1 = [];
    for (let i = 0; i < 4; i++) {
      const id = await TW.at(q1);
      if (!id || id === "cards") break;
      const r = await TW.walkStep(q1, id, { loaded: true });
      walked1.push(r.id + ">" + r.to);
      if (r.to !== r.want) break;
    }
    await settle(q1, "s192 the tour walked to Cards");
    const blk = await q1.evaluate(() => {
      const el = [...document.querySelectorAll("#list .card[data-id] .txt[data-v]")].find(x => {
        const c = x.closest(".card[data-id]"), m = c && findCard(c.dataset.id);
        return !!m && /{(AGENT|INIT)}/.test(parts(m, cardLang(m))[+x.dataset.v] || ""); });
      if (!el) return null;
      const r = el.getBoundingClientRect(), x = Math.round(r.left + Math.min(40, r.width / 2)), y = Math.round(r.top + Math.min(12, r.height / 2));
      const top = document.elementFromPoint(x, y);
      return { x, y, free: !!top && el.contains(top), at: sessionStorage.getItem("eTourAt") };
    });
    let ask = { up: false };
    if (blk && blk.free) {
      await q1.mouse.click(blk.x, blk.y); await settle(q1, "s193 mouse.click(blk.x, blk.y)");
      ask = await q1.evaluate(() => {
        const box = document.getElementById("eAgentAsk");
        if (!box) return { up: false };
        const hit = id => { const el = document.getElementById(id); if (!el) return false; const r = el.getBoundingClientRect();
          const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!top && box.contains(top); };
        return { up: true, title: hit("eAgentTitle"), field: hit("eAgentInp"), yes: hit("eAgentYes"), no: hit("eAgentNo"),
                 behind: document.getElementById("tourRoot").classList.contains("behind") };
      });
      if (ask.up) { await q1.click("#eAgentNo"); await settle(q1, "s194 if (ask.up) { click('#eAgentNo')"); }
    }
    const back = await q1.evaluate(() => ({ gone: !document.getElementById("eAgentAsk"), tour: !document.getElementById("tourRoot").hidden,
      forward: !document.getElementById("tourRoot").classList.contains("behind") }));
    check(!!blk && blk.free && blk.at === "cards" && ask.up && ask.title && ask.field && ask.yes && ask.no && ask.behind
          && back.gone && back.tour && back.forward,
      "flow-1 at the tour's Cards step the name question opens in front of the tour, every part of it reachable, and"
      + " the tour comes forward again once it is answered: " + JSON.stringify({ walked1, blk, ask, back }));

    /* data-2: THE SAMPLE LOADED AGAIN KEEPS WHAT AN EJECT KEPT. The sample loaded, one card's title
       edited and saved, another starred, the catalog ejected, and the sample taken up again through
       the empty desk's Load: the edit and the star stay in the sample's own layer while it is out,
       out of view on the empty desk, and are back in view with it. */
    huntAt = "data-2";
    const q2 = await huntPage(hunt, true);
    await upFor(q2, () => !!document.getElementById("emptyLoad"));
    await loadSample(q2);
    await upFor(q2, () => document.querySelectorAll("#list .card[data-id]").length > 3);
    const made = await q2.evaluate(async () => {
      const ids = [...document.querySelectorAll("#list .card[data-id]")].map(c => c.getAttribute("data-id"));
      openCardEditor(ids[0]); await __smokeSettle(10000, "i93 openCardEditor(ids[0])");
      const title = document.querySelector('#modalCard input[id^="me_t_"]');
      if (title) { title.value = title.value + " probe"; title.dispatchEvent(new Event("input", { bubbles: true })); }
      const save = document.getElementById("meSave"); if (save) save.click(); await __smokeSettle(10000, "i94 const save = document.getElementById('meSave'); if (save)...");
      if (typeof closeModal === "function" && !document.getElementById("modal").hidden) closeModal();
      toggleFavourite(ids[2]); await __smokeSettle(10000, "i95 toggleFavourite(ids[2])");
      return { edited: ids[0], starred: ids[2] };
    });
    const orbit = await q2.evaluate(() => eLayer());
    const layer = (q, m) => q.evaluate((m, ns) => { const k = JSON.parse(lsGet(ns + "Pack") || "{}");
      return { edit: !!(k.overrides || {})[m.edited], star: (k.favourites || []).indexOf(m.starred) > -1,
               inView: !!document.querySelector('#list .card[data-id="' + CSS.escape(m.edited) + '"]') }; }, m, orbit);
    const before = await layer(q2, made);
    /* Eject happens at once and in place with its Undo standing (Maxim, 2026-09-27 23:28 and
       2026-09-28 23:41): no confirm, no reload, the empty desk under the Undo bubble. The bubble is
       then put away by its own Escape, not answered, so the Load below is the only way back. */
    const ejNav = q2.waitForNavigation({ waitUntil: "load", timeout: 4000 }).then(() => true, () => false);
    // What stands is read as the Clear local memory leg reads it.
    const ejAsked = await q2.evaluate(() => { const standing = () => [...document.querySelectorAll(".modal:not([hidden]), .bub-ask, [role=alertdialog]")].filter(n => n.id !== "eUndo" && !n.closest(".e-gone")).map(n => n.id || n.className).sort().join("|");
      const was = standing(); ejectCatalog(); return standing() !== was; }).catch(() => true);
    const ejReload = await ejNav;
    const [ejEmpty, ejUndo] = await Promise.all([upFor(q2, () => !!document.getElementById("emptyLoad")),
      upFor(q2, () => !!document.getElementById("eUndoBtn"), 30000)]);
    const eject = { asked: ejAsked, reload: ejReload, empty: ejEmpty, undo: ejUndo };
    await q2.evaluate(() => { const u = document.getElementById("eUndo");
      if (u) u.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
    await settle(q2, "s195 if (u) u.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape',...");
    const ejected = await layer(q2, made);
    await loadSample(q2);
    await upFor(q2, () => document.querySelectorAll("#list .card[data-id]").length > 3);
    const again = await layer(q2, made);
    check(before.edit && before.star && before.inView && ejected.edit && ejected.star && !ejected.inView
          && again.edit && again.star && again.inView && !eject.asked && !eject.reload && eject.empty && eject.undo,
      "data-2 the sample loaded again through Load brings back the edit and the star, kept in its own layer while it was out"
      + " and out of view on the empty desk (ejected at once, in place, with no confirm and an Undo offered): "
      + JSON.stringify({ before, eject, ejected, again }));

    /* flow-3: THE SAMPLE NEVER ASKS TO REPLACE A CATALOG THE PERSON CHOSE. A desk holding an invented
       catalog finds the sample beside it at the next launch, as the shell hands it over when the
       chosen file lives elsewhere, and no offer rises; the control is another catalog found there
       instead, which is offered. */
    huntAt = "flow-3";
    const f3 = path.join(hunt, "f3");
    fs.mkdirSync(f3);
    fs.copyFileSync(RUN.page, path.join(f3, "etiuda.html"));
    const chosen = Object.assign(JSON.parse(JSON.stringify(sampleData)), { id: "hunt-chosen", name: "Invented Chosen" });
    delete chosen.sample; delete chosen.hash;
    const q3 = await huntPage(f3, true, q => E.seedCatalog(q, asDoc(chosen)));
    await upFor(q3, () => !!document.getElementById("ecYes"));
    await q3.click("#ecYes");
    await upFor(q3, () => document.querySelectorAll("#list .card[data-id]").length > 3);
    const sampleSib = Object.assign(JSON.parse(JSON.stringify(sampleData)), { sample: true });
    await E.seedCatalog(q3, asDoc(sampleSib));
    await q3.reload({ waitUntil: "load" });
    await upFor(q3, () => document.querySelectorAll("#list .card[data-id]").length > 3);
    const sampleOffered = await upFor(q3, () => !!document.getElementById("eCatalogOffer"), 4000);
    const other = Object.assign(JSON.parse(JSON.stringify(sampleData)), { id: "hunt-other", name: "Invented Other" });
    delete other.sample; delete other.hash;
    await E.seedCatalog(q3, asDoc(other));
    await q3.reload({ waitUntil: "load" });
    await upFor(q3, () => document.querySelectorAll("#list .card[data-id]").length > 3);
    const otherOffered = await upFor(q3, () => !!document.getElementById("eCatalogOffer"), 30000);
    check(!sampleOffered && otherOffered,
      "flow-3 the sample found beside a desk holding a chosen catalog is not offered over it, and another catalog found"
      + " there is: " + JSON.stringify({ sampleOffered, otherOffered }));
  } catch (x) {
    const where = String((x && x.stack || "").split(String.fromCharCode(10))[1] || "").trim();
    check(false, "the bug hunt's drives could not run, at " + huntAt + ": " + (x && x.message || x) + (where ? " | " + where : ""));
  }
  finally {
    for (const c of huntCtx) { await hookDrain(c, "the bug hunt"); await c.close().catch(() => {}); }
    fs.rmSync(hunt, { recursive: true, force: true });
  }
  clean(e, "the bug hunt's drives");

  /* ---- THE SYSTEM'S LANGUAGE (the first afternoon) ------------------------------------------
     The interface's language where nothing is stored: a browser saying Polish first gets a Polish
     interface and a first chat in Polish, and one saying English gets English. */
  e = since();
  let prAt = "the system's language";
  try {
    const bySystem = async list => {
      const c = b.createBrowserContext ? await b.createBrowserContext() : await b.createIncognitoBrowserContext();
      try {
        const s = await c.newPage();
        await watchTimers(s);
        await s.setViewport({ width: 1400, height: 900 });
        await s.evaluateOnNewDocument(l => {
          Object.defineProperty(Navigator.prototype, "languages", { get: () => l, configurable: true });
          Object.defineProperty(Navigator.prototype, "language", { get: () => l[0], configurable: true });
        }, list);
        await seatPage(s);
        await RUN.seed(s);
        await s.goto(RUN.url, { waitUntil: "load", timeout: 60000 });
        await require("./launch-wait.js").waitLaunchGone(s, { who: "tests/smoke.js bySystem" });
        await settle(s, "s196 require('./launch-wait.js').waitLaunchGone(s, { who: 'tests/smoke.js...");
        return await s.evaluate(() => ({ ui: document.documentElement.lang, reply: lang, langs: CONTENT_LANGS.join(","),
          menu: ((document.querySelector('#settingsMenu [data-act="settings"]') || {}).textContent || "").trim() }));
      } finally { await c.close().catch(() => {}); }
    };
    const pl = await bySystem(["pl-PL", "pl", "en"]), en = await bySystem(["en-US", "en"]);
    check(pl.ui === "pl" && /Ustawienia/.test(pl.menu) && (pl.langs.split(",").indexOf("pl") < 0 || pl.reply === "pl")
      && en.ui === "en" && /Settings/.test(en.menu) && (en.langs.split(",").indexOf("en") < 0 || en.reply === "en"),
      "with nothing stored the interface and the first chat follow the browser's language, Polish for a Polish one and English for an English one ("
      + JSON.stringify({ pl, en }) + ")");
  } catch (x) {
    check(false, "the system's language could not run, at " + prAt + ": " + (x && x.message || x));
  }
  clean(e, "the system's language");

  /* ---- THE COMMENT LANGUAGE IS WIRED IN THE RIGHT ORDER, board item 534 ---------------------
   *
   * A LEG ASSERTING SOURCE TEXT CANNOT SEE AN ORDERING FAULT. The wiring of setCommentLang was
   * guarded in tests/test.js by a regex for `setCommentLang(c.commentLang)` inside eApplyCatalog.
   * Moving that call ABOVE setContentLangs keeps the text exactly, and the suite stayed green
   * while the feature went; this is that claim driven instead.
   *
   * WHEN THE ORDER SHOWS, derived first and then measured, because a leg that cannot separate
   * the two orders is a leg about nothing. setContentLangs clears the comment language when the
   * new list does not hold it, and setCommentLang refuses a code the CURRENT list does not hold.
   * So the two orders differ on exactly one shape: the incoming commentLang is a language the
   * PREVIOUS catalog did not declare, the new one does, and it is not the new primary. Hence two
   * catalogs applied in turn - one declaring pl alone, then one declaring pl and en with
   * commentLang en - and one intent carrying a topic in en and none in pl.
   *
   * Measured 2026-09-18 against the artefact at 4c377cb and against a copy of it with the two
   * calls swapped: commentLang() "en" and topicAt(0,"pl") "Topic in English" as built, "pl" and
   * "" swapped. One catalog alone cannot tell them apart, which is why the fixtures are two.
   */
  e = since();
  let orderCtx = null;
  try {
    orderCtx = b.createBrowserContext ? await b.createBrowserContext() : await b.createIncognitoBrowserContext();
    const o = await orderCtx.newPage();
    await hookInstall(o);
    o.on("pageerror", x => errs.push("pageerror: " + String(x.message || x)));
    await seatPage(o);
    await RUN.seed(o);
    await o.goto(RUN.url, { waitUntil: "load", timeout: 90000 });
    await require("./launch-wait.js").waitLaunchGone(o, { who: "tests/smoke.js comment language" });
    const base = {
      format: 2, kind: "etiuda-catalog", rev: 1,
      tags: [{ id: "t-shelf", kind: "shelf", label: { pl: "Polka", en: "Shelf" } }],
    };
    const first = Object.assign({}, base, {
      id: "order-one", name: "One language",
      langs: [{ code: "pl", label: "PL" }],
      tags: base.tags.concat([{ id: "t-one", kind: "request", clause: { pl: "jednym" } }]),
      cards: [{ id: "c-one", shelf: "t-shelf", bodyShape: "plain",
                title: { pl: "Jeden" }, body: { pl: "Tresc." }, requests: ["t-one"] }],
    });
    const second = Object.assign({}, base, {
      id: "order-two", name: "Two languages", commentLang: "en",
      langs: [{ code: "pl", label: "PL" }, { code: "en", label: "EN" }],
      tags: base.tags.concat([{ id: "t-one", kind: "request",
        clause: { pl: "jednym", en: "one" }, topic: { en: "Topic in English" } }]),
      cards: [{ id: "c-one", shelf: "t-shelf", bodyShape: "plain",
                title: { pl: "Jeden", en: "One" }, body: { pl: "Tresc.", en: "Body." },
                requests: ["t-one"] }],
    });
    const seen = await o.evaluate((one, two) => {
      const out = {};
      window.eApplyCatalog(window.catalogFromV2(JSON.parse(JSON.stringify(one))));
      out.afterOne = window.commentLang();
      window.eApplyCatalog(window.catalogFromV2(JSON.parse(JSON.stringify(two))));
      out.afterTwo = window.commentLang();
      out.topicPl = window.topicAt(0, "pl");
      out.topicEn = window.topicAt(0, "en");
      return out;
    }, first, second);
    check(seen.afterOne === "pl" && seen.afterTwo === "en",
      "the comment language follows the catalog that arrived last, not the one before it: "
      + JSON.stringify(seen.afterOne) + " then " + JSON.stringify(seen.afterTwo)
      + ". Under the two calls swapped this reads \"pl\" twice");
    check(seen.topicPl === "Topic in English" && seen.topicEn === "Topic in English",
      "and a topic the card's language has not got falls back to it and not to empty: pl "
      + JSON.stringify(seen.topicPl) + ", en " + JSON.stringify(seen.topicEn)
      + ". Under the swap the pl reading is the empty string");
  } catch (x) {
    check(false, "the comment language's wiring could not be driven: " + (x && x.message || x));
  } finally {
    await hookDrain(orderCtx, "the comment language's wiring");
    if (orderCtx) await orderCtx.close().catch(() => {});
  }
  clean(e, "the comment language's wiring");

  /* AN ADDRESS FORM THROUGH THE OVERRIDE, board 870. One card that fills {PAX} with the first
     name. The glyph is turned by a click and by ArrowUp and ArrowDown, which is what the desk
     offers, both before the pick and after the save. The pick is a click on the pl radio
     titleFirst; en stays by name, so the pack holds that one field. A reload in the same tab
     is not a launch, and the mark is not waited on again. Each of the three checks names the
     clause that failed. The block keeps these names off the ones the legs above already use. */
  {
  const shown = { ok: false, why: "not driven" };
  const saved = { ok: false, why: "not driven" };
  const back = { ok: false, why: "not driven" };
  let addrCtx = null;
  const addrErrAt = errs.length;
  try {
    const note = (part, why) => { if (part.why === "not driven") part.why = why; };
    const arrived = async (q, fn, ms, arg) => {
      try { await q.waitForFunction(fn, { timeout: ms || 30000, polling: 50 }, arg); return true; }
      catch (x) { return false; }
    };
    async function pointerClick(q, sel) {
      const box = await q.evaluate(s => {
        const el = document.querySelector(s);
        if (!el) return null;
        el.scrollIntoView({ block: "center", inline: "nearest" });
        const nodes = [el];
        if (el.closest) { const lab = el.closest("label"); if (lab) nodes.push(lab); }
        for (let i = 0; i < nodes.length; i++) {
          const r = nodes[i].getBoundingClientRect();
          if (r.width < 1 || r.height < 1) continue;
          const x = r.left + r.width / 2, y = r.top + r.height / 2;
          const top = document.elementFromPoint(x, y);
          const lab = el.closest ? el.closest("label") : null;
          if (top && (top === el || el.contains(top) || (lab && lab.contains(top)))) {
            return { x: x, y: y, hit: true };
          }
        }
        return { x: 0, y: 0, hit: false };
      }, sel);
      if (!box || !box.hit) return false;
      await q.mouse.click(Math.round(box.x), Math.round(box.y));
      return true;
    }
    async function readPaxWord(q, id) {
      const body = [
        "const paxMarkIndex = " + paxMarkIndex.toString() + ";",
        "const m = findCard(id);",
        "if (!m) return '';",
        "const ps = parts(m, cardLang(m));",
        "const card = document.querySelector('#list .card[data-id=\"' + CSS.escape(id) + '\"]');",
        "if (!card) return '';",
        "const blocks = card.querySelectorAll('.txt');",
        "for (let i = 0; i < ps.length; i++) {",
        "  const n = paxMarkIndex(ps[i]);",
        "  if (n < 0 || !blocks[i]) continue;",
        "  const marks = blocks[i].querySelectorAll('.fillx, .fillmiss');",
        "  const el = marks[n];",
        "  if (!el || el.classList.contains('fillmiss')) continue;",
        "  const word = el.textContent || '';",
        "  if (word && word !== 'PAX') return word;",
        "}",
        "return '';"
      ].join("\n");
      try { return await q.evaluate(new Function("id", body), id); }
      catch (x) { return ""; }
    }
    async function waitWord(q, id, ms) {
      const deadline = Date.now() + (ms || 30000);
      let word = "";
      while (Date.now() < deadline) {
        word = await readPaxWord(q, id);
        if (word) return word;
        await sleep(80); /* the poll's interval: the loop is the condition */
      }
      return "";
    }
    /* THE CARD IS READ ONLY ONCE IT HOLDS STILL. The list's cards are content-visibility:auto, so a
       card centred by scrollIntoView goes on moving for some frames while the cards around it are
       drawn at their real heights, and a box read at once is stale. In the run of 2026-10-14, 870a to
       870c read "the editor did not open" before and after a retry that centred the pencil: a
       headless replay of this page saw a card centred for 475 settle with its top at 91, the pencil
       under the sticky header's pills, and on the retry at 592. So nothing is read until the card has
       held still for five frames; the pencil is brought into the middle band by an explicit scroll
       and held still again; the pointer rests on the card's head, and the pencil is read once it too
       holds still under the pointer. A miss prints each try, so it names its step. */
    async function holdStill(q, id, sel) {
      await q.evaluate(() => { window.__still870 = null; });
      return q.waitForFunction((cardId, s) => {
        const card = cardId ? document.querySelector('#list .card[data-id="' + CSS.escape(cardId) + '"]') : document;
        if (!card) return true;
        const el = (s && card.querySelector(s)) || (cardId ? card : null);
        if (!el) return true;
        const r = el.getBoundingClientRect();
        const key = [Math.round(r.top), Math.round(r.left), Math.round(r.width)].join(",");
        const w = window.__still870 || (window.__still870 = { key: null, n: 0 });
        if (key === w.key) w.n++; else { w.key = key; w.n = 0; }
        return w.n >= 5;
      }, { polling: "raf", timeout: 30000 }, id, sel || "").then(() => true, () => false);
    }
    async function hoverCard(q, id) {
      const there = await q.evaluate(cardId => {
        const card = document.querySelector('#list .card[data-id="' + CSS.escape(cardId) + '"]');
        if (!card) return false;
        card.scrollIntoView({ block: "center", inline: "nearest" });
        return true;
      }, id);
      if (!there) return { on: false, still: false, scrolls: 0 };
      let still = await holdStill(q, id), scrolls = 0;
      for (let i = 0; i < 3; i++) {
        const off = await q.evaluate(cardId => {
          const card = document.querySelector('#list .card[data-id="' + CSS.escape(cardId) + '"]');
          const el = card && card.querySelector('[data-act="edit"]');
          if (!el) return 0;
          const r = el.getBoundingClientRect(), h = innerHeight;
          return (r.top >= h * 0.3 && r.bottom <= h * 0.6) ? 0 : Math.round(r.top - h * 0.45);
        }, id);
        if (!off) break;
        await q.evaluate(d => {
          const sc = document.getElementById("pageScroll") || document.scrollingElement;
          if (sc) sc.scrollTop += d;
        }, off);
        scrolls++;
        still = await holdStill(q, id);
      }
      const pt = await q.evaluate(cardId => {
        const card = document.querySelector('#list .card[data-id="' + CSS.escape(cardId) + '"]');
        if (!card) return null;
        const body = card.querySelector(".chead") || card;
        const r = body.getBoundingClientRect();
        const x = Math.round(r.left + Math.min(48, Math.max(8, r.width / 2)));
        const y = Math.round(r.top + Math.min(36, Math.max(8, r.height / 2)));
        const top = document.elementFromPoint(x, y);
        return { x: x, y: y, on: !!(top && card.contains(top)) };
      }, id);
      if (!pt) return { on: false, gone: true, still: still, scrolls: scrolls };
      await q.mouse.move(pt.x, pt.y);
      await settle(q, "s197 mouse.move(pt.x, pt.y)");
      return { on: pt.on, still: still, scrolls: scrolls, y: pt.y };
    }
    async function editBox(q, id) {
      return q.evaluate(cardId => {
        const card = document.querySelector('#list .card[data-id="' + CSS.escape(cardId) + '"]');
        const el = card && card.querySelector('[data-act="edit"]');
        if (!el) return null;
        const r = el.getBoundingClientRect();
        const x = r.left + r.width / 2, y = r.top + r.height / 2;
        const top = (r.width > 0 && r.height > 0) ? document.elementFromPoint(x, y) : null;
        return { x: x, y: y, w: r.width, hit: !!(top && (top === el || el.contains(top))),
          top: top ? top.tagName + "." + String(top.className && top.className.baseVal != null ? top.className.baseVal : top.className).slice(0, 40) : null };
      }, id);
    }
    /* Only a miss is tried again: no pencil, a pencil not hit, or one that would not hold still. A
       click that hits the pencil is judged once, and if the editor does not open it is a failure
       a person would meet, not a second click. The tries print whenever the first did not open it. */
    async function openEditor(q, id) {
      const tries = [];
      let opened = false;
      for (let attempt = 1; attempt <= 2; attempt++) {
        const at = await hoverCard(q, id);
        const pencilStill = at.on ? await holdStill(q, id, '[data-act="edit"]') : false;
        const box = at.on ? await editBox(q, id) : null;
        const said = { attempt: attempt, at: at, pencilStill: pencilStill, box: box };
        tries.push(said);
        if (!box || !box.hit || !pencilStill) continue;
        await q.mouse.click(Math.round(box.x), Math.round(box.y));
        said.opened = await arrived(q, () => {
          const m = document.getElementById("modal");
          return !!(m && !m.hidden && document.getElementById("meSave"));
        }, 30000);
        opened = said.opened;
        break;
      }
      if (!opened || tries.length > 1) console.log("  870 the editor's open step, each try: " + JSON.stringify(tries));
      return opened;
    }
    async function glyphOf(q) {
      return q.evaluate(() => {
        const d = document.getElementById("genderDrum");
        return d ? String(d.dataset.g || "") : "";
      });
    }
    async function turnGlyph(q, how) {
      const was = await glyphOf(q);
      let acted = false;
      if (how === "click") acted = await pointerClick(q, "#genderDrum");
      else {
        await q.focus("#genderDrum");
        await q.keyboard.press(how);
        acted = true;
      }
      const moved = await arrived(q, g0 => {
        const d = document.getElementById("genderDrum");
        return !!(d && d.dataset.g && d.dataset.g !== g0);
      }, 30000, was);
      return { was: was, now: await glyphOf(q), acted: acted, moved: moved };
    }
    async function readDialog(q) {
      return q.evaluate(() => {
        const checked = name => {
          const el = document.querySelector('input[name="' + name + '"]:checked');
          return el ? el.value : null;
        };
        const ex = (L, k) => {
          const el = document.querySelector('#meOwnBody .mf-ex[data-l="' + L + '"][data-k="' + k + '"]');
          return el ? String(el.textContent || "") : "";
        };
        const voc = document.getElementById("meVoc");
        const first = document.getElementById("meFirst");
        const sum = document.getElementById("meAdvSum");
        const own = document.getElementById("meOwn");
        return {
          pl: checked("meAddr_pl"), en: checked("meAddr_en"),
          exTitle: ex("pl", "titleFirst"), exName: ex("pl", ""),
          sum: sum ? String(sum.textContent || "") : "",
          vocOff: !!(voc && voc.disabled), firstOn: !!(first && !first.disabled),
          own: !!(own && own.checked)
        };
      });
    }
    async function readKept(q, id) {
      const text = await q.evaluate(() => {
        const ns = (typeof eLayer === "function") ? eLayer() : "";
        return (typeof lsGet === "function") ? (lsGet(ns + "Pack") || "") : "";
      });
      const kept = addressKept(text, id);
      let keys = [];
      try {
        const pack = JSON.parse(text);
        const ov = pack && pack.overrides && pack.overrides[id];
        if (ov && typeof ov === "object") keys = Object.keys(ov);
      } catch (x) { keys = []; }
      return { kept: kept, held: addressChoiceHeld(kept), keys: keys };
    }

    addrCtx = b.createBrowserContext ? await b.createBrowserContext() : await b.createIncognitoBrowserContext();
    const q = await addrCtx.newPage();
    await q.setViewport({ width: 1500, height: 950 });
    q.on("dialog", d => d.accept());
    q.on("pageerror", x => errs.push("pageerror: " + String(x.message || x)));
    await hookInstall(q);
    await RUN.seed(q);
    const bootLate = await bootAndDismiss(q, RUN.url, "the address form");
    await q.evaluate(() => { const x = document.getElementById("eAgentModal"); if (x) x.remove(); });
    shown.bootLate = bootLate.length;
    const cardId = await q.evaluate(() => {
      const list = (typeof cards !== "undefined" && cards) ? cards : [];
      for (let i = 0; i < list.length; i++) {
        const m = list[i];
        if (!m || !m.id || m._custom || m._hidden || m.lockLang) continue;
        if (!m.firstOnly) continue;
        if (m.addressPl || m.addressEn || m.paxOwn != null) continue;
        const pl = String(m.pl == null ? "" : m.pl);
        if (pl.split("{PAX}").length - 1 !== 1) continue;
        const el = document.querySelector('#list .card[data-id="' + CSS.escape(m.id) + '"]');
        if (!el || el.classList.contains("is-hidden")) continue;
        return m.id;
      }
      return "";
    });
    shown.card = cardId;
    if (!cardId) {
      note(shown, "no card addresses by the first name");
      note(saved, "no card addresses by the first name");
      note(back, "no card addresses by the first name");
    } else {
      const langOk = await (async () => {
        const already = await q.evaluate(() => {
          const btn = document.querySelector('#seg button[data-l="pl"]');
          return typeof lang === "string" && lang === "pl" && !!(btn && btn.classList.contains("on"));
        });
        if (already) return true;
        if (!await pointerClick(q, '#seg button[data-l="pl"]')) return false;
        return arrived(q, () => {
          const btn = document.querySelector('#seg button[data-l="pl"]');
          return typeof lang === "string" && lang === "pl" && !!(btn && btn.classList.contains("on"));
        }, 30000);
      })();
      /* setLang paints the thumb at once and rebuilds the cards a fifth of a second later. */
      if (langOk) await settle(q, "s198 the cards rebuilt in Polish");
      shown.lang = langOk ? "pl" : await q.evaluate(() => (typeof lang === "string" ? lang : ""));
      if (!langOk) note(shown, "the desk did not show Polish");
      if (!await pointerClick(q, "#pax")) note(shown, "the name box was not under the pointer");
      else {
        await q.keyboard.down("Control");
        await q.keyboard.press("KeyA");
        await q.keyboard.up("Control");
        await q.keyboard.press("Backspace");
        await q.keyboard.type("Anna Nowak", { delay: 8 });
      }
      const named = await arrived(q, () => {
        const box = document.getElementById("pax");
        const d = document.getElementById("genderDrum");
        return !!(box && box.value === "Anna Nowak" && d && d.dataset.g === "f");
      }, 30000);
      if (!named) note(shown, "the name did not read as female");
      const wordBefore = named ? await waitWord(q, cardId, 30000) : "";
      shown.wordBefore = wordBefore;
      if (named && !wordBefore) note(shown, "the card did not show the name");
      const g0 = await glyphOf(q);
      const idleClick = wordBefore ? await turnGlyph(q, "click") : { moved: false, now: g0 };
      const wordIdleClick = wordBefore ? await readPaxWord(q, cardId) : "";
      const idleKey = (wordBefore && idleClick.moved) ? await turnGlyph(q, "ArrowDown") : { moved: false, now: idleClick.now };
      const wordIdleKey = wordBefore ? await readPaxWord(q, cardId) : "";
      const idleOk = !!(wordBefore && idleClick.moved && idleKey.moved && idleClick.now !== g0
        && idleKey.now !== idleClick.now && wordIdleClick === wordBefore && wordIdleKey === wordBefore);
      shown.idle = { g0: g0, click: idleClick.now, key: idleKey.now, wordsSame: wordIdleClick === wordBefore && wordIdleKey === wordBefore };
      if (wordBefore && !idleOk) {
        note(shown, (idleClick.moved && idleKey.moved)
          ? "the glyph moved the card before a form was picked"
          : "the glyph did not turn");
      }
      const editor = await openEditor(q, cardId);
      let dialogOk = false;
      let sumBefore = "";
      if (!editor) {
        note(shown, "the editor did not open");
        note(saved, "the editor did not open");
        note(back, "the editor did not open");
      }
      else {
        const advOpen = await q.evaluate(() => {
          const d = document.querySelector('details.mf-fold[data-fold="adv"]');
          return !!(d && d.open);
        });
        if (!advOpen && !await pointerClick(q, 'details.mf-fold[data-fold="adv"] > summary')) {
          note(shown, "Advanced did not open");
        }
        const ownOn = await q.evaluate(() => {
          const el = document.getElementById("meOwn");
          return !!(el && el.checked);
        });
        if (!ownOn && !await pointerClick(q, "#meOwn")) note(shown, "the override switch was not under the pointer");
        const forms = await arrived(q, () => {
          const row = document.getElementById("meOwnRow");
          const radio = document.querySelector('input[name="meAddr_pl"][value="titleFirst"]');
          return !!(row && row.classList.contains("on") && radio && radio.offsetWidth > 0);
        }, 30000);
        if (!forms) note(shown, "the address forms stayed hidden");
        else {
          sumBefore = await q.evaluate(() => {
            const s = document.getElementById("meAdvSum");
            return s ? String(s.textContent || "") : "";
          });
          const PL_FORM = 'input[name="meAddr_pl"][value="titleFirst"]';
          const formSet = () => {
            const el = document.querySelector('input[name="meAddr_pl"][value="titleFirst"]');
            return !!(el && el.checked);
          };
          /* The radio is held still before the press, as a hand waits out the editor's open glide, and a
             press that does not take then fails with where it landed: no second press, which would let a
             radio that moved under the pointer pass on a retry (the test architect's H1). */
          await q.evaluate(s => { const el = document.querySelector(s); if (el) el.scrollIntoView({ block: "center", inline: "nearest" }); }, PL_FORM);
          const formStill = await holdStill(q, null, PL_FORM);
          if (!await pointerClick(q, PL_FORM)) {
            note(shown, "the pl form was not under the pointer");
          } else {
            if (!await arrived(q, formSet, 30000)) {
              shown.pressMissed = await q.evaluate(s => {
                const el = document.querySelector(s);
                if (!el) return { found: false };
                const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
                const top = document.elementFromPoint(x, y);
                return { found: true, checked: el.checked, rect: [r.left, r.top, r.width, r.height].map(Math.round),
                  top: top ? top.tagName + (top.id ? "#" + top.id : "") + (top.className ? "." + String(top.className).trim().replace(/\s+/g, ".") : "") : null };
              }, PL_FORM);
              console.log("  870 the first press on the pl form did not take: "
                + JSON.stringify({ missed: shown.pressMissed, still: formStill }));
              note(shown, "the press on the pl form did not take");
            }
            const dlg = await readDialog(q);
            shown.dialog = {
              pl: dlg.pl, en: dlg.en, vocOff: dlg.vocOff, firstOn: dlg.firstOn,
              examplesDiffer: !!(dlg.exTitle && dlg.exName && dlg.exTitle !== dlg.exName),
              sumHasPl: dlg.sum.indexOf("PL ") >= 0, sumMoved: dlg.sum !== sumBefore
            };
            dialogOk = !shown.pressMissed && dlg.pl === "titleFirst" && dlg.en === "" && dlg.vocOff && dlg.firstOn
              && shown.dialog.examplesDiffer && shown.dialog.sumHasPl && shown.dialog.sumMoved;
            if (!dialogOk) note(shown, "picking a form did not change the editor");
          }
        }
        if (!await pointerClick(q, "#meSave")) note(saved, "Save was not under the pointer");
        else {
          const wrote = await arrived(q, card => {
            try {
              const text = lsGet(eLayer() + "Pack") || "";
              const pack = JSON.parse(text);
              const ov = pack.overrides && pack.overrides[card];
              return !!(ov && ov.addressPl === "titleFirst" && !ov.addressEn
                && !(ov.paxOwn != null && !+ov.paxOwn));
            } catch (e) { return false; }
          }, 8000, cardId);
          const pack = await readKept(q, cardId);
          saved.kept = pack.kept;
          saved.keys = pack.keys;
          saved.ok = !!(wrote && pack.held);
          if (saved.ok) saved.why = "";
          else note(saved, pack.kept && pack.kept.why ? pack.kept.why : "the pack does not hold the form");
        }
        const wordAfter = await waitWord(q, cardId, 30000);
        shown.wordAfter = wordAfter;
        const cardMoved = !!(wordBefore && wordAfter && wordAfter !== wordBefore);
        if (saved.ok && !cardMoved) note(shown, "the card did not change after the save");
        await q.keyboard.press("Escape");
        await arrived(q, () => {
          const m = document.getElementById("modal");
          return !m || m.hidden;
        }, 30000);
        const seen = [];
        if (cardMoved) seen.push(wordAfter);
        let glyphOk = false;
        if (cardMoved) {
          const click = await turnGlyph(q, "click");
          const wClick = await readPaxWord(q, cardId);
          const down = await turnGlyph(q, "ArrowDown");
          const wDown = await readPaxWord(q, cardId);
          const up = await turnGlyph(q, "ArrowUp");
          const wUp = await readPaxWord(q, cardId);
          if (wClick && seen.indexOf(wClick) < 0) seen.push(wClick);
          if (wDown && seen.indexOf(wDown) < 0) seen.push(wDown);
          if (wUp && seen.indexOf(wUp) < 0) seen.push(wUp);
          /* A nonbinary Polish title is the vocative first name with no Pan or Pani, and the
             vocative follows the name, not the glyph. For Anna that word is the one the card
             showed before any form was picked, so equality with wordBefore is the form moving.
             Which step lands on it depends on the glyph the idle turns left behind. The three
             distinct words and the change from one step to the next say the glyph moved it. */
          glyphOk = !!(click.moved && down.moved && up.moved && wClick && wDown && wUp
            && wClick !== wordAfter && wDown !== wClick && wUp !== wDown
            && seen.length === 3);
          shown.glyph = { click: click.now, down: down.now, up: up.now, words: seen.length };
          if (!glyphOk) note(shown, "the glyph did not move the saved form");
        }
        shown.seen = seen;
        shown.ok = !!(idleOk && dialogOk && cardMoved && glyphOk);
        if (shown.ok) shown.why = "";
        const sessionOk = await arrived(q, () => {
          let data = null;
          try { data = JSON.parse(sessionStorage.getItem("eSessionTabs") || "null"); }
          catch (e) { return false; }
          if (!data || !Array.isArray(data.tabs)) return false;
          const tb = data.tabs.find(t => t && t.id === data.activeTabId) || data.tabs[0];
          const d = document.getElementById("genderDrum");
          if (!tb || tb.pax !== "Anna Nowak" || tb.lang !== "pl" || !d) return false;
          if (!d.classList.contains("gd-hand")) return true;
          return !!(tb.gender && tb.gender.v === d.dataset.g);
        }, 30000);
        if (!sessionOk) {
          const hasName = await q.evaluate(() => (sessionStorage.getItem("eSessionTabs") || "").indexOf("Anna Nowak") >= 0);
          if (!hasName) note(back, "the tab did not keep the name");
        }
        await q.reload({ waitUntil: "load", timeout: 90000 });
        const restored = await arrived(q, () => {
          const box = document.getElementById("pax");
          const body = document.body;
          return document.querySelectorAll("#list .card").length > 0
            && !!(box && box.value === "Anna Nowak")
            && typeof lang === "string" && lang === "pl"
            && !(body && (body.classList.contains("e-launch") || body.classList.contains("e-launch-out")));
        }, 30000);
        if (!restored) note(back, "the desk did not return the name");
        else {
          const again = await readKept(q, cardId);
          const wordBack = await waitWord(q, cardId, 30000);
          const reopened = await openEditor(q, cardId);
          let dlg = null;
          if (reopened) {
            const advOpen = await q.evaluate(() => {
              const d = document.querySelector('details.mf-fold[data-fold="adv"]');
              return !!(d && d.open);
            });
            if (!advOpen) await pointerClick(q, 'details.mf-fold[data-fold="adv"] > summary');
            await arrived(q, () => {
              const el = document.querySelector('input[name="meAddr_pl"]');
              return !!(el && el.offsetWidth > 0);
            }, 30000);
            dlg = await readDialog(q);
            await q.keyboard.press("Escape");
          } else note(back, "the editor did not open after the reload");
          back.kept = again.kept;
          back.keys = again.keys;
          back.word = wordBack;
          back.dialog = dlg ? { pl: dlg.pl, en: dlg.en, own: dlg.own } : null;
          const screen = !!(dlg && dlg.pl === "titleFirst" && dlg.en === "" && dlg.own
            && wordBack && seen.indexOf(wordBack) >= 0);
          back.ok = !!(again.held && screen);
          if (back.ok) back.why = "";
          else if (!again.held) note(back, "the pack did not keep the form");
          else if (!screen) note(back, "the screen did not show the form");
        }
      }
    }
  } catch (x) {
    const msg = String(x && x.message || x);
    [shown, saved, back].forEach(part => {
      if (part.why === "not driven") part.why = msg;
      else part.err = msg;
    });
  } finally {
    if (addrCtx) await addrCtx.close().catch(() => {});
  }
  const addrErrs = errs.slice(addrErrAt);
  if (addrErrs.length) {
    [shown, saved, back].forEach(part => {
      part.errors = addrErrs;
      if (part.ok) { part.ok = false; if (!part.why) part.why = "a page error"; }
    });
  }
  check(shown.ok, "870a " + (shown.ok ? "picking an address form changes what the desk shows, and the glyph moves it by a click and by the keys" : addressLegBroke(false, true, true)[0]) + ": " + JSON.stringify(shown));
  check(saved.ok, "870b " + (saved.ok ? "the choice is saved where the desk keeps it" : addressLegBroke(true, false, true)[0]) + ": " + JSON.stringify(saved));
  check(back.ok, "870c " + (back.ok ? "the choice is read back after a reload, on the card and in the editor" : addressLegBroke(true, true, false)[0]) + ": " + JSON.stringify(back));
  }

  /* THE MOTION LEGS, tests/motion.js, which says how a frame is read. A context of their own, so
     nothing the run above starred, hid or reordered is under them. One line per leg whatever
     happens, so a boot that fails still counts every leg it did not run. */
  e = since();
  let motionCtx = null, motionRan = 0;
  try {
    motionCtx = b.createBrowserContext ? await b.createBrowserContext() : await b.createIncognitoBrowserContext();
    const m = await motionCtx.newPage();
    await m.setViewport(MOTION.VIEW);
    m.on("dialog", d => d.accept());
    m.on("pageerror", x => errs.push("pageerror: " + String(x.message || x)));
    await RUN.seed(m);
    const late = await bootAndDismiss(m, RUN.url, "the motion page");
    await m.evaluate(() => { const x = document.getElementById("eAgentModal"); if (x) x.remove(); });
    await m.evaluate(MOTION.instrument);
    if (late.length) console.log("  the motion page WAITED OUT: " + late.join("; "));
    let view = MOTION.SCALES[0];
    for (const L of MOTION.RUNS) {
      view = await MOTION.viewFor(m, L, view);
      await MOTION.rest(m);
      let r;
      try { r = await L.fn(m); } catch (x) { r = { ok: false, text: "threw: " + (x && x.message || x) }; }
      motionRan++;
      check(r.ok, L.id + " " + L.what + ": " + r.text);
    }
  } catch (x) {
    MOTION.RUNS.slice(motionRan).forEach(L => check(false, L.id + " " + L.what + ": not driven, " + (x && x.message || x)));
  } finally {
    if (motionCtx) await motionCtx.close().catch(() => {});
  }
  clean(e, "the motion legs");

  /* THE BADGE'S ROOM, tests/badge-room.js, which says what is measured. A context of its own, as
     the motion legs have; four lines whatever happens, so a boot that fails still counts them. */
  e = since();
  let badgeCtx = null, badgeSaid = 0;
  const badgeCheck = (ok, what) => { badgeSaid++; check(ok, what); };
  try {
    badgeCtx = b.createBrowserContext ? await b.createBrowserContext() : await b.createIncognitoBrowserContext();
    const g = await badgeCtx.newPage();
    await g.setViewport({ width: 1500, height: 950 });
    g.on("dialog", d => d.accept());
    g.on("pageerror", x => errs.push("pageerror: " + String(x.message || x)));
    await RUN.seed(g);
    const late = await bootAndDismiss(g, RUN.url, "the badge page");
    await g.evaluate(() => { const x = document.getElementById("eAgentModal"); if (x) x.remove(); });
    if (late.length) console.log("  the badge page WAITED OUT: " + late.join("; "));
    const rows = await BADGE.sweep(g, w => sized(g, w, 950, "the badge's room"));
    await sized(g, 1500, 950, "the badge's room");
    const reach = rows.reduce((a, r) => a + r.reaching, 0), under = rows.filter(r => r.hits.length);
    badgeCheck(reach >= BADGE.FLOOR, "br1 the sweep met " + reach + " blocks whose badge reaches the text column (floor " + BADGE.FLOOR + ")");
    badgeCheck(under.length === 0, "br2 no line runs under a badge in " + rows.length + " combinations of language and width ("
      + rows.reduce((a, r) => a + r.hits.length, 0) + " blocks do"
      + (under.length ? ": " + under.slice(0, 3).map(r => r.ui + "/" + r.card + " " + r.w + "px " + r.hits[0]).join("; ") : "") + ")");
    badgeCheck(rows.every(r => r.shortWithRoom === 0 && r.longWithout === 0), "br3 a short tag carries no room element and a long one carries one");
    const pr = await BADGE.pressAtTag(g);
    badgeCheck(pr.ok, "br4 a press beside the badge copies the block as before (" + pr.why + ")");
  } catch (x) {
    for (let i = badgeSaid; i < 4; i++) check(false, "br" + (i + 1) + " the badge's room: not driven, " + (x && x.message || x));
  } finally {
    if (badgeCtx) await badgeCtx.close().catch(() => {});
  }
  clean(e, "the badge's room");

  /* THE VIEWPORT BATCH'S OWN LEG, board item 630. A batch of sleeps moved onto a condition is
     a change that can be wrong in two directions, and this covers the one the legs downstream
     cannot see: a condition that never comes true burns its whole ceiling and leaves the page
     exactly where the sleep left it, which is green everywhere and slower than before. The count
     is asserted to be non-zero as well, because a batch that stopped running is a batch whose
     leg passes for free. */
  (await p.evaluate(() => (window.__smokeIn || []).splice(0)).catch(() => [])).forEach(settled);
  /* The waits for the page to settle are held here too, by the same two directions. */
  check(VIEWPORT_WAITS.n > 0 && VIEWPORT_WAITS.out.length === 0 && SETTLE_WAITS.n > 0 && SETTLE_WAITS.out.length === 0,
    "every wait for a width ended on its condition and not on its ceiling: "
    + VIEWPORT_WAITS.settled + " of " + VIEWPORT_WAITS.n + " settled in "
    + VIEWPORT_WAITS.ms + " ms, under ceilings of "
    + VIEWPORT_WAITS.slept + " ms; the slowest was " + VIEWPORT_WAITS.worst + " ms at "
    + VIEWPORT_WAITS.worstAt
    + (VIEWPORT_WAITS.out.length ? " - WAITED OUT: " + VIEWPORT_WAITS.out.join("; ") : "")
    + "; and every wait for the page to settle: " + SETTLE_WAITS.settled + " of " + SETTLE_WAITS.n + " in "
    + SETTLE_WAITS.ms + " ms, the slowest " + SETTLE_WAITS.worst + " ms at " + SETTLE_WAITS.worstAt
    + (SETTLE_WAITS.out.length ? " - WAITED OUT: " + SETTLE_WAITS.out.join("; ") : ""));

  reachedEnd = true;
})()
  /* AN ABORT IS NOT A RESULT, and it used to read as one: a throw left the log holding a run of
     ok lines, no FAIL, no tally and no verdict, so anything counting lines saw a clean partial
     run. Measured 2026-09-12 with the catalog absent - 70 of 119, exit 1, nothing said. The
     summary now prints from the finally whatever happened, and says which of the two it was. */
  .catch(e => { check(false, "the run stopped before the end: " + String(e && e.message || e)); console.error(e); })
  .finally(async () => {
    if (HOOKCOV && b) {
      try {
        await hookDrain(b, "the main run");
        fs.writeFileSync(HOOKCOV, JSON.stringify(hookCov));
        console.log("  hook coverage written to " + HOOKCOV + ": " + Object.keys(hookCov.hits).length + " of " + hookCov.wrapped.length + " slots called");
      } catch (x) { console.log("  hook coverage could not be read: " + (x && x.message || x)); }
    }
    if (b) await b.close().catch(() => {});
    RUN.drop();
    console.log(errs.length ? "  ALL ERRORS: " + errs.join(" | ") : "  no page or console errors in the whole run");
    console.log("  " + (checks - fails) + "/" + checks + " checks passed in " + Math.round((Date.now() - t0) / 1000) + "s" + (fails ? " - " + fails + " FAILED" : ""));
    /* ONE BODY CALLED TWICE, board item 531. This rule used to live here and nowhere else, and
       tests/shell-smoke.js had no version of it at all; two copies of a rule this small are two
       copies that will differ. E.suiteVerdict holds it now, and tests/engine-selftest.js case 25
       puts it wrong on purpose, which is something an inline block here could never have. The
       sentences are the ones this file has always printed, less the words "in EXPECTED", which
       named a constant in a file the reader of a log does not have. */
    const v = E.suiteVerdict({ checks, fails, expected: EXPECTED[WHICH], reachedEnd });
    v.lines.forEach(l => console.log("  " + l));
    process.exitCode = v.exit;
  });
