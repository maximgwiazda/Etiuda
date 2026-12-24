/* Desk editing and the private layer: a person's own edits survive a new edition, Delete says what it does, and what is
 * private stays on this computer (findings 6, 1 and 5 of one review and finding 1 of another).
 *
 *     node tests/desk-editing-mends.mjs
 *
 * Headless Chrome on the built engine page under a stand-in desk host, as tests/desk-synced.mjs keeps it, one browser per scene
 * (a file:// origin shares its store between pages); node for the counts.
 *   ed-retype-by-field       an open intent editor holding typing in every box, when an edition changes that intent and makes the
 *                            comment row appear, keeps each typed value in the box it was typed in, and Save stores it there
 *   intent-save-diff         Save after changing one clause stores that clause alone, and the next edition's name, other clause and
 *                            comment reach the screen with the saved clause kept
 *   delete-restores          no Delete control says Reset brings the entry back: nothing on the desk un-removes it but its Undo
 *   private-layer-not-sent   copies made while the catalog in use is private are in no answer for a span, though they sit in the
 *                            layer a team edition of the same id reads (dem4a); the page's own view of the mark decides (dem4b), and what it says of a personal catalog (dem4c)
 *   deleted-scenario         a supplied scenario deleted here leaves every conversation that held it, fills nothing and is offered to
 *                            no reply, and its Undo gives it back to each; links a save draws no box for are kept; a deleted reply
 *                            is not copied again
 *   plain-marker             Save refuses a marker line typed into a reply of one text and names it beside the text until the line is
 *                            gone, and takes the same reply with an ordinary line in brackets; a paraphrase approved is judged alike
 *   facts-undo               Quick facts dropped by Esc or Cancel come back by Undo
 *   reset-undo               Reset of a reply's or a scenario's saved edit is taken back by Undo
 *   rename-language          the Library's category row writes the name in the language it shows
 *   ed-relang                an editor open or minimised as the interface language changes is drawn in it, its typing and place kept
 *   undo-relang              a standing Undo is drawn in the new language, and still undoes
 *   facts-edition            an edited Quick facts takes the new edition's words in, keeping the desk's own
 *   facts-own, facts-none, facts-blank  only what the desk wrote stays of an edited Quick facts over a revision, and a clash is said
 *   facts-draft              an edit not yet saved takes the revision's words in at Save
 *   facts-kept               one the desk was ended over, given back at its next start, takes in what a revision or the person's other
 *                            computer changed meanwhile as it opens, and so does one left open as the change arrives
 * Plants: each deciding line lifted in a copy of the built page, or of src/modules/desk-stats.js, turns its check red.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
const require = createRequire(import.meta.url);
const E = require("./engine.js");
const { seatPage } = require("./seat-page.js");
const puppeteer = require("puppeteer-core");

const PRIO = E.belowNormal();
console.log("       this run at " + (PRIO.below ? "below-normal" : "priority " + PRIO.priority) + " priority");

let fails = 0, checks = 0, skipped = 0;
const check = (ok, what, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + what + (ok || detail === undefined ? "" : ": " + JSON.stringify(detail)));
  if (!ok) fails++;
};
const skip = what => { skipped++; console.log("  SKIP " + what); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const EXPECTED = 40;
const PLANTS_OFF = process.env.ETIUDA_PLANTS === "off";
const clone = o => JSON.parse(JSON.stringify(o));

const lab = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-desk-editing-"));
const PAGE = fs.readFileSync(E.ENGINE_PATH, "utf8");
const SAMPLE = JSON.parse(fs.readFileSync(path.join(E.ROOT, "shell", "sample-catalog.ec"), "utf8"));
const STATS_SRC = fs.readFileSync(path.join(E.ROOT, "src", "modules", "desk-stats.js"), "utf8");

/* A lab folder: the page (or a planted copy), and the catalog the page offers at boot, which reaches it the desk's way, the
   preload's, through E.seedCatalog: nothing is written beside the page. */
const LAB_CATALOG = new Map();
function labWith(name, catalog) {
  const dir = path.join(lab, name);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "etiuda.html"), PAGE);
  LAB_CATALOG.set(dir, catalog);
  return dir;
}
const urlOf = (dir, file) => "file:///" + path.join(dir, file).replace(/\\/g, "/");

/* A fresh browser and page, the catalog taken, the tour and the name asked already. */
async function scene(dir, file, run) {
  const browser = await puppeteer.launch({ executablePath: E.browserPath("chrome"), headless: true, args: ["--hide-scrollbars"], protocolTimeout: 120000 });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 860, deviceScaleFactor: 1 });
    await page.evaluateOnNewDocument(() => {
      const K = "__deskStand";
      let desk = null;
      try { desk = JSON.parse(localStorage.getItem(K) || "null"); } catch (e) {}
      if (!desk) desk = { eTourDone_v3: "1", eTourInvite_v3: "1", eFirstSigninSeen: "1", eAgent: "Bench Agent", eNameAsked: "1", eTheme: "light",
        eUiLang: "en", eStill: "1", eRail: "1" };
      const put = () => { try { localStorage.setItem(K, JSON.stringify(desk)); } catch (e) {} };
      window.E_HOST = {
        deskRead: () => JSON.stringify(desk),
        deskSave: t => { desk = JSON.parse(t); put(); return true; },
        deskWrite: t => { desk = JSON.parse(t); put(); return Promise.resolve(true); },
        deskPatch: (t, now) => { const p = JSON.parse(t); Object.keys(p).forEach(k => { if (p[k] === null) delete desk[k]; else desk[k] = p[k]; }); put(); return now ? true : Promise.resolve(true); },
        onDeskSynced: () => {},
      };
    });
    await seatPage(page);
    await E.seedCatalog(page, LAB_CATALOG.get(dir));
    await page.goto(urlOf(dir, file), { waitUntil: "load", timeout: 60000 });
    await page.waitForFunction(() => !!document.getElementById("ecYes") || document.querySelectorAll("#list .card").length > 0, { timeout: 30000 });
    if (await page.$("#ecYes")) {
      await page.click("#ecYes");
      await page.waitForNavigation({ waitUntil: "load", timeout: 15000 }).catch(() => null);
    }
    await page.waitForFunction(() => document.querySelectorAll("#list .card").length > 0 && !document.getElementById("ecYes")
      && !document.querySelector(".e-launch-veil"), { timeout: 30000 });
    await page.evaluate(() => document.documentElement.classList.add("e-still"));
    if (!(await page.evaluate(() => catalogLoaded()))) throw new Error("the lab's catalog was not taken");
    return await run(page);
  } finally { await browser.close(); }
}
const settle = page => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 80)))));
const take = (page, doc) => page.evaluate(c => activateCatalog(parseCatalogFile(JSON.stringify(c)), {}), doc);
const storedIntent = (page, id) => page.evaluate(id => { let o = {}; try { o = JSON.parse(lsGet(eLayer() + "Pack") || "{}"); } catch (e) {} return (o.intentOverrides || {})[id] || null; }, id);
const shownIntent = (page, id) => page.evaluate(id => { const at = intentIdxOfId(id), o = {}; intentStoreKeys().forEach(k => { o[k] = SW_STORE[k][at]; }); return o; }, id);
const REQ = SAMPLE.tags.find(t => t.kind === "request");
const REQ_ID = "t:" + REQ.id;

