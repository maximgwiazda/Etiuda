/* The size of everything in the desk: fixed steps kept by the shell, moved by Ctrl with the wheel (the page), by Ctrl with plus, minus and
 * nought (the shell), and by Settings' Appearance, and never in a browser, which has its own zoom.
 * Each plant lifts one marked line and the check it belongs to must go red alone.
 *
 *   node tests/desk-size.mjs      exit code is the number of failed checks, capped at 63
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
import { shellText, fileOf } from "./shell-code.cjs";

const require = createRequire(import.meta.url);
const E = require("./engine.js");
const { seatedView } = require("./seat-page.js");
E.ensureOutputs();

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ENGINE_URL = "file:///" + path.join(ROOT, "engine", "etiuda.html").replace(/\\/g, "/");
const PLANTS_OFF = process.env.ETIUDA_PLANTS === "off";
const EXPECTED = 25;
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

/* The engine built again with one marked line of one module taken out. */
async function buildLiftedHtml(relMod, tag, outPath) {
  const lines = fs.readFileSync(path.join(ROOT, relMod), "utf8").split("\n");
  const whole = new RegExp("plant:" + tag + "(?![A-Za-z0-9_-])");
  const plantAt = lines.findIndex(l => whole.test(l));
  if (plantAt < 0) return -1;
  lines.splice(plantAt, 1);
  const liftedSource = lines.join("\n");
  const filterRe = new RegExp(relMod.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\//g, "[\\\\/]") + "$");
  const built = await esbuild.build({
    ...OPTIONS,
    entryPoints: [path.join(ROOT, "src", "main.js")],
    plugins: [{ name: "lift-plant-" + tag, setup(b) { b.onLoad({ filter: filterRe }, () => ({ contents: liftedSource, loader: "js" })); } }]
  });
  const js = built.outputFiles[0].text
    .split('"@E_BUILT@"').join('"2026-11-29"')
    .split('"@EULA_EN@"').join('""')
    .split('"@EULA_PL@"').join('""');
  const template = fs.readFileSync(path.join(ROOT, "src", "template.html"), "utf8");
  fs.writeFileSync(outPath, template.replace("/*@APP*/\n", () => js), "utf8");
  return plantAt;
}

/* ---- the shell's half, read from shell/main.js as text and run with stand-ins for what it leans on ---- */
const mainText = shellText(ROOT);
const preloadText = fs.readFileSync(path.join(ROOT, "shell", "preload.js"), "utf8");
const fnOf = (src, name) => {
  const head = new RegExp("^function " + name + "\\(", "m");
  src = fileOf(src, t => head.test(t), "function " + name);
  const at = src.search(head);
  const end = at < 0 ? -1 : src.indexOf("\n}", at);
  return end < 0 ? "" : src.slice(at, end + 2);
};
const cutOf = tag => mainText.split("\n").filter(l => l.indexOf("plant:" + tag) < 0).join("\n");
const STEPS = (/const SIZE_STEPS = (\[[^\]]*\]);/.exec(mainText) || [0, "[]"])[1];

