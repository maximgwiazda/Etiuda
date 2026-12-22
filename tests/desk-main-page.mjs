/* THE DESK'S MAIN PAGE: what is said above the replies, what is drawn and at what size. Chrome, headless, no fixtures.
 *
 *   node tests/desk-main-page.mjs [--engine <file>]
 *
 *   mp1  one sentence above the replies under a search, a category or a scenario, and none with nothing chosen
 *   mp2  its counted words in English and in Polish: 0, 1, 2, 5, 12, 22, 25
 *   mp3  six replies or fewer are set larger, title and text, and seven or more as usual
 *   mp4  typing a query one settle at a time changes the size at most once
 *   mp5  under a search the categories with no match are not drawn, and return when it is cleared
 *   mp6  under a scenario the empty category is not drawn; a chosen one with no match stays; the arrows walk the drawn ones
 *   mp7  the language mark shows under the pointer and on the reply the keys reached, and nowhere else; a step's number stays
 *   mp8  a category counts replies, not steps: its button, its heading, All and the sentence agree
 *   mp9  nothing found: one sentence, the way out and the add button; Escape brings the replies back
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
const EXPECTED = 10;
const argv = process.argv.slice(2);
const at = argv.indexOf("--engine");
const ENGINE = at >= 0 ? path.resolve(argv[at + 1]) : E.ENGINE_PATH;

/* Each shelf's replies share a word of their own, so a search for it finds exactly that shelf. */
const SHELVES = [["one", "One", "Jeden", "kumquat", 1], ["two", "Two", "Dwa", "mango", 2], ["five", "Five", "Pięć", "papaya", 5],
  ["twelve", "Twelve", "Dwanaście", "lychee", 12], ["twentytwo", "Twentytwo", "Dwadzieścia dwa", "guava", 22],
  ["twentyfive", "Twentyfive", "Dwadzieścia pięć", "durian", 25], ["empty", "Empty", "Pusta", "", 0]];
const TOTAL = SHELVES.reduce((n, s) => n + s[4], 0);
const scenario = (id, en, pl) => ({ id: "t-" + id, kind: "request", clause: { en, pl }, action: { en, pl }, topic: { en, pl } });
const cards = [];
for (const [id, , , word, n] of SHELVES) {
  for (let i = 1; i <= n; i++) {
    const c = { id: "c-" + id + "-" + i, shelf: "t-" + id, title: { en: word + " " + i, pl: word + " " + i },
      body: { en: "Answer " + word + " number " + i + ".", pl: "Odpowiedź " + word + " numer " + i + "." }, k: "", bodyShape: "plain" };
    if (id === "five" && i === 1) Object.assign(c, { bodyShape: "steps", body: { en: "[step]\nPapaya first.\n\n[step]\nPapaya then.", pl: "[step]\nPapaya najpierw.\n\n[step]\nPapaya potem." } });
    if (id === "five" && i === 2) Object.assign(c, { bodyShape: "alts", body: { en: "[alt]\nPapaya this way.\n\n[alt]\nPapaya that way.", pl: "[alt]\nPapaya tak.\n\n[alt]\nPapaya inaczej." } });
    if (id === "twelve" && i <= 2) c.requests = ["t-linked"];
    cards.push(c);
  }
}
const CATALOG = JSON.stringify({ format: 2, kind: "etiuda-catalog", id: "counting", rev: 1, date: "2026-01-01",
  langs: [{ code: "en", label: "EN" }, { code: "pl", label: "PL" }], commentLang: "en",
  tags: SHELVES.map(([id, en, pl]) => ({ id: "t-" + id, kind: "shelf", label: { en, pl }, icon: "bubble", hue: 0 }))
    .concat([scenario("linked", "linked matter", "sprawa połączona"), scenario("none", "matter with no reply", "sprawa bez odpowiedzi")]),
  cards });

const lab = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-main-page-"));
fs.copyFileSync(ENGINE, path.join(lab, "etiuda.html"));
const url = "file:///" + path.join(lab, "etiuda.html").replace(/\\/g, "/");