/* ed-retype-by-field. The comment row hidden (no card uses the comment tokens and no request carries an action), then an edition
   that renames the intent and adds a card using {ACTION}: the row appears between the clause and the next language. */
const HIDDEN = clone(SAMPLE);
HIDDEN.rev = 1;
HIDDEN.cards.forEach(c => { Object.keys(c.body || {}).forEach(l => { if (typeof c.body[l] === "string") c.body[l] = c.body[l].replace(/\{ACTION\}|\{SCENARIO_NOMINATIVE\}/g, "x"); }); });
HIDDEN.tags.forEach(t => { if (t.kind === "request") delete t.action; });
const SHOWN = clone(HIDDEN);
SHOWN.rev = 2;
SHOWN.tags.find(t => t.id === REQ.id).topic = { en: "edition name en", pl: "edition name pl" };
SHOWN.cards[0].body.en += " {ACTION}";
const retypeLab = labWith("retype", HIDDEN);
async function retyped(file) {
  return scene(retypeLab, file, async page => {
    await page.evaluate(id => openIntentEditor(intentIdxOfId(id)), REQ_ID);
    await page.waitForFunction(() => !!document.getElementById("ieSave"), { timeout: 10000 });
    await sleep(100);
    const typed = await page.evaluate(() => {
      const ids = [];
      document.querySelectorAll("#modalCard input[id^='ie_']").forEach(e => {
        e.value = "TYPED[" + e.id + "]";
        e.dispatchEvent(new Event("input", { bubbles: true }));
        ids.push(e.id);
      });
      return ids;
    });
    await take(page, SHOWN);
    await settle(page);
    await sleep(300);
    const after = await page.evaluate(() => {
      const o = {};
      document.querySelectorAll("#modalCard input[id^='ie_']").forEach(e => { o[e.id] = e.value; });
      return o;
    });
    await page.evaluate(() => document.getElementById("ieSave").click());
    await sleep(200);
    return { typed, after, stored: await storedIntent(page, REQ_ID) };
  });
}
const retypeHeld = r => !!r && r.typed.length === 4 && "ie_cmt_en" in r.after
  && r.typed.every(id => r.after[id] === "TYPED[" + id + "]")
  && !!r.stored && r.stored.topicPl === "TYPED[ie_topic_pl]" && r.stored.pl === "TYPED[ie_clause_pl]";

/* intent-save-diff. One clause changed and saved, then an edition that changes the name, the other clause and the comment. */
const DIFF_A = clone(SAMPLE);
DIFF_A.rev = 1;
const DIFF_B = clone(DIFF_A);
DIFF_B.rev = 2;
Object.assign(DIFF_B.tags.find(t => t.id === REQ.id), { topic: { en: "edition name en", pl: "edition name pl" },
  action: { en: "edition comment", pl: "edition comment pl" } });
DIFF_B.tags.find(t => t.id === REQ.id).clause.pl = "edition clause pl";
const diffLab = labWith("diff", DIFF_A);
async function savedDiff(file) {
  return scene(diffLab, file, async page => {
    await page.evaluate(id => openIntentEditor(intentIdxOfId(id)), REQ_ID);
    await page.waitForFunction(() => !!document.getElementById("ieSave"), { timeout: 10000 });
    await page.evaluate(() => {
      const e = document.getElementById("ie_clause_en");
      e.value = "my own clause";
      e.dispatchEvent(new Event("input", { bubbles: true }));
      document.getElementById("ieSave").click();
    });
    await sleep(200);
    const stored = await storedIntent(page, REQ_ID);
    await page.evaluate(() => { try { closeAllDialogs(); } catch (e) {} });
    await take(page, DIFF_B);
    await sleep(800);
    await settle(page);
    return { stored, shown: await shownIntent(page, REQ_ID) };
  });
}
const diffHeld = r => !!r && !!r.stored && JSON.stringify(Object.keys(r.stored).sort()) === '["en"]' && r.stored.en === "my own clause"
  && r.shown.en === "my own clause" && r.shown.topic === "edition name en" && r.shown.topicPl === "edition name pl"
  && r.shown.pl === "edition clause pl" && r.shown.cmt === "edition comment";