/* A shell made from the text: its place file is `meta`, its window records what it was told. */
const shellOf = (src, meta) => {
  const log = { patches: [], zoom: [], sent: [], others: [], bubble: [], least: [], bounds: [] };
  const other = { isDestroyed: () => false, webContents: { setZoomFactor: f => log.others.push(f) } };
  const bubble = { isDestroyed: () => false, webContents: { setZoomFactor: f => log.bubble.push(f) } };
  const at = { x: 766, y: 0, width: 600, height: 700 };
  const win = { isDestroyed: () => false, webContents: { setZoomFactor: f => log.zoom.push(f), send: (ch, v) => log.sent.push([ch, v]) },
    getBounds: () => Object.assign({}, at), setBounds: b => { log.bounds.push(b); Object.assign(at, b); }, setMinimumSize: (w, h) => log.least.push([w, h]),
    isMaximized: () => false, isMinimized: () => false, isFullScreen: () => false };
  const screen = { getDisplayMatching: () => ({ workArea: { x: 0, y: 0, width: 1366, height: 728 } }) };
  const body = ["const SIZE_STEPS = " + STEPS + ";", (mainText.match(/^const MIN_(?:WIDTH|PAGE) = \d+;/gm) || []).join("\n"), ...["sizeSnap", "sizeMove", "sizeKeyDir", "sizeNow", "sizeApply", "sizeWindows", "sizePx", "sizeScaled", "sizeSet", "minWidthFor", "minSizeApply"].map(n => fnOf(src, n)),
    "return { least: typeof minWidthFor === 'function' ? minWidthFor : () => 0, snap: sizeSnap, move: sizeMove, key: sizeKeyDir, now: sizeNow, apply: sizeApply, set: sizeSet, scaled: sizeScaled, px: sizePx };"].join("\n");
  const made = new Function("readWindowMeta", "patchWindowMeta", "deskWindow", "pickWin", "pickNoteWin", "bubbleWin", "screen", body)(
    () => meta, x => { log.patches.push(JSON.stringify(x)); Object.assign(meta, x); }, () => win, other, other, bubble, screen);
  return { made, log, win };
};
const shellReads = src => {
  const { made, log, win } = shellOf(src, {});
  const moves = [[100, 1], [100, -1], [150, 1], [75, -1], [80, -1], [125, 0], [105, 1], [null, 1]].map(([f, d]) => made.move(f, d));
  const keys = [{ key: "=", code: "Equal" }, { key: "+", code: "NumpadAdd" }, { key: "-", code: "Minus" }, { key: "0", code: "Numpad0" }, { key: "0", code: "Digit0" },
    { key: "\u00df", code: "Minus" }, { key: "-", code: "Slash" }, { key: "a", code: "KeyA" }]
    .map(k => made.key({ type: "keyDown", control: true, ...k }));
  const keyGuards = [made.key({ type: "keyDown", key: "=" }), made.key({ type: "keyDown", control: true, alt: true, key: "=" }),
    made.key({ type: "keyUp", control: true, key: "=" })];
  const to125 = made.set(125, true), after125 = { log: JSON.parse(JSON.stringify(log)) }, scaled125 = made.scaled({ width: 600, height: 424 }), px125 = made.px(360);
  const again = made.set(126);
  const junk = made.set(NaN);
  const sentAll = log.sent.length;
  const { made: m2, log: l2, win: w2 } = shellOf(src, { size: 90 });
  m2.apply(w2);
  const bare = shellOf(src, {});
  bare.win.webContents = {};
  let threw = false;
  try { bare.made.apply(bare.win); } catch { threw = true; }
  return { px125, scaled125, others: log.others, sentAll, snap: [made.snap(null), made.snap("150"), made.snap(112)], moves, keys, keyGuards, to125, after125, again, junk, patches: log.patches,
    stored: l2.zoom, threw };
};

