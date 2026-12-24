/* The program's part of the logo (src/modules/logo.js): when a mark is painted, at what size, in which drawing and ink.
 *
 *   node tests/mark-layout.mjs
 *
 * The drawing itself (turning.js) is the logo set's file, held to its bytes by tests/one-logo.mjs; here a recorder stands in
 * its place. The header's mark is repainted every 50 ms for as long as the page is shown, so a repaint that laid the page
 * out or read a style would be paid twenty times a second.
 *
 * HOW A LAYOUT IS COUNTED. The stand-in has no browser. A frame counts one layout when something in it set a canvas's size,
 * read a size or a box, or changed a class or an attribute. The clock is run for 400 ms first and the counters are then
 * zeroed. The window is 1700 ms of frames 1/60 s apart, the length a language switch is measured over.
 *
 * Observers are recorded and stay quiet until a leg fires one, so the window fires none: a read that lives in an observer is
 * not a read in that window. The device-pixel box is fired as the browser fires it, with its own two sizes.
 */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const EXPECTED = 23;
const DT = 1000 / 60, SETTLE = 400, WINDOW = 1700;

let asserted = 0, failed = 0;
function check(cond, line) {
  asserted++;
  if (!cond) failed++;
  process.stdout.write((cond ? "  ok   " : "  FAIL ") + line + "\n");
}
const read = (...p) => fs.readFileSync(path.join(ROOT, ...p), "utf8");
const LOGO = read("src", "modules", "logo.js");

function makeLab(theme) {
  let seq = 0, frames = [], defined = null;
  const lab = { layouts: 0, styleReads: 0, sizeReads: 0, paints: [], laid: [], dirty: false, t: 0, ros: [], mos: [], media: [], forced: false, onDoc: {} };
  const mark = () => { lab.dirty = true; };
  class Canvas {
    constructor() {
      this.w = 300; this.h = 150;   // what a browser makes until something sizes it
      this.ctx = { canvas: this, m: null, setTransform(...m) { this.m = m; }, clearRect() {}, save() {}, restore() {},
        drawImage(from) { lab.laid.push({ from, on: this.canvas, share: this.globalAlpha, how: this.globalCompositeOperation }); } };
    }
    get width() { return this.w; } set width(v) { mark(); this.w = v; }
    get height() { return this.h; } set height(v) { mark(); this.h = v; }
    get clientWidth() { lab.sizeReads++; mark(); return 25; }
    getBoundingClientRect() { lab.sizeReads++; mark(); return { left: 14, top: 6, width: 25, height: 25 }; }
    getContext() { return this.ctx; }
  }
  const el = () => { const s = new Set(); return { s, classList: { contains: c => s.has(c), add: c => s.add(c), remove: c => s.delete(c) } }; };
  const body = el(), root = Object.assign(el(), { theme: theme || "light", getAttribute: n => n === "data-theme" ? root.theme : null });
  const sb = {
    devicePixelRatio: 1, console, HTMLCanvasElement: Canvas,
    document: { hidden: false, body, documentElement: root, createElement: () => new Canvas(), addEventListener: (ev, fn) => { (lab.onDoc[ev] = lab.onDoc[ev] || []).push(fn); } },
    customElements: { get: () => defined, define: (n, C, o) => { defined = C; lab.defined = [n, o && o.extends]; } },
    getComputedStyle: () => { lab.styleReads++; return { color: lab.forced ? "rgb(0, 0, 0)" : body.s.has("deep") ? "rgb(255, 255, 255)" : "rgb(15, 23, 42)" }; },
    matchMedia: q => { const r = { q, fns: [] }; lab.media.push(r); return { get matches() { return lab.forced; }, addEventListener: (t, fn) => r.fns.push(fn) }; },
    requestAnimationFrame: fn => { frames.push({ id: ++seq, fn }); return seq; },
    cancelAnimationFrame: id => { frames = frames.filter(f => f.id !== id); },
    MutationObserver: class { constructor(cb) { this.cb = cb; } observe(t, o) { lab.mos.push({ cb: this.cb, t, names: o.attributeFilter }); } disconnect() {} },
    ResizeObserver: class { constructor(cb) { this.cb = cb; } observe(t, o) { if (lab.refuses && o && o.box === "device-pixel-content-box") throw new TypeError("not a box"); lab.ros.push({ cb: this.cb, t, box: o && o.box, me: this }); } disconnect() { lab.ros = lab.ros.filter(r => r.me !== this); } }
  };
  sb.self = sb;
  sb.EtiudaMark = { LINES_FROM: 80, paintMark: (g, o) => lab.paints.push(Object.assign({ m: g.m, on: g.canvas, at: sb.EtiudaLogo.markTurn(), t: lab.t }, o)) };
  vm.runInNewContext(LOGO, sb);
  Object.assign(lab, { logo: sb.EtiudaLogo, sb, body, root, Canvas, still: false, canvas: new Canvas(),
    make: () => { const c = new defined(); c.connectedCallback(); return c; },
    box: (c, css, real) => lab.ros.filter(r => r.t === c && r.box === "device-pixel-content-box").forEach(r => r.cb([{
      contentBoxSize: [{ inlineSize: css, blockSize: css }], devicePixelContentBoxSize: [{ inlineSize: real, blockSize: real }] }])),
    attr: (t, name) => lab.mos.filter(o => o.t === t && o.names.includes(name)).forEach(o => o.cb()),
    flip: () => { lab.forced = !lab.forced; lab.media.forEach(r => r.fns.forEach(fn => fn({ matches: lab.forced }))); },
    shown: on => { sb.document.hidden = !on; (lab.onDoc.visibilitychange || []).forEach(fn => fn()); },
    zero: () => { lab.layouts = lab.styleReads = lab.sizeReads = 0; lab.paints = []; },
    waiting: () => frames.length,
    play: ms => { const end = lab.t + ms; while (lab.t < end - 0.01) { lab.t += DT; const run = frames; frames = []; lab.dirty = false; run.forEach(x => x.fn(lab.t)); if (lab.dirty) lab.layouts++; } } });
  return lab;
}
function headerLab() {
  const lab = makeLab();
  lab.logo.wireHeaderMark({ canvas: lab.canvas, still: () => lab.still });
  lab.fresh = [lab.canvas.w, lab.paints.length];
  lab.box(lab.canvas, 25, 25);
  lab.play(SETTLE);
  lab.zero();
  return lab;
}
const quiet = l => l.layouts === 0 && l.styleReads === 0 && l.sizeReads === 0;
const INK = "#0f172a", all = (p, c) => p.colours.every(x => x === c);
const last = l => l.paints[l.paints.length - 1] || { colours: [] };

