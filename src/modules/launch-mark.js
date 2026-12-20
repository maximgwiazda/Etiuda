/* THE OPENING (board 957, decisions 30 and 31):
 * First-round variant A, the desk's turn phiIcon 90 degrees (c-open), ink #2881ea over window ground (theme token),
 * landing in the header's corner mark (.brand svg) with no jump, then the window arriving; nothing of UI before landing
 * but the band, which comes up under the flight's last stretch while the mark takes the corner's colours, so the
 * hand-over changes no pixel.
 * Under reduced motion: no opening; window shows as soon as ready, corner mark still. A key, click or wheel skips it. */
import { fifthMarkFrame, fifthStroke, setFifthPhase } from "./fifth.js";

const LAUNCH_R = 7, LAUNCH_MIN_MS = 1100, LAUNCH_OUT_MS = 350, LAUNCH_QUICK_MS = 140, LAUNCH_MAX_MS = 4000;
const OPENING_INK = "#2881ea";
const PHI_ICON = 90 * Math.PI / 180; // the desk: 90 degrees (c-open, the one logo)
const W0 = 2 * Math.PI * 0.007; // 0.007 Hz detune rate in rad/s
const KF = 150 / 212;
const LW = 20 * KF;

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

/* THE PAGE IS NEVER LEFT HIDDEN: whatever happens to the frames or to the page's
   ready, the window is given way 1.5 s after the opening would have arrived. A page shown before ready beats one never shown. */
const FAILSAFE_MS = Math.round(TIMING.ARRIVE * 1000) + 1500;
/* A gap shorter than a 240 Hz frame is a repeated stamp, not a display frame: counted, it would cap every later
   step at a few milliseconds and the opening would crawl to the failsafe. */
const SHORTEST_FRAME_MS = 1000 / 240;

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, f) => a.map((v, i) => Math.round(v * f + b[i] * (1 - f)));
const rgb = (c) => "rgb(" + c.join(",") + ")";
const cl = (x) => Math.max(0, Math.min(1, x));
const ease = (x) => { const u = cl(x); return u * u * (3 - 2 * u); };
const eo = (x) => 1 - Math.pow(1 - cl(x), 3);
const eio = (x) => { const u = cl(x); return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; };

const WHITE = [255, 255, 255];
const INK_RGB = hex(OPENING_INK);

const pt = (t, phi) => [
  128 + 96 * KF * Math.sin(3 * t + phi),
  128 + 96 * KF * Math.sin(2 * t),
  Math.cos(3 * t + phi)
];

const lerpAt = (a, b, f) => ({
  cx: a.cx + (b.cx - a.cx) * f,
  cy: a.cy + (b.cy - a.cy) * f,
  k: a.k * Math.pow(b.k / a.k, f)
});

/* A CSS length at the device pixel it is painted from: the band's foot and the corner's canvas are both painted on whole
   device pixels, so what hands over to them aims there, or both step by a part of a pixel at a fractional scale. */
function onPixel(v) {
  const dpr = (typeof globalThis !== "undefined" && globalThis.devicePixelRatio) || 1;
  return Math.round(v * dpr) / dpr;
}

function cornerTarget() {
  const svg = (typeof document !== "undefined" && typeof document.querySelector === "function")
    && (document.querySelector(".brand-tile svg") || document.querySelector(".brand svg"));
  if (svg) {
    const q = svg.getBoundingClientRect(), left = onPixel(q.left), top = onPixel(q.top);
    const r = { left, top, width: q.width, height: q.height };
    const path = typeof svg.querySelector === "function" ? svg.querySelector("path") : null;
    const mf = fifthMarkFrame(svg, path && path.parentElement), u = r.width / mf.w;
    // the figure's centre where the mark's frame puts it, and its scale from this flight's fit to the mark's own size
    return {
      cx: r.left + (128 * mf.sc + mf.tx - mf.x0) * u,
      cy: r.top + (128 * mf.sc + mf.ty - mf.y0) * (r.height / mf.h),
      k: u * mf.sc / KF,
      w: r.width,
      h: r.height
    };
  }
  // the header's frame as template.html writes it
  return {
    cx: 14 + 12.5,
    cy: 6 + 12.5,
    k: (25 / 290.9091) * 1.195755 / KF,
    w: 25,
    h: 25
  };
}