/* ---- the page's half ---- */
async function launchSizePage(browser, cfg) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: 1280, height: 860, deviceScaleFactor: 1 });
  await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  const seat = seatedView({ offered: ["microsoft"], signedIn: "microsoft" });
  await page.evaluateOnNewDocument((c, seat) => {
    window.__deskStore = { eTourDone_v3: "1", eTourInvite_v3: "1", eFirstSigninSeen: "1", eUiLang: "en" };
    window.__size = c.at || 100; window.__sets = [];
    const steps = [75, 80, 90, 100, 110, 125, 150];
    window.E_HOST = {
      shown: true, lang: "en",
      deskRead: () => JSON.stringify(window.__deskStore),
      deskSave: txt => { window.__deskStore = JSON.parse(txt); return true; },
      signinState: () => seat, onSignin: () => () => {}, onDeskSynced: () => {},
    };
    if (c.shell) {
      window.E_HOST.sizeState = () => ({ steps, percent: window.__shell.sizeNow() });
      window.E_HOST.sizeSet = p => ({ steps, percent: window.__shell.sizeSet(p) });
      window.E_HOST.trayNotesState = () => ({ on: window.__shell.notesOn() });
      window.E_HOST.setTrayNotes = on => window.__shell.setTrayNotes(!!on);
    } else if (c.host) {
      window.E_HOST.sizeState = () => ({ steps, percent: window.__size });
      window.E_HOST.sizeSet = p => { window.__sets.push(p); window.__size = steps.reduce((b, s) => (Math.abs(s - p) < Math.abs(b - p) ? s : b), 100); return { steps, percent: window.__size }; };
      window.E_HOST.onSize = fn => { window.__onSize = fn; };
    }
  }, cfg, seat);
  if (cfg.shell) await page.evaluateOnNewDocument(cfg.shell);
  await page.goto(cfg.url || ENGINE_URL, { waitUntil: "load", timeout: 30000 });
  await page.waitForFunction(() => !!document.getElementById("settingsBtn"), { timeout: 15000 });
  return { ctx, page };
}
/* One wheel event with Ctrl (or without), dispatched over the list; whether the page took it as its own. */
const wheel = (page, dy, ctrl, mode) => page.evaluate((dy, ctrl, mode) => {
  const e = new WheelEvent("wheel", { deltaY: dy, deltaMode: mode || 0, ctrlKey: ctrl, bubbles: true, cancelable: true });
  (document.getElementById("list") || document.body).dispatchEvent(e);
  return e.defaultPrevented;
}, dy, ctrl, mode);

const browser = await puppeteer.launch({
  executablePath: E.browserPath("chrome"),
  headless: "new",
  args: ["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage"]
});
const domPlants = [];
const plantLab = PLANTS_OFF ? "" : fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-size-plant-"));
const say = x => JSON.stringify(x);

