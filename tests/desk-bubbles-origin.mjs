/* Every blue bubble hangs from the control it comes from (board 1001).
 *
 *   node tests/desk-bubbles-origin.mjs
 *
 * Headless Chrome on the built engine page and the shipped sample catalog. The measure is the eye's: the
 * pointer's point, read from the laid-out box of the bubble's .bub-tip, lies within the control's span along
 * the edge it faces and no further than the bubble's gap (10 px) and a pixel from that edge, with the whole bubble
 * inside the window. A bubble with no pointer, off screen, or pointing elsewhere is red; so is a control not on
 * screen. Each check names the bubble.
 *   b1  the questions: Close Etiuda Desk?, loading a catalog over one's own cards (from the Load pressed, and from the
 *       catalog's name when nothing was pressed), Clear local changes?, Reset Etiuda Desk?, the reset left unfinished,
 *       the proxy's sign-in, the agent's name with no reply to hang from
 *   b2  every Undo, as the toast at the window's foot: the toast's own green, no pointer, centred above the footer, one green and white in both themes, Undo white in light and mint in dark
 *   b3  the notices, from the control of the thing they concern, and a second from one control from the first
 *   b4  the rescue the boot guard draws at a start whose storage refuses, from Etiuda's name
 *   b5  the questions and three Undos in Polish light, English dark and Polish dark
 *   b6  the confirmations' buttons in the family's order, light and dark: the acting choice first, on the fill's dark,
 *       and the way out filled (white; the pale tint of the fill in the dark) and last: Close Etiuda Desk?, loading over one's own cards, Clear local changes?, the
 *       reset left unfinished
 *   b7  the tour's step for the Quick replies window, carried by that window's own page (the shell's pickerDoc, its
 *       host stood in for and answered by the desk page's own "open"): above the search box, the pointer on the box,
 *       the rows below it uncovered, the room it reports what it takes; the desk's bubble stands aside meanwhile, and
 *       the window's Next moves the desk's tour on; and at 600 px the foot's three key hints stand whole, the opening's
 *       count giving way; English light and Polish dark
 *   b12 the dark theme's bubbles wear one treatment: in each family that holds a main button or a text field (the tour card, the
 *       account bubble, the Undo that asks, the name, proxy, reset, reword, flag and share fields, the account link) the main
 *       button is the pale tint #d6e6ff with the ink #0a2f6b, the field is the theme's own with its hairline and dim
 *       placeholder, the second button is as built, the undo toast's button is mint #d1fae5 with the ink #065f46 on its green; the light theme is
 *       white on the fill and white fields, as built
 *   b11 another card opened over the typing: its editor stands beside the first, which keeps its typing, and no Undo is drawn
 *   b1 and b5 include the account button's panel, a bubble hung from the button (was: a box under it, with no pointer)
 *   bp1 the account's check has teeth: the bubble hung from another control in a scratch copy of the built page turns it red
 *   b8  the tour's steps that hang from a tab: the Library's tab, its section rail and the first row of its list,
 *       Settings' tab and its rail, each walked by the tour's own Next from the Menu's Library step, and the step back
 *       to a conversation from the conversation's tab with Settings in front; the pointer within the control's span and
 *       no further than the tour's gap (12 px) and a pixel from its ring, the ring round the control, the Library's tab
 *       still open when Settings' steps stand; English light and Polish dark
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { shellText, fileOf } from "./shell-code.cjs";
const require = createRequire(import.meta.url);
const E = require("./engine.js");
const { seatPage } = require("./seat-page.js");
const puppeteer = require("puppeteer-core");

const PRIO = E.belowNormal();
console.log("       this run at " + (PRIO.below ? "below-normal" : "priority " + PRIO.priority) + " priority");

let fails = 0, checks = 0;
const check = (ok, what, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + what + (ok || detail === undefined ? "" : ": " + JSON.stringify(detail)));
  if (!ok) fails++;
};
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PLANTS_OFF = process.env.ETIUDA_PLANTS === "off";
const EXPECTED = 20 + (PLANTS_OFF ? 0 : 1);

const lab = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-bubbles-"));
fs.copyFileSync(E.ENGINE_PATH, path.join(lab, "etiuda.html"));
const SEED_CATALOG = fs.readFileSync(path.join(E.ROOT, "shell", "sample-catalog.ec"), "utf8");
let url = "file:///" + path.join(lab, "etiuda.html").replace(/\\/g, "/");
let browser = null;

async function boot({ lang = "en", theme = "light", viewport = { width: 1280, height: 860 } } = {}) {
  const page = await browser.newPage();
  await page.setViewport({ ...viewport, deviceScaleFactor: 1 });
  await page.evaluateOnNewDocument((lang, theme) => {
    try {
      for (const [k, v] of [["eTourDone_v3", "1"], ["eTourInvite_v3", "1"], ["eFirstSigninSeen", "1"], ["eAgent", "Bench Agent"], ["eNameAsked", "1"],
        ["eTheme", theme], ["eUiLang", lang], ["eStill", "1"], ["eRail", "1"]]) localStorage.setItem(k, v);
    } catch (e) {}
  }, lang, theme);
  await seatPage(page);
  await E.seedCatalog(page, SEED_CATALOG);
  await page.goto(url, { waitUntil: "load", timeout: 60000 });
  await page.waitForFunction(() => !!document.getElementById("ecYes") || document.querySelectorAll("#list .card").length > 0, { timeout: 30000 });
  if (await page.$("#ecYes")) await page.click("#ecYes");
  await page.waitForFunction(() => document.querySelectorAll("#list .card").length > 0 && !document.getElementById("ecYes")
    && !document.querySelector(".e-launch-veil"), { timeout: 30000 });
  await page.evaluate(() => { document.documentElement.classList.add("e-still"); });
  return page;
}

/* The measure, in the page: where the pointer's point is against the control's box. */
const MEASURE = String.raw`window.__typeIn = function(){
  const f=[...document.querySelectorAll("#modalCard input[type=text], #modalCard textarea")].find(x=>x.getClientRects().length && !x.disabled);
  f.value=f.value+" more"; f.dispatchEvent(new Event("input", {bubbles:true}));
};
window.__bubAt = function(bub, ctl){
  if(!bub) return {why:"no bubble"};
  const side=bub.getAttribute("data-side");
  const tip=bub.querySelector(":scope > .bub-tip");
  if(!tip || !tip.getClientRects().length) return {why:"no pointer", side:side};
  if(!ctl || !ctl.getClientRects().length) return {why:"no control on screen", side:side};
  const t=tip.getBoundingClientRect(), c=ctl.getBoundingClientRect();
  let perp, along, lo, hi;
  if(side==="below"){ perp=t.top-c.bottom; along=t.left+t.width/2; lo=c.left; hi=c.right; }
  else if(side==="above"){ perp=c.top-t.bottom; along=t.left+t.width/2; lo=c.left; hi=c.right; }
  else if(side==="right"){ perp=t.left-c.right; along=t.top+t.height/2; lo=c.top; hi=c.bottom; }
  else if(side==="left"){ perp=c.left-t.right; along=t.top+t.height/2; lo=c.top; hi=c.bottom; }
  else return {why:"side "+side};
  const b=bub.getBoundingClientRect(), shown=b.top>=-1 && b.left>=-1 && b.bottom<=innerHeight+1 && b.right<=innerWidth+1;
  const ok=shown && perp>=-2 && perp<=11 && along>=lo-0.5 && along<=hi+0.5;
  return {ok:ok, shown:shown, side:side, perp:Math.round(perp*10)/10, along:Math.round(along), span:[Math.round(lo),Math.round(hi)]};
};
/* The Undo as the eye sees it: the toast's own green pill, no pointer, centred at the window's foot above the footer, its
   Undo button inside it. */
window.__toastAt = function(bub){
  if(!bub) return {why:"no Undo"};
  const tip=bub.querySelector(":scope > .bub-tip"), btn=bub.querySelector("#eUndoBtn"), toast=document.getElementById("toast");
  const b=bub.getBoundingClientRect(), foot=document.querySelector("footer"), footBox=foot && foot.getBoundingClientRect();
  const floor=(footBox && footBox.height && footBox.top<innerHeight) ? footBox.top : innerHeight;
  const fill=getComputedStyle(bub).backgroundColor, toastFill=toast ? getComputedStyle(toast).backgroundColor : "?";
  const centred=Math.abs(b.left-(innerWidth-b.right))<=1, atFoot=b.bottom<=floor+0.5 && floor-b.bottom<=40;
  const inside=!!btn && btn.getClientRects().length>0 && bub.contains(btn);
  /* One green in both themes, white on it; Undo white with the green's ink in light, mint with a deep green ink in dark. */
  const dark=matchMedia("(prefers-color-scheme: dark)").matches ? document.documentElement.dataset.theme!=="light" : document.documentElement.dataset.theme==="dark";
  const bs=btn ? getComputedStyle(btn) : null, green="rgb(10, 125, 74)";
  const colours=fill===green && getComputedStyle(bub).color==="rgb(255, 255, 255)" && !!bs
    && bs.backgroundColor===(dark ? "rgb(209, 250, 229)" : "rgb(255, 255, 255)") && bs.color===(dark ? "rgb(6, 95, 70)" : green);
  const ok=!tip && fill===toastFill && colours && centred && atFoot && b.top>=0 && inside;
  return {ok:ok, pointer:!!tip, fill:fill, toastFill:toastFill, dark:dark, button_fill:bs && bs.backgroundColor, button_ink:bs && bs.color,
    centred:centred, atFoot:atFoot, gap:Math.round(floor-b.bottom), button:inside};
};`;

