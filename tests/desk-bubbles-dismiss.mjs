/* THE DESK'S BUBBLES GET OUT OF THE WAY: the card margin's warning bubble goes on a press elsewhere, and a bubble hung from a
 * control goes when the person leaves what it is about.
 *
 *   node tests/desk-bubbles-dismiss.mjs      exit code is the number of failed checks, capped at 63
 *   ETIUDA_PLANTS=off node ...               the plant proofs are NOT RUN
 *
 * Headless Chrome on the built page and the shipped sample catalog, real presses. Each plant lifts one marked line of one module (or
 * puts one anchor back as it was) and builds the page again; the check it belongs to goes red.
 *   m1  a press on another field puts the margin's bubble away
 *   m2  the wave under each marked word, the quiet line and the box's description stay
 *   m3  F8 brings the findings back with their count
 *   m4  a press in the bubble, and on its buttons, keeps it
 *   m5  the caret back on a marked word brings it back; on an unmarked place it does not
 *   m6  the window losing the focus puts it away, the findings kept
 *   m7  typing on in the same box brings it back after the pause
 *   h1  a bubble from a card's button goes when a screen comes in front, and when the card leaves the list
 *   h2  a bubble from a Library or Maintenance control goes when another screen comes in front
 *   h3  the questions the window itself holds stay: Close Etiuda Desk?, the proxy's sign-in, the reset the shell waits on (which
 *       hangs from the Menu once Maintenance is gone)
 *   h4  every caller of hangBubble either leaves with its view or is one of the named window-level ones
 * No content: the words are invented here.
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
const EXPECTED = 16 + 12;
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

const filterOf = relMod => new RegExp(relMod.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\//g, "[\\\\/]") + "$");
/* The engine built again with one module's text changed by `edit`; false where the edit found nothing to change. */
async function buildEdited(relMod, edit, outPath) {
  const text = fs.readFileSync(path.join(ROOT, relMod), "utf8");
  const changed = edit(text);
  if (changed === null || changed === text) return false;
  const built = await esbuild.build({
    ...OPTIONS,
    entryPoints: [path.join(ROOT, "src", "main.js")],
    plugins: [{ name: "edit-" + path.basename(outPath), setup(b) { b.onLoad({ filter: filterOf(relMod) }, () => ({ contents: changed, loader: "js" })); } }]
  });
  const js = built.outputFiles[0].text.split('"@E_BUILT@"').join('"2026-11-26"').split('"@EULA_EN@"').join('""').split('"@EULA_PL@"').join('""');
  fs.writeFileSync(outPath, fs.readFileSync(path.join(ROOT, "src", "template.html"), "utf8").replace("/*@APP*/\n", () => js), "utf8");
  return true;
}
/* Lifting a marked line, or putting one anchor (found exactly once) back as it was. */
const lift = tag => text => {
  const lines = text.split("\n"), whole = new RegExp("plant:" + tag + "(?![A-Za-z0-9_-])");
  const at = lines.findIndex(l => whole.test(l));
  if (at < 0) return null;
  lines.splice(at, 1);
  return lines.join("\n");
};
const swap = (anchor, put) => text => (text.split(anchor).length === 2 ? text.split(anchor).join(put) : null);

const SAMPLE = JSON.parse(fs.readFileSync(path.join(E.ROOT, "shell", "sample-catalog.ec"), "utf8"));
/* A desk page with the sample catalog taken, still and with motion reduced (a bubble put away is gone at once), and a host that offers
   Reword. */
