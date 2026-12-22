/* First-opening sign-in screen: gate, memory, boot order, UI and plants.
 *
 *   node tests/desk-first-signin.mjs    exit code is the number of failed checks, capped at 63
 */
process.removeAllListeners("warning");
process.on("warning", () => {});

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import * as esbuild from "esbuild";
import { OPTIONS } from "../tools/bundler-probe/build.mjs";
import puppeteer from "puppeteer-core";

const require = createRequire(import.meta.url);
const E = require("./engine.js");
E.ensureOutputs(); /* the outputs are this source's first (tests/engine.js ensureOutputs) */
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ENGINE_URL = "file:///" + path.join(ROOT, "engine", "etiuda.html").replace(/\\/g, "/");
const PLANTS_OFF = process.env.ETIUDA_PLANTS === "off";
const EXPECTED = 88;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const DOOR_VIEW = extra => Object.assign({ offered: ["microsoft", "google"], signedIn: "", works: false, registered: true, online: true, reached: true }, extra || {});
const SEATED_VIEW = extra => {
  const now = Date.now(), until = now + 14 * 86400000;
  return Object.assign({ offered: ["microsoft", "google"], signedIn: "microsoft", code: "7K3MQ9TV2XRBHN4W", seat: "held",
    works: true, registered: true, online: true, at: now, now, until, reached: true, holding: { on: "trial", ends: until }, trials: { desk: until } }, extra || {});
};

let asserted = 0, failed = 0, skipped = 0;
function check(ok, line) {
  asserted++;
  if (ok) console.log("  ok   " + line);
  else { failed++; console.log("  FAIL " + line); }
}
function notRun(line) {
  skipped++;
  console.log("  NOT RUN " + line);
}

async function buildLiftedHtml(relMod, tag, outPath) {
  const modPath = path.join(ROOT, relMod);
  const lines = fs.readFileSync(modPath, "utf8").split("\n");
  /* The whole name: "plant:desk-works" must not take "plant:desk-works-host" (fs4d lifted the wrong line). */
  const whole = new RegExp("plant:" + tag + "(?![A-Za-z0-9_-])"); /* a tag is letters, digits and hyphens */
  const plantAt = lines.findIndex(l => whole.test(l));
  if (plantAt < 0) return -1;
  lines.splice(plantAt, 1);
  const liftedSource = lines.join("\n");
  const filterRe = new RegExp(relMod.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\//g, "[\\\\/]") + "$");
  const built = await esbuild.build({
    ...OPTIONS,
    entryPoints: [path.join(ROOT, "src", "main.js")],
    plugins: [{
      name: "lift-plant-" + tag,
      setup(b) {
        b.onLoad({ filter: filterRe }, () => ({ contents: liftedSource, loader: "js" }));
      }
    }]
  });
  let js = built.outputFiles[0].text
    .split('"@E_BUILT@"').join('"2026-11-15"')
    .split('"@EULA_EN@"').join('""')
    .split('"@EULA_PL@"').join('""');
  const template = fs.readFileSync(path.join(ROOT, "src", "template.html"), "utf8");
  fs.writeFileSync(outPath, template.replace("/*@APP*/\n", () => js), "utf8");
  return plantAt;
}

const P = await import(pathToFileURL(path.join(ROOT, "src", "modules", "signin.js")).href);
const S = await import(pathToFileURL(path.join(ROOT, "src", "modules", "storage.js")).href);

/* Part 1: the gate (deskWorks and firstSigninDue; seen memory and policy-pin exemption removed in B-3a1) */
check(typeof P.deskWorks === "function" && typeof P.firstSigninDue === "function"
  && !("FIRST_SIGNIN_KEY" in P) && !("firstSigninSeen" in P) && !("markFirstSigninSeen" in P) && !("skipFirstSignin" in P),
  "fs1a deskWorks and firstSigninDue are exported; FIRST_SIGNIN_KEY, firstSigninSeen, markFirstSigninSeen and skipFirstSignin are gone");
check(P.deskWorks() === false && P.deskWorks({ works: true }) === true && P.deskWorks({ works: false }) === false && P.deskWorks(null) === false,
  "fs1b deskWorks answers false with no host and follows works on a view");

if (typeof P.firstSigninDue === "function") {
  const due = DOOR_VIEW({ offered: ["microsoft"] });
  check(P.firstSigninDue(due) === true,
    "fs1c due when provider offered, signed out and works is false");
  check(P.firstSigninDue(DOOR_VIEW()) === true,
    "fs1d due with both providers offered and works is false");
  check(P.firstSigninDue({ offered: [], works: false, registered: false }) === true
    && P.firstSigninDue(null) === false
    && P.firstSigninDue({ offered: ["unknown"], works: false }) === true,
    "fs1e due when no known provider is offered (fail closed) and false for null");
  check(P.firstSigninDue(SEATED_VIEW()) === false
    && P.firstSigninDue({ offered: ["microsoft"], signedIn: "microsoft", works: false }) === true,
    "fs1f not due when seated (works true); still due when signed in without a working seat");
  S.lsSet("eFirstSigninSeen", "1");
  check(P.firstSigninDue(due, { seen: true }) === true,
    "fs1g still due when eFirstSigninSeen is present (seen memory is gone)");
  S.lsDel("eFirstSigninSeen");
  check(P.firstSigninDue(due, { policy: true }) === true,
    "fs1h still due on a policy desk (policy-pin exemption is gone)");
  check(P.firstSigninDue(DOOR_VIEW({ offered: ["microsoft"], managed: { on: true, stranded: true } })) === true,
    "fs1l still due when stranded with works false");
  check(S.lsGet("eFirstSigninSeen") === null,
    "fs1i gate checks write nothing to storage");
  check(P.firstSigninDue() === true,
    "fs1j firstSigninDue() with no host is true (the browser door, B-3a2b)");
  globalThis.window = { E_HOST: { catalogFolderPolicy: "C:\\Policy\\Team", signinState: () => due } };
  P.signinNow();
  check(P.firstSigninDue() === true && P.deskWorks() === false,
    "fs1k after reading a view from E_HOST, firstSigninDue follows !deskWorks() even on a policy desk");
  delete globalThis.window;
}

/* Part 2: the order (between opening landing and empty desk / tour) */
async function launchDeskPage(browser, cfg) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: cfg.width || 1280, height: cfg.height || 860, deviceScaleFactor: 1 });
  if (cfg.reducedMotion !== false) {
    await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  }
  await page.evaluateOnNewDocument(c => {
    window.__deskStore = Object.assign({}, c.desk || {});
    window.__signinState = Object.assign({ offered: [], signedIn: "", reached: true }, c.signin || {});
    window.__signinCbs = [];
    window.__signinStarts = []; window.__answers = []; window.__joins = [];
    /* A fault on each of the first loads, as the page is read and before the app's own script runs. */
    if (c.fault) new MutationObserver((ms, o) => { if (document.getElementById("firstSignin")) { o.disconnect(); window.dispatchEvent(new ErrorEvent("error", { message: "a fault" })); } })
      .observe(document, { childList: true, subtree: true });
    window.E_HOST = {
      shown: true,
      lang: c.lang || "en",
      catalogFolderPolicy: c.policy || "",
      catalogFolder: c.policy || c.catalogFolder || "",
      deskRead: () => JSON.stringify(window.__deskStore),
      deskSave: txt => { window.__deskStore = JSON.parse(txt); return true; },
      signinState: () => window.__signinState,
      onSignin: fn => { window.__signinCbs.push(fn); return () => {}; },
      signIn: async p => {
        window.__signinStarts.push(p);
        window.__signinState = Object.assign({}, window.__signinState, { busy: p, link: "https://example.invalid/auth" });
        window.__signinCbs.forEach(fn => fn(window.__signinState));
        return window.__signinState;
      },
      signinAct: async a => {
        window.__signinActs = (window.__signinActs || []).concat(a);
        return true;
      },
      onProxyAsk: fn => { window.__proxy = fn; },
      proxyAnswer: async (...a) => { window.__answers.push(a); },
      signinJoin: async n => { window.__joins.push(n); return {}; },
      catalogFile: c.catalogFile || "",
      catalogMtime: c.catalogMtime || 0
    };
  }, cfg);
  if (cfg.catalog) await E.seedCatalog(page, cfg.catalog);
  await page.goto(cfg.url || ENGINE_URL, { waitUntil: "domcontentloaded" });
  return { ctx, page };
}

/* A seated desk with the sample loaded and `open` standing on it: Settings, its Keyboard shortcuts recording one, a card's menu, a
   conversation named and the window's closing asked, or an editor typed in beside the network proxy's question. */