/* One case: `act` runs in the page and answers {bub, ctl} as selectors or a note; the measure runs a few frames later. */
async function measure(page, act, arg) {
  await page.evaluate(MEASURE);
  let sel;
  try { sel = await page.evaluate(act, arg); } catch (e) { return { why: "act threw: " + String(e && e.message || e).split(String.fromCharCode(10))[0] }; }
  await sleep(450);
  return page.evaluate(sel => {
    if (!sel || sel.why) return sel || { why: "act answered nothing" };
    const bub = document.querySelector(sel.bub);
    const all = [...document.querySelectorAll(sel.ctl)].filter(e => e.getClientRects().length && !e.closest(".e-gone,[hidden]"));
    const ctl = all[Math.min(sel.ctlAt || 0, all.length - 1)];
    return Object.assign({ name: sel.name }, window.__bubAt(bub, ctl));
  }, sel);
}
const tidy = page => page.evaluate(() => {
  ["eCloseAsk", "eLoose", "eClearAsk", "eResetAsk", "eProxyAsk", "eUndo"].forEach(id => { const e = document.getElementById(id); if (e) e.remove(); });
  if (document.getElementById("signinPanel")) document.getElementById("signinBtn").click();
  if (document.getElementById("signinPanel")) document.getElementById("signinBtn").click();
  document.querySelectorAll(".bub-ask").forEach(e => { if (e.closest("body") && !e.id) e.remove(); });
  try { closeModal(); } catch (e) {}
});

/* THE QUESTIONS. Each act answers which bubble and which control. */
const QUESTIONS = [
  ["Close Etiuda Desk?", () => {
    document.body.classList.add("e-host");
    document.getElementById("pax").value = "A traveller"; document.getElementById("pax").dispatchEvent(new Event("input", { bubbles: true }));
    askClose(() => {});
    return { name: "close", bub: "#eCloseAsk", ctl: "#winClose" };
  }],
  ["Loading a catalog over one's own cards, from the Load pressed", () => {
    openManage();
    const b = document.getElementById("mgImportCatalog");
    b.focus();
    askLoose(() => {});
    return { name: "loose-pressed", bub: "#eLoose", ctl: "#mgImportCatalog" };
  }],
  ["Loading a catalog over one's own cards, from the catalog's name when nothing was pressed", () => {
    try { closeScreenTab && closeScreenTab("library"); } catch (e) {}
    document.activeElement && document.activeElement.blur && document.activeElement.blur();
    askLoose(() => {});
    return { name: "loose-drop", bub: "#eLoose", ctl: "#catNow" };
  }],
  ["Clear local changes?", () => {
    { const id = document.querySelector("#list .card[data-id]").dataset.id; if (!isFavourite(id)) toggleFavourite(id); } /* a star is a change, which is what puts Clear local changes in the Library */
    openManage();
    document.getElementById("mgWipe").click();
    return { name: "clear", bub: "#eClearAsk", ctl: "#mgWipe" };
  }],
  ["Reset Etiuda Desk?", () => {
    openMaintenance();
    const s = document.querySelector('.sx-sec[data-mt="storage"]'); if (s) s.click();
    document.getElementById("mtReset").click();
    return { name: "reset", bub: "#eResetAsk", ctl: "#mtReset" };
  }],
  ["the reset left unfinished", () => {
    openUnfinishedReset({ paths: ["a folder"] });
    return { name: "reset-unfinished", bub: "#eResetAsk", ctl: "#mtReset" };
  }],
  ["the proxy's sign-in", () => {
    proxyAskTake({ id: 7, host: "proxy.example", port: 8080 });
    const s = document.getElementById("signinBtn");
    return { name: "proxy", bub: "#eProxyAsk", ctl: s && s.getClientRects().length ? "#signinBtn" : "#settingsBtn" };
  }],
  ["the account's bubble, from the account button", () => {
    document.getElementById("signinBtn").click();
    return { name: "account", bub: "#signinPanel", ctl: "#signinBtn" };
  }],
  ["the account's bubble, from the account button", () => {
    document.getElementById("signinBtn").click();
    return { name: "account", bub: "#signinPanel", ctl: "#signinBtn" };
  }],
  ["the agent's name, with no reply to hang from", () => {
    askAgentName("{AGENT}", () => {}, null);
    const all = document.querySelectorAll(".bub.bub-ask");
    all[all.length - 1].id = "eAgentAskProbe";
    return { name: "agent", bub: "#eAgentAskProbe", ctl: "#settingsBtn" };
  }],
];

