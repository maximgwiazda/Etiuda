/* THE OPENING (board 957, decisions 30 and 31): the mark in fine lines in the program's colours turns over the window's own
 * ground (theme token) and flies into the header, passing to the solid in the header's ink on the way, landing on the
 * corner's own canvas with no jump, then the window arriving; nothing of UI before landing but the band, which comes up
 * under the flight's last stretch while the mark takes the corner's ink, so the hand-over changes no pixel.
 * Under reduced motion: no opening; window shows as soon as ready, corner mark still. A key, click or wheel skips it. */
import { logo } from "./the-logo.js";

const LAUNCH_QUICK_MS = 140;
const BIG = 300; // the mark's box in the window's middle, in CSS pixels

const TIMING = {
  FADE_IN: 0.45,
  RISE: 0.70,
  GROW: 0.90,
  TURN: 2.05,
  FLY: 1.95,
  BAND: 2.05,
  BAND_IN: 0.55,
  INK: 2.30,
  LAND: 2.90,
  ARRIVE: 3.25
};

/* THE PAGE IS NEVER LEFT HIDDEN: whatever happens to the frames or to the page's ready, the window is given way 1.5 s after the
   opening would have arrived, on the opening's own clock, or from the launch while no first frame has come. A page shown before
   ready beats one never shown. */
const FAILSAFE_MS = Math.round(TIMING.ARRIVE * 1000) + 1500;
/* THE FIRST DRAWING CAN HOLD THE SCREEN for most of a second, and shows as late frames a few frames in. While the mark is still coming
   up, at most START_LATES gaps over LATE_MS count for one frame each, so the opening is seen from its beginning. */
const START_MS = 120, LATE_MS = 100, START_LATES = 4;

const rgb = (c) => "rgb(" + c.join(",") + ")";
const cl = (x) => Math.max(0, Math.min(1, x));
const ease = (x) => { const u = cl(x); return u * u * (3 - 2 * u); };
const eo = (x) => 1 - Math.pow(1 - cl(x), 3);
const eio = (x) => { const u = cl(x); return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; };

/* Between two places: the centre in a straight line, the size by even shares. */
const lerpAt = (a, b, f) => ({
  cx: a.cx + (b.cx - a.cx) * f,
  cy: a.cy + (b.cy - a.cy) * f,
  w: a.w * Math.pow(b.w / a.w, f),
  h: a.h * Math.pow(b.h / a.h, f)
});

/* A CSS length at the device pixel it is painted from: the band's foot and the corner's canvas are both painted on whole
   device pixels, so what hands over to them aims there, or both step by a part of a pixel at a fractional scale. */
function onPixel(v) {
  const dpr = (typeof globalThis !== "undefined" && globalThis.devicePixelRatio) || 1;
  return Math.round(v * dpr) / dpr;
}

const brandTile = () => typeof document !== "undefined" && typeof document.querySelector === "function"
  ? document.querySelector(".brand-tile") : null;

/** The corner's box as its canvas is painted, on whole device pixels; the header's own numbers (template.html) where no page stands. */
function cornerTarget() {
  const tile = brandTile(), q = tile ? tile.getBoundingClientRect() : { left: 14, top: 6, width: 25, height: 25 };
  const x0 = onPixel(q.left), y0 = onPixel(q.top), x1 = onPixel(q.left + q.width), y1 = onPixel(q.top + q.height);
  return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 };
}

function bigTarget(W, H) {
  const w = W || 1280, h = H || 880;
  return { cx: w / 2, cy: h / 2 - 10, w: BIG, h: BIG };
}

function cornerPhase(t) {
  return logo.TURN_RATE * (t - TIMING.TURN);
}

/* The flight's ease: off gently, then a long settle, so the mark is inside the band's strip for the flight's last stretch
   while the band comes up under it and it takes the corner's colours (band and ink, 0 to 1). */
const settle = (x) => { const u = 1 - cl(x); return 1 - Math.pow(u, 6) * (1 + 6 * (1 - u)); };

