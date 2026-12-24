/* The desk's small findings of the pair of 24 November, held in the built page: what the eye reads where a press answers, where the
 * Maintenance screen ends, where the action buttons are reached, and where the key sits by a catalog's Private switch.
 * Also the first hour's small ones: the Library with no catalog in use, Clear local changes, one name for a catalog in a load, a reply that
 * names a role while none is chosen, and the footer.
 * Each plant lifts one marked line out of its module and builds the page again; the check it belongs to must go red alone.
 *
 *   node tests/desk-small-findings.mjs      exit code is the number of failed checks, capped at 63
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
const { seatedView, seatPage } = require("./seat-page.js");
E.ensureOutputs();

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ENGINE_URL = "file:///" + path.join(ROOT, "engine", "etiuda.html").replace(/\\/g, "/");
const PLANTS_OFF = process.env.ETIUDA_PLANTS === "off";
const SF11_SETTINGS_GAP = 28, SF11_LIBRARY_GAP = 28;
const EXPECTED = 74;   /* All sections' columns and the found block's name: 64 before; the shield: fh42e retired, 65 before;  before the Catalog & data panels: 40; before their acts lined up: 43; before the first hour's small findings: 45 */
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

/* The engine built again with one marked line of one module taken out; the plant's number is the line it took, or -1 where none is marked. */
async function buildLiftedHtml(relMod, tag, outPath) {
  const lines = fs.readFileSync(path.join(ROOT, relMod), "utf8").split("\n");
  const whole = new RegExp("plant:" + tag + "(?![A-Za-z0-9_-])");
  const plantAt = lines.findIndex(l => whole.test(l));
  if (plantAt < 0) return -1;
  lines.splice(plantAt, 1);
  const fromTemplate = relMod === "src/template.html";
  const liftedSource = fromTemplate ? "" : lines.join("\n");
  const filterRe = new RegExp(relMod.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\//g, "[\\\\/]") + "$");
  const built = await esbuild.build({
    ...OPTIONS,
    entryPoints: [path.join(ROOT, "src", "main.js")],
    plugins: fromTemplate ? [] : [{ name: "lift-plant-" + tag, setup(b) { b.onLoad({ filter: filterRe }, () => ({ contents: liftedSource, loader: "js" })); } }]
  });
  const js = built.outputFiles[0].text
    .split('"@E_BUILT@"').join('"2026-11-26"')
    .split('"@EULA_EN@"').join('""')
    .split('"@EULA_PL@"').join('""');
  const template = fromTemplate ? lines.join("\n") : fs.readFileSync(path.join(ROOT, "src", "template.html"), "utf8");
  fs.writeFileSync(outPath, template.replace("/*@APP*/\n", () => js), "utf8");
  return plantAt;
}

/* The engine built again with one anchor of one module put back as it was (`put`), the anchor asserted to match exactly once; -1 where it does not. */
async function buildPatchedHtml(relMod, anchor, put, outPath) {
  const text = fs.readFileSync(path.join(ROOT, relMod), "utf8");
  if (text.split(anchor).length !== 2) return -1;
  const patched = text.split(anchor).join(put);
  const fromTemplate = relMod === "src/template.html";
  const filterRe = new RegExp(relMod.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\//g, "[\\\\/]") + "$");
  const built = await esbuild.build({
    ...OPTIONS,
    entryPoints: [path.join(ROOT, "src", "main.js")],
    plugins: fromTemplate ? [] : [{ name: "patch-" + path.basename(outPath), setup(b) { b.onLoad({ filter: filterRe }, () => ({ contents: patched, loader: "js" })); } }]
  });
  const js = built.outputFiles[0].text
    .split('"@E_BUILT@"').join('"2026-11-26"')
    .split('"@EULA_EN@"').join('""')
    .split('"@EULA_PL@"').join('""');
  const template = fromTemplate ? patched : fs.readFileSync(path.join(ROOT, "src", "template.html"), "utf8");
  fs.writeFileSync(outPath, template.replace("/*@APP*/\n", () => js), "utf8");
  return 0;
}


/* A seated desk page with a stub host; `cfg.desk` is its stored keys, `cfg.signin` what the shell says of the sign-in, `cfg.url` a
   lifted build, `cfg.check` how long the stub's Check now takes and `cfg.out` its Sign out (null where not stubbed). */
async function launchDeskPage(browser, cfg) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: cfg.width || 1280, height: cfg.height || 860, deviceScaleFactor: 1 });
  await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  const seat = seatedView({ offered: ["microsoft"], signedIn: "microsoft" });
  await page.evaluateOnNewDocument((c, seat) => {
    window.__deskStore = Object.assign({ eTourDone_v3: "1", eTourInvite_v3: "1", eFirstSigninSeen: "1", eUiLang: "en" }, c.desk || {});
    window.__signinState = Object.assign({}, seat, c.signin || {});
    window.__checks = 0;
    window.__outs = 0;
    window.E_HOST = {
      shown: true,
      lang: "en",
      deskRead: () => JSON.stringify(window.__deskStore),
      deskSave: txt => { window.__deskStore = JSON.parse(txt); return true; },
      signinState: () => window.__signinState,
      onSignin: () => () => {},
      onDeskSynced: fn => { window.__onDeskSynced = fn; },
    };
    if (c.update) window.E_HOST.updateState = () => c.update;
    if (c.check != null) window.E_HOST.signinCheck = () => { window.__checks++; return new Promise(r => setTimeout(() => r(window.__signinState), c.check)); };
    if (c.out != null) window.E_HOST.signinOut = now => { if (now === "look" && window.__look === "held") return new Promise(r => { window.__release = () => r(Object.assign({ sent: true }, window.__signinState)); }); if (now === "look") return Promise.resolve(Object.assign({}, window.__signinState, window.__look === "sent" ? { sent: true } : { unsent: window.__look || window.__unsent || c.unsent })); window.__outs++; (window.__outNow = window.__outNow || []).push(now === true); return new Promise(r => setTimeout(() => r(c.unsent && now !== true ? Object.assign({ unsent: window.__unsent || c.unsent }, window.__signinState) : window.__signinState), c.out)); };
  }, cfg, seat);
  await page.goto(cfg.url || ENGINE_URL, { waitUntil: "load", timeout: 30000 });
  await page.waitForFunction(() => !!document.getElementById("settingsBtn"), { timeout: 15000 });
  return { ctx, page };
}

const SAMPLE = JSON.parse(fs.readFileSync(path.join(E.ROOT, "shell", "sample-catalog.ec"), "utf8"));
/* A seated desk page with the sample catalog taken: the cards listed, the tour and the name asked already. */
async function sampleDeskPage(browser, cfg) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: cfg.width || 1280, height: cfg.height || 860, deviceScaleFactor: 1 });
  await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: cfg.reduced ? "reduce" : "no-preference" }]);
  await page.evaluateOnNewDocument(() => {
    let desk = { eTourDone_v3: "1", eTourInvite_v3: "1", eFirstSigninSeen: "1", eAgent: "Bench Agent", eNameAsked: "1", eTheme: "light", eUiLang: "en", eStill: "1", eRail: "1" };
    window.E_HOST = {
      deskRead: () => JSON.stringify(desk), deskSave: t => { desk = JSON.parse(t); return true; }, deskWrite: t => { desk = JSON.parse(t); return Promise.resolve(true); },
      deskPatch: (t, now) => { const p = JSON.parse(t); Object.keys(p).forEach(k => { if (p[k] === null) delete desk[k]; else desk[k] = p[k]; }); return now ? true : Promise.resolve(true); },
      onDeskSynced: () => {}
    };
  });
  await seatPage(page);
  await E.seedCatalog(page, SAMPLE);
  await page.goto(cfg.url || ENGINE_URL, { waitUntil: "load", timeout: 60000 });
  await page.waitForFunction(() => !!document.getElementById("ecYes") || document.querySelectorAll("#list .card").length > 0, { timeout: 30000 });
  if (await page.$("#ecYes")) { await page.click("#ecYes"); await page.waitForNavigation({ waitUntil: "load", timeout: 15000 }).catch(() => null); }
  await page.waitForFunction(() => document.querySelectorAll("#list .card").length > 0 && !document.getElementById("ecYes") && !document.querySelector(".e-launch-veil"), { timeout: 30000 });
  if (cfg.still !== false) await page.evaluate(() => document.documentElement.classList.add("e-still"));
  return { ctx, page };
}

const browser = await puppeteer.launch({
  executablePath: E.browserPath("chrome"),
  headless: "new",
  args: ["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage"]
});
const domPlants = [];
const plantLab = PLANTS_OFF ? "" : fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-small-findings-plant-"));