/* THE TAB CLOSES (board 1019): none of them draws an Undo bubble. They were the first five of EVERY UNDO below, and
   each measured the bubble's pointer; the closes are moved here and measure that nothing stands. Ctrl+Shift+T is
   the way back. */
const TAB_CLOSES = [
  ["Tab closed, by its X", () => {
    addTab(); addTab();
    const tabsNow = document.querySelectorAll("#tabsBar .tab[data-tid]");
    tabsNow[1].querySelector(".tab-x").click();
    return { name: "tab-closed" };
  }],
  ["Tab closed, the last in the strip", () => {
    const tabsNow = document.querySelectorAll("#tabsBar .tab[data-tid]");
    const n = tabsNow.length;
    tabsNow[n - 1].querySelector(".tab-x").click();
    return { name: "tab-closed-last" };
  }],
  ["Other tabs closed", () => {
    addTab(); addTab();
    const keep = document.querySelectorAll("#tabsBar .tab[data-tid]")[1].dataset.tid;
    closeOtherTabs(keep);
    return { name: "tabs-other" };
  }],
  ["All tabs closed", () => {
    addTab();
    const p = document.getElementById("pax"); p.value = "A traveller"; p.dispatchEvent(new Event("input", { bubbles: true }));
    closeAllTabs();
    return { name: "tabs-all" };
  }],
  ["Tab cleared, the one tab", () => {
    const p = document.getElementById("pax"); p.value = "A traveller"; p.dispatchEvent(new Event("input", { bubbles: true }));
    document.querySelector("#tabsBar .tab[data-tid] .tab-x").click();
    return { name: "tab-cleared" };
  }],
];

/* EVERY UNDO. Where the act takes its control away, the control expected is the one of its kind now at the same place,
   counted among those on screen before the act (ctlAt), else the last of them. */
const UNDOS = [
  ["Reply deleted in its editor, on the desk", () => {
    const cardsNow = [...document.querySelectorAll("#list .card[data-id]")].filter(e => e.getClientRects().length);
    const at = 1, id = cardsNow[at].dataset.id;
    openCardEditor(id);
    document.getElementById("meDelete").click();
    return { name: "card-deleted-desk", bub: "#eUndo", ctl: "#list .card[data-id]", ctlAt: at };
  }],
  ["Reply deleted, from its row in the Library", async () => {
    openManage();
    const seen = () => [...document.querySelectorAll("[data-remove-card]")].filter(e => e.getClientRects().length);
    const sec = document.querySelector('.sx-sec[data-lm="catmac"], button[data-lm="catmac"]'); if (sec) sec.click();
    await new Promise(r => setTimeout(r, 200));
    const h = [...document.querySelectorAll("[data-toggle]")].find(b => b.getClientRects().length && b.getAttribute("aria-expanded") === "false");
    if (h) h.click();
    await new Promise(r => setTimeout(r, 500));
    const rows = seen();
    if (rows.length < 3) return { why: "the Library shows " + rows.length + " card rows" };
    const at = 1;
    rows[at].scrollIntoView({ block: "center" });
    rows[at].click();
    return { name: "card-deleted-library", bub: "#eUndo", ctl: "[data-remove-card]", ctlAt: at };
  }],
  ["Scenario deleted, from its row in the Library", async () => {
    openManage();
    const sec = document.querySelector('button[data-lm="intents"]'); if (sec) sec.click();
    await new Promise(r => setTimeout(r, 300));
    const rows = [...document.querySelectorAll("[data-remove-intent]")].filter(e => e.getClientRects().length);
    if (rows.length < 3) return { why: "the Library shows " + rows.length + " intent rows" };
    const at = 1;
    rows[at].scrollIntoView({ block: "center" });
    rows[at].click();
    return { name: "intent-deleted-library", bub: "#eUndo", ctl: "[data-remove-intent]", ctlAt: at };
  }],
  ["A name taken off the wheel, in the Library", async () => {
    openManage();
    const sec = document.querySelector('button[data-lm="who"]'); if (sec) sec.click();
    await new Promise(r => setTimeout(r, 300));
    const rows = [...document.querySelectorAll(".lw-del")].filter(e => e.getClientRects().length);
    if (rows.length < 3) return { why: "the wheel shows " + rows.length + " names" };
    const at = 1;
    rows[at].scrollIntoView({ block: "center" });
    rows[at].click();
    return { name: "wheel-name", bub: "#eUndo", ctl: ".lw-del", ctlAt: at };
  }],
  ["Scenario deleted, from the panel's row", () => {
    const rows = [...document.querySelectorAll("#intentRail [data-si]")].filter(e => e.getClientRects().length);
    if (rows.length < 3) return { why: "the panel shows " + rows.length + " rows" };
    const at = 1;
    removeIntent(intentIdAt(+rows[at].dataset.si));
    return { name: "intent-deleted", bub: "#eUndo", ctl: "#intentRail [data-si]", ctlAt: at };
  }],
  ["Category reset, in its editor", () => {
    const k = document.querySelector("#pills [data-k]:not([data-k=''])").dataset.k;
    openCategoryEditor(k, true);
    /* Moved: was the first colour not pressed. Automatic is pressed now, so that was the first swatch, which can be the
       colour the catalog gives the category, and saving that is no change, so Reset has nothing to restore. */
    const auto = document.querySelector("#cePrev .pill").dataset.ec;
    const col=[...document.querySelectorAll("#ceCols .col-opt[data-col]:not([data-col=''])")].find(b=>b.dataset.col!==auto);
    col.click(); document.getElementById("ceSave").click();
    openCategoryEditor(k, true);
    document.getElementById("ceReset").click();
    return { name: "category-reset", bub: "#eUndo", ctl: "#ceReset" };
  }],
  ["Moved on without saving, by the editor's arrow", () => {
    const id = document.querySelector("#list .card[data-id]").dataset.id;
    openCardEditor(id);
    window.__typeIn();
    const n = document.getElementById("edNext");
    if (!n || n.disabled) return { why: "no next arrow" };
    n.click();
    return { name: "moved-arrow", bub: "#eUndo", ctl: "#edNext" };
  }],
  ["Moved on without saving, the editor closed by Escape", () => {
    const opener = document.querySelector("#settingsBtn");
    opener.focus();
    openCardEditor(document.querySelector("#list .card[data-id]").dataset.id);
    window.__typeIn();
    dismissModal();
    return { name: "moved-closed", bub: "#eUndo", ctl: "#settingsBtn" };
  }],
  /* MOVED OUT: "Moved on without saving, another card opened over the typing". A second card's editor now opens beside the
     first, which keeps its typing, so nothing is left to undo; b11 below measures that. */
  ["Moved on without saving, every editor closed at once", () => {
    openCardEditor(document.querySelector("#list .card[data-id]").dataset.id);
    window.__typeIn();
    closeAllDialogs();
    return { name: "moved-all", bub: "#eUndo", ctl: "#catNow" };
  }],
  ["Settings reset", () => {
    openSettings("data");
    const b = document.getElementById("setReset"); b.scrollIntoView({ block: "center" });
    b.click();
    return { name: "settings-reset", bub: "#eUndo", ctl: "#setReset" };
  }],
  ["Settings reset, from All settings with the page scrolled to it", () => {
    openSettings("all");
    const b = document.getElementById("setReset"); b.scrollIntoView({ block: "center" });
    b.click();
    return { name: "settings-reset-all", bub: "#eUndo", ctl: "#setReset" };
  }],
  /* MOVED OUT: "Shortcuts reset", the Undo of the Keyboard shortcuts page's own Reset shortcuts button (#setResetKeys). The button is gone:
     Reset defaults resets the shortcuts, and its Undo hangs from #setReset in the two scenarios above. */
  ["Local changes cleared", async () => {
    { const id = document.querySelector("#list .card[data-id]").dataset.id; if (!isFavourite(id)) toggleFavourite(id); } /* a star is a change, which is what puts Clear local changes in the Library */
    openManage();
    const sec = document.querySelector('button[data-lm="data"]'); if (sec) sec.click();
    await new Promise(r => setTimeout(r, 300));
    document.getElementById("mgWipe").click();
    document.getElementById("eClearGo").click();
    return { name: "cleared", bub: "#eUndo", ctl: "#mgBring" };
  }],
  ["Catalog ejected", async () => {
    openManage();
    const sec = document.querySelector('button[data-lm="data"]'); if (sec) sec.click();
    await new Promise(r => setTimeout(r, 300));
    document.querySelector("button[data-ec-eject]").click();
    return { name: "ejected", bub: "#eUndo", ctl: "#catNow" };
  }],
];
/* One Undo: `act` runs in the page as for a bubble, and the Undo is read as the toast at the window's foot. */
async function measureUndo(page, act) {
  await page.evaluate(MEASURE);
  let sel;
  try { sel = await page.evaluate(act); } catch (e) { return { why: "act threw: " + String(e && e.message || e).split(String.fromCharCode(10))[0] }; }
  await sleep(450);
  return page.evaluate(sel => (!sel || sel.why) ? (sel || { why: "act answered nothing" })
    : Object.assign({ name: sel.name }, window.__toastAt(document.querySelector(sel.bub))), sel);
}
async function runUndos(page, label, only) {
  const bad = [];
  let n = 0;
  for (const [what, act] of UNDOS) {
    if (only && only.indexOf(what) < 0) continue;
    if (process.env.BUB_ONLY && what.indexOf(process.env.BUB_ONLY) < 0) continue;
    n++;
    const r = await measureUndo(page, act);
    if (!r.ok) bad.push({ what, ...r });
    if (process.env.BUB_LOG) console.log("       " + what + " " + JSON.stringify(r));
    await tidy(page);
    await sleep(60);
  }
  check(!bad.length && n > 0, label.replace("{N}", n), bad);
}

