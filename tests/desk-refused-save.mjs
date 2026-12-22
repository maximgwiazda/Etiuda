/* A SETTING THAT COULD NOT BE SAVED goes back to its old value, and its own row says why: the disk full, no permission, the file held by
 * another program, or nothing more where the cause cannot be told. The page runs over a stand-in host whose writes can be made to refuse;
 * the shell's reading of a refusal is lifted out of shell/main.js and fed the errors Node gives.
 *
 *   node tests/desk-refused-save.mjs      exit code is the number of failed checks, capped at 63
 */
process.removeAllListeners("warning");
process.on("warning", () => {});

import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";
import { shellText, fileOf } from "./shell-code.cjs";

const require = createRequire(import.meta.url);
const E = require("./engine.js");
const { seatedView } = require("./seat-page.js");
E.ensureOutputs();

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ENGINE_URL = "file:///" + path.join(ROOT, "engine", "etiuda.html").replace(/\\/g, "/");
const EXPECTED = 13;
const sleep = ms => new Promise(r => setTimeout(r, ms));

let asserted = 0, failed = 0;
function check(ok, line, detail) {
  asserted++;
  if (ok) console.log("  ok   " + line);
  else {
    failed++;
    console.log("  FAIL " + line + (detail !== undefined ? " :: " + JSON.stringify(detail) : ""));
  }
}
/* A leg that throws is its own red and the rest still run. */
async function leg(line, fn) {
  try { const got = await fn(); check(got.length === 0, line, got); }
  catch (e) { check(false, line, String(e && e.message || e)); }
}

const SAYS = { full: "Not saved. The disk is full.", denied: "Not saved. There is no permission to write the settings file.",
  held: "Not saved. The settings file is in use by another program.", other: "That setting could not be saved." };
const AGAIN = "It will be on again when Etiuda Desk next starts.";

const browser = await puppeteer.launch({ executablePath: E.browserPath("chrome"), headless: "new",
  args: ["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage"] });

