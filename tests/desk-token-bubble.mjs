/* A TOKEN EXPLAINS ITSELF: in the card editor's reply box every field chip opens the program's blue bubble, pointing at it, after the
 * pointer rests on it, or on F1 with the caret in or beside it. Nothing in it to press, so it never takes the focus; a key, a scroll,
 * Escape or the pointer leaving the chip closes it, and typing or moving the caret never opens it. It replaces the box's native tooltip.
 *
 *   node tests/desk-token-bubble.mjs      exit code is the number of failed checks, capped at 63
 *   ETIUDA_PLANTS=off node ...            the plant proofs are NOT RUN
 *
 * Headless Chrome on the built page and the shipped sample catalog, real presses and pointer moves; the Polish binding helper is called
 * in node. Each plant lifts one marked line of one module and builds the page again; the check it belongs to goes red.
 *   u1-u6  pl-bind.js: each one-letter word and its capital bound to the next word, bound text left as it is, a tag's insides left
 *          alone, and nothing inside <code> or an element marked as another language
 *   b1  the pointer resting on a chip opens the bubble after 400 ms and not before; the box carries no native tooltip
 *   b2  F1 opens it with the caret in a chip or beside one, and not with the caret elsewhere
 *   b3  typing with the pointer on a chip, and the caret walked across one, never open it
 *   b4  a key, Escape (the editor stays), a scroll, the pointer leaving the chip and the pointer leaving the box each close it
 *   b5  it never takes the focus: nothing in it is focusable, it takes no pointer, and a key typed under it reaches the box;
 *       b5b with the focus on the margin's own button it does not open, so the button keeps the focus
 *   l1  a plain token: what it fills, and the catalog's own value
 *   l2  GREET live: the catalog's greeting for this hour, after "Now:"
 *   l3  the scenario pair on an English and a Polish tab: the frame, the borrowing line, and the z line on the Polish tab only
 *   l4  the example is the scenario chosen on the desk, in the tab's language; with none chosen, the catalog's own
 *   l5  a Polish interface binds its one-letter words; English words in the same bubble keep their plain spaces
 *   n1  a card's note in English keeps its plain spaces; n2  in Polish its one-letter words are bound
 *   t1-t6  tokenLines, called in node: the designer's leads and fixed words where the catalog or the desk has nothing
 *   w1  a margin finding that falls due while the token's bubble stands waits, and shows when it closes
 *   w2  a margin finding already shown is hidden while the token's bubble stands, and comes back as it was
 *   f1  a chip at the box's left edge and one at its right: the bubble lies within the box, its arrow on the chip's centre
 *   w3  the pointer moved from one chip to the next and a key pressed before the rest completes: the margin is shown, nothing held
 * No content: the reply text is invented here; the example words are the shipped sample catalog's.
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
const { seatPage } = require("./seat-page.js");
E.ensureOutputs();

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ENGINE_URL = "file:///" + path.join(ROOT, "engine", "etiuda.html").replace(/\\/g, "/");
const PLANTS_OFF = process.env.ETIUDA_PLANTS === "off";
const EXPECTED = 6 + 6 + 6 + 6 + 2 + 3 + 1 + 13;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const NB = "\u00a0";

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

/* ---- the binding helper, called ------------------------------------------------------------------------------------------------- */
{
  let B = null;
  try { B = await import(pathToFileURL(path.join(ROOT, "src", "modules", "pl-bind.js")).href); } catch (e) { B = null; }
  const bind = s => (B && B.plBind ? B.plBind(s) : s), bindHtml = s => (B && B.plBindHtml ? B.plBindHtml(s) : s);
  check(["a", "i", "o", "u", "w", "z"].every(l => bind("x " + l + " domu") === "x " + l + NB + "domu"),
    "u1 each of a, i, o, u, w and z is bound to the word after it", ["a", "i", "o", "u", "w", "z"].map(l => bind("x " + l + " domu")));
  check(["A", "I", "O", "U", "W", "Z"].every(l => bind(l + " domu") === l + NB + "domu") && bind("Zaraz Wam") === "Zaraz Wam",
    "u2 the capitals too, at the start of a line, and a longer word that starts with one is left alone", bind("W domu"));
  check(bind("w" + NB + "domu") === "w" + NB + "domu" && bind("i w domu") === "i" + NB + "w" + NB + "domu"
    && bind("(w domu) „z nim”") === "(w" + NB + "domu) „z" + NB + "nim”" && bind("ze mną") === "ze mną" && bind("koniec z") === "koniec z",
    "u3 text already bound stays as it is, a run of them is bound through, after a bracket or a Polish quote too, and a closing one stays", bind("i w domu"));
  check(bindHtml('pomoc z <b class="a b">zmianą</b> <i>w domu</i>') === 'pomoc z' + NB + '<b class="a b">zmianą</b> <i>w' + NB + 'domu</i>',
    "u4 in markup only the text between tags is read: the tag's own attributes stay as written", bindHtml('<b class="a b">w domu</b>'));
  const u5 = bindHtml('o <code>{GENDER:Pan|Pani} i {X}</code> w domu <code>{DAYPART: o poranku|w nocy}</code>');
  check(u5 === 'o' + NB + '<code>{GENDER:Pan|Pani} i {X}</code> w' + NB + 'domu <code>{DAYPART: o poranku|w nocy}</code>',
    "u5 a token in <code> is shown exactly as typed: nothing inside it is bound, the Polish around it is", u5.split(NB).join("[NB]"));
  const u6 = bindHtml('w <span lang="en">a cat and i</span> i <b lang="pl">z nim</b>');
  check(u6 === 'w' + NB + '<span lang="en">a cat and i</span> i' + NB + '<b lang="pl">z' + NB + 'nim</b>',
    "u6 words marked as another language are left as written; words marked Polish are bound", u6.split(NB).join("[NB]"));
}