async function deskPage(browser, url) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: 1280, height: 860, deviceScaleFactor: 1 });
  await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  await page.evaluateOnNewDocument(() => {
    let desk = { eTourDone_v3: "1", eTourInvite_v3: "1", eFirstSigninSeen: "1", eAgent: "Bench Agent", eNameAsked: "1", eTheme: "light", eUiLang: "en", eStill: "1", eRail: "1" };
    window.E_HOST = {
      deskRead: () => JSON.stringify(desk), deskSave: t => { desk = JSON.parse(t); return true; }, deskWrite: t => { desk = JSON.parse(t); return Promise.resolve(true); },
      deskPatch: (t, now) => { const p = JSON.parse(t); Object.keys(p).forEach(k => { if (p[k] === null) delete desk[k]; else desk[k] = p[k]; }); return now ? true : Promise.resolve(true); },
      onDeskSynced: () => {},
      aiState: () => ({ model: false, org: true, reword: "model.example" }),
      reword: () => new Promise(() => {})
    };
  });
  await seatPage(page);
  await E.seedCatalog(page, SAMPLE);
  await page.goto(url || ENGINE_URL, { waitUntil: "load", timeout: 60000 });
  await page.waitForFunction(() => !!document.getElementById("ecYes") || document.querySelectorAll("#list .card").length > 0, { timeout: 30000 });
  if (await page.$("#ecYes")) { await page.click("#ecYes"); await page.waitForNavigation({ waitUntil: "load", timeout: 15000 }).catch(() => null); }
  await page.waitForFunction(() => document.querySelectorAll("#list .card").length > 0 && !document.getElementById("ecYes") && !document.querySelector(".e-launch-veil"), { timeout: 30000 });
  await page.evaluate(() => document.documentElement.classList.add("e-still"));
  return { ctx, page };
}

/* ---- the margin ------------------------------------------------------------------------------------------------------------------- */
const MARGIN_TEXT = "Dear {PAXX}, and {GRET}.";
const marginRead = page => page.evaluate(() => {
  const ta = [...document.querySelectorAll('#modalCard textarea[id^="me_body_"]')].find(x => x.closest(".lang-pane.on"));
  const b = document.querySelector(".bub.e-margin");
  return {
    bub: !!b, head: b ? (b.querySelector("h3") || b).textContent : "", at: b && b.querySelector(".e-margin-at") ? b.querySelector(".e-margin-at").textContent : "",
    said: b ? b.textContent : "", waves: ta.nextElementSibling.querySelectorAll(".me-bad").length,
    desc: ta.getAttribute("aria-description") || "", live: document.getElementById("eSay").textContent
  };
});
const rectOf = (page, sel) => page.evaluate(sel => {
  const e = document.querySelector(sel), r = e.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, l: r.left, t: r.top };
}, sel);
/* A step that fails (a plant has taken the thing it reaches for) leaves its answer blank and says so, and the later steps still run. */
const BLANK = { bub: false, head: "", at: "", said: "", waves: 0, desc: "", live: "" };
const stepOf = out => async fn => { try { await fn(); } catch (e) { (out.errors = out.errors || []).push(String(e && e.message || e).slice(0, 90)); } };
const marginRun = async url => {
  const { ctx, page } = await deskPage(browser, url);
  const out = { shown: BLANK, away: BLANK, f8: BLANK, inside: BLANK, leave: BLANK, caretNone: BLANK, caretWord: BLANK, blur: BLANK, typed: BLANK };
  const step = stepOf(out);
  const first = await page.evaluate(() => document.querySelector("#list .card[data-id]").dataset.id);
  await page.evaluate(id => openCardEditor(id), first);
  await page.waitForFunction(() => !!document.getElementById("meSave"), { timeout: 10000 });
  await sleep(300);
  const type = text => page.evaluate(text => {
    const ta = [...document.querySelectorAll('#modalCard textarea[id^="me_body_"]')].find(x => x.closest(".lang-pane.on"));
    ta.focus(); ta.value = text; ta.setSelectionRange(text.length, text.length); ta.dispatchEvent(new Event("input", { bubbles: true }));
  }, text);
  const press = async sel => { const p = await rectOf(page, sel); await page.mouse.click(p.x, p.y); await sleep(250); };
  const word = () => page.evaluate(() => {
    const ta = [...document.querySelectorAll('#modalCard textarea[id^="me_body_"]')].find(x => x.closest(".lang-pane.on"));
    const sp = ta.nextElementSibling.querySelector(".me-bad"), r = sp.getClientRects()[0], t = ta.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, startX: t.left + 14, startY: r.top + r.height / 2 };
  });
  await type(MARGIN_TEXT);
  await sleep(1500);
  out.shown = await marginRead(page);
  await step(() => press("#me_t_en"));
  out.away = await marginRead(page);
  /* F8 from the box */
  await page.evaluate(() => [...document.querySelectorAll('#modalCard textarea[id^="me_body_"]')].find(x => x.closest(".lang-pane.on")).focus());
  await page.keyboard.press("F8");
  await sleep(300);
  out.f8 = await marginRead(page);
  /* a press in the bubble, then on its Leave it as it is */
  await step(() => press(".bub.e-margin h3"));
  out.inside = await marginRead(page);
  await step(() => press('.bub.e-margin button[data-act="leave"]'));
  out.leave = await marginRead(page);
  /* F8 again, then away, then the caret on a place with no finding and on a marked word */
  await page.keyboard.press("F8");
  await sleep(300);
  await step(() => press("#me_t_en"));
  await step(async () => { const w = await word(); await page.mouse.click(w.startX, w.startY); await sleep(300); });
  out.caretNone = await marginRead(page);
  await step(() => press("#me_t_en"));
  await step(async () => { const w = await word(); await page.mouse.click(w.x, w.y); await sleep(300); });
  out.caretWord = await marginRead(page);
  /* the window losing the focus */
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await sleep(250);
  out.blur = await marginRead(page);
  /* typing on in the same box: the bubble is back after the pause */
  await type(MARGIN_TEXT + " More");
  await sleep(1500);
  out.typed = await marginRead(page);
  await ctx.close();
  return out;
};
const m1 = r => r.shown.bub && !r.away.bub;
const m2 = r => r.shown.waves === 2 && r.away.waves === 2 && /Finding:/.test(r.away.desc) && r.away.live.length > 0 && /Finding:/.test(r.shown.desc);
const m3 = r => r.f8.bub && /^1 of 3 /.test(r.f8.at);
const m4 = r => r.inside.bub && r.inside.at === r.f8.at && r.leave.bub && /Still to answer: 2/.test(r.leave.said);
const m5 = r => !r.caretNone.bub && r.caretWord.bub && /GREET/.test(r.caretWord.head);
const m6 = r => r.caretWord.bub && !r.blur.bub && r.blur.waves > 0 && r.blur.waves === r.caretWord.waves;
const m7 = r => !r.blur.bub && r.typed.bub && r.typed.waves === r.blur.waves;

