/* Reword on a card: the button, the menu, the line under the reply, the reworded card, Save and Put back, on the desk's own page.
 *
 *   node tests/card-reword.mjs          CARD_SHOTS=<folder> also writes a still of each state, light and dark
 *
 * Headless Chrome on the built engine page and the shipped sample catalog, its host stood in for: aiState names the service
 * (or none) and reword records every request and answers as a test says. No leg starts the desk app or reaches a network.
 *   cr1 without the service named no card has the button; with it, the button is the first of every card's own
 *   cr2 the menu is the family's blue bubble below the reply's words, covering none of them; nothing is sent by opening it
 *   cr3 a press sends one request: the act and the card's own text in the language shown, its names as the catalog writes
 *       them ({NAME_VOCATIVE}) and never the customer's name the card shows filled in; the menu closes at it
 *   cr4 the reworded card: its slabs' line dashed, the words shown filled with the new ones tinted, the line under the reply
 *       with the act, "not saved", Put back, Another try and Save; a click on the reply copies what is on screen
 *   cr5 before Save the reworded words are in no store the page writes (local and session storage, every host call but
 *       the clipboard's own-text note, the console); after it they are the person's edit, the "mod" mark on, stored with the
 *       same fields the card's editor stores for an edit of the same field; the Undo gives the paraphrase back
 *   cr6 Put back shows the card as it was, and nothing is stored; Another try asks again for the same act
 *   cr7 the shapes: a card of steps keeps its steps or is refused and said; a result that lost a name filled in is refused
 *   cr8 waiting and each failure say their own line under the reply, with Cancel or Try again, and the card stays as it was
 *   cr9 the line's acts are interface (not selectable); the menu's acts and field take the keyboard
 *   cr12 the fourth act, More compassionate, is offered between Friendlier and More formal and sends its own act; a refusal at
 *       the press is said and changes nothing; without the service named there is no button to reach it
 *   cr11 in the dark theme the reworded slab wears one line (and cr4b: a render that patches the card keeps the rewording)
 *   cr14 the Library's rows read the reply's own words, whatever a conversation has paraphrased
 *   cr10 the plants, each on a copy of the built page: the names check lifted, the parts check lifted, the filled text sent,
 *       the patched class without the rewording, the dark rule set aside, a placeholder put back, the card's buttons let go
 *       while the menu stands, and the rewording written to storage at once, each turning its leg red
 * ETIUDA_PLANTS=off skips cr10 with NOT RUN lines.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const E = require("./engine.js");
const { seatPage } = require("./seat-page.js");
const puppeteer = require("puppeteer-core");

const PRIO = E.belowNormal();
console.log("       this run at " + (PRIO.below ? "below-normal" : "priority " + PRIO.priority) + " priority");
const PLANTS_OFF = process.env.ETIUDA_PLANTS === "off";
const SHOTS = process.env.CARD_SHOTS || "";
const EXPECTED = 41;
let fails = 0, checks = 0, notRun = 0;
const check = (ok, what, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + what + (ok || detail === undefined ? "" : ": " + JSON.stringify(detail)));
  if (!ok) fails++;
};
const skip = what => { notRun++; console.log("  NOT RUN " + what); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

const lab = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-card-reword-"));
const ENGINE = fs.readFileSync(E.ENGINE_PATH, "utf8");
const SAMPLE = fs.readFileSync(path.join(E.ROOT, "shell", "sample-catalog.ec"), "utf8");
function pageFile(text, name) {
  const at = path.join(lab, name);
  fs.writeFileSync(at, text);
  return "file:///" + at.replace(/\\/g, "/");
}
const URL0 = pageFile(ENGINE, "etiuda.html");
const HOST = "ai.mirabelka.example";
/* The line's words as the drawing gives them. */
const WAITS = { en: { shorter: "Making it shorter…", compassionate: "Making it more compassionate…" },
  pl: { shorter: "Skracanie…", compassionate: "Dodawanie empatii…" } };
const WORDS = {
  en: { silent: "The paraphrasing service did not answer.", busy: "The paraphrasing service is busy. Try again in a moment.",
    toolong: "Too long to paraphrase: the limit is 4000 characters.", off: "Paraphrasing is not available now.",
    lost: "The result lost a name or a part of the reply, so it is not shown.", again: "Try again", cancel: "Cancel" },
  pl: { silent: "Usługa parafrazowania nie odpowiedziała.", busy: "Usługa parafrazowania jest zajęta. Można spróbować za chwilę.",
    toolong: "Tekst jest za długi do sparafrazowania. Limit to 4000 znaków.", off: "Parafrazowanie jest teraz niedostępne.",
    lost: "Wynik zgubił imię albo część odpowiedzi, więc nie jest pokazany.", again: "Spróbuj ponownie", cancel: "Anuluj" } };
const NAME = "Wiktoria Planted";
const MARK = "Zephyrquill";
const PLAIN = "c-orders-thank-you-for-a-first-order", PLAIN2 = "c-damaged-a-new-one-on-its-way", STEPS = "c-returns-packing-the-piece", ALTS = "c-availability-when-it-will-arrive";