/** The mark's centre, size, phase and blend across opening time t in seconds. */
function figureAt(t, W, H) {
  const big = bigTarget(W, H);
  const phi = t < TIMING.TURN ? -Math.PI * 0.85 * (1 - eio(t / TIMING.TURN)) : cornerPhase(t);
  const band = ease((t - TIMING.BAND) / TIMING.BAND_IN);
  const ink = ease((t - TIMING.INK) / (TIMING.LAND - TIMING.INK));
  if (t < TIMING.FLY) {
    const grown = big.w * (0.9 + 0.1 * eo(t / TIMING.GROW));
    return {
      cx: big.cx,
      cy: big.cy + 18 * (1 - eo(t / TIMING.RISE)),
      w: grown, h: grown,
      phi, band, ink,
      alpha: ease(t / TIMING.FADE_IN)
    };
  }
  const c0 = cornerTarget();
  if (t < TIMING.LAND) {
    const f = settle((t - TIMING.FLY) / (TIMING.LAND - TIMING.FLY));
    const geom = lerpAt(big, c0, f);
    const arc = Math.sin(Math.PI * f) * 40;
    return { cx: geom.cx - arc * 0.3, cy: geom.cy - arc, w: geom.w, h: geom.h, phi, band, ink, alpha: 1 };
  }
  return { cx: c0.cx, cy: c0.cy, w: c0.w, h: c0.h, phi, band: 1, ink: 1, alpha: 1 };
}

function getGroundRgb(doc) {
  if (doc && doc.documentElement) {
    const theme = typeof doc.documentElement.getAttribute === "function"
      ? doc.documentElement.getAttribute("data-theme")
      : (doc.documentElement.attrs && doc.documentElement.attrs["data-theme"]);
    if (theme === "dark") {
      return [15, 16, 19];
    }
  }
  return [247, 248, 250];
}

// the opening under way and the milliseconds it has played; null once it has given way
let lmK = null;
let lmLandWait = [];
function lmLanded() {
  const w = lmLandWait;
  lmLandWait = [];
  w.forEach(fn => setTimeout(fn, 0));
}

function whenLaunchLanded(fn) {
  if (currentOpeningFig == null) { fn(); return; }
  let done = false;
  const once = () => { if (!done) { done = true; fn(); } };
  lmLandWait.push(once);
  setTimeout(once, 2 * FAILSAFE_MS); // the opening gives way before this, however late its first frame
}

/* ---- The opening launch ---- */
let currentOpeningFig = null;
/* first: the page time of the opening's first drawn frame, which a leg reads against the page's first paint. */
let launchStateRecord = { reason: "", ms: 0, first: 0 };