const header = headerLab();
header.play(WINDOW);
const ps = header.paints;
check(quiet(header), "898a the header's mark over 1700 ms lays out " + header.layouts + " time(s), reads style " + header.styleReads + " time(s) and a size " + header.sizeReads + " time(s)");
check(ps.length >= 28 && ps.length <= 36 && ps.every((p, i) => p.kind === "solid" && p.px === 25 && p.size === 100 && p.m[0] === 0.25 && p.m[3] === 0.25 && p.m[4] === 0
  && all(p, INK) && p.turn === p.at && (!i || p.turn > ps[i - 1].turn)),
  "898b it paints the solid " + ps.length + " times in the band's ink, at the bitmap's own width, each turned on from the one before");
const span = ps[ps.length - 1].turn - ps[0].turn, want = 2 * Math.PI * 0.007 * (ps[ps.length - 1].t - ps[0].t) / 1000;
check(Math.abs(span / want - 1) < 0.001, "898h the turn keeps its rate, one round in 1/0.007 s: " + span.toFixed(4) + " rad where " + want.toFixed(4) + " is due");
check(header.fresh[0] === 0 && header.fresh[1] === 0 && header.canvas.w === 25,
  "898g the bitmap is empty and unpainted until its box is known, then the box's own 25: never the browser's 300 by 150 squeezed");

const band = headerLab();
band.body.s.add("deep"); band.attr(band.body, "class");
const atOnce = band.paints.length === 1 && all(last(band), "#ffffff");
band.zero(); band.play(80);
check(atOnce && all(last(band), "#ffffff") && quiet(band), "898d a class on the body turns the ink at once, and the repaint after it reads nothing");

const ratio = headerLab();
ratio.sb.devicePixelRatio = 1.5; ratio.box(ratio.canvas, 25, 38);
const snapped = [ratio.canvas.w, last(ratio).px];
ratio.sb.devicePixelRatio = 2; ratio.box(ratio.canvas, 25, 25);
const emulated = [ratio.canvas.w, last(ratio).px];
ratio.zero(); ratio.play(WINDOW);
check(snapped.join() === "38,38" && emulated.join() === "50,50" && ratio.paints.every(p => p.px === 50) && quiet(ratio),
  "898e the bitmap follows the box's real pixels (" + snapped + "), and a ratio missing from them (" + emulated + "), painted at once and read no more");

