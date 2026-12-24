/* A NEW DESK TAB TAKES THE ROLE OF THE TAB IN FRONT, AND A CATALOG WITH ONE ROLE FILLS IT; THE + BUTTON'S TITLE HOLDS NO LIST
 * OF WHAT A NEW TAB CLEARS. The tabs, the role drum and the agent's refusal, called as modules in bare node over a small
 * fake page.
 *
 *   node tests/desk-role-edition.mjs
 *   ETIUDA_PLANTS=off node tests/desk-role-edition.mjs        (the plant proofs are skipped, NOT RUN)
 *   ROLE_EDITION_ONLY=<id> node tests/desk-role-edition.mjs   (one check, which is how a plant's scratch copy runs)
 *
 * ntr1  with several roles, a new tab opens with the role of the tab in front: the tab, the hidden value and the drum
 * ntr2  the same from a screen tab in front (the + pressed on Maintenance)
 * ntr3  a catalog with exactly one role: every tab has it, the first, a new one and a cleared one, and the drum shows it
 * ntr4  with several roles and none ever chosen, a new tab has none, and a reply naming the role is refused as it was
 * ntr5  a role alone is not work, inherited, chosen or the catalog's one: closing the window asks nothing and closing all tabs keeps nothing; a name typed is work
 * ntr6  a tab session written with no role is read back with the one role of a catalog that has one
 * ntr7  the + button's title is the name and its key, and no list of what a new tab clears
 * ntr8  between conversations, the moment the desk may load a revision by itself: no conversation, in front or behind, holds a
 *       name, a search typed or a pick (a role alone is none), and no screen is in front; a conversation closed makes the gap
 * ntr9  and no dialog or editor is open, a minimised editor included
 * ntr10 and no tab's name is being typed and the list of open tabs is not standing
 * ntr11 and no conversation holds an unsaved paraphrase it can still use, or waits for one
 *
 * Every check has a plant (the deciding line put back as it was, in a scratch copy of the tree) that turns it red.
 * Exit code is the number of failed checks.
 *
 * NO CONTENT. Every name here is invented in the leg.
 */
process.removeAllListeners("warning");
process.on("warning", () => {});

import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { plantsTree, dropPlantsTree } from "./plants-tree.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const PLANTS_OFF = process.env.ETIUDA_PLANTS === "off";
const ONLY = process.env.ROLE_EDITION_ONLY || "";
const want = (id) => !ONLY || ONLY === id;

let asserted = 0, failed = 0, EXPECTED = 0;
const check = (ok, what, detail) => {
  asserted++;
  console.log((ok ? "  ok   " : "  FAIL ") + what + (!ok && detail !== undefined ? ": " + JSON.stringify(detail) : ""));
  if (!ok) failed++;
};

/* ---- the page: the smallest set of globals that lets the real modules run ------------------------------------------------------- */
const MODDIR = path.join(ROOT, "src", "modules");
const MOD = (n) => pathToFileURL(path.join(MODDIR, n)).href;
globalThis.window = globalThis.window || { innerWidth: 1280, innerHeight: 800 };
globalThis.requestAnimationFrame = (fn) => { fn(); return 0; };
globalThis.cancelAnimationFrame = globalThis.cancelAnimationFrame || ((id) => clearTimeout(id));
Object.defineProperty(globalThis, "navigator", { configurable: true, value: { language: "en-US", languages: ["en-US"] } });

