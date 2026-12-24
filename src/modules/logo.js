/* THE LOGO IN A PROGRAM: the header's mark and its clock, the marks that stand still, and the mark in the opening's flight.
   turning.js draws every one of them, at the size it has on the screen in real pixels. BOTH PROGRAMS HOLD THESE TWO FILES
   BYTE FOR BYTE; what differs is the program's name, its header and its quiet switch, which the caller gives. A module system gets the
   maker and hands it turning.js's drawing; a page's script tags get the logo made. */
(function (root, make) {
  if (typeof module === "object" && module.exports) module.exports = make;
  else root.EtiudaLogo = make(root.EtiudaMark);
})(typeof self !== "undefined" ? self : this, function (Mark) {
  "use strict";

  // the set's schemes, left to right, on a light ground and on a dark one
  const COLOURS = {
    desk: { light: ["#0a5fd6", "#1f7df0", "#38a0ff"], dark: ["#2b86f5", "#409afc", "#6cbcff"] },
    studio: { light: ["#6a2be0", "#8148f0", "#a56bff"], dark: ["#8c5bff", "#a78bfa", "#c9a9ff"] }
  };
  /* Real pixels: a still mark is fine lines from LINES_STILL up, a moving one from LINES_TURN; the flight crosses from its
     lines to the solid between CROSS_FROM and LINES_TURN, so no frame changes the drawing at once. */
  const LINES_STILL = 200, LINES_TURN = Mark.LINES_FROM, CROSS_FROM = 3 * LINES_TURN;
  const TURN_RATE = 2 * Math.PI * 0.007, MAX_STEP = 1 / 30, PAINT_MS = 50, BOX = 100;
  const SLOW_MS = 35, SLOW_FRAMES = 8;
  /* Under a pixel wide, on a mark of 212, all its lines pale at once on a computer without a graphics side. So the flight's pass by
     shares, from LINES_MORE to LINES_LEAST, to one larger picture of them laid to size, drawn again only when it is PICTURE_MOST times
     the mark or the mark has turned by PICTURE_TURN: drawn so large in every frame, they cost such a computer a third of its frames. */
  const LINES_LEAST = 220, LINES_MORE = 420, PICTURE = 2, PICTURE_MOST = 3, PICTURE_TURN = 0.01;

  const clamp = (x) => Math.max(0, Math.min(1, x)), ease = (x) => x * x * (3 - 2 * x);
  const onDark = () => document.documentElement.getAttribute("data-theme") === "dark";
  const forced = () => typeof matchMedia === "function" && matchMedia("(forced-colors: active)").matches;
  /** An element's own colour as the drawing's stops; white where it cannot be read. */
  function inkOf(el) {
    const m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/.exec(String(getComputedStyle(el).color || ""));
    const c = m ? "#" + m.slice(1, 4).map((v) => Math.round(+v).toString(16).padStart(2, "0")).join("") : "#ffffff";
    return [c, c];
  }

  /** The mark alone on its canvas, w by h real pixels with its corner at x, y. */
  function paint(g, w, h, o, x, y) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, g.canvas.width, g.canvas.height);
    g.setTransform(w / BOX, 0, 0, h / BOX, x || 0, y || 0);
    Mark.paintMark(g, { size: BOX, px: o.px || w, kind: o.kind, turn: o.turn || 0, colours: o.colours, dark: !!o.dark });
  }

  /* A CANVAS HOLDS THE DEVICE PIXELS OF ITS OWN BOX, as the browser snaps it, and is empty until they are known. It is painted
     again when they change, when the theme, a class on the root or the body, or forced colours do, and when a lost context comes
     back (`again` is then told so). */
  const kept = new Map();
  let watched = false;
  function keep(canvas, again) {
    canvas.width = 0;
    const ro = new ResizeObserver((all) => {
      const e = all[all.length - 1], real = (e.devicePixelContentBoxSize || [])[0], css = e.contentBoxSize[0], r = devicePixelRatio || 1;
      // a ratio a browser only emulates is missing from its device pixels: more than a snap away, or with none given, the page's own ratio counts
      const px = (side) => real && Math.abs(real[side] - css[side] * r) <= 1 ? real[side] : Math.round(css[side] * r);
      const w = px("inlineSize"), h = px("blockSize");
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
      again();
    });
    try { ro.observe(canvas, { box: "device-pixel-content-box" }); } catch (e) { ro.observe(canvas, { box: "content-box" }); }
    canvas.oncontextrestored = () => again(true);
    kept.set(canvas, { ro, again });
    if (watched) return;
    watched = true;
    const all = () => kept.forEach((k) => k.again());
    new MutationObserver(all).observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme"] });
    if (document.body) new MutationObserver(all).observe(document.body, { attributes: true, attributeFilter: ["class"] });
    if (typeof matchMedia === "function") matchMedia("(forced-colors: active)").addEventListener("change", all);
  }
  function drop(canvas) {
    const k = kept.get(canvas);
    if (k) k.ro.disconnect();
    kept.delete(canvas);
  }

  /* ---- the one clock: the turn starts at rest and advances one capped step a frame, so a window that was hidden goes on
     from where it stopped ---- */
  const clock = { turn: 0, last: null, set: false };
  let turns = false, held = false, showHeader = () => {};
  const markTurn = () => clock.turn;
  const markTurns = () => turns;
  /** A turn set from outside is painted on the next frame, not after the repaint's interval: as it is, or turned on by the time since
      `ms`, the frame it was set for. */
  function setMarkTurn(turn, ms) { clock.turn = turn; clock.last = ms == null ? null : ms; clock.set = true; }
  /** Under the opening the header's mark is not seen: held, it asks for no frame and paints nothing, and let go it is painted at once. */
  function holdHeader(on) { if (held !== !!on) { held = !!on; showHeader(); } }
  function tick(ms) {
    const dt = clock.last !== null ? (ms - clock.last) / 1000 : clock.set ? 0 : 1 / 60;
    clock.turn += TURN_RATE * Math.max(0, Math.min(MAX_STEP, dt));
    clock.last = ms;
  }

  /* THE HEADER'S MARK: the solid in the band's ink, turning on the page's frames and repainted every PAINT_MS, only while the
     page is shown and `still` answers false. Its ink is read when something could have changed it, never in a repaint. A browser
     that gives no context shows `picture` in white in its place, standing. */
  function wireHeaderMark(o) {
    const canvas = o.canvas, g = canvas && canvas.getContext ? canvas.getContext("2d") : null;
    if (!g) {
      if (canvas && o.picture) canvas.style.cssText += ';background:url("' + o.picture + '") center/contain no-repeat;filter:brightness(0) invert(1)';
      return;
    }
    let ink = null, raf = 0, painted = -Infinity;
    const draw = () => { if (!held && canvas.width && canvas.height && ink) paint(g, canvas.width, canvas.height, { kind: "solid", turn: clock.turn, colours: ink }); };
    const frame = (ms) => {
      raf = requestAnimationFrame(frame);
      tick(ms);
      if (ms - painted < PAINT_MS && !clock.set) return;
      painted = ms;
      clock.set = false;
      // asked at each repaint too: a switch that flips with no class on the root sends no word here
      if (o.still()) sync(); else draw();
    };
    function sync() {
      const still = o.still();
      turns = !still && !document.hidden && !held;
      if (turns && !raf) { if (!clock.set) clock.last = null; raf = requestAnimationFrame(frame); }
      if (!turns && raf) { cancelAnimationFrame(raf); raf = 0; }
      if (still) { clock.turn = 0; clock.last = null; }
      draw();
    }
    showHeader = sync;
    document.addEventListener("visibilitychange", sync);
    keep(canvas, () => { ink = inkOf(canvas); sync(); });
  }

  /* A MARK THAT STANDS STILL is a canvas that paints itself wherever its markup lands: the program's colours, fine lines where it
     is large and the solid where it is small; the text's colour under forced colours. */
  const stillMarkHtml = (cls) => '<canvas is="etiuda-mark"' + (cls ? ' class="' + cls + '"' : "") + ' aria-hidden="true"></canvas>';
  function wireStillMarks(program) {
    if (typeof customElements === "undefined" || customElements.get("etiuda-mark")) return;
    customElements.define("etiuda-mark", class extends HTMLCanvasElement {
      connectedCallback() {
        const g = this.getContext("2d");
        let was = "";
        if (!g) return;
        keep(this, (lost) => {
          const w = this.width, h = this.height, dark = onDark(), sys = forced(), now = [w, h, dark, sys].join();
          if (!w || !h) { was = ""; return; }   // hidden, its bitmap is gone: the same size again is painted again
          if (now === was && !sys && !lost) return;
          was = now;
          paint(g, w, h, { kind: w >= LINES_STILL ? "lines" : "solid", colours: sys ? inkOf(this) : COLOURS[program][dark ? "dark" : "light"], dark });
        });
      }
      disconnectedCallback() { drop(this); }
    }, { extends: "canvas" });
  }

  /** THE MARK IN THE FLIGHT, over what `ctx` holds. at: x, y, w, h in real pixels, turn, alpha, ink (the header's, as inkOf answers)
      and inked, 0 to 1, how far the program's colours have become it; ratio, the screen's pixels to a point, and gap, the time since the
      frame before. Once SLOW_FRAMES in a row come later than SLOW_MS, more than a start's own stalls, the lines are drawn at one
      pixel a point, for good. */
  function flightMark(program) {
    const one = document.createElement("canvas").getContext("2d"), sum = document.createElement("canvas").getContext("2d");
    const picture = document.createElement("canvas").getContext("2d");
    let was = 0, from = 0, pictured = null;   // the picture's own scale, size, turn and theme
    /* The graphics side stops for up to half a second at a drawing it has not made before, and at a canvas of a new size: so the first
       frame, all but invisible, draws every part the flight will, and the canvases take the size the flight needs once. */
    let slow = 0, first = true;
    one.canvas.width = sum.canvas.width = picture.canvas.width = 0;
    return function (ctx, at) {
      if (slow < SLOW_FRAMES) slow = at.gap > SLOW_MS ? slow + 1 : 0;
      const k = slow >= SLOW_FRAMES && at.ratio > 1 ? 1 / at.ratio : 1;   // the lines' own scale
      const w = Math.max(at.w, at.h), x = Math.floor(at.x) - 1, y = Math.floor(at.y) - 1, side = (px) => Math.ceil((px + 3) / 64) * 64;
      const fit = (g, px) => { if (g.canvas.width < side(px)) g.canvas.width = g.canvas.height = side(1.25 * px); };
      const lines = ease(clamp(Math.log(at.w / LINES_TURN) / Math.log(CROSS_FROM / LINES_TURN))), dark = onDark(), own = COLOURS[program][dark ? "dark" : "light"];
      const shares = first ? [0.98, 0.01, 0.01] : [lines * (1 - at.inked), (1 - lines) * (1 - at.inked), at.inked];
      // from the size it shrinks from, and not while it stands or grows: there it turns fast, and the picture would be drawn in every frame
      if (!from && !first && at.w < was) from = Math.max(1.1 * LINES_LEAST, Math.min(LINES_MORE, k * was));
      was = at.w;
      const far = first ? 0.01 : !from ? 0 : clamp(Math.log(from / (k * at.w)) / Math.log(from / LINES_LEAST));
      const parts = [["lines", own, shares[0] * (1 - far), k], ["picture", own, shares[0] * far], ["solid", own, shares[1], 1], ["solid", at.ink, shares[2], 1]].filter((p) => p[2] > 0);
      // px in whole pixels: the drawing's margin changes at a size, and a corner of just that size must be met before the hand-over
      const draw = (g, kind, colours, s, left, top) => paint(g, s * at.w, s * at.h, { kind, colours, turn: at.turn, dark, px: Math.round(at.w) }, left, top);
      /* A part laid on g with the mark's corner at left, top: its own drawing, or the picture. */
      const lay = (g, p, left, top) => {
        g.imageSmoothingQuality = "medium";
        if (p[0] === "picture") {
          if (!pictured || Math.abs(at.turn - pictured.turn) > PICTURE_TURN || pictured.dark !== dark || pictured.w > PICTURE_MOST * at.w) {
            const s = Math.max(PICTURE * k, 1.1 * LINES_LEAST / at.w);
            fit(picture, Math.max(s * w, PICTURE * LINES_MORE));
            draw(picture, "lines", own, s, 2, 2);
            pictured = { w: s * at.w, h: s * at.h, side: side(s * w), turn: at.turn, dark };
          }
          const a = at.w / pictured.w, b = at.h / pictured.h;
          g.drawImage(picture.canvas, 0, 0, pictured.side, pictured.side, left - 2 * a, top - 2 * b, a * pictured.side, b * pictured.side);
          return;
        }
        const s = p[3], sx = left - Math.floor(left), sy = top - Math.floor(top), n = side(s * w);
        fit(one, s * w);
        draw(one, p[0], p[1], s, s * (1 + sx), s * (1 + sy));
        g.drawImage(one.canvas, 0, 0, n, n, Math.floor(left) - 1, Math.floor(top) - 1, n / s, n / s);
      };
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = at.alpha;
      if (parts.length === 1) lay(ctx, parts[0], at.x, at.y);
      else {
        /* Added up by their shares, which sum to one: laid over one another, the see-through back would show each drawing through the next. */
        const n = side(w);
        fit(sum, w);
        sum.globalCompositeOperation = "source-over";
        sum.clearRect(0, 0, n, n);
        sum.globalCompositeOperation = "lighter";
        for (const p of parts) { sum.globalAlpha = p[2]; lay(sum, p, at.x - x, at.y - y); }
        sum.globalAlpha = 1;
        ctx.drawImage(sum.canvas, 0, 0, n, n, x, y, n, n);
      }
      first = false;
      ctx.restore();
    };
  }

  return { TURN_RATE, inkOf, markTurn, markTurns, setMarkTurn, holdHeader, wireHeaderMark, stillMarkHtml, wireStillMarks, flightMark };
});