async function workingDesk(browser, url, open, seated = SEATED_VIEW(), name = "") {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: 1280, height: 860 });
  await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  await page.evaluateOnNewDocument((seated, name) => {
    try { for (const k of ["eTourDone_v3", "eTourInvite_v3", "eNameAsked"]) localStorage.setItem(k, "1");
      if (!sessionStorage.getItem("named")) { sessionStorage.setItem("named", "1"); localStorage.setItem("eAccountAddress", "first@example.invalid"); if (name) localStorage.setItem("eAccountName", name); } } catch (e) {}
    const heard = { store: [], signin: [] };
    /* `view` in the session is what a start of this page finds, where one is kept there. */
    let view = JSON.parse(sessionStorage.getItem("view") || "null") || seated;
    window.__pickerShut = 0;
    window.__say = (v, words) => { view = v; words.forEach(w => heard[w].forEach(fn => fn(w === "store" ? true : v))); };
    window.__answers = []; window.__closing = [];
    window.E_HOST = { shown: true, signinState: () => view, onSignin: fn => { heard.signin.push(fn); }, onStore: fn => { heard.store.push(fn); },
      storeState: () => ({ shown: false }), closePicker: () => { window.__pickerShut++; },
      onProxyAsk: fn => { window.__proxy = fn; }, proxyAnswer: async (...a) => { window.__answers.push(a); },
      onAskClose: fn => { window.__close = fn; }, closeAnswer: a => { window.__closing.push(a); } };
  }, seated, name);
  await E.seedCatalog(page, fs.readFileSync(path.join(ROOT, "shell", "sample-catalog.ec"), "utf8"));
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.getElementById("ecYes") || document.querySelector("#list .card"), { timeout: 20000 });
  await page.evaluate(() => { const b = document.getElementById("ecYes"); if (b) b.click(); });
  await page.waitForFunction(() => document.querySelector("#list .card") && !document.querySelector(".e-launch-veil")
    && !document.body.classList.contains("e-launch-out"), { timeout: 20000 });
  if (open === "settings" || open === "shortcuts") {
    const name = open === "settings" ? "Account" : "Keyboard shortcuts";
    await page.evaluate(() => { document.getElementById("settingsBtn").click(); document.querySelector('#settingsMenu [data-act="settings"]').click(); });
    const section = name => [...document.querySelectorAll("#screenHost .sx-sec")].find(b => b.textContent.trim() === name);
    await page.waitForFunction(section, { timeout: 10000 }, name);
    await (await page.evaluateHandle(section, name)).click();
    await page.waitForFunction(name => ((document.querySelector("#screenHost .sx-sec.on") || {}).textContent || "").trim() === name, { timeout: 10000 }, name);
    if (open === "shortcuts") {
      await page.evaluate(() => document.querySelector("#scListInline [data-bind]:not([disabled])").click());
      await page.waitForSelector("#scListInline .sc-bind.listening", { timeout: 10000 });
    }
  } else if (open === "closing") {
    await page.type("#pax", "Ann");
    await page.evaluate(() => offerUndo("Tab cleared", () => {}));
    await page.evaluate(() => window.__close("x"));
    await page.waitForSelector("#eCloseAsk", { visible: true, timeout: 10000 });
  } else if (open === "menu") {
    await page.click("#list .card .txt", { button: "right" });
    await page.waitForSelector("body > .menu.e-ctx", { visible: true, timeout: 10000 });
  } else if (open) {
    await page.evaluate(() => document.querySelector('#list .card [data-act="edit"]').click());
    await page.waitForSelector("#modalCard textarea", { visible: true, timeout: 10000 });
    /* The editor takes the keyboard to its title a moment after it opens; typing begun before that would land there. */
    await page.waitForFunction(() => { const a = document.activeElement; return !!a && /^(INPUT|TEXTAREA)$/.test(a.tagName) && !!a.closest("#modalCard"); }, { timeout: 10000 });
    await page.focus("#modalCard textarea");
    await page.evaluate(() => document.querySelector("#modalCard textarea").setSelectionRange(0, 0));
    await page.keyboard.type("ZZZ");
    await page.evaluate(() => window.__proxy({ id: 1, host: "proxy.invalid", port: 8080 }));
    await page.waitForSelector("#eProxyAsk", { visible: true, timeout: 10000 });
  }
  return { ctx, page };
}
/* The desk stopped, told in the order `words`: whether the sign-in screen stands within a second, and whatever is drawn over it. */
async function stopsHeard(page, words, view = DOOR_VIEW()) {
  await page.evaluate((v, w) => window.__say(v, w), view, words);
  await page.waitForFunction(() => document.body.classList.contains("e-first-signin"), { timeout: 1000 }).catch(() => {});
  return page.evaluate(() => {
    const fs = document.getElementById("firstSignin"), over = new Set();
    for (let y = 50; y < innerHeight; y += 20) for (let x = 10; x < innerWidth; x += 20) {
      const e = document.elementFromPoint(x, y);
      if (e && !fs.contains(e)) { const top = e.closest("body > *"); over.add(top ? top.id || String(top.className) : e.tagName); }
    }
    const mark = document.getElementById("sampleMark");
    return { up: document.body.classList.contains("e-first-signin") && !fs.hidden, over: [...over], inDoor: fs.contains(document.activeElement),
      pickerShut: window.__pickerShut, settingsUnder: !!document.querySelector("#screenHost:not([hidden]) #setBody"), banner: !mark || getComputedStyle(mark).display === "none" };
  });
}
/* Where the keyboard is: the id of what holds it, "door" inside the sign-in screen, else the tag. */
const keysAt = page => page.evaluate(() => {
  const a = document.activeElement;
  return document.getElementById("firstSignin").contains(a) ? "door" : a.id || a.tagName;
});
async function press(page, ...keys) { for (const k of keys) await page.keyboard.press(k); return keysAt(page); }
async function stopped(page) {
  const r = await stopsHeard(page, ["store", "signin"]);
  return Object.assign(r, { keys: await keysAt(page) });
}

/* QUESTIONS OVER THE SIGN-IN SCREEN, each on its own desk and each answering "" or what went wrong. */
const ASKS = {
  /* A seat taken back: Sign in again draws the choice of accounts with the keyboard in it, and its Cancel draws the first state again. */
  async again(url) {
    const { ctx, page } = await workingDesk(browser, url, "");
    const st = await stopsHeard(page, ["store", "signin"], SEATED_VIEW({ works: false, seat: "", holding: null, until: 0, trials: {}, freed: Date.now(), freedWhy: "removed" }));
    const drawn = () => page.evaluate(() => { const d = document.getElementById("firstSignin"), has = s => { const e = d.querySelector(s); return !!e && e.getBoundingClientRect().height > 0; };
      return [has('[data-signin-act="another"]'), has("[data-e-provider]"), has('[data-signin-act="keep"]'), d.contains(document.activeElement)].map(Number).join(""); });
    const seen = [await drawn()];
    for (const act of ["another", "keep", "another"]) {
      const b = await page.$('#firstSignin [data-signin-act="' + act + '"]');
      if (b) await b.click();
      seen.push(await drawn());
    }
    await ctx.close();
    return st.up && seen.join() === "1001,0111,1001,0111" ? "" : JSON.stringify({ up: st.up, seen });
  },
  /* The window's closing, asked before the stop: still in sight, asked again and answered by a press. */
  async closing(url) {
    const { ctx, page } = await workingDesk(browser, url, "closing");
    const st = await stopped(page);
    await page.evaluate(() => window.__close("x"));
    const go = await page.evaluate(() => { const r = document.getElementById("eCloseGo").getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, top: !!e && e.id === "eCloseGo" }; });
    await page.mouse.click(go.x, go.y);
    const said = await page.evaluate(() => window.__closing.join());
    await ctx.close();
    return st.up && st.over.join() === "eCloseAsk" && go.top && said === "asked,asked,close" ? "" : JSON.stringify({ st, go, said });
  },
  /* The same question by the keyboard: Cancel holds it, Tab goes round the two, Escape keeps the window, and a question asked on the
     sign-in screen itself is answered by Enter. The Undo the question had hidden comes back under the screen, not over it. */
  async closingKeys(url) {
    const { ctx, page } = await workingDesk(browser, url, "closing");
    const st = await stopped(page);
    const round = [st.keys, await press(page, "Tab"), await press(page, "Tab")];
    const after = await press(page, "Escape");
    const undo = await page.evaluate(() => { const u = document.getElementById("eUndo"); return !u ? "gone" : u.hidden ? "hidden" : getComputedStyle(u).visibility === "hidden" ? "under" : "over"; });
    await page.evaluate(() => window.__close("x"));
    const again = await keysAt(page);
    await page.keyboard.down("Shift"); await page.keyboard.press("Tab"); await page.keyboard.up("Shift");
    const went = await press(page, "Enter");
    const said = await page.evaluate(() => window.__closing.join());
    await ctx.close();
    return round.join() === "eCloseStay,eCloseGo,eCloseStay" && after === "door" && again === "eCloseStay" && went === "door" && said === "asked,stay,asked,close" && undo === "under"
      ? "" : JSON.stringify({ round, after, again, went, said, undo });
  },
  /* Recording a shortcut in Settings ends with the desk: the key pressed next is the screen's, and no shortcut is saved. */
  async recording(url) {
    const { ctx, page } = await workingDesk(browser, url, "shortcuts");
    const st = await stopped(page);
    await page.keyboard.down("Control"); await page.keyboard.press("j"); await page.keyboard.up("Control");
    const r = await page.evaluate(() => ({ kept: localStorage.getItem("eShortcuts"), listening: !!document.querySelector("#scListInline .listening") }));
    await ctx.close();
    return st.up && !r.kept && !r.listening ? "" : JSON.stringify({ up: st.up, r });
  },
  /* Over a running desk, the proxy's question stood while an editor was typed in: it holds the keyboard once the screen is up. */
  async proxyRunning(url) {
    const { ctx, page } = await workingDesk(browser, url, "editor");
    const st = await stopped(page);
    await page.keyboard.type("abc");
    const round = [st.keys, await press(page, "Tab"), await press(page, "Tab"), await press(page, "Tab"), await press(page, "Tab")];
    const typed = await page.evaluate(() => (document.getElementById("eProxyUser") || {}).value);
    const after = await press(page, "Escape");
    const said = await page.evaluate(() => JSON.stringify(window.__answers));
    const kept = await signsBackIn(page);
    await ctx.close();
    return round.join() === "eProxyUser,eProxyPass,eProxyNo,eProxyYes,eProxyUser" && typed === "abc" && after === "door" && said === '[[1,"",""]]' && kept.typed === "ZZZ"
      ? "" : JSON.stringify({ round, typed, after, said, kept });
  },
  /* At a signed-out start, with motion on and the browser's link holding the keyboard: two questions, each taking it in turn and
     sent by Enter, and the screen having it back after the last. */
  async proxyStart(url) {
    const { ctx, page } = await launchDeskPage(browser, { url, reducedMotion: false, desk: { eTourDone_v3: "1", eTourInvite_v3: "1" }, signin: DOOR_VIEW({ busy: "microsoft", link: "https://example.invalid/auth" }) });
    await page.waitForFunction(() => !document.querySelector(".e-launch-veil") && !!document.querySelector("#firstSignin .sgn-link-f"), { timeout: 20000 });
    await page.click("#firstSignin .sgn-link-f");
    const link = await page.evaluate(() => document.activeElement.className);
    await page.evaluate(() => [1, 2].forEach(id => window.__proxy({ id, host: "proxy.invalid", port: 8080 })));
    const first = await keysAt(page);
    await page.keyboard.type("abc"); await page.keyboard.press("Tab"); await page.keyboard.type("pw 1");
    const second = await press(page, "Enter");
    await page.keyboard.type("de");
    const after = await press(page, "Enter");
    const said = await page.evaluate(() => JSON.stringify(window.__answers));
    await ctx.close();
    return /sgn-link-f/.test(link) && first === "eProxyUser" && second === "eProxyUser" && after === "door" && said === '[[1,"abc","pw 1"],[2,"de",""]]'
      ? "" : JSON.stringify({ link, first, second, after, said });
  },
  /* An invitation's Join pressed on the screen by the keyboard: its confirm is walked, left by Escape and answered by Enter. */
  async joining(url) {
    const { ctx, page } = await launchDeskPage(browser, { url, desk: { eTourDone_v3: "1", eTourInvite_v3: "1" },
      signin: DOOR_VIEW({ signedIn: "microsoft", seat: "none", invited: [{ n: 0, lead: "Ann Example", team: "Example team", id: "t-0123456789abcdef", until: Date.now() + 86400000, confirm: true }] }) });
    const join = '#firstSignin [data-signin-act="join"]';
    await page.waitForSelector(join, { visible: true, timeout: 20000 });
    const open = async () => { await page.focus(join); await page.keyboard.press("Enter"); await page.waitForSelector("#eTeamJoin", { visible: true, timeout: 5000 }); };
    const inAsk = () => page.evaluate(() => !!document.activeElement.closest("#eTeamJoin"));
    await open();
    const walk = [];
    for (let i = 0; i < 5; i++) { await page.keyboard.press("Tab"); walk.push(await page.evaluate(() => { const a = document.activeElement; return a.closest("#eTeamJoin") ? a.dataset.join || "more" : "out"; })); }
    const left = await press(page, "Escape"), shut = await page.evaluate(() => !document.getElementById("eTeamJoin"));
    await open();
    for (let i = 0; i < 5 && await page.evaluate(() => document.activeElement.dataset.join !== "invite"); i++) await page.keyboard.press("Tab");
    const inside = await inAsk();
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => window.__joins.length > 0, { timeout: 2000 }).catch(() => {});
    const joins = await page.evaluate(() => window.__joins.join());
    await ctx.close();
    return !walk.includes("out") && walk.includes("more") && walk.includes("back") && walk.includes("invite") && left === "door" && shut && inside && joins === "0"
      ? "" : JSON.stringify({ walk, left, shut, inside, joins });
  },
  /* The start's rescue notice, raised by two faults before the app ran, under a screen that then came up: it asks for nothing, so the
     screen holds the keyboard, Tab past its last control reaches the notice, and Enter puts it away. */
  async rescue(url) {
    const { ctx, page } = await launchDeskPage(browser, { url, fault: true, desk: { eTourDone_v3: "1", eTourInvite_v3: "1" }, signin: DOOR_VIEW() });
    await page.waitForFunction(() => document.body && document.body.classList.contains("e-first-signin") && !!document.getElementById("eRescue"), { timeout: 20000 });
    const first = await keysAt(page), walk = [];
    for (let i = 0; i < 14 && walk[walk.length - 1] !== "eRescueHide"; i++) walk.push(await press(page, "Tab"));
    const after = await press(page, "Enter"), gone = await page.evaluate(() => !document.getElementById("eRescue"));
    await ctx.close();
    return first === "door" && walk[walk.length - 1] === "eRescueHide" && gone && after === "door" ? "" : JSON.stringify({ first, walk, after, gone });
  },
};
/* WHO SIGNS IN OVER WHAT THE LAST PERSON LEFT: an editor typed in, a Quick facts edit typed and left by closing its panel, a conversation
   named and one closed. The Quick facts draft is held as the editor's typing is: there for the same person, out of another's sight. The shell takes the account's
   address off the desk as it signs out (`out`) and puts the next one's on before it says the sign-in, which it says twice. An empty
   `before` is a first account that gave no address; `restart` ends the desk while signed out and starts it again with its conversations, which a quit seals. What is left on the page once the second is seated, and whether the sign-in screen came down before the
   page started again. */