try {
  /* ds1 to ds4: the shell */
  /* The desk window's own two lines, read inside createWindow: the picker's and the bubble's load lines are other lines. */
  const deskLoad = t => { const cw = fnOf(t, "createWindow"); return cw.includes('win.webContents.on("dom-ready", () => { sizeApply(win); })') && cw.includes('win.webContents.on("did-finish-load", () => { sizeApply(win); })'); };
  const r = shellReads(mainText);
  const movesOk = x => say(x.moves) === say([110, 90, 150, 75, 75, 100, 110, 110]) && say(x.snap) === say([100, 100, 110]);
  const keysOk = x => say(x.keys) === say([1, 1, -1, 0, 0, null, -1, null]) && say(x.keyGuards) === say([null, null, null]);
  const keepOk = x => x.to125 === 125 && x.patches.join() === '{"size":125},{"size":100}' && x.again === 125 && x.junk === 100
    && say(x.after125.log.zoom) === "[1.25]" && say(x.after125.log.sent) === '[["etiuda:size",125]]' && x.sentAll === 1;
  check(movesOk(r), "ds1 a step moves one place along 75, 80, 90, 100, 110, 125, 150 and stops at either end; nought is 100; anything else snaps to the nearest step and a non-number to 100", r.moves);
  check(keysOk(r), "ds2 by the character typed, Ctrl with plus (the keypad's too) is up, minus down, nought back; where the minus sits elsewhere Ctrl+- still shrinks and the key at the old place (Ctrl+\u00df) does not; no other key, no Ctrl, Alt held or key release is one", { keys: r.keys, guards: r.keyGuards });
  check(keepOk(r), "ds3 a size asked for is snapped, kept in the place file only when it changed, put on the window as a zoom factor, and told to the page only where a key moved it", r);
  check(say(r.stored) === "[0.9]" && !r.threw
    && /before-input-event[\s\S]{0,900}sizeKeyDir\(input\)[\s\S]{0,200}sizeSet\(sizeMove\(sizeNow\(\), dir\), true\)/.test(mainText)
    && /ipcMain\.on\("etiuda:size-state"/.test(mainText) && /ipcMain\.on\("etiuda:size-set"/.test(mainText)
    && /sizeState:[^\n]*etiuda:size-state/.test(preloadText) && /sizeSet:[^\n]*etiuda:size-set/.test(preloadText) && /onSize:[^\n]*etiuda:size/.test(preloadText)
    && deskLoad(mainText),
    "ds4 a stored size is put on the window at its load, a window with no zoom to set is left alone, the keys route through sizeSet and the page's three verbs have their channels", { stored: r.stored, threw: r.threw });

  {
    const { made, log } = shellOf(mainText, {});
    const got = [[75, 1366], [100, 1366], [110, 1366], [125, 1366], [150, 1366], [150, 1920], [150, 500], [150, 0]].map(([p, a]) => made.least(p, a));
    made.set(150);
    check(say(got) === say([546, 546, 546, 600, 683, 720, 500, 720]) && say(log.least) === "[[683,0]]" && say(log.bounds) === say([{ x: 683, y: 0, width: 683, height: 700 }])
      && /minSizeApply\(win\)/.test(fnOf(mainText, "createWindow")) && ["unmaximize", "leave-full-screen"].every(n => fnOf(mainText, "createWindow").includes('win.on("' + n + '", () => { minSizeApply(win); });')),
      "ds25 the desk window's least width is the larger of 546 and the smaller of 480 times the size and half the work area, never more than the work area; a change of size puts it on, a narrower window widening inside the screen, and again once no longer maximised or full screen", { got, least: log.least, bounds: log.bounds });
  }

  /* ds15 and ds16: the Quick replies window and its note take the size too, and a window made later takes the kept one */
  const windowsOk = x => say(x.after125.log.others) === "[1.25,1.25]" && say(x.after125.log.bubble) === "[1.25]" && x.px125 === 450 && say(x.scaled125) === '{"width":750,"height":530}';
  const pickerOk = t => {
    const at = t.indexOf("function ensurePicker()"), body = at < 0 ? "" : t.slice(at, at + 1800);
    return body.includes('win.webContents.on("dom-ready", () => { sizeApply(win); })') && body.includes('win.webContents.on("did-finish-load", () => { sizeApply(win); })')
      && t.includes('pickNoteWin.webContents.on("dom-ready", () => { sizeApply(pickNoteWin); })')
      && t.includes("sizeScaled(open.reword && open.selected && open.editable === true ? REWORD_SIZE : PICK_SIZE)") && t.includes("sizeScaled(PICK_NOTE)")
      && t.includes("sizeScaled({ width: 0, height: REWORD_TALL })") && t.includes("pickerGrow(at, Math.round(pickTourAdd * sizeNow() / 100), area)");
  };
  check(windowsOk(r), "ds15 a change of size reaches the Quick replies window and its note as it does the desk, and their dimensions follow the factor (600 by 424 is 750 by 530 at 125)", { others: r.after125.log.others, scaled: r.scaled125 });
  check(pickerOk(mainText), "ds16 the Quick replies window and its note take the kept size when they load, and the picker's place, growth for a tour step and tall reword all use the scaled dimensions");
  const bubbleOk = t => {
    const at = t.indexOf("function showTrayBubble("), body = at < 0 ? "" : t.slice(at, at + 6000);
    return body.includes('bw.webContents.on("dom-ready", () => { sizeApply(bw); })') && body.includes("sizePx(BUBBLE_W)") && body.includes("sizePx(BUBBLE_PAD)")
      && body.includes("size: { width: sizePx(w), height: sizePx(h) }") && body.includes("width: sizePx(ww) + 2 * pad") && body.includes("height: sizePx(hh) + 2 * pad")
      && body.includes("first.tip * 100 / sizeNow()") && body.includes("at.tip * 100 / sizeNow()");
  };
  check(bubbleOk(mainText), "ds19 the tray bubble takes the kept size at its load, and its width, padding, height and the tip's place are the scaled ones");
  domPlants.push(["ds20 lifting plant:size-bubble turns ds19 red", async () => !bubbleOk(cutOf("size-bubble"))]);
  domPlants.push(["ds21 lifting plant:size-desk turns ds4 red", async () => !deskLoad(cutOf("size-desk"))]);
  domPlants.push(["ds17 lifting plant:size-windows turns ds15 red", async () => !windowsOk(shellReads(cutOf("size-windows")))]);
  domPlants.push(["ds18 lifting plant:size-picker turns ds16 red", async () => !pickerOk(cutOf("size-picker"))]);

  /* ds24: the shell's own writes fail, and Settings shows what is stored on a choice (Size) and a switch (Notifications). */
  {
    const fns = ["whyRefused", "saveRefusedBy", "writeWindowMeta", "patchWindowMeta", "sizeSnap", "sizeNow", "sizeSet", "notesOn", "setTrayNotes"].map(n => fnOf(mainText, n)).join("\n");
    const shell = "window.__shell=(()=>{ let meta={}; const SIZE_STEPS=" + STEPS + ";"
      + "const readWindowMeta=()=>JSON.parse(JSON.stringify(meta)), windowFile=()=>'window.json', deskWindow=()=>null, sizeWindows=()=>[], minSizeApply=()=>{}, rebuildTrayMenu=()=>{};"
      + "let saveRefused='', windowMetaKept=null; const console={error(){}}; const writeReplacing=(f,text)=>{ if(window.__fail!==false) throw new Error('disk'); meta=JSON.parse(text); };"
      + fns + "; return { sizeNow, sizeSet, notesOn, setTrayNotes }; })();";
    const { ctx, page } = await launchSizePage(browser, { host: true, shell });
    await page.evaluate(() => { hooks.openSettings("all"); });
    await page.waitForSelector('.set-row[data-row="size"]', { timeout: 15000 });
    const press = (row, val) => page.evaluate((row, val) => document.querySelector('.set-row[data-row="' + row + '"] .set-seg button[data-val="' + val + '"]').click(), row, val);
    const look = () => page.evaluate(() => Object.fromEntries(["size", "notesmaster"].map(k => {
      const r = document.querySelector('.set-row[data-row="' + k + '"]');
      return [k, { on: r.querySelector(".set-seg button.on").getAttribute("data-val"), says: [...r.querySelectorAll(".set-unsaved")].map(e => e.textContent).join("|") }];
    })));
    await press("size", "125"); await press("notesmaster", "off");
    const refused = await look();
    await page.evaluate(() => { window.__fail = false; });
    await press("size", "125"); await press("notesmaster", "off");
    const kept = await look();
    await ctx.close();
    const words = "That setting could not be saved.";
    check(say(refused) === say({ size: { on: "100", says: words }, notesmaster: { on: "on", says: words } })
      && say(kept) === say({ size: { on: "125", says: "" }, notesmaster: { on: "off", says: "" } }),
      "ds24 a Size or a Notifications choice the shell could not store shows what is stored and says so on its row, and one it could store says nothing", { refused, kept });
  }

  /* ds5 to ds8: the page's wheel */
  const wheelRun = async url => {
    const { ctx, page } = await launchSizePage(browser, { host: true, url });
    const out = {};
    const note = () => page.evaluate(() => { const n = document.getElementById("szNote"); return n ? { text: n.textContent, reset: !!n.querySelector("#szNoteReset") } : null; });
    out.up = { prevented: await wheel(page, -100, true), sets: await page.evaluate(() => window.__sets.slice()) };
    out.noteUp = await note();
    await page.evaluate(() => { window.__sets.length = 0; });
    out.down = { prevented: await wheel(page, 100, true), sets: await page.evaluate(() => window.__sets.slice()) };
    out.noteDown = await note();
    await page.evaluate(() => { window.__sets.length = 0; });
    out.plain = { prevented: await wheel(page, -100, false), sets: await page.evaluate(() => window.__sets.slice()) };
    await sleep(350);
    for (let i = 0; i < 5; i++) await wheel(page, -4, true);
    out.small = await page.evaluate(() => window.__sets.slice());
    await sleep(350);
    for (let i = 0; i < 20; i++) await wheel(page, -4, true);
    out.pinch = await page.evaluate(() => window.__sets.slice());
    await sleep(2400);
    out.gone = await note();
    await ctx.close();
    return out;
  };
  const wheelOk = o => o.up.prevented && say(o.up.sets) === "[110]" && o.down.prevented && say(o.down.sets) === "[100]"
    && !o.plain.prevented && o.plain.sets.length === 0
    && o.noteUp && o.noteUp.text.startsWith("110%") && o.noteUp.reset && o.noteDown && o.noteDown.text === "100%" && !o.noteDown.reset && o.gone === null;
  const w = await wheelRun();
  check(wheelOk(w), "ds5 Ctrl with the wheel turned away is one step bigger and towards one step smaller, the page keeps the wheel from scrolling, and a wheel without Ctrl is left alone; each move shows a note with the size and, away from 100, Reset, which is gone after about two seconds", w);
  check(w.small.length === 0 && say(w.pinch) === "[110]",
    "ds6 the small deltas of a pinch add up: five of 4 give no step, twenty of them give one", { small: w.small, pinch: w.pinch });
  {
    const { ctx, page } = await launchSizePage(browser, { host: false });
    const out = await wheel(page, -100, true);
    const none = await page.evaluate(() => window.__sets.length);
    await ctx.close();
    check(out === false && none === 0, "ds7 in a browser, with no host, Ctrl with the wheel is left to the browser's own zoom", { out, none });
  }
  {
    const { ctx, page } = await launchSizePage(browser, { host: true, at: 150 });
    const out = await wheel(page, -100, true);
    const sets = await page.evaluate(() => window.__sets.slice());
    await ctx.close();
    check(out === true && say(sets) === "[150]", "ds8 at the biggest step a wheel turned away asks for that same step and changes nothing", { out, sets });
  }
  domPlants.push(["ds9 lifting plant:size-wheel turns ds5 red", async lab => {
    const htmlPath = path.join(lab, "size-wheel.html");
    if (await buildLiftedHtml("src/modules/host.js", "size-wheel", htmlPath) < 0) return false;
    return !wheelOk(await wheelRun("file:///" + htmlPath.replace(/\\/g, "/")));
  }]);

  /* ds22 and ds23: Reset defaults returns the size to 100 at once, and its Undo gives it back */
  const resetRun = async url => {
    const { ctx, page } = await launchSizePage(browser, { host: true, at: 150, url });
    await page.evaluate(() => { hooks.openSettings("data"); });
    await sleep(450);
    await page.click("#setReset");
    await sleep(300);
    const reset = await page.evaluate(() => ({ size: window.__size, sets: window.__sets.slice() }));
    await page.click("#eUndoBtn");
    await sleep(300);
    const undone = await page.evaluate(() => ({ size: window.__size, sets: window.__sets.slice() }));
    await ctx.close();
    return { reset, undone };
  };
  const resetOk = o => o.reset.size === 100 && say(o.reset.sets) === "[100]" && o.undone.size === 150 && say(o.undone.sets) === "[100,150]";
  const rs = await resetRun();
  check(resetOk(rs), "ds22 Reset defaults sets the size back to 100 in the shell at once and its Undo sets it to what it was", rs);
  domPlants.push(["ds23 lifting plant:size-reset turns ds22 red", async lab => {
    const htmlPath = path.join(lab, "size-reset.html");
    if (await buildLiftedHtml("src/modules/settings.js", "size-reset", htmlPath) < 0) return false;
    return !resetOk(await resetRun("file:///" + htmlPath.replace(/\\/g, "/")));
  }]);

  /* ds10 to ds12: Settings' Appearance */
  const settingsRun = async (url, host, at) => {
    const { ctx, page } = await launchSizePage(browser, { host, at, url });
    await page.evaluate(() => { hooks.openSettings("appearance"); });
    await sleep(450);
    const read = () => page.evaluate(() => {
      const rows = [...document.querySelectorAll("#setBody .set-row")], r = document.querySelector('.set-row[data-row="size"]');
      const bs = r ? [...r.querySelectorAll(".set-seg button")] : [], mini = document.querySelector(".sx-mini"), n = document.getElementById("szNote");
      return { row: !!r, first: !!r && rows[0] === r, values: bs.map(b => b.getAttribute("data-val")).join(), labels: bs.map(b => b.textContent).join(),
        on: bs.filter(b => b.classList.contains("on")).map(b => b.getAttribute("data-val")).join(), dot: bs.filter(b => b.classList.contains("sz-def")).map(b => b.getAttribute("data-val")).join(),
        resetButton: !!(r && r.querySelector("button#setSizeReset")), sz: mini ? mini.style.getPropertyValue("--sz") : null,
        note: n ? { text: n.textContent, reset: !!n.querySelector("#szNoteReset") } : null, size: window.__size };
    });
    const out = { first: await read() };
    if (out.first.row) {
      await page.evaluate(() => { document.querySelector('.set-row[data-row="size"] .set-seg button[data-val="150"]').click(); });
      out.pressed = await read();
      out.sets = await page.evaluate(() => window.__sets.slice());
      await page.evaluate(() => { document.querySelector('.set-row[data-row="size"] .set-seg button[data-val="100"]').click(); });
      out.reset = await read();
      await page.evaluate(() => { window.__size = 90; window.__onSize(90); });
      out.keyed = await read();
    }
    await ctx.close();
    return out;
  };
  const settingsOk = o => o.first.row && o.first.first && o.first.values === "75,80,90,100,110,125,150" && o.first.labels === "75%,80%,90%,100%,110%,125%,150%"
    && o.first.on === "110" && o.first.dot === "100" && !o.first.resetButton && o.first.sz === "1.1"
    && o.pressed.size === 150 && o.pressed.on === "150" && o.pressed.sz === "1.5" && o.pressed.note === null && say(o.sets) === "[150]"
    && o.reset.size === 100 && o.reset.on === "100" && o.reset.sz === "1"
    && o.keyed.on === "90" && o.keyed.sz === "0.9" && o.keyed.note && o.keyed.note.text.startsWith("90%") && o.keyed.note.reset;
  const s = await settingsRun(undefined, true, 110);
  check(settingsOk(s), "ds10 Appearance's first row is Size, a segment of 75, 80, 90, 100, 110, 125 and 150 per cent at the shell's size with the dot on 100 and no reset button; a press is the size at once and shows no note; the picture of the desk is drawn at the size; a key's change moves the segment and the picture and shows the note with Reset", s);
  const sb = await settingsRun(undefined, false, 100);
  check(!sb.first.row, "ds11 with no host there is no Size row in Appearance", sb.first);
  domPlants.push(["ds12 lifting plant:size-seg turns ds10 red", async lab => {
    const htmlPath = path.join(lab, "size-seg.html");
    if (await buildLiftedHtml("src/modules/settings.js", "size-seg", htmlPath) < 0) return false;
    return !settingsOk(await settingsRun("file:///" + htmlPath.replace(/\\/g, "/"), true, 110));
  }]);

  /* the shell's plants */
  if (PLANTS_OFF) { notRun("ds13 lifting plant:size-key turns ds2 red (ETIUDA_PLANTS=off)"); notRun("ds14 lifting plant:size-keep turns ds3 red (ETIUDA_PLANTS=off)"); }
  else {
    const pk = shellReads(cutOf("size-key")), pp = shellReads(cutOf("size-keep"));
    check(mainText.includes("plant:size-key") && !keysOk(pk) && movesOk(pk) && keepOk(pk), "ds13 lifting plant:size-key turns ds2 red alone: " + say(pk.keys));
    check(mainText.includes("plant:size-keep") && !keepOk(pp) && keysOk(pp) && movesOk(pp), "ds14 lifting plant:size-keep turns ds3 red alone: " + say(pp.patches));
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
