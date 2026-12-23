/* THE CORNER'S BUTTONS ON EVERY TAB: whatever action is of use from a tab stands in its bottom-right corner there.
 *
 *   node tests/desk-corner-tabs.mjs          exit code is the number of failed checks, capped at 63
 *   ETIUDA_PLANTS=off node ...               the plant proofs are NOT RUN
 *
 * Headless Chrome on the built page and the shipped sample catalog, real presses. Each plant puts one line back as it stood
 * (or lifts one marked line) and builds the page again; the check it belongs to goes red.
 *   ct1  with an editor minimised, its button shows and is what a press at its centre meets in the conversation, on every page of
 *        the Library, on every section of Settings and in Maintenance
 *   ct2  an editor opened in the Library and minimised there comes back from the button without leaving the Library
 *   ct3  Clear scenarios and Next replies stay the conversation's: no box on any screen
 *   ct4  New reply shows in the Library and not in Settings or Maintenance; with no category open it opens the editor with none chosen,
 *        with one open it files into it, with two open none is chosen; the lanes left open in the conversation do not hide it
 *   ct5  on each screen tab with the corner's buttons up, the page runs to the window's foot, and at the foot of every scroller the
 *        corner's box covers no button, input or link of the page, at three window sizes down to the desk's narrowest
 *   ct6  the tour takes a corner button standing over a screen as a target, and still refuses what a screen covers
 * No content: the sample catalog only.
 */
process.removeAllListeners("warning");
process.on("warning", () => {});

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";
import { OPTIONS } from "../tools/bundler-probe/build.mjs";
import puppeteer from "puppeteer-core";

const require = createRequire(import.meta.url);
const E = require("./engine.js");
const { seatPage } = require("./seat-page.js");
E.ensureOutputs();

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ENGINE_URL = "file:///" + path.join(ROOT, "engine", "etiuda.html").replace(/\\/g, "/");
const PLANTS_OFF = process.env.ETIUDA_PLANTS === "off";
const EXPECTED = 18;
const sleep = ms => new Promise(r => setTimeout(r, ms));

let asserted = 0, failed = 0, skipped = 0;
function check(ok, line, detail) {
  asserted++;
  if (ok) console.log("  ok   " + line);
  else {
    failed++;
    console.log("  FAIL " + line + (detail !== undefined ? " :: " + JSON.stringify(detail) : ""));
  }
}
function notRun(line) {
  skipped++;
  console.log("  NOT RUN " + line);
}

/* The engine built again with one anchor of one file replaced by `put` (null lifts the line holding `plant:<anchor>`); -1 where the
   anchor does not match exactly once. */