async function launch(lang) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: 1280, height: 900, deviceScaleFactor: 1 });
  await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  const seat = seatedView({ offered: ["microsoft"], signedIn: "microsoft" });
  await page.evaluateOnNewDocument((seat, lang) => {
    const desk = { eTourDone_v3: "1", eTourInvite_v3: "1", eFirstSigninSeen: "1", eUiLang: lang, eTheme: "light", eAgent: "Ada", eNameAsked: "1" };
    /* `fail` refuses every write, `why` is what the shell then says of it, and `said` is taken by the page's ask. */
    const h = window.__h = { desk, fail: false, why: "full", said: "", lost: [], login: false, notes: true, bubble: true, size: 100, reword: true,
      sync: true, hk: "Control+Alt+Space", hkSets: [], policy: [], ai: [] };
    const refuse = () => { h.said = h.why; };
    /* `failOff` refuses only a write that stores an AI switch off. */
    const patch = t => { const p = JSON.parse(t); if (h.fail || (h.failOff && p.eAiOff === "1")) { refuse(); h.lost.push(Object.keys(p)); return false; }
      Object.keys(p).forEach(k => { if (p[k] === null) delete desk[k]; else desk[k] = p[k]; }); return true; };
    window.E_HOST = {
      shown: true, lang, platform: "win32",
      deskRead: () => JSON.stringify(desk),
      deskPatch: (t, now) => (now ? patch(t) : Promise.resolve(patch(t))),
      deskSave: t => { if (h.fail) { refuse(); return false; } Object.assign(desk, JSON.parse(t)); return true; },
      onDeskSynced: () => {},
      saveWhy: () => { const w = h.said; h.said = ""; return w; },
      signinState: () => seat, onSignin: () => () => {},
      sizeState: () => ({ steps: [75, 80, 90, 100, 110, 125, 150], percent: h.size }),
      sizeSet: p => { if (h.fail) refuse(); else h.size = p; return { steps: [75, 80, 90, 100, 110, 125, 150], percent: h.size }; },
      setClosePolicy: q => { h.policy.push(q); },
      setLoginItem: on => { if (h.fail) refuse(); else h.login = on; },
      loginItemState: () => ({ openAtLogin: h.login }),
      trayNotesState: () => ({ on: h.notes }),
      setTrayNotes: on => { if (h.fail) refuse(); else h.notes = on; },
      trayBubbleState: () => ({ on: h.bubble }),
      setTrayBubble: on => { if (h.fail) refuse(); else h.bubble = on; },
      aiState: () => ({ model: true, rewordAt: "api.example.test", rewordOn: h.reword }),
      setReword: on => { if (h.fail) { refuse(); if (!on) h.reword = false; return false; } h.reword = on; return true; },
      setAi: on => { h.ai.push(on); }, setSearchAi: () => {},
      storeState: () => ({ shown: true, line: h.sync ? "on" : "off", on: h.sync }),
      storeSet: async what => { if (h.fail) refuse(); else h.sync = what === "on"; return null; },
      hotkeyState: () => ({ accel: h.hk, def: "Control+Alt+Space", door: "", desktop: false, taken: false, held: true }),
      setHotkey: async a => { h.hk = a; h.hkSets.push(a); return { ok: true, why: "" }; },
      pauseHotkey: () => {},
    };
  }, seat, lang || "en");
  await page.goto(ENGINE_URL, { waitUntil: "load", timeout: 60000 });
  await page.waitForFunction(() => !!document.getElementById("settingsBtn"), { timeout: 20000 });
  await page.evaluate(() => { hooks.openSettings("all"); });
  await page.waitForSelector('.set-row[data-row="theme"]', { timeout: 15000 });
  return { ctx, page };
}
const set = (page, o) => page.evaluate(o => { Object.assign(window.__h, o); }, o);
const press = (page, row, val) => page.evaluate((row, val) => document.querySelector('.set-row[data-row="' + row + '"] .set-seg button[data-val="' + val + '"]').click(), row, val);
/* The button that reads as chosen in a row, what the row says went wrong, and whether the lasting notice of unsaved changes stands. */
const rowNow = (page, row) => page.evaluate(row => {
  const r = document.querySelector('[data-row="' + row + '"]');
  const on = r.querySelector(".set-seg button.on");
  return { on: on && on.getAttribute("data-val"), says: [...r.querySelectorAll(".set-unsaved")].map(e => e.textContent).join("|"),
    warn: !!document.getElementById("eSaveWarn") };
}, row);
const deskKey = (page, k) => page.evaluate(k => (k in window.__h.desk ? window.__h.desk[k] : null), k);

/* One row with two states: refused it keeps `old` and says `why`, and once writes land it takes `next` and says nothing. */
async function segLeg(page, problems, row, old, next, why, extra) {
  await sleep(500); /* writes the step before held back for a moment land first */
  await set(page, { fail: true, why });
  await press(page, row, next);
  await sleep(50);
  const no = await rowNow(page, row);
  if (no.on !== old || no.says !== SAYS[why] || no.warn) problems.push([row, why, "refused", no]);
  if (extra) await extra(problems, "refused");
  await set(page, { fail: false });
  await press(page, row, next);
  await sleep(50);
  const yes = await rowNow(page, row);
  if (yes.on !== next || yes.says) problems.push([row, "saved", yes]);
  if (extra) await extra(problems, "saved");
}

const { ctx, page } = await launch("en");

await leg("rs1 Theme: each of the four causes is said on the row in its own words, the choice and the page's theme stay, and nothing is left owed", async () => {
  const problems = [];
  for (const why of ["full", "denied", "held", "other"]) {
    await set(page, { fail: false });
    await sleep(500); /* a write held back for a moment lands first, not while this one is refused */
    await set(page, { fail: true, why });
    await press(page, "theme", "dark");
    const no = await rowNow(page, "theme");
    const dark = await page.evaluate(() => document.documentElement.dataset.theme === "dark");
    if (no.on !== "light" || no.says !== SAYS[why] || no.warn || dark || await deskKey(page, "eTheme") !== "light") problems.push([why, no, dark]);
  }
  await set(page, { fail: false });
  await press(page, "cols", "1");
  if (await deskKey(page, "eTheme") !== "light") problems.push("the refused theme went out with a later write");
  await press(page, "theme", "dark");
  const yes = await rowNow(page, "theme");
  if (yes.on !== "dark" || yes.says || await deskKey(page, "eTheme") !== "dark") problems.push(["saved", yes]);
  return problems;
});