const on = (o) => ({
  add: (c) => o.add(c), remove: (c) => o.delete(c), contains: (c) => o.has(c),
  toggle: (c, f) => { const w = f === undefined ? !o.has(c) : Boolean(f); if (w) o.add(c); else o.delete(c); return w; },
});
const el = (extra) => {
  const classes = new Set((extra && extra.className || "").split(/\s+/).filter(Boolean));
  return Object.assign({
    hidden: false, attrs: {}, _html: "",
    get innerHTML() { return this._html || ""; },
    set innerHTML(v) { this._html = String(v); if (v === "") this.kids = []; },
    value: "", style: { setProperty() {}, removeProperty() {} }, tagName: "DIV", dataset: {},
    get textContent() {
      if (this._text !== undefined) return this._text;
      return (this.kids && this.kids.length) ? this.kids.map((k) => k.textContent).join("") : "";
    },
    set textContent(v) { this._text = String(v); },
    get children() { return this.kids || []; },
    classList: on(classes),
    get className() { return [...classes].join(" "); },
    set className(v) { classes.clear(); String(v || "").split(/\s+/).filter(Boolean).forEach((c) => classes.add(c)); },
    setAttribute(k, v) { this.attrs[k] = String(v); },
    getAttribute(k) { return k === "class" ? this.className : this.attrs[k]; },
    removeAttribute(k) { delete this.attrs[k]; },
    querySelector(s) {
      if (!this.kids) return null;
      for (const k of this.kids) {
        if (s.startsWith("#") && k.id === s.slice(1)) return k;
        if (s.startsWith(".") && k.classList && k.classList.contains(s.slice(1))) return k;
        if (k.tagName === s.toUpperCase()) return k;
        const found = k.querySelector && k.querySelector(s);
        if (found) return found;
      }
      return null;
    },
    querySelectorAll(s) {
      const out = [];
      const walk = (n) => {
        if (!n || !n.kids) return;
        for (const k of n.kids) {
          if (s.startsWith(".") && k.classList && k.classList.contains(s.slice(1))) out.push(k);
          walk(k);
        }
      };
      walk(this);
      return out;
    },
    remove() { this.gone = true; if (this.parentNode && this.parentNode.kids) this.parentNode.kids = this.parentNode.kids.filter((x) => x !== this); },
    contains(n) { let p = n; while (p) { if (p === this) return true; p = p.parentNode; } return false; },
    focus() { globalThis.document.activeElement = this; },
    appendChild(c) { (this.kids = this.kids || []).push(c); c.parentNode = this; c.parentElement = this; return c; },
    insertBefore(c, ref) {
      this.kids = this.kids || [];
      const idx = this.kids.indexOf(ref);
      if (idx >= 0) this.kids.splice(idx, 0, c); else this.kids.push(c);
      c.parentNode = this; c.parentElement = this;
      return c;
    },
    dispatchEvent() { return true; }, select() {}, getContext: () => ({ measureText: () => ({ width: 10 }) }),
    getBoundingClientRect: () => ({ left: 0, right: 0, top: 0, bottom: 0, width: 200, height: 32 }),
    addEventListener(k, fn) { (this.heard = this.heard || {})[k] = (this.heard[k] || []).concat(fn); },
  }, extra || {});
};

const [H, AS, Dom, ST, STK, T, STAB, SC, RD, AG, UI, CM] = await Promise.all(["hooks.js", "app-state.js", "dom.js", "storage.js", "stock.js", "tabs.js",
  "screen-tabs.js", "shortcuts.js", "role-drum.js", "agent.js", "ui-lang.js", "card-model.js"].map((n) => import(MOD(n))));

const STUBS = ["applyLangUI", "updateIntentPlaceholder", "drawPillsCore", "drawIntentRail", "render", "scheduleRailGeometry", "segFolded",
  "syncRailGeometry", "rebuildCards", "syncSampleMark", "markEntrySel", "railDecorate", "runShortcut", "openManage", "openSettings", "shedWordmarkW", "tourActive"];
STUBS.forEach((k) => { H.hooks[k] = () => {}; });
H.hooks.shedSnap = () => null; H.hooks.shedHold = (fn) => fn(); H.hooks.shedStage = () => null;