const force = headerLab();
force.flip(); const forcedInk = last(force).colours[0];
force.zero(); force.play(80);
check(forcedInk === "#000000" && all(last(force), "#000000") && quiet(force), "898f a live forced-colours switch turns the ink to " + forcedInk + ", and the repaint after it reads nothing");

const rest = headerLab();
rest.still = true; rest.play(200);
const stands = [rest.logo.markTurn(), rest.logo.markTurns(), last(rest).turn, rest.waiting()];
rest.zero(); rest.play(400);
const after = rest.paints.length;
rest.still = false; rest.attr(rest.root, "class"); rest.play(200);
check(stands.join() === "0,false,0,0" && after === 0 && rest.logo.markTurns() && rest.logo.markTurn() > 0,
  "441c under the quiet switch the mark stands at its still place with no frame asked for, " + after + " repaint(s) in 400 ms, and turns again when it is off");

const hid = headerLab(), before = hid.logo.markTurn();
hid.shown(false); hid.zero(); hid.play(1000);
const while0 = [hid.paints.length, hid.waiting(), hid.logo.markTurns()];
hid.t += 600000; hid.shown(true); hid.play(50);
const on = hid.logo.markTurn() - before;
check(while0.join() === "0,0,false" && on > 0 && on < 0.01, "441i a hidden page asks for no frame and paints nothing, and shown again ten minutes on the turn goes on from where it stopped (" + on.toFixed(4) + " rad)");

const set = headerLab();
set.logo.setMarkTurn(1.25); set.play(DT);
check(set.paints.length === 1 && last(set).turn === 1.25, "441j a turn set by the opening is painted as it is on the next frame, so its landing hands over without a step");

const LIGHT = "#0a5fd6,#1f7df0,#38a0ff", DARK = "#2b86f5,#409afc,#6cbcff";
const st = makeLab();
st.logo.wireStillMarks("desk"); st.logo.wireStillMarks("desk");
const small = st.make(); st.box(small, 40, 40);
const a = last(st);
st.root.theme = "dark"; st.attr(st.root, "data-theme");
const b = last(st), n = st.paints.length;
st.attr(st.body, "class");
const idle = st.paints.length - n;
st.flip(); const c = last(st);
check(a.kind === "solid" && a.px === 40 && a.colours.join() === LIGHT && !a.dark && !a.turn && b.colours.join() === DARK && b.dark && idle === 0 && all(c, "#000000"),
  "441k a still mark is the solid in the program's colours, light and dark as the theme says, repainted for nothing else, and in the text's colour under forced colours");
const big = st.make(); st.flip(); st.root.theme = "light"; st.attr(st.root, "data-theme");
st.box(big, 199, 199); const under = last(st).kind;
st.box(big, 200, 200); const from = last(st).kind;
st.sb.devicePixelRatio = 2; st.box(big, 140, 280); const wide = [last(st).kind, last(st).px];
small.disconnectedCallback(); big.disconnectedCallback();
check(under === "solid" && from === "lines" && wide.join() === "lines,280" && st.ros.length === 0,
  "441l it is fine lines from 200 real pixels and the solid under them, counted in real pixels, and lets its box go when it leaves the page");

const gone = makeLab();
gone.logo.wireStillMarks("studio");
const seen = gone.make(); gone.box(seen, 200, 200); gone.box(seen, 0, 0); gone.zero();
gone.box(seen, 200, 200);
const back = gone.paints.length;
if (seen.oncontextrestored) seen.oncontextrestored();
check(back === 1 && gone.paints.length === 2 && last(gone).kind === "lines",
  "441n a still mark hidden and shown again at the size it had is painted again (" + back + "), and once more when a lost context comes back (" + gone.paints.length + ")");

const old = makeLab(); old.refuses = true; old.sb.devicePixelRatio = 1.5;
let threw = "";
try { old.logo.wireHeaderMark({ canvas: old.canvas, still: () => true }); } catch (e) { threw = e.message; }
old.ros.forEach(r => r.cb([{ contentBoxSize: [{ inlineSize: 25, blockSize: 25 }] }]));
check(!threw && old.ros.length === 1 && old.ros[0].box === "content-box" && old.canvas.w === 38 && last(old).px === 38,
  "441o a browser that refuses the device pixels' box gives the plain one, and the bitmap is that at the page's own ratio: " + (threw || old.canvas.w));