function bigTarget(W, H) {
  const w = W || 1280, h = H || 880;
  return { cx: w / 2, cy: h / 2 - 10, k: 300 / 150 };
}

function cornerPhase(t) {
  return PHI_ICON + W0 * (t - TIMING.TURN);
}

/* The flight's ease: off gently, then a long settle, so the mark is inside the band's strip for the flight's last stretch
   while the band comes up under it and it takes the corner's colours (band and ink, 0 to 1). */
const settle = (x) => { const u = 1 - cl(x); return 1 - Math.pow(u, 6) * (1 + 6 * (1 - u)); };

/** The figure position, scale, phase and blend across opening time t in seconds. */
function figureAt(t, W, H) {
  const big = bigTarget(W, H);
  const phi = t < TIMING.TURN ? PHI_ICON - Math.PI * 0.85 * (1 - eio(t / TIMING.TURN)) : cornerPhase(t);
  const band = ease((t - TIMING.BAND) / TIMING.BAND_IN);
  const ink = ease((t - TIMING.INK) / (TIMING.LAND - TIMING.INK));
  if (t < TIMING.FLY) {
    return {
      cx: big.cx,
      cy: big.cy + 18 * (1 - eo(t / TIMING.RISE)),
      k: big.k * (0.9 + 0.1 * eo(t / TIMING.GROW)),
      phi, band, ink,
      alpha: ease(t / TIMING.FADE_IN)
    };
  }
  const c0 = cornerTarget();
  if (t < TIMING.LAND) {
    const f = settle((t - TIMING.FLY) / (TIMING.LAND - TIMING.FLY));
    const geom = lerpAt(big, c0, f);
    const arc = Math.sin(Math.PI * f) * 40;
    return { cx: geom.cx - arc * 0.3, cy: geom.cy - arc, k: geom.k, phi, band, ink, alpha: 1 };
  }
  return { cx: c0.cx, cy: c0.cy, k: c0.k, phi, band: 1, ink: 1, alpha: 1 };
}