const toastEl = el({ id: "toast" });
const pax = el({ id: "pax", tagName: "INPUT" });
const box = el({ id: "intent", tagName: "INPUT", selectionStart: 0, selectionEnd: 0, blur() {}, focus() {} });
const roleEl = el({ id: "roleSel", tagName: "SELECT" });
const drum = el({ id: "roleDrum" });
const drumPrev = el({ className: "rd-prev" }), drumCur = el({ className: "rd-cur" }), drumNext = el({ className: "rd-next" });
[drumPrev, drumCur, drumNext].forEach((k) => drum.appendChild(k));
const tabsBar = el({ id: "tabsBar", role: "tablist" });
const tabsWrap = el({ id: "tabsWrap" });
tabsWrap.appendChild(tabsBar);
const screenHost = el({ id: "screenHost" });
const fillsEl = el({ className: "fills", kids: [pax, box] });
const byId = { "#toast": toastEl, "#pax": pax, "#roleSel": roleEl, "#roleDrum": drum, "#intent": box, "#tabsBar": tabsBar, "#tabsWrap": tabsWrap,
  "#screenHost": screenHost, "#modal": el({ id: "modal", hidden: true }), "#tabsListMenu": el({ id: "tabsListMenu", hidden: true }), "#modalCard": el({ id: "modalCard" }), ".fills": fillsEl };
const bodyKids = [tabsWrap, fillsEl, screenHost];
const body = el({ tagName: "BODY", kids: bodyKids, appendChild: (n) => { bodyKids.push(n); n.parentNode = body; n.parentElement = body; return n; }, removeChild: (n) => { n.gone = true; } });
bodyKids.forEach((k) => { k.parentNode = body; k.parentElement = body; });
globalThis.document = {
  querySelector: (s) => byId[s] || screenHost.querySelector(s),
  getElementById: (id) => byId["#" + id] || null,
  querySelectorAll: (s) => (s === ".tab" ? tabsBar.querySelectorAll(".tab") : []),
  activeElement: body, body,
  addEventListener() {}, contains: () => true, createElement: (tag) => el({ tagName: (tag || "div").toUpperCase() }), createRange: () => ({}),
  documentElement: { style: { setProperty() {}, removeProperty() {} }, classList: on(new Set()), addEventListener() {} },
};
globalThis.addEventListener = () => {};
globalThis.getComputedStyle = () => ({ borderLeftWidth: "0", paddingLeft: "0", borderRightWidth: "0", paddingRight: "0", marginLeft: "0" });
Dom.grabDom();
ST.lsSet("eUiLang", "en");

const tabRec = (id, who, role) => ({ id, pax: who, title: "", lang: AS.lang, intentIdxs: [], intentText: "", intentBox: "", who: role || "", cats: [] });
/* A desk whose tabs are the list given, each [id, customer, role], the one named in front, over a catalog that offers the roles given. */
function start(roles, list, active) {
  STK.setCatalogWho(roles.slice());
  roleEl.value = "";
  T.tabs.splice(0, T.tabs.length);
  ST.ssSet(T.TAB_KEY, JSON.stringify({ v: 1, activeTabId: active, tabs: list.map((x) => tabRec(x[0], x[1], x[2])) }));
  T.initTabs();
}
const tabOf = (id) => T.tabs.find((x) => x.id === id);
const front = () => tabOf(T.getActiveTabId());
const SEVERAL = ["Anna", "Bartek"], ONE = ["Concierge"];

/* ---- ntr1 ----------------------------------------------------------------------------------------------------------------------- */
async function ntr1() {
  start(SEVERAL, [["t-a", "Ola", "Bartek"]], "t-a");
  T.addTab();
  const made = front();
  const a = { count: T.tabs.length, who: made && made.who, held: roleEl.value, drum: drumCur.textContent };
  check(a.count === 2 && a.who === "Bartek" && a.held === "Bartek" && a.drum === "Bartek",
    "ntr1 with several roles, a new tab opens with the role of the tab in front: the tab, the hidden value and the drum all read Bartek", a);
  roleEl.value = "Anna";
  T.addTab();
  const b = { who: front().who, back: T.tabs[0].who };
  check(b.who === "Anna" && b.back === "Bartek",
    "ntr1b the next new tab takes the role the front tab holds at that moment, not the first tab's", b);
  start(SEVERAL, [["t-a", "Ola", ""]], "t-a");
  T.addTab();
  check(front().who === "" && roleEl.value === "",
    "ntr1c CONTROL: a front tab with no role gives a new tab none, where the catalog offers several", { who: front().who, held: roleEl.value });
}
if (want("ntr1")) { EXPECTED += 3; await ntr1(); }