/* delete-restores, the words: a Delete control's tooltip that says the entry returns on Reset, in either language. */
const PROMISES_RESET = /Delete this (reply|scenario)[^"'\n]*\bReset\b|Usuń tę (odpowiedź|sytuację)[^"'\n]*zreset/;
function resetPromisers() {
  const dir = path.join(E.ROOT, "src", "modules");
  const where = fs.readdirSync(dir).filter(f => f.endsWith(".js")).map(f => ["src/modules/" + f, fs.readFileSync(path.join(dir, f), "utf8")]);
  where.push(["engine/etiuda.html", PAGE]);
  return where.filter(([, text]) => PROMISES_RESET.test(text)).map(([name]) => name);
}

/* private-layer-not-sent, the counts: five copies on a day the catalog in use was private, one the next day under the team's edition. */
async function statsModule(src) {
  const file = path.join(lab, "desk-stats-" + checks + "-" + Math.random().toString(36).slice(2) + ".mjs");
  fs.writeFileSync(file, src);
  return import(pathToFileURL(file).href);
}
function privateDaySum(Desk) {
  if (typeof Desk.setStatsWithheld !== "function") return { wired: false };
  const pack = {};
  Desk.setStatsWithheld(() => true);
  for (let i = 0; i < 5; i++) { Desk.bumpUse(pack, "card-1", "2026-11-20"); Desk.bumpIntent(pack, "t:t-ask", "2026-11-20"); Desk.bumpLang(pack, "en", "2026-11-20"); }
  Desk.bumpMiss(pack, "2026-11-20");
  Desk.setStatsWithheld(() => false);
  Desk.bumpUse(pack, "card-1", "2026-11-21");
  Desk.bumpLang(pack, "en", "2026-11-21");
  Desk.setStatsWithheld(null);
  const doc = Desk.statsDoc(pack, { period: { from: "2026-11-01", to: "2026-11-30" } });
  const card = (doc.cards || []).find(c => c.id === "card-1");
  return { wired: true, card: card ? card.n : 0, intents: (doc.intents || []).length, misses: doc.misses, en: (doc.langs || {}).en | 0,
    local: (pack.useCounts || {})["card-1"] | 0 };
}
const privateHeld = r => r.wired && r.card === 1 && r.intents === 0 && r.misses === 0 && r.en === 1 && r.local === 6;

/* private-layer-not-sent, the page: the shell's content view marks the catalog in use private, and an intent picked then counts
   into a day an answer leaves out; the same pick with no mark does not. */
const statsLab = labWith("stats", SAMPLE);
async function pickedDay(file, how) {
  return scene(statsLab, file, async page => {
    await page.evaluate(how => {
      const cur = storedCatalog() || {}, id = String(cur.id || ""), pin = String(cur.pin || "");
      const view = { team: how === "private" || how === "plain" ? "" : "t-quay", told: false, private: how === "private" ? [id] : [], listed: how === "plain" ? [] : [id],
        teamCatalogPins: [], ownPins: how === "own" ? [pin] : [] };
      window.E_HOST.teamJoin = op => op === "content" && how !== "unread" ? view : null;
    }, how);
    await page.evaluate(() => teamContent());
    await page.evaluate(() => pickIntent(0));
    await sleep(100);
    return page.evaluate(() => {
      const days = pack.days || {}, d = Object.keys(days).sort().pop();
      return { day: d || "", withheld: !!(d && days[d] && days[d].x) };
    });
  });
}

/* ed-radio-undo and ed-radio-back are retired: they drove the card editor's forms of address, a radio group that went with
   the name variables, and no editor holds a radio group now. */

/* A deciding line lifted in a copy of the built page, beside the lab's catalog: the scene run on it must turn red. */
async function pagePlant(dir, from, to, run, red, line) {
  if (PLANTS_OFF) { skip(line); return; }
  const n = PAGE.split(from).length - 1;
  let ok = false, detail = "the plant's anchor is there " + n + " times";
  if (n === 1) {
    const file = "planted-" + checks + ".html";
    fs.writeFileSync(path.join(dir, file), PAGE.split(from).join(to));
    const r = await run(file);
    ok = red(r);
    detail = "still held: " + JSON.stringify(r);
  }
  check(ok, line, ok ? undefined : detail);
}

/* A supplied scenario and a supplied reply deleted at this desk, each on the sample as it ships. */
const goneLab = labWith("gone", SAMPLE);
const LINKED = SAMPLE.cards.find(c => (c.requests || []).length > 1 && c.requests.every(id => SAMPLE.tags.some(t => t.id === id && t.kind === "request")));
async function scenarioGone(file) {
  return scene(goneLab, file, async page => {
    const out = await page.evaluate(async id => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const at = intentIdxOfId(id), words = String(intentArr("clause", "en")[at] || "").trim(), first = getActiveTabId();
      const held = () => intentIdxs.map(i => intentIdAt(i)).join();
      const fills = () => fill("{SCENARIO_INSTRUMENTAL}", null, false, "en").indexOf(words) > -1;
      setIntentIdxs([at]); saveTabSession();
      addTab(); setIntentIdxs([at]); saveTabSession();
      const second = getActiveTabId(), was = { held: held(), fills: fills() };
      removeIntent(id); await wait(50);
      const gone = { front: held(), fills: fills() };
      openCardEditor(cards[0].id); await wait(300);
      gone.offered = !!document.querySelector('#meIntents input[value="' + id + '"]');
      closeModal(); await wait(300);
      document.getElementById("eUndoBtn").click(); await wait(100);
      const back = { front: held() };
      switchTab(first); back.other = held();
      switchTab(second);
      removeIntent(id); await wait(50);
      switchTab(first); gone.other = held(); gone.otherFills = fills();
      return { words: !!words, was, gone, back };
    }, REQ_ID);
    return out;
  });
}
const goneHeld = r => r.words && r.was.held === REQ_ID && r.was.fills && !r.gone.front && !r.gone.fills && !r.gone.offered && !r.gone.other && !r.gone.otherFills;
const backHeld = r => r.back.front === REQ_ID && r.back.other === REQ_ID;
async function linksSaved(file) {
  return scene(goneLab, file, async page => page.evaluate(async id => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const links = () => normalizeCardIntents(cards.find(c => c.id === id)).join();
    const was = links(), hide = was.split(",")[0];
    setIntentHidden(hide, true); await wait(50);
    openCardEditor(id); await wait(300);
    const drawn = !!document.querySelector('#meIntents input[value="' + hide + '"]');
    const title = document.querySelector("#modalCard input[id^='me_t']");
    title.value = "Retitled"; title.dispatchEvent(new Event("input", { bubbles: true }));
    document.getElementById("meSave").click(); await wait(400);
    return { was, hide, drawn, now: links(), title: cardTitle(findCard(id)), stored: pack.overrides[id] || null };
  }, LINKED.id));
}
const linksHeld = r => r.was.indexOf(",") > -1 && !r.drawn && r.title === "Retitled" && r.now === r.was;
async function replyGone(file) {
  return scene(goneLab, file, async page => page.evaluate(async () => {
    const id = cards.find(c => { const got = answerPick("copy", JSON.stringify({ id: c.id, vi: 0 })); return !!got && !!got.text; }).id;
    eNoteRecent(id, 0);
    const before = answerPick("copy", JSON.stringify({ last: 1 }));
    removeCard(id); await new Promise(r => setTimeout(r, 50));
    eNoteRecent(id, 0);
    return { before: !!(before && before.text), after: answerPick("copy", JSON.stringify({ last: 1 })) };
  }));
}
const replyHeld = r => r.before && r.after === null;

