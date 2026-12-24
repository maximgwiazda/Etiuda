/* THE TRUST CHECK'S WIRING INTO THE DESK, driven through the desk's own load path in bare node.
 *
 *   node tests/catalog-trust-desk.mjs     exit code is the number of failed checks, capped at 63
 *
 * WHY THIS FILE EXISTS. tests/catalog-trust.mjs proves the verifier as the desk calls it: a
 * catalog handed to src/modules/catalog-trust.js reads the state it should. It calls the module's
 * functions itself, so it cannot see whether the DESK still calls them. The verify of secure-0927
 * (2026-09-27) removed two call sites, the document kept by the boot's reader and the Library's
 * recheck, and every fast gate stayed green: the desk had stopped checking and nothing said so.
 *
 * WHAT IS DRIVEN. The same functions the page's boot and the Library call, in the order they call
 * them, over the real shell/main.js and shell/preload.js with electron stubbed, as
 * tests/catalog-trust.mjs does. The page is a small DOM written below, so that what is read is the
 * markup the desk rendered at run time: the offer bubble's `.ec-trust` line, and the Library row's `.ec-key`.
 * Buttons are pressed by their own handlers, the catalog folder and the desk file are real files
 * in a temp folder, and nothing asserts on the engine's source text.
 *
 * A LAUNCH IS A PROCESS. The desk's module state (the boot's reader, the verification cache, the
 * once-a-load recheck) lives exactly one page long, and the stored state that outlives a page is
 * the desk file on disk. So each launch is this file run again as a child with `--launch`, and a
 * reload is a new child that keeps the session store, as a reload keeps sessionStorage. A relaunch
 * starts the session empty. Accepting a catalog starts the desk again in place (hooks.restartDesk),
 * and a launch ends there as it ended at the reload that did this before: what the next page reads
 * is only what reached desk.json.
 *
 * THE MAIN PROCESS SEES A SHELL FOLDER OF ITS OWN inside the temp folder, so the places it reads
 * a catalog from are the temp folder's and never the tree's root, where a desk may keep a real one.
 *
 * NO CONTENT. The catalog is invented here; its words are placeholders.
 */
process.removeAllListeners("warning");
process.on("warning", () => {});

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { pathToFileURL, fileURLToPath } from "node:url";
import { relayizeDesk, relayMirrorOf, relayMirrorProgram, relayChannelOf } from "./relay-mirror-desk.mjs";
import { shellText, shellMain, shellRequire, shellWrite, shellParts } from "./shell-code.cjs";

const SELF = fileURLToPath(import.meta.url);
const ROOT = path.resolve(path.dirname(SELF), "..");
/* The page shows an edition written as a day as that day, short month and no letter, the year only where it is not this year's;
   the oracle's own month table, never Intl. */
const SE = s => { const m = /^(\d{4})-(\d\d)-(\d\d)[a-z]?$/.exec(String(s)); if (!m) return String(s);
  return (+m[3]) + " " + ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][+m[2] - 1] + (+m[1] === new Date().getUTCFullYear() ? "" : " " + m[1]); };
/* A launch may read the page's modules from a copy of src/ in its lab (plan.modRoot), so a plant is lifted there, never in the tree. */
let MOD_ROOT = ROOT;
const MOD = n => pathToFileURL(path.join(MOD_ROOT, "src", "modules", n)).href;
const nodeRequire = createRequire(import.meta.url);
/* Every reg call is answered by the stand-in, the policy key as not there, so no read of this machine's registry fails into a wait
   for machine policy (tests/reg-stand.cjs; review 09, finding 4). */
nodeRequire("./reg-stand.cjs").regStand(nodeRequire("node:child_process"));
/* The channel's own key function, so a key-format change in the channel reaches these legs too (E2). */
const REAL_CHANNEL = nodeRequire(path.join(ROOT, "shell", "relay", "channel.cjs"));

/* ================================================================================================
   A PAGE SMALL ENOUGH TO READ: elements, text, a parser for the markup the desk writes, and the
   selectors the load path asks for. A selector it does not know THROWS, so a gap here is a red
   launch rather than a query that quietly finds nothing.
   ================================================================================================ */