/* NO UNDO AFTER A TAB CLOSE, and every other Undo can be put away. Each tab close draws no #eUndo; each Undo that
   stays carries the close control, labelled in the page's language, and is put away by it or by Escape (the two
   alternate) without its act being undone: the card deleted in its editor stays deleted. */
async function runTabCloses(page, label) {
  const bad = [];
  for (const [what, act] of TAB_CLOSES) {
    await page.evaluate(MEASURE);
    try { await page.evaluate(act); } catch (e) { bad.push({ what, why: String(e && e.message || e).split(String.fromCharCode(10))[0] }); continue; }
    await sleep(300);
    const shown = await page.evaluate(() => !!document.getElementById("eUndo"));
    if (shown) bad.push({ what, why: "an Undo bubble stands after the close" });
    await tidy(page);
  }
  check(!bad.length, label.replace("{N}", TAB_CLOSES.length), bad);
}
/* ANOTHER CARD OVER THE TYPING: the second card's editor stands beside the first, both on screen, the first keeping what
   was typed into it, and no Undo is drawn. */
async function runBeside(page, label) {
  await page.evaluate(MEASURE);
  const r = await page.evaluate(async () => {
    const ids = [...document.querySelectorAll("#list .card[data-id]")].map(e => e.dataset.id);
    if (ids.length < 2) return { why: "fewer than two cards" };
    openCardEditor(ids[0]);
    window.__typeIn();
    openCardEditor(ids[1]);
    await new Promise(res => setTimeout(res, 450));
    const shells = [...document.querySelectorAll("#modal .ed-shell")].filter(x => x.getClientRects().length);
    const hand = document.getElementById("modalCard");
    const typed = shells.some(sh => [...sh.querySelectorAll("input[type=text], textarea")].some(f => / more$/.test(f.value)));
    const bad = [];
    if (shells.length !== 1) bad.push("editors beside the one in hand: " + shells.length);
    if (!hand || !hand.getClientRects().length) bad.push("the second card's editor is not on screen");
    if (!typed) bad.push("the first editor lost its typing");
    if (document.getElementById("eUndo")) bad.push("an Undo stands");
    return { bad };
  });
  await tidy(page);
  check(!r.why && !r.bad.length, label, r.why || r.bad);
}
/* Which Undos b10 puts away by the close control; every other by Escape. Named, so a case moved in or out moves no other
   case's path. Settings reset takes Escape: a section's own Escape must not take the key from the toast. */
const VIA_X = ["Scenario deleted, from its row in the Library", "Scenario deleted, from the panel's row",
  "Moved on without saving, by the editor's arrow", "Local changes cleared"];
async function runUndoClose(page, label) {
  const bad = VIA_X.filter(w => !UNDOS.some(u => u[0] === w)).map(w => ({ what: w, why: "named for the close control, not an Undo case" }));
  let n = 0;
  for (const [what, act] of UNDOS) {
    n++;
    await page.evaluate(MEASURE);
    let sel;
    try { sel = await page.evaluate(act); } catch (e) { bad.push({ what, why: "act threw" }); await tidy(page); continue; }
    if (!sel || sel.why) { bad.push({ what, why: sel && sel.why }); await tidy(page); continue; }
    await sleep(400);
    const x = await page.evaluate(() => { const b = document.getElementById("eUndoX"); return b && b.getClientRects().length ? b.getAttribute("aria-label") : null; });
    if (process.env.BUB_LOG) console.log("       " + what + " close=" + x);
    /* A reset act puts the language back to the desk's own, which the Polish leg reads as English. */
    const wipes = /^(Settings reset|Local changes cleared|Catalog ejected)/.test(what);
    if (x !== (label.indexOf("pl") === 0 && !wipes ? "Zamknij" : "Close")) { bad.push({ what, why: "no close control, or unlabelled: " + x }); await tidy(page); continue; }
    const before = await page.evaluate(() => document.querySelectorAll("#list .card[data-id]").length);
    /* Escape: from the bubble's own button where the desk has a dialog or screen open (that is where its Escape goes), and
       from the bare page where the desk is quiet (the panel's row). */
    const quiet = what.indexOf("Reply deleted in its editor") === 0, viaX = !quiet && VIA_X.indexOf(what) >= 0;
    if (viaX) await page.click("#eUndoX");
    else {
      if (quiet) await page.evaluate(() => { document.activeElement && document.activeElement.blur && document.activeElement.blur(); });
      else await page.evaluate(() => document.getElementById("eUndoBtn").focus());
      await page.keyboard.press("Escape");
    }
    await sleep(500);
    const after = await page.evaluate(() => ({ bub: !!document.getElementById("eUndo"), cards: document.querySelectorAll("#list .card[data-id]").length }));
    if (after.bub) bad.push({ what, why: "the bubble stands after " + (viaX ? "its close control" : "Escape") });
    if (what.indexOf("Reply deleted in its editor") === 0 && after.cards !== before) bad.push({ what, why: "putting it away undid the delete", before, cards: after.cards });
    await tidy(page);
    await sleep(60);
  }
  check(!bad.length && n > 0, label.replace("{N}", n), bad);
}