/* ---- the bubble's lines, called: the desk's answers stood in for, the interface's language set through storage.js ---------------- */
{
  globalThis.window = globalThis.window || { innerWidth: 1280, innerHeight: 800 };
  globalThis.requestAnimationFrame = globalThis.requestAnimationFrame || (fn => setTimeout(fn, 0));
  globalThis.cancelAnimationFrame = globalThis.cancelAnimationFrame || (id => clearTimeout(id));
  if (typeof globalThis.navigator === "undefined" || !globalThis.navigator.languages)
    Object.defineProperty(globalThis, "navigator", { configurable: true, value: { language: "en-US", languages: ["en-US"] } });
  let TB = null, ST = null;
  try { TB = await import(pathToFileURL(path.join(ROOT, "src", "modules", "token-bubble.js")).href); ST = await import(pathToFileURL(path.join(ROOT, "src", "modules", "storage.js")).href); } catch (e) { TB = null; }
  const src = o => Object.assign({ now: () => "", picked: () => false, first: () => "", role: () => "" }, o || {});
  const say = (inner, L, s) => { if (!TB) return "no module"; const r = TB.tokenLines(inner, L, false, "x", s || src()); return [r.lead, r.pre, r.words].join("|"); };
  const ui = (l, fn) => { const had = ST.lsGet("eUiLang"); ST.lsSet("eUiLang", l); try { return fn(); } finally { if (had == null) ST.lsDel("eUiLang"); else ST.lsSet("eUiLang", had); } };
  const NAME_LEAD = "For a customer named Anna Nowak:";
  const t1 = TB ? ui("en", () => [say("NAME_GENITIVE", "pl"), say("NAME_VOCATIVE", "pl"), say("PAX", "en"), say("NAME_NOMINATIVE", "pl"), say("NAME", "en")]) : [];
  check(JSON.stringify(t1) === JSON.stringify([NAME_LEAD + "||Anny", NAME_LEAD + "||Anno", NAME_LEAD + "||Anna", NAME_LEAD + "||Anna", NAME_LEAD + "||Anna Nowak"]),
    "t1 the customer's name tokens: the designer's lead and the fixed name, declined in the tab's language", t1);
  const t2 = TB ? ui("en", () => [say("AGENT", "en", src({ now: () => "Bench Agent" })), say("INIT", "en", src({ now: () => "ba" })), say("AGENT", "pl"), say("INIT", "pl")]) : [];
  check(JSON.stringify(t2) === JSON.stringify(["On this desk:||Bench Agent", "On this desk:||ba", "For example:||Ola", "For example:||o"]),
    "t2 AGENT and INIT: the desk's own after On this desk:, else Ola and its initial exactly as fill() writes it, after For example:", t2);
  const t3 = TB ? ui("en", () => [say("GENDER:sir|madam|you", "en"), say("GENDER", "en")]) : [];
  check(JSON.stringify(t3) === JSON.stringify(["Its options:||sir · madam · you", "||"]), "t3 GENDER lists the chip's own options after Its options:, and says nothing where it has none", t3);
  const t4 = TB ? ui("en", () => [say("SCENARIO_INSTRUMENTAL", "en"), say("SCENARIO_NOMINATIVE", "en"), say("SCENARIO_INSTRUMENTAL", "pl"), say("SCENARIO_NOMINATIVE", "pl")]) : [];
  check(JSON.stringify(t4) === JSON.stringify(["For example:|help with|booking a seat", "For example:||seat booking", "For example:|pomoc z|rezerwacją miejsca", "For example:||rezerwacja miejsca"]),
    "t4 a catalog with no scenario in the tab's language: the designer's fixed scenario after For example:, framed in the instrumental", t4);
  const t5 = TB ? ui("en", () => { const r = TB.tokenLines("SCENARIO_INSTRUMENTAL", "de", false, "x", src()); return [say("SCENARIO_INSTRUMENTAL", "de", src({ first: () => "Sitzplatzbuchung" })), say("SCENARIO_INSTRUMENTAL", "de"), r.rules.length]; }) : [];
  check(JSON.stringify(t5) === JSON.stringify(["In this catalog, for example:||Sitzplatzbuchung", "||", 1]),
    "t5 another tab language: the catalog's bare form with no frame, and with none, no example line, the borrowing line kept", t5);
  const t6 = TB ? ui("pl", () => [say("NAME", "pl"), say("AGENT", "pl", src({ now: () => "Ola K." })), say("INIT", "pl"), say("GENDER:pan|pani", "pl"), say("SCENARIO_NOMINATIVE", "pl")]) : [];
  check(JSON.stringify(t6) === JSON.stringify(["Gdy klientka nazywa się Anna Nowak:||Anna Nowak", "Na tym stanowisku:||Ola K.", "Na przykład:||o", "Do wyboru:||pan · pani", "Na przykład:||rezerwacja miejsca"]),
    "t6 a Polish interface takes the designer's Polish leads", t6);
}