/* ---- ntr2 ----------------------------------------------------------------------------------------------------------------------- */
async function ntr2() {
  start(SEVERAL, [["t-a", "Ola", "Anna"]], "t-a");
  STAB.openScreenTab("maintenance");
  T.addTab();
  const fromScreen = { screen: STAB.screenOn, who: front().who, held: roleEl.value, count: T.tabs.length };
  check(fromScreen.count === 2 && fromScreen.screen === "" && fromScreen.who === "Anna" && fromScreen.held === "Anna",
    "ntr2 the + pressed with a screen tab in front opens a conversation with the role of the conversation that was in front", fromScreen);
}
if (want("ntr2")) { EXPECTED += 1; await ntr2(); }

/* ---- ntr3 ----------------------------------------------------------------------------------------------------------------------- */
async function ntr3() {
  start(ONE, [["t-a", "Ola", ""], ["t-b", "Piotr", ""]], "t-a");
  const first = { who: tabOf("t-a").who, held: roleEl.value, drum: drumCur.textContent };
  T.addTab();
  const added = { who: front().who, held: roleEl.value, drum: drumCur.textContent };
  start(ONE, [["t-a", "Ola", ""]], "t-a");
  T.closeActiveTab();
  const cleared = { who: tabOf("t-a").who, held: roleEl.value, drum: drumCur.textContent };
  start(ONE, [], "t-none");
  const fresh = { count: T.tabs.length, who: T.tabs[0] && T.tabs[0].who, held: roleEl.value };
  check(first.who === "Concierge" && first.held === "Concierge" && first.drum === "Concierge"
      && added.who === "Concierge" && added.held === "Concierge" && added.drum === "Concierge"
      && cleared.who === "Concierge" && cleared.held === "Concierge" && cleared.drum === "Concierge"
      && fresh.count === 1 && fresh.who === "Concierge" && fresh.held === "Concierge",
    "ntr3 a catalog with exactly one role fills it in the first tab, in a new tab, in a tab cleared by its cross and in a desk with no session, and the drum shows it",
    { first, added, cleared, fresh });
  start(ONE, [["t-a", "Ola", ""], ["t-b", "Piotr", ""]], "t-a");
  T.switchTab("t-b");
  check(tabOf("t-b").who === "Concierge" && roleEl.value === "Concierge" && drumCur.textContent === "Concierge",
    "ntr3b a second tab opened from the session has it too, and switching to it shows it in the drum", { who: tabOf("t-b").who, held: roleEl.value });
}
if (want("ntr3")) { EXPECTED += 2; await ntr3(); }

/* ---- ntr4 ----------------------------------------------------------------------------------------------------------------------- */
async function ntr4() {
  ST.lsSet("eNameAsked", "1");   /* the name is not asked, so a copy that goes through says so by running its callback and nothing else */
  start(SEVERAL, [["t-a", "Ola", ""]], "t-a");
  T.addTab();
  const none = { who: front().who, held: roleEl.value, drum: drumCur.textContent };
  const card = { id: "c-1", t: "A reply", en: "Regards, {AGENT}, {ROLE}" };
  let went = 0;
  toastEl._text = ""; toastEl.classList.remove("show");
  body.classList.remove("role-waits");
  AG.withAgentName("Regards, {AGENT}, {ROLE}", () => { went++; }, null, card);
  const refused = { went, toast: toastEl.textContent };
  body.classList.add("role-waits");
  went = 0; toastEl._text = ""; toastEl.classList.remove("show");
  AG.withAgentName("Regards, {AGENT}, {ROLE}", () => { went++; }, null, card);
  const wheel = { went, toast: toastEl.textContent, out: !body.classList.contains("role-waits") };
  body.classList.remove("role-waits");
  roleEl.value = "Anna"; went = 0;
  AG.withAgentName("Regards, {AGENT}, {ROLE}", () => { went++; }, null, card);
  check(none.who === "" && none.held === "" && none.drum === "role"
      && refused.went === 0 && /needs a role, and none is chosen yet/.test(refused.toast)
      && wheel.went === 0 && wheel.out && /wheel/.test(wheel.toast) && went === 1,
    "ntr4 with several roles and none ever chosen, a new tab has none, the drum shows its empty notch, a reply naming the role is not copied and says why, the wheel's first appearance says its own line, and with a role held the copy goes on",
    { none, refused, wheel, went });
}
if (want("ntr4")) { EXPECTED += 1; await ntr4(); }