await leg("rs2 Animations, Columns, Lock the scenario panel and When the window closes keep what is stored, and the shell is not told of a close policy that was not saved", async () => {
  const problems = [];
  await segLeg(page, problems, "motion", "on", "off", "full");
  await segLeg(page, problems, "cols", "1", "2", "denied");
  await segLeg(page, problems, "raillock", "off", "on", "held");
  await set(page, { policy: [] });
  await segLeg(page, problems, "closehow", "stay", "quit", "full", async (p, when) => {
    const told = await page.evaluate(() => window.__h.policy.slice());
    if (when === "refused" ? told.length : told.join() !== "true") p.push(["policy", when, told]);
  });
  return problems;
});

await leg("rs3 an AI switch turned off holds off though it could not be saved, and says it will be on after a restart; a refused on stays off and says so too", async () => {
  const problems = [];
  for (const [row, why] of [["aiuse", "full"], ["aireword", "denied"]]) {
    await sleep(500);
    await set(page, { fail: true, why, ai: [] });
    await press(page, row, "off");
    await sleep(50);
    const off = await rowNow(page, row);
    if (off.on !== "off" || off.says !== SAYS[why] + " " + AGAIN || off.warn) problems.push([row, "off refused", off]);
    if (row === "aiuse" && !(await page.evaluate(() => window.__h.ai.indexOf(false) > -1))) problems.push([row, "the shell was not told off"]);
    await set(page, { why, ai: [] });
    await press(page, row, "on");
    await sleep(50);
    const still = await rowNow(page, row);
    if (still.on !== "off" || still.says !== SAYS[why] + " " + AGAIN) problems.push([row, "on refused", still]);
    if (await page.evaluate(() => window.__h.ai.indexOf(true) > -1)) problems.push([row, "the shell was told on"]);
    await set(page, { fail: false });
    await press(page, row, "on");
    await sleep(50);
    const yes = await rowNow(page, row);
    if (yes.on !== "on" || yes.says) problems.push([row, "saved", yes]);
  }
  return problems;
});

await leg("rs4 Size, Start with Windows and Notifications, which the shell keeps outside the desk, keep what is stored and say the shell's cause", async () => {
  const problems = [];
  await segLeg(page, problems, "size", "100", "125", "held");
  await segLeg(page, problems, "startwin", "off", "on", "denied");
  await segLeg(page, problems, "notesmaster", "on", "off", "full");
  await segLeg(page, problems, "sync", "on", "off", "full");
  return problems;
});

await leg("rs5 the interface language goes back in its list and says why", async () => {
  const problems = [];
  await set(page, { fail: true, why: "held" });
  await page.select("#setUiLang", "pl");
  const no = await page.evaluate(() => ({ v: document.getElementById("setUiLang").value, h: document.querySelector("#setBody h2").textContent }));
  const r = await rowNow(page, "uilang");
  if (no.v !== "en" || no.h !== "Settings" || r.says !== SAYS.held || await deskKey(page, "eUiLang") !== "en") problems.push([no, r]);
  await set(page, { fail: false });
  return problems;
});

await leg("rs6 the name customers see goes back to the stored one and says why", async () => {
  const problems = [];
  await set(page, { fail: true, why: "full" });
  await page.evaluate(() => { const f = document.getElementById("setAgentName"); f.focus(); f.select(); });
  await page.keyboard.type("Z");
  await sleep(200);
  const no = await page.evaluate(() => document.getElementById("setAgentName").value);
  const r = await rowNow(page, "name");
  if (no !== "Ada" || r.says !== SAYS.full || r.warn || await deskKey(page, "eAgent") !== "Ada") problems.push([no, r]);
  await set(page, { fail: false });
  await page.evaluate(() => { const f = document.getElementById("setAgentName"); f.focus(); f.select(); });
  await page.keyboard.type("Zed");
  await sleep(200);
  const yes = await rowNow(page, "name");
  if (yes.says || await deskKey(page, "eAgent") !== "Zed") problems.push(["saved", yes, await deskKey(page, "eAgent")]);
  return problems;
});

