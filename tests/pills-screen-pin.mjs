/* HIDE CATEGORIES ON A SCREEN TAB LEAVES NO HEIGHT BEHIND. Chrome, headless, no fixtures, no window.
 *
 *   node tests/pills-screen-pin.mjs
 *
 * The case is Max's (N10, 29 November 2026): after Hide categories and back, the category pills were drawn over the
 * intents. The cause: a screen tab (body.screen-on) hides the pill bar's slot with display:none, so a toggle taken on
 * a screen pins the slot at height 0, finds nothing to animate and returns without lifting the pin; leaving the screen
 * shows the bar with that inline height still on it, so the header reserves no room and the pills ride over the page.
 *
 *   pp1  with a screen open, Hide categories and then Show categories are pressed; the screen is closed: the bar's
 *        slot carries no inline height
 *   pp2  and the slot reserves the room it did before the toggles (its painted height, within 1 px)
 *   pp3  the pills are shown again (the preference is back on) and the bar is displayed, so pp1 and pp2 read a bar
 *   pp4  THE PLANT: the clearing line lifted in a scratch copy of the built page turns pp1 red (ETIUDA_PLANTS=off skips it)
 * Exit code is the number of failed checks; 78 when the run could not complete.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const E = require("./engine.js");
const { seatPage } = require("./seat-page.js");
const puppeteer = require("puppeteer-core");

let fails = 0, checks = 0, skipped = 0;
const check = (ok, what) => { checks++; console.log((ok ? "  ok   " : "  FAIL ") + what); if (!ok) fails++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const EXPECTED = 4, PLANTS_OFF = process.env.ETIUDA_PLANTS === "off";
const PLANT = "plant:pills-pin-clear";

const lab = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-pills-screen-pin-"));
const SEED_CATALOG = fs.readFileSync(path.join(E.ROOT, "shell", "sample-catalog.ec"), "utf8");
const pageFor = (name, text) => { const f = path.join(lab, name + ".html"); fs.writeFileSync(f, text, "utf8"); return "file:///" + f.replace(/\\/g, "/"); };

/* One run of the case on a page: the toggles on a screen, the screen closed, what is read. */
async function scenario(browser, url) {
  const p = await browser.newPage();
  try {
    await p.setViewport({ width: 1500, height: 950 });
    await p.evaluateOnNewDocument(() => {
      try { for (const k of ["eTourDone_v3", "eTourInvite_v3", "eFirstSigninSeen", "eNameAsked"]) localStorage.setItem(k, "1"); } catch (e) {}
    });
    await seatPage(p);
    await E.seedCatalog(p, SEED_CATALOG);
    await p.goto(url, { waitUntil: "load", timeout: 60000 });
    await p.waitForFunction(() => !!document.getElementById("ecYes") || document.querySelectorAll("#list .card").length > 0, { timeout: 30000 });
    if (await p.$("#ecYes")) await p.click("#ecYes");
    await p.waitForFunction(() => document.querySelectorAll("#list .card").length > 0 && !document.getElementById("ecYes")
      && !document.querySelector(".e-launch-veil"), { timeout: 30000 });
    await sleep(1200);
    const read = () => p.evaluate(() => {
      const s = document.querySelector(".pills-slot");
      if (!s) return { slot: false };
      const cs = getComputedStyle(s), r = s.getBoundingClientRect();
      return { slot: true, inline: s.style.height, display: cs.display, h: Math.round(r.height * 10) / 10,
        off: document.body.classList.contains("pills-off"), screen: document.body.classList.contains("screen-on") };
    });
    const before = await read();
    await p.evaluate(() => window.openScreenTab("settings"));
    await sleep(600);
    const onScreen = await read();
    /* Hide categories and then show them again, as the header menu's press does, with the screen in front. */
    const press = () => p.evaluate(() => { document.getElementById("menuPills").click(); });
    await press(); await sleep(500);
    const hid = await read();
    await press(); await sleep(500);
    const shown = await read();
    await p.evaluate(() => { const t = document.querySelector("#tabsBar .tab:not(.screen) .tab-label"); if (t) t.click(); });
    await sleep(700);
    const after = await read();
    return { before, onScreen, hid, shown, after };
  } finally { await p.close().catch(() => {}); }
}

const verdict = r => ({
  pp1: r.after.slot && r.after.inline === "",
  pp2: r.after.slot && r.before.h > 8 && Math.abs(r.after.h - r.before.h) <= 1,
  pp3: r.after.slot && !r.after.off && r.after.display !== "none" && !r.after.screen && r.onScreen.screen === true && r.onScreen.display === "none" && r.hid.off === true,
});

let browser = null, done = false;
try {
  browser = await puppeteer.launch({ executablePath: E.browserPath("chrome"), headless: true, args: ["--hide-scrollbars"], protocolTimeout: 120000 });
  const html = fs.readFileSync(E.ENGINE_PATH, "utf8");
  const r = await scenario(browser, pageFor("main", html));
  const v = verdict(r);
  console.log("       " + JSON.stringify(r));
  check(v.pp1, "pp1 after Hide categories and Show categories on a screen tab, and the screen closed, the pill bar's slot has no inline height (was: height:0px left on it): inline \"" + r.after.inline + "\"");
  check(v.pp2, "pp2 and it reserves the room it did before: " + r.after.h + " px against " + r.before.h + " px (was: 0 px, the pills drawn over the intents)");
  check(v.pp3, "pp3 the page was the case: the screen hid the slot, Hide categories took effect, Show categories put it back and the bar is displayed after the screen: " + JSON.stringify({ screen: r.onScreen.display, hid: r.hid.off, off: r.after.off, display: r.after.display }));
  if (PLANTS_OFF) { skipped++; console.log("  NOT RUN pp4 plant:pills-pin-clear (ETIUDA_PLANTS=off)"); }
  else {
    /* The marker stands in the source line; the built page has no comments of that kind, so the same site is found by the shape the bundle gives it,
       asserted to match once, and the call (not the return) is lifted. */
    const src = fs.readFileSync(path.join(E.ROOT, "src", "modules", "pills-box.js"), "utf8");
    const anchor = "      clearPillsMotion();\n      return;\n    }\n    const travel";
    let red = false, why = "the plant's site is not in the source or not once in the built page";
    if (src.includes(PLANT) && html.split(anchor).length === 2) {
      const pr = await scenario(browser, pageFor("plant", html.replace(anchor, () => anchor.replace("clearPillsMotion();", ""))));
      red = !verdict(pr).pp1; why = "inline \"" + pr.after.inline + "\"";
    }
    check(red, "pp4 THE PLANT: lifting the clearing line (" + PLANT + ") in a scratch copy turns pp1 red: " + why);
  }
  done = true;
} catch (e) {
  console.log("  FAIL the run stopped: " + String(e && e.message || e));
  fails++;
} finally {
  if (browser) await browser.close().catch(() => {});
  E.removeLab(lab);
}
if (done && checks + skipped !== EXPECTED) { console.log("  FAIL ran " + checks + " checks and skipped " + skipped + ", expected " + EXPECTED); fails++; }
console.log((fails ? "FAIL " : "PASS ") + "pills-screen-pin: " + (checks - fails) + "/" + checks + " checks" + (skipped ? ", " + skipped + " not run" : "") + (done ? "" : " - SUITE DID NOT COMPLETE"));
process.exit(done ? E.exitOf(fails) : 78);