async function markerTyped(file) {
  return scene(goneLab, file, async page => page.evaluate(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const id = cards.find(c => !c.alt).id;
    const beside = () => [...document.querySelectorAll(".bub.e-margin:not(.e-gone)")].filter(b => b.style.visibility !== "hidden").map(b => b.textContent).join("|");
    const save = async words => {
      openCardEditor(id); await wait(300);
      const body = document.getElementById("me_body_" + CONTENT_LANGS[0]);
      body.value = words; body.dispatchEvent(new Event("input", { bubbles: true }));
      document.getElementById("meSave").click(); await wait(400);
      return { stored: (pack.overrides[id] || {}).en || null, typed: body.value, said: beside() };
    };
    const marker = await save("One.\n[step]\nTwo.");
    const box = document.getElementById("me_body_" + CONTENT_LANGS[0]), type = v => { box.value = v; box.dispatchEvent(new Event("input", { bubbles: true })); };
    type("One more.\n[step]\nTwo."); await wait(60);
    marker.stays = beside();
    type("One more.\nTwo."); await wait(60);
    marker.gone = beside();
    edMarkClean(); closeModal(); await wait(300);
    return { marker, text: await save("One.\n[Order number]\nTwo.") };
  }));
}
const markerHeld = r => r.marker.stored === null && r.marker.typed === "One.\n[step]\nTwo." && r.marker.said.includes("[step]") && r.marker.stays.includes("[step]") && !r.marker.gone.includes("[step]") && r.text.stored === "One.\n[Order number]\nTwo.";
/* A paraphrase that brings a marker line into a reply of one text, approved, and then the same one without it. */
async function markerApproved(file) {
  return scene(goneLab, file, async page => page.evaluate(() => {
    const c = cards.find(x => !x.alt), L = cardLang(c), from = cardText(c, "body", L);
    const approve = words => {
      rewordKeep(c.id, { L, from, text: words, act: "shorter", at: eLayer() }); rebuildCards(); approveReword(c.id);
      const card = document.querySelector('#list .card[data-id="' + c.id + '"]');
      return { stored: (pack.overrides[c.id] || {})[cardFieldKey("body", L)] || null, kept: !!REWORDED.get(c.id), said: (card.querySelector(".e-line-fail") || {}).textContent || "" };
    };
    return { marker: approve("One.\n[alt: Short]\nTwo."), text: approve("One.\nTwo.") };
  }));
}
const approvedHeld = r => r.marker.stored === null && r.marker.kept && r.marker.said.includes("[alt: Short]") && r.text.stored === "One.\nTwo." && !r.text.kept && !r.text.said;