/* ---- ntr5 ----------------------------------------------------------------------------------------------------------------------- */
async function ntr5() {
  const kept = (roles, list) => {
    start(roles, list, list[0][0]);
    const before = T.closedTabCount();
    T.closeAllTabs();
    return T.closedTabCount() - before;
  };
  const asked = (roles, list) => { start(roles, list, list[0][0]); let said = ""; try { T.askClose((a) => { said = a; }); } catch (e) { said = "asked"; } return said; };
  const oneRole = kept(ONE, [["t-a", "", ""], ["t-b", "", ""]]);
  const chosen = kept(SEVERAL, [["t-a", "", "Anna"]]);
  start(SEVERAL, [["t-a", "", "Anna"]], "t-a");
  T.addTab();
  const inherited = { who: front().who, kept: (() => { const b = T.closedTabCount(); T.closeAllTabs(); return T.closedTabCount() - b; })() };
  const closing = { one: asked(ONE, [["t-a", "", ""]]), several: asked(SEVERAL, [["t-a", "", "Bartek"], ["t-b", "", "Bartek"]]) };
  const named = kept(SEVERAL, [["t-a", "Ola", "Anna"]]);
  start(SEVERAL, [["t-a", "", "Anna"]], "t-a");
  const escLadder = T.escCloseAllTabsStep();
  check(escLadder === false && oneRole === 0 && chosen === 0 && inherited.who === "Anna" && inherited.kept === 0 && closing.one === "none" && closing.several === "none" && named === 1,
    "ntr5 a role alone is not work, the catalog's one, a chosen one or one a new tab inherited: closing the window asks nothing, Escape's wipe rung does not arm and closing every tab keeps nothing; a customer's name still keeps the tab",
    { oneRole, chosen, inherited, closing, named, escLadder });
}
if (want("ntr5")) { EXPECTED += 1; await ntr5(); }

/* ---- ntr6 ----------------------------------------------------------------------------------------------------------------------- */
async function ntr6() {
  start(ONE, [["t-a", "Ola", ""], ["t-b", "Piotr", "Stray"]], "t-a");
  const filled = { a: tabOf("t-a").who, b: tabOf("t-b").who };
  start(SEVERAL, [["t-a", "Ola", ""]], "t-a");
  const several = { a: tabOf("t-a").who };
  check(filled.a === "Concierge" && filled.b === "Stray" && several.a === "",
    "ntr6 a session written with no role is read back with the catalog's one role, a role the session held is kept as it was, and a catalog with several fills nothing", { filled, several });
}
if (want("ntr6")) { EXPECTED += 1; await ntr6(); }

/* ---- ntr7 ----------------------------------------------------------------------------------------------------------------------- */
async function ntr7() {
  const en = SC.tabAddTitle();
  ST.lsSet("eUiLang", "pl");
  const pl = SC.tabAddTitle();
  ST.lsSet("eUiLang", "en");
  check(/^New tab \(.+\)$/.test(en) && !/ROLE|cleared|shared settings/.test(en) && /^Nowa rozmowa \(.+\)$/.test(pl) && !/ROLE|wyczyszczone|ustawienia/.test(pl),
    "ntr7 the + button's title is the name and its key, in both languages, and lists nothing a new tab clears", { en, pl });
}
if (want("ntr7")) { EXPECTED += 1; await ntr7(); }