const kept = headerLab();
kept.logo.holdHeader && kept.logo.holdHeader(true);
kept.zero();
for (let i = 1; i <= 30; i++) { kept.logo.setMarkTurn(i / 100, kept.t); kept.play(DT); }
kept.attr(kept.body, "class");
const under0 = [kept.paints.length, kept.waiting()];
kept.logo.holdHeader && kept.logo.holdHeader(false);
const handed = [kept.paints.length, last(kept).turn];
kept.play(DT); const next = kept.logo.markTurn() - 0.3;
check(under0.join() === "0,0" && handed.join() === "1,0.3" && Math.abs(next - 2 * Math.PI * 0.007 * 2 * DT / 1000) < 1e-9,
  "441p under the opening the header's mark paints nothing and asks for no frame (" + under0 + "), and the hand-over paints it at once at the turn it was given, which goes on by the time that passed");

const none = makeLab(), blind = Object.assign(new none.Canvas(), { style: { cssText: "" }, getContext: () => null });
none.logo.wireHeaderMark({ canvas: blind, still: () => false, picture: "data:image/svg+xml,x" });
check(blind.style.cssText.includes('url("data:image/svg+xml,x")') && none.waiting() === 0, "441q with no drawing context the header's mark is the picture it was given, standing");

/* The flight, a frame at each size: what is drawn, at what share, and how the shares are laid together. */
const fl = makeLab(), fly = fl.logo.flightMark("desk"), onto = new fl.Canvas().getContext();
const shot = (w, inked) => {
  fl.zero(); fl.laid = [];
  fly(onto, { x: 100.5, y: 40.25, w, h: w, turn: 0.4, alpha: 1, ink: ["#ffffff", "#ffffff"], inked });
  const laid = fl.laid.slice(0, -1), end = fl.laid[fl.laid.length - 1], n = fl.paints.length;
  const of = {}; fl.paints.forEach((p, i) => { const k = p.kind + (p.colours[0] === "#ffffff" ? " ink " : " own "); of[k] = (of[k] || 0) + (n === 1 ? 1 : laid[i].share); });
  return { of: Object.keys(of).map(k => k + +of[k].toFixed(3)).join(", "),
    ok: end.on === onto.canvas && (n === 1 || (laid.length === n && laid.every(l => l.how === "lighter") && Math.abs(laid.reduce((a, l) => a + l.share, 0) - 1) < 1e-9))
      && fl.paints.every(p => p.px === Math.round(w) && p.turn === 0.4 && p.on !== onto.canvas) && end.from.w >= w + 2, sizes: [...new Set(fl.laid.map(l => l.from))].map(c => [c, c.w]) };
};
const primed = shot(405, 0), legs = [shot(450, 0), shot(240, 0), shot(80 * Math.sqrt(3), 0), shot(80, 0), shot(60, 0.25), shot(38, 1)];
check(legs.map(l => l.of).join(" | ") === "lines own 1 | lines own 1 | lines own 0.5, solid own 0.5 | solid own 1 | solid own 0.75, solid ink 0.25 | solid ink 1" && legs.every(l => l.ok),
  "441m in the flight the mark is fine lines from 240 real pixels, the solid under 80, both by shares between, and becomes the header's ink by shares, added up on a canvas its own size: "
  + legs.map(l => l.of).join(" | "));
const held = new Map(primed.sizes), sizesOf = l => l.sizes.map(s => s[1]).join("+");
check(primed.of === "lines own 0.98, solid own 0.01, solid ink 0.01" && primed.ok && held.size === 3 && legs.every(l => l.sizes.every(([c, w]) => held.get(c) === w)),
  "441s the first frame draws every part the flight will (" + primed.of + "), and its three canvases each keep one size to the end: " + [primed, ...legs].map(sizesOf).join());

const sl = makeLab(), slow = sl.logo.flightMark("desk"), under2 = new sl.Canvas().getContext();
const at = (w, gap) => { sl.paints = []; slow(under2, { x: 0, y: 0, w, h: w, turn: 0, alpha: 1, ink: ["#ffffff", "#ffffff"], inked: 0, ratio: 1.5, gap }); return sl.paints.map(p => p.kind + " " + Math.round(p.m[0] * 100)).join(); };
at(450, 16);   // the first frame draws every part, as 441s says
const pace = [...Array(7).fill(60), 16, ...Array(8).fill(60), 16].map(gap => at(450, gap)).concat(at(60, 60));
check(pace.slice(0, 15).every(p => p === "lines 450") && pace.slice(15).join() === "lines 300,lines 300,solid 60",
  "441r after eight frames in a row over 35 ms, and not after seven, the flight's lines are drawn at one pixel a point, and the solid stays at the screen's own: " + pace.slice(13).join(" | "));