async function main() {
  {
    const r = await factsOwn(MINE, SECOND), t = r.lines.join("|");
    check(t === "Fee 12|Fee 10, ask first|Old line|Hours 9, mine|Desk open|End|New closing day|My own note" && r.said,
      "facts-own a line the desk moved follows the catalog, a line both changed keeps the catalog's first, a line it withdrew stays only where the desk changed it, and it is said", r);
  }
  {
    const r = await factsOwn(["Fee 10", ""].concat(FIRST.slice(1)), ["Fee 12"].concat(FIRST.slice(1))), t = r.lines.join("|");
    check(t === "Fee 12||Old line|Hours 9|Desk open|Call 111|End" && !r.said, "facts-blank an empty line the desk put in stays over a revision of another line, and nothing is said", r);
  }
  {
    const r = await factsOwn(MINE, null), t = r.lines.join("|");
    check(t === "Fee 10, ask first|Hours 9, mine|My own note" && r.said,
      "facts-none over a revision with no Quick facts the desk's own lines stay and the catalog's go", r);
  }
  for (const way of ["interrupted", "open", "cancelled"]) {
    const lines = await factsDraft(way);
    check(lines.join("|") === "Fee 12|Old line|Desk open|End|New closing day|My own note",
      "facts-draft-" + way + " an edit not yet saved when a revision lands takes its words in at Save", lines);
  }
  for (const by of ["computer", "revision", "live"]) {
    const r = await factsKept(by), own = by === "revision" ? "Fee 12|Old line|Hours 9, typed|Desk open|End|New closing day|Mine one|Typed later"
      : "Fee 10|Old line|Hours 8|Hours 9, typed|Desk open late|Call 111|End|Mine one|Typed later";
    check(r.kept && (by === "live" || r.opened === own) && r.saved === own,
      "facts-kept-" + by + " typing in Quick facts kept over the desk's end takes in what changed meanwhile, line by line, and Save writes nothing newer over", r);
  }
  {
    const r = await relanged();
    const differ = (a, b) => { const x = a.split("|"), y = b.split("|"); return x.filter(w => y.indexOf(w) < 0).concat("/", y.filter(w => x.indexOf(w) < 0)).slice(0, 16); };
    check(r.reply.words === r.freshReply && r.scenario.words === r.freshScenario,
      "ed-relang an editor standing or minimised as the interface language changes reads as one opened in that language",
      { reply: differ(r.reply.words, r.freshReply), scenario: differ(r.scenario.words, r.freshScenario) });
    check(r.reply.typed === "My title|First step|Second step|parcel courier" && r.reply.hand === "me_k:6"
      && r.scenario.typed === "My scenario" && r.scenario.hand.indexOf("ie_topic_") === 0 && /:2$/.test(r.scenario.hand),
      "ed-relang and keeps what was typed, a step added among it, and the hand's place", { reply: [r.reply.typed, r.reply.hand], scenario: [r.scenario.typed, r.scenario.hand] });
  }
  {
    const r = await undoRelanged();
    check(r.words === "Usunięto odpowiedź|Cofnij|Zamknij" && r.gone && r.back,
      "undo-relang a standing Undo is drawn in the new interface language, and its Undo still puts the reply back", r);
  }
  {
    const r = await factsOverEdition();
    check(r.fee && !r.oldFee && r.added && r.hours && r.own,
      "facts-edition a new edition's Quick facts are seen over the desk's own edit, which is kept beside them", r);
  }
  {
    const r = await renamedInPolish();
    check(r.before === "W trakcie" && r.polish === "Nowa nazwa" && r.english === "Holding",
      "rename-language a category renamed in the Library under the Polish interface takes the Polish name and keeps the English", r);
  }
  {
    const r = await resetBack();
    check(r.reply.gone === null && r.reply.offered && r.reply.back === "My own words." && r.words
      && r.scenario.gone === null && r.scenario.offered && r.scenario.back === "my own clause",
      "reset-undo Reset in the reply editor and the scenario editor offers an Undo that gives the saved edit back", r);
  }
  {
    const r = await factsDropped();
    check(["escape", "cancel"].every(w => r[w].offered && r[w].open && r[w].text === "TYPED by " + w),
      "facts-undo Quick facts dropped by Esc or Cancel come back by Undo, in the edit they were typed in", r);
  }
  {
    const r = await markerTyped("etiuda.html");
    check(markerHeld(r), "plain-marker a marker line in a reply of one text is not saved and is named, its typing kept, and an ordinary line in brackets is saved", r);
    await pagePlant(goneLab, "line: v2PlainMarker(alt, ", "line: v2PlainMarker(true, ",
      markerTyped, r => !markerHeld(r), "p plain-marker taken as typed (card-editor.js meSave) turns it red");
    const a = await markerApproved("etiuda.html");
    check(approvedHeld(a), "plain-marker a paraphrase holding a marker line, approved for a reply of one text, is not stored and stays with the line named; without the line it is stored", a);
    await pagePlant(goneLab, "v2PlainMarker(m.alt, r.text)", "\"\"",
      markerApproved, r => !approvedHeld(r), "p plain-marker a paraphrase approved unread (card-reword.js approveReword) turns it red");
  }
  {
    const r = await scenarioGone("etiuda.html");
    check(goneHeld(r), "deleted-scenario a supplied scenario deleted here leaves the conversation in front and the one behind, fills no token and is offered to no reply", r);
    check(backHeld(r), "deleted-scenario and its Undo gives it back to both conversations", r);
    await pagePlant(goneLab, "return isIntentHiddenId(id) || (pack.intentRemoved || []).indexOf(id) > -1;", "return isIntentHiddenId(id);",
      scenarioGone, r => !goneHeld(r), "p deleted-scenario asked as hidden alone (intent-id.js intentIsAway) turns it red");
    await pagePlant(goneLab, "if (getActiveTabId() === wasActive) setIntentIdxs(again(intentIdxs, wasIdxs));", "",
      scenarioGone, r => !backHeld(r), "p deleted-scenario the Undo giving back the entry alone (favourites.js removeIntent) turns it red");
  }
  {
    const r = await linksSaved("etiuda.html");
    check(linksHeld(r), "undrawn-links a reply saved while a scenario it belongs to is hidden still belongs to it", r);
    await pagePlant(goneLab, "ticked.indexOf(x) > -1 || !boxedIds.has(x)", "ticked.indexOf(x) > -1",
      linksSaved, r => !linksHeld(r), "p undrawn-links only the ticked stored (card-editor.js keepUndrawnLinks) turns it red");
  }
  {
    const r = await replyGone("etiuda.html");
    check(replyHeld(r), "deleted-reply a supplied reply deleted here is not copied again as the last one", r);
    await pagePlant(goneLab, "m.retired || (pack.removed || []).indexOf(m.id) > -1", "m.retired",
      replyGone, r => !replyHeld(r), "p deleted-reply found again in the catalog's own list (card-model.js findCard) turns it red");
  }
  {
    const r = await retyped("etiuda.html");
    check(retypeHeld(r), "ed-retype-by-field an open intent editor's typing stays in the box it was typed in when an edition makes the comment row appear, and Save stores the Polish name and clause as typed", r);
    await pagePlant(retypeLab, "const j = was.keys && k ? once.has(k) && !twice.has(k) ? once.get(k) : -1 : same ? i : -1;",
      "const j = i < was.fields.length ? i : -1;", retyped, r => !retypeHeld(r),
      "p ed-retype-by-field the typing put back by place, not by the field's id (dialog.js edRetype), turns it red");
  }
  {
    const r = await savedDiff("etiuda.html");
    check(diffHeld(r), "intent-save-diff Save after one clause stores that clause alone, and the next edition's name, Polish clause and comment show beside it", r);
    await pagePlant(diffLab, 'if (next[k] !== String((BASE_STORE[k] || [])[at] || "").trim()) own[k] = next[k];', "own[k] = next[k];",
      savedDiff, r => !diffHeld(r), "p intent-save-diff every field stored again on Save (editors.js, the intent's Save) turns it red");
  }
  {
    const found = resetPromisers();
    check(found.length === 0, "delete-restores no Delete control says Reset brings the card or intent back, in English or Polish", found);
    check(PROMISES_RESET.test('title="Delete this reply: a built-in one returns on Reset, one you made does not"')
      && PROMISES_RESET.test("Usuń tę sytuację: wbudowana wróci po zresetowaniu, własna nie"),
      "delete-restores control: the scan finds the old tooltip in each language");
  }
  {
    const r = privateDaySum(await statsModule(STATS_SRC));
    check(privateHeld(r), "private-layer-not-sent dem4a a span's answer leaves out the day counted while the catalog was private: one copy of card-1, no intent, no miss, one English, though the desk's own tally keeps all six", r);
    for (const [from, to, line] of [
      ["  if(held) b.x=1; /* plant:stats-day-private */", "  /* plant lifted */", "p dem4a the day not marked when counted while private (desk-stats.js statsDay) turns it red"],
      ["&&!(days[d]&&days[d].x)).sort().forEach(d=>{ /* plant:stats-doc-private */", ").sort().forEach(d=>{", "p dem4a a marked day summed into the answer (desk-stats.js statsDoc) turns it red"]]) {
      if (PLANTS_OFF) { skip(line); continue; }
      const n = STATS_SRC.split(from).length - 1;
      const pr = n === 1 ? privateDaySum(await statsModule(STATS_SRC.split(from).join(to))) : null;
      check(!!pr && !privateHeld(pr), line, pr ? (privateHeld(pr) ? "still held: " + JSON.stringify(pr) : undefined) : "the plant's anchor is there " + n + " times");
    }
  }
  {
    const on = await pickedDay("etiuda.html", "private"), off = await pickedDay("etiuda.html", "plain");
    check(on.day && on.withheld && off.day && !off.withheld, "private-layer-not-sent dem4b an intent picked while the shell's view marks the catalog in use private counts into a withheld day, and not without the mark", { on, off });
    await pagePlant(statsLab, "setStatsWithheld(inUseWithheld);", "void inUseWithheld;", file => pickedDay(file, "private"), r => !r.withheld,
      "p dem4b the page's view of the mark not handed to the counts (team-join.js) turns it red");
    const own = await pickedDay("etiuda.html", "own"), unsaid = await pickedDay("etiuda.html", "unsaid"), unread = await pickedDay("etiuda.html", "unread");
    check(own.day && own.withheld && unsaid.day && !unsaid.withheld && unread.day && !unread.withheld,
      "private-layer-not-sent dem4c a day counted in a personal catalog under an id the team lists is withheld, and one counted while the shell does not say whose the catalog is, or has not answered, is not", { own, unsaid, unread });
  }
}