async function nextPerson(url, { before = "first@example.invalid", out = true, stop = DOOR_VIEW(), restart = false, address, view = SEATED_VIEW(), first = SEATED_VIEW(), name = "" }) {
  const { ctx, page } = await workingDesk(browser, url, "editor", first, name);
  await page.evaluate(before => {
    const put = name => { const p = document.getElementById("pax"); p.value = name; p.dispatchEvent(new Event("input", { bubbles: true })); };
    put("Ann"); addTab(); put("Bea"); closeActiveTab();
    toggleFactsPanel(); document.getElementById("factsEditBtn").click();
    document.getElementById("factsEdit").value += " QQDRAFT"; closeFactsPanel();
    if (!before) { localStorage.removeItem("eAccountAddress"); window.__say(window.E_HOST.signinState(), ["signin"]); }
    window.__first = true;
  }, before);
  if (stop) {
    if (out) await page.evaluate(() => localStorage.removeItem("eAccountAddress"));
    await stopsHeard(page, ["store", "signin"], stop);
  }
  if (restart) {
    await page.evaluate(v => sessionStorage.setItem("view", JSON.stringify(v)), stop);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => !document.querySelector(".e-launch-veil") && document.body.classList.contains("e-first-signin"), { timeout: 20000 });
    await page.evaluate(() => { sessionStorage.removeItem("view"); window.__first = true; });
  }
  await page.evaluate((address, v) => {
    new MutationObserver(() => { if (!document.body.classList.contains("e-first-signin")) sessionStorage.setItem("lowered", "1"); }).observe(document.body, { attributes: true, attributeFilter: ["class"] });
    if (address) localStorage.setItem("eAccountAddress", address);
    window.__say(v, ["signin"]); window.__say(v, ["store", "signin"]);
  }, address || "", view).catch(() => {});
  await page.waitForFunction(() => !window.__first, { timeout: 1500 }).catch(() => {});
  await page.waitForFunction(() => document.querySelector("#list .card") && !document.querySelector(".e-launch-veil") && !document.body.classList.contains("e-first-signin"), { timeout: 20000 });
  const r = await page.evaluate(() => {
    const said = [...document.querySelectorAll("input, textarea")].map(x => x.value).join("\n") + document.body.innerText + sessionStorage.getItem("eSessionTabs");
    const out = { again: !window.__first, readable: /@|example/.test(localStorage.getItem("eDeskOwner") || "@"), lowered: sessionStorage.getItem("lowered") === "1", editor: /ZZZ/.test(said), open: /Ann/.test(said), closed: /Bea/.test(said) || reopenClosedTab() };
    if (!factsPanelOpen()) toggleFactsPanel();
    const fp = document.getElementById("factsPanel");
    out.facts = !!fp && fp.classList.contains("editing") && /QQDRAFT/.test(document.getElementById("factsEdit").value);
    return out;
  });
  await ctx.close();
  return Object.assign(r, { none: r.again && !r.editor && !r.open && !r.closed && !r.facts, all: !r.again && r.editor && r.open && r.closed && r.facts });
}
/* WHAT A PERSON HAD TYPED COMES BACK TO THEM: the session the shell hands this person's page at its load carries an editor's typing and
   a Quick facts draft (shell/main.js storeTabsBack). The page typed both, its session was read, the page then put them down; at its next
   load with that session handed back the editor stands open on that reply, or on that category, with the typing in it and Quick facts
   resumes the draft. With `changed`, the reply was saved with other words in between, and the editor says so as it says a change made
   elsewhere. */
async function typedBack(url, changed, category = false) {
  const { ctx, page } = await workingDesk(browser, url, "");
  const wait = ms => page.evaluate(ms => new Promise(r => setTimeout(r, ms)), ms);
  const box = category ? '#modalCard input[id^="ce"]:not([type="checkbox"])' : "#modalCard textarea";
  const id = await page.evaluate(category => {
    if (category) { const k = Object.keys(CATS).find(k => k !== "gen"); openCategoryEditor(k); return k; }
    const c = document.querySelector("#list .card"); c.querySelector('[data-act="edit"]').click(); return c.dataset.id;
  }, category);
  await page.waitForSelector(box, { visible: true, timeout: 10000 });
  await page.evaluate(box => {
    const ta = document.querySelector(box);
    ta.value = "ZZZ " + ta.value; ta.dispatchEvent(new Event("input", { bubbles: true }));
    toggleFactsPanel(); document.getElementById("factsEditBtn").click();
    const f = document.getElementById("factsEdit"); f.value += " QQDRAFT"; f.dispatchEvent(new Event("input", { bubbles: true })); closeFactsPanel();
  }, box);
  await wait(600);
  const handed = await page.evaluate(() => sessionStorage.getItem("eSessionTabs") || "");
  let saved = !changed;
  await page.evaluate(() => closeAllDialogs());
  if (changed) {
    await page.evaluate(id => document.querySelector('#list .card[data-id="' + id + '"] [data-act="edit"]').click(), id);
    await page.waitForSelector("#modalCard textarea", { visible: true, timeout: 10000 });
    await page.evaluate(() => {
      const ta = document.querySelector("#modalCard textarea");
      ta.value = "Changed there " + ta.value; ta.dispatchEvent(new Event("input", { bubbles: true }));
      document.getElementById("meSave").click();
    });
    await wait(600);
    saved = await page.evaluate(id => /Changed there/.test(JSON.stringify(findCard(id))), id);
    await page.evaluate(() => closeAllDialogs());
  }
  await page.evaluateOnNewDocument(h => { if (!sessionStorage.getItem("handedOnce")) { sessionStorage.setItem("handedOnce", "1"); sessionStorage.setItem("eSessionTabs", h); } }, handed);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.querySelector("#list .card") && !document.querySelector(".e-launch-veil") && !document.body.classList.contains("e-launch-out"), { timeout: 20000 });
  await page.waitForFunction(box => !!document.querySelector(box), { timeout: 5000 }, box).catch(() => {});
  await wait(400);
  const r = await page.evaluate(box => {
    const ta = document.querySelector(box), note = document.querySelector("#modal .modal-note");
    const out = { editor: !!ta && /^ZZZ /.test(ta.value), elsewhere: !!note && /changed elsewhere/.test(note.textContent) };
    if (!factsPanelOpen()) toggleFactsPanel();
    const fp = document.getElementById("factsPanel");
    out.facts = !!fp && fp.classList.contains("editing") && /QQDRAFT/.test(document.getElementById("factsEdit").value);
    return out;
  }, box);
  await ctx.close();
  return Object.assign(r, { carried: /ZZZ/.test(handed) && /QQDRAFT/.test(handed), saved });
}
/* A CHOICE PRESSED IS TYPING: a category's icon and colour, and a reply's parent category, picked and nothing else, count
   as unsaved, picking back counts as none, and each road away gives them back marked: Esc and the X with their Undo, the
   arrows with theirs, and the session handed back at a load. Save writes what is marked. */
async function picksKept(url, kind) {
  const { ctx, page } = await workingDesk(browser, url, "");
  const wait = ms => page.evaluate(ms => new Promise(r => setTimeout(r, ms)), ms);
  const card = kind === "reply";
  const helpers = () => page.evaluate(card => {
    const sels = card ? ["#meCatPick"] : ["#ceIcons", "#ceCols"];
    window.__marks = () => sels.map(s => [...document.querySelectorAll("#modalCard " + s + " button.on")]
      .map(b => b.getAttribute("data-k") ?? b.getAttribute("data-ic") ?? b.getAttribute("data-col")).join()).join("|");
    window.__press = (i, v) => document.querySelector("#modalCard " + sels[i] + " button["
      + (card ? "data-k" : i ? "data-col" : "data-ic") + '="' + v + '"]')?.click();
    window.__others = () => sels.map(s => { const b = [...document.querySelectorAll("#modalCard " + s + " button:not(.on):not(.ic-auto):not(.col-auto):not(.cat-chip-add)")][2];
      return b.getAttribute("data-k") ?? b.getAttribute("data-ic") ?? b.getAttribute("data-col"); });
  }, card);
  await helpers();
  const id = await page.evaluate(card => {
    if (card) { const c = document.querySelectorAll("#list .card")[1]; c.querySelector('[data-act="edit"]').click(); return c.dataset.id; }
    const k = catOrder.filter(k => CATS[k])[1]; openCategoryEditor(k); return k;
  }, card);
  await wait(300);
  const r = await page.evaluate(() => {
    const out = { back: [], lost: [] };
    const was = window.__marks().split("|"), picks = window.__others();
    picks.forEach((v, i) => {
      window.__press(i, v); if (unsavedEditors() !== 1) out.lost.push("uncounted " + i);
      window.__press(i, was[i]); if (unsavedEditors() !== 0) out.back.push("still counted " + i);
    });
    out.picks = picks; out.was = was.join("|");
    return out;
  });
  const roads = [["esc", () => dismissModal()], ["x", () => document.getElementById("modalX").click()], ["next", () => document.getElementById("edNext").click()],
    ["prev", () => document.getElementById("edPrev").click()]];
  r.roads = {};
  for (const [name, go] of roads) {
    const picked = await page.evaluate(picks => { picks.forEach((v, i) => window.__press(i, v)); return window.__marks(); }, r.picks);
    await page.evaluate(go);
    await wait(200);
    const offered = await page.evaluate(() => { const b = document.getElementById("eUndoBtn"); if (b) b.click(); return !!b; });
    await wait(200);
    r.roads[name] = offered && picked !== r.was && await page.evaluate(picked => window.__marks() === picked && unsavedEditors() === 1, picked);
    /* The entry as it was again, whatever the road did: its editor reopened where the road lost it. */
    await page.evaluate((card, id, was) => {
      const x = document.getElementById("eUndoX"); if (x) x.click();
      closeAllDialogs();
      if (card) openCardEditor(id); else openCategoryEditor(id);
      was.split("|").forEach((v, i) => window.__press(i, v));
    }, card, id, r.was);
    await wait(200);
  }
  const picked = await page.evaluate(picks => { picks.forEach((v, i) => window.__press(i, v)); return window.__marks(); }, r.picks);
  await wait(600);
  const handed = await page.evaluate(() => sessionStorage.getItem("eSessionTabs") || "");
  await page.evaluate(() => closeAllDialogs());
  await page.evaluateOnNewDocument(h => { if (!sessionStorage.getItem("handedOnce")) { sessionStorage.setItem("handedOnce", "1"); sessionStorage.setItem("eSessionTabs", h); } }, handed);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.querySelector("#list .card") && !document.querySelector(".e-launch-veil") && !document.body.classList.contains("e-launch-out"), { timeout: 20000 });
  await wait(400);
  await helpers();
  r.loaded = await page.evaluate(picked => window.__marks() === picked && unsavedEditors() === 1, picked);
  r.saved = await page.evaluate(async (card, id, picks) => {
    const save = document.getElementById(card ? "meSave" : "ceSave");
    if (!save) return false;
    save.click();
    await new Promise(r => setTimeout(r, 600));
    const wrote = card ? findCard(id).c === picks[0] : (pack.catIcons || {})[id] === picks[0] && String((pack.catColors || {})[id]) === picks[1];
    return wrote && unsavedEditors() === 0;
  }, card, id, r.picks);
  await ctx.close();
  return r;
}
/* A copy counted and not yet written when the desk stops or goes to another account. `desk` is the file's keys; each patch is kept with the
   load that sent it. Before the word of a sign-in the shell takes the last person's keys off the desk and tells the page: `gone`. */