try {
  /* sf9: Check now answers where the person looks (finding 9). The press shows a checking state, then the result, then rests. */
  const sf9run = async url => {
    const read = page => page.evaluate(() => {
      const b = document.querySelector('.set-row[data-row="checked"] [data-signin-act="check"]');
      return { label: b ? b.textContent : "", n: window.__checks };
    });
    const { ctx, page } = await launchDeskPage(browser, { check: 300, url });
    await page.evaluate(() => { hooks.openSettings("account"); });
    await sleep(350);
    const rest = await read(page);
    await page.click('.set-row[data-row="checked"] [data-signin-act="check"]');
    await sleep(80);
    const during = await read(page);
    await sleep(1400);
    const after = await read(page);
    await sleep(4300);
    const later = await read(page);
    await ctx.close();
    return { rest, during, after, later };
  };
  const sf9ok = r => r.rest.label === "Check now" && r.during.label === "Checking…" /* was: Checking */ && r.during.n === 1 && r.after.label === "Checked" && r.later.label === "Check now";
  {
    const r = await sf9run();
    check(sf9ok(r), "sf9a Check now in Account reads Checking while it asks, Checked once it has answered, and Check now again after", r);
  }
  for (const [tag, id] of [["check-busy", "sf9b"], ["check-done", "sf9c"]])
    domPlants.push([id + " lifting plant:" + tag + " turns sf9a red", async lab => {
      const htmlPath = path.join(lab, tag + ".html");
      if (await buildLiftedHtml("src/modules/signin.js", tag, htmlPath) < 0) return false;
      return !sf9ok(await sf9run("file:///" + htmlPath.replace(/\\/g, "/")));
    }]);

  /* sf9d: Sign out may first send what has not synced: the button says it is under way, and a second press asks nothing more. */
  {
    const { ctx, page } = await launchDeskPage(browser, { out: 900 });
    await page.evaluate(() => { hooks.openSettings("account"); });
    await sleep(350);
    const out = '#screenHost [data-signin-act="out"]';
    const read = () => page.evaluate(s => ({ label: document.querySelector(s).textContent, n: window.__outs }), out);
    await page.click(out);
    await sleep(100);
    await page.click(out);
    await sleep(100);
    const during = await read();
    await sleep(1200);
    const after = await read();
    await ctx.close();
    check(during.label === "Signing out…" && during.n === 1 && after.label === "Sign out", "sf9d Sign out in Account reads Signing out while the shell is at it, and a second press asks nothing more", { during, after });
  }

  /* sf9e: a Sign out whose send failed asks first, at the button pressed; Escape and a click beside it stay signed in. */
  {
    const { ctx, page } = await launchDeskPage(browser, { out: 100, unsent: { team: 2, own: 0 } });
    await page.evaluate(() => { hooks.openSettings("account"); });
    await sleep(350);
    const out = '#screenHost [data-signin-act="out"]';
    const bub = () => page.evaluate(() => {
      const b = document.querySelector("#eSignOutAsk:not(.e-gone)");
      return b ? { said: [...b.querySelectorAll("h3,p")].map(p => p.textContent), acts: [...b.querySelectorAll("button")].map(x => x.textContent),
        filled: [...b.querySelectorAll("button.primary")].map(x => x.textContent).join(), focus: document.activeElement.textContent } : null;
    });
    const ask = async () => { await page.click(out); await sleep(500); return bub(); };
    const calls = () => page.evaluate(() => window.__outNow.join());
    const got = { first: await ask() };
    await page.keyboard.press("Escape"); await sleep(400);
    got.escaped = await bub();
    got.again = await ask();
    await page.mouse.click(5, 850); await sleep(400);
    got.beside = await bub();
    got.stayed = await calls();
    await ask();
    await page.evaluate(() => { const b = document.querySelector('#eSignOutAsk [data-signout="out"]'); if (b) b.click(); }); await sleep(400);
    got.done = await calls();
    got.closed = await bub();
    /* What goes through while the question stands: the number follows, and once nothing is left it closes. */
    await ask();
    await page.evaluate(() => { window.__look = { team: 1, own: 0 }; }); await sleep(1600);
    const now = await bub();
    got.follows = now ? now.said[0].replace(/\u00a0/g, " ") : "";
    /* An answer already on its way when Cancel is pressed signs nothing out. */
    await page.evaluate(() => { window.__look = "held"; });
    await page.waitForFunction(() => !!window.__release, { timeout: 8000 }).catch(() => null);
    await page.evaluate(() => { const b = document.querySelector('#eSignOutAsk [data-signout="stay"]'); if (b) b.click(); if (window.__release) window.__release(); });
    await sleep(400);
    got.late = await calls();
    /* Told that everything was sent while the question stands, the page signs out by itself. */
    await page.evaluate(() => { window.__look = undefined; });
    await ask();
    await page.evaluate(() => { window.__look = "sent"; }); await sleep(1800);
    got.sent = await calls();
    got.gone = await bub();
    await ctx.close();
    const words = [];
    for (const [lang, list] of [["en", [[1, 0], [0, 1], [1, 1], [0, null], [2, null]]], ["pl", [[1, 0], [2, 0], [0, 5], [3, 2], [0, null]]]]) {
      const other = await launchDeskPage(browser, { out: 50, unsent: { team: 1, own: 0 }, desk: { eUiLang: lang } });
      await other.page.evaluate(() => { hooks.openSettings("account"); });
      await sleep(350);
      for (const [team, own] of list) {
        await other.page.evaluate(u => { window.__unsent = u; }, { team, own });
        await other.page.click(out);
        await sleep(400);
        words.push(await other.page.evaluate(() => { const p = document.querySelector("#eSignOutAsk:not(.e-gone) h3"); return p ? p.textContent.replace(/\u00a0/g, " ") : ""; }));
        await other.page.keyboard.press("Escape");
        await sleep(400);
      }
      await other.ctx.close();
    }
    check(!!got.first && got.first.said[0].replace(/\u00a0/g, " ") === "2 changes have not been sent to the team leader yet."
      && got.first.said[1] === "Unsent changes stay on this computer and are sent when this account signs in here again."
      && got.first.acts.join() === "Sign out,Cancel" && got.first.filled === "Cancel" && got.first.focus === "Cancel" && !got.escaped && !!got.again && !got.beside && got.stayed === "false,false"
      && got.done === "false,false,false,true" && !got.closed && got.follows === "1 change has not been sent to the team leader yet."
      && got.late === "false,false,false,true,false" && got.sent === "false,false,false,true,false,false,true" && !got.gone
      && words.join(" | ") === ["1 change has not been sent to the team leader yet.", "1 change has not been sent to your other computers yet.",
        "2 changes have not been sent to the team leader or your other computers yet.",
        "Changes on this computer may not have reached your other computers yet.", "2 changes have not been sent to the team leader yet.", "1 zmiana nie została jeszcze wysłana do lidera zespołu.",
        "2 zmiany nie zostały jeszcze wysłane do lidera zespołu.", "5 zmian nie zostało jeszcze wysłanych na pozostałe komputery.",
        "5 zmian nie zostało jeszcze wysłanych do lidera zespołu ani na pozostałe komputery.",
        "Zmiany z tego komputera mogły jeszcze nie dotrzeć na pozostałe komputery."].join(" | "),
      "sf9e a Sign out whose send failed asks first with what waits and for whom; Escape and a click beside it stay signed in, and its Sign out signs out", { got, words });
  }

  /* sf11: Maintenance loses its bottom bar and its Eject catalog; Copy report stands at the foot of its left panel; Settings and the
     Library cross-link in the place Maintenance's button held (finding 11). */
  const sf11run = async url => {
    const { ctx, page } = await launchDeskPage(browser, { url });
    await page.evaluate(() => { openMaintenance(); });
    await sleep(400);
    const mt = await page.evaluate(() => {
      const host = document.getElementById("screenHost");
      const copy = host.querySelector("#mtCopy"), foot = host.querySelector(".sx-nav .sx-foot");
      return {
        eject: !!host.querySelector("#mtEject"), done: !!host.querySelector("#mtClose"),
        settings: !!host.querySelector("#mtSettings"), copyInFoot: !!copy && !!foot && foot.contains(copy), copyLabel: copy ? copy.textContent.trim() : ""
      };
    });
    await page.evaluate(() => { window.__copied = ""; try { Object.defineProperty(navigator, "clipboard", { value: { writeText: x => { window.__copied = String(x); return Promise.resolve(); } }, configurable: true }); } catch (e) {} });
    await page.evaluate(() => { document.getElementById("mtCopy").click(); });
    await sleep(300);
    const told = await page.evaluate(() => window.__copied.length > 40 && /Report copied/.test(document.body.textContent));

    await page.evaluate(() => { openSettings(); });
    await sleep(400);
    const st = await page.evaluate(() => {
      const host = document.getElementById("screenHost"), b = host.querySelector(".sx-nav .sx-foot button");
      return { maint: !!host.querySelector("#sxMaint"), id: b ? b.id : "", label: b ? b.textContent.trim() : "" };
    });
    await page.evaluate(() => { document.querySelector("#screenHost .sx-nav .sx-foot button").click(); });
    await sleep(500);
    const inLib = await page.evaluate(() => !!document.querySelector("#screenHost .lib-screen"));

    const lb = await page.evaluate(() => {
      const host = document.getElementById("screenHost"), b = host.querySelector(".sx-nav .sx-foot button");
      return { maint: !!host.querySelector("#libMaint"), id: b ? b.id : "", label: b ? b.textContent.trim() : "" };
    });
    await page.evaluate(() => { const b = document.querySelector("#screenHost .sx-nav .sx-foot button"); if (b) b.click(); });
    await sleep(500);
    const inSet = await page.evaluate(() => !!document.querySelector("#screenHost #setBody"));
    await ctx.close();
    return { mt, told, st, inLib, lb, inSet };
  };
  const sf11a = r => !r.mt.eject && !r.mt.done && !r.mt.settings && r.mt.copyInFoot && r.mt.copyLabel === "Copy report";
  const sf11b = r => r.told;
  const sf11c = r => !r.st.maint && r.st.id === "sxLibrary" && r.st.label === "Library" && r.inLib;
  const sf11d = r => !r.lb.maint && r.lb.id === "libSettings" && r.lb.label === "Settings" && r.inSet;
  {
    const r = await sf11run();
    check(sf11a(r), "sf11a Maintenance has no bottom bar, no Eject catalog, no Done and no Settings button, and Copy report stands in its left panel's foot", r.mt);
    check(sf11b(r), "sf11b Copy report in the left panel's foot still copies the report and says so", r.told);
    check(sf11c(r), "sf11c Settings' left panel foot holds a Library button, not Maintenance's, and it opens the Library", { st: r.st, inLib: r.inLib });
    check(sf11d(r), "sf11d the Library's left panel foot holds a Settings button, not Maintenance's, and it opens Settings", { lb: r.lb, inSet: r.inSet });
  }
  for (const [file, tag, id, judge] of [["src/modules/maintenance.js", "mt-copy-wired", "sf11e", sf11b], ["src/modules/settings.js", "sx-library-open", "sf11f", sf11c],
    ["src/modules/manage.js", "lib-settings-open", "sf11g", sf11d]])
    domPlants.push([id + " lifting plant:" + tag + " turns its check red", async lab => {
      const htmlPath = path.join(lab, tag + ".html");
      if (await buildLiftedHtml(file, tag, htmlPath) < 0) return false;
      return !judge(await sf11run("file:///" + htmlPath.replace(/\\/g, "/")));
    }]);

  /* sf11h to sf11j: at 1280 x 800 Copy report clears the status text's 28px at the window's foot, the reset row's words start at the left edge
     the sections keep and its button ends at their right edge, and the other screens' left panels stand where they stood (their foot
     buttons' distance from the window's foot is held at the figure they had). */
  const sf11mrun = async () => {
    const { ctx, page } = await launchDeskPage(browser, { height: 800 });
    await page.evaluate(() => { openMaintenance(); });
    await sleep(400);
    await page.evaluate(() => { document.querySelector('#mtSecs .sx-sec[data-mt="storage"]').click(); });
    await sleep(300);
    const mt = await page.evaluate(() => {
      const q = sel => document.querySelector("#screenHost " + sel), box = el => el.getBoundingClientRect();
      const row = q("#mtResetRow");
      return { copyGap: Math.round(innerHeight - box(q("#mtCopy")).bottom), labelLeft: Math.round(box(row.querySelector(".set-label")).left),
        secLeft: Math.round(box(q('.mt-sec[data-mt-sec="Storage"]')).left), btnRight: Math.round(box(row.querySelector("button")).right), gridRight: Math.round(box(q(".mt-grid")).right) };
    });
    const footGap = () => page.evaluate(() => { const b = document.querySelector("#screenHost .sx-nav .sx-foot button"); return Math.round(innerHeight - b.getBoundingClientRect().bottom); });
    await page.evaluate(() => { openSettings(); });
    await sleep(400);
    const settingsGap = await footGap();
    await page.evaluate(() => { document.querySelector("#screenHost .sx-nav .sx-foot button").click(); });
    await sleep(500);
    const libraryGap = await footGap();
    await ctx.close();
    return { mt, settingsGap, libraryGap };
  };
  {
    const r = await sf11mrun();
    check(r.mt.copyGap >= 28, "sf11h at 1280 x 800 Copy report stands at least 28px above the window's foot, clear of the status text", r.mt);
    check(Math.abs(r.mt.labelLeft - r.mt.secLeft) <= 1 && Math.abs(r.mt.btnRight - r.mt.gridRight) <= 1,
      "sf11i the reset row's words start at the sections' left edge and its button ends at their right edge", r.mt);
    check(r.settingsGap === SF11_SETTINGS_GAP && r.libraryGap === SF11_LIBRARY_GAP,
      "sf11j Settings' and the Library's left panel feet stand above the status text as Maintenance's does: 28px from the window's foot", r);
  }

  /* sf7 and sf21: the action buttons (findings 7 and 21). A button that arrives joins from the left and none that stood moves; the stack
     stays reachable over the editors' dim; an action unrelated to the editors minimises them first, one that is theirs does not. */
  const sf7run = async url => {
    const { ctx, page } = await sampleDeskPage(browser, { url });
    const first = await page.evaluate(() => [...document.querySelectorAll("#list .card[data-id]")].slice(0, 1).map(c => c.dataset.id)[0]);
    const boxes = () => page.evaluate(() => {
      const r = id => { const el = document.getElementById(id); const b = el.getBoundingClientRect(); return el.hidden || !b.width ? null : Math.round(b.left); };
      return { ed: r("edFab"), add: r("addCardFab") };
    });
    const settleFrames = () => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 120)))));
    await settleFrames();
    const before = await boxes();
    await page.evaluate(id => openCardEditor(id), first);
    await page.waitForFunction(() => !!document.getElementById("meSave"), { timeout: 10000 });
    await sleep(250);
    /* sf21a: over the open editor's dim, the stack's add button is what a press at its centre meets */
    const reach = await page.evaluate(() => {
      const el = document.getElementById("addCardFab"), b = el.getBoundingClientRect();
      const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
      return { shown: !el.hidden && b.width > 0, hit: !!hit && (hit === el || el.contains(hit)) };
    });
    await page.evaluate(() => document.getElementById("modalMin").click());
    await sleep(350);
    await settleFrames();
    const after = await boxes();
    /* sf21b: with the editor back, the Clear scenarios button's press minimises it; the add button's does not */
    await page.evaluate(() => document.getElementById("edFab").click());
    await sleep(350);
    const shownBack = await page.evaluate(() => !edResting() && modalFront());
    await page.evaluate(() => document.getElementById("addCardFab").click());
    await sleep(350);
    const afterAdd = await page.evaluate(() => edResting());
    await page.evaluate(() => { document.getElementById("clearIntentsFab").click(); });
    await sleep(350);
    const afterClear = await page.evaluate(() => edResting());
    await ctx.close();
    return { before, reach, after, shownBack, afterAdd, afterClear };
  };
  const sf7ok = r => r.before.add !== null && r.after.ed !== null && r.after.add === r.before.add && r.after.ed < r.after.add;
  const sf21aok = r => r.reach.shown && r.reach.hit;
  const sf21bok = r => r.shownBack && r.afterAdd === false && r.afterClear === true;
  {
    const r = await sf7run();
    check(sf7ok(r), "sf7a the editors' button arrives to the left of the add button, which stays where it stood", { before: r.before, after: r.after });
    check(sf21aok(r), "sf21a over an open editor's dim the action buttons are reachable: a press at the add button's centre meets it", r.reach);
    check(sf21bok(r), "sf21b the add button, which opens an editor, leaves the editors showing; the Clear scenarios button minimises them first", { shownBack: r.shownBack, afterAdd: r.afterAdd, afterClear: r.afterClear });
  }
  for (const [file, tag, id, judge] of [["src/modules/dialog.js", "fab-arrival-order", "sf7b", sf7ok], ["src/modules/dialog.js", "ed-up-class", "sf21c", sf21aok],
    ["src/modules/dialog.js", "fab-unrelated-rests", "sf21d", sf21bok]])
    domPlants.push([id + " lifting plant:" + tag + " turns its check red", async lab => {
      const htmlPath = path.join(lab, tag + ".html");
      if (await buildLiftedHtml(file, tag, htmlPath) < 0) return false;
      return !judge(await sf7run("file:///" + htmlPath.replace(/\\\\/g, "/")));
    }]);

  /* sf12: the signature's shield stands at the end of the catalog's name, to its right, on the name's line; a row with none takes no room
     (finding 12). MOVED: the key stood beside the Library row's Private switch, to its right, on the switch's line. */
  const sf12run = async url => {
    const { ctx, page } = await launchDeskPage(browser, { url, width: 1400 });
    await page.evaluate(() => { openManage(); });
    await sleep(500);
    const r = await page.evaluate(() => {
      const sw = '<label class="ec-priv"><input type="checkbox" class="ec-priv-sw" role="switch"><span>Private</span></label>';
      const rows = [{ name: "Signed.ec", teamHtml: sw, team: true, trust: "valid", meta: "5 cards" }, { name: "Plain.ec", teamHtml: sw, trust: "", meta: "5 cards" }];
      const box = document.createElement("div");
      box.id = "mgCatList"; box.className = "ec-list"; box.style.cssText = "position:fixed;left:20px;top:80px;width:1100px;z-index:9999";
      box.innerHTML = ecPanelHtml("Personal catalogs", rows.map(o => ecRowHtml(o)), true);
      document.body.appendChild(box);
      const m = el => { const b = el.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom, w: b.width, h: b.height }; };
      const out = [];
      box.querySelectorAll(".ec-row").forEach(row => {
        const name = row.querySelector(".ec-title b"), key = row.querySelector(".ec-key"), whose = row.querySelector(".ec-whose"), sig = row.querySelector(".ec-sig");
        out.push({ name: m(name), key: key ? m(key) : null, sig: sig ? m(sig) : null, whose: m(whose), inWhose: !!whose.querySelector(".ec-sig") });
      });
      box.remove();
      return out;
    });
    await ctx.close();
    return r;
  };
  const sf12ok = r => {
    const a = r[0], b = r[1];
    const beside = !!a.key && !a.inWhose && a.key.l >= a.name.r + 16 && a.key.l <= a.name.r + 30 && Math.abs((a.key.t + a.key.b) / 2 - (a.name.t + a.name.b) / 2) <= 3;
    const empty = b.sig.w === 0 && b.key === null;
    return beside && empty;
  };
  {
    const r = await sf12run();
    check(sf12ok(r), "sf12a a signed catalog's shield stands 16 to 30 px right of its name on the name's line, none in the Sharing column, and a row with none takes no room (MOVED: the key stood 8 to 24 px right of its Private switch on the switch's line)", r);
  }
  domPlants.push(["sf12b lifting plant:ec-sig-name turns sf12a red", async lab => {
    const htmlPath = path.join(lab, "ec-sig-name.html");
    if (await buildLiftedHtml("src/template.html", "ec-sig-name", htmlPath) < 0) return false;
    return !sf12ok(await sf12run("file:///" + htmlPath.replace(/\\\\/g, "/")));
  }]);

  /* sf8: minimising an editor shows where it goes (finding 8). It flies into its action button on the fly tier and E_FLY, the dim lifts on
     the same tier, the button rings once; bringing it back is the path reversed on the engine's curve; under quiet motion the copy only
     fades on the reveal tier and the button rings. */
  const sf8run = async (url, reduced) => {
    const { ctx, page } = await sampleDeskPage(browser, { url, still: false, reduced });
    const first = await page.evaluate(() => document.querySelector("#list .card[data-id]").dataset.id);
    await page.evaluate(id => openCardEditor(id), first);
    await page.waitForFunction(() => !!document.getElementById("meSave"), { timeout: 10000 });
    await sleep(450);
    const readGhost = () => page.evaluate(() => {
      const g = document.querySelector(".ed-ghost");
      const anims = document.getAnimations().filter(a => a.effect && a.effect.target && a.effect.target.classList && a.effect.target.classList.contains("ed-ghost"));
      const a = anims[0];
      const frames = a ? a.effect.getKeyframes() : [];
      const t = a ? a.effect.getTiming() : {};
      const bg = document.querySelector("#modal .modal-bg");
      return { ghosts: document.querySelectorAll(".ed-ghost").length, inModal: !!g && !!g.closest("#modal"), duration: t.duration, easing: t.easing,
        moves: frames.some(f => f.transform && f.transform !== "none" && /scale/.test(f.transform)),
        fadesFrom: frames.filter(f => f.opacity !== undefined).map(f => [Number(f.computedOffset.toFixed(2)), Number(f.opacity)]),
        dim: bg ? getComputedStyle(bg).transitionDuration : "" };
    });
    const readRing = () => page.evaluate(() => {
      const fab = document.getElementById("edFab");
      const a = fab.getAnimations().filter(x => x.effect && x.effect.getKeyframes().some(f => f.boxShadow));
      return { n: a.length, duration: a[0] ? a[0].effect.getTiming().duration : 0 };
    });
    await page.evaluate(() => document.getElementById("modalMin").click());
    await sleep(40);
    const during = await readGhost();
    await sleep(reduced ? 150 : 270);
    const ring = await readRing();
    await sleep(500);
    const after = await readGhost();
    let back = null;
    await page.evaluate(() => document.getElementById("edFab").click());
    await sleep(40);
    back = await page.evaluate(() => {
      const a = document.getAnimations().filter(x => !(x instanceof CSSAnimation) && x.effect && x.effect.target === document.getElementById("modalCard"))[0];
      const t = a ? a.effect.getTiming() : {}, f = a ? a.effect.getKeyframes() : [];
      return { duration: t.duration, easing: t.easing, from: f[0] && f[0].transform ? String(f[0].transform) : "", fade: f.map(x => x.opacity).join(",") };
    });
    await ctx.close();
    return { during, ring, after, back };
  };
  const sf8ok = r => r.during.ghosts === 1 && r.during.inModal && r.during.duration === 240 && r.during.easing === "cubic-bezier(0.4, 0, 1, 1)" && r.during.moves
    && r.during.fadesFrom.some(p => p[0] === 0.55 && p[1] === 1) && r.during.fadesFrom.some(p => p[0] === 1 && p[1] === 0)
    && r.during.dim === "0.24s" && r.after.ghosts === 0 && r.ring.n === 1 && r.ring.duration === 420
    && r.back.duration === 240 && r.back.easing === "cubic-bezier(0.2, 0.7, 0.3, 1)" && /scale\(/.test(r.back.from);
  const sf8quiet = r => r.during.ghosts === 1 && r.during.duration === 120 && !r.during.moves && r.after.ghosts === 0 && r.ring.n === 1;
  {
    const r = await sf8run();
    check(sf8ok(r), "sf8a Minimise flies a copy into the button on 240 ms and cubic-bezier(.4,0,1,1), fading over the last 45%, the dim lifting on 240 ms, the button ringing once, and bringing it back on 240 ms and the engine's curve", r);
    const q = await sf8run(undefined, true);
    check(sf8quiet(q), "sf8b under quiet motion the copy only fades on 120 ms, with no travel, and the button rings", q);
  }
  for (const [tag, id] of [["fly-out", "sf8c"], ["fly-ring", "sf8d"], ["fly-in", "sf8e"]])
    domPlants.push([id + " lifting plant:" + tag + " turns sf8a red", async lab => {
      const htmlPath = path.join(lab, tag + ".html");
      if (await buildLiftedHtml("src/modules/dialog.js", tag, htmlPath) < 0) return false;
      return !sf8ok(await sf8run("file:///" + htmlPath.replace(/\\\\/g, "/")));
    }]);

  /* sf15: About lives wholly in Settings' About category; the window is gone; the tour and Maintenance have no way in from it
     (finding 15). The window's own parts, moved in: the mark and name, the version and its day, what is new, the licence, the credit. */
  const sf15run = async (url, offer) => {
    const { ctx, page } = await launchDeskPage(browser, { url, width: 1280, height: 900, update: offer });
    await page.evaluate(() => { openSettings("about"); });
    await sleep(500);
    const read = () => page.evaluate(() => {
      const host = document.getElementById("screenHost"), box = host.querySelector(".about-in");
      const txt = sel => { const e = box && box.querySelector(sel); return e ? e.textContent.trim() : ""; };
      const folds = box ? [...box.querySelectorAll("details")].map(d => ({ label: (d.querySelector("summary") || {}).textContent.trim(), open: d.open })) : [];
      const see = host.querySelector("#setUpdateSee"), num = box && box.querySelector(".about-num");
      return {
        here: !!box, mark: !!(box && box.querySelector("canvas.about-mark")), name: txt(".about-name"), version: txt(".about-num"), cap: txt(".about-cap"),
        newHead: txt(".about-h"), news: box ? box.querySelectorAll(".about-new li").length : 0, folds,
        credit: txt(".about-credit"), stardust: !!(box && box.querySelector(".about-credit a[href]")),
        tour: !!host.querySelector("#setTour") || /Show tour/.test(host.textContent), maint: !!host.querySelector("#setMaint") || !!host.querySelector('[data-row="maintenance"]'),
        windowBtn: !!host.querySelector("#setAbout"), modalShown: !document.getElementById("modal").hidden,
        seeAtRight: !!see && !!num && see.getBoundingClientRect().left > num.getBoundingClientRect().right
          && Math.abs((see.getBoundingClientRect().top + see.getBoundingClientRect().bottom) / 2 - (num.getBoundingClientRect().top + num.getBoundingClientRect().bottom) / 2) < 60
          && see.getBoundingClientRect().right > host.getBoundingClientRect().right - 80,
        see: !!see
      };
    });
    const first = await read();
    await page.evaluate(() => { for (const s of document.querySelectorAll(".about-in details > summary")) s.click(); });
    await sleep(200);
    const opened = await page.evaluate(() => [...document.querySelectorAll(".about-in details")].map(d => ({ open: d.open, body: d.textContent.length })));
    const legal = await page.evaluate(() => !!document.querySelector(".about-in .about-legal"));
    await ctx.close();
    return { first, opened, legal };
  };
  const sf15ok = r => {
    const f = r.first;
    return f.here && f.mark && f.name === "Etiuda Desk" && f.version.length > 0 && /the version on this computer/.test(f.cap) && f.newHead === "New in this version" && f.news >= 4
      && f.folds.length === 1 && /End-User Licence Agreement/.test(f.folds[0].label) && !f.folds[0].open
      && r.opened.every(o => o.open) && r.legal && /Max Gwiazda/.test(f.credit) && f.stardust
      && !f.tour && !f.maint && !f.windowBtn && !f.modalShown;
  };
  const sf15via = async url => {
    const { ctx, page } = await launchDeskPage(browser, { url, width: 1280, height: 900 });
    await page.click("#settingsBtn");
    await sleep(250);
    await page.evaluate(() => { const b = document.querySelector('[data-act="about"]'); if (b) b.click(); });
    await sleep(500);
    const via = await page.evaluate(() => ({ cat: !!document.querySelector('#screenHost .sx-sec.on[data-sx="about"]'), here: !!document.querySelector("#screenHost .about-in"), modal: !document.getElementById("modal").hidden }));
    await ctx.close();
    return via;
  };
  const sf15viaOk = via => via.cat && via.here && !via.modal;
  const sf15see = async url => {
    const o = await sf15run(url, { offer: "9.9.9", look: "read" });
    return { see: o.first.see, right: o.first.seeAtRight, none: (await sf15run(url)).first.see };
  };
  const sf15seeOk = r => r.see && r.right && !r.none;
  {
    const r = await sf15run();
    check(sf15ok(r), "sf15a About stands in Settings' About category with the mark and name, the version and its day, what is new, and the licence folded and opening in place, and the credit; no Earlier versions, no Show tour, no Maintenance, no window (was: Earlier versions and the licence folded)", r);
    const via = await sf15via();
    check(sf15viaOk(via), "sf15b the Menu's About opens Settings at its About category, and no window", via);
    const see = await sf15see();
    check(sf15seeOk(see), "sf15c with an update offered See what's new stands at the right end of the version's row, and with none it is not there", see);
  }
  for (const [file, tag, id, judge] of [["src/modules/settings.js", "about-in-settings", "sf15d", async u => { try { return sf15ok(await sf15run(u)); } catch (e) { return false; } }],
    ["src/modules/header-menus.js", "menu-about-settings", "sf15e", async u => sf15viaOk(await sf15via(u))],
    ["src/template.html", "about-see-right", "sf15f", async u => sf15seeOk(await sf15see(u))]])
    domPlants.push([id + " lifting plant:" + tag + " turns its check red", async lab => {
      const htmlPath = path.join(lab, tag + ".html");
      if (await buildLiftedHtml(file, tag, htmlPath) < 0) return false;
      return !(await judge("file:///" + htmlPath.replace(/\\\\/g, "/")));
    }]);

  /* sf15g: a fold's title in About stays readable under the pointer, which paints no mark behind it (N5). The accent title on the
     accent-soft wash was the mark that swallowed it. */
  const sf15hover = async url => {
    const { ctx, page } = await launchDeskPage(browser, { url, width: 1280, height: 900 });
    await page.evaluate(() => { openSettings("about"); });
    await sleep(500);
    await page.hover(".about-in details.acc > summary");
    await sleep(300);
    const r = await page.evaluate(() => {
      const sm = document.querySelector(".about-in details.acc > summary");
      const bg = getComputedStyle(sm).backgroundColor;
      return { bg, clear: bg === "rgba(0, 0, 0, 0)" || bg === "transparent" };
    });
    await ctx.close();
    return r;
  };
  {
    const r = await sf15hover();
    check(r.clear, "sf15g a fold's title in About has no mark behind it under the pointer", r);
  }
  domPlants.push(["sf15h lifting plant:about-no-hover-mark turns sf15g red", async lab => {
    const htmlPath = path.join(lab, "about-no-hover-mark.html");
    if (await buildLiftedHtml("src/template.html", "about-no-hover-mark", htmlPath) < 0) return false;
    return !(await sf15hover("file:///" + htmlPath.replace(/\\/g, "/"))).clear;
  }]);

  /* sf16: the sample catalog's watermark belongs to the chat tab alone; Settings, Library, Maintenance and every other tab are
     clear of it (N15). The mark is shown by hand here so the check holds the layout rule and not the catalog's state. */
  const sf16run = async url => {
    const { ctx, page } = await launchDeskPage(browser, { url, width: 1280, height: 900 });
    const seen = () => page.evaluate(() => { const m = document.getElementById("sampleMark"); m.hidden = false; return getComputedStyle(m).display !== "none"; });
    const chat = await seen();
    await page.evaluate(() => { openSettings("about"); });
    await sleep(500);
    const settings = await seen();
    await ctx.close();
    return { chat, settings };
  };
  const sf16ok = r => r.chat === true && r.settings === false;
  {
    const r = await sf16run();
    check(sf16ok(r), "sf16a the sample catalog's watermark shows in the chat tab and not in Settings", r);
  }
  domPlants.push(["sf16b lifting plant:sample-mark-chat-only turns sf16a red", async lab => {
    const htmlPath = path.join(lab, "sample-mark-chat-only.html");
    if (await buildLiftedHtml("src/template.html", "sample-mark-chat-only", htmlPath) < 0) return false;
    return !sf16ok(await sf16run("file:///" + htmlPath.replace(/\\/g, "/")));
  }]);

  /* sf17: a held Escape (key repeat) in Settings closes the screen tabs and then every conversation, asking nothing, and leaves
     one cleared tab (N6). The key is held as a person holds it: a real key down, repeated, to whatever has the focus. */
  const sf17run = async url => {
    const { ctx, page } = await launchDeskPage(browser, { url, width: 1280, height: 900 });
    await page.evaluate(() => { const p = document.getElementById("pax"); p.value = "Anna"; p.dispatchEvent(new Event("input", { bubbles: true })); addTab(); openSettings("about"); });
    await sleep(500);
    const read = () => page.evaluate(() => ({ screen: document.body.classList.contains("screen-on"), tabs: document.querySelectorAll("#tabsBar .tab[data-tid]").length,
      asked: /Press Esc again/.test(document.getElementById("toast").textContent) }));
    const start = await read();
    let asked = false;
    for (let i = 0; i < 12; i++) { await page.keyboard.down("Escape"); await sleep(70); if ((await read()).asked) asked = true; }
    await page.keyboard.up("Escape");
    const end = await read();
    await ctx.close();
    return { start, end, asked };
  };
  const sf17ok = r => r.start.screen && r.start.tabs === 2 && !r.end.screen && r.end.tabs === 1 && !r.asked;
  {
    const r = await sf17run();
    check(sf17ok(r), "sf17a a held Escape in Settings closes it and then every conversation, asking nothing, leaving one tab", r);
  }
  for (const [file, tag, id] of [["src/modules/run-shortcut.js", "held-closes-screens", "sf17b"], ["src/modules/tabs.js", "held-wipes-tabs", "sf17c"]])
    domPlants.push([id + " lifting plant:" + tag + " turns sf17a red", async lab => {
      const htmlPath = path.join(lab, tag + ".html");
      if (await buildLiftedHtml(file, tag, htmlPath) < 0) return false;
      return !sf17ok(await sf17run("file:///" + htmlPath.replace(/\\/g, "/")));
    }]);

  /* sf18: one Esc hold does one thing. A hold that begins with an editor open closes the editors and stops there: the conversations
     stay as they were (N6). The key is held as in sf17, to whatever has the focus. */
  const sf18run = async url => {
    const { ctx, page } = await sampleDeskPage(browser, { url });
    const first = await page.evaluate(() => [...document.querySelectorAll("#list .card[data-id]")].slice(0, 1).map(c => c.dataset.id)[0]);
    await page.evaluate(() => { const p = document.getElementById("pax"); p.value = "Anna"; p.dispatchEvent(new Event("input", { bubbles: true })); addTab(); });
    await sleep(300);
    await page.evaluate(id => openCardEditor(id), first);
    await page.waitForFunction(() => !!document.getElementById("meSave"), { timeout: 10000 });
    await sleep(250);
    const start = await page.evaluate(() => ({ editor: !!document.getElementById("meSave"), tabs: document.querySelectorAll("#tabsBar .tab[data-tid]").length }));
    for (let i = 0; i < 12; i++) { await page.keyboard.down("Escape"); await sleep(70); }
    await page.keyboard.up("Escape");
    const end = await page.evaluate(() => ({ editor: !!document.getElementById("meSave") && !document.getElementById("modal").hidden, tabs: document.querySelectorAll("#tabsBar .tab[data-tid]").length }));
    await ctx.close();
    return { start, end };
  };
  const sf18ok = r => r.start.editor && r.start.tabs === 2 && !r.end.editor && r.end.tabs === 2;
  {
    const r = await sf18run();
    check(sf18ok(r), "sf18a a hold of Esc that begins with an editor open closes the editors and leaves the conversations as they were", r);
  }
  domPlants.push(["sf18b lifting plant:hold-yields-to-editors turns sf18a red", async lab => {
    const htmlPath = path.join(lab, "hold-yields-to-editors.html");
    if (await buildLiftedHtml("src/modules/keydown.js", "hold-yields-to-editors", htmlPath) < 0) return false;
    return !sf18ok(await sf18run("file:///" + htmlPath.replace(/\\/g, "/")));
  }]);

  /* sf12c: on a narrow window the row's cells give way as they did: the name keeps its room (the key beside the switch must wrap under it
     where the cell is short, not squeeze the name to nothing). The rows stand in their panel (ecPanelHtml), which stacks them under 720px. */
  /* Under 520px of list a second rule stacks the row by itself, so the 330px list alone cannot see the stacking rule of 520 to 719px. */
  const sf12narrow = async url => {
    const { ctx, page } = await launchDeskPage(browser, { url, width: 600 });
    await page.evaluate(() => { openManage(); });
    await sleep(500);
    const r = await page.evaluate(() => {
      const sw = '<label class="ec-priv"><input type="checkbox" class="ec-priv-sw" role="switch"><span>Private</span></label>';
      const team = '<span class="ec-team"><span>Team catalog</span></span>';
      const rows = [{ name: "Returns and refunds.ec", teamHtml: team, trust: "valid", print: "0123456789abcdef", team: true, ed: "rev 14", cnt: "96 cards 31 intents" },
        { name: "Gift orders.ec", teamHtml: sw, trust: "valid", print: "0123456789abcdef", ed: "rev 1", cnt: "248 cards 75 intents" }];
      return [330, 600].flatMap(width => {
        const box = document.createElement("div");
        box.id = "mgCatList"; box.className = "ec-list"; box.style.cssText = "position:fixed;left:0;top:80px;width:" + width + "px;z-index:9999";
        box.innerHTML = ecPanelHtml("Personal catalogs", rows.map(o => ecRowHtml(o)), true);
        document.body.appendChild(box);
        const out = [...box.querySelectorAll(".ec-row")].map(row => ({ width, name: Math.round(row.querySelector(".ec-name").getBoundingClientRect().width), h: Math.round(row.getBoundingClientRect().height) }));
        box.remove();
        return out;
      });
    });
    await ctx.close();
    return r;
  };
  const sf12narrowOk = r => r.every(x => x.name >= x.width / 2 && x.h <= 200);
  {
    const r = await sf12narrow();
    check(sf12narrowOk(r), "sf12c at 600 px, in a list 330 px wide and in one 600 px wide, a row's name keeps half the list's width or more and the row stays under 200 px tall", r);
  }
  /* MOVED with the panels: the sentence was "sf12d lifting plant:ec-whose-wrap turns sf12c red" (the whose cell stacking under 1100px of
     window); the panel's stacking rule now gives the name its room. */
  domPlants.push(["sf12d lifting plant:ec-panel-fold turns sf12c red", async lab => {
    const htmlPath = path.join(lab, "ec-panel-fold-12.html");
    if (await buildLiftedHtml("src/template.html", "ec-panel-fold", htmlPath) < 0) return false;
    return !sf12narrowOk(await sf12narrow("file:///" + htmlPath.replace(/\\\\/g, "/")));
  }]);

  /* sf30, sf31: the Library's Catalog & data page drawn as panels, the catalogs' columns the panel's own. At the desk's narrowest
     window (546 px) nothing leaves its panel and the page never scrolls sideways, on a team, alone and with nothing loaded, in both
     themes; at 1280 each column heading starts where that column's cells start in every row. The host is a stub listing invented files. */
  const catDataRun = async (url, kase, theme, width, lang) => {
    const ctx = await browser.createBrowserContext();
    const page = await ctx.newPage();
    await page.setViewport({ width, height: 860, deviceScaleFactor: 1 });
    await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
    await page.evaluateOnNewDocument((kase, theme, lang) => {
      let desk = { eTourDone_v3: "1", eTourInvite_v3: "1", eFirstSigninSeen: "1", eAgent: "Bench Agent", eNameAsked: "1", eTheme: theme, eUiLang: lang || "en", eStill: "1" };
      const now = Date.now(), d = 86400000, P = "sha256:" + "a".repeat(64);
      const files = kase === "empty" ? [] : [
        { name: "Returns and refunds with a long name.ec", mtime: now - 2 * d, cards: 96, macros: 140, intents: 31, cats: 7, rev: 14, edition: "2026-11-27", id: "c-returns", sha: P, leadSigned: kase !== "alone" },
        { name: "Weekend notes.ec", mtime: now - 5 * d, cards: 11, macros: 14, intents: 4, cats: 2, rev: 3, id: "c-weekend", sha: "sha256:" + "b".repeat(64) }];
      /* "full": the catalog in use carries this desk's edits (so Export stands beside Eject), two teammates' files hang under it, one
         stands alone, and a catalog of the person's own is kept on this desk (Load and Remove from list), so every kind of act the page
         draws is in one of its panels. */
      if (kase === "full") {
        const desk1 = (id, name, grew) => ({ name: name + ".ec", mtime: now - d, cards: 9, macros: 12, intents: 3, cats: 2, rev: 1, id: id + "-0badf00d", desk: { id, name }, grew });
        files.push(desk1("d1aaaabbbbccccdddd", "Jan", { id: "mirabelka", sha: "" }), desk1("d1eeeeffff00001111", "Marta", { id: "mirabelka", sha: "" }),
          desk1("d1222233334444aaaa", "Piotr", null));
        desk.eKeptCatalogs = JSON.stringify({ "c-notes": { id: "c-notes", at: now - 9 * d, from: "Trade notes.ec",
          catalog: { id: "c-notes", rev: 1, version: "2026-11-19", cards: [{ id: "n1" }, { id: "n2" }], categories: { a: {} } } } });
      }
      const content = kase === "team" || kase === "full" ? { team: "North quay", told: true, private: ["c-weekend"], listed: ["c-returns"], teamCatalogPins: [P] } : null;
      window.E_HOST = {
        deskRead: () => JSON.stringify(desk), deskSave: t => { desk = JSON.parse(t); return true; }, deskWrite: t => { desk = JSON.parse(t); return Promise.resolve(true); },
        deskPatch: (t, n) => { const p = JSON.parse(t); Object.keys(p).forEach(k => { if (p[k] === null) delete desk[k]; else desk[k] = p[k]; }); return n ? true : Promise.resolve(true); },
        onDeskSynced: () => {}, catalogFolder: "D:\\Shared catalogs\\Etiuda\\a folder with a long name for the narrow window",
        catalogFiles: () => Promise.resolve(files), branchIdentity: () => Promise.resolve(null), openCatalogFolder: () => Promise.resolve(true),
        teamJoin: op => Promise.resolve(op === "content" ? content : { sealed: null, join: null, leads: [] })
      };
    }, kase, theme, lang || "en");
    await seatPage(page);
    if (kase !== "empty") await E.seedCatalog(page, SAMPLE);
    await page.goto(url || ENGINE_URL, { waitUntil: "load", timeout: 60000 });
    await page.waitForFunction(() => !!document.getElementById("settingsBtn"), { timeout: 30000 });
    if (await page.$("#ecYes")) { await page.click("#ecYes"); await page.waitForNavigation({ waitUntil: "load", timeout: 15000 }).catch(() => null); }
    await sleep(1500);
    if (kase === "full") await page.evaluate(() => { window.pack.who = "Bench Agent"; window.savePack(); });
    await page.evaluate(() => { document.querySelectorAll("body > .bub").forEach(x => x.remove()); openManage(); });
    await sleep(600);
    await page.evaluate(() => { const b = document.querySelector('.sx-sec[data-lm="data"]'); if (b) b.click(); });
    await sleep(1500);
    const r = await page.evaluate(() => {
      const sec = document.querySelector('details.manage-sec[data-mg="data"]'), pane = document.getElementById("libPage");
      if (!sec || !pane) return { missing: true };
      const panelOf = el => el.closest(".ec-pn") || el.closest(".sx-card");
      const out = [];
      sec.querySelectorAll("button, input, code.open-folder, .ec-key, .ec-who").forEach(el => {
        const b = el.getBoundingClientRect();
        if (!b.width || !b.height) return;
        const p = panelOf(el).getBoundingClientRect();
        if (b.right > p.right + 0.5 || b.left < p.left - 0.5) out.push((el.textContent || el.className).trim().slice(0, 30) + " " + Math.round(b.left) + ".." + Math.round(b.right) + " in " + Math.round(p.left) + ".." + Math.round(p.right));
      });
      const root = document.documentElement;
      /* One row of column names over every panel. */
      const cols = [...sec.querySelectorAll(".ec-pn[data-ec-panel]")].map(pn => {
        const heads = [...sec.querySelectorAll("#mgCatList > .ec-cols > span")].map(s => s.getBoundingClientRect().left);
        const cells = [...pn.querySelectorAll(".ec-row")].map(r => [".ec-name", ".ec-edn", ".ec-cnt"].map(s => { const c = r.querySelector(s); return c && c.getBoundingClientRect().width ? c.getBoundingClientRect().left : null; }));
        return { heads, cells };
      });
      const names = [...sec.querySelectorAll(".ec-row .ec-name")].filter(n => n.getClientRects().length).map(n => Math.round(n.getBoundingClientRect().width));
      /* Each catalog panel's acts: per row, the left edge of its first shown button and the right edge of its last, and how many it holds. */
      const acts = [...sec.querySelectorAll("#mgCatList .ec-pn")].map(pn => [...pn.querySelectorAll(".ec-row .ec-acts")].map(a => {
        const bs = [...a.querySelectorAll("button")].map(x => x.getBoundingClientRect()).filter(q => q.width > 0);
        const beside = a.getBoundingClientRect().left >= a.closest(".ec-row").querySelector(".ec-name").getBoundingClientRect().right;
        return bs.length ? [Math.min(...bs.map(q => q.left)), Math.max(...bs.map(q => q.right)), bs.length, beside] : null;
      }).filter(Boolean));
      return { panels: sec.querySelectorAll(".ec-pn").length, rows: sec.querySelectorAll(".ec-row").length, out, name: names.length ? Math.min(...names) : null, acts,
        doc: [root.scrollWidth, root.clientWidth], pane: [pane.scrollWidth, pane.clientWidth], cols };
    });
    await ctx.close();
    return r;
  };
  const catDataNarrowOk = r => !r.missing && r.panels >= 2 && r.out.length === 0 && r.doc[0] <= r.doc[1] && r.pane[0] <= r.pane[1] && (r.name == null || r.name >= 120);
  const catDataColsOk = r => !r.missing && r.cols.length >= 2 && r.cols.filter(c => c.heads.length).every(c => c.heads.length >= 3
    && c.cells.filter(x => x.every(v => v != null)).length >= 1 && c.cells.every(x => x.every((v, i) => v == null || Math.abs(v - c.heads[i]) <= 1)));
  {
    const narrow = [];
    for (const kase of ["team", "alone", "empty"]) for (const theme of ["dark", "light"]) narrow.push([kase + " " + theme, await catDataRun("", kase, theme, 546)]);
    /* At 820 px the list is 520 to 719px wide, where the panel's own stacking rule alone gives the name its room. */
    for (const kase of ["team", "full"]) narrow.push([kase + " dark 820", await catDataRun("", kase, "dark", 820)]);
    check(narrow.every(([, r]) => catDataNarrowOk(r)),
      "sf30a at 546 and 820 px Catalog & data is drawn as panels, every control stays inside its panel, every catalog's name keeps 120 px or more, and neither the document nor the page pane scrolls sideways, on a team, alone and with nothing loaded, dark and light",
      narrow.filter(([, r]) => !catDataNarrowOk(r)));
    const wide = await catDataRun("", "team", "dark", 1280);
    check(catDataColsOk(wide), "sf31a at 1280 px each catalog panel's column headings start where that column's cells start in every row, on a team", wide.cols);
  }
  /* sf32: the acts of a panel line up down the column, at their right edge where they stand beside the row and at their left edge
     where they stand under it. Read on the fullest page (Export and Eject, teammates' See what changed, Load, Load and Remove
     from list), English and Polish, dark and light, at 1280 and at 546. */
  const actsLine = r => !r.missing && r.acts.length >= 2 && r.acts.some(p => p.some(a => a[2] >= 2)) && r.acts.every(p => p.length < 2
    || p.every(a => a[3] === p[0][3] && Math.abs(a[a[3] ? 1 : 0] - p[0][a[3] ? 1 : 0]) <= 0.5));
  {
    const seen = [];
    for (const lang of ["en", "pl"]) for (const theme of ["dark", "light"]) for (const w of [1280, 546]) seen.push([lang + " " + theme + " " + w, await catDataRun("", "full", theme, w, lang)]);
    check(seen.every(([, r]) => actsLine(r)),
      "sf32a within each catalog panel every row's acts line up down the column, in English and Polish, dark and light, at 1280 and 546",
      seen.filter(([, r]) => !actsLine(r)).map(([k, r]) => [k, r.acts]));
  }
  domPlants.push(["sf32b lifting plant:ec-acts-span turns sf32a red", async lab => {
    const htmlPath = path.join(lab, "ec-acts-span.html");
    if (await buildLiftedHtml("src/template.html", "ec-acts-span", htmlPath) < 0) return false;
    return !actsLine(await catDataRun("file:///" + htmlPath.replace(/\\/g, "/"), "full", "dark", 1280, "en"));
  }]);
  domPlants.push(["sf30b lifting plant:ec-panel-fold turns sf30a red", async lab => {
    const htmlPath = path.join(lab, "ec-panel-fold.html");
    if (await buildLiftedHtml("src/template.html", "ec-panel-fold", htmlPath) < 0) return false;
    return !catDataNarrowOk(await catDataRun("file:///" + htmlPath.replace(/\\/g, "/"), "full", "dark", 820));
  }]);

  /* fh: the small findings of the first hour (23, 34, 42, 5, 46). Each plant is the old code put back in place of the new, by an
     anchor that must match once, and the check it belongs to must go red alone. */
  const fhUrl = file => "file:///" + file.replace(/\\/g, "/");
  const fhPlant = (id, relMod, anchor, put, judge, run) => domPlants.push([id, async lab => {
    const htmlPath = path.join(lab, id.split(" ")[0] + ".html");
    if (await buildPatchedHtml(relMod, anchor, put, htmlPath) < 0) return false;
    return !judge(await run(fhUrl(htmlPath)));
  }]);

  /* fh23: with no catalog in use the Library keeps its order and opens on All sections; All sections and Catalog & data stay
     active, and every other section is greyed out and inaccessible, its title greyed on All sections. */
  const fhEmptyLib = async (url, lang, theme, extra) => {
    const { ctx, page } = await launchDeskPage(browser, { url, width: 1280, height: 800, desk: { eUiLang: lang, eTheme: theme } });
    if (extra) await page.evaluate(extra);
    await page.evaluate(() => { openManage(); });
    await sleep(500);
    const r = await page.evaluate(() => {
      const host = document.getElementById("screenHost"), pg = host.querySelector("#libPage");
      return {
        allNav: [...host.querySelectorAll(".sx-sec")].map(b => ({
          lm: b.getAttribute("data-lm"), off: b.classList.contains("team-off"),
          dis: b.getAttribute("aria-disabled"), tab: b.getAttribute("tabindex"), title: b.getAttribute("title") || ""
        })),
        nav: [...host.querySelectorAll(".sx-sec[data-lm]")].map(b => b.getAttribute("data-lm")),
        secs: [...host.querySelectorAll("details.manage-sec")].map(d => d.getAttribute("data-mg")),
        offSecs: [...host.querySelectorAll("details.manage-sec.team-off")].map(d => d.getAttribute("data-mg")),
        load: !!host.querySelector("#mgImportCatalog"), addCat: !!host.querySelector("#mgAddCat"),
        wipe: !!host.querySelector("#mgWipe"), bring: !!host.querySelector("#mgBring"),
        title: (host.querySelector("#libTitle") || {}).textContent || "", shownSec: pg ? !!pg.querySelector('details.manage-sec[data-mg="data"]') : false,
        on: (host.querySelector(".sx-sec.on") || { getAttribute: () => null }).getAttribute("data-lm"),
        onName: ((host.querySelector(".sx-sec.on") || {}).textContent || "").trim(),
        offTitles: [...host.querySelectorAll("details.manage-sec.team-off")].map(d => {
          const h = d.querySelector("summary h3"), sec = host.querySelector('details.manage-sec[data-mg="data"]>summary h3');
          return !d.hidden && !!h && h.getClientRects().length > 0 && !!sec && getComputedStyle(h).color !== getComputedStyle(sec).color;
        })
      };
    });
    await ctx.close();
    return r;
  };
  const fhNavOk = r => r.nav.join() === "all,data" && r.allNav.length === 5 && r.on === "all"
    && r.allNav.slice(0, 2).every(x => !x.off) && r.allNav[0].lm === "all" && r.allNav[1].lm === "data"
    && r.allNav.slice(2).every(x => x.off && x.dis === "true" && x.tab === "-1" && x.lm === null && x.title);
  const fhBodyOk = r => r.secs.join() === "data" && !r.offSecs.length && r.load && !r.addCat && r.shownSec && r.title === r.onName;
  /* A catalog put down while the Library stood on Intents: the desk starts again in place, and the Library must open on what is left. */
  const fhEjected = async url => {
    const { ctx, page } = await sampleDeskPage(browser, { url, width: 1280, height: 800 });
    await page.evaluate(() => { openManage(); });
    await sleep(400);
    await page.evaluate(() => { document.querySelector('.sx-sec[data-lm="intents"]').click(); });
    await sleep(400);
    await page.evaluate(() => { ejectCatalog(); });
    await sleep(1500);
    await page.evaluate(() => { openManage(); });
    await sleep(700);
    const r = await page.evaluate(() => {
      const host = document.getElementById("screenHost"), d = host.querySelector('details.manage-sec[data-mg="data"]');
      return { nav: [...host.querySelectorAll(".sx-sec[data-lm]")].map(b => b.getAttribute("data-lm")), title: (host.querySelector("#libTitle") || {}).textContent || "",
        dataShown: !!d && !d.hidden && d.getClientRects().length > 0, on: (host.querySelector(".sx-sec.on") || {}).textContent || "" };
    });
    await ctx.close();
    return r;
  };
  const fhOpenOk = r => r.nav.join() === "all,data" && r.title === "All sections" && r.dataShown && r.on === "All sections";
  {
    const seen = [];
    for (const lang of ["en", "pl"]) for (const theme of ["dark", "light"]) seen.push([lang + " " + theme, await fhEmptyLib("", lang, theme)]);
    check(seen.every(([, r]) => fhNavOk(r)), "fh23a with no catalog in use the Library's left panel keeps All sections first and Catalog & data second, both active, opens on All sections, and greys out the other sections, inaccessible, in English and Polish, dark and light",
      seen.map(([k, r]) => [k, r.on, r.allNav]));
    check(seen.every(([, r]) => fhBodyOk(r)),
      "fh23b with no catalog in use the Library's All sections holds Catalog & data alone, with Load catalog file and no New category button, and no heading of another section",
      seen.map(([k, r]) => [k, r.title, r.onName, r.secs, r.offSecs, r.load, r.addCat]));
    /* Nowhere to hold a reply, no door to write one: neither the button nor its key, on a chat tab or in the Library. A category of
       the desk's own brings both back. */
    {
      const { ctx, page } = await launchDeskPage(browser, { width: 1280, height: 800 });
      const probe = async () => {
        const shown = await page.evaluate(() => document.getElementById("addCardFab").getClientRects().length > 0);
        await page.keyboard.down("Alt"); await page.keyboard.press("KeyN"); await page.keyboard.up("Alt");
        await sleep(400);
        const opened = await page.evaluate(() => !!document.getElementById("meSave"));
        if (opened) { await page.keyboard.press("Escape"); await sleep(400); }
        return { shown, opened };
      };
      const chat = await probe();
      await page.evaluate(() => { openManage(); });
      await sleep(500);
      const lib = await probe();
      await ctx.close();
      check(!chat.shown && !chat.opened && !lib.shown && !lib.opened, "fh23j with no catalog in use and nothing of one's own, no + stands and its key opens no editor, on a chat tab or in the Library", { chat, lib });
    }
    const ejected = await fhEjected("");
    check(fhOpenOk(ejected), "fh23c a catalog put down while the Library stood on Intents leaves the Library open on All sections, Catalog & data shown", ejected);
  }
  {
    const { ctx, page } = await sampleDeskPage(browser, { width: 1280, height: 800 });
    await page.evaluate(() => { openManage(); });
    await sleep(500);
    const r = await page.evaluate(() => ({
      nav: [...document.querySelectorAll("#screenHost .sx-sec[data-lm]")].map(b => b.getAttribute("data-lm")),
      secs: [...document.querySelectorAll("#screenHost details.manage-sec")].map(d => d.getAttribute("data-mg"))
    }));
    await ctx.close();
    check(r.nav.join() === "all,data,catmac,intents,who" && r.secs.join() === "data,catmac,intents,who",
      "fh23d with a catalog in use the Library puts All sections then Catalog & data first before Categories & replies, Intents and ROLE suggestions", r);
  }
  fhPlant("fh23e lifting the nav's empty-desk filter turns fh23a red", "src/modules/manage.js", "const noCat=!libHasCatalog();", "const noCat=false;",
    r => fhNavOk(r), url => fhEmptyLib(url, "en", "light"));
  fhPlant("fh23f lifting the body's empty-desk cut turns fh23b red", "src/modules/manage.js", "const hasCat=libHasCatalog();", "const hasCat=true;",
    r => fhBodyOk(r), url => fhEmptyLib(url, "en", "light"));
  fhPlant("fh23g lifting the open-section's empty-desk return turns fh23c red", "src/modules/manage.js", "if(!libHasCatalog() && libOn!==\"data\") return \"all\";", "",
    r => fhOpenOk(r), url => fhEjected(url));

  /* fh23h: the Library's All sections is All settings' layout: as many columns at the same width, the first sections across
     the top left to right, each later one in the column standing shortest (any within 2 px), one gap under the one above.
     A section that stands alone takes the whole width. */
  {
    const edges = bs => [...new Set(bs.map(b => Math.round(b.left / 4) * 4))].sort((a, b) => a - b);
    const faults = (bs, gap) => {
      const cols = edges(bs), foot = cols.map(() => null), bad = [];
      bs.forEach((b, i) => {
        const col = cols.findIndex(e => Math.abs(Math.round(b.left / 4) * 4 - e) <= 4);
        const low = Math.min(...foot.map(f => f == null ? -Infinity : f));
        const free = cols.map((_, c) => c).filter(c => (foot[c] == null ? -Infinity : foot[c]) <= low + 2);
        const want = foot[col] == null ? bs[0].top : foot[col] + gap;
        if (free.indexOf(col) < 0 || Math.abs(b.top - want) > 2) bad.push({ i, name: b.name, col, free, top: Math.round(b.top), want: Math.round(want) });
        foot[col] = b.bottom;
      });
      return bad;
    };
    const read = (page, sel, gridSel) => page.evaluate((sel, gridSel) => {
      const g = document.querySelector(gridSel);
      return { gap: g ? parseFloat(getComputedStyle(g).rowGap) : -1, across: g ? Math.round(g.getBoundingClientRect().width) : -1,
        blocks: [...document.querySelectorAll(sel)].filter(b => !b.hidden && b.getClientRects().length).map(b => {
          const r = b.getBoundingClientRect(); return { name: b.getAttribute("data-mg") || b.getAttribute("data-sec"), left: r.left, top: r.top, bottom: r.bottom, width: Math.round(r.width) };
        }) };
    }, sel, gridSel);
    const seen = [];
    for (const [desk, w] of [["sample", 1600], ["sample", 2400], ["none", 1600]]) {
      const { ctx, page } = desk === "sample" ? await sampleDeskPage(browser, { width: w, height: 900 }) : await launchDeskPage(browser, { width: w, height: 900 });
      await page.evaluate(() => { openManage(); });
      await sleep(600);
      const lib = await read(page, "#libPage>.sx-card>details.manage-sec", "#libPage>.sx-card");
      await page.evaluate(() => { openSettings("all"); });
      await sleep(400);
      const set = await read(page, "#setBody .sx-block", "#setBody .sx-all");
      await ctx.close();
      seen.push({ desk, w, libCols: edges(lib.blocks).length, setCols: edges(set.blocks).length, gap: lib.gap, first: (lib.blocks[0] || {}).name,
        faults: faults(lib.blocks, lib.gap).slice(0, 3), n: lib.blocks.length,
        wide: (lib.blocks[0] || {}).width, setWide: (set.blocks[0] || {}).width, across: lib.across });
    }
    check(seen.every(r => r.first === "data" && r.gap === 26 && !r.faults.length
      && (r.desk === "sample" ? r.n === 4 && r.libCols >= 2 && r.libCols === r.setCols : r.n === 1 && r.setCols > 1 && Math.abs(r.wide - r.across) <= 2)),
      "fh23h the Library's All sections lays its sections out as All settings does, at 1600 and 2400 px with the sample catalog: as many columns, read left to right, each in the column standing shortest right under the one above; with none its one section takes the whole width", seen);
  }
  /* fh23i: words typed in the bar over the Library after All sections was drawn: the found block's heading is painted, its
     words standing out from the ground behind them, the panel's or, where the found page has none, the page's, read off the
     screen, dark and light. */
  {
    const decoder = await browser.newPage();
    const inked = async (png, ground) => decoder.evaluate(async (b64, ground) => {
      const img = new Image(); img.src = "data:image/png;base64," + b64; await img.decode();
      const c = Object.assign(document.createElement("canvas"), { width: img.width, height: img.height }), x = c.getContext("2d"); x.drawImage(img, 0, 0);
      const d = x.getImageData(0, 0, img.width, img.height).data; let n = 0;
      for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - ground[0]) + Math.abs(d[i + 1] - ground[1]) + Math.abs(d[i + 2] - ground[2]) >= 120) n++;
      return n;
    }, png, ground);
    const seen = [];
    for (const theme of ["dark", "light"]) {
      const { ctx, page } = await sampleDeskPage(browser, { width: 1600, height: 900 });
      await page.evaluate(t => { document.documentElement.setAttribute("data-theme", t); openManage(); }, theme);
      await sleep(500);
      await page.click("#intent");
      await page.keyboard.type("order");
      await sleep(600);
      const at = await page.evaluate(() => {
        const d = document.querySelector('#libPage details.manage-sec[data-mg="catmac"]'), h = d && !d.hidden && d.querySelector("summary h3");
        if (!h) return null;
        const r = h.getBoundingClientRect(), cx = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d");
        const panel = getComputedStyle(document.querySelector("#libPage>.sx-card")).backgroundColor;
        cx.fillStyle = /^rgba\(.*,\s*0\)$|^transparent$/.test(panel) ? getComputedStyle(document.documentElement).getPropertyValue("--bg").trim() : panel;
        cx.fillRect(0, 0, 1, 1);
        return { name: h.textContent.trim(), x: r.left, y: r.top, w: r.width, h: r.height, ground: Array.from(cx.getImageData(0, 0, 1, 1).data).slice(0, 3) };
      });
      let ink = 0;
      if (at && at.w > 0 && at.h > 0) ink = await inked(await page.screenshot({ clip: { x: at.x, y: at.y, width: at.w, height: at.h }, encoding: "base64" }), at.ground);
      await ctx.close();
      seen.push({ theme, name: at && at.name, ink });
    }
    await decoder.close();
    check(seen.every(r => r.name === "Categories & replies" && r.ink >= 40),
      "fh23i with words typed in the bar over the Library after All sections, the found Categories & replies block carries its section's name, painted over the ground behind it, dark and light", seen);
  }

  /* fh34: Clear local changes stands in the Library only while the desk holds something it would clear. */
  const fhClear = async (url, how) => {
    const { ctx, page } = how === "none" ? await launchDeskPage(browser, { url, width: 1280, height: 800 }) : await sampleDeskPage(browser, { url, width: 1280, height: 800 });
    if (how === "star") await page.evaluate(() => { toggleFavourite(document.querySelector("#list .card[data-id]").dataset.id); });
    if (how === "edit") await page.evaluate(() => { const id = document.querySelector("#list .card[data-id]").dataset.id; putOverride(id, { t: "A title of my own" }); savePack(); });
    await page.evaluate(() => { openManage(); });
    await sleep(500);
    const r = await page.evaluate(() => ({ wipe: !!document.querySelector("#screenHost #mgWipe"), held: typeof localChangesHeld === "function" ? localChangesHeld() : null }));
    await ctx.close();
    return r;
  };
  const fhClearOk = k => (k.none.wipe === false && k.fresh.wipe === false && k.star.wipe === true && k.edit.wipe === true);
  const fhClearRun = async url => ({ none: await fhClear(url, "none"), fresh: await fhClear(url, "fresh"), star: await fhClear(url, "star"), edit: await fhClear(url, "edit") });
  {
    const k = await fhClearRun("");
    check(fhClearOk(k), "fh34a Clear local changes is not drawn with no catalog or with nothing changed, and is drawn once a card is starred or edited", k);
  }
  fhPlant("fh34b lifting the Clear row's gate turns fh34a red", "src/modules/manage.js", "if(!localChangesHeld()) clearRow=\"\";", "", fhClearOk, fhClearRun);

  /* fh42: one catalog reads under one name wherever it is named in a load, and a key says in words what it stands for. */
  const fhNames = async (url, lang) => {
    const { ctx, page } = await sampleDeskPage(browser, { url, width: 1280, height: 800 });
    const r = await page.evaluate(async () => {
      const wait = ms => new Promise(x => setTimeout(x, ms));
      const c = JSON.parse(JSON.stringify(storedCatalog())); c.id = "fh-other"; c.rev = 3;
      eOfferCatalog(c, "my-shop.ec", "", true, true);
      await wait(400);
      const offer = document.querySelector("#eCatalogOffer .ec-what b");
      const offerName = offer ? offer.textContent : null;
      const no = document.getElementById("ecNo"); if (no) no.click();
      await wait(300);
      nsSet("CatalogTrust", "none"); nsSet("CatalogFrom", "my-shop.ec"); paintCatNow();
      openManage();
      await wait(600);
      const row = document.querySelector("#mgCatList .ec-row.is-loaded");
      const bar = ((document.getElementById("catNow") || {}).innerText || "").trim();
      return {
        offerName, bar, rowName: row ? (row.querySelector(".ec-title b") || {}).textContent : null,
        sig: row ? (row.querySelector(".ec-sig") || {}).textContent : null
      };
    });
    await ctx.close();
    return r;
  };
  const fhNameOk = r => r.offerName === "my-shop.ec";
  const fhSigOk = r => r.sig === "";
  const fhSame = r => r.rowName === r.bar;
  {
    const r = await fhNames("", "en");
    check(fhNameOk(r), "fh42a the offer to load my-shop.ec names it as the file is named, my-shop.ec, as the top bar and the Library name a loaded file", r);
    check(fhSame(r), "fh42b the top bar and the Library's row name the catalog in use the same way", r);
    check(fhSigOk(r), "fh42c the Library's row of a catalog with no signature, a person's own, says nothing and draws no mark (MOVED: it said Unsigned in words beside the key)", r);
  }
  fhPlant("fh42d putting the stripped name back turns fh42a red", "src/modules/catalog-offer.js", "const shownName=catalogShownName(String(src.file||\"\"))||t(\"Unnamed catalog\");",
    "const shownName=catalogNameOfFile(String(src.file||\"\"))||t(\"Catalog\");", fhNameOk, url => fhNames(url, "en"));
  /* RETIRED, the Library's shield: fh42e, "putting the lone key back turns fh42c red", the plant of the word Unsigned beside a person's own catalog's key; nothing says that now. */

  /* fh5: a reply that names a role while none is chosen is held where it is: the clipboard keeps what it held, and the toast says what to do. */
  const fhRole = async (url, how) => {
    const { ctx, page } = await sampleDeskPage(browser, { url, width: 1280, height: 800 });
    const r = await page.evaluate(async how => {
      const wait = ms => new Promise(x => setTimeout(x, ms));
      window.__wrote = []; window.__ran = 0;
      try { Object.defineProperty(navigator, "clipboard", { value: { writeText: x => { window.__wrote.push(String(x)); return Promise.resolve(); } }, configurable: true }); } catch (e) {}
      const m = findCard(document.querySelector("#list .card[data-id]").dataset.id);
      const raw = "I am taking your question to {ROLE} in the studio.";
      const toastText = () => (document.getElementById("toast") || {}).textContent || "";
      const wheel = () => { const d = document.getElementById("roleDrum"); return !!d && d.offsetWidth > 0; };
      nsSet("Sample", "1"); lsDel("eRoleSeen"); syncRoleWheel();
      const first = { wheelBefore: wheel() };
      if (how === "chosen") { document.body.classList.remove("role-waits"); document.getElementById("roleSel").value = "Marta"; }
      withAgentName(raw, () => { window.__ran++; copy("COPIED " + raw, "Ready to paste: x", false); }, null, m);
      await wait(300);
      first.wheelAfter = wheel(); first.toast = toastText(); first.ran = window.__ran; first.wrote = window.__wrote.length; first.seen = lsGet("eRoleSeen");
      let again = null;
      if (how === "empty") {
        withAgentName(raw, () => { window.__ran++; copy("COPIED " + raw, "Ready to paste: x", false); }, null, m);
        await wait(300);
        again = { toast: toastText(), ran: window.__ran, wrote: window.__wrote.length, title: cardTitle(m) };
      }
      return { first, again };
    }, how);
    await ctx.close();
    return r;
  };
  const fhRoleOk = r => r.empty.first.ran === 0 && r.empty.first.wrote === 0 && r.empty.first.wheelAfter && r.empty.first.seen === "1"
    && /wheel/.test(r.empty.first.toast) && !/Ready to paste/.test(r.empty.first.toast)
    && r.empty.again.ran === 0 && r.empty.again.wrote === 0 && r.empty.again.toast.indexOf("Not ready: " + r.empty.again.title) === 0
    && /none is chosen yet/.test(r.empty.again.toast) && r.chosen.first.ran === 1 && r.chosen.first.wrote === 1;
  const fhRoleRun = async url => ({ empty: await fhRole(url, "empty"), chosen: await fhRole(url, "chosen") });
  {
    const r = await fhRoleRun("");
    check(fhRoleOk(r), "fh5a a reply naming a role copies nothing while none is chosen: the first time the wheel comes out with its line, after that the toast says Not ready; with a role chosen it copies", r);
  }
  fhPlant("fh5b putting the copy back where no role is chosen turns fh5a red", "src/modules/agent.js", "if(!roleHeld()){", "if(false){", fhRoleOk, fhRoleRun);

  /* fh46: nothing on the desk says it is free for personal use. */
  /* The credit is the status text's words at opening, read as they stand; the desk has no footer. */
  const fhFooter = async (url, lang) => {
    const { ctx, page } = await launchDeskPage(browser, { url, width: 1280, height: 800, desk: { eUiLang: lang } });
    const r = await page.waitForFunction(() => { const e = document.getElementById("stxEvent"); return e && e.textContent ? e.textContent : null; },
      { timeout: 20000, polling: 50 }).then(h => h.jsonValue(), () => null);
    await ctx.close();
    return r;
  };
  const fhFooterOk = r => r && /Max Gwiazda ©/.test(r.en) && /Maksa Gwiazdy ©/.test(r.pl) && /Licence 1\.0$/.test(r.en) && /Licence 1\.0$/.test(r.pl)
    && !/personal use|użytku|osobist|prywatn/i.test(r.en + " " + r.pl);
  const fhFooterRun = async url => ({ en: await fhFooter(url, "en"), pl: await fhFooter(url, "pl") });
  const fhUiSrc = fs.readFileSync(path.join(ROOT, "src", "modules", "ui-lang.js"), "utf8");
  const fhTableOk = txt => !/personal use|użytku prywatnego|użytku osobistego/i.test(txt);
  {
    const r = await fhFooterRun("");
    check(fhFooterOk(r), "fh46a the credit shown at opening carries the author's name and the licence's name and no line about personal use, in English and Polish", r);
    check(fhTableOk(fhUiSrc), "fh46b the interface's string table holds no line about personal use, the footer's or a sign-in line that no screen draws");
  }
  fhPlant("fh46c putting the line about personal use into the credit turns fh46a red", "src/main.js", '+" · "+lic,[', '+" · "+lic+" · free for personal use",[', fhFooterOk, fhFooterRun);
  domPlants.push(["fh46d a table holding the sign-in line again turns fh46b red", async () => !fhTableOk(fhUiSrc + "\n  \"Etiuda for personal use, outside work, needs no sign-in.\":\"x\",")]);



  /* sf40: a key said as a phrase takes a small letter inside a tooltip, and keeps its capital where it names the key by itself. */
  {
    const read = async lang => {
      const { ctx, page } = await launchDeskPage(browser, { desk: { eUiLang: lang } });
      await page.click("#settingsBtn");
      await sleep(200);
      const tips = await page.evaluate(() => ({ bar: document.getElementById("pills").title, menu: document.getElementById("menuPills").title }));
      await page.evaluate(() => { hooks.openSettings("keys"); });
      await sleep(300);
      tips.alone = await page.evaluate(() => [...document.querySelectorAll("#setBody .sc-bind")].map(k => k.textContent).filter(x => /Ctrl$/.test(x) && x.includes(" ")));
      await ctx.close();
      return tips;
    };
    const en = await read("en"), pl = await read("pl");
    check(/; hold Ctrl to show every row$/.test(en.bar) && en.menu === "Hide the category bar (hold Ctrl to show it)"
      && /, a przytrzymany Ctrl pokazuje wszystkie rzędy$/.test(pl.bar) && /\(przytrzymany Ctrl pokazuje go, gdy jest ukryty\)$/.test(pl.menu)
      && en.alone.includes("Hold Ctrl") && pl.alone.includes("Przytrzymany Ctrl"),
      "sf40 the category bar's two tooltips write the held key small mid-sentence, English and Polish, and Keyboard shortcuts keeps its capital", { en, pl });
  }

  /* sf41: on Account's own page every line of cards under the licence ends where the identity card ends. */
  {
    const read = async width => {
      const { ctx, page } = await launchDeskPage(browser, { width });
      await page.evaluate(() => { hooks.openSettings("account"); });
      await sleep(350);
      const r = await page.evaluate(() => {
        const body = document.getElementById("setBody"), box = e => e.getBoundingClientRect();
        const lines = {};
        body.querySelectorAll(".sx-tri>.set-row, .sx-more>.set-row").forEach(e => {
          const y = Math.round(box(e).top);
          lines[y] = Math.max(lines[y] || 0, box(e).right);
        });
        const top = body.querySelector(".sgn-top");
        return { edge: top ? Math.round(box(top).right) : 0, lines: Object.values(lines).map(Math.round),
          checked: !!body.querySelector('.sx-more>.set-row[data-row="checked"]') };
      });
      await ctx.close();
      return r;
    };
    const all = [];
    for (const w of [1440, 1024, 900]) all.push(await read(w));
    check(all.every(r => r.edge > 0 && r.checked && r.lines.length >= 2 && r.lines.every(x => Math.abs(x - r.edge) <= 1)),
      "sf41 Account at 1440, 1024 and 900: each line of cards under the licence, Last checked with them, ends at the identity card's right edge", all);
  }

  for (const [label, fn] of domPlants) {
    if (PLANTS_OFF) notRun(label + " (ETIUDA_PLANTS=off)");
    else {
      let red = false;
      try { red = !!(await fn(plantLab)); } catch { red = false; }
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