/* WHAT IS DROPPED CAN BE TAKEN BACK. */
const keptLab = labWith("kept", SAMPLE);
/* One press of the Undo on show, saying whether one stood. */
const pressUndo = async page => {
  const stood = await page.evaluate(() => { const b = document.getElementById("eUndoBtn"); return !!b; });
  if (stood) await page.click("#eUndoBtn");
  await settle(page);
  return stood;
};
/* facts-undo. Typed, then dropped by Esc and by Cancel. */
async function factsDropped() {
  return scene(keptLab, "etiuda.html", async page => {
    const out = {};
    for (const way of ["escape", "cancel"]) {
      await page.evaluate(() => { if (!factsPanelOpen()) toggleFactsPanel(); document.getElementById("factsEditBtn").click(); });
      await page.evaluate(way => { document.getElementById("factsEdit").value = "TYPED by " + way; }, way);
      if (way === "escape") { await page.focus("#factsEdit"); await page.keyboard.press("Escape"); }
      else await page.click("#factsCancelBtn");
      await settle(page);
      const offered = await pressUndo(page);
      out[way] = await page.evaluate(offered => ({ offered, open: factsPanelOpen() && document.getElementById("factsPanel").classList.contains("editing"),
        text: document.getElementById("factsEdit").value }), offered);
      await page.evaluate(() => { document.getElementById("factsCancelBtn").click(); const x = document.getElementById("eUndoX"); if (x) x.click(); });
      await settle(page);
    }
    return out;
  });
}

/* reset-undo. A saved edit of a catalog reply and of a catalog scenario, each reset and taken back. */
async function resetBack() {
  return scene(keptLab, "etiuda.html", async page => {
    const out = {};
    const id = await page.evaluate(() => cards[0].id);
    const save = async (open, field, value, button, arg) => {
      await page.evaluate(open, arg);
      await settle(page);
      await page.evaluate((field, value, button) => {
        const e = document.getElementById(field);
        e.value = value; e.dispatchEvent(new Event("input", { bubbles: true }));
        document.getElementById(button).click();
      }, field, value, button);
      await sleep(300);
      await page.evaluate(() => closeAllDialogs());
      await settle(page);
    };
    const reset = async (open, button, arg, read) => {
      await page.evaluate(open, arg);
      await settle(page);
      await page.evaluate(button => document.getElementById(button).click(), button);
      await settle(page);
      const gone = await page.evaluate(read, arg);
      const offered = await pressUndo(page);
      return { gone, offered, back: await page.evaluate(read, arg) };
    };
    const openReply = id => openCardEditor(id), openScenario = s => openIntentEditor(intentIdxOfId(s));
    const readReply = id => (pack.overrides[id] || {}).en || null, readScenario = s => (pack.intentOverrides[s] || {}).en || null;
    await save(openReply, "me_body_en", "My own words.", "meSave", id);
    out.reply = await reset(openReply, "meReset", id, readReply);
    await save(openScenario, "ie_clause_en", "my own clause", "ieSave", REQ_ID);
    out.scenario = await reset(openScenario, "ieReset", REQ_ID, readScenario);
    out.words = await page.evaluate(() => document.getElementById("list").textContent.includes("My own words."));
    return out;
  });
}