/* ---- the hung bubbles ------------------------------------------------------------------------------------------------------------- */
const here = (page, sel) => page.evaluate(sel => !!document.querySelector(sel), sel);
const hangRun = async url => {
  const { ctx, page } = await deskPage(browser, url);
  const out = { unfinished: { stays: false }, invHeld: null };
  const step = stepOf(out);
  const first = await page.evaluate(() => document.querySelector("#list .card[data-id]").dataset.id);
  const card = '#list .card[data-id="' + first + '"]';
  /* h1: Reword's menu from a card, a screen in front; and again with the card gone from the list */
  const rw = () => page.evaluate(card => { document.querySelector(card + ' .cacts [data-act="reword"]').click(); }, card);
  await step(async () => {
    await rw();
    await sleep(500);
    out.rwOpen = await here(page, "#eReword");
    await page.evaluate(() => openSettings());
    await sleep(600);
    out.rwScreen = await here(page, "#eReword");
    await page.evaluate(() => closeScreenTab("settings"));
    await sleep(500);
    out.rwBack = await here(page, "#eReword");
    await rw();
    await sleep(500);
    out.rwAgain = await here(page, "#eReword");
    await page.evaluate(card => document.querySelector(card).remove(), card);
    await sleep(900);
    out.rwCard = await here(page, "#eReword");
  });
  await ctx.close();
  /* h2: screens */
  const s = await deskPage(browser, url);
  const p = s.page, shut = () => p.evaluate(() => { ["settings", "library", "maintenance"].forEach(id => { try { closeScreenTab(id); } catch (e) {} }); });
  const gone = async (id, field) => { await p.evaluate(() => openSettings()); await sleep(600); out[field] = !(await here(p, id)); await shut(); };
  await step(async () => {
    await p.evaluate(() => { const id = document.querySelector("#list .card[data-id]").dataset.id; if (!isFavourite(id)) toggleFavourite(id); openManage(); document.getElementById("mgWipe").click(); });
    await sleep(500);
    out.clearOpen = await here(p, "#eClearAsk");
    await gone("#eClearAsk", "clearGone");
  });
  await step(async () => {
    await p.evaluate(() => { openManage(); const b = document.getElementById("mgImportCatalog"); b.focus(); askLoose(() => {}); });
    await sleep(500);
    out.looseOpen = await here(p, "#eLoose");
    await gone("#eLoose", "looseGone");
  });
  await step(async () => {
    await p.evaluate(() => { openMaintenance(); const s = document.querySelector('.sx-sec[data-mt="storage"]'); if (s) s.click(); document.getElementById("mtReset").click(); });
    await sleep(500);
    out.resetOpen = await here(p, "#eResetAsk");
    await gone("#eResetAsk", "resetGone");
  });
  /* h3: what the window holds stays */
  await step(async () => {
    await p.evaluate(() => {
      document.body.classList.add("e-host");
      document.getElementById("pax").value = "A traveller"; document.getElementById("pax").dispatchEvent(new Event("input", { bubbles: true }));
      askClose(() => {});
      proxyAskTake({ id: 7, host: "proxy.example", port: 8080 });
    });
    await sleep(400);
    await p.evaluate(() => openSettings());
    await sleep(700);
    out.closeStays = await here(p, "#eCloseAsk");
    out.proxyStays = await here(p, "#eProxyAsk");
    await p.evaluate(() => { ["eCloseAsk", "eProxyAsk"].forEach(id => { const e = document.getElementById(id); if (e) e.remove(); }); });
    await shut();
  });
  await step(async () => {
    await p.evaluate(() => openUnfinishedReset({ paths: ["a folder"] }));
    await sleep(500);
    await p.evaluate(() => openSettings());
    await sleep(700);
    out.unfinished = await p.evaluate(() => {
      const b = document.getElementById("eResetAsk"), m = document.getElementById("settingsBtn");
      if (!b || !m) return { stays: false };
      const r = b.getBoundingClientRect(), c = m.getBoundingClientRect();
      return { stays: true, side: b.getAttribute("data-side"), gap: Math.round(Math.min(Math.abs(r.top - c.bottom), Math.abs(c.top - r.bottom))), over: r.left < c.right && r.right > c.left };
    });
  });
  /* h6: an invitation's confirm, its Join pressed in Settings, then another view: it goes as Cancel, the page lets go of the invitation */
  await step(async () => {
    await p.evaluate(() => { try { closeModal(); } catch (e) {} });
    await shut();
    await p.evaluate(() => openSettings());
    await sleep(500);
    await p.evaluate(() => {
      window.__cancelled = 0;
      const btn = document.querySelector("#screenHost .sx-sec");
      openInviteConfirm({ n: 1, lead: "Ada", name: "Bench team", team: "", until: "", origin: btn, fromSel: "", onJoin() {}, onCancel() { window.__cancelled++; } });
    });
    await sleep(500);
    out.invOpen = await here(p, "#eTeamJoin");
    await p.evaluate(() => openManage());
    await sleep(800);
    out.invGone = !(await here(p, "#eTeamJoin"));
    out.invHeld = await p.evaluate(() => ({ mode: inviteHeld().mode, stands: joinStands(), cancelled: window.__cancelled }));
    await p.evaluate(() => paintJoin());
    await sleep(600);
    out.invBack = await here(p, "#eTeamJoin");
  });
  await s.ctx.close();
  return out;
};
const h1 = r => r.rwOpen && !r.rwScreen && !r.rwBack && r.rwAgain;
const h1c = r => r.rwAgain && !r.rwCard;
const h2 = r => r.clearOpen && r.clearGone && r.looseOpen && r.looseGone && r.resetOpen && r.resetGone;
const h6 = r => r.invOpen && r.invGone && !!r.invHeld && r.invHeld.mode === "" && r.invHeld.stands === false && r.invHeld.cancelled === 1 && !r.invBack;
const h3 = r => r.closeStays && r.proxyStays && r.unfinished.stays && r.unfinished.side !== "none" && r.unfinished.gap <= 16 && r.unfinished.over;