function launchMark(opts) {
  const o = opts || {};
  const doc = typeof document !== "undefined" ? document : null;
  const win = typeof window !== "undefined" ? window : null;
  const body = doc && doc.body;
  const quiet = o.still || (() => (doc && doc.documentElement && doc.documentElement.classList.contains("e-still")) || false);
  const isStillMotion = typeof quiet === "function" ? quiet() : !!quiet;
  const isCovered = () => (typeof o.covered === "function" ? !!o.covered() : false);

  if (body && body.classList) {
    body.classList.add("e-launch");
  }

  const state = {
    reason: null,
    ended: false,
    skipped: false,
    ms: 0,
    isStill: isStillMotion
  };

  const t0 = (win && win.performance ? win.performance.now() : Date.now());
  launchStateRecord.first = 0;
  let rafId = 0;
  let failsafeTimer = 0;
  let coverHoldTimer = 0;
  let veil = null;
  let canvas = null;
  let ctx = null;

  let openingMs = 0;
  let lastFrameTime = t0;
  let framed = false, lates = 0;

  const off = [];
  const on = (el, ev, fn, opt) => {
    if (el && el.addEventListener) {
      el.addEventListener(ev, fn, opt);
      off.push(() => el.removeEventListener(ev, fn, opt));
    }
  };

  let held = "";
  const loose = () => {
    const a = doc && doc.activeElement;
    return !a || a === body || a === (doc && doc.documentElement);
  };
  const hold = e => {
    const k = e.key, gr = !!(e.getModifierState && e.getModifierState("AltGraph"));
    if (typeof k === "string" && k.length === 1 && (gr || !(e.ctrlKey || e.metaKey || e.altKey)) && !e.isComposing && loose()) {
      held += k;
      e.preventDefault();
    }
  };
  const unhold = () => {
    if (win && win.removeEventListener) win.removeEventListener("keydown", hold, true);
  };
  if (o.focus && win && win.addEventListener) win.addEventListener("keydown", hold, true);

  const W = (win && win.innerWidth) || 1280;
  const H = (win && win.innerHeight) || 880;
  currentOpeningFig = isStillMotion ? { cx: 0, cy: 0, w: 0, h: 0, phi: 0 } : figureAt(0, W, H);

  // The band's strip, from the window's top to the header row's foot, read once: the flight bares it and the landing clips to it.
  let stripAt = -1;
  function stripBottom() {
    if (stripAt < 0) {
      const tile = brandTile();
      const row = tile && typeof tile.closest === "function" ? tile.closest(".row") : null;
      stripAt = row ? row.getBoundingClientRect().bottom : 0;
    }
    return onPixel(stripAt);
  }
  // The corner's own ink, which the flight's colours turn into, read once.
  let ink = null, markOn = null;
  function drawMark(fig, dpr, gap) {
    if (!ink) { const tile = brandTile(); ink = tile ? logo.inkOf(tile) : ["#ffffff", "#ffffff"]; }
    if (!markOn) markOn = logo.flightMark(o.app);
    markOn(ctx, { x: (fig.cx - fig.w / 2) * dpr, y: (fig.cy - fig.h / 2) * dpr, w: fig.w * dpr, h: fig.h * dpr,
      turn: fig.phi, alpha: fig.alpha, ink, inked: fig.ink, ratio: dpr, gap });
  }

  /* The hand-over (the sheet's e-launch-landed): the veil leaves the band's strip, so from this frame the corner mark
     itself is the mark and the flight draws nothing more. */
  let landed = false;
  function landOnCorner() {
    if (landed || !veil) return;
    landed = true;
    const strip = stripBottom();
    if (veil.style && veil.style.setProperty) {
      if (strip) veil.style.setProperty("--e-launch-strip", strip + "px");
      if (veil.style.removeProperty) veil.style.removeProperty("background-color");
    }
    if (body && body.classList) body.classList.add("e-launch-landed");
    logo.holdHeader(false);
    if (ctx && canvas && ctx.clearRect) ctx.clearRect(0, 0, canvas.width, canvas.height);
  }

  /* A CUT IN THE LAST STRETCH, with the mark wholly inside the band's strip, leaves the corner to finish on the
     opening's own clock while the window arrives: the veil leaves at once except for the strip, the flight's canvas
     moves out of it and paints the strip alone, and the corner mark itself stays hidden until the landing. Earlier in
     the flight a cut lands at once. What waits for the landing waits for the corner's. */
  let finishing = false;
  function finishOnCorner() {
    const fig = currentOpeningFig, strip = fig && fig.band > 0 ? stripBottom() : 0;
    if (landed || !veil || !canvas || !strip || !body || fig.cy + fig.h / 2 > strip) return false;
    finishing = true;
    if (veil.style && veil.style.setProperty) {
      veil.style.setProperty("clip-path", "inset(" + strip + "px 0 0 0)");
      if (veil.style.removeProperty) veil.style.removeProperty("background-color");
    }
    canvas.classList.add("e-finishing");
    body.appendChild(canvas);
    body.classList.add("e-launch-finishing");
    if (win && win.requestAnimationFrame) rafId = win.requestAnimationFrame(renderFrame);
    // a window hidden mid-blend gets no frames, so the corner is given its mark by the clock as well
    setTimeout(() => { if (finishing) finished(); }, 600);
    return true;
  }
  function finished() {
    finishing = false;
    landed = true;
    if (canvas && canvas.remove) canvas.remove();
    if (body && body.classList) body.classList.remove("e-launch-finishing");
    logo.holdHeader(false);
    lmLanded();
  }

  function giveWay(reason) {
    if (state.ended) return;
    state.ended = true;
    state.reason = reason;
    launchStateRecord.reason = reason;
    if (reason === "key" || reason === "click" || reason === "wheel") {
      state.skipped = true;
    }
    off.forEach(f => f());
    unhold();
    if (failsafeTimer && typeof clearTimeout === "function") {
      clearTimeout(failsafeTimer);
      failsafeTimer = 0;
    }
    if (coverHoldTimer && typeof clearTimeout === "function") {
      clearTimeout(coverHoldTimer);
      coverHoldTimer = 0;
    }
    const now = (win && win.performance ? win.performance.now() : Date.now());
    state.ms = Math.round(now - t0);
    launchStateRecord.ms = state.ms;
    lmK = null;

    if (rafId && win && win.cancelAnimationFrame) {
      win.cancelAnimationFrame(rafId);
      rafId = 0;
    }

    const finalPhi = isStillMotion
      ? 0
      : (currentOpeningFig ? currentOpeningFig.phi : 0);

    logo.setMarkTurn(finalPhi, isStillMotion ? null : lastFrameTime);
    const quick = reason === "key" || reason === "click" || reason === "wheel";
    if (!(quick && finishOnCorner())) { landOnCorner(); logo.holdHeader(false); }

    const outMs = quick ? LAUNCH_QUICK_MS : (isStillMotion || reason === "still" ? 0 : 350);
    if (outMs === 0) {
      if (body && body.classList) {
        body.classList.remove("e-launch");
        body.classList.remove("e-launch-out");
        body.classList.remove("e-launch-landed");
      }
      if (body && body.style && body.style.removeProperty) {
        body.style.removeProperty("--e-launch-out");
      }
      if (veil && veil.remove) veil.remove();
    } else {
      if (body && body.style && body.style.setProperty) {
        body.style.setProperty("--e-launch-out", outMs + "ms");
      }
      if (body && body.classList) {
        body.classList.add("e-launch-out");
        body.classList.remove("e-launch");
      }
      if (veil) {
        if (veil.classList) veil.classList.add("e-going");
        setTimeout(() => {
          if (veil && veil.remove) veil.remove();
          if (body && body.classList) {
            body.classList.remove("e-launch-out");
            body.classList.remove("e-launch-landed");
          }
          if (body && body.style && body.style.removeProperty) {
            body.style.removeProperty("--e-launch-out");
          }
        }, outMs);
      } else {
        if (body && body.classList) {
          body.classList.remove("e-launch-out");
        }
      }
    }

    if (!finishing) lmLanded();
  }

  const armFailsafe = (ms) => {
    if (typeof setTimeout === "function") {
      if (failsafeTimer) clearTimeout(failsafeTimer);
      failsafeTimer = setTimeout(() => giveWay("failsafe"), ms);
    }
  };

  const waitReady = (win && win.__stubNoFramesAndNeverReady)
    ? new Promise(() => {})
    : Promise.resolve(o.ready);

  waitReady.then(() => {
    unhold();
    const f = typeof o.focus === "function" ? o.focus() : o.focus;
    if (f && loose()) {
      if (f.focus) f.focus({ preventScroll: true });
      if (held && typeof f.value === "string") {
        f.value += held;
        const Ev = (win && win.Event) || (typeof Event !== "undefined" ? Event : null);
        if (typeof Ev === "function" && f.dispatchEvent) f.dispatchEvent(new Ev("input", { bubbles: true }));
      }
    }
  });

  /* The veil ends the opening and then gets out of the way. The hit is read after that,
     so a control under the pointer takes the click; an empty part of the veil still eats it. */
  const controlOf = node => {
    for (let n = node; n && n !== body && n !== (doc && doc.documentElement); n = n.parentNode) {
      if (veil && (n === veil || (veil.contains && veil.contains(n)))) continue;
      const tag = String(n.tagName || "").toLowerCase();
      if (tag === "button" || tag === "a" || tag === "input" || tag === "select" || tag === "textarea") return n;
      if (typeof n.getAttribute === "function" && n.getAttribute("role") === "button") return n;
      const cls = " " + (typeof n.className === "string" ? n.className : "") + " ";
      if (cls.indexOf(" card ") >= 0 || cls.indexOf(" pill ") >= 0) return n;
    }
    return null;
  };
  const controlUnder = e => {
    if (!e || typeof e.clientX !== "number" || !doc || typeof doc.elementFromPoint !== "function") return null;
    return controlOf(doc.elementFromPoint(e.clientX, e.clientY));
  };
  on(win, "pointerdown", e => {
    const onVeil = !!(veil && (e.target === veil || (veil.contains && veil.contains(e.target))));
    giveWay("click");
    const ctrl = controlUnder(e);
    if (ctrl) {
      if (typeof ctrl.focus === "function") {
        try { ctrl.focus({ preventScroll: true }); } catch (_) { try { ctrl.focus(); } catch (__) {} }
      }
      /* Pressed at the release, as a native click is, and only when the up is on the same control, so a drag
         or a selection begun in the flight stays one; with the release's modifiers, which the pills' Ctrl+click
         reads. */
      if (onVeil && (e.button == null || e.button === 0) && win && win.addEventListener) {
        const onUp = u => {
          win.removeEventListener("pointerup", onUp, true);
          if (!u || (u.button != null && u.button !== 0)) return;
          const at = controlUnder(u);
          if (at !== ctrl) return;
          const M = win.MouseEvent;
          try {
            if (typeof M === "function" && ctrl.dispatchEvent) {
              ctrl.dispatchEvent(new M("click", { bubbles: true, cancelable: true, view: win, button: 0, detail: 1,
                clientX: u.clientX, clientY: u.clientY, shiftKey: !!u.shiftKey, ctrlKey: !!u.ctrlKey, altKey: !!u.altKey, metaKey: !!u.metaKey }));
            } else if (typeof ctrl.click === "function") ctrl.click();
          } catch (_) {}
        };
        win.addEventListener("pointerup", onUp, true);
      }
    } else if (onVeil) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, true);
  on(win, "keydown", () => giveWay("key"), true);
  on(win, "wheel", e => {
    const x = e && e.clientX, y = e && e.clientY;
    const dy = e ? +e.deltaY || 0 : 0;
    const dx = e ? +e.deltaX || 0 : 0;
    giveWay("wheel");
    if (typeof x !== "number" || !doc || typeof doc.elementFromPoint !== "function") return;
    for (let n = doc.elementFromPoint(x, y); n && n !== (doc && doc.documentElement); n = n.parentNode) {
      if (n.id === "pageScroll") {
        if (dy && typeof n.scrollTop === "number") n.scrollTop += dy;
        if (dx && typeof n.scrollLeft === "number") n.scrollLeft += dx;
        return;
      }
    }
  }, { passive: true, capture: true });

  if (win) {
    win.__launchOpeningState = () => ({
      get cx() { return currentOpeningFig ? currentOpeningFig.cx : 0; },
      get cy() { return currentOpeningFig ? currentOpeningFig.cy : 0; },
      get size() { return currentOpeningFig ? currentOpeningFig.w : 0; },
      get phase() { return currentOpeningFig ? currentOpeningFig.phi : 0; },
      get skipped() { return !!state.skipped; },
      get ended() { return !!state.ended; },
      get reason() { return state.reason; },
      get isStill() { return state.isStill; },
      get isFlightTurning() { return !state.isStill && !state.ended; }
    });
  }

  armFailsafe(FAILSAFE_MS);

  if (isStillMotion) {
    /* NO OPENING UNDER REDUCED MOTION: nothing is drawn over the
       window, which shows as soon as the page is ready, the corner mark still. */
    const stillVeil = doc && doc.createElement ? doc.createElement("div") : null;
    waitReady.then(() => giveWay("still"));
    return {
      giveWay,
      veil: stillVeil,
      get reason() { return state.reason; },
      get ended() { return state.ended; },
      get ms() { return state.ms; }
    };
  }

  if (doc && doc.createElement && body && body.appendChild) {
    veil = doc.createElement("div");
    veil.className = "e-launch-veil" + (o.app ? " " + o.app : "");
    canvas = doc.createElement("canvas");
    canvas.className = "e-opening";
    canvas.setAttribute("aria-hidden", "true");
    veil.appendChild(canvas);
    body.appendChild(veil);
    ctx = canvas.getContext ? canvas.getContext("2d") : null;
  }
  lmK = { ms: 0 };

  function renderFrame(now) {
    try {
      drawFrame(now);
    } catch (err) {
      giveWay("error");
    }
  }

  /* TIME DECIDES THE FRAME: once the first drawing is there each stands where the time does, so a slow computer leaves frames
     out and never plays the opening slower. Time the clock leaves out the failsafe leaves out too. */
  function drawFrame(now) {
    if (state.ended && !finishing) return;
    if (!launchStateRecord.first) launchStateRecord.first = now;
    const gap = Math.max(0, now - lastFrameTime), waited = !framed || (openingMs < START_MS && gap > LATE_MS && lates++ < START_LATES);
    const dt = waited ? Math.min(gap, 1000 / 60) : gap;
    framed = true;
    lastFrameTime = Math.max(lastFrameTime, now);
    openingMs += dt;
    if (waited) armFailsafe(FAILSAFE_MS - openingMs);
    if (lmK) lmK.ms = openingMs;
    const t = openingMs / 1000;
    const curW = (win && win.innerWidth) || 1280;
    const curH = (win && win.innerHeight) || 880;
    const fig = figureAt(t, curW, curH);
    currentOpeningFig = fig;

    // landed, the corner turns on by itself on the same frames
    if (t >= TIMING.TURN && !landed) logo.setMarkTurn(fig.phi, lastFrameTime);
    if (t >= TIMING.LAND) {
      if (finishing) { finished(); return; }
      landOnCorner();
    }

    if (ctx && canvas && !landed) {
      const dpr = (win && win.devicePixelRatio) || 1;
      /* canvas.width is an integer. Compare the rounded device pixels, or a fractional
         scale allocates the backing store on every frame. */
      const bw = Math.round(curW * dpr), bh = Math.round(curH * dpr);
      if (canvas.width !== bw || canvas.height !== bh) {
        canvas.width = bw;
        canvas.height = bh;
        if (ctx.setTransform) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        else if (ctx.scale) ctx.scale(dpr, dpr);
      }
      const ground = getGroundRgb(doc);
      if (ctx.clearRect) ctx.clearRect(0, 0, curW, curH);
      /* The ground in device pixels, so the band's edge falls on a pixel row: opaque below the strip and thinning over
         it, where the veil's own ground is lifted and the band itself shows through. */
      const strip = fig.band > 0 ? Math.round(stripBottom() * dpr) : 0;
      if (strip && veil && veil.style && veil.style.setProperty) veil.style.setProperty("background-color", "transparent");
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = rgb(ground);
      if (!finishing) ctx.fillRect(0, strip, bw, bh - strip);
      if (strip) {
        ctx.globalAlpha = 1 - fig.band;
        ctx.fillRect(0, 0, bw, strip);
        ctx.globalAlpha = 1;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawMark(fig, dpr, dt);
    }

    if (t >= TIMING.ARRIVE && !state.ended) {
      waitReady.then(() => giveWay("time"));
      return;
    }

    if ((!state.ended || finishing) && win && win.requestAnimationFrame) {
      rafId = win.requestAnimationFrame(renderFrame);
    }
  }

  /* o.shown runs its function once the window is on screen: the opening starts on that word, not on the next look. */
  let onScreen = typeof o.shown !== "function";
  function startOpening() {
    if (state.ended) return;
    if (!onScreen) {
      o.shown(() => { onScreen = true; startOpening(); });
      return;
    }
    if (isCovered()) {
      coverHoldTimer = setTimeout(startOpening, 150);
      return;
    }
    lastFrameTime = (win && win.performance ? win.performance.now() : Date.now());
    if (win && !(win.__stubNoFramesAndNeverReady) && win.requestAnimationFrame) {
      rafId = win.requestAnimationFrame(renderFrame);
    }
  }
  logo.holdHeader(true);
  startOpening();

  return {
    giveWay,
    veil,
    get reason() { return state.reason; },
    get ended() { return state.ended; },
    get ms() { return state.ms; }
  };
}

function launchState() {
  return launchStateRecord.reason ? { reason: launchStateRecord.reason, ms: launchStateRecord.ms, first: launchStateRecord.first } : null;
}

export {
  launchMark,
  launchState,
  whenLaunchLanded
};