/* ---- ntr8 ----------------------------------------------------------------------------------------------------------------------- */
async function ntr8() {
  start(SEVERAL, [["t-a", "", "Anna"], ["t-b", "", ""]], "t-a");
  const idle = T.betweenConversations();
  start(SEVERAL, [["t-a", "", ""], ["t-b", "Ola", ""]], "t-a");
  const behind = T.betweenConversations();
  start(SEVERAL, [["t-a", "", ""]], "t-a");
  box.value = "refund";
  const typing = T.betweenConversations();
  box.value = "";
  start(SEVERAL, [["t-a", "Ola", ""]], "t-a");
  const named = T.betweenConversations();
  T.closeActiveTab();
  const closed = T.betweenConversations();
  STAB.openScreenTab("maintenance");
  const screen = T.betweenConversations();
  STAB.closeScreenTab("maintenance");
  const a = { idle, behind, typing, named, closed, screen };
  check(idle === true && behind === false && typing === false && named === false && closed === true && screen === false,
    "ntr8 between conversations: none holds a name, a search typed or a pick, in front or behind, a role alone being none; closing the one in progress makes the gap, and a screen in front is no gap", a);
}
if (want("ntr8")) { EXPECTED += 1; await ntr8(); }

/* ---- ntr9 ----------------------------------------------------------------------------------------------------------------------- */
async function ntr9() {
  start(SEVERAL, [["t-a", "", ""]], "t-a");
  const modal = byId["#modal"];
  const before = T.betweenConversations();
  modal.hidden = false;
  const open = T.betweenConversations();
  modal.classList.add("ed-rest");
  const rested = T.betweenConversations();
  modal.classList.remove("ed-rest");
  modal.hidden = true;
  const after = T.betweenConversations();
  const a = { before, open, rested, after };
  check(before === true && open === false && rested === false && after === true,
    "ntr9 an open dialog or editor is no gap, a minimised editor included, and closing it gives the gap back", a);
}
if (want("ntr9")) { EXPECTED += 1; await ntr9(); }

/* ---- ntr10 ---------------------------------------------------------------------------------------------------------------------- */
async function ntr10() {
  start(SEVERAL, [["t-a", "", ""]], "t-a");
  const before = T.betweenConversations();
  T.beginTabRename("t-a");
  const renaming = T.betweenConversations();
  T.cancelTabRename("t-a");
  const named = T.betweenConversations();
  const menu = byId["#tabsListMenu"];
  menu.hidden = false;
  const listed = T.betweenConversations();
  menu.hidden = true;
  const after = T.betweenConversations();
  const a = { before, renaming, named, listed, after };
  check(before === true && renaming === false && named === true && listed === false && after === true,
    "ntr10 a tab's name being typed is no gap, nor the list of open tabs standing, and either ended gives the gap back", a);
}
if (want("ntr10")) { EXPECTED += 1; await ntr10(); }

/* ---- ntr11 ---------------------------------------------------------------------------------------------------------------------- */
async function ntr11() {
  const card = { id: "c-r", t: "A reply", en: "The parcel leaves today." };
  AS.setCards([card]);
  start(SEVERAL, [["t-a", "", ""], ["t-b", "", ""]], "t-a");
  const conv = tabOf("t-b").conv, kept = { L: "en", from: card.en, text: "Your parcel leaves today.", act: "shorter", at: ST.eLayer() };
  const before = T.betweenConversations();
  CM.rewordRunKeep("c-r", { act: "shorter", how: "", state: "wait" }, conv, "en");
  const asked = T.betweenConversations();
  CM.rewordRunKeep("c-r", { act: "shorter", how: "", state: "fail", why: ["", true] }, conv, "en");
  const failed = T.betweenConversations();
  CM.rewordRunDrop("c-r", conv, "en");
  CM.rewordKeep("c-r", kept, conv);
  const unsaved = T.betweenConversations();
  AS.setCards([Object.assign({}, card, { en: "Another text altogether." })]);
  const stale = T.betweenConversations();
  AS.setCards([card]);
  CM.rewordHand(conv);
  CM.REWORDED.delete("c-r", "en");
  const putBack = T.betweenConversations();
  const a = { before, asked, failed, unsaved, stale, putBack };
  check(before === true && asked === false && failed === true && unsaved === false && stale === true && putBack === true,
    "ntr11 a paraphrase not yet saved, or one still waited for, in any conversation is no gap; a refused request, one whose reply has changed since and one put back are", a);
}
if (want("ntr11")) { EXPECTED += 1; await ntr11(); }

