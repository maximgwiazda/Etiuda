/* ONE SEARCH BAR IN EVERY TAB, the desk's half. Chrome, headless, no fixtures.
 *
 *   node tests/desk-search-bar.mjs [--engine <file>]
 *
 * The bar in the header searches the tab it stands in, as the words are typed; Settings, the Library and Maintenance
 * have no field of their own. Each tab keeps its own words while another is in front, Escape clears them and a second
 * Escape leaves the bar, and choosing a section on the left clears them. The found page has no crumb above it,
 * the words as the heading and the results under their sections' names in the All page's columns, with nothing on the
 * left marked; a word that is a section's own name brings the whole section. Typing in a screen tab never opens a
 * chat. The class, the customer's name and EN | PL are faded, inert and empty in a screen tab, and live in a chat.
 *
 *   sb1  no small field stands in the left panel of Settings, the Library or Maintenance, whose sections stand there
 *   sb2  the bar says what it searches in each screen tab, without the chat's keys; a chat shows its words and keys
 *   sb3  a word typed in Settings: the found page, no crumb, the words as heading, the Appearance section, nothing
 *        on the left marked, and no chat opened
 *   sb4  a word found in several sections: the sections stand in two columns or more, placed by the packed columns
 *   sb5  a section's own name brings every row of that section
 *   sb6  nothing found in Settings: the heading and the one line
 *   sb7  Escape clears the words and keeps the bar; a second Escape leaves the bar, and the tab stays
 *   sb8  a section chosen in Settings clears the words and opens the section
 *   sb9  each tab keeps its own words while another is in front, a chat its own
 *   sb10 typing in the Library and Maintenance opens no chat either
 *   sb11 the Library's found page: no crumb, the words as heading, nothing marked, sections in the All page's columns
 *   sb12 the Library: a section's own name brings every row; nothing found, the one line
 *   sb13 a section chosen in the Library clears the words
 *   sb14 Maintenance finds readings on every page, no crumb, a section by its own name whole, in two columns, nothing marked;
 *        a reading without the words stands hidden
 *   sb15 Maintenance finds Reset, and hides it where the words are not in it; nothing found, the one line
 *   sb16 a section chosen in Maintenance clears the words
 *   sb17 in a screen tab the class, the customer's name and EN | PL are faded, inert, take no focus and no press, and
 *        show no value from the chat; quick facts, the account, the theme and the menu stay live. The class drum is
 *        hidden on the headless desk while it waits for a role, so its own fade is not measured; its inertness is
 *   sb18 back in the chat they are live again and the chat's name is back
 *   sb19 in Polish, the bar's words in the three tabs
 *   sb20 in Polish, the line when nothing is found in the three tabs
 *   sb21 Enter in the bar on each screen tab opens no chat, not for an instant: the strip is watched through the press
 *   sb22 Escape in the Library and Maintenance clears the words, and a second leaves the bar
 *   sb23 Tab and Shift+Tab from the bar in each screen tab never land in the class, the name or EN | PL, and typing
 *        where the name stands writes nothing into it
 *   sb24 each tab keeps its words when fronted by its tab in the strip
 *   sb25 a screen tab closed and opened again starts with no words
 *   sb26 in a screen tab EN | PL marks neither language; in a chat the chosen one is marked
 *   sb27 the bar has no tooltip in a screen tab; in a chat it has its own
 *   sb28 the Library's found page counts what it shows under Categories & replies and Scenarios, and the catalog's
 *        totals come back with the words gone
 *   sb31 on the same page each category's own count is the replies shown under it, its tooltip saying the same
 *        number; a category's own name brings its whole count, and the counts come back whole with the words gone
 *   sb29 Settings and the Library reached from the Menu, and Maintenance by its opener, show the tab as it was left,
 *        words kept
 *   sb30 a road that names a Settings section (a shortcut, or a link into Keyboard shortcuts) clears the words and
 *        shows that section
 *   sb32 in a chat, at widths from 1500 to 720 and in both languages, a key hint stands whole or not at all, and the
 *        second goes before the first
 *   sb33 in a narrow window the scenario panel a search opens leaves once the search field is left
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
const EXPECTED = 33;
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
  const fields = {}, words = {}, rails = {};
  for (const id of ["settings", "library", "maintenance"]) {
    await front(id);
    fields[id] = await p.evaluate(() => document.getElementById("screenHost").querySelectorAll("#sxSearch, #libSearch, #sxQ, .sx-search, .sx-nav input").length);
    rails[id] = await p.evaluate(() => document.getElementById("screenHost").querySelectorAll(".sx-nav .sx-sec").length);
    const b = await bar();
    words[id] = { words: b.words, keys: b.keys };
  }
  check(Object.values(fields).every(n => n === 0) && Object.values(rails).every(n => n >= 4),
    "sb1 no small field stands in the left panel of Settings, the Library or Maintenance, and their sections stand there", { fields, rails });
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
    return { crumb: !!body.querySelector(".sx-crumb, .sx-back"), first: (body.firstElementChild || {}).tagName, head: (body.querySelector("h2") || {}).textContent,
      secs: [...body.querySelectorAll(".sx-block")].map(b => b.getAttribute("data-sec")),
      marked: document.querySelectorAll("#sxSecs .sx-sec.on").length };
  });
  const b3 = await bar();
  check(!s3.crumb && s3.first === "H2" && s3.head === "column" && s3.secs.join() === "appearance" && s3.marked === 0
    && b3.screen === "settings" && b3.chats === chatsBefore && b3.value === "column" && b3.focused,
    "sb3 a word typed in Settings shows the found page: no crumb, the words as heading, the Appearance section, nothing marked, no chat opened",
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
  await p.evaluate(() => window.openSettings("all"));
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
      crumb: !!document.querySelector("#libPage .sx-crumb"), first: (document.querySelector("#libPage") || {}).firstElementChild?.id,
      marked: document.querySelectorAll("#libSecs .sx-sec.on").length, secs: secs.length,
      cols: card ? getComputedStyle(card).gridTemplateColumns.split(" ").filter(Boolean).length : 0,
      placed: [...new Set(secs.map(d => d.style.gridColumn))].filter(Boolean).length };
  });
  check(s11.all && s11.head === "lo" && !s11.crumb && s11.first === "libTitle" && s11.marked === 0 && s11.secs >= 2 && s11.cols >= 2 && s11.placed >= 2,
    "sb11 the Library's found page: no crumb, the words as heading, nothing marked, the sections in the All page's columns", s11);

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
      crumb: !!root.querySelector("#mtPage .sx-crumb"), first: ((root.querySelector("#mtPage") || {}).firstElementChild || {}).id,
      marked: root.querySelectorAll("#mtSecs .sx-sec.on").length, hits,
      whole: !!cat && cat.querySelectorAll(".mt-miss").length === 0 && cat.querySelectorAll(".mt-row").length > 3,
      cols: [cat, file].map(s => s && s.style.gridColumn).join(),
      /* outside a section that came whole by its name, a reading without the word is hidden and one with it shown */
      wrong: [...root.querySelectorAll(".mt-sec .mt-row")].filter(r => !/catalog/i.test((r.closest(".mt-sec").querySelector("h3") || {}).textContent)
        && (r.getClientRects().length > 0) !== /catalog/i.test(r.textContent)).length,
      hidden: [...root.querySelectorAll(".mt-sec .mt-row")].filter(r => !r.getClientRects().length).length,
      wrongRows: [...root.querySelectorAll(".mt-sec .mt-row")].filter(r => !/catalog/i.test((r.closest(".mt-sec").querySelector("h3") || {}).textContent)
        && (r.getClientRects().length > 0) !== /catalog/i.test(r.textContent)).map(r => r.closest(".mt-sec").getAttribute("data-mt-sec") + ": " + r.textContent.slice(0, 60)) };
  });
  check(s14.page === "find" && s14.head === "catalog" && !s14.crumb && s14.first === "mtTitle" && s14.marked === 0
    && s14.hits.includes("Catalog") && s14.hits.includes("Catalog file") && s14.hits.includes("Desk") && s14.whole && s14.cols === "1,2"
    && s14.wrong === 0 && s14.hidden > 5,
    "sb14 Maintenance finds readings on every page, no crumb, the Catalog section whole by its name, in two columns, nothing marked", s14);

  const resetShown = () => p.evaluate(() => { const r = document.getElementById("mtResetRow"); return !!r && r.getClientRects().length > 0; });
  const resetHas = w => p.evaluate(w => { const r = document.getElementById("mtResetRow"); return !!r && r.textContent.toLowerCase().includes(w); }, w);
  await typeBar("reset");
  const reset15 = await resetShown();
  await typeBar("rev");
  const rev15 = { shown: await resetShown(), has: await resetHas("rev") };
  await typeBar(NOTHING);
  const none15 = await p.evaluate(() => { const n = document.getElementById("mtNone"); return n && n.getClientRects().length ? n.textContent : ""; });
  const nothing15 = await resetShown();
  check(reset15 && !rev15.has && !rev15.shown && !nothing15 && none15 === NONE_EN.maintenance,
    "sb15 Maintenance finds Reset and hides it where the words are not in it; nothing found, the one line", { reset15, rev15, nothing15, none15 });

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
      const cls = ["#roleDrum", "#roleSel", "#genderDrum", "#paxClear"].map(s => document.querySelector(s)).filter(Boolean);
      return { inert: !!box.closest("[inert]") && !!seg.closest("[inert]") && cls.length >= 3 && cls.every(el => !!el.closest("[inert]")),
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

  /* sb21: Enter in the bar on each screen tab; the strip is watched through the press, so a chat opened and taken
     back in the same turn still shows */
  const enter = {};
  for (const id of ["settings", "library", "maintenance"]) {
    await front(id);
    await typeBar("order");
    await p.evaluate(() => {
      window.__chatAdds = 0;
      window.__chatObs = new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => {
        if (n.nodeType === 1 && (n.matches(".tab:not(.screen)") || n.querySelector(".tab:not(.screen)"))) window.__chatAdds++;
      })));
      window.__chatObs.observe(document.getElementById("tabsBar"), { childList: true, subtree: true });
      window.__chatsAt = window.tabs.length;
    });
    await p.keyboard.press("Enter");
    const now = await p.evaluate(() => ({ chats: window.tabs.length, screen: window.screenOn }));
    await sleep(400);
    enter[id] = Object.assign(now, await p.evaluate(() => {
      window.__chatObs.disconnect();
      return { before: window.__chatsAt, adds: window.__chatAdds, after: window.tabs.length, screenAfter: window.screenOn };
    }));
    await typeBar("");
  }
  check(Object.entries(enter).every(([id, e]) => e.chats === e.before && e.after === e.before && e.adds === 0 && e.screen === id && e.screenAfter === id),
    "sb21 Enter in the bar on each screen tab opens no chat, at the press or after, and the tab stays in front", enter);

  /* sb22: Escape in the Library and Maintenance */
  const esc22 = {};
  for (const [id, title] of [["library", "libTitle"], ["maintenance", "mtTitle"]]) {
    await front(id);
    await typeBar("order");
    await p.keyboard.press("Escape");
    await sleep(300);
    const one = Object.assign(await bar(), await p.evaluate(t => ({ head: (document.getElementById(t) || {}).textContent }), title));
    await p.keyboard.press("Escape");
    await sleep(300);
    esc22[id] = { one, two: await bar() };
  }
  check(Object.entries(esc22).every(([id, e]) => e.one.value === "" && e.one.focused && e.one.screen === id && e.one.head !== "order"
    && !e.two.focused && e.two.screen === id),
    "sb22 Escape in the Library and Maintenance clears the words and keeps the bar, and a second Escape leaves it", esc22);

  /* sb23: the keyboard never reaches what a screen tab greys */
  const walk = {};
  for (const id of ["settings", "library", "maintenance"]) {
    await front(id);
    const landed = [];
    for (const dir of ["Tab", "Shift+Tab"]) {
      await p.focus("#intent");
      for (let i = 0; i < 30; i++) {
        if (dir === "Tab") await p.keyboard.press("Tab");
        else { await p.keyboard.down("Shift"); await p.keyboard.press("Tab"); await p.keyboard.up("Shift"); }
        const where = await p.evaluate(() => { const a = document.activeElement; return a && a.closest(".fills .paxrole, #seg") ? (a.id || a.className || a.tagName) : ""; });
        if (where) landed.push(dir + ":" + where);
      }
    }
    const r = await (await p.$("#pax")).boundingBox();
    if (r) await p.mouse.click(r.x + r.width / 2, r.y + r.height / 2);
    await p.keyboard.type("Zed", { delay: 5 });
    await sleep(300);
    walk[id] = { landed, pax: await p.evaluate(() => document.getElementById("pax").value) };
    await typeBar("");
  }
  await front("chat");
  const chatPax = await p.evaluate(() => document.getElementById("pax").value);
  check(Object.values(walk).every(w => !w.landed.length && w.pax === "") && chatPax === "Ada",
    "sb23 Tab and Shift+Tab from the bar never land in the class, the name or EN | PL in a screen tab, and typing where the name stands writes nothing",
    { walk, chatPax });

  /* sb24: fronted by the tab strip */
  for (const [id, w] of [["settings", "column"], ["library", "order"], ["maintenance", "catalog"]]) { await front(id); await typeBar(w); }
  const strip = {};
  for (const id of ["chat", "settings", "library", "maintenance", "settings"]) {
    const sel = id === "chat" ? "#tabsBar .tab:not(.screen) .tab-label" : '#tabsBar .tab.screen[data-sid="' + id + '"] .tab-label';
    const h = await p.$(sel);
    if (h) { await h.click(); await sleep(400); }
    strip[id] = (await bar()).value;
  }
  check(strip.chat === "wrapping" && strip.settings === "column" && strip.library === "order" && strip.maintenance === "catalog",
    "sb24 each tab keeps its words when fronted by its tab in the strip", strip);

  /* sb25: closed and opened again */
  const fresh = {};
  for (const id of ["settings", "library", "maintenance"]) {
    await front(id);
    await typeBar("order");
    await p.evaluate(id => window.closeScreenTab(id), id);
    await sleep(300);
    await front(id);
    fresh[id] = Object.assign(await bar(), await p.evaluate(() => ({ found: !!document.querySelector("#setBody .sx-found, .lib-list.is-find, .sx.lm-mt[data-page=find]") })));
  }
  check(Object.entries(fresh).every(([id, f]) => f.screen === id && f.value === "" && !f.found),
    "sb25 a screen tab closed and opened again starts with no words", fresh);

  /* sb26, sb27: EN | PL and the tooltip */
  const marks = async () => p.evaluate(() => {
    const b = [...document.querySelectorAll("#seg button")].map(x => ({ on: x.classList.contains("on"), color: getComputedStyle(x).color,
      outline: getComputedStyle(x).outlineStyle }));
    const on = b.filter(x => x.on), off = b.filter(x => !x.on);
    return { same: !!on.length && !!off.length && on.every(x => off.every(y => y.color === x.color)), b,
      title: document.getElementById("intent").getAttribute("title") };
  });
  const look = {};
  for (const id of ["settings", "library", "maintenance", "chat"]) { await front(id); look[id] = await marks(); }
  check(["settings", "library", "maintenance"].every(id => look[id].same) && !look.chat.same,
    "sb26 in a screen tab EN | PL marks neither language; in a chat the chosen one is marked", look);
  check(["settings", "library", "maintenance"].every(id => !look[id].title) && !!look.chat.title,
    "sb27 the bar has no tooltip in a screen tab; in a chat it has its own", Object.fromEntries(Object.entries(look).map(([k, v]) => [k, v.title])));

  /* sb28: the Library's counts */
  const counts = () => p.evaluate(() => {
    const c = k => ((document.querySelector('details.manage-sec[data-mg="' + k + '"] > summary > .mg-count') || {}).textContent || "").trim();
    const shown = (k, sel) => [...document.querySelectorAll('details.manage-sec[data-mg="' + k + '"] ' + sel)].filter(r => !r.closest("[hidden]")).length;
    return { cat: c("catmac"), int: c("intents"), rows: shown("catmac", ".mg-card-row:not(.is-hidden)"), cats: shown("catmac", ".mg-cat"),
      ints: shown("intents", ".manage-row[data-introw]") };
  });
  await front("library");
  await typeBar("");
  await press('#libSecs .sx-sec[data-lm="all"]');
  const total28 = await counts();
  await typeBar("delivery");
  const found28 = await counts();
  await typeBar("");
  const back28 = await counts();
  const lead = s => (String(s).match(/\d+/g) || []).map(Number);
  const cat28 = lead(found28.cat);
  check(found28.int === String(found28.ints) && found28.ints < lead(total28.int)[0]
    && cat28.length === 3 && cat28[1] === found28.rows && cat28[2] === found28.cats && found28.rows < lead(total28.cat)[1]
    && back28.cat === total28.cat && back28.int === total28.int,
    "sb28 the Library's found page counts what it shows under Categories & replies and Scenarios, and the totals come back with the words gone",
    { total28, found28, back28 });

  /* sb31: a category's own count */
  const catCounts = () => p.evaluate(() => [...document.querySelectorAll('details.manage-sec[data-mg="catmac"] .mg-cat')]
    .filter(c => !c.closest("[hidden]") && c.querySelector(".mg-cat-n"))
    .map(c => {
      const nEl = c.querySelector(".mg-cat-n"), lab = c.querySelector(".mg-cat-lab2"), fixed = c.querySelector(".mg-cat-fixed");
      return { k: c.getAttribute("data-cat"), n: nEl.textContent.trim(), tip: (String(nEl.getAttribute("title") || "").match(/\d+/) || [""])[0],
        name: ((lab && lab.value) || (fixed && fixed.textContent) || "").trim(),
        rows: [...c.querySelectorAll(".mg-card-row")].filter(r => !r.closest("[hidden]")).length };
    }));
  await typeBar("");
  const whole31 = await catCounts();
  await typeBar("delivery");
  const found31 = await catCounts();
  await typeBar("");
  const fullOf = Object.fromEntries(whole31.map(c => [c.k, c.n]));
  /* a category cut down by the word above, searched by its own name */
  const named31 = found31.find(c => c.n !== fullOf[c.k] && c.name) || {};
  await typeBar(named31.name || NOTHING);
  const byName = (await catCounts()).find(c => c.k === named31.k) || {};
  await typeBar("");
  const back31 = await catCounts();
  check(found31.length > 0 && found31.every(c => c.n === String(c.rows) && c.tip === c.n) && found31.some(c => c.n !== fullOf[c.k])
    && !!named31.k && byName.n === fullOf[named31.k] && byName.tip === byName.n
    && back31.length === whole31.length && back31.every(c => c.n === fullOf[c.k] && c.tip === c.n),
    "sb31 on the Library's found page each category's own count is the replies shown under it, its tooltip the same number; its own name brings its whole count, and the counts come back whole with the words gone",
    { found31: found31.slice(0, 6), named31, byName, back: back31.slice(0, 3), whole: whole31.slice(0, 3) });

  /* sb29, sb30: one tab is one place */
  const viaMenu = async act => { await press("#settingsBtn"); await press('#settingsMenu button[data-act="' + act + '"]'); };
  for (const [id, w] of [["settings", "column"], ["library", "order"], ["maintenance", "catalog"]]) { await front(id); await typeBar(w); }
  await front("chat");
  const road = {};
  await viaMenu("settings");
  road.settings = Object.assign(await bar(), await p.evaluate(() => ({ head: (document.querySelector("#setBody h2") || {}).textContent })));
  await front("chat");
  await viaMenu("manage");
  road.library = Object.assign(await bar(), await p.evaluate(() => ({ head: (document.getElementById("libTitle") || {}).textContent })));
  await front("chat");
  await p.evaluate(() => window.openMaintenance());
  await sleep(400);
  road.maintenance = Object.assign(await bar(), await p.evaluate(() => ({ head: (document.getElementById("mtTitle") || {}).textContent })));
  check(road.settings.screen === "settings" && road.settings.value === "column" && road.settings.head === "column"
    && road.library.screen === "library" && road.library.value === "order" && road.library.head === "order"
    && road.maintenance.screen === "maintenance" && road.maintenance.value === "catalog" && road.maintenance.head === "catalog",
    "sb29 Settings and the Library reached from the Menu, and Maintenance by its opener, show the tab as it was left, words kept", road);

  const named = {};
  await front("chat");
  await p.evaluate(() => window.openSettings("keys"));
  await sleep(400);
  named.shortcut = Object.assign(await bar(), await p.evaluate(() => ({ head: (document.querySelector("#setBody h2") || {}).textContent,
    on: [...document.querySelectorAll("#sxSecs .sx-sec.on")].map(b => b.getAttribute("data-sx")).join() })));
  await typeBar("column");
  await front("chat");
  await viaMenu("about");
  named.about = Object.assign(await bar(), await p.evaluate(() => ({ head: (document.querySelector("#setBody h2") || {}).textContent,
    on: [...document.querySelectorAll("#sxSecs .sx-sec.on")].map(b => b.getAttribute("data-sx")).join() })));
  check(named.shortcut.screen === "settings" && named.shortcut.value === "" && named.shortcut.on === "keys" && named.shortcut.head === "Keyboard shortcuts"
    && named.about.screen === "settings" && named.about.value === "" && named.about.on === "about",
    "sb30 a road that names a Settings section clears the words and shows that section", named);

  /* sb32: each hint in the chat's bar, at each width, is whole inside the bar or wholly outside it */
  const hintsAt = async () => {
    await front("chat");
    await typeBar("");
    const seen = [];
    for (const width of [1500, 1280, 1180, 1120, 1080, 1024, 960, 900, 820, 720]) {
      await p.setViewport({ width, height: 900 }); await sleep(400);
      seen.push([width, await p.evaluate(() => {
        const ph = document.getElementById("intentPh"), box = ph.getBoundingClientRect(), kbds = ph.querySelectorAll(".ph-keys kbd");
        if (kbds.length < 2) return null;
        const of = (from, to) => {
          const r = document.createRange(); r.setStartBefore(from); r.setEndAfter(to);
          const b = r.getBoundingClientRect();
          if (!b.width || b.left >= box.right - .5 || b.top >= box.bottom - .5 || b.bottom <= box.top + .5) return "gone";
          return b.right <= box.right + .5 && b.top >= box.top - .5 && b.bottom <= box.bottom + .5 ? "whole" : "cut";
        };
        return [of(kbds[0], kbds[0].nextSibling), of(kbds[1], kbds[1].parentNode.lastChild)];
      })]);
    }
    await p.setViewport({ width: 1500, height: 950 }); await sleep(400);
    return seen;
  };
  const hintsOk = seen => seen.every(([, h]) => h && h.every(x => x !== "cut") && (h[1] !== "whole" || h[0] === "whole"))
    && seen[0][1].join() === "whole,whole" && seen.some(([, h]) => h[1] === "gone");
  const hintsEn = await hintsAt();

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
  const hintsPl = await hintsAt();
  check(hintsOk(hintsEn) && hintsOk(hintsPl), "sb32 a key hint in the chat's bar stands whole or not at all, the second going first, at every width",
    { en: hintsEn.map(([w, h]) => w + " " + h), pl: hintsPl.map(([w, h]) => w + " " + h) });
  /* sb33: in a narrow window the scenario panel stands over the replies only while the search is worked at */
  await p.evaluate(() => localStorage.setItem("eUiLang", "en"));
  await p.setViewport({ width: 900, height: 800 });
  await boot();
  await typeBar("order");
  await sleep(500);
  const peeking = () => p.evaluate(() => document.body.classList.contains("rail-peek"));
  const typed = await peeking();
  await p.evaluate(() => document.getElementById("intent").blur());
  await sleep(150);
  const left = await peeking();
  check(typed && !left, "sb33 in a narrow window the scenario panel that a search opens leaves the replies once the search field is left", { typed, left });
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