/* rename-language. The Library's category row, typed over under the Polish interface. */
async function renamedInPolish() {
  return scene(keptLab, "etiuda.html", async page => {
    const key = "t-holding";
    await page.evaluate(() => { setUiLang("pl"); openManage(); });
    await settle(page);
    const before = await page.evaluate(k => {
      const e = document.querySelector('.mg-cat-lab2[data-rename="' + k + '"]');
      if (!e) return null;
      const was = e.value;
      e.value = "Nowa nazwa";
      e.dispatchEvent(new FocusEvent("blur"));
      return was;
    }, key);
    await settle(page);
    const polish = await page.evaluate(k => CATS[k], key);
    await page.evaluate(() => setUiLang("en"));
    return { before, polish, english: await page.evaluate(k => CATS[k], key) };
  });
}

/* undo-relang. A reply deleted, then the interface language changed under the standing Undo. */
async function undoRelanged() {
  return scene(relangLab, "etiuda.html", async page => {
    const id = await page.evaluate(() => { const id = document.querySelector("#list .card[data-id]").dataset.id; removeCard(id); render(); return id; });
    await settle(page);
    await page.evaluate(() => setUiLang("pl"));
    await settle(page);
    const out = await page.evaluate(id => {
      const u = document.getElementById("eUndo"), b = document.getElementById("eUndoBtn"), x = document.getElementById("eUndoX");
      return { words: [u.querySelector("p").textContent, b.firstChild.textContent, x.getAttribute("aria-label")].join("|"), gone: !findCard(id) };
    }, id);
    await page.click("#eUndoBtn");
    await settle(page);
    out.back = await page.evaluate(id => !!findCard(id), id);
    await page.evaluate(() => setUiLang("en"));
    return out;
  });
}

/* ed-relang. A new reply of two steps minimised in its Keywords section, then a new scenario left in front, each holding typing as
   the interface language changes. Each then reads as one opened in that language. */
const relangLab = labWith("relang", SAMPLE);
const editorWords = page => page.evaluate(() => {
  const card = document.getElementById("modalCard"), out = [];
  const walk = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) { const n = walk.currentNode, s = n.nodeValue.trim(); if (s && !n.parentElement.closest("textarea, .me-mirror")) out.push(s); }
  card.querySelectorAll("*").forEach(el => ["placeholder", "title", "aria-label"].forEach(a => { if (el.getAttribute(a)) out.push(el.getAttribute(a)); }));
  return out.join("|");
});
const handNow = page => page.evaluate(() => { const at = document.activeElement; return at ? at.id + ":" + at.selectionStart : ""; });
async function typedReply(page) {
  await page.evaluate(() => openCardEditor(null));
  await settle(page);
  await page.evaluate(() => {
    const put = (id, v) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); };
    const L = CONTENT_LANGS[0];
    put("me_t_" + L, "My title");
    document.querySelector('#modalCard .edp-radio[data-shape="steps"]').click();
    put("me_body1_" + L, "First step");
    put("me_body2_" + L, "Second step");
    document.querySelector('#modalCard .edp-s[data-sec="keys"]').click();
    put("me_k", "parcel courier");
    const k = document.getElementById("me_k");
    k.focus(); k.setSelectionRange(6, 6);
  });
  await settle(page);
}
const replyTyped = page => page.evaluate(() => ["me_t_", "me_body1_", "me_body2_"].map(f => (document.getElementById(f + CONTENT_LANGS[0]) || {}).value)
  .concat((document.getElementById("me_k") || {}).value).join("|"));