let browser = null;
/* The desk under a stand-in host. `host` is the service aiState names, "" for none. */
async function desk(o) {
  const opts = Object.assign({ host: HOST, theme: "light", lang: "en", url: URL0 }, o || {});
  /* A plain boot first leaves the sample catalog in this browser's storage, which the desk under a host then reads. */
  /* Each desk in a context of its own, so no storage carries over from another leg. */
  const ctx = await browser.createBrowserContext();
  const seed = await ctx.newPage();
  await seed.evaluateOnNewDocument(() => {
    try { for (const [k, v] of [["eTourDone_v3", "1"], ["eTourInvite_v3", "1"], ["eAgent", "Bench Agent"], ["eNameAsked", "1"], ["eFirstSigninSeen", "1"]]) localStorage.setItem(k, v); } catch (e) {}
  });
  await seatPage(seed);
  await E.seedCatalog(seed, SAMPLE);
  await seed.goto(opts.url, { waitUntil: "load", timeout: 60000 });
  await seed.waitForFunction(() => !!document.getElementById("ecYes") || document.querySelectorAll("#list .card").length > 0, { timeout: 30000 });
  if (await seed.$("#ecYes")) await seed.click("#ecYes");
  await seed.waitForFunction(() => document.querySelectorAll("#list .card").length > 0, { timeout: 30000 });
  await seed.close();
  const page = await ctx.newPage();
  const shut = page.close.bind(page);
  page.close = async () => { await shut(); await ctx.close(); };
  page.__console = [];
  page.on("console", m => page.__console.push(m.text()));
  await page.setViewport({ width: 1280, height: 1000, deviceScaleFactor: 1 });
  await page.evaluateOnNewDocument((opts) => {
    try {
      for (const [k, v] of [["eTourDone_v3", "1"], ["eTourInvite_v3", "1"], ["eAgent", "Bench Agent"], ["eNameAsked", "1"],
        ["eTheme", opts.theme], ["eUiLang", opts.lang], ["eStill", "1"], ["eRail", "1"], ["eFirstSigninSeen", "1"]]) localStorage.setItem(k, v);
    } catch (e) {}
    window.__calls = []; window.__clip = []; window.__answer = null; window.__host = opts.host;
    const rec = (k, a) => window.__calls.push(k + " " + JSON.stringify(a === undefined ? null : a));
    const st = { offered: [], signedIn: "", seat: "none", reached: true };
    const base = { hotkeyState: () => ({ accel: "Control+Shift+Space", held: true, taken: false }), onPickAsk: fn => { window.__pick = fn; },
      openPicker() {}, signinState: () => st, signIn: async () => st, signinCheck: async () => st,
      aiState: () => ({ model: false, org: !!window.__host, reword: window.__host }),
      reword: o => { rec("reword", o); const a = typeof window.__answer === "function" ? window.__answer(o) : window.__answer;
        return Promise.resolve(a || { ok: false, why: "answer" }); } };
    /* Every other call the page makes of its host is recorded too, as a store it could write. */
    window.E_HOST = new Proxy(base, { get: (t, k) => k in t ? t[k] : undefined });
    try { Object.defineProperty(navigator, "clipboard", { value: { writeText: async s => { window.__clip.push(s); } }, configurable: true }); } catch (e) {}
  }, opts);
  await seatPage(page);
  await E.seedCatalog(page, SAMPLE);
  await page.goto(opts.url, { waitUntil: "load", timeout: 60000 });
  await page.waitForFunction(() => document.querySelectorAll("#list .card").length > 0 && !document.querySelector(".e-launch-veil"), { timeout: 30000 });
  await page.evaluate(() => { document.documentElement.classList.add("e-still"); });
  await page.evaluate(name => { const p = document.getElementById("pax"); if (p) { p.value = name; p.dispatchEvent(new Event("input", { bubbles: true })); if (typeof p.oninput === "function") p.oninput(); } }, NAME);
  await sleep(150);
  return page;
}
const cardSel = id => '#list .card[data-id="' + id + '"]';
async function openMenu(p, id) {
  await p.evaluate(sel => { const c = document.querySelector(sel); c.scrollIntoView({ block: "center", behavior: "instant" }); }, cardSel(id));
  await sleep(80);
  await p.hover(cardSel(id) + " .chead");
  /* The caption's controls wait for the pointer or the keyboard (template.html); a focus inside the card brings them, as Tab does. */
  const at = await p.$eval(cardSel(id) + ' .cacts [data-act="reword"]', b => { b.focus(); const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await p.mouse.click(at.x, at.y);
  await p.waitForSelector("#eReword", { timeout: 3000 });
  await sleep(80);
}
async function press(p, act, answer) {
  await p.evaluate(a => { window.__answer = a; }, answer);
  await p.click('#eReword button[data-rw-act="' + act + '"]');
  await sleep(120);
}
const raw = (p, id, L) => p.evaluate((id, L) => window.cardText(window.findCard(id), "body", L || "en"), id, L);
/* The line under a reply: what it says and what it offers, null where there is none. */
const lineOf = (p, id) => p.evaluate(sel => {
  const l = document.querySelector(sel + " > .e-line");
  if (!l) return null;
  return { kind: l.className.replace("e-line ", ""), say: l.querySelector(".e-line-say").textContent.trim(), act: (l.querySelector(".e-line-say b") || {}).textContent || "",
    acts: [...l.querySelectorAll("[data-line]")].map(b => b.getAttribute("data-line")), words: [...l.querySelectorAll(".e-line-t, .btn")].map(b => b.textContent) };
}, cardSel(id));
const lineClick = async (p, id, act) => { await p.$eval(cardSel(id) + ' > .e-line [data-line="' + act + '"]', b => b.click()); await sleep(150); };
/* One whole request from the menu, answered as told; returns the line it leaves. */
async function ask(p, id, answer, act) {
  if (await lineOf(p, id)) { const l = await lineOf(p, id); if (l.acts.indexOf("stop") > -1) await lineClick(p, id, "stop"); else if (l.acts.indexOf("back") > -1) await lineClick(p, id, "back"); }
  await openMenu(p, id);
  await press(p, act || "shorter", answer);
  return lineOf(p, id);
}
const says = async (p, id, answer) => { const l = await ask(p, id, answer); return l ? l.say : ""; };
/* The alternatives card's own result but for its first part, which comes back as its mark line alone. */
async function noWordsOf(p2) {
  const body = await raw(p2, ALTS);
  return body.split("\n\n").map((x, i) => i === 0 ? x.split("\n")[0] : x).join("\n\n");
}
const sent = p => p.evaluate(() => window.__calls.filter(c => c.indexOf("reword ") === 0).map(c => JSON.parse(c.slice(7))));
const cardFace = (p, id) => p.evaluate(sel => {
  const c = document.querySelector(sel);
  if (!c) return null;
  const txt = [...c.querySelectorAll(":scope > .txt")], line = c.querySelector(":scope > .e-line-done"), last = txt[txt.length - 1];
  const b = line ? [...line.querySelectorAll("[data-line]")] : [];
  return { on: c.classList.contains("rw-on"), dashed: txt.length > 0 && txt.every(x => getComputedStyle(x).borderTopStyle === "dashed"),
    text: txt.map(x => x.textContent).join("\n"), blocks: txt.length, mod: !!c.querySelector(".cbadge.ed"),
    tinted: [...c.querySelectorAll(":scope > .txt .e-ins")].map(x => x.textContent).join("|"), struck: c.querySelectorAll(":scope > .txt del").length,
    act: line ? line.querySelector(".e-line-say b").textContent : "", say: line ? line.querySelector(".e-line-say").textContent : "",
    buttons: b.map(x => x.textContent), below: !!line && !!last && line.getBoundingClientRect().top >= last.getBoundingClientRect().bottom - 1,
    us: b.length ? getComputedStyle(b[0]).userSelect : "", first: (c.querySelector(".cacts button") || { dataset: {} }).dataset.act || "" };
}, cardSel(id));
/* Every store the page writes, as one text. */
const stores = (p, but) => p.evaluate(but => {
  const out = [];
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); out.push(k + "=" + localStorage.getItem(k)); }
  for (let i = 0; i < sessionStorage.length; i++) { const k = sessionStorage.key(i); out.push(k + "=" + sessionStorage.getItem(k)); }
  out.push(...window.__calls.filter(c => c.indexOf("reword ") !== 0 && (but || []).every(b => c.indexOf(b + " ") !== 0)));
  out.push(document.cookie);
  return out.join("\n");
}, but || []).then(t => t + "\n" + p.__console.join("\n"));
const overrideOf = (p, id) => p.evaluate(id => {
  for (let i = 0; i < localStorage.length; i++) {
    let v = null;
    try { v = JSON.parse(localStorage.getItem(localStorage.key(i))); } catch (e) { continue; }
    if (v && v.overrides && v.overrides[id]) return v.overrides[id];
  }
  return null;
}, id);
/* The reworded words: the card's own, a word changed, every name kept. */
const rewordOf = (text, word) => String(text).replace(/\b(Thank|I'll|Wrap|Fill|Stick|Pour|Empty|Send)\b/, word || MARK);
async function shot(p, name) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await p.screenshot({ path: path.join(SHOTS, name + ".png") });
}
async function shotCard(p, id, name, withMenu) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  /* A card below the fold is clipped outside the viewport and shoots blank (c0 did), so it is brought into view first. */
  /* Twice: the cards above are drawn as they come into reach and move the one wanted, so the first scroll lands short. */
  for (let i = 0; i < 3; i++) {
    await p.evaluate(sel => { document.querySelector(sel).scrollIntoView({ block: "center", behavior: "instant" }); }, cardSel(id));
    await sleep(200);
  }
  const box = await p.evaluate((sel, m) => { const r = document.querySelector(sel).getBoundingClientRect(), b = m && document.getElementById("eReword");
    const top = Math.min(r.top, b ? b.getBoundingClientRect().top : r.top) - 16, bottom = Math.max(r.bottom, b ? b.getBoundingClientRect().bottom : r.bottom) + 16;
    const bb = b ? b.getBoundingClientRect() : r, left = Math.max(0, Math.min(r.left, bb.left) - 24), right = Math.min(innerWidth, Math.max(r.right, bb.right) + 24);
    return { x: left, y: Math.max(0, top), width: right - left, height: bottom - Math.max(0, top) }; }, cardSel(id), !!withMenu);
  await p.screenshot({ path: path.join(SHOTS, name + ".png"), clip: box });
}