async function buildPlanted(relMod, anchor, put, outPath) {
  let text = fs.readFileSync(path.join(ROOT, relMod), "utf8");
  if (put === null) {
    const lines = text.split("\n"), whole = new RegExp("plant:" + anchor + "(?![A-Za-z0-9_-])");
    const at = lines.findIndex(l => whole.test(l));
    if (at < 0) return -1;
    lines.splice(at, 1);
    text = lines.join("\n");
  } else {
    if (text.split(anchor).length !== 2) return -1;
    text = text.split(anchor).join(put);
  }
  const fromTemplate = relMod === "src/template.html";
  const filterRe = new RegExp(relMod.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\//g, "[\\\\/]") + "$");
  const built = await esbuild.build({
    ...OPTIONS,
    entryPoints: [path.join(ROOT, "src", "main.js")],
    plugins: fromTemplate ? [] : [{ name: "plant-" + path.basename(outPath), setup(b) { b.onLoad({ filter: filterRe }, () => ({ contents: text, loader: "js" })); } }]
  });
  const js = built.outputFiles[0].text
    .split('"@E_BUILT@"').join('"2026-11-26"')
    .split('"@EULA_EN@"').join('""')
    .split('"@EULA_PL@"').join('""');
  const template = fromTemplate ? text : fs.readFileSync(path.join(ROOT, "src", "template.html"), "utf8");
  fs.writeFileSync(outPath, template.replace("/*@APP*/\n", () => js), "utf8");
  return 0;
}

const SAMPLE = JSON.parse(fs.readFileSync(path.join(E.ROOT, "shell", "sample-catalog.ec"), "utf8"));
/* A seated desk page with the sample catalog taken, and a host that keeps saved copies, as the shell's does. Saved copies is a
   bubble over the Library's Catalog & data, not a page of its own, so the walk has no stop for it. */
async function sampleDeskPage(browser, cfg) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: cfg.width || 1280, height: cfg.height || 860, deviceScaleFactor: 1 });
  await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  await page.evaluateOnNewDocument(() => {
    let desk = { eTourDone_v3: "1", eTourInvite_v3: "1", eFirstSigninSeen: "1", eAgent: "Bench Agent", eNameAsked: "1", eTheme: "light", eUiLang: "en", eStill: "1", eRail: "1" };
    window.E_HOST = {
      deskRead: () => JSON.stringify(desk), deskSave: t => { desk = JSON.parse(t); return true; }, deskWrite: t => { desk = JSON.parse(t); return Promise.resolve(true); },
      deskPatch: (t, now) => { const p = JSON.parse(t); Object.keys(p).forEach(k => { if (p[k] === null) delete desk[k]; else desk[k] = p[k]; }); return now ? true : Promise.resolve(true); },
      onDeskSynced: () => {},
      historyList: () => Promise.resolve([]), historyRead: () => Promise.resolve(null)
    };
  });
  await seatPage(page);
  await E.seedCatalog(page, SAMPLE);
  await page.goto(cfg.url || ENGINE_URL, { waitUntil: "load", timeout: 60000 });
  await page.waitForFunction(() => !!document.getElementById("ecYes") || document.querySelectorAll("#list .card").length > 0, { timeout: 30000 });
  if (await page.$("#ecYes")) { await page.click("#ecYes"); await page.waitForNavigation({ waitUntil: "load", timeout: 15000 }).catch(() => null); }
  await page.waitForFunction(() => document.querySelectorAll("#list .card").length > 0 && !document.getElementById("ecYes") && !document.querySelector(".e-launch-veil"), { timeout: 30000 });
  await page.evaluate(() => document.documentElement.classList.add("e-still"));
  return { ctx, page };
}

/* Every tab the corner stands over, each fronted as a person reaches it: label and the press that shows it. */
const lib = k => "document.querySelector('#screenHost .sx-sec[data-lm=\"" + k + "\"]').click()";
async function tabWalk(page, visit) {
  await page.evaluate(() => { if (typeof clearScreenOn === "function") clearScreenOn(); });
  await sleep(300);
  await visit("conversation");
  await page.evaluate(() => openManage());
  await sleep(500);
  for (const k of ["all", "data", "catmac", "intents", "who"]) {
    await page.evaluate(lib(k));
    await sleep(300);
    await visit("Library " + k);
  }
  await page.evaluate(() => openSettings());
  await sleep(500);
  const n = await page.evaluate(() => document.querySelectorAll("#screenHost .sx-nav .sx-sec").length);
  for (let i = 0; i < n; i++) {
    const name = await page.evaluate(i => {
      const b = document.querySelectorAll("#screenHost .sx-nav .sx-sec")[i];
      if (!b || b.classList.contains("team-off")) return "";
      b.click();
      return b.textContent.trim();
    }, i);
    if (!name) continue;
    await sleep(300);
    await visit("Settings " + name);
  }
  await page.evaluate(() => openMaintenance());
  await sleep(500);
  await visit("Maintenance");
}
async function minimisedEditor(page) {
  const first = await page.evaluate(() => document.querySelector("#list .card[data-id]").dataset.id);
  await page.evaluate(id => openCardEditor(id), first);
  await page.waitForFunction(() => !!document.getElementById("meSave"), { timeout: 10000 });
  await sleep(250);
  await page.evaluate(() => document.getElementById("modalMin").click());
  await sleep(400);
}
const fabState = (page, id) => page.evaluate(id => {
  const el = document.getElementById(id);
  if (!el || el.hidden || !el.getClientRects().length || getComputedStyle(el).visibility === "hidden") return { shown: false };
  const b = el.getBoundingClientRect(), hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
  return { shown: true, met: !!hit && (hit === el || el.contains(hit)), title: el.title };
}, id);

