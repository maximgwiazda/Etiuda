/* The editor with a section panel: what its sections owe the person.
 *
 *   node tests/desk-editor-sections.mjs
 *
 * Headless Chrome on the built engine page and the shipped sample catalog. What the eye and the hand find:
 *   es1 a Save refused for something in another section opens that section, says what is missing under the field and on the
 *       section's row, and writes nothing
 *   es2 unsaved work marks the sections that hold it and no other, the foot says so and the head has no dot; taken back, both clear
 *   es3 the open section, the language in hand and the caret are where they were after minimising and after the showcase
 *   es4 typing carried over a page loaded again opens each editor in its own section and language, the caret in its place
 *   es5 the editor is one size in every section, and nothing pressable of it lies under the round buttons
 *   es6 six minimised editors are offered in two rows, each still a third of full size or more
 *   es7 a removed alternative is offered back in every language, and the names come back after one text or steps
 *   es8 with a tick added for a new scenario, a title changed underneath is taken, after a kill too, and typing stays
 *   es9 an alternative named and left empty counts as unsaved and is refused at Save; a blank line shows as saved
 *   es10 a reply pinned to one language keeps its pin when no choice of language is drawn
 *   es11 the Undo of a removed alternative puts back that one alone, keeping what was typed since
 *   es12 typing for an entry gone from the catalog opens as a new entry, with the line at the top of its first section
 *   es13 typing made over one team's catalog opens nothing after another team's is taken
 *   es14 and it comes back once when its own catalog is on screen again, what was typed in the other kept apart
 *   es15 in a Polish conversation the editor of a reply, a scenario or a category opens on the Polish, the caret in it; a new reply or
 *        category on the first language
 *   es16 a new scenario refused at Save has the caret in the field the message stands under
 *   es17 asking for a scenario that is not there is said as a refusal
 *   es18 an entry deleted under unsaved typing: its editor says so, and the Undo of leaving it opens a new one holding what the
 *        boxes held
 *   es19 a supplied scenario's wording for a sentence cleared and saved: the field shows the catalog's, which a reply fills
 *   es20 Delete pressed in an editor with unsaved typing: its Undo brings back the entry and the typing
 *   es21 typing left for a catalog no longer in use, an editor's or Quick facts', stays out of the new one and comes back with it
 *   es22 a new revision of the catalog in use leaves a standing "Changes not saved" Undo, which brings the typing back, to a new
 *        entry where the revision took its own away
 *   es23 typing set aside is still in what a close confirmed keeps, while another editor's unsaved typing goes with the close
 *   es24 where the system cannot seal, typing set aside is counted by the close question with the open editors
 *   es25 while replies the person can see stand in a category, its editor's Delete is grey, why and how many after Reset, and no
 *        route deletes it
 *   es26 the sentence moves no button and takes two lines at most on a narrow foot, in either language
 *   es27 the last reply moved out while the editor stands: Delete lives again and the sentence is gone
 *   es28 retired replies alone do not hold a category: the editor and the Library delete it, and a reply that wakes stands under
 *        No category
 *   es29 where one editor fits, the one opened stands alone; the earlier one, sent to the button by itself, comes back as it was left
 *        when that one closes: typing, section, language, caret, selection and scroll
 *   es30 two side by side, the window made narrower and wider again: the one not in hand goes at once and comes back with its scroll,
 *        the caret staying in the one in hand
 *   es31 the interface's language changed with two editors standing and one away: each is scrolled as it was, to its foot too
 *   es32 a dialog opened over a standing editor and closed: the editor is scrolled as it was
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

const EXPECTED = 32;
let fails = 0, checks = 0;
const check = (ok, what, seen) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + what + (ok || seen === undefined ? "" : "\n         saw " + JSON.stringify(seen)));
  if (!ok) fails++;
};
const sleep = ms => new Promise(r => setTimeout(r, ms));

const lab = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-editor-sections-"));
fs.copyFileSync(E.ENGINE_PATH, path.join(lab, "etiuda.html"));
const SEED_CATALOG = fs.readFileSync(path.join(E.ROOT, "shell", "sample-catalog.ec"), "utf8");
const url = "file:///" + path.join(lab, "etiuda.html").replace(/\\/g, "/");
let browser = null;

/* `alone` gives the page a store of its own, so that nothing an earlier check saved is in it. */
async function boot(viewport, alone, doc, ui) {
  const page = await (alone ? await browser.createBrowserContext() : browser).newPage();
  await page.setViewport({ ...viewport, deviceScaleFactor: 1 });
  await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  await page.evaluateOnNewDocument(ui => {
    try {
      for (const [k, v] of [["eTourDone_v3", "1"], ["eTourInvite_v3", "1"], ["eFirstSigninSeen", "1"], ["eAgent", "Bench Agent"],
        ["eNameAsked", "1"], ["eTheme", "light"], ["eRail", "1"], ["eUiLang", ui]]) localStorage.setItem(k, v);
    } catch (e) {}
  }, ui || "en");
  await seatPage(page);
  await E.seedCatalog(page, doc || SEED_CATALOG);
  await page.goto(url, { waitUntil: "load", timeout: 60000 });
  await page.waitForFunction(() => !!document.getElementById("ecYes") || document.querySelectorAll("#list .card").length > 0, { timeout: 30000 });
  if (await page.$("#ecYes")) await page.click("#ecYes");
  await page.waitForFunction(() => document.querySelectorAll("#list .card").length > 0 && !document.getElementById("ecYes")
    && !document.querySelector(".e-launch-veil"), { timeout: 30000 });
  await page.keyboard.press("Escape");
  await sleep(300);
  return page;
}
const go = (page, sec) => page.click('#modalCard .edp-s[data-sec="' + sec + '"]');
/* Where the person is in the editor in hand. */
const where = page => page.evaluate(() => {
  const card = document.getElementById("modalCard"), at = document.activeElement;
  const on = card.querySelector(".edp-s.edp-on"), tab = card.querySelector(".lang-tabs button.on");
  return { sec: on ? on.getAttribute("data-sec") : "", lang: tab ? tab.getAttribute("data-l") : "",
    at: at && card.contains(at) ? at.id : "", caret: at && typeof at.selectionStart === "number" ? at.selectionStart : -1,
    title: (card.querySelector(".modal-name") || {}).textContent || "" };
});
const rows = page => page.evaluate(() => {
  const card = document.getElementById("modalCard");
  return { dots: [...card.querySelectorAll(".edp-s")].filter(b => { const d = b.querySelector(".edp-dot"); return d && !d.hidden; })
    .map(b => b.getAttribute("data-sec")), status: (card.querySelector(".edp-status") || {}).textContent || "",
    head: getComputedStyle(card.querySelector("h2"), "::before").content !== "none" };
});
const caretAt = (page, sel, n) => page.evaluate((sel, n) => { const el = document.querySelector("#modalCard " + sel);
  el.focus(); el.setSelectionRange(n, n); el.dispatchEvent(new KeyboardEvent("keyup", { key: "ArrowLeft", bubbles: true })); }, sel, n);