/* h4: each call of hangBubble outside its own module, read from the source: it passes `leave`, or it is a window-level one named here. */
const MODS = path.join(ROOT, "src", "modules");
const STAYS = {
  "pack.js": "the notices, hung from the window's own controls",
  "proxy-ask.js": "the proxy's sign-in, a question the shell waits on",
  "signin.js": "the account's bubbles, hung from the account button",
  "tabs.js": "Close Etiuda Desk?, hung from the window's close button",
  "settings.js": "the agent's name note, which closes itself with its section"
};
const callsOf = () => {
  const found = [];
  for (const f of fs.readdirSync(MODS).filter(n => n.endsWith(".js") && n !== "bubble.js")) {
    const text = fs.readFileSync(path.join(MODS, f), "utf8");
    for (const m of text.matchAll(/hangBubble\(/g)) {
      const lineStart = text.lastIndexOf("\n", m.index) + 1;
      if (/^\s*import\b/.test(text.slice(lineStart, m.index))) continue;
      let depth = 0, end = m.index + "hangBubble".length;
      for (; end < text.length; end++) {
        if (text[end] === "(") depth++;
        else if (text[end] === ")" && --depth === 0) break;
      }
      found.push({ file: f, line: text.slice(0, m.index).split("\n").length, leaves: /leave\s*:/.test(text.slice(m.index, end)) });
    }
  }
  return found;
};

let browser = null;
const plantLab = PLANTS_OFF ? "" : fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-bubbles-dismiss-plant-"));
const plants = [];

try {
  browser = await puppeteer.launch({ executablePath: E.browserPath("chrome"), headless: "new", args: ["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage"] });

  const mr = await marginRun("");
  check(m1(mr), "m1 a press on another field puts the margin's warning bubble away", { shown: mr.shown.bub, away: mr.away.bub });
  check(m2(mr), "m2 the wave under each marked word, the quiet line and the box's description stay once it is away", { shown: mr.shown, away: mr.away });
  check(m3(mr), "m3 F8 brings the findings back with their count", mr.f8);
  check(m4(mr), "m4 a press in the bubble, and on its Leave it as it is, keeps it standing", { inside: mr.inside.bub, at: [mr.inside.at, mr.f8.at], leave: mr.leave.said });
  check(m5(mr), "m5 the caret back on a marked word brings the bubble back, and on a place with no finding it does not", { none: mr.caretNone.bub, word: mr.caretWord });
  check(m6(mr), "m6 the window losing the focus puts the bubble away and keeps the findings", { before: mr.caretWord.bub, blur: mr.blur });
  check(m7(mr), "m7 typing on in the same box brings the bubble back after the pause, the findings kept", { blur: mr.blur.bub, typed: mr.typed });

  const hr = await hangRun("");
  check(h1(hr), "h1a Reword's bubble from a card's button goes when a screen comes in front and does not come back with it", hr);
  check(h1c(hr), "h1b and goes when its card leaves the list", { again: hr.rwAgain, afterCard: hr.rwCard });
  check(h2(hr), "h2 Clear local changes?, the catalog load's question and Reset Etiuda Desk? go when another screen comes in front", hr);
  check(h3(hr), "h3 Close Etiuda Desk?, the proxy's sign-in and the reset the shell waits on stay, the last pointing at the Menu once Maintenance is gone", { close: hr.closeStays, proxy: hr.proxyStays, unfinished: hr.unfinished });
  check(h6(hr), "h6 an invitation's confirm goes as Cancel when another view comes in front: the page lets go of the invitation (nothing held, the tour not kept waiting), its Cancel is told, and no confirm comes back with the next paint", { open: hr.invOpen, gone: hr.invGone, held: hr.invHeld, back: hr.invBack });
  const calls = callsOf();
  const unnamed = calls.filter(c => !c.leaves && !STAYS[c.file]);
  const named = Object.keys(STAYS).filter(f => !calls.some(c => c.file === f));
  check(calls.length === 19 && !unnamed.length && !named.length, "h4 every call of hangBubble passes leave or is in a file named window-level here, and each name is a file that calls it", { calls: calls.length, unnamed, named });
  const lines = (f, leaves) => calls.filter(c => c.file === f && c.leaves === leaves).length;
  const teamCalls = [];
  for (const f of fs.readdirSync(MODS).filter(n => n.endsWith(".js"))) {
    const text = fs.readFileSync(path.join(MODS, f), "utf8");
    for (const m of text.matchAll(/openTeamBubble\(\{/g)) {
      let depth = 0, end = m.index + "openTeamBubble".length;
      for (; end < text.length; end++) {
        if (text[end] === "(") depth++;
        else if (text[end] === ")" && --depth === 0) break;
      }
      const call = text.slice(m.index, end);
      teamCalls.push(f + (/leave\s*:/.test(call) ? (/leave\s*:\s*\(\)\s*=>\s*escape\(\)/.test(call) ? "+escape" : "+other") : "-"));
    }
  }
  check(lines("card-share.js", true) === 3 && lines("card-reword.js", true) === 1 && lines("card-flag-desk.js", true) === 1 && lines("catalog-file.js", true) === 1
    && lines("local-memory.js", true) === 1 && lines("catalog-offer.js", true) === 1 && lines("team-join.js", true) === 1 && lines("maintenance.js", true) === 1 && lines("settings.js", true) === 2,
  "h4b the callers that hang from a card, the Library, Maintenance or Settings' sync rows each pass leave", calls.map(c => c.file + ":" + c.line + (c.leaves ? "+" : "-")));
  check(teamCalls.slice().sort().join() === ["catalog-offer.js-", "signin.js-", "team-join.js+escape", "team-join.js-"].join(),
    "h4c openTeamBubble's four users: the sign-in panel, the Private notice and the order notice take its default, the invitation's confirm passes leave as its own Cancel (escape)", teamCalls);
  check(typeof mr.shown.said === "string" && hr.rwOpen === true, "h5 the legs drove the real margin and the real Reword menu: both were standing before anything was done to them");

  /* the plants */
  const run = async (label, rel, edit, runner, judge) => {
    if (PLANTS_OFF) { notRun(label + " (ETIUDA_PLANTS=off)"); return; }
    const out = path.join(plantLab, label.split(" ")[0] + ".html");
    let red = false;
    try {
      if (await buildEdited(rel, edit, out)) red = !judge(await runner("file:///" + out.replace(/\\/g, "/")));
    } catch { red = false; }
    check(red, label);
  };
  await run("p1 lifting plant:margin-away-hides turns m1 red", "src/modules/card-margin.js", lift("margin-away-hides"), marginRun, m1);
  await run("p2 lifting plant:margin-away-inside turns m4 red", "src/modules/card-margin.js", lift("margin-away-inside"), marginRun, m4);
  await run("p3 lifting plant:margin-caret-back turns m5 red", "src/modules/card-margin.js", lift("margin-caret-back"), marginRun, m5);
  await run("p4 a dismissal that also answers every finding as Leave it as it is turns m2 and m3 red", "src/modules/card-margin.js",
    swap("    away=true; /* plant:margin-away-keeps */", "    away=true; findings(box).forEach(f=>{ if(f.kind===\"field\") sil.fields[f.raw]=marginCount(box.ta.value,f.raw); }); paint(box);"), marginRun, r => m2(r) || m3(r));
  await run("p5 lifting plant:bubble-view-left turns h1a red", "src/modules/bubble.js", lift("bubble-view-left"), hangRun, h1);
  await run("p6 lifting plant:bubble-view-left turns h2 red", "src/modules/bubble.js", lift("bubble-view-left"), hangRun, h2);
  await run("p7 lifting plant:bubble-control-lost turns h1b red", "src/modules/bubble.js", lift("bubble-control-lost"), hangRun, h1c);
  await run("p8 Reword's menu hung with no leave turns h1a red", "src/modules/card-reword.js", swap("width:340, leave:closeRewordMenu}", "width:340}"), hangRun, h1);
  await run("p9 the Clear local changes question hung with no leave turns h2 red", "src/modules/local-memory.js", swap(", {leave:()=>dismissNode(el)}", ""), hangRun, h2);
  await run("p10 the catalog load's question hung with no leave turns h2 red", "src/modules/catalog-file.js", swap("hangBubble(el, from, {leave:()=>close()});", "hangBubble(el, from);"), hangRun, h2);
  await run("p11 the reset question that the shell waits on hung to leave turns h3 red", "src/modules/maintenance.js", swap("stay ? {prefer:\"above\"} : {prefer:\"above\", leave:answer}", "{prefer:\"above\", leave:answer}"), hangRun, h3);
  await run("p12 lifting plant:join-leave-cancels (the confirm closing as a bare close) turns h6 red", "src/modules/team-join.js", lift("join-leave-cancels"), hangRun, h6);
} catch (e) {
  check(false, "run crashed: " + (e && e.stack ? e.stack.split("\n").slice(0, 3).join(" | ") : e));
} finally {
  if (plantLab) try { fs.rmSync(plantLab, { recursive: true, force: true }); } catch (_) {}
  if (browser) await browser.close();
}

console.log("#counts checks=" + asserted + " skipped=" + skipped + " failed=" + failed + " expected=" + EXPECTED);
if (asserted + skipped < EXPECTED) {
  console.log("SUITE DID NOT COMPLETE: " + (asserted + skipped) + " of " + EXPECTED + " checks ran");
  process.exit(78);
}
console.log("\n" + asserted + " checks, " + failed + " failed");
process.exit(Math.min(63, failed));