try {
  browser = await puppeteer.launch({ executablePath: E.browserPath("chrome"), headless: true, args: ["--hide-scrollbars"], protocolTimeout: 120000 });

  /* cr1 */
  {
    const none = await desk({ host: "" });
    const n0 = await none.evaluate(() => ({ cards: document.querySelectorAll("#list .card[data-id]").length, buttons: document.querySelectorAll('[data-act="reword"]').length }));
    await shotCard(none, PLAIN, "c0-card-without-the-model-light");
    await none.close();
    const p = await desk({});
    const n1 = await p.evaluate(() => { const cs = [...document.querySelectorAll("#list .card[data-id]")];
      return { cards: cs.length, first: cs.filter(c => (c.querySelector(".cacts button") || { dataset: {} }).dataset.act === "reword").length }; });
    check(n0.cards > 10 && n0.buttons === 0 && n1.cards > 10 && n1.first === n1.cards,
      "cr1 without the service named no card has the Reword button, absent and not greyed; with it the button is the first of every card's own", { n0, n1 });

    /* cr2 */
    await openMenu(p, PLAIN);
    const menu = await p.evaluate(sel => {
      const el = document.getElementById("eReword"), b = document.querySelector(sel + ' .cacts [data-act="reword"]');
      const r = el.getBoundingClientRect(), tr = document.querySelector(sel + " > .txt").getBoundingClientRect(), tip = el.querySelector(".bub-tip").getBoundingClientRect();
      const cx = tip.left + tip.width / 2;
      return { side: el.getAttribute("data-side"), below: r.top >= tr.bottom - 1, pointed: cx >= tr.left - 1 && cx <= tr.right + 1, blue: el.classList.contains("bub"),
        title: el.querySelector("h3").textContent, acts: [...el.querySelectorAll("button[data-rw-act]")].map(x => x.textContent),
        field: el.querySelector("#eRewordHow").placeholder, goOff: el.querySelector("[data-rw-go]").disabled,
        cancel: [...el.querySelectorAll(".tour-actions button.primary")].map(x => x.textContent), expanded: b.getAttribute("aria-expanded") };
    }, cardSel(PLAIN));
    await shotCard(p, PLAIN, "c1-menu-light", true);
    const before = await sent(p);
    check(menu.side === "below" && menu.below && menu.pointed && menu.blue && menu.title === "Paraphrase this reply" && menu.acts.join() === "Shorter,Friendlier,More natural,More compassionate,More formal"
      && menu.field === "Or say how" && menu.goOff && menu.cancel.join() === "Cancel" && menu.expanded === "true" && before.length === 0,
      "cr2 the menu is the blue bubble below the reply's words, covering none of them, with Go off until words are typed; opening it sends nothing", { menu, before });

    /* cr2b the icon, drawn on the 24 grid as the Edit pencil beside it is: the lines stroked as the pencil's body is, the
       sparkle filled in the accent tone as the pencil's tip is, with no stroke */
    const ICON = '<path d="M4.2 9.6h8.4"></path><path d="M4.2 14.4h15.6"></path><path d="M4.2 19.2h10.8"></path><path class="tt-a" fill="currentColor" stroke="none" d="M18 3.12c.36 2.28 1.2 3.12 3.48 3.48-2.28.36-3.12 1.2-3.48 3.48-.36-2.28-1.2-3.12-3.48-3.48 2.28-.36 3.12-1.2 3.48-3.48z"></path>';
    const ic = await p.evaluate(sel => {
      const one = b => { const s = b.querySelector("svg"), c = getComputedStyle(s), pc = getComputedStyle(s.querySelector("path:not(.tt-a)")),
          ac = getComputedStyle(s.querySelector(".tt-a"));
        return { inner: s.innerHTML, box: s.getAttribute("viewBox"), cls: s.getAttribute("class"), w: c.width, h: c.height, sw: pc.strokeWidth,
          stroke: pc.stroke, fill: pc.fill, cap: pc.strokeLinecap, accentFill: ac.fill, accentStroke: ac.stroke }; };
      return { rw: one(document.querySelector(sel + ' .cacts [data-act="reword"]')), edit: one(document.querySelector(sel + ' .cacts [data-act="edit"]')) };
    }, cardSel(PLAIN2));
    check(ic.rw.inner === ICON && ic.rw.box === "0 0 24 24" && ic.rw.box === ic.edit.box && ic.rw.cls === ic.edit.cls && ic.rw.w === ic.edit.w
      && ic.rw.h === ic.edit.h && ic.rw.sw === ic.edit.sw && ic.rw.stroke === ic.edit.stroke && ic.rw.fill === "none" && ic.rw.cap === ic.edit.cap
      && ic.rw.accentFill === ic.edit.accentFill && ic.rw.accentFill !== "none" && ic.rw.accentStroke === "none",
      "cr2b the Reword icon is drawn on the Edit pencil's 24 grid, its lines with the pencil's class, size, stroke width, colour and caps, its sparkle filled in the pencil tip's tone with no stroke", ic);

    /* cr2c while the menu stands the card keeps its buttons out with the pointer gone; a choice closes it and they are let go */
    const heldNow = () => p.evaluate(sel => {
      const c = document.querySelector(sel), ca = c.querySelector(":scope > .chead .cacts"), b = ca.querySelector('[data-act="reword"]'), el = document.getElementById("eReword");
      return { hover: c.matches(":hover"), opacity: getComputedStyle(ca).opacity, width: Math.round(ca.getBoundingClientRect().width),
        menu: !!el && !el.classList.contains("e-gone"), open: b.getAttribute("aria-expanded") };
    }, cardSel(PLAIN));
    await p.mouse.move(4, 4);
    await sleep(500);
    const holding = await heldNow();
    await p.evaluate(() => { window.__answer = () => new Promise(() => {}); });
    await p.$eval('#eReword button[data-rw-act="shorter"]', b => b.click());
    await p.evaluate(() => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); });
    await p.mouse.move(4, 4);
    await sleep(500);
    const freed = await heldNow(), waiting = await lineOf(p, PLAIN);
    check(!holding.hover && holding.opacity === "1" && holding.width > 0 && holding.menu && holding.open === "true"
      && !freed.menu && freed.open === "false" && freed.opacity === "0" && !!waiting && waiting.say === WAITS.en.shorter,
      "cr2c the card keeps its buttons out while the menu stands; the choice closes the menu, lets them go and leaves the line under the reply", { holding, freed, waiting });
    await lineClick(p, PLAIN, "stop");
    await openMenu(p, PLAIN);

    /* cr3 */
    const body = await raw(p, PLAIN);
    const nBefore = (await sent(p)).length;
    await press(p, "shorter", { ok: true, text: rewordOf(body) });
    const req = (await sent(p)).slice(nBefore);
    check(req.length === 1 && JSON.stringify(req[0]) === JSON.stringify({ act: "shorter", words: body, how: "", to: "" }) && /\{NAME_VOCATIVE\}/.test(body)
      && req[0].words.indexOf(NAME.split(" ")[0]) < 0,
      "cr3 one press sends one request: the act and the card's own text in the language shown, {NAME_VOCATIVE} as the catalog writes it, never the name shown filled in", { req, body });

    /* cr4 */
    const f = await cardFace(p, PLAIN);
    await shotCard(p, PLAIN, "c2-reworded-light");
    const menuGone = await p.evaluate(() => !document.getElementById("eReword") || document.getElementById("eReword").classList.contains("e-gone"));
    await p.click(cardSel(PLAIN) + " > .txt");
    await sleep(80);
    const clip = await p.evaluate(() => window.__clip.slice());
    /* A click on a block washes it green for a moment (pops.js), a fixed overlay left where the block was; the stand-in waits it out,
       so the Approve below is not shot with that wash still fading over the card's old place. */
    const washLeft = await p.evaluate(async () => { const t0 = performance.now(); while (document.querySelector(".e-copy-wash") && performance.now() - t0 < 3000) await new Promise(r => setTimeout(r, 20)); return Math.round(performance.now() - t0); });
    check(f.on && f.act === "Shorter" && /not saved$/.test(f.say) && f.dashed && f.tinted === MARK && f.struck === 0
      && f.text.indexOf(MARK) > -1 && f.text.indexOf(NAME.split(" ")[0]) > -1 && f.text.indexOf("{NAME_VOCATIVE}") < 0 && f.buttons.join() === "Put back,Another try,Save"
      && f.below && menuGone && clip.length === 1 && clip[0].indexOf(MARK) > -1 && clip[0].indexOf(NAME.split(" ")[0]) > -1,
      "cr4 the reworded card: its slabs dashed, the words filled and the new one tinted, the line under it with Put back, Another try and Save; a click copies what is on screen", { f, clip, menuGone });

    /* cr4b: a render that keeps the card's node (an intent picked, a search typed) patches its class whole; the rewording stays. */
    await p.evaluate(() => window.render());
    await sleep(120);
    const kept4 = await cardFace(p, PLAIN);
    check(kept4.on && kept4.dashed && kept4.act === "Shorter" && kept4.buttons.join() === "Put back,Another try,Save",
      "cr4b a render that keeps the card's node and patches its class leaves the rewording standing, dashed, with its line", kept4);

    /* cr5 */
    const held = await stores(p);
    const otherCalls = await p.evaluate(MARK => window.__calls.filter(c => c.indexOf(MARK) > -1), MARK);
    await lineClick(p, PLAIN, "keep-rw");
    await sleep(50);
    const washAfterApprove = await p.evaluate(() => document.querySelectorAll(".e-copy-wash").length), clipAfterApprove = await p.evaluate(() => window.__clip.length);
    const after = await cardFace(p, PLAIN), kept = await stores(p), ov = await overrideOf(p, PLAIN);
    await shotCard(p, PLAIN, "c3-approved-light");
    /* Save is taken back from its own bar: the card's earlier words return with the paraphrase standing again. */
    const bar = await p.evaluate(() => { const b = document.getElementById("eUndoBtn"); const u = document.getElementById("eUndo"), t = u ? u.textContent : ""; if (b) b.click(); return t; });
    await sleep(250);
    const back = { ov: await overrideOf(p, PLAIN), face: await cardFace(p, PLAIN) };
    check(bar.indexOf("Saved as your wording: ") > -1 && bar.indexOf("{TITLE}") < 0 && !back.ov && back.face.on && back.face.buttons.join() === "Put back,Another try,Save",
      "cr5c Save says whose wording it is, with an Undo that gives the earlier words back and the paraphrase again", { bar, back });
    await lineClick(p, PLAIN, "keep-rw");
    await sleep(50);
    /* The editor's own save of the same field on another card, for the shape of what it stores. */
    await p.evaluate(id => window.openCardEditor(id), PLAIN2);
    await p.waitForSelector("#me_body_en", { timeout: 5000 });
    const edited = (await raw(p, PLAIN2)) + " Quillzephyr";
    await p.evaluate(text => { const f = document.getElementById("me_body_en"); f.value = text; f.dispatchEvent(new Event("input", { bubbles: true })); }, edited);
    await p.click("#meSave");
    await sleep(300);
    const ov2 = await overrideOf(p, PLAIN2);
    const washAfterEditor = await p.evaluate(() => document.querySelectorAll(".e-copy-wash").length);
    const keys = o => Object.keys(o || {}).sort().join(",");
    check(held.indexOf(MARK) < 0 && otherCalls.length === 0 && !after.on && after.mod && after.text.indexOf(MARK) > -1 && kept.indexOf(MARK) > -1
      && ov && ov.en === rewordOf(body) && ov2 && keys(ov).split(",").every(k => ("," + keys(ov2) + ",").indexOf("," + k + ",") > -1) && ov2.en === edited,
      "cr5 before Save the words are in no store the page writes; after it they are the person's edit with the \"mod\" mark, stored as the editor stores an edit of that field (an override against the catalog, dated), no field the editor would not: "
      + keys(ov) + " beside the editor's " + keys(ov2), { beforeHasIt: held.indexOf(MARK) > -1, otherCalls, after, ov, ov2 });
    check(washAfterApprove === 0 && washAfterEditor === 0 && clipAfterApprove === clip.length && washLeft < 3000,
      "cr5b Save shows no green wash and copies nothing, as the editor's own save shows none: the second green box in c3 was the wash of the stand-in's earlier click on the card, still fading", { washAfterApprove, washAfterEditor, clipAfterApprove, clipBefore: clip.length, washLeftMs: washLeft });
    await p.keyboard.press("Escape");
    await sleep(200);

    /* cr5d: a reply of the desk's own, approved and taken back. */
    const press5 = async id => {
      await openMenu(p, id);
      await press(p, "shorter", { ok: true, text: (await raw(p, id)) + " " + MARK });
      await lineClick(p, id, "keep-rw");
      await sleep(100);
    };
    const undo5 = async () => {
      const stood = await p.evaluate(() => { const b = document.getElementById("eUndoBtn"); if (b) b.click(); return !!b; });
      await sleep(250);
      return stood;
    };
    const OWN = "u:own-reword";
    await p.evaluate((id, like) => {
      window.pack.custom.push({ id, c: window.findCard(like).c, t: "Own reply", en: "My own words, as typed.", pl: "" });
      window.savePack(); window.rebuildCards(); window.render();
    }, OWN, PLAIN);
    await sleep(150);
    await press5(OWN);
    const ownWas = await raw(p, OWN), ownStood = await undo5(), ownNow = await raw(p, OWN);
    /* Its paraphrase stands proposed again; put away, so the legs below start from plain cards. */
    const revert5 = async id => { await lineClick(p, id, "back"); };
    await revert5(OWN);
    check(ownWas.indexOf(MARK) > -1 && ownStood && ownNow === "My own words, as typed.",
      "cr5d Undo after Save on a reply of the desk's own gives its earlier words back", { ownWas, ownStood, ownNow });
    /* cr5e: an edit saved while the Undo stands is not lost by it. */
    const teamWas = await raw(p, PLAIN2);
    await press5(PLAIN2);
    await p.evaluate(id => window.openCardEditor(id), PLAIN2);
    await p.waitForSelector("#me_t_en", { timeout: 5000 });
    await p.evaluate(() => { const f = document.getElementById("me_t_en"); f.value = "A title of my own"; f.dispatchEvent(new Event("input", { bubbles: true })); });
    await p.click("#meSave");
    await sleep(300);
    const teamStood = await undo5(), teamNow = await raw(p, PLAIN2), teamOv = await overrideOf(p, PLAIN2);
    await revert5(PLAIN2);
    check(teamStood && teamNow === teamWas && !!teamOv && teamOv.t === "A title of my own",
      "cr5e Undo after Save restores what Save changed, and keeps an edit of the same reply saved since", { teamStood, teamNow, teamOv });
    await p.keyboard.press("Escape");
    await sleep(200);

    /* cr6 */
    const body2 = await raw(p, STEPS);
    const s0 = await stores(p);
    await openMenu(p, STEPS);
    await press(p, "friendlier", { ok: true, text: body2.split("\n\n").map(x => rewordOf(x, "Kindly")).join("\n\n") });
    const stepsOn = await cardFace(p, STEPS);
    await shotCard(p, STEPS, "c4-steps-reworded-light");
    const askedOnce = (await sent(p)).length;
    await lineClick(p, STEPS, "again");
    const anew = (await sent(p)).slice(askedOnce), anewFace = await cardFace(p, STEPS);
    check(anew.length === 1 && anew[0].act === "friendlier" && anew[0].words === body2 && anewFace.on,
      "cr6b Another try asks once more for the same act, on the reply's own words", { anew, on: anewFace.on });
    await lineClick(p, STEPS, "back");
    const reverted = await cardFace(p, STEPS), s1 = await stores(p);
    check(stepsOn.on && stepsOn.blocks >= 2 && stepsOn.text.indexOf("Kindly") > -1 && !reverted.on && reverted.text.indexOf("Kindly") < 0 && s1.indexOf("Kindly") < 0
      && reverted.blocks === stepsOn.blocks,
      "cr6 a card of steps reworded keeps its steps, and Put back shows it as it was with nothing stored", { stepsOn: { on: stepsOn.on, blocks: stepsOn.blocks }, reverted: { on: reverted.on, blocks: reverted.blocks } });

    /* cr7 */
    const merged = await says(p, STEPS, { ok: true, text: body2.replace(/\n\s*\n/g, " ").replace(/\[step\] ?/g, "") + " " + MARK });
    const mergedFace = await cardFace(p, STEPS);
    await shotCard(p, STEPS, "c5-refused-light");
    const body3 = await raw(p, PLAIN2);
    const lost = await says(p, PLAIN2, { ok: true, text: body3.replace("{NAME_VOCATIVE}", NAME) });
    const lostFace = await cardFace(p, PLAIN2);
    check(merged === WORDS.en.lost && !mergedFace.on && lost === WORDS.en.lost && !lostFace.on,
      "cr7 a result that merged a card's steps, and one that wrote the customer's name in place of {NAME_VOCATIVE}, are refused and said, the card as it was", { merged, lost });
    const enShape = { empty: await says(p, PLAIN2, { ok: true, text: "   " }), nowords: await says(p, ALTS, { ok: true, text: await noWordsOf(p) }) };
    check(enShape.empty === WORDS.en.lost && enShape.nowords === WORDS.en.lost,
      "cr7b an empty result and a step that came back with no words are each refused and said", enShape);

    /* cr8 */
    const lines = async (p2, id, L) => {
      const W = WORDS[L];
      await ask(p2, id, null);
      await p2.evaluate(() => { window.__answer = () => new Promise(() => {}); });
      await openMenu(p2, id);
      await p2.$eval('#eReword button[data-rw-act="shorter"]', b => b.click());
      await sleep(100);
      const wait = await lineOf(p2, id);
      await lineClick(p2, id, "stop");
      const got = {};
      for (const k of ["late", "busy", "unreached", "answer", "paused", "toolong", "switch", "model", "unavailable", "refused", "off"]) {
        const l = await ask(p2, id, { ok: false, why: k });
        got[k] = l ? [l.say, l.acts.join()] : null;
      }
      const want = { late: [W.silent, "again,stop"], busy: [W.busy, "again,stop"], unreached: [W.silent, "again,stop"], answer: [W.silent, "again,stop"], paused: [W.busy, "again,stop"],
        toolong: [W.toolong, "stop"], switch: [W.off, "stop"], model: [W.off, "stop"], unavailable: [W.off, "stop"], refused: [W.off, "stop"], off: [W.off, "stop"] };
      return { wait, got, ok: !!wait && wait.say === WAITS[L].shorter && wait.words.join() === W.cancel && JSON.stringify(got) === JSON.stringify(want) };
    };
    const enL = await lines(p, PLAIN2, "en");
    const lateFace = await cardFace(p, PLAIN2);
    check(enL.ok && !lateFace.on,
      "cr8 waiting offers Cancel; each failure says its own line under the reply, with Try again where asking again can help; the card stays as it was", enL);
    await ask(p, PLAIN2, { ok: false, why: "busy" });
    const tried = (await sent(p)).length;
    await p.evaluate(a => { window.__answer = a; }, { ok: true, text: rewordOf(body3, "Again") });
    await lineClick(p, PLAIN2, "again");
    const retried = (await sent(p)).slice(tried), retriedFace = await cardFace(p, PLAIN2);
    check(retried.length === 1 && retried[0].act === "shorter" && retriedFace.on && retriedFace.text.indexOf("Again") > -1,
      "cr8c Try again asks for the same act once more, and its result stands in the reply", { retried, on: retriedFace.on });
    await lineClick(p, PLAIN2, "back");

    /* cr8b the same, and the refusal, in Polish */
    const plp = await desk({ lang: "pl" });
    const plL = await lines(plp, PLAIN2, "pl");
    const plRefused = await says(plp, PLAIN2, { ok: true, text: (await raw(plp, PLAIN2)).replace("{NAME_VOCATIVE}", NAME) });
    check(plL.ok && plRefused === WORDS.pl.lost,
      "cr8b the same lines and the refusal in Polish under the Polish interface", { plL, plRefused });
    await plp.close();

    /* cr9 */
    await openMenu(p, PLAIN2);
    await p.focus("#eRewordHow");
    await p.keyboard.type("in one sentence");
    await p.evaluate(a => { window.__answer = a; }, { ok: true, text: rewordOf(body3, "Briefly") });
    await p.keyboard.press("Enter");
    await sleep(150);
    const own = (await sent(p)).pop();
    const ownFace = await cardFace(p, PLAIN2);
    check(own && own.act === "own" && own.how === "in one sentence" && ownFace.on && ownFace.act === "As described" && ownFace.us === "none",
      "cr9 the field takes the person's own words of how and Enter sends them; the line says so; its acts are interface", { own, act: ownFace.act, us: ownFace.us });
    await p.close();
  }

  /* cr12 the fourth act of the menu: sent as its own act, between Friendlier and More formal, and refused like the rest where nothing may be sent */
  {
    const p = await desk({});
    await openMenu(p, PLAIN);
    const body = await raw(p, PLAIN);
    const menuActs = () => p.evaluate(() => [...document.querySelectorAll("#eReword button[data-rw-act]")].map(x => ({ act: x.getAttribute("data-rw-act"), text: x.textContent })));
    const acts = await menuActs();
    const rowsOf = q => q.evaluate(() => { const bs = [...document.querySelectorAll("#eReword button[data-rw-act]")], tops = {};
      bs.forEach(b => { const r = b.getBoundingClientRect(); (tops[Math.round(r.top)] = tops[Math.round(r.top)] || []).push(b); });
      const one = Math.min(...bs.map(b => b.getBoundingClientRect().height)), field = document.getElementById("eRewordHow").getBoundingClientRect(), box = document.getElementById("eReword").getBoundingClientRect();
      const g = bs[0].parentElement.getBoundingClientRect();
      return { rows: Object.values(tops).map(r => r.length), filled: Object.values(tops).every(r => Math.abs(r[r.length - 1].getBoundingClientRect().right - g.right) < 1), wrapped: bs.some(b => b.getBoundingClientRect().height > one + 2 || b.scrollWidth > b.clientWidth), inside: bs.every(b => { const r = b.getBoundingClientRect(); return r.left >= box.left && r.right <= box.right; }),
        fieldClipped: field.width <= 0 || (() => { const el = document.getElementById("eRewordHow"), cs = getComputedStyle(el), c = document.createElement("canvas").getContext("2d");
          c.font = cs.font; return c.measureText(el.placeholder).width > el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight); })() }; });
    const enRows = await rowsOf(p);
    await press(p, "compassionate", { ok: true, text: rewordOf(body, "Gently") });
    const req = await sent(p);
    const on = await cardFace(p, PLAIN);
    await openMenu(p, PLAIN2);
    await press(p, "compassionate", { ok: false, why: "switch" });
    const line = (await lineOf(p, PLAIN2) || {}).say;
    const refused = await cardFace(p, PLAIN2);
    await p.close();
    const none = await desk({ host: "" });
    const off = await none.evaluate(() => ({ buttons: document.querySelectorAll('[data-act="reword"]').length, menu: !!document.getElementById("eReword"), calls: window.__calls.length }));
    await none.close();
    check(acts.map(a => a.act).join() === "shorter,friendlier,natural,compassionate,formal" && acts[3].text === "More compassionate"
      && req.length === 1 && JSON.stringify(req[0]) === JSON.stringify({ act: "compassionate", words: body, how: "", to: "" })
      && on.on && on.act === "More compassionate" && line === WORDS.en.off && !refused.on
      && off.buttons === 0 && !off.menu && off.calls === 0,
      "cr12 the card's menu offers More compassionate between Friendlier and More formal and sends the act compassionate with the card's own text; a refusal is said and leaves the card; without the service named no button leads to it",
      { acts, req, act: on.act, line, refused: refused.on, off });
    const pl = await desk({ lang: "pl" });
    await openMenu(pl, PLAIN);
    const plRows = await rowsOf(pl);
    const plTitle = await pl.evaluate(() => (document.querySelector("#eReword h3") || {}).textContent || "");
    const plActs = await pl.evaluate(() => [...document.querySelectorAll("#eReword button[data-rw-act]")].map(x => x.textContent));
    await press(pl, "compassionate", { ok: true, text: rewordOf(await raw(pl, PLAIN), "Delikatnie") });
    const plOn = await cardFace(pl, PLAIN);
    await pl.close();
    const whole = r => r.filled && !r.wrapped && r.inside && !r.fieldClipped;
    check(whole(enRows) && whole(plRows),
      "cr12c the five tones fill their rows, no label wrapped or outside the bubble and the field's placeholder whole, in English and in Polish", { enRows, plRows });
    check(plTitle === "Sparafrazuj tę odpowiedź" && plActs[3] === "Bardziej empatycznie" && plActs[2] === "Bardziej naturalnie" && plOn.on && plOn.act === "Bardziej empatycznie" && /niezapisane$/.test(plOn.say),
      "cr12b in Polish the tones read as the designer set them, in the menu and in the line under the reply", { plActs, act: plOn.act, say: plOn.say, plTitle });
  }

  /* cr13 the opener's name, in both languages */
  {
    const seen = {};
    for (const lang of ["en", "pl"]) {
      const p = await desk(lang === "pl" ? { lang: "pl" } : {});
      seen[lang] = await p.evaluate(() => { const b = document.querySelector('#list .card .cacts [data-act="reword"]'); return b ? b.title + "|" + b.getAttribute("aria-label") : ""; });
      await p.close();
    }
    check(seen.en === "Paraphrase|Paraphrase" && seen.pl === "Sparafrazuj|Sparafrazuj", "cr13 the card's opener is named Paraphrase, in English and in Polish", seen);
  }

  /* cr14: what is no conversation reads the reply's own words. */
  {
    const p = await desk({});
    await openMenu(p, PLAIN);
    await press(p, "shorter", { ok: true, text: rewordOf(await raw(p, PLAIN)) });
    const onCard = (await cardFace(p, PLAIN)).text.indexOf(MARK) > -1;
    await p.evaluate(() => window.openManage());
    await sleep(600);
    const inLibrary = await p.evaluate(MARK => ({ rows: document.querySelectorAll(".lw-var").length, has: document.body.innerText.indexOf(MARK) > -1 }), MARK);
    check(onCard && !inLibrary.has, "cr14 the Library shows the reply's own words while a conversation holds a paraphrase of them", { onCard, inLibrary });
    await p.close();
  }

  /* cr11: in the dark theme the reworded slab wears one line, its own dashed border, the glass rim set aside; stills for the designer. */
  {
    const d = await desk({ theme: "dark" });
    await openMenu(d, PLAIN);
    await shotCard(d, PLAIN, "c1-menu-dark", true);
    await press(d, "shorter", { ok: true, text: rewordOf(await raw(d, PLAIN)) });
    await shotCard(d, PLAIN, "c2-reworded-dark");
    const one = await d.evaluate(sel => { const x = document.querySelector(sel + " > .txt"), plain = document.querySelector("#list .card:not(.rw-on):not(.deck) > .txt");
      return { after: getComputedStyle(x, "::after").content, style: getComputedStyle(x).borderTopStyle, plainAfter: plain ? getComputedStyle(plain, "::after").content : "" }; }, cardSel(PLAIN));
    check(one.after === "none" && one.style === "dashed" && one.plainAfter !== "none",
      "cr11 in the dark theme the reworded slab wears one line, its dashed border, the glass rim the other slabs wear set aside", one);
    await d.close();
  }
  if (SHOTS) {
    const d = await desk({ theme: "dark" });
    const pl = await desk({ lang: "pl" });
    await openMenu(pl, PLAIN);
    await shotCard(pl, PLAIN, "c6-menu-pl-light", true);
    await press(pl, "shorter", { ok: true, text: rewordOf(await raw(pl, PLAIN)) });
    await shotCard(pl, PLAIN, "c7-reworded-pl-light");
    await d.close(); await pl.close();
  }

  /* cr15, cr16: a paraphrase is the conversation's it was made in, and no other's. */
  {
    const p = await desk({});
    const look = async () => { await sleep(150); const f = await cardFace(p, PLAIN); return !!(f && f.on && f.text.indexOf(MARK) > -1); };
    const copied = async () => { await p.evaluate(() => { window.__clip.length = 0; }); await p.click(cardSel(PLAIN) + " > .txt"); await sleep(120);
      return (await p.evaluate(() => window.__clip.join())).indexOf(MARK) > -1; };
    await openMenu(p, PLAIN);
    await press(p, "shorter", { ok: true, text: rewordOf(await raw(p, PLAIN)) });
    const seen = { made: await look() };
    const A = await p.evaluate(() => window.tabs[0].id);
    await p.evaluate(() => window.addTab());
    seen.other = await look();
    seen.otherCopy = await copied();
    seen.otherRow = await p.evaluate(MARK => window.pickRows("").some(r => r.x.indexOf(MARK) > -1), MARK);
    const B = await p.evaluate(() => window.tabs[1].id);
    await p.evaluate(id => window.switchTab(id), A);
    seen.back = await look();
    seen.backCopy = await copied();
    await p.evaluate(id => window.closeTabById(id), A);
    seen.closed = await look();
    await p.evaluate(() => window.reopenClosedTab());
    seen.reopened = await look();
    await p.evaluate(() => window.restartDesk());
    await sleep(600);
    seen.restarted = await look();
    await p.evaluate(id => window.closeTabById(id), B);
    await p.evaluate(id => window.closeTabById(id), A);
    seen.cleared = await look();
    await p.evaluate(() => window.reopenClosedTab());
    seen.broughtBack = await look();
    check(JSON.stringify(seen) === JSON.stringify({ made: true, other: false, otherCopy: false, otherRow: false, back: true, backCopy: true, closed: false,
      reopened: true, restarted: true, cleared: false, broughtBack: true }),
      "cr15 a paraphrase is shown, offered and copied in its conversation alone, and closing, bringing back and starting the desk again in place take it with that conversation", seen);
    await p.close();
  }
  {
    const p = await desk({});
    const body = await raw(p, PLAIN);
    await openMenu(p, PLAIN);
    await p.evaluate(text => { window.__answer = () => new Promise(r => setTimeout(() => r({ ok: true, text }), 400)); }, rewordOf(body));
    await p.click('#eReword button[data-rw-act="shorter"]');
    const A = await p.evaluate(() => window.tabs[0].id);
    /* No frame is painted from here, as in a window covered by the chat, so the menu has not yet left when the answer comes. */
    await p.evaluate(() => { window.requestAnimationFrame = () => 1; });
    await p.evaluate(() => window.addTab());
    await sleep(700);
    const there = await cardFace(p, PLAIN);
    await p.evaluate(id => window.switchTab(id), A);
    await sleep(150);
    const home = await cardFace(p, PLAIN);
    check(!there.on && home.on && home.text.indexOf(MARK) > -1,
      "cr16 an answer that arrives with another conversation in front, before the menu has left, is kept for the one that asked", { there: there.on, home: home.on });
    await p.close();
  }

  /* cr17: the name box left empty ends the conversation, its paraphrase with it; a name set right without leaving the box keeps it. */
  {
    const p = await desk({});
    await openMenu(p, PLAIN);
    await press(p, "shorter", { ok: true, text: rewordOf(await raw(p, PLAIN)) });
    const shown = async () => { await sleep(200); const f = await cardFace(p, PLAIN); return !!(f && f.on && f.text.indexOf(MARK) > -1); };
    const type = async name => { await p.keyboard.type(name); await p.evaluate(() => document.getElementById("pax").blur()); };
    await p.evaluate(() => { const x = document.getElementById("pax"); x.focus(); x.select(); });
    await p.keyboard.press("Backspace");
    await type("Wiktorja Planted");
    const corrected = await shown();
    await p.click("#paxClear");
    await type("Piotr");
    const next = await shown();
    check(corrected && !next, "cr17 a name set right in the box keeps the paraphrase, and the box cleared and left for another customer's drops it", { corrected, next });
    await p.close();
  }

  /* cr18: each language of a reply holds its own unsaved paraphrase. */
  {
    const p = await desk({});
    /* The card repaints when the machine lets it: the wait is for the paraphrase expected, three seconds at most. */
    const face = async (l, want) => { await p.evaluate(l => window.setLang(l), l);
      for (let k = 0; ; k++) { await sleep(200); const f = await cardFace(p, PLAIN);
        const now = !!(f && f.on) && ["Zephyrquill", "Wrzosopis"].filter(w => f.text.indexOf(w) > -1).join() || "none";
        if (now === want || k === 14) return now; } };
    await openMenu(p, PLAIN);
    await press(p, "shorter", { ok: true, text: rewordOf(await raw(p, PLAIN)) });
    const seen = { en: await face("en", MARK) };
    await p.evaluate(() => window.setLang("pl"));
    /* the list repaints when the machine lets it: the card pressed next is one that has stood for 400 ms */
    await p.evaluate(async () => { let was = null, n = 0; for (let k = 0; k < 40 && n < 4; k++) { await new Promise(r => setTimeout(r, 100)); const c = document.querySelector("#list .card"); n = c && c === was ? n + 1 : 0; was = c; } });
    const plBody = await p.evaluate(id => window.findCard(id).pl, PLAIN);
    await openMenu(p, PLAIN);
    await press(p, "shorter", { ok: true, text: "Wrzosopis " + plBody });
    seen.pl = await face("pl", "Wrzosopis");
    seen.enAfter = await face("en", MARK);
    seen.plAfter = await face("pl", "Wrzosopis");
    check(JSON.stringify(seen) === JSON.stringify({ en: MARK, pl: "Wrzosopis", enAfter: MARK, plAfter: "Wrzosopis" }),
      "cr18 a paraphrase in the other language leaves the first one standing, each shown in its own", seen);
    await p.close();
  }

  /* cr10 the plants, on copies of the built page */
  const plants = [
    ["names", "if (!String(to || \"\").trim() || rewordTokens(from) !== rewordTokens(to)) return false;", "if (!String(to || \"\").trim()) return false;"],
    ["parts", "    if (a.length !== b.length) return false;\n", "\n"],
    ["filled", "const L = cardLang(m), from = cardText(m, \"body\", L);", "const L = cardLang(m), from = fill(cardText(m, \"body\", L), m, false, L);"],
    ["stored", "rwKept.set(rwAt(id, conv, r.L), Object.assign({}, r, { n: ++rewordN }));", "rwKept.set(rwAt(id, conv, r.L), Object.assign({}, r, { n: ++rewordN })); lsSet(\"eRewordPlant\", JSON.stringify(r));"],
    ["patched", "(it.rw ? \" rw-on\" : \"\")", "\"\""],
    ["rim", ":root:not([data-theme=light]) .card.rw-on>.txt::after{content:none}", ""],
    ["words", "[\"The paraphrasing service did not answer.\", true]", "[\"No answer.\", true]"],
    ["line", "choiceHtml(m, _L) + rewordLineHtml(m)", "choiceHtml(m, _L)"],
    ["natural", "[\"natural\", \"More natural\", \"Making it more natural…\"],", ""],
    ["compass", "[\"compassionate\", \"More compassionate\", \"Making it more compassionate…\"],", ""],
    ["held", ",.card:has([data-act=reword][aria-expanded=true])>.chead .cacts", ""],
  ];
  for (const [name, from, to] of plants) {
    const what = "cr10 " + name + ": the plant on a copy of the built page turns its leg red";
    if (PLANTS_OFF) { skip(what + " (ETIUDA_PLANTS=off)"); continue; }
    const n = ENGINE.split(from).length - 1;
    if (n !== 1) { check(false, what, { anchorFound: n }); continue; }
    const p = await desk({ url: pageFile(ENGINE.split(from).join(to), "etiuda-" + name + ".html") });
    let red = false, said = null;
    if (name === "names") {
      const b = await raw(p, PLAIN2);
      await openMenu(p, PLAIN2); await press(p, "formal", { ok: true, text: b.replace("{NAME_VOCATIVE}", NAME) });
      said = await cardFace(p, PLAIN2); red = said.on;
    } else if (name === "parts") {
      const b = await raw(p, STEPS);
      await openMenu(p, STEPS); await press(p, "shorter", { ok: true, text: b.replace(/\n\s*\n/g, " ").replace(/\[step\] ?/g, "") });
      said = await cardFace(p, STEPS); red = said.on;
    } else if (name === "filled") {
      await openMenu(p, PLAIN); await press(p, "shorter", { ok: false, why: "late" });
      said = await sent(p); red = said.length === 1 && said[0].words.indexOf(NAME.split(" ")[0]) > -1;
    } else if (name === "held") {
      await openMenu(p, PLAIN);
      await p.mouse.move(4, 4);
      await sleep(500);
      said = await p.evaluate(sel => getComputedStyle(document.querySelector(sel + " > .chead .cacts")).opacity, cardSel(PLAIN)); red = said === "0";
    } else if (name === "line") {
      const b = await raw(p, PLAIN);
      await openMenu(p, PLAIN); await press(p, "shorter", { ok: true, text: rewordOf(b) });
      said = await lineOf(p, PLAIN); red = said === null;
    } else if (name === "compass" || name === "natural") {
      await openMenu(p, PLAIN);
      said = await p.evaluate(() => [...document.querySelectorAll("#eReword button[data-rw-act]")].map(x => x.textContent)); red = said.indexOf(name === "natural" ? "More natural" : "More compassionate") < 0;
    } else if (name === "words") {
      await openMenu(p, PLAIN); await press(p, "shorter", { ok: false, why: "unreached" });
      said = (await lineOf(p, PLAIN) || {}).say; red = said !== WORDS.en.silent;
    } else if (name === "stored") {
      const b = await raw(p, PLAIN);
      await openMenu(p, PLAIN); await press(p, "shorter", { ok: true, text: rewordOf(b) });
      said = (await stores(p)).indexOf(MARK) > -1; red = said;
    } else if (name === "patched") {
      const b = await raw(p, PLAIN);
      await openMenu(p, PLAIN); await press(p, "shorter", { ok: true, text: rewordOf(b) });
      await p.evaluate(() => window.render()); await sleep(120);
      said = await cardFace(p, PLAIN); red = !said.on;
    } else {
      await p.close();
      const d = await desk({ theme: "dark", url: pageFile(ENGINE.replace(from, to), "etiuda-" + name + ".html") });
      const b = await raw(d, PLAIN);
      await openMenu(d, PLAIN); await press(d, "shorter", { ok: true, text: rewordOf(b) });
      said = await d.evaluate(sel => getComputedStyle(document.querySelector(sel + " > .txt"), "::after").content, cardSel(PLAIN)); red = said !== "none";
      await d.close();
      check(red, what, { said });
      continue;
    }
    await p.close();
    check(red, what, { said });
  }
} catch (e) {
  fails++;
  console.log("  FAIL the run stopped: " + String(e && e.stack || e).split("\n").slice(0, 3).join(" | "));
} finally {
  if (browser) await browser.close().catch(() => {});
  try { fs.rmSync(lab, { recursive: true, force: true }); } catch (e) {}
}
const done = checks + notRun === EXPECTED;
if (!done) console.log("  FAIL the file ran " + (checks + notRun) + " checks, not the " + EXPECTED + " it declares");
console.log("#counts checks=" + checks + " failed=" + fails + " notRun=" + notRun + " expected=" + EXPECTED);
console.log(fails === 0 && done ? "RESULT: ok " + checks + " check(s)" + (notRun ? ", " + notRun + " NOT RUN" : "") : "RESULT: FAIL " + fails + " of " + checks);
process.exit(Math.min(63, fails + (done ? 0 : 1)));