const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);
const ENT = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": "\"", "&#39;": "'", "&nbsp;": " " };
class TextNode {
  constructor(s) { this.nodeType = 3; this.data = String(s); this.parentNode = null; }
  get textContent() { return this.data.replace(/&(?:amp|lt|gt|quot|#39|nbsp);/g, m => ENT[m]); }
  remove() { if (this.parentNode) this.parentNode._drop(this); }
}
class El {
  constructor(tag, doc) {
    this.nodeType = 1; this.tagName = String(tag).toUpperCase(); this.localName = String(tag).toLowerCase();
    this.ownerDocument = doc; this.childNodes = []; this.parentNode = null; this.attrs = new Map();
    this.listeners = {}; this.style = { setProperty() {}, removeProperty() {} };
    this.offsetWidth = 0; this.offsetHeight = 0; this.scrollTop = 0; this.scrollLeft = 0;
    const self = this;
    this.classList = {
      contains: c => self._classes().includes(c),
      add: (...cs) => { const s = self._classes(); cs.forEach(c => { if (!s.includes(c)) s.push(c); }); self.setAttribute("class", s.join(" ")); },
      remove: (...cs) => { self.setAttribute("class", self._classes().filter(c => !cs.includes(c)).join(" ")); },
      toggle: (c, on) => { const want = on === undefined ? !self.classList.contains(c) : !!on;
        if (want) self.classList.add(c); else self.classList.remove(c); return want; },
    };
  }
  _classes() { return String(this.attrs.get("class") || "").split(/\s+/).filter(Boolean); }
  get children() { return this.childNodes.filter(n => n.nodeType === 1); }
  get firstElementChild() { return this.children[0] || null; }
  get id() { return this.attrs.get("id") || ""; }
  set id(v) { this.setAttribute("id", v); }
  get className() { return this.attrs.get("class") || ""; }
  set className(v) { this.setAttribute("class", v); }
  get hidden() { return this.attrs.has("hidden"); }
  set hidden(v) { if (v) this.setAttribute("hidden", ""); else this.removeAttribute("hidden"); }
  setAttribute(k, v) { this.attrs.set(String(k).toLowerCase(), String(v)); }
  getAttribute(k) { const v = this.attrs.get(String(k).toLowerCase()); return v === undefined ? null : v; }
  hasAttribute(k) { return this.attrs.has(String(k).toLowerCase()); }
  removeAttribute(k) { this.attrs.delete(String(k).toLowerCase()); }
  get isConnected() { let n = this; while (n.parentNode) n = n.parentNode; return n === this.ownerDocument.documentElement; }
  appendChild(n) { if (n.parentNode) n.parentNode._drop(n); n.parentNode = this; this.childNodes.push(n); return n; }
  insertBefore(n, ref) {
    if (n.parentNode) n.parentNode._drop(n);
    const i = ref ? this.childNodes.indexOf(ref) : -1;
    n.parentNode = this;
    if (i < 0) this.childNodes.push(n); else this.childNodes.splice(i, 0, n);
    return n;
  }
  _drop(n) { const i = this.childNodes.indexOf(n); if (i > -1) this.childNodes.splice(i, 1); n.parentNode = null; }
  remove() { if (this.parentNode) this.parentNode._drop(this); }
  contains(n) { while (n) { if (n === this) return true; n = n.parentNode; } return false; }
  get textContent() { return this.childNodes.map(n => n.textContent).join(""); }
  set textContent(s) { this.childNodes.forEach(n => { n.parentNode = null; }); this.childNodes = []; if (String(s)) this.appendChild(new TextNode(s)); }
  get innerHTML() { return this.childNodes.map(serial).join(""); }
  set innerHTML(html) { this.childNodes.forEach(n => { n.parentNode = null; }); this.childNodes = []; parseInto(this, String(html)); }
  insertAdjacentHTML(where, html) {
    const box = new El("div", this.ownerDocument);
    parseInto(box, String(html));
    const nodes = box.childNodes.slice();
    const w = String(where).toLowerCase();
    if (w === "beforeend") nodes.forEach(n => this.appendChild(n));
    else if (w === "afterbegin") nodes.reverse().forEach(n => this.insertBefore(n, this.childNodes[0] || null));
    else if (w === "beforebegin") nodes.forEach(n => this.parentNode.insertBefore(n, this));
    else if (w === "afterend") {
      const p = this.parentNode, next = p.childNodes[p.childNodes.indexOf(this) + 1] || null;
      nodes.forEach(n => p.insertBefore(n, next));
    } else throw new Error("stub page: insertAdjacentHTML " + where);
  }
  addEventListener(t, fn) { (this.listeners[t] = this.listeners[t] || []).push(fn); }
  removeEventListener(t, fn) { this.listeners[t] = (this.listeners[t] || []).filter(f => f !== fn); }
  dispatch(t, ev) { (this.listeners[t] || []).slice().forEach(fn => fn(Object.assign({ type: t, target: this,
    preventDefault() {}, stopPropagation() {} }, ev || {}))); }
  focus() { this.ownerDocument.activeElement = this; }
  /* A press by the page's own code, as the offer's panel presses the bubble's buttons: the handler, and nothing a pointer adds. */
  click() { if (typeof this.onclick === "function") this.onclick({ type: "click", target: this, preventDefault() {}, stopPropagation() {} }); this.dispatch("click"); }
  getContext() { return {}; }
  blur() {}
  getBoundingClientRect() { return { top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0 }; }
  getClientRects() { return []; }
  closest(sel) { let n = this; while (n && n.nodeType === 1) { if (matches(n, sel, null)) return n; n = n.parentNode; } return null; }
  matches(sel) { return matches(this, sel, null); }
  querySelectorAll(sel) { return queryAll(this, sel); }
  querySelector(sel) { return queryAll(this, sel)[0] || null; }
  cloneNode() { throw new Error("stub page: cloneNode"); }
  animate() { return { finished: Promise.resolve(), cancel() {}, onfinish: null }; }
  getAnimations() { return []; }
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
  TAG.lastIndex = 0;
  while ((m = TAG.exec(html))) {
    if (m.index > at) stack[stack.length - 1].appendChild(new TextNode(html.slice(at, m.index)));
    at = TAG.lastIndex;
    if (m[0].startsWith("<!--")) continue;
    if (m[1]) {
      const name = m[1].toLowerCase();
      for (let i = stack.length - 1; i > 0; i--) if (stack[i].localName === name) { stack.length = i; break; }
      continue;
    }
    const el = new El(m[2], root.ownerDocument);
    let a; ATTR.lastIndex = 0;
    while ((a = ATTR.exec(m[3] || ""))) el.setAttribute(a[1], (a[2] ?? a[3] ?? a[4] ?? "").replace(/&quot;/g, "\"").replace(/&amp;/g, "&"));
    stack[stack.length - 1].appendChild(el);
    if (!m[4] && !VOID.has(el.localName)) stack.push(el);
  }
  if (at < html.length) stack[stack.length - 1].appendChild(new TextNode(html.slice(at)));
}
/* Compound selectors joined by descendant spaces or `>`, and `:scope >` at the head, and a `:not(...)` over one simple selector. Nothing else. */
const SIMPLE = String.raw`#[\w-]+|\.[\w-]+|\[[\w-]+(?:="[^"]*")?\]`;
const COMPOUND = new RegExp("^([a-zA-Z][\\w-]*|\\*)?((?:" + SIMPLE + "|:not\\((?:" + SIMPLE + ")\\))*)$");
function parts(sel) {
  const s = String(sel).trim();
  if (s.includes(",")) throw new Error("stub page: selector list " + s);
  return s.replace(/\s*>\s*/g, " > ").split(/\s+/);
}
function compound(el, c) {
  const m = COMPOUND.exec(c);
  if (!m) throw new Error("stub page: selector " + c);
  if (m[1] && m[1] !== "*" && el.localName !== m[1].toLowerCase()) return false;
  const bits = m[2].match(new RegExp(":not\\((?:" + SIMPLE + ")\\)|" + SIMPLE, "g")) || [];
  const one = b => b[0] === "#" ? el.id === b.slice(1)
    : b[0] === "." ? el.classList.contains(b.slice(1))
    : (() => { const q = /^\[([\w-]+)(?:="([^"]*)")?\]$/.exec(b); return q[2] === undefined ? el.hasAttribute(q[1]) : el.getAttribute(q[1]) === q[2]; })();
  return bits.every(b => b.startsWith(":not(") ? !one(b.slice(5, -1)) : one(b));
}
function matches(el, sel, scope) {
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
    if (ps[i] === ":scope") throw new Error("stub page: :scope without >");
    let up = node.parentNode;
    while (up && up.nodeType === 1 && !compound(up, ps[i])) up = up.parentNode;
    if (!up || up.nodeType !== 1) return false;
    node = up;
  }
  return true;
}
/* The cut pass measures laid-out lines and nothing here is laid out, so its two lists (CUT_SEL, CUT_FOOT) find nothing. */
let CUT_LISTS = new Set();
function queryAll(root, sel) {
  if (CUT_LISTS.has(sel)) return [];
  const out = [];
  const walk = n => n.children.forEach(c => { if (matches(c, sel, root)) out.push(c); walk(c); });
  walk(root);
  return out;
}
function makeDocument() {
  const doc = { listeners: {}, visibilityState: "visible", hidden: false, readyState: "complete", activeElement: null };
  doc.createElement = t => new El(t, doc);
  doc.createElementNS = (_ns, t) => new El(t, doc);
  doc.createTextNode = s => new TextNode(s);
  doc.documentElement = new El("html", doc);
  doc.head = doc.documentElement.appendChild(new El("head", doc));
  doc.body = doc.documentElement.appendChild(new El("body", doc));
  // The page's toast host, which a load of a new edition speaks through after the desk starts again.
  doc.body.appendChild(new El("div", doc)).id = "toast";
  // The status text's event line, where what nobody pressed for is said (status-text.js).
  doc.body.appendChild(new El("div", doc)).id = "stxEvent";
  // Where a problem that stands is drawn: the wait for a newer Etiuda is one (catalog-offer.js).
  doc.body.appendChild(new El("div", doc)).id = "stxProblems";
  doc.activeElement = doc.body;
  doc.createRange = () => ({ selectNodeContents() {}, getBoundingClientRect: () => ({ top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 }) });
  doc.contains = n => doc.documentElement.contains(n);
  doc.getElementById = id => queryAll(doc.documentElement, "#" + id)[0] || null;
  doc.querySelector = sel => queryAll(doc.documentElement, sel)[0] || null;
  doc.querySelectorAll = sel => queryAll(doc.documentElement, sel);
  doc.addEventListener = (t, fn) => { (doc.listeners[t] = doc.listeners[t] || []).push(fn); };
  doc.removeEventListener = (t, fn) => { doc.listeners[t] = (doc.listeners[t] || []).filter(f => f !== fn); };
  doc.dispatch = t => (doc.listeners[t] || []).slice().forEach(fn => fn({ type: t }));
  return doc;
}

const safeStorage = {
  isEncryptionAvailable: () => true,
  encryptString: s => Buffer.from(Buffer.from(String(s), "utf8").map(b => b ^ 0x5a)),
  decryptString: b => Buffer.from(Buffer.from(b).map(x => x ^ 0x5a)).toString("utf8"),
};

/* ================================================================================================
   ONE LAUNCH: the shell's main process and preload, the page's modules, then the acts in order.
   Prints one line, `#launch {...}`, with what the page showed.
   ================================================================================================ */
async function launch(plan) {
  const LAB = plan.lab, UD = path.join(LAB, "userdata"), SHELL = path.join(LAB, "shell");
  if (plan.modRoot) MOD_ROOT = plan.modRoot;
  const obs = { errors: [], offers: [], library: [], bars: [], read: {}, reloaded: false, heldAtStart: null, heldAtEnd: null, tourDue: null };
  process.on("unhandledRejection", e => obs.errors.push("unhandled " + String(e && e.message || e).slice(0, 160)));
  process.on("uncaughtException", e => obs.errors.push("uncaught " + String(e && e.message || e).slice(0, 160)));
  const noop = () => {};
  const inert = new Proxy(function () {}, { get: () => inert, set: () => true, apply: () => undefined });
  const onHandlers = {}, invokeHandlers = {}, rendererOn = {};
  const pickBox = { answer: null };
  const bwListeners = {}, wcListeners = {};
  const pageWin = {
    isDestroyed: () => false, isMaximized: () => false, isMinimized: () => false,
    setBounds: noop, getBounds: () => ({ x: 0, y: 0, width: 1024, height: 720 }),
    show: noop, showInactive: noop, maximize: noop, focus: noop, loadFile: noop, loadURL: noop, close: noop,
    on: (t, fn) => { (bwListeners[t] = bwListeners[t] || []).push(fn); },
    once: (t, fn) => { (bwListeners[t] = bwListeners[t] || []).push(fn); },
    webContents: {
      id: 1, once: noop,
      on: (t, fn) => { (wcListeners[t] = wcListeners[t] || []).push(fn); },
      send: (ch, ...args) => { (rendererOn[ch] || []).forEach(fn => fn({}, ...args)); },
      setWindowOpenHandler: noop, getZoomLevel: () => 0, setZoomLevel: noop,
      getURL: () => "file:///C:/lab/engine/etiuda.html", reload: noop,
    },
  };
  let whenReadyResolve = noop;
  const whenReadyPromise = new Promise(r => { whenReadyResolve = r; });
  const electron = {
    app: { getPath: () => UD, setPath: noop, requestSingleInstanceLock: () => true, quit: noop, on: noop,
           getVersion: () => "0.0.0", whenReady: () => whenReadyPromise, isPackaged: false,
           commandLine: { appendSwitch: noop } },
    ipcMain: { on: (ch, fn) => { onHandlers[ch] = fn; }, handle: (ch, fn) => { invokeHandlers[ch] = fn; } },
    shell: { openPath: async () => "" },
    BrowserWindow: Object.assign(function () { return pageWin; }, { fromWebContents: () => pageWin, getAllWindows: () => [pageWin] }),
    Menu: inert,
    dialog: { showOpenDialog: async () => pickBox.answer || { canceled: true, filePaths: [] }, showSaveDialog: async () => ({ canceled: true }) },
    net: inert, protocol: inert, session: inert,
    screen: inert, systemPreferences: inert, nativeTheme: { themeSource: "system" },
    powerMonitor: { on: noop },
    globalShortcut: inert,
    safeStorage,
  };
  const quiet = { log: noop, error: noop, warn: noop, info: noop };
  const shellSrc = f => (fs.existsSync(path.join(SHELL, f)) ? fs.readFileSync(path.join(SHELL, f), "utf8") : fs.readFileSync(path.join(ROOT, "shell", f), "utf8"));
  process.env.XDG_CURRENT_DESKTOP = "GNOME"; /* so the shell's Linux keyring switch (tests/shell-office.mjs 14) stays out, on any machine */
  let latestChecks = null;
  /* A file main.js requires from beside itself is the tree's (including subdirectories such as sync/):
     the lab's shell folder holds its built-in catalogs alone. */
  const beside = n => {
    if (!path.isAbsolute(n)) return n;
    const rel = path.relative(SHELL, n);
    return rel && !rel.startsWith("..") && !path.isAbsolute(rel) ? path.join(ROOT, "shell", rel) : n;
  };
  const mockRelay = plan.mockRelay ? {
    pathKey: REAL_CHANNEL.pathKey,
    createChannel: () => ({
      start: noop, stop: async () => {}, kick: noop, online: () => true,
      program: {
        state: () => ({
          sent: plan.mockRelay.sent || {},
          refused: plan.mockRelay.refused || {},
          pending: plan.mockRelay.pending || []
        })
      }
    })
  } : null;
  const shellModule = { exports: {} };
  /* The lab's planted shell where it holds one (main.js and its parts, tests/shell-code.cjs), else the tree's. */
  const shellCode = shellText(fs.existsSync(path.join(SHELL, "main.js")) ? SHELL : path.join(ROOT, "shell"));
  new Function("require", "__dirname", "__filename", "module", "exports", "console", shellMain(shellCode) + "\nif (typeof deskTrustChecks === 'function') module.exports.deskTrustChecks = deskTrustChecks;")(
    shellRequire(n => {
      if (n === "electron") return electron;
      if (mockRelay && n.endsWith(path.join("relay", "channel.cjs"))) return mockRelay;
      return nodeRequire(beside(n));
    }, SHELL, shellCode, { console: quiet }), SHELL, path.join(SHELL, "main.js"), shellModule, shellModule.exports, quiet);
  if (typeof shellModule.exports.deskTrustChecks === "function") {
    latestChecks = shellModule.exports.deskTrustChecks();
  }

  const FRAME = { parent: null, url: "file:///C:/lab/engine/etiuda.html" };
  const ev = () => ({ sender: { id: 1, once: noop, send: noop }, senderFrame: FRAME, returnValue: undefined });
  const ipcRenderer = {
    sendSync: (ch, ...args) => { const e = ev(); if (onHandlers[ch]) onHandlers[ch](e, ...args); return e.returnValue; },
    send: (ch, ...args) => { if (onHandlers[ch]) onHandlers[ch](ev(), ...args); },
    invoke: (ch, ...args) => new Promise((ok, no) => setImmediate(() => {
      try { ok(invokeHandlers[ch] ? invokeHandlers[ch](ev(), ...args) : undefined); } catch (e) { no(e); } })),
    on: (ch, fn) => { (rendererOn[ch] = rendererOn[ch] || []).push(fn); },
  };

  /* The page's world. window IS the global object, as in a browser, so a bare addEventListener and
     window.addEventListener are one list. */
  const doc = makeDocument();
  /* Every message the toast host is given, so a load said twice is seen though the host shows only the last. */
  obs.toasts = [];
  /* Every offer bubble put on the page, so a question asked twice is seen though one bubble stands at a time. */
  obs.offersMade = 0;
  { const add = doc.body.appendChild.bind(doc.body);
    doc.body.appendChild = n => { if (n && n.id === "eCatalogOffer") obs.offersMade++; return add(n); }; }
  for (const host of [doc.getElementById("toast"), doc.getElementById("stxEvent")]) {
    ["textContent", "innerHTML"].forEach(k => { const d = Object.getOwnPropertyDescriptor(El.prototype, k);
      Object.defineProperty(host, k, { configurable: true, get() { return d.get.call(this); },
        set(v) { if (String(v)) obs.toasts.push(String(v)); d.set.call(this, v); } }); }); }
  /* The band's catalog name, where an edition left waiting wears its dot: only where a plan asks, since the scenarios
     before 74l were written against a page without it, and 72b, 72l and 72o go red with it there. */
  if (plan.band) { const band = doc.body.appendChild(new El("div", doc)); band.id = "catNow"; band.appendChild(new El("span", doc)).className = "cn-name"; }
  const winListeners = {};
  const session = new Map(Object.entries(plan.session || {}));
  Object.assign(globalThis, {
    document: doc, innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1,
    addEventListener: (t, fn) => { (winListeners[t] = winListeners[t] || []).push(fn); },
    removeEventListener: (t, fn) => { winListeners[t] = (winListeners[t] || []).filter(f => f !== fn); },
    requestAnimationFrame: fn => setTimeout(() => fn(Date.now()), 0), cancelAnimationFrame: id => clearTimeout(id),
    matchMedia: () => ({ matches: false, addEventListener: noop, removeEventListener: noop, addListener: noop, removeListener: noop }),
    getComputedStyle: () => ({ getPropertyValue: () => "" }),
    sessionStorage: { getItem: k => (session.has(k) ? session.get(k) : null), setItem: (k, v) => { session.set(k, String(v)); },
                      removeItem: k => { session.delete(k); }, key: i => [...session.keys()][i] ?? null, get length() { return session.size; } },
  });
  globalThis.window = globalThis;
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: { language: "en-US", languages: ["en-US"], platform: "Win32", userAgent: "node" } });
  /* THE DESK STARTED AGAIN, or a reload: the launch ends at the next act, its unload events fired,
     which is where a pending desk write is sent whole, as the page leaving at the end of a session. */
  /* A QUESTION STANDING OVER THE DESK: a bubble that asks, not on its way out, and not the Undo. */
  const standing = () => doc.body.children.filter(n => n.classList.contains("bub-ask") && !n.classList.contains("e-gone") && !n.classList.contains("e-notice")
    && n.id !== "eUndo" && n.getAttribute("role") !== "status").length;
  const restarted = () => {
    if (obs.reloaded) return;
    obs.reloaded = true;
    obs.askedAtRestart = standing();
    ["beforeunload", "pagehide", "unload"].forEach(t => (winListeners[t] || []).slice().forEach(fn => { try { fn({ type: t }); } catch (e) { obs.errors.push(t + " " + e.message); } }));
  };
  Object.defineProperty(globalThis, "location", { configurable: true, value: {
    href: FRAME.url, protocol: "file:", search: "", hash: "", pathname: "/C:/lab/engine/etiuda.html",
    reload: restarted } });
  const contextBridge = { exposeInMainWorld: (k, v) => { globalThis[k] = v; }, executeInMainWorld: o => o.func(...(o.args || [])) };
  new Function("require", shellSrc("preload.js"))(n => (n === "electron" ? { contextBridge, ipcRenderer, webUtils: {} } : nodeRequire(n)));

  const CUT = await import(MOD("cut-text.js"));
  CUT_LISTS = new Set([CUT.CUT_SEL, CUT.CUT_FOOT]);
  const OFFER = await import(MOD("catalog-offer.js"));
  const CF = await import(MOD("catalog-file.js"));
  const TR = await import(MOD("catalog-trust.js"));
  const ST = await import(MOD("storage.js"));
  const TOUR = await import(MOD("tour.js"));
  const DOMM = await import(MOD("dom.js"));
  const PACK = await import(MOD("pack.js"));
  const BOOT = await import(MOD("catalog-boot.js"));
  const CAT = await import(MOD("catalog.js"));
  const DLG = await import(MOD("dialog.js"));
  const APP = await import(MOD("app-state.js"));
  /* THE APP-LEVEL ACTIONS the page's boot registers in hooks.js, none of them on the trust path:
     the sample's watermark and the unsaved notice repaint the rest of the page. Named one by one,
     so a slot this path starts calling is a TypeError in 0b rather than a silent stub. */
  const HOOKS = (await import(MOD("hooks.js"))).hooks;
  const SIGNIN = await import(MOD("signin.js"));
  ["syncSampleMark", "syncSaveNotice", "flushPillState"].forEach(k => { HOOKS[k] = noop; });
  HOOKS.restartDesk = restarted;
  HOOKS.offerPickedCatalog = OFFER.eOfferPickedCatalog;
  /* Whether the desk is between conversations, as tabs.js answers it on the page: a plan that says busy starts in a conversation, and `free` ends it. */
  let busy = !!plan.busy;
  HOOKS.betweenConversations = () => !busy;
  obs.heldAtStart = TR.heldCatalogTrust();
  obs.fileAtStart = ST.nsGet("CatalogFile") || "";
  obs.tourDue = TOUR.tourDueAtBoot();

  const settle = ms => new Promise(r => setTimeout(r, ms || 300));
  const texts = (root, sel) => root.querySelectorAll(sel).map(n => n.textContent.trim());
  const readOffer = () => {
    const b = doc.getElementById("eCatalogOffer");
    /* An update names its file on the name line alone, any other offer in the found line under it too; the revision's drawing
       names it at the head of its line under the title, without the extension. */
    const found = b ? texts(b, ".ec-sub code") : [];
    return b ? { shown: true, trust: texts(b, ".ec-trust"), files: (found.length ? found : texts(b, ".ec-what b")).concat(texts(b, ".e-rv-sub").map(s => s.split(/, |\. /)[0] + ".ec")),
      warn: texts(b, ".ec-warn"), signer: texts(b, ".ec-signer"), roster: texts(b, ".ec-roster"), holds: texts(b, ".ec-holds"),
      title: texts(b, "#ecTitle")[0] || "",
      yes: texts(b, "#ecYes")[0] || "", no: texts(b, "#ecNo")[0] || "" }
      : { shown: false, trust: [], files: [], warn: [], signer: [], roster: [], holds: [], yes: "", no: "" };
  };
  const TABS = await import(MOD("tabs.js"));
  /* The one bubble at the catalog's name: its title, the leader's notes in it, its buttons. A bubble on its way out is down. */
  const readNote = () => {
    const at = doc.getElementById("catNow"), found = doc.getElementById("eRevNews"), n = found && !found.classList.contains("e-gone") ? found : null;
    return { up: !!n, title: n ? texts(n, "h3")[0] || "" : "", notes: n ? n.querySelectorAll(".e-rv-note").map(x => x.children[x.children.length - 1].textContent) : [],
      button: n ? texts(n, ".btn").join("|") : "", dot: !!at && !!at.querySelector(".cn-dot"), label: (at && at.getAttribute("aria-label")) || "",
      focus: !!n && n.contains(doc.activeElement) };
  };
  const readLibrary = () => {
    const box = doc.getElementById("mgCatList");
    return box ? box.querySelectorAll(".ec-row").map(r => {
      /* The row's state is the wrapper's, drawn or not; the mark (the shield) is drawn for a team's rows and for the warnings. MOVED: the key's
         own data-trust, and a gold key whose class was "on", with the words of the Sharing column (ec-sigw) beside it. */
      const k = r.querySelector(".ec-key"), sg = r.querySelector(".ec-sig"), state = sg ? sg.getAttribute("data-trust") || "" : "";
      return { name: (r.querySelector(".ec-name b") || { textContent: "" }).textContent,
               loaded: r.classList.contains("is-loaded"), sigw: k && k.classList.contains("s-valid") ? k.getAttribute("aria-label") : "",
               key: state ? { state: state, word: k ? k.getAttribute("aria-label") : "", shown: !!k,
                 valid: state === "valid", tip: k ? k.getAttribute("data-tip") || "" : "" } : null };
    }) : [];
  };
  const act = {
    window: async () => { whenReadyResolve(); await settle(); },
    boot: () => { OFFER.eOfferCatalogAtBoot(); OFFER.wireHostCatalogWatch(); },
    settle: () => settle(),
    offer: () => { obs.offers.push(readOffer()); },
    yes: () => { const y = doc.getElementById("ecYes"); if (!y) throw new Error("no Yes on screen"); obs.askedAtPress = standing(); y.onclick(); },
    /* YES THE MOMENT THE BUBBLE IS UP, one turn of the event loop at a time: the ring is asked in
       the turn that puts the bubble up and answers a turn later, so this press precedes the answer,
       and whether the bubble already carried its line when pressed is written down to show it. */
    yesAtOnce: async () => {
      for (let i = 0; i < 500 && !doc.getElementById("ecYes"); i++) await new Promise(r => setImmediate(r));
      const y = doc.getElementById("ecYes");
      if (!y) throw new Error("no Yes on screen");
      obs.lineAtPress = texts(doc.getElementById("eCatalogOffer"), ".ec-trust");
      obs.askedAtPress = standing();
      y.onclick();
    },
    escape: () => { const b = doc.getElementById("eCatalogOffer"); if (!b) throw new Error("no bubble to escape");
      b.dispatch("keydown", { key: "Escape" }); },
    library: async () => {
      if (!doc.getElementById("mgCatList")) { const l = doc.createElement("div"); l.id = "mgCatList"; doc.body.appendChild(l); }
      OFFER.paintCatalogList();
      await settle();
      obs.library.push(readLibrary());
    },
    /* A FILE'S BYTES REPLACED UNDER ITS OWN DATE ("file,with"): the other file copied over it and the first file's time put back. */
    swap: arg => {
      const [a, b] = String(arg).split(","), at = path.join(LAB, a), st = fs.statSync(at);
      fs.copyFileSync(path.join(LAB, b), at);
      fs.utimesSync(at, st.atime, st.mtime);
    },
    /* A host whose answer about the pinned leads never comes, as a shell that hangs would leave it. */
    hangleads: () => { globalThis.E_HOST.catalogLeads = () => new Promise(() => {}); },
    /* The team leader's key replaced while the desk runs ("key id,public"): the shell names the new one alone from here on. */
    repin: arg => { const [keyId, pub] = String(arg).split(","); globalThis.E_HOST.catalogLeads = async () => [{ keyId: keyId, public: pub }]; },
    // The Library read once a row's own wait for its check (2 s) is over, and a little more.
    librarylate: async () => {
      if (!doc.getElementById("mgCatList")) { const l = doc.createElement("div"); l.id = "mgCatList"; doc.body.appendChild(l); }
      OFFER.paintCatalogList();
      await settle(2600);
      obs.library.push(readLibrary());
    },
    // The file picker's reading half, over a file anywhere: importCatalogText is where both import routes end.
    import: file => { CF.importCatalogText(fs.readFileSync(path.join(LAB, file), "utf8"), path.basename(file)); },
    load: name => { const b = doc.querySelector("button[data-ec-load=\"" + name + "\"]"); if (!b) throw new Error("no Load for " + name); b.onclick(); },
    // A colleague's file asked for by name with a desk id as a third argument, which the loader no longer takes (board 1016).
    deskload: arg => { const [n, id] = String(arg).split(","); OFFER.loadCatalogFromFolder(n, 0, id); },
    // A file of the catalog folder loaded by name, as a relay desk's page opens its team's catalog (team-join.js).
    folderload: name => { OFFER.loadCatalogFromFolder(name, 0); },
    /* THE TOP BAR'S NAME is catalogFileName(), which paintCatNow writes into the bar; the stub page has no bar to draw in. */
    bar: () => { obs.bars.push(CF.catalogFileName()); },
    /* THE SHELL'S SEND OF THE LISTING, as it reaches the page: the shell's own answer to the listing, handed to the listener the preload registered. */
    listing: async () => {
      const rows = await ipcRenderer.invoke("etiuda:catalog-files");
      (rendererOn["etiuda:catalog-listing"] || []).forEach(fn => fn({}, rows));
      await settle();
    },
    fsop: arg => {
      const [op, a, b] = String(arg).split(","), dir = path.join(LAB, "catalogs");
      if (op === "rename") fs.renameSync(path.join(dir, a), path.join(dir, b));
      else if (op === "copy") fs.copyFileSync(path.join(dir, a), path.join(dir, b));
      else if (op === "unlink") fs.unlinkSync(path.join(dir, a));
      else throw new Error("fsop " + op);
    },
    watch: file => { const text = fs.readFileSync(path.join(LAB, file), "utf8");
      (rendererOn["etiuda:catalog-file"] || []).forEach(fn => fn({}, text, path.basename(file), path.join(LAB, "catalogs"), false, "", false)); },
    // The same, with the shell's note that the desk that wrote the file is off the team's roster.
    watchoff: file => { const text = fs.readFileSync(path.join(LAB, file), "utf8");
      (rendererOn["etiuda:catalog-file"] || []).forEach(fn => fn({}, text, path.basename(file), path.join(LAB, "catalogs"), false, "", false, "off-roster")); },
    // The team leader's note as it stands on the page, and the dot it folds into.
    readnote: () => { (obs.read.notes = obs.read.notes || []).push(readNote()); },
    closenote: () => { doc.getElementById("eRevNews").querySelectorAll("button").pop().click(); },
    // A key typed by a person somewhere on the page.
    key: () => { (doc.listeners.keydown || []).slice().forEach(fn => fn({ type: "keydown", key: "a", isTrusted: true, target: null, preventDefault: noop, stopPropagation: noop })); },
    // The bubble's filled button, which over a waiting revision is Load now.
    loadnow: () => { doc.getElementById("eRevNews").querySelectorAll("button").pop().click(); },
    // A conversation with a customer's name in it, started and ended, as the tabs hold one.
    talk: () => { busy = true; TABS.tabs.push({ id: "talk", pax: "Anna" }); },
    hush: () => { busy = false; TABS.tabs.splice(TABS.tabs.findIndex(x => x.id === "talk"), 1); },
    // The conversation in progress ends: the desk is between conversations from here on.
    free: () => { busy = false; },
    // The held catalog no longer the team leader's, as a settled answer leaves it, with the revision still waiting.
    unled: () => { ST.nsDel("CatalogLed"); },
    /* One thing that is no gap held in place of the last, in one turn, and the held catalog read just before the swap:
       the sign-in door, a tour, the timeline, a question standing, an Undo standing, the picker standing as the shell says it, or none. */
    hold: what => {
      (obs.read.holds = obs.read.holds || []).push({ was: obs.holding || "", held: bodyOf(CAT.storedCatalog(), "c-b") });
      const b = doc.body, gone = id => { const n = doc.getElementById(id); if (n) n.remove(); };
      if (what === "door") SIGNIN.signinChanged({ works: false });
      else if (obs.holding === "door") SIGNIN.signinChanged({ works: true });
      HOOKS.tourActive = () => what === "tour";
      b.classList.toggle("e-lanes", what === "lanes");
      gone("holdAsk"); gone("eUndo");
      if (what === "ask") { const n = doc.createElement("div"); n.id = "holdAsk"; n.className = "bub-ask"; b.appendChild(n); }
      if (what === "undo") { const n = doc.createElement("div"); n.id = "eUndo"; b.appendChild(n); }
      if (what === "picker" || obs.holding === "picker") (rendererOn["etiuda:pick-standing"] || []).forEach(fn => fn({}, what === "picker"));
      obs.holding = what;
    },
    /* A double-click, as offerFile sends it: the page is asked, and it answers. */
    click: file => {
      const text = fs.readFileSync(path.join(LAB, file), "utf8");
      const at = path.join(LAB, file);
      (rendererOn["etiuda:catalog-file"] || []).forEach(fn => fn({}, text, path.basename(at), path.dirname(at), true, "", false));
    },
    /* The catalog-file listener, without the boot's offer. */
    wire: () => { OFFER.wireHostCatalogWatch(); },
    /* A double-click or a drop, through the shell's own offerFile, so the roster note is the shell's. */
    openpath: file => { ipcRenderer.send("etiuda:offer-dropped", path.resolve(path.join(LAB, file))); },
    /* Import's dialog, the shell's, pointed at one file. The offer or the load lands on a later turn. */
    pickpath: file => {
      pickBox.answer = { canceled: false, filePaths: [path.resolve(path.join(LAB, file))] };
      CF.importCatalogHere();
    },
    /* A kept version, opened from the history list the shell already holds. */
    hist: async () => {
      if (!doc.getElementById("modal")) {
        const m = doc.createElement("div"), card = doc.createElement("div");
        m.id = "modal"; m.hidden = true; card.id = "modalCard"; m.appendChild(card); doc.body.appendChild(m);
        DOMM.grabDom();
        const ask = card.querySelectorAll.bind(card);
        card.querySelectorAll = sel => (/^(\.mf input|\.ctitle,)/.test(sel) ? [] : ask(sel));
      }
      HOOKS.openManage = noop;
      // Earlier versions is a page of the Library's tab, painted into the screen tabs' host.
      if (!doc.getElementById("screenHost")) doc.body.appendChild(doc.createElement("div")).id = "screenHost";
      const HIST = await import(MOD("catalog-history.js"));
      HIST.openHistory();
      for (let i = 0; i < 500 && !doc.querySelector("[data-eh-open]"); i++) await new Promise(r => setImmediate(r));
      const b = doc.querySelector("[data-eh-open]");
      if (!b) throw new Error("no version to open");
      b.onclick();
    },
    /* The cut pass needs the range grabDom takes. A refusal toast marks the toast host. */
    dom: () => { DOMM.grabDom(); },
    /* Wait until a Load's read has landed on a toast or an offer, then read the offer. */
    said: async () => {
      const host = doc.getElementById("toast");
      for (let i = 0; i < 500 && !(host && host.textContent) && !doc.getElementById("eCatalogOffer"); i++)
        await new Promise(r => setImmediate(r));
      obs.offers.push(readOffer());
    },
  };
  /* THE OFFER'S PANEL, driven as the desk drives it. `desk` is the page's own start in order, as restart.js runs it
     (the catalog applied, then the layer read), with the modal window the page has and this stub has not; the acts
     after it press the handlers the offer and the panel wired, and write down what then stood on the page. */
  const pressed = sel => doc.querySelectorAll(sel).map(n => n.getAttribute("aria-pressed"));
  const bubble = () => doc.getElementById("eCatalogOffer");
  const modalUp = () => { const m = doc.getElementById("modal"); return !!m && !m.hidden; };
  const cardRow = id => { const b = bubble(), li = b && b.querySelector("li[data-ec-id=\"" + id + "\"]"); return li ? li.textContent.trim() : null; };
  const bodyOf = (c, id) => { const m = ((c && c.cards) || []).find(x => x.id === id); return m ? String(m.en) : null; };
  const takes = () => pressed("[data-ed-take=\"1\"]").concat(pressed("[data-ed-take=\"0\"]"));
  Object.assign(act, {
    desk: () => {
      const m = doc.createElement("div"), card = doc.createElement("div");
      m.id = "modal"; m.hidden = true; card.id = "modalCard"; m.appendChild(card); doc.body.appendChild(m);
      DOMM.grabDom();
      /* The two sweeps the dialog makes over its card after wiring, which the stub's selectors cannot say (a list, and :not()),
         are the dressing of a form's text inputs and the fade of a cut line: neither is the panel's business, so each is
         answered with nothing found, and every other query still has to be one the stub knows. */
      const ask = card.querySelectorAll.bind(card);
      card.querySelectorAll = sel => (/^(\.mf input|\.ctitle,)/.test(sel) ? [] : ask(sel));
      BOOT.applyBootCatalog();
      PACK.loadPack();
      PACK.rebuildBaseCards();
      /* The cards the list would hold, as rebuild.js makes them, so the desk is not "empty" to the boot's offer (wholeThingEmpty). */
      const ov = PACK.pack.overrides || {};
      APP.setCards(PACK.BASE_M.filter(b => !b.retired).map(b => (ov[b.id] ? Object.assign({}, b, ov[b.id]) : Object.assign({}, b))));
    },
    override: () => { PACK.pack.overrides = Object.assign(PACK.pack.overrides || {}, { "c-b": plan.override }); PACK.savePack(); },
    readchange: () => {
      const b = bubble();
      obs.read.bubble = !b ? null : { hidden: b.hidden, change: b.querySelectorAll(".ec-change").length,
        counts: b.querySelectorAll(".ec-counts").map(n => ({ text: n.textContent.trim(), n: n.querySelectorAll(".ec-n").length })),
        n: texts(b, ".ec-n"), ids: b.querySelectorAll("[data-ec-id]").map(n => n.getAttribute("data-ec-id")), what: texts(b, ".ec-what")[0] || "", ed: texts(b, ".ec-ed"),
        diff: b.querySelectorAll("#ecDiff").length, own: cardRow("c-b"),
        title: texts(b, "#ecTitle")[0] || "", sub: texts(b, ".e-rv-sub")[0] || "", said: texts(b, ".e-rv-what")[0] || "" };
    },
    panel: () => {
      doc.getElementById("ecDiff").onclick();
      const card = doc.getElementById("modalCard"), g = card.querySelector("#edPane .ed-grid");
      obs.read.panel = { bubbleHidden: bubble().hidden, modal: modalUp(), cls: card.className, rows: card.querySelectorAll(".ed-row").length,
        current: texts(card, ".ed-row[aria-current=\"true\"]"), grid: g ? g.className : null, take: takes(), title: texts(card, ".modal-t")[0] || "" };
    },
    take: arg => {
      doc.querySelector("[data-ed-take=\"" + arg + "\"]").onclick();
      obs.read["take" + arg] = { take: takes(), row: texts(doc.getElementById("modalCard"), ".ed-row[aria-current=\"true\"]"), own: cardRow("c-b") };
    },
    edload: () => { doc.getElementById("edLoad").onclick(); obs.read.afterLoad = { modal: modalUp() }; },
    edkeep: () => { doc.getElementById("edKeep").onclick(); obs.read.afterKeep = { modal: modalUp() }; },
    no: () => { const n = doc.getElementById("ecNo"); if (!n) throw new Error("no decline on screen"); n.onclick(); },
    // The band's name as it stands: the dot, the words it says, where the keyboard is, and the offer's decline if one is up.
    readwait: () => {
      const at = doc.getElementById("catNow"), no = doc.getElementById("ecNo");
      (obs.read.wait = obs.read.wait || []).push({ waiting: at.classList.contains("is-waiting"), dot: !!at.querySelector(".cn-dot"),
        label: at.getAttribute("aria-label"), focus: (doc.activeElement && doc.activeElement.id) || "", offer: standing(),
        no: no ? no.textContent.trim() : null });
    },
    // The name's own handler: a waiting edition opened again, which is how a settled failure is offered a second time.
    reopen: () => {
      const at = doc.getElementById("catNow");
      if (!at || typeof at.onclick !== "function") throw new Error("the name is not waiting");
      at.onclick();
    },
    edback: () => {
      DLG.dismissModal();
      const b = bubble();
      obs.read.afterBack = { modal: modalUp(), bubble: !!b, hidden: !!b && b.hidden, focus: doc.activeElement && doc.activeElement.id };
    },
    readdesk: () => {
      const o = (PACK.pack.overrides || {})["c-b"], b = PACK.BASE_M.find(m => m.id === "c-b");
      obs.read.desk = { over: o ? JSON.parse(JSON.stringify(o)) : null, base: b ? String(b.en) : null, held: bodyOf(CAT.storedCatalog(), "c-b"),
        refused: ST.nsGet("CatalogNo") || "", standing: standing() };
    },
  });
  /* A COLLEAGUE'S FILE IN THE LIBRARY, and the panel behind its Look: each row as the list drew it, the desk's own place
     in the list (`at`) for the acts that press its buttons, and the hooks this path calls, counted rather than stubbed. */
  const readRows = () => {
    const box = doc.getElementById("mgCatList");
    return box ? box.querySelectorAll(".ec-row").map(r => {
      const b = r.querySelector(".ec-name b"), who = r.querySelector(".ec-who");
      /* The name is the bold's words less a twin's four of the key (.ec-fp); a file's dim .ec is part of its name. */
      const named = b ? b.childNodes.filter(n => !(n.classList && n.classList.contains("ec-fp"))).map(n => n.textContent).join("") : "";
      return { name: named, desk: r.classList.contains("ec-desk"), alone: r.classList.contains("ec-alone"),
               loaded: r.classList.contains("is-loaded"), file: r.getAttribute("data-ec-file"), at: r.getAttribute("data-ec-desk"),
               fp: texts(r, ".ec-fp")[0] || "", tip: who ? (who.getAttribute("data-tip") || "").replace(/&(?:amp|lt|gt|quot|#39|nbsp);/g, m => ENT[m]) : "", mine: texts(r, ".ec-mine"),
               meta: texts(r, ".ec-meta")[0] || "", acts: r.querySelectorAll("button").map(x => x.getAttribute("aria-label") || x.id),
               works: r.querySelectorAll("[data-ec-work]").length };
    }) : [];
  };
  obs.rows = [];
  Object.assign(act, {
    rows: async () => {
      if (!doc.getElementById("mgCatList")) { const l = doc.createElement("div"); l.id = "mgCatList"; doc.body.appendChild(l); }
      OFFER.paintCatalogList();
      await settle();
      obs.rows.push(readRows());
    },
    look: async at => {
      obs.backs = 0; HOOKS.openManage = () => { obs.backs++; };
      const b = doc.querySelector("button[data-ec-look=\"" + at + "\"]");
      if (!b) throw new Error("no Look on row " + at);
      b.onclick();
      await settle();
      const card = doc.getElementById("modalCard");
      obs.read.look = !modalUp() ? null : { title: texts(card, ".modal-t")[0] || "", name: texts(card, ".modal-name")[0] || "",
        heads: texts(card, ".ed-head"), rows: card.querySelectorAll(".ed-row").length, mine: pressed("[data-ed-mine]"),
        mineWord: texts(card, "[data-ed-mine]"), keep: texts(card, "#edKeep")[0] || "", load: texts(card, "#edLoad")[0] || "", ways: card.querySelectorAll("button").map(x => x.id).filter(id => /^ed(Keep|Load)$/.test(id)), take: takes() };
    },
    mine: () => {
      obs.rebuilt = obs.rebuilt || 0; HOOKS.rebuildCards = () => { obs.rebuilt++; };
      const b = doc.querySelector("[data-ed-mine]");
      if (!b) throw new Error("no take on the panel");
      b.onclick();
      obs.read.mine = (obs.read.mine || []).concat([{ pressed: pressed("[data-ed-mine]"),
        row: texts(doc.getElementById("modalCard"), ".ed-row[aria-current=\"true\"]"),
        over: JSON.parse(JSON.stringify((PACK.pack.overrides || {})[plan.card] || null)), rebuilt: obs.rebuilt }]);
    },
    // The agent's own wording of the card, as an edit made before the Look, and put away again after it.
    ownedit: which => { PACK.pack.overrides = Object.assign(PACK.pack.overrides || {}, { [plan.card]: plan[which || "own"] }); PACK.savePack(); },
    // The desk starting again in place, which is where restart.js has Look forget what it kept.
    forgetlook: async () => { (await import(MOD("desk-look.js"))).forgetLookEdits(); },
    ownclear: () => { delete (PACK.pack.overrides || {})[plan.card]; PACK.savePack(); },
    edback2: () => { doc.getElementById("edKeep").onclick(); obs.read.back = { modal: modalUp(), backs: obs.backs }; },
    over: () => { obs.read.over = JSON.parse(JSON.stringify(PACK.pack.overrides || {})); obs.read.heldId = String((CAT.storedCatalog() || {}).id || ""); },
    // A colleague's file landing while the Library is open, and the list read as it then stands, painted by nothing here.
    drop: () => {
      const at = path.join(LAB, "catalogs", plan.drop.rel);
      fs.mkdirSync(path.dirname(at), { recursive: true });
      fs.writeFileSync(at, plan.drop.text, "utf8");
      /* A desk on a relay team's mirror (a scene that put its desk there: 77c) is carried what landed, by the stand-in of
         tests/relay-mirror-desk.mjs: `catalogs` stands for the relay's copy of the team. It was the folder syncer into the desk's folder-mirror. */
      try {
        const relayRoot = path.join(LAB, "userdata", "relay");
        for (const rt of fs.existsSync(relayRoot) ? fs.readdirSync(relayRoot) : []) {
          relayMirrorProgram({ store: path.join(LAB, "catalogs"), mirror: path.join(relayRoot, rt) }).syncOnce();
        }
      } catch (e) {
        obs.errors.push("syncDrop: " + String(e && e.message || e));
      }
    },
    holdbranch: async stem => {
      const dest = path.join(LAB, "catalogs", "desks", plan.ownDeskId, stem + ".ec");
      const bak = dest + ".bak";
      if (fs.existsSync(dest)) fs.renameSync(dest, bak);
      fs.mkdirSync(dest);
      try {
        const text = fs.existsSync(bak) ? fs.readFileSync(bak, "utf8") : "";
        await ipcRenderer.invoke("etiuda:branch-write", stem, text);
      } finally {
        fs.rmdirSync(dest);
        if (fs.existsSync(bak)) fs.renameSync(bak, dest);
      }
    },
    baddoc: async stem => {
      await ipcRenderer.invoke("etiuda:branch-write", stem, "{ not valid json");
    },
    reread: async () => { await settle(); obs.rows.push(readRows()); },
    // Past the boot's own wait for its toasts (1.4 s), and a little more.
    wait: ms => settle(+ms || 1700),
    // The desk's notices as the boot shows them, each by its id and its words.
    // Dismiss on the notice of this id, pressed by its own handler.
    dismiss: id => {
      const n = doc.getElementById(id), b = n ? n.querySelectorAll("button").pop() : null;
      if (!b) throw new Error("no Dismiss on " + id);
      b.click();
    },
    notices: () => {
      PACK.showDeskNotices();
      obs.notices = doc.querySelectorAll(".e-notice").map(n => ({ id: n.id, text: n.textContent.replace(/\s+/g, " ").trim() }));
    },
  });
  for (const a of plan.acts) {
    if (obs.reloaded) break;
    const [name, arg] = String(a).split(":");
    try { await act[name](arg); } catch (e) { obs.errors.push(name + ": " + String(e && e.message || e).slice(0, 160)); }
  }
  if (obs.reloaded) await settle(+plan.linger || 50);
  obs.askedAtEnd = standing();
  obs.noteAtEnd = readNote();
  obs.heldAtEnd = TR.heldCatalogTrust();
  obs.fileAtEnd = ST.nsGet("CatalogFile") || ""; obs.fromAtEnd = ST.nsGet("CatalogFrom") || "";
  obs.pinAtEnd = (() => { try { return JSON.parse(ST.lsGet("eCatalog") || "{}").pin || ""; } catch { return ""; } })();
  obs.heldRev = (() => { try { const d = JSON.parse(ST.lsGet("eCatalog") || "{}"); return d && d.rev != null ? d.rev : null; } catch { return null; } })();
  obs.heldId = (() => { try { return String(JSON.parse(ST.lsGet("eCatalog") || "{}").id || ""); } catch { return ""; } })();
  // The marks a loaded edition leaves on the cards it brought (edition-marks.js), counted by key.
  obs.editionMarks = ST.lsKeys().filter(k => /EditionMarks$/.test(k) && ST.lsGet(k)).length;
  obs.editionName = (() => { const k = ST.lsKeys().find(k => /EditionMarks$/.test(k) && ST.lsGet(k));
    try { const m = k ? JSON.parse(ST.lsGet(k)) : null; return m ? { e: m.e, r: m.r } : null; } catch { return null; } })();
  obs.toast = (doc.getElementById("toast") && doc.getElementById("toast").textContent) || (doc.getElementById("stxEvent") && doc.getElementById("stxEvent").textContent) || (doc.getElementById("stxProblems") && doc.getElementById("stxProblems").textContent) || "";
  obs.session = Object.fromEntries(session);
  process.stdout.write("#launch " + JSON.stringify(obs) + "\n", () => process.exit(0));
}

if (process.argv[2] === "--launch") {
  await launch(JSON.parse(process.argv[3]));
} else {
  await parent();
}

/* ================================================================================================
   THE CHECKS: each scenario a temp folder of its own, a desk file, a catalog folder and launches.
   ================================================================================================ */
async function parent() {
  const PLANTS_OFF = process.env.ETIUDA_PLANTS === "off";
  const EXPECTED = 145 + 6 + 16 + 3 + (PLANTS_OFF ? 0 : 3 + 7 + 8 + 2 + 3); /* 75w3, 75w4 and 75w7 with plants on; 78e; r17a to r17d, r17f and r17g, and r17e (a plant) with plants on; 82a to 82o, 82q and 82r, and 82p1 to 82p8, 82p10 and 82p11 with plants on; 1150gp and 1150hp with plants on */
  let asserted = 0, failed = 0;
  const check = (ok, line) => { asserted++; if (ok) console.log("  ok   " + line); else { failed++; console.log("  FAIL " + line); } };

  const V2 = await import(MOD("catalog-v2.js"));
  const pair = crypto.generateKeyPairSync("ed25519");
  const KEY_ID = "trust-desk-harness", ID = "lamp-shop";
  const pubHex = k => k.export({ type: "spki", format: "der" }).subarray(-32).toString("hex");
  /* A public key as the desk names it: the first 16 hex of the SHA-256 of the raw key, in fours. */
  const foursOf = hex => crypto.createHash("sha256").update(Buffer.from(hex, "hex")).digest("hex").slice(0, 16).replace(/(.{4})(?=.)/g, "$1 ");
  const NL = String.fromCharCode(10);
  /* Invented, and nothing of a real catalog: two shelves and three cards. */
  const payload = (date, name) => ({
    format: 2, kind: "etiuda-catalog", id: ID, rev: 1, name: name || "Lamp Shop", date: date,
    langs: [{ code: "en", label: "EN" }],
    tags: [{ id: "t-op", kind: "shelf", label: { en: "Openers" } }, { id: "t-rt", kind: "shelf", label: { en: "Returns" } }],
    cards: [
      { id: "c-warm", shelf: "t-op", bodyShape: "plain", title: { en: "Warm opening" }, body: { en: "Good day." } },
      { id: "c-steps", shelf: "t-rt", bodyShape: "steps", title: { en: "Refund steps" },
        body: { en: "[step]" + NL + "Ask." + NL + NL + "[step]" + NL + "Raise." } },
      { id: "c-close", shelf: "t-op", bodyShape: "plain", title: { en: "Closing" }, body: { en: "Goodbye." } },
    ],
  });
  const sign = doc => { const o = JSON.parse(JSON.stringify(doc)); delete o.hash;
    o.sig = { alg: V2.V2_SIG_ALG, keyId: KEY_ID }; o.sig.value = crypto.sign(null, Buffer.from(V2.v2SignedBytes(o)), pair.privateKey).toString("hex"); return o; };
  const bend = doc => { const o = JSON.parse(JSON.stringify(doc)); o.name = o.name + " again"; return o; };
  const ring = JSON.stringify({ format: V2.V2_RING_FORMAT, kind: V2.V2_RING_KIND,
    keys: [{ catalog: ID, keyId: KEY_ID, alg: V2.V2_SIG_ALG, public: pubHex(pair.publicKey) }] });

  const labs = [];
  const scenario = files => {
    const lab = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-trust-desk-"));
    labs.push(lab);
    ["userdata", "catalogs", "shell"].forEach(d => fs.mkdirSync(path.join(lab, d)));
    /* Motion off, so a reload and a dismissal happen at once; the tour marked as done, so the boot's
       offer is not waiting behind it (0a says whether it is). */
    fs.writeFileSync(path.join(lab, "userdata", "desk.json"), JSON.stringify({ kind: "etiuda-desk", schema: 1,
      keys: { eCatalogFolder: path.join(lab, "catalogs"), eUiLang: "en", eMotionOff: "1", eTourDone_v3: "1", eTourInvite_v3: "1", eFirstSigninSeen: "1" } }), "utf8");
    /* Oldest first: a file's age is its place in the folder's newest-first order. */
    let t = Date.now() / 1000 - 3600;
    files.forEach(([name, doc]) => { const f = path.join(lab, name); fs.writeFileSync(f, typeof doc === "string" ? doc : JSON.stringify(doc), "utf8"); fs.utimesSync(f, t, t); t += 60; });
    return lab;
  };
  const launches = [];
  let session = {};
  const run = (lab, acts, carry, extra) => {
    const r = spawnSync(process.execPath, [SELF, "--launch", JSON.stringify(Object.assign({ lab, acts, session: carry ? session : {} }, extra || {}))],
      { encoding: "utf8", timeout: 30000, windowsHide: true });
    const line = String(r.stdout || "").split(/\r?\n/).find(l => l.startsWith("#launch "));
    let obs = null;
    try { obs = line ? JSON.parse(line.slice(8)) : null; } catch { obs = null; }
    if (!obs) obs = { errors: ["no launch line, exit " + r.status + " " + String(r.stderr || "").split(/\r?\n/).slice(0, 3).join(" | ")],
                      offers: [], library: [], reloaded: false };
    session = obs.session || {};
    launches.push(obs);
    return obs;
  };
  const row = (obs, file, i) => ((obs.library[i || 0]) || []).find(r => r.name === file) || null;
  const said = r => (r && r.key) ? r.key.state + (r.key.shown ? " shown " : " unmarked ") + r.key.word + " \"" + r.key.tip + "\"" : "no key";
  const CHANGED = /changed since it was signed/, UNKNOWN_KEY = /does not know/;

  try {
    /* 1: THE BOOT'S OFFER. A file changed since it was signed, found in the folder on an empty desk. */
    const lab1 = scenario([["catalogs/lamp.ec", bend(sign(payload("2026-09-01")))], ["catalogs/etiuda-ring.json", ring]]);
    const b1 = run(lab1, ["boot", "settle", "offer", "yes", "settle"]);
    const o1 = b1.offers[0] || {};
    check(o1.shown && o1.trust.length === 1 && CHANGED.test(o1.trust[0]),
      "1a the boot's offer of a file changed since it was signed says so in its bubble: " + JSON.stringify(o1.trust || null));
    const b1b = run(lab1, ["library"], true);
    const r1 = row(b1b, "lamp.ec");
    check(b1.reloaded && !!r1 && r1.loaded && r1.key && r1.key.state === V2.V2_SIG_INVALID && !r1.key.valid && !r1.key.shown,
      "1b accepted, the desk starts again with it and the Library's loaded row reads changed since signed and wears no mark, a person's own catalog having none in any state (MOVED: a grey key whose bubble said it was changed): " + said(r1));

    /* 2: A SIGNED CATALOG HELD, then an unsigned edition handed by the watch, then an older edition
       loaded from the Library's list with Yes pressed before its check has answered. */
    const lab2 = scenario([["catalogs/lamp-1.ec", bend(sign(payload("2026-08-01")))], ["catalogs/lamp-2.ec", sign(payload("2026-09-01"))],
      ["catalogs/etiuda-ring.json", ring], ["lamp-3.ec", payload("2026-09-15")]]);
    const c2 = run(lab2, ["boot", "settle", "offer", "yes", "settle"]);
    const c2b = run(lab2, ["boot", "watch:lamp-3.ec", "settle", "offer", "escape", "library", "load:lamp-1.ec", "yesAtOnce", "settle"], true);
    const o2 = c2.offers[0] || {};
    check(o2.shown && o2.trust.length === 0 && c2.reloaded && c2b.heldAtStart === V2.V2_SIG_VALID,
      "2a a valid signature is said nowhere in the offer and is what the desk holds once it has started again: "
      + JSON.stringify(o2.trust || null) + ", held " + JSON.stringify(c2b.heldAtStart));
    const o2b = c2b.offers[0] || {};
    check(o2b.shown && o2b.trust.length === 1 && /is signed, and this revision is not/.test(o2b.trust[0]),
      "2b an unsigned edition the watch hands over a signed catalog is offered as undoing the signature: " + JSON.stringify(o2b.trust || null));
    const c2c = run(lab2, ["library"], true);
    const r2 = row(c2c, "lamp-1.ec");
    check(c2b.reloaded && Array.isArray(c2b.lineAtPress) && c2b.lineAtPress.length === 0
      && !!r2 && r2.loaded && r2.key && r2.key.state === V2.V2_SIG_INVALID,
      "2c an edition loaded from the Library, Yes pressed before its check answered, is the state its row says: " + said(r2)
      + ", the bubble's line at the press " + JSON.stringify(c2b.lineAtPress === undefined ? null : c2b.lineAtPress));

    /* 6: AN OFFER'S YES TAKES ITS QUESTION DOWN BEFORE THE DESK STARTS AGAIN, on each route that ends
       in that one Yes: the boot's find (1), a Library row over a loaded catalog (2), and a file picked
       over a loaded catalog, here. One standing at the press is what shows the count can see one. */
    const p6 = run(lab2, ["import:lamp-3.ec", "settle", "offer", "yes", "settle"], true);
    const down = o => o.askedAtPress === 1 && o.reloaded && o.askedAtRestart === 0 && o.askedAtEnd === 0;
    const asked = o => JSON.stringify({ press: o.askedAtPress, start: o.askedAtRestart, end: o.askedAtEnd, started: o.reloaded });
    check(down(b1), "6a the boot's offer, answered Yes, is down before the desk starts again: " + asked(b1));
    check(down(c2b), "6b a Library row loaded over a catalog, answered Yes, is down before the desk starts again: " + asked(c2b));
    check(!!(p6.offers[0] || {}).shown && down(p6),
      "6c a file picked over a loaded catalog, answered Yes, is down before the desk starts again: " + asked(p6));

    /* 3: THE LIBRARY ON AN EMPTY DESK loads a file at once, without a question. An unsigned file that
       is not the folder's newest, so the Library's recheck of the newest cannot stand in for it. */
    const lab3 = scenario([["catalogs/lamp-u.ec", payload("2026-08-01")], ["catalogs/lamp-a.ec", sign(payload("2026-09-01"))],
      ["catalogs/etiuda-ring.json", ring]]);
    const d3 = run(lab3, ["boot", "library", "load:lamp-u.ec", "settle"]);
    const d3b = run(lab3, ["library"], true);
    const r3 = row(d3b, "lamp-u.ec");
    check(d3.reloaded && !!r3 && r3.loaded && r3.key && r3.key.state === V2.V2_SIG_NONE && !r3.key.valid && !r3.key.shown,
      "3a a file loaded at once from the Library on an empty desk reads unsigned on its row and wears no mark, a person's own catalog having none (MOVED: a grey key named Unsigned): " + said(r3));
    const r3a = row(d3b, "lamp-a.ec");
    check(!!r3a && !r3a.loaded && r3a.key && r3a.key.state === V2.V2_SIG_VALID && r3a.key.valid && !r3a.key.shown,
      "3b a folder file nobody has loaded is checked as a load would check it: its row reads valid, and wears no mark on a desk with no team"
      + " (MOVED: a gold key named Signed, whose bubble named the key that signed it by the print of its public): " + said(r3a));

    /* 4: A RING PLACED AFTER LOADING. The key is unknown until the ring is there, and the next
       launch's Library reads it again. */
    const lab4 = scenario([["catalogs/lamp.ec", sign(payload("2026-09-01"))]]);
    const e4 = run(lab4, ["boot", "settle", "offer", "yes", "settle"]);
    const o4 = e4.offers[0] || {};
    check(o4.shown && o4.trust.length === 1 && UNKNOWN_KEY.test(o4.trust[0]),
      "4a with no ring, the boot's offer says the key is one this computer does not know: " + JSON.stringify(o4.trust || null));
    const e4b = run(lab4, ["library"], true);
    const r4 = row(e4b, "lamp.ec");
    check(e4.reloaded && !!r4 && r4.loaded && r4.key && r4.key.state === V2.V2_SIG_UNKNOWN && !r4.key.shown,
      "4b and the loaded row reads the same and wears no mark (MOVED: the grey key whose bubble said the same), which is what 4c must see turn valid: " + said(r4));
    fs.writeFileSync(path.join(lab4, "catalogs", "etiuda-ring.json"), ring, "utf8");
    const e4c = run(lab4, ["library"]);
    const r4c = row(e4c, "lamp.ec");
    check(!!r4c && r4c.loaded && r4c.key && r4c.key.state === V2.V2_SIG_VALID && r4c.key.valid
      && e4c.heldAtStart === V2.V2_SIG_UNKNOWN && e4c.heldAtEnd === V2.V2_SIG_VALID,
      "4c the ring placed, a relaunched Library reads the loaded catalog again and its key turns gold: "
      + (r4c ? said(r4c) : "no row") + ", held " + e4c.heldAtStart + " then " + e4c.heldAtEnd);

    /* 5: THE BOOT'S READER REFUSES THE NEWEST FILE and the shell hands the next; the offer is about
       that one, and its signature is the one read. */
    const refused = sign(payload("2026-09-20"));
    refused.cards[0].shelf = "t-nowhere";
    const lab5 = scenario([["catalogs/lamp.ec", bend(sign(payload("2026-09-01")))], ["catalogs/lamp-new.ec", refused],
      ["catalogs/etiuda-ring.json", ring]]);
    const f5 = run(lab5, ["boot", "settle", "offer"]);
    const o5 = f5.offers[0] || {};
    check(o5.shown && o5.files.includes("lamp.ec") && o5.trust.length === 1 && CHANGED.test(o5.trust[0]),
      "5a a boot whose newest file is refused offers the next, with that file's signature: "
      + JSON.stringify(o5.files || null) + " " + JSON.stringify(o5.trust || null));

    /* 0: WHAT EVERY LAUNCH ABOVE RESTS ON. */
    check(launches.length === 12 && launches.every(o => o.tourDue === false),
      "0a no launch had the tour due, so no offer waited behind it: " + launches.map(o => o.tourDue).join(","));
    const errs = launches.flatMap(o => o.errors || []);
    check(!errs.length,
      "0b every launch ran its acts without an error" + (errs.length ? ": " + errs.length + ", first " + errs[0] : ""));

    /* 71: A CATALOG STORED BEFORE THE PIN EXISTED is pinned from the file the boot finds in use, where that file is
       the stored catalog unchanged, and from nothing else. The desk file is edited on disk between launches, as a
       build older than the pin left it. */
    const sha = b => crypto.createHash("sha256").update(b).digest("hex");
    const stored = (lab, change) => {
      const f = path.join(lab, "userdata", "desk.json"), d = JSON.parse(fs.readFileSync(f, "utf8"));
      const c = JSON.parse(d.keys.eCatalog); change(c); d.keys.eCatalog = JSON.stringify(c);
      fs.writeFileSync(f, JSON.stringify(d), "utf8");
      return c;
    };
    const first = sign(payload("2026-09-01"));
    const lab71 = scenario([["catalogs/lamp.ec", first], ["catalogs/etiuda-ring.json", ring]]);
    const a71 = run(lab71, ["boot", "settle", "offer", "yes", "settle"]);
    const wantPin = "sha256:" + sha(V2.v2SignedBytes(first));
    const held = stored(lab71, c => { delete c.pin; });
    const b71 = run(lab71, ["boot", "settle"], true);
    check(a71.reloaded && !held.pin && b71.pinAtEnd === wantPin,
      "71a a catalog stored with no pin is pinned at boot from the file in use, where that is the stored catalog unchanged: sha256 over the engine's signed bytes of the file ("
      + b71.pinAtEnd.slice(0, 15) + ", expected " + wantPin.slice(0, 15) + ")");
    const lab71b = scenario([["catalogs/lamp.ec", first], ["catalogs/etiuda-ring.json", ring]]);
    run(lab71b, ["boot", "settle", "offer", "yes", "settle"]);
    stored(lab71b, c => { delete c.pin; });
    const edited = JSON.parse(JSON.stringify(first)); edited.cards[0].title.en = "Warm opening, reworded"; delete edited.hash;
    fs.writeFileSync(path.join(lab71b, "catalogs", "lamp.ec"), JSON.stringify(sign(edited)), "utf8");
    const c71 = run(lab71b, ["boot", "settle", "offer"], true);
    check(c71.pinAtEnd === "" && (c71.offers[0] || {}).shown === true,
      "71b THE CONTROL: where the file in the folder is no longer the stored catalog (reworded since), nothing is pinned from it, and it is offered as the update it is (pin " + JSON.stringify(c71.pinAtEnd) + ")");
    const lab71c = scenario([["catalogs/lamp.ec", first], ["catalogs/etiuda-ring.json", ring]]);
    run(lab71c, ["boot", "settle", "offer", "yes", "settle"]);
    const planted = "sha256:" + "00".repeat(32);
    stored(lab71c, c => { c.pin = planted; });
    const d71 = run(lab71c, ["boot", "settle"], true);
    check(d71.pinAtEnd === planted && wantPin !== planted,
      "71c THE CONTROL: a catalog already pinned keeps the pin it has (" + d71.pinAtEnd.slice(0, 15) + ")");

    /* 72: THE LISTING THE SHELL SENDS, and what the page decides from it, over the catalog in use. */
    const sha8 = x => sha(Buffer.from(x)).slice(0, 8);
    const withRev = (doc, rev) => Object.assign({}, doc, { rev: rev });
    const later = (lab, name, secs) => { const f = path.join(lab, "catalogs", name); const t = Date.now() / 1000 + secs; fs.utimesSync(f, t, t); };
    const wanted = payload("2026-09-01");
    /* A desk's genuine file: its own key, its id from the key, the prefix over the engine's signed bytes. */
    const deskFile = (lab, doc, who, claim) => {
      const pr = crypto.generateKeyPairSync("ed25519");
      const raw = pr.publicKey.export({ type: "spki", format: "der" }).subarray(-32);
      const id = "k-" + sha(raw).slice(0, 16);
      const d = Object.assign({}, doc, { id: claim ? doc.id : id + "-" + sha8(doc.id), modified: true, desk: { id: id, name: who, key: raw.toString("hex"), box: "ef".repeat(32) } });
      d.sig = { alg: "Ed25519", keyId: id };
      d.sig.value = crypto.sign(null, Buffer.concat([Buffer.from("etiuda-desk-branch" + NL), Buffer.from(V2.v2SignedBytes(d))]), pr.privateKey).toString("hex");
      const dir = path.join(lab, "catalogs", "desks", id);
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, "colleague.ec"), JSON.stringify(d), "utf8");
      return d;
    };
    const accepted = () => {
      const lab = scenario([["catalogs/lamp.ec", wanted], ["catalogs/etiuda-ring.json", ring]]);
      run(lab, ["boot", "settle", "offer", "yes", "settle"]);
      return lab;
    };

    const lab72 = accepted();
    const a72 = run(lab72, ["boot", "bar", "listing", "fsop:rename,lamp.ec,lamp-renamed.ec", "listing", "bar", "offer"], true);
    check(a72.bars[0] === "lamp.ec" && a72.bars[1] === "lamp-renamed.ec" && a72.fileAtEnd === "lamp-renamed.ec" && a72.fromAtEnd === "lamp-renamed.ec"
        && !(a72.offers[0] || {}).shown && !a72.reloaded,
      "72a the file in use renamed under a running desk: the top bar and the remembered name follow, with no offer and no start again (bar " + JSON.stringify(a72.bars) + ", remembered " + JSON.stringify(a72.fileAtEnd) + ")");
    const c72 = run(lab72, ["boot", "bar", "library"], true);
    const lib72 = row(c72, "lamp-renamed.ec");
    check(c72.fileAtStart === "lamp-renamed.ec" && c72.bars[0] === "lamp-renamed.ec" && !!lib72 && lib72.loaded,
      "72b and a restart after it shows the new name, in the bar and as the Library's loaded row (" + JSON.stringify(c72.bars) + ")");

    const lab72b = accepted();
    fs.renameSync(path.join(lab72b, "catalogs", "lamp.ec"), path.join(lab72b, "catalogs", "lamp-while-closed.ec"));
    const d72 = run(lab72b, ["boot", "bar", "listing", "bar", "offer"], true);
    check(d72.bars[0] === "lamp.ec" && d72.bars[1] === "lamp-while-closed.ec" && d72.fileAtEnd === "lamp-while-closed.ec" && !(d72.offers[0] || {}).shown && !d72.reloaded,
      "72c a rename made while the desk was closed is followed at boot, from the listing the shell sends then (" + JSON.stringify(d72.bars) + ")");

    const lab72c = accepted();
    const e72 = run(lab72c, ["boot", "listing", "fsop:copy,lamp.ec,lamp-copy.ec", "listing", "bar", "offer"], true);
    check(e72.fileAtEnd === "lamp.ec" && e72.bars[0] === "lamp.ec" && !(e72.offers[0] || {}).shown,
      "72d THE CONTROL: a copy beside the old file is not followed, and is not offered (remembered " + JSON.stringify(e72.fileAtEnd) + ")");

    const lab72d = accepted();
    fs.writeFileSync(path.join(lab72d, "catalogs", "lamp-v2.ec"), JSON.stringify(withRev(wanted, 2)), "utf8");
    later(lab72d, "lamp-v2.ec", -7200);
    const f72 = run(lab72d, ["boot", "listing", "offer"], true);
    const o72 = f72.offers[0] || {};
    check(o72.shown === true && o72.files.includes("lamp-v2.ec") && f72.fileAtEnd === "lamp.ec",
      "72e a higher edition of the catalog in use under another name and an older date is offered (" + JSON.stringify(o72.files || null) + ")");
    const signedHigher = sign(Object.assign({}, payload("2026-09-01"), { rev: 2, date: "2026-09-20" }));
    const lab72p = scenario([["catalogs/lamp.ec", sign(payload("2026-09-01"))], ["catalogs/etiuda-ring.json", ring]]);
    run(lab72p, ["boot", "settle", "offer", "yes", "settle"]);
    fs.writeFileSync(path.join(lab72p, "catalogs", "lamp-v2.ec"), JSON.stringify(signedHigher), "utf8");
    later(lab72p, "lamp-v2.ec", -7200);
    const p72 = run(lab72p, ["boot", "listing", "offer", "readwait", "fsop:unlink,lamp-v2.ec", "listing", "offer", "readwait"], true, { band: true });
    const up72 = ((p72.read || {}).wait || [])[0] || {}, down72 = ((p72.read || {}).wait || [])[1] || {};
    check((p72.offers[0] || {}).shown === true && up72.waiting === true && up72.dot === true && up72.offer === 1
      && (p72.offers[1] || {}).shown === false && down72.waiting === false && down72.dot === false && down72.offer === 0
      && p72.fileAtEnd === "lamp.ec" && !(p72.errors || []).length,
      "72p the offer of a higher edition, and the waiting dot beside the name, go when that file leaves the listing (before "
      + JSON.stringify({ shown: (p72.offers[0] || {}).shown, waiting: up72.waiting, dot: up72.dot, offer: up72.offer })
      + ", after " + JSON.stringify({ shown: (p72.offers[1] || {}).shown, waiting: down72.waiting, dot: down72.dot, offer: down72.offer }) + ")");
    const lab72q = scenario([["catalogs/lamp.ec", sign(payload("2026-09-01"))], ["catalogs/etiuda-ring.json", ring]]);
    run(lab72q, ["boot", "settle", "offer", "yes", "settle"]);
    fs.writeFileSync(path.join(lab72q, "catalogs", "lamp-v2.ec"), JSON.stringify(signedHigher), "utf8");
    later(lab72q, "lamp-v2.ec", -7200);
    const q72 = run(lab72q, ["boot", "listing", "offer", "readwait", "fsop:rename,lamp-v2.ec,lamp-v2b.ec", "listing", "offer", "readwait"], true, { band: true });
    const stay0 = ((q72.read || {}).wait || [])[0] || {}, stay1 = ((q72.read || {}).wait || [])[1] || {};
    check((q72.offers[0] || {}).shown === true && stay0.waiting === true && stay0.dot === true && stay0.offer === 1
      && (q72.offers[1] || {}).shown === true && stay1.waiting === true && stay1.dot === true && stay1.offer === 1
      && q72.fileAtEnd === "lamp.ec" && !(q72.errors || []).length,
      "72q the same bytes under a new name keep that offer and that dot (after " + JSON.stringify({ shown: (q72.offers[1] || {}).shown, waiting: stay1.waiting, dot: stay1.dot }) + ")");
    const lab72e = accepted();
    const reworded = JSON.parse(JSON.stringify(wanted)); reworded.cards[0].title.en = "Warm opening, reworded";
    fs.writeFileSync(path.join(lab72e, "catalogs", "lamp-same.ec"), JSON.stringify(reworded), "utf8");
    later(lab72e, "lamp-same.ec", -7200);
    const g72 = run(lab72e, ["boot", "listing", "offer"], true);
    check(!(g72.offers[0] || {}).shown,
      "72f THE CONTROL: the same edition number under another name, its words different, is no higher edition, so nothing is offered");

    const lab72f = accepted();
    deskFile(lab72f, withRev(wanted, 5), "Ala", true);
    const h72 = run(lab72f, ["boot", "listing", "offer"], true);
    const lib72f = run(lab72f, ["library"], true);
    check(!(h72.offers[0] || {}).shown && h72.fileAtEnd === "lamp.ec" && !((lib72f.library[0] || []).some(r => r.name === "colleague.ec")),
      "72g a colleague's file, genuine, claiming the id in use and of a higher edition, is never offered nor followed, and has no row in the Library (" + ((lib72f.library[0] || []).map(r => r.name).join(",")) + ")");

    /* A successor: grown from the catalog in use, valid under the ring. */
    const successor = id => { const d = JSON.parse(JSON.stringify(payload("2026-09-20"))); d.id = id; d.rev = 1;
      d.grew = { id: ID, rev: 1, sha: "sha256:" + "cd".repeat(32) }; return sign(d); };
    const ringWith = ids => JSON.stringify({ format: V2.V2_RING_FORMAT, kind: V2.V2_RING_KIND,
      keys: [ID].concat(ids).map(c => ({ catalog: c, keyId: KEY_ID, alg: V2.V2_SIG_ALG, public: pubHex(pair.publicKey) })) });
    const lab72g = accepted();
    fs.writeFileSync(path.join(lab72g, "catalogs", "lamp-next.ec"), JSON.stringify(successor("lamp-next")), "utf8");
    later(lab72g, "lamp-next.ec", -7200);
    fs.writeFileSync(path.join(lab72g, "catalogs", "etiuda-ring.json"), ringWith(["lamp-next"]), "utf8");
    const i72 = run(lab72g, ["boot", "listing", "settle", "offer"], true);
    check(((i72.offers[0] || {}).files || []).includes("lamp-next.ec"),
      "72h a file valid under the ring whose grown-from id names the catalog in use is offered (" + JSON.stringify((i72.offers[0] || {}).files || null) + ")");
    fs.writeFileSync(path.join(lab72g, "catalogs", "etiuda-ring.json"), ring, "utf8");
    const j72 = run(lab72g, ["boot", "listing", "settle", "offer"], true);
    check(!((j72.offers[0] || {}).files || []).includes("lamp-next.ec"),
      "72i THE CONTROL: the same file with no ring line for it is not offered");

    /* This desk's own file of the catalog in use: its identity is the public half in the envelope. */
    const lab72h = accepted();
    const rawPub = Buffer.alloc(32, 9), own = "k-" + sha(rawPub).slice(0, 16);
    const envFile = path.join(lab72h, "userdata", "desk.json"), env = JSON.parse(fs.readFileSync(envFile, "utf8"));
    env.branch = { sign: { pub: rawPub.toString("hex"), priv: "sealed" }, box: { pub: "ef".repeat(32), priv: "sealed" } };
    fs.writeFileSync(envFile, JSON.stringify(env), "utf8");
    const ownId = own + "-" + sha8(ID), theirs = "k-0123456789abcdef-" + sha8(ID);
    fs.writeFileSync(path.join(lab72h, "catalogs", "from-mine.ec"), JSON.stringify((() => { const d = successor("lamp-from-mine"); return d; })()), "utf8");
    const fromMine = JSON.parse(fs.readFileSync(path.join(lab72h, "catalogs", "from-mine.ec"), "utf8")); delete fromMine.sig; delete fromMine.hash;
    fromMine.grew.id = ownId;
    fs.writeFileSync(path.join(lab72h, "catalogs", "from-mine.ec"), JSON.stringify(sign(fromMine)), "utf8");
    fs.writeFileSync(path.join(lab72h, "catalogs", "etiuda-ring.json"), ringWith(["lamp-from-mine"]), "utf8");
    later(lab72h, "from-mine.ec", -7200);
    const k72 = run(lab72h, ["boot", "listing", "settle", "offer"], true);
    check(((k72.offers[0] || {}).files || []).includes("from-mine.ec"),
      "72j a file valid under the ring that grew from this desk's own file of the catalog in use is offered (" + JSON.stringify((k72.offers[0] || {}).files || null) + ")");
    fromMine.grew.id = theirs; delete fromMine.sig; delete fromMine.hash;
    fs.writeFileSync(path.join(lab72h, "catalogs", "from-mine.ec"), JSON.stringify(sign(fromMine)), "utf8");
    later(lab72h, "from-mine.ec", -7200);
    const l72 = run(lab72h, ["boot", "listing", "settle", "offer"], true);
    check(!((l72.offers[0] || {}).files || []).includes("from-mine.ec"),
      "72k THE CONTROL: one that grew from another desk's file of it is not");
    /* A file taken away and a higher edition under another name is no rename: the bytes are not the pin. */
    const lab72n = accepted();
    const reworded2 = JSON.parse(JSON.stringify(wanted)); reworded2.cards[0].title.en = "Warm opening, edited in place";
    fs.copyFileSync(path.join(lab72n, "catalogs", "lamp.ec"), path.join(lab72n, "catalogs", "lamp-kept.ec"));
    later(lab72n, "lamp-kept.ec", -7200);
    fs.writeFileSync(path.join(lab72n, "catalogs", "lamp.ec"), JSON.stringify(reworded2), "utf8");
    const n72 = run(lab72n, ["boot", "listing", "fsop:rename,lamp-kept.ec,lamp-kept2.ec", "listing"], true);
    check(n72.fileAtEnd === "lamp.ec",
      "72n THE CONTROL: the old file still there, edited in place, and a copy of its earlier bytes under another name is not followed (remembered " + JSON.stringify(n72.fileAtEnd) + ")");
    const lab72i = accepted();
    fs.unlinkSync(path.join(lab72i, "catalogs", "lamp.ec"));
    fs.writeFileSync(path.join(lab72i, "catalogs", "lamp-v2.ec"), JSON.stringify(withRev(wanted, 2)), "utf8");
    const m72 = run(lab72i, ["boot", "listing", "offer"], true);
    check(m72.fileAtEnd === "lamp.ec" && ((m72.offers[0] || {}).files || []).includes("lamp-v2.ec"),
      "72m THE CONTROL: the file in use gone and another edition of it under a new name is offered and not followed as a rename (remembered " + JSON.stringify(m72.fileAtEnd) + ")");
    /* A colleague's genuine file of this catalog, named by its stem as the design names it, beside the rename of the file in use. */
    const labP1 = accepted();
    deskFile(labP1, Object.assign({}, wanted, { id: ID + "-x" }), "Ola");
    const dd = path.join(labP1, "catalogs", "desks"), did = fs.readdirSync(dd)[0];
    fs.renameSync(path.join(dd, did, "colleague.ec"), path.join(dd, did, "lamp.ec"));
    const p1 = run(labP1, ["boot", "listing", "fsop:rename,lamp.ec,lamp-renamed.ec", "listing", "bar", "offer"], true);
    check(p1.fileAtEnd === "lamp-renamed.ec" && !(p1.offers[0] || {}).shown && !(p1.errors || []).length,
      "72o a rename of the file in use is followed while a colleague's genuine file of it, named by the same stem (desks/<id>/lamp.ec), sits in the folder: only the filter keeps its row from hiding the rename (remembered "
      + JSON.stringify(p1.fileAtEnd) + ")");
    const errs72 = [a72, c72, d72, e72, f72, g72, h72, lib72f, i72, j72, k72, l72, m72, n72, p1, p72, q72].flatMap(o => o.errors || []);
    check(!errs72.length, "72l those launches ran their acts without an error" + (errs72.length ? ": " + errs72.length + ", first " + errs72[0] : ""));
    /* 73: AN EMPTY DESK THAT MADE A CATALOG FROM NOTHING, and the lead's import of that file published beside a newer
       catalog, so the boot's newest-file offer is not the lineage's: the boot's offer is escaped, and then the listing. */
    const looseId = "c-made0here0on0it", rawLoose = Buffer.alloc(32, 5), ownLoose = "k-" + sha(rawLoose).slice(0, 16);
    const fromLoose = (from) => { const d = JSON.parse(JSON.stringify(payload("2026-09-21"))); d.id = "lamp-from-loose"; d.rev = 1;
      d.grew = { id: (from || ownLoose) + "-" + sha8(looseId), rev: 2, sha: "sha256:" + "ab".repeat(32) }; return sign(d); };
    const other = Object.assign(JSON.parse(JSON.stringify(payload("2026-09-22"))), { id: "lamp-other" });
    const emptyMaker = (withId, ringIds, from) => {
      const lab = scenario([["catalogs/from-loose.ec", fromLoose(from)], ["catalogs/other.ec", other], ["catalogs/etiuda-ring.json", ringWith(ringIds)]]);
      const envAt = path.join(lab, "userdata", "desk.json"), envD = JSON.parse(fs.readFileSync(envAt, "utf8"));
      envD.branch = { sign: { pub: rawLoose.toString("hex"), priv: "sealed" }, box: { pub: "ef".repeat(32), priv: "sealed" } };
      if (withId) envD.keys.eLooseId = looseId;
      fs.writeFileSync(envAt, JSON.stringify(envD), "utf8");
      return run(lab, ["boot", "settle", "offer", "escape", "settle", "listing", "settle", "offer"]);
    };
    const filesOf = (o, i) => (o.offers[i] || {}).files || [];
    const a73 = emptyMaker(true, ["lamp-from-loose"]);
    check(filesOf(a73, 0).includes("other.ec") && filesOf(a73, 1).includes("from-loose.ec"),
      "73a on an empty desk holding the id of the catalog it made, a file valid under the ring that grew from this desk's own file of it is offered from the listing (boot "
      + JSON.stringify(filesOf(a73, 0)) + ", listing " + JSON.stringify(filesOf(a73, 1)) + ")");
    const b73 = emptyMaker(true, []);
    check(filesOf(b73, 0).includes("other.ec") && !(b73.offers[1] || {}).shown,
      "73b THE CONTROL: the same file with no ring line for it is not offered (listing " + JSON.stringify(filesOf(b73, 1)) + ")");
    const c73 = emptyMaker(false, ["lamp-from-loose"]);
    check(filesOf(c73, 0).includes("other.ec") && !(c73.offers[1] || {}).shown,
      "73c THE CONTROL: an empty desk holding no such id offers its newest file at boot as before and nothing from the listing (listing "
      + JSON.stringify(filesOf(c73, 1)) + ")");
    const e73 = emptyMaker(true, ["lamp-from-loose"], "k-" + sha(Buffer.alloc(32, 6)).slice(0, 16));
    check(filesOf(e73, 0).includes("other.ec") && !(e73.offers[1] || {}).shown,
      "73e THE CONTROL: the same file, valid under the ring, grown from another desk's own file of the same made-from-nothing id is not offered (listing "
      + JSON.stringify(filesOf(e73, 1)) + ")");
    const errs73 = [a73, b73, c73, e73].flatMap(o => o.errors || []);
    check(!errs73.length, "73d those launches ran their acts without an error" + (errs73.length ? ": " + errs73.length + ", first " + errs73[0] : ""));
    const errs71 = [a71, b71, c71, d71].flatMap(o => o.errors || []);
    check(!errs71.length, "71d those launches ran their acts without an error" + (errs71.length ? ": " + errs71.length + ", first " + errs71[0] : ""));

    /* 74: THE OFFER OF A NEW EDITION, THE PANEL BEHIND IT AND THE LOAD THAT FOLLOWS, from the bubble to the next launch's
       desk file. Each leg of the chain is read from what the page showed or what the next launch read from desk.json, never
       from a variable: a Take keyed to a copy of the catalog, or a Load handed a re-parsed one, shows nowhere before the
       desk starts again, and then the lead's text is gone from the agent's desk or the agent's own words are. The desk
       holds edition 1 with an edit of this agent's on one card, two text fields of it (title and text). The folder holds
       edition 2, signed under the same key as edition 1: the lead changed that card's text, added one card, retired one, and left a note. */
    const BODY1 = "Good day, how can I help?", BODY2 = "Good day, how may I help you today?";
    const ed1 = () => { const d = payload("2026-09-01");
      d.cards = [{ id: "c-a", shelf: "t-op", bodyShape: "plain", title: { en: "Opening" }, body: { en: "Hello." } },
        { id: "c-b", shelf: "t-op", bodyShape: "plain", title: { en: "Greeting" }, body: { en: BODY1 } },
        { id: "c-r", shelf: "t-rt", bodyShape: "plain", title: { en: "Old offer" }, body: { en: "Ask about the old offer." } }];
      return d; };
    const ed2 = () => { const d = ed1(); d.rev = 2; d.date = "2026-09-20"; d.notes = { en: "A note from the lead." };
      d.cards[1].body.en = BODY2; d.cards[2].retired = true;
      d.cards.push({ id: "c-n", shelf: "t-op", bodyShape: "plain", title: { en: "Late opening" }, body: { en: "Thank you for waiting." } });
      return d; };
    const AGENT = { t: "My greeting", en: "Good day, how can I be of use?" };
    /* A desk that holds edition 1 and carries the agent's edit, the edit made by the page's own save, and edition 2 in the folder. */
    const editionDesk = (next, first) => {
      const lab = scenario([["catalogs/lamp.ec", sign((first || ed1)())], ["catalogs/etiuda-ring.json", ring]]);
      run(lab, ["boot", "settle", "offer", "yes", "settle"]);
      const s74 = run(lab, ["desk", "override", "settle"], false, { override: AGENT });
      fs.writeFileSync(path.join(lab, "catalogs", "lamp.ec"), JSON.stringify(sign((next || ed2)())), "utf8");
      return { lab: lab, setup: s74 };
    };
    const rd = (o, k) => (o && o.read && o.read[k]) || {};
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const ASK = ["desk", "boot", "settle"];
    const d74 = editionDesk();
    const A74 = run(d74.lab, ASK.concat(["readchange", "panel", "take:1", "edload", "settle"]));
    const B74 = run(d74.lab, ["desk", "readdesk"]);
    const bub = rd(A74, "bubble"), pan = rd(A74, "panel"), tk = rd(A74, "take1"), ld = rd(A74, "afterLoad"), dk = rd(B74, "desk");
    check(bub.change === 1 && !(bub.counts || []).some(c => c.n === 0 && /\d+ cards?\b/.test(c.text)),
      "74a the offer of a new edition carries the change block where the counts line stood, and the old counts line is gone: " + JSON.stringify(bub.counts || null));
    check(bub.said === "It changes 3 replies, 1 of them in use here." && same(bub.ids, ["c-b"]) && bub.diff === 1,
      "74b the block says how many replies change and how many this desk uses, shows the used one, and offers the differences: " + JSON.stringify(bub.said || null) + " " + JSON.stringify(bub.ids || null) + ", button " + bub.diff);
    check(pan.bubbleHidden === true && pan.modal === true && /\bed-modal\b/.test(pan.cls || "") && pan.rows === 3
      && (pan.current || []).length === 1 && /Greeting/.test(pan.current[0]) && /\bed-c3\b/.test(pan.grid || "") && same(pan.take, ["false", "true"]),
      "74c the differences button hides the bubble and stands the panel: three rows, the changed card's the current one, its pane in three columns, Keep mine the choice made: "
      + JSON.stringify(pan));
    check(same(tk.take, ["true", "false"]) && /Your own wording stays in use\./.test(bub.own || "") && !!tk.own && !/Your own wording/.test(tk.own) && /team's new text/.test((tk.row || [""])[0]),
      "74d Take presses, and the bubble's row for that card no longer says the agent's own wording stays: " + JSON.stringify(bub.own || null) + " then " + JSON.stringify(tk.own || null));
    check(ld.modal === false && A74.reloaded === true && A74.askedAtRestart === 0,
      "74e the panel's Load closes the panel and the load runs, the desk starting again with the question already down: " + JSON.stringify({ panelUp: ld.modal, started: A74.reloaded, asked: A74.askedAtRestart }));
    check(same(dk.over, { t: AGENT.t }) && dk.base === BODY2,
      "74f THE POINT: the next launch's desk file holds edition 2 and the agent's title alone, the text they took from the team no longer an edit of theirs: " + JSON.stringify(dk.over) + ", text " + JSON.stringify(dk.base));
    const dKeep = editionDesk();
    const AK = run(dKeep.lab, ASK.concat(["panel", "take:1", "take:0", "edload", "settle"]));
    const BK = run(dKeep.lab, ["desk", "readdesk"]);
    check(AK.reloaded === true && same(rd(BK, "desk").over, AGENT) && rd(BK, "desk").base === BODY2,
      "74g THE CONTROL: the same offer with Keep mine chosen loads edition 2 and the next launch holds both of the agent's fields: " + JSON.stringify(rd(BK, "desk").over) + ", text " + JSON.stringify(rd(BK, "desk").base));
    const dNo = editionDesk();
    const AN = run(dNo.lab, ASK.concat(["panel", "edkeep", "settle", "readdesk"]));
    const CN = run(dNo.lab, ASK.concat(["readchange", "readdesk"]));
    check(rd(AN, "afterKeep").modal === false && !AN.reloaded && rd(AN, "desk").standing === 0 && rd(AN, "desk").refused !== "" && rd(AN, "desk").held === BODY1
      && CN.read && CN.read.bubble === null && rd(CN, "desk").held === BODY1,
      "74h THE CONTROL: Keep current in the panel loads nothing and records the refusal, which the next launch's boot honours, edition 1 still held: "
      + JSON.stringify({ closed: rd(AN, "afterKeep").modal === false, started: AN.reloaded, refused: rd(AN, "desk").refused !== "", held: rd(AN, "desk").held }));
    const dBack = editionDesk();
    const AB = run(dBack.lab, ASK.concat(["panel", "edback", "readdesk"]));
    const ab = rd(AB, "afterBack");
    check(ab.modal === false && ab.bubble === true && ab.hidden === false && ab.focus === "ecDiff" && !AB.reloaded && rd(AB, "desk").held === BODY1,
      "74i THE CONTROL: the panel's way back closes the panel, brings the bubble back with the differences button focused, and loads nothing: " + JSON.stringify(ab));
    const errs74 = [d74.setup, A74, B74, dKeep.setup, AK, BK, dNo.setup, AN, CN, dBack.setup, AB].flatMap(o => o.errors || []);
    check(!errs74.length, "74j those launches ran their acts without an error" + (errs74.length ? ": " + errs74.length + ", first " + errs74[0] : ""));
    /* A NEW EDITION'S MARKS, by the route it came: Import accepts after a promise (the watch's handle cleared or put first),
       the boot's offer at once. Read from the desk file the next launch reads: the edition held and the marks beside it. */
    const marksAfter = (route) => {
      const lab = scenario([["catalogs/lamp.ec", sign(ed1())], ["catalogs/etiuda-ring.json", ring]]);
      const first = run(lab, ["boot", "settle", "offer", "yes", "settle"]);
      let second;
      if (route === "import") {
        fs.mkdirSync(path.join(lab, "elsewhere"));
        fs.writeFileSync(path.join(lab, "elsewhere", "lamp-v2.ec"), JSON.stringify(sign(ed2())), "utf8");
        second = run(lab, ["desk", "import:elsewhere/lamp-v2.ec", "settle", "yes", "settle"]);
      } else {
        fs.writeFileSync(path.join(lab, "catalogs", "lamp.ec"), JSON.stringify(sign(ed2())), "utf8");
        second = run(lab, ASK.concat(["yes", "settle"]));
      }
      const keys = JSON.parse(fs.readFileSync(path.join(lab, "userdata", "desk.json"), "utf8")).keys || {};
      const mk = Object.keys(keys).filter(k => /~EditionMarks$/.test(k)), m = mk.length === 1 ? JSON.parse(keys[mk[0]]) : null;
      return { rev: (() => { try { return JSON.parse(keys.eCatalog || "{}").rev; } catch { return null; } })(), started: second.reloaded,
        marks: m && m.cards ? Object.keys(m.cards).sort().map(id => id + ":" + m.cards[id].k).join(" ") : null,
        errors: [first, second].flatMap(o => o.errors || []) };
    };
    const viaImport = marksAfter("import"), viaBoot = marksAfter("boot");
    check(viaImport.rev === 2 && viaImport.started === true && viaImport.marks === "c-b:changed c-n:new" && !viaImport.errors.length,
      "74k a new edition loaded by Import keeps its marks: the next launch's desk file holds edition 2 with the changed and the new card marked: " + JSON.stringify(viaImport));
    check(viaBoot.rev === 2 && viaBoot.started === true && viaBoot.marks === "c-b:changed c-n:new" && !viaBoot.errors.length,
      "74K THE CONTROL: the same edition through the boot's offer holds the same marks, so 74k reads a desk file that can hold them: " + JSON.stringify(viaBoot));
    /* THE OFFER OF A NEW EDITION NOBODY ASKED FOR takes no focus and waits at the name: up, after Escape, after Not now,
       and at the next launch with that refusal remembered. The control is the same desk with nothing newer in the folder. */
    const BAND = { band: true }, WAIT = /^Rev 2 is waiting to be loaded\. Show it$/;
    const wr = (o, i) => ((o.read && o.read.wait) || [])[i] || {};
    const dW = editionDesk();
    const AW = run(dW.lab, ASK.concat(["readwait", "escape", "settle", "readwait"]), false, BAND);
    const dD = editionDesk();
    const BW = run(dD.lab, ASK.concat(["no", "settle", "readwait"]), false, BAND);
    const CW = run(dD.lab, ASK.concat(["readwait"]), false, BAND);
    const labL = scenario([["catalogs/lamp.ec", sign(ed1())], ["catalogs/etiuda-ring.json", ring]]);
    const LW0 = run(labL, ["boot", "settle", "offer", "yes", "settle"]);
    const LW = run(labL, ASK.concat(["readwait"]), false, BAND);
    const errsW = [dW.setup, AW, dD.setup, BW, CW, LW0, LW].flatMap(o => o.errors || []);
    const a0 = wr(AW, 0), a1 = wr(AW, 1), b0 = wr(BW, 0), c0 = wr(CW, 0), l0 = wr(LW, 0);
    check(a0.offer === 1 && a0.focus !== "ecYes" && a0.waiting && a0.dot && WAIT.test(a0.label || "") && a0.no === "Not now",
      "74l a new edition found at boot is offered without taking the keyboard, its decline reads Not now, and the name wears its dot and says it waits: " + JSON.stringify(a0));
    check(a1.offer === 0 && a1.waiting && a1.dot && WAIT.test(a1.label || ""),
      "74m after Escape the offer is down and the edition still waits at the name: " + JSON.stringify(a1));
    check(b0.offer === 0 && b0.waiting && b0.dot && c0.offer === 0 && c0.waiting && c0.dot && WAIT.test(c0.label || "") && !errsW.length,
      "74n after Not now it waits at the name, and at the next launch, the refusal remembered and nothing offered, it still does: "
      + JSON.stringify({ declined: b0, next: c0, errors: errsW.slice(0, 2) }));
    /* THE SAME EDITION WITH NO DATED EDITION OF ITS OWN: the name, the panel, the load's toast and the marks call it by its
       rev, where the dated one above reads its date. */
    const dR = editionDesk(() => { const d = ed2(); delete d.date; return d; });
    const RV = run(dR.lab, ASK.concat(["readwait", "panel", "edload", "settle"]), false, BAND), r0 = wr(RV, 0);
    check(WAIT.test(r0.label || "") && WAIT.test(a0.label || "")
      && rd(RV, "panel").title === "What is new in rev 2" && RV.toast === "Rev 2 loaded"
      && JSON.stringify(RV.editionName) === '{"e":"","r":2}' && RV.reloaded === true && ![dR.setup, RV].flatMap(o => o.errors || []).length,
      "74r a new edition with no date is named by its rev at the name, as a dated one is, on the panel, in the load's line and in its marks: "
      + JSON.stringify({ rev: r0.label, dated: a0.label, panel: rd(RV, "panel").title, toast: RV.toast, marks: RV.editionName,
        errors: [dR.setup, RV].flatMap(o => o.errors || []).slice(0, 2) }));
    /* AN EDITION WITH A REV AND A DATE, 74's own: the rev first and the date after it, in the bubble's dim smaller type beside
       the name, in parentheses where the words are plain: the held one's You have, the panel's title and the load's toast. */
    const bubA = rd(A74, "bubble");
    check(bubA.title === "Rev 2 is ready to load" && (bubA.sub || "").endsWith(", " + SE("2026-09-20") + ". You have rev 1 from " + SE("2026-09-01") + ".")
      && pan.title === "Rev 2, " + SE("2026-09-20") && A74.toast === "Rev 2 loaded",
      "74t an edition with a rev and a date is asked about by its rev, the date after the name, and the panel and the line after the load name it too: "
      + JSON.stringify({ title: bubA.title, sub: bubA.sub, panel: pan.title, toast: A74.toast }));
    /* THE SAME TWO WITH A BARE NUMBER WHERE THE DATE GOES: the offer's name line, its "You have" and the Library's rows,
       the one in use and another catalog's file in the folder, name each by its rev. */
    const dB = editionDesk(() => Object.assign(ed2(), { date: "2" }), () => Object.assign(ed1(), { date: "1" }));
    const BN = run(dB.lab, ASK.concat(["readchange"]), false, BAND);
    // The other catalog lands after the offer was read, so the boot offers lamp's update and not a replacement.
    fs.writeFileSync(path.join(dB.lab, "catalogs", "pine.ec"), JSON.stringify(sign(Object.assign(ed1(), { id: "pine-shop", rev: 7, date: "7" }))), "utf8");
    const BL = run(dB.lab, ["desk", "rows"], true);
    BN.rows = BL.rows; BN.errors = (BN.errors || []).concat(BL.errors || []);
    const bnRows = (BN.rows[0] || []).map(r => (r.loaded ? "in use: " : "file: ") + r.meta);
    const bn = rd(BN, "bubble");
    check(bn.title === "Rev 2 is ready to load" && (bn.sub || "").endsWith(". You have rev 1.") && bnRows.some(r => /^in use: (.* · )?rev 1( · |$)/.test(r))
      && bnRows.some(r => /^file: (.* · )?rev 7( · |$)/.test(r)) && !/\bv[127]\b/.test(JSON.stringify([bn, BN.rows])) && ![dB.setup, BN].flatMap(o => o.errors || []).length,
      "74s a catalog whose edition is a bare number is named by its rev in the question, in its You have and on the Library's rows, never v1, v2 or v7: "
      + JSON.stringify({ title: bn.title, sub: bn.sub, rows: bnRows, errors: [dB.setup, BN].flatMap(o => o.errors || []).slice(0, 2) }));
    check(l0.offer === 0 && l0.waiting === false && l0.dot === false && l0.label === null,
      "74L THE CONTROL: the same desk with no newer edition in the folder has no dot and no words at the name: " + JSON.stringify(l0));
    /* 75: A COLLEAGUE'S FILE IN THE LIBRARY, LOOK, AND WORK FROM IT. The folder holds the catalog in use (lamp.ec); two
       desks both called Ola, each with a file grown from that edition, the first rewording one card and adding one; Piotr's
       catalog made from nothing; Ala's file claiming the id in use; and this desk's own file, its key the one the desk
       envelope names. Each reading is of the markup the list drew or of desk.json at the next launch. */
    const lab75 = accepted();
    const envAt75 = path.join(lab75, "userdata", "desk.json");
    const pin75 = JSON.parse(JSON.parse(fs.readFileSync(envAt75, "utf8")).keys.eCatalog).pin;
    const deskOf = (doc, who, pr, inLab) => {
      const pair = pr || crypto.generateKeyPairSync("ed25519"), lab = inLab || lab75;
      const raw = pair.publicKey.export({ type: "spki", format: "der" }).subarray(-32), id = "k-" + sha(raw).slice(0, 16);
      const d = Object.assign({}, JSON.parse(JSON.stringify(doc)), { id: id + "-" + sha8(doc.id), modified: true, desk: { id: id, name: who, key: raw.toString("hex"), box: "ef".repeat(32) } });
      d.sig = { alg: "Ed25519", keyId: id };
      d.sig.value = crypto.sign(null, Buffer.concat([Buffer.from("etiuda-desk-branch" + NL), Buffer.from(V2.v2SignedBytes(d))]), pair.privateKey).toString("hex");
      fs.mkdirSync(path.join(lab, "catalogs", "desks", id), { recursive: true });
      fs.writeFileSync(path.join(lab, "catalogs", "desks", id, "lamp-" + sha8(doc.id) + ".ec"), JSON.stringify(d), "utf8");
      return { id: id, raw: raw, doc: d, four: id.slice(2, 6) };
    };
    const HERS = "Good day, and welcome.";
    const grown = (body, extra) => { const d = JSON.parse(JSON.stringify(wanted)); d.grew = { id: ID, rev: 1, sha: pin75 };
      d.cards[0].body.en = body; d.cards[0].firstOnly = true; if (extra) d.cards.push({ id: "c-hers", shelf: "t-op", bodyShape: "plain", title: { en: "Her own" }, body: { en: "Thank you." } }); return d; };
    const ola1 = deskOf(grown(HERS, true), "Ola"), ola2 = deskOf(grown("Good day to you."), "Ola");
    const piotr = deskOf(Object.assign(JSON.parse(JSON.stringify(wanted)), { id: "made-here" }), "Piotr");
    deskFile(lab75, withRev(wanted, 5), "Ala", true);
    const ownPair = crypto.generateKeyPairSync("ed25519"), ownDesk = deskOf(grown("Hello there."), "Max", ownPair);
    const sealPriv = k => safeStorage.encryptString(k.export({ type: "pkcs8", format: "der" }).toString("base64")).toString("base64");
    const env75 = JSON.parse(fs.readFileSync(envAt75, "utf8"));
    env75.branch = { sign: { pub: ownDesk.raw.toString("hex"), priv: sealPriv(ownPair.privateKey) }, box: { pub: "ef".repeat(32), priv: "sealed" } };
    fs.writeFileSync(envAt75, JSON.stringify(env75), "utf8");
    const grouped = id => id.slice(2).replace(/(.{4})(?=.)/g, "$1 ");
    const r75 = run(lab75, ["desk", "rows"], true);
    const rows75 = r75.rows[0] || [], deskRows = rows75.filter(r => r.desk);
    const rowOf = (rows, four) => rows.find(r => r.desk && r.fp === four) || {};
    const olaRow = rowOf(rows75, ola1.four), ola2Row = rowOf(rows75, ola2.four), p75 = rows75.find(r => r.name === "Piotr, a team member") || {};
    check(same(rows75.map(r => r.name), ["lamp.ec", "Ola, a team member", "Ola, a team member", "Piotr, a team member"]) && rows75[0].loaded
      && !olaRow.alone && !ola2Row.alone && p75.alone && deskRows.every(r => r.file === null) && same(olaRow.acts, ["See what changed"]) && rows75.every(r => !r.works),
      "75a the colleagues' files hang under the catalog in use, the one grown from nothing stands alone at the foot, each with Look and nothing more, no Work from this file (the sentence read 'each with Look and Work from it'); this desk's own file and one claiming the id in use have no row: "
      + JSON.stringify(rows75.map(r => [r.name, r.fp, r.alone, r.acts.join("/")])));
    check(olaRow.fp === ola1.four && ola2Row.fp === ola2.four && p75.fp === "" && olaRow.tip === "Signed by Ola, a team member. Only that team member can change this file.",
      "75b two desks of one name each carry the first four of their id, and the desk's glyph says whose file it is with no key (MOVED: it named the key in four groups): " + JSON.stringify([olaRow.fp, ola2Row.fp, p75.fp, olaRow.tip]));
    check(same(rows75[0].mine, ["Your edits are with the team"]) && olaRow.meta === "rev 1 (" + SE("2026-09-01") + ") · 1 changed · 1 new" && (p75.meta || "").startsWith("rev 1 (" + SE("2026-09-01") + ") · A catalog of its own · "),
      "75c the loaded row says this desk's edits are in the folder under its desk's name; a hanging row says what that desk changed, and one grown from nothing says so: "
      + JSON.stringify([rows75[0].mine, olaRow.meta, p75.meta]));

    /* 75w1: folder write refused for access/held leaves edits kept on computer */
    /* One line for both since slice 2: a folder team's outbox retries every few seconds, as the relay does. */
    const FOLDER_KEPT_LINE = "Your edits are saved on this computer and sent to the team when it can receive them. To send them now, Export saves them as a catalog file for the team leader.";
    const RELAY_KEPT_LINE = "Your edits are saved on this computer and sent to the team when it can receive them. To send them now, Export saves them as a catalog file for the team leader.";
    const stem75 = "lamp-" + sha8(wanted.id);
    const L_w1 = run(lab75, ["holdbranch:" + stem75, "rows"], true, { ownDeskId: ownDesk.id });
    const rows_w1 = L_w1.rows[0] || [];
    check(same((rows_w1[0] || {}).mine, [FOLDER_KEPT_LINE]),
      "75w1 folder write refused for access/held: loaded row says edits are kept on this computer and go to the team as soon as it can take them: "
      + JSON.stringify((rows_w1[0] || {}).mine));

    /* 75w2: relay upload refusal/owed leaves edits kept on computer */
    const lab75w2 = accepted();
    const envAt75w2 = path.join(lab75w2, "userdata", "desk.json");
    const relayLead = crypto.generateKeyPairSync("ed25519");
    const RELAY_LEAD = { keyId: "relay-lead", public: pubHex(relayLead.publicKey) };
    const RELAY_TEAM = "t-" + crypto.randomBytes(8).toString("hex");
    const RELAY_RT = "1".repeat(32);
    const ownDeskRelay = deskOf(grown("Hello there."), "Max", ownPair, lab75w2);
    const env75w2 = JSON.parse(fs.readFileSync(envAt75w2, "utf8"));
    env75w2.branch = { sign: { pub: ownDeskRelay.raw.toString("hex"), priv: sealPriv(ownPair.privateKey) }, box: { pub: "ef".repeat(32), priv: "sealed" } };
    env75w2.teamPins = { [RELAY_TEAM]: RELAY_LEAD };
    env75w2.teamPinFrom = { [RELAY_TEAM]: "invite" };
    env75w2.teamChannel = { [RELAY_TEAM]: { kind: "relay", rt: RELAY_RT, url: "https://etiuda.dev/relay/v1" } };
    fs.writeFileSync(envAt75w2, JSON.stringify(env75w2), "utf8");
    // Place team mirror and desk branch file in userData/relay/<RELAY_RT>/desks/...
    const mirrorRt = path.join(lab75w2, "userdata", "relay", RELAY_RT);
    const mirrorDesk = path.join(mirrorRt, "desks", ownDeskRelay.id);
    fs.mkdirSync(mirrorDesk, { recursive: true });
    const deskBranchText = fs.readFileSync(path.join(lab75w2, "catalogs", "desks", ownDeskRelay.id, stem75 + ".ec"), "utf8");
    fs.writeFileSync(path.join(mirrorDesk, stem75 + ".ec"), deskBranchText, "utf8");
    fs.copyFileSync(path.join(lab75w2, "catalogs", "lamp.ec"), path.join(mirrorRt, "lamp.ec"));
    const relKey = REAL_CHANNEL.pathKey("desks/" + ownDeskRelay.id + "/" + stem75 + ".ec");
    const mirrorSha = crypto.createHash("sha256").update(fs.readFileSync(path.join(mirrorDesk, stem75 + ".ec"))).digest("hex");
    const relayMine = sent => ((run(lab75w2, ["window", "rows"], true, { mockRelay: { sent: { [relKey]: sent } } }).rows[0] || [])[0] || {}).mine;
    const mineOwed = relayMine({ sha: mirrorSha, owe: true });
    const mineWrong = relayMine({ sha: "0".repeat(64) });
    check(same(mineOwed, [RELAY_KEPT_LINE]) && same(mineWrong, [RELAY_KEPT_LINE]),
      "75w2 relay upload owed alone, and a sent sha that is not the file's alone, each leave the row saying the edits are kept on this computer: "
      + JSON.stringify({ owed: mineOwed, wrongSha: mineWrong }));
    const mineReached = relayMine({ sha: mirrorSha });
    check(same(mineReached, ["Your edits are with the team"]),
      "75w5 relay upload taken (the sent sha is the mirror file's sha256, nothing owed, not deleted, keyed by the channel's own pathKey): the row says the edits are with the team: "
      + JSON.stringify(mineReached));

    /* 75w3: lifting plant:w1-folder-reached turns 75w1 red */
    if (PLANTS_OFF) {
      console.log("  SKIP  75w3 lifting plant:w1-folder-reached turns 75w1 red (ETIUDA_PLANTS=off)");
    } else {
      const mainPath = path.join(ROOT, "shell", "main.js");
      const before = shellText(mainPath);
      const lines = before.toString("utf8").split(/\n/);
      const at = lines.findIndex(l => l.indexOf("plant:w1-folder-reached") >= 0);
      let turned = false, detail = "plant line absent";
      if (at >= 0) {
        lines[at] = "    reached = true; /* plant:w1-folder-reached */";
        const labScratch = fs.mkdtempSync(path.join(os.tmpdir(), "plant-w1-"));
        try {
          fs.cpSync(lab75, labScratch, { recursive: true });
          const tmpMain = path.join(labScratch, "shell", "main.js");
          shellWrite(tmpMain, lines.join("\n"));
          const L_p = run(labScratch, ["holdbranch:" + stem75, "rows"], true, { ownDeskId: ownDesk.id });
          const rows_p = L_p.rows[0] || [];
          turned = same((rows_p[0] || {}).mine, ["Your edits are with the team"]);
          detail = turned ? "turned red: kept line replaced by reached" : "did not turn red";
        } finally {
          try { fs.rmSync(labScratch, { recursive: true, force: true }); } catch {}
        }
      }
      const sameFile = (shellText(mainPath) === before);
      check(turned && sameFile, "75w3 lifting plant:w1-folder-reached turns 75w1 red (FAIL 75w1: folder held not recognized): "
        + detail + ", sha " + (sameFile ? "restored" : "differs"));
    }

    /* 75w4: lifting plant:w1-relay-reached turns 75w2 red */
    if (PLANTS_OFF) {
      console.log("  SKIP  75w4 lifting plant:w1-relay-reached turns 75w2 red (ETIUDA_PLANTS=off)");
    } else {
      const mainPath = path.join(ROOT, "shell", "main.js");
      const before = shellText(mainPath);
      const lines = before.toString("utf8").split(/\n/);
      const at = lines.findIndex(l => l.indexOf("plant:w1-relay-reached") >= 0);
      let turned = false, detail = "plant line absent";
      if (at >= 0) {
        lines[at] = "      reached = true; /* plant:w1-relay-reached */";
        const labScratch = fs.mkdtempSync(path.join(os.tmpdir(), "plant-w2-"));
        try {
          fs.cpSync(lab75w2, labScratch, { recursive: true });
          const tmpMain = path.join(labScratch, "shell", "main.js");
          shellWrite(tmpMain, lines.join("\n"));
          const L_p = run(labScratch, ["window", "rows"], true, { mockRelay: { sent: { [relKey]: { sha: mirrorSha, owe: true } } } });
          const rows_p = L_p.rows[0] || [];
          turned = same((rows_p[0] || {}).mine, ["Your edits are with the team"]);
          detail = turned ? "turned red: kept line replaced by reached" : "did not turn red";
        } finally {
          try { fs.rmSync(labScratch, { recursive: true, force: true }); } catch {}
        }
      }
      const sameFile = (shellText(mainPath) === before);
      check(turned && sameFile, "75w4 lifting plant:w1-relay-reached turns 75w2 red (FAIL 75w2: relay owe/refusal not recognized): "
        + detail + ", sha " + (sameFile ? "restored" : "differs"));
    }

    /* 75w6: early failure in writeBranch (a bad doc) leaves the row saying edits are kept on this computer, not reached */
    const L_w6 = run(lab75, ["baddoc:" + stem75, "rows"], true, { ownDeskId: ownDesk.id });
    const rows_w6 = L_w6.rows[0] || [];
    check(same((rows_w6[0] || {}).mine, [FOLDER_KEPT_LINE]),
      "75w6 early failure in writeBranch (a bad doc) leaves row saying edits are kept on this computer: "
      + JSON.stringify((rows_w6[0] || {}).mine));

    /* 75w7: lifting plant:w1-early-hold turns 75w6 red */
    if (PLANTS_OFF) {
      console.log("  SKIP  75w7 lifting plant:w1-early-hold turns 75w6 red (ETIUDA_PLANTS=off)");
    } else {
      const mainPath = path.join(ROOT, "shell", "main.js");
      const before = shellText(mainPath);
      const lines = before.toString("utf8").split(/\n/);
      let replaced = 0;
      lines.forEach((l, i) => {
        if (l.indexOf("plant:w1-early-hold") >= 0) {
          lines[i] = l.replace("return branchHold(stem, text);", "return { ok: false };");
          replaced++;
        }
      });
      let turned = false, detail = "plant line absent";
      if (replaced > 0) {
        const labScratch = fs.mkdtempSync(path.join(os.tmpdir(), "plant-w1-early-"));
        try {
          fs.cpSync(lab75, labScratch, { recursive: true });
          const tmpMain = path.join(labScratch, "shell", "main.js");
          shellWrite(tmpMain, lines.join("\n"));
          const L_p = run(labScratch, ["baddoc:" + stem75, "rows"], true, { ownDeskId: ownDesk.id });
          const rows_p = L_p.rows[0] || [];
          turned = same((rows_p[0] || {}).mine, ["Your edits are with the team"]);
          detail = turned ? "turned red: kept line replaced by reached" : "did not turn red";
        } finally {
          try { fs.rmSync(labScratch, { recursive: true, force: true }); } catch {}
        }
      }
      const sameFile = (shellText(mainPath) === before);
      check(turned && sameFile, "75w7 lifting plant:w1-early-hold turns 75w6 red (FAIL 75w6: early failure said reached): "
        + detail + ", sha " + (sameFile ? "restored" : "differs"));
    }

    // A take is the agent's edit of the card, so it carries the time it was made (board 982); its text is what is compared.
    const undated = o => { if (!o || typeof o !== "object") return o; const c = Object.assign({}, o); delete c.changedAt; return c; };
    const dated = o => !!o && typeof o.changedAt === "string" && !isNaN(Date.parse(o.changedAt));
    const L2 = run(lab75, ["desk", "rows", "look:" + olaRow.at, "mine", "mine", "edback2"], true, { card: "c-warm" });
    const lk = rd(L2, "look"), m1 = ((L2.read || {}).mine || [])[0] || {}, m2 = ((L2.read || {}).mine || [])[1] || {};
    check(!!lk.title && lk.title === "Ola, a team member" && lk.name === "lamp.ec" /* was "lamp": the panel names the catalog by its file, extension and all, as the Library does */ && same(lk.heads, ["In the team's revision", "At Ola, a team member"]) && lk.rows === 2
      && same(lk.mine, ["false"]) && same(lk.take, []) && lk.keep === "Back to the Library" && lk.load === "" && same(lk.ways, ["edKeep"]),
      "75d Look stands the edition panel told it is a desk: its name, the catalog compared with, the two heads, the card changed and the one added, one take, no offer's pair and no Work from this file (the panel once drew it as its primary button): " + JSON.stringify(lk));
    /* 1016w: LIFTING EACH PLANT puts a Work from this file back, in a copy of src/: on the colleague's row (1016a), on the Look panel (1016b). */
    const plantedSrc = (lab, file, from, to) => {
      const copy = fs.mkdtempSync(path.join(os.tmpdir(), "plant-1016-"));
      labs.push(copy);
      fs.cpSync(lab, copy, { recursive: true });
      fs.cpSync(path.join(ROOT, "src"), path.join(copy, "src"), { recursive: true });
      const f = path.join(copy, "src", "modules", file), text = fs.readFileSync(f, "utf8");
      if (text.split(from).length !== 2) return { copy, ok: false };
      fs.writeFileSync(f, text.replace(from, () => to), "utf8");
      return { copy, ok: true };
    };
    if (PLANTS_OFF) console.log("  SKIP  1016w lifting each plant draws Work from this file again (ETIUDA_PLANTS=off)");
    else {
      const pRow = plantedSrc(lab75, "catalog-offer.js", `ecActHtml("Eject",ICON_EJECT,' data-ec-eject="1"'):'')`,
        `ecActHtml("Eject",ICON_EJECT,' data-ec-eject="1"'):ecActHtml("Work from this file",ICON_LOAD,' data-ec-work="'+o.at+'"'))`);
      const pr = pRow.ok ? run(lab75, ["desk", "rows"], true, { modRoot: pRow.copy }) : null;
      check(!!pr && (pr.rows[0] || []).some(r => r.works > 0 || r.acts.includes("Work from this file")),
        "1016w1 lifting the plant on the colleague's row draws Work from this file again (FAIL 1016a): " + (pr ? JSON.stringify((pr.rows[0] || []).map(r => r.acts.join("/"))) : "plant line absent"));
      const keepOnly = `actions:desk ? '<button type="button" class="btn" id="edKeep">'+esc(desk.keep)+'</button>'`;
      const pLook = plantedSrc(lab75, "edition-panel.js", keepOnly,
        keepOnly + `+'<button type="button" class="btn primary" id="edLoad">'+esc(t("Load the new revision"))+'</button>'`);
      const pl = pLook.ok ? run(lab75, ["desk", "rows", "look:" + olaRow.at, "edback2"], true, { card: "c-warm", modRoot: pLook.copy }) : null;
      check(!!pl && (rd(pl, "look").ways || []).includes("edLoad"),
        "1016w2 lifting the plant on the Look panel draws its primary button again (FAIL 1016b): " + (pl ? JSON.stringify(rd(pl, "look").ways) : "plant line absent"));
    }
    check(same(m1.pressed, ["true"]) && same(undated(m1.over), { en: HERS }) && dated(m1.over) && m1.rebuilt === 1 && /Now in your edits/.test((m1.row || [""])[0]),
      "75e the take makes that desk's text of the changed field this desk's own edit at once, that field alone, and the cards are drawn again: " + JSON.stringify(m1));
    check(same(m2.pressed, ["false"]) && m2.over === null && rd(L2, "back").modal === false && rd(L2, "back").backs === 1,
      "75E THE CONTROL: pressed again, the edit is what it was before the take (none), and Back to the Library closes the panel and opens the Library: " + JSON.stringify([m2, rd(L2, "back")]));
    /* The earlier edit outlasts the panel (ruling 26b-B): taken, the panel shut and Look opened again, giving the take back
       returns the agent's own wording, where it used to return the team's text. With no edit before the take, it returns none. */
    const OWN = "My own wording.";
    const L2o = run(lab75, ["desk", "ownedit", "rows", "look:" + olaRow.at, "mine", "edback2", "look:" + olaRow.at, "mine", "mine", "ownclear", "settle"], true, { card: "c-warm", own: { en: OWN } });
    const w1 = ((L2o.read || {}).mine || [])[0] || {}, w2 = ((L2o.read || {}).mine || [])[1] || {}, w3 = ((L2o.read || {}).mine || [])[2] || {};
    check(same(undated(w1.over), { en: HERS }) && same(w2.pressed, ["false"]) && same(w2.over, { en: OWN }) && same(w3.pressed, ["true"])
      && same(undated(w3.over), { en: HERS }),
      "75l an earlier edit of the agent's is given back by a take given back after the panel was shut and Look opened again, and the take can be made again: "
      + JSON.stringify([w1.over, w2.over, w3.over]));
    const L2p = run(lab75, ["desk", "rows", "look:" + olaRow.at, "mine", "edback2", "look:" + olaRow.at, "mine", "settle"], true, { card: "c-warm" });
    const w4 = ((L2p.read || {}).mine || [])[1] || {};
    check(same(w4.pressed, ["false"]) && w4.over === null,
      "75m THE CONTROL: with no edit before the take, giving it back after Look opened again leaves none: " + JSON.stringify(w4));
    /* The edit kept is the one before the take that is being given back: an edit made after a take, then Look opened and the
       text taken again, is the one that comes back. And once the desk starts again in place, nothing is kept. */
    const L2q = run(lab75, ["desk", "ownedit", "rows", "look:" + olaRow.at, "mine", "edback2", "ownedit:own2", "look:" + olaRow.at, "mine", "mine", "ownclear", "settle"], true, { card: "c-warm", own: { en: OWN }, own2: { en: "Another wording." } });
    const w5 = ((L2q.read || {}).mine || [])[2] || {};
    check(same(w5.pressed, ["false"]) && same(w5.over, { en: "Another wording." }),
      "75o an edit the agent made after a take is what a take made over it gives back, not the one before: " + JSON.stringify(w5));
    const L2r = run(lab75, ["desk", "ownedit", "rows", "look:" + olaRow.at, "mine", "edback2", "forgetlook", "look:" + olaRow.at, "mine", "ownclear", "settle"], true, { card: "c-warm", own: { en: OWN } });
    const w6 = ((L2r.read || {}).mine || [])[1] || {};
    check(same(w6.pressed, ["false"]) && w6.over === null,
      "75p forgetLookEdits, called as restartDesk calls it when the desk starts again in place, leaves nothing of the agent's earlier"
        + " edit for a take to give back; module-calls 26b1 holds the call itself: " + JSON.stringify(w6));
    const errs75o = [L2o, L2p, L2q, L2r].flatMap(o => o.errors || []);
    check(!errs75o.length, "75n those launches ran their acts without an error" + (errs75o.length ? ": " + errs75o.length + ", first " + errs75o[0] : ""));
    const L3 = run(lab75, ["desk", "rows", "look:" + olaRow.at, "mine", "settle"], true, { card: "c-warm" });
    const L4 = run(lab75, ["desk", "over"], true);
    check(same(undated((rd(L4, "over") || {})["c-warm"]), { en: HERS }),
      "75f and the take is on disk: the next launch holds it as this desk's own edit (" + JSON.stringify((rd(L4, "over") || {})["c-warm"]) + ")");
    const L5 = run(lab75, ["desk", "rows", "look:" + p75.at], true);
    const lk5 = rd(L5, "look");
    check(!!lk5.title && same(lk5.mine, []) && lk5.heads[0] === "At Piotr, a team member" && lk5.rows === 3,
      "75g THE CONTROL: a file compared with no catalog in use is looked at and nothing of it can be taken: " + JSON.stringify(lk5));
    /* A file grown from another catalog in the folder, not the one in use: it hangs under that one, and its changed card cannot be taken. */
    const lab75g = accepted(), otherCat = Object.assign(JSON.parse(JSON.stringify(wanted)), { id: "lamp-other" });
    fs.writeFileSync(path.join(lab75g, "catalogs", "other.ec"), JSON.stringify(otherCat), "utf8");
    const fromOther = JSON.parse(JSON.stringify(otherCat)); fromOther.grew = { id: "lamp-other", rev: 1, sha: "sha256:" + sha(V2.v2SignedBytes(otherCat)) }; fromOther.cards[0].body.en = HERS;
    deskOf(fromOther, "Bo", null, lab75g);
    const G1 = run(lab75g, ["desk", "rows"], true), gRows = G1.rows[0] || [], gBo = gRows.find(r => r.name === "Bo, a team member") || {};
    const G2 = run(lab75g, ["desk", "rows", "look:" + gBo.at], true), lkG = rd(G2, "look");
    check(gRows.map(r => r.name).join("|").indexOf("other.ec|Bo, a team member") > -1 && !gBo.alone && !!lkG.title && lkG.name === "other.ec" /* was "other": the file named whole */
      && same(lkG.heads, ["In the team's revision", "At Bo, a team member"]) && same(lkG.mine, []) && same(lkG.take, []),
      "75G THE CONTROL: a file grown from a catalog in the folder that is not in use hangs under that catalog, is compared with it, and its changed card cannot be taken: "
      + JSON.stringify([gRows.map(r => r.name), lkG]));

    const L6 = run(lab75, ["desk", "rows", "wire", "openpath:catalogs/desks/" + ola1.id + "/lamp-" + sha8(ID) + ".ec", "settle", "said", "yes", "settle"], true);
    const L7 = run(lab75, ["desk", "rows", "over"], true);
    const rows7 = L7.rows[0] || [], olaRow7 = rowOf(rows7, ola1.four);
    check(rd(L7, "over") && rd(L7, "heldId") === ola1.doc.id && L7.fileAtStart === "" && L7.fromAtEnd === "lamp-" + sha8(ID) + ".ec"
      && olaRow7.loaded && same(olaRow7.acts, ["See what changed", "Eject"]) && rows7.every(r => !r.works) && rows7.filter(r => r.loaded).length === 1 && !rows7[0].loaded
      && same(rows7[0].mine, ["Your edits to it come back when it is loaded again"]) && same(rd(L7, "over"), {}),
      "75h a colleague's file dropped and taken with Yes (the sentence read 'Work from it makes that desk's file...') is the catalog in use, its row the loaded one with Look and Eject and no Work from this file, and no other row loaded; no file of the folder is named in use, and the team's catalog says this desk's edits wait for it: "
      + JSON.stringify({ held: rd(L7, "heldId"), file: L7.fileAtStart, from: L7.fromAtEnd, rows: rows7.map(r => [r.name, r.loaded, r.mine]), over: rd(L7, "over") }));
    const L8 = run(lab75, ["desk", "rows", "load:lamp.ec", "settle", "yes", "settle"], true);
    const L9 = run(lab75, ["desk", "over"], true);
    check(rd(L9, "heldId") === ID && same(undated((rd(L9, "over") || {})["c-warm"]), { en: HERS }),
      "75i and loading the team's catalog again brings this desk's own edit of it back (" + JSON.stringify([rd(L9, "heldId"), (rd(L9, "over") || {})["c-warm"]]) + ")");

    /* 1016: A DROPPED FILE STILL LOADS, and neither Work from this file is drawn in any state of the list: not on a row that is not
       loaded (75a), not on the colleague's row that is (75h), and not on the Look panel (75d). The drop is the shell's own route. */
    const lab1016 = scenario([["catalogs/lamp.ec", wanted], ["catalogs/etiuda-ring.json", ring]]);
    const d1016 = run(lab1016, ["wire", "openpath:catalogs/lamp.ec", "settle", "offer", "yes", "settle"], true);
    check(d1016.reloaded === true && d1016.heldId === ID && !(d1016.errors || []).length,
      "1016c a catalog file dropped on the desk is offered and, taken with Yes, is the catalog in use: " + JSON.stringify({ loaded: d1016.reloaded, held: d1016.heldId, errors: (d1016.errors || []).slice(0, 2) }));
    if (PLANTS_OFF) console.log("  SKIP  1016w3 lifting the plant on the drop's Yes loads nothing (ETIUDA_PLANTS=off)");
    else {
      const lab1016p = scenario([["catalogs/lamp.ec", wanted], ["catalogs/etiuda-ring.json", ring]]);
      const pDrop = plantedSrc(lab1016p, "catalog-offer.js", `accept:sig=>activateCatalog(c,{sig:sig, file:mine?file:"",`,
        `accept:sig=>void 0 && activateCatalog(c,{sig:sig, file:mine?file:"",`);
      const pd = pDrop.ok ? run(lab1016p, ["wire", "openpath:catalogs/lamp.ec", "settle", "offer", "yes", "settle"], true, { modRoot: pDrop.copy }) : null;
      check(!!pd && pd.reloaded !== true && pd.heldId !== ID,
        "1016w3 lifting the plant on the drop's Yes loads nothing (FAIL 1016c): " + (pd ? JSON.stringify({ loaded: pd.reloaded, held: pd.heldId }) : "plant line absent"));
    }
    const noWork = r => !r.works && !r.acts.includes("Work from this file");
    check(rows75.every(noWork) && rows7.every(noWork) && !!olaRow7.loaded,
      "1016a no Work from this file is drawn on a colleague's row, the one not in use or the one in use: " + JSON.stringify([rows75.map(r => [r.name, r.acts.join("/")]), rows7.map(r => [r.name, r.loaded, r.acts.join("/")])]));
    check(lk.load === "" && !lk.ways.includes("edLoad") && same(lk.ways, ["edKeep"]) && lk.keep === "Back to the Library",
      "1016b the Look panel stands with its one way back to the Library and no Work from this file beside it: " + JSON.stringify(lk.ways));
    /* The listing the shell sends is what repaints an open Library: a colleague's file written under it appears with no other paint. */
    const cyLab = lab75g, cyPair = crypto.generateKeyPairSync("ed25519"), cy = deskOf(grown("Good day, from Cy."), "Cy", cyPair, cyLab);
    const cyRel = path.join("desks", cy.id, "lamp-" + sha8(ID) + ".ec"), cyText = fs.readFileSync(path.join(cyLab, "catalogs", cyRel), "utf8");
    fs.rmSync(path.join(cyLab, "catalogs", "desks", cy.id), { recursive: true, force: true });
    const G3 = run(cyLab, ["desk", "boot", "settle", "rows", "drop", "listing", "reread"], true, { drop: { rel: cyRel, text: cyText } });
    const cyBefore = (G3.rows[0] || []).map(r => r.name), cyAfter = (G3.rows[1] || []).map(r => r.name);
    check(cyBefore.indexOf("Cy, a team member") < 0 && cyAfter.indexOf("Cy, a team member") > -1,
      "75k a colleague's file written while the Library is open appears in it once the shell's listing arrives, with no other paint (" + JSON.stringify([cyBefore, cyAfter]) + ")");
    const errs75 = [r75, L2, L3, L4, L5, L6, L7, L8, L9, G1, G2, G3].flatMap(o => o.errors || []);
    check(!errs75.length, "75j those launches ran their acts without an error" + (errs75.length ? ": " + errs75.length + ", first " + errs75[0] : ""));

    /* 76: THE PAGE'S FLOOR. It holds only where the catalog loaded now verified, and only for the
       key that signed it. An unsigned file accepted at a huge rev must not keep the genuine edition
       out. A Load or a double-click of an earlier genuine edition is offered, with the warning that it
       is older, and it loads on yes. The watch still does not offer an earlier signed file over a
       signed catalog. What the agent opens is offered whoever signed it, and a key other than the
       lead's is named. */
    const EARLIER = "This file is an earlier edition than the catalog loaded now.";
    const OLDER_TITLE = /^Older than yours: rev \d+$/;
    /* Review 16's finding 6: a lower rev of the same catalog that is not known
       for sure, its own signature failing or the catalog in use not verified, says what its own number says and no more. */
    const OLDER_SAID = "By its own revision number, this file is older than the catalog in use on this desk.";
    const OPEN_OLDER = "Load rev 1";
    const KEEP_NEWER = "Keep rev 2";
    const atRev = (rev, date) => Object.assign(payload(date), { rev: rev });
    const lab76 = scenario([["catalogs/lamp-2.ec", sign(atRev(2, "2026-09-01"))], ["catalogs/etiuda-ring.json", ring],
      ["huge.ec", atRev(1e15, "2026-08-01")]]);
    const boot76 = run(lab76, ["boot", "settle", "offer", "yes", "settle"]);
    const click76 = run(lab76, ["wire", "click:huge.ec", "settle", "offer", "yes", "settle"], true);
    fs.writeFileSync(path.join(lab76, "catalogs", "lamp-3.ec"), JSON.stringify(sign(atRev(3, "2026-09-20"))), "utf8");
    const watch76 = run(lab76, ["wire", "watch:catalogs/lamp-3.ec", "settle", "offer"], true);
    const offer76 = watch76.offers[0] || {};
    const errs76a = [boot76, click76, watch76].flatMap(o => o.errors || []);
    check(boot76.reloaded && boot76.heldAtEnd === V2.V2_SIG_VALID && click76.reloaded && click76.heldRev === 1e15
      && click76.heldAtEnd === V2.V2_SIG_NONE && offer76.shown === true && (offer76.files || []).includes("lamp-3.ec")
      && watch76.heldRev === 1e15 && watch76.reloaded === false && !errs76a.length,
      "76a an unsigned file at rev 1e15, double-clicked and accepted, does not keep the genuine rev 3 from being offered by the watch: "
      + JSON.stringify({ boot: boot76.heldAtEnd, accepted: click76.heldRev, trust: click76.heldAtEnd, offered: offer76.files || null,
        shown: offer76.shown, still: watch76.heldRev, errors: errs76a.slice(0, 2) }));

    const lab76b = scenario([["catalogs/lamp-1.ec", sign(atRev(1, "2026-08-01"))], ["catalogs/lamp-2.ec", sign(atRev(2, "2026-09-01"))],
      ["catalogs/etiuda-ring.json", ring]]);
    const boot76b = run(lab76b, ["boot", "settle", "offer", "yes", "settle"]);
    const ctrl76 = run(lab76b, ["wire", "watch:catalogs/lamp-1.ec", "settle", "offer"], true);
    const load76 = run(lab76b, ["dom", "library", "load:lamp-1.ec", "settle", "said", "yes", "settle"], true);
    const watchedOlder = ctrl76.offers[0] || {}, loadedOlder = load76.offers[load76.offers.length - 1] || {};
    const errs76c = [boot76b, ctrl76].flatMap(o => o.errors || []);
    const errs76b = (load76.errors || []);
    check(boot76b.heldAtEnd === V2.V2_SIG_VALID && ctrl76.heldAtStart === V2.V2_SIG_VALID && watchedOlder.shown === false
      && ctrl76.heldRev === 2 && ctrl76.toast !== EARLIER && (ctrl76.toast || "").indexOf("matches the catalog") < 0 && !errs76c.length,
      "76c a put-back older signed file is not offered by the watch over a signed held catalog: "
      + JSON.stringify({ held: ctrl76.heldAtStart, rev: ctrl76.heldRev, shown: watchedOlder.shown, toast: ctrl76.toast || "", errors: errs76c.slice(0, 2) }));
    check(loadedOlder.shown === true && OLDER_TITLE.test(loadedOlder.title || "")
      && loadedOlder.yes === OPEN_OLDER && loadedOlder.no === KEEP_NEWER
      && load76.toast !== EARLIER && load76.reloaded === true && load76.heldRev === 1 && !errs76b.length,
      "76b the Library's Load of an older genuine edition is offered with the warning, and yes loads it: "
      + JSON.stringify({ shown: loadedOlder.shown, warn: loadedOlder.warn || null, yes: loadedOlder.yes || "", no: loadedOlder.no || "",
        toast: load76.toast || "", rev: load76.heldRev, errors: errs76b.slice(0, 2) }));

    /* A desk that joined a team, its lead pinned in desk.json. In 76d the lead is somebody else; in 76e and 76f the
       lead is the key that signs the lamp catalog, so the folder's signed edition is the team's own, and its pin carries that key's id. */
    const pinLead = (lab, pub, keyId) => {
      const at = path.join(lab, "userdata", "desk.json"), desk = JSON.parse(fs.readFileSync(at, "utf8"));
      desk.teamPins = { "t-aabbccddeeff0011": { keyId: keyId || "quay-lead", public: pub } };
      fs.writeFileSync(at, JSON.stringify(desk));
    };
    const leadPair = crypto.generateKeyPairSync("ed25519");
    const lab76d = scenario([["catalogs/lamp.ec", sign(payload("2026-09-01"))], ["catalogs/etiuda-ring.json", ring]]);
    pinLead(lab76d, pubHex(leadPair.publicKey));
    const open76d = run(lab76d, ["wire", "click:catalogs/lamp.ec", "settle", "offer", "yes", "settle"]);
    const named76 = open76d.offers[0] || {};
    const fours = crypto.createHash("sha256").update(Buffer.from(pubHex(pair.publicKey), "hex")).digest("hex").slice(0, 16)
      .replace(/(.{4})(?=.)/g, "$1 ");
    /* MOVED: the line printed the key ("This file is signed with the key <fours>, which is not the team leader's."); it says only whose it is not. */
    const signerLine = "This file is not signed by the team leader.";
    check(named76.shown === true && (named76.signer || []).length === 1 && named76.signer[0] === signerLine
      && open76d.reloaded === true && open76d.heldRev === 1 && open76d.heldId === ID && !(open76d.errors || []).length,
      "76d the same catalog, opened on purpose, is offered and names the key that signed it, and yes loads it: "
      + JSON.stringify({ shown: named76.shown, signer: named76.signer || null, rev: open76d.heldRev, id: open76d.heldId,
        errors: (open76d.errors || []).slice(0, 2) }));
    const lab76i = scenario([["catalogs/lamp.ec", bend(sign(payload("2026-09-01")))], ["catalogs/etiuda-ring.json", ring]]);
    pinLead(lab76i, pubHex(leadPair.publicKey));
    const open76i = run(lab76i, ["wire", "click:catalogs/lamp.ec", "settle", "offer"]);
    const bent76 = open76i.offers[0] || {};
    check(bent76.shown === true && (bent76.trust || []).some(l => CHANGED.test(l)) && !(bent76.signer || []).length
      && !(open76i.errors || []).length,
      "76i a file changed since it was signed, opened on a desk with its lead pinned, is offered and is not said to be signed by any key: "
      + JSON.stringify({ shown: bent76.shown, trust: bent76.trust || null, signer: bent76.signer || null, errors: (open76i.errors || []).slice(0, 2) }));

    const lab76e = scenario([["catalogs/lamp-own.ec", atRev(1, "2026-07-01")], ["catalogs/lamp-2.ec", sign(atRev(2, "2026-09-01"))],
      ["catalogs/etiuda-ring.json", ring]]);
    pinLead(lab76e, pubHex(pair.publicKey), KEY_ID);
    const boot76e = run(lab76e, ["boot", "settle", "offer", "yes", "settle"]);
    const load76e = run(lab76e, ["dom", "library", "load:lamp-own.ec", "settle", "said", "yes", "settle"], true);
    const bootOffer = boot76e.offers[0] || {}, ownOffer = load76e.offers[load76e.offers.length - 1] || {};
    check(boot76e.heldRev === 2 && boot76e.heldAtEnd === V2.V2_SIG_VALID && bootOffer.shown === true && !(bootOffer.signer || []).length
      && ownOffer.shown === true && JSON.stringify(ownOffer.warn || []) === JSON.stringify([OLDER_SAID]) && ownOffer.title === "Replace catalog?"
      && load76e.reloaded === true && load76e.heldRev === 1 && load76e.heldId === ID && load76e.heldAtEnd === V2.V2_SIG_NONE
      && !(boot76e.errors || []).length && !(load76e.errors || []).length,
      "76e on a desk whose lead signs the catalog, the lead's edition boots naming no other key, and an unsigned variant of it, opened on purpose, is offered plainly, saying it is older by its own edition number, and loads: "
      + JSON.stringify({ boot: boot76e.heldRev, bootSigner: bootOffer.signer || null, shown: ownOffer.shown, warn: (ownOffer.warn || []).length, title: ownOffer.title || "",
        rev: load76e.heldRev, trust: load76e.heldAtEnd, errors: (boot76e.errors || []).concat(load76e.errors || []).slice(0, 2) }));

    const lab76f = scenario([["catalogs/lamp-2.ec", sign(atRev(2, "2026-09-01"))], ["catalogs/etiuda-ring.json", ring]]);
    pinLead(lab76f, pubHex(pair.publicKey), KEY_ID);
    const boot76f = run(lab76f, ["boot", "settle", "offer", "yes", "settle"]);
    const otherDoc = atRev(1, "2026-09-02");
    otherDoc.id = "other-shop";
    otherDoc.name = "Other Shop";
    fs.writeFileSync(path.join(lab76f, "catalogs", "other.ec"), JSON.stringify(otherDoc), "utf8");
    const load76f = run(lab76f, ["dom", "library", "load:other.ec", "settle", "said", "yes", "settle"], true);
    const otherOffer = load76f.offers[load76f.offers.length - 1] || {};
    check(boot76f.heldId === ID && otherOffer.shown === true && load76f.reloaded === true
      && load76f.heldId === "other-shop" && load76f.heldRev === 1 && !(load76f.errors || []).length,
      "76f a catalog with another id, opened on purpose, is offered and loads: "
      + JSON.stringify({ boot: boot76f.heldId, shown: otherOffer.shown, id: load76f.heldId, rev: load76f.heldRev,
        errors: (load76f.errors || []).slice(0, 2) }));

    /* The older edition words one card differently, so an edition's own marks would have something to count, and
       carries a later date than the held one, so only its rev says it is older. */
    const older76g = atRev(1, "2026-09-05");
    older76g.cards[0].body.en = "Good morning.";
    const lab76g = scenario([["catalogs/lamp-1.ec", sign(older76g)], ["catalogs/lamp-2.ec", sign(atRev(2, "2026-09-01"))],
      ["catalogs/etiuda-ring.json", ring]]);
    const boot76g = run(lab76g, ["boot", "settle", "offer", "yes", "settle"]);
    const click76g = run(lab76g, ["wire", "click:catalogs/lamp-1.ec", "settle", "offer", "yes", "settle"], true);
    const clicked = click76g.offers[0] || {};
    check(boot76g.heldRev === 2 && clicked.shown === true && OLDER_TITLE.test(clicked.title || "")
      && clicked.yes === OPEN_OLDER && clicked.no === KEEP_NEWER && click76g.reloaded === true && click76g.heldRev === 1
      && click76g.heldAtEnd === V2.V2_SIG_VALID && !/loaded:/.test(click76g.toast || "") && click76g.editionMarks === 0
      && !(boot76g.errors || []).length && !(click76g.errors || []).length,
      "76g an older genuine edition, double-clicked, is offered with the warning, yes loads it, and it is not announced as a new edition: "
      + JSON.stringify({ boot: boot76g.heldRev, shown: clicked.shown, warn: clicked.warn || null, yes: clicked.yes || "", no: clicked.no || "",
        rev: click76g.heldRev, trust: click76g.heldAtEnd, toast: click76g.toast || "", marks: click76g.editionMarks,
        errors: (boot76g.errors || []).concat(click76g.errors || []).slice(0, 2) }));

    /* A second key the ring lists for the same catalog: its lower rev is no edition of the held key's, so the page's floor
       does not hold it back, and the offer still says it is older. */
    const pair2 = crypto.generateKeyPairSync("ed25519");
    const sign2 = doc => { const o = JSON.parse(JSON.stringify(doc)); delete o.hash;
      o.sig = { alg: V2.V2_SIG_ALG, keyId: "trust-desk-second" };
      o.sig.value = crypto.sign(null, Buffer.from(V2.v2SignedBytes(o)), pair2.privateKey).toString("hex"); return o; };
    const ring2 = JSON.stringify({ format: V2.V2_RING_FORMAT, kind: V2.V2_RING_KIND,
      keys: [{ catalog: ID, keyId: KEY_ID, alg: V2.V2_SIG_ALG, public: pubHex(pair.publicKey) },
             { catalog: ID, keyId: "trust-desk-second", alg: V2.V2_SIG_ALG, public: pubHex(pair2.publicKey) }] });
    const lab76h = scenario([["catalogs/lamp-2.ec", sign(atRev(2, "2026-09-01"))], ["catalogs/etiuda-ring.json", ring2],
      ["second-1.ec", sign2(atRev(1, "2026-08-01"))], ["first-1.ec", sign(atRev(1, "2026-08-02"))]]);
    const boot76h = run(lab76h, ["boot", "settle", "offer", "yes", "settle"]);
    const same76h = run(lab76h, ["wire", "watch:first-1.ec", "settle", "offer"], true);
    const other76h = run(lab76h, ["wire", "watch:second-1.ec", "settle", "offer"], true);
    const sameOffer = same76h.offers[0] || {}, otherOffer76 = other76h.offers[0] || {};
    check(boot76h.heldRev === 2 && boot76h.heldAtEnd === V2.V2_SIG_VALID && sameOffer.shown === false
      && otherOffer76.shown === true && JSON.stringify(otherOffer76.warn || []) === JSON.stringify([OLDER_SAID]) && otherOffer76.title === "Replace catalog?"
      && otherOffer76.yes === "Confirm" && other76h.heldRev === 2
      && ![boot76h, same76h, other76h].some(o => (o.errors || []).length),
      "76h the page's floor holds a lower rev under the held key and not one under another key the ring lists, which is offered plainly, not as older, saying it is older by its own edition number: "
      + JSON.stringify({ boot: boot76h.heldRev, sameKey: sameOffer.shown, otherKey: otherOffer76.shown, warn: (otherOffer76.warn || []).length,
        title: otherOffer76.title || "", yes: otherOffer76.yes || "",
        still: other76h.heldRev, errors: [boot76h, same76h, other76h].flatMap(o => o.errors || []).slice(0, 2) }));

    /* The listing's own offer of a higher edition, on a desk whose lead signs the catalog: another key's higher rev
       is not offered, and the lead's next one loads by itself (82). */
    const lab76j = scenario([["catalogs/lamp-2.ec", sign(atRev(2, "2026-09-01"))], ["catalogs/etiuda-ring.json", ring2]]);
    pinLead(lab76j, pubHex(pair.publicKey), KEY_ID);
    const boot76j = run(lab76j, ["boot", "settle", "offer", "yes", "settle"]);
    fs.writeFileSync(path.join(lab76j, "catalogs", "lamp-9.ec"), JSON.stringify(sign2(atRev(9, "2026-09-09"))), "utf8");
    const foreign76j = run(lab76j, ["wire", "listing", "settle", "offer"], true);
    fs.renameSync(path.join(lab76j, "catalogs", "lamp-9.ec"), path.join(lab76j, "lamp-9.ec"));
    fs.writeFileSync(path.join(lab76j, "catalogs", "lamp-3.ec"), JSON.stringify(sign(atRev(3, "2026-09-10"))), "utf8");
    const lead76j = run(lab76j, ["dom", "wire", "listing", "settle", "offer"], true);
    const foreignOffer = foreign76j.offers[0] || {};
    check(boot76j.heldRev === 2 && foreignOffer.shown === false && lead76j.reloaded === true && lead76j.askedAtRestart === 0 && lead76j.heldRev === 3
      && ![boot76j, foreign76j, lead76j].some(o => (o.errors || []).length),
      "76j on a desk whose lead signs the catalog, the listing offers nothing of another key's higher edition, and the lead's loads by itself: "
      + JSON.stringify({ boot: boot76j.heldRev, otherKey: foreignOffer.shown, lead: { started: lead76j.reloaded, asked: lead76j.askedAtRestart, rev: lead76j.heldRev },
        errors: [boot76j, foreign76j, lead76j].flatMap(o => o.errors || []).slice(0, 2) }));

    /* OLDER IS A LOWER REV UNDER THE KEY THE HELD CATALOG VERIFIED UNDER. A Load of a lower rev of the held catalog's id, with
       what is held unverified, held under another key, held under the same key, and the same key id on a file that does not
       verify: only the third is called older. */
    const plainly = o => o.shown === true && !(o.warn || []).length && o.title === "Replace catalog?" && o.yes === "Confirm";
    /* A lower rev not known for sure: offered as plainly, with the one sentence its own number allows (review 16's finding 6). */
    const plainSaid = o => o.shown === true && JSON.stringify(o.warn || []) === JSON.stringify([OLDER_SAID]) && o.title === "Replace catalog?" && o.yes === "Confirm";
    const said76 = o => JSON.stringify({ shown: o.shown, title: o.title || "", warn: (o.warn || []).length, yes: o.yes || "", trust: o.trust || null });
    const lab76l = scenario([["catalogs/lamp-2.ec", sign(atRev(2, "2026-09-01"))], ["catalogs/etiuda-ring.json", ring],
      ["huge.ec", atRev(1e15, "2026-08-01")]]);
    const boot76l = run(lab76l, ["boot", "settle", "offer", "yes", "settle"]);
    const take76l = run(lab76l, ["wire", "click:huge.ec", "settle", "offer", "yes", "settle"], true);
    const load76l = run(lab76l, ["wire", "click:catalogs/lamp-2.ec", "settle", "offer"], true);
    const o76l = load76l.offers[load76l.offers.length - 1] || {};
    check(take76l.heldAtEnd === V2.V2_SIG_NONE && take76l.heldRev === 1e15 && plainSaid(o76l)
      && ![boot76l, take76l, load76l].some(o => (o.errors || []).length),
      "76l with an unsigned catalog held at a higher rev, the genuine edition opened on purpose is offered plainly, not as older, saying it is older by its own edition number: " + said76(o76l) + ", errors " + JSON.stringify([boot76l, take76l, load76l].flatMap(o => o.errors || []).slice(0, 2)));

    const lab76m = scenario([["catalogs/lamp-1.ec", sign(atRev(1, "2026-08-01"))], ["catalogs/lamp-2.ec", sign2(atRev(2, "2026-09-01"))],
      ["catalogs/etiuda-ring.json", ring2]]);
    const boot76m = run(lab76m, ["boot", "settle", "offer", "yes", "settle"]);
    const load76m = run(lab76m, ["dom", "library", "load:lamp-1.ec", "settle", "said", "settle", "offer"], true);
    const o76m = load76m.offers[load76m.offers.length - 1] || {};
    check(boot76m.heldRev === 2 && boot76m.heldAtEnd === V2.V2_SIG_VALID && plainSaid(o76m)
      && ![boot76m, load76m].some(o => (o.errors || []).length),
      "76m with a catalog held verified under another key, a lower rev under this key, opened on purpose, is offered plainly, not as older, saying it is older by its own edition number: " + said76(o76m));

    const lab76n = scenario([["catalogs/lamp-1.ec", sign(atRev(1, "2026-08-01"))], ["catalogs/lamp-2.ec", sign(atRev(2, "2026-09-01"))],
      ["catalogs/etiuda-ring.json", ring]]);
    const boot76n = run(lab76n, ["boot", "settle", "offer", "yes", "settle"]);
    const load76n = run(lab76n, ["dom", "library", "load:lamp-1.ec", "settle", "said", "settle", "offer"], true);
    const o76n = load76n.offers[load76n.offers.length - 1] || {};
    check(boot76n.heldRev === 2 && o76n.shown === true && OLDER_TITLE.test(o76n.title || "") && o76n.title === "Older than yours: rev 1"
      && o76n.yes === OPEN_OLDER && o76n.no === KEEP_NEWER && ![boot76n, load76n].some(o => (o.errors || []).length),
      "76n with a catalog held verified under the same key, a lower rev of it opened on purpose is offered as older, with the warning: " + said76(o76n));

    const lab76o = scenario([["catalogs/lamp-1.ec", bend(sign(atRev(1, "2026-08-01")))], ["catalogs/lamp-2.ec", sign(atRev(2, "2026-09-01"))],
      ["catalogs/etiuda-ring.json", ring]]);
    const boot76o = run(lab76o, ["boot", "settle", "offer", "yes", "settle"]);
    const load76o = run(lab76o, ["dom", "library", "load:lamp-1.ec", "settle", "said", "settle", "offer"], true);
    const o76o = load76o.offers[load76o.offers.length - 1] || {};
    check(boot76o.heldRev === 2 && plainSaid(o76o) && (o76o.trust || []).some(l => CHANGED.test(l))
      && ![boot76o, load76o].some(o => (o.errors || []).length),
      "76o a lower rev naming the held catalog's key id, whose signature then fails, is offered plainly once that is known, saying it is older"
      + " by its own edition number: " + said76(o76o) + " " + JSON.stringify(o76o.warn || null));

    /* 76y, review 16's finding 6 : the catalog in use held at rev 2 with its signature failing (its trust invalid), and
       a rev 1 the lead really signed opened on purpose from the Library: offered plainly, saying it is older by its own number. */
    const lab76y = scenario([["catalogs/lamp-1.ec", sign(atRev(1, "2026-08-01"))], ["catalogs/etiuda-ring.json", ring],
      ["bent-2.ec", bend(sign(atRev(2, "2026-09-01")))]]);
    run(lab76y, ["boot", "settle", "offer", "yes", "settle"]);
    /* The bent rev 2 double-clicked and taken, so the catalog in use is rev 2 with its trust invalid. */
    const boot76y = run(lab76y, ["wire", "click:bent-2.ec", "settle", "offer", "yes", "settle"], true);
    /* Opened on purpose by a double-click, which the review's sequence names beside the Library's Load; what the Library said is printed. */
    const lib76y = run(lab76y, ["dom", "library", "load:lamp-1.ec", "settle", "said", "settle", "offer"], true);
    const load76y = run(lab76y, ["wire", "click:catalogs/lamp-1.ec", "settle", "offer"], true);
    const o76y = load76y.offers[load76y.offers.length - 1] || {};
    check(boot76y.heldRev === 2 && boot76y.heldAtEnd === V2.V2_SIG_INVALID && plainSaid(o76y)
      && ![boot76y, load76y].some(o => (o.errors || []).length),
      "76y with the catalog in use not verified, a lower rev the lead signed, opened on purpose, is offered plainly, saying it is older by its"
      + " own edition number: " + said76(o76y) + " " + JSON.stringify({ held: boot76y.heldAtEnd, rev: boot76y.heldRev, warn: o76y.warn || null,
        library: { offers: (lib76y.offers || []).length, toast: lib76y.toast || "", said: lib76y.said || null } }));
    /* 76z: lifting plant:older-said (the sentence for a lower rev not known for sure) turns 76y red, in a copy of src/. */
    if (PLANTS_OFF) console.log("  SKIP  76z lifting plant:older-said offers the lower unverified rev with no sentence (ETIUDA_PLANTS=off)");
    else {
      const lab76z = scenario([["catalogs/lamp-1.ec", sign(atRev(1, "2026-08-01"))], ["catalogs/etiuda-ring.json", ring],
        ["bent-2.ec", bend(sign(atRev(2, "2026-09-01")))]]);
      run(lab76z, ["boot", "settle", "offer", "yes", "settle"]);
      run(lab76z, ["wire", "click:bent-2.ec", "settle", "offer", "yes", "settle"], true);
      fs.cpSync(path.join(ROOT, "src"), path.join(lab76z, "src"), { recursive: true });
      const offerFile = path.join(lab76z, "src", "modules", "catalog-offer.js");
      const lines = fs.readFileSync(offerFile, "utf8").split("\n"), at = lines.findIndex(l => l.indexOf("plant:older-said") >= 0);
      if (at >= 0) { lines[at] = "  const olderSaid=false;"; fs.writeFileSync(offerFile, lines.join("\n"), "utf8"); }
      const p76z = at >= 0 ? run(lab76z, ["wire", "click:catalogs/lamp-1.ec", "settle", "offer"], true, { modRoot: lab76z }) : null;
      const oz = p76z ? (p76z.offers[p76z.offers.length - 1] || {}) : {};
      check(!!p76z && oz.shown === true && !(oz.warn || []).length && !plainSaid(oz),
        "76z lifting plant:older-said offers the lower unverified rev with no sentence (FAIL 76y): " + (p76z ? said76(oz) : "plant line absent"));
    }

    /* AN UPDATE IS A HIGHER REV UNDER THE KEY THE HELD CATALOG VERIFIED UNDER. The higher file sits in a folder the
       shell does not scan, so the boot holds rev 2 and only a double-click offers rev 3. Unsigned, another key, an
       unverified catalog in use, and a file whose signature then fails are each offered plainly. The offer is still
       made, and the unsigned one still loads. */
    const UPDATE_FOUND = /^Rev \d+ is ready to load$/, LOAD_UPDATE = /^Load rev \d+$/, KEEP_CURRENT = "Keep current";
    const asUpdate = o => o.shown === true && !(o.warn || []).length && UPDATE_FOUND.test(o.title || "") && LOAD_UPDATE.test(o.yes || "") && o.no === "Not now";
    const plainKept = o => plainly(o) && o.no === KEEP_CURRENT;
    const higherLab = (file, ringText) => {
      const lab = scenario([["catalogs/lamp-2.ec", sign(atRev(2, "2026-09-01"))], ["catalogs/etiuda-ring.json", ringText]]);
      fs.mkdirSync(path.join(lab, "elsewhere"));
      fs.writeFileSync(path.join(lab, "elsewhere", "lamp-3.ec"), JSON.stringify(file), "utf8");
      return lab;
    };
    const lab76p = higherLab(sign(atRev(3, "2026-09-20")), ring);
    const boot76p = run(lab76p, ["boot", "settle", "offer", "yes", "settle"]);
    const open76p = run(lab76p, ["wire", "click:elsewhere/lamp-3.ec", "settle", "offer"], true);
    const o76p = open76p.offers[open76p.offers.length - 1] || {};
    check(boot76p.heldRev === 2 && boot76p.heldAtEnd === V2.V2_SIG_VALID && asUpdate(o76p)
      && ![boot76p, open76p].some(o => (o.errors || []).length),
      "76p with a catalog held verified under the same key, a higher rev of it opened on purpose is offered as an update: " + said76(o76p)
      + ", errors " + JSON.stringify([boot76p, open76p].flatMap(o => o.errors || []).slice(0, 2)));

    const lab76q = higherLab(atRev(3, "2026-09-20"), ring);
    const boot76q = run(lab76q, ["boot", "settle", "offer", "yes", "settle"]);
    const open76q = run(lab76q, ["wire", "click:elsewhere/lamp-3.ec", "settle", "offer", "yes", "settle"], true);
    const o76q = open76q.offers[0] || {};
    check(boot76q.heldRev === 2 && boot76q.heldAtEnd === V2.V2_SIG_VALID && plainKept(o76q)
      && open76q.reloaded === true && open76q.heldRev === 3 && open76q.editionMarks === 0
      && ![boot76q, open76q].some(o => (o.errors || []).length),
      "76q a higher rev unsigned, over a catalog held verified, is offered plainly and loads, and is not announced as a new edition: "
      + said76(o76q) + ", rev " + open76q.heldRev + ", marks " + open76q.editionMarks);

    const lab76r = higherLab(sign2(atRev(3, "2026-09-20")), ring2);
    const boot76r = run(lab76r, ["boot", "settle", "offer", "yes", "settle"]);
    const open76r = run(lab76r, ["wire", "click:elsewhere/lamp-3.ec", "settle", "offer"], true);
    const o76r = open76r.offers[open76r.offers.length - 1] || {};
    check(boot76r.heldRev === 2 && boot76r.heldAtEnd === V2.V2_SIG_VALID && plainKept(o76r)
      && ![boot76r, open76r].some(o => (o.errors || []).length),
      "76r a higher rev under another key, over a catalog held verified, is offered plainly: " + said76(o76r)
      + ", errors " + JSON.stringify([boot76r, open76r].flatMap(o => o.errors || []).slice(0, 2)));

    const lab76s = scenario([["catalogs/lamp-1.ec", atRev(1, "2026-09-01")], ["catalogs/etiuda-ring.json", ring]]);
    fs.mkdirSync(path.join(lab76s, "elsewhere"));
    fs.writeFileSync(path.join(lab76s, "elsewhere", "lamp-3.ec"), JSON.stringify(sign(atRev(3, "2026-09-20"))), "utf8");
    const boot76s = run(lab76s, ["boot", "settle", "offer", "yes", "settle"]);
    const open76s = run(lab76s, ["wire", "click:elsewhere/lamp-3.ec", "settle", "offer"], true);
    const o76s = open76s.offers[open76s.offers.length - 1] || {};
    check(boot76s.heldRev === 1 && boot76s.heldAtEnd === V2.V2_SIG_NONE && plainKept(o76s)
      && ![boot76s, open76s].some(o => (o.errors || []).length),
      "76s a higher rev opened over a catalog that did not verify is offered plainly: " + said76(o76s)
      + ", errors " + JSON.stringify([boot76s, open76s].flatMap(o => o.errors || []).slice(0, 2)));

    const lab76t = higherLab(bend(sign(atRev(3, "2026-09-20"))), ring);
    const boot76t = run(lab76t, ["boot", "settle", "offer", "yes", "settle"]);
    const open76t = run(lab76t, ["wire", "click:elsewhere/lamp-3.ec", "settle", "offer"], true);
    const o76t = open76t.offers[open76t.offers.length - 1] || {};
    check(boot76t.heldRev === 2 && plainKept(o76t) && (o76t.trust || []).some(l => CHANGED.test(l))
      && ![boot76t, open76t].some(o => (o.errors || []).length),
      "76t a higher rev naming the held catalog's key id, whose signature then fails, is offered plainly once that is known: " + said76(o76t));

    /* THE LATE CHECK TURNS A SAME-KEY UPDATE INTO A REPLACEMENT. Rev 2 is held verified, then the file in the
       folder is that catalog's next rev with the signature bent and one card's text changed, so a load that still
       thinks it is an edition writes a mark and a load that does not writes none. */
    const lab76u = scenario([["catalogs/lamp-2.ec", sign(atRev(2, "2026-09-01"))], ["catalogs/etiuda-ring.json", ring]]);
    const boot76u = run(lab76u, ["boot", "settle", "offer", "yes", "settle"]);
    const broken76u = bend(sign(atRev(3, "2026-09-20")));
    broken76u.cards.forEach(card => { if (card.id === "c-warm") card.body = { en: "Good day, later." }; });
    fs.writeFileSync(path.join(lab76u, "catalogs", "lamp-2.ec"), JSON.stringify(broken76u), "utf8");
    const found76u = run(lab76u, ["desk", "boot", "settle", "settle", "offer", "readwait", "yes", "settle"], true, { band: true });
    const o76u = found76u.offers[0] || {}, w76u = ((found76u.read && found76u.read.wait) || [])[0] || {};
    check(boot76u.heldRev === 2 && boot76u.heldAtEnd === V2.V2_SIG_VALID && plainKept(o76u)
      && !(o76u.holds || []).length && (o76u.trust || []).some(l => CHANGED.test(l))
      && w76u.waiting === false && w76u.dot === false
      && found76u.reloaded === true && found76u.heldRev === 3 && found76u.editionMarks === 0
      && ![boot76u, found76u].some(o => (o.errors || []).length),
      "76u a higher rev whose signature fails after the offer opened drops the carries-on line and the waiting dot, and Yes loads it as a replacement: "
      + said76(o76u) + ", holds " + JSON.stringify(o76u.holds || null) + ", wait " + JSON.stringify(w76u)
      + ", rev " + found76u.heldRev + ", marks " + found76u.editionMarks
      + ", errors " + JSON.stringify([boot76u, found76u].flatMap(o => o.errors || []).slice(0, 2)));

    /* THE SIGNATURE ALREADY FAILED when this offer was built. The first bubble is declined before the check
       returns, so the name still waits, and opening it again is the offer of that same file. */
    const lab76v = scenario([["catalogs/lamp-2.ec", sign(atRev(2, "2026-09-01"))], ["catalogs/etiuda-ring.json", ring]]);
    const boot76v = run(lab76v, ["boot", "settle", "offer", "yes", "settle"]);
    fs.writeFileSync(path.join(lab76v, "catalogs", "lamp-2.ec"), JSON.stringify(bend(sign(atRev(3, "2026-09-20")))), "utf8");
    const again76v = run(lab76v, ["desk", "boot", "escape", "settle", "settle", "reopen", "offer"], true, { band: true });
    const o76v = again76v.offers[0] || {};
    check(boot76v.heldRev === 2 && boot76v.heldAtEnd === V2.V2_SIG_VALID && plainKept(o76v)
      && (o76v.trust || []).some(l => CHANGED.test(l))
      && ![boot76v, again76v].some(o => (o.errors || []).length),
      "76v a higher rev whose signature has already failed when the offer opens is offered plainly: " + said76(o76v)
      + ", errors " + JSON.stringify([boot76v, again76v].flatMap(o => o.errors || []).slice(0, 2)));

    /* r16e (review 16, finding 3): Yes pressed while the offer still calls a higher rev the update under the held key and its
       check has not answered (the leads never answer here, so the 2 s wait runs out): nothing loads, the words turn plain, and a
       second Yes loads it as a plain replacement. r16f: the guard lifted in a copy of src/ in the lab loads it at the first Yes. */
    const plan16e = ["wire", "hangleads", "click:elsewhere/lamp-3.ec", "offer", "yesAtOnce", "wait:2600", "offer", "yes", "wait:2600"];
    const r16eLab = () => { const lab = higherLab(bend(sign(atRev(3, "2026-09-20"))), ring); run(lab, ["boot", "settle", "offer", "yes", "settle"]); return lab; };
    const lab16e = r16eLab();
    const boot16e = launches[launches.length - 1];
    const open16e = run(lab16e, plan16e, true);
    const o16e = open16e.offers || [];
    check(boot16e.heldRev === 2 && boot16e.heldAtEnd === V2.V2_SIG_VALID && o16e.length === 2 && asUpdate(o16e[0]) && plainly(o16e[1])
      && open16e.reloaded === true && open16e.heldRev === 3 && !(open16e.errors || []).length,
      "r16e a Yes given while the offer calls an unchecked higher rev the update under the held key loads nothing until it is valid: the words"
      + " turn plain, and a second Yes loads it: " + JSON.stringify({ offers: o16e.map(said76), reloaded: open16e.reloaded, rev: open16e.heldRev, errors: open16e.errors || [] }));
    if (PLANTS_OFF) console.log("  SKIP  r16f lifting plant:offer-yes-valid loads the unchecked file at the first Yes (ETIUDA_PLANTS=off)");
    else {
      const lab16f = r16eLab();
      fs.cpSync(path.join(ROOT, "src"), path.join(lab16f, "src"), { recursive: true });
      const offerFile = path.join(lab16f, "src", "modules", "catalog-offer.js");
      const lines = fs.readFileSync(offerFile, "utf8").split("\n"), at = lines.findIndex(l => l.indexOf("plant:offer-yes-valid") >= 0);
      if (at >= 0) { lines.splice(at, 1); fs.writeFileSync(offerFile, lines.join("\n"), "utf8"); }
      const p16f = at >= 0 ? run(lab16f, plan16e, true, { modRoot: lab16f }) : null;
      check(!!p16f && (p16f.offers || []).length === 1 && p16f.reloaded === true && p16f.heldRev === 3,
        "r16f lifting plant:offer-yes-valid loads the unchecked file at the first Yes (FAIL r16e): "
        + JSON.stringify(p16f ? { offers: (p16f.offers || []).length, reloaded: p16f.reloaded, rev: p16f.heldRev } : "plant line absent"));
    }

    /* r16g (review 16, finding 2): a row's key belongs to the bytes it was read from. A signed file not in use shows its
       gold key; its bytes are then replaced by another catalog whose signature fails, its file time put back, and the Library drawn
       again in the same page: the row does not keep the gold key. other.ec is written first, so the boot holds lamp-2.ec. r16h: the cache's key without the bytes, in a copy of src/. */
    const other16 = Object.assign(payload("2026-09-05", "Other Shop"), { id: "other-shop" });
    const r16gLab = () => {
      const lab = scenario([["catalogs/other.ec", sign(other16)], ["catalogs/lamp-2.ec", sign(atRev(2, "2026-09-01"))],
        ["catalogs/etiuda-ring.json", JSON.stringify({ format: V2.V2_RING_FORMAT, kind: V2.V2_RING_KIND, keys: JSON.parse(ring).keys
          .concat([{ catalog: "other-shop", keyId: KEY_ID, alg: V2.V2_SIG_ALG, public: pubHex(pair.publicKey) }]) })]]);
      fs.mkdirSync(path.join(lab, "elsewhere"));
      fs.writeFileSync(path.join(lab, "elsewhere", "forged.ec"), JSON.stringify(bend(sign(Object.assign({}, other16, { name: "Other Shop, forged" })))), "utf8");
      run(lab, ["boot", "settle", "offer", "yes", "settle"]);
      return lab;
    };
    const plan16g = ["library", "swap:catalogs/other.ec,elsewhere/forged.ec", "library"];
    const lab16g = r16gLab();
    const g16 = run(lab16g, plan16g, true);
    const before16 = row(g16, "other.ec", 0), after16 = row(g16, "other.ec", 1);
    check(!!before16 && !!before16.key && before16.key.valid && !!after16 && !(after16.key && after16.key.valid) && !(g16.errors || []).length,
      "r16g a row whose file's bytes changed under the same file time does not keep the gold key its old bytes earned: before "
      + said(before16) + ", after " + said(after16));
    if (PLANTS_OFF) console.log("  SKIP  r16h rewriting plant:ec-trust-bytes keeps the old gold key (ETIUDA_PLANTS=off)");
    else {
      const lab16h = r16gLab();
      fs.cpSync(path.join(ROOT, "src"), path.join(lab16h, "src"), { recursive: true });
      const offerFile = path.join(lab16h, "src", "modules", "catalog-offer.js"), from = '+"|"+String(f.bytesSha||"")';
      const lines = fs.readFileSync(offerFile, "utf8").split("\n"), at = lines.findIndex(l => l.indexOf("plant:ec-trust-bytes") >= 0);
      const ok = at >= 0 && lines[at].split(from).length === 2;
      if (ok) { lines[at] = lines[at].replace(from, () => ""); fs.writeFileSync(offerFile, lines.join("\n"), "utf8"); }
      const h16 = ok ? run(lab16h, plan16g, true, { modRoot: lab16h }) : null;
      const kept = h16 ? row(h16, "other.ec", 1) : null;
      check(!!kept && !!kept.key && kept.key.valid, "r16h rewriting plant:ec-trust-bytes keeps the old gold key on the changed file (FAIL r16g): "
        + (h16 ? said(kept) : "plant line absent"));
    }

    /* AN EQUAL REV IS NOT AN UPDATE UNLESS IT VERIFIED UNDER THE HELD KEY. Unsigned, with a later date, keeps
       the trust line and is offered as a replacement. The same key id, once its signature has failed, likewise. */
    const UNSIGNED_EDITION = /is signed, and this revision is not/;
    const lab76w = higherLab(atRev(2, "2026-10-01"), ring);
    const boot76w = run(lab76w, ["boot", "settle", "offer", "yes", "settle"]);
    const open76w = run(lab76w, ["wire", "click:elsewhere/lamp-3.ec", "settle", "offer", "readwait"], true, { band: true });
    const o76w = open76w.offers[0] || {}, w76w = ((open76w.read && open76w.read.wait) || [])[0] || {};
    check(boot76w.heldRev === 2 && boot76w.heldAtEnd === V2.V2_SIG_VALID && plainKept(o76w)
      && (o76w.trust || []).some(l => UNSIGNED_EDITION.test(l))
      && w76w.waiting === false && w76w.dot === false
      && ![boot76w, open76w].some(o => (o.errors || []).length),
      "76w an unsigned equal rev with a later date, over a catalog held verified, is offered plainly: " + said76(o76w)
      + ", trust " + JSON.stringify(o76w.trust || null) + ", wait " + JSON.stringify({ waiting: w76w.waiting, dot: w76w.dot })
      + ", errors " + JSON.stringify([boot76w, open76w].flatMap(o => o.errors || []).slice(0, 2)));

    const lab76x = higherLab(bend(sign(atRev(2, "2026-10-01"))), ring);
    const boot76x = run(lab76x, ["boot", "settle", "offer", "yes", "settle"]);
    const open76x = run(lab76x, ["wire", "click:elsewhere/lamp-3.ec", "settle", "offer"], true);
    const o76x = open76x.offers[open76x.offers.length - 1] || {};
    check(boot76x.heldRev === 2 && plainKept(o76x) && (o76x.trust || []).some(l => CHANGED.test(l))
      && ![boot76x, open76x].some(o => (o.errors || []).length),
      "76x an equal rev naming the held catalog's key id, whose signature then fails, is offered plainly once that is known: " + said76(o76x));

    /* The yes is what raises the mark for a file the agent opened: the shell's mark in desk.json, read after a Load declined
       and after the same Load taken. The file is a second catalog of the same key, dated before the first, so no boot chooses it
       and only the Load hands it over. */
    const ANNEX = "lamp-annex";
    const ringK = JSON.stringify({ format: V2.V2_RING_FORMAT, kind: V2.V2_RING_KIND,
      keys: [ID, ANNEX].map(c => ({ catalog: c, keyId: KEY_ID, alg: V2.V2_SIG_ALG, public: pubHex(pair.publicKey) })) });
    const lab76k = scenario([["catalogs/lamp-2.ec", sign(atRev(2, "2026-09-01"))], ["catalogs/etiuda-ring.json", ringK]]);
    const markIn = (lab, id) => { const d = JSON.parse(fs.readFileSync(path.join(lab, "userdata", "desk.json"), "utf8"));
      return ((d.catalogRevs || {})[id] || {})[pubHex(pair.publicKey)]; };
    const boot76k = run(lab76k, ["boot", "settle", "offer", "yes", "settle"]);
    const k0 = [markIn(lab76k, ID), markIn(lab76k, ANNEX)];
    const annex = Object.assign(atRev(3, "2026-09-10"), { id: ANNEX, name: "Lamp Annex" });
    const annexAt = path.join(lab76k, "catalogs", "annex.ec");
    fs.writeFileSync(annexAt, JSON.stringify(sign(annex)), "utf8");
    const long = Date.now() / 1000 - 86400;
    fs.utimesSync(annexAt, long, long);
    const no76k = run(lab76k, ["dom", "library", "load:annex.ec", "settle", "said", "no", "settle"], true);
    const k1 = [markIn(lab76k, ID), markIn(lab76k, ANNEX)];
    const yes76k = run(lab76k, ["dom", "library", "load:annex.ec", "settle", "said", "yes", "settle"], true);
    const k2 = [markIn(lab76k, ID), markIn(lab76k, ANNEX)];
    const declined = no76k.offers[no76k.offers.length - 1] || {};
    check(boot76k.heldRev === 2 && k0[0] === 2 && k0[1] === undefined && declined.shown === true && no76k.heldId === ID
      && k1[0] === 2 && k1[1] === undefined && yes76k.reloaded === true && yes76k.heldId === ANNEX && k2[0] === 2 && k2[1] === 3
      && ![boot76k, no76k, yes76k].some(o => (o.errors || []).length),
      "76k a Load the agent declines leaves the shell's marks where they were, and the same Load taken raises that catalog's to its rev: "
      + JSON.stringify({ boot: k0, offered: declined.shown, declined: k1, taken: k2, held: yes76k.heldId,
        errors: [boot76k, no76k, yes76k].flatMap(o => o.errors || []).slice(0, 2) }));

    /* 77: A COLLEAGUE'S FILE WHOSE DESK IS OFF THE TEAM'S ROSTER (board 889). The desk pins a team's lead and keeps the roster
       it accepted, written into desk.json as the shell writes them, with no team file in the folder. Asked for by name
       with a desk id, which only the retired Work from this file passed, nothing is read, and the drop and Import below are the
       ways such a file is offered. In the Library only the roster's desks are drawn, and this
       desk's own file still says its edits are in the folder. */
    const lead77 = crypto.generateKeyPairSync("ed25519");
    const TEAM77 = "t-" + "7a".repeat(8), LEAD77 = { keyId: "roster-lead", public: pubHex(lead77.publicKey) };
    const onRoster = (lab, ids, branch, unpinned) => {
      const at = path.join(lab, "userdata", "desk.json"), env = JSON.parse(fs.readFileSync(at, "utf8"));
      env.teamPins = unpinned ? {} : { [TEAM77]: LEAD77 };
      env.teamEpochSeen = { [TEAM77]: 1 };
      env.teamRoster = { [TEAM77]: { epoch: 1, desks: ids } };
      if (branch) env.branch = { sign: { pub: branch.raw.toString("hex"), priv: "sealed" }, box: { pub: "ef".repeat(32), priv: "sealed" } };
      fs.writeFileSync(at, JSON.stringify(env), "utf8");
    };
    // The refusal's toast selects its words for a screen reader, which the stub page has no range for.
    const STUB_TOAST = /selectNodeContents/;
    const alone77 = id => Object.assign(JSON.parse(JSON.stringify(wanted)), { id: id, name: "Kiosk " + id });
    const lab77 = scenario([]);
    const bo77 = deskOf(alone77("bo-kiosk"), "Bo", null, lab77), bo77File = "lamp-" + sha8("bo-kiosk") + ".ec";
    onRoster(lab77, ["k-" + "0".repeat(16)]);
    const off77 = run(lab77, ["deskload:" + bo77File + "," + bo77.id, "said", "settle"]);
    const o77 = off77.offers[0] || {};
    check(o77.shown !== true && !off77.reloaded && off77.heldId === "" && !(off77.errors || []).filter(e => !STUB_TOAST.test(e)).length,
      "77a a colleague's file asked for by name with its desk id, which the loader no longer takes, is not offered and not loaded (the sentence read: on an empty desk, a file asked for whose desk is off the team's roster is offered with the note rather than loaded at once): "
      + JSON.stringify({ shown: o77.shown, roster: o77.roster, yes: o77.yes, loaded: off77.reloaded, held: off77.heldId, errors: (off77.errors || []).slice(0, 2) }));
    const lab77A = scenario([]), bo77A = deskOf(alone77("bo-kiosk"), "Bo", null, lab77A);
    onRoster(lab77A, [bo77A.id]);
    const on77 = run(lab77A, ["deskload:" + bo77File + "," + bo77A.id, "said", "settle"]);
    check(!on77.reloaded && on77.heldId === "" && !(on77.offers[0] || {}).shown && !(on77.errors || []).filter(e => !STUB_TOAST.test(e)).length,
      "77A THE CONTROL: the same file, its desk on the roster, is not loaded either, the desk id being ignored (the sentence read: loads at once on the empty desk as before, with no offer and no note): "
      + JSON.stringify({ loaded: on77.reloaded, held: on77.heldId, offer: (on77.offers[0] || {}).shown, errors: (on77.errors || []).slice(0, 2) }));
    const lab77b = accepted();
    const pin77 = JSON.parse(JSON.parse(fs.readFileSync(path.join(lab77b, "userdata", "desk.json"), "utf8")).keys.eCatalog).pin;
    const grown77 = body => { const d = JSON.parse(JSON.stringify(wanted)); d.grew = { id: ID, rev: 1, sha: pin77 }; d.cards[0].body.en = body; return d; };
    const own77 = deskOf(grown77("Hello there."), "Max", crypto.generateKeyPairSync("ed25519"), lab77b);
    const ola77 = deskOf(grown77("Good day to you."), "Ola", null, lab77b), cy77 = deskOf(grown77("Good day, from Cy."), "Cy", null, lab77b);
    onRoster(lab77b, [ola77.id], own77);
    const r77 = run(lab77b, ["desk", "rows"], true), rows77 = r77.rows[0] || [];
    check(same(rows77.map(r => r.name), ["lamp.ec", "Ola, a team member"]) && same((rows77[0] || {}).mine, ["Your edits are with the team"])
      && rows77.every(r => r.fp !== cy77.four) && !(r77.errors || []).length,
      "77b the Library draws the roster's desk and not the one off it, and this desk's own file, though the roster does not list it, still says its edits are with the team: "
      + JSON.stringify({ rows: rows77.map(r => [r.name, r.fp, r.mine]), errors: (r77.errors || []).slice(0, 2) }));
    /* The lead adds a desk at the epoch already accepted: the team file says so, under the pinned lead, and the roster kept
       at that epoch follows it. The file lands while the desk runs, after its boot has read the folder, so the listing
       itself heeds it. It lists desks only, with no key for anybody, so nothing is sealed or opened. */
    const team77 = { format: 1, kind: "etiuda-team", id: TEAM77, catalogs: [ID], lead: LEAD77, sealed: false, exportsSealed: false, epoch: 1, channel: relayChannelOf(TEAM77),
      roster: [ola77, cy77].map(d => ({ desk: { id: d.id, key: d.raw.toString("hex"), box: "ef".repeat(32) } })) };
    team77.sig = { alg: "Ed25519", keyId: LEAD77.keyId };
    team77.sig.value = crypto.sign(null, Buffer.from(V2.v2SignedBytes(team77)), lead77.privateKey).toString("hex");
    /* 77c, moved: the desk is put on the team's relay mirror (the team file lands in the mirror, where a team file is read; a folder was read as
       a team's before), what `catalogs` held carried to it first. */
    relayizeDesk(path.join(lab77b, "userdata"));
    relayMirrorProgram({ store: path.join(lab77b, "catalogs"), mirror: relayMirrorOf(path.join(lab77b, "userdata"), TEAM77) }).syncOnce();
    const r77c = run(lab77b, ["desk", "drop", "rows"], true, { drop: { rel: "etiuda-team.json", text: JSON.stringify(team77) } });
    const rows77c = r77c.rows[0] || [];
    check(same(rows77c.map(r => r.name).sort(), ["Cy, a team member", "Ola, a team member", "lamp.ec"]) && !(r77c.errors || []).length,
      "77c a desk the lead adds to the roster at the epoch already accepted is drawn at the next listing once the team file says so: "
      + JSON.stringify({ rows: rows77c.map(r => r.name), errors: (r77c.errors || []).slice(0, 2) }));
    fs.unlinkSync(path.join(lab77b, "catalogs", "etiuda-team.json"));
    const lab77d = accepted();
    const ola77d = deskOf(grown77("Good day to you."), "Ola", null, lab77d), cy77d = deskOf(grown77("Good day, from Cy."), "Cy", null, lab77d);
    onRoster(lab77d, [ola77d.id], null, true);
    const r77d = run(lab77d, ["desk", "rows"], true), rows77d = r77d.rows[0] || [];
    check(same(rows77d.map(r => r.name).sort(), ["Cy, a team member", "Ola, a team member", "lamp.ec"]) && cy77d.id !== ola77d.id && !(r77d.errors || []).length,
      "77d a roster kept for a team whose lead this desk no longer pins, as after the lead is forgotten, draws every desk as a desk with no team does: "
      + JSON.stringify({ rows: rows77d.map(r => r.name), errors: (r77d.errors || []).slice(0, 2) }));

    /* A file opened on purpose, through the shell: a drop and Import. The shell's one note is the sentence. An empty
       desk asks when the writer is off the roster, and a member's drop still asks, as a double-click does today. */
    const offPath = (who, file) => "catalogs/desks/" + who.id + "/" + file;
    const lab77e = scenario([]);
    const bo77e = deskOf(alone77("bo-kiosk"), "Bo", null, lab77e);
    onRoster(lab77e, ["k-" + "0".repeat(16)]);
    const dropOff = run(lab77e, ["wire", "openpath:" + offPath(bo77e, bo77File), "said"]);
    const dOff = dropOff.offers[0] || {};
    check(dOff.shown === true && same(dOff.roster, ["This file comes from outside the team."]) && !dropOff.reloaded
      && dropOff.heldId === "" && !(dropOff.errors || []).length,
      "77e a drop of a file whose desk is off the roster is offered with the note, and an empty desk does not load it: "
      + JSON.stringify({ shown: dOff.shown, roster: dOff.roster, loaded: dropOff.reloaded, held: dropOff.heldId, errors: (dropOff.errors || []).slice(0, 2) }));
    const lab77f = scenario([]);
    const bo77f = deskOf(alone77("bo-kiosk"), "Bo", null, lab77f);
    onRoster(lab77f, [bo77f.id]);
    const dropOn = run(lab77f, ["wire", "openpath:" + offPath(bo77f, bo77File), "said"]);
    const dOn = dropOn.offers[0] || {};
    check(dOn.shown === true && same(dOn.roster, []) && !dropOn.reloaded && !(dropOn.errors || []).length,
      "77f THE CONTROL: a drop of a member's file is offered as a double-click is, with no note, and is not loaded at once: "
      + JSON.stringify({ shown: dOn.shown, roster: dOn.roster, loaded: dropOn.reloaded, errors: (dropOn.errors || []).slice(0, 2) }));
    const lab77g = scenario([]);
    const bo77g = deskOf(alone77("bo-kiosk"), "Bo", null, lab77g);
    onRoster(lab77g, ["k-" + "0".repeat(16)]);
    const impOff = run(lab77g, ["pickpath:" + offPath(bo77g, bo77File), "said"]);
    const iOff = impOff.offers[0] || {};
    check(iOff.shown === true && same(iOff.roster, ["This file comes from outside the team."]) && !impOff.reloaded
      && impOff.heldId === "" && !(impOff.errors || []).length,
      "77g Import of a file whose desk is off the roster asks, with the note, and an empty desk does not load it: "
      + JSON.stringify({ shown: iOff.shown, roster: iOff.roster, loaded: impOff.reloaded, held: impOff.heldId, errors: (impOff.errors || []).slice(0, 2) }));
    const lab77h = scenario([]);
    const bo77h = deskOf(alone77("bo-kiosk"), "Bo", null, lab77h);
    onRoster(lab77h, [bo77h.id]);
    const impOn = run(lab77h, ["pickpath:" + offPath(bo77h, bo77File), "said"]);
    check(impOn.reloaded === true && impOn.heldId === bo77h.doc.id && !(impOn.offers[0] || {}).shown && !(impOn.errors || []).length,
      "77h THE CONTROL: Import of a member's file loads at once on the empty desk, with no offer and no note: "
      + JSON.stringify({ loaded: impOn.reloaded, held: impOn.heldId, offer: (impOn.offers[0] || {}).shown, errors: (impOn.errors || []).slice(0, 2) }));
    const lab77i = scenario([]);
    const bo77i = deskOf(alone77("bo-kiosk"), "Bo", null, lab77i);
    onRoster(lab77i, ["k-" + "0".repeat(16)]);
    run(lab77i, ["pickpath:" + offPath(bo77i, bo77File), "said", "settle"]);
    const histOff = run(lab77i, ["hist", "said"]);
    const hOff = histOff.offers[0] || {};
    check(hOff.shown === true && same(hOff.roster, ["This file comes from outside the team."]) && !histOff.reloaded
      && !(histOff.errors || []).length,
      "77i a kept version of a file whose desk is off the roster is offered with the note, and an empty desk does not load it: "
      + JSON.stringify({ shown: hOff.shown, roster: hOff.roster, loaded: histOff.reloaded, errors: (histOff.errors || []).slice(0, 2) }));

    /* 78: A JOINED DESK'S KEY IS ITS PINNED LEAD'S (sense pass finding 5). The shell chooses an edition by the pin alone
       (catalogLeadOk), so the key the page draws says the same: gold for a file the pinned lead signed with no ring beside
       it, and not gold for a file and a ring both put on the share under another key, however well that ring vouches for
       it. A desk outside any team reads the ring alone, as before. The pin carries the lead's own key id, as a team file or
       an invitation writes it, and the other key borrows that id, as anyone writing the share could. */
    const pinAs = (lab, pub, keyId) => {
      const at = path.join(lab, "userdata", "desk.json"), desk = JSON.parse(fs.readFileSync(at, "utf8"));
      desk.teamPins = { ["t-" + "78".repeat(7) + "ab"]: { keyId: keyId, public: pub } };
      fs.writeFileSync(at, JSON.stringify(desk));
    };
    const forger = crypto.generateKeyPairSync("ed25519");
    const forge = doc => { const o = JSON.parse(JSON.stringify(doc)); delete o.hash;
      o.sig = { alg: V2.V2_SIG_ALG, keyId: KEY_ID }; o.sig.value = crypto.sign(null, Buffer.from(V2.v2SignedBytes(o)), forger.privateKey).toString("hex"); return o; };
    const forgedRing = JSON.stringify({ format: V2.V2_RING_FORMAT, kind: V2.V2_RING_KIND,
      keys: [{ catalog: ID, keyId: KEY_ID, alg: V2.V2_SIG_ALG, public: pubHex(forger.publicKey) }] });
    const errs78 = (...os) => os.flatMap(o => o.errors || []).slice(0, 2);

    const lab78a = scenario([["catalogs/lamp.ec", sign(payload("2026-09-01"))]]);
    pinAs(lab78a, pubHex(pair.publicKey), KEY_ID);
    const boot78a = run(lab78a, ["boot", "settle", "offer", "yes", "settle"]);
    const lib78a = run(lab78a, ["library"], true);
    const o78a = boot78a.offers[0] || {}, r78a = row(lib78a, "lamp.ec");
    check(o78a.shown === true && same(o78a.trust, []) && boot78a.reloaded && boot78a.heldAtEnd === V2.V2_SIG_VALID
      && !!r78a && r78a.loaded && !!r78a.key && r78a.key.state === V2.V2_SIG_VALID && r78a.key.valid && r78a.key.shown && r78a.key.word === "Signed by the team leader"
      && !errs78(boot78a, lib78a).length,
      "78a on a desk whose pinned lead signed the catalog, with no ring beside it, the boot's offer says nothing against it, the desk holds it as signed and its row's key is gold: "
      + JSON.stringify({ trust: o78a.trust || null, held: boot78a.heldAtEnd, row: said(r78a), errors: errs78(boot78a, lib78a) }));

    const folder78 = () => scenario([["catalogs/lamp-lead.ec", sign(payload("2026-09-01"))], ["catalogs/lamp.ec", forge(atRev(2, "2026-09-02"))],
      ["catalogs/etiuda-ring.json", forgedRing]]);
    const lab78b = folder78();
    pinAs(lab78b, pubHex(pair.publicKey), KEY_ID);
    const lib78b = run(lab78b, ["library"]);
    const lead78b = row(lib78b, "lamp-lead.ec"), swap78b = row(lib78b, "lamp.ec");
    check(!!lead78b && !!lead78b.key && lead78b.key.state === V2.V2_SIG_VALID && lead78b.key.valid
      && !!swap78b && !!swap78b.key && swap78b.key.state === V2.V2_SIG_UNKNOWN && !swap78b.key.valid && !swap78b.key.shown
      && !errs78(lib78b).length,
      "78b on that desk, with a file and a ring both put on the share under another key, the lead's file is gold and the other is not, whatever the ring says: "
      + said(lead78b) + " / " + said(swap78b) + ", errors " + JSON.stringify(errs78(lib78b)));
    const lab78B = folder78();
    const lib78B = run(lab78B, ["library"]);
    const lead78B = row(lib78B, "lamp-lead.ec"), swap78B = row(lib78B, "lamp.ec");
    check(!!lead78B && !!lead78B.key && lead78B.key.state === V2.V2_SIG_INVALID && !lead78B.key.valid
      && !!swap78B && !!swap78B.key && swap78B.key.state === V2.V2_SIG_VALID && swap78B.key.valid && !errs78(lib78B).length,
      "78B THE CONTROL: the same folder on a desk outside any team reads the ring alone, as before: the file it vouches for is gold, and the lead's, under the key id the ring gives the other key, reads changed: "
      + said(lead78B) + " / " + said(swap78B) + ", errors " + JSON.stringify(errs78(lib78B)));

    const forgerFours = crypto.createHash("sha256").update(Buffer.from(pubHex(forger.publicKey), "hex")).digest("hex").slice(0, 16)
      .replace(/(.{4})(?=.)/g, "$1 ");
    const open78c = run(lab78b, ["wire", "click:catalogs/lamp.ec", "settle", "offer", "yes", "settle"]);
    const o78c = open78c.offers[0] || {};
    check(o78c.shown === true && same(o78c.signer, ["This file is not signed by the team leader."])
      && same(o78c.trust, []) && open78c.reloaded === true && open78c.heldId === ID && open78c.heldAtEnd === V2.V2_SIG_UNKNOWN
      && !errs78(open78c).length,
      "78c that file, opened on purpose, is offered naming the key that signed it as not the lead's and saying nothing else of its signature, loads on yes, and is held as a key this desk does not know: "
      + JSON.stringify({ shown: o78c.shown, signer: o78c.signer || null, trust: o78c.trust || null, loaded: open78c.reloaded,
        held: open78c.heldAtEnd, errors: errs78(open78c) }));

    const lab78d = scenario([["catalogs/lamp.ec", bend(sign(payload("2026-09-01")))]]);
    pinAs(lab78d, pubHex(pair.publicKey), KEY_ID);
    const open78d = run(lab78d, ["wire", "click:catalogs/lamp.ec", "settle", "offer"]);
    const o78d = open78d.offers[0] || {};
    check(o78d.shown === true && (o78d.trust || []).length === 1 && CHANGED.test(o78d.trust[0]) && !(o78d.signer || []).length
      && !errs78(open78d).length,
      "78d a file naming the pinned lead's key that the lead's key does not verify, with no ring beside it, is offered as changed since it was signed: "
      + JSON.stringify({ shown: o78d.shown, trust: o78d.trust || null, signer: o78d.signer || null, errors: errs78(open78d) }));

    /* An unsigned file opened on that desk, with nothing loaded, is offered with the team leader's unsigned line, read from the string table's English. */
    const lab78e = scenario([["catalogs/lamp.ec", payload("2026-09-01")]]);
    pinAs(lab78e, pubHex(pair.publicKey), KEY_ID);
    const open78e = run(lab78e, ["wire", "click:catalogs/lamp.ec", "settle", "offer"]);
    const o78e = open78e.offers[0] || {};
    check(o78e.shown === true && same(o78e.trust, ["Not signed by the team leader. Ask the team leader for a signed revision."]) && !errs78(open78e).length,
      "78e an unsigned file opened on a desk with a team leader pinned, nothing loaded, is offered saying the team leader did not sign it: "
      + JSON.stringify({ shown: o78e.shown, trust: o78e.trust || null, errors: errs78(open78e) }));

    /* R17 (r17a to r17e): ONE TEAM'S PINNED LEAD DOES NOT MAKE A CATALOG LEAD-SIGNED IN ANOTHER TEAM'S PLACE, on a desk pinned to two relay teams.
       MOVED, P4. team-join's 15cd and 15cg held it for one folder a desk was pointed at in turn, team A's then team B's (a folder joined and read as a team), and were retired
       with the folder join; the plant lifting folderLeadPublics' own-pin rule (plant:folder-publics-trusted) never had a lift. 15cd said "a catalog signed by team A's lead is not
       chosen in team B's folder" and 15cg "with both leads pinned, team B's folder chooses the catalog B's lead signed and not A's higher rev". The same rule now serves a relay
       mirror: this desk follows team B over the relay (its mirror holds B's whole team file), and has team A's lead pinned too; a file of team A's lead's lands in B's mirror
       (the catalogs a team shares are a lead's to put there, and nothing keeps a copy of another team's out of it). With B's team file whole in the mirror only B's pin binds the
       signature (r17a to r17c). The control, the same two files with no whole team file in the mirror, binds every pinned lead, so A's file counts (r17d): the scene bites on the
       team file. 15cc, 15ce and 15cf (an unpinned key, a changed keyId, another keyId) are generic signature rules and are held by 78 and catalog-trust. */
    const pairAR17 = crypto.generateKeyPairSync("ed25519"), pairBR17 = crypto.generateKeyPairSync("ed25519");
    const LAR17 = { keyId: "lead-a", public: pubHex(pairAR17.publicKey) }, LBR17 = { keyId: "lead-b", public: pubHex(pairBR17.publicKey) };
    const TAR17 = "t-" + "a1".repeat(8), TBR17 = "t-" + "b2".repeat(8);
    const signByR17 = (doc, priv, kid) => { const o = JSON.parse(JSON.stringify(doc)); delete o.hash;
      o.sig = { alg: V2.V2_SIG_ALG, keyId: kid }; o.sig.value = crypto.sign(null, Buffer.from(V2.v2SignedBytes(o)), priv).toString("hex"); return o; };
    const atR17 = rev => Object.assign(payload("2026-09-0" + rev), { rev: rev });
    const teamBR17 = signByR17({ format: 1, kind: "etiuda-team", id: TBR17, catalogs: [ID], lead: LBR17, sealed: false, exportsSealed: false, epoch: 1,
      channel: relayChannelOf(TBR17), roster: [] }, pairBR17.privateKey, LBR17.keyId);
    /* A desk pinned to both teams, following B over the relay: B's file (rev 1, by B's lead) and A's (rev 2, by A's lead) in B's mirror, B's team file with them unless `bare`. */
    const twoTeamsR17 = (files, bare, pinA) => {
      const lab = scenario(files.concat(bare ? [] : [["catalogs/etiuda-team.json", teamBR17]]));
      const ud = path.join(lab, "userdata"), dj = path.join(ud, "desk.json"), d = JSON.parse(fs.readFileSync(dj, "utf8"));
      d.teamPins = { [TBR17]: LBR17, [TAR17]: pinA || LAR17 };
      fs.writeFileSync(dj, JSON.stringify(d));
      relayizeDesk(ud);
      relayMirrorProgram({ store: path.join(lab, "catalogs"), mirror: relayMirrorOf(ud, TBR17) }).syncOnce();
      return lab;
    };
    const bothFilesR17 = [["catalogs/folder-lead.ec", signByR17(atR17(1), pairBR17.privateKey, LBR17.keyId)], ["catalogs/crossed.ec", signByR17(atR17(2), pairAR17.privateKey, LAR17.keyId)]];
    const LEAD_WORD_R17 = "Signed by the team leader";
    /* The Library first, on a fresh desk (a desk that has taken a catalog marks the row it holds by its own state, whichever file it came from), then the boot. */
    const libOf = lab => run(lab, ["library"]);
    const labR17a = twoTeamsR17(bothFilesR17);
    const libR17a = libOf(labR17a);
    const bootR17a = run(labR17a, ["boot", "settle", "offer", "yes", "settle"]);
    check(bootR17a.reloaded === true && bootR17a.heldRev === 1 && bootR17a.heldAtEnd === V2.V2_SIG_VALID && !errs78(bootR17a).length,
      "r17a with both leads pinned, a desk on team B's relay mirror holds the catalog B's lead signed and not team A's higher rev, which is in the same mirror: "
      + JSON.stringify({ started: bootR17a.reloaded, rev: bootR17a.heldRev, held: bootR17a.heldAtEnd, errors: errs78(bootR17a) }));
    const leadRowR17 = row(libR17a, "folder-lead.ec"), crossRowR17 = row(libR17a, "crossed.ec");
    check(!!leadRowR17 && leadRowR17.sigw === LEAD_WORD_R17 && !!crossRowR17 && crossRowR17.sigw === "" && !errs78(libR17a).length,
      "r17b on that desk the Library says of the file team B's lead signed that the lead did, and says it of the one team A's lead signed, another team's, nowhere: "
      + JSON.stringify({ b: leadRowR17 && leadRowR17.sigw, a: crossRowR17 && crossRowR17.sigw, keys: [said(leadRowR17), said(crossRowR17)], errors: errs78(libR17a) }));
    const labR17c = twoTeamsR17([bothFilesR17[1]]);
    const bootR17c = run(labR17c, ["boot", "settle", "offer"]);
    check(!(bootR17c.offers[0] || {}).shown && !bootR17c.reloaded && !errs78(bootR17c).length,
      "r17c a catalog signed by team A's lead alone, in team B's relay mirror, is not offered at boot: " + JSON.stringify({ shown: (bootR17c.offers[0] || {}).shown || false, errors: errs78(bootR17c) }));
    const labR17d = twoTeamsR17(bothFilesR17, true);
    const libR17d = libOf(labR17d);
    const bootR17d = run(labR17d, ["boot", "settle", "offer", "yes", "settle"]);
    const crossRowR17d = row(libR17d, "crossed.ec");
    check(bootR17d.reloaded === true && bootR17d.heldRev === 2 && !!crossRowR17d && crossRowR17d.sigw === LEAD_WORD_R17 && !errs78(bootR17d, libR17d).length,
      "r17d THE CONTROL: the same two files with no whole team file of B in the mirror bind every pinned lead, so team A's higher rev is held and the Library says its lead signed it: "
      + JSON.stringify({ rev: bootR17d.heldRev, word: crossRowR17d && crossRowR17d.sigw, errors: errs78(bootR17d, libR17d) }));
    /* The same scene with A's file naming B's key id: a pinned lead's signature counts only under that lead's own key id, so neither the boot nor the Library takes it. */
    const labR17f = twoTeamsR17([bothFilesR17[0], ["catalogs/crossed.ec", signByR17(atR17(2), pairAR17.privateKey, LBR17.keyId)]], true);
    const libR17f = libOf(labR17f);
    const bootR17f = run(labR17f, ["boot", "settle", "offer", "yes", "settle"]);
    const crossRowR17f = row(libR17f, "crossed.ec");
    check(bootR17f.reloaded === true && bootR17f.heldRev === 1 && !!crossRowR17f && crossRowR17f.sigw !== LEAD_WORD_R17 && !!crossRowR17f.key && crossRowR17f.key.state !== V2.V2_SIG_VALID
      && !errs78(bootR17f, libR17f).length,
      "r17f with every pinned lead bound, a file team A's lead signed under team B's lead's key id is not held and the Library does not say a lead signed it: "
      + JSON.stringify({ rev: bootR17f.heldRev, word: crossRowR17f && crossRowR17f.sigw, key: said(crossRowR17f), errors: errs78(bootR17f, libR17f) }));
    /* One key leading both teams under two key ids: in team B's mirror only B's key id counts, so B's key naming A's pin's key id is not held. */
    const sameKeyA = { keyId: "lead-a", public: LBR17.public };
    const labR17g = twoTeamsR17([bothFilesR17[0], ["catalogs/crossed.ec", signByR17(atR17(2), pairBR17.privateKey, sameKeyA.keyId)]], false, sameKeyA);
    const bootR17g = run(labR17g, ["boot", "settle", "offer", "yes", "settle"]);
    check(bootR17g.reloaded === true && bootR17g.heldRev === 1 && !errs78(bootR17g).length,
      "r17g with one key leading both teams under two key ids, team B's mirror does not hold a file that key signed under team A's key id: "
      + JSON.stringify({ rev: bootR17g.heldRev, errors: errs78(bootR17g) }));
    if (PLANTS_OFF) console.log("  SKIP  r17e lifting plant:folder-publics-trusted binds the signature to every pinned lead in team B's mirror (ETIUDA_PLANTS=off)");
    else {
      const labR17e = twoTeamsR17(bothFilesR17);
      shellWrite(path.join(labR17e, "shell", "main.js"), shellText(ROOT));
      const mainLabR17 = path.join(labR17e, "shell", "main.js"), linesR17 = shellText(mainLabR17).split("\n");
      const at = linesR17.findIndex(l => l.indexOf("plant:folder-publics-trusted") >= 0);
      let bootR17e = null;
      if (at >= 0) {
        linesR17[at] = "  return all; /* plant:folder-publics-trusted */";
        shellWrite(mainLabR17, linesR17.join("\n"));
        bootR17e = run(labR17e, ["boot", "settle", "offer", "yes", "settle"]);
      }
      /* The boot is what the line decides (the shell chooses by catalogLeadOk); the Library's word reads the page's own check, which this line does not reach. */
      check(!!bootR17e && bootR17e.heldRev === 2,
        "r17e lifting plant:folder-publics-trusted binds the signature to every pinned lead in team B's mirror, so team A's higher rev is held at boot (FAIL r17a): "
        + (at >= 0 ? JSON.stringify({ rev: bootR17e && bootR17e.heldRev }) : "plant line absent"));
    }

    /* 79: THE CATALOG IN USE ANSWERS TO THE PINNED LEAD TOO, and a gold key is named by the public that verified it (the
       test architect's legs 79c, 79d and 79f from his verdict on e408e76, and 79g). A desk outside any team that took a file
       and a ring from the share holds that catalog as signed; once the desk pins a lead who did not sign it, the row of the
       catalog in use is not gold, whether the shell hands its file this load or not. */
    const keyOf = r => r && r.key ? { state: r.key.state, valid: !!r.key.valid, word: r.key.word } : null;
    const signAs = (doc, priv, kid, alg) => { const o = JSON.parse(JSON.stringify(doc)); delete o.hash;
      o.sig = { alg: alg || V2.V2_SIG_ALG, keyId: kid }; o.sig.value = crypto.sign(null, Buffer.from(V2.v2SignedBytes(o)), priv).toString("hex"); return o; };
    // 79c the lead's key signs, but under an alg the shell would not verify: not gold, as the shell would not choose it
    const lab79c = scenario([["catalogs/lamp.ec", signAs(atRev(2, "2026-09-02"), pair.privateKey, KEY_ID, "ed25519")]]);
    pinAs(lab79c, pubHex(pair.publicKey), KEY_ID);
    const lib79c = run(lab79c, ["library"]);
    const a79 = row(lib79c, "lamp.ec");
    check(!!a79 && !!a79.key && !a79.key.valid,
      "79c a lead-signed file under an alg the shell refuses is not gold: " + JSON.stringify({ k: keyOf(a79), errors: errs78(lib79c) }));
    // 79d a desk that held a file as signed under a ring, then joined a team whose lead did not sign it: not gold after relaunch
    const lab79d = scenario([["catalogs/lamp.ec", forge(atRev(2, "2026-09-02"))], ["catalogs/etiuda-ring.json", forgedRing]]);
    const boot79d = run(lab79d, ["boot", "settle", "offer", "yes", "settle"]);
    const held79d = boot79d.heldAtEnd;
    pinAs(lab79d, pubHex(pair.publicKey), KEY_ID);
    const lib79d = run(lab79d, ["library"]);
    const d79 = row(lib79d, "lamp.ec");
    check(held79d === V2.V2_SIG_VALID && !!d79 && !!d79.key && !d79.key.valid,
      "79d held as signed under the ring before the pin, not gold once the lead is pinned: " + JSON.stringify({ held: held79d, loaded: d79 && d79.loaded, k: keyOf(d79), errors: errs78(boot79d, lib79d) }));
    // 79f as 79d, the relaunch booting first, as a real launch does
    const lab79f = scenario([["catalogs/lamp.ec", forge(atRev(2, "2026-09-02"))], ["catalogs/etiuda-ring.json", forgedRing]]);
    const boot79f = run(lab79f, ["boot", "settle", "offer", "yes", "settle"]);
    pinAs(lab79f, pubHex(pair.publicKey), KEY_ID);
    const lib79f = run(lab79f, ["boot", "settle", "offer", "library"]);
    const f79 = row(lib79f, "lamp.ec");
    check(boot79f.heldAtEnd === V2.V2_SIG_VALID && !!f79 && !!f79.key && !f79.key.valid,
      "79f held as signed under the ring before the pin, booted again with the lead pinned, not gold: " + JSON.stringify({ held0: boot79f.heldAtEnd, held1: lib79f.heldAtEnd, offer: lib79f.offers[0] || null, loaded: f79 && f79.loaded, k: keyOf(f79), errors: errs78(boot79f, lib79f) }));
    // 79g, read off launches above: the other key's file on 78B's desk outside any team, and 78a's lead catalog in use
    /* MOVED: 79g held that a key is named by the print of the public that verified the file, never the key id the file gives itself, and read the two prints off the
       bubbles. No bubble prints a key now: the state is the verified public's, so the other key's file, which borrowed the lead's id, is valid only on the desk with no
       team that trusts its ring (78B), and the pinned lead's catalog in use reads valid and names its team leader. */
    const printed = r => !!r && !!r.key && /[0-9a-f]{4} [0-9a-f]{4}/.test(r.key.tip);
    check(!!swap78B && !!swap78B.key && !printed(swap78B) && !!r78a && r78a.loaded && !!r78a.key && !printed(r78a) && r78a.key.tip === "Signed by the team leader",
      "79g no mark prints a key: the file whose ring vouches for it on a desk with no team wears none, and the pinned lead's catalog in use names its team leader, whose signature verified under the lead's public: "
      + JSON.stringify([swap78B && swap78B.key && swap78B.key.tip, r78a && r78a.key && r78a.key.tip]));

    /* 80a, the test architect's leg from his verdict on d39a5f8: the boot's offer on the first
       launch after the pin. The held catalog is another key's rev 3 under the lead's borrowed key id, held valid under a
       ring before the pin, and the lead's own rev 2 is beside it, which the shell hands this launch. The old valid made the
       floor hold the lead's edition back at that boot; once the held state answers to the pin, the offer is made again. */
    const lab80a = scenario([["catalogs/lamp.ec", forge(atRev(3, "2026-09-03"))], ["catalogs/lamp-lead.ec", sign(atRev(2, "2026-09-02"))],
      ["catalogs/etiuda-ring.json", forgedRing]]);
    const b80a0 = run(lab80a, ["boot", "settle", "offer", "yes", "settle"]);
    pinAs(lab80a, pubHex(pair.publicKey), KEY_ID);
    const b80a1 = run(lab80a, ["boot", "settle", "offer"]);
    const o80a = b80a1.offers[0] || {};
    check(b80a0.heldAtEnd === V2.V2_SIG_VALID && b80a0.heldRev === 3 && o80a.shown === true && (o80a.files || []).includes("lamp-lead.ec")
      && b80a1.heldAtEnd === V2.V2_SIG_UNKNOWN && !errs78(b80a0, b80a1).length,
      "80a on the first launch after the pin, the lead's own lower edition is offered at boot, the held state lowered from valid: "
      + JSON.stringify({ held0: b80a0.heldAtEnd, rev0: b80a0.heldRev, shown: o80a.shown, files: o80a.files || null, title: o80a.title || "",
        held1: b80a1.heldAtEnd, errors: errs78(b80a0, b80a1) }));

    /* 81a: THE LIBRARY DOES NOT WAIT ON A HOST THAT NEVER ANSWERS. The held signature's answer to a pinned lead is waited
       for as long as a row's own check is (2 s), and the list is drawn after that whatever the host says. */
    const lab81a = scenario([["catalogs/lamp.ec", sign(payload("2026-09-01"))], ["catalogs/etiuda-ring.json", ring]]);
    run(lab81a, ["boot", "settle", "offer", "yes", "settle"]);
    const hung81a = run(lab81a, ["hangleads", "librarylate"]);
    const r81a = row(hung81a, "lamp.ec");
    check(!!r81a && r81a.loaded && !errs78(hung81a).length,
      "81a with the host never answering about the pinned leads, the Library is still drawn once a row's wait is over, its catalog in use loaded: "
      + JSON.stringify({ rows: (hung81a.library[0] || []).map(r => [r.name, r.loaded]), errors: errs78(hung81a) }));

    /* 82: THE TEAM LEADER'S NEXT REVISION LOADS BY ITSELF, BETWEEN CONVERSATIONS. A joined desk holds the lead's edition 1 with
       the agent's own edit on one card; the lead's edition 2, signed under the same pinned key, lands in the folder. Nothing is
       asked: it waits while a conversation is in progress, loads at the gap by the accept a Yes runs, and says once what it
       brought. The agent's edit is kept as a Yes keeps it. A file from outside the team, an older one and an unsigned one are
       asked about, or held back, as before; 74l to 74n are the same edition on a desk outside any team, still asked. */
    /* A revision that loaded by itself is told in the bubble at the catalog's name, never in a line at the foot. */
    const TOLD82 = "Rev 2 loaded: 1 reply you use has changed";
    const told82 = o => (o.noteAtEnd || {}).title || "";
    const LEAD_DOT82 = "Rev 2 is waiting. Show what it changes";
    const toldCount82 = o => (o.toasts || []).filter(x => /Rev \d+ .*loaded/.test(x)).length;
    const teamEdition = (next, first) => {
      const lab = scenario([["catalogs/lamp.ec", sign(first || ed1())]]);
      pinAs(lab, pubHex(pair.publicKey), KEY_ID);
      const took = run(lab, ["boot", "settle", "offer", "yes", "settle"]);
      const setup = run(lab, ["desk", "override", "settle"], false, { override: AGENT });
      if (next) fs.writeFileSync(path.join(lab, next[0]), typeof next[1] === "string" ? next[1] : JSON.stringify(next[1]), "utf8");
      return { lab: lab, setup: [took, setup] };
    };
    const plain2 = () => { const d = ed2(); delete d.notes; return d; };
    const ed2Signed = () => ["catalogs/lamp.ec", sign(plain2())];
    const errs82 = (...os) => os.flatMap(o => o.errors || []).slice(0, 2);
    const t82 = teamEdition(ed2Signed());
    const A82 = run(t82.lab, ["desk", "boot", "settle", "wait:2600"], false, BAND);
    const B82 = run(t82.lab, ["desk", "readdesk"]);
    const C82 = run(t82.lab, ["desk", "boot", "settle", "offer", "wait:2600"], false, BAND);
    const dk82 = rd(B82, "desk");
    check(A82.reloaded === true && A82.askedAtRestart === 0 && B82.heldRev === 2 && B82.heldAtEnd === V2.V2_SIG_VALID && dk82.refused === ""
      && !errs82(...t82.setup, A82, B82).length,
      "82a on a joined desk, the lead's next revision found in the folder loads with nothing asked and nothing pressed, and the desk holds it as the lead's: "
      + JSON.stringify({ started: A82.reloaded, asked: A82.askedAtRestart, rev: B82.heldRev, held: B82.heldAtEnd, refused: dk82.refused, errors: errs82(...t82.setup, A82, B82) }));
    check(told82(A82) === TOLD82 && toldCount82(A82) === 0 && !(C82.offers[0] || {}).shown && !C82.reloaded && told82(C82) === TOLD82 && toldCount82(C82) === 0 && !errs82(C82).length,
      "82c it is told in the bubble with what it brought, and the next launch, holding it, offers nothing and shows the same until it is read: "
      + JSON.stringify({ told: told82(A82), next: { shown: (C82.offers[0] || {}).shown || false, started: C82.reloaded, told: told82(C82) }, errors: errs82(C82) }));
    check(same(dk82.over, AGENT) && dk82.base === BODY2 && B82.editionMarks === 1 && dk82.standing === 0,
      "82d the agent's own edit is kept as a Yes keeps it, over the lead's new text, and the cards the revision brought are marked: "
      + JSON.stringify({ over: dk82.over, base: dk82.base, marks: B82.editionMarks }));
    const w82 = teamEdition(ed2Signed());
    const W82 = run(w82.lab, ["desk", "boot", "settle", "wait:2600", "readdesk", "readwait", "free", "wait:2600"], false, Object.assign({ busy: true, linger: 2600 }, BAND));
    const wd82 = rd(W82, "desk"), ww82 = wr(W82, 0);
    check(wd82.held === BODY1 && wd82.standing === 0 && wd82.refused === "" && ww82.waiting === true && ww82.dot === true && ww82.label === LEAD_DOT82
      && W82.reloaded === true && told82(W82) === TOLD82 && toldCount82(W82) === 0 && !errs82(...w82.setup, W82).length,
      "82b while a conversation is in progress it does not load and asks nothing, the name wears the dot that shows it, and once the conversation ends it loads and is told: "
      + JSON.stringify({ during: { held: wd82.held === BODY1 ? "edition 1" : wd82.held, standing: wd82.standing, refused: wd82.refused, dot: ww82.dot, label: ww82.label },
        started: W82.reloaded, told: told82(W82), toasts: toldCount82(W82), errors: errs82(...w82.setup, W82) }));
    /* An urgent revision need not wait for the gap: a press on the dot shows it, and Load now loads it under the conversation,
       with nothing asked and nothing refused, said in one line, the gap that follows adding nothing. */
    const g82 = teamEdition(ed2Signed());
    const G82 = run(g82.lab, ["desk", "boot", "settle", "wait:2600", "readwait", "reopen", "loadnow", "settle"], false, Object.assign({ busy: true, linger: 2600 }, BAND));
    const H82 = run(g82.lab, ["desk", "readdesk"]);
    const gw82 = wr(G82, 0), hd82 = rd(H82, "desk");
    check(gw82.dot === true && gw82.offer === 0 && G82.reloaded === true && G82.askedAtRestart === 0 && G82.toast === "Rev 2 loaded" && toldCount82(G82) === 1
      && H82.heldRev === 2 && hd82.refused === "" && same(hd82.over, AGENT) && !errs82(...g82.setup, G82, H82).length,
      "82g a press on the dot and Load now load the waiting revision under the conversation in progress, nothing asked or refused, told once, the agent's edit kept: "
      + JSON.stringify({ dot: gw82.dot, standing: gw82.offer, started: G82.reloaded, asked: G82.askedAtRestart, told: G82.toast, toasts: toldCount82(G82),
        rev: H82.heldRev, refused: hd82.refused, over: hd82.over, errors: errs82(...g82.setup, G82, H82) }));
    /* A press is judged as the gap is: a revision left waiting after the held catalog stopped being the team leader's loads
       nothing on a press, and the dot goes. */
    const s82 = teamEdition(ed2Signed());
    const STALE82 = ["desk", "boot", "settle", "wait:2600", "readwait", "unled", "reopen", "settle", "readwait", "readdesk"];
    const S82 = run(s82.lab, STALE82, false, Object.assign({ busy: true }, BAND));
    const sw82 = [wr(S82, 0), wr(S82, 1)], sd82 = rd(S82, "desk");
    check(sw82[0].dot === true && sw82[1].dot === false && sw82[1].waiting === false && S82.reloaded !== true && sd82.held === BODY1
      && sw82[1].offer === 0 && sd82.refused === "" && !errs82(...s82.setup, S82).length,
      "82j a revision left waiting once the held catalog is no longer the team leader's loads nothing on a press, asks nothing, and the dot goes: "
      + JSON.stringify({ before: sw82[0].dot, after: sw82[1].dot, started: S82.reloaded, held: sd82.held === BODY1 ? "edition 1" : sd82.held,
        standing: sw82[1].offer, refused: sd82.refused, errors: errs82(...s82.setup, S82) }));
    /* A file swapped by hand under the queued edition's name is a different file: the edition waiting for the gap is judged by what the
       file holds, so it is dropped with its dot and the held edition stays. */
    const s9k = teamEdition(ed2Signed());
    fs.writeFileSync(path.join(s9k.lab, "catalogs", "lamp-swap.ec"), JSON.stringify(sign(ed1())), "utf8");
    const S9K = run(s9k.lab, ["desk", "boot", "settle", "wait:2600", "readwait", "fsop:rename,lamp-swap.ec,lamp.ec", "listing", "readwait", "free", "wait:2600", "readdesk"], false, Object.assign({ busy: true }, BAND));
    const s9w = [wr(S9K, 0), wr(S9K, 1)], s9d = rd(S9K, "desk");
    check(s9w[0].dot === true && s9w[1].dot === false && S9K.reloaded !== true && s9d.held === BODY1 && !errs82(...s9k.setup, S9K).length,
      "82k a file swapped by hand under the queued edition's name drops that edition and its dot, and the held one stays: "
      + JSON.stringify({ before: s9w[0].dot, after: s9w[1].dot, started: S9K.reloaded, held: s9d.held === BODY1 ? "edition 1" : s9d.held, errors: errs82(...s9k.setup, S9K) }));
    /* The question for the rest, as it stands: from outside the team, unsigned, and an older one found (held back) or opened. */
    const asked82 = o => o.shown === true;
    const o82 = teamEdition(ed2Signed());
    const O82 = run(o82.lab, ["desk", "wire", "watchoff:catalogs/lamp.ec", "settle", "offer", "wait:2600"]);
    const oo82 = O82.offers[0] || {};
    const u82 = teamEdition(["catalogs/lamp-u.ec", ed2()]);
    const U82 = run(u82.lab, ["desk", "wire", "watch:catalogs/lamp-u.ec", "settle", "offer", "wait:2600"]);
    const uo82 = U82.offers[0] || {};
    const l82 = teamEdition(["catalogs/lamp-1.ec", sign(ed1())], Object.assign(ed1(), { rev: 2, date: "2026-09-10" }));
    const L82 = run(l82.lab, ["desk", "wire", "watch:catalogs/lamp-1.ec", "settle", "offer", "wait:2600"]);
    const K82 = run(l82.lab, ["desk", "wire", "click:catalogs/lamp-1.ec", "settle", "offer", "wait:2600"]);
    const lo82 = L82.offers[0] || {}, ko82 = K82.offers[0] || {};
    check(asked82(oo82) && same(oo82.roster, ["This file comes from outside the team."]) && oo82.title === "Rev 2 is ready to load"
      && oo82.yes === "Load rev 2" && oo82.no === "Not now" && !O82.reloaded
      && asked82(uo82) && uo82.title === "Replace catalog?" && uo82.yes === "Confirm" && uo82.no === "Keep current"
      && same(uo82.trust, ["The catalog loaded now is signed, and this revision is not."]) && !U82.reloaded
      && !lo82.shown && !L82.reloaded && asked82(ko82) && ko82.title === "Older than yours: rev 1" && ko82.yes === "Load rev 1" && !K82.reloaded
      && !errs82(...o82.setup, O82, ...u82.setup, U82, ...l82.setup, L82, K82).length,
      "82e the question is unchanged for the rest: a higher rev from outside the team and an unsigned one are asked about and load nothing unasked, and an older"
      + " one found is held back while one opened is asked about as older: "
      + JSON.stringify({ outside: [oo82.title, oo82.yes, oo82.no, oo82.roster, O82.reloaded], unsigned: [uo82.title, uo82.yes, uo82.no, uo82.trust, U82.reloaded],
        olderFound: [lo82.shown || false, L82.reloaded], olderOpened: [ko82.title, ko82.yes, K82.reloaded],
        errors: errs82(...o82.setup, O82, ...u82.setup, U82, ...l82.setup, L82, K82) }));
    /* A higher rev under the lead's key id whose signature then fails is no revision of the lead's: asked about plainly, as before. */
    const f82 = teamEdition(["catalogs/lamp-b.ec", bend(sign(ed2()))]);
    const F82 = run(f82.lab, ["desk", "wire", "watch:catalogs/lamp-b.ec", "settle", "offer", "wait:2600"]);
    const fo82 = F82.offers[0] || {};
    check(asked82(fo82) && fo82.title === "Replace catalog?" && fo82.yes === "Confirm" && fo82.no === "Keep current"
      && (fo82.trust || []).some(l => CHANGED.test(l)) && !F82.reloaded && !errs82(...f82.setup, F82).length,
      "82f a higher rev naming the lead's key whose signature fails is asked about plainly and loads nothing: "
      + JSON.stringify({ title: fo82.title || "", yes: fo82.yes || "", no: fo82.no || "", trust: fo82.trust || null, started: F82.reloaded, errors: errs82(...f82.setup, F82) }));
    /* 82p: each deciding line lifted in a copy of src/ turns its own check red. */
    const lift82 = (lab, mark, line, rel) => {
      // Copied once, so a second lift in the same lab keeps the first.
      if (!fs.existsSync(path.join(lab, "src"))) fs.cpSync(path.join(ROOT, "src"), path.join(lab, "src"), { recursive: true });
      const file = path.join(lab, "src", "modules", rel || "catalog-offer.js");
      const lines = fs.readFileSync(file, "utf8").split("\n"), at = lines.findIndex(l => l.indexOf("plant:" + mark) >= 0);
      if (at < 0) return false;
      lines[at] = line;
      fs.writeFileSync(file, lines.join("\n"), "utf8");
      return true;
    };
    /* Each thing that is no gap holds the revision by itself once the conversations are over: the sign-in door, a tour, the
       timeline, a question standing, an Undo standing and the picker standing (its rows were found in the catalog held), each in turn
       for longer than the gap is looked for; with none left it loads. */
    const HOLDS82 = ["door", "tour", "lanes", "ask", "undo", "picker"];
    const HOLD82 = ["desk", "boot", "settle"].concat(...HOLDS82.map((h, i) => (i ? [] : ["hold:" + h, "free"]).concat(i ? ["hold:" + h] : [], ["wait:2600"])), ["hold:none", "wait:2600"]);
    const q82 = teamEdition(ed2Signed());
    const Q82 = run(q82.lab, HOLD82, false, Object.assign({ busy: true }, BAND));
    const qh82 = (Q82.read || {}).holds || [];
    check(qh82.length === HOLDS82.length + 1 && qh82.every(h => h.held === BODY1) && same(qh82.slice(1).map(h => h.was), HOLDS82)
      && Q82.reloaded === true && told82(Q82) === TOLD82 && !errs82(...q82.setup, Q82).length,
      "82h with no conversation in progress, the sign-in door, a tour, the timeline, a question standing, an Undo standing and the picker standing each hold the revision, and with none it loads: "
      + JSON.stringify({ held: qh82.map(h => (h.was || "start") + ":" + (h.held === BODY1 ? "edition 1" : "loaded")), started: Q82.reloaded, told: told82(Q82), errors: errs82(...q82.setup, Q82) }));
    /* A desk whose team leader was replaced since its catalog was held: the revision the old leader signed loads nothing and is
       asked about once at most. */
    const r82 = teamEdition(ed2Signed());
    pinAs(r82.lab, pubHex(forger.publicKey), "trust-desk-other");
    const R82 = run(r82.lab, ["desk", "boot", "settle", "wait:2600", "offer"], false, BAND);
    check(R82.reloaded !== true && R82.offersMade <= 1 && !errs82(...r82.setup, R82).length,
      "82i a desk whose team leader was replaced loads nothing of the old leader's revision and asks about it once at most: "
      + JSON.stringify({ started: R82.reloaded, made: R82.offersMade, shown: (R82.offers[0] || {}).shown, title: (R82.offers[0] || {}).title, errors: errs82(...r82.setup, R82) }));
    /* 82l: THE LEADER'S NOTE for a revision that loaded by itself stands under the catalog's name until it is closed, over a restart
       too, and once; 82m: it folds into the dot under a conversation; 82n: several unread stand in one bubble, newest first. */
    const NOTE2 = "Two replies are new.\nUse the new greeting.";
    const noted = (rev, date, en) => { const d = ed2(); d.rev = rev; d.date = date; if (en) d.notes = { en: en }; else delete d.notes; return d; };
    const put82 = (t, doc) => fs.writeFileSync(path.join(t.lab, "catalogs", "lamp.ec"), JSON.stringify(sign(doc)), "utf8");
    const notesOf = o => (o.read && o.read.notes) || [];
    const START82 = ["desk", "boot", "settle", "wait:2600"];
    const LABEL82 = "Show what changed in rev 2";
    /* 82o: THE LEADER'S NEW KEY. The team leader has replaced their signing key and the catalog in use is still held under the old one: the next
       revision, signed with the new, loads by itself, found at a launch or while the desk runs. 82q: one key among several pinned is not
       known to lead this team, and a catalog that never came from a leader is asked about as before. */
    const newKey = crypto.generateKeyPairSync("ed25519"), NEW_ID = "trust-desk-new", OTHER = crypto.generateKeyPairSync("ed25519");
    const signNew = (doc, sig) => { const o = JSON.parse(JSON.stringify(doc)); delete o.hash; o.sig = { alg: V2.V2_SIG_ALG, keyId: NEW_ID };
      o.sig.value = crypto.sign(null, Buffer.from(V2.v2SignedBytes(o)), newKey.privateKey).toString("hex"); if (sig) o.sig = Object.assign({}, o.sig, sig); return o; };
    const pinned = (lab, more) => { const at = path.join(lab, "userdata", "desk.json"), desk = JSON.parse(fs.readFileSync(at, "utf8"));
      desk.teamPins = Object.assign({ ["t-" + "78".repeat(7) + "ab"]: { keyId: NEW_ID, public: pubHex(newKey.publicKey) } }, more || {});
      fs.writeFileSync(at, JSON.stringify(desk)); };
    const n82 = teamEdition(["catalogs/lamp.ec", signNew(plain2())]);
    pinned(n82.lab);
    const M1 = run(n82.lab, START82, false, BAND), M2 = run(n82.lab, ["desk", "readdesk"]);
    const v82 = teamEdition(["catalogs/lamp-n.ec", signNew(plain2())]);
    pinned(v82.lab);
    const V1 = run(v82.lab, ["desk", "wire", "watch:catalogs/lamp-n.ec", "settle", "offer", "wait:2600", "wait:2600"], false, BAND);
    /* The key replaced under a running desk, whose Library reads the catalog in use again before the revision comes. */
    const REPIN82 = ["desk", "boot", "wire", "settle", "repin:" + NEW_ID + "," + pubHex(newKey.publicKey), "library", "watch:catalogs/lamp-n.ec", "settle", "offer", "wait:2600", "wait:2600"];
    const r82n = teamEdition(["catalogs/lamp-n.ec", signNew(plain2())]);
    const W1 = run(r82n.lab, REPIN82, false, BAND);
    check(M1.reloaded === true && M1.askedAtRestart === 0 && told82(M1) === TOLD82 && M2.heldRev === 2 && M2.heldAtEnd === V2.V2_SIG_VALID && same(rd(M2, "desk").over, AGENT)
      && V1.reloaded === true && !(V1.offers[0] || {}).shown && W1.reloaded === true && !(W1.offers[0] || {}).shown
      && !errs82(...n82.setup, M1, M2, ...v82.setup, V1, ...r82n.setup, W1).length,
      "82o the first revision under the team leader's new key loads by itself, at a launch, while the desk runs, and where the key was replaced under a desk whose Library was opened since, held as the leader's from then on, the agent's edit kept: "
      + JSON.stringify({ launch: [M1.reloaded, M1.askedAtRestart, told82(M1)], held: [M2.heldRev, M2.heldAtEnd], running: [V1.reloaded, (V1.offers[0] || {}).shown || false],
        replaced: [W1.reloaded, (W1.offers[0] || {}).shown || false], errors: errs82(...n82.setup, M1, M2, ...v82.setup, V1, ...r82n.setup, W1) }));
    const k82 = teamEdition(["catalogs/lamp-n.ec", signNew(plain2())]);
    pinned(k82.lab, { ["t-" + "79".repeat(8)]: { keyId: "trust-desk-second", public: pubHex(OTHER.publicKey) } });
    const Q1 = run(k82.lab, ["desk", "wire", "watch:catalogs/lamp-n.ec", "settle", "offer", "wait:2600"], false, BAND);
    const own82 = scenario([["catalogs/lamp.ec", sign(ed1())], ["catalogs/etiuda-ring.json", ring]]);
    const Q0 = run(own82, ["boot", "settle", "offer", "yes", "settle"]);
    pinned(own82);
    fs.writeFileSync(path.join(own82, "catalogs", "lamp-n.ec"), JSON.stringify(signNew(plain2())), "utf8");
    const Q2 = run(own82, ["desk", "wire", "watch:catalogs/lamp-n.ec", "settle", "offer", "wait:2600"], false, BAND);
    check([Q1, Q2].every(o => (o.offers[0] || {}).shown === true && !o.reloaded) && !errs82(...k82.setup, Q1, Q0, Q2).length,
      "82q a new key of one leader among several pinned, and a leader's revision of a catalog that never came from a leader, are asked about and load nothing by themselves: "
      + JSON.stringify({ several: [(Q1.offers[0] || {}).title, Q1.reloaded], own: [(Q2.offers[0] || {}).title, Q2.reloaded], errors: errs82(...k82.setup, Q1, Q0, Q2) }));
    const l82n = teamEdition(["catalogs/lamp.ec", sign(noted(2, "2026-09-20", NOTE2))]);
    const N1 = run(l82n.lab, START82, false, BAND);
    const N2 = run(l82n.lab, START82.concat(["readnote", "closenote", "readnote", "wait:2600", "readnote"]), false, BAND);
    const N3 = run(l82n.lab, START82.concat(["readnote"]), false, BAND);
    const n1 = N1.noteAtEnd || {}, n2 = notesOf(N2), n3 = notesOf(N3);
    check(N1.reloaded === true && n1.up === true && n1.title === TOLD82 && same(n1.notes, [NOTE2]) && n1.button === "Close" && !n1.focus && !n1.dot && toldCount82(N1) === 0
      && n2.length === 3 && n2[0].up === true && same(n2[0].notes, [NOTE2]) && !n2[1].up && !n2[1].dot && !n2[2].up && n3.length === 1 && !n3[0].up && !n3[0].dot
      && !errs82(...l82n.setup, N1, N2, N3).length,
      "82l a revision that loaded by itself with a note says it in the one bubble under the catalog's name with the note's own lines, takes no focus, stands again after a restart, and once closed never comes back: "
      + JSON.stringify({ first: n1, toasts: toldCount82(N1), next: n2.map(x => x.up), last: n3.map(x => x.up), errors: errs82(...l82n.setup, N1, N2, N3) }));
    const f82n = teamEdition(["catalogs/lamp.ec", sign(noted(2, "2026-09-20", NOTE2))]);
    const F1 = run(f82n.lab, START82.concat(["readwait", "reopen", "readnote", "loadnow", "settle"]), false, Object.assign({ busy: true, linger: 2600 }, BAND));
    // Loaded by itself in a launch before, and not read yet.
    const g82n = teamEdition(["catalogs/lamp.ec", sign(noted(2, "2026-09-20", NOTE2))]);
    const M82 = run(g82n.lab, START82, false, BAND);
    const F2 = run(g82n.lab, START82.concat(["readnote", "key", "talk", "wait:2600", "readnote", "reopen", "wait:2600", "readnote", "reopen", "wait:2600", "readnote",
      "hush", "wait:2600", "readnote"]), false, BAND);
    const fb = notesOf(F1)[0] || {}, fa = F1.noteAtEnd || {}, f2 = notesOf(F2);
    check(F1.reloaded === true && (wr(F1, 0) || {}).label === LEAD_DOT82 && fb.up === true && same(fb.notes, [NOTE2]) && fb.button === "Close|Load now"
      && !fa.up && !fa.dot && toldCount82(F1) === 1
      && same(f2.map(x => [x.up, x.dot]), [[true, false], [false, true], [true, false], [false, true], [true, false]])
      && f2[1].label === LABEL82 && !errs82(...f82n.setup, F1, ...g82n.setup, M82, F2).length,
      "82m a waiting revision shows its note and Load now, which leaves nothing to read after it; a key typed folds the loaded one's bubble into the dot, a press opens and shuts it there, and the gap after the conversation opens it again: "
      + JSON.stringify({ waiting: fb, pressed: fa, toasts: toldCount82(F1), then: f2.map(x => [x.up, x.dot]), errors: errs82(...f82n.setup, F1, F2) }));
    /* Rev 2 is seen waiting and never loaded, rev 3 takes its place; then rev 4 without a note, and rev 5 with one. */
    const s82n = teamEdition(["catalogs/lamp.ec", sign(noted(2, "2026-09-20", NOTE2))]);
    const S1 = run(s82n.lab, START82, false, Object.assign({ busy: true }, BAND));
    put82(s82n, noted(3, "2026-09-21", "Third."));
    const S2 = run(s82n.lab, START82, false, BAND);
    put82(s82n, noted(4, "2026-09-22", ""));
    const S3 = run(s82n.lab, START82, false, BAND);
    put82(s82n, noted(5, "2026-09-23", "Fifth."));
    const S4 = run(s82n.lab, START82, false, BAND);
    const S5 = run(s82n.lab, START82.concat(["readnote", "closenote", "wait:2600", "readnote"]), false, BAND);
    /* Rev 3 opened on purpose after rev 5's note was closed: rev 5 loads by itself again, and its note with it. */
    fs.writeFileSync(path.join(s82n.lab, "lamp-3.ec"), JSON.stringify(sign(noted(3, "2026-09-21", "Third."))), "utf8");
    const S6 = run(s82n.lab, ["desk", "wire", "click:lamp-3.ec", "settle", "offer", "yes", "settle"], false, BAND);
    const S7 = run(s82n.lab, START82, false, BAND);
    const notes = o => (o.noteAtEnd || {}).notes || [];
    check(S1.reloaded !== true && !(S1.noteAtEnd || {}).up && same(notes(S2), ["Third.", NOTE2]) && same(notes(S3), ["Third.", NOTE2])
      && (told82(S3)).startsWith("Rev 4 loaded") && same(notes(S4), ["Fifth.", "Third.", NOTE2]) && same(notesOf(S5).map(x => x.up), [true, false])
      && S6.heldRev === 3 && S7.heldRev === 5 && same(notes(S7), ["Fifth."]) && !errs82(...s82n.setup, S1, S2, S3, S4, S5, S6, S7).length,
      "82n the notes nobody closed stand in the one bubble, newest first, with that of a revision seen here and passed over; Close closes them all, and an older revision opened on purpose brings the notes after it back: "
      + JSON.stringify({ waiting: S1.reloaded, second: notes(S2), third: notes(S3), said: told82(S3), fourth: notes(S4), closed: notesOf(S5).map(x => x.up), older: S6.heldRev, again: [S7.heldRev, notes(S7)], errors: errs82(...s82n.setup, S1, S2, S3, S4, S5, S6, S7) }));
    /* 82r: every note read, the catalog taken off the desk, rev 3 opened on the empty desk, which loads with no question, and then the
       leader's revision 5 found again and left unread, and a sixth. */
    const C = run(s82n.lab, START82.concat(["closenote", "wait:2600"]), false, BAND);
    const deskAt = path.join(s82n.lab, "userdata", "desk.json"), emptied = JSON.parse(fs.readFileSync(deskAt, "utf8"));
    Object.keys(emptied.keys).filter(k => /^eCatalog(?!Folder)/.test(k)).forEach(k => delete emptied.keys[k]);
    fs.writeFileSync(deskAt, JSON.stringify(emptied), "utf8");
    put82(s82n, noted(3, "2026-09-21", "Third."));
    const R1 = run(s82n.lab, ["desk", "wire", "pickpath:lamp-3.ec", "settle", "settle"], false, BAND);
    put82(s82n, noted(5, "2026-09-23", "Fifth."));
    const R2again = run(s82n.lab, START82, false, BAND);
    put82(s82n, noted(6, "2026-09-24", "Sixth."));
    const R3again = run(s82n.lab, START82, false, BAND);
    check(R1.heldRev === 3 && R3again.heldRev === 6 && same(notes(R3again), ["Sixth.", "Fifth."]) && !errs82(C, R1, R2again, R3again).length,
      "82r after an older revision opened on the empty desk, the catalog taken off it, the later notes are kept until they are read: "
      + JSON.stringify({ older: R1.heldRev, second: [R2again.heldRev, notes(R2again)], third: [R3again.heldRev, notes(R3again)], errors: errs82(C, R1, R2again, R3again) }));
    /* 83: A CATALOG SOMEBODY ELSE WRITES. The team's leader lets one author write it, in the signed team file; the author signs with a key of
       their own and counts their own numbers, so the first of the author's and the leader's put back load whatever their number. */
    const AUTHOR83 = crypto.generateKeyPairSync("ed25519"), OTHER83 = crypto.generateKeyPairSync("ed25519"), AID83 = "studio-" + "83".repeat(8), OID83 = "studio-" + "84".repeat(8);
    const TEAM83 = "t-" + "83".repeat(8), LEAD83 = { keyId: KEY_ID, public: pubHex(pair.publicKey) }, BLOB83 = nodeRequire(path.join(ROOT, "shell", "relay", "blob.cjs"));
    const raw83 = k => k.export({ type: "spki", format: "der" }).subarray(-32).toString("hex"), box83 = () => raw83(crypto.generateKeyPairSync("x25519").publicKey);
    const lets83 = (key, keyId, catalog, signer) => {
      const rt = relayChannelOf(TEAM83).rt;
      const by = { kind: BLOB83.AUTHOR_KIND, format: 1, id: crypto.randomBytes(16).toString("hex"), team: TEAM83, rt: rt, slot: BLOB83.authorSlot(rt, catalog),
        author: { keyId: keyId, public: raw83(key.publicKey), box: box83() }, lead: LEAD83.public, box: box83(), epoch: 1, t: 1790000000000 };
      by.sig = crypto.sign(null, BLOB83.authorBytes(by), (signer || pair).privateKey).toString("hex");
      return { catalog: catalog, file: "lamp.ec", by: by };
    };
    const team83 = authors => signByR17(Object.assign({ format: 1, kind: "etiuda-team", id: TEAM83, catalogs: [ID], lead: LEAD83, sealed: false, exportsSealed: false, epoch: 1,
      channel: relayChannelOf(TEAM83), roster: [] }, authors ? { authors: authors } : {}), pair.privateKey, KEY_ID);
    const put83 = (lab, doc, authors) => {
      if (doc) fs.writeFileSync(path.join(lab, "catalogs", "lamp.ec"), JSON.stringify(doc), "utf8");
      fs.writeFileSync(path.join(lab, "catalogs", "etiuda-team.json"), JSON.stringify(team83(authors)), "utf8");
      relayMirrorProgram({ store: path.join(lab, "catalogs"), mirror: relayMirrorOf(path.join(lab, "userdata"), TEAM83) }).syncOnce();
    };
    const byAuthor83 = (doc, key, keyId) => signByR17(doc, (key || AUTHOR83).privateKey, keyId || AID83);
    const rev83 = rev => { const d = plain2(); d.rev = rev; return d; };
    const desk83 = (doc, authors) => {
      const lab = scenario([["catalogs/lamp.ec", doc]]), dj = path.join(lab, "userdata", "desk.json"), d = JSON.parse(fs.readFileSync(dj, "utf8"));
      d.teamPins = { [TEAM83]: LEAD83 };
      fs.writeFileSync(dj, JSON.stringify(d));
      relayizeDesk(path.join(lab, "userdata"));
      put83(lab, null, authors);
      return { lab: lab, setup: [run(lab, ["boot", "settle", "offer", "yes", "settle"])] };
    };
    const START83 = ["desk", "boot", "settle", "offer", "wait:2600"], view83 = o => [o.heldRev, o.heldAtEnd];
    const mine83 = [lets83(AUTHOR83, AID83, ID)];
    /* The leader's rev 5 is in use, the author's rev 2 is taken; then the author's rev 3. */
    const led5 = Object.assign(ed1(), { rev: 5 }), a83 = desk83(sign(led5));
    put83(a83.lab, byAuthor83(rev83(2)), mine83);
    const A83 = run(a83.lab, START83), A83b = run(a83.lab, ["library"]), A83k = row(A83b, "lamp.ec");
    put83(a83.lab, byAuthor83(rev83(3)), mine83);
    const B83 = run(a83.lab, START83), B83b = run(a83.lab, ["library"]);
    check(a83.setup[0].heldRev === 5 && A83.reloaded === true && !(A83.offers[0] || {}).shown && same(view83(A83b), [2, V2.V2_SIG_VALID])
      && !!A83k && !!A83k.key && A83k.key.valid && A83k.key.shown && A83k.key.word === "Signed by its author"
      && B83.reloaded === true && same(view83(B83b), [3, V2.V2_SIG_VALID]) && !errs82(...a83.setup, A83, A83b, B83, B83b).length,
      "83a an author the leader lets write the catalog is taken for it: the first of theirs loads by itself over the leader's higher number, the next as any next one, its row naming the author's signature: "
      + JSON.stringify({ first: a83.setup[0].heldRev, started: A83.reloaded, asked: (A83.offers[0] || {}).title || "", held: view83(A83b), row: said(A83k), next: view83(B83b), errors: errs82(...a83.setup, A83, A83b, B83, B83b) }));
    /* The leader's rev 1, the author's 2 and 3; then the leader stops the author and puts rev 2 back. */
    const b83 = desk83(sign(Object.assign(ed1(), { rev: 1 })));
    for (const rev of [2, 3]) { put83(b83.lab, byAuthor83(rev83(rev)), mine83); run(b83.lab, START83); }
    const had83 = run(b83.lab, ["library"]).heldRev;
    put83(b83.lab, sign(rev83(2)), null);
    const C83 = run(b83.lab, START83), C83b = run(b83.lab, ["library"]), C83k = row(C83b, "lamp.ec");
    check(had83 === 3 && C83.reloaded === true && !(C83.offers[0] || {}).shown && same(view83(C83b), [2, V2.V2_SIG_VALID]) && !!C83k && C83k.key.word === "Signed by the team leader" && !errs82(C83, C83b).length,
      "83b the author stopped, the leader's own put back loads by itself under its lower number and is the leader's from then on: "
      + JSON.stringify({ had: had83, started: C83.reloaded, asked: (C83.offers[0] || {}).title || "", held: view83(C83b), row: said(C83k), errors: errs82(C83, C83b) }));
    /* Each of these is a higher number over the leader's rev 5: none loads, whatever it says. */
    const higher = Object.assign(plain2(), { rev: 9 }), stranger83 = lets83(AUTHOR83, AID83, ID, OTHER83);
    const WRONG83 = [["a stranger's key", byAuthor83(higher, OTHER83, OID83), mine83], ["a stranger under the author's key id", byAuthor83(higher, OTHER83, AID83), mine83],
      ["a former author", byAuthor83(higher), null], ["an author of another catalog", byAuthor83(higher), [lets83(AUTHOR83, AID83, "other-shop")]],
      ["a permission the leader did not sign", byAuthor83(higher), [stranger83]], ["another author's permission", byAuthor83(higher, OTHER83, OID83), mine83]];
    const got83 = WRONG83.map(([name, doc, authors]) => {
      const d = desk83(sign(led5));
      put83(d.lab, doc, authors);
      const o = run(d.lab, ["desk", "boot", "settle", "wait:2600"]), l = run(d.lab, ["library"]), r = row(l, "lamp.ec");
      return { name: name, started: o.reloaded === true, rev: l.heldRev, valid: !!(r && r.key && r.key.valid && !r.loaded), errors: errs82(...d.setup, o, l) };
    });
    check(got83.every(g => !g.started && g.rev === 5 && !g.valid && !g.errors.length),
      "83c a stranger's, a former author's, another catalog's author's and a self-made permission's edition loads nothing and wears no signature the desk trusts: " + JSON.stringify(got83));
    if (PLANTS_OFF) console.log("  SKIP  82p1 to 82p8 lifting plant:lead-next-auto, plant:gap-waits, plant:lead-next-told, plant:lead-next-team, plant:lead-next-verified, plant:lead-press, plant:gap-held and plant:lead-still-due (ETIUDA_PLANTS=off)");
    else {
      const p1 = teamEdition(ed2Signed());
      const p1ok = lift82(p1.lab, "lead-next-auto", "  const leadNext=false;");
      const P1 = p1ok ? run(p1.lab, ["desk", "boot", "settle", "offer", "wait:2600"], false, { modRoot: p1.lab }) : null;
      check(!!P1 && (P1.offers[0] || {}).shown === true && (P1.offers[0] || {}).title === "Rev 2 is ready to load" && !P1.reloaded,
        "82p1 lifting plant:lead-next-auto asks Load rev 2 or Not now again and loads nothing (FAIL 82a): "
        + (P1 ? JSON.stringify({ shown: (P1.offers[0] || {}).shown || false, title: (P1.offers[0] || {}).title || "", started: P1.reloaded }) : "plant line absent"));
      const p2 = teamEdition(ed2Signed());
      const p2ok = lift82(p2.lab, "gap-waits", "  /* lifted */");
      const P2 = p2ok ? run(p2.lab, ["desk", "boot", "settle", "wait:2600", "readdesk"], false, { modRoot: p2.lab, busy: true }) : null;
      check(!!P2 && P2.reloaded === true && !(P2.read && P2.read.desk),
        "82p2 lifting plant:gap-waits loads under the conversation in progress (FAIL 82b): " + (P2 ? JSON.stringify({ started: P2.reloaded }) : "plant line absent"));
      const p3 = teamEdition(ed2Signed());
      const p3ok = lift82(p3.lab, "lead-next-told", "    const told=false;");
      const P3 = p3ok ? run(p3.lab, ["desk", "boot", "settle", "wait:2600"], false, { modRoot: p3.lab }) : null;
      check(!!P3 && P3.reloaded === true && told82(P3) !== TOLD82,
        "82p3 lifting plant:lead-next-told loads without telling what it brought (FAIL 82c): " + (P3 ? JSON.stringify({ started: P3.reloaded, told: told82(P3) }) : "plant line absent"));
      const p4 = teamEdition(ed2Signed());
      const p4ok = lift82(p4.lab, "lead-next-team", "  /* lifted */");
      const P4 = p4ok ? run(p4.lab, ["desk", "wire", "watchoff:catalogs/lamp.ec", "settle", "offer", "wait:2600"], false, { modRoot: p4.lab }) : null;
      check(!!P4 && P4.reloaded === true,
        "82p4 lifting plant:lead-next-team loads a file from outside the team unasked (FAIL 82e): " + (P4 ? JSON.stringify({ started: P4.reloaded }) : "plant line absent"));
      const p5 = teamEdition(["catalogs/lamp-b.ec", bend(sign(ed2()))]);
      // Two guards refuse a failed signature, the second as the revision loads: both are lifted, the second of its signature alone.
      const p5ok = lift82(p5.lab, "lead-next-verified", "      const ours=true;")
        && lift82(p5.lab, "lead-still-due", "  return !!w && !!held && heldFromLead() && eCatalogSignature(held)!==eCatalogSignature(w.c) && isCatalogUpdate(w.c,held) && leadDue(w.c,held);");
      const P5 = p5ok ? run(p5.lab, ["desk", "wire", "watch:catalogs/lamp-b.ec", "settle", "offer", "wait:2600"], false, { modRoot: p5.lab }) : null;
      check(!!P5 && P5.reloaded === true,
        "82p5 lifting plant:lead-next-verified and the signature clause of plant:lead-still-due loads a file whose signature fails unasked (FAIL 82f): " + (P5 ? JSON.stringify({ started: P5.reloaded }) : "plant line absent"));
      const p6 = teamEdition(ed2Signed());
      const p6ok = lift82(p6.lab, "lead-press", "    loadNow:()=>{},");
      const P6 = p6ok ? run(p6.lab, ["desk", "boot", "settle", "wait:2600", "readwait", "reopen", "loadnow", "settle"], false, Object.assign({ modRoot: p6.lab, busy: true }, BAND)) : null;
      check(!!P6 && P6.reloaded !== true,
        "82p6 lifting plant:lead-press leaves Load now loading nothing (FAIL 82g): " + (P6 ? JSON.stringify({ started: P6.reloaded }) : "plant line absent"));
      const p7 = teamEdition(ed2Signed());
      const p7ok = lift82(p7.lab, "gap-held", "  /* lifted */");
      const P7 = p7ok ? run(p7.lab, ["desk", "boot", "settle", "hold:door", "free", "wait:2600"], false, Object.assign({ modRoot: p7.lab, busy: true }, BAND)) : null;
      check(!!P7 && P7.reloaded === true,
        "82p7 lifting plant:gap-held loads the revision behind the sign-in door (FAIL 82h): " + (P7 ? JSON.stringify({ started: P7.reloaded }) : "plant line absent"));
      const p8 = teamEdition(ed2Signed());
      const p8ok = lift82(p8.lab, "lead-still-due", "  return !!w && !!held;");
      const P8 = p8ok ? run(p8.lab, STALE82.flatMap(x => (x === "reopen" ? [x, "loadnow"] : [x])), false, Object.assign({ modRoot: p8.lab, busy: true }, BAND)) : null;
      check(!!P8 && P8.reloaded === true,
        "82p8 lifting plant:lead-still-due loads the stale revision on a press (FAIL 82j): " + (P8 ? JSON.stringify({ started: P8.reloaded }) : "plant line absent"));
    }

    if (!PLANTS_OFF) {
      const p10 = teamEdition(["catalogs/lamp-n.ec", signNew(plain2())]);
      pinned(p10.lab, { ["t-" + "79".repeat(8)]: { keyId: "trust-desk-second", public: pubHex(OTHER.publicKey) } });
      const p10ok = lift82(p10.lab, "lead-one", "  return !!e && e.state===V2_SIG_VALID && e.led;", "catalog-trust.js");
      const P10 = p10ok ? run(p10.lab, ["desk", "wire", "watch:catalogs/lamp-n.ec", "settle", "offer", "wait:2600", "wait:2600"], false, Object.assign({ modRoot: p10.lab }, BAND)) : null;
      check(!!P10 && P10.reloaded === true,
        "82p10 lifting plant:lead-one loads another pinned leader's revision unasked (FAIL 82q): " + (P10 ? JSON.stringify({ started: P10.reloaded }) : "plant line absent"));
      const p11 = teamEdition(["catalogs/lamp-n.ec", signNew(plain2())]);
      const p11ok = lift82(p11.lab, "lead-from-kept", "", "catalog-trust.js");
      const P11 = p11ok ? run(p11.lab, REPIN82, false, Object.assign({ modRoot: p11.lab }, BAND)) : null;
      check(!!P11 && P11.reloaded !== true,
        "82p11 lifting plant:lead-from-kept asks about the leader's next revision once the Library was opened under the new key (FAIL 82o): " + (P11 ? JSON.stringify({ started: P11.reloaded }) : "plant line absent"));
      const p9 = teamEdition(ed2Signed());
      fs.writeFileSync(path.join(p9.lab, "catalogs", "lamp-swap.ec"), JSON.stringify(sign(ed1())), "utf8");
      const p9ok = lift82(p9.lab, "listing-pin", "    if(name && f.name===name) return true;");
      const P9 = p9ok ? run(p9.lab, ["desk", "boot", "settle", "wait:2600", "readwait", "fsop:rename,lamp-swap.ec,lamp.ec", "listing", "readwait", "free", "wait:2600", "readdesk"], false, Object.assign({ modRoot: p9.lab, busy: true }, BAND)) : null;
      check(!!P9 && P9.reloaded === true,
        "82p9 lifting plant:listing-pin installs the edition under a swapped file (FAIL 82k): " + (P9 ? JSON.stringify({ started: P9.reloaded }) : "plant line absent"));
    }

    {
    /* ---- updates 3: an edition for a newer Etiuda Desk is kept and not used. The lab's engine is the tree's built file, so the
       shell reads minEngine against the version the build wrote. The edition in use stays, nothing offers the waiting one,
       and the agent is told in the copywriter's words which release it waits for, on every route a person reaches it by. */
    const NEWER_LINE = "This revision needs Etiuda Desk 99.0.0 or newer, so it is kept but not used yet, and the one in use stays as it is."
      + " Once a newer Etiuda Desk is installed, it is offered here.";
    nodeRequire("./engine.js").ensureOutputs(); /* the outputs are this source's first (tests/engine.js ensureOutputs) */
    const withEngine = lab => { fs.mkdirSync(path.join(lab, "engine"), { recursive: true });
      fs.copyFileSync(path.join(ROOT, "engine", "etiuda.html"), path.join(lab, "engine", "etiuda.html")); return lab; };
    const edition = (rev, minEngine) => { const d = payload("2026-10-0" + rev); d.rev = rev; if (minEngine) d.minEngine = minEngine; return sign(d); };
    const putFile = (lab, name, doc) => { const f = path.join(lab, name); fs.writeFileSync(f, JSON.stringify(doc), "utf8"); const t = Date.now() / 1000; fs.utimesSync(f, t, t); };
    const errsU = (...os) => os.flatMap(o => o.errors || []).slice(0, 2);
    const lab1151 = withEngine(scenario([["catalogs/lamp-1.ec", edition(1)], ["catalogs/etiuda-ring.json", ring]]));
    const n0 = run(lab1151, ["boot", "settle", "offer", "yes", "settle"]);
    putFile(lab1151, "catalogs/lamp-2.ec", edition(2, "99.0.0"));
    const n1 = run(lab1151, ["boot", "settle", "offer", "wait"]);
    /* Found by itself it is said in the bubble at the catalog's name; asked for by a person, in the line below. */
    const blocked = (n1.noteAtEnd || {}).title || "";
    check(n0.heldRev === 1 && !(n1.offers[0] || {}).shown && blocked === "The next revision needs Etiuda Desk 99.0.0" && n1.heldRev === 1 && !errsU(n0, n1).length,
      "1151a an edition whose minEngine is above this engine is not offered at boot, the agent is told which release it needs, and the edition in use stays: "
      + JSON.stringify({ took: n0.heldRev, offered: (n1.offers[0] || {}).shown || false, told: blocked, held: n1.heldRev, errors: errsU(n0, n1) }));
    const n2 = run(lab1151, ["dom", "boot", "settle", "openpath:catalogs/lamp-2.ec", "said"]);
    const n3 = run(lab1151, ["dom", "import:catalogs/lamp-2.ec", "said"]);
    check(!(n2.offers[0] || {}).shown && n2.toast === NEWER_LINE && n2.heldRev === 1 && !(n3.offers[0] || {}).shown && n3.toast === NEWER_LINE
      && n3.heldRev === 1 && !errsU(n2, n3).length,
      "1151b the same edition double-clicked or imported is told the same way and not offered, never as a file Etiuda cannot read, and the edition in use stays: "
      + JSON.stringify({ opened: [(n2.offers[0] || {}).shown || false, n2.toast, n2.heldRev], imported: [(n3.offers[0] || {}).shown || false, n3.toast, n3.heldRev],
        errors: errsU(n2, n3) }));
    putFile(lab1151, "catalogs/lamp-3.ec", edition(3, "2.0.0"));
    const n4 = run(lab1151, ["boot", "settle", "offer"]);
    const o4 = n4.offers[0] || {};
    check(o4.shown === true && (o4.files || []).includes("lamp-3.ec") && !errsU(n4).length,
      "1151c THE CONTROL: an edition asking for 2.0.0, which this engine's line is, is offered as before: " + JSON.stringify({ shown: o4.shown, files: o4.files || null, errors: errsU(n4) }));
    /* plant:catalog-needs-newer lifted from a copy of shell/main.js in the lab, and plant:catalog-min-engine from a copy of
       src/ in the lab: the first brings back the boot's offer of the waiting edition, the second the import's. */
    /* A shell main.js is lifted as the shell's code, main.js and its parts (tests/shell-code.cjs). */
    const liftInto = (file, tag) => {
      const shell = path.basename(file) === "main.js";
      const lines = (shell ? shellText(file) : fs.readFileSync(file, "utf8")).split("\n"), at = lines.findIndex(l => l.indexOf(tag) >= 0);
      if (at < 0) return false;
      lines.splice(at, 1);
      if (shell) shellWrite(file, lines.join("\n"));
      else fs.writeFileSync(file, lines.join("\n"), "utf8");
      return true;
    };
    const lab1151d = withEngine(scenario([["catalogs/lamp-1.ec", edition(1)], ["catalogs/etiuda-ring.json", ring]]));
    run(lab1151d, ["boot", "settle", "offer", "yes", "settle"]);
    putFile(lab1151d, "catalogs/lamp-2.ec", edition(2, "99.0.0"));
    shellWrite(path.join(lab1151d, "shell", "main.js"), shellText(ROOT));
    const liftedShell = liftInto(path.join(lab1151d, "shell", "main.js"), "plant:catalog-needs-newer");
    const p1 = run(lab1151d, ["boot", "settle", "offer", "wait"]);
    for (const n of ["main.js"].concat(shellParts(ROOT))) fs.unlinkSync(path.join(lab1151d, "shell", n));
    fs.cpSync(path.join(ROOT, "src"), path.join(lab1151d, "src"), { recursive: true });
    const liftedPage = liftInto(path.join(lab1151d, "src", "modules", "catalog.js"), "plant:catalog-min-engine");
    const p2 = run(lab1151d, ["dom", "import:catalogs/lamp-2.ec", "said"], false, { modRoot: lab1151d });
    check(liftedShell && (p1.offers[0] || {}).shown === true && p1.toast !== NEWER_LINE && liftedPage && (p2.offers[0] || {}).shown === true && p2.toast !== NEWER_LINE,
      "1151d lifting plant:catalog-needs-newer offers the waiting edition at boot again, and lifting plant:catalog-min-engine offers it on import: "
      + JSON.stringify({ shell: [liftedShell, (p1.offers[0] || {}).shown || false], page: [liftedPage, (p2.offers[0] || {}).shown || false] }));

    /* ---- updates 2, the page's half: a desk a later Etiuda saved is told so, with the release it names. */
    const lab1150 = scenario([]);
    fs.writeFileSync(path.join(lab1150, "userdata", "desk.json"), JSON.stringify({ kind: "etiuda-desk", schema: 2, app: "2.4.0",
      keys: { eCatalogFolder: path.join(lab1150, "catalogs"), eUiLang: "en" } }), "utf8");
    const d1 = run(lab1150, ["notices"]);
    const shown = (d1.notices || []).find(n => n.id === "eDeskNewer") || null;
    check(!!shown && shown.text.indexOf("This desk's settings were saved by Etiuda Desk 2.4.0 or newer, so this version leaves them untouched and does not start over.") === 0
      && shown.text.indexOf("Installing Etiuda Desk 2.4.0 or newer opens them as they were.") > 0 && !(d1.notices || []).some(n => n.id === "eDeskWarn") && !errsU(d1).length,
      "1150f the page names the release a later desk was saved by, in the copywriter's words, and does not call it a file it could not read: "
      + JSON.stringify({ notices: d1.notices || null, errors: errsU(d1) }));
    /* A restore's mark that does not read is kept aside and said as a desk file kept aside is, naming the copy, and the desk that opened as
       it was is not said to have started afresh or opened a copy. */
    const lab1150g = scenario([]);
    fs.writeFileSync(path.join(lab1150g, "userdata", "desk.json"), JSON.stringify({ kind: "etiuda-desk", schema: 1,
      keys: { eCatalogFolder: path.join(lab1150g, "catalogs"), eUiLang: "en" } }), "utf8");
    fs.mkdirSync(path.join(lab1150g, "userdata", "store"), { recursive: true });
    fs.writeFileSync(path.join(lab1150g, "userdata", "store", "restored.json"), "{\"not\": \"a restore", "utf8");
    const g1 = run(lab1150g, ["notices"]);
    const warn = (g1.notices || []).find(n => n.id === "eDeskWarn") || null;
    check(!!warn && warn.text.indexOf("Etiuda Desk could not read its saved file.") === 0 && /restored\.unread-[0-9a-f]{12}\.json/.test(warn.text)
      && warn.text.indexOf("started afresh") < 0 && warn.text.indexOf("opened the copy") < 0 && !errsU(g1).length,
      "1150g a restore's mark that does not read is said on the page as a file kept aside, naming the copy, without saying the desk started afresh: "
      + JSON.stringify({ notices: g1.notices || null, errors: errsU(g1) }));
    /* plant:restored-unread-page lifted from a copy of src/ in the lab: the restore's copy is said as the desk's own file, started afresh. */
    if (PLANTS_OFF) console.log("  SKIP  1150gp lifting plant:restored-unread-page says the desk started afresh (ETIUDA_PLANTS=off)");
    else {
      const labGp = scenario([]);
      fs.writeFileSync(path.join(labGp, "userdata", "desk.json"), fs.readFileSync(path.join(lab1150g, "userdata", "desk.json")));
      fs.mkdirSync(path.join(labGp, "userdata", "store"), { recursive: true });
      fs.writeFileSync(path.join(labGp, "userdata", "store", "restored.json"), "{\"not\": \"a restore", "utf8");
      fs.cpSync(path.join(ROOT, "src"), path.join(labGp, "src"), { recursive: true });
      const liftedGp = liftInto(path.join(labGp, "src", "modules", "pack.js"), "plant:restored-unread-page");
      const gp = run(labGp, ["notices"], false, { modRoot: labGp });
      const warnGp = (gp.notices || []).find(n => n.id === "eDeskWarn") || null;
      check(liftedGp && !!warnGp && warnGp.text.indexOf("started afresh") > 0,
        "1150gp lifting plant:restored-unread-page says the desk started afresh (FAIL 1150g): " + JSON.stringify({ lifted: liftedGp, notices: gp.notices || null }));
    }
    /* 1150h: A DESK OPENED FROM A BACKUP WHILE A RESTORE'S MARK IS UNSEEN is said first, though the record carries the mark first,
       and dismissing it leaves the mark's entry to be said at the next start. */
    const deskH = lab => JSON.stringify({ kind: "etiuda-desk", schema: 1, keys: { eCatalogFolder: path.join(lab, "catalogs"), eUiLang: "en" },
      refused: [{ kept: path.join(lab, "userdata", "store", "restored.unread-aaaaaaaaaaaa.json"), restored: "", restore: true },
        { kept: path.join(lab, "userdata", "desk.unread-bbbbbbbbbbbb.json"), restored: "2026-12-01T10:00:00.000Z" }] });
    const lab1150h = scenario([]);
    fs.writeFileSync(path.join(lab1150h, "userdata", "desk.json"), deskH(lab1150h), "utf8");
    const h1 = run(lab1150h, ["notices", "dismiss:eDeskWarn"]), h2 = run(lab1150h, ["notices"]);
    const warnOf = d => ((d.notices || []).find(n => n.id === "eDeskWarn") || { text: "" }).text;
    check(/desk\.unread-b{12}\.json/.test(warnOf(h1)) && warnOf(h1).indexOf("opened the copy saved") > 0
      && /restored\.unread-a{12}\.json/.test(warnOf(h2)) && warnOf(h2).indexOf("everything else opened as it was") > 0 && !errsU(h1).length && !errsU(h2).length,
      "1150h a desk opened from its backup is said before a restore's unseen mark, and its dismissal leaves the mark to be said at the next start: "
      + JSON.stringify({ first: warnOf(h1), next: warnOf(h2), errors: errsU(h1).concat(errsU(h2)) }));
    /* plant:refused-seen-shown lifted from a copy of src/ in the lab: the dismissal names no entry, so the one shown is said again. */
    if (PLANTS_OFF) console.log("  SKIP  1150hp lifting plant:refused-seen-shown says the dismissed entry again (ETIUDA_PLANTS=off)");
    else {
      const labHp = scenario([]);
      fs.writeFileSync(path.join(labHp, "userdata", "desk.json"), deskH(labHp), "utf8");
      fs.cpSync(path.join(ROOT, "src"), path.join(labHp, "src"), { recursive: true });
      const liftedHp = liftInto(path.join(labHp, "src", "modules", "pack.js"), "plant:refused-seen-shown");
      run(labHp, ["notices", "dismiss:eDeskWarn"], false, { modRoot: labHp });
      const hp = run(labHp, ["notices"], false, { modRoot: labHp });
      check(liftedHp && /desk\.unread-b{12}\.json/.test(warnOf(hp)),
        "1150hp lifting plant:refused-seen-shown says the dismissed entry again (FAIL 1150h): " + JSON.stringify({ lifted: liftedHp, notices: hp.notices || null }));
    }
    }
    /* 987n: A FILE ASKED FOR BY NAME TAKES THE PLACE OF THE SAME FILE FOUND AND LEFT STANDING, where it loads at once on an empty
       desk: as a relay desk's page opens its team's catalog (team-join.js) while the folder's watch has offered it. */
    const lab987 = scenario([["catalogs/lamp.ec", sign(payload("2026-09-01"))], ["catalogs/etiuda-ring.json", ring]]);
    const b987 = run(lab987, ["wire", "watch:catalogs/lamp.ec", "settle", "offer", "folderload:lamp.ec", "settle"]);
    const o987 = b987.offers[0] || {};
    check(o987.shown === true && b987.reloaded && b987.askedAtRestart === 0 && !errs78(b987).length,
      "987n the folder's own offer of a file stands until that file, asked for by name, loads at once on the empty desk, and none is left standing"
      + " as the desk starts again with it: " + JSON.stringify({ found: o987.shown, started: b987.reloaded, standing: b987.askedAtRestart, errors: errs78(b987) }));
  } catch (e) {
    failed++;
    console.log("  FAIL " + String(e && e.stack || e).split("\n").slice(0, 3).join(" | "));
  } finally {
    labs.forEach(l => { try { fs.rmSync(l, { recursive: true, force: true }); } catch { /* said below */ } });
    check(labs.length > 0 && labs.every(l => !fs.existsSync(l)),
      "0c the temp folders are gone");
  }

  console.log("#counts checks=" + asserted + " failed=" + failed + " expected=" + EXPECTED);
  if (asserted < EXPECTED) {
    console.log("SUITE DID NOT COMPLETE: " + asserted + " of " + EXPECTED + " checks ran");
    process.exit(78);
  }
  console.log(failed ? "  RESULT: FAIL " + failed + " of " + asserted : "  RESULT: ok " + asserted + " check(s)");
  process.exit(Math.min(failed, 63));
}
