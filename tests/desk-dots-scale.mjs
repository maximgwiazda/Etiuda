/* THE DOTS CARRY ONE INK AT EVERY DISPLAY SCALE: THE DESK'S FIELD AND THE DOTTED PAGE OF SETTINGS, THE LIBRARY AND MAINTENANCE.
 *
 *   node tests/desk-dots-scale.mjs [--engine <file>]
 *
 * Chrome, headless, no fixtures, no window.
 *
 * THE CRITERION, the designer's rule: one look at every display scale, within 15 per cent, the 150% render being the reference.
 * HOW IT IS HELD, as shell-smoke 2k5 to 2K6 hold it in the desk's window, so a second tool can redo it. The empty desk boots in
 * each theme; at each device scale factor (1, 1.25, 1.5) a second field of the desk's own class is set on the page's ground, and a
 * screen's page (.sx .sx-page) on its own, each origin on a whole device pixel, and a 48x48 CSS pixel patch of each is shot. INK is the mean
 * distance from the ground over every pixel of the patch, each pixel's distance its largest channel step from the commonest colour.
 * Held for each: 100% and 125% within 15 per cent of the same run's 150%, and 150% within 3 per cent of the field's look the designer
 * approved (0.806 light, 0.477 dark), so the reference itself cannot drift. The first sign-in's dotted half draws the same field: its
 * computed background must equal the field's at every scale. Exit code is the number of failed checks; 78 when the run could
 * not complete.
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const E = require("./engine.js");
const { seatPage } = require("./seat-page.js");
const puppeteer = require("puppeteer-core");
let fails = 0, checks = 0;
const check = (ok, what) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + what);
  if (!ok) fails++;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const argv = process.argv.slice(2);
const at = argv.indexOf("--engine");
const ENGINE = at >= 0 ? path.resolve(argv[at + 1]) : E.ENGINE_PATH;
const GROUNDS = [["field", 124], ["page", 324]];
const EXPECTED = 2 * (GROUNDS.length * (3 + 2 + 1) + 1);

const SCALES = [1, 1.25, 1.5];
const INK_150 = { light: 0.806, dark: 0.477 };

/* the patch's ink, decoded in a page of its own: the ground is the commonest colour */
const INK = async (b64) => {
  const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = "data:image/png;base64," + b64; });
  const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
  const q = c.getContext("2d"); q.drawImage(img, 0, 0);
  const d = q.getImageData(0, 0, img.width, img.height).data, counts = new Map();
  for (let k = 0; k < d.length; k += 4) { const key = d[k] + "," + d[k + 1] + "," + d[k + 2]; counts.set(key, (counts.get(key) || 0) + 1); }
  let g = "", gn = -1;
  for (const [k, n] of counts) if (n > gn) { g = k; gn = n; }
  const G = g.split(",").map(Number);
  let ink = 0;
  for (const [k, n] of counts) { const C = k.split(",").map(Number); ink += Math.max(...C.map((v, j) => Math.abs(v - G[j]))) * n; }
  return { px: img.width, colours: counts.size, ink: Math.round(ink / (img.width * img.height) * 1000) / 1000 };
};

/* A SECOND FIELD OF THE SAME CLASS at (100,100) CSS px and a screen's page at (100,300), whole device pixels at each scale held,
   so the page's own rules paint them; only their place is set here. */
const LAY = () => {
  let pr = document.getElementById("inkProbe");
  if (!pr) {
    pr = document.createElement("div"); pr.id = "inkProbe"; pr.className = "dotfield"; pr.appendChild(document.createElement("div"));
    pr.style.cssText = "position:fixed;z-index:2147483647;left:100px;top:100px;width:96px;height:96px;padding:0;background:var(--bg)";
    pr.firstChild.style.cssText = "margin:0;height:100%";
    document.body.appendChild(pr);
  }
  let sx = document.getElementById("inkPage");
  if (!sx) {
    sx = document.createElement("div"); sx.id = "inkPage"; sx.className = "sx"; sx.appendChild(document.createElement("div"));
    sx.firstChild.className = "sx-page";
    sx.style.cssText = "position:fixed;z-index:2147483647;left:100px;top:300px;width:96px;height:96px";
    sx.firstChild.style.cssText = "padding:0;width:96px;height:96px;flex:none";
    document.body.appendChild(sx);
  }
  const f = getComputedStyle(document.querySelector("#dotField>div")), g = getComputedStyle(pr.firstChild);
  const q = getComputedStyle(sx.firstChild);
  /* the first sign-in builds its half only when it opens: a stand-in of that class answers what the rule draws */
  let fl = document.getElementById("inkSignin");
  if (!fl) { fl = document.createElement("div"); fl.id = "inkSignin"; fl.className = "fs-left"; fl.hidden = true; document.body.appendChild(fl); }
  const s = getComputedStyle(fl);
  return { dpr: devicePixelRatio, image: f.backgroundImage, signin: s.backgroundImage,
    dotted: f.backgroundImage.indexOf("radial-gradient") > -1 && g.backgroundImage === f.backgroundImage && g.backgroundSize === f.backgroundSize,
    pageDotted: q.backgroundImage.indexOf("radial-gradient") > -1 && q.backgroundSize === "16px 16px" };
};