try {
  browser = await puppeteer.launch({ executablePath: E.browserPath("chrome"), headless: true,
    args: ["--hide-scrollbars"], protocolTimeout: 120000 });
  const p = await boot({ width: 1600, height: 1000 });
  const ids = await p.evaluate(() => cards.slice(0, 2).map(c => c.id));

  await p.evaluate(id => openCardEditor(id), ids[0]); await sleep(250);
  const title0 = await p.evaluate(id => findCard(id).t, ids[0]);
  await p.evaluate(() => { const el = document.querySelector("#modalCard #me_t_en"); el.value = ""; el.dispatchEvent(new Event("input", { bubbles: true })); });
  await go(p, "keys");
  await p.click("#meSave"); await sleep(250);
  const r1 = await p.evaluate(id => {
    const card = document.getElementById("modalCard"), m = card.querySelector(".edp-missing");
    return { sec: card.querySelector(".edp-s.edp-on").getAttribute("data-sec"), said: m ? m.textContent : "", shown: !!m && m.getClientRects().length > 0,
      row: (card.querySelector('.edp-s[data-sec="content"] .edp-says') || {}).textContent, stored: findCard(id).t };
  }, ids[0]);
  check(r1.sec === "content" && r1.said === "Required" && r1.shown && r1.row === "Something is missing" && r1.stored === title0,
    "es1 a Save refused for the title, pressed in Keywords, opens Content, says what is missing there and on its row, and writes nothing", r1);
  await p.evaluate(() => closeAllDialogs()); await sleep(250);

  await p.evaluate(id => openCardEditor(id), ids[0]); await sleep(250);
  const clean = await rows(p);
  await go(p, "keys");
  const before = await p.$eval("#me_k", el => el.value);
  await p.type("#me_k", " lantern"); await sleep(200);
  const typed = await rows(p);
  await p.$eval("#me_k", (el, v) => { el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); }, before); await sleep(200);
  const back = await rows(p);
  check(!clean.dots.length && !clean.head && !clean.status && typed.dots.join() === "keys" && !typed.head && typed.status === "Not saved yet"
    && !back.dots.length && !back.head && !back.status,
    "es2 typing in Keywords marks that section alone and the foot with it, no dot in the head; taken back, both clear", { clean, typed, back });
  await p.evaluate(() => closeAllDialogs()); await sleep(250);

  await p.evaluate(id => openCardEditor(id), ids[0]); await sleep(250);
  await p.click('#modalCard .lang-tabs button[data-l="pl"]');
  await caretAt(p, "#me_body_pl", 3);
  const at0 = await where(p);
  await p.click("#modalMin"); await sleep(400);
  await p.click("#edFab"); await sleep(400);
  const at1 = await where(p);
  await p.evaluate(() => openIntentEditor(intentOrder[0])); await sleep(250);
  await p.evaluate(() => openCategoryEditor(catOrder[0], true)); await sleep(250);
  await go(p, "look");
  await p.evaluate(() => edToDesk()); await sleep(400);
  await p.click("#edFab"); await sleep(500);
  const show = await p.evaluate(() => document.getElementById("modal").classList.contains("ed-show"));
  await p.keyboard.press("1"); await sleep(400);
  const at2 = await where(p);
  check(at0.sec === "content" && at0.lang === "pl" && at0.at === "me_body_pl" && at0.caret === 3 && show
    && [at1, at2].every(x => x.sec === at0.sec && x.lang === at0.lang && x.at === at0.at && x.caret === at0.caret),
    "es3 the section, the language and the caret are where they were after minimising and after the showcase", { at0, at1, show, at2 });
  await p.evaluate(() => closeAllDialogs()); await sleep(300);

  const t = await boot({ width: 1600, height: 1000 });
  await t.evaluate(id => openCardEditor(id), ids[0]); await sleep(250);
  await go(t, "keys");
  await t.type("#me_k", " lantern");
  await t.click("#modalMin"); await sleep(300);
  await t.evaluate(id => openCardEditor(id), ids[1]); await sleep(250);
  await t.click('#modalCard .lang-tabs button[data-l="pl"]');
  await t.evaluate(() => { const el = document.querySelector("#modalCard #me_body_pl"); el.value = "Dopisek. " + el.value;
    el.dispatchEvent(new Event("input", { bubbles: true })); });
  await caretAt(t, "#me_body_pl", 4);
  await sleep(700);
  const was = await where(t);
  await t.reload({ waitUntil: "load" });
  await t.waitForFunction(() => document.querySelectorAll("#modal .modal-card").length > 1 && !!document.querySelector("#modalCard .edp"), { timeout: 30000 });
  await sleep(500);
  const now = await where(t);
  const other = await t.evaluate(() => [...document.querySelectorAll("#modal .ed-shell")].map(sh => ({
    sec: (sh.querySelector(".edp-s.edp-on") || { getAttribute: () => "" }).getAttribute("data-sec"),
    keys: (sh.querySelector('[data-ed-id="me_k"]') || {}).value || "" })));
  check(was.sec === "content" && was.lang === "pl" && was.caret === 4 && now.sec === was.sec && now.lang === was.lang && now.at === was.at
    && now.caret === was.caret && now.title === was.title && other.length === 1 && other[0].sec === "keys" && other[0].keys.includes("lantern"),
    "es4 after a page loaded again each editor opens in its own section and language with its typing, the caret in its place", { was, now, other });
  await t.close();

  const sizes = async page => page.evaluate(async () => {
    const card = document.getElementById("modalCard"), out = [];
    for (const b of card.querySelectorAll(".edp-s")) { b.click(); await new Promise(r => setTimeout(r, 30)); out.push(card.offsetWidth + "x" + card.offsetHeight); }
    return [...new Set(out)];
  });
  /* Every control of the card against every round button showing. */
  const under = page => page.evaluate(() => {
    const fabs = [...document.querySelectorAll("#fabStack .fab")].filter(f => f.getClientRects().length && getComputedStyle(f).visibility !== "hidden")
      .map(f => f.getBoundingClientRect());
    const hit = [...document.querySelectorAll("#modalCard button, #modalCard input, #modalCard textarea")].filter(el => {
      if (!el.getClientRects().length) return false;
      const r = el.getBoundingClientRect(), c = el.closest(".edp-page");
      const clip = c ? c.getBoundingClientRect() : r;
      const top = Math.max(r.top, clip.top), bottom = Math.min(r.bottom, clip.bottom);
      return fabs.some(f => r.left < f.right && r.right > f.left && top < f.bottom && bottom > f.top && bottom > top);
    }).map(el => el.id || el.className);
    return { fabs: fabs.length, hit };
  });
  await p.evaluate(id => openCardEditor(id), ids[0]); await sleep(300);
  const wide = await sizes(p);
  const n = await boot({ width: 800, height: 700 });
  await n.evaluate(id => openCardEditor(id), ids[0]); await sleep(400);
  const narrow = await under(n);
  await n.close();
  check(wide.length === 1 && wide[0] === "760x620" && narrow.fabs > 0 && !narrow.hit.length,
    "es5 the editor is 760 by 620 in every section, and at 800 by 700 nothing pressable of it lies under a round button", { wide, narrow });
  await p.evaluate(() => closeAllDialogs()); await sleep(300);

  await p.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  await p.evaluate(() => {
    openCardEditor(cards[0].id); openCardEditor(cards[1].id); openCardEditor(cards[2].id);
    openIntentEditor(intentOrder[0]); openIntentEditor(intentOrder[1]); openCategoryEditor(catOrder[0], true);
  });
  await sleep(400);
  await p.evaluate(() => edToDesk()); await sleep(400);
  await p.click("#edFab"); await sleep(600);
  const r6 = await p.evaluate(() => {
    const boxes = [...document.querySelectorAll("#modal .modal-card.ed-min")].map(e => e.getBoundingClientRect());
    return { n: boxes.length, tops: [...new Set(boxes.map(b => Math.round(b.top)))].length, least: Math.min(...boxes.map(b => b.width / 760)),
      inside: boxes.every(b => b.left >= 0 && b.right <= innerWidth && b.top >= 0 && b.bottom <= innerHeight) };
  });
  check(r6.n === 6 && r6.tops === 2 && r6.least >= 1 / 3 && r6.inside,
    "es6 six minimised editors are offered in two rows, each a third of full size or more, all inside the window", r6);
  await p.close();

  /* What stands on the page, and how a part of the editor on `id` is scrolled, wherever that editor is. */
  const standing = page => page.evaluate(() => ({ names: [...document.querySelectorAll("#modal .modal-card:not(.ed-ghost)")].filter(c => c.getClientRects().length)
      .map(c => c.querySelector(".modal-name").textContent), fab: document.getElementById("edFab").hidden ? "" : document.querySelector("#edFab .fab-badge").textContent,
    amber: document.getElementById("edFab").classList.contains("unsaved") }));
  const scrolled = page => page.evaluate(() => { const e = document.querySelector("#modalCard .edp-page:not([hidden])"); return Math.round(e.scrollTop); });
  const w1 = await boot({ width: 1440, height: 640 }, true);
  const names = await w1.evaluate(ids => ids.map(id => findCard(id).t), ids);
  await w1.evaluate(id => openCardEditor(id), ids[0]); await sleep(300);
  await w1.click('#modalCard .lang-tabs button[data-l="pl"]');
  await w1.evaluate(() => { const el = document.querySelector("#modalCard #me_body_pl"); el.value = "Dopisek. " + el.value;
    el.dispatchEvent(new Event("input", { bubbles: true })); el.focus({ preventScroll: true }); el.setSelectionRange(2, 6);
    document.querySelector("#modalCard .edp-page:not([hidden])").scrollTop = 60; });
  await sleep(200);
  const state29 = async () => ({ ...await where(w1), end: await w1.evaluate(() => document.activeElement.selectionEnd),
    text: await w1.evaluate(() => document.querySelector("#modalCard #me_body_pl").value.slice(0, 9)), scroll: await scrolled(w1) });
  const left29 = await state29();
  await w1.evaluate(id => openCardEditor(id), ids[1]); await sleep(300);
  const over29 = await standing(w1);
  await w1.click("#modalX"); await sleep(400);
  const back29 = await state29(), after29 = await standing(w1);
  check(left29.scroll > 0 && left29.caret === 2 && over29.names.join() === names[1] && over29.fab === "1" && over29.amber
    && JSON.stringify(back29) === JSON.stringify(left29) && after29.names.join() === names[0] && after29.fab === "",
    "es29 where one fits, the editor opened stands alone, and the earlier one comes back as it was left when that one closes", { left29, over29, back29, after29 });
  await w1.evaluate(() => closeAllDialogs()); await sleep(300);

  await w1.setViewport({ width: 1600, height: 640, deviceScaleFactor: 1 }); await sleep(400);
  await w1.evaluate(id => openCardEditor(id), ids[0]); await sleep(300);
  await w1.evaluate(() => { document.querySelector("#modalCard .edp-page:not([hidden])").scrollTop = 60; });
  const kept30 = await scrolled(w1);
  await w1.evaluate(id => openCardEditor(id), ids[1]); await sleep(300);
  await caretAt(w1, "#me_t_en", 3);
  const two30 = await standing(w1);
  await w1.setViewport({ width: 1440, height: 640, deviceScaleFactor: 1 }); await sleep(100);
  const one30 = await standing(w1);
  await w1.setViewport({ width: 1600, height: 640, deviceScaleFactor: 1 }); await sleep(600);
  const again30 = await standing(w1), hand30 = await where(w1);
  const shell30 = await w1.evaluate(() => Math.round(document.querySelector("#modal .ed-shell .edp-page:not([hidden])").scrollTop));
  await w1.evaluate(() => closeAllDialogs()); await sleep(300);

  /* Every editor's open page scrolled, by its English title, the one in hand to its foot: a card drawn taller for a moment would cut that short. */
  const pageAt = () => w1.evaluate(() => { const out = {};
    document.querySelectorAll("#modal .modal-card").forEach(c => { const e = c.querySelector(".edp-page:not([hidden])");
      if (e) out[c.querySelector('#me_t_en, [data-ed-id="me_t_en"]').value] = [Math.round(e.scrollTop), Math.round(e.scrollHeight - e.clientHeight)]; }); return out; });
  const scrollTo = y => w1.evaluate(y => { document.querySelector("#modalCard .edp-page:not([hidden])").scrollTop = y; }, y);
  const third = await w1.evaluate(() => cards[2].id);
  const y31 = [30, 40, 25];
  for (const [i, id] of [ids[0], ids[1], third].entries()) { await w1.evaluate(id => openCardEditor(id), id); await sleep(300); await scrollTo(y31[i]); }
  await w1.evaluate(id => openCardEditor(id), ids[0]); await sleep(300); await scrollTo(9999);
  const before31 = await pageAt(), stood31 = await standing(w1);
  await w1.evaluate(() => setUiLang("pl")); await sleep(600);
  const polish31 = await w1.evaluate(() => [...document.querySelectorAll("#modal .modal-card h2 .modal-t")].every(t => !/Edit/.test(t.textContent)));
  const during31 = await pageAt();
  await w1.click("#modalX"); await sleep(400);   // the one away for room comes back
  const after31 = await pageAt();
  await w1.evaluate(() => { closeAllDialogs(); setUiLang("en"); }); await sleep(400);
  const at31 = [names[0], names[1], await w1.evaluate(id => findCard(id).t, third)];
  await w1.evaluate(id => openCardEditor(id), ids[0]); await sleep(300); await scrollTo(9999);
  const before32 = (await pageAt())[names[0]];
  await w1.evaluate(() => openDialog({ title: "Over it", body: "<p>Words</p>" })); await sleep(300);
  const over32 = await w1.evaluate(() => document.querySelector("#modalCard .edp") === null);
  await w1.click("#modalX"); await sleep(400);
  const after32 = (await pageAt())[names[0]];
  await w1.close();
  check(polish31 && stood31.names.length === 2 && stood31.fab === "1" && at31.every((n, i) => before31[n] && (stood31.names.includes(n) ? before31[n][0] > 0 : true))
    && stood31.names.every(n => during31[n][0] === before31[n][0]) && after31[at31[1]][0] === 40 && after31[at31[2]][0] === 25 && before31[at31[0]][0] === before31[at31[0]][1],
    "es31 a change of the interface's language leaves every editor scrolled as it was, standing or away", { before31, stood31, polish31, during31, after31 });
  check(over32 && before32[0] > 0 && before32[0] === before32[1] && after32[0] === before32[0],
    "es32 a dialog opened over an editor and closed leaves it scrolled as it was", { before32, over32, after32 });
  check(two30.names.length === 2 && one30.names.join() === names[1] && one30.fab === "1" && again30.names.length === 2 && again30.fab === ""
    && kept30 > 0 && shell30 === kept30 && hand30.title === names[1] && hand30.at === "me_t_en" && hand30.caret === 3,
    "es30 narrower, the editor not in hand goes at once; wider, it comes back with its scroll and the caret stays in the one in hand",
    { two30, one30, again30, hand30, kept30, shell30 });

  /* The alternatives of a reply, in every language, as the form holds them. */
  const held = page => page.evaluate(() => [...document.querySelectorAll('#modalCard textarea[data-me-body]')].map(el => el.getAttribute("data-l") + ":" + el.value));
  const layout = async (page, shape) => { await go(page, "layout"); await page.click('#modalCard .edp-radio[data-shape="' + shape + '"]'); await go(page, "content"); };
  const fill = page => page.evaluate(() => document.querySelectorAll("#modalCard .lang-pane").forEach(pane => pane.querySelectorAll(".me-bl").forEach((r, k) => {
    for (const [sel, word] of [[".me-bl-name", "Name "], ["textarea", "Words "]]) {
      const el = r.querySelector(sel);
      if (!el) continue;
      el.value = word + (k + 1) + " " + pane.getAttribute("data-l"); el.dispatchEvent(new Event("input", { bubbles: true }));
    }
  })));
  const clickUndo = page => page.evaluate(() => { const u = document.getElementById("eUndoBtn"); if (u) u.click(); return !!u; });

  const a = await boot({ width: 1600, height: 1000 }, true);
  await a.evaluate(id => openCardEditor(id), ids[1]); await sleep(300);
  await layout(a, "alts");
  await a.click("#modalCard .lang-pane.on .me-add-block"); await sleep(150);
  await fill(a); await sleep(150);
  const full = await held(a);
  await a.click("#modalCard .lang-pane.on .me-bl .me-bl-x"); await sleep(250);
  const less = await held(a);
  const offered = await clickUndo(a); await sleep(250);
  const again = await held(a);
  await layout(a, "plain"); await layout(a, "alts"); await sleep(150);
  const renamed = await held(a);
  await layout(a, "steps"); await layout(a, "alts"); await sleep(150);
  const renamed2 = await held(a);
  check(full.length === 2 && full.every(x => x.includes("Name 3")) && less.every(x => !x.includes("Words 1")) && offered
    && again.join() === full.join() && renamed.join() === full.join() && renamed2.join() === full.join(),
    "es7 a removed alternative is offered back in every language, and the names come back after one text or steps", { full, less, offered, again, renamed, renamed2 });
  await a.close();

  /* A new scenario adds a tick to the form; then the reply's title changes underneath. */
  const withTick = async page => {
    await page.evaluate(id => openCardEditor(id), ids[0]); await sleep(300);
    await go(page, "keys"); await page.type("#me_k", " lantern");
    await go(page, "scn");
    await page.click("#meNewScn"); await sleep(300);
    await page.type("#ie_topic_en", "Harbour quay");
    await page.click("#ieSave"); await sleep(400);
    await page.click("#modalX"); await sleep(400);
    await go(page, "content");
  };
  const form = page => page.evaluate(() => { const c = document.getElementById("modalCard"), t = c.querySelector("#me_t_en");
    return { title: t ? t.value : "", keys: (c.querySelector("#me_k") || {}).value || "", ticks: c.querySelectorAll("#meIntents input:checked").length }; });
  const m = await boot({ width: 1600, height: 1000 }, true);
  await withTick(m);
  const typedForm = await form(m);
  await m.evaluate(id => { findCard(id).t = "The newer title"; edCatalogTaken(true); render(); }, ids[0]); await sleep(700);
  const merged = await form(m);
  await m.click("#meSave"); await sleep(500);
  const saved = await m.evaluate(id => findCard(id).t, ids[0]);
  await m.close();
  const k = await boot({ width: 1600, height: 1000 }, true);
  await withTick(k);
  await sleep(700);
  const kTyped = await form(k);
  await k.evaluate(id => { putOverride(id, { t: "The newer title" }); savePack(); }, ids[0]); await sleep(300);
  await k.reload({ waitUntil: "load" });
  await k.waitForFunction(() => !!document.querySelector("#modalCard .edp"), { timeout: 30000 }); await sleep(700);
  const restored = await form(k);
  await k.close();
  check(merged.title === "The newer title" && merged.keys === typedForm.keys && merged.ticks === typedForm.ticks && saved === "The newer title"
    && restored.title === "The newer title" && restored.keys === kTyped.keys && restored.ticks === kTyped.ticks,
    "es8 with a tick added for a new scenario, a title changed underneath is taken, after a kill too, and the typing and the tick stay", { typedForm, merged, saved, kTyped, restored });

  const n3 = await boot({ width: 1600, height: 1000 }, true);
  await n3.evaluate(id => openCardEditor(id), ids[1]); await sleep(300);
  await layout(n3, "alts"); await fill(n3); await sleep(150);
  await n3.click("#meSave"); await sleep(400);
  const stored0 = await n3.evaluate(id => findCard(id).body, ids[1]);
  await n3.click("#modalCard .lang-pane.on .me-add-block"); await sleep(150);
  await n3.type("#modalCard .lang-pane.on .me-bl:nth-child(3) .me-bl-name", "Only a name"); await sleep(200);
  const dirty = await rows(n3);
  await go(n3, "keys");
  await n3.click("#meSave"); await sleep(400);
  const refused = await n3.evaluate(id => { const c = document.getElementById("modalCard"), miss = c.querySelector(".edp-missing");
    return { sec: c.querySelector(".edp-s.edp-on").getAttribute("data-sec"), said: miss ? miss.textContent : "",
      under: !!miss && !!miss.closest(".me-bl") && [...miss.closest(".me-blocks").children].indexOf(miss.closest(".me-bl")), body: findCard(id).body }; }, ids[1]);
  await n3.type("#modalCard .lang-pane.on .me-bl:nth-child(3) textarea", "first line");
  await n3.keyboard.press("Enter"); await n3.keyboard.press("Enter"); await n3.keyboard.type("second line");
  await n3.focus("#modalCard .lang-pane.on .me-bl:nth-child(1) textarea"); await sleep(200);
  const shown = await n3.$eval("#modalCard .lang-pane.on .me-bl:nth-child(3) textarea", el => el.value);
  check(dirty.status === "Not saved yet" && refused.sec === "content" && refused.said && refused.under === 2 && refused.body === stored0 && shown === "first line\nsecond line",
    "es9 an alternative named and left empty counts as unsaved, Save points at its text and writes nothing, and a blank line in a block shows as it is saved", { dirty, refused, shown });
  await n3.close();

  const one = await boot({ width: 1600, height: 1000 }, true);
  await one.evaluate(id => openCardEditor(id), ids[1]); await sleep(300);
  await go(one, "layout"); await one.click('#modalCard .edp-radio[data-v="en"]');
  await one.click("#meSave"); await sleep(400);
  await one.click("#modalX"); await sleep(400);
  const pinned = await one.evaluate(id => findCard(id).lockLang, ids[1]);
  await one.evaluate(id => { CONTENT_LANGS.splice(1); openCardEditor(id); }, ids[1]); await sleep(300);
  await go(one, "keys"); await one.type("#me_k", " lantern");
  await one.click("#meSave"); await sleep(400);
  const kept = await one.evaluate(id => ({ lock: findCard(id).lockLang, keys: findCard(id).k }), ids[1]);
  check(pinned === "en" && kept.lock === "en" && /lantern/.test(kept.keys),
    "es10 a reply pinned to one language keeps its pin when saved with one language and no choice drawn", { pinned, kept });
  await one.close();

  const u = await boot({ width: 1600, height: 1000 }, true);
  await u.evaluate(id => openCardEditor(id), ids[1]); await sleep(300);
  await layout(u, "alts");
  await u.click("#modalCard .lang-pane.on .me-add-block"); await sleep(150);
  await fill(u); await sleep(150);
  const block = (n, what) => "#modalCard .lang-pane.on .me-bl:nth-child(" + n + ") " + what;
  const more = (sel, words) => u.$eval(sel, (el, w) => { el.value += w; el.dispatchEvent(new Event("input", { bubbles: true })); }, words);
  await u.click(block(1, ".me-bl-x")); await sleep(250);
  await more(block(1, "textarea"), " typed since"); await sleep(150);
  await clickUndo(u); await sleep(250);
  const three = await held(u);
  /* Down to two, and then one of those taken, which leaves one text. */
  await u.click(block(3, ".me-bl-x")); await sleep(250);
  await u.click(block(2, ".me-bl-x")); await sleep(250);
  await more("#modalCard #me_body_en", " and more"); await sleep(150);
  await clickUndo(u); await sleep(250);
  const two = await held(u);
  const words = (l, ks, added) => l + ":" + ks.map(k => "[alt: Name " + k + " " + l + "]\nWords " + k + " " + l + (added[k] || "")).join("\n\n");
  check(three.join("|") === [words("en", [1, 2, 3], { 2: " typed since" }), words("pl", [1, 2, 3], {})].join("|")
    && two.join("|") === [words("en", [1, 2], { 1: " and more", 2: " typed since" }), words("pl", [1, 2], {})].join("|"),
    "es11 the Undo of a removal puts back that block alone, at its place in each language, and keeps what was typed since, also where one text was left", { three, two });
  await u.close();

  /* Each editor of a window: its button, the line leading its first section and everything its boxes hold. */
  const windows = page => page.evaluate(() => [...document.querySelectorAll("#modal .modal-card")].map(c => {
    const first = c.querySelector(".edp-in > :first-child");
    return { press: (c.querySelector(".modal-actions .btn.primary") || {}).textContent || "",
      line: first && first.classList.contains("modal-note") ? first.textContent : "",
      held: [...c.querySelectorAll("input, textarea")].map(e => e.value).join("|") };
  }).sort((x, y) => x.line < y.line ? -1 : 1));
  const lines = ["category", "reply", "scenario"].map(w => "This " + w + " is no longer in the catalog. Create adds it as your own.");
  const g = await boot({ width: 1600, height: 1000 }, true);
  await g.evaluate(() => openCategoryEditor(null, true)); await sleep(300);
  await g.type("#modalCard #ce_name_en", "Harbour"); await g.click("#modalCard #ceSave"); await sleep(400);
  await g.click("#modalX"); await sleep(400);
  const own = await g.evaluate(() => Object.keys(pack.customCats)[0]);
  await g.evaluate(k => openCategoryEditor(k), own); await sleep(300);
  await g.type("#modalCard #ce_name_en", " quay"); await g.click("#modalMin"); await sleep(300);
  await g.evaluate(() => openIntentEditor(0)); await sleep(300);
  await g.type("#modalCard #ie_topic_en", " beacon"); await g.click("#modalMin"); await sleep(300);
  await g.evaluate(id => openCardEditor(id), ids[1]); await sleep(300);
  await go(g, "keys"); await g.type("#modalCard #me_k", " lantern"); await sleep(700);
  await g.evaluate((id, k) => { pack.removed.push(id); pack.intentRemoved = (pack.intentRemoved || []).concat(intentIdAt(0));
    delete pack.customCats[k]; savePack(); }, ids[1], own); await sleep(300);
  await g.reload({ waitUntil: "load" });
  await g.waitForFunction(() => !!document.querySelector("#modalCard .edp"), { timeout: 30000 }); await sleep(900);
  const after = await windows(g);
  await g.close();
  const h = await boot({ width: 1600, height: 1000 }, true);
  await h.evaluate(id => openCardEditor(id), ids[1]); await sleep(300);
  await go(h, "keys"); await h.type("#modalCard #me_k", " lantern");
  await h.evaluate(id => { pack.removed.push(id); edCatalogTaken(true); render(); }, ids[1]); await sleep(900);
  const open = await windows(h);
  const count = await h.evaluate(() => cards.length);
  await h.click("#modalCard #meSave"); await sleep(600);
  const made = await h.evaluate(n => ({ more: cards.length - n, keys: cards.filter(c => /lantern/.test(c.k || "")).length }), count);
  await h.close();
  check(after.length === 3 && after.every((w, i) => w.press === "Create" && w.line === lines[i]
      && [/quay/, /lantern/, /beacon/][i].test(w.held))
    && open.length === 1 && open[0].press === "Create" && open[0].line === lines[1] && /lantern/.test(open[0].held) && made.keys === 1,
    "es12 typing for an entry gone from the catalog opens as a new one that says so, after a load and in an open editor", { after: after.map(w => [w.press, w.line, w.held.slice(0, 90)]), open: open.map(w => [w.press, w.line]), made });

  /* Another team's catalog, holding one of the two replies typed in and not the other. */
  const elsewhere = JSON.parse(SEED_CATALOG);
  elsewhere.id = "second-shop";
  elsewhere.cards = elsewhere.cards.filter(c => c.id !== ids[1]);
  const j = await boot({ width: 1600, height: 1000 }, true);
  await j.evaluate(id => openCardEditor(id), ids[0]); await sleep(300);
  await go(j, "keys"); await j.type("#modalCard #me_k", " quay"); await j.click("#modalMin"); await sleep(300);
  await j.evaluate(id => openCardEditor(id), ids[1]); await sleep(300);
  await go(j, "keys"); await j.type("#modalCard #me_k", " lantern"); await sleep(700);
  await E.seedCatalog(j, JSON.stringify(elsewhere));
  await j.evaluate(c => activateCatalog(parseCatalogFile(c), {}), JSON.stringify(elsewhere)); await sleep(900);
  const aside = await j.evaluate(() => ({ layer: eLayer(), held: JSON.stringify(heldTyping().editors) }));
  await j.reload({ waitUntil: "load" });
  await j.waitForFunction(() => !!document.getElementById("ecYes") || document.querySelectorAll("#list .card").length > 0, { timeout: 30000 });
  if (await j.$("#ecYes")) await j.click("#ecYes");
  await sleep(2000);
  const there = await j.evaluate(() => ({ layer: eLayer(), editors: [...document.querySelectorAll("#modal .modal-card .edp")].length }));
  /* The words typed into each editor, after what its catalog gave the box. */
  const inBoxes = () => j.evaluate(() => [...document.querySelectorAll("#modal .modal-card")].map(c => c.querySelector('#me_k, [data-ed-id="me_k"]'))
    .filter(Boolean).map(e => (e.value.match(/quay|lantern|harbour/g) || []).join("+")).sort().join());
  const turnTo = async doc => { await E.seedCatalog(j, doc); await j.evaluate(c => activateCatalog(parseCatalogFile(c), {}), doc); await sleep(1500); };
  await j.evaluate(id => openCardEditor(id), ids[0]); await sleep(300);
  await go(j, "keys"); await j.type("#modalCard #me_k", " harbour"); await sleep(700);
  await turnTo(SEED_CATALOG);
  const atSwitch = await inBoxes();
  await j.reload({ waitUntil: "load" });
  await j.waitForFunction(() => !!document.querySelector("#modalCard .edp"), { timeout: 8000 }).catch(() => {}); await sleep(2000);
  const atStart = await inBoxes();
  await turnTo(JSON.stringify(elsewhere));
  const inOther = await inBoxes();
  await j.close();
  check(/quay/.test(aside.held) && /lantern/.test(aside.held) && there.layer === aside.layer && there.editors === 0,
    "es13 typing made over one team's catalog opens nothing in another's", { held: aside.held.length, there });
  check(atSwitch === "harbour,lantern,quay" && atStart === "lantern,quay" && inOther === "harbour,lantern,quay",
    "es14 typing waits for its own catalog and comes back there once, at the switch or the start, beside what was typed in the other", { atSwitch, atStart, inOther });

  const l = await boot({ width: 1440, height: 900 }, true);
  const inHand = () => l.evaluate(() => {
    const card = document.getElementById("modalCard"), tab = card.querySelector(".lang-tabs button.on");
    return (tab ? tab.getAttribute("data-l") + " " : "") + document.activeElement.id;
  });
  const shut = async () => { await l.evaluate(() => closeAllDialogs()); await sleep(250); };
  const pencil = async () => {
    const sel = '#list .card[data-id="' + ids[0] + '"]';
    await l.hover(sel); await l.click(sel + ' [data-act="edit"]'); await sleep(300);
  };
  const opened = {};
  await l.evaluate(() => setLang("pl")); await sleep(300);
  await pencil(); opened.reply = await inHand(); await shut();
  await l.evaluate(() => openIntentEditor(0)); await sleep(300); opened.scenario = await inHand(); await shut();
  await l.evaluate(id => openCategoryEditor(findCard(id).c), ids[0]); await sleep(300); opened.category = await inHand(); await shut();
  await l.evaluate(() => openCategoryEditor(null)); await sleep(300); opened.freshCategory = await inHand(); await shut();
  await l.evaluate(() => openCardEditor(null)); await sleep(300); opened.fresh = await inHand(); await shut();
  await l.evaluate(() => setLang("en")); await sleep(300);
  await pencil(); opened.english = await inHand(); await shut();
  check(opened.reply === "pl me_t_pl" && opened.scenario === "pl ie_topic_pl"
      && opened.category === "ce_name_pl" && opened.freshCategory === "ce_name_en"
      && opened.fresh === "en me_t_en" && opened.english === "en me_t_en",
    "es15 an editor opens on the conversation's language, its field in hand, and a new one on the first", opened);

  await l.evaluate(() => openIntentEditor(null)); await sleep(300);
  await l.click("#ieSave"); await sleep(250);
  const missed = await l.evaluate(() => {
    const said = document.querySelector("#modalCard .edp-missing"), at = document.activeElement;
    const field = said && said.closest(".mf") && said.closest(".mf").querySelector("input");
    return { at: at.id, under: field ? field.id : "" };
  });
  await shut();
  check(missed.under === "ie_topic_en" && missed.at === missed.under,
    "es16 a refused new scenario has the caret in the field the message stands beside", missed);

  await l.evaluate(() => openIntentEditor(-1)); await sleep(250);
  const gone = await l.evaluate(() => ({ cls: document.getElementById("toast").className, said: document.getElementById("toast").textContent,
    editor: !document.getElementById("modal").hidden }));
  await l.close();
  check(/\brefusal\b/.test(gone.cls) && gone.said === "Scenario not found" && !gone.editor,
    "es17 a scenario that is not there is said as a refusal, and no editor opens", gone);
  /* Each kind: typed, minimised, the entry deleted, the editor brought back, closed, and its typing asked for again. */
  const gp = await boot({ width: 1600, height: 1000 }, true);
  const inHandNow = async () => (await windows(gp))[0] || { press: "", line: "", held: "" };
  const deleted = async (open, field, words, away) => {
    await gp.evaluate(open); await sleep(300);
    if (field === "#me_k") await go(gp, "keys");
    await gp.type("#modalCard " + field, words); await gp.click("#modalMin"); await sleep(300);
    await gp.evaluate(away); await sleep(400);
    await gp.click("#edFab"); await sleep(600);
    const said = await gp.evaluate(() => (document.querySelector("#modalCard > .modal-note") || { textContent: "" }).textContent);
    await gp.click("#modalX"); await sleep(500);
    await gp.click("#eUndoBtn"); await sleep(600);
    const w = await inHandNow(), boxes = await gp.evaluate(() => [...document.querySelectorAll("#modalCard input, #modalCard textarea")].map(e => e.value));
    await gp.evaluate(() => closeAllDialogs()); await sleep(300);
    return { said, press: w.press, line: w.line, held: w.held.includes(words), boxes };
  };
  /* The person's own reply, so that nothing but the editor holds its words once it is gone. */
  await gp.evaluate(() => openCardEditor(null, catOrder[0])); await sleep(300);
  await gp.type("#modalCard #me_t_en", "Own title"); await gp.type("#modalCard #me_body_en", "Own body");
  await gp.click("#modalCard #meSave"); await sleep(600);
  await gp.evaluate(() => closeAllDialogs()); await sleep(300);
  const reply = await deleted("openCardEditor(pack.custom[0].id)", "#me_k", " lantern", "removeCard(pack.custom[0].id)");
  const scenario = await deleted("openIntentEditor(0)", "#ie_topic_en", " beacon", "removeIntent(intentIdAt(0))");
  await gp.evaluate(() => openCategoryEditor(null, true)); await sleep(300);
  await gp.type("#modalCard #ce_name_en", "Harbour"); await gp.click("#modalCard #ceSave"); await sleep(600);
  await gp.evaluate(() => closeAllDialogs()); await sleep(300);
  const category = await deleted("openCategoryEditor(Object.keys(pack.customCats)[0])", "#ce_name_en", " quay",
    "removeCategory(Object.keys(pack.customCats)[0])");
  await gp.close();
  const goneLines = ["reply", "scenario", "category"].map(w => "This " + w + " is no longer in the catalog, so nothing here can be saved. The text can still be copied.");
  const got = [reply, scenario, category];
  check(got.every((g, i) => g.said === goneLines[i] && g.press === "Create" && g.held && g.line === [lines[1], lines[2], lines[0]][i])
      && reply.boxes.includes("Own title") && reply.boxes.includes("Own body"),
    "es18 an entry deleted under unsaved typing: the editor says so, and the Undo of leaving it opens a new one holding what the boxes held",
    got.map(g => [g.said.slice(0, 40), g.press, g.line.slice(0, 40), g.held, g.boxes.slice(0, 4)]));
  const n19 = await boot({ width: 1600, height: 1000 }, true);
  await n19.evaluate(() => openIntentEditor(0)); await sleep(300);
  const sentence = () => n19.evaluate(() => ({ fields: ["en", "pl"].map(l => document.querySelector("#modalCard #ie_clause_" + l).value),
    filled: ["en", "pl"].map(l => intentArr("clause", l)[0]), kept: JSON.stringify(pack.intentOverrides),
    status: document.querySelector("#modalCard .edp-status").textContent }));
  const delivered = (await sentence()).filled;
  await n19.evaluate(() => ["en", "pl"].forEach(l => { const el = document.querySelector("#modalCard #ie_clause_" + l);
    el.value = ""; el.dispatchEvent(new Event("input", { bubbles: true })); }));
  await n19.click("#modalCard #ieSave"); await sleep(600);
  const cleared = await sentence();
  await n19.close();
  check(delivered.every(Boolean) && cleared.fields.join("|") === delivered.join("|") && cleared.filled.join("|") === delivered.join("|")
      && cleared.kept === "{}" && cleared.status === "Saved",
    "es19 a supplied scenario's wording for a sentence, cleared and saved, shows the catalog's in its field, which is what a reply fills", { delivered, cleared });
  const dp = await boot({ width: 1600, height: 1000 }, true);
  const pressedDelete = async (open, field, words, del, back) => {
    await dp.evaluate(open); await sleep(300);
    if (field === "#me_k") await go(dp, "keys");
    await dp.type("#modalCard " + field, words);
    await dp.evaluate(id => document.querySelector("#modalCard #" + id).click(), del); await sleep(600);
    const there = await dp.evaluate(back), shut = await dp.evaluate(() => document.getElementById("modal").hidden);
    await dp.click("#eUndoBtn"); await sleep(700);
    const w = (await windows(dp))[0] || { line: "", held: "" };
    const got = { there, shut, again: await dp.evaluate(back), line: w.line, held: w.held.includes(words) };
    await dp.evaluate(() => closeAllDialogs()); await sleep(300);
    return got;
  };
  await dp.evaluate(() => openCategoryEditor(null, true)); await sleep(300);
  await dp.type("#modalCard #ce_name_en", "Harbour"); await dp.click("#modalCard #ceSave"); await sleep(600);
  await dp.evaluate(() => closeAllDialogs()); await sleep(300);
  const deletes = [
    await pressedDelete("openCardEditor(cards[0].id)", "#me_k", " lantern", "meDelete", "cards.length"),
    await pressedDelete("openIntentEditor(0)", "#ie_topic_en", " beacon", "ieDelete", "intentCount() - (pack.intentRemoved || []).length"),
    await pressedDelete("openCategoryEditor(Object.keys(pack.customCats)[0])", "#ce_name_en", " quay", "ceDelete",
      "Object.keys(pack.customCats).length")
  ];
  await dp.close();
  check(deletes.every(d => d.shut && d.again === d.there + 1 && d.held && d.line === ""),
    "es20 Delete pressed in an editor with unsaved typing: its Undo brings back the entry and the typing", deletes);
  const sw = await boot({ width: 1600, height: 1000 }, true);
  const turn = async doc => { await E.seedCatalog(sw, doc); await sw.evaluate(c => activateCatalog(parseCatalogFile(c), {}), doc); await sleep(1500); };
  const seen = () => sw.evaluate(() => ({ undo: !!document.getElementById("eUndo"), mine: cards.filter(c => /lantern|quay/.test(c.k || "")).length,
    boxes: [...document.querySelectorAll("#modal .modal-card input, #modal .modal-card textarea")].map(e => e.value).join("|") }));
  const type = async words => { await sw.evaluate(id => openCardEditor(id), ids[0]); await sleep(300); await go(sw, "keys");
    await sw.type("#modalCard #me_k", words); };
  const swOther = JSON.stringify(elsewhere);
  /* Closed over the other catalog, where the editor stood as its catalog was changed. */
  await type(" lantern"); await turn(swOther);
  await sw.click("#modalX"); await sleep(600);
  const closed = await seen(), told = await sw.evaluate(() => document.getElementById("toast").textContent);
  await turn(SEED_CATALOG);
  const closedBack = await seen();
  await sw.evaluate(() => closeAllDialogs()); await sleep(300);
  /* Closed first, the catalog changed while its Undo stood. */
  await type(" quay"); await sw.click("#modalX"); await sleep(300);
  await turn(swOther);
  const stood = await seen();
  await turn(SEED_CATALOG);
  const stoodBack = await seen();
  await sw.evaluate(() => closeAllDialogs()); await sleep(300);
  /* Quick facts left by Cancel, the same way. */
  await sw.evaluate(() => { document.getElementById("factsBtn").click(); document.getElementById("factsEditBtn").click(); }); await sleep(400);
  await sw.type("#factsEdit", " harbour"); await sw.evaluate(() => document.getElementById("factsCancelBtn").click()); await sleep(300);
  await turn(swOther); await turn(SEED_CATALOG);
  const facts = await sw.evaluate(() => JSON.stringify(heldTyping().facts));
  await sw.close();
  check(!closed.undo && closed.mine === 0 && /kept/.test(told) && /lantern/.test(closedBack.boxes)
      && !stood.undo && stood.boxes === "" && /quay/.test(stoodBack.boxes) && /harbour/.test(facts),
    "es21 typing left for a catalog no longer in use stays out of the new one and comes back with it",
    { closed: [closed.undo, closed.mine, closed.boxes.slice(0, 60)], told, closedBack: /lantern/.test(closedBack.boxes),
      stood: [stood.undo, stood.boxes.slice(0, 60)], stoodBack: /quay/.test(stoodBack.boxes), facts: facts.slice(0, 60) });
  const rv = await boot({ width: 1600, height: 1000 }, true);
  const revision = async (rev, without) => {
    const doc = JSON.parse(SEED_CATALOG);
    doc.rev = rev;
    doc.cards = doc.cards.filter(c => c.id !== without);
    const text = JSON.stringify(doc);
    await E.seedCatalog(rv, text); await rv.evaluate(c => activateCatalog(parseCatalogFile(c), {}), text); await sleep(1200);
  };
  const leftThenRevised = async (id, words, rev, without) => {
    await rv.evaluate(n => openCardEditor(n), id); await sleep(300); await go(rv, "keys");
    await rv.type("#modalCard #me_k", words); await rv.click("#modalX"); await sleep(300);
    await revision(rev, without);
    const stands = await rv.evaluate(() => !!document.getElementById("eUndo"));
    if (stands) { await rv.click("#eUndoBtn"); await sleep(700); }
    const w = (await windows(rv))[0] || { press: "", line: "", held: "" };
    await rv.evaluate(() => closeAllDialogs()); await sleep(300);
    return { stands, held: w.held.includes(words), press: w.press, line: w.line };
  };
  const base = JSON.parse(SEED_CATALOG).rev || 1;
  const kept22 = await leftThenRevised(ids[0], " lantern", base + 1);
  const gone22 = await leftThenRevised(ids[1], " quay", base + 2, ids[1]);
  await rv.evaluate(() => { document.getElementById("factsBtn").click(); document.getElementById("factsEditBtn").click(); }); await sleep(400);
  await rv.type("#factsEdit", " harbour"); await rv.evaluate(() => document.getElementById("factsCancelBtn").click()); await sleep(300);
  await revision(base + 3, ids[1]);
  if (await rv.$("#eUndoBtn")) { await rv.click("#eUndoBtn"); await sleep(600); }
  const facts22 = await rv.evaluate(() => JSON.stringify(heldTyping().facts));
  await rv.close();
  check(kept22.stands && kept22.held && kept22.line === "" && gone22.stands && gone22.held && gone22.press === "Create"
      && gone22.line === lines[1] && /harbour/.test(facts22),
    "es22 a new revision of the catalog in use leaves a standing Changes not saved Undo, which brings the typing back",
    { kept: kept22, gone: gone22, facts: facts22.slice(0, 80) });
  const cl = await boot({ width: 1600, height: 1000 }, true);
  const typeIn = async (id, words) => { await cl.evaluate(n => openCardEditor(n), id); await sleep(300); await go(cl, "keys");
    await cl.type("#modalCard #me_k", words); };
  await typeIn(ids[0], " lantern"); await cl.click("#modalMin"); await sleep(300);
  await typeIn(ids[1], " quay"); await cl.click("#modalX"); await sleep(300);
  const second = JSON.stringify(elsewhere);
  await E.seedCatalog(cl, second); await cl.evaluate(c => activateCatalog(parseCatalogFile(c), {}), second); await sleep(1500);
  await cl.click("#edFab"); await sleep(500); await cl.click("#modalX"); await sleep(500);
  await typeIn(ids[0], " harbour"); await sleep(700);
  const counted24 = await cl.evaluate(() => {
    const count = sealed => { window.E_HOST = { tabsSealed: sealed }; const n = unsavedEditors(); delete window.E_HOST; return n; };
    return [count(false), count(true)];
  });
  const typing = await cl.evaluate(() => JSON.stringify(heldTyping()));
  await cl.close();
  /* The shell's own letting go, on what the page says it holds. */
  const letGo = /^function typingLetGo\(\) \{[\s\S]*?^\}/m.exec(fs.readFileSync(path.join(E.ROOT, "shell", "main.js"), "utf8"))[0];
  const onDisk = new Function("said", "let typingNow = said, typingOver = false, written = said;"
    + " const typingLate = null, tabsWho = '', typingJoin = a => a, typingWrite = () => { written = typingNow; }, typingGone = () => { written = ''; };\n"
    + letGo + "\ntypingLetGo(); return written;")(typing);
  check(/lantern/.test(onDisk) && /quay/.test(onDisk) && !/harbour/.test(onDisk),
    "es23 typing set aside is still in what a close confirmed keeps, the other editor's unsaved typing gone with it",
    { said: (typing.match(/lantern|quay|harbour|"waits":true/g) || []).join(), kept: (onDisk.match(/lantern|quay|harbour/g) || []).join() });
  check(counted24.join() === "3,1", "es24 where the system cannot seal, typing set aside is counted with the open editors", counted24);
  {
    /* The sample with one reply of its first category retired, and every reply of its second; then a revision that wakes them. */
    const sample = JSON.parse(SEED_CATALOG);
    const [some, all] = [...new Set(sample.cards.map(c => c.shelf))];
    const inShelf = k => sample.cards.filter(c => c.shelf === k);
    inShelf(some)[0].retired = true;
    inShelf(all).forEach(c => { c.retired = true; });
    const retiring = JSON.stringify(sample), perShelf = [inShelf(some).length, inShelf(all).length], seen = perShelf[0] - 1;
    sample.cards.forEach(c => { delete c.retired; });
    sample.rev = 2;
    const waking = JSON.stringify(sample), woken = inShelf(all).map(c => c.id);
    const said = { en: k => "Move or delete its replies first: " + k + ".",
      pl: k => "Najpierw należy przenieść albo usunąć jej odpowiedzi:\u00a0" + k + "." };
    const foot = (page, key, typed) => page.evaluate(async (key, typed) => {
      closeAllDialogs(); await new Promise(r => setTimeout(r, 300));
      openCategoryEditor(key); await new Promise(r => setTimeout(r, 400));
      const card = document.getElementById("modalCard"), one = s => card.querySelector(s);
      if (typed) {
        const el = one("input[data-l]"); el.value += " x"; el.dispatchEvent(new Event("input", { bubbles: true }));
        await new Promise(r => setTimeout(r, 300));
      }
      const box = el => { const r = el.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, mid: (r.top + r.bottom) / 2 }; };
      const why = one(".modal-actions .ce-held"), shown = !!why && why.getClientRects().length > 0, range = document.createRange();
      if (shown) range.selectNodeContents(why);
      return { off: one("#ceDelete").disabled, why: shown ? why.textContent : "",
        lines: shown ? new Set([...range.getClientRects()].map(r => Math.round(r.top))).size : 0,
        del: box(one("#ceDelete")), at: shown ? box(why) : null, reset: box(one("#ceReset")), cancel: box(one("#ceCancel")), save: box(one("#ceSave")) };
    }, key, !!typed);
    const empty = page => page.evaluate(async () => {
      closeAllDialogs(); await new Promise(r => setTimeout(r, 300));
      openCategoryEditor(null, true); await new Promise(r => setTimeout(r, 300));
      const el = document.querySelector("#modalCard #ce_name_en, #modalCard input[data-l=en]");
      el.value = "Harbour"; el.dispatchEvent(new Event("input", { bubbles: true }));
      document.querySelector("#modalCard #ceSave").click(); await new Promise(r => setTimeout(r, 600));
      return Object.keys(pack.customCats)[0];
    });
    const hd = await boot({ width: 1600, height: 1000 }, true, retiring);
    const bare = await empty(hd);
    const full = await foot(hd, some), free = await foot(hd, bare);
    const library = keys => hd.evaluate(async keys => {
      closeAllDialogs(); openManage(); document.querySelector('.sx-sec[data-lm="catmac"]').click(); await new Promise(r => setTimeout(r, 500));
      return keys.map(k => !!document.querySelector('[data-delcat="' + k + '"]'));
    }, keys);
    const offered = await library([some, bare]);
    const refused = await hd.evaluate(k => ({ removed: removeCategory(k), kept: CATS[k] !== undefined }), some);
    const after = f => !!f.at && f.at.left >= f.reset.right && f.at.left - f.reset.right < 16 && Math.abs(f.at.mid - f.reset.mid) < 6
      && f.reset.left >= f.del.right && f.reset.left - f.del.right < 16;
    check(full.off && full.why === said.en(seen) && after(full) && !free.off && free.why === "" && !offered[0] && offered[1]
        && !refused.removed && refused.kept,
      "es25 replies the person can see stand in a category: Delete grey, why after Reset, and no route deletes it",
      { perShelf, full: [full.off, full.why, full.del, full.reset, full.at], free: [free.off, free.why], offered, refused });
    const widths = [];
    for (const ui of ["en", "pl"]) {
      const page = ui === "en" ? hd : await boot({ width: 1600, height: 1000 }, true, retiring, "pl");
      const none = ui === "en" ? bare : await empty(page);
      /* 530 is the window at its narrowest; a name typed over brings the status word into the foot. */
      for (const [width, typed] of [1600, 640, 530].flatMap(w => [[w, false], [w, true]])) {
        await page.setViewport({ width, height: 900, deviceScaleFactor: 1 }); await sleep(300);
        const held = await foot(page, some, typed), off = await foot(page, none, typed);
        widths.push({ ui, width, typed, why: held.why === said[ui](seen), lines: held.lines,
          moved: ["del", "reset", "cancel", "save"].filter(k => Math.abs(held[k].left - off[k].left) > 0.5 || Math.abs(held[k].top - off[k].top) > 0.5),
          over: !!held.at && (held.at.left < held.reset.right || held.at.top < held.cancel.top - 8 || held.at.bottom > held.cancel.bottom + 8) });
      }
      if (ui === "pl") await page.close();
    }
    check(widths.every(w => w.why && w.lines >= 1 && w.lines <= 2 && !w.moved.length && !w.over),
      "es26 the sentence moves no button and takes two lines at most, at every width, in either language", widths);
    await hd.setViewport({ width: 1600, height: 1000, deviceScaleFactor: 1 }); await sleep(300);
    const before27 = await foot(hd, some);
    await hd.evaluate((from, to) => {
      cards.filter(c => c.c === from).forEach(c => { pack.overrides[c.id] = { c: to }; });
      rebuildCards(); render();
    }, some, bare);
    await sleep(500);
    const after27 = await hd.evaluate(() => {
      const card = document.getElementById("modalCard"), why = card.querySelector(".ce-held");
      return { off: card.querySelector("#ceDelete").disabled, shown: !!why && why.getClientRects().length > 0 };
    });
    check(before27.off && !after27.off && !after27.shown,
      "es27 the last reply moved out while the editor stands: Delete lives again and the sentence is gone", { before: before27.off, after27 });
    const asleep = await foot(hd, all), trash = await library([all]);
    const gone = await hd.evaluate(async k => {
      const b = document.querySelector('[data-delcat="' + k + '"]');
      if (b) b.click();
      await new Promise(r => setTimeout(r, 500));
      return CATS[k] === undefined;
    }, all);
    await E.seedCatalog(hd, waking); await hd.evaluate(c => activateCatalog(parseCatalogFile(c), {}), waking); await sleep(1500);
    await library([]);
    const woke = await hd.evaluate((k, ids) => {
      const head = [...document.querySelectorAll(".mg-tree .mg-cat-fixed")].find(e => e.textContent === "No category");
      return { kept: cards.filter(c => ids.includes(c.id) && c._filed === k && c.c === "").length, category: CATS[k] !== undefined,
        under: head ? head.closest(".mg-cat-row").parentElement.querySelectorAll(".mg-card-row").length : 0 };
    }, all, woken);
    await hd.close();
    check(!asleep.off && asleep.why === "" && trash[0] && gone && woke.kept === woken.length && !woke.category && woke.under === woken.length,
      "es28 retired replies alone do not hold a category, and a reply that wakes stands under No category",
      { asleep: [asleep.off, asleep.why], trash, gone, woke, woken: woken.length });
  }
} finally {
  if (browser) await browser.close();
  try { fs.rmSync(lab, { recursive: true, force: true }); } catch (e) {}
}

console.log("#counts checks=" + checks + " skipped=0 failed=" + fails + " expected=" + EXPECTED);
if (checks !== EXPECTED) { console.log("  FAIL " + checks + " checks ran, " + EXPECTED + " expected"); fails++; }
console.log(fails ? "RESULT: FAIL " + fails : "RESULT: ok " + checks);
process.exit(fails ? 1 : 0);