/* THE NOTICES, each from the control of what it concerns: the catalog's name, the Menu where Settings hold its equal,
   else Etiuda's name at the band's left; a second from one control hangs from the first. */
const NOTICES = [
  ["eTeamLapse", "#catNow"], ["eTeamFork", "#catNow"], ["eTeamStranded", "#catNow"], ["eTeamRemoved", "#catNow"],
  ["eHotkeyNote", "#settingsBtn"], ["eSaveWarn", ".row .brand"], ["eDeskWarn", ".row .brand"], ["eDeskNewer", ".row .brand"],
];
async function runNotices(page, label) {
  const bad = [];
  for (const [id, ctl] of NOTICES) {
    const r = await measure(page, (a) => { eNotice(a.id, "A notice.", "Its body."); return { name: a.id, bub: "#" + a.id, ctl: a.ctl }; }, { id, ctl });
    if (!r.ok) bad.push({ id, ...r });
    if (process.env.BUB_LOG) console.log("       " + id + " " + JSON.stringify(r));
    await page.evaluate(id => dropNotice(document.getElementById(id)), id);
  }
  const two = await measure(page, () => { eNotice("eTeamLapse", "A notice.", "Its body."); eNotice("eTeamFork", "A second.", "Its body.");
    return { name: "two", bub: "#eTeamFork", ctl: "#eTeamLapse" }; });
  if (!two.ok) bad.push({ id: "the second from one control", ...two });
  await page.evaluate(() => ["eTeamLapse", "eTeamFork"].forEach(id => dropNotice(document.getElementById(id))));
  check(!bad.length, label, bad);
}
/* The rescue at a start that never finishes: drawn by the boot guard before any module, from Etiuda's name. MOVED: the start is held
   unfinished (the guard's E_BOOT_OK is never let take), where it was a start whose storage refused, a banner the guard no longer draws. */
async function runRescue(label) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 860, deviceScaleFactor: 1 });
  await page.evaluateOnNewDocument(() => {
    Object.defineProperty(window, "E_BOOT_OK", { configurable: true, get() { return function () {}; }, set() {} });
  });
  await seatPage(page);
  await E.seedCatalog(page, SEED_CATALOG);
  await page.goto(url, { waitUntil: "load", timeout: 60000 });
  let r;
  try {
    await page.waitForFunction(() => !!document.getElementById("eRescue"), { timeout: 15000 });
    await sleep(200);
    await page.evaluate(MEASURE);
    r = await page.evaluate(() => window.__bubAt(document.getElementById("eRescue"), document.querySelector(".row .brand")));
  } catch (e) { r = { why: "no rescue: " + String(e && e.message || e).slice(0, 80) }; }
  await page.close();
  check(!!r.ok, label, r);
}

/* THE FAMILY'S ORDER. Each act opens one confirmation and names the button that leaves things as they are. */
const SHAPES = [
  ["Close Etiuda Desk?", () => { document.body.classList.add("e-host"); document.getElementById("pax").value = "A traveller";
    document.getElementById("pax").dispatchEvent(new Event("input", { bubbles: true })); askClose(() => {}); return { bub: "#eCloseAsk", out: "eCloseStay" }; }],
  ["loading over one's own cards", () => { askLoose(() => {}); return { bub: "#eLoose", out: "eLooseExport" }; }],
  ["Clear local changes?", () => { { const id = document.querySelector("#list .card[data-id]").dataset.id; if (!isFavourite(id)) toggleFavourite(id); } openManage(); document.getElementById("mgWipe").click(); return { bub: "#eClearAsk", out: "eClearStay" }; }],
  ["the reset left unfinished", () => { openUnfinishedReset({ paths: ["a folder"] }); return { bub: "#eResetAsk", out: "mtResetStop" }; }],
];
async function runShapes(page, theme, bad) {
  for (const [what, act] of SHAPES) {
    let sel;
    try { sel = await page.evaluate(act); } catch (e) { bad.push({ what, theme, why: "act threw" }); continue; }
    await sleep(300);
    const r = await page.evaluate((sel, theme) => {
      const bub = document.querySelector(sel.bub);
      const btns = bub ? [...bub.querySelectorAll(".tour-actions .btn")].filter(b => b.getClientRects().length) : [];
      const white = b => { const m = getComputedStyle(b).backgroundColor.match(/[\d.]+/g) || [];
        return theme === "dark" ? +m[0] === 214 && +m[1] === 230 && +m[2] === 255
          : +m[0] > 240 && +m[1] > 240 && +m[2] > 240 && (m[3] === undefined || +m[3] > 0.9); };
      return { ids: btns.map(b => b.id), filled: btns.filter(white).map(b => b.id) };
    }, sel, theme);
    const ok = r.ids.length >= 2 && r.ids[r.ids.length - 1] === sel.out && r.filled.length === 1 && r.filled[0] === sel.out;
    if (!ok) bad.push({ what, theme, ...r });
    await tidy(page);
    await sleep(60);
  }
}