let browser = null, done = false;
try {
  browser = await puppeteer.launch({ executablePath: E.browserPath("chrome"), headless: true,
    args: ["--hide-scrollbars"], protocolTimeout: 120000 });
  const p = await browser.newPage();
  await p.setViewport({ width: 1500, height: 950 });
  await p.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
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
  await boot();

  const SETTLE = 900;
  const type = async w => {
    await p.focus("#intent");
    await p.keyboard.down("Control"); await p.keyboard.press("a"); await p.keyboard.up("Control");
    await p.keyboard.press("Backspace");
    if (w) await p.keyboard.type(w, { delay: 5 });
    await sleep(SETTLE);
  };
  const press = async sel => { await p.evaluate(sel => { const el = document.querySelector(sel); if (el) el.click(); }, sel); await sleep(SETTLE); };
  const cat = id => press('#pills .pill[data-k="' + (id ? "t-" + id : "") + '"]');
  const pick = async name => {
    await p.evaluate(name => [...document.querySelectorAll(".rail-item")].find(b => b.textContent.includes(name)).click(), name);
    await sleep(SETTLE);
  };
  const clearPicks = () => press("#intentRailClear");
  const seen = () => p.evaluate(() => {
    const f = document.getElementById("found"), l = document.getElementById("list");
    const txt = l.querySelector(".card .txt"), ttl = l.querySelector(".card .ctitle");
    const pills = [...document.querySelectorAll("#pills .pill[data-k]")];
    return {
      said: !f || f.hidden ? null : f.textContent.replace(/\u00a0/g, " "),
      above: !!f && !f.hidden && !!l.querySelector(".card") && f.getBoundingClientRect().bottom <= l.querySelector(".card").getBoundingClientRect().top,
      few: l.classList.contains("e-few"), text: txt && getComputedStyle(txt).fontSize, title: ttl && getComputedStyle(ttl).fontSize,
      drawn: pills.filter(x => x.offsetWidth > 0).map(x => (x.dataset.k || "all") + " " + x.querySelector("b").textContent),
      cards: l.querySelectorAll(".card").length,
    };
  });

  /* mp1, mp3 */
  const bare = await seen();
  await type("lychee"); const searched = await seen();
  await type("");
  await cat("five"); const inCat = await seen();
  await cat("");
  await pick("linked matter"); const linked = await seen();
  await clearPicks(); const cleared = await seen();
  check(bare.said === null && cleared.said === null && searched.said === "12 replies for lychee" && searched.above
    && inCat.said === "5 replies in Five" && inCat.above && linked.said === "2 replies for linked matter" && linked.above,
    "mp1 one sentence above the replies under a search, a category or a scenario, and none with nothing chosen",
    { bare: bare.said, searched: searched.said, inCat: inCat.said, linked: linked.said, cleared: cleared.said });

  /* mp2 */
  const words = async () => {
    const out = [];
    for (const id of ["one", "two", "five", "twelve", "twentytwo", "twentyfive"]) { await cat(id); out.push((await seen()).said); }
    await cat("");
    await p.evaluate(() => [...document.querySelectorAll(".rail-item")][1].click()); await sleep(SETTLE);
    out.push((await seen()).said);
    await clearPicks();
    return out;
  };
  const en = await words();
  await p.evaluate(() => localStorage.setItem("eUiLang", "pl"));
  await boot();
  const pl = await words();
  await p.evaluate(() => localStorage.setItem("eUiLang", "en"));
  await boot();
  const num = (s, i) => String(s || "").startsWith([1, 2, 5, 12, 22, 25, 0][i] + " ");
  check(en.every(num) && /^1 reply in /.test(en[0]) && en.slice(1, 6).every(s => / replies in /.test(s)) && en[6] === "0 replies for matter with no reply"
    && pl.every(num) && /^1 odpowiedź: /.test(pl[0]) && pl.slice(1).every(s => /^\d+ odpowiedzi: /.test(s)),
    "mp2 counted words agree in English and in Polish for 0, 1, 2, 5, 12, 22 and 25", { en, pl });

  await cat("five"); const five = await seen();
  await cat("twelve"); const twelve = await seen();
  await cat("");
  check(five.few && five.text === "16.5px" && five.title === "17px" && !twelve.few && twelve.text === "14px" && twelve.title === "16.5px" && !bare.few,
    "mp3 five replies are set larger, title and text; twelve and the resting page as usual",
    { five: [five.text, five.title], twelve: [twelve.text, twelve.title], bare: bare.few });

  /* mp4 */
  await type("");
  await p.evaluate(() => {
    const l = document.getElementById("list");
    window.__few = [l.classList.contains("e-few")];
    new MutationObserver(() => { const v = l.classList.contains("e-few"); if (v !== window.__few[window.__few.length - 1]) window.__few.push(v); })
      .observe(l, { attributes: true, attributeFilter: ["class"] });
  });
  await p.focus("#intent");
  for (const ch of "mango") { await p.keyboard.type(ch); await sleep(600); }
  const flips = await p.evaluate(() => window.__few);
  check(flips.length === 2 && flips[0] === false && flips[1] === true,
    "mp4 typing a query one settle at a time changes the size once", flips);

  /* mp5 */
  await type("mango"); const two = await seen();
  await type(""); const back = await seen();
  check(two.drawn.join(",") === "all 2,t-two 2" && back.drawn.length === SHELVES.length + 1,
    "mp5 under a search the categories with no match are not drawn, and return when it is cleared", { two: two.drawn, back: back.drawn });

  /* mp6 */
  await pick("linked matter"); const underPick = await seen();
  await clearPicks();
  /* A category pressed mid-search stays chosen while more is typed, down to no match at all. */
  await type("papaya"); await cat("five");
  await p.focus("#intent"); await p.keyboard.press("End"); await p.keyboard.type(" qqz", { delay: 5 }); await sleep(SETTLE);
  const held = await seen();
  await cat(""); await type("");
  await type("mango");
  await p.keyboard.press("ArrowRight"); await sleep(SETTLE);
  const walked = await p.evaluate(() => { const on = document.querySelector("#pills .pill.on[data-k]"); return on && on.dataset.k; });
  await cat(""); await type("");
  check(!underPick.drawn.some(d => d.startsWith("t-empty")) && underPick.drawn.length === SHELVES.length
    && held.drawn.join(",") === "all 0,t-five 0" && walked === "t-two",
    "mp6 under a scenario the empty category is not drawn, a chosen one with no match stays, and the arrows walk the drawn ones",
    { underPick: underPick.drawn, held: held.drawn, walked });

  /* mp7 */
  await cat("five");
  const marks = () => p.evaluate(() => [...document.querySelectorAll("#list .card")].map(c => ({
    id: c.dataset.id,
    lm: [...c.querySelectorAll(".tag .lm")].map(i => getComputedStyle(i).opacity),
    tags: [...c.querySelectorAll(".tag")].map(t => t.textContent + " " + getComputedStyle(t).opacity),
  })));
  await p.mouse.move(2, 940); await sleep(200);
  const rest = await marks();
  await p.hover('#list .card[data-id="c-five-3"] .txt'); await sleep(200);
  const hovered = await marks();
  await p.mouse.move(2, 940); await sleep(200);
  await p.focus("#intent"); await p.keyboard.press("Escape"); await sleep(200);
  await p.evaluate(() => document.activeElement && document.activeElement.blur());
  await p.keyboard.press("ArrowDown"); await sleep(400);
  const keyed = await p.evaluate(() => {
    const s = document.querySelector("#list .txt.sel");
    return s ? { id: s.closest(".card").dataset.id, others: [...document.querySelectorAll("#list .txt:not(.sel) .tag .lm")].filter(i => getComputedStyle(i).opacity !== "0").length,
      mine: [...s.querySelectorAll(".tag .lm")].map(i => getComputedStyle(i).opacity) } : null;
  });
  const lone = rows => rows.filter(r => r.lm.some(o => o !== "0")).map(r => r.id);
  const step = rest.find(r => r.id === "c-five-1");
  check(rest.length === 5 && lone(rest).length === 0 && lone(hovered).join() === "c-five-3" && !!keyed && keyed.others === 0
    && keyed.mine.every(o => o === "1") && step.tags.join() === "STEP 1/2 1,STEP 2/2 1",
    "mp7 the language mark shows under the pointer and on the reply the keys reached, and a step's number stays",
    { rest: lone(rest), hovered: lone(hovered), keyed, step: step.tags });

  /* mp8 */
  await cat("");
  const heading = await p.evaluate(() => {
    const h = [...document.querySelectorAll("#list .e-catsep")].find(s => s.querySelector('[data-k="t-five"]'));
    return h && h.textContent.replace(/\D/g, "");
  });
  const all = await seen();
  await type("papaya"); const papaya = await seen();
  await type("");
  check(all.drawn.includes("t-five 5") && heading === "5" && all.drawn[0] === "all " + TOTAL && inCat.said === "5 replies in Five"
    && papaya.drawn.join(",") === "all 5,t-five 5" && papaya.said === "5 replies for papaya",
    "mp8 a category counts replies, not steps: its button, its heading, All and the sentence agree",
    { heading, all: all.drawn, papaya: papaya.drawn, said: papaya.said });

  /* mp9 */
  await type("qqzxw");
  const none = await p.evaluate(() => ({
    lines: [...document.querySelectorAll("#list .empty p")].map(x => x.textContent),
    said: !!document.querySelector("#found:not([hidden])"), add: document.getElementById("addCardFab").offsetWidth > 0,
  }));
  await p.focus("#intent"); await p.keyboard.press("Escape"); await sleep(SETTLE);
  const after = await seen();
  check(none.lines.join("|") === "No reply for qqzxw|Esc clears the search." && !none.said && none.add && after.cards === TOTAL && after.said === null,
    "mp9 nothing found: one sentence, the way out and the add button; Escape brings the replies back", { none, after: after.cards });

  /* mp10: a desk with no catalog keeps a General category but offers no way to write into it, so it names no key for one. */
  {
    const ctx = await browser.createBrowserContext();
    const q = await ctx.newPage();
    await q.setViewport({ width: 1500, height: 950 });
    await q.evaluateOnNewDocument(() => {
      try { for (const k of ["eTourDone_v3", "eTourInvite_v3", "eFirstSigninSeen", "eNameAsked"]) localStorage.setItem(k, "1"); } catch (e) {}
    });
    await seatPage(q);
    await q.goto(url, { waitUntil: "load", timeout: 60000 });
    await q.waitForSelector("#pills .pill[data-k=\"gen\"]", { timeout: 30000 });
    await sleep(SETTLE);
    await q.evaluate(() => document.querySelector("#pills .pill[data-k=\"gen\"]").click());
    await sleep(SETTLE);
    const bare = await q.evaluate(() => ({ text: document.querySelector("#list").textContent.replace(/\s+/g, " ").trim(), keys: document.querySelectorAll("#list kbd").length }));
    await ctx.close();
    check(bare.text === "This category is empty." && bare.keys === 0, "mp10 with no catalog the empty General category says it is empty and names no key", bare);
  }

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