const browser = await puppeteer.launch({
  executablePath: E.browserPath("chrome"),
  headless: "new",
  args: ["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage"]
});
const domPlants = [];
const plantLab = PLANTS_OFF ? "" : fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-corner-plant-"));
const planted = async (file, anchor, put, run, judge) => {
  const htmlPath = path.join(plantLab, "p" + domPlants.length + "-" + Math.random().toString(36).slice(2, 7) + ".html");
  if (await buildPlanted(file, anchor, put, htmlPath) < 0) return false;
  return !judge(await run("file:///" + htmlPath.replace(/\\/g, "/")));
};

try {
  /* ct1 and ct3: the editors' button on every tab, the conversation's two nowhere but there. */
  const ct1run = async url => {
    const { ctx, page } = await sampleDeskPage(browser, { url });
    await minimisedEditor(page);
    const seen = [];
    await tabWalk(page, async label => {
      const ed = await fabState(page, "edFab");
      /* Each put up as the conversation puts it up, read, and put back: the screen's rule alone must keep it away. */
      const conv = await page.evaluate(() => ["clearIntentsFab", "nextFab"].map(id => {
        const el = document.getElementById(id), was = [el.hidden, el.classList.contains("on")];
        el.hidden = false; el.classList.add("on");
        const box = el.getClientRects().length ? "box" : "none";
        el.hidden = was[0]; el.classList.toggle("on", was[1]);
        return box;
      }).join("/"));
      seen.push({ label, ed, conv });
    });
    await ctx.close();
    return seen;
  };
  const ct1ok = r => r.length >= 15 && r.every(s => s.ed.shown && s.ed.met && !/not shown/.test(s.label));
  const ct3ok = r => r.length >= 15 && r.filter(s => s.label !== "conversation").every(s => s.conv === "none/none");
  {
    const r = await ct1run();
    check(ct1ok(r), "ct1 with an editor minimised, its button shows and meets a press at its centre on every tab: " + r.map(s => s.label).join(", "),
      r.filter(s => !(s.ed.shown && s.ed.met)).map(s => s.label));
    check(ct3ok(r), "ct3 Clear scenarios and Next replies have no box on any screen tab", r.filter(s => s.label !== "conversation" && s.conv !== "none/none").map(s => s.label));
  }
  domPlants.push(["ct1b the corner hidden on every screen again turns ct1 red",
    () => planted("src/template.html", "body.screen-on #clearIntentsFab,\n", "body.screen-on .fab-stack,\nbody.screen-on #clearIntentsFab,\n", ct1run, ct1ok)]);

  /* ct2: the instance met at the desk, an editor minimised from the Library brought back there. */
  const ct2run = async url => {
    const { ctx, page } = await sampleDeskPage(browser, { url });
    await page.evaluate(() => openManage());
    await sleep(500);
    await page.evaluate(lib("catmac"));
    await sleep(300);
    const id = await page.evaluate(() => document.querySelector("#list .card[data-id]").dataset.id);
    await page.evaluate(id => openCardEditor(id, null, true), id);
    await page.waitForFunction(() => !!document.getElementById("meSave"), { timeout: 10000 });
    await sleep(250);
    await page.evaluate(() => document.getElementById("modalMin").click());
    await sleep(400);
    const rested = await page.evaluate(() => edResting());
    const ed = await fabState(page, "edFab");
    let back = false;
    if (ed.shown) {
      const b = await page.evaluate(() => { const r = document.getElementById("edFab").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
      await page.mouse.click(b.x, b.y);
      await sleep(400);
      back = await page.evaluate(() => !edResting() && modalFront() && !!document.getElementById("meSave") && screenOn === "library");
    }
    await ctx.close();
    return { rested, ed, back };
  };
  const ct2ok = r => r.rested && r.ed.shown && r.back;
  {
    const r = await ct2run();
    check(ct2ok(r), "ct2 an editor opened in the Library and minimised there comes back from its button, the Library still in front", r);
  }
  domPlants.push(["ct2b the corner hidden on every screen again turns ct2 red",
    () => planted("src/template.html", "body.screen-on #clearIntentsFab,\n", "body.screen-on .fab-stack,\nbody.screen-on #clearIntentsFab,\n", ct2run, ct2ok)]);

  /* ct4: New reply in the Library, filing into the one category open there. */
  const ct4run = async url => {
    const { ctx, page } = await sampleDeskPage(browser, { url });
    const out = { where: {} };
    await tabWalk(page, async label => { out.where[label] = (await fabState(page, "addCardFab")).shown; });
    await page.evaluate(() => openManage());
    await sleep(400);
    await page.evaluate(lib("catmac"));
    await sleep(300);
    const shut = () => page.evaluate(() => document.querySelectorAll('#screenHost .mg-cat.is-open .mg-tw').forEach(b => b.click()));
    const press = async () => {
      const st = await fabState(page, "addCardFab");
      if (!st.shown) return { st };
      await page.evaluate(() => document.getElementById("addCardFab").click());
      await page.waitForFunction(() => !!document.getElementById("meSave"), { timeout: 10000 }).catch(() => null);
      await sleep(250);
      const ed = await page.evaluate(() => {
        const on = document.querySelector("#meCatPick .cat-chip.on[data-k]");
        return { open: !!document.getElementById("meSave"), cat: on ? on.getAttribute("data-k") : "" };
      });
      await page.evaluate(() => closeAllDialogs());
      await sleep(300);
      if (await page.evaluate(() => screenOn !== "library")) { await page.evaluate(() => openManage()); await sleep(300); }
      return { st, ed };
    };
    await shut();
    await sleep(200);
    out.none = await press();
    const keys = await page.evaluate(() => [...document.querySelectorAll('#screenHost .mg-cat[data-cat]')].map(c => c.getAttribute("data-cat")).filter(k => k !== "__orphan" && CATS[k]));
    out.key = keys[0];
    out.name = await page.evaluate(k => CATS[k], keys[0]);
    await page.evaluate(k => document.querySelector('#screenHost .mg-cat[data-cat="' + k + '"] .mg-tw').click(), keys[0]);
    await sleep(200);
    out.one = await press();
    await page.evaluate(k => document.querySelector('#screenHost .mg-cat[data-cat="' + k + '"] .mg-tw').click(), keys[1]);
    await sleep(200);
    out.two = await press();
    await page.evaluate(() => document.body.classList.add("e-lanes"));
    out.lanes = (await fabState(page, "addCardFab")).shown;
    await ctx.close();
    return out;
  };
  const ct4where = r => Object.keys(r.where).length >= 15 && Object.entries(r.where).every(([k, v]) => v === (k === "conversation" || /^Library/.test(k)));
  const ct4none = r => !!r.none.ed && r.none.st.title === "Create a reply" && r.none.ed.open && r.none.ed.cat === "";
  const ct4one = r => !!r.one.ed && r.one.st.title === "Create a reply in " + r.name && r.one.ed.open && r.one.ed.cat === r.key
    && !!r.two.ed && r.two.st.title === "Create a reply" && r.two.ed.cat === "";
  const ct4lanes = r => r.lanes === true;
  {
    const r = await ct4run();
    check(ct4where(r), "ct4a New reply shows in the conversation and on every page of the Library, and not in Settings or Maintenance", r.where);
    check(ct4none(r), "ct4b in the Library with no category open, New reply says Create a reply and opens the editor with no category chosen", r.none);
    check(ct4one(r), "ct4c with one category open in the Library New reply names it and files the card there; with two open it chooses none", { one: r.one, two: r.two, key: r.key });
    check(ct4lanes(r), "ct4d the lanes left open in the conversation do not hide New reply in the Library", r.lanes);
  }
  domPlants.push(["ct4e New reply read as on any other screen turns ct4a red",
    () => planted("src/modules/card-editor.js", 'const inLib=screenOn==="library";', "const inLib=false;", ct4run, ct4where)]);
  domPlants.push(["ct4f the open category never read turns ct4c red",
    () => planted("src/modules/card-editor.js", "return k && CATS[k] ? k : null;", "return null;", ct4run, ct4one)]);
  domPlants.push(["ct4g the lanes hiding New reply on screens too turns ct4d red",
    () => planted("src/template.html", "body.e-lanes:not(.screen-on) #addCardFab", "body.e-lanes #addCardFab", ct4run, ct4lanes)]);

  /* ct5: the page runs to the window's foot, and nothing it offers lies under the corner once scrolled to its foot. */
  const ct5run = async (url, width, height) => {
    const { ctx, page } = await sampleDeskPage(browser, { url, width, height });
    await minimisedEditor(page);
    const covered = [];
    const scan = () => page.evaluate(() => {
      const fabs = [...document.querySelectorAll("#fabStack .fab")].filter(f => f.getClientRects().length && getComputedStyle(f).visibility !== "hidden");
      if (!fabs.length) return { fabs: 0, hits: [] };
      const c = fabs.map(f => f.getBoundingClientRect()).reduce((a, b) => ({ left: Math.min(a.left, b.left), top: Math.min(a.top, b.top), right: Math.max(a.right, b.right), bottom: Math.max(a.bottom, b.bottom) }));
      /* What shows of a control: its box clipped by every scrolling or clipping box it sits in. */
      const shows = el => {
        const b = el.getBoundingClientRect();
        let r = { left: b.left, top: b.top, right: b.right, bottom: b.bottom };
        for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
          const cs = getComputedStyle(p);
          if ((cs.overflowX === "visible" && cs.overflowY === "visible") || cs.display === "inline" || cs.display === "contents") continue;
          /* The clip is the padding box inside the border and the scrollbar, not the border box. */
          const q = p.getBoundingClientRect(), l = q.left + p.clientLeft, t = q.top + p.clientTop;
          r = { left: Math.max(r.left, l), top: Math.max(r.top, t), right: Math.min(r.right, l + p.clientWidth), bottom: Math.min(r.bottom, t + p.clientHeight) };
        }
        return r;
      };
      const hits = [];
      document.querySelectorAll("#screenHost :is(button,input,select,textarea,a[href],summary,[role=button],[role=link],[role=switch])").forEach(el => {
        if (!el.getClientRects().length || getComputedStyle(el).visibility === "hidden") return;
        const r = shows(el);
        if (r.right <= r.left || r.bottom <= r.top) return;
        if (r.left < c.right && r.right > c.left && r.top < c.bottom && r.bottom > c.top)
          hits.push((el.id || el.getAttribute("data-k") || String(el.className) || el.tagName).slice(0, 40));
      });
      return { fabs: fabs.length, hits };
    });
    const scrollAll = end => page.evaluate(end => {
      document.querySelectorAll("#screenHost, #screenHost *").forEach(el => {
        if (el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY)) el.scrollTop = end ? el.scrollHeight : 0;
      });
    }, end);
    await tabWalk(page, async label => {
      if (label === "conversation") return;
      const short = await page.evaluate(() => [...document.querySelectorAll("#screenHost .sx-page")].filter(p => p.getClientRects().length)
        .map(p => Math.round(innerHeight - p.getBoundingClientRect().bottom + (parseFloat(getComputedStyle(p).borderBottomWidth) || 0))).filter(gap => gap > 1));
      if (short.length) covered.push(label + ": the page ends " + short.join(", ") + " px above the window's foot");
      /* Rows are laid out as they come into view, so the foot moves until a scroll to it finds it where it was. */
      for (let k = 0; k < 4; k++) { await scrollAll(true); await sleep(120); }
      const s = await scan();
      if (!s.fabs) covered.push(label + ": no corner");
      else if (s.hits.length) covered.push(label + " at the foot: " + s.hits.join(", "));
    });
    await ctx.close();
    return covered;
  };
  const ct5ok = r => r.length === 0;
  {
    const r = await ct5run(undefined, 1280, 860);
    check(ct5ok(r), "ct5a at 1280 by 860 each screen tab's page runs to the window's foot, and at its foot the corner's buttons cover no button, input or link", r);
    const q = await ct5run(undefined, 1024, 700);
    check(ct5ok(q), "ct5b at 1024 by 700 each screen tab's page runs to the window's foot, and at its foot the corner's buttons cover no button, input or link", q);
    const n = await ct5run(undefined, 546, 860);
    check(ct5ok(n), "ct5d at 546 by 860 each screen tab's page runs to the window's foot, and at its foot the corner's buttons cover no button, input or link", n);
  }
  domPlants.push(["ct5c lifting plant:corner-clear turns ct5a red",
    () => planted("src/template.html", "corner-clear", null, (url) => ct5run(url, 1280, 860), ct5ok)]);

  /* ct6: the tour's target guard, run as the module holds it. */
  const tourSrc = fs.readFileSync(path.join(ROOT, "src", "modules", "tour.js"), "utf8");
  const ct6run = src => {
    const at = src.indexOf("function resolveTourTarget(");
    let depth = 0, end = -1;
    for (let i = src.indexOf("{", at); i < src.length; i++) {
      if (src[i] === "{") depth++;
      else if (src[i] === "}" && --depth === 0) { end = i + 1; break; }
    }
    const els = {
      "#fab": { getClientRects: () => [{}], closest: sel => (sel.indexOf(".fab-stack") > -1 ? {} : null), checkVisibility: () => true },
      "#gone": { getClientRects: () => [], closest: () => ({}), checkVisibility: () => false },
      "#card": { getClientRects: () => [{}], closest: sel => (sel.indexOf(".shell") > -1 ? {} : null), checkVisibility: () => true }
    };
    try {
      const fn = new Function("screenOn", "document", src.slice(at, end) + "\nreturn resolveTourTarget;")("library", { querySelector: s => els[s] || null });
      return { fab: fn({ sel: "#fab" }) === els["#fab"], gone: fn({ sel: "#gone" }) === null, card: fn({ sel: "#card" }) === null };
    } catch (e) { return { error: String(e) }; }
  };
  const ct6ok = r => r.fab === true && r.gone === true && r.card === true;
  {
    const r = ct6run(tourSrc);
    check(ct6ok(r), "ct6 over a screen the tour takes a corner button that shows as its target, and refuses one put away and the work a screen covers", r);
  }
  domPlants.push(["ct6b the tour refusing the corner on screens again turns ct6 red",
    async () => !ct6ok(ct6run(tourSrc.replace('.pills-probe, #railHit, #lanes")) return null;', '.pills-probe, .fab-stack, #railHit, #lanes")) return null;')))
      && tourSrc.indexOf('.pills-probe, #railHit, #lanes")) return null;') > -1]);

  for (const [label, fn] of domPlants) {
    if (PLANTS_OFF) notRun(label + " (ETIUDA_PLANTS=off)");
    else {
      let red = false;
      try { red = !!(await fn()); } catch { red = false; }
      check(red, label);
    }
  }
} finally {
  if (plantLab) try { fs.rmSync(plantLab, { recursive: true, force: true }); } catch (_) {}
  await browser.close();
}

console.log("#counts checks=" + asserted + " skipped=" + skipped + " failed=" + failed + " expected=" + EXPECTED);
if (asserted + skipped < EXPECTED) {
  console.log("SUITE DID NOT COMPLETE: " + (asserted + skipped) + " of " + EXPECTED + " checks ran");
  process.exit(78);
}
console.log("\n" + asserted + " checks, " + failed + " failed");
process.exit(Math.min(63, failed));