const nearly = shot(24.002, 1);
check(fl.paints.length === 1 && fl.paints[0].px === 24 && nearly.ok,
  "441t a hair above the corner's size the flight is drawn as the corner is, by whole pixels: the drawing's margin changes at 24, and a corner of 24 would grow at the hand-over: " + fl.paints.map(p => p.px).join());

/* The size the lines are painted at, in real pixels, and how much of them is the larger picture: one under a pixel wide is paler. */
const linesShare = w => { const x = Math.min(1, Math.log(w / 80) / Math.log(3)); return x * x * (3 - 2 * x); };
const pictureOn = [...held.keys()].reduce((a, c) => held.get(c) > held.get(a) ? c : a), sizes = [], slowSizes = [];
const falls = Array.from({ length: 85 }, (_, i) => 450 * Math.pow(0.98, i)).filter(w => w > 81).map(w => {
  shot(w, 0);
  sizes.push(...fl.paints.filter(p => p.kind === "lines").map(p => Math.round(p.m[0] * 100)));
  return fl.laid.filter(l => l.from === pictureOn).reduce((a, l) => a + l.share, 0) / linesShare(w);
});
for (const w of [400, 320, 250, 180, 120, 82]) slowSizes.push(...at(w, 60).split(",").filter(p => p.startsWith("lines")).map(p => +p.split(" ")[1]));
const jump = Math.max(...falls.slice(1).map((f, i) => Math.abs(f - falls[i])));
check(sizes.length && slowSizes.length && Math.min(...sizes) >= 215 && Math.min(...slowSizes) >= 215 && falls[0] === 0 && Math.abs(falls[falls.length - 1] - 1) < 1e-9 && jump < 0.04,
  "441u the flight's lines are never painted on a mark under 215 pixels, where each is thinner than a pixel and all pale at once (least " + Math.min(...sizes) + ", on a slow computer " + Math.min(...slowSizes)
  + "), and pass to one larger picture by shares: two per cent of size moves them " + jump.toFixed(3) + " of the way at most, in " + sizes.length + " drawings over " + falls.length + " frames");

/* The page: one header mark, the still marks where they belong, and nothing left of a mark drawn in markup. */
createRequire(import.meta.url)("./engine.js").ensureOutputs(); /* the outputs are this source's first (tests/engine.js ensureOutputs) */
const tpl = read("src", "template.html"), built = read("engine", "etiuda.html");
const rule = (/\n\.brand-tile\{([^}]*)\}/.exec(tpl) || [])[1] || "", about = (/\n\.about-mark\{([^}]*)\}/.exec(tpl) || [])[1] || "", door = (/\n\.fs-mark\{([^}]*)\}/.exec(tpl) || [])[1] || "";
const sized = (r, s) => r.includes("width:" + s + "px") && r.includes("height:" + s + "px");
const plate = /background|border|box-shadow|radius/;
check(sized(rule, 25) && rule.includes("color:var(--band-ink)") && sized(about, 40) && sized(door, 52) && !plate.test(rule + about + door)
  && built.split('<canvas class="brand-tile" aria-hidden="true"></canvas>').length === 2,
  "441b the header's mark is one canvas of 25 px in the band's ink, About's 40 px and the sign-in's 52 px, none with a ground, border or shadow of its own");
const stillHtml = makeLab().logo.stillMarkHtml("fs-mark");
check(stillHtml === '<canvas is="etiuda-mark" class="fs-mark" aria-hidden="true"></canvas>' && read("src", "modules", "about.js").includes('logo.stillMarkHtml("about-mark")')
  && read("src", "modules", "signin.js").includes('logo.stillMarkHtml("fs-mark")') && !/id="depth|brand-turning|canvas\.brand-fifth/.test(built),
  "441a About and the sign-in screen ask for the still mark by its class, and no mark is drawn in the page's markup");

if (asserted !== EXPECTED) { failed++; process.stdout.write("  FAIL ran " + asserted + " of " + EXPECTED + " checks\n"); }
process.stdout.write(failed ? "RESULT: FAIL " + failed + " failed\n" : "RESULT: ok " + asserted + " check(s)\n");
process.exit(failed ? 1 : 0);