async function relanged() {
  return scene(relangLab, "etiuda.html", async page => {
    const out = {};
    await typedReply(page);
    await page.click("#modalMin");
    await sleep(300);
    await page.evaluate(() => setUiLang("pl"));
    await settle(page);
    await page.click("#edFab");
    await sleep(500);
    out.reply = { words: await editorWords(page), typed: await replyTyped(page), hand: await handNow(page) };
    await page.evaluate(() => { edMarkClean(); closeModal(); setUiLang("en"); });
    await sleep(300);
    await page.evaluate(() => openIntentEditor(null));
    await settle(page);
    await page.evaluate(() => {
      const e = document.getElementById("ie_topic_" + CONTENT_LANGS[0]);
      e.value = "My scenario"; e.dispatchEvent(new Event("input", { bubbles: true }));
      e.focus(); e.setSelectionRange(2, 2);
    });
    await page.evaluate(() => setUiLang("pl"));
    await settle(page);
    await sleep(300);
    out.scenario = { words: await editorWords(page), typed: await page.evaluate(() => document.getElementById("ie_topic_" + CONTENT_LANGS[0]).value),
      hand: await handNow(page) };
    /* The same two, opened while Polish. */
    await page.evaluate(() => { edMarkClean(); closeModal(); });
    await sleep(300);
    await typedReply(page);
    out.freshReply = await editorWords(page);
    await page.evaluate(() => { edMarkClean(); closeModal(); });
    await sleep(300);
    await page.evaluate(() => openIntentEditor(null));
    await settle(page);
    await page.evaluate(() => {
      const e = document.getElementById("ie_topic_" + CONTENT_LANGS[0]);
      e.value = "My scenario"; e.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await sleep(300);
    out.freshScenario = await editorWords(page);
    return out;
  });
}

/* facts-edition. Quick facts edited on the desk, then a new edition of the catalog with other words in them. */
async function factsOverEdition() {
  const NEXT = clone(SAMPLE);
  NEXT.rev = SAMPLE.rev + 1;
  NEXT.facts = SAMPLE.facts.replace("courier 18", "courier 22") + "\nClosed on 24 December.";
  return scene(keptLab, "etiuda.html", async page => {
    const mine = SAMPLE.facts.replace("9:00 to 20:00.", "9:00 to 21:00.") + "\nMy own line.";
    await page.evaluate(text => {
      if (!factsPanelOpen()) toggleFactsPanel();
      document.getElementById("factsEditBtn").click();
      document.getElementById("factsEdit").value = text;
      document.getElementById("factsSaveBtn").click();
    }, mine);
    await settle(page);
    await take(page, NEXT);
    await settle(page);
    return page.evaluate(() => {
      const shown = document.getElementById("facts").textContent, has = s => shown.indexOf(s) >= 0;
      return { fee: has("courier 22"), oldFee: has("courier 18"), added: has("Closed on 24 December."), hours: has("9:00 to 21:00."),
        own: has("My own line.") };
    });
  });
}

/* facts-own and facts-draft. A catalog whose Quick facts are short lines, edited on the desk, then revised. */
const LINES = list => list.join("\n");
const factsDoc = (rev, list) => { const d = clone(SAMPLE); d.rev = SAMPLE.rev + rev; if (list) d.facts = LINES(list); else delete d.facts; return d; };
const FIRST = ["Fee 10", "Old line", "Hours 9", "Desk open", "Call 111", "End"];
const firstLab = labWith("facts-lines", factsDoc(0, FIRST));
const openFactsEdit = page => page.evaluate(() => {
  if (!factsPanelOpen()) toggleFactsPanel();
  document.getElementById("factsEditBtn").click();
});
const typeFacts = (page, list) => page.evaluate(text => { document.getElementById("factsEdit").value = text; }, LINES(list));
const press = (page, id) => page.evaluate(id => document.getElementById(id).click(), id);
const factsNow = page => page.evaluate(() => { if (!factsPanelOpen()) toggleFactsPanel(); return document.getElementById("facts").textContent.split("\n"); });
/* The sentence the merge says, waited for past the load's own toasts; "" where none is said. */
const noticed = page => page.waitForFunction(() => /team changed Quick facts/.test(document.getElementById("toast").textContent), { timeout: 7000 })
  .then(() => true, () => false);
/* What the agent wrote: the call line moved up, the fee and the hours changed, a line added. */
const MINE = ["Call 111", "Fee 10, ask first", "Old line", "Hours 9, mine", "Desk open", "End", "My own note"];
/* The revision: the fee changed, the hours line and the call number withdrawn, a line added. */
const SECOND = ["Fee 12", "Old line", "Desk open", "End", "New closing day"];
async function factsOwn(mine, next) {
  return scene(firstLab, "etiuda.html", async page => {
    await openFactsEdit(page);
    await typeFacts(page, mine);
    await press(page, "factsSaveBtn");
    await sleep(2600);
    await take(page, factsDoc(1, next));
    await settle(page);
    const said = await noticed(page);
    return { said, lines: await factsNow(page) };
  });
}
/* The edit not saved when the revision lands: interrupted, left open, or dropped by Cancel and taken back. */
async function factsDraft(way) {
  return scene(firstLab, "etiuda.html", async page => {
    await openFactsEdit(page);
    await typeFacts(page, FIRST.concat("My own note"));
    if (way === "interrupted") await page.evaluate(() => toggleFactsPanel());
    if (way === "cancelled") {
      await press(page, "factsCancelBtn");
      await press(page, "eUndoBtn");
      await page.evaluate(() => { if (factsPanelOpen()) toggleFactsPanel(); });
    }
    await take(page, factsDoc(1, SECOND));
    await settle(page);
    await page.evaluate(() => { if (!factsPanelOpen()) toggleFactsPanel(); });
    await press(page, "factsSaveBtn");
    await settle(page);
    return factsNow(page);
  });
}

/* Words of the person's own, saved, then typing over them the desk was ended with. Before it opens again the person's other computer has
   changed the words through the store's sync, or the catalog is revised; "live" is the sync's change arriving under the open edit. */
async function factsKept(by) {
  return scene(firstLab, "etiuda.html", async page => {
    const own = FIRST.concat("Mine one");
    await openFactsEdit(page);
    await typeFacts(page, own);
    await press(page, "factsSaveBtn");
    await settle(page);
    await openFactsEdit(page);
    await typeFacts(page, own.map(l => l === "Hours 9" ? "Hours 9, typed" : l).concat("Typed later"));
    await page.evaluate(() => document.getElementById("factsEdit").dispatchEvent(new Event("input", { bubbles: true })));
    await sleep(600);
    const kept = await page.evaluate(() => (sessionStorage.getItem("eSessionTabs") || "").indexOf("Typed later") >= 0);
    if (by !== "revision") await page.evaluate(text => {
      const k = eLayer() + "Pack", p = JSON.parse(lsGet(k));
      p.facts = text;
      window.E_HOST.deskPatch(JSON.stringify({ [k]: JSON.stringify(p) }), true);
      lsSet(k, JSON.stringify(p));
    }, LINES(own.map(l => l === "Hours 9" ? "Hours 8" : l === "Desk open" ? "Desk open late" : l)));
    if (by === "live") await page.evaluate(() => takeSyncedDesk([eLayer() + "Pack"]));
    else {
      await page.reload({ waitUntil: "load" });
      await page.waitForFunction(() => document.querySelectorAll("#list .card").length > 0 && !document.querySelector(".e-launch-veil"), { timeout: 30000 });
      await sleep(1200);
      if (by === "revision") { await take(page, factsDoc(1, SECOND)); await settle(page); }
      await page.evaluate(() => { if (!factsPanelOpen()) toggleFactsPanel(); if (!document.getElementById("factsPanel").classList.contains("editing")) document.getElementById("factsEditBtn").click(); });
    }
    const opened = await page.evaluate(() => document.getElementById("factsEdit").value.split("\n").join("|"));
    await press(page, "factsSaveBtn");
    await settle(page);
    return { kept, opened, saved: (await factsNow(page)).join("|") };
  });
}

try { await main(); }
catch (e) { check(false, "run crashed: " + (e && e.stack ? e.stack : e)); }
finally {
  try { fs.rmSync(lab, { recursive: true, force: true }); } catch (e) {}
}
console.log("#counts checks=" + checks + " skipped=" + skipped + " failed=" + fails + " expected=" + EXPECTED);
console.log("RESULT checks=" + checks + " failed=" + fails);
process.exit(fails || checks + skipped !== EXPECTED ? 1 : 0);
