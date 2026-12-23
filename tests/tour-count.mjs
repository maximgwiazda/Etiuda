/* THE COUNT ON EVERY BUBBLE OF THE TOUR: how many steps have been shown on the way here, of those and the steps to come.
 *
 *   node tests/tour-count.mjs
 *
 * Headless Chrome on the built engine page with the shipped sample catalog; no window opens. The tour is walked as
 * tests/tour-walk.js walks it, then the cases a straight walk cannot reach: a step that stops applying, the detour back
 * to a conversation, Back, a reload, Skip and the Menu's row, and Polish.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const E = require("./engine.js");
const TW = require("./tour-walk.js");
const { seatPage } = require("./seat-page.js");
const puppeteer = require("puppeteer-core");

const EXPECTED = 9;
let fails = 0, checks = 0;
function check(ok, what, detail) {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + what + (ok || detail === undefined ? "" : ": " + JSON.stringify(detail)));
  if (!ok) fails++;
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

const lab = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-tour-count-"));
fs.copyFileSync(E.ENGINE_PATH, path.join(lab, "etiuda.html"));
const URL = "file:///" + path.join(lab, "etiuda.html").replace(/\\/g, "/");
const SAMPLE = fs.readFileSync(path.join(E.ROOT, "shell", "sample-catalog.ec"), "utf8");

const browser = await puppeteer.launch({ executablePath: E.browserPath("chrome"), headless: "new",
  args: ["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage"] });

/** A desk of its own with the sample catalog loaded, the tour opened from the Menu on its first step. */
async function firstRun(lang) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: 1500, height: 950 });
  await seatPage(page);
  await E.seedCatalog(page, SAMPLE);
  await page.evaluateOnNewDocument(l => {
    try {
      if (sessionStorage.getItem("counted")) return;
      sessionStorage.setItem("counted", "1");
      localStorage.setItem("eTourInvite_v3", "1");
      localStorage.setItem("eUiLang", l);
    } catch (e) {}
  }, lang || "en");
  await page.goto(URL, { waitUntil: "load", timeout: 60000 });
  await page.waitForFunction(() => !!document.getElementById("ecYes") || document.querySelectorAll("#list .card").length > 0, { timeout: 30000 });
  if (await page.$("#ecYes")) await page.click("#ecYes");
  await page.waitForFunction(() => document.querySelectorAll("#list .card").length > 0 && !document.getElementById("ecYes")
    && !document.querySelector(".e-launch-veil"), { timeout: 30000, polling: 100 });
  await click(page, "#settingsBtn");
  await sleep(250);
  await click(page, '#settingsMenu [data-act="tour"]');
  await page.waitForFunction(() => sessionStorage.getItem("eTourAt") === "name", { timeout: 30000, polling: 100 });
  await sleep(500);
  return { ctx, page };
}
const read = page => page.evaluate(() => {
  const q = id => document.getElementById(id);
  return { at: sessionStorage.getItem("eTourAt"), title: (q("tourTitle") || {}).textContent || "",
    count: (q("tourCount") || {}).textContent || "", said: (q("tourStepSaid") || {}).textContent || "",
    named: (q("tourCard") || { getAttribute: () => "" }).getAttribute("aria-labelledby") };
});
const numbers = s => { const m = /^(\d+) of (\d+)$/.exec(s || ""); return m ? [Number(m[1]), Number(m[2])] : [0, 0]; };
/** Waits for the bubble to carry the title, then reads it. */
async function stands(page, title) {
  await page.waitForFunction(w => (document.getElementById("tourTitle") || {}).textContent === w, { timeout: 8000, polling: 100 }, title)
    .catch(() => {});
  await sleep(500);
  return read(page);
}
const click = (page, sel) => page.evaluate(s => { const el = document.querySelector(s); if (el) el.click(); return !!el; }, sel);
/** Presses Next until the bubble stands on the step `id`. */
async function nextTo(page, id) {
  for (let i = 0; i < 40; i++) {
    const r = await read(page);
    if (r.at === id) return r;
    await click(page, "#tourNext");
    await sleep(650);
  }
  return read(page);
}
async function openSettings(page) {
  await click(page, "#settingsBtn");
  await sleep(250);
  await click(page, '#settingsMenu [data-act="settings"]');
}

