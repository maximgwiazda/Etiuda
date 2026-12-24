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

  const clamp = (x) => Math.max(0, Math.min(1, x));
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
    Mark.paintMark(g, { size: BOX, px: w, kind: o.kind, turn: o.turn || 0, colours: o.colours, dark: !!o.dark });
  }

  /* A CANVAS HOLDS THE DEVICE PIXELS OF ITS OWN BOX, as the browser snaps it, and is empty until they are known. It is painted
     again when they change, and when the theme, a class on the root or the body, or forced colours do. */
  const kept = new Map();
  let watched = false;
  function keep(canvas, again) {
    canvas.width = 0;
    const ro = new ResizeObserver((all) => {
      const e = all[all.length - 1], real = e.devicePixelContentBoxSize[0], css = e.contentBoxSize[0], r = devicePixelRatio || 1;
      // a ratio a browser only emulates is missing from its device pixels: more than a snap away, the page's own ratio counts
      const px = (d, c) => Math.abs(d - c * r) > 1 ? Math.round(c * r) : d;
      const w = px(real.inlineSize, css.inlineSize), h = px(real.blockSize, css.blockSize);
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
      again();
    });
    ro.observe(canvas, { box: "device-pixel-content-box" });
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
  let turns = false;
  const markTurn = () => clock.turn;
  const markTurns = () => turns;
  /** A turn set from outside is painted as it is on the next frame, not after the repaint's interval and not turned on first. */
  function setMarkTurn(turn) { clock.turn = turn; clock.last = null; clock.set = true; }
  function tick(ms) {
    const dt = clock.set ? 0 : clock.last === null ? 1 / 60 : (ms - clock.last) / 1000;
    clock.turn += TURN_RATE * Math.max(0, Math.min(MAX_STEP, dt));
    clock.last = ms;
  }

  /* THE HEADER'S MARK: the solid in the band's ink, turning on the page's frames and repainted every PAINT_MS, only while the
     page is shown and `still` answers false. Its ink is read when something could have changed it, never in a repaint. */
  function wireHeaderMark(o) {
    const canvas = o.canvas, g = canvas && canvas.getContext ? canvas.getContext("2d") : null;
    if (!g) return;
    let ink = null, raf = 0, painted = -Infinity;
    const draw = () => { if (canvas.width && canvas.height && ink) paint(g, canvas.width, canvas.height, { kind: "solid", turn: clock.turn, colours: ink }); };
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
      turns = !still && !document.hidden;
      if (turns && !raf) { clock.last = null; raf = requestAnimationFrame(frame); }
      if (!turns && raf) { cancelAnimationFrame(raf); raf = 0; }
      if (still) { clock.turn = 0; clock.last = null; }
      draw();
    }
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
        keep(this, () => {
          const w = this.width, h = this.height, dark = onDark(), sys = forced(), now = [w, h, dark, sys].join();
          if (!w || !h || (now === was && !sys)) return;
          was = now;
          paint(g, w, h, { kind: w >= LINES_STILL ? "lines" : "solid", colours: sys ? inkOf(this) : COLOURS[program][dark ? "dark" : "light"], dark });
        });
      }
      disconnectedCallback() { drop(this); }
    }, { extends: "canvas" });
  }

  /** THE MARK IN THE FLIGHT, over what `ctx` holds. at: x, y, w, h in real pixels, turn, alpha, ink (the header's, as inkOf answers)
      and inked, 0 to 1, how far the program's colours have become it. */
  function flightMark(program) {
    const one = document.createElement("canvas").getContext("2d"), sum = document.createElement("canvas").getContext("2d");
    return function (ctx, at) {
      const x = Math.floor(at.x) - 1, y = Math.floor(at.y) - 1, side = Math.ceil((Math.max(at.w, at.h) + 3) / 64) * 64;
      for (const g of [one, sum]) if (g.canvas.width !== side) g.canvas.width = g.canvas.height = side;
      const u = clamp(Math.log(at.w / LINES_TURN) / Math.log(CROSS_FROM / LINES_TURN)), lines = u * u * (3 - 2 * u), dark = onDark(), own = COLOURS[program][dark ? "dark" : "light"];
      const parts = [["lines", own, lines * (1 - at.inked)], ["solid", own, (1 - lines) * (1 - at.inked)], ["solid", at.ink, at.inked]].filter((p) => p[2] > 0);
      const draw = (p) => paint(one, at.w, at.h, { kind: p[0], colours: p[1], turn: at.turn, dark }, at.x - x, at.y - y);
      let from = one;
      if (parts.length === 1) draw(parts[0]);
      else {
        /* Added up by their shares, which sum to one: laid over one another, the see-through back would show each drawing through the next. */
        from = sum;
        sum.globalCompositeOperation = "source-over";
        sum.clearRect(0, 0, side, side);
        sum.globalCompositeOperation = "lighter";
        for (const p of parts) { draw(p); sum.globalAlpha = p[2]; sum.drawImage(one.canvas, 0, 0); }
        sum.globalAlpha = 1;
      }
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = at.alpha;
      ctx.drawImage(from.canvas, x, y);
      ctx.restore();
    };
  }

  return { TURN_RATE, inkOf, markTurn, markTurns, setMarkTurn, wireHeaderMark, stillMarkHtml, wireStillMarks, flightMark };
});
