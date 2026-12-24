/* THE MARK, TURNING, on a canvas: for whatever moves (the header, the launch, the empty screen, the installers).
   It needs nothing else, so a program can carry this one file. At turn 0 it is figure.js's still mark (validate.py holds the two together).

     paintMark(ctx, { size, turn, kind, colours, dark, px })

   size     the box's side in the context's units; the mark fills it, less its margin
   turn     in radians; the figure repeats exactly after pi, so a loop is pi long
   kind     "lines" or "solid"
   colours  the scheme's stops from left to right (etiuda-mark-geometry.json, schemes)
   dark     true on a dark ground
   px       the size on the screen in real pixels, which sets the solid's weight; left out, size

   The far side is translucent, so it stands on any ground, a moving one too; the solid's is denser where it crosses itself. Within a side the
   colour depends on x alone, so the order of its passes cannot be seen and nothing jumps as they change places. */
(function (root, make) { if (typeof module === "object" && module.exports) module.exports = make(); else root.EtiudaMark = make(); })(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const WIDE = 1.06, L = .15, BAND = .21, LINES = 15, PI = Math.PI, EDGE = Math.acos(L), N = 56;
  const mix = (a, b, k) => a + (b - a) * k, clamp = x => Math.min(1, Math.max(0, x)), smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
  const near = z => 1 / (1 - L * z), xAt = a => Math.sin(a) * near(Math.cos(a)), yAt = (a, s) => Math.sin(2 * (a - PI / 2 - s) / 3) * near(Math.cos(a)), XMAX = xAt(EDGE);
  const span = p => p % 2 ? [p * PI - (PI - EDGE), p * PI + (PI - EDGE)] : [p * PI - EDGE, p * PI + EDGE];
  const tall = {}, ymax = d => tall[d] || (tall[d] = (() => { let v = 0; for (let i = 0; i < 6000; i++) for (let j = 0; j <= 8; j++) v = Math.max(v, Math.abs(yAt(i / 6000 * 6 * PI, mix(-d, d, j / 8)))); return v; })());
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const ramp = (st, k) => { const n = st.length - 1, i = Math.min(n - 1, Math.floor(clamp(k) * n)), u = clamp(k) * n - i; return st[i].map((v, j) => mix(v, st[i + 1][j], u)); };

  /* THE SOLID'S COLOUR, on each side a function of x alone. The front is opaque; the back is see-through, so it stands on any ground and is denser
     where it crosses itself. Towards a turn the back becomes the front's own colour, whole, so the band runs round it with no seam. No shade anywhere. */
  const mixc = (a, b, k) => a.map((v, i) => mix(v, b[i], k)), K = a => (xAt(a) / XMAX + 1) / 2, inks = new Map();
  const curve = (st, k) => { const n = st.length - 1, t = clamp(k) * n, i = Math.min(n - 1, Math.floor(t)), u = t - i, p = j => st[Math.min(n, Math.max(0, j))];
    return [0, 1, 2].map(c => { const a = p(i - 1)[c], b = p(i)[c], d = p(i + 1)[c], e = p(i + 2)[c]; return Math.min(255, Math.max(0, .5 * (2 * b + (d - a) * u + (2 * a - 5 * b + 4 * d - e) * u * u + (3 * b - a - 3 * d + e) * u * u * u))); }); };
  function ink(colours, far, w, half) {   /* w and half as shares of the box; kept, since no turn changes it */
    const key = [colours, far, w.toFixed(5), half.toFixed(5)].join(); if (inks.has(key)) return inks.get(key); if (inks.size > 60) inks.clear();
    const st = colours.map(rgb), white = colours.every(c => /^#f{6}$/i.test(c)), tint = (c, z) => mixc(c, [26, 20, 96], (white ? 0 : .11) * Math.exp(-(z * z) / .09)), front = a => { const z = Math.cos(a); return tint(mixc(curve(st, K(a)), [255, 255, 255], .1 * smooth(.45, 1, z)), z); };
    const facing = k => { let lo = -EDGE, hi = EDGE; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (K(m) < k) lo = m; else hi = m; } return front((lo + hi) / 2); }, end = .6 * w + .0624, css = (k, c, v) => [clamp(k), "rgba(" + c.map(Math.round).join(",") + "," + v.toFixed(3) + ")"];
    const r = { front: [], back: [] }; for (let i = 0; i <= 48; i++) { const a = mix(-EDGE, EDGE, i / 48), b = mix(2 * PI - EDGE, EDGE, i / 48), z = Math.cos(b), k = K(b), into = Math.min(k, 1 - k) * 2 * half;
      r.front.push(css(K(a), front(a), 1)); r.back.push(css(k, mixc(facing(k), tint(curve(st, k), z > 0 ? z : z * 1.6), smooth(.75 * w, end, into)), mix(1, mix(far, 1, Math.pow(smooth(-1.05, L, z), 1.5)), smooth(.6 * w, end, into)))); }
    inks.set(key, r); return r;
  }

  function paintMark(g, o) {
    const S = o.size, px = o.px || S, solid = o.kind === "solid", turn = o.turn || 0, st = o.colours.map(rgb), far0 = o.dark ? .34 : .3;
    const margin = S / Math.max(px, 16) * (px <= 24 ? .25 : px <= 64 ? .5 : 1), d = solid ? mix(BAND, .14, clamp((64 - px) / 48)) : BAND;
    const w = S * (solid ? mix(.016, .05, clamp((72 - px) / 56)) : .0052 * Math.pow(13 / LINES, 1.1)), half = S / 2 - margin - w / 2, C = S / 2;
    const SX = half / XMAX, SY = ((half + w / 2) / WIDE - w / 2) / ymax(d), X = a => C + SX * xAt(a), Y = (a, s) => C + SY * yAt(a, s + turn);
    const far = mix(.42, .27, clamp((28 - px) / 8));
    const side = back => { const G = g.createLinearGradient(C - half, 0, C + half, 0); if (solid) { for (const [k, c] of ink(o.colours, far, w / S, half / S)[back ? "back" : "front"]) G.addColorStop(k, c); return G; }
      const [a0, a1] = back ? [EDGE, 2 * PI - EDGE] : [-EDGE, EDGE];
      for (let i = 0; i <= 14; i++) { const a = mix(a0, a1, i / 14), z = Math.cos(a), k = (xAt(a) / XMAX + 1) / 2, c = ramp(st, k), al = mix(far0, 1, smooth(-.45, .45, z));
        G.addColorStop(clamp(k), "rgba(" + c.map(Math.round).join(",") + "," + al.toFixed(3) + ")"); }
      return G; };
    g.save(); g.lineCap = g.lineJoin = "round";
    for (const back of [true, false]) { const G = side(back), path = new Path2D(), passes = [];
      for (let p = back ? 1 : 0; p < 6; p += 2) { const [a0, a1] = span(p), M = N, at = i => mix(a0, a1, i / M);
        if (!solid) { for (let j = 0; j < LINES; j++) { const s = mix(-d, d, j / (LINES - 1)); for (let i = 0; i <= M; i++) path[i ? "lineTo" : "moveTo"](X(at(i)), Y(at(i), s)); } continue; }
        const lo = [], hi = [];
        for (let i = 0; i <= M; i++) { const a = at(i); let t = -9, b = 9, e0 = yAt(a, turn - d), e1 = yAt(a, turn + d); for (let j = 0; j <= 16; j++) { const v = yAt(a, mix(-d, d, j / 16) + turn); if (v > t) t = v; if (v < b) b = v; }
          const Q = .012, hiR = Math.max(e0, e1), loR = Math.min(e0, e1); if (t <= hiR + 1e-9) t = hiR + Q * Math.log(1 + Math.exp((loR - hiR) / Q)); if (b >= loR - 1e-9) b = loR - Q * Math.log(1 + Math.exp((loR - hiR) / Q));
          lo.push([X(a), C + SY * b]); hi.push([X(a), C + SY * t]); }
        /* every band goes round the same way, so two that cross make one shape and not a hole */
        const ring = lo.concat(hi.reverse()); if (X(a0) > X(a1)) ring.reverse();
        const one = back ? new Path2D() : path; ring.forEach((q, i) => one[i ? "lineTo" : "moveTo"](q[0], q[1])); one.closePath(); passes.push(one); }
      if (!solid) { g.strokeStyle = G; g.lineWidth = w * (back ? .88 : 1.06); g.stroke(path); }
      else if (!back) { g.fillStyle = g.strokeStyle = G; g.lineWidth = w; g.fill(path); g.stroke(path); }
      else for (const one of passes) {   /* each pass behind is translucent; its fill and its rim must not add up, two passes must: drawn whole on a layer, then coloured */
        const c = layer && layer.width === g.canvas.width && layer.height === g.canvas.height ? layer : layer = new OffscreenCanvas(g.canvas.width, g.canvas.height), h = c.getContext("2d");
        h.resetTransform(); h.globalCompositeOperation = "source-over"; h.clearRect(0, 0, c.width, c.height); h.setTransform(g.getTransform()); h.fillStyle = h.strokeStyle = "#000"; h.lineJoin = "round"; h.lineWidth = w; h.fill(one); h.stroke(one);
        h.globalCompositeOperation = "source-in"; h.fillStyle = G; h.fillRect(0, 0, S, S); g.save(); g.resetTransform(); g.drawImage(c, 0, 0); g.restore(); } }
    g.restore();
  }
  let layer = null;
  return { paintMark, LINES_FROM: 80 };
});