async function countPending(url, how) {
  const { ctx, page } = await workingDesk(browser, url, "");
  await page.evaluateOnNewDocument(() => {
    const desk = JSON.parse(sessionStorage.getItem("desk") || "null");
    if (!desk) return;
    const load = String(performance.timeOrigin);
    window.__load = load;
    const put = text => {
      const p = JSON.parse(text), d = JSON.parse(sessionStorage.getItem("desk"));
      for (const k of Object.keys(p)) if (p[k] === null) delete d[k]; else d[k] = p[k];
      sessionStorage.setItem("desk", JSON.stringify(d));
      sessionStorage.setItem("log", JSON.stringify(JSON.parse(sessionStorage.getItem("log") || "[]").concat({ load, p })));
      return true;
    };
    Object.assign(window.E_HOST, { deskRead: () => sessionStorage.getItem("desk"), deskSave: () => true, deskPatch: (text, sync) => sync ? put(text) : Promise.resolve(put(text)),
      onDeskSynced: fn => { window.__synced = fn; }, branchIdentity: async () => ({ id: "i", key: "k", box: "b" }),
      writeBranch: async (...a) => { sessionStorage.setItem("branch", (sessionStorage.getItem("branch") || "") + load + " "); return { ok: true }; } });
  });
  await page.evaluate(() => {
    const d = {};
    for (let i = 0; i < localStorage.length; i++) d[localStorage.key(i)] = localStorage.getItem(localStorage.key(i));
    sessionStorage.setItem("desk", JSON.stringify(d));
  });
  const stands = () => page.waitForFunction(() => document.querySelector("#list .card") && !document.querySelector(".e-launch-veil") && !document.body.classList.contains("e-launch"), { timeout: 20000 });
  await page.reload({ waitUntil: "domcontentloaded" });
  await stands();
  await page.evaluate(() => document.querySelector('#list .card [data-act="fav"]').click());
  await sleep(1700);
  /* A copy is counted once the clipboard has answered, so the scene waits for that answer, and goes on before the count is written. */
  const was = await page.evaluate(async () => {
    const d = JSON.parse(sessionStorage.getItem("desk")), was = JSON.stringify(Object.entries(d).filter(([k]) => /(^e|~)(Stats|Days)$/.test(k)));
    /* A reply with an empty place is not copied, so not counted either: one that is whole. */
    const whole = [...document.querySelectorAll("#list .card")].find(c => { const m = findCard(c.dataset.id), l = cardLang(m), p = parts(m, l)[0]; return p && c.querySelector(".txt") && !fillForCopy(p, m, l).gap; });
    whole.querySelector(".txt").click();
    await new Promise(r => setTimeout(r, 100));
    return was;
  });
  const r = await page.evaluate((how, out, back, was) => {
    const desk = () => JSON.parse(sessionStorage.getItem("desk")), counts = () => JSON.stringify(Object.entries(desk()).filter(([k]) => /(^e|~)(Stats|Days)$/.test(k)));
    const held = counts() === was;
    if (how === "stop") { window.__say(out, ["signin"]); return { held, sent: counts() !== was }; }
    document.querySelector('#list .card [data-act="fav"]').click();
    const gone = {};
    for (const k of Object.keys(desk())) if (/(^e|~)(Pack|CatOrder|IntentOrder)$/.test(k) || (how === "catalog" && /^eCatalog/.test(k))) gone[k] = null;
    const d = desk();
    for (const k of Object.keys(gone)) delete d[k];
    sessionStorage.setItem("desk", JSON.stringify(d)); sessionStorage.setItem("log", "[]"); sessionStorage.removeItem("branch");
    localStorage.setItem("eAccountAddress", "second@example.invalid");
    window.__synced(JSON.stringify(Object.assign({ eAccountAddress: "second@example.invalid" }, gone)), 1);
    window.__say(back, ["signin"]);
    /* Until the page has gone its timers still run. */
    const at = performance.now(); while (performance.now() - at < 1700);
    return { held, gone: Object.keys(gone).length, load: window.__load, was };
  }, how, DOOR_VIEW(), SEATED_VIEW(), was);
  if (how !== "stop") {
    await page.waitForFunction(load => window.__load && window.__load !== load, { timeout: 20000 }, r.load);
    await sleep(300);
    Object.assign(r, await page.evaluate((load, was) => {
      const log = JSON.parse(sessionStorage.getItem("log")).filter(x => x.load === load);
      return { wrote: [...new Set(log.flatMap(x => Object.keys(x.p)))].filter(k => k !== "eDeskOwner"), owner: log.some(x => x.p.eDeskOwner), branch: (sessionStorage.getItem("branch") || "").includes(load) };
    }, r.load, r.was));
    delete r.load; delete r.was;
  }
  await ctx.close();
  return Object.assign(r, { clean: r.held && (how === "stop" ? r.sent : r.gone > 0 && r.owner && !r.branch && !r.wrote.some(k => /(Pack|Stats|Days)$/.test(k))) });
}
async function signsBackIn(page) {
  await page.evaluate(v => window.__say(v, ["store", "signin"]), SEATED_VIEW());
  await page.waitForFunction(() => !document.body.classList.contains("e-first-signin"), { timeout: 2000 }).catch(() => {});
  return page.evaluate(() => {
    const ta = document.querySelector("#modalCard textarea"), r = ta && ta.getBoundingClientRect();
    const at = ta && document.elementFromPoint(r.right - 12, r.bottom - 8);
    return { down: !document.body.classList.contains("e-first-signin"), typed: ta ? (/^Z+Q?/.exec(ta.value) || [""])[0] : "", front: !!at && !!at.closest("#modal"),
      under: document.querySelectorAll(".e-under-door").length };
  });
}

const browser = await puppeteer.launch({
  executablePath: E.browserPath("chrome"),
  headless: "new",
  args: ["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage"]
});