/* ---- the page --------------------------------------------------------------------------------------------------------------------- */
const filterOf = relMod => new RegExp(relMod.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\//g, "[\\\\/]") + "$");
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
const lift = tag => text => {
  const lines = text.split("\n"), whole = new RegExp("plant:" + tag + "(?![A-Za-z0-9_-])");
  const at = lines.findIndex(l => whole.test(l));
  if (at < 0) return null;
  lines.splice(at, 1);
  return lines.join("\n");
};
const swap = (anchor, put) => text => (text.split(anchor).length === 2 ? text.split(anchor).join(put) : null);

const SAMPLE = JSON.parse(fs.readFileSync(path.join(E.ROOT, "shell", "sample-catalog.ec"), "utf8"));
const SCEN = SAMPLE.tags.filter(t => t.kind === "request");
const PICK = SCEN.find(t => t.id === "t-change-delivery-address");
async function deskPage(browser, url, ui) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: 1280, height: 860, deviceScaleFactor: 1 });
  await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  await page.evaluateOnNewDocument(ui => {
    let desk = { eTourDone_v3: "1", eTourInvite_v3: "1", eFirstSigninSeen: "1", eAgent: "Bench Agent", eNameAsked: "1", eTheme: "light", eUiLang: ui, eStill: "1", eRail: "1" };
    window.E_HOST = {
      deskRead: () => JSON.stringify(desk), deskSave: t => { desk = JSON.parse(t); return true; }, deskWrite: t => { desk = JSON.parse(t); return Promise.resolve(true); },
      deskPatch: (t, now) => { const p = JSON.parse(t); Object.keys(p).forEach(k => { if (p[k] === null) delete desk[k]; else desk[k] = p[k]; }); return now ? true : Promise.resolve(true); },
      onDeskSynced: () => {}
    };
  }, ui);
  await seatPage(page);
  await E.seedCatalog(page, SAMPLE);
  await page.goto(url || ENGINE_URL, { waitUntil: "load", timeout: 60000 });
  await page.waitForFunction(() => !!document.getElementById("ecYes") || document.querySelectorAll("#list .card").length > 0, { timeout: 30000 });
  if (await page.$("#ecYes")) { await page.click("#ecYes"); await page.waitForNavigation({ waitUntil: "load", timeout: 15000 }).catch(() => null); }
  await page.waitForFunction(() => document.querySelectorAll("#list .card").length > 0 && !document.getElementById("ecYes") && !document.querySelector(".e-launch-veil"), { timeout: 30000 });
  await page.evaluate(() => document.documentElement.classList.add("e-still"));
  return { ctx, page };
}