await leg("rs7 a shortcut that could not be saved keeps its old keys, in the list and at the keyboard, and its row says why", async () => {
  const problems = [];
  const keys = () => page.evaluate(() => {
    const r = document.querySelector('.sc-row[data-sc="newCard"]');
    return { keys: r.querySelector(".sc-bind").textContent, says: [...r.querySelectorAll(".set-unsaved")].map(e => e.textContent).join("|") };
  });
  const old = (await keys()).keys;
  const take = async () => {
    await page.click('.sc-bind[data-bind="newCard"]');
    await page.keyboard.down("Alt"); await page.keyboard.press("KeyJ"); await page.keyboard.up("Alt");
    await sleep(50);
  };
  await set(page, { fail: true, why: "denied" });
  await take();
  const no = await keys();
  const live = await page.evaluate(() => document.querySelector('.sc-bind[data-bind="newCard"]').classList.contains("listening"));
  if (no.keys !== old || no.says !== SAYS.denied || live || await deskKey(page, "eShortcuts") !== null) problems.push([old, no]);
  await set(page, { fail: false });
  await take();
  const yes = await keys();
  if (yes.keys === old || yes.says || !await deskKey(page, "eShortcuts")) problems.push(["saved", yes]);
  return problems;
});

await leg("rs13 a shortcut taken from another command says so, naming it, and its Undo gives both rows their keys back", async () => {
  const problems = [];
  const take = async (p, id, mods, code) => {
    await p.click('.sc-bind[data-bind="' + id + '"]');
    for (const m of mods) await p.keyboard.down(m);
    await p.keyboard.press(code);
    for (const m of mods) await p.keyboard.up(m);
    await sleep(120);
  };
  const now = (p, ids) => p.evaluate(ids => ({ keys: ids.map(i => document.querySelector('.sc-bind[data-bind="' + i + '"]').textContent),
    said: (document.querySelector("#eUndo p") || {}).textContent || "", toast: document.getElementById("toast").classList.contains("show") ? document.getElementById("toast").textContent : "" }), ids);
  const undo = async p => { await p.evaluate(() => document.getElementById("eUndoBtn").click()); await sleep(200); };
  for (const [lang, none, has] of [["en", "Saved Alt+P. Go to the customer's name has no shortcut now.", "Saved Alt+J. Focus ROLE is back to Alt+R."],
    ["pl", "Zapisano Alt+P. Polecenie \"Przejdź do imienia klienta\" nie ma teraz skrótu.", null]]) {
    const own = await launch(lang);
    const p = own.page;
    const was = await now(p, ["tabNew", "focusPax"]);
    await take(p, "tabNew", ["Alt"], "KeyP");
    const got = await now(p, ["tabNew", "focusPax"]);
    if (got.said !== none || got.toast || got.keys[0] !== "Alt+P") problems.push([lang, "taken", got]);
    await undo(p);
    const back = await now(p, ["tabNew", "focusPax"]);
    if (back.keys.join() !== was.keys.join() || await deskKey(p, "eShortcuts") !== null) problems.push([lang, "undone", back, was]);
    if (has) {
      /* Taken from a row that has a default to go back to, the line names that key; a later recording withdraws an earlier offer. */
      await take(p, "focusRole", ["Alt"], "KeyJ");
      const plain = await now(p, ["focusRole"]);
      await take(p, "newCard", ["Alt"], "KeyJ");
      const moved = await now(p, ["newCard", "focusRole"]);
      if (plain.said || moved.said !== has || moved.keys.join() !== "Alt+J,Alt+R") problems.push(["default", plain, moved]);
      await take(p, "rename", ["Alt"], "KeyK");
      const later = await now(p, ["rename"]);
      if (later.said || !later.toast) problems.push(["withdrawn", later]);
    }
    await own.ctx.close();
  }
  return problems;
});