function drawLine(ctx, phi, at, opt) {
  if (!ctx) return;
  const o = opt || {};
  const N = o.n || 520;
  const depth = o.depth == null ? 1 : o.depth;
  const far = o.far == null ? 0.4 : o.far;
  const near = Array.isArray(o.colour) ? o.colour : (typeof o.colour === "string" ? hex(o.colour) : INK_RGB);
  const bg = Array.isArray(o.bg) ? o.bg : (typeof o.bg === "string" ? hex(o.bg) : [247, 248, 250]);

  const segs = [];
  for (let j = 0; j < N; j++) {
    const a = (2 * Math.PI * j) / N, b = (2 * Math.PI * (j + 1)) / N;
    const p = pt(a, phi), q = pt(b, phi);
    segs.push([p, q, (p[2] + q[2]) / 2]);
  }
  if (depth > 0) segs.sort((u, v) => u[2] - v[2]);

  ctx.lineCap = "round";
  ctx.lineWidth = LW * at.k;

  for (const [p, q, z] of segs) {
    const u = z * 0.5 + 0.5;
    const L = far + (1 - far) * u * u * (3 - 2 * u);
    const f = 1 - depth * (1 - L);
    ctx.strokeStyle = rgb(mix(near, bg, f));
    ctx.globalAlpha = o.alpha == null ? 1 : o.alpha;
    ctx.beginPath();
    ctx.moveTo(at.cx + (p[0] - 128) * at.k, at.cy + (p[1] - 128) * at.k);
    ctx.lineTo(at.cx + (q[0] - 128) * at.k, at.cy + (q[1] - 128) * at.k);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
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

/* ---- Backward compatibility stubs for figure & lattice ---- */
const LM_A = 96, LM_FINE = 4000, LM_INK = 150, LM_BOX = 256, LM_T0 = 3 * Math.PI / 4, LM_T1 = 7 * Math.PI / 4, LM_FAR = 0.6;
const LM_SPACING = 0.6, LM_PX = 280, LM_STEP = 3.5, LM_FEATHER = LM_STEP / 2, LM_DOT = 1.05, LM_PHI0 = Math.PI / 4;
// The archived flat mark's group transform; anything drawn from this lattice takes the agreed figure instead.
const LM_G = { a: 1.0581, b: 0, c: 0, d: 1.0581, e: -7.441, f: -7.441 };

function launchFigure(R) {
  function pass(phi) {
    const fine = [];
    for (let i = 0; i <= LM_FINE; i++) {
      const t = LM_T0 + (LM_T1 - LM_T0) * i / LM_FINE;
      fine.push([128 + LM_A * Math.sin(3 * t + phi), 128 + LM_A * Math.sin(2 * t), t]);
    }
    const out = [fine[0]]; let acc = 0;
    for (let i = 1; i < fine.length; i++) {
      acc += Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1]);
      if (acc >= R * LM_SPACING) { out.push(fine[i]); acc = 0; }
    }
    out.push(fine[fine.length - 1]);
    return out;
  }
  let fitStd = null;
  function fit() {
    if (fitStd) return fitStd;
    const c = pass(LM_PHI0);
    const x1 = Math.min(...c.map(p => p[0] - R)), x2 = Math.max(...c.map(p => p[0] + R));
    const y1 = Math.min(...c.map(p => p[1] - R)), y2 = Math.max(...c.map(p => p[1] + R));
    const k = LM_INK / Math.max(x2 - x1, y2 - y1);
    return fitStd = { k: k, ox: LM_BOX / 2 - k * (x1 + x2) / 2, oy: LM_BOX / 2 - k * (y1 + y2) / 2 };
  }
  function band(phi) {
    const f = fit(), out = [];
    pass(phi).forEach(p => {
      const z = Math.cos(3 * p[2] + phi);
      out.push([p[0] * f.k + f.ox, p[1] * f.k + f.oy, z]);
      out.push([(LM_BOX - p[0]) * f.k + f.ox, p[1] * f.k + f.oy, -z]);
    });
    return out;
  }
  const radius = () => R * fit().k;
  const light = z => { const u = z * 0.5 + 0.5; return LM_FAR + (1 - LM_FAR) * u * u * (3 - 2 * u); };
  function lay(phi, to, rad, feather, lat, out) {
    out.fill(0);
    const o = [0, 0];
    band(phi).forEach(p => {
      o[0] = p[0]; o[1] = p[1]; to(o);
      const lum = light(p[2]);
      const i0 = Math.max(0, Math.ceil((o[0] - rad - lat.x0) / lat.step)), i1 = Math.min(lat.nx - 1, Math.floor((o[0] + rad - lat.x0) / lat.step));
      const j0 = Math.max(0, Math.ceil((o[1] - rad - lat.y0) / lat.step)), j1 = Math.min(lat.ny - 1, Math.floor((o[1] + rad - lat.y0) / lat.step));
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const d = Math.hypot(lat.x0 + i * lat.step - o[0], lat.y0 + j * lat.step - o[1]);
          if (d >= rad) continue;
          const v = Math.min(1, (rad - d) / feather) * lum, k = j * lat.nx + i;
          if (v > out[k]) out[k] = v;
        }
      }
    });
    return out;
  }
  return { R, pass, fit, band, radius, light, lay };
}

function launchLattice(F) {
  const s = LM_PX / LM_BOX, m = LM_G;
  const to = o => { const u = o[0], v = o[1]; o[0] = s * (m.a * u + m.c * v + m.e); o[1] = s * (m.b * u + m.d * v + m.f); };
  const rad = F.radius() * s * Math.hypot(m.a, m.b), o = [0, 0];
  let x1 = Infinity, x2 = -Infinity, y1 = Infinity, y2 = -Infinity;
  F.band(LM_PHI0).forEach(p => {
    o[0] = p[0]; o[1] = p[1]; to(o);
    x1 = Math.min(x1, o[0]); x2 = Math.max(x2, o[0]); y1 = Math.min(y1, o[1]); y2 = Math.max(y2, o[1]);
  });
  const pad = rad + LM_STEP, half = LM_STEP / 2;
  const i0 = Math.max(0, Math.floor((x1 - pad - half) / LM_STEP)), i1 = Math.min(Math.floor(LM_PX / LM_STEP) - 1, Math.ceil((x2 + pad - half) / LM_STEP));
  const j0 = Math.max(0, Math.floor((y1 - pad - half) / LM_STEP)), j1 = Math.min(Math.floor(LM_PX / LM_STEP) - 1, Math.ceil((y2 + pad - half) / LM_STEP));
  return { lat: { x0: half + i0 * LM_STEP, y0: half + j0 * LM_STEP, step: LM_STEP, nx: i1 - i0 + 1, ny: j1 - j0 + 1 }, to, rad };
}