/* ---- plants: the deciding line put back as it was, in a scratch copy, and the check named red ----------------------------------- */
const PLANTS = [
  { name: "new-tab-front-role", leg: "ntr1", rel: "src/modules/tabs.js",
    line: "  const t=blankTab();" },
  { name: "sole-role-fill", leg: "ntr3", rel: "src/modules/tabs.js",
    line: "    who:\"\"," },
  { name: "sole-role-only", leg: "ntr4", rel: "src/modules/role-drum.js",
    line: "function soleRole(){ const w=whoOptions(); return w.length ? String(w[0]) : \"\"; }" },
  { name: "role-not-work", leg: "ntr5", rel: "src/modules/tabs.js",
    line: "    || String(tb.who||\"\").trim() || String(tb.intentText||\"\").trim()" },
  { name: "sole-role-restore", leg: "ntr6", rel: "src/modules/tabs.js",
    line: "      /* lifted */" },
  { name: "gap-no-work", leg: "ntr8", rel: "src/modules/tabs.js",
    line: "  return true;" },
  { name: "gap-no-editor", leg: "ntr9", rel: "src/modules/tabs.js",
    line: "  /* lifted */" },
  { name: "gap-no-rename", leg: "ntr10", rel: "src/modules/tabs.js",
    line: "  /* lifted */" },
  { name: "new-tab-title", leg: "ntr7", rel: "src/modules/shortcuts.js",
    line: "  return t(\"New tab (same shared settings; cleared PAX, intent, ROLE, categories)\")+\" (\"+formatActionChord(\"tabNew\")+\")\";" },
];
if (ONLY) { /* one check, run by a plant's scratch copy */ }
else if (PLANTS_OFF) {
  PLANTS.forEach((p) => { console.log("  NOT RUN plant:" + p.name + " turns " + p.leg + " red (ETIUDA_PLANTS=off)"); asserted++; });
} else {
  let copy = null;
  try {
    copy = plantsTree(ROOT, "role-edition");
    const child = path.join(copy, "tests", "desk-role-edition.mjs");
    for (const pl of PLANTS) {
      const file = path.join(copy, pl.rel), buf = fs.readFileSync(file), text = buf.toString("utf8");
      const nl = text.indexOf("\r\n") >= 0 ? "\r\n" : "\n", lines = text.split(nl), tag = "/* plant:" + pl.name + " */";
      const hits = lines.map((l, i) => (l.indexOf(tag) >= 0 ? i : -1)).filter((i) => i >= 0);
      if (hits.length !== 1) { check(false, "ntrp plant " + pl.name + " is on " + hits.length + " lines of " + pl.rel + ", not one"); continue; }
      lines[hits[0]] = pl.line;
      let out = "", status = null;
      try {
        fs.writeFileSync(file, lines.join(nl));
        const r = spawnSync(process.execPath, [child], { cwd: copy, encoding: "utf8", timeout: 240000, maxBuffer: 1 << 26,
          env: Object.assign({}, process.env, { ETIUDA_PLANTS: "off", ROLE_EDITION_ONLY: pl.leg }) });
        out = String(r.stdout || "") + String(r.stderr || ""); status = r.status;
      } finally { fs.writeFileSync(file, buf); }
      const red = status !== 0 && status !== null && out.indexOf("FAIL " + pl.leg) >= 0;
      check(red, "ntrp plant " + pl.name + " turns " + pl.leg + " red in a scratch copy: red=" + red + (red ? "" : " status=" + status + " tail=" + out.slice(-240).replace(/\s+/g, " ")));
    }
  } finally { if (copy) dropPlantsTree(copy, ROOT); }
}

const EXPECTED_ALL = EXPECTED + (ONLY ? 0 : PLANTS.length);
const complete = ONLY ? true : asserted >= EXPECTED_ALL;
console.log("\n#counts checks=" + asserted + " failed=" + failed + " expected=" + (ONLY ? asserted : EXPECTED_ALL));
console.log(complete && !failed ? "RESULT: ok " + asserted + " check(s)"
  : "RESULT: FAIL " + failed + " failed" + (complete ? "" : ", and only " + asserted + " of " + EXPECTED_ALL + " ran"));
process.exit(Math.min(63, failed + (complete ? 0 : 1)));
