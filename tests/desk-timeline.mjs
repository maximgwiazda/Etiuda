/* THE TIMELINE ON THE SCREEN: two columns over the window, the dot field under them, and the step between replies.
 * Chrome, headless, no fixtures.
 *
 *   node tests/desk-timeline.mjs [--engine <file>]
 *
 *   tl1  the reply now stands at the left and what can follow at the right, both from the top and over the whole width,
 *        with nothing of what was sent before, in a wide and in a narrow window
 *   tl2  with the scenario panel docked, the dots reach as far left as on the replies with the panel hidden
 *   tl3  at a step the reply that leaves fades where it stands, the one chosen travels in from the right and the next ones fan in
 *
 * The catalog is written here. Exit code is the number of failed checks; 78 when the run could not complete.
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
const check = (ok, what, seen) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + what + (ok || seen === undefined ? "" : "\n         saw " + JSON.stringify(seen)));
  if (!ok) fails++;
};
const sleep = ms => new Promise(r => setTimeout(r, ms));
const EXPECTED = 3;
const argv = process.argv.slice(2);
const at = argv.indexOf("--engine");
const ENGINE = at >= 0 ? path.resolve(argv[at + 1]) : E.ENGINE_PATH;

const card = (id, next) => Object.assign({ id: "c-" + id, shelf: "t-steps", title: { en: "Reply " + id, pl: "Odpowiedź " + id },
  body: { en: "The words of reply " + id + ".", pl: "Treść odpowiedzi " + id + "." }, k: "", bodyShape: "plain" },
next ? { next: next.map(n => ({ to: "c-" + n })) } : {});
const CATALOG = JSON.stringify({ format: 2, kind: "etiuda-catalog", id: "stepping", rev: 1, date: "2026-01-01",
  langs: [{ code: "en", label: "EN" }, { code: "pl", label: "PL" }], commentLang: "en",
  tags: [{ id: "t-steps", kind: "shelf", label: { en: "Steps", pl: "Kroki" }, icon: "bubble", hue: 0 },
    { id: "t-asked", kind: "request", clause: { en: "a matter", pl: "sprawa" }, action: { en: "a matter", pl: "sprawa" }, topic: { en: "a matter", pl: "sprawa" } }],
  cards: [card("a", ["b", "c"]), card("b", ["d", "c"]), card("c"), card("d")] });

const lab = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-timeline-"));
fs.copyFileSync(ENGINE, path.join(lab, "etiuda.html"));
const url = "file:///" + path.join(lab, "etiuda.html").replace(/\\/g, "/");

let browser = null, done = false;
try {
  browser = await puppeteer.launch({ executablePath: E.browserPath("chrome"), headless: true,
    args: ["--hide-scrollbars"], protocolTimeout: 120000 });
  const p = await browser.newPage();
  await p.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "no-preference" }]);
  await p.setViewport({ width: 1500, height: 950 });
  await p.evaluateOnNewDocument(() => {
    try { for (const k of ["eTourDone_v3", "eTourInvite_v3", "eFirstSigninSeen", "eNameAsked"]) localStorage.setItem(k, "1"); } catch (e) {}
  });
  await seatPage(p);
  await E.seedCatalog(p, CATALOG);
  const boot = async () => {
    await p.goto(url, { waitUntil: "load", timeout: 60000 });
    await p.waitForFunction(() => !!document.getElementById("ecYes") || document.querySelectorAll("#list .card").length > 0, { timeout: 30000 });
    if (await p.$("#ecYes")) await p.click("#ecYes");
    await p.waitForFunction(() => document.querySelectorAll("#list .card").length > 0 && !document.getElementById("ecYes")
      && !document.querySelector(".e-launch-veil"), { timeout: 30000 });
    await sleep(900);
  };
  const dots = () => p.evaluate(() => Math.round(document.querySelector("#dotField>div").getBoundingClientRect().left));
  await boot();
  await p.evaluate(() => localStorage.setItem("eRail", "0"));
  await boot();
  const hidden = await dots();
  await p.evaluate(() => localStorage.setItem("eRail", "1"));
  await boot();
  const docked = await dots();

  const send = async id => { await p.click('#list .card[data-id="c-' + id + '"] .txt'); await sleep(500); };
  const timeline = async () => { await p.click("#nextFab"); await sleep(1200); };
  await send("b"); await send("a");
  await timeline();
  const inTimeline = await dots();
  const laid = () => p.evaluate(() => {
    const el = document.getElementById("lanes"), wrap = el.querySelector(".ln-wrap"), cs = getComputedStyle(wrap);
    const box = s => { const r = el.querySelector(s).getBoundingClientRect(); return { l: Math.round(r.left), r: Math.round(r.right), t: Math.round(r.top) }; };
    const w = wrap.getBoundingClientRect();
    return { left: Math.round(w.left + parseFloat(cs.paddingLeft)), right: Math.round(w.right - parseFloat(cs.paddingRight)),
      now: box(".ln-now"), next: box(".ln-next"), before: el.querySelectorAll(".ln-sent, .ln-trail, .ln-crumb, .ln-since").length,
      said: /Reply b/.test(el.querySelector(".ln-now").textContent) };
  });
  const wide = await laid();
  await p.setViewport({ width: 800, height: 950 }); await sleep(900);
  const narrow = await laid();
  await p.setViewport({ width: 1500, height: 950 }); await sleep(900);
  const whole = l => l.before === 0 && !l.said && Math.abs(l.now.l - l.left) <= 2 && Math.abs(l.next.r - l.right) <= 2
    && l.now.r < l.next.l && Math.abs(l.now.t - l.next.t) <= 2;
  check(whole(wide) && whole(narrow),
    "tl1 the reply now at the left and the next ones at the right, both from the top, over the whole width, nothing of what was sent before",
    { wide, narrow });
  check(docked > hidden && inTimeline === hidden,
    "tl2 with the panel docked the dots reach as far left in the timeline as on the replies with the panel hidden",
    { hidden, docked, inTimeline });

  /* The step is read off the animations it starts, held at their first frame. */
  const stepped = await p.evaluate(async () => {
    const was = document.querySelector("#lanes .ln-now").getBoundingClientRect();
    const seen = [];
    const real = Element.prototype.animate;
    Element.prototype.animate = function (frames, timing) { seen.push({ who: this.className && String(this.className.baseVal === undefined ? this.className : this.className.baseVal), frames }); return real.call(this, frames, timing); };
    document.querySelector('#lanes .ln-row[data-to="c-b"]').click();
    await new Promise(r => setTimeout(r, 60));
    Element.prototype.animate = real;
    const ghost = document.querySelector("#lanes .ln-ghost");
    const g = ghost && ghost.getBoundingClientRect();
    return { seen, stands: g ? Math.abs(g.left - was.left) <= 1 && Math.abs(g.top - was.top) <= 1 : null };
  });
  const of = cls => stepped.seen.find(s => new RegExp("(^| )" + cls + "( |$)").test(s.who));
  const leaving = of("ln-ghost"), arriving = of("ln-now"), fan = of("ln-row");
  const dx = arriving && /translate\((-?\d+)px/.exec(String(arriving.frames[0].transform || ""));
  check(stepped.stands === true && !!leaving && leaving.frames.every(f => !f.transform) && leaving.frames[leaving.frames.length - 1].opacity === 0
    && !!dx && +dx[1] > 0 && !!fan && fan.frames[0].opacity === 0,
    "tl3 at a step the leaving reply fades where it stands, the chosen one travels in from the right and the next ones fan in",
    { stands: stepped.stands, leaving: leaving && leaving.frames, arriving: arriving && arriving.frames, fan: fan && fan.frames });

  done = true;
} catch (e) {
  console.log("  the run stopped: " + (e && e.stack || e));
} finally {
  if (browser) await browser.close();
  fs.rmSync(lab, { recursive: true, force: true });
}
if (!done || checks !== EXPECTED) {
  console.log("#counts checks=" + checks + " failed=" + fails + " expected=" + EXPECTED + " (did not complete)");
  process.exit(78);
}
console.log("#counts checks=" + checks + " failed=" + fails + " expected=" + EXPECTED);
process.exit(Math.min(fails, 63));