await leg("rs8 the hotkey that could not be saved is held by the shell again as it was, and its row says why", async () => {
  const problems = [];
  const row = () => page.evaluate(() => {
    const r = document.getElementById("setHotkeyRow");
    return { keys: document.getElementById("setHotkey").textContent, says: [...r.querySelectorAll(".set-unsaved")].map(e => e.textContent).join("|") };
  });
  const old = (await row()).keys;
  const take = async () => {
    await page.click("#setHotkey");
    await page.keyboard.down("Control"); await page.keyboard.down("Alt"); await page.keyboard.press("KeyK"); await page.keyboard.up("Alt"); await page.keyboard.up("Control");
    await sleep(150);
  };
  await set(page, { fail: true, why: "held", hkSets: [] });
  await take();
  const no = await row(), sets = await page.evaluate(() => window.__h.hkSets.slice());
  if (no.keys !== old || no.says !== SAYS.held || sets[sets.length - 1] !== "Control+Alt+Space" || await deskKey(page, "eHotkey") !== null) problems.push([old, no, sets]);
  await set(page, { fail: false });
  await take();
  const yes = await row();
  if (yes.keys === old || yes.says || await deskKey(page, "eHotkey") !== "Control+Alt+K") problems.push(["saved", yes]);
  return problems;
});

await leg("rs9 Reset defaults that could not be saved resets nothing and offers no Undo, one that saves leaves no row saying otherwise, and an Undo that could not be saved says so", async () => {
  const problems = [];
  const before = await page.evaluate(() => JSON.stringify(window.__h.desk));
  const undo = () => page.evaluate(() => !!document.getElementById("eUndo"));
  await page.evaluate(() => { const b = document.getElementById("eUndoBtn"); if (b) b.click(); });
  await set(page, { fail: true, why: "full" });
  await page.evaluate(() => { document.getElementById("setReset").click(); });
  await sleep(200);
  const no = await rowNow(page, "reset");
  if (no.says !== SAYS.full || await page.evaluate(() => JSON.stringify(window.__h.desk)) !== before || await undo()) problems.push([no, await undo()]);
  await set(page, { fail: false });
  await page.evaluate(() => { document.getElementById("setReset").click(); });
  await sleep(300);
  const reset = await page.evaluate(() => JSON.stringify(window.__h.desk));
  if ((await rowNow(page, "reset")).says || reset === before || !await undo()) problems.push("reset did not land");
  await set(page, { fail: true, why: "held" });
  await page.evaluate(() => { document.getElementById("eUndoBtn").click(); });
  await sleep(300);
  const r = await rowNow(page, "reset");
  if (r.says !== SAYS.held || await page.evaluate(() => JSON.stringify(window.__h.desk)) !== reset) problems.push(["undo", r]);
  /* An off held in memory: a Reset that saves turns the switch on and drops its note, and its Undo says a refused off. */
  await set(page, { fail: true, why: "full" });
  await press(page, "aiuse", "off");
  await set(page, { fail: false });
  await page.evaluate(() => { document.getElementById("setReset").click(); });
  await sleep(300);
  const clean = await rowNow(page, "aiuse"), notes = await page.evaluate(() => document.querySelectorAll("#setBody .set-unsaved").length);
  if (clean.on !== "on" || clean.says || notes) problems.push(["reset over a held off", clean, notes]);
  await set(page, { failOff: true, why: "denied" });
  await page.evaluate(() => { document.getElementById("eUndoBtn").click(); });
  await sleep(300);
  const back = await rowNow(page, "aiuse");
  if (back.on !== "off" || back.says !== SAYS.denied + " " + AGAIN) problems.push(["undo, off refused", back]);
  await set(page, { failOff: false });
  await press(page, "aiuse", "on");
  return problems;
});

await leg("rs10 the header's theme button and the scenario panel's pin keep what is stored and say why", async () => {
  const problems = [];
  await page.evaluate(() => { hooks.openSettings("all"); });
  const shown = () => page.evaluate(() => document.documentElement.dataset.theme === "dark");
  const toast = () => page.evaluate(() => { const t = document.getElementById("toast"); return t.classList.contains("show") ? t.textContent : ""; });
  const stored = await deskKey(page, "eTheme"), was = await shown();
  await set(page, { fail: true, why: "full" });
  await page.evaluate(() => { document.getElementById("theme").click(); });
  await sleep(400);
  if (await shown() !== was || await deskKey(page, "eTheme") !== stored || (await toast()).indexOf(SAYS.full) < 0) problems.push(["theme", await shown(), await toast()]);
  const lock = await deskKey(page, "eRailLock");
  await set(page, { why: "held" });
  await page.evaluate(() => { document.getElementById("railPinBtn").click(); });
  await sleep(400);
  if (await deskKey(page, "eRailLock") !== lock || (await toast()).indexOf(SAYS.held) < 0) problems.push(["pin", await toast()]);
  await set(page, { fail: false });
  return problems;
});