try {
  /* 1. THE WHOLE TOUR */
  {
    const { ctx, page } = await firstRun();
    const walk = await TW.walkTour(page, { loaded: true });
    const rows = walk.map(r => ({ id: r.id, n: numbers(r.look.count)[0], of: numbers(r.look.count)[1], look: r.look, back: !!(TW.rowOf(r.id, r.visit) || {}).back }));
    const plain = rows.filter(r => !(r.n > 0 && r.look.mute && r.look.said === "Step " + r.look.count && r.look.beside))
      .map(r => [r.id, r.look.count, r.look.said, r.look.mute, r.look.beside]);
    check(rows.length > 20 && plain.length === 0,
      "every bubble of the walk carries \"n of N\" on its title's first line, hidden from a screen reader, which is given \"Step n of N\"", plain.slice(0, 4));
    const wrong = rows.filter((r, i) => r.n !== (i ? rows[i - 1].n + (rows[i - 1].back ? -1 : 1) : 1)).map(r => [r.id, r.n]);
    const last = rows[rows.length - 1] || {};
    check(wrong.length === 0 && rows.some(r => r.back) && last.n === last.of && rows.every(r => r.of === last.of),
      "the numbers run 1, 2, 3 without a gap or a repeat, Back takes one off, the total holds, and the last bubble's number is its total",
      { wrong: wrong.slice(0, 4), last: [last.n, last.of], totals: [...new Set(rows.map(r => r.of))] });
    const seen = [...new Set(rows.map(r => r.id))];
    check(last.of === seen.length && ["chatTab", "load", "picker", "pickerIn"].every(id => !seen.includes(id)),
      "a step left out is not counted: with a catalog in and no hotkey the total is the steps shown, without the load, the conversation's tab and Quick replies",
      { of: last.of, shown: seen.length });
    await ctx.close();
  }

  /* 2. A STEP THAT COMES AND GOES MIDWAY */
  {
    const { ctx, page } = await firstRun();
    const before = numbers((await read(page)).count);
    await openSettings(page);
    await sleep(700);
    const away = numbers((await read(page)).count);
    await click(page, "#tabsBar .tab[data-tid]");
    await sleep(700);
    const back = numbers((await read(page)).count);
    check(before[0] === 1 && away[0] === 1 && back[0] === 1 && away[1] === before[1] + 1 && back[1] === before[1],
      "a step that starts or stops applying changes the total alone", [before, away, back]);
    await ctx.close();
  }

  /* 3. THE DETOUR, BACK, A RELOAD, AND THE MENU'S ROW */
  {
    const { ctx, page } = await firstRun();
    const seg = await nextTo(page, "seg");
    await openSettings(page);
    const detour = await stands(page, "A conversation");
    check(numbers(seg.count)[0] > 5 && detour.title === "A conversation" && detour.count === seg.count,
      "the bubble that asks for a conversation wears the number and total of the step it stands in for", [seg.count, detour.title, detour.count]);
    await click(page, "#tabsBar .tab[data-tid]");
    const again = await stands(page, seg.title);
    await click(page, "#tourPrev");
    const prev = await stands(page, "Conversations");
    await click(page, "#tourNext");
    const on = await stands(page, seg.title);
    const [n, of] = numbers(seg.count);
    check(again.title === seg.title && again.count === seg.count && prev.count === (n - 1) + " of " + of && on.count === seg.count,
      "the conversation's tab clicked, the tour returns to that step with its number; Back takes one off and Next gives it back",
      [seg.count, again.title, again.count, prev.count, on.count]);

    await page.reload({ waitUntil: "load" });
    await page.waitForFunction(() => !document.getElementById("tourRoot").hidden && !document.querySelector(".e-launch-veil"), { timeout: 30000 });
    await sleep(700);
    const reloaded = await read(page);
    await click(page, "#tourSkip");
    await sleep(400);
    await click(page, "#settingsBtn");
    await sleep(300);
    const row = await page.evaluate(() => (document.querySelector('#settingsMenu [data-act="tour"]') || {}).textContent || "");
    await click(page, '#settingsMenu [data-act="tour"]');
    const resumed = await stands(page, seg.title);
    check(reloaded.count === seg.count && row.trim() === "Continue the tour (" + seg.count + ")" && resumed.count === seg.count,
      "a reload, and Skip with the Menu's row after it, count on from where the tour stood, and the row says the same two numbers",
      [seg.count, reloaded.count, row.trim(), resumed.count]);
    check(resumed.named === "tourTitle tourStepSaid", "a screen reader names the bubble by its title and then its step", resumed.named);
    await ctx.close();
  }

  /* 4. POLISH */
  {
    const { ctx, page } = await firstRun("pl");
    const r = await read(page);
    const m = /^1\u00a0z\u00a0(\d+)$/.exec(r.count);
    check(!!m && r.said === "Krok\u00a0" + r.count, "in Polish the bubble reads \"1 z N\" and \"Krok 1 z N\", each number held to its word", [r.count, r.said]);
    await ctx.close();
  }
} finally {
  await browser.close().catch(() => {});
  try { fs.rmSync(lab, { recursive: true, force: true }); } catch (_) {}
}

console.log("#counts checks=" + checks + " skipped=0 failed=" + fails + " expected=" + EXPECTED);
if (checks < EXPECTED) {
  console.log("SUITE DID NOT COMPLETE: " + checks + " of " + EXPECTED + " checks ran");
  process.exit(78);
}
console.log(checks + " checks, " + fails + " failed");
process.exit(fails);