const lab = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-dots-scale-"));
let browser = null, done = false;
const closePage = (p) => Promise.race([p.close().catch(() => {}), sleep(5000)]);
try {
  fs.writeFileSync(path.join(lab, "etiuda.html"), fs.readFileSync(ENGINE, "utf8"));
  const url = "file:///" + path.join(lab, "etiuda.html").replace(/\\/g, "/");
  browser = await puppeteer.launch({ executablePath: E.browserPath("chrome"), headless: true, args: ["--hide-scrollbars", "--disable-lcd-text"], protocolTimeout: 180000 });
  const decoder = await browser.newPage();
  for (const theme of ["light", "dark"]) {
    const p = await browser.newPage();
    p.on("dialog", (d) => { d.dismiss().catch(() => {}); });
    await p.setViewport({ width: 1280, height: 800 });
    await p.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
    await p.evaluateOnNewDocument((th) => {
      try {
        localStorage.clear();
        for (const k of ["eTourDone_v3", "eTourInvite_v3", "eNameAsked", "eFirstSigninSeen"]) localStorage.setItem(k, "1");
        localStorage.setItem("eTheme", th);
        localStorage.setItem("eUiLang", "en");
        localStorage.setItem("eAgent", "Bench Agent");
      } catch (e) {}
    }, theme);
    await seatPage(p);
    await p.goto(url, { waitUntil: "load", timeout: 60000 });
    await p.waitForFunction(() => !!document.querySelector(".empty-desk") && !document.querySelector(".e-launch-veil"), { timeout: 30000 });
    const th = await p.evaluate(() => document.documentElement.dataset.theme || null);
    if (th !== theme) throw new Error("the desk opened in " + th + " where " + theme + " was set");
    const rows = { field: [], page: [] };
    for (const dsf of SCALES) {
      await p.setViewport({ width: 1280, height: 800, deviceScaleFactor: dsf });
      await sleep(300);
      /* A TRAP: an emulated scale reaches matchMedia at once but the style sheet's resolution queries only at the next shot, so
         a shot is taken and thrown away before anything is read. */
      await p.screenshot({ encoding: "base64" });
      const laid = await p.evaluate(LAY);
      await p.screenshot({ encoding: "base64" });
      for (const [ground, y] of GROUNDS) {
        const b64 = await p.screenshot({ encoding: "base64", clip: { x: 124, y, width: 48, height: 48 } });
        const m = await decoder.evaluate(INK, b64);
        rows[ground].push({ dsf, ...laid, ...m });
        check((ground === "field" ? laid.dotted : laid.pageDotted) && Math.abs(laid.dpr - dsf) < 0.001 && m.px === Math.round(48 * dsf) && m.colours > 1,
          theme + " " + ground + " " + dsf * 100 + "%: drawn at that scale (ratio " + laid.dpr + ", " + m.px + " px patch, " + m.colours + " colours)");
      }
    }
    await closePage(p);
    for (const [ground] of GROUNDS) {
      const ref = rows[ground].find((r) => r.dsf === 1.5);
      for (const r of rows[ground].filter((r) => r.dsf !== 1.5)) {
        const q = Math.round(r.ink / ref.ink * 100) / 100;
        check(q >= 0.85 && q <= 1.15, theme + " " + ground + " " + r.dsf * 100 + "% carries " + r.ink + " ink, " + q + " of the 150% render's " + ref.ink + ", within 15 per cent");
      }
      check(Math.abs(ref.ink / INK_150[theme] - 1) <= 0.03, theme + " " + ground + " 150% carries " + ref.ink + " ink, within 3 per cent of the approved " + INK_150[theme]);
    }
    check(rows.field.every((r) => r.signin === r.image), theme + ": the first sign-in's dotted half draws the field's own dots at every scale");
  }
  await closePage(decoder);
  done = true;
} catch (e) {
  console.log("  FAIL the run stopped: " + String((e && e.message) || e));
  fails++;
} finally {
  if (browser) await Promise.race([browser.close(), sleep(10000).then(() => { const c = browser.process(); if (c) c.kill(); })]);
  E.removeLab(lab);
}
console.log("#counts checks=" + checks + " failed=" + fails + " notRun=0 expected=" + EXPECTED);
console.log((fails ? "FAIL " : "PASS ") + "desk-dots-scale: " + (checks - fails) + "/" + checks + " checks" + (done && checks === EXPECTED ? "" : " - SUITE DID NOT COMPLETE"));
process.exit(done && checks === EXPECTED ? E.exitOf(fails) : 78);
