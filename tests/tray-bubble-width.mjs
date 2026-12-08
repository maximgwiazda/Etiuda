/* THE TRAY BUBBLE IS AS NARROW AS ITS TEXT NEEDS, within a floor and a ceiling, and its window follows its width.
 *
 *   node tests/tray-bubble-width.mjs         exit code is the number of failed checks
 *   ETIUDA_PLANTS=off node ...               the plant proof is NOT RUN
 *
 * The bubble's own page (bubbleDoc, sliced from shell/main.js) is laid out in headless Chrome and measured by the shell's own
 * bubbleMeasure, sliced the same way and run as source, as the shell runs it. The window is the shell's showTrayBubble run over
 * stand-ins for Electron's window and screen, so what it sets is read, not assumed.
 *   w1  the shipped English and Polish text: inside the floor and the ceiling, nothing overflowing, no line more than at the ceiling
 *   w2  a short text gives a narrower bubble than a long one, at the floor or near it
 *   w3  a text past the ceiling stops at the ceiling and fits it
 *   w4  the window is made at the width the page answered (clamped to the floor and the ceiling) and the page is told it
 *   w5  the sizing function's own plant: the width fixed at the ceiling turns w2 red
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { shellText, fileOf } from "./shell-code.cjs";

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const E = require("./engine.js");
const puppeteer = require("puppeteer-core");
const trayMod = require(path.join(ROOT, "shell", "tray.cjs"));
const PLANTS_OFF = process.env.ETIUDA_PLANTS === "off";
const EXPECTED = 5;

let checks = 0, failed = 0;
const check = (ok, what, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + what + (!ok && detail !== undefined ? " :: " + JSON.stringify(detail) : ""));
  if (!ok) failed++;
};

const mainText = shellText(ROOT);
const fnOf = (src, name) => {
  const head = new RegExp("^function " + name + "\\(", "m");
  try { src = fileOf(src, t => head.test(t), "function " + name); } catch { return ""; }
  const at = src.search(head), end = at < 0 ? -1 : src.indexOf("\n}", at);
  return end < 0 ? "" : src.slice(at, end + 2);
};
const constOf = (src, name) => (src.match(new RegExp(name + " = (\\d+)")) || [0, "0"])[1] | 0;
const wordsOf = src => {
  const at = src.indexOf("const SHELL_WORDS = {"), end = src.indexOf("\n};", at);
  try { return new Function(src.slice(at, end + 3) + "\nreturn SHELL_WORDS;")(); } catch { return null; }
};
const parts = src => ({
  W: constOf(src, "BUBBLE_W"), MIN: constOf(src, "BUBBLE_MIN"), PAD: constOf(src, "BUBBLE_PAD"),
  doc: fnOf(src, "bubbleDoc"), measure: fnOf(src, "bubbleMeasure"), words: wordsOf(src)
});
const policyFor = () => "default-src 'none'; style-src 'unsafe-inline'";

/* One page measured: the doc for `words`, the measure run as source; answers what the page then holds. */
async function measured(browser, src, words) {
  const P = parts(src);
  if (!P.measure || !P.doc || !P.W || !P.MIN) return { why: "bubbleMeasure, bubbleDoc or the widths are not in the shell", P: { W: P.W, MIN: P.MIN, measure: P.measure.length, doc: P.doc.length } };
  const docOf = new Function("BUBBLE_W", "BUBBLE_PAD", "policyFor", P.doc + "\nreturn bubbleDoc;")(P.W, P.PAD, policyFor);
  const page = await browser.newPage();
  await page.setViewport({ width: 700, height: 500, deviceScaleFactor: 1 });
  await page.setContent(docOf(words, "above", 120), { waitUntil: "load" });
  const got = await page.evaluate("(" + P.measure.replace(/^function bubbleMeasure/, "function") + ")(" + P.MIN + "," + P.W + ")");
  const held = await page.evaluate(() => {
    const e = document.querySelector(".bub"), b = e.getBoundingClientRect();
    const out = [...e.querySelectorAll(".bub-text, h3, p, .btn")].filter(c => { const r = c.getBoundingClientRect(); return r.right > b.right - 14 + 0.5 || r.left < b.left + 14 - 0.5; });
    return { width: Math.round(b.width * 10) / 10, height: Math.round(b.height), out: out.length, scroll: e.scrollWidth - e.clientWidth };
  });
  await page.close();
  return { got, held, P: { W: P.W, MIN: P.MIN } };
}