function launchPlace(C, r, phi, o) {
  C.at(r.t, phi, o);
  const x = o[0] + r.a * o[2] - r.b * o[3], y = o[1] + r.a * o[3] + r.b * o[2];
  o[0] = x; o[1] = y; return o;
}

function launchRiders(F, L, rest, rnd, phi) {
  return { C: { at: (t, p, o) => { o[0] = 0; o[1] = 0; o[2] = 1; o[3] = 0; return o; } }, list: [] };
}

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
  setTimeout(once, LAUNCH_MAX_MS);
}

function stopLaunchMark(all) {
  const k = lmK;
  if (!k || (k.launch && all !== true)) return;
  if (k.cv && k.cv.parentNode) k.cv.remove();
  lmK = null;
  lmLanded();
}

function syncLaunchMark(host, opts) {
  if (!host) { stopLaunchMark(false); return; }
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
  let framed = false;
  let frameGap = 1000 / 60;
  /* The median of the last five counted gaps, from a 60 Hz start. A stall is longer than
     two of these and longer than a 60 Hz frame, so it is not a sample: sampling it would lift the two-frame cap. */
  const gapSamples = [frameGap, frameGap, frameGap, frameGap, frameGap];
  const medianGap = () => {
    const s = gapSamples.slice().sort((a, b) => a - b);
    return s[(s.length - 1) >> 1];
  };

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
  currentOpeningFig = isStillMotion ? { cx: 0, cy: 0, k: 0, phi: PHI_ICON } : figureAt(0, W, H);

  function syncCorner(phi) {
    setFifthPhase(phi);
  }

  const brandTile = () => doc && typeof doc.querySelector === "function" ? doc.querySelector(".brand-tile") : null;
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
  // The corner mark's own ink, which the flight's ink turns into.
  let inkAt = null;
  function cornerInk() {
    if (!inkAt) {
      const tile = brandTile(), gcs = win && win.getComputedStyle;
      const c = tile && typeof gcs === "function" ? String(gcs.call(win, tile).color || "") : "";
      const m = c.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/);
      inkAt = m ? [+m[1], +m[2], +m[3]] : /^#[0-9a-f]{6}$/i.test(c) ? hex(c) : WHITE;
    }
    return inkAt;
  }
  /* THE MARK AS THE CORNER PAINTS IT (fifthStroke), over whatever lies under it, in a box of its own that is then laid
     on the flight's canvas. False where no pixels can be read. */
  let lit = null, lum = null;
  function drawLit(fig, colour, dpr) {
    if (!lit) { lit = doc.createElement("canvas"); lum = doc.createElement("canvas"); }
    const lc = lit.getContext ? lit.getContext("2d", { willReadFrequently: true }) : null;
    const lx = lum.getContext ? lum.getContext("2d", { willReadFrequently: true }) : null;
    const probe = lc && typeof lc.getImageData === "function" ? lc.getImageData(0, 0, 1, 1) : null;
    if (!lx || !probe || !probe.data) return false;
    const ext = (96 * KF + LW) * fig.k + 2;
    const x0 = Math.floor((fig.cx - ext) * dpr), y0 = Math.floor((fig.cy - ext) * dpr);
    const w = Math.ceil((fig.cx + ext) * dpr) - x0, h = Math.ceil((fig.cy + ext) * dpr) - y0;
    for (const c of [lit, lum]) {
      if (c.width !== w) c.width = w;
      if (c.height !== h) c.height = h;
    }
    const u = KF * fig.k * dpr;
    fifthStroke({ cv: lit, ctx: lc, lc: lum, lx }, fig.phi, rgb(colour), fig.cx * dpr - x0, fig.cy * dpr - y0, u, u);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = fig.alpha;
    ctx.drawImage(lit, x0, y0);
    ctx.globalAlpha = 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return true;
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
    if (ctx && canvas && ctx.clearRect) ctx.clearRect(0, 0, canvas.width, canvas.height);
  }

  /* A CUT IN THE LAST STRETCH, with the mark wholly inside the band's strip, leaves the corner to finish on the
     opening's own clock while the window arrives: the veil leaves at once except for the strip, the flight's canvas
     moves out of it and paints the strip alone, and the corner mark itself stays hidden until the landing. Earlier in
     the flight a cut lands at once. What waits for the landing waits for the corner's. */
  let finishing = false;
  function finishOnCorner() {
    const fig = currentOpeningFig, strip = fig && fig.band > 0 ? stripBottom() : 0;
    if (landed || !veil || !canvas || !strip || !body || fig.cy + (96 * KF + LW / 2) * fig.k > strip) return false;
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
    if (lmK && lmK.launch) lmK = null;

    if (rafId && win && win.cancelAnimationFrame) {
      win.cancelAnimationFrame(rafId);
      rafId = 0;
    }

    const finalPhi = isStillMotion
      ? PHI_ICON
      : (currentOpeningFig ? currentOpeningFig.phi : PHI_ICON);

    syncCorner(finalPhi);
    const quick = reason === "key" || reason === "click" || reason === "wheel";
    if (!(quick && finishOnCorner())) landOnCorner();

    const brandTile = doc && typeof doc.querySelector === "function" && doc.querySelector(".brand-tile");
    if (!isStillMotion && brandTile && !brandTile.classList.contains("brand-turning")) {
      brandTile.classList.add("brand-turning");
    }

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

  const armFailsafe = () => {
    if (typeof setTimeout === "function") {
      failsafeTimer = setTimeout(() => giveWay("failsafe"), FAILSAFE_MS);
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
      get size() { return currentOpeningFig ? currentOpeningFig.k * 256 : 0; },
      get phase() { return currentOpeningFig ? currentOpeningFig.phi : PHI_ICON; },
      get skipped() { return !!state.skipped; },
      get ended() { return !!state.ended; },
      get reason() { return state.reason; },
      get isStill() { return state.isStill; },
      get isFlightTurning() { return !state.isStill && !state.ended; }
    });
  }

  armFailsafe();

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
  stopLaunchMark(true);
  lmK = { launch: true, host: veil, cv: canvas, ctx: ctx, ms: 0 };

  function renderFrame(now) {
    try {
      drawFrame(now);
    } catch (err) {
      giveWay("error");
    }
  }

  function drawFrame(now) {
    if (state.ended && !finishing) return;
    if (!launchStateRecord.first) launchStateRecord.first = now;
    const dt = Math.max(0, now - lastFrameTime);
    if (framed && dt >= SHORTEST_FRAME_MS && dt <= Math.max(2 * frameGap, 1000 / 60) + 1e-4) {
      gapSamples.push(dt);
      gapSamples.shift();
      frameGap = medianGap();
    }
    const step = Math.min(dt, 2 * frameGap);
    framed = true;
    lastFrameTime = Math.max(lastFrameTime, now);
    openingMs += step;
    if (lmK) lmK.ms = openingMs;
    const t = openingMs / 1000;
    const curW = (win && win.innerWidth) || 1280;
    const curH = (win && win.innerHeight) || 880;
    const fig = figureAt(t, curW, curH);
    currentOpeningFig = fig;

    if (t >= TIMING.TURN) syncCorner(fig.phi);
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
      const colour = mix(cornerInk(), INK_RGB, fig.ink);
      if (!((fig.band > 0 || fig.ink > 0) && drawLit(fig, colour, dpr))) {
        drawLine(ctx, fig.phi, fig, { depth: 1, far: 0.4, colour, bg: ground, alpha: fig.alpha });
      }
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
  LAUNCH_R,
  LAUNCH_MIN_MS,
  LAUNCH_MAX_MS,
  launchFigure,
  launchLattice,
  launchRiders,
  launchPlace,
  launchMark,
  launchState,
  syncLaunchMark,
  stopLaunchMark,
  whenLaunchLanded
};