const T_EN = "Plain words here.\n{GREET}, thank you for writing about your {SCENARIO_NOMINATIVE}. We can help you with {SCENARIO_INSTRUMENTAL} straight away. {ROLE}";
const T_PL = "Zwykłe słowa.\n{GREET}, dziękujemy za wiadomość. Chętnie pomożemy z {SCENARIO_INSTRUMENTAL} jeszcze dziś. Sprawa: {SCENARIO_NOMINATIVE}.";
const BLANK = { bub: false, name: "", what: "", ex: "", rules: [], active: "", focusables: -1, pe: "", title: "", editor: false, value: "", tip: "" };
const tokRead = page => page.evaluate(() => {
  const ta = [...document.querySelectorAll('#modalCard textarea[id^="me_body_"]')].find(x => x.closest(".lang-pane.on"));
  const all = [...document.querySelectorAll(".bub.e-tok")].filter(b => !b.classList.contains("e-gone"));
  const b = all[all.length - 1];
  const tx = e => (e ? e.textContent : "");
  const ex = b && b.querySelector(".e-tok-ex");
  return {
    bub: !!b, count: all.length, name: tx(b && b.querySelector("h3")), what: tx(b && b.querySelector(".e-tok-what")),
    lead: tx(ex && ex.querySelector(".e-tok-lead")), ex: tx(ex), words: tx(ex && ex.querySelector("b")),
    rules: b ? [...b.querySelectorAll(".e-tok-rule p")].map(tx) : [],
    active: document.activeElement === ta ? "box" : (document.activeElement ? document.activeElement.tagName : ""),
    focusables: b ? b.querySelectorAll("button,a,input,textarea,select,[tabindex]").length : -1,
    pe: b ? getComputedStyle(b).pointerEvents : "", title: ta ? (ta.getAttribute("title") || "") : "",
    editor: !!document.getElementById("meSave"), value: ta ? ta.value : "", tip: b ? b.getAttribute("data-side") || "" : ""
  };
});
const stepOf = out => async fn => { try { await fn(); } catch (e) { (out.errors = out.errors || []).push(String(e && e.message || e).slice(0, 90)); } };
/* The box on screen, its text set as typed. */
const typeIn = (page, text) => page.evaluate(text => {
  const ta = [...document.querySelectorAll('#modalCard textarea[id^="me_body_"]')].find(x => x.closest(".lang-pane.on"));
  ta.focus(); ta.value = text; ta.setSelectionRange(0, 0); ta.dispatchEvent(new Event("input", { bubbles: true }));
}, text);
const paneTo = (page, l) => page.evaluate(l => {
  const ta = document.getElementById("me_body_en"), pane = ta.closest(".lang-pane");
  const btn = pane.parentNode.querySelector('.lang-tabs button[data-l="' + l + '"]');
  if (btn) btn.click();
}, l);
/* Where a chip stands in the mirror over the box, and where a plain word does. */
const chipAt = (page, raw) => page.evaluate(raw => {
  const ta = [...document.querySelectorAll('#modalCard textarea[id^="me_body_"]')].find(x => x.closest(".lang-pane.on"));
  const c = [...ta.nextElementSibling.querySelectorAll(".me-chip")].find(x => x.textContent === raw);
  const r = c.getClientRects()[0];
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}, raw);
const plainAt = page => page.evaluate(() => {
  const ta = [...document.querySelectorAll('#modalCard textarea[id^="me_body_"]')].find(x => x.closest(".lang-pane.on"));
  const n = ta.nextElementSibling.firstChild, r = document.createRange();
  r.setStart(n, 0); r.setEnd(n, 5);
  const q = r.getClientRects()[0];
  return { x: q.left + q.width / 2, y: q.top + q.height / 2 };
});
const caretTo = (page, at) => page.evaluate(at => {
  const ta = [...document.querySelectorAll('#modalCard textarea[id^="me_body_"]')].find(x => x.closest(".lang-pane.on"));
  const p = typeof at === "number" ? at : ta.value.indexOf(at.s) + at.d;
  ta.focus(); ta.setSelectionRange(p, p);
}, at);
const away = async page => { await page.mouse.move(4, 850); await sleep(60); };
const rest = async (page, raw) => { await away(page); const p = await chipAt(page, raw); await page.mouse.move(p.x, p.y); await sleep(650); };

const openEditor = async page => {
  const first = await page.evaluate(() => document.querySelector("#list .card[data-id]").dataset.id);
  await page.evaluate(id => openCardEditor(id), first);
  await page.waitForFunction(() => !!document.getElementById("meSave"), { timeout: 10000 });
  await sleep(300);
};
const pickOnRail = (page, words) => page.evaluate(words => {
  const it = [...document.querySelectorAll("#intentRail .rail-item[data-si]")].find(x => x.textContent.indexOf(words) > -1);
  if (it) it.click();
  return !!it;
}, words);