/* THE QUICK REPLIES WINDOW'S OWN PAGE, as the shell builds it: pickPage's source inlined into pickerDoc, the policy left out. */
const MAIN_SRC = shellText(E.ROOT);
function pickerDocFile() {
  const P = fileOf(MAIN_SRC, "function pickPage() {"), D = fileOf(MAIN_SRC, "function pickerDoc() {");
  const a = P.indexOf("function pickPage() {"), z = P.indexOf("\nconst PICK_SCRIPT", a);
  const d0 = D.indexOf("function pickerDoc() {"), d1 = D.indexOf("\n}\n", d0) + 3;
  if (a < 0 || z < 0 || d0 < 0) throw new Error("pickPage or pickerDoc not found in shell/main.js");
  const doc = new Function("policyFor", "PICK_HASH", "PICK_SCRIPT", D.slice(d0, d1) + "\nreturn pickerDoc();")(() => "", "", "(" + P.slice(a, z) + ")();");
  const at = path.join(lab, "quick-replies.html");
  fs.writeFileSync(at, doc);
  return "file:///" + at.replace(/\\/g, "/");
}
async function runQuickReplies(lang, theme) {
  const label = "b7 " + lang + " " + theme + ": the Quick replies window carries the tour's step, from its search box, over no row, and its Next moves the tour on; its foot's key hints stand whole";
  /* The desk under a host reads its catalog from the host, which this stand-in has none of: a plain boot first leaves the
     sample catalog in this browser's storage, so the desk below opens holding it whatever ran before. */
  await (await boot({ lang, theme })).close();
  const desk = await browser.newPage();
  await desk.setViewport({ width: 1280, height: 860, deviceScaleFactor: 1 });
  await desk.evaluateOnNewDocument((lang, theme) => {
    try {
      for (const [k, v] of [["eTourDone_v3", "1"], ["eTourInvite_v3", "1"], ["eFirstSigninSeen", "1"], ["eAgent", "Bench Agent"], ["eNameAsked", "1"],
        ["eTheme", theme], ["eUiLang", lang], ["eStill", "1"], ["eRail", "1"]]) localStorage.setItem(k, v);
      sessionStorage.setItem("eTourAt", "picker");
    } catch (e) {}
    const st = { offered: [], signedIn: "", seat: "none", reached: true };
    window.E_HOST = { hotkeyState: () => ({ accel: "Control+Shift+Space", held: true, taken: false }), onPickAsk: fn => { window.__pick = fn; },
      openPicker() {}, signinState: () => st, signIn: async () => st, signinCheck: async () => st };
  }, lang, theme);
  let r = null;
  try {
    await seatPage(desk);
    await E.seedCatalog(desk, SEED_CATALOG);
    await desk.goto(url, { waitUntil: "load", timeout: 60000 });
    await desk.waitForFunction(() => !!document.getElementById("ecYes") || document.querySelectorAll("#list .card").length > 0, { timeout: 30000 });
    if (await desk.$("#ecYes")) await desk.click("#ecYes");
    await desk.waitForFunction(() => sessionStorage.getItem("eTourAt") === "picker" && !document.getElementById("tourRoot").hidden
      && typeof window.__pick === "function", { timeout: 30000 });
    const open = await desk.evaluate(() => window.__pick("open", "{}"));
    await desk.waitForFunction(() => sessionStorage.getItem("eTourAt") === "pickerIn", { timeout: 5000 }).catch(() => {});
    const deskAside = await desk.evaluate(() => sessionStorage.getItem("eTourAt") === "pickerIn"
      && getComputedStyle(document.getElementById("tourRoot")).visibility === "hidden");
    const o = JSON.parse(open);
    if (o.look) o.look.glass = false;
    const win = await browser.newPage();
    await win.setViewport({ width: 600, height: 424, deviceScaleFactor: 1 });
    await win.evaluateOnNewDocument(() => {
      window.__went = [];
      window.E_PICK = { find: async () => "null", who: async () => "null", tab: async () => "null", lang: async () => "null", copy: async () => {},
        takeSuggest: async () => "null", close() { window.__went.push("close"); }, ready(add) { window.__room = add; },
        tour(go) { window.__went.push(go); }, onOpen(fn) { window.__open = fn; } };
    });
    await win.goto(pickerDocFile(), { waitUntil: "load" });
    await win.evaluate(text => window.__open(text), JSON.stringify(o));
    const room = await win.evaluate(() => window.__room | 0);
    await win.setViewport({ width: 600, height: 424 + room, deviceScaleFactor: 1 });
    await sleep(200);
    await win.evaluate(MEASURE);
    const m = await win.evaluate(() => {
      const bub = document.getElementById("tour"), q = document.getElementById("q");
      const at = window.__bubAt(bub, q);
      const b = bub ? bub.getBoundingClientRect() : null, first = document.querySelector("#rows li");
      const rowsTop = first ? first.getBoundingClientRect().top : document.getElementById("rows").getBoundingClientRect().top;
      const words = bub ? [...bub.querySelectorAll("button[data-go]")].map(x => x.getAttribute("data-go")).join(",") : "";
      window.__keysWhole = () => {
        const f = document.querySelector("footer"), foot = f.getBoundingClientRect(), padR = parseFloat(getComputedStyle(f).paddingRight) || 0;
        const hints = [...document.querySelectorAll("#keys > span")], cnt = document.getElementById("count").getBoundingClientRect();
        return hints.length === 3 && hints.every(h => { const r = h.getBoundingClientRect(); return r.width > 0 && r.right <= foot.right - padR + 0.5; })
          && cnt.right <= hints[0].getBoundingClientRect().left + 0.5 && document.getElementById("count").textContent.length > 0;
      };
      const keysWhole = window.__keysWhole();
      return Object.assign(at, { clearOfRows: !!b && b.bottom <= q.getBoundingClientRect().top && b.bottom <= rowsTop,
        roomTrue: !!b && Math.abs(window.__room - (q.getBoundingClientRect().top - 8)) <= 1 && b.top >= 11, buttons: words,
        kbd: bub ? bub.querySelectorAll("p kbd").length : 0, keysWhole });
    });
    await win.click('#tour button[data-go="next"]');
    const went = await win.evaluate(() => window.__went.join(","));
    /* The count is what gives way: opened again with a count twice as long, standing for a bigger catalog's, the hints stand. */
    const longCount = Object.assign({}, o, { tour: null, count: String(o.count || "") + " " + String(o.count || "") });
    m.keysWhole2 = await win.evaluate(text => { window.__open(text); return window.__keysWhole(); }, JSON.stringify(longCount));
    if (process.env.BUB_SHOTS) await win.screenshot({ path: path.join(process.env.BUB_SHOTS, "quick-replies-" + lang + "-" + theme + ".png") });
    await win.close();
    await desk.evaluate(() => window.__pick("tour", JSON.stringify({ go: "next" })));
    await desk.waitForFunction(() => sessionStorage.getItem("eTourAt") === "library", { timeout: 5000 }).catch(() => {});
    const deskOn = await desk.evaluate(() => sessionStorage.getItem("eTourAt"));
    r = Object.assign(m, { tourOpen: !!o.tour, deskAside, went, deskOn });
    r.ok = !!(m.ok && m.keysWhole && m.keysWhole2 && m.side === "above" && m.clearOfRows && m.roomTrue && m.buttons === "skip,back,next" && m.kbd >= 2 && r.tourOpen
      && deskAside && went === "next" && deskOn === "library");
  } catch (e) { r = { why: "crashed: " + String(e && e.message || e).split(String.fromCharCode(10))[0] }; }
  await desk.close();
  if (process.env.BUB_LOG) console.log("       " + JSON.stringify(r));
  check(!!(r && r.ok), label, r);
}

