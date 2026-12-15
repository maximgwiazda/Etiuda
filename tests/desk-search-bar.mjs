/* ONE SEARCH BAR IN EVERY TAB, the desk's half. Chrome, headless, no fixtures.
 *
 *   node tests/desk-search-bar.mjs [--engine <file>]
 *
 * The bar in the header searches the tab it stands in, as the words are typed; Settings, the Library and Maintenance
 * have no field of their own. Each tab keeps its own words while another is in front, Escape clears them and a second
 * Escape leaves the bar, and choosing a section on the left clears them. The found page is the tab's name as the crumb,
 * the words as the heading and the results under their sections' names in the All page's columns, with nothing on the
 * left marked; a word that is a section's own name brings the whole section. Typing in a screen tab never opens a
 * chat. The class, the customer's name and EN | PL are faded, inert and empty in a screen tab, and live in a chat.
 *
 *   sb1  no small field stands in the left panel of Settings, the Library or Maintenance
 *   sb2  the bar says what it searches in each screen tab, without the chat's keys; a chat shows its words and keys
 *   sb3  a word typed in Settings: the found page, crumb Settings, the words as heading, the Layout section, nothing
 *        on the left marked, and no chat opened
 *   sb4  a word found in several sections: the sections stand in two columns or more, placed by the packed columns
 *   sb5  a section's own name brings every row of that section
 *   sb6  nothing found in Settings: the heading and the one line
 *   sb7  Escape clears the words and keeps the bar; a second Escape leaves the bar, and the tab stays
 *   sb8  a section chosen in Settings clears the words and opens the section
 *   sb9  each tab keeps its own words while another is in front, a chat its own
 *   sb10 typing in the Library and Maintenance opens no chat either
 *   sb11 the Library's found page: the words as heading, nothing marked, sections in the All page's columns
 *   sb12 the Library: a section's own name brings every row; nothing found, the one line
 *   sb13 a section chosen in the Library clears the words
 *   sb14 Maintenance finds readings on every page, a section by its own name whole, in two columns, nothing marked
 *   sb15 Maintenance finds Reset; nothing found, the one line
 *   sb16 a section chosen in Maintenance clears the words
 *   sb17 in a screen tab the class, the customer's name and EN | PL are faded, inert, take no focus and no press, and
 *        show no value from the chat; quick facts, the account, the theme and the menu stay live
 *   sb18 back in the chat they are live again and the chat's name is back
 *   sb19 in Polish, the bar's words in the three tabs
 *   sb20 in Polish, the line when nothing is found in the three tabs
 *
 * The catalog is the shipped sample. Exit code is the number of failed checks; 78 when the run could not complete.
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
const EXPECTED = 20;
const argv = process.argv.slice(2);
const at = argv.indexOf("--engine");
const ENGINE = at >= 0 ? path.resolve(argv[at + 1]) : E.ENGINE_PATH;

const lab = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-search-bar-"));
fs.copyFileSync(ENGINE, path.join(lab, "etiuda.html"));
const SEED_CATALOG = fs.readFileSync(path.join(E.ROOT, "shell", "sample-catalog.ec"), "utf8");
const url = "file:///" + path.join(lab, "etiuda.html").replace(/\\/g, "/");

const EN = { settings: "Search settings", library: "Search the library", maintenance: "Search maintenance" };
const PL = { settings: "Szukaj w ustawieniach", library: "Szukaj w Bibliotece", maintenance: "Szukaj w Konserwacji" };
const NONE_EN = { settings: "No setting matches this search.", library: "Nothing in the Library matches this search.",
  maintenance: "Nothing in Maintenance matches this search." };
const NONE_PL = { settings: "Żadne ustawienie nie pasuje do tego wyszukiwania.",
  library: "Nic w Bibliotece nie pasuje do tego wyszukiwania.",
  maintenance: "Nic w Konserwacji nie pasuje do tego wyszukiwania." };
const NOTHING = "qqzxw";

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
  await E.seedCatalog(p, SEED_CATALOG);
  const boot = async () => {
    await p.goto(url, { waitUntil: "load", timeout: 60000 });
    await p.waitForFunction(() => !!document.getElementById("ecYes") || document.querySelectorAll("#list .card").length > 0, { timeout: 30000 });
    if (await p.$("#ecYes")) await p.click("#ecYes");
    await p.waitForFunction(() => document.querySelectorAll("#list .card").length > 0 && !document.getElementById("ecYes")
      && !document.querySelector(".e-launch-veil"), { timeout: 30000 });
    await sleep(1000);
  };
  await boot();

  /* A tab already open is fronted as its tab in the strip fronts it, and opened by the desk's own opener; the words
     reach the bar from the keyboard. */
  const front = async id => {
    await p.evaluate(id => {
      if (id !== "chat" && window.screens.includes(id)) window.frontScreenTab(id);
      else if (id === "settings") window.openSettings();
      else if (id === "library") window.openManage();
      else if (id === "maintenance") window.openMaintenance();
      else window.switchTab(window.tabs[0].id);
    }, id);
    await sleep(400);
  };
  const typeBar = async w => {
    await p.focus("#intent");
    await p.keyboard.down("Control"); await p.keyboard.press("a"); await p.keyboard.up("Control");
    await p.keyboard.press("Backspace");
    if (w) await p.keyboard.type(w, { delay: 5 });
    await sleep(350);
  };
  const bar = () => p.evaluate(() => {
    const i = document.getElementById("intent"), ph = document.getElementById("intentPh");
    return { value: i.value, words: i.placeholder, keys: !!(ph && ph.querySelector(".ph-keys")), focused: document.activeElement === i,
      screen: window.screenOn, chats: window.tabs.length };
  });
  /* A press by the element's own handler, so a page that lacks it reads as a red check rather than stopping the run. */
  const press = async sel => { await p.evaluate(sel => { const el = document.querySelector(sel); if (el) el.click(); }, sel); await sleep(350); };

  /* sb1, sb2: the three screens */
  const fields = {}, words = {};
  for (const id of ["settings", "library", "maintenance"]) {
    await front(id);
    fields[id] = await p.evaluate(() => document.getElementById("screenHost").querySelectorAll("#sxSearch, #libSearch, #sxQ, .sx-search, .sx-nav input").length);
    const b = await bar();
    words[id] = { words: b.words, keys: b.keys };
  }
  check(Object.values(fields).every(n => n === 0), "sb1 no small field stands in the left panel of Settings, the Library or Maintenance", fields);
  await front("chat");
  const chatBar = await bar();
  check(Object.keys(EN).every(id => words[id].words === EN[id] && !words[id].keys)
    && chatBar.words === "Search scenarios and replies" && chatBar.keys,
    "sb2 the bar says what it searches in each screen tab, without the chat's keys; a chat shows its own words and keys", { words, chatBar });

  /* sb3 to sb8: Settings */
  const chatsBefore = chatBar.chats;
  await front("settings");
  await typeBar("column");
  const s3 = await p.evaluate(() => {
    const body = document.getElementById("setBody") || document.createElement("div");
    return { crumb: (body.querySelector(".sx-crumb") || {}).textContent, head: (body.querySelector("h2") || {}).textContent,
      secs: [...body.querySelectorAll(".sx-block")].map(b => b.getAttribute("data-sec")),
      marked: document.querySelectorAll("#sxSecs .sx-sec.on").length };
  });
  const b3 = await bar();
  check(s3.crumb === "Settings" && s3.head === "column" && s3.secs.join() === "layout" && s3.marked === 0
    && b3.screen === "settings" && b3.chats === chatsBefore && b3.value === "column" && b3.focused,
    "sb3 a word typed in Settings shows the found page: crumb Settings, the words as heading, the Layout section, nothing marked, no chat opened",
    { s3, b3, chatsBefore });

  await typeBar("desk");
  const s4 = await p.evaluate(() => {
    const all = document.querySelector("#setBody .sx-all"), blocks = all ? [...all.children] : [];
    return { cols: all ? getComputedStyle(all).gridTemplateColumns.split(" ").filter(Boolean).length : 0,
      blocks: blocks.length, placed: [...new Set(blocks.map(b => b.style.gridColumn))].filter(Boolean).length };
  });
  check(s4.blocks >= 3 && s4.cols >= 2 && s4.placed >= 2,
    "sb4 a word found in several sections lays them in two columns or more, placed by the packed columns", s4);

  await typeBar("appearance");
  const found5 = await p.evaluate(() => {
    const b = document.querySelector('#setBody .sx-block[data-sec="appearance"]');
    const rows = b ? [...b.querySelectorAll(".set-row")] : [];
    return { secs: document.querySelectorAll("#setBody .sx-block").length, rows: rows.length,
      without: rows.filter(r => !/appearance/i.test(r.textContent)).length };
  });
  await press('#sxSecs .sx-sec[data-sx="appearance"]');
  const page5 = await p.evaluate(() => document.querySelectorAll("#setBody .set-row").length);
  check(found5.secs >= 1 && found5.rows >= 2 && found5.rows === page5 && found5.without >= 1,
    "sb5 a section's own name brings every row of it, rows without the word included", { found5, page5 });

  await typeBar(NOTHING);
  const s6 = await p.evaluate(() => ({ head: (document.querySelector("#setBody h2") || {}).textContent,
    none: (document.querySelector("#setBody .sx-none") || {}).textContent }));
  check(s6.head === NOTHING && s6.none === NONE_EN.settings, "sb6 nothing found in Settings: the words as heading and the one line", s6);

  await front("settings");
  await p.evaluate(() => window.openSettings());
  await sleep(300);
  await typeBar("column");
  await p.keyboard.press("Escape");
  await sleep(300);
  const esc1 = Object.assign(await bar(), await p.evaluate(() => ({ head: (document.querySelector("#setBody h2") || {}).textContent })));
  await p.keyboard.press("Escape");
  await sleep(300);
  const esc2 = await bar();
  check(esc1.value === "" && esc1.focused && esc1.screen === "settings" && esc1.head === "Settings"
    && !esc2.focused && esc2.screen === "settings",
    "sb7 Escape clears the words and keeps the bar, a second Escape leaves the bar, and Settings stays in front", { esc1, esc2 });

  await typeBar("column");
  await press('#sxSecs .sx-sec[data-sx="appearance"]');
  const s8 = Object.assign(await bar(), await p.evaluate(() => ({ head: (document.querySelector("#setBody h2") || {}).textContent,
    on: [...document.querySelectorAll("#sxSecs .sx-sec.on")].map(b => b.getAttribute("data-sx")).join() })));
  check(s8.value === "" && s8.on === "appearance" && s8.head === "Appearance",
    "sb8 a section chosen in Settings clears the words and opens the section", s8);

  /* sb9, sb10: each tab its own words */
  await front("chat");
  await typeBar("wrapping");
  await front("settings");
  await typeBar("column");
  await front("library");
  await typeBar("order");
  await front("maintenance");
  await typeBar("catalog");
  const s10 = await bar();
  await front("chat");
  const kept = { chat: await bar() };
  await front("settings");
  kept.settings = Object.assign(await bar(), await p.evaluate(() => ({ head: (document.querySelector("#setBody h2") || {}).textContent })));
  await front("library");
  kept.library = Object.assign(await bar(), await p.evaluate(() => ({ head: (document.getElementById("libTitle") || {}).textContent })));
  await front("maintenance");
  kept.maintenance = Object.assign(await bar(), await p.evaluate(() => ({ head: (document.getElementById("mtTitle") || {}).textContent })));
  check(kept.chat.value === "wrapping" && kept.chat.keys
    && kept.settings.value === "column" && kept.settings.head === "column"
    && kept.library.value === "order" && kept.library.head === "order"
    && kept.maintenance.value === "catalog" && kept.maintenance.head === "catalog",
    "sb9 each tab keeps its own words while another is in front, and the chat its own", kept);
  check(s10.screen === "maintenance" && s10.chats === chatsBefore && kept.library.screen === "library",
    "sb10 typing in the Library and Maintenance opens no chat", { s10, chatsBefore });

  /* sb11 to sb13: the Library */
  await front("library");
  await typeBar("lo");
  const s11 = await p.evaluate(() => {
    const page = document.querySelector(".lib-list"), card = document.querySelector("#libPage>.sx-card");
    const secs = [...document.querySelectorAll("details.manage-sec")].filter(d => !d.hidden && d.getClientRects().length);
    return { all: !!page && page.classList.contains("is-all"), head: (document.getElementById("libTitle") || {}).textContent,
      crumb: ((document.querySelector("#libPage .sx-crumb") || {}).textContent || "").split(" · ")[0],
      marked: document.querySelectorAll("#libSecs .sx-sec.on").length, secs: secs.length,
      cols: card ? getComputedStyle(card).gridTemplateColumns.split(" ").filter(Boolean).length : 0,
      placed: [...new Set(secs.map(d => d.style.gridColumn))].filter(Boolean).length };
  });
  check(s11.all && s11.head === "lo" && s11.crumb === "Library" && s11.marked === 0 && s11.secs >= 2 && s11.cols >= 2 && s11.placed >= 2,
    "sb11 the Library's found page: crumb Library, the words as heading, nothing marked, the sections in the All page's columns", s11);

  await typeBar("scenarios");
  const s12 = await p.evaluate(() => {
    const d = document.querySelector('details.manage-sec[data-mg="intents"]');
    const rows = d ? [...d.querySelectorAll(".manage-row[data-introw]")] : [];
    return { shown: !!d && !d.hidden, rows: rows.length, hidden: rows.filter(r => r.hidden).length,
      without: rows.filter(r => !/scenario/i.test(r.textContent)).length };
  });
  await typeBar(NOTHING);
  const none12 = await p.evaluate(() => (document.getElementById("libEmptySearch") || {}).textContent);
  check(s12.shown && s12.rows > 5 && s12.hidden === 0 && s12.without > 0 && none12 === NONE_EN.library,
    "sb12 the Library: a section's own name brings every row of it; nothing found, the one line", { s12, none12 });

  await typeBar("order");
  await press('#libSecs .sx-sec[data-lm="intents"]');
  const s13 = Object.assign(await bar(), await p.evaluate(() => ({
    on: [...document.querySelectorAll("#libSecs .sx-sec.on")].map(b => b.getAttribute("data-lm")).join(),
    head: (document.getElementById("libTitle") || {}).textContent })));
  check(s13.value === "" && s13.on === "intents" && s13.head === "Scenarios", "sb13 a section chosen in the Library clears the words", s13);

  /* sb14 to sb16: Maintenance */
  await front("maintenance");
  await typeBar("catalog");
  const s14 = await p.evaluate(() => {
    const root = document.querySelector(".sx.lm-mt") || document.createElement("div"), sec = n => root.querySelector('.mt-sec[data-mt-sec="' + n + '"]');
    const hits = [...root.querySelectorAll(".mt-sec")].filter(s => s.getClientRects().length).map(s => s.getAttribute("data-mt-sec"));
    const cat = sec("Catalog"), file = sec("Catalog file");
    return { page: root.getAttribute("data-page"), head: (root.querySelector("#mtTitle") || {}).textContent,
      crumb: (root.querySelector("#mtPage .sx-crumb") || {}).textContent,
      marked: root.querySelectorAll("#mtSecs .sx-sec.on").length, hits,
      whole: !!cat && cat.querySelectorAll(".mt-miss").length === 0 && cat.querySelectorAll(".mt-row").length > 3,
      cols: [cat, file].map(s => s && s.style.gridColumn).join() };
  });
  check(s14.page === "find" && s14.head === "catalog" && s14.crumb === "Maintenance" && s14.marked === 0
    && s14.hits.includes("Catalog") && s14.hits.includes("Catalog file") && s14.hits.includes("Desk") && s14.whole && s14.cols === "1,2",
    "sb14 Maintenance finds readings on every page, the Catalog section whole by its name, in two columns, nothing marked", s14);

  await typeBar("reset");
  const reset15 = await p.evaluate(() => { const r = document.getElementById("mtResetRow"); return !!r && r.getClientRects().length > 0; });
  await typeBar(NOTHING);
  const none15 = await p.evaluate(() => { const n = document.getElementById("mtNone"); return n && n.getClientRects().length ? n.textContent : ""; });
  check(reset15 && none15 === NONE_EN.maintenance, "sb15 Maintenance finds Reset; nothing found, the one line", { reset15, none15 });

  await typeBar("catalog");
  await press('#mtSecs .sx-sec[data-mt="engine"]');
  const s16 = Object.assign(await bar(), await p.evaluate(() => ({ page: (document.querySelector(".sx.lm-mt") || document.body).getAttribute("data-page"),
    head: (document.getElementById("mtTitle") || {}).textContent })));
  check(s16.value === "" && s16.page === "engine" && s16.head === "Engine and display",
    "sb16 a section chosen in Maintenance clears the words and opens it", s16);

  /* sb17, sb18: what a screen tab greys */
  await front("chat");
  await p.focus("#pax");
  await p.keyboard.type("Ada");
  await sleep(300);
  const grey = {};
  for (const id of ["settings", "library", "maintenance"]) {
    await front(id);
    const g = await p.evaluate(() => {
      const box = document.querySelector(".fills .paxrole"), seg = document.getElementById("seg"), pax = document.getElementById("pax");
      pax.focus();
      const live = ["#factsBtn", "#signinBtn", "#theme", "#settingsBtn"].map(s => document.querySelector(s))
        .filter(el => el && el.getClientRects().length)
        .map(el => !el.closest("[inert]") && getComputedStyle(el.closest(".fill-tools > *") || el).opacity === "1");
      return { inert: !!box.closest("[inert]") && !!seg.closest("[inert]"),
        faded: [getComputedStyle(box).opacity, getComputedStyle(seg).opacity],
        paxFocus: document.activeElement === pax, pax: pax.value, live };
    });
    const pl = await p.$('#seg button[data-l="pl"]');
    const r = pl && await pl.boundingBox();
    if (r) await p.mouse.click(r.x + r.width / 2, r.y + r.height / 2);
    await sleep(200);
    g.lang = await p.evaluate(() => window.lang);
    grey[id] = g;
  }
  check(Object.values(grey).every(g => g.inert && g.faded.every(o => o === "0.45") && !g.paxFocus && g.pax === "" && g.lang === "en"
    && g.live.length >= 3 && g.live.every(Boolean)),
    "sb17 in each screen tab the class, the customer's name and EN | PL are faded, inert, take no focus and no press, and hold no chat value; quick facts, the account, the theme and the menu stay live",
    grey);

  await front("chat");
  const s18 = await p.evaluate(() => {
    const box = document.querySelector(".fills .paxrole"), seg = document.getElementById("seg");
    return { inert: !!box.closest("[inert]") || !!seg.closest("[inert]"), faded: [getComputedStyle(box).opacity, getComputedStyle(seg).opacity],
      pax: document.getElementById("pax").value };
  });
  check(!s18.inert && s18.faded.every(o => o === "1") && s18.pax === "Ada", "sb18 back in the chat they are live, and the chat's name is back", s18);

  /* sb19, sb20: Polish */
  await p.evaluate(() => localStorage.setItem("eUiLang", "pl"));
  await boot();
  const plWords = {}, plNone = {};
  for (const id of ["settings", "library", "maintenance"]) {
    await front(id);
    await typeBar("");
    plWords[id] = (await bar()).words;
    await typeBar(NOTHING);
    plNone[id] = await p.evaluate(() => {
      const n = document.querySelector("#setBody .sx-none, #libEmptySearch, #mtNone");
      return n && n.getClientRects().length ? n.textContent : "";
    });
  }
  check(Object.keys(PL).every(id => plWords[id] === PL[id]), "sb19 in Polish, the bar's words in the three tabs", plWords);
  check(Object.keys(PL).every(id => plNone[id] === NONE_PL[id]), "sb20 in Polish, the line when nothing is found in the three tabs", plNone);
  done = true;
} catch (e) {
  console.log("  FAIL the run stopped: " + String(e && e.message || e));
  fails++;
} finally {
  if (browser) await browser.close();
  E.removeLab(lab);
}
if (done && checks !== EXPECTED) { console.log("  FAIL ran " + checks + " checks, expected " + EXPECTED); fails++; }
console.log((fails ? "FAIL " : "PASS ") + "desk-search-bar: " + (checks - (fails > checks ? checks : fails)) + "/" + checks + " checks" + (done ? "" : " - SUITE DID NOT COMPLETE"));
process.exit(done ? E.exitOf(fails) : 78);