/* A card's note opened from its button: the card chosen is the first in the list whose Polish note has a one-letter word. */
const ONE_LETTER = /(^|[\s(„])[aiouwzAIOUWZ] /;
const NOTED = SAMPLE.cards.filter(c => c.note && c.note.pl && ONE_LETTER.test(c.note.pl)).map(c => c.id);
const noteRead = async page => {
  const got = await page.evaluate(ids => {
    const card = [...document.querySelectorAll("#list .card[data-id]")].find(c => ids.indexOf(c.dataset.id) > -1 && c.querySelector('[data-act="note"]'));
    if (!card) return null;
    card.querySelector('[data-act="note"]').click();
    const p = document.querySelector("#notePane p");
    return { id: card.dataset.id, note: p ? p.textContent : "" };
  }, NOTED);
  await page.mouse.click(4, 850); await sleep(150);
  return got || { id: "", note: "" };
};
const noteOf = (id, l) => { const c = SAMPLE.cards.find(x => x.id === id); return c && c.note ? c.note[l] : null; };

/* The behaviour and the English interface's lines, nothing chosen. */
const mainRun = async url => {
  const { ctx, page } = await deskPage(browser, url, "en");
  const o = { note: { id: "", note: "" } };
  await stepOf(o)(async () => { o.note = await noteRead(page); });
  for (const k of ["r200", "r650", "leftChip", "leftBox", "key", "esc", "scroll", "typed", "caret", "f1In", "f1Beside", "f1None", "focus", "afterKey", "role", "greet", "instEn", "nomEn", "instPl"]) o[k] = BLANK;
  const step = stepOf(o);
  await openEditor(page);
  await typeIn(page, T_EN);
  await sleep(300);
  await step(async () => {
    await away(page);
    const p = await chipAt(page, "{GREET}");
    await page.mouse.move(p.x, p.y);
    await sleep(200); o.r200 = await tokRead(page);
    await sleep(450); o.r650 = await tokRead(page);
    o.greet = o.r650;
  });
  await step(async () => { const q = await plainAt(page); await page.mouse.move(q.x, q.y); await sleep(80); o.leftChip = await tokRead(page); });
  await step(async () => { await rest(page, "{GREET}"); await page.mouse.move(1270, 10); await sleep(80); o.leftBox = await tokRead(page); });
  await step(async () => { await rest(page, "{GREET}"); await page.keyboard.press("Shift"); await sleep(80); o.key = await tokRead(page); });
  await step(async () => { await rest(page, "{GREET}"); await page.keyboard.press("Escape"); await sleep(150); o.esc = await tokRead(page); });
  await step(async () => {
    await rest(page, "{GREET}");
    await page.evaluate(() => document.getElementById("me_body_en").dispatchEvent(new Event("scroll")));
    await sleep(80); o.scroll = await tokRead(page);
  });
  /* the pointer comes to rest on a chip while keys are typed: the rest never completes */
  await step(async () => {
    await caretTo(page, 0);
    await away(page);
    const p = await chipAt(page, "{GREET}");
    await page.mouse.move(p.x, p.y);
    await sleep(100);
    await page.keyboard.press("Shift"); await sleep(150); await page.keyboard.press("Shift");
    await sleep(600); o.typed = await tokRead(page);
  });
  /* the caret walked across a chip with the arrows */
  await step(async () => {
    await away(page);
    await caretTo(page, { s: "{GREET}", d: -1 });
    for (let i = 0; i < 9; i++) await page.keyboard.press("ArrowRight");
    await sleep(600); o.caret = await tokRead(page);
  });
  await step(async () => { await caretTo(page, { s: "{GREET}", d: 3 }); await page.keyboard.press("F1"); await sleep(120); o.f1In = await tokRead(page); await page.keyboard.press("Escape"); await sleep(60); });
  await step(async () => { await caretTo(page, { s: "{ROLE}", d: 6 }); await page.keyboard.press("F1"); await sleep(120); o.f1Beside = await tokRead(page); await page.keyboard.press("Escape"); await sleep(60); });
  await step(async () => { await caretTo(page, 3); await page.keyboard.press("F1"); await sleep(120); o.f1None = await tokRead(page); });
  /* the focus stays in the box, and a key typed reaches it */
  await step(async () => {
    await caretTo(page, 0);
    await rest(page, "{SCENARIO_NOMINATIVE}");
    o.focus = await tokRead(page);
    await page.keyboard.type("x");
    await sleep(80); o.afterKey = await tokRead(page);
    await page.keyboard.press("Backspace");
  });
  await step(async () => { await rest(page, "{ROLE}"); o.role = await tokRead(page); });
  await step(async () => { await rest(page, "{SCENARIO_INSTRUMENTAL}"); o.instEn = await tokRead(page); });
  await step(async () => { await rest(page, "{SCENARIO_NOMINATIVE}"); o.nomEn = await tokRead(page); });
  await step(async () => {
    await away(page);
    await paneTo(page, "pl"); await sleep(200);
    await typeIn(page, T_PL); await sleep(300);
    await rest(page, "{SCENARIO_INSTRUMENTAL}"); o.instPl = await tokRead(page);
  });
  await ctx.close();
  return o;
};
/* The margin and the token's bubble together: the Polish reply changed and the English not, so the margin has a finding to show. */
const marginRead = page => page.evaluate(() => {
  const m = [...document.querySelectorAll(".bub.e-margin")].filter(x => !x.classList.contains("e-gone")).pop();
  const t = [...document.querySelectorAll(".bub.e-tok")].filter(x => !x.classList.contains("e-gone")).pop();
  const a = document.activeElement;
  return { margin: !!m, shown: !!m && getComputedStyle(m).visibility !== "hidden", held: !!m && m.classList.contains("e-held"), head: m ? (m.querySelector("h3") || m).textContent : "", tok: !!t,
    active: a ? a.tagName + (a.dataset && a.dataset.act ? "[" + a.dataset.act + "]" : "") : "" };
});
const waitRun = async url => {
  const { ctx, page } = await deskPage(browser, url, "en");
  const o = { during: {}, after: {}, again: {}, back: {}, keyed: {}, keyedLater: {}, focusBefore: {}, focus: {} };
  const step = stepOf(o);
  await openEditor(page);
  await step(async () => {
    await paneTo(page, "pl"); await sleep(200);
    await typeIn(page, T_PL);
    await rest(page, "{GREET}");
    await sleep(900); o.during = await marginRead(page);
    const q = await plainAt(page); await page.mouse.move(q.x, q.y); await sleep(200);
    o.after = await marginRead(page);
    await rest(page, "{GREET}"); o.again = await marginRead(page);
    await away(page); await sleep(150); o.back = await marginRead(page);
  });
  /* from one chip to the next in one move, and a key before the rest completes */
  await step(async () => {
    await rest(page, "{GREET}");
    const p = await chipAt(page, "{SCENARIO_INSTRUMENTAL}"); await page.mouse.move(p.x, p.y);
    await sleep(100); await page.keyboard.press("ArrowRight");
    await sleep(150); o.keyed = await marginRead(page);
    await sleep(600); o.keyedLater = await marginRead(page);
  });
  /* the focus on the margin's own button, and the pointer comes to rest on a chip */
  await step(async () => {
    await away(page);
    await page.evaluate(() => { const b = [...document.querySelectorAll('.bub.e-margin button[data-act="leave"]')].pop(); if (b) b.focus(); });
    o.focusBefore = await marginRead(page);
    const p = await chipAt(page, "{GREET}"); await page.mouse.move(p.x, p.y); await sleep(650);
    o.focus = await marginRead(page);
  });
  await ctx.close();
  return o;
};
const STALE = /still has the earlier text/;
const w1 = r => r.during.tok && !r.during.shown && !r.after.tok && r.after.shown && STALE.test(r.after.head);
/* The bubble kept to the reply box: one chip opens the box's first line, and filler words push another to the end of it. */
const fitRun = async url => {
  const { ctx, page } = await deskPage(browser, url, "en");
  const o = { left: null, right: null, lastOnLine: false };
  const step = stepOf(o);
  await openEditor(page);
  await step(async () => {
    o.lastOnLine = await page.evaluate(() => {
      const ta = document.getElementById("me_body_en"), box = ta.getBoundingClientRect();
      ta.focus();
      for (let n = 1; n < 80; n++) {
        ta.value = "{GREET} " + "word ".repeat(n) + "{ROLE} and on";
        ta.dispatchEvent(new Event("input", { bubbles: true }));
        const cs = [...ta.nextElementSibling.querySelectorAll(".me-chip")], g = cs[0].getClientRects()[0], r = cs[1].getClientRects()[0];
        if (Math.abs(r.top - g.top) > 2) {
          ta.value = "{GREET} " + "word ".repeat(n - 1) + "{ROLE} and on";
          ta.dispatchEvent(new Event("input", { bubbles: true }));
          const r2 = [...ta.nextElementSibling.querySelectorAll(".me-chip")][1].getClientRects()[0];
          return box.right - r2.right < 120;
        }
      }
      return false;
    });
    await sleep(300);
    const read = () => page.evaluate(raw => {
      const ta = document.getElementById("me_body_en"), box = ta.getBoundingClientRect();
      const c = [...ta.nextElementSibling.querySelectorAll(".me-chip")].find(x => x.textContent === raw).getClientRects()[0];
      const b = document.querySelector(".bub.e-tok"), tip = b && b.querySelector(".bub-tip");
      if (!b || !tip) return null;
      const br = b.getBoundingClientRect(), tr = tip.getBoundingClientRect();
      return { boxL: box.left, boxR: box.right, bubL: br.left, bubR: br.right, chipX: c.left + c.width / 2, tipX: tr.left + tr.width / 2, side: b.getAttribute("data-side") };
    }, raw);
    let raw = "{GREET}"; await rest(page, raw); o.left = await read();
    raw = "{ROLE}"; await rest(page, raw); o.right = await read();
  });
  await ctx.close();
  return o;
};
const inBox = m => !!m && m.bubL >= m.boxL - 0.5 && m.bubR <= m.boxR + 0.5 && Math.abs(m.tipX - m.chipX) <= 1 && m.side === "below";
const f1 = r => r.lastOnLine && inBox(r.left) && inBox(r.right);

const w3 = r => !r.keyed.tok && r.keyed.shown && !r.keyed.held && !r.keyedLater.tok && r.keyedLater.shown && !r.keyedLater.held;
const b5b = r => r.focusBefore.active === "BUTTON[leave]" && r.focus.active === "BUTTON[leave]" && !r.focus.tok && r.focus.shown;
const w2 = r => r.again.tok && r.again.margin && !r.again.shown && !r.back.tok && r.back.shown && STALE.test(r.back.head);

/* A scenario chosen on the rail first, then the editor; `ui` is the interface's language. */
const pickRun = async (url, ui) => {
  const { ctx, page } = await deskPage(browser, url, ui);
  const o = { picked: false, instEn: BLANK, nomEn: BLANK, instPl: BLANK, nomPl: BLANK, greetPl: BLANK, note: { id: "", note: "" } };
  const step = stepOf(o);
  await step(async () => { o.note = await noteRead(page); });
  await step(async () => { o.picked = await pickOnRail(page, ui === "pl" ? PICK.topic.pl : PICK.topic.en); await sleep(300); });
  await openEditor(page);
  /* The editor opens on the language the reply is read in. */
  await paneTo(page, "en"); await sleep(200);
  await typeIn(page, T_EN); await sleep(300);
  await step(async () => { await rest(page, "{SCENARIO_INSTRUMENTAL}"); o.instEn = await tokRead(page); });
  await step(async () => { await rest(page, "{SCENARIO_NOMINATIVE}"); o.nomEn = await tokRead(page); });
  await step(async () => {
    await away(page);
    await paneTo(page, "pl"); await sleep(200);
    await typeIn(page, T_PL); await sleep(300);
    await rest(page, "{SCENARIO_INSTRUMENTAL}"); o.instPl = await tokRead(page);
  });
  await step(async () => { await rest(page, "{SCENARIO_NOMINATIVE}"); o.nomPl = await tokRead(page); });
  await step(async () => { await rest(page, "{GREET}"); o.greetPl = await tokRead(page); });
  await ctx.close();
  return o;
};

const BORROW_I = "A scenario with no wording for a sentence puts its name here.", BORROW_N = "A scenario with no name puts its wording for a sentence here.";
const Z_EN = "Write a plain z before it in Polish; Etiuda turns it into ze where needed.";
const LEAD = "In this catalog, for example:";
const CLAUSE_EN = SCEN.map(t => t.clause.en), CLAUSE_PL = SCEN.map(t => t.clause.pl), TOPIC_EN = SCEN.map(t => t.topic.en);
const b1 = r => !r.r200.bub && r.r650.bub && r.r650.name === "GREET" && r.r650.tip === "below" && r.r650.title === "";
const b2 = r => r.f1In.bub && r.f1In.name === "GREET" && r.f1Beside.bub && r.f1Beside.name === "ROLE" && !r.f1None.bub;
const b3 = r => !r.typed.bub && !r.caret.bub && r.caret.active === "box";
const b4 = r => r.r650.bub && !r.leftChip.bub && !r.leftBox.bub && !r.key.bub && !r.esc.bub && r.esc.editor && !r.scroll.bub;
const b5 = r => r.focus.bub && r.focus.active === "box" && r.focus.focusables === 0 && r.focus.pe === "none" && !r.afterKey.bub && /x/.test(r.afterKey.value);
const l1 = r => r.role.what === "The role of the person on the chat." && r.role.lead === LEAD && SAMPLE.role.indexOf(r.role.words) > -1;
const l2 = r => r.greet.what === "The greeting for the time of day." && r.greet.lead === "Now:" && SAMPLE.greet.en.indexOf(r.greet.words) > -1;
const l3 = r => r.instEn.what === "The chosen scenario, worded for a sentence." && r.instEn.lead === LEAD && CLAUSE_EN.indexOf(r.instEn.words) > -1
  && r.instEn.ex === LEAD + "help with " + r.instEn.words && JSON.stringify(r.instEn.rules) === JSON.stringify([BORROW_I])
  && r.nomEn.what === "The chosen scenario's name." && TOPIC_EN.indexOf(r.nomEn.words) > -1 && r.nomEn.ex === LEAD + r.nomEn.words
  && JSON.stringify(r.nomEn.rules) === JSON.stringify([BORROW_N])
  && CLAUSE_PL.indexOf(r.instPl.words) > -1 && /^pomoc z(e)?[ \u00a0]$/.test(r.instPl.ex.slice(LEAD.length, -r.instPl.words.length))
  && JSON.stringify(r.instPl.rules) === JSON.stringify([Z_EN, BORROW_I]);
const l4 = r => r.picked && r.instEn.words === PICK.clause.en && r.nomEn.words === PICK.topic.en && r.instPl.words === PICK.clause.pl
  && r.instPl.ex === LEAD + "pomoc ze " + PICK.clause.pl && r.nomPl.words === PICK.topic.pl;
const PL_LEAD = "W" + NB + "tym katalogu na przykład:";
const l5 = r => r.picked && r.instPl.what === "Wybrana sytuacja, w" + NB + "formie do zdania." && r.instPl.lead === PL_LEAD
  && JSON.stringify(r.instPl.rules) === JSON.stringify(["Wystarczy przed nią samo z: Etiuda sama zmieni je na ze, gdy trzeba.", "Sytuacja bez formy do zdania wstawi tu swoją nazwę."])
  && r.instEn.words === PICK.clause.en && r.instEn.ex === PL_LEAD + "help with " + PICK.clause.en
  && JSON.stringify(r.instEn.rules) === JSON.stringify(["Sytuacja bez formy do zdania wstawi tu swoją nazwę."])
  && r.greetPl.lead === "Teraz:" && SAMPLE.greet.pl.indexOf(r.greetPl.words) > -1;

let browser = null, plantLab = "";
try {
  browser = await puppeteer.launch({ executablePath: E.browserPath("chrome"), headless: "new", args: ["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage"] });
  plantLab = PLANTS_OFF ? "" : fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-token-bubble-plant-"));
  const mr = await mainRun("");
  check(b1(mr), "b1 the pointer resting on a chip opens the bubble below it after 400 ms and not at 200; the box carries no native tooltip", { r200: mr.r200.bub, r650: mr.r650, errors: mr.errors });
  check(b2(mr), "b2 F1 opens it with the caret inside a chip and beside one, and not with the caret on plain words", { f1In: mr.f1In.name, f1Beside: mr.f1Beside.name, f1None: mr.f1None.bub });
  check(b3(mr), "b3 keys pressed as the pointer comes to rest on a chip, and the caret walked across one, never open it", { typed: mr.typed.bub, caret: mr.caret.bub, active: mr.caret.active });
  check(b4(mr), "b4 the pointer leaving the chip or the box, a key, Escape (the editor stays) and a scroll each close it",
    { leftChip: mr.leftChip.bub, leftBox: mr.leftBox.bub, key: mr.key.bub, esc: mr.esc.bub, editor: mr.esc.editor, scroll: mr.scroll.bub });
  check(b5(mr), "b5 it never takes the focus: nothing in it focusable, no pointer taken, and a key typed under it reaches the box and closes it",
    { focus: mr.focus, afterKey: mr.afterKey.bub });
  check(l1(mr), "l1 a plain token, ROLE: what it fills, capitalised with a full stop, and the catalog's own value", mr.role);
  check(l2(mr), "l2 GREET live: Now: and the catalog's greeting for this hour", mr.greet);
  check(l3(mr), "l3 the scenario pair: help with and the catalog's first instrumental, the nominative bare, each with its borrowing line; the z line on the Polish tab only",
    { instEn: mr.instEn, nomEn: mr.nomEn, instPl: mr.instPl });
  const pe = await pickRun("", "en");
  check(l4(pe), "l4 with a scenario chosen on the desk the example is that scenario's, in the tab's language, z agreeing as ze", pe);
  const pp = await pickRun("", "pl");
  check(l5(pp), "l5 a Polish interface: its one-letter words bound, its own lines and lead; the English example on the English tab keeps its plain spaces", pp);
  check(!!mr.note.note && mr.note.note === noteOf(mr.note.id, "en") && mr.note.note.indexOf(NB) < 0,
    "n1 a card's note in an English interface is drawn as written, plain spaces kept", mr.note);
  check(!!pp.note.note && pp.note.note.split(NB).join(" ") === noteOf(pp.note.id, "pl") && pp.note.note.indexOf(NB) > -1 && !ONE_LETTER.test(pp.note.note),
    "n2 a card's Polish note in a Polish interface has every one-letter word bound to the next", pp.note);
  const wr = await waitRun("");
  check(w1(wr), "w1 the margin's language warning that falls due while the token's bubble stands waits, and shows when the bubble closes", wr);
  check(w2(wr), "w2 a margin warning already shown is hidden while the token's bubble stands, and comes back as it was when it closes", wr);
  const fit = await fitRun("");
  check(f1(fit), "f1 a chip at the box's left edge and one at the end of its line: the bubble lies within the box and its arrow sits on the chip's centre", fit);
  check(w3(wr), "w3 the pointer moved from one chip to the next and a key pressed within the rest: the margin's warning is shown and nothing is held", { keyed: wr.keyed, later: wr.keyedLater });
  check(b5b(wr), "b5b with the focus on the margin's Leave it as it is, the pointer resting on a chip opens nothing and the button keeps the focus", { before: wr.focusBefore, after: wr.focus });
  check(typeof mr.r650.name === "string" && mr.r650.editor === true, "l6 the legs drove the real card editor: it was open when the bubble was read");

  const run = async (label, rel, edit, runner, judge) => {
    if (PLANTS_OFF) { notRun(label + " (ETIUDA_PLANTS=off)"); return; }
    const out = path.join(plantLab, label.split(" ")[0] + ".html");
    let red = false;
    try {
      if (await buildEdited(rel, edit, out)) red = !judge(await runner("file:///" + out.replace(/\\/g, "/")));
    } catch { red = false; }
    check(red, label);
  };
  const TB = "src/modules/token-bubble.js";
  await run("p1 lifting plant:tok-rest-opens turns b1 red", TB, lift("tok-rest-opens"), mainRun, b1);
  await run("p2 lifting plant:tok-f1 turns b2 red", TB, lift("tok-f1"), mainRun, b2);
  await run("p3 lifting plant:tok-key-cancels turns b3 red", TB, lift("tok-key-cancels"), mainRun, b3);
  await run("p4 lifting plant:tok-key-closes turns b4 red", TB, lift("tok-key-closes"), mainRun, b4);
  await run("p5 a bubble that takes the focus turns b5 red", TB, swap('bub.setAttribute("role","tooltip");', 'bub.setAttribute("role","tooltip"); bub.tabIndex=-1; setTimeout(()=>{ if(bub) bub.focus(); },0);'), mainRun, b5);
  await run("p6 lifting plant:tok-z-polish-tab turns l3 red", TB, lift("tok-z-polish-tab"), mainRun, l3);
  await run("p7 lifting plant:tok-chosen turns l4 red", TB, lift("tok-chosen"), r => pickRun(r, "en"), l4);
  await run("p8 lifting plant:tok-bind turns l5 red", TB, lift("tok-bind"), r => pickRun(r, "pl"), l5);
  await run("p9 lifting plant:margin-waits-token turns w1 red", "src/modules/card-margin.js", lift("margin-waits-token"), waitRun, w1);
  await run("p10 lifting plant:margin-held-token turns w2 red", "src/modules/card-margin.js", lift("margin-held-token"), waitRun, w2);
  await run("p11 a key with no bubble standing that lets nothing go turns w3 red", TB, swap("if(!bub){ close(); return; } /* plant:tok-key-releases */", "if(!bub) return;"), waitRun, w3);
  await run("p12 lifting plant:tok-focus-kept turns b5b red", TB, lift("tok-focus-kept"), waitRun, b5b);
  await run("p13 lifting plant:tok-fit-box turns f1 red", TB, lift("tok-fit-box"), fitRun, f1);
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