/* THE TOUR'S STEPS FROM A TAB. Each is reached by the tour's own Next and measured against the control it names. */
const TOUR_AT = String.raw`window.__tourAt = function(ctl){
  const bub=document.getElementById("tourCard"), hole=document.getElementById("tourHole");
  const side=bub.getAttribute("data-side"), tip=bub.querySelector(":scope > .bub-tip");
  if(!ctl || !ctl.getClientRects().length) return {why:"no control on screen", side:side};
  if(!tip || !tip.getClientRects().length) return {why:"no pointer", side:side};
  const t=tip.getBoundingClientRect(), c=ctl.getBoundingClientRect(), h=hole.getBoundingClientRect();
  let perp, along, lo, hi;
  if(side==="below"){ perp=t.top-h.bottom; along=t.left+t.width/2; lo=c.left; hi=c.right; }
  else if(side==="above"){ perp=h.top-t.bottom; along=t.left+t.width/2; lo=c.left; hi=c.right; }
  else if(side==="right"){ perp=t.left-h.right; along=t.top+t.height/2; lo=c.top; hi=c.bottom; }
  else if(side==="left"){ perp=h.left-t.right; along=t.top+t.height/2; lo=c.top; hi=c.bottom; }
  else return {why:"side "+side};
  const b=bub.getBoundingClientRect(), shown=b.top>=-1 && b.left>=-1 && b.bottom<=innerHeight+1 && b.right<=innerWidth+1;
  const ringed=h.left<=c.left+1 && h.top<=Math.max(0,c.top)+1 && h.right>=c.right-1 && h.bottom>=c.bottom-1;
  const ok=shown && ringed && perp>=-2 && perp<=13 && along>=lo-0.5 && along<=hi+0.5;
  return {ok:ok, side:side, perp:Math.round(perp*10)/10, along:Math.round(along), span:[Math.round(lo),Math.round(hi)], ringed:ringed};
};`;
async function runTourTabs(lang, theme) {
  const label = "b8 " + lang + " " + theme + ": the tour's Library and Settings steps hang from the tab, the rail and the list, and the step back to a conversation from its tab";
  const page = await boot({ lang, theme });
  const bad = [], seen = [];
  const stand = id => page.waitForFunction(id => sessionStorage.getItem("eTourAt") === id, { timeout: 8000 }, id).then(() => true, () => false);
  const next = () => page.evaluate(() => document.getElementById("tourNext").click());
  const at = async (id, ctl) => {
    if (!await stand(id)) { bad.push({ id, why: "the tour stands on " + await page.evaluate(() => sessionStorage.getItem("eTourAt")) }); return; }
    await sleep(500);
    await page.evaluate(TOUR_AT);
    const r = await page.evaluate(ctl => window.__tourAt(typeof ctl === "string" ? document.querySelector(ctl)
      : [...document.querySelectorAll(ctl.all)].find(e => e.getClientRects().length && !e.classList.contains("lw-head"))), ctl);
    seen.push(id + ":" + r.side);
    if (!r.ok) bad.push(Object.assign({ id }, r));
  };
  try {
    await page.evaluate(() => { sessionStorage.setItem("eTourAt", "library"); maybeStartTour(); });
    await page.waitForFunction(() => sessionStorage.getItem("eTourAt") === "library" && !document.getElementById("tourRoot").hidden, { timeout: 15000 });
    await sleep(400);
    await next();
    await at("libraryIn", '#tabsBar .tab.screen[data-sid="library"]');
    await next();
    await at("libraryRail", "#libSecs");
    await next();
    await at("libraryList", { all: "#libPage .mg-tree > *" });
    await next();
    await stand("settings");
    await sleep(400);
    await next();
    await at("settingsIn", '#tabsBar .tab.screen[data-sid="settings"]');
    const libStays = await page.evaluate(() => !!document.querySelector('#tabsBar .tab.screen[data-sid="library"]'));
    if (!libStays) bad.push({ id: "settingsIn", why: "the Library's tab was closed by the tour" });
    await next();
    await at("settingsRail", "#sxSecs");
    await page.evaluate(() => { endTour(true); startTour(0); });
    await stand("name");
    await sleep(400);
    await next();
    await at("chatTab", "#tabsBar .tab[data-tid]");
  } catch (e) { bad.push({ why: "crashed: " + String(e && e.message || e).split(String.fromCharCode(10))[0] }); }
  if (process.env.BUB_LOG) console.log("       " + seen.join(" ") + " " + JSON.stringify(bad));
  await page.close();
  check(!bad.length && seen.length === 6, label + " (" + seen.join(", ") + ")", bad);
}

/* PLANT bp1: the account bubble's origin is another control, in a scratch copy of the built page; the account's question must read red. */
async function runAccountPlant(label) {
  const html = fs.readFileSync(E.ENGINE_PATH, "utf8");
  const re = /origin: \(\) => (\$\d*)\("#signinBtn"\),/g;
  const hits = html.match(re) || [];
  let red = false, why = "";
  if (hits.length !== 1) why = "plant anchor matched " + hits.length + " times";
  else {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-bubbles-p-"));
    const was = url;
    try {
      fs.writeFileSync(path.join(d, "etiuda.html"), html.replace(re, (m, fn) => "origin: () => " + fn + '("#theme"),'));
      url = "file:///" + path.join(d, "etiuda.html").replace(/\\/g, "/");
      const page = await boot();
      try { const q = QUESTIONS.find(x => x[0].indexOf("the account's bubble") === 0); red = !(await measure(page, q[1])).ok; } finally { await page.close(); }
    } catch (e) { why = String(e && e.message || e).split(String.fromCharCode(10))[0]; }
    finally { url = was; try { fs.rmSync(d, { recursive: true, force: true }); } catch (e) {} }
  }
  check(red, label + (why ? " (" + why + ")" : ""));
}

async function runQuestions(page, label) {
  const bad = [];
  for (const [what, act] of QUESTIONS) {
    if (process.env.BUB_ONLY && what.indexOf(process.env.BUB_ONLY) < 0) continue;
    const r = await measure(page, act);
    if (!r.ok) bad.push({ what, ...r });
    if (process.env.BUB_LOG) console.log("       " + what + " " + JSON.stringify(r));
    await tidy(page);
    await sleep(60);
  }
  check(!bad.length, label, bad);
}