await leg("rs12 a Delete of the synced copy that could not be recorded leaves sync on and says why on its row", async () => {
  const problems = [];
  await page.evaluate(() => { hooks.openSettings("all"); });
  await press(page, "sync", "on");
  await sleep(300);
  const del = async () => {
    await page.evaluate(() => { document.querySelector('#setBody [data-sync-act="delete"]').click(); });
    await page.evaluate(() => { document.getElementById("eSyncDel").click(); });
    await sleep(300);
  };
  await set(page, { fail: true, why: "full" });
  await del();
  const no = await rowNow(page, "sync");
  if (no.on !== "on" || no.says !== SAYS.full || !await page.evaluate(() => window.__h.sync)) problems.push(["refused", no]);
  await set(page, { fail: false });
  await del();
  const yes = await rowNow(page, "sync");
  if (yes.on !== "off" || yes.says || await page.evaluate(() => window.__h.sync)) problems.push(["saved", yes]);
  return problems;
});

await ctx.close();
await browser.close();

/* The shell's reading of a refusal. A rename over a held file is answered with the code of no permission, so the file itself is asked. */
await leg("rs11 the shell tells a full disk, no permission and a held file apart, and takes what it said once", async () => {
  const main = shellText(path.join(ROOT, "shell", "main.js"));
  const fnOf = name => {
    const at = main.indexOf("function " + name + "(");
    if (at < 0) throw new Error("no " + name + " in the shell");
    const end = main.indexOf("\n}\n", at);
    return main.slice(at, end + 2);
  };
  const open = {};
  const api = new Function("fs", "let saveRefused = '';\n" + fnOf("whyRefused") + "\n" + fnOf("saveRefusedBy") + "\n" + fnOf("takeSaveRefused") + "\nreturn { whyRefused, saveRefusedBy, takeSaveRefused };")({
    openSync: f => { if (open[f]) throw Object.assign(new Error(open[f]), { code: open[f] }); return 1; }, closeSync() {} });
  open["ro.json"] = "EPERM"; open["locked.json"] = "EBUSY";
  const err = (code, syscall, dest) => Object.assign(new Error(code), { code, syscall }, dest ? { dest } : {});
  const problems = [];
  const table = [[err("ENOSPC", "write"), "full"], [err("EDQUOT", "write"), "full"], [err("EACCES", "open"), "denied"], [err("EPERM", "mkdir"), "denied"],
    [err("EROFS", "open"), "denied"], [err("EBUSY", "rename", "a.json"), "held"], [err("EPERM", "rename", "shared.json"), "held"],
    [err("EACCES", "rename", "locked.json"), "held"], [err("EPERM", "rename", "ro.json"), "denied"], [err("EIO", "write"), "other"], [new Error("x"), "other"]];
  for (const [e, want] of table) { const got = api.whyRefused(e); if (got !== want) problems.push([e.code, e.syscall, e.dest, got, want]); }
  api.saveRefusedBy(err("ENOSPC", "write"));
  const first = api.takeSaveRefused(), second = api.takeSaveRefused();
  if (first !== "full" || second !== "") problems.push(["taken", first, second]);
  for (const name of ["writeDesk", "patchDesk", "patchWindowMeta", "storeSave"]) if (!/saveRefusedBy\(e\)/.test(fnOf(name))) problems.push(name + " does not keep the cause");
  return problems;
});

if (asserted !== EXPECTED) { console.log("  FAIL the file ran " + asserted + " checks, not the " + EXPECTED + " it declares"); failed++; }
console.log("#counts checks=" + asserted + " failed=" + failed + " notRun=0 expected=" + EXPECTED);
process.exit(Math.min(failed, 63));
