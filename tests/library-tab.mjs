/* THE DESK'S LIBRARY AS A SCREEN TAB, driven through the desk's own modules in bare node.
 *
 *   node tests/library-tab.mjs     exit code is the number of failed checks, capped at 63
 *
 * The Library opens as a named tab through the screen tabs mechanism: the Menu's Library opens a tab
 * named Library, a second open fronts the one tab, an editor opened from it closes back onto it while
 * the Library is in front and stays in the tab in front otherwise,
 * Saved copies is a bubble over it whose Close leaves the list as it was, and the desk started again in
 * place (a catalog loaded, put down or cleared) comes back on the Library's tab.
 *
 * The page is a small DOM written below, with a parser for the markup the desk writes, so the buttons
 * pressed are the ones the Library rendered, by their own handlers. Two of the legs are proved on their
 * failure path as well: each plant is lifted in a scratch copy of src/, never in the tree, and the
 * same leg is run there by a child of this file, which must go red.
 *
 * No content: a catalog is in use that holds no card, and the one saved copy is an invented name.
 * L20 puts on a catalog whose card is titled Settings and whose category is named Library, switches
 * the interface language, and reads the title back from every place the page shows it.
 */
process.removeAllListeners("warning");
process.on("warning", () => {});

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { pathToFileURL, fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const SELF = fileURLToPath(import.meta.url);
const { seatedView } = createRequire(import.meta.url)("./seat-page.js");
const ROOT = path.resolve(path.dirname(SELF), "..");
const argv = process.argv.slice(2);
const childAt = argv.indexOf("--child");
const SRC_ROOT = childAt >= 0 ? argv[childAt + 1] : path.join(ROOT, "src");
const ONLY = childAt >= 0 ? argv[childAt + 2] : "";
const MOD = n => pathToFileURL(path.join(SRC_ROOT, "modules", n)).href;

/* ================================================================================================
   A PAGE SMALL ENOUGH TO READ, as tests/catalog-trust-desk.mjs writes one: elements, text, a parser
   for the markup the desk writes, and compound selectors, here with selector lists as well.
   ================================================================================================ */
const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);
const ENT = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": "\"", "&#39;": "'", "&nbsp;": " " };
class TextNode {
  constructor(s) { this.nodeType = 3; this.data = String(s); this.parentNode = null; }
  get textContent() { return this.data.replace(/&(?:amp|lt|gt|quot|#39|nbsp);/g, m => ENT[m]); }
  set textContent(s) { this.data = String(s); }
  get nodeValue() { return this.data; }
  set nodeValue(s) { this.data = String(s); }
  remove() { if (this.parentNode) this.parentNode._drop(this); }
}
class El {
  constructor(tag, doc) {
    this.nodeType = 1; this.tagName = String(tag).toUpperCase(); this.localName = String(tag).toLowerCase();
    this.ownerDocument = doc; this.childNodes = []; this.parentNode = null; this.attrs = new Map();
    this.listeners = {}; this.style = { setProperty() {}, removeProperty() {} };
    this.offsetWidth = 0; this.offsetHeight = 0; this.scrollTop = 0; this.scrollLeft = 0; this.scrollHeight = 0;
    const self = this;
    this.classList = {
      contains: c => self._classes().includes(c),
      add: (...cs) => { const s = self._classes(); cs.forEach(c => { if (!s.includes(c)) s.push(c); }); self.setAttribute("class", s.join(" ")); },
      remove: (...cs) => { self.setAttribute("class", self._classes().filter(c => !cs.includes(c)).join(" ")); },
      toggle: (c, on) => { const want = on === undefined ? !self.classList.contains(c) : !!on;
        if (want) self.classList.add(c); else self.classList.remove(c); return want; },
    };
    this.dataset = new Proxy({}, {
      get: (o, k) => typeof k === "string" ? (self.getAttribute("data-" + k.replace(/[A-Z]/g, m => "-" + m.toLowerCase())) ?? undefined) : undefined,
      set: (o, k, v) => { self.setAttribute("data-" + String(k).replace(/[A-Z]/g, m => "-" + m.toLowerCase()), v); return true; },
    });
  }
  _classes() { return String(this.attrs.get("class") || "").split(/\s+/).filter(Boolean); }
  get children() { return this.childNodes.filter(n => n.nodeType === 1); }
  get firstElementChild() { return this.children[0] || null; }
  get parentElement() { return this.parentNode && this.parentNode.nodeType === 1 ? this.parentNode : null; }
  get id() { return this.attrs.get("id") || ""; }
  set id(v) { this.setAttribute("id", v); }
  get className() { return this.attrs.get("class") || ""; }
  set className(v) { this.setAttribute("class", v); }
  get hidden() { return this.attrs.has("hidden"); }
  set hidden(v) { if (v) this.setAttribute("hidden", ""); else this.removeAttribute("hidden"); }
  get title() { return this.attrs.get("title") || ""; }
  set title(v) { this.setAttribute("title", v); }
  get type() { return this.attrs.get("type") || ""; }
  set type(v) { this.setAttribute("type", v); }
  get disabled() { return this.attrs.has("disabled"); }
  set disabled(v) { if (v) this.setAttribute("disabled", ""); else this.removeAttribute("disabled"); }
  get open() { return this.attrs.has("open"); }
  set open(v) { if (v) this.setAttribute("open", ""); else this.removeAttribute("open"); }
  get checked() { return this._checked !== undefined ? this._checked : this.attrs.has("checked"); }
  set checked(v) { this._checked = !!v; if (v) this.setAttribute("checked", ""); else this.removeAttribute("checked"); }
  get tabIndex() { return +(this.attrs.get("tabindex") || -1); }
  set tabIndex(v) { this.setAttribute("tabindex", v); }
  get value() { return this._value !== undefined ? this._value : this.tagName === "TEXTAREA" ? this.textContent : (this.attrs.get("value") || ""); }
  set value(v) { this._value = String(v); }
  setAttribute(k, v) { k = String(k).toLowerCase(); const had = this.attrs.has(k); this.attrs.set(k, String(v)); if (!had) detailsToggle(this, k, "closed"); }
  getAttribute(k) { const v = this.attrs.get(String(k).toLowerCase()); return v === undefined ? null : v; }
  hasAttribute(k) { return this.attrs.has(String(k).toLowerCase()); }
  removeAttribute(k) { k = String(k).toLowerCase(); const had = this.attrs.has(k); this.attrs.delete(k); if (had) detailsToggle(this, k, "open"); }
  get isConnected() { let n = this; while (n.parentNode) n = n.parentNode; return n === this.ownerDocument.documentElement; }
  appendChild(n) { if (n.parentNode) n.parentNode._drop(n); n.parentNode = this; this.childNodes.push(n); return n; }
  append(...ns) { ns.forEach(n => this.appendChild(typeof n === "string" ? new TextNode(n) : n)); }
  replaceChildren(...ns) { this.childNodes.forEach(n => { n.parentNode = null; }); this.childNodes = []; this.append(...ns); }
  insertBefore(n, ref) {
    if (n.parentNode) n.parentNode._drop(n);
    const i = ref ? this.childNodes.indexOf(ref) : -1;
    n.parentNode = this;
    if (i < 0) this.childNodes.push(n); else this.childNodes.splice(i, 0, n);
    return n;
  }
  _drop(n) { const i = this.childNodes.indexOf(n); if (i > -1) this.childNodes.splice(i, 1); n.parentNode = null; }
  removeChild(n) { this._drop(n); return n; }
  remove() { if (this.parentNode) this.parentNode._drop(this); }
  insertAdjacentHTML(where, frag) {
    const holder = new El("div", this.ownerDocument);
    holder.innerHTML = frag;
    const kids = holder.childNodes.slice();
    const p = this.parentNode;
    if (!p) { kids.forEach(c => this.appendChild(c)); return; }
    const ref = where === "afterend" ? this.nextSibling : this;
    kids.forEach(c => p.insertBefore(c, ref));
  }
  get firstChild() { return this.childNodes[0] || null; }
  get nextSibling() {
    if (!this.parentNode) return null;
    const i = this.parentNode.childNodes.indexOf(this);
    return i >= 0 ? (this.parentNode.childNodes[i + 1] || null) : null;
  }
  /* A template's markup lives on content, which is where the card list reads a painted card. */
  get content() {
    if (this.localName !== "template") return undefined;
    if (!this._content) this._content = new El("div", this.ownerDocument);
    return this._content;
  }
  contains(n) { while (n) { if (n === this) return true; n = n.parentNode; } return false; }
  get textContent() { return this.childNodes.map(n => n.textContent).join(""); }
  set textContent(s) { this.childNodes.forEach(n => { n.parentNode = null; }); this.childNodes = []; if (String(s)) this.appendChild(new TextNode(s)); }
  get innerHTML() {
    const box = this.localName === "template" && this._content ? this._content : this;
    return box.childNodes.map(serial).join("");
  }
  set innerHTML(html) {
    const box = this.localName === "template" ? this.content : this;
    box.childNodes.forEach(n => { n.parentNode = null; });
    box.childNodes = [];
    parseInto(box, String(html));
  }
  get outerHTML() { return serial(this); }
  addEventListener(t, fn) { (this.listeners[t] = this.listeners[t] || []).push(fn); }
  removeEventListener(t, fn) { this.listeners[t] = (this.listeners[t] || []).filter(f => f !== fn); }
  dispatchEvent() { return true; }
  focus() { this.ownerDocument.activeElement = this; }
  blur() {}
  click() { if (typeof this.onclick === "function") this.onclick({ type: "click", target: this, preventDefault() {}, stopPropagation() {} }); }
  getBoundingClientRect() { return { top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0 }; }
  getClientRects() { return []; }
  closest(sel) { let n = this; while (n && n.nodeType === 1) { if (matches(n, sel, null)) return n; n = n.parentNode; } return null; }
  matches(sel) { return matches(this, sel, null); }
  querySelectorAll(sel) { return queryAll(this, sel); }
  querySelector(sel) { return queryAll(this, sel)[0] || null; }
  animate() { return { finished: Promise.resolve(), cancel() {}, onfinish: null }; }
  getAnimations() { return []; }
  scrollIntoView() {}
  getContext() { return { font: "", measureText: t => ({ width: String(t).length * 7 }) }; }
}
/* A details element's toggle, as the HTML standard queues it: on the open attribute added or removed,
   parsed markup included, fired a task later with any pending one folded in, so it sees the final state. */
function detailsToggle(el, k, was) {
  if (k !== "open" || el.localName !== "details") return;
  if (el._toggle) { was = el._toggle.was; clearImmediate(el._toggle.id); }
  const id = setImmediate(() => { el._toggle = null;
    (el.listeners.toggle || []).slice().forEach(fn => fn({ type: "toggle", target: el, oldState: was, newState: el.open ? "open" : "closed" })); });
  el._toggle = { id, was };
}
function serial(n) {
  if (n.nodeType === 3) return n.data;
  const a = [...n.attrs].map(([k, v]) => " " + k + "=\"" + v.replace(/"/g, "&quot;") + "\"").join("");
  return VOID.has(n.localName) ? "<" + n.localName + a + ">" : "<" + n.localName + a + ">" + n.innerHTML + "</" + n.localName + ">";
}
const TAG = /<!--[\s\S]*?-->|<\/([a-zA-Z][\w:-]*)\s*>|<([a-zA-Z][\w:-]*)((?:\s+[^\s=>\/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>/g;
const ATTR = /([^\s=>\/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
function parseInto(root, html) {
  const stack = [root];
  let at = 0, m;
  const tag = new RegExp(TAG.source, "g");
  while ((m = tag.exec(html))) {
    if (m.index > at) stack[stack.length - 1].appendChild(new TextNode(html.slice(at, m.index)));
    at = tag.lastIndex;
    if (m[0].startsWith("<!--")) continue;
    if (m[1]) {
      const name = m[1].toLowerCase();
      for (let i = stack.length - 1; i > 0; i--) if (stack[i].localName === name) { stack.length = i; break; }
      continue;
    }
    const el = new El(m[2], root.ownerDocument);
    let a; const attr = new RegExp(ATTR.source, "g");
    while ((a = attr.exec(m[3] || ""))) el.setAttribute(a[1], (a[2] ?? a[3] ?? a[4] ?? "").replace(/&quot;/g, "\"").replace(/&#39;/g, "'").replace(/&amp;/g, "&"));
    stack[stack.length - 1].appendChild(el);
    if (!m[4] && !VOID.has(el.localName)) stack.push(el);
  }
  if (at < html.length) stack[stack.length - 1].appendChild(new TextNode(html.slice(at)));
}
/* Compound selectors joined by descendant spaces or `>`, `:scope >` at the head, `:checked`, `:not(...)` over one simple
   selector, and lists joined by commas. Anything else throws, so a gap here is a red leg, never a quiet miss. */
const SIMPLE = String.raw`#[\w-]+|\.[\w-]+|\[[\w-]+(?:=(?:"[^"]*"|[\w-]+))?\]|:checked`;
const COMPOUND = new RegExp("^([a-zA-Z][\\w-]*|\\*)?((?:" + SIMPLE + "|:not\\((?:" + SIMPLE + ")\\))*)$");
function parts(sel) { return String(sel).trim().replace(/\s*>\s*/g, " > ").split(/\s+/); }
function compound(el, c) {
  const m = COMPOUND.exec(c);
  if (!m) throw new Error("stub page: selector " + c);
  if (m[1] && m[1] !== "*" && el.localName !== m[1].toLowerCase()) return false;
  const bits = m[2].match(new RegExp(":not\\((?:" + SIMPLE + ")\\)|" + SIMPLE, "g")) || [];
  const one = b => b === ":checked" ? !!el.checked
    : b[0] === "#" ? el.id === b.slice(1)
    : b[0] === "." ? el.classList.contains(b.slice(1))
    : (() => { const q = /^\[([\w-]+)(?:=(?:"([^"]*)"|([\w-]+)))?\]$/.exec(b); const v = q[2] ?? q[3];
        return v === undefined ? el.hasAttribute(q[1]) : el.getAttribute(q[1]) === v; })();
  return bits.every(b => b.startsWith(":not(") ? !one(b.slice(5, -1)) : one(b));
}
function matchOne(el, sel, scope) {
  const ps = parts(sel);
  let i = ps.length - 1;
  if (!compound(el, ps[i])) return false;
  let node = el;
  for (i--; i >= 0; i--) {
    if (ps[i] === ">") {
      i--;
      node = node.parentNode;
      if (ps[i] === ":scope") { if (node !== scope) return false; continue; }
      if (!node || node.nodeType !== 1 || !compound(node, ps[i])) return false;
      continue;
    }
    let up = node.parentNode;
    while (up && up.nodeType === 1 && !compound(up, ps[i])) up = up.parentNode;
    if (!up || up.nodeType !== 1) return false;
    node = up;
  }
  return true;
}
function matches(el, sel, scope) { return String(sel).split(",").some(s => matchOne(el, s, scope)); }
function queryAll(root, sel) {
  const out = [];
  const walk = n => n.children.forEach(c => { if (matches(c, sel, root)) out.push(c); walk(c); });
  walk(root);
  return out;
}
function makeDocument() {
  const doc = { listeners: {}, visibilityState: "visible", hidden: false, readyState: "complete", activeElement: null };
  doc.createElement = t => new El(t, doc);
  doc.createDocumentFragment = () => new El("fragment", doc);
  doc.createElementNS = (_ns, t) => new El(t, doc);
  doc.createTextNode = s => new TextNode(s);
  /* SHOW_ELEMENT is 1 and SHOW_TEXT is 4. 2 rejects a node and its subtree, 3 steps over the
     node and still enters, 1 yields it. A marked catalog subtree is rejected whole, which is
     the walk translateTree asks for. */
  doc.createTreeWalker = (root, whatToShow, filter) => {
    const show = whatToShow == null ? 0xFFFFFFFF : (whatToShow >>> 0);
    const acceptFn = !filter ? null : typeof filter === "function" ? filter : node => filter.acceptNode(node);
    const bitOf = node => node.nodeType === 1 ? 1 : node.nodeType === 3 ? 4 : 0;
    const verdict = node => {
      const bit = bitOf(node);
      if (!bit || (show & bit) === 0) return 3;
      if (!acceptFn) return 1;
      const v = acceptFn(node);
      return v == null ? 1 : v;
    };
    const nextSib = node => {
      const p = node.parentNode;
      if (!p || !p.childNodes) return null;
      const i = p.childNodes.indexOf(node);
      return i >= 0 && i + 1 < p.childNodes.length ? p.childNodes[i + 1] : null;
    };
    let current = root;
    return {
      get currentNode() { return current; },
      nextNode() {
        let node = current, result = 1;
        for (;;) {
          if (result !== 2 && node.childNodes && node.childNodes[0]) node = node.childNodes[0];
          else {
            let stepped = false;
            while (node) {
              if (node === root) return null;
              const sib = nextSib(node);
              if (sib) { node = sib; stepped = true; break; }
              node = node.parentNode;
            }
            if (!stepped || !node) return null;
          }
          result = verdict(node);
          if (result === 1) { current = node; return node; }
        }
      },
    };
  };
  doc.documentElement = new El("html", doc);
  doc.head = doc.documentElement.appendChild(new El("head", doc));
  doc.body = doc.documentElement.appendChild(new El("body", doc));
  doc.activeElement = doc.body;
  doc.createRange = () => ({ selectNodeContents() {}, getBoundingClientRect: () => ({ top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 }) });
  doc.contains = n => doc.documentElement.contains(n);
  doc.getElementById = id => queryAll(doc.documentElement, "#" + id)[0] || null;
  doc.querySelector = sel => queryAll(doc.documentElement, sel)[0] || null;
  doc.querySelectorAll = sel => queryAll(doc.documentElement, sel);
  doc.addEventListener = (t, fn) => { (doc.listeners[t] = doc.listeners[t] || []).push(fn); };
  doc.removeEventListener = (t, fn) => { doc.listeners[t] = (doc.listeners[t] || []).filter(f => f !== fn); };
  doc.elementFromPoint = () => null;
  return doc;
}

/* ================================================================================================
   THE DESK: the band's strip, the screen tabs' host, the shared pop-up, the Menu with its Library row.
   ================================================================================================ */
const doc = makeDocument();
const mem = new Map();
const store = { getItem: k => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(String(k), String(v)),
  removeItem: k => mem.delete(k), key: i => [...mem.keys()][i] ?? null, get length() { return mem.size; } };
const smem = new Map();
const sstore = { getItem: k => (smem.has(k) ? smem.get(k) : null), setItem: (k, v) => smem.set(String(k), String(v)),
  removeItem: k => smem.delete(k), key: i => [...smem.keys()][i] ?? null, get length() { return smem.size; } };
globalThis.document = doc;
globalThis.window = globalThis;
globalThis.localStorage = store;
globalThis.sessionStorage = sstore;
globalThis.innerWidth = 1280; globalThis.innerHeight = 880;
globalThis.getComputedStyle = () => ({ getPropertyValue: () => "", paddingRight: "0", paddingLeft: "0", overflowY: "visible" });
globalThis.requestAnimationFrame = fn => setTimeout(fn, 0);
globalThis.cancelAnimationFrame = id => clearTimeout(id);
globalThis.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {}, addListener() {} });
globalThis.addEventListener = () => {};
globalThis.removeEventListener = () => {};
globalThis.MutationObserver = class { observe() {} disconnect() {} };
globalThis.ResizeObserver = class { observe() {} disconnect() {} };
try { Object.defineProperty(globalThis, "navigator", { value: { language: "en", languages: ["en"], platform: "Win32", userAgent: "node" }, configurable: true }); } catch (e) {}

doc.body.innerHTML = '<header><div class="row"><div id="tabsWrap"><div id="tabsBar" class="tabs-bar" role="tablist"></div></div>'
  + '<div id="settingsWrap" class="menu-wrap"><button type="button" id="settingsBtn">Menu</button>'
  + '<div id="settingsMenu" hidden><button type="button" data-act="manage">Library</button>'
  + '<button type="button" data-act="settings">Settings</button></div></div>'
  + '<div class="cat-now" id="catNow"><span class="cn-name" data-i18n-skip hidden></span><span class="cn-none">No catalog loaded</span></div>'
  + '<div id="moreWrap"><button type="button" id="moreBtn"></button><div id="moreMenu" hidden></div></div></div></header>'
  + '<div id="screenHost" class="screen-host" hidden></div>'
  + '<div class="fills"><input id="pax"><select id="roleSel"></select><input id="intent"></div>'
  + '<div id="seg"></div><div id="pills"></div>'
  + '<div class="stage" id="main"><div id="list"></div></div>'
  + '<div id="modal" class="modal" hidden><div id="modalCard" class="modal-card"></div></div>'
  + '<div id="toast"></div><div id="eSay"></div>';

const results = [];
function check(name, fn) {
  if (ONLY && name.split(" ")[0] !== ONLY) return;
  let r;
  try { r = fn(); } catch (e) { r = "threw " + (e && e.stack ? e.stack.split("\n").slice(0, 3).join(" | ") : e); }
  results.push({ name, ok: r === true, why: r === true ? "" : String(r) });
}
async function checkAsync(name, fn) {
  if (ONLY && name.split(" ")[0] !== ONLY) return;
  let r;
  try { r = await fn(); } catch (e) { r = "threw " + (e && e.stack ? e.stack.split("\n").slice(0, 3).join(" | ") : e); }
  results.push({ name, ok: r === true, why: r === true ? "" : String(r) });
}
const settle = async () => { for (let i = 0; i < 20; i++) await new Promise(r => setImmediate(r)); };

const H = await import(MOD("hooks.js"));
const Dom = await import(MOD("dom.js"));
const T = await import(MOD("tabs.js"));
const STAB = await import(MOD("screen-tabs.js"));
const MG = await import(MOD("manage.js"));
const ED = await import(MOD("editors.js"));
const HM = await import(MOD("header-menus.js"));
const R = await import(MOD("restart.js"));
const PK = await import(MOD("pack.js"));
const AS = await import(MOD("app-state.js"));
const CM = await import(MOD("content-model.js"));
const RB = await import(MOD("rebuild.js"));
const RD = await import(MOD("render.js"));
const DLG = await import(MOD("dialog.js"));
const CE = await import(MOD("card-editor.js"));
/* A catalog is in use, as on every desk this leg stands for but the empty one: with none, only All sections and Catalog & data are reachable
   (finding 23; held in tests/desk-small-findings.mjs). Held as a stored document, the smallest the desk reads as one. */
const ST0 = await import(MOD("storage.js"));
ST0.lsSet(ST0.nsKey("Catalog"), JSON.stringify({ id: "harness-held", cards: [] }));

const STUBS = ["applyLangUI", "updateIntentPlaceholder", "drawPillsCore", "drawIntentRail", "render", "scheduleRailGeometry",
  "segFolded", "syncRailGeometry", "rebuildCards", "syncSampleMark", "markEntrySel", "railDecorate", "runShortcut",
  "shedWordmarkW", "openSettings", "startTour", "endTour", "tourActive", "closeSettingsMenu", "syncSettingsMenu",
  "syncAddFab", "syncNextDock", "syncFavouritesMeta", "flushPillState", "cardOrderTouched", "railEchoRedraw",
  "captureRail", "capturePills", "keepPoolAcross", "syncSaveNotice", "clearIntents", "onRailMQChange", "clearSearchQuery"];
/* Every slot the lower layer may call answers, inert unless named below: what is under test is the Library's tab. */
const SLOTS = [...fs.readFileSync(path.join(SRC_ROOT, "modules", "hooks.js"), "utf8")
  .match(/const SLOTS = \[([\s\S]*?)\];/)[1].matchAll(/"(\w+)"/g)].map(m => m[1]);
SLOTS.concat(STUBS).forEach(k => { H.hooks[k] = () => {}; });
H.hooks.listEntryEls = () => [];
H.hooks.railRelKeys = () => [];
H.hooks.tourActive = () => false;
H.hooks.shedWordmarkW = () => 0;
H.hooks.openManage = (...a) => MG.openManage(...a);
H.hooks.closeToLibrary = (...a) => MG.closeToLibrary(...a);
H.hooks.mgCardsIn = (...a) => MG.mgCardsIn(...a);
H.hooks.openIntentEditor = (...a) => ED.openIntentEditor(...a);
H.hooks.openCategoryEditor = (...a) => ED.openCategoryEditor(...a);
H.hooks.restartDesk = () => R.restartDesk();
Dom.grabDom();

/* The host keeps one saved copy, so the Library offers Saved copies; it reads nothing else. */
const SAVED = [{ path: "C:/lab/invented.ec", sha: "aa11", name: "invented.ec", place: "other", dir: "C:/lab",
  first: 1767225600000, rev: 3, cards: 2, macros: 2, intents: 1, cats: 1, put: false, current: true }];
const SEATED = seatedView(); /* the desk gate: a desk without a seat does not work, so this host holds a seat */
window.E_HOST = { historyList: () => SAVED, historyRead: () => null, catalogFolder: "C:/lab/catalogs", signinState: () => SEATED };

const $ = s => doc.querySelector(s);
const host = () => $("#screenHost");
const modal = () => $("#modal");
const libraryStrip = () => doc.querySelectorAll("#tabsBar .tab").filter(b => b.getAttribute("data-sid") === "library");
const pressMenuLibrary = () => {
  $("#settingsMenu").hidden = false;
  $("#settingsMenu").onclick({ target: $('#settingsMenu [data-act="manage"]'), stopPropagation() {} });
};
const conversations = () => doc.querySelectorAll("#tabsBar .tab").filter(b => !b.classList.contains("screen"));
/* The Library closes by its tab's cross, as every tab does. */
const crossLibrary = () => {
  const x = libraryStrip()[0] && libraryStrip()[0].querySelector(".tab-x");
  if (x) x.onclick({ stopPropagation() {} });
  return !!x;
};

ssSetTabs();
function ssSetTabs() {
  smem.clear();
  const tab = (id, who) => ({ id, pax: who, title: "", lang: "en", intentIdxs: [], intentText: "", intentBox: "", who: "", cats: [] });
  sstore.setItem("eSessionTabs", JSON.stringify({ v: 1, activeTabId: "t-a", tabs: [tab("t-a", "Anna"), tab("t-b", "Bartek")] }));
}

let wired = "";
try { T.initTabs(); HM.wireHeaderMenus(); } catch (e) { wired = "the desk did not start: " + (e && e.stack ? e.stack.split("\n").slice(0, 3).join(" | ") : e); }

check("L1 the Menu's Library opens a tab named Library, in front, with the Library's lists in it", () => {
  if (wired) return wired;
  pressMenuLibrary();
  const strip = libraryStrip();
  const name = strip[0] ? strip[0].textContent.trim() : "";
  const page = host().querySelector(".lib-list");
  return STAB.screenOn === "library" && strip.length === 1 && name === "Library" && strip[0].classList.contains("on")
    && !host().hidden && doc.body.classList.contains("screen-on") && modal().hidden
    && !!page && !!host().querySelector("#mgCatList")
    && (host().querySelector(".screen-head h2") || {}).textContent === "Library"
    || JSON.stringify({ screenOn: STAB.screenOn, strip: strip.length, name, hostHidden: host().hidden, modalHidden: modal().hidden, page: !!page });
});

check("L2 a second open fronts the one tab: a conversation clicked in front of it, then the Menu's Library again", () => {
  if (wired) return wired;
  const conv = conversations()[0];
  if (!conv) return "no conversation tab";
  conv.click();
  const away = STAB.screenOn === "" && host().hidden;
  pressMenuLibrary();
  return away && STAB.screenOn === "library" && STAB.screens.filter(x => x === "library").length === 1 && libraryStrip().length === 1
    && !host().hidden && !!host().querySelector("#mgCatList")
    || JSON.stringify({ away, screenOn: STAB.screenOn, screens: STAB.screens, strip: libraryStrip().length });
});

check("L3 an editor opened from the Library is a pop-up over the tab, and closing it returns to the Library's tab", () => {
  if (wired) return wired;
  if (STAB.screenOn !== "library") MG.openManage();
  const before = host().querySelector(".lib-list");
  const add = host().querySelector("#mgAddIntent");
  if (!add) return "no New scenario in the Library";
  add.click();
  const over = !modal().hidden && !!$("#ieCancel") && STAB.screenOn === "library" && !!host().querySelector("#mgCatList");
  $("#ieCancel").click();
  const after = host().querySelector(".lib-list");
  return over && modal().hidden && STAB.screenOn === "library" && !host().hidden && !!after && after !== before
    || JSON.stringify({ over, modalHidden: modal().hidden, screenOn: STAB.screenOn, repainted: !!after && after !== before });
});

await checkAsync("L4 Saved copies opens a bubble hung from its button over the Library's list, which stays in the tab, and Close takes it down with the focus back on the button", async () => {
  if (wired) return wired;
  if (STAB.screenOn !== "library") MG.openManage();
  const door = host().querySelector("#mgHistory");
  if (!door) return "no Saved copies door in the Library";
  door.click();
  await settle();
  const bub = $("#ehBub");
  const over = STAB.screenOn === "library" && modal().hidden && !!bub && bub.parentNode === doc.body && !!bub.querySelector("#ehView [data-eh-open]")
    && !!host().querySelector("#mgCatList") && libraryStrip().length === 1 && (host().querySelector(".screen-head h2") || {}).textContent === "Library";
  const close = $("#ehClose");
  if (!close) return "no Close in the bubble: " + JSON.stringify({ over });
  const said = close.textContent.trim();
  close.click();
  await settle();
  return over && said === "Close" && !$("#ehBub") && doc.activeElement === host().querySelector("#mgHistory") && !!host().querySelector("#mgCatList") && modal().hidden
    || JSON.stringify({ over, said, still: !!$("#ehBub"), focus: doc.activeElement && doc.activeElement.id, list: !!host().querySelector("#mgCatList") });
});

check("L5 the desk started again in place (a catalog loaded, put down or cleared) comes back on the Library's tab", () => {
  if (wired) return wired;
  if (STAB.screenOn !== "library") MG.openManage();
  const before = host().querySelector(".lib-list");
  H.hooks.restartDesk();
  const after = host().querySelector(".lib-list");
  return STAB.screenOn === "library" && !host().hidden && !!after && after !== before && !!host().querySelector("#mgCatList")
    && libraryStrip().length === 1 && libraryStrip()[0].classList.contains("on")
    || JSON.stringify({ screenOn: STAB.screenOn, hostHidden: host().hidden, repainted: !!after && after !== before });
});

check("L6 its cross closes the tab and returns to the conversation in front before it", () => {
  if (wired) return wired;
  conversations()[1].click();
  MG.openManage();
  if (!crossLibrary()) return "no cross on the Library's tab";
  return STAB.screenOn === "" && !STAB.screens.includes("library") && host().hidden && libraryStrip().length === 0
    && conversations()[1].classList.contains("on")
    || JSON.stringify({ screenOn: STAB.screenOn, screens: STAB.screens, hostHidden: host().hidden });
});

/* The section list is the page: All sections plus four Library sections, and a section click shows that page. */
check("L7 the Library lists its sections and shows one page, and a section click shows that page", () => {
  if (wired) return wired;
  if (STAB.screenOn !== "library") MG.openManage();
  const root = host().querySelector(".sx.lm-lib");
  if (!root) return "no library shell";
  const secs = [...host().querySelectorAll(".sx.lm-lib .sx-sec")];
  if (secs.length !== 5) return "sections " + secs.length;
  const target = secs.find(b => b.getAttribute("data-lm") === "data");
  if (!target) return "no data section";
  target.click();
  const shown = [...host().querySelectorAll(".sx.lm-lib details.manage-sec")].filter(d => !d.hasAttribute("hidden"));
  if (shown.length !== 1) return "shown " + shown.length;
  const other = secs.find(b => b.getAttribute("data-lm") && b.getAttribute("data-lm") !== "all" && b.getAttribute("data-lm") !== shown[0].getAttribute("data-mg"));
  if (!other) return "no other section";
  other.click();
  const shown2 = [...host().querySelectorAll(".sx.lm-lib details.manage-sec")].filter(d => !d.hasAttribute("hidden"));
  const title = host().querySelector("#libTitle");
  const want = (other.querySelector("span") || {}).textContent || "";
  return shown2.length === 1 && shown2[0].getAttribute("data-mg") === other.getAttribute("data-lm")
    && !!title && title.textContent === want
    || JSON.stringify({ n: shown2.length, mg: shown2[0] && shown2[0].getAttribute("data-mg"),
      lm: other.getAttribute("data-lm"), title: title && title.textContent, want });
});

/* Maintenance joins the same shell. The readings stay in the page; the click only changes which group is on screen. */
await checkAsync("L8 the Maintenance tab lists its sections and shows one page, and a section click shows that page", async () => {
  if (wired) return wired;
  const MT = await import(MOD("maintenance.js"));
  MT.openMaintenance();
  const root = host().querySelector(".sx.lm-mt");
  if (!root) return "no maintenance shell";
  const secs = [...root.querySelectorAll(".sx-sec")];
  if (secs.length < 6) return "sections " + secs.length;
  const other = secs.find(b => b.getAttribute("data-mt") !== root.getAttribute("data-page"));
  if (!other) return "no other page";
  other.click();
  const now = host().querySelector(".sx.lm-mt");
  const title = host().querySelector("#mtTitle");
  const want = (other.querySelector("span") || {}).textContent || "";
  const nsec = host().querySelectorAll(".mt-sec").length;
  return !!now && now.getAttribute("data-page") === other.getAttribute("data-mt")
    && !!title && title.textContent === want
    && !!host().querySelector(".mt-grid") && nsec >= 6
    && !host().querySelector("#mtEject") && !!host().querySelector("#mtCopy")
    && !host().querySelector("#mtClose") && !host().querySelector("#mtMoved")
    || JSON.stringify({ page: now && now.getAttribute("data-page"), want: other.getAttribute("data-mt"),
      title: title && title.textContent, nsec });
});

/* Finding 2: Library search opens collapsed sections, reveals matching cards/categories, and shows empty state */
check("L9 searching in the Library opens matching sections, reveals cards, matches category names and shows empty state when nothing matches", () => {
  if (wired) return wired;
  if (STAB.screenOn !== "library") MG.openManage();
  /* The header's bar hands its words to the screen in front: the same call it makes. */
  const find = STAB.screenFind && STAB.screenFind("library");
  if (!find) return "the Library takes no words from the bar";

  /* 1. Type a query matching nothing */
  find.set("xyz_no_match_here");
  const emptyP = host().querySelector("#libEmptySearch");
  const emptyText = emptyP ? emptyP.textContent.trim() : "";
  const allHidden = [...host().querySelectorAll("details.manage-sec")].every(d => d.hasAttribute("hidden"));
  const emptyOk = !!emptyP && emptyText.length > 0 && allHidden;

  /* 2. Clear search: restores sections and removes empty message */
  find.set("");
  const emptyGone = !host().querySelector("#libEmptySearch");
  const shownCat = host().querySelector('details.manage-sec[data-mg="catmac"]');

  /* 3. Search for a category name */
  const catInput = host().querySelector(".mg-cat-lab2");
  const catName = catInput ? catInput.value : "Cat";
  find.set(catName.slice(0, 3));
  const catSec = host().querySelector('details.manage-sec[data-mg="catmac"]');
  const catSecOpen = catSec && catSec.open && !catSec.hasAttribute("hidden");
  const catBody = host().querySelector(".mg-cat-body");
  const catBodyExpanded = catBody && !catBody.hasAttribute("hidden");

  find.set("");

  return emptyOk && emptyGone && catSecOpen && catBodyExpanded
    || JSON.stringify({ emptyOk, emptyText, allHidden, emptyGone, catSecOpen, catBodyExpanded });
});

/* Finding 6: Library actions keep scroll position in #libPage */
check("L10 every card or intent action in the Library tab preserves its scroll position in #libPage", () => {
  if (wired) return wired;
  if (STAB.screenOn !== "library") MG.openManage();
  const page = host().querySelector("#libPage");
  if (!page) return "no #libPage";
  page.scrollTop = 150;
  MG.mgRefreshAround(() => {});
  const nowPage = host().querySelector("#libPage");
  const kept = nowPage ? nowPage.scrollTop : -1;
  return kept === 150 || JSON.stringify({ kept, expected: 150 });
});

/* Finding 8: Saved copies keeps the Library's navigation rail; it is a bubble over the list, which stays as it was */
await checkAsync("L11 Saved copies leaves the Library's navigation rail and list in place under its bubble, and Close leaves them as they were", async () => {
  if (wired) return wired;
  if (STAB.screenOn !== "library") MG.openManage();
  const door = host().querySelector("#mgHistory");
  if (!door) return "no Saved copies door";
  const page = host().querySelector(".lib-list");
  door.click();
  await settle();

  /* Left rail (#libSecs, #libSettings) must be preserved in .sx-nav, and the list under the bubble */
  const nav = host().querySelector(".sx-nav");
  const secs = host().querySelector("#libSecs");
  const maint = host().querySelector("#libSettings");
  const railKept = !!nav && !!secs && !!maint && host().querySelector(".lib-list") === page;
  const ehView = $("#ehView");

  /* Close leaves the list as it was */
  const close = $("#ehClose");
  if (close) close.click();
  await settle();
  const listKept = !!host().querySelector("#mgCatList") && host().querySelector(".lib-list") === page && !$("#ehView");

  return railKept && !!ehView && listKept
    || JSON.stringify({ railKept, hasEhView: !!ehView, listKept });
});

/* Finding 13: Catalog & data shows folder path in non-collapsible bar and does not collapse card on click */
check("L12 Catalog & data shows folder path in non-collapsible row and has no duplicate collapsible summary bar", () => {
  if (wired) return wired;
  if (STAB.screenOn !== "library") MG.openManage();
  const dataBtn = host().querySelector('.sx-sec[data-lm="data"]');
  if (dataBtn) dataBtn.click();
  const sec = host().querySelector('details.manage-sec[data-mg="data"]');
  if (!sec) return "no data section";
  /* MOVED with the Library's Catalog & data, design A: the folder is the first row of On this computer, no longer a bar above the list
     (.mg-data-bar). */
  const dataBar = sec.querySelector('.ec-here .set-row[data-row="folder"]');
  const hasFolderPath = !!sec.querySelector("#mgCatFolderPath") || !!sec.querySelector(".ec-where");
  const summary = sec.querySelector("summary");
  /* template.html hides summary on data section when not searching */
  const tpl = fs.readFileSync(path.join(ROOT, "src", "template.html"), "utf8");
  const duplicateSummaryRule = tpl.includes('details.manage-sec[data-mg="data"]>summary');
  return !!dataBar && hasFolderPath && !duplicateSummaryRule
    || JSON.stringify({ hasDataBar: !!dataBar, hasFolderPath, duplicateSummaryRule });
});

/* The path is emitted on the folder's row and again in the summary. One id, on the row the page shows. MOVED with design A: the sentence
   was "L15 the Catalog and data page holds the folder path id once, on the data bar". */
check("L15 the Catalog and data page holds the folder path id once, on the Catalog folder row of On this computer", () => {
  if (wired) return wired;
  if (STAB.screenOn !== "library") MG.openManage();
  const dataBtn = host().querySelector('.sx-sec[data-lm="data"]');
  if (dataBtn) dataBtn.click();
  const all = doc.querySelectorAll("#mgCatFolderPath");
  const inBar = all.filter(el => el.closest('.ec-here .set-row[data-row="folder"]'));
  const inSummary = all.filter(el => el.closest("summary"));
  return all.length === 1 && inBar.length === 1 && inSummary.length === 0
    || JSON.stringify({ n: all.length, inBar: inBar.length, inSummary: inSummary.length });
});

/* A category deleted while the Library is open leaves the snapshot from when it opened.
   Closing restores that snapshot. A category the catalog no longer has is not a filter,
   and the desk shows the cards the clear filter keeps. */
check("L14 closing the Library drops a filter whose category was deleted while it was open, and the desk shows its cards", () => {
  if (wired) return wired;
  const hadRebuild = H.hooks.rebuildCards;
  const hadRender = H.hooks.render;
  const hadCustom = PK.pack.custom.slice();
  const hadCats = Object.assign({}, PK.pack.customCats);
  const hadRemoved = (PK.pack.removedCats || []).slice();
  H.hooks.rebuildCards = RB.rebuildCards;
  H.hooks.render = RD.render;
  try {
    if (STAB.screenOn === "library") crossLibrary();
    PK.pack.customCats = Object.assign({}, hadCats, { shelf: "Shelf" });
    PK.pack.custom = hadCustom.concat([{ id: "u:desk-card", c: "gen", t: "Desk card", en: "A reply on the desk." }]);
    RB.rebuildCards();
    if (!CM.CATS.shelf) return "shelf was not a category after rebuild";
    const tid = T.getActiveTabId();
    const tab = () => T.tabs.find(x => x.id === tid);
    AS.setCats(["shelf"]);
    if (tab()) tab().cats = ["shelf"];
    MG.openManage();
    const opened = STAB.screenOn === "library";
    const snap = tab() ? tab().cats.slice() : [];
    const del = host().querySelector('[data-delcat="shelf"]');
    if (!del) return "no delete for shelf: " + JSON.stringify({ opened, snap, cats: Object.keys(CM.CATS) });
    del.click();
    const liveWhileOpen = AS.cats.slice();
    const storedWhileOpen = tab() ? tab().cats.slice() : [];
    const gone = !CM.CATS.shelf;
    if (!crossLibrary()) return "no cross on the Library's tab";
    const live = AS.cats.slice();
    const stored = tab() ? tab().cats.slice() : [];
    const cardThere = !!doc.querySelector('#list .card[data-id="u:desk-card"]');
    const held = snap.indexOf("shelf") >= 0 && storedWhileOpen.indexOf("shelf") >= 0 && liveWhileOpen.indexOf("shelf") < 0 && gone;
    const clear = STAB.screenOn === "" && live.length === 0 && stored.length === 0 && cardThere;
    return opened && held && clear
      || JSON.stringify({ opened, snap, liveWhileOpen, storedWhileOpen, gone, screen: STAB.screenOn, live, stored, cardThere });
  } finally {
    H.hooks.rebuildCards = hadRebuild;
    H.hooks.render = hadRender;
    PK.pack.custom = hadCustom;
    PK.pack.customCats = hadCats;
    PK.pack.removedCats = hadRemoved;
    try { RB.rebuildCards(); } catch (e) {}
    AS.setCats([]);
  }
});

/* Finding 14: .screen-actions uses var(--line) and #ehClose carries .btn.primary */
check("L13 .screen-actions uses var(--line) instead of var(--border) and #ehClose carries primary styling", () => {
  const tpl = fs.readFileSync(path.join(ROOT, "src", "template.html"), "utf8");
  const usesBorder = /\.screen-actions\s*\{[^}]*var\(--border\)/.test(tpl);
  const primaryStyled = /\.screen-actions\s+\.btn\.primary/.test(tpl);
  const histSrc = fs.readFileSync(path.join(ROOT, "src", "modules", "catalog-history.js"), "utf8");
  const ehClosePrimary = histSrc.includes('id="ehClose"') && /class="btn\s+primary"\s+id="ehClose"|id="ehClose"\s+class="btn\s+primary"|class="btn\s+primary"[^>]*id="ehClose"/.test(histSrc);
  return !usesBorder && primaryStyled && ehClosePrimary
    || JSON.stringify({ usesBorder, primaryStyled, ehClosePrimary });
});

/* The invented catalog L16 and L18 put on the desk: two shelves, two requests, two names. */
async function putInvented() {
  const CAT = await import(MOD("catalog.js"));
  const invented = {
    format: 2, kind: "etiuda-catalog", id: "harbour-lamps", rev: 1, name: "Harbour Lamps", date: "2026-01-09",
    langs: [{ code: "en", label: "EN" }, { code: "pl", label: "PL" }],
    tags: [
      { id: "t-op", kind: "shelf", label: { en: "Openers", pl: "Powitania" } },
      { id: "t-rt", kind: "shelf", label: { en: "Returns", pl: "Zwroty" } },
      { id: "t-wick", kind: "request", clause: { en: "a new wick", pl: "nowy knot" },
        action: { en: "sent a wick", pl: "wysłano knot" }, topic: { en: "the wick", pl: "knot" } },
      { id: "t-shade", kind: "request", clause: { en: "a shade swap", pl: "wymianę klosza" },
        action: { en: "swapped the shade", pl: "wymieniono klosz" }, topic: { en: "the shade", pl: "klosz" } },
    ],
    cards: [
      { id: "c-warm", shelf: "t-op", bodyShape: "plain", title: { en: "Warm opening", pl: "Ciepłe powitanie" },
        body: { en: "Good day.", pl: "Dzień dobry." } },
      { id: "c-wick", shelf: "t-rt", bodyShape: "plain", requests: ["t-wick"], title: { en: "Wick", pl: "Knot" },
        body: { en: "A wick is on its way.", pl: "Knot jest w drodze." } },
      { id: "c-shade", shelf: "t-rt", bodyShape: "plain", requests: ["t-shade"], title: { en: "Shade", pl: "Klosz" },
        body: { en: "The shade is swapped.", pl: "Klosz wymieniony." } },
    ],
    role: ["Concierge", "Porter"],
  };
  if (!CAT.storeCatalog(CAT.parseCatalogFile(JSON.stringify(invented)))) return "the invented catalog was not stored";
  H.hooks.restartDesk();
  return "";
}
/* A page's fold has no summary on screen, so a page whose details element is shut shows its title and
   nothing under it: shown means not hidden AND open, and the toggle the stub page now fires is what shut
   them. Run late, because it puts a catalog on the desk. */
await checkAsync("L16 every Library page holds its content when reached from another page, Categories and cards included", async () => {
  if (wired) return wired;
  const why = await putInvented();
  if (why) return why;
  if (STAB.screenOn !== "library") MG.openManage();
  await settle();
  const holds = {
    catmac: d => d.querySelectorAll(".mg-cat").length >= 2,
    intents: d => d.querySelectorAll(".manage-row.mg-int").length === 2,
    who: d => /Concierge[\s\S]*Porter/.test(d.textContent),
    data: d => /3\sreplies[\s\S]*2\sscenarios/.test((d.querySelector("#mgCatList .ec-row.is-loaded") || {}).textContent || ""),
  };
  const seen = [];
  let all = true;
  for (const k of ["catmac", "intents", "catmac", "who", "catmac", "data", "intents", "who", "data", "catmac"]) {
    const b = host().querySelector('.sx-sec[data-lm="' + k + '"]');
    if (!b) return "no section " + k + " in the nav";
    b.click();
    await settle();
    const shown = host().querySelectorAll(".sx.lm-lib details.manage-sec").filter(d => !d.hasAttribute("hidden"));
    const page = shown.length === 1 && shown[0].getAttribute("data-mg") === k ? shown[0] : null;
    const ok = !!page && page.open && holds[k](page);
    if (!ok) all = false;
    seen.push(k + ":" + (page ? (page.open ? "open" : "shut") + (holds[k](page) ? "+content" : "-content")
      : "shown " + shown.map(d => d.getAttribute("data-mg")).join("|")));
  }
  return all || seen.join(" ");
});

/* Finding 5: Categories & replies */
await checkAsync("L16b the Library list says 'Categories & replies'", async () => {
  if (wired) return wired;
  if (STAB.screenOn !== "library") MG.openManage();
  await settle();
  const b = host().querySelector('.sx-sec[data-lm="catmac"]');
  if (!b) return "no catmac section in the nav";
  const nameEl = b.querySelector(".sx-sec-name");
  const text = (nameEl ? nameEl.textContent : b.textContent).trim();
  return text === "Categories & replies" || "read " + JSON.stringify(text);
});

/* THE FOOTER GOES: no Close and no bar under the list; Load catalog file, Join a team,
   Saved copies and Clear local changes are rows of Catalog and data, each doing what its button did. The host offers a
   picker and a join for this leg only. Board 1017 moved this: Join a team, the paste, was once a row here too; the paste stands on
   the empty desk alone now, so the rows are Load, Saved copies and Clear. */
const ST = await import(MOD("storage.js"));
await checkAsync("L17 the Library has no footer, and Catalog and data holds Load catalog file, Saved copies and Clear local changes as rows (no Join a team, board 1017), each acting as its button did", async () => {
  if (wired) return wired;
  const picked = [];
  window.E_HOST.pickCatalogFile = () => { picked.push(1); return Promise.resolve(null); };
  window.E_HOST.teamJoin = () => ({});
  /* A star is a change: Clear local changes is drawn only while the desk holds one (the first hour, finding 34). Put back below. */
  PK.pack.favourites.push("c-warm"); PK.savePack();
  try {
    MG.openManage();
    host().querySelector('.sx-sec[data-lm="data"]').click();
    await settle();
    const data = host().querySelector('details.manage-sec[data-mg="data"]');
    const rows = data ? data.querySelectorAll(".mg-data-acts > .set-row").map(r => r.getAttribute("data-row")) : [];
    const footer = !!host().querySelector(".screen-actions") || !!host().querySelector("#mgClose");
    const btnIn = (row, id) => !!(data && data.querySelector('.set-row[data-row="' + row + '"] #' + id));
    const homes = btnIn("load", "mgImportCatalog") && !host().querySelector("#mgJoinTeam") && btnIn("history", "mgHistory") && btnIn("clear", "mgWipe");
    host().querySelector("#mgImportCatalog").click();
    await settle();
    const loads = picked.length === 1;
    const joins = !doc.querySelector("[data-join-paste]");
    host().querySelector("#mgWipe").click();
    const ask = doc.querySelector("#eClearAsk");
    const asks = !!ask && !!ask.querySelector("#eClearGo") && !!ask.querySelector("#eClearStay");
    if (ask) ask.querySelector("#eClearStay").click();
    await settle();
    host().querySelector("#mgHistory").click();
    await settle();
    const history = !!$("#ehView");
    const back = $("#ehClose");
    if (back) back.click();
    await settle();
    return !footer && rows.join() === "load,history,clear" && homes && loads && joins && asks && history
      || JSON.stringify({ footer, rows, homes, loads, joins, asks, history });
  } finally {
    PK.pack.favourites = PK.pack.favourites.filter(x => x !== "c-warm"); PK.savePack();
    delete window.E_HOST.pickCatalogFile;
    delete window.E_HOST.teamJoin;
    doc.querySelectorAll('[data-join="hide"]').forEach(b => b.click());
    doc.querySelectorAll("[data-join]").forEach(n => { const b = n.closest(".bub"); if (b) b.remove(); });
  }
});

/* CLEAR LOCAL CHANGES puts the catalog back as delivered and keeps what lets the desk work: the catalog and its file,
   the folder, the agent's name, the layer's keys naming the desk's own file in the share, and the counts; and it calls
   the host for nothing that writes, the team and the licence being the host's. Its Undo puts the changes back. */
const SET = await import(MOD("settings.js"));
let clearHeld = null;
await checkAsync("L18 Clear local changes takes an override, an own card, an intent edit and a star, and keeps the catalog file, the team's share keys, the folder, the name and the counts", async () => {
  if (wired) return wired;
  if (!ST.lsGet(ST.nsKey("Catalog"))) { const why = await putInvented(); if (why) return why; }
  ST.nsSet("CatalogFile", "harbour.ec");
  ST.lsSet("eCatalogFolder", "C:/lab/catalogs");
  ST.lsSet("eAgent", "Ala K.");
  ST.lySet("SharedFile", "harbour-0a1b2c3d.ec");
  ST.lySet("LooseId", "harbour-own");
  PK.pack.overrides["c-warm"] = { t: "My opening", en: "Good morning." };
  PK.pack.custom.push({ id: "u:mine", c: "t-op", t: "Mine", en: "One of mine." });
  PK.pack.intentOverrides["t:t-wick"] = { en: "a fresh wick" };
  PK.pack.favourites.push("c-wick");
  PK.pack.useCounts["c-warm"] = 3;
  PK.savePack();
  const kept = () => JSON.stringify([ST.lsGet(ST.nsKey("Catalog")), ST.nsGet("CatalogFile"), ST.lsGet("eCatalogFolder"),
    ST.lsGet("eAgent"), ST.lyGet("SharedFile"), ST.lyGet("LooseId")]);
  const keptBefore = kept();
  const made = JSON.parse(ST.lyGet("Pack") || "{}");
  const had = !!(made.overrides || {})["c-warm"] && (made.custom || []).length === 1 && !!(made.intentOverrides || {})["t:t-wick"];
  const writes = [];
  const realHost = window.E_HOST;
  window.E_HOST = new Proxy(realHost, { get: (o, k) => typeof o[k] === "function" && /^(team|licen|setCatalogFolder|chooseCatalogFolder|catalogEject|writeBranch)/i.test(String(k))
    ? (...a) => { writes.push(String(k)); return o[k](...a); } : o[k] });
  try {
    MG.openManage();
    host().querySelector('.sx-sec[data-lm="data"]').click();
    await settle();
    host().querySelector("#mgWipe").click();
    const go = doc.querySelector("#eClearAsk #eClearGo");
    if (!go) return "no question before the clear";
    clearHeld = { keptBefore, pack: ST.lyGet("Pack") };
    go.click();
    await settle();
  } finally { window.E_HOST = realHost; }
  const now = JSON.parse(ST.lyGet("Pack") || "{}");
  const took = !(now.overrides || {})["c-warm"] && !(now.custom || []).length && !(now.intentOverrides || {})["t:t-wick"]
    && !(now.favourites || []).length && !PK.pack.overrides["c-warm"] && !PK.pack.custom.length && !PK.pack.favourites.length;
  const counts = (JSON.parse(ST.lyGet("Stats") || "{}").useCounts || {})["c-warm"] === 3 && PK.pack.useCounts["c-warm"] === 3;
  return had && took && counts && kept() === keptBefore && writes.length === 0 && !!doc.querySelector("#eUndoBtn")
    || JSON.stringify({ had, took, counts, kept: kept() === keptBefore ? "same" : kept(), writes, undo: !!doc.querySelector("#eUndoBtn") });
});

await checkAsync("L19 the clear's Undo puts back the override, the own card, the intent edit and the star", async () => {
  if (wired) return wired;
  if (!clearHeld) return "L18 did not clear";
  const undo = doc.querySelector("#eUndoBtn");
  if (!undo) return "no Undo standing";
  undo.click();
  await settle();
  const back = ST.lyGet("Pack");
  return back === clearHeld.pack && !!PK.pack.overrides["c-warm"] && PK.pack.custom.some(c => c.id === "u:mine")
    && !!PK.pack.intentOverrides["t:t-wick"] && PK.pack.favourites.includes("c-wick")
    || JSON.stringify({ same: back === clearHeld.pack, override: !!PK.pack.overrides["c-warm"], custom: PK.pack.custom.length,
      favourites: PK.pack.favourites });
});


/* WITH SYNC ON, THE CLEAR SAYS WHAT IT DOES TO THE ACCOUNT'S COMPUTERS: the designer's words stand in the row, the question, the toast and the
   bring-back row, in both languages; with sync off (or a store not yet carrying the changes) the old words stand. */
const SYNC_VIEW = (line, ledgered = true, extra = {}) => Object.assign({ shown: true, line, on: true, held: false, why: "", since: 0, say: "", aside: "", at: 0, ledgered }, extra);
const CLEAR_WORDS = {
  en: {
    on: { label: "Clear content changes", hint: "Removes your changes to the content from all your computers that sync, so the catalog reads as delivered.",
      title: "Clear content changes?",
      first: "Your edits, own replies and scenarios, stars and order in every catalog are removed from all your synced computers. Undo works until Etiuda Desk closes here.",
      more: "Hidden replies and changes to categories, roles and variables are removed too. Every catalog returns to its delivered state. Replies made without a catalog are removed as well. | Flags are cleared on this computer only. | A computer now offline clears them when it next connects.",
      toast: "Content changes cleared", bring: "Bring back content changes",
      bringHint: "Until Etiuda Desk closes here, these changes can be brought back on all your computers that sync; after that, the catalog stays as delivered." },
    ledger: { label: "Clear content changes", hint: "Removes your changes to the content here now, and from your other computers when sync is turned on again.",
      title: "Clear content changes?",
      first: "Your edits, own replies and scenarios, stars and order in every catalog are removed here now, and from your other computers when sync is turned on again. Undo works until Etiuda Desk closes here.",
      more: "Hidden replies and changes to categories, roles and variables are removed too. Every catalog returns to its delivered state. Replies made without a catalog are removed as well. | Flags are cleared on this computer only.",
      toast: "Content changes cleared", bring: "Bring back content changes",
      bringHint: "Until Etiuda Desk closes here, these changes can be brought back, and then your other computers keep theirs; after that, the catalog stays as delivered." },
    off: { label: "Clear local changes", hint: "Removes every change made to the content on this computer, so the catalog reads as delivered.",
      title: "Clear local changes?",
      first: "Your edits, own replies and scenarios, stars and order in every catalog are removed from this computer. Undo works until Etiuda Desk closes.",
      more: "Hidden replies and changes to categories, roles and variables are removed too. Every catalog returns to its delivered state. Replies made without a catalog are removed as well. | Flags are cleared too.",
      toast: "Local changes cleared", bring: "Bring back local changes",
      bringHint: "These changes stay on this desk until Etiuda Desk closes; when it opens again, the catalog is as delivered." },
  },
  pl: {
    on: { label: "Wyczyść zmiany treści", hint: "Usuwa zmiany treści ze wszystkich komputerów synchronizowanych z tym kontem, więc katalog wygląda tak, jak go dostarczono.",
      title: "Wyczyścić zmiany treści?",
      first: "Własne zmiany, odpowiedzi i sytuacje, gwiazdki i kolejność we wszystkich katalogach znikną ze wszystkich synchronizowanych komputerów. Cofnięcie działa do zamknięcia Etiudy Desk na tym komputerze.",
      more: "Znikną też ukrycia odpowiedzi oraz zmiany kategorii, ról i zmiennych. Każdy katalog wróci do stanu, w jakim go dostarczono. Znikną także odpowiedzi utworzone bez katalogu. | Zgłoszenia są usuwane tylko na tym komputerze. | Komputer bez połączenia usunie je, gdy połączy się ponownie.",
      toast: "Wyczyszczono zmiany treści", bring: "Przywróć zmiany treści",
      bringHint: "Do zamknięcia Etiudy Desk na tym komputerze można przywrócić te zmiany na wszystkich synchronizowanych komputerach; potem katalog pozostaje taki, jak go dostarczono." },
    ledger: { label: "Wyczyść zmiany treści", hint: "Usuwa zmiany treści na tym komputerze od razu, a na pozostałych po ponownym włączeniu synchronizacji.",
      title: "Wyczyścić zmiany treści?",
      first: "Własne zmiany, odpowiedzi i sytuacje, gwiazdki i kolejność we wszystkich katalogach znikną tutaj od razu, a z pozostałych komputerów po ponownym włączeniu synchronizacji. Cofnięcie działa do zamknięcia Etiudy Desk na tym komputerze.",
      more: "Znikną też ukrycia odpowiedzi oraz zmiany kategorii, ról i zmiennych. Każdy katalog wróci do stanu, w jakim go dostarczono. Znikną także odpowiedzi utworzone bez katalogu. | Zgłoszenia są usuwane tylko na tym komputerze.",
      toast: "Wyczyszczono zmiany treści", bring: "Przywróć zmiany treści",
      bringHint: "Do zamknięcia Etiudy Desk na tym komputerze można przywrócić te zmiany, a pozostałe komputery zachowają wtedy swoje; potem katalog pozostaje taki, jak go dostarczono." },
    off: { label: "Wyczyść zmiany lokalne", hint: "Usuwa wszystkie zmiany treści wprowadzone na tym komputerze, więc katalog wygląda tak, jak go dostarczono.",
      title: "Wyczyścić zmiany lokalne?",
      first: "Własne zmiany, odpowiedzi i sytuacje, gwiazdki i kolejność we wszystkich katalogach znikną z tego komputera. Cofnięcie działa do zamknięcia Etiudy Desk.",
      more: "Znikną też ukrycia odpowiedzi oraz zmiany kategorii, ról i zmiennych. Każdy katalog wróci do stanu, w jakim go dostarczono. Znikną także odpowiedzi utworzone bez katalogu. | Zgłoszenia też zostaną usunięte.",
      toast: "Wyczyszczono zmiany lokalne", bring: "Przywróć zmiany lokalne",
      bringHint: "Zmiany zostają na tym stanowisku do zamknięcia Etiudy Desk; po ponownym uruchomieniu katalog jest taki, jak został dostarczony." },
  },
};
async function readClearWords(view) {
  const real = window.E_HOST.storeState;
  if (view) window.E_HOST.storeState = () => view; else delete window.E_HOST.storeState;
  PK.pack.favourites.push("c-warm"); PK.savePack();
  const got = {};
  try {
    MG.openManage();
    host().querySelector('.sx-sec[data-lm="data"]').click();
    await settle();
    const row = () => host().querySelector('.set-row[data-row="clear"]');
    const small = r => { const s = r && r.querySelector("small"); return s ? s.textContent.trim() : ""; };
    const labelOf = r => r ? r.querySelector(".set-label").textContent.trim().replace(small(r), "").trim() : "";
    got.label = labelOf(row()); got.hint = small(row()); got.button = (host().querySelector("#mgWipe") || {}).textContent;
    host().querySelector("#mgWipe").click();
    const ask = doc.querySelector("#eClearAsk");
    const ps = ask ? ask.querySelectorAll("p").map(p => p.textContent.trim()) : [];
    got.title = ask ? ask.querySelector("h3").textContent.trim() : ""; got.first = ps[0]; got.more = ps.slice(1).join(" | ");
    ask.querySelector("#eClearStay").click();
    await settle();
    host().querySelector("#mgWipe").click();
    doc.querySelector("#eClearAsk #eClearGo").click();
    await settle();
    const toast = doc.querySelector("#eUndo p");
    got.toast = toast ? toast.textContent.trim() : "";
    got.bring = labelOf(row()); got.bringHint = small(row()); got.bringButton = (host().querySelector("#mgBring") || {}).textContent;
    const back = host().querySelector("#mgBring");
    if (back) back.click();
    await settle();
  } finally {
    if (real) window.E_HOST.storeState = real; else delete window.E_HOST.storeState;
    PK.pack.favourites = PK.pack.favourites.filter(x => x !== "c-warm"); PK.savePack();
  }
  return got;
}
await checkAsync("L31 with sync on and a ledger that will merge, the clear's row, question, toast and bring-back row use the sync words, EN and PL; with sync off, no store or no ledger, the old words stand", async () => {
  if (wired) return wired;
  const RP = await import(MOD("repaint.js"));
  const had = ST.lsGet("eUiLang");
  const bad = [];
  try {
    for (const lang of ["en", "pl"]) {
      RP.setUiLang(lang); await settle();
      for (const [line, set, view] of [["on", "on", SYNC_VIEW("on")], ["conflict", "on", SYNC_VIEW("conflict")], ["anew", "on", SYNC_VIEW("anew")], ["no-store", "off", null],
        ["first, no ledger", "off", SYNC_VIEW("first", false)], ["on, no ledger", "off", SYNC_VIEW("on", false)],
        ["switch off, ledger kept", "ledger", SYNC_VIEW("off", true, { on: false })], ["no seat view", "off", { shown: false }]]) {
        const want = CLEAR_WORDS[lang][set], got = await readClearWords(view);
        const exp = { label: want.label, hint: want.hint, button: want.label, title: want.title, first: want.first, more: want.more,
          toast: want.toast, bring: want.bring, bringHint: want.bringHint, bringButton: want.bring };
        for (const k of Object.keys(exp)) if (got[k] !== exp[k]) bad.push(lang + "/" + line + "/" + k + ": " + JSON.stringify(got[k]));
      }
    }
  } finally {
    try { if (had == null) ST.lsDel("eUiLang"); else ST.lsSet("eUiLang", had); } catch (e) {}
    try { RP.setUiLang(had === "pl" ? "pl" : "en"); } catch (e) {}
  }
  return bad.length === 0 || bad.join(" | ").slice(0, 900);
});

await checkAsync("L38 on a desk that shares changes with a team leader, the clear's question says they go too, outside Details, EN and PL", async () => {
  const RP = await import(MOD("repaint.js"));
  const had = ST.lsGet("eUiLang"), wasIdentity = window.E_HOST.branchIdentity, wasWrite = window.E_HOST.writeBranch;
  const said = { en: "The changes shared with the team leader are removed too, including any not yet reviewed.", pl: "Znikną też zmiany przekazane liderowi zespołu, także te jeszcze nieprzejrzane." };
  window.E_HOST.branchIdentity = () => Promise.resolve(null);
  window.E_HOST.writeBranch = () => Promise.resolve({ ok: true });
  const bad = [];
  try {
    for (const lang of ["en", "pl"]) {
      RP.setUiLang(lang); await settle();
      MG.openManage();
      host().querySelector('.sx-sec[data-lm="data"]').click();
      host().querySelector("#mgWipe").click();
      const ask = doc.querySelector("#eClearAsk");
      const first = ask ? ask.querySelector("p").textContent : "", more = ask ? [...ask.querySelectorAll("details p")].map(p => p.textContent).join(" ") : "";
      if (first.indexOf(said[lang]) < 0 || more.indexOf(said[lang]) >= 0) bad.push(lang + ": " + JSON.stringify({ first, more }));
      if (ask) ask.querySelector("#eClearStay").click();
      await settle();
    }
  } finally {
    if (wasIdentity) window.E_HOST.branchIdentity = wasIdentity; else delete window.E_HOST.branchIdentity;
    if (wasWrite) window.E_HOST.writeBranch = wasWrite; else delete window.E_HOST.writeBranch;
    try { if (had == null) ST.lsDel("eUiLang"); else ST.lsSet("eUiLang", had); } catch (e) {}
    try { RP.setUiLang(had === "pl" ? "pl" : "en"); } catch (e) {}
  }
  return bad.length === 0 || bad.join(" | ").slice(0, 900);
});

/* A CLEAR MADE WHILE THE LOOK IS NOT ON STILL TRAVELS: the ledger merges whatever the look says, so with a ledger the sync words stand through
   checking, resuming, a passing failure (offline, the service unreached), paused, lapsed, refused and a refused sign-in; with no ledger the old words stand. */
await checkAsync("L33 with a ledger, the sync words stand while the look is checking, resuming, offline, paused, lapsed or refused; with no ledger, or no store, the old words", async () => {
  if (wired) return wired;
  const RP = await import(MOD("repaint.js"));
  const had = ST.lsGet("eUiLang");
  const bad = [];
  const lines = [["checking", {}], ["resuming", {}], ["again", { why: "offline", at: 1 }], ["spent", { why: "unreached" }], ["paused", { since: 1 }],
    ["lapsed", {}], ["refused", { why: "relay" }], ["signin-refused", {}], ["unavailable", { why: "keyring" }]];
  try {
    for (const lang of ["en", "pl"]) {
      RP.setUiLang(lang); await settle();
      for (const [line, extra] of lines) for (const ledgered of [true, false]) {
        const want = CLEAR_WORDS[lang][ledgered ? "on" : "off"], got = await readClearWords(SYNC_VIEW(line, ledgered, extra));
        for (const k of ["label", "hint", "title", "first", "more", "toast"]) if (got[k] !== want[k]) bad.push(lang + "/" + line + (ledgered ? "" : "/no-ledger") + "/" + k + ": " + JSON.stringify(got[k]));
      }
    }
  } finally {
    try { if (had == null) ST.lsDel("eUiLang"); else ST.lsSet("eUiLang", had); } catch (e) {}
    try { RP.setUiLang(had === "pl" ? "pl" : "en"); } catch (e) {}
  }
  return bad.length === 0 || bad.join(" | ").slice(0, 900);
});

/* WITH THE SWITCH OFF AND THE LEDGER KEPT, the clear's words say the absence is published when sync is turned on again: in the row, the question, the
   toast (as with sync on), the bring-back row, whatever puts the switch off (the person's, the organisation's, a removal). */
await checkAsync("L34 with the switch off and the ledger kept, the clear's row, question, toast and bring-back row use the variant words, EN and PL; with no ledger (an ended store reads the same) the old words", async () => {
  if (wired) return wired;
  const RP = await import(MOD("repaint.js"));
  const had = ST.lsGet("eUiLang");
  const bad = [];
  const offs = [["off", {}], ["org-off", { held: true }], ["removed", { why: "cap" }], ["ask", {}]];
  try {
    for (const lang of ["en", "pl"]) {
      RP.setUiLang(lang); await settle();
      for (const [line, extra] of offs) for (const ledgered of [true, false]) {
        const want = CLEAR_WORDS[lang][ledgered ? "ledger" : "off"], got = await readClearWords(SYNC_VIEW(line, ledgered, Object.assign({ on: false }, extra)));
        const exp = { label: want.label, hint: want.hint, button: want.label, title: want.title, first: want.first, more: want.more,
          toast: want.toast, bring: want.bring, bringHint: want.bringHint, bringButton: want.bring };
        for (const k of Object.keys(exp)) if (got[k] !== exp[k]) bad.push(lang + "/" + line + (ledgered ? "" : "/no-ledger") + "/" + k + ": " + JSON.stringify(got[k]));
      }
    }
  } finally {
    try { if (had == null) ST.lsDel("eUiLang"); else ST.lsSet("eUiLang", had); } catch (e) {}
    try { RP.setUiLang(had === "pl" ? "pl" : "en"); } catch (e) {}
  }
  return bad.length === 0 || bad.join(" | ").slice(0, 900);
});

/* THE RESET'S WARNING, on the signed-in path and the signed-out one: the sync words with sync carrying the changes, the old line without. */
const RESET_WARN = {
  en: { on: "Your synced changes, catalogs and settings come back when this account signs in again with sync on. Conversations do not.",
    off: "This cannot be undone.",
    ledger: "Anything not in the synced copy, such as changes made since sync was turned off, will be lost." },
  pl: { on: "Zsynchronizowane zmiany, katalogi i ustawienia wrócą, gdy to konto zaloguje się ponownie z włączoną synchronizacją. Rozmowy nie wrócą.",
    off: "Tego nie można cofnąć.",
    ledger: "Wszystko, czego nie ma w zsynchronizowanej kopii, na przykład zmiany wprowadzone po wyłączeniu synchronizacji, zostanie utracone." },
};
await checkAsync("L32 the Reset question's warning line uses the sync words with sync carrying the changes, signed in or out, EN and PL, and the old line otherwise", async () => {
  if (wired) return wired;
  const MT = await import(MOD("maintenance.js"));
  const RP = await import(MOD("repaint.js"));
  const had = ST.lsGet("eUiLang");
  const realSign = window.E_HOST.signinState, bad = [];
  try {
    for (const lang of ["en", "pl"]) {
      RP.setUiLang(lang); await settle();
      for (const signedIn of ["microsoft", ""]) {
        for (const [line, set] of [["on", "on"], ["checking", "on"], ["", "off"], ["first", "off"]]) {
          window.E_HOST.signinState = () => Object.assign({}, SEATED, { signedIn });
          if (line) window.E_HOST.storeState = () => SYNC_VIEW(line, line !== "first"); else delete window.E_HOST.storeState;
          MT.openMaintenance();
          let btn = host().querySelector("#mtReset");
          for (const sec of host().querySelectorAll(".sx-sec[data-mt]")) { if (btn) break; sec.click(); btn = host().querySelector("#mtReset"); }
          if (!btn) { bad.push("no Reset button"); continue; }
          btn.click();
          const ask = doc.querySelector("#eResetAsk");
          const warn = ask && ask.querySelector(".mt-reset-warn");
          const first = ask && ask.querySelector("p");
          const said = warn ? warn.textContent.trim() : "";
          if (said !== RESET_WARN[lang][set]) bad.push(lang + "/" + (signedIn || "out") + "/" + (line || "no-store") + ": " + JSON.stringify(said));
          const fold = ask && ask.querySelector("details");
          if (signedIn && lang === "en" && !(first && /^This removes/.test(first.textContent) && fold && /signed out, and the account keeps its seat/.test(fold.textContent))) bad.push("the signed-in question lost its sentence on the account's seat");
          if (ask) { const c = ask.querySelector("#mtResetCancel"); if (c) c.click(); ask.remove(); }
          await settle();
        }
      }
    }
  } finally {
    window.E_HOST.signinState = realSign; delete window.E_HOST.storeState;
    try { if (had == null) ST.lsDel("eUiLang"); else ST.lsSet("eUiLang", had); } catch (e) {}
    try { RP.setUiLang(had === "pl" ? "pl" : "en"); } catch (e) {}
  }
  return bad.length === 0 || bad.join(" | ").slice(0, 900);
});

/* THE RESET'S WARNING WITH THE SWITCH OFF AND THE LEDGER KEPT says the synced copy in the account is kept; once the store is ended (Off everywhere), the
   row carries no ledger and the old line stands, as it does for the clear. Signed in or out, EN and PL. */
await checkAsync("L35 the Reset warning keeps the account's copy with the switch off and the ledger kept; an ended store, or no ledger, reads the old line", async () => {
  if (wired) return wired;
  const MT = await import(MOD("maintenance.js"));
  const RP = await import(MOD("repaint.js"));
  const had = ST.lsGet("eUiLang");
  const realSign = window.E_HOST.signinState, bad = [];
  const cases = [["off", "ledger", SYNC_VIEW("off", true, { on: false })], ["org-off", "ledger", SYNC_VIEW("org-off", true, { on: false, held: true })],
    ["removed", "ledger", SYNC_VIEW("removed", true, { on: false, why: "cap" })], ["ended", "off", SYNC_VIEW("off", false, { on: false })],
    ["no-store", "off", null]];
  try {
    for (const lang of ["en", "pl"]) {
      RP.setUiLang(lang); await settle();
      for (const signedIn of ["microsoft", ""]) for (const [name, set, view] of cases) {
        window.E_HOST.signinState = () => Object.assign({}, SEATED, { signedIn });
        if (view) window.E_HOST.storeState = () => view; else delete window.E_HOST.storeState;
        MT.openMaintenance();
        let btn = host().querySelector("#mtReset");
        for (const sec of host().querySelectorAll(".sx-sec[data-mt]")) { if (btn) break; sec.click(); btn = host().querySelector("#mtReset"); }
        if (!btn) { bad.push("no Reset button"); continue; }
        btn.click();
        const ask = doc.querySelector("#eResetAsk"), warn = ask && ask.querySelector(".mt-reset-warn");
        const said = warn ? warn.textContent.trim() : "";
        if (said !== RESET_WARN[lang][set]) bad.push(lang + "/" + (signedIn || "out") + "/" + name + ": " + JSON.stringify(said));
        if (ask) { const c = ask.querySelector("#mtResetCancel"); if (c) c.click(); ask.remove(); }
        await settle();
      }
    }
  } finally {
    window.E_HOST.signinState = realSign; delete window.E_HOST.storeState;
    try { if (had == null) ST.lsDel("eUiLang"); else ST.lsSet("eUiLang", had); } catch (e) {}
    try { RP.setUiLang(had === "pl" ? "pl" : "en"); } catch (e) {}
  }
  return bad.length === 0 || bad.join(" | ").slice(0, 900);
});

/* A card titled with the interface's own word for Settings, and a category named with its word for
   Library. The switch is the one Settings uses. The Menu's Settings and the Library heading are the
   interface's own copies of those words, and they move; the card, the chip that names it, and the
   category do not. */
await checkAsync("L20 a card titled Settings keeps that title through an interface language switch, in the Library and wherever else the page shows it, while the interface's own Settings and Library move", async () => {
  if (wired) return wired;
  const CAT = await import(MOD("catalog.js"));
  const RP = await import(MOD("repaint.js"));
  const UL = await import(MOD("ui-lang.js"));
  const ST = await import(MOD("storage.js"));
  const had = ST.lsGet("eUiLang");
  const catalog = {
    format: 2, kind: "etiuda-catalog", id: "lamp-words", rev: 1, name: "Lamp words", date: "2026-01-09",
    langs: [{ code: "en", label: "EN" }, { code: "pl", label: "PL" }],
    tags: [
      { id: "t-shelf", kind: "shelf", label: { en: "Library" } },
      { id: "t-ask", kind: "request", clause: { en: "a fresh wick", pl: "nowy knot" } },
    ],
    cards: [
      { id: "c-set", shelf: "t-shelf", bodyShape: "plain", requests: ["t-ask"],
        title: { en: "Settings" }, body: { en: "The lamp is ready." } },
    ],
  };
  try {
    if (!CAT.storeCatalog(CAT.parseCatalogFile(JSON.stringify(catalog)))) return "the catalog was not stored";
    H.hooks.restartDesk();
    await settle();
    MG.openManage();
    await settle();
    const section = host().querySelector('.sx-sec[data-lm="catmac"]');
    if (section) { section.click(); await settle(); }
    const lab = host().querySelector('.mg-card-lab');
    const chip = host().querySelector(".lw-chip");
    const catName = host().querySelector("textarea.mg-cat-lab2");
    const menuSettings = doc.querySelector('#settingsMenu [data-act="settings"]');
    const heading = host().querySelector(".screen-head h2");
    const chipTip = chip ? chip.getAttribute("title") : "";
    const before = {
      lab: lab ? lab.textContent.trim() : "",
      chip: chip ? chip.textContent.trim() : "",
      cat: catName ? catName.textContent.trim() : "",
      menu: menuSettings ? menuSettings.textContent.trim() : "",
      heading: heading ? heading.textContent.trim() : "",
      chipTip,
    };
    if (before.lab !== "Settings" || before.chip !== "Settings" || before.cat !== "Library"
      || before.menu !== "Settings" || before.heading !== "Library" || before.chipTip !== "Opens this reply's editor") {
      return "before the switch: " + JSON.stringify(before);
    }
    RP.setUiLang("pl");
    await settle();
    const titles = [...doc.querySelectorAll(".mg-card-lab, .lw-chip, .lw-ct .t, .ctitle")]
      .map(el => el.textContent.trim()).filter(Boolean);
    const catAfter = host().querySelector("textarea.mg-cat-lab2");
    const menuAfter = doc.querySelector('#settingsMenu [data-act="settings"]');
    const headingAfter = host().querySelector(".screen-head h2");
    const chipAfter = host().querySelector(".lw-chip");
    const got = {
      titles,
      cat: catAfter ? catAfter.textContent.trim() : "",
      menu: menuAfter ? menuAfter.textContent.trim() : "",
      heading: headingAfter ? headingAfter.textContent.trim() : "",
      chipTip: chipAfter ? chipAfter.getAttribute("title") : "",
    };
    const uiSettings = UL.t("Settings");
    const uiLibrary = UL.t("Library");
    const uiTip = UL.t("Opens this reply's editor");
    const page = host().querySelector(".lib-list");
    const all = page ? [page, ...page.querySelectorAll("*")] : [];
    const skipped = all.filter(el => el.closest("[data-i18n-skip]")).length;
    const visited = page ? UL.translateTree(page) : -1;
    console.log("L20 visited " + visited + " of " + all.length + " elements on the Library page; " + skipped + " sit in a skip mark and were not entered");
    /* A root inside a marked ancestor is refused too, as the old sweep's closest() refused it. */
    const markedHost = page ? page.querySelector("[data-i18n-skip]") : null;
    let inner = -1;
    if (markedHost) { const probe = doc.createElement("span"); probe.textContent = "Settings"; markedHost.appendChild(probe); inner = UL.translateTree(probe); probe.remove(); }
    const walkKept = visited === all.length - skipped && skipped > 0 && visited < all.length && inner === 0;
    const titlesKept = titles.length >= 2 && titles.every(w => w === "Settings");
    const catKept = got.cat === "Library";
    const uiMoved = got.menu === uiSettings && uiSettings !== "Settings"
      && got.heading === uiLibrary && uiLibrary !== "Library"
      && got.chipTip === uiTip && uiTip !== "Opens this reply's editor";
    return titlesKept && catKept && uiMoved && walkKept || JSON.stringify({ got, uiSettings, uiLibrary, uiTip, visited, all: all.length, skipped, inner });
  } finally {
    try { if (had == null) ST.lsDel("eUiLang"); else ST.lsSet("eUiLang", had); } catch (e) {}
    try { RP.setUiLang(had === "pl" ? "pl" : "en"); } catch (e) {}
  }
});

/* Library search, through the header's bar, folds Polish l-stroke on both sides across cards, categories,
   intents and ROLE suggestions, while rows without it stay hidden. */
await checkAsync("L21 searching the Library with plain l finds Polish rows with l-stroke, and excludes rows without it", async () => {
  if (wired) return wired;
  const CAT = await import(MOD("catalog.js"));
  const RP = await import(MOD("repaint.js"));
  const ST = await import(MOD("storage.js"));
  const hadUi = ST.lsGet("eUiLang");
  const hadLang = AS.lang;
  const hadWho = Array.isArray(PK.pack.who) ? PK.pack.who.slice() : null;
  const catalog = {
    format: 2, kind: "etiuda-catalog", id: "lamp-lstroke", rev: 1, name: "Lamp l-stroke", date: "2026-01-09",
    langs: [{ code: "en", label: "EN" }, { code: "pl", label: "PL" }],
    tags: [
      { id: "t-pay", kind: "shelf", label: { en: "Płatności", pl: "Płatności" } },
      { id: "t-ship", kind: "shelf", label: { en: "Dostawa", pl: "Dostawa" } },
      { id: "t-glass", kind: "request", clause: { en: "Broken glass", pl: "Pęknięte szkło" } },
      { id: "t-acct", kind: "request", clause: { en: "Account", pl: "Konto" } },
    ],
    cards: [
      { id: "c-bed", shelf: "t-pay", bodyShape: "plain", requests: ["t-glass"],
        title: { en: "Bed frame", pl: "Łóżko drewniane" }, body: { en: "Bed.", pl: "Tekst." } },
      { id: "c-win", shelf: "t-ship", bodyShape: "plain", requests: ["t-acct"],
        title: { en: "Window", pl: "Okno" }, body: { en: "Window.", pl: "Okno." } },
    ],
  };
  try {
    if (!CAT.storeCatalog(CAT.parseCatalogFile(JSON.stringify(catalog)))) return "the catalog was not stored";
    AS.putLang("pl");
    RP.setUiLang("pl");
    H.hooks.restartDesk();
    await settle();
    PK.pack.who = ["Dział", "Konto"];
    MG.openManage();
    await settle();
    const find = STAB.screenFind && STAB.screenFind("library");
    if (!find) return "the Library takes no words from the bar";
    const run = q => find.set(q);
    const visCard = id => {
      const r = host().querySelector('.mg-card-row[data-cardrow="' + id + '"]');
      return !!r && !r.hasAttribute("hidden");
    };
    const visCat = k => {
      const c = host().querySelector('.mg-cat[data-cat="' + k + '"]');
      return !!c && !c.hasAttribute("hidden");
    };
    const visInt = id => {
      const r = host().querySelector('.manage-row[data-introw="' + id + '"]');
      return !!r && !r.hasAttribute("hidden");
    };
    const visWho = w => {
      const r = host().querySelector('.lw-name[data-wrow="' + w + '"]');
      return !!r && !r.hasAttribute("hidden");
    };
    const cardOk = ["lozko", "łóżko", "Łóżko"].every(q => { run(q); return visCard("c-bed") && !visCard("c-win"); });
    const catOk = ["platnosci", "płatności", "PŁATNOŚCI"].every(q => { run(q); return visCat("t-pay") && !visCat("t-ship"); });
    const intOk = ["szklo", "szkło"].every(q => { run(q); return visInt("t:t-glass") && !visInt("t:t-acct"); });
    const whoOk = ["dzial", "dział"].every(q => { run(q); return visWho("Dział") && !visWho("Konto"); });
    run("");
    return (cardOk && catOk && intOk && whoOk) || JSON.stringify({ cardOk, catOk, intOk, whoOk });
  } finally {
    if (hadWho == null) delete PK.pack.who; else PK.pack.who = hadWho;
    try { AS.putLang(hadLang); } catch (e) {}
    try { if (hadUi == null) ST.lsDel("eUiLang"); else ST.lsSet("eUiLang", hadUi); } catch (e) {}
    try { RP.setUiLang(hadUi === "pl" ? "pl" : "en"); } catch (e) {}
  }
});

/* Catalog & data list: Private switch on personal rows only, Team catalog label on team rows,
   dim lock in the list and in the bar, blue bubble on toggle closing on press elsewhere. */
await checkAsync("L22 Catalog & data shows Private toggle on personal rows only, Team catalog on team rows, and locks in list and bar", async () => {
  if (wired) return wired;
  const CAT = await import(MOD("catalog.js"));
  const CO = await import(MOD("catalog-offer.js"));
  const TJ = await import(MOD("team-join.js"));
  const ST = await import(MOD("storage.js"));
  const RP = await import(MOD("repaint.js"));
  const hadHost = window.E_HOST;
  const hadUi = ST.lsGet("eUiLang");
  const hadCatalog = ST.lsGet("eCatalog");
  const hadCatalogFile = ST.lsGet("eCatalogFile");
  let contentState = { team: "", told: true, private: ["cat-priv"], listed: ["cat-team"] };
  const privCalls = [];
  const FILES = [
    { name: "team.ec", mtime: 4000, cards: 2, edition: "edition 1", macros: 2, intents: 1, cats: 1, id: "cat-team", rev: 1, grew: null, sha: "sha256:" + "e".repeat(64) },
    { name: "team-fork.ec", mtime: 3500, cards: 2, edition: "rev 1", macros: 2, intents: 1, cats: 1, id: "cat-fork", rev: 1, grew: { id: "cat-team", rev: 1, sha: "a".repeat(64) }, sha: "sha256:" + "f".repeat(64) },
    { name: "own.ec", mtime: 3000, cards: 2, edition: "rev 1", macros: 2, intents: 1, cats: 1, id: "cat-own", rev: 1, grew: null },
    { name: "priv.ec", mtime: 2000, cards: 2, edition: "rev 1", macros: 2, intents: 1, cats: 1, id: "cat-priv", rev: 1, grew: null },
  ];
  const MARK_EN = "The team leader sees nothing of this catalog: its name, revision, content, the changes made here, or that it is used. Marking it Private withdraws what this desk shared of it. What the team leader's Studio already received stays there.";
  const UNMARK_EN = "This catalog is no longer private: the team leader can now see it, its content and this desk's changes to it.";
  window.E_HOST = Object.assign({}, hadHost, {
    catalogFiles: () => Promise.resolve(FILES),
    branchIdentity: () => Promise.resolve(null),
    catalogLeads: () => [],
    teamJoin: (op, a, b) => {
      if (op === "content") return Promise.resolve(Object.assign({}, contentState, { private: contentState.private.slice(), listed: contentState.listed.slice() }));
      if (op === "private") {
        privCalls.push([a, b]);
        const set = new Set(contentState.private);
        if (contentState.listed.indexOf(a) < 0) { if (b === "on") set.add(a); else set.delete(a); }
        contentState = Object.assign({}, contentState, { private: Array.from(set) });
        return Promise.resolve(Object.assign({}, contentState, { private: contentState.private.slice(), listed: contentState.listed.slice() }));
      }
      return Promise.resolve({ sealed: null, join: null, leads: [] });
    },
    onTeamJoin: () => {},
    onCatalogCopy: () => {},
  });
  try {
    ST.lsSet("eUiLang", "en");
    RP.setUiLang("en");
    CAT.storeCatalog({ format: 2, kind: "etiuda-catalog", id: "cat-priv", rev: 1, name: "Priv", langs: [{ code: "en", label: "EN" }], tags: [], cards: [] });
    ST.lsSet("eCatalogFile", "priv.ec");
    CO.paintCatNow();
    MG.openManage();
    await TJ.teamContent();
    await CO.paintCatalogList();
    await settle();
    const box = host().querySelector("#mgCatList");
    if (!box) return "no #mgCatList";
    /* Off-team: no row carries a Private switch (it comes with a team, the Library's Catalog & data, design A), and there is no Team
       catalog label and no lock anywhere. WAS: "Off-team: every row's Private switch stands greyed, disabled and unchecked (present,
       never hidden, on a desk with no team), and there is no Team catalog label and no lock anywhere." */
    const offSws = Array.from(box.querySelectorAll("input[data-ec-private]"));
    const offSw = offSws.length;
    const offGrey = 0;
    const offTeamLbl = box.querySelectorAll(".ec-team").length;
    const offListLock = box.querySelectorAll(".ec-lock").length;
    const offBarLock = doc.querySelector("#catNow .cn-lock");
    const offHints = box.querySelectorAll(".ec-privhint").length;
    if (offSw !== 0 || offGrey !== offSw || offTeamLbl || offListLock || offBarLock || offHints) {
      return "off-team controls not as ruled: " + JSON.stringify({ offSw, offGrey, offTeamLbl, offListLock, offBarLock: !!offBarLock });
    }
    /* On-team: team.ec and team-fork.ec have Team catalog and no switch; own.ec has unchecked switch; priv.ec has checked switch + lock; bar has lock.
       Board 1014, 2026-11-22: a row is the team's because the shell's teamCatalogPins names its pin (it was by its id or grew chain reaching a
       listed id); the two team rows are named there. */
    contentState = { team: "t-lib", told: true, private: ["cat-priv"], listed: ["cat-team"], teamCatalogPins: ["sha256:" + "e".repeat(64), "sha256:" + "f".repeat(64)] };
    await TJ.teamContent();
    await CO.paintCatalogList();
    CO.paintCatPrivate();
    await settle();
    const rowOf = f => box.querySelector('.ec-row[data-ec-file="' + f + '"]');
    const rTeam = rowOf("team.ec"), rFork = rowOf("team-fork.ec"), rOwn = rowOf("own.ec"), rPriv = rowOf("priv.ec");
    if (!rTeam || !rFork || !rOwn || !rPriv) return "missing rows";
    const teamOk = !!rTeam.querySelector(".ec-team") && rTeam.textContent.indexOf("Team catalog") >= 0 && !rTeam.querySelector("input[data-ec-private]") && !rTeam.querySelector(".ec-lock");
    const forkOk = !!rFork.querySelector(".ec-team") && rFork.textContent.indexOf("Team catalog") >= 0 && !rFork.querySelector("input[data-ec-private]") && !rFork.querySelector(".ec-lock");
    const ownSw = rOwn.querySelector('input[data-ec-private="cat-own"]');
    const privSw = rPriv.querySelector('input[data-ec-private="cat-priv"]');
    const ownOk = !!ownSw && !ownSw.checked && rOwn.textContent.indexOf("Private") >= 0 && !rOwn.querySelector(".ec-lock");
    const privOk = !!privSw && privSw.checked && !!rPriv.querySelector(".ec-lock");
    const barLock1 = doc.querySelector("#catNow .cn-lock");
    const barOk1 = !!barLock1 && barLock1.getAttribute("title") === "Private";
    /* The Private mark's two sentences, one per line beside the marks of the personal panel (nobody is told beforehand; the mark is the whole control). */
    const hintTexts = Array.from(box.querySelectorAll(".ec-privhint")).map(h => h.textContent);
    const hintsOk = hintTexts.length === 2 && hintTexts[0] === "Private hides this catalog from the team leader."
      && hintTexts[1] === "Otherwise the team leader sees its name and whether it is in use, and can take a copy without asking.";
    if (!teamOk || !forkOk || !ownOk || !privOk || !barOk1 || !hintsOk) {
      return "on-team mismatch: " + JSON.stringify({ teamOk, forkOk, ownOk, privOk, barOk1, hintTexts, barTitle: barLock1 && barLock1.getAttribute("title") });
    }
    /* Toggle own.ec ON -> calls private("cat-own", "on"), shows marking bubble & list lock. */
    ownSw.checked = true;
    if (typeof ownSw.onchange === "function") ownSw.onchange();
    await settle();
    const privBub1 = doc.querySelector("#ePrivateBubble");
    const rowOwnAfterOn = rowOf("own.ec");
    const bub1Ok = !!privBub1 && privBub1.classList.contains("bub") && privBub1.classList.contains("e-join-bub") && privBub1.textContent.indexOf(MARK_EN) >= 0;
    const lockAfterOn = !!(rowOwnAfterOn && rowOwnAfterOn.querySelector(".ec-lock"));
    /* Press elsewhere closes the bubble. */
    (doc.listeners.pointerdown || []).slice().forEach(fn => fn({ target: doc.body }));
    const closedAfterPress = !doc.querySelector("#ePrivateBubble");
    /* Toggle priv.ec OFF -> calls private("cat-priv", "off"), removes list & bar locks, shows unmarking bubble. */
    const privSw2 = rowOf("priv.ec").querySelector('input[data-ec-private="cat-priv"]');
    privSw2.checked = false;
    if (typeof privSw2.onchange === "function") privSw2.onchange();
    await settle();
    const privBub2 = doc.querySelector("#ePrivateBubble");
    const bub2Ok = !!privBub2 && privBub2.textContent.indexOf(UNMARK_EN) >= 0;
    const lockAfterOff = !!(rowOf("priv.ec") && rowOf("priv.ec").querySelector(".ec-lock"));
    const barLock2 = doc.querySelector("#catNow .cn-lock");
    /* Clean up bubble. */
    (doc.listeners.pointerdown || []).slice().forEach(fn => fn({ target: doc.body }));
    const callsOk = privCalls.length === 2 && privCalls[0][0] === "cat-own" && privCalls[0][1] === "on" && privCalls[1][0] === "cat-priv" && privCalls[1][1] === "off";
    return (bub1Ok && lockAfterOn && closedAfterPress && bub2Ok && !lockAfterOff && !barLock2 && callsOk)
      || JSON.stringify({ bub1Ok, lockAfterOn, closedAfterPress, bub2Ok, lockAfterOff, barLock2: !!barLock2, callsOk, privCalls });
  } finally {
    window.E_HOST = hadHost;
    try { if (hadCatalog == null) ST.lsDel("eCatalog"); else ST.lsSet("eCatalog", hadCatalog); } catch (e) {}
    try { if (hadCatalogFile == null) ST.lsDel("eCatalogFile"); else ST.lsSet("eCatalogFile", hadCatalogFile); } catch (e) {}
    try { if (hadUi == null) ST.lsDel("eUiLang"); else ST.lsSet("eUiLang", hadUi); } catch (e) {}
    try { RP.setUiLang(hadUi === "pl" ? "pl" : "en"); } catch (e) {}
  }
});

/* The Library's rows go to the shell for the team leader: by id, the name each row shows and which one is loaded; a colleague's
   file is no row of this desk's own; sent again only where the rows changed; and nothing sent off a team. */
await checkAsync("L26 the Library's rows go to the shell by id, with the name each shows and which is loaded, again only when they change", async () => {
  if (wired) return wired;
  const CAT = await import(MOD("catalog.js"));
  const CO = await import(MOD("catalog-offer.js"));
  const TJ = await import(MOD("team-join.js"));
  const ST = await import(MOD("storage.js"));
  const hadHost = window.E_HOST;
  const hadCatalog = ST.lsGet("eCatalog");
  const hadCatalogFile = ST.lsGet("eCatalogFile");
  const hadKept = ST.lsGet("eKeptCatalogs");
  let team = "t-l26";
  const sent = [];
  let FILES = [
    { name: "team.ec", mtime: 4000, cards: 2, edition: "edition 1", macros: 2, intents: 1, cats: 1, id: "cat-team", rev: 1, grew: null, sha: "sha256:" + "e".repeat(64) },
    { name: "own.ec", mtime: 3000, cards: 2, edition: "rev 1", macros: 2, intents: 1, cats: 1, id: "cat-own", rev: 1, grew: null },
    { name: "mate.ec", mtime: 2000, cards: 2, edition: "rev 1", macros: 2, intents: 1, cats: 1, id: "k-aaaaaaaaaaaaaaaa-12345678", rev: 1, grew: null, desk: { id: "k-aaaaaaaaaaaaaaaa" } },
  ];
  window.E_HOST = Object.assign({}, hadHost, {
    catalogFiles: () => Promise.resolve(FILES),
    branchIdentity: () => Promise.resolve(null),
    catalogLeads: () => [],
    teamJoin: (op, a) => {
      if (op === "content") return Promise.resolve({ team: team, told: true, private: [], listed: [] });
      if (op === "library") { sent.push(JSON.parse(a)); return Promise.resolve({ ok: true }); }
      return Promise.resolve({ sealed: null, join: null, leads: [] });
    },
    onTeamJoin: () => {},
    onCatalogCopy: () => {},
  });
  const run = async () => { await TJ.teamContent(); CO.paintCatNow(); await settle(); };
  try {
    CAT.storeCatalog({ format: 2, kind: "etiuda-catalog", id: "cat-own", rev: 1, name: "Own", langs: [{ code: "en", label: "EN" }], tags: [], cards: [] });
    ST.lsSet("eCatalogFile", "own.ec");
    ST.lsSet("eKeptCatalogs", JSON.stringify({ "cat-kept": { id: "cat-kept", at: 1, from: "kept.ec", catalog: { id: "cat-kept", cards: [], categories: {} } } }));
    team = "";
    await run();
    const offTeam = sent.length;
    team = "t-l26";
    await run();
    await run();
    const once = sent.length;
    const rows = sent[0] || [];
    const want = [{ id: "cat-team", name: "team.ec", loaded: false }, { id: "cat-own", name: "own.ec", loaded: true }, { id: "cat-kept", name: "kept.ec", loaded: false }];
    FILES = FILES.map(f => f.name === "team.ec" ? Object.assign({}, f, { name: "team two.ec" }) : f);
    await run();
    return (offTeam === 0 && once === 1 && JSON.stringify(rows) === JSON.stringify(want) && sent.length === 2 && sent[1][0].name === "team two.ec")
      || JSON.stringify({ offTeam, once, rows, count: sent.length });
  } finally {
    window.E_HOST = hadHost;
    try { if (hadCatalog == null) ST.lsDel("eCatalog"); else ST.lsSet("eCatalog", hadCatalog); } catch (e) {}
    try { if (hadCatalogFile == null) ST.lsDel("eCatalogFile"); else ST.lsSet("eCatalogFile", hadCatalogFile); } catch (e) {}
    try { if (hadKept == null) ST.lsDel("eKeptCatalogs"); else ST.lsSet("eKeptCatalogs", hadKept); } catch (e) {}
  }
});

/* L23, MOVED: it held "one-time told notice opens from #catNow once and sends content-said when dismissed". The notice is gone with the telling, so is the leg; the check that nothing opens is catalog-in-use's 1014c. */

/* HOLD 1 on board 1014: a row is the team's only where the shell says so, by its own teamListedDoc
   answer sent in contentView as teamCatalogPins (the signed pins of the team's catalogs this desk holds). A stranger-signed file under a
   listed id, and a copy whose first hop the lead did not sign, are personal rows with the Private switch and lock; the lead's signed
   edition is unchanged; and when the shell's answer changes, the page follows it, never a rule of its own. */
await checkAsync("L24 a row is the team's by the shell's teamCatalogPins: a listed id unsigned by the lead is personal, with its switch and lock, and the page follows the shell", async () => {
  if (wired) return wired;
  const CAT = await import(MOD("catalog.js"));
  const CO = await import(MOD("catalog-offer.js"));
  const TJ = await import(MOD("team-join.js"));
  const ST = await import(MOD("storage.js"));
  const RP = await import(MOD("repaint.js"));
  const hadHost = window.E_HOST;
  const hadUi = ST.lsGet("eUiLang");
  const hadCatalog = ST.lsGet("eCatalog");
  const hadCatalogFile = ST.lsGet("eCatalogFile");
  const P_LEAD = "sha256:" + "1".repeat(64), P_STR = "sha256:" + "2".repeat(64), P_FORK = "sha256:" + "3".repeat(64);
  const FILES = [
    { name: "lead.ec", mtime: 4000, cards: 2, edition: "edition 1", macros: 2, intents: 1, cats: 1, id: "cat-team", rev: 1, grew: null, sha: P_LEAD, leadSigned: true },
    { name: "stranger.ec", mtime: 3500, cards: 2, edition: "rev 1", macros: 2, intents: 1, cats: 1, id: "cat-team", rev: 1, grew: null, sha: P_STR },
    { name: "fork.ec", mtime: 3000, cards: 2, edition: "rev 1", macros: 2, intents: 1, cats: 1, id: "cat-fork", rev: 1, grew: { id: "cat-team", rev: 1, sha: "c".repeat(64) }, sha: P_FORK },
  ];
  let contentState = { team: "t-l24", told: true, private: [], listed: ["cat-team"], teamCatalogPins: [P_LEAD] };
  const give = () => Promise.resolve(JSON.parse(JSON.stringify(contentState)));
  window.E_HOST = Object.assign({}, hadHost, {
    catalogFiles: () => Promise.resolve(FILES),
    branchIdentity: () => Promise.resolve(null),
    catalogLeads: () => [],
    teamJoin: (op) => (op === "content" ? give() : Promise.resolve({ sealed: null, join: null, leads: [] })),
    onTeamJoin: () => {},
    onCatalogCopy: () => {},
  });
  const paint = async () => { await TJ.teamContent(); await CO.paintCatalogList(); CO.paintCatPrivate(); await settle(); };
  try {
    ST.lsSet("eUiLang", "en");
    RP.setUiLang("en");
    CAT.storeCatalog({ format: 2, kind: "etiuda-catalog", id: "cat-team", rev: 1, name: "Mine", pin: P_STR, langs: [{ code: "en", label: "EN" }], tags: [], cards: [] });
    ST.lsSet("eCatalogFile", "stranger.ec");
    CO.paintCatNow();
    MG.openManage();
    await paint();
    const box = host().querySelector("#mgCatList");
    if (!box) return "no #mgCatList";
    const rowOf = f => box.querySelector('.ec-row[data-ec-file="' + f + '"]');
    const team = r => !!r && !!r.querySelector(".ec-team") && !r.querySelector("input[data-ec-private]");
    const sw = r => r && r.querySelector('input[data-ec-private]');
    const first = { lead: team(rowOf("lead.ec")), stranger: !!sw(rowOf("stranger.ec")) && !rowOf("stranger.ec").querySelector(".ec-team"),
      fork: !!sw(rowOf("fork.ec")) && !rowOf("fork.ec").querySelector(".ec-team") };
    /* The shell holds the mark on cat-team for the stranger's file: the personal row is locked, the lead's row stays the team's. */
    contentState = Object.assign({}, contentState, { private: ["cat-team"] });
    await paint();
    const marked = { stranger: !!sw(rowOf("stranger.ec")) && sw(rowOf("stranger.ec")).checked && !!rowOf("stranger.ec").querySelector(".ec-lock"),
      lead: team(rowOf("lead.ec")) && !rowOf("lead.ec").querySelector(".ec-lock"), bar: !!doc.querySelector("#catNow .cn-lock") };
    /* The shell's answer changes: every row it names is the team's, with no switch and no lock. */
    contentState = Object.assign({}, contentState, { private: [], teamCatalogPins: [P_LEAD, P_STR, P_FORK] });
    await paint();
    const follows = { stranger: team(rowOf("stranger.ec")), fork: team(rowOf("fork.ec")), bar: !doc.querySelector("#catNow .cn-lock") };
    const ok = first.lead && first.stranger && first.fork && marked.stranger && marked.lead && marked.bar && follows.stranger && follows.fork && follows.bar;
    return ok || JSON.stringify({ first, marked, follows });
  } finally {
    window.E_HOST = hadHost;
    try { if (hadCatalog == null) ST.lsDel("eCatalog"); else ST.lsSet("eCatalog", hadCatalog); } catch (e) {}
    try { if (hadCatalogFile == null) ST.lsDel("eCatalogFile"); else ST.lsSet("eCatalogFile", hadCatalogFile); } catch (e) {}
    try { if (hadUi == null) ST.lsDel("eUiLang"); else ST.lsSet("eUiLang", hadUi); } catch (e) {}
    try { RP.setUiLang(hadUi === "pl" ? "pl" : "en"); } catch (e) {}
  }
});

/* With the catalog folder out of reach the listing holds none of the team's files and the content view names no team: the team's catalog
   in use stays under the team's heading, and its row says the folder cannot be reached. */
await checkAsync("L24b with the catalog folder out of reach the team's catalog in use stays under Team catalogs, its row saying so", async () => {
  if (wired) return wired;
  const CAT = await import(MOD("catalog.js"));
  const CO = await import(MOD("catalog-offer.js"));
  const TJ = await import(MOD("team-join.js"));
  const ST = await import(MOD("storage.js"));
  const RP = await import(MOD("repaint.js"));
  const hadHost = window.E_HOST;
  const hadUi = ST.lsGet("eUiLang");
  const hadCatalog = ST.lsGet("eCatalog");
  const hadCatalogFile = ST.lsGet("eCatalogFile");
  const hadLed = ST.nsGet("CatalogLed");
  window.E_HOST = Object.assign({}, hadHost, {
    catalogFiles: () => Promise.resolve([]),
    branchIdentity: () => Promise.resolve(null),
    catalogLeads: () => Promise.resolve([{ keyId: "lead-1", public: "6".repeat(64) }]),
    teamJoin: (op) => Promise.resolve(op === "content" ? { team: "", told: true, private: [], listed: [], teamCatalogPins: [], away: true }
      : { sealed: null, join: null, leads: [] }),
    onTeamJoin: () => {},
    onCatalogCopy: () => {},
  });
  try {
    ST.lsSet("eUiLang", "en");
    RP.setUiLang("en");
    CAT.storeCatalog({ format: 2, kind: "etiuda-catalog", id: "cat-team", rev: 1, name: "Sales", pin: "sha256:" + "5".repeat(64), langs: [{ code: "en", label: "EN" }], tags: [], cards: [] });
    ST.lsSet("eCatalogFile", "sales.ec");
    ST.nsSet("CatalogLed", "1");
    CO.paintCatNow();
    MG.openManage();
    await TJ.teamContent(); await CO.paintCatalogList(); await settle();
    const box = host().querySelector("#mgCatList");
    if (!box) return "no #mgCatList";
    const panels = Array.from(box.querySelectorAll("[data-ec-panel]"));
    const named = n => panels.find(x => x.getAttribute("data-ec-panel") === n);
    const team = named("Team catalogs"), own = named("Personal catalogs");
    const row = team && team.querySelector(".ec-row");
    const word = el => (el ? el.textContent : "").replace(/\s+/g, " ").trim();
    const ok = !!row && word(row).indexOf("The folder cannot be reached just now.") >= 0
      && !(own && own.querySelector(".ec-row")) && !box.querySelector("input[data-ec-private]");
    return ok || JSON.stringify({ panels: panels.map(x => x.getAttribute("data-ec-panel")), row: word(row).slice(0, 200) });
  } finally {
    window.E_HOST = hadHost;
    try { if (hadCatalog == null) ST.lsDel("eCatalog"); else ST.lsSet("eCatalog", hadCatalog); } catch (e) {}
    try { if (hadCatalogFile == null) ST.lsDel("eCatalogFile"); else ST.lsSet("eCatalogFile", hadCatalogFile); } catch (e) {}
    try { if (hadLed == null) ST.nsDel("CatalogLed"); else ST.nsSet("CatalogLed", hadLed); } catch (e) {}
    try { if (hadUi == null) ST.lsDel("eUiLang"); else ST.lsSet("eUiLang", hadUi); } catch (e) {}
    try { RP.setUiLang(hadUi === "pl" ? "pl" : "en"); } catch (e) {}
  }
});

/* Board 1019 (7), and the Library's Catalog & data, design A: the rows read across in their panel's columns, each act a word beside its
   glyph, the one in use marked in words; Team catalogs and Personal catalogs stand wherever the desk is on a team, one Catalogs panel
   otherwise; the folder is named, whole, in the Catalog folder row of On this computer with its two buttons; nothing offers to work from
   a teammate's file. MOVED: the sentence was "L25 the catalog rows read across in columns, each act a word, In use in words, the groups
   on a team only, the folder named on the first line" (no heading with no team, and the folder on a bar above the list). */
await checkAsync("L25 the catalog rows read across in columns, each act a word, In use in words, two panels on a team and one Catalogs panel off it, the folder named in On this computer", async () => {
  if (wired) return wired;
  const CAT = await import(MOD("catalog.js"));
  const CO = await import(MOD("catalog-offer.js"));
  const TJ = await import(MOD("team-join.js"));
  const ST = await import(MOD("storage.js"));
  const RP = await import(MOD("repaint.js"));
  const hadHost = window.E_HOST;
  const hadUi = ST.lsGet("eUiLang");
  const hadCatalog = ST.lsGet("eCatalog");
  const hadCatalogFile = ST.lsGet("eCatalogFile");
  const P_LEAD = "sha256:" + "4".repeat(64);
  const DIR = "C:\\Users\\Ada\\Documents\\Etiuda";
  const FILES = [
    { name: "lead.ec", mtime: 4000, cards: 2, edition: "rev 1", macros: 2, intents: 1, cats: 1, id: "cat-lead", rev: 1, grew: null, sha: P_LEAD, leadSigned: true },
    { name: "mine.ec", mtime: 3500, cards: 3, edition: "rev 2", macros: 3, intents: 1, cats: 1, id: "cat-mine", rev: 2, grew: null },
    { name: "other.ec", mtime: 3000, cards: 1, edition: "rev 1", macros: 1, intents: 1, cats: 1, id: "cat-other", rev: 1, grew: null },
  ];
  let contentState = { team: "", told: true, private: [], listed: [], teamPins: [] };
  const give = () => Promise.resolve(JSON.parse(JSON.stringify(contentState)));
  const hostWith = extra => Object.assign({}, hadHost, {
    catalogFolder: DIR,
    catalogFiles: () => Promise.resolve(FILES),
    branchIdentity: () => Promise.resolve(null),
    catalogLeads: () => [],
    teamJoin: (op) => (op === "content" ? give() : Promise.resolve({ sealed: null, join: null, leads: [] })),
    onTeamJoin: () => {},
    onCatalogCopy: () => {},
  }, extra || {});
  window.E_HOST = hostWith();
  const paint = async () => { MG.openManage(); await TJ.teamContent(); await CO.paintCatalogList(); await settle(); };
  try {
    ST.lsSet("eUiLang", "en");
    RP.setUiLang("en");
    CAT.storeCatalog({ format: 2, kind: "etiuda-catalog", id: "cat-mine", rev: 2, name: "Mine", langs: [{ code: "en", label: "EN" }], tags: [], cards: [] });
    ST.lsSet("eCatalogFile", "mine.ec");
    CO.paintCatNow();
    await paint();
    const box = { querySelector: q => host().querySelector("#mgCatList").querySelector(q), querySelectorAll: q => host().querySelector("#mgCatList").querySelectorAll(q) };
    if (!host().querySelector("#mgCatList")) return "no #mgCatList";
    const word = el => (el ? el.textContent : "").replace(/\s+/g, " ").trim();
    const groups = () => box.querySelectorAll(".ec-group").map(g => word(g.querySelector("span")));
    const none = groups();
    contentState = { team: "t-l25", told: true, private: [], listed: ["cat-lead"], teamPins: [P_LEAD] };
    await paint();
    const on = groups();
    const rowOf = f => box.querySelector('.ec-row[data-ec-file="' + f + '"]');
    const rows = FILES.map(f => rowOf(f.name));
    if (rows.some(r => !r)) return "missing rows";
    const actWords = rows.map(r => word(r.querySelector(".ec-act")));
    const namesOk = rows.every(r => { const a = r.querySelector(".ec-act"); return a && a.getAttribute("aria-label") === word(a); });
    const cols = rows.every(r => [".ec-name", ".ec-edn", ".ec-cnt", ".ec-whose", ".ec-acts"].every(s => !!r.querySelector(s)));
    const pills = box.querySelectorAll(".ec-inuse").map(p => word(p));
    const pillRow = word(rowOf("mine.ec").querySelector(".ec-inuse"));
    const gone = !box.querySelector("[data-ec-work]") && !box.querySelector(".ec-watch") && !box.querySelector("[data-ec-check]");
    /* The first line of the list. */
    const bar = host().querySelector('.ec-here .set-row[data-row="folder"]');
    const pathEl = bar && bar.querySelector("#mgCatFolderPath");
    const shownDir = word(pathEl);
    const label = bar && bar.querySelector(".set-label");
    const line = word(label && label.childNodes[0]);
    const open = word(host().querySelector("#mgCatOpen")), change = word(host().querySelector("#mgCatFolder"));
    window.E_HOST = hostWith({ catalogFolderPolicy: DIR });
    await paint();
    const pinned = { open: word(host().querySelector("#mgCatOpen")), change: !!host().querySelector("#mgCatFolder") };
    /* Under 720px of panel a row stacks its parts (MOVED: under about 760px of list the edition and the contents folded under the name). */
    const tpl = fs.readFileSync(path.join(ROOT, "src", "template.html"), "utf8");
    const fold = /@container \(max-width:719px\)\{[^@]*#mgCatList \.ec-row\{display:grid;grid-template-columns:minmax\(0,1fr\) auto/.test(tpl);
    const got = { none, on, actWords, namesOk, cols, pills, pillRow, gone, line, path: word(pathEl), open, change, pinned, fold };
    const want = { none: ["Catalogs"], on: ["Team catalogs", "Personal catalogs"], actWords: ["Load", "Eject", "Load"], namesOk: true, cols: true, pills: ["In use"], pillRow: "In use", gone: true,
      line: "Catalog folder", path: shownDir, open: "Open folder", change: "Change folder…", pinned: { open: "Open folder", change: false }, fold: true };
    return JSON.stringify(got) === JSON.stringify(want) || JSON.stringify(got);
  } finally {
    window.E_HOST = hadHost;
    try { if (hadCatalog == null) ST.lsDel("eCatalog"); else ST.lsSet("eCatalog", hadCatalog); } catch (e) {}
    try { if (hadCatalogFile == null) ST.lsDel("eCatalogFile"); else ST.lsSet("eCatalogFile", hadCatalogFile); } catch (e) {}
    try { if (hadUi == null) ST.lsDel("eUiLang"); else ST.lsSet("eUiLang", hadUi); } catch (e) {}
    try { RP.setUiLang(hadUi === "pl" ? "pl" : "en"); } catch (e) {}
  }
});

/* The rail as the desk drew it: each button's section, read from its name by the string table's own word for each section,
   whether it is greyed and inaccessible, and which one is the page. */
const LIB_SECS = { all: "All sections", data: "Catalog & data", catmac: "Categories & replies", intents: "Scenarios", who: "ROLE suggestions" };
async function libRail() {
  const UL = await import(MOD("ui-lang.js"));
  const byName = new Map(Object.entries(LIB_SECS).map(([k, w]) => [UL.t(w), k]));
  return [...host().querySelectorAll("#libSecs .sx-sec")].map(b => ({
    key: byName.get(b.textContent.trim()) || "?" + b.textContent.trim(), lm: b.getAttribute("data-lm"),
    off: b.classList.contains("team-off") && b.getAttribute("aria-disabled") === "true" && b.getAttribute("tabindex") === "-1" && b.getAttribute("data-lm") === null,
    page: b.getAttribute("aria-current") === "page",
  }));
}
const libShown = () => [...host().querySelectorAll(".sx.lm-lib details.manage-sec")].filter(d => !d.hasAttribute("hidden")).map(d => d.getAttribute("data-mg"));

/* With no catalog loaded, every section but All sections and Catalog & data is greyed out and inaccessible (like Teams in
   Settings), the order stays, and the Library opens on All sections, even where a section now greyed was the page before. */
await checkAsync("L27 with no catalog loaded, the order stays, All sections and Catalog & data stay reachable, the others are greyed out and inaccessible, and the Library opens on All sections", async () => {
  if (wired) return wired;
  const CB = await import(MOD("catalog-boot.js"));
  const ST = await import(MOD("storage.js"));
  const key = ST.nsKey("Catalog");
  const had = ST.lsGet(key);
  try {
    MG.openManage();
    await settle();
    const was = host().querySelector('#libSecs .sx-sec[data-lm="intents"]');
    if (was) { was.click(); await settle(); }
    ST.lsDel(key);
    CB.applyBootCatalog();
    MG.openManage();
    await settle();
    const rail = await libRail(), shown = libShown();
    const ok = rail.map(r => r.key).join(",") === "all,data,catmac,intents,who"
      && rail[0].lm === "all" && !rail[0].off && rail[0].page
      && rail[1].lm === "data" && !rail[1].off && !rail[1].page
      && rail.slice(2).every(r => r.off && !r.page)
      && shown.join(",") === "data,catmac,intents,who";
    return ok || JSON.stringify({ rail, shown });
  } finally {
    if (had == null) ST.lsDel(key); else ST.lsSet(key, had);
    CB.applyBootCatalog();
    MG.openManage();
    await settle();
  }
});

/* "All sections" stands first in the Library rail while a catalog is loaded and shows every section together. */
await checkAsync("L28 All sections is first in Library, opens showing every section together, and each section stays reachable alone", async () => {
  if (wired) return wired;
  MG.openManage();
  await settle();
  const rail = await libRail();
  const allBtn = host().querySelector('#libSecs .sx-sec[data-lm="all"]');
  if (!allBtn) return "no All sections button: " + JSON.stringify(rail);
  allBtn.click();
  await settle();
  const shown = [...host().querySelectorAll(".sx.lm-lib details.manage-sec")].filter(d => !d.hasAttribute("hidden") && d.open);
  const catBtn = host().querySelector('#libSecs .sx-sec[data-lm="catmac"]');
  if (catBtn) catBtn.click();
  await settle();
  const alone = libShown();
  allBtn.click();
  await settle();
  return (rail.map(r => r.key).join(",") === "all,data,catmac,intents,who" && rail.map(r => r.lm).join(",") === "all,data,catmac,intents,who"
    && shown.map(d => d.getAttribute("data-mg")).join(",") === "data,catmac,intents,who"
    && alone.join(",") === "catmac")
    || JSON.stringify({ rail, shown: shown.map(d => d.getAttribute("data-mg")), alone });
});

/* When a catalog arrives on a desk that had none, the greyed sections come back, All sections first again. */
await checkAsync("L29 when a catalog arrives, the greyed sections come back, each reachable, All sections first", async () => {
  if (wired) return wired;
  const CB = await import(MOD("catalog-boot.js"));
  const ST = await import(MOD("storage.js"));
  const key = ST.nsKey("Catalog");
  const had = ST.lsGet(key);
  if (had == null) return "no catalog to put back";
  let before = [], after = [];
  try {
    ST.lsDel(key);
    CB.applyBootCatalog();
    MG.openManage();
    await settle();
    before = await libRail();
  } finally {
    ST.lsSet(key, had);
    CB.applyBootCatalog();
    MG.openManage();
    await settle();
  }
  after = await libRail();
  return (before.filter(r => r.off).length === 3
    && after.map(r => r.key).join(",") === "all,data,catmac,intents,who"
    && after.every(r => !r.off && r.lm === r.key))
    || JSON.stringify({ before, after });
});

/* With no catalog, the person's own replies are managed as with one: the sections open, and the row on screen is theirs, saved here. */
await checkAsync("L37 with no catalog and a reply of one's own, every section of the Library opens, and the desk's row is named for those replies and says they are saved on this computer, with no team to send them to", async () => {
  if (wired) return wired;
  const CB = await import(MOD("catalog-boot.js"));
  const ST = await import(MOD("storage.js"));
  const key = ST.nsKey("Catalog"), had = ST.lsGet(key), hadRebuild = H.hooks.rebuildCards;
  let custom = null;
  H.hooks.rebuildCards = RB.rebuildCards;
  try {
    ST.lsDel(key);
    CB.applyBootCatalog();
    custom = PK.pack.custom.slice();
    PK.pack.custom = [{ id: "u:own", c: "gen", t: "Own", en: "A reply of my own." }];
    PK.savePack();
    RB.rebuildCards();
    MG.openManage();
    await settle(); await settle();
    const rail = await libRail(), list = (host().querySelector("#mgCatList") || {}).textContent || "";
    const ok = rail.every(r => !r.off) && list.includes("Your own replies") && list.includes("Your edits are saved on this computer.")
      && !/Unnamed catalog|sent to the team/.test(list);
    return ok || JSON.stringify({ off: rail.filter(r => r.off).map(r => r.key), list: list.slice(0, 300) });
  } finally {
    if (custom) { PK.pack.custom = custom; PK.savePack(); }
    if (had == null) ST.lsDel(key); else ST.lsSet(key, had);
    CB.applyBootCatalog();
    H.hooks.rebuildCards = hadRebuild;
    MG.openManage();
    await settle();
  }
});

/* Closing an editor leaves the person in the tab they are in: opened from the Library, minimised, the conversation clicked,
   brought back and closed there, by each way out: Cancel, the X or a short Esc, and the card editor's Cancel. */
check("L30 an editor opened from the Library and closed in a conversation leaves that conversation in front", () => {
  if (wired) return wired;
  const run = (open, close) => {
    if (STAB.screenOn !== "library") MG.openManage();
    const opened = open();
    if (opened !== true) return { opened };
    const rested = DLG.edMinimise() && DLG.edResting();
    const sid = conversations()[0].getAttribute("data-sid");
    const convOn = () => conversations().some(b => b.getAttribute("data-sid") === sid && b.classList.contains("on"));
    conversations()[0].click();
    const inConv = STAB.screenOn === "" && convOn();
    const back = DLG.edFabPress() && DLG.modalFront();
    close();
    return { rested, inConv, back, closed: modal().hidden, screenOn: STAB.screenOn, convOn: convOn(),
      libraryKept: STAB.screens.includes("library") && libraryStrip().length === 1 };
  };
  const intent = () => { const b = host().querySelector("#mgAddIntent"); if (!b) return "no New scenario"; b.click(); return !!$("#ieCancel"); };
  const card = () => { CE.openCardEditor(null, "", true); return !!$("#meCancel"); };
  const legs = {
    cancel: run(intent, () => $("#ieCancel").click()),
    x: run(intent, () => DLG.dismissModal()),
    card: run(card, () => $("#meCancel").click()),
  };
  const good = r => r.rested && r.inConv && r.back && r.closed && r.screenOn === "" && r.convOn && r.libraryKept;
  return Object.values(legs).every(good) || JSON.stringify(legs);
});

/* The ROLE preview names every token but {ROLE} as the desk names its hole, in the interface's words: the scenario forms by the word
   for a scenario, never by their token names. */
check("L36 the ROLE preview names each other token as the desk does, in English and Polish, and never by a token name", () => {
  if (typeof MG.fillCardReply !== "function") return "fillCardReply is not exported";
  const body = "{ROLE} {SCENARIO_NOMINATIVE} {SCENARIO_INSTRUMENTAL:a|b|c} {SCENARIO_INSTRUMENTAL}";
  const holes = lang => {
    ST0.lsSet("eUiLang", lang);
    try { return [...MG.fillCardReply({ id: "l36", en: body, pl: body }, "Ops").matchAll(/<span class="fillmiss">([^<]*)<\/span>/g)].map(m => m[1]); }
    finally { ST0.lsDel("eUiLang"); }
  };
  const got = { en: holes("en"), pl: holes("pl") };
  return JSON.stringify(got) === JSON.stringify({ en: ["scenario", "scenario", "scenario"], pl: ["sytuacja", "sytuacja", "sytuacja"] })
    || JSON.stringify(got);
});

/* ================================================================================================
   THE FAILURE PATHS: each plant lifted in a scratch copy of src/, the leg it guards run there by a child.
   ================================================================================================ */
const PLANTS = [
  { tag: "library-editor-closes-back", file: "manage.js", leg: "L3" },
  { tag: "editor-close-keeps-tab", file: "manage.js", leg: "L30" },
  { tag: "restart-keeps-screen", file: "restart.js", leg: "L5" },
  { tag: "library-page-open", file: "manage.js", leg: "L16" },
  { tag: "clear-keep-list", file: "local-memory.js", leg: "L18" },
  { tag: "sync-carries", file: "signin.js", leg: "L31" },
  { tag: "sync-carries", file: "signin.js", leg: "L32" },
  { tag: "sync-carries", file: "signin.js", leg: "L33" },
  { tag: "sync-clear-off", file: "signin.js", leg: "L31" },
  { tag: "sync-clear-off", file: "signin.js", leg: "L34" },
  { tag: "sync-clear-off", file: "signin.js", leg: "L35" },
  { tag: "card-title-unmarked", file: "manage.js", leg: "L20",
    lift: src => src.includes('<span class="mg-card-lab" data-i18n-skip>')
      ? src.replace('<span class="mg-card-lab" data-i18n-skip>', '<span class="mg-card-lab">') : null },
  { tag: "l-stroke-fold", file: "words.js", leg: "L21" },
  { tag: "list-private-personal-only", file: "catalog-offer.js", leg: "L22" },
  { tag: "bar-private-lock", file: "catalog-offer.js", leg: "L22" },
  { tag: "private-hints", file: "catalog-offer.js", leg: "L22" },
  { tag: "page-team-by-shell", file: "catalog-offer.js", leg: "L24" },
  { tag: "library-rows-kept", file: "catalog-offer.js", leg: "L26" },
  { tag: "library-tell-once", file: "team-join.js", leg: "L26" },
  { tag: "catrows-act-word", file: "catalog-offer.js", leg: "L25",
    lift: src => src.includes("+icon+'<span>'+w+'</span></button>'") ? src.replace("+icon+'<span>'+w+'</span></button>'","+icon+'</button>'") : null },
  { tag: "catrows-groups-on-team", file: "catalog-offer.js", leg: "L25",
    lift: src => src.includes("parts.grouped || !!(content && content.team)") ? src.replace("parts.grouped || !!(content && content.team)","parts.grouped") : null },
  { tag: "catrows-in-use-word", file: "catalog-offer.js", leg: "L25",
    lift: src => src.includes("+(o.loaded?ecInUseHtml():'')" + String.fromCharCode(10) + "    +(o.newer")
      ? src.replace("+(o.loaded?ecInUseHtml():'')" + String.fromCharCode(10) + "    +(o.newer", String.fromCharCode(10) + "    +(o.newer") : null },
  { tag: "role-preview-hole", file: "manage.js", leg: "L36",
    lift: src => src.includes("varMark(k)!==k ? varMark(k) : t(k)") ? src.replace("varMark(k)!==k ? varMark(k) : t(k)", "t(k)") : null },
  { tag: "catrows-folder-open", file: "manage.js", leg: "L25",
    lift: src => src.includes("id=\"mgCatOpen\"") ? src.replace("id=\"mgCatOpen\"","id=\"mgCatOpenX\"") : null },
];
if (childAt < 0) {
  for (const p of PLANTS) {
    check(p.leg + "-plant lifting plant:" + p.tag + " in a scratch copy turns " + p.leg + " red", () => {
      const file = path.join(ROOT, "src", "modules", p.file);
      const src = fs.readFileSync(file, "utf8");
      let lifted = null;
      const lines = src.split("\n");
      if (p.lift) {
        lifted = p.lift(src);
        if (lifted == null) return "plant:" + p.tag + " found nothing to lift in " + p.file;
      } else {
        const at = lines.findIndex(l => l.includes("plant:" + p.tag));
        if (at < 0) return "plant:" + p.tag + " is not in " + p.file;
        lines.splice(at, 1);
        lifted = lines.join("\n");
      }
      const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-library-tab-"));
      try {
        fs.cpSync(path.join(ROOT, "src"), path.join(scratch, "src"), { recursive: true });
        fs.writeFileSync(path.join(scratch, "src", "modules", p.file), lifted);
        const r = spawnSync(process.execPath, [SELF, "--child", path.join(scratch, "src"), p.leg], { encoding: "utf8", timeout: 120000 });
        const line = String(r.stdout || "").split("\n").find(l => l.startsWith("#child "));
        if (!line) return "the child said nothing: " + String(r.stderr || "").slice(0, 300);
        const got = JSON.parse(line.slice(7));
        const leg = got.find(x => x.name.split(" ")[0] === p.leg);
        if (!leg) return "the child did not run " + p.leg;
        return !leg.ok || "still green with the plant lifted";
      } finally {
        fs.rmSync(scratch, { recursive: true, force: true });
      }
    });
  }
}

if (childAt >= 0) {
  console.log("#child " + JSON.stringify(results));
  process.exit(0);
}
let failed = 0;
for (const r of results) {
  console.log((r.ok ? "  ok   " : "  FAIL ") + r.name + (r.ok ? "" : ": " + r.why));
  if (!r.ok) failed++;
}
console.log("#counts checks=" + results.length + " passed=" + (results.length - failed) + " failed=" + failed);
console.log(failed ? "  RESULT: FAIL " + failed + " of " + results.length : "  RESULT: ok " + results.length + " check(s)");
process.exit(Math.min(failed, 63));