/* showTrayBubble over stand-ins; `answer` is what the page's measure says. Answers the last window's bounds and what was told it. */
async function windowFor(src, answer) {
  const P = parts(src);
  const names = ["hideTrayBubble", "showTrayBubble", "bubbleDoc", "bubbleMeasure"];
  const body = "const BUBBLE_W = " + P.W + ", BUBBLE_MIN = " + P.MIN + ", BUBBLE_PAD = " + P.PAD + ", BUBBLE_MS = 9000;\n"
    + "let bubbleWin = null, bubbleTimer = null, bubbleSized = null, bubbleDesk = null;\n"
    + names.map(n => fnOf(src, n)).join("\n") + "\nreturn { show: showTrayBubble, pending: () => bubbleSized };";
  const log = { bounds: [], told: [], shown: 0, made: null };
  let done = null;
  class Win {
    constructor(o) { log.made = o; this.webContents = { setWindowOpenHandler() {}, on() {}, once: (n, f) => { if (n === "did-finish-load") done = f; },
      executeJavaScript: s => { log.told.push(String(s)); return String(s).indexOf("bubbleMeasure") > -1 ? Promise.resolve(answer) : Promise.resolve(); },
      }; }
    loadURL() {} on() {} isDestroyed() { return false; } setBounds(b) { log.bounds.push(b); } setAlwaysOnTop() {} showInactive() { log.shown++; } close() {}
  }
  const display = { bounds: { x: 0, y: 0, width: 1920, height: 1080 }, workArea: { x: 0, y: 0, width: 1920, height: 1040 } };
  let make;
  try {
    make = new Function("BrowserWindow", "screen", "deskTray", "trayWords", "sizePx", "sizeNow", "bubblePlace", "policyFor", "liveWin", "sizeApply", "bubbleAct", "bubbleGo", "setTimeout", body)(
      Win, { getDisplayNearestPoint: () => display, getPrimaryDisplay: () => display }, { getBounds: () => ({ x: 1700, y: 1040, width: 24, height: 40 }) },
      () => P.words.en, n => n, () => 100, trayMod.bubblePlace, policyFor, () => false, () => {}, () => {}, () => "", () => 0);
  } catch (e) { return { why: "showTrayBubble would not load: " + e.message }; }
  if (!make.show({})) return { why: "no window was made" };
  if (!done) return { why: "no page-load hook" };
  done();
  await new Promise(r => setTimeout(r, 20));
  return { bounds: log.bounds, told: log.told, shown: log.shown, made: log.made, tip: log.told.filter(s => s.indexOf("bub-tip") > -1 && s.indexOf("style.width") > -1).length, P: { W: P.W, MIN: P.MIN, PAD: P.PAD } };
}

const browser = await puppeteer.launch({ executablePath: E.browserPath("chrome"), headless: "new", args: ["--no-sandbox", "--disable-gpu"] });
try {
  const words = wordsOf(mainText);
  const long = Object.assign({}, words.en, { trayBubbleBody: (words.en.trayBubbleBody + " ").repeat(4) + words.pl.trayBubbleBody });
  const short = Object.assign({}, words.en, { trayKeepsRunning: "Etiuda runs on", trayBubbleBody: "In the tray." });
  const en = await measured(browser, mainText, words.en), pl = await measured(browser, mainText, words.pl);
  const sh = await measured(browser, mainText, short), lg = await measured(browser, mainText, long);
  const sound = r => r.got && r.held && r.got.w >= r.P.MIN && r.got.w <= r.P.W && r.held.out === 0 && r.held.scroll <= 1 && Math.abs(r.held.width - r.got.w) <= 1;
  console.log("       widths: English " + (en.got && en.got.w) + ", Polish " + (pl.got && pl.got.w) + ", short " + (sh.got && sh.got.w) + ", long " + (lg.got && lg.got.w) + " (floor " + en.P.MIN + ", ceiling " + en.P.W + ")");
  check(sound(en) && sound(pl), "w1 the shipped English and Polish text: the bubble is inside its floor and ceiling, nothing overflows it, the box is the width answered", { en, pl });
  const wider = (a, b) => a.got && b.got && a.got.w < b.got.w;
  const w2 = r => sound(r.sh) && sound(r.lg) && wider(r.sh, r.lg) && r.sh.got.w <= r.sh.P.MIN + 30;
  check(w2({ sh, lg }), "w2 a short text gives a narrower bubble than a long one, at the floor or near it", { short: sh, long: lg });
  check(sound(lg) && lg.got.w >= lg.P.W - 12 && lg.held.out === 0, "w3 a text past the ceiling stops at the ceiling, within the balance of its lines, and fits it, nothing overflowing", lg);
  const wf = [];
  for (const [w, want] of [[300, 300], [9999, 0], [10, 0]]) wf.push([w, want, await windowFor(mainText, { w: w, h: 150 })]);
  const okFor = (r, w, want) => {
    if (r.why || !r.bounds || r.bounds.length !== 1) return false;
    const P = r.P, wide = want || (w > P.W ? P.W : P.MIN), b = r.bounds[0];
    return b.width === wide + 2 * P.PAD && r.made.width === P.W + 2 * P.PAD && r.shown === 1 && r.tip === 1;
  };
  check(wf.every(([w, want, r]) => okFor(r, w, want)), "w4 the window is made at the width the page answered, clamped to the floor and the ceiling, and the page is told the width and the pointer's place before it shows",
    wf.map(([w, want, r]) => [w, want, r.why || r.bounds, r.shown, r.tip]));
  if (PLANTS_OFF) { checks++; console.log("  NOT RUN w5 the sizing function with its width fixed at the ceiling turns w2 red (ETIUDA_PLANTS=off)"); }
  else {
    const planted = mainText.split("\n").map(l => (l.indexOf("plant:bubble-fit") > -1 ? "  var w = hi;" : l)).join("\n");
    const hasPlant = planted !== mainText;
    const psh = await measured(browser, planted, short), plg = await measured(browser, planted, long);
    check(hasPlant && !w2({ sh: psh, lg: plg }), "w5 the sizing function with its width fixed at the ceiling turns w2 red", { hasPlant, short: psh.got, long: plg.got });
  }
} catch (e) {
  check(false, "run crashed: " + (e && e.stack ? e.stack.split("\n").slice(0, 3).join(" | ") : e));
} finally {
  await browser.close();
}

console.log("#counts checks=" + checks + " failed=" + failed + " expected=" + EXPECTED);
if (checks < EXPECTED) { console.log("SUITE DID NOT COMPLETE: " + checks + " of " + EXPECTED + " checks ran"); process.exit(78); }
process.exit(Math.min(63, failed));