try {
  browser = await puppeteer.launch({ executablePath: E.browserPath("chrome"), headless: true, args: ["--hide-scrollbars"], protocolTimeout: 120000 });
  const page = await boot();
  await runQuestions(page, "b1 the questions hang from their controls (" + QUESTIONS.length + ")");
  await page.close();
  const p2 = await boot();
  await runUndos(p2, "b2 every Undo stands as the green toast at the window's foot, centred, its Undo inside it ({N})");
  await p2.close();
  const p9 = await boot();
  await runTabCloses(p9, "b9 a tab close draws no Undo bubble ({N} ways)");
  await p9.close();
  const p10 = await boot();
  await runUndoClose(p10, "b10 every Undo carries a close control, and it or Escape puts the bubble away without undoing ({N})");
  await p10.close();
  const p11 = await boot({ lang: "pl" });
  await runUndoClose(p11, "pl b10 every Undo's close control reads Zamknij ({N})");
  await p11.close();
  const p12 = await boot();
  await runBeside(p12, "b11 another card opened over the typing stands beside the first, which keeps its typing, and draws no Undo");
  await p12.close();
  const p3 = await boot();
  await runNotices(p3, "b3 the notices hang from the control of what they concern (" + NOTICES.length + ", and a second from one control)");
  await p3.close();
  await runRescue("b4 the rescue at a start that never finishes hangs from Etiuda's name");
  for (const [lang, theme] of [["pl", "light"], ["en", "dark"], ["pl", "dark"]]) {
    const p = await boot({ lang, theme });
    await runQuestions(p, "b5 " + lang + " " + theme + ": the questions hang from their controls (" + QUESTIONS.length + ")");
    await p.close();
    const q = await boot({ lang, theme });
    await runUndos(q, "b5 " + lang + " " + theme + ": three Undos ({N})", ["Reply deleted in its editor, on the desk", "Settings reset", "Scenario deleted, from the panel's row"]);
    await q.close();
  }
  const shapeBad = [];
  for (const theme of ["light", "dark"]) {
    const p = await boot({ theme });
    await runShapes(p, theme, shapeBad);
    await p.close();
  }
  await runQuickReplies("en", "light");
  await runQuickReplies("pl", "dark");
  await runTourTabs("en", "light");
  await runTourTabs("pl", "dark");
  if (!PLANTS_OFF) await runAccountPlant("bp1 the account's panel hung from the Theme button instead of the account button reads red");
  const treatBad = [];
  for (const theme of ["light", "dark"]) {
    const p = await boot({ theme });
    const got = await p.evaluate(() => {
      const BTNS = '<div class="tour-actions"><button class="btn">A</button><button class="btn primary">B</button></div>';
      const FAMILIES = {
        tour: '<div class="bub tour-card">' + BTNS + '</div>',
        account: '<div class="bub sgn-bub">' + BTNS + '<div class="sgn-link"><input class="sgn-link-f" type="text" readonly value="x"></div></div>',
        undoAsk: '<div class="bub e-undo e-clear-ask">' + BTNS + '</div>',
        undoToast: '<div class="bub e-undo e-undo-toast"><p>x</p><div class="tour-actions"><button class="btn primary">U</button></div></div>',
        name: '<div class="bub"><input class="e-name-inp" type="text" placeholder="p"></div>',
        proxy: '<div class="bub"><input class="e-proxy-inp" type="text" placeholder="p"></div>',
        reset: '<div class="bub"><input class="e-reset-inp" type="text" placeholder="p"></div>',
        reword: '<div class="bub"><input class="rw-how" type="text" placeholder="p"></div>',
        flag: '<div class="bub e-flag-bub"><input class="e-flag-note" type="text" placeholder="p"></div>',
        share: '<div class="bub e-share-bub"><input class="e-share-find" type="text" placeholder="p"><input class="e-share-note" type="text" placeholder="p"></div>',
      };
      const host = document.createElement("div");
      host.id = "b12host";
      host.innerHTML = Object.keys(FAMILIES).map(k => '<div data-fam="' + k + '">' + FAMILIES[k] + "</div>").join("");
      document.body.appendChild(host);
      const probe = document.createElement("span");
      probe.style.color = "color-mix(in srgb,#fff 16%,#23262c)";
      host.appendChild(probe);
      const out = { hair: getComputedStyle(probe).color };
      const cs = e => getComputedStyle(e);
      for (const k of Object.keys(FAMILIES)) {
        const root = host.querySelector('[data-fam="' + k + '"]');
        const main = root.querySelector(".btn.primary"), second = root.querySelector(".btn:not(.primary)");
        out[k] = {
          main: main ? [cs(main).backgroundColor, cs(main).borderTopColor, cs(main).color] : null,
          second: second ? [cs(second).backgroundColor, cs(second).color] : null,
          fields: [...root.querySelectorAll("input")].map(f => [cs(f).backgroundColor, cs(f).color, cs(f).borderTopColor, cs(f).borderTopWidth, getComputedStyle(f, "::placeholder").color]),
        };
      }
      return out;
    });
    const D = theme === "dark";
    const mainWant = D ? ["rgb(214, 230, 255)", "rgb(214, 230, 255)", "rgb(10, 47, 107)"] : ["rgb(255, 255, 255)", "rgb(255, 255, 255)", "rgb(14, 103, 216)"];
    const toastWant = D ? ["rgb(209, 250, 229)", "rgb(209, 250, 229)", "rgb(6, 95, 70)"] : ["rgb(255, 255, 255)", "rgb(255, 255, 255)", "rgb(10, 125, 74)"];
    const secWant = ["rgba(0, 0, 0, 0.14)", "rgb(255, 255, 255)"];
    const same = (a, b) => !!a && !!b && a.length === b.length && a.every((x, i) => x === b[i]);
    for (const k of ["tour", "account", "undoAsk", "undoToast"]) {
      const g = got[k];
      if (!same(g.main, k === "undoToast" ? toastWant : mainWant)) treatBad.push({ theme, fam: k, part: "main", got: g.main });
      if (g.second && !same(g.second, secWant)) treatBad.push({ theme, fam: k, part: "second", got: g.second });
    }
    for (const k of ["name", "proxy", "reset", "reword", "flag", "share", "account"]) {
      for (const f of got[k].fields) {
        if (k === "account") {
          const ok = D ? f[0] === "rgb(35, 38, 44)" && f[1] === "rgb(227, 230, 234)" && f[2] === got.hair && f[3] === "1px" : f[0] === "rgba(0, 0, 0, 0.18)";
          if (!ok) treatBad.push({ theme, fam: k, part: "link", got: f });
        } else if (D) {
          if (!(f[0] === "rgb(35, 38, 44)" && f[1] === "rgb(227, 230, 234)" && f[2] === got.hair && f[3] === "1px" && f[4] === "rgb(143, 152, 166)")) treatBad.push({ theme, fam: k, part: "field", got: f });
        } else if (f[0] !== "rgb(255, 255, 255)" || f[1] !== "rgb(15, 23, 42)") treatBad.push({ theme, fam: k, part: "field", got: f });
      }
    }
    await p.close();
  }
  check(!treatBad.length, "b12 the dark theme's bubbles wear the pale main button and the dark field in every family, the second button as built, the undo toast white on its green, and the light theme is unchanged", treatBad);
  check(!shapeBad.length, "b6 the confirmations' way out is filled and last, the acting choice first on the fill's dark (" + SHAPES.length + ", light and dark)", shapeBad);
} catch (e) {
  check(false, "run crashed: " + (e && e.stack ? e.stack.split("\n").slice(0, 3).join(" | ") : e));
} finally {
  if (browser) await browser.close();
  try { fs.rmSync(lab, { recursive: true, force: true }); } catch (e) {}
}

console.log("RESULT checks=" + checks + " failed=" + fails);
console.log("#counts checks=" + checks + " skipped=0 failed=" + fails + " expected=" + EXPECTED);
process.exit(fails || checks !== EXPECTED ? 1 : 0);