try {
  /* fs2a & fs2b: tour waits while door stands, writes no seen mark, then starts once a seated view arrives */
  {
    const { ctx, page } = await launchDeskPage(browser, {
      signin: DOOR_VIEW()
    });
    await sleep(2200);
    const held = await page.evaluate(() => {
      const scr = document.getElementById("firstSignin");
      const tour = document.getElementById("tourRoot");
      return {
        hasScreen: !!scr && !scr.hidden,
        bodyClass: document.body.classList.contains("e-first-signin"),
        tourHidden: !tour || tour.hidden || !tour.classList.contains("on"),
        noSkip: !document.getElementById("firstSigninSkip"),
        noSeenMark: !("eFirstSigninSeen" in window.__deskStore)
      };
    });
    check(held.hasScreen && held.bodyClass && held.tourHidden && held.noSkip && held.noSeenMark,
      "fs2a door opens on unseated desk, holds tour past auto-start, shows no skip and writes no seen mark");

    await page.evaluate(v => {
      window.__signinState = v;
      window.__signinCbs.forEach(fn => fn(window.__signinState));
    }, SEATED_VIEW());
    await sleep(600);
    const afterSeat = await page.evaluate(() => {
      const scr = document.getElementById("firstSignin");
      const tour = document.getElementById("tourRoot");
      return {
        screenClosed: (!scr || scr.hidden) && !document.body.classList.contains("e-first-signin"),
        tourStarted: !!tour && !tour.hidden && tour.classList.contains("on")
      };
    });
    check(afterSeat.screenClosed && afterSeat.tourStarted,
      "fs2b seated view (works true) lowers door and allows tour to start");
    await ctx.close();
  }

  /* fs2c: seated desk starts tour directly; unseated desks (no provider, policy, old seen mark, signed in without seat) keep door up */
  for (const [label, wantOpen, cfg] of [
    ["seated desk", false, { signin: SEATED_VIEW() }],
    ["no provider", true, { signin: { offered: [], signedIn: "", works: false, registered: false } }],
    ["policy desk", true, { policy: "C:\\Policy\\Team", signin: DOOR_VIEW({ offered: ["microsoft"] }) }],
    ["old eFirstSigninSeen mark", true, { desk: { eFirstSigninSeen: "1" }, signin: DOOR_VIEW({ offered: ["microsoft"] }) }],
    ["signed in without seat", true, { signin: { offered: ["microsoft"], signedIn: "microsoft", code: "7K3MQ9TV2XRBHN4W", works: false, registered: true, online: true } }]
  ]) {
    const { ctx, page } = await launchDeskPage(browser, cfg);
    await sleep(2200);
    const st = await page.evaluate(() => {
      const scr = document.getElementById("firstSignin");
      const tour = document.getElementById("tourRoot");
      return {
        screenOpen: !!scr && !scr.hidden && document.body.classList.contains("e-first-signin"),
        tourStarted: !!tour && !tour.hidden && tour.classList.contains("on")
      };
    });
    check(wantOpen ? (st.screenOpen && !st.tourStarted) : (!st.screenOpen && st.tourStarted),
      "fs2c door rule (" + label + ")");
    await ctx.close();
  }

  /* fs2d: catalog offer behind door when tour already seen waits for a seated view */
  const labDir = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-fs-offer-"));
  try {
    const sampleRaw = fs.readFileSync(path.join(ROOT, "shell", "sample-catalog.ec"), "utf8");
    fs.copyFileSync(path.join(ROOT, "engine", "etiuda.html"), path.join(labDir, "etiuda.html"));
    const labUrl = "file:///" + path.join(labDir, "etiuda.html").replace(/\\/g, "/");
    const { ctx, page } = await launchDeskPage(browser, {
      url: labUrl,
      catalog: sampleRaw,
      desk: { eTourDone_v3: "1", eTourInvite_v3: "1" },
      signin: DOOR_VIEW({ offered: ["microsoft"] }),
      catalogFolder: labDir,
      catalogFile: "sample-catalog.ec",
      catalogMtime: Date.now()
    });
    await sleep(1600);
    const beforeSeat = await page.evaluate(() => ({
      screenUp: document.body.classList.contains("e-first-signin"),
      offerUp: !!document.getElementById("eCatalogOffer")
    }));
    await page.evaluate(v => {
      window.__signinState = v;
      window.__signinCbs.forEach(fn => fn(window.__signinState));
    }, SEATED_VIEW({ offered: ["microsoft"] }));
    await sleep(600);
    const afterSeat = await page.evaluate(() => ({
      screenDown: !document.body.classList.contains("e-first-signin"),
      offerUp: !!document.getElementById("eCatalogOffer")
    }));
    check(beforeSeat.screenUp && !beforeSeat.offerUp && afterSeat.screenDown && afterSeat.offerUp,
      "fs2d catalog offer waits behind door when tour already done and appears once seated");
    await ctx.close();
  } finally {
    fs.rmSync(labDir, { recursive: true, force: true });
  }

  /* Part 3: the screen (EN/PL, light/dark, sizes, keyboard, states, sign-in completion) */
  /* fs3a: EN light desktop 1280x860: layout, dotted ground, 52px mark without wavy line, exact copy */
  {
    const { ctx, page } = await launchDeskPage(browser, {
      signin: DOOR_VIEW(),
      desk: { eTheme: "light", eUiLang: "en" }
    });
    await sleep(400);
    const ui = await page.evaluate(() => {
      const scr = document.getElementById("firstSignin");
      const left = scr && scr.querySelector(".fs-left");
      const right = scr && scr.querySelector(".fs-right");
      const mark = scr && scr.querySelector(".fs-mark");
      const band = document.querySelector("header .row");
      const tabs = document.getElementById("tabsWrap");
      const fills = document.querySelector("header .fills");
      const pills = document.getElementById("pillsSlot");
      const rail = document.getElementById("intentRail");
      const lRect = left && left.getBoundingClientRect();
      const rRect = right && right.getBoundingClientRect();
      const mRect = mark && mark.getBoundingClientRect();
      const bRect = band && band.getBoundingClientRect();
      const txt = scr ? scr.innerText : "";
      const rawTxt = scr ? scr.textContent : "";
      const lStyle = left ? getComputedStyle(left) : null;
      const rStyle = right ? getComputedStyle(right) : null;
      const h1 = scr && scr.querySelector("#fsHeading");
      const h1Style = h1 ? getComputedStyle(h1) : null;
      const waveLike = scr ? scr.querySelector(".fs-wave, .launch-wave, path.wave") : null;
      const steps = scr ? [...scr.querySelectorAll(".fs-steps li")].map(li => li.innerText.trim()) : [];
      return {
        hasScr: !!scr && !scr.hidden,
        sideBySide: !!lRect && !!rRect && Math.abs(lRect.y - rRect.y) < 4 && rRect.left >= lRect.right - 2 && lRect.width > 300 && rRect.width > 300,
        dotted: !!lStyle && lStyle.backgroundImage.includes("radial-gradient"),
        markSize: mRect ? { w: Math.round(mRect.width), h: Math.round(mRect.height) } : null,
        markHasSvg: !!(mark && mark.querySelector("svg")),
        /* The screen's mark is the header's under a mask id of its own: the header's id stays the only one of its name in
           the document, and the screen's mark is cut through its own mask. */
        markOwnMask: (() => {
          const hm = document.querySelector(".brand-tile svg mask"), fm = mark && mark.querySelector("mask");
          if (!hm || !fm || !hm.id || !fm.id || fm.id === hm.id) return false;
          const through = [...mark.querySelectorAll("*")].some(e => ["mask", "fill"].some(a => e.getAttribute(a) === "url(#" + fm.id + ")"));
          const stray = [...mark.querySelectorAll("*")].some(e => ["mask", "fill"].some(a => e.getAttribute(a) === "url(#" + hm.id + ")"));
          return document.querySelectorAll('[id="' + hm.id + '"]').length === 1 && through && !stray;
        })(),
        /* was: mark.parentElement.querySelectorAll("svg").length === 1; the rule's glyph and the press's chevron stand beside it now */
        noWave: !waveLike && (mark ? [...mark.parentElement.querySelectorAll("svg")].filter(v => !v.closest(".dz-rule, .dz-more")).length === 1 : false),
        firstFocus: document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.eProvider || "" : "",
        listHidden: !!(scr && scr.querySelector("#fsMore") && scr.querySelector("#fsMore").hidden),
        bandVisible: !!bRect && bRect.height > 20,
        hasBrand: !!(band && band.querySelector(".brand[aria-label='Etiuda Desk']")),
        /* The strip stays laid out, for the band's height (opening-legs.mjs o17), with nothing of it drawn. */
        chromeHidden: !!tabs && [tabs, ...tabs.querySelectorAll("*")].every(e => getComputedStyle(e).visibility === "hidden")
          && (!fills || getComputedStyle(fills).display === "none")
          && (!pills || getComputedStyle(pills).display === "none")
          && (!rail || getComputedStyle(rail).display === "none"),
        txt,
        rawTxt,
        steps,
        h1Font: h1Style ? parseFloat(h1Style.fontSize) : 0,
        panelBg: rStyle ? rStyle.backgroundColor : ""
      };
    });
    check(ui.hasScr && ui.sideBySide && ui.dotted && ui.chromeHidden && ui.bandVisible && ui.hasBrand,
      "fs3a two-half layout under blue band with dotted left ground and no rail/tabs/search/pills");
    check(ui.markHasSvg && ui.markSize && ui.markSize.w === 52 && ui.markSize.h === 52 && ui.noWave && ui.markOwnMask,
      "fs3a 52px mark present with no wavy underline, cut through a mask id of its own while the header's id stands once in the document");
    /* As designed (the sign-in screens): the heading, the one line, the rule, the press, the providers and the account kinds; the steps, the
       foot and the privacy line are gone from the first sight, the points behind the press. Was: "Etiuda Desk starts with a sign-in.", row 1's line,
       the three steps, "No licence key to keep", "Signing in", the providers and the short privacy line present, "Sign in to Etiuda" and
       "Your seat belongs to your account, ..." absent. */
    const hasDesigned = ["Sign in to Etiuda Desk",
      "Sign in with a work or personal account to use its licence or start a 14-day trial.",
      "One person, on up to three computers.", "What signing in does", "Sign in with Microsoft", "Sign in with Google",
      "A work, school or personal account."].every(s => ui.txt.includes(s))
      && ui.rawTxt.includes("The sign-in is checked at etiuda.dev.") && !ui.txt.includes("The sign-in is checked at etiuda.dev")
      && ["Etiuda Desk starts with a sign-in.", "What happens", "No licence key to keep", "Signing in\n", "Your seat belongs to your account",
        "Etiuda for personal use, outside work, needs no sign-in.", "Not now", "The desk opens as it is, and Sign in stays in the bar at the top for later.",
        "The team's lead sees no name or address from the account."].every(s => !ui.rawTxt.includes(s.replace("\n", "")) || s === "Signing in\n")
      && ui.steps.length === 0 && ui.listHidden && ui.firstFocus === "microsoft";
    const hasAllEn = [
      "Etiuda Desk starts with a sign-in.",
      /* Board 1017 moved this line: once "where its lead has admitted this account". */
      "Sign in with Microsoft or Google to use the team's seat, if this account is already accepted, or to start a 14-day trial. A team leader's invitation appears here.",
      "The browser opens the sign-in page",
      "You choose your account there",
      "Etiuda Desk carries on here by itself",
      "No licence key to keep",
      "Signing in",
      "Sign in with Microsoft",
      "Sign in with Google",
      "This desk signs in with a Microsoft or Google account to hold its seat. The sign-in is checked at etiuda.dev. The licence's owner and administrators, and the leader of a team this account joins or asks to join, see the account's name, address and picture. Other team leaders and people on the same team see the name only."
    ].every(s => ui.txt.includes(s)) && ui.rawTxt.includes("What happens") && !ui.txt.includes("HELD")
      && ["Sign in to Etiuda",
        "Your seat belongs to your account, so it comes with you to any computer you sign in on, up to three.",
        "Etiuda for personal use, outside work, needs no sign-in.",
        "Not now",
        "The desk opens as it is, and Sign in stays in the bar at the top for later.",
        "The team's lead sees no name or address from the account."].every(s => !ui.txt.includes(s));
    check(hasDesigned && !hasAllEn,
      "fs3a the designed English copy: the heading, the one line, the rule and the press over hidden points, the providers with the first one focused, no steps or foot (was: exact English copy and three numbered steps present)");
    await ctx.close();
  }

  /* fs3b: Polish + Dark theme + Small viewport sizes */
  for (const [label, cfg] of [
    ["PL light wide", { desk: { eTheme: "light", eUiLang: "pl" }, signin: DOOR_VIEW(), width: 1200, height: 800 }],
    ["EN dark wide", { desk: { eTheme: "dark", eUiLang: "en" }, signin: DOOR_VIEW(), width: 1200, height: 800 }],
    ["PL dark narrow", { desk: { eTheme: "dark", eUiLang: "pl" }, signin: DOOR_VIEW(), width: 620, height: 640 }]
  ]) {
    const { ctx, page } = await launchDeskPage(browser, cfg);
    await sleep(400);
    const res = await page.evaluate(() => {
      const scr = document.getElementById("firstSignin");
      const h1 = scr && scr.querySelector("#fsHeading");
      const skip = document.getElementById("firstSigninSkip");
      const h1C = h1 ? getComputedStyle(h1).color : "";
      const bgC = scr && scr.querySelector(".fs-left") ? getComputedStyle(scr.querySelector(".fs-left")).backgroundColor : "";
      const overflowX = document.documentElement.scrollWidth > document.documentElement.clientWidth;
      const skipBox = skip ? skip.getBoundingClientRect() : null;
      return {
        theme: document.documentElement.getAttribute("data-theme"),
        lang: document.documentElement.lang,
        txt: scr ? scr.innerText : "",
        rawTxt: scr ? scr.textContent : "",
        h1C, bgC, overflowX,
        skipVisible: !!skipBox && skipBox.width > 40 && skipBox.height > 20
      };
    });
    const isPl = cfg.desk.eUiLang === "pl";
    /* As designed; was: the old heading, steps, foot and privacy line present, "Logowanie do Etiudy" absent (PL), "Etiuda Desk starts with a sign-in." present (EN). */
    const designed = isPl
      ? ["Logowanie do Etiudy Desk", "Logowanie kontem służbowym lub osobistym daje dostęp do jego licencji albo rozpoczyna 14-dniowy okres próbny.",
         "Jedna osoba, najwyżej na trzech komputerach.", "Co daje logowanie", "Zaloguj się kontem Microsoft", "Zaloguj się kontem Google", "Konto służbowe, szkolne lub osobiste."].every(s => res.txt.includes(s))
         && !res.txt.includes("Nie teraz") && !res.rawTxt.includes("Co się stanie")
      : res.txt.includes("Sign in to Etiuda Desk") && res.txt.includes("What signing in does") && !res.txt.includes("Not now")
        && !res.txt.includes("Etiuda Desk starts with a sign-in.");
    const copyOld = isPl
      ? ["Etiuda Desk zaczyna się od zalogowania.", "W przeglądarce otwiera się strona logowania",
         "Tam wybiera się konto", "Etiuda Desk sama przechodzi dalej", "Bez klucza licencji do pilnowania",
         "Logowanie",
         "To stanowisko loguje się kontem Microsoft lub Google, aby zajmować miejsce w licencji. Logowanie jest sprawdzane na etiuda.dev. Imię, nazwisko, adres e-mail i zdjęcie z tego konta widzą właściciel i administratorzy licencji oraz lider zespołu, do którego konto należy lub prosi o przyjęcie. Pozostali liderzy i osoby z tego samego zespołu widzą tylko imię i nazwisko."].every(s => res.txt.includes(s))
         && res.rawTxt.includes("Co się stanie")
         && ["Logowanie do Etiudy", "Nie teraz",
           "Stanowisko otworzy się bez zmian, a przycisk Zaloguj się zostaje na pasku u góry na później.",
           "Etiuda do użytku prywatnego, poza pracą, nie wymaga logowania."].every(s => !res.txt.includes(s))
      : res.txt.includes("Etiuda Desk starts with a sign-in.") && !res.txt.includes("Not now")
        && !res.txt.includes("Etiuda for personal use, outside work, needs no sign-in.");
    check(designed && !copyOld && res.theme === cfg.desk.eTheme && !res.overflowX && !res.skipVisible && res.h1C !== res.bgC,
      "fs3b theme/lang/viewport clean (" + label + ")");
    await ctx.close();
  }

  /* fs3c: Keyboard Tab cycles inside screen across provider controls without skip; Escape does not lower door; seated view lowers door */
  {
    const { ctx, page } = await launchDeskPage(browser, {
      signin: DOOR_VIEW()
    });
    await sleep(400);
    const seenIds = [];
    for (let k = 0; k < 4; k++) {
      await page.keyboard.press("Tab");
      const info = await page.evaluate(() => {
        const a = document.activeElement;
        return {
          inScr: !!(a && a.closest && a.closest("#firstSignin")),
          tag: a ? a.tagName : "",
          prov: a && a.dataset ? a.dataset.eProvider || "" : "",
          id: a ? a.id || "" : "",
          text: a ? (a.innerText || "").trim() : ""
        };
      });
      seenIds.push(info.prov || info.id || info.text);
      if (!info.inScr) { seenIds.push("OUTSIDE"); break; }
    }
    const reachedAll = seenIds.includes("microsoft") && seenIds.includes("google") && !seenIds.includes("firstSigninSkip") && !seenIds.includes("OUTSIDE");
    await page.keyboard.press("Escape");
    await sleep(800);
    const afterEsc = await page.evaluate(() => ({
      stillOpen: document.body.classList.contains("e-first-signin"),
      tourHidden: !(document.getElementById("tourRoot") && document.getElementById("tourRoot").classList.contains("on"))
    }));
    await page.evaluate(v => {
      window.__signinState = v;
      window.__signinCbs.forEach(fn => fn(window.__signinState));
    }, SEATED_VIEW());
    await sleep(1500);
    const afterSeat = await page.evaluate(() => ({
      closed: !document.body.classList.contains("e-first-signin"),
      tourOn: !!(document.getElementById("tourRoot") && document.getElementById("tourRoot").classList.contains("on"))
    }));
    check(reachedAll && afterEsc.stillOpen && afterEsc.tourHidden && afterSeat.closed && afterSeat.tourOn,
      "fs3c Tab cycles inside screen without skip, Escape leaves door standing, and a seated view lowers it to start tour");
    await ctx.close();
  }

  /* fs3d: Second boot (reload) on an unseated desk still raises the door; only a seated view lowers it */
  {
    const { ctx, page } = await launchDeskPage(browser, {
      signin: DOOR_VIEW()
    });
    await sleep(400);
    const up1 = await page.evaluate(() => document.body.classList.contains("e-first-signin"));
    const savedDesk = await page.evaluate(() => Object.assign({}, window.__deskStore, { eFirstSigninSeen: "1" }));
    await ctx.close();

    const { ctx: ctx2, page: page2 } = await launchDeskPage(browser, {
      desk: savedDesk,
      signin: DOOR_VIEW()
    });
    await sleep(1600);
    const secondBoot = await page2.evaluate(() => ({
      screenUp: document.body.classList.contains("e-first-signin"),
      tourOn: !!(document.getElementById("tourRoot") && document.getElementById("tourRoot").classList.contains("on"))
    }));
    await page2.evaluate(v => {
      window.__signinState = v;
      window.__signinCbs.forEach(fn => fn(window.__signinState));
    }, SEATED_VIEW());
    await sleep(1500);
    const seatedBoot = await page2.evaluate(() => ({
      screenDown: !document.body.classList.contains("e-first-signin"),
      tourOn: !!(document.getElementById("tourRoot") && document.getElementById("tourRoot").classList.contains("on"))
    }));
    check(up1 && secondBoot.screenUp && !secondBoot.tourOn && seatedBoot.screenDown && seatedBoot.tourOn,
      "fs3d second boot still raises door regardless of eFirstSigninSeen, and a seated view lowers it");
    await ctx2.close();
  }

  /* fs3e: waiting state inside screen; refused state shows refusal with Try again and no Not now; Try again returns to choice; seated view lowers door */
  {
    const { ctx, page } = await launchDeskPage(browser, {
      signin: DOOR_VIEW()
    });
    await sleep(400);
    if (await page.evaluate(() => !!document.querySelector("#firstSignin [data-e-provider='microsoft']"))) {
      await page.click("#firstSignin [data-e-provider='microsoft']");
    }
    await sleep(200);
    const waiting = await page.evaluate(() => {
      const scr = document.getElementById("firstSignin");
      return {
        txt: scr ? scr.innerText : "",
        steps: scr ? scr.querySelectorAll(".fs-right .fs-steps li").length : 0,
        hasCancel: !!(scr && scr.querySelector("[data-signin-act='stop']")),
        hasLink: !!(scr && scr.querySelector(".sgn-link-f")),
        noHeaderPop: !document.getElementById("signinPanel") || document.getElementById("signinPanel").hidden
      };
    });
    check(waiting.txt.includes("Finish signing in in the browser") && waiting.steps === 3 && waiting.hasCancel && waiting.hasLink && waiting.noHeaderPop,
      "fs3e sign-in under way shows the browser's moment inside the screen, its three steps on the right (was: with the waiting bar)");

    await page.evaluate(() => {
      window.__signinState = { offered: ["microsoft", "google"], signedIn: "", works: false, registered: true, online: true, busy: "", said: "unreached" };
      window.__signinCbs.forEach(fn => fn(window.__signinState));
    });
    await sleep(200);
    const refused = await page.evaluate(() => {
      const scr = document.getElementById("firstSignin");
      const provs = scr ? [...scr.querySelectorAll(".fs-right .sgn-p")] : [];
      const skip = document.getElementById("firstSigninSkip");
      return {
        txt: scr ? scr.innerText : "",
        hasAct: provs.length === 2 && provs.every(b => !b.disabled && b.getClientRects().length > 0),
        noTry: !(scr && scr.querySelector("[data-signin-act='choose']")),
        noSkip: !skip && !(scr && scr.innerText.includes("Not now"))
      };
    });
    check(refused.txt.includes("Cannot reach the sign-in service.") && refused.hasAct && refused.noTry && refused.noSkip,
      "fs3e the service not reached says so above both providers' buttons, shown and enabled, with no Try again and no Not now (was: panel message with Try again and no Not now)");

    /* was: a press on Try again; the provider buttons are the retry and already stand. */
    await sleep(150);
    const backToChoice = await page.evaluate(() => !!document.querySelector("#firstSignin [data-e-provider='microsoft']"));
    await page.evaluate(v => {
      window.__signinState = v;
      window.__signinCbs.forEach(fn => fn(window.__signinState));
    }, SEATED_VIEW());
    await sleep(200);
    const lowered = await page.evaluate(() => !document.body.classList.contains("e-first-signin"));
    check(backToChoice && lowered, "fs3e the provider buttons stand ready to try again and a seated view lowers the door (was: Try again returns to provider buttons and a seated view lowers the door)");
    await ctx.close();
  }

  /* fs3g: managed-refused on door shows Try again and no Not now, and lowers only on a seated view */
  {
    const m = { on: true, shared: false, personal: false, provider: "microsoft", tenant: true, closed: false, contact: "IT" };
    const { ctx, page } = await launchDeskPage(browser, {
      signin: DOOR_VIEW({ offered: ["microsoft"], managed: m })
    });
    await sleep(300);
    await page.evaluate(managed => {
      window.__signinState = { offered: ["microsoft"], signedIn: "", works: false, registered: true, online: true, busy: "", said: "signin-notassigned", managed };
      window.__signinCbs.forEach(fn => fn(window.__signinState));
    }, m);
    await sleep(200);
    const mr = await page.evaluate(() => {
      const scr = document.getElementById("firstSignin");
      const provs = scr ? [...scr.querySelectorAll(".fs-right .sgn-p")] : [];
      const act = provs.length === 1 && provs[0].dataset.eProvider === "microsoft" && !provs[0].disabled ? provs[0] : null;
      const skip = document.getElementById("firstSigninSkip");
      return {
        moment: scr && scr.querySelector(".door-off") ? scr.innerText : "",
        hasAct: !!act,
        noSkip: !skip && !(scr && scr.innerText.includes("Not now")),
        stillOpen: document.body.classList.contains("e-first-signin")
      };
    });
    await page.evaluate(v => {
      window.__signinState = v;
      window.__signinCbs.forEach(fn => fn(window.__signinState));
    }, SEATED_VIEW({ offered: ["microsoft"], managed: m }));
    await sleep(150);
    const closed = await page.evaluate(() => !document.body.classList.contains("e-first-signin"));
    check(mr.moment.includes("Your organisation has not assigned this account an Etiuda role, so it cannot sign in here. To ask for access: IT.") && mr.hasAct && mr.noSkip && mr.stillOpen && closed,
      "fs3g managed-refused says the role is not assigned and whom to ask above the one pinned button, with no Not now, and lowers only when seated (was: Your organisation has not given this account access to Etiuda., Try again)");
    await ctx.close();
  }

  /* fs3h: stranded arriving while door is open shows stranded notice with no Continue bypass; seated view lowers door */
  {
    const { ctx, page } = await launchDeskPage(browser, {
      signin: DOOR_VIEW({ offered: ["microsoft"] })
    });
    await sleep(300);
    await page.evaluate(() => {
      window.__signinState = { offered: ["microsoft"], signedIn: "", works: false, registered: true, online: true, managed: { on: true, stranded: true } };
      window.__signinCbs.forEach(fn => fn(window.__signinState));
    });
    await sleep(200);
    const st = await page.evaluate(() => {
      const scr = document.getElementById("firstSignin");
      const skip = document.getElementById("firstSigninSkip");
      return {
        txt: scr ? scr.innerText : "",
        noSkip: !skip && !(scr && scr.innerText.includes("Continue")),
        stillOpen: document.body.classList.contains("e-first-signin")
      };
    });
    await page.evaluate(v => {
      window.__signinState = v;
      window.__signinCbs.forEach(fn => fn(window.__signinState));
    }, SEATED_VIEW({ offered: ["microsoft"] }));
    await sleep(150);
    const closed = await page.evaluate(() => !document.body.classList.contains("e-first-signin"));
    check(st.txt.includes("This computer's profile did not keep this desk's key.") && st.noSkip && st.stillOpen && closed,
      "fs3h stranded on door shows notice with no Continue bypass and lowers only when seated");
    await ctx.close();
  }

  /* fs3f: signedIn with works false keeps door up; seated view (works true) closes screen, starts tour, leaves tour name empty */
  {
    const { ctx, page } = await launchDeskPage(browser, {
      signin: DOOR_VIEW()
    });
    await sleep(400);
    await page.evaluate(() => {
      window.__signinState = {
        offered: ["microsoft", "google"], signedIn: "microsoft",
        code: "7K3MQ9TV2XRBHN4W", seat: "none", works: false, registered: true, online: true, at: Date.now(), reached: true
      };
      window.__signinCbs.forEach(fn => fn(window.__signinState));
    });
    await sleep(300);
    const stayed = await page.evaluate(() => document.body.classList.contains("e-first-signin"));
    await page.evaluate(v => {
      window.__signinState = v;
      window.__signinCbs.forEach(fn => fn(window.__signinState));
    }, SEATED_VIEW());
    await sleep(1600);
    const res = await page.evaluate(() => {
      const tour = document.getElementById("tourRoot");
      const inp = document.getElementById("tourName");
      const headerPop = document.getElementById("signinPanel");
      return {
        screenClosed: !document.body.classList.contains("e-first-signin"),
        headerPopClosed: !headerPop || headerPop.hidden,
        tourStarted: !!tour && !tour.hidden && tour.classList.contains("on"),
        nameEmpty: !!inp && inp.value === ""
      };
    });
    check(stayed && res.screenClosed && res.headerPopClosed && res.tourStarted && res.nameEmpty,
      "fs3f signedIn without seat keeps door up; seated view closes door without popping header panel and leaves tour name empty");
    await ctx.close();
  }

  /* Part 5: a running desk that stops working. The shell says the store before the sign-in as it signs out (shell/main.js signinLeave),
     so Settings, where Sign out is, reads the stopped view before the sign-in's own word comes. */
  const atSettings = await workingDesk(browser, ENGINE_URL, "settings");
  const bySettings = await stopsHeard(atSettings.page, ["store", "signin"]);
  await atSettings.page.keyboard.press("Escape");
  const pageKept = await atSettings.page.evaluate(() => (document.querySelector("#screenHost .sx-sec.on") || {}).textContent || "");
  check(bySettings.up && pageKept.trim() === "Account" && bySettings.over.length === 0 && bySettings.inDoor && bySettings.pickerShut === 1 && bySettings.settingsUnder,
    "fs5a signed out in Settings, which hears of it first: the sign-in screen stands at once over Settings, holds the keyboard and puts the quick replies away, and Escape on it turns no page of Settings underneath (" + JSON.stringify([bySettings, pageKept]) + ")");
  await atSettings.ctx.close();

  const atPainter = await workingDesk(browser, ENGINE_URL, "settings");
  const byPainter = await stopsHeard(atPainter.page, ["store"]);
  check(byPainter.up && byPainter.over.length === 0 && byPainter.inDoor,
    "fs5b a stop that only a repaint has read raises the sign-in screen all the same (" + JSON.stringify(byPainter) + ")");
  await atPainter.ctx.close();

  const atEditor = await workingDesk(browser, ENGINE_URL, "editor");
  const byEditor = await stopsHeard(atEditor.page, ["store", "signin"]);
  await atEditor.page.keyboard.type("Q");
  const kept = await signsBackIn(atEditor.page);
  check(byEditor.up && byEditor.over.join() === "eProxyAsk" && byEditor.banner
    && kept.down && kept.typed === "ZZZ" && kept.front && kept.under === 0,
    "fs5c an editor with typing in it waits under the sign-in screen, out of sight and of the keyboard's reach, with only the proxy's question left standing, and is in front again with its typing once signed in ("
      + JSON.stringify([byEditor, kept]) + ")");
  await atEditor.ctx.close();

  const atMenu = await workingDesk(browser, ENGINE_URL, "menu");
  const byMenu = await stopsHeard(atMenu.page, ["signin"]);
  check(byMenu.up && byMenu.over.length === 0 && byMenu.inDoor, "fs5d a card's open menu does not stand over the sign-in screen (" + JSON.stringify(byMenu) + ")");
  await atMenu.ctx.close();

  /* Part 6: the questions standing over the sign-in screen. */
  for (const [key, label] of [
    ["closing", "fs6a the window's closing asked before the desk stopped stands over the sign-in screen, and a press answers it, asked again or not"],
    ["recording", "fs6b a shortcut being recorded as the desk stops does not take the sign-in screen's first key"],
    ["proxyStart", "fs6c at a signed-out start each of two proxy questions takes the keyboard, letters, Tab and Enter, and the sign-in screen has it back"],
    ["proxyRunning", "fs6d a proxy question standing as the screen rises over a running desk takes the keyboard, Tab stays within it and Escape answers it"],
    ["closingKeys", "fs6e the window's closing is answered by the keyboard over the sign-in screen, by Tab, Enter and Escape"],
    ["again", "fs6h Sign in again on the sign-in screen draws the choice of accounts, and Cancel there goes back"],
    ["joining", "fs6f an invitation's Join pressed on the sign-in screen is confirmed or left by the keyboard alone"],
    ["rescue", "fs6g the start's rescue notice over the sign-in screen is reached by Tab and put away by Enter"]]) {
    const bad = await ASKS[key](ENGINE_URL).catch(e => "threw " + e.message);
    check(bad === "", label + (bad ? ": " + bad : ""));
  }

  /* Part 7: the next person on the desk. */
  for (const [label, how, want] of [
    ["fs7a another account signing in finds nothing of the last person's editor and conversations, and the sign-in screen stands until they have gone", { address: "second@example.invalid" }, r => r.none && !r.lowered],
    ["fs7b so does an account of the other provider under the same address", { address: "first@example.invalid", view: SEATED_VIEW({ signedIn: "google" }) }, r => r.none && !r.lowered],
    ["fs7c so does another account seated with no stop in between", { stop: null, address: "second@example.invalid" }, r => r.none],
    ["fs7d an account that gives neither address nor name is not taken for the one that signed out", { before: "" }, r => r.none && !r.lowered],
    ["fs7e the same account signing in again finds its editor, its conversation and the closed one", { address: "First@example.invalid" }, r => r.all],
    ["fs7f a seat that lapsed and came back leaves them where they were, with no address to tell by", { before: "", out: false, stop: DOOR_VIEW({ signedIn: "microsoft", seat: "lapsed" }) }, r => r.all],
    ["fs7g nor does another account after the desk was quit signed out and started again, and whose it was is kept in no readable form", { restart: true, address: "second@example.invalid" }, r => r.none && !r.lowered && !r.readable],
    ["fs7h the same account after such a start finds its conversation, its editor's typing and its Quick facts draft", { restart: true, address: "first@example.invalid" }, r => !r.again && r.open && r.editor && r.facts && !r.readable],
    ["fs7i nor does another account of the same provider and display name, the second giving no address, told apart as the shell tells them", { name: "Ann Lee", address: "", first: SEATED_VIEW({ who: "a".repeat(32) }), view: SEATED_VIEW({ who: "b".repeat(32) }) }, r => r.none && !r.lowered]]) {
    const r = await nextPerson(ENGINE_URL, how).catch(e => ({ threw: e.message }));
    check(want(r) === true, label + " (" + JSON.stringify(r) + ")");
  }

  for (const [changed, label] of [
    [false, "fs7j the page's session carries an editor's typing and a Quick facts draft, and handed back at a load it reopens the editor on that reply with the typing and resumes the draft"],
    [true, "fs7k with the reply saved with other words in between, the editor given back keeps the typing and says the reply changed elsewhere"]]) {
    const r = await typedBack(ENGINE_URL, changed).catch(e => ({ threw: e.message }));
    check(r.carried === true && r.saved === true && r.editor === true && r.facts === true && r.elsewhere === changed, label + " (" + JSON.stringify(r) + ")");
  }
  {
    const r = await typedBack(ENGINE_URL, false, true).catch(e => ({ threw: e.message }));
    check(r.carried === true && r.editor === true && r.facts === true && r.elsewhere === false,
      "fs7l a category editor's typing and a Quick facts draft, handed back at a load, both return: the editor on that category (" + JSON.stringify(r) + ")");
  }

  for (const [kind, label] of [["category", "fs7m a category's picked icon and colour are unsaved typing: counted, clean when picked back, given back marked by each Undo and at a load, and written by Save"],
    ["reply", "fs7n a reply's picked parent category is unsaved typing in the same ways"]]) {
    const r = await picksKept(ENGINE_URL, kind).catch(e => ({ threw: e.message }));
    check(!!r.roads && r.lost.length === 0 && r.back.length === 0 && Object.values(r.roads).every(Boolean) && r.loaded === true && r.saved === true,
      label + " (" + JSON.stringify(r) + ")");
  }

  for (const [how, label] of [
    ["stop", "fs8b a copy counted just before the desk stops is on the desk before the sign-in screen rises"],
    ["cards", "fs8c a copy counted and not yet written when another account takes the desk is written nowhere, nor is anything else of the last person's"],
    ["catalog", "fs8d nor where the last person's catalog goes with them"]]) {
    const r = await countPending(ENGINE_URL, how).catch(e => ({ threw: e.message }));
    check(r.clean === true, label + " (" + JSON.stringify(r) + ")");
  }

  /* Whether the next person finds something of the last one's on a page built without one tagged line. */
  const personRed = async (lab, mod, tag, how) => {
    const at = path.join(lab, tag + ".html");
    if (await buildLiftedHtml(mod, tag, at) < 0) return false;
    const r = await nextPerson("file:///" + at.replace(/\\/g, "/"), how);
    if (process.env.FS_SAY) console.log("       " + tag + ": " + JSON.stringify(r));
    return !r.none || r.lowered;
  };
  /* Whether a question's scene goes wrong on a page built without one tagged line. */
  const asksRed = async (lab, mod, tag, key) => {
    const at = path.join(lab, tag + ".html");
    if (await buildLiftedHtml(mod, tag, at) < 0) return false;
    const bad = await ASKS[key]("file:///" + at.replace(/\\/g, "/")).catch(e => "threw " + e.message);
    if (process.env.FS_SAY) console.log("       " + tag + ": " + bad);
    return bad !== "";
  };
  /* Part 4: inline plant proofs (ETIUDA_PLANTS=off skips cleanly with NOT RUN) */
  const plantSpecs = [
    ["fs4a lifting plant:door-due-works causes unseated desk to skip the door", "door-due-works", async lab => {
      const htmlPath = path.join(lab, "due-works.html");
      const plantAt = await buildLiftedHtml("src/modules/signin.js", "door-due-works", htmlPath);
      if (plantAt < 0) return false;
      const { ctx, page } = await launchDeskPage(browser, {
        url: "file:///" + htmlPath.replace(/\\/g, "/"),
        signin: DOOR_VIEW()
      });
      await sleep(1500);
      const skippedDoor = await page.evaluate(() => !document.body.classList.contains("e-first-signin"));
      await ctx.close();
      return skippedDoor === true;
    }],
    ["fs4b lifting plant:first-signin-order causes tour to start while door is open", "first-signin-order", async lab => {
      const htmlPath = path.join(lab, "order.html");
      const plantAt = await buildLiftedHtml("src/modules/tour.js", "first-signin-order", htmlPath);
      if (plantAt < 0) return false;
      const { ctx, page } = await launchDeskPage(browser, {
        url: "file:///" + htmlPath.replace(/\\/g, "/"),
        signin: DOOR_VIEW({ offered: ["microsoft"] })
      });
      await sleep(2200);
      const overlapped = await page.evaluate(() => {
        const tour = document.getElementById("tourRoot");
        return document.body.classList.contains("e-first-signin")
          && !!tour && !tour.hidden && tour.classList.contains("on");
      });
      await ctx.close();
      return overlapped === true;
    }],
    ["fs4c lifting plant:door-close-works lets a signed-in unseated view lower the door", "door-close-works", async lab => {
      const htmlPath = path.join(lab, "close-works.html");
      const plantAt = await buildLiftedHtml("src/modules/signin.js", "door-close-works", htmlPath);
      if (plantAt < 0) return false;
      const { ctx, page } = await launchDeskPage(browser, {
        url: "file:///" + htmlPath.replace(/\\/g, "/"),
        signin: DOOR_VIEW()
      });
      await sleep(400);
      await page.evaluate(() => {
        window.__signinState = { offered: ["microsoft", "google"], signedIn: "microsoft", works: false, registered: true, online: true };
        window.__signinCbs.forEach(fn => fn(window.__signinState));
      });
      await sleep(250);
      const closedEarly = await page.evaluate(() => !document.body.classList.contains("e-first-signin"));
      await ctx.close();
      return closedEarly === true;
    }],
    ["fs4d lifting plant:desk-works causes unseated desk to read as working and skip the door", "desk-works", async lab => {
      const htmlPath = path.join(lab, "desk-works.html");
      const plantAt = await buildLiftedHtml("src/modules/signin.js", "desk-works", htmlPath);
      if (plantAt < 0) return false;
      const { ctx, page } = await launchDeskPage(browser, {
        url: "file:///" + htmlPath.replace(/\\/g, "/"),
        signin: DOOR_VIEW()
      });
      await sleep(500);
      const skippedDoor = await page.evaluate(() => !document.body.classList.contains("e-first-signin"));
      await ctx.close();
      return skippedDoor === true;
    }],
    ["fs4e lifting plant:door-no-escape lets Escape leak through the standing door", "door-no-escape", async lab => {
      const htmlPath = path.join(lab, "no-escape.html");
      const plantAt = await buildLiftedHtml("src/modules/keydown.js", "door-no-escape", htmlPath);
      if (plantAt < 0) return false;
      const { ctx, page } = await launchDeskPage(browser, {
        url: "file:///" + htmlPath.replace(/\\/g, "/"),
        signin: DOOR_VIEW()
      });
      await sleep(400);
      const leaked = await page.evaluate(() => {
        const el = document.getElementById("intent");
        if (el) el.value = "typed";
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
        return el ? el.value === "" : false;
      });
      await ctx.close();
      return leaked === true;
    }],
    ["fs4f lifting plant:door-due-read raises door even with no host view read", "door-due-read", async lab => {
      const htmlPath = path.join(lab, "due-read.html");
      const plantAt = await buildLiftedHtml("src/modules/signin.js", "door-due-read", htmlPath);
      if (plantAt < 0) return false;
      const ctx = await browser.createBrowserContext();
      const page = await ctx.newPage();
      await page.setViewport({ width: 1280, height: 860, deviceScaleFactor: 1 });
      await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
      await page.goto("file:///" + htmlPath.replace(/\\/g, "/"), { waitUntil: "domcontentloaded" });
      await sleep(500);
      const opened = await page.evaluate(() => document.body.classList.contains("e-first-signin"));
      await ctx.close();
      return opened === true;
    }],
    ["fs4g lifting plant:door-any-reader leaves a stop that only a repaint has read without the sign-in screen", "door-any-reader", async lab => {
      const htmlPath = path.join(lab, "any-reader.html");
      if (await buildLiftedHtml("src/modules/signin.js", "door-any-reader", htmlPath) < 0) return false;
      const d = await workingDesk(browser, "file:///" + htmlPath.replace(/\\/g, "/"), "settings");
      const r = await stopsHeard(d.page, ["store"]);
      await d.ctx.close();
      return r.up === false;
    }],
    ["fs4j lifting plant:door-over-section lets Escape on the sign-in screen turn the page of Settings underneath", "door-over-section", async lab => {
      const htmlPath = path.join(lab, "over-section.html");
      if (await buildLiftedHtml("src/modules/settings.js", "door-over-section", htmlPath) < 0) return false;
      const d = await workingDesk(browser, "file:///" + htmlPath.replace(/\\/g, "/"), "settings");
      const r = await stopsHeard(d.page, ["store", "signin"]);
      await d.page.keyboard.press("Escape");
      const on = await d.page.evaluate(() => (document.querySelector("#screenHost .sx-sec.on") || {}).textContent || "");
      await d.ctx.close();
      return r.up === true && on.trim() !== "Account";
    }],
    ["fs4h lifting plant:door-cover leaves an open editor over the sign-in screen", "door-cover", async lab => {
      const htmlPath = path.join(lab, "cover.html");
      if (await buildLiftedHtml("src/modules/signin.js", "door-cover", htmlPath) < 0) return false;
      const d = await workingDesk(browser, "file:///" + htmlPath.replace(/\\/g, "/"), "editor");
      const r = await stopsHeard(d.page, ["store", "signin"]);
      await d.ctx.close();
      return r.up === true && r.over.includes("modal");
    }],
    ["fs4i lifting plant:door-at-once makes the sign-in screen wait out the opening's time limit", "door-at-once", async lab => {
      const htmlPath = path.join(lab, "at-once.html");
      if (await buildLiftedHtml("src/modules/signin.js", "door-at-once", htmlPath) < 0) return false;
      const d = await workingDesk(browser, "file:///" + htmlPath.replace(/\\/g, "/"), "settings");
      const r = await stopsHeard(d.page, ["store", "signin"]);
      await d.ctx.close();
      return r.up === false;
    }],
    ["fs4k lifting plant:door-ask-typed holds back every letter typed in a question over the sign-in screen", "door-ask-typed", lab => asksRed(lab, "src/modules/keydown.js", "door-ask-typed", "proxyStart")],
    ["fs4l lifting plant:door-ask-keys sends Tab in a question over the sign-in screen to the screen", "door-ask-keys", lab => asksRed(lab, "src/modules/keydown.js", "door-ask-keys", "closingKeys")],
    ["fs4m lifting plant:door-ask-reached leaves the rescue notice out of the keyboard's reach", "door-ask-reached", lab => asksRed(lab, "src/modules/keydown.js", "door-ask-reached", "rescue")],
    ["fs4n lifting plant:door-ask-first lets the rising screen take the keyboard from a question", "door-ask-first", lab => asksRed(lab, "src/modules/signin.js", "door-ask-first", "proxyRunning")],
    ["fs4o lifting plant:door-keys-back leaves nothing holding the keyboard once a question closes", "door-keys-back", lab => asksRed(lab, "src/modules/signin.js", "door-keys-back", "joining")],
    ["fs4p lifting plant:door-stops-capture lets the recording take the sign-in screen's first key", "door-stops-capture", lab => asksRed(lab, "src/modules/signin.js", "door-stops-capture", "recording")],
    ["fs4q lifting plant:proxy-ask-not-typing leaves the second proxy question without the keyboard", "proxy-ask-not-typing", lab => asksRed(lab, "src/modules/proxy-ask.js", "proxy-ask-not-typing", "proxyStart")],
    ["fs4r lifting plant:door-undo-under brings an Undo up over the sign-in screen as the window is kept", "door-undo-under", lab => asksRed(lab, "src/modules/signin.js", "door-undo-under", "closingKeys")],
    ["fs4s lifting plant:another-person shows the next account the last one's editor and conversation", "another-person", lab => personRed(lab, "src/modules/signin.js", "another-person", { address: "second@example.invalid" })],
    ["fs4t lifting plant:person-at-boot takes the first account to sign in after a stop for the one before", "person-at-boot", lab => personRed(lab, "src/modules/signin.js", "person-at-boot", { address: "second@example.invalid" })],
    ["fs4u lifting plant:another-leaving lowers the sign-in screen over the last person's editor before the page has gone", "another-leaving", lab => personRed(lab, "src/modules/signin.js", "another-leaving", { address: "second@example.invalid" })],
    ["fs4v lifting plant:another-drops-conversations hands the next account the last one's conversation", "another-drops-conversations", lab => personRed(lab, "src/modules/restart.js", "another-drops-conversations", { address: "second@example.invalid" })],
    ["fs4w lifting plant:person-across-start shows the next account the conversation a quit kept for the last one", "person-across-start", lab => personRed(lab, "src/modules/signin.js", "person-across-start", { restart: true, address: "second@example.invalid" })],
    ["fs4y lifting plant:stop-counts-first leaves a copy counted just before a stop off the desk", "stop-counts-first", async lab => {
      const at = path.join(lab, "stop-counts-first.html");
      if (await buildLiftedHtml("src/modules/storage.js", "stop-counts-first", at) < 0) return false;
      return !(await countPending("file:///" + at.replace(/\\/g, "/"), "stop")).clean;
    }],
    ["fs4z lifting plant:handed-over-silent writes the last person's work to the next one's desk", "handed-over-silent", async lab => {
      const at = path.join(lab, "handed-over-silent.html");
      if (await buildLiftedHtml("src/modules/restart.js", "handed-over-silent", at) < 0) return false;
      const r = await countPending("file:///" + at.replace(/\\/g, "/"), "cards");
      if (process.env.FS_SAY) console.log("       handed-over-silent: " + JSON.stringify(r));
      return !r.clean;
    }]
  ];

  const plantLab = PLANTS_OFF ? "" : fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-first-signin-plant-"));
  try {
    for (const [label, tag, run] of plantSpecs) {
      if (PLANTS_OFF) notRun(label + " (ETIUDA_PLANTS=off)");
      else check(await run(plantLab), label);
    }
  } finally {
    if (plantLab) try { fs.rmSync(plantLab, { recursive: true, force: true }); } catch (_) {}
  }
} finally {
  await browser.close();
}

console.log("#counts checks=" + asserted + " skipped=" + skipped + " failed=" + failed + " expected=" + EXPECTED);
if (asserted + skipped < EXPECTED) {
  console.log("SUITE DID NOT COMPLETE: " + (asserted + skipped) + " of " + EXPECTED + " checks ran");
  process.exit(78);
}
console.log("\n" + asserted + " checks, " + failed + " failed");
process.exit(Math.min(63, failed));
