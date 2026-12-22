/* Reset Etiuda Desk on Maintenance, and the uninstaller's Remove my data.
 *
 *   node tests/desk-reset.mjs
 *
 * The Maintenance row opens a confirm that names what goes and what stays, says there is
 * no Undo, and keeps the press disabled until RESET is typed. The shell's reset, on a
 * stand-in folder, removes everything but the licence files, refuses a path outside the
 * desk's own folders, and leaves the shape a first run reads. The default's catalogs/ and the
 * desks/ beside it under Documents/Etiuda are both reached. The uninstaller script
 * carries the checkbox off by default, and /KEEP_APP_DATA or --updated never removes data.
 * Each plant is lifted in a scratch copy, never in the tree, and that copy must go the
 * wrong way. ETIUDA_PLANTS=off skips the lifts.
 *
 * Exit code is the number of failed checks, capped at 63.
 */
process.removeAllListeners("warning");
process.on("warning", () => {});

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL, fileURLToPath } from "node:url";
import { shellText, shellMain, shellRequire, fileOf } from "./shell-code.cjs";

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MOD = (n) => pathToFileURL(path.join(ROOT, "src", "modules", n)).href;
const PLANTS = process.env.ETIUDA_PLANTS !== "off";

let asserted = 0, failed = 0, skipped = 0;
function check(ok, line) {
  asserted++;
  if (ok) console.log("  ok   " + line);
  else { failed++; console.log("  FAIL " + line); }
}
function skip(line) {
  skipped++;
  console.log("  SKIP " + line);
}

/* What goes, the copywriter's: with no account held; and with one, which the reset signs out first (4e). Was, for both: "...Catalog files
   in any other folder stay, and so does the licence." */
const GOES = "Reset removes every catalog file in Etiuda Desk's own folder, the team, the agent's name, settings, open conversations and every local change. Catalog files in other folders are kept.";
const GOES_SIGNED = "Reset removes every catalog file in Etiuda Desk's own folder, the team, the agent's name, settings, open conversations and every local change. Catalog files in other folders are kept. This computer is signed out first, and its place on the licence becomes available.";
const WARN = "This cannot be undone. Joining the team again needs a new invitation from its team leader.";
const ASK = "Type RESET to confirm.";
/* The question with sync: the sentence on other accounts' work, what a Confirm that found something not synced says, and the line with sync off. */
const OTHERS = "Work kept on this computer for other accounts stays.", SENDING = "Sending the latest changes\u2026";
const SOME = "Some changes could not be synced and will be lost. What is already synced is kept while this account holds a seat, and for 90 days after that (30 days after a trial ends). It comes back when this account signs in again with a seat and sync on. Reset frees only this computer's place and does not end the account's seat. Confirm again to reset anyway. Joining the team again needs a new invitation from its team leader.";
const UNKNOWN = "Etiuda Desk could not check whether every change is synced. Any that is not will be lost. What is already synced is kept while this account holds a seat, and for 90 days after that (30 days after a trial ends). It comes back when this account signs in again with a seat and sync on. Reset frees only this computer's place and does not end the account's seat. Confirm again to reset anyway. Joining the team again needs a new invitation from its team leader.";
const MOVED = "The account's list of synced computers has just changed, so this computer is still on it and nothing was removed. Try again.";
const STAYS = "Nothing was reset: another account's work is still in place on this computer, and a reset now would delete it. Etiuda Desk tries to put it aside each time it starts, so restarting it and resetting again may work.";
const OFF = "This cannot be undone on this computer. The synced copy is kept while this account holds a seat, and for 90 days after that (30 days after a trial ends). It comes back when this account signs in again with a seat and sync is turned on. Anything it does not hold, such as changes and catalogs added since sync was turned off, will be lost. Reset frees only this computer's place and does not end the account's seat. Joining the team again needs a new invitation from its team leader.";
const GOES_OTHERS = () => GOES_SIGNED.replace(" This computer is", " " + OTHERS + " This computer is");
/* Reset's row; was "Returns this desk to a fresh install, keeping only the licence." */
const ROW = "Returns this desk to a fresh install. It signs this computer out first, so it will need to sign in again.";
const AGAIN = "Etiuda Desk is starting again as freshly installed.";
const BOX_EN = "Remove my data";
const LINE_EN = "Catalogs in a folder you chose are not removed.";
const BOX_PL = "Usuń także dane z tego komputera";
const LINE_PL = "Katalogi zapisane w samodzielnie wybranym folderze nie zostaną usunięte.";
const UNFINISHED = "The reset of Etiuda Desk did not finish. Could not be removed, perhaps in use by another program or an open folder: {PATH}.";
const UNFINISHED_NEXT = "Trying again finishes it once they are closed; stopping it keeps this desk as it is now.";
const TRY_AGAIN = "Try again";
const STOP_RESET = "Stop the reset";
const UNFINISHED_PL = {
  [UNFINISHED]: "Reset Etiudy Desk nie został dokończony. Nie udało się usunąć elementów, których być może używa inny program albo otwarty folder: {PATH}.",
  [UNFINISHED_NEXT]: "Ponowna próba dokończy reset po ich zamknięciu; przerwanie zostawi stanowisko w obecnym stanie.",
  [TRY_AGAIN]: "Spróbuj ponownie",
  [STOP_RESET]: "Przerwij reset"
};
const PL = {
  [ROW]: "Przywraca stanowisko do stanu po świeżej instalacji. Najpierw wylogowuje ten komputer, więc potem trzeba będzie zalogować się ponownie.",
  "Reset Etiuda Desk?": "Zresetować Etiudę Desk?",
  [MOVED]: "Lista synchronizowanych komputerów tego konta właśnie się zmieniła, więc ten komputer nadal na niej jest i niczego nie usunięto. Wystarczy spróbować ponownie.",
  [STAYS]: "Niczego nie zresetowano: na tym komputerze nadal jest praca innego konta, a reset by ją teraz usunął. Etiuda Desk próbuje ją odłożyć przy każdym uruchomieniu, więc może pomóc ponowne uruchomienie programu i ponowny reset.",
  [SENDING]: "Wysyłanie najnowszych zmian…",
  [SOME]: "Niektórych zmian nie udało się zsynchronizować i zostaną one utracone. To, co już zsynchronizowano, zostaje, dopóki to konto ma miejsce w licencji, i jeszcze przez 90 dni (po okresie próbnym przez 30 dni). Wróci, gdy to konto zaloguje się ponownie, mając miejsce w licencji i włączoną synchronizację. Reset zwalnia tylko miejsce tego komputera i nie odbiera kontu miejsca w licencji. Ponowne potwierdzenie wykona reset mimo to. Ponowne dołączenie do zespołu wymaga nowego zaproszenia od lidera zespołu.",
  [UNKNOWN]: "Etiuda Desk nie może sprawdzić, czy wszystkie zmiany są zsynchronizowane. Niezsynchronizowane zostaną utracone. To, co już zsynchronizowano, zostaje, dopóki to konto ma miejsce w licencji, i jeszcze przez 90 dni (po okresie próbnym przez 30 dni). Wróci, gdy to konto zaloguje się ponownie, mając miejsce w licencji i włączoną synchronizację. Reset zwalnia tylko miejsce tego komputera i nie odbiera kontu miejsca w licencji. Ponowne potwierdzenie wykona reset mimo to. Ponowne dołączenie do zespołu wymaga nowego zaproszenia od lidera zespołu.",
  [OFF]: "Na tym komputerze nie da się tego cofnąć. Zsynchronizowana kopia zostaje, dopóki to konto ma miejsce w licencji, i jeszcze przez 90 dni (po okresie próbnym przez 30 dni). Wróci, gdy to konto zaloguje się ponownie, mając miejsce w licencji, i synchronizacja zostanie włączona. Wszystko, czego nie ma w tej kopii, na przykład zmiany i katalogi dodane po wyłączeniu synchronizacji, zostanie utracone. Reset zwalnia tylko miejsce tego komputera i nie odbiera kontu miejsca w licencji. Ponowne dołączenie do zespołu wymaga nowego zaproszenia od lidera zespołu.",
  [GOES_OTHERS()]: "Reset usuwa każdy plik katalogu z własnego folderu Etiudy Desk, zespół, imię agenta, ustawienia, otwarte rozmowy i wszystkie zmiany lokalne. Pliki katalogów w innych folderach zostaną zachowane. Praca przechowywana na tym komputerze dla innych kont zostaje. Najpierw komputer zostanie wylogowany, a jego miejsce w licencji zwolnione.",
  [GOES]: "Reset usuwa każdy plik katalogu z własnego folderu Etiudy Desk, zespół, imię agenta, ustawienia, otwarte rozmowy i wszystkie zmiany lokalne. Pliki katalogów w innych folderach zostaną zachowane.",
  [GOES_SIGNED]: "Reset usuwa każdy plik katalogu z własnego folderu Etiudy Desk, zespół, imię agenta, ustawienia, otwarte rozmowy i wszystkie zmiany lokalne. Pliki katalogów w innych folderach zostaną zachowane. Najpierw komputer zostanie wylogowany, a jego miejsce w licencji zwolnione.",
  [WARN]: "Tego nie można cofnąć. Ponowne dołączenie do zespołu wymaga nowego zaproszenia od lidera zespołu.",
  [ASK]: "Do potwierdzenia trzeba wpisać RESET.",
  [AGAIN]: "Etiuda Desk uruchamia się ponownie jak po świeżej instalacji."
};

/* A page small enough to press the buttons Maintenance renders. */
const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);
class TextNode {
  constructor(s) { this.nodeType = 3; this.data = String(s); this.parentNode = null; }
  get textContent() { return this.data; }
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
    this.scrollTop = 0; this.scrollLeft = 0; this.scrollWidth = 0; this.clientWidth = 0; this.scrollHeight = 0;
    const self = this;
    this.classList = {
      contains: c => self._classes().includes(c),
      add: (...cs) => { const s = self._classes(); cs.forEach(c => { if (!s.includes(c)) s.push(c); }); self.setAttribute("class", s.join(" ")); },
      remove: (...cs) => { self.setAttribute("class", self._classes().filter(c => !cs.includes(c)).join(" ")); },
      toggle: (c, on) => { const want = on === undefined ? !self.classList.contains(c) : !!on; if (want) self.classList.add(c); else self.classList.remove(c); return want; },
    };
  }
  _classes() { return String(this.attrs.get("class") || "").split(/\s+/).filter(Boolean); }
  get children() { return this.childNodes.filter(n => n.nodeType === 1); }
  get parentElement() { return this.parentNode && this.parentNode.nodeType === 1 ? this.parentNode : null; }
  get id() { return this.attrs.get("id") || ""; }
  set id(v) { this.setAttribute("id", v); }
  get className() { return this.attrs.get("class") || ""; }
  set className(v) { this.setAttribute("class", v); }
  get hidden() { return this.attrs.has("hidden"); }
  set hidden(v) { if (v) this.setAttribute("hidden", ""); else this.removeAttribute("hidden"); }
  get disabled() { return this.attrs.has("disabled"); }
  set disabled(v) { if (v) this.setAttribute("disabled", ""); else this.removeAttribute("disabled"); }
  get value() { return this._value !== undefined ? this._value : (this.attrs.get("value") || ""); }
  set value(v) { this._value = String(v); }
  setAttribute(k, v) { this.attrs.set(String(k).toLowerCase(), String(v)); }
  getAttribute(k) { const v = this.attrs.get(String(k).toLowerCase()); return v === undefined ? null : v; }
  hasAttribute(k) { return this.attrs.has(String(k).toLowerCase()); }
  removeAttribute(k) { this.attrs.delete(String(k).toLowerCase()); }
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
  addEventListener(t, fn) { (this.listeners[t] = this.listeners[t] || []).push(fn); }
  removeEventListener(t, fn) { this.listeners[t] = (this.listeners[t] || []).filter(f => f !== fn); }
  dispatchEvent(ev) { (this.listeners[ev && ev.type] || []).forEach(fn => fn(ev || {})); return true; }
  focus() { if (this.ownerDocument) this.ownerDocument.activeElement = this; }
  click() {
    const ev = { type: "click", target: this, preventDefault() {}, stopPropagation() {} };
    if (typeof this.onclick === "function") this.onclick(ev);
  }
  getBoundingClientRect() { return { top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0 }; }
  getContext() { return { font: "", letterSpacing: "", measureText: (t) => ({ width: String(t || "").length * 7 }) }; }
  closest(sel) { let n = this; while (n && n.nodeType === 1) { if (matches(n, sel, null)) return n; n = n.parentNode; } return null; }
  querySelectorAll(sel) { return queryAll(this, sel); }
  querySelector(sel) { return queryAll(this, sel)[0] || null; }
}
function serial(n) {
  if (n.nodeType === 3) return n.data;
  const a = [...n.attrs].map(([k, v]) => " " + k + "=\"" + v.replace(/"/g, "&quot;") + "\"").join("");
  return VOID.has(n.localName) ? "<" + n.localName + a + ">" : "<" + n.localName + a + ">" + n.innerHTML + "</" + n.localName + ">";
}
const TAG = /<!--[\s\S]*?-->|<\/([a-zA-Z][\w:-]*)\s*>|<([a-zA-Z][\w:-]*)((?:\s+[^\s=>\/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>/g;
const ATTR = /([^\s=>\/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
function decode(s) {
  return String(s).replace(/&(#39|#x27|quot|lt|gt|amp);/gi, (c) => {
    const k = c.toLowerCase();
    if (k === "&#39;" || k === "&#x27;") return "'";
    if (k === "&quot;") return "\"";
    if (k === "&lt;") return "<";
    if (k === "&gt;") return ">";
    return "&";
  });
}
function parseInto(root, html) {
  const stack = [root];
  let at = 0, m;
  const tag = new RegExp(TAG.source, "g");
  while ((m = tag.exec(html))) {
    if (m.index > at) stack[stack.length - 1].appendChild(new TextNode(decode(html.slice(at, m.index))));
    at = tag.lastIndex;
    if (m[0].startsWith("<!--")) continue;
    if (m[1]) {
      const name = m[1].toLowerCase();
      for (let i = stack.length - 1; i > 0; i--) if (stack[i].localName === name) { stack.length = i; break; }
      continue;
    }
    const el = new El(m[2], root.ownerDocument);
    let a; const attr = new RegExp(ATTR.source, "g");
    while ((a = attr.exec(m[3] || ""))) el.setAttribute(a[1], (a[2] ?? a[3] ?? a[4] ?? "").replace(/&quot;/g, "\"").replace(/&amp;/g, "&"));
    stack[stack.length - 1].appendChild(el);
    if (!m[4] && !VOID.has(el.localName)) stack.push(el);
  }
  if (at < html.length) stack[stack.length - 1].appendChild(new TextNode(decode(html.slice(at))));
}
const SIMPLE = String.raw`#[\w-]+|\.[\w-]+|\[[\w-]+(?:=(?:"[^"]*"|[\w-]+))?\]`;
const COMPOUND = new RegExp("^([a-zA-Z][\\w-]*|\\*)?((?:" + SIMPLE + "|:not\\((?:" + SIMPLE + ")\\))*)$");
function parts(sel) { return String(sel).trim().replace(/\s*>\s*/g, " > ").split(/\s+/); }
function compound(el, c) {
  const m = COMPOUND.exec(c);
  if (!m) throw new Error("stub page: selector " + c);
  if (m[1] && m[1] !== "*" && el.localName !== m[1].toLowerCase()) return false;
  const bits = m[2].match(new RegExp(":not\\((?:" + SIMPLE + ")\\)|" + SIMPLE, "g")) || [];
  const one = b => b[0] === "#" ? el.id === b.slice(1)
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
function matches(el, sel, scope) { return String(sel).split(",").some(s => matchOne(el, s.trim(), scope)); }
function queryAll(root, sel) {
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
  doc.createRange = () => ({ selectNodeContents() {}, getBoundingClientRect: () => ({ top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 }) });
  doc.documentElement = new El("html", doc);
  doc.head = doc.documentElement.appendChild(new El("head", doc));
  doc.body = doc.documentElement.appendChild(new El("body", doc));
  doc.activeElement = doc.body;
  doc.getElementById = id => queryAll(doc.documentElement, "#" + id)[0] || null;
  doc.querySelector = sel => queryAll(doc.documentElement, sel)[0] || null;
  doc.querySelectorAll = sel => queryAll(doc.documentElement, sel);
  doc.contains = (n) => !!(n && doc.documentElement.contains(n));
  doc.addEventListener = (t, fn) => { (doc.listeners[t] = doc.listeners[t] || []).push(fn); };
  doc.removeEventListener = () => {};
  return doc;
}

function typeInto(el, text) {
  el.value = text;
  el.dispatchEvent({ type: "input", target: el });
}

/* THE QUESTION WITH SYNC: the first Confirm asks the shell to send what waits and removes nothing while something does; the line says which of
   the two it is, and the next Confirm goes on, whatever it finds then. */
async function syncedLeg(doc, row) {
  const H = globalThis.E_HOST, settle = () => new Promise(r => setTimeout(r, 0)), got = [];
  const view = o => Object.assign({ shown: true, line: "on", on: true, held: false, why: "", since: 0, say: "", aside: "", at: 0, ledgered: true }, o);
  const was = { resetDesk: H.resetDesk }, ask = { at: null };
  H.signinState = () => ({ offered: ["microsoft"], signedIn: "microsoft", code: "ABCDEFGHJKMNPQRS", seat: "held" });
  H.resetDesk = read => { got.push(read); return Promise.resolve({ ok: true }); };
  H.resetSend = () => new Promise((a, b) => { ask.at = { answer: w => a({ waits: w }), fail: () => b(new Error("gone")) }; });
  const open = (v, others) => {
    const c = doc.getElementById("mtResetCancel"); if (c) c.click();
    for (let el; (el = doc.getElementById("eResetAsk"));) el.remove();
    H.storeState = () => v; H.resetKeeps = () => others === true; got.length = 0; ask.at = null;
    row.click();
    const at = id => doc.getElementById(id);
    typeInto(at("mtResetWord"), "reset");
    return { el: at("eResetAsk"), go: at("mtResetGo"), cancel: at("mtResetCancel"), warn: at("mtResetWarn"), sends: at("mtResetSends") };
  };
  const press = (q, detail) => { if (!q.go.disabled) q.go.onclick({ type: "click", target: q.go, detail: detail || 1 }); };
  const up = q => !!q.el && q.el.isConnected !== false && q.el.parentNode !== null;
  try {
    let q = open(view({}), true);
    const lines = { others: q.el.textContent.indexOf(GOES_OTHERS()) >= 0, on: /synced across computers are kept/.test(q.warn.textContent) };
    q = open(view({}), false);
    lines.none = q.el.textContent.indexOf(OTHERS) < 0;
    press(q); await settle();
    const sending = q.sends.textContent === SENDING && q.go.disabled === true && q.go.textContent === "Confirm" && got.length === 0;
    ask.at.answer(""); await settle(); await settle();
    const arrived = sending && got.join() === "false";
    check(lines.others && lines.on && lines.none && arrived, "4s1 the sentence on other accounts' work stands only where some lies here; while what waits is sent the press is off and says so beside it, and once all has"
      + " arrived the Reset goes on: " + JSON.stringify({ lines, sending, got }));
    const waits = {};
    for (const [first, then, want] of [["some", "unknown", SOME], ["unknown", "some", UNKNOWN], ["fail", "", UNKNOWN]]) {
      q = open(view({}), false);
      press(q); await settle();
      if (first === "fail") ask.at.fail(); else ask.at.answer(first);
      await settle(); await settle();
      const held = up(q) && got.length === 0 && q.warn.textContent === want && q.sends.textContent === "" && q.go.disabled === false;
      press(q, 2); await settle();
      const double = got.length === 0 && q.sends.textContent === "";
      press(q); await settle(); ask.at.answer(then); await settle(); await settle();
      waits[first] = { held, double, on: got.join() === "true" };
    }
    check(Object.values(waits).every(x => x.held && x.on), "4s2 with something not synced the first Confirm removes nothing and the line in place of today's says whether it is known to wait or cannot be told, an answer"
      + " that fails among the latter; the second goes on, whatever it finds: " + JSON.stringify(waits));
    q = open(view({}), false);
    press(q); await settle(); q.cancel.click(); ask.at.answer(""); await settle(); await settle();
    check(got.length === 0 && Object.values(waits).every(x => x.double), "4s3 cancelled while it sends, nothing is removed; the second click of a double one does not answer the line the first brought up");
    const offs = {};
    for (const [name, v, want] of [["here", view({ line: "off", on: false }), OFF], ["deleted", view({ line: "off", on: false, ledgered: false }), WARN], ["never", view({ line: "off", on: false, ledgered: false }), WARN]]) {
      q = open(v, false);
      const said = q.warn.textContent === want;
      press(q); await settle();
      offs[name] = said && ask.at === null && got.join() === "false";
    }
    check(Object.values(offs).every(Boolean), "4s4 with sync off and a synced copy kept the line says what it does not hold is lost; with no copy it says only that this cannot be undone; nothing is sent: " + JSON.stringify(offs));
    const refused = {};
    for (const reason of ["others", "list-moved", "refused", "signed-out"]) {
      q = open(view({ line: "off", on: false }), false);
      H.resetDesk = () => Promise.resolve({ ok: false, reason });
      press(q); await settle(); await settle();
      const at = doc.getElementById("mtResetWarn"), el = doc.getElementById("eResetAsk");
      const say = reason === "list-moved" ? MOVED : STAYS;
      refused[reason] = !!el && el.textContent.indexOf(say) >= 0 && at.textContent === say && doc.getElementById("mtResetGo").disabled === true;
    }
    check(refused.others && refused["list-moved"] && !refused.refused && !refused["signed-out"], "4s5 a Reset refused for another account's work still in place, or for a list of computers that keeps moving, says so where the warning stands, the word to be typed again; no other refusal says it: " + JSON.stringify(refused));
  } finally { delete H.signinState; delete H.storeState; delete H.resetSend; delete H.resetKeeps; H.resetDesk = was.resetDesk; }
}

async function uiLeg() {
  const doc = makeDocument();
  const mem = new Map();
  const store = { getItem: k => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(String(k), String(v)), removeItem: k => mem.delete(k), key: i => [...mem.keys()][i] ?? null, get length() { return mem.size; } };
  /* Nothing stored follows the Windows display language. This leg asserts the English copy. */
  store.setItem("eUiLang", "en");
  globalThis.document = doc;
  globalThis.window = globalThis;
  globalThis.localStorage = store;
  globalThis.sessionStorage = store;
  globalThis.innerWidth = 1280; globalThis.innerHeight = 880;
  globalThis.getComputedStyle = () => new Proxy({}, { get: () => "0px" });
  globalThis.requestAnimationFrame = fn => setTimeout(fn, 0);
  globalThis.cancelAnimationFrame = id => clearTimeout(id);
  globalThis.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {} });
  globalThis.addEventListener = () => {};
  globalThis.removeEventListener = () => {};
  globalThis.MutationObserver = class { observe() {} disconnect() {} };
  globalThis.ResizeObserver = class { observe() {} disconnect() {} };
  let resets = 0;
  globalThis.E_HOST = { resetDesk: () => { resets++; return Promise.resolve({ ok: true }); } };
  doc.body.innerHTML = '<div id="screenHost" hidden></div><div id="list"></div><input id="pax"><input id="intent">'
    + '<select id="roleSel"></select><div id="seg"></div><div id="pills"></div>'
    + '<div id="modal" hidden><div id="modalCard"></div></div><div id="toast"></div>';
  let opened = false;
  try {
    const H = await import(MOD("hooks.js"));
    const Dom = await import(MOD("dom.js"));
    const slotSrc = fs.readFileSync(path.join(ROOT, "src", "modules", "hooks.js"), "utf8");
    const slots = [...slotSrc.match(/const SLOTS = \[([\s\S]*?)\];/)[1].matchAll(/"(\w+)"/g)].map(m => m[1]);
    slots.forEach(k => { H.hooks[k] = () => {}; });
    Dom.grabDom();
    await import(MOD("maintenance.js"));
    const ST = await import(MOD("screen-tabs.js"));
    ST.openScreenTab("maintenance");
    opened = true;
    const host = doc.getElementById("screenHost");
    const row = host && host.querySelector("#mtReset");
    const storage = host && host.querySelector('[data-mt="storage"]');
    if (storage) storage.click();
    const page = host && host.querySelector(".sx.lm-mt");
    const text = host ? host.textContent : "";
    const sheet = fs.readFileSync(path.join(ROOT, "src", "template.html"), "utf8");
    const pageSrc = fs.readFileSync(path.join(ROOT, "src", "modules", "maintenance.js"), "utf8");
    check(!!row && text.indexOf(ROW) >= 0 && page && page.getAttribute("data-page") === "storage",
      "4d1 Maintenance's Storage page has Reset Etiuda Desk and the fresh-install line: " + (row ? "row" : "no row"));
    check(/\.sx\.lm-mt:not\(\[data-page="storage"\]\) \.mt-reset\{display:none\}/.test(sheet),
      "4d1 the row is hidden off the Storage page");
    check(!/\b(unlink|rmSync|writeFileSync|rmdir)\b/.test(pageSrc),
      "4d1 the page does not delete; the shell does");
    if (row) row.click();
    const card = doc.getElementById("eResetAsk");
    const said = card ? card.textContent : "";
    let go = doc.getElementById("mtResetGo");
    let word = doc.getElementById("mtResetWord");
    check(said.indexOf("Reset Etiuda Desk?") >= 0 && said.indexOf(GOES) >= 0 && said.indexOf(WARN) >= 0 && said.indexOf(ASK) >= 0
      && !(card && card.querySelector("#eUndoBtn")),
      "4d2 the confirm names what goes and what stays, says there is no Undo, and offers no way back");
    /* An account held: the confirm says the computer is signed out first and signs in again afterwards. */
    const cancel = doc.getElementById("mtResetCancel");
    if (cancel) cancel.click();
    globalThis.E_HOST.signinState = () => ({ offered: ["microsoft"], signedIn: "microsoft", code: "ABCDEFGHJKMNPQRS", seat: "held" });
    if (row) row.click();
    const signedCard = doc.getElementById("eResetAsk"), signedSaid = signedCard ? signedCard.textContent : "";
    delete globalThis.E_HOST.signinState;
    check(signedSaid.indexOf(GOES_SIGNED) >= 0 && said.indexOf(GOES_SIGNED) < 0, "4d2 with an account held, the confirm says the computer is signed out first and its place freed, and without one it does not");
    const again = doc.getElementById("mtResetCancel");
    if (again) again.click();
    if (row) row.click();
    go = doc.getElementById("mtResetGo");
    word = doc.getElementById("mtResetWord");
    const lang = fs.readFileSync(path.join(ROOT, "src", "modules", "ui-lang.js"), "utf8");
    const plOk = Object.keys(PL).every(en => lang.indexOf(JSON.stringify(en) + ":" + JSON.stringify(PL[en])) >= 0);
    check(plOk, "4d2 the Polish is the copywriter's, both languages");
    check(!!go && go.disabled === true, "4d3 the press starts disabled");
    if (word && go) {
      typeInto(word, "no");
      check(go.disabled === true, "4d3 a wrong word leaves the press disabled");
      const before = resets;
      go.click();
      check(resets === before, "4d3 a disabled press does not ask the shell (" + resets + ")");
      typeInto(word, " reset ");
      check(go.disabled === false, "4d3 RESET in any case, with space around it, enables the press");
      typeInto(word, "RESET!");
      check(go.disabled === true, "4d3 anything but the word disables it again");
      typeInto(word, "ReSeT");
      go.click();
      await new Promise(r => setImmediate(r));
      const toast = doc.getElementById("toast");
      check(resets === before + 1 && toast && toast.textContent.indexOf(AGAIN) >= 0,
        "4d3 the enabled press asks the shell once and says the desk is starting again (" + resets + ")");
    } else check(false, "4d3 the confirm has no word field or press");
    if (row) await syncedLeg(doc, row);
  } catch (e) {
    const why = e && e.stack ? e.stack.split("\n").slice(0, 4).join(" | ") : String(e);
    if (!opened) check(false, "Maintenance did not open: " + why);
    else check(false, "the confirm threw: " + why);
  }
}

function bytes(p) { return fs.readFileSync(p); }
function write(p, s) { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s); }
function gone(p) { try { fs.lstatSync(p); return false; } catch (e) { return e.code === "ENOENT"; } }

function shellLeg(mod) {
  if (!mod || typeof mod.commitReset !== "function") {
    check(false, "shell/desk-reset.cjs is not there to keep the licence");
    check(false, "a path outside the desk's folders is not refused, because the reset is not there");
    check(false, "the next start has no marker to honour");
    return;
  }
  const lab = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-desk-reset-"));
  const licence = Buffer.from("licence-bytes-stay\n");
  const revoked = Buffer.from("{\"revoked\":false}\n");
  try {
    const user = path.join(lab, "user");
    const docs = path.join(lab, "Documents", "Etiuda");
    const chosen = path.join(lab, "chosen");
    const outside = path.join(lab, "outside");
    fs.mkdirSync(user, { recursive: true });
    write(path.join(user, "desk.json"), "{\"keys\":{\"eCatalogFolder\":\"\"}}");
    write(path.join(user, "desk.bak1.json"), "{\"keys\":{}}");
    write(path.join(user, "desk.bak2.json"), "{\"keys\":{}}");
    write(path.join(user, "tabs.json"), "{\"tabs\":[1]}");
    write(path.join(user, "typing.json"), "sealed");
    write(path.join(user, "window.json"), "{}");
    write(path.join(user, "etiuda-license.js"), licence);
    write(path.join(user, "etiuda-revoked.json"), revoked);
    write(path.join(user, "Local Storage", "leveldb", "x"), "chrome");
    write(path.join(docs, "shop.ec"), "catalog");
    /* A name the sync, the set-aside and Reset's warning do not count as a catalog file (shell/sync/sync.cjs CATALOG_RE): Reset
       leaves it, since nothing has carried or warned about it. */
    const longName = "l".repeat(121) + ".ec";
    write(path.join(docs, longName), "catalog with a long name");
    write(path.join(docs, "etiuda-ring.json"), "ring");
    write(path.join(docs, "etiuda-team.json"), "team");
    write(path.join(docs, "notes.txt"), "leave me");
    write(path.join(docs, "keep", "photo.txt"), "leave me too");
    write(path.join(chosen, "shop.ec"), "not ours");
    write(path.join(outside, "secret.txt"), "secret");
    let linked = false;
    try {
      fs.symlinkSync(outside, path.join(user, "leak"), "junction");
      linked = true;
    } catch (e) { linked = false; }

    /* The Library's reading of the folder (shell/main.js ecFilesIn) lists every catalog file there, one Reset leaves included, so
       no work is hidden. */
    let listed = null;
    try {
      const mainSrc = shellText(ROOT), head = "\nfunction ecFilesIn(", part = fileOf(mainSrc, head), at = part.indexOf(head);
      const body = part.slice(at + 1, part.indexOf("\n}", at + 1) + 2);
      const syncLib = require(path.join(ROOT, "shell", "sync", "sync.cjs"));
      const ecFilesIn = new Function("fs", "path", "folderAnswers", "CATALOG_NAME_RE", body + "\nreturn ecFilesIn;")(fs, path, () => true, syncLib.CATALOG_RE);
      listed = ecFilesIn(docs).map(f => path.basename(f)).sort();
    } catch (e) { listed = String(e && e.message); }

    const opts = { userData: user, catalogSetting: "", defaultCatalog: docs };
    const done = mod.commitReset(opts);
    check(done.ok === true && gone(path.join(user, "desk.json")) && gone(path.join(user, "desk.bak1.json"))
      && gone(path.join(user, "tabs.json")) && gone(path.join(user, "typing.json")) && gone(path.join(user, "window.json"))
      && gone(path.join(user, "Local Storage"))
      && bytes(path.join(user, "etiuda-license.js")).equals(licence)
      && bytes(path.join(user, "etiuda-revoked.json")).equals(revoked)
      && mod.wouldStartNew(user) === true,
      "4d4 the stand-in loses the desk, the tabs and the window, keeps both licence files byte for byte, and would start as a first run");
    check(gone(path.join(docs, "shop.ec")) && gone(path.join(docs, "etiuda-team.json")) && gone(path.join(docs, "etiuda-ring.json"))
      && fs.existsSync(path.join(docs, longName)) && JSON.stringify(listed) === JSON.stringify([longName, "shop.ec"].sort())
      && fs.readFileSync(path.join(docs, "notes.txt"), "utf8") === "leave me"
      && fs.readFileSync(path.join(docs, "keep", "photo.txt"), "utf8") === "leave me too",
      "4d5 the desk's own catalog folder loses only its desk files, and keeps a file whose name the sync does not carry, which the Library lists");
    const again = fs.mkdtempSync(path.join(lab, "user-chosen-"));
    write(path.join(again, "desk.json"), "{}");
    write(path.join(again, "etiuda-license.js"), licence);
    const kept = mod.commitReset({ userData: again, catalogSetting: chosen, defaultCatalog: docs });
    check(kept.ok === true && gone(path.join(again, "desk.json")) && fs.readFileSync(path.join(chosen, "shop.ec"), "utf8") === "not ours",
      "4d5 a folder the user chose is left entirely, catalog file included");
    if (linked) check(gone(path.join(user, "leak")) && fs.readFileSync(path.join(outside, "secret.txt"), "utf8") === "secret",
      "4d5 a link inside the desk is removed and the folder it pointed at stays");
    else skip("4d5 a link could not be made here, so that case was not run");

    const held = path.join(lab, "held");
    fs.mkdirSync(held, { recursive: true });
    write(path.join(held, "desk.json"), "stay");
    write(path.join(held, "etiuda-license.js"), licence);
    const refused = mod.applyReset({ ok: true, roots: [held], userData: held, remove: [path.join(held, "desk.json"), path.join(outside, "secret.txt")], keep: [] });
    check(refused.ok === false && refused.changed === false && fs.readFileSync(path.join(held, "desk.json"), "utf8") === "stay"
      && fs.readFileSync(path.join(outside, "secret.txt"), "utf8") === "secret",
      "4d5 a path outside the desk's folders is refused and nothing changes");

    const marked = path.join(lab, "marked");
    fs.mkdirSync(marked, { recursive: true });
    write(path.join(marked, "desk.json"), "go");
    write(path.join(marked, "tabs.json"), "go");
    write(path.join(marked, "etiuda-license.js"), licence);
    const staged = mod.stageReset({ userData: marked, catalogSetting: chosen, defaultCatalog: docs });
    check(staged.ok === true && fs.existsSync(path.join(marked, "desk.json")) && fs.existsSync(path.join(marked, mod.MARKER_NAME)),
      "4d6 staging writes the marker and deletes nothing while this copy is still running");
    const honoured = mod.honourPendingReset({ userData: marked, holdsLock: true });
    check(honoured.ok === true && gone(path.join(marked, "desk.json")) && gone(path.join(marked, "tabs.json"))
      && gone(path.join(marked, mod.MARKER_NAME)) && bytes(path.join(marked, "etiuda-license.js")).equals(licence)
      && mod.wouldStartNew(marked) === true && fs.readFileSync(path.join(chosen, "shop.ec"), "utf8") === "not ours",
      "4d6 the next start honours the marker, keeps the licence, and leaves a chosen folder alone");
    const bad = path.join(lab, "bad-marker");
    fs.mkdirSync(bad, { recursive: true });
    write(path.join(bad, "desk.json"), "stay");
    write(path.join(bad, mod.MARKER_NAME), "{not json");
    const badHonour = mod.honourPendingReset({ userData: bad, holdsLock: true });
    check(badHonour.changed === false && fs.readFileSync(path.join(bad, "desk.json"), "utf8") === "stay" && gone(path.join(bad, mod.MARKER_NAME)),
      "4d6 a marker that will not parse changes nothing else");
  } finally {
    fs.rmSync(lab, { recursive: true, force: true });
  }

  const main = shellText(ROOT);
  const pre = fs.readFileSync(path.join(ROOT, "shell", "preload.js"), "utf8");
  const honourAt = main.indexOf("honourPendingReset(");
  const lockAt = main.indexOf("app.requestSingleInstanceLock(");
  const between = lockAt >= 0 && honourAt > lockAt ? main.slice(lockAt, honourAt) : "";
  const call = honourAt >= 0 ? main.slice(honourAt, honourAt + 160) : "";
  check(lockAt > 0 && honourAt > lockAt && between.indexOf("!theOnlyOne") >= 0 && between.indexOf("app.quit()") >= 0
    && call.indexOf("holdsLock: true") >= 0,
    "4d6 the shell takes the single-instance lock, and only the process that holds it honours a pending reset");
  check(/ipcMain\.handle\(\s*"etiuda:desk-reset"[\s\S]{0,400}fromEngine\(/.test(main) && /resetDesk:\s*\(read\)\s*=>\s*ipcRenderer\.invoke\(\s*"etiuda:desk-reset",\s*read === true\s*\)/.test(pre),
    "4d6 the page asks the shell, and the shell answers only its own engine");
  lockLeg(mod);
}

const LOCK_NAMES = ["lockfile", "SingletonLock", "SingletonCookie", "SingletonSocket"];

function markerBody(dir) {
  return JSON.stringify({ v: 1, userData: dir, catalogSetting: "", defaultCatalog: "", attempts: 0 });
}

/* A process that does not hold the lock, a file that will not unlink, a marker
   already tried, and the lock's own names. */
function lockLeg(mod) {
  if (!mod || typeof mod.honourPendingReset !== "function") {
    check(false, "4d9 the reset is not there to leave a marker");
    return;
  }
  const lab = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-desk-reset-lock-"));
  const nodeFs = require("node:fs");
  const origUnlink = nodeFs.unlinkSync;
  try {
    const quiet = path.join(lab, "quiet");
    fs.mkdirSync(quiet);
    write(path.join(quiet, "desk.json"), "stay");
    write(path.join(quiet, mod.MARKER_NAME), markerBody(quiet));
    const untouched = mod.honourPendingReset({ userData: quiet });
    check(untouched && untouched.changed === false
      && fs.readFileSync(path.join(quiet, "desk.json"), "utf8") === "stay"
      && fs.readFileSync(path.join(quiet, mod.MARKER_NAME), "utf8") === markerBody(quiet),
      "4d9 a process without the lock leaves the marker and every file");

    const busy = path.join(lab, "busy");
    fs.mkdirSync(busy);
    write(path.join(busy, "desk.json"), "stay");
    write(path.join(busy, mod.MARKER_NAME), markerBody(busy));
    nodeFs.unlinkSync = function () {
      const err = new Error("busy");
      err.code = "EBUSY";
      throw err;
    };
    let first = null;
    try { first = mod.honourPendingReset({ userData: busy, holdsLock: true }); }
    finally { nodeFs.unlinkSync = origUnlink; }
    check(!!first && first.ok === false && first.changed === false
      && fs.readFileSync(path.join(busy, "desk.json"), "utf8") === "stay"
      && fs.existsSync(path.join(busy, mod.MARKER_NAME)),
      "4d9 a busy file on the first pass leaves the marker");
    mod.retryPendingReset({ userData: busy, holdsLock: true });
    const second = mod.honourPendingReset({ userData: busy, holdsLock: true });
    check(!!second && second.ok === true && gone(path.join(busy, "desk.json"))
      && gone(path.join(busy, mod.MARKER_NAME)),
      "4d9 the next pass with the file free finishes and drops the marker");

    const old = path.join(lab, "old");
    fs.mkdirSync(old);
    write(path.join(old, "desk.json"), "go");
    const oldBody = JSON.stringify({ v: 1, userData: old, catalogSetting: "", defaultCatalog: "", attempts: 4 });
    write(path.join(old, mod.MARKER_NAME), oldBody);
    const again = mod.honourPendingReset({ userData: old, holdsLock: true });
    check(!!again && again.ok === true && gone(path.join(old, "desk.json"))
      && gone(path.join(old, mod.MARKER_NAME)),
      "4d9 a marker that has already been tried still finishes when the files are free");

    const held = path.join(lab, "held");
    fs.mkdirSync(held);
    write(path.join(held, "desk.json"), "go");
    write(path.join(held, "etiuda-license.js"), "lic");
    LOCK_NAMES.forEach(name => write(path.join(held, name), name));
    write(path.join(held, mod.MARKER_NAME), markerBody(held));
    const kept = mod.honourPendingReset({ userData: held, holdsLock: true });
    const namesLeft = LOCK_NAMES.every(name => {
      try { return fs.readFileSync(path.join(held, name), "utf8") === name; }
      catch (e) { return false; }
    });
    const listed = Array.isArray(mod.LOCK_FILES) && mod.LOCK_FILES.length === LOCK_NAMES.length
      && LOCK_NAMES.every(name => mod.LOCK_FILES.indexOf(name) >= 0);
    check(listed && !!kept && kept.ok === true && gone(path.join(held, "desk.json"))
      && gone(path.join(held, mod.MARKER_NAME))
      && fs.readFileSync(path.join(held, "etiuda-license.js"), "utf8") === "lic"
      && namesLeft && mod.wouldStartNew(held) === true,
      "4d9 the lock's own files stay, with the licence, and the desk would start as a first run");
  } finally {
    nodeFs.unlinkSync = origUnlink;
    fs.rmSync(lab, { recursive: true, force: true });
  }
}

function lift(text, tag) {
  const lines = text.split(/\n/);
  const at = lines.findIndex(l => l.indexOf(tag) >= 0);
  if (at < 0) return null;
  lines.splice(at, 1);
  return lines.join("\n");
}
function macroBody(text, name) {
  const m = new RegExp("!macro " + name + "\\r?\\n([\\s\\S]*?)\\n!macroend").exec(text);
  return m ? m[1] : "";
}
function updateGuardHolds(text) {
  const body = macroBody(text, "customUnInstall");
  const plant = body.indexOf("plant:update-keeps-data");
  const data = body.indexOf("$APPDATA");
  if (plant < 0 || data < 0 || plant > data) return false;
  if (body.indexOf("/KEEP_APP_DATA") < 0 || body.indexOf("--updated") < 0) return false;
  if (body.indexOf("/KEEP_APP_DATA") > data || body.indexOf("--updated") > data) return false;
  return true;
}
function boxOff(text) {
  const page = macroBody(text, "customUnWelcomePage");
  const init = macroBody(text, "customUnInit");
  if (!/NSD_CreateCheckbox/.test(page)) return false;
  const createAt = page.indexOf("NSD_CreateCheckbox");
  const showAt = page.indexOf("nsDialogs::Show");
  const between = page.slice(createAt, showAt < 0 ? page.length : showAt);
  if (/BST_CHECKED/.test(between)) return false;
  return /StrCpy \$RemoveMyData "0"/.test(init);
}
/* The desk keeps its own Remove my data step. OWN_UNINSTALL_DATA_STEP is Studio's switch (it has a step of its own); the
   desk's script never defines it, and the step's lines stand only inside its !ifndef, so the desk's build emits them. */
function deskKeepsDataStep(text) {
  const t = String(text || "");
  if (/^[ \t]*!define[ \t]+OWN_UNINSTALL_DATA_STEP\b/m.test(t)) return false;
  const at = t.search(/^[ \t]*!ifndef[ \t]+OWN_UNINSTALL_DATA_STEP\b/m);
  const use = t.search(/^[ \t]*\$\{If\} \$RemoveMyData == "1"/m);
  return at > -1 && use > at;
}
/* makensis treats warning 6010 (an unreferenced function) as an error here, so un.ClearDeskFolder, which only the
   licence-keeping branch calls, is compiled only where that branch is: under !ifndef ETIUDA_REMOVE_LICENCE_WITH_DATA. */
function clearDeskOnlyWhenCalled(text) {
  const t = String(text || "");
  const fn = t.search(/^[ \t]*Function un\.ClearDeskFolder\b/m);
  if (fn < 0) return true;
  const head = t.slice(0, fn).split(/\r?\n/).filter(l => /^[ \t]*!(if|endif)/.test(l));
  let open = null, depth = 0;
  for (const l of head) {
    if (/^[ \t]*!if/.test(l)) { depth++; if (/!ifndef[ \t]+ETIUDA_REMOVE_LICENCE_WITH_DATA\b/.test(l)) open = depth; }
    else { if (open === depth) open = null; depth--; }
  }
  return open !== null;
}
/* The uninstaller's variables are declared only in its pass: the installer pass never reads them, and makensis's warning
   6001 for an unused variable fails the package. */
function unVarsOnlyUninstaller(text) {
  const t = String(text || "");
  return ["RemoveMyData", "RemoveDataBox"].every(name => {
    const at = t.search(new RegExp("^Var " + name + "\\b", "m"));
    if (at < 0) return false;
    const lines = t.slice(0, at).split(/\r?\n/).filter(l => /^[ \t]*!(if|endif)/.test(l));
    let open = null, depth = 0;
    for (const l of lines) {
      if (/^[ \t]*!if/.test(l)) { depth++; if (/^[ \t]*!ifdef[ \t]+BUILD_UNINSTALLER\b/.test(l)) open = depth; }
      else { if (open === depth) open = null; depth--; }
    }
    return open !== null;
  });
}
function licenceDefine(text) {
  return /^[ \t]*!define ETIUDA_REMOVE_LICENCE_WITH_DATA\b.*plant:uninstall-licence-goes/m.test(text);
}

function installLeg(decision) {
  let nsh = "";
  try { nsh = fs.readFileSync(path.join(ROOT, "shell", "installer.nsh"), "utf8"); } catch (e) { nsh = ""; }
  check(nsh.indexOf(BOX_EN) >= 0 && nsh.indexOf(LINE_EN) >= 0 && nsh.indexOf(BOX_PL) >= 0 && nsh.indexOf(LINE_PL) >= 0 && boxOff(nsh),
    "4d7 the checkbox is off by default and carries the copywriter's line in both languages");
  check(unVarsOnlyUninstaller(nsh) && !unVarsOnlyUninstaller(nsh.replace(/^!ifdef BUILD_UNINSTALLER\r?\n(Var RemoveMyData)/m, "$1")),
    "4d13 Var RemoveMyData and Var RemoveDataBox are declared only under !ifdef BUILD_UNINSTALLER, so the installer pass leaves makensis no unused variable (warning 6001 fails the package)");
  check(clearDeskOnlyWhenCalled(nsh) && !clearDeskOnlyWhenCalled(nsh.replace(/^([ \t]*)!ifndef ETIUDA_REMOVE_LICENCE_WITH_DATA\r?\n([ \t]*Function un\.ClearDeskFolder)/m, "$2")),
    "4d12 un.ClearDeskFolder is compiled only under !ifndef ETIUDA_REMOVE_LICENCE_WITH_DATA, so the licence switch leaves makensis no unreferenced function (warning 6010 fails the package)");
  check(deskKeepsDataStep(nsh) && !deskKeepsDataStep(nsh.replace(/^(!macro customUnInstall)/m, "!define OWN_UNINSTALL_DATA_STEP\n$1")),
    "4d11 the desk's script never defines OWN_UNINSTALL_DATA_STEP, so its own Remove my data step is emitted, and a define of it reads red");
  if (typeof decision !== "function") {
    check(false, "4d14 install-plan has no uninstallDataDecision, so the update path is unjudged");
    return;
  }
  const quiet = decision({ args: ["/S", "/currentuser"], box: false, removeLicence: true });
  const ticked = decision({ args: ["/S", "/currentuser"], box: true, removeLicence: true });
  const keep = decision({ args: ["/S", "/KEEP_APP_DATA", "/currentuser", "--updated"], box: true, removeLicence: true });
  const updated = decision({ args: ["/S", "--updated"], box: true, removeLicence: true });
  const flag = decision({ args: "/S /KEEP_APP_DATA /currentuser --updated _?=C:\\Etiuda", box: true, removeLicence: true });
  const keptLicence = decision({ args: ["/S"], box: true, removeLicence: false });
  check(quiet.remove === false && ticked.remove === true && ticked.licence === true
    && keep.remove === false && updated.remove === false && flag.remove === false
    && keptLicence.remove === true && keptLicence.licence === false,
    "4d15 unticked keeps today's behaviour, a ticked box removes data, and /KEEP_APP_DATA or --updated never does");
  check(licenceDefine(nsh) && updateGuardHolds(nsh),
    "4d16 the script defines the licence constant and guards the update before it touches app data");
  const withDefine = decision({ args: ["/S"], box: true, removeLicence: licenceDefine(nsh) });
  check(withDefine.licence === true && withDefine.remove === true,
    "4d17 the constant's default is that a ticked box takes the licence too");
}

function plantLeg(mod, decision) {
  if (!PLANTS) {
    skip("4d8 plants are off, so the lifts were not run");
    return;
  }
  const srcPath = path.join(ROOT, "shell", "desk-reset.cjs");
  let src = "";
  try { src = fs.readFileSync(srcPath, "utf8"); } catch (e) { src = ""; }
  const lab = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-desk-reset-plant-"));
  try {
    const dropped = lift(src, "plant:reset-keep-licence");
    const opened = lift(src, "plant:reset-confine");
    if (!mod || !dropped || !opened) {
      check(false, "4d8 the keep-licence or confine plant is not in shell/desk-reset.cjs");
    } else {
      const licence = Buffer.from("licence-bytes-stay\n");
      const dir = path.join(lab, "keep");
      fs.mkdirSync(dir, { recursive: true });
      write(path.join(dir, "desk.json"), "x");
      write(path.join(dir, "etiuda-license.js"), licence);
      const file = path.join(lab, "lifted-keep.cjs");
      fs.writeFileSync(file, dropped);
      const lifted = require(file);
      lifted.commitReset({ userData: dir, catalogSetting: path.join(lab, "nope"), defaultCatalog: path.join(lab, "nope") });
      check(gone(path.join(dir, "etiuda-license.js")),
        "4d8 lifting plant:reset-keep-licence removes the licence file");
      const held = path.join(lab, "held");
      const secret = path.join(lab, "secret.txt");
      fs.mkdirSync(held, { recursive: true });
      write(path.join(held, "desk.json"), "stay");
      write(secret, "secret");
      const file2 = path.join(lab, "lifted-confine.cjs");
      fs.writeFileSync(file2, opened);
      const wide = require(file2);
      const bad = wide.applyReset({ ok: true, roots: [held], userData: held, remove: [path.join(outsidePath(held), "..", "secret.txt")], keep: [] });
      check(bad.ok === true && gone(secret),
        "4d8 lifting plant:reset-confine deletes a path outside the desk's folders");
    }
    let nsh = "";
    try { nsh = fs.readFileSync(path.join(ROOT, "shell", "installer.nsh"), "utf8"); } catch (e) { nsh = ""; }
    const noUpdate = lift(nsh, "plant:update-keeps-data");
    const noDefine = lift(nsh, "plant:uninstall-licence-goes");
    check(!!noUpdate && updateGuardHolds(nsh) === true && updateGuardHolds(noUpdate) === false,
      "4d8 lifting plant:update-keeps-data drops the update guard");
    check(!!noDefine && licenceDefine(nsh) === true && licenceDefine(noDefine) === false && typeof decision === "function"
      && decision({ args: ["/S"], box: true, removeLicence: licenceDefine(noDefine) }).licence === false,
      "4d8 lifting plant:uninstall-licence-goes keeps the licence on a ticked uninstall");
  } finally {
    fs.rmSync(lab, { recursive: true, force: true });
  }
}
function outsidePath(held) { return held; }

/* A path that never unlinks, then a file written after that pass. The next start may finish
   only what the failed pass still owed. The notice travels the shell's channel to the page. */
async function unfinishedLeg(mod) {
  if (!mod || typeof mod.honourPendingReset !== "function") {
    check(false, "4d10 two starts after a failed pass with no press, and a file written at an owed path between them survives both");
    check(false, "4d10 the Try again press deletes nothing live, leaves an un-held marker, and asks for the relaunch");
    check(false, "4d10 the start after an un-holding removes the owed paths and nothing else (a file written elsewhere after the failed pass survives)");
    check(false, "4d10 Stop drops the marker and the next start removes nothing");
    return;
  }
  const lab = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-desk-reset-undone-"));
  const nodeFs = require("node:fs");
  const origUnlink = nodeFs.unlinkSync;
  const dir = path.join(lab, "desk");
  try {
    fs.mkdirSync(dir);
    write(path.join(dir, "desk.json"), "old");
    write(path.join(dir, "stuck.txt"), "held");
    write(path.join(dir, mod.MARKER_NAME), markerBody(dir));
    nodeFs.unlinkSync = function (p) {
      if (String(p).toLowerCase().endsWith("stuck.txt")) {
        const err = new Error("busy");
        err.code = "EBUSY";
        err.path = p;
        throw err;
      }
      return origUnlink.call(nodeFs, p);
    };
    const first = mod.honourPendingReset({ userData: dir, holdsLock: true });
    let recorded = false;
    try {
      const doc = JSON.parse(fs.readFileSync(path.join(dir, mod.MARKER_NAME), "utf8"));
      recorded = Array.isArray(doc.owed) && doc.owed.some(p => String(p).toLowerCase().endsWith("stuck.txt")) && doc.held === true;
    } catch (e) { recorded = false; }
    const names = first && Array.isArray(first.paths) ? first.paths : [];
    check(names.indexOf("stuck.txt") >= 0, "4d10 the pass names what is in the way: " + names.join(", "));

    /* (a) two starts after a failed pass with no press, and a file written at an owed path between them survives both */
    const start1 = mod.honourPendingReset({ userData: dir, holdsLock: true });
    const stuckPath = path.join(dir, "stuck.txt");
    write(stuckPath, "new stuck work");
    const start2 = mod.honourPendingReset({ userData: dir, holdsLock: true });
    let stuckSurvived = false;
    try { stuckSurvived = fs.readFileSync(stuckPath, "utf8") === "new stuck work"; } catch (e) { stuckSurvived = false; }
    check(!!first && first.ok === false && !!start1 && start1.ok === false && !!start2 && start2.ok === false
      && start1.changed === false && start2.changed === false && stuckSurvived && recorded,
      "4d10 two starts after a failed pass with no press, and a file written at an owed path between them survives both");

    /* (b) the Try again press deletes nothing live, leaves an un-held marker, and asks for the relaunch */
    const elsewhere = path.join(dir, "elsewhere.txt");
    write(elsewhere, "kept");
    const retried = mod.retryPendingReset({ userData: dir, holdsLock: true });
    let unheld = false;
    try {
      const doc = JSON.parse(fs.readFileSync(path.join(dir, mod.MARKER_NAME), "utf8"));
      unheld = doc.held === false;
    } catch (e) { unheld = false; }
    const mainSrc = shellText(ROOT);
    const retryRelaunches = /ipcMain\.handle\(\s*"etiuda:reset-retry"[\s\S]{0,300}relaunchAfterReset/.test(mainSrc);
    const liveKept = fs.existsSync(stuckPath) && fs.existsSync(elsewhere);
    check(!!retried && retried.ok === true && retried.changed === false && liveKept && unheld && retryRelaunches,
      "4d10 the Try again press deletes nothing live, leaves an un-held marker, and asks for the relaunch");

    /* (c) the start after an un-holding removes the owed paths and nothing else (a file written elsewhere after the failed pass survives) */
    nodeFs.unlinkSync = origUnlink;
    const start3 = mod.honourPendingReset({ userData: dir, holdsLock: true });
    let elsewhereSurvived = false;
    try { elsewhereSurvived = fs.readFileSync(elsewhere, "utf8") === "kept"; } catch (e) { elsewhereSurvived = false; }
    check(!!start3 && start3.ok === true && start3.changed === true && gone(stuckPath) && elsewhereSurvived && gone(path.join(dir, mod.MARKER_NAME)),
      "4d10 the start after an un-holding removes the owed paths and nothing else (a file written elsewhere after the failed pass survives)");

    /* (d) Stop drops the marker and the next start removes nothing */
    const stopDir = path.join(lab, "stop-desk");
    fs.mkdirSync(stopDir);
    const stopFile = path.join(stopDir, "stuck.txt");
    write(stopFile, "keep me");
    write(path.join(stopDir, mod.MARKER_NAME), JSON.stringify({ v: 1, userData: stopDir, catalogSetting: "", defaultCatalog: "", attempts: 1, owed: [stopFile], held: true }));
    const stopped = mod.stopPendingReset({ userData: stopDir, holdsLock: true });
    const nextStart = mod.honourPendingReset({ userData: stopDir, holdsLock: true });
    let stopKept = false;
    try { stopKept = fs.readFileSync(stopFile, "utf8") === "keep me"; } catch (e) { stopKept = false; }
    check(!!stopped && stopped.ok === true && gone(path.join(stopDir, mod.MARKER_NAME)) && nextStart.pending === false && nextStart.changed === false && stopKept,
      "4d10 Stop drops the marker and the next start removes nothing");
  } finally {
    nodeFs.unlinkSync = origUnlink;
    try { fs.rmSync(lab, { recursive: true, force: true }); } catch (e) { /* the temp folder */ }
  }
  await noticePage(mod);
}

async function noticePage(mod) {
  let maint = null;
  try { maint = await import(MOD("maintenance.js")); } catch (e) { maint = null; }
  const mainTxt = shellText(ROOT);
  const preTxt = fs.readFileSync(path.join(ROOT, "shell", "preload.js"), "utf8");
  const lang = fs.readFileSync(path.join(ROOT, "src", "modules", "ui-lang.js"), "utf8");
  const plOk = Object.keys(UNFINISHED_PL).every(en => lang.indexOf(JSON.stringify(en) + ":" + JSON.stringify(UNFINISHED_PL[en])) >= 0);
  const wired = mainTxt.indexOf("deliverResetNotice(") >= 0 && preTxt.indexOf("etiuda:reset-unfinished") >= 0;
  /* Since review 23's finding 5 the lock goes at will-quit, after before-quit's drain; 4r23d drives it. */
  const releases = /app\.on\("will-quit"[\s\S]{0,600}releaseSingleInstanceLock/.test(mainTxt) && /function relaunchAfterReset\(\) \{[\s\S]{0,400}app\.relaunch\(\)/.test(mainTxt);
  if (!mod || typeof mod.deliverResetNotice !== "function" || !maint || typeof maint.armResetNotice !== "function") {
    check(false, "4d10 the page does not carry the notice");
    check(plOk, "4d10 the notice is the copywriter's, both languages");
    check(wired, "4d10 the shell tells the page on its channel");
    check(releases, "4d10 a relaunch lets go of the single-instance lock before it asks again");
    return;
  }
  const heard = {};
  const invoked = [];
  const ipcRenderer = {
    /* The preload reads the host synchronously while it loads. A null answer throws before the page can hear the notice. */
    sendSync: (ch) => (ch === "etiuda:host"
      ? { platform: "win32", backdrop: null, maximized: false, shown: true }
      : null),
    send: (ch) => { invoked.push(ch); },
    invoke: (ch) => { invoked.push(ch); return Promise.resolve({ ok: true }); },
    on: (ch, fn) => { heard[ch] = fn; }
  };
  const contextBridge = {
    exposeInMainWorld: (k, v) => { globalThis[k] = v; },
    executeInMainWorld() {}
  };
  const preload = fs.readFileSync(path.join(ROOT, "shell", "preload.js"), "utf8");
  new Function("require", preload)(n => (n === "electron" ? { contextBridge, ipcRenderer } : require(n)));
  maint.armResetNotice();
  const win = { webContents: { send: (ch, payload) => { if (typeof heard[ch] === "function") heard[ch]({}, payload); } } };
  const sent = mod.deliverResetNotice(win, { paths: ["stuck.txt"] });
  const card = globalThis.document.getElementById("eResetAsk");
  const said = card ? card.textContent : "";
  check(sent === true && said.indexOf("The reset of Etiuda Desk did not finish") >= 0 && said.indexOf("stuck.txt") >= 0
    && said.indexOf(UNFINISHED_NEXT) >= 0 && said.indexOf(TRY_AGAIN) >= 0 && said.indexOf(STOP_RESET) >= 0,
    "4d10 the page carries the notice through the shell's channel");
  const again = globalThis.document.getElementById("mtResetAgain");
  const stop = globalThis.document.getElementById("mtResetStop");
  if (again) again.click();
  if (stop) stop.click();
  await new Promise(r => setImmediate(r));
  check(invoked.indexOf("etiuda:reset-retry") >= 0 && invoked.indexOf("etiuda:reset-stop") >= 0,
    "4d10 Try again and Stop the reset ask the shell (" + invoked.join(", ") + ")");
  check(plOk, "4d10 the notice is the copywriter's, both languages");
  check(wired, "4d10 the shell tells the page on its channel");
  check(releases, "4d10 a relaunch lets go of the single-instance lock before it asks again");
  if (globalThis.localStorage) globalThis.localStorage.setItem("eUiLang", "pl");
  mod.deliverResetNotice(win, { paths: ["stuck.txt"] });
  const plCard = globalThis.document.getElementById("eResetAsk");
  const plSaid = plCard ? plCard.textContent : "";
  check(plSaid.indexOf("Reset Etiudy Desk nie został dokończony") >= 0 && plSaid.indexOf("stuck.txt") >= 0
    && plSaid.indexOf(UNFINISHED_PL[TRY_AGAIN]) >= 0 && plSaid.indexOf(UNFINISHED_PL[STOP_RESET]) >= 0,
    "4d10 the Polish notice is the copywriter's, with the path");
  if (globalThis.localStorage) globalThis.localStorage.setItem("eUiLang", "en");
}

/* ---- review 23 of the desk's Reset and history: each case on stand-in folders in a lab of its own ---------- */
/* A copy of shell/desk-reset.cjs with the line holding `tag` replaced by `line`, required from the lab; null where the
   tag is not on exactly one line. */
function liftedReset(lab, tag, line) {
  let src = "";
  try { src = fs.readFileSync(path.join(ROOT, "shell", "desk-reset.cjs"), "utf8"); } catch (e) { return null; }
  const lines = src.split("\n"), at = lines.map((l, i) => (l.indexOf(tag) >= 0 ? i : -1)).filter(i => i >= 0);
  if (at.length !== 1) return null;
  lines[at[0]] = line;
  const file = path.join(lab, "lifted-" + tag.replace(/[^a-z0-9-]/gi, "") + "-" + Math.random().toString(16).slice(2) + ".cjs");
  fs.writeFileSync(file, lines.join("\n"));
  return require(file);
}
/* A desk folder and a default catalog folder under `lab/name`: the desk file `desk` (an object), the default holding a
   team's catalog, team file and ring. */
function deskPair(lab, name, desk) {
  const user = path.join(lab, name, "user"), docs = path.join(lab, name, "Documents", "Etiuda");
  write(path.join(user, "desk.json"), JSON.stringify(Object.assign({ kind: "etiuda-desk", schema: 1, keys: { eCatalogFolder: "" } }, desk || {})));
  write(path.join(user, "etiuda-license.js"), "lic");
  write(path.join(docs, "shop.ec"), "the team's catalog");
  write(path.join(docs, "etiuda-team.json"), "the team's file");
  write(path.join(docs, "etiuda-ring.json"), "the team's ring");
  return { user: user, docs: docs };
}
/* A relay team's mirror, <desk folder>/relay/<relay team id>, is the desk's own folder: a reset takes it with the rest, whether the desk
   file shows it as the team's folder or not, and whether the default catalog sits beside it or is the mirror itself. */
function mirrorLeg(M, lab, name, shown, asDefault) {
  const RT = "ab".repeat(16), mirrorAt = path.join(lab, name, "user", "relay", RT);
  const p = deskPair(lab, name, shown ? { teamShown: { "t-0123456789abcdef": { folder: mirrorAt, relay: "relay.example" } } } : {});
  const mirror = path.join(p.user, "relay", RT), def = asDefault ? mirror : p.docs;
  write(path.join(mirror, "etiuda-team.json"), "the team file");
  write(path.join(mirror, "etiuda-ring.json"), "the ring");
  write(path.join(mirror, "shop.ec"), "the team's catalog");
  write(path.join(mirror, "desks", "k-0123456789abcdef", "shop-0a0b0c0d.ec"), "a desk's copy");
  M.stageReset({ userData: p.user, catalogSetting: "", defaultCatalog: def });
  const done = M.honourPendingReset({ userData: p.user, holdsLock: true, defaultCatalog: def });
  return { done: !!done && done.ok === true, desk: gone(path.join(p.user, "desk.json")), mirror: gone(path.join(p.user, "relay")),
    licence: fs.existsSync(path.join(p.user, "etiuda-license.js")), docs: gone(path.join(p.docs, "shop.ec")) };
}
function review23Leg(mod) {
  if (!mod) { check(false, "4r23 shell/desk-reset.cjs is not there"); return; }
  const lab = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-desk-reset-r23-"));
  try {
    const shown = mirrorLeg(mod, lab, "f4-shown", true, false), unshown = mirrorLeg(mod, lab, "f4-plain", false, false), itself = mirrorLeg(mod, lab, "f4-itself", true, true);
    const taken = r => r.done && r.desk && r.mirror && r.licence;
    check(taken(shown) && shown.docs && taken(unshown) && unshown.docs && JSON.stringify(shown) === JSON.stringify(unshown),
      "4r23a a relay team's mirror under the desk folder goes with the desk whether the desk file shows it as the team's folder or not, and the default folder's desk files go as ever: " + JSON.stringify({ shown: shown, unshown: unshown }));
    check(taken(itself) && !itself.docs,
      "4r23a a default catalog that is the mirror itself is swept as part of the desk folder, and the Documents folder beside it is not touched: " + JSON.stringify(itself));
    /* 4r23b (finding 1): a marker naming another folder as the default, or as the setting, roots nothing there. The next
       start roots only the default it computes itself and the setting the desk file holds. */
    const markerRoots = (M, name) => {
      const p = deskPair(lab, name);
      const other = path.join(lab, name, "other");
      write(path.join(other, "shop.ec"), "not the desk's");
      write(path.join(other, "etiuda-team.json"), "not the desk's");
      write(path.join(p.user, M.MARKER_NAME), JSON.stringify({ v: 1, userData: p.user, catalogSetting: "", defaultCatalog: other, attempts: 0 }));
      const done = M.honourPendingReset({ userData: p.user, holdsLock: true, defaultCatalog: p.docs });
      return { done: !!done && done.ok === true, desk: gone(path.join(p.user, "desk.json")),
        other: fs.existsSync(path.join(other, "shop.ec")) && fs.existsSync(path.join(other, "etiuda-team.json")),
        own: gone(path.join(p.docs, "shop.ec")) };
    };
    const f1 = markerRoots(mod, "f1");
    check(f1.done && f1.desk && f1.other && f1.own, "4r23b a marker naming another folder as the default roots nothing"
      + " there: the next start sweeps the default it computes and the desk file's setting, and the other folder stays: " + JSON.stringify(f1));
    if (!PLANTS) skip("4r23b lifting plant:reset-own-default takes the marker's default again (ETIUDA_PLANTS=off)");
    else {
      const L = liftedReset(lab, "plant:reset-own-default", "    defaultCatalog: doc.defaultCatalog, catalogSetting: doc.catalogSetting,");
      const lifted = L ? markerRoots(L, "f1-lifted") : null;
      check(!!lifted && !lifted.other, "4r23b lifting plant:reset-own-default takes the marker's default again: " + JSON.stringify(lifted));
    }
    /* 4r23c (finding 3): this desk's own folder under desks/ in the default folder, its catalog, its request and its
       invitations, goes with the rest the confirm names, for its key now and one kept aside; another desk's folder there,
       and anything that is not under desks/<own id>, stays. */
    const ownFolders = (M, name) => {
      const crypto = require("node:crypto");
      const idOf = pub => "k-" + crypto.createHash("sha256").update(Buffer.from(pub, "hex")).digest("hex").slice(0, 16);
      const now = "ab".repeat(32), old = "cd".repeat(32);
      const pair = pub => ({ sign: { pub: pub, priv: "x" }, box: { pub: "ef".repeat(32), priv: "y" } });
      const p = deskPair(lab, name, { branch: pair(now), branchOld: [pair(old)] });
      const mine = path.join(p.docs, "desks", idOf(now)), aside = path.join(p.docs, "desks", idOf(old));
      const theirs = path.join(p.docs, "desks", "k-0123456789abcdef");
      write(path.join(mine, "shop-0a0b0c0d.ec"), "mine");
      write(path.join(mine, "join.json"), "my request");
      write(path.join(mine, "invites", "i.json"), "my invitation");
      write(path.join(aside, "shop-0a0b0c0d.ec"), "mine, an older key");
      write(path.join(theirs, "shop-0a0b0c0d.ec"), "theirs");
      M.stageReset({ userData: p.user, catalogSetting: "", defaultCatalog: p.docs });
      const done = M.honourPendingReset({ userData: p.user, holdsLock: true, defaultCatalog: p.docs });
      return { done: !!done && done.ok === true, mine: gone(mine), aside: gone(aside), theirs: fs.existsSync(path.join(theirs, "shop-0a0b0c0d.ec")) };
    };
    const f3 = ownFolders(mod, "f3");
    check(f3.done && f3.mine && f3.aside && f3.theirs, "4r23c this desk's own folder under desks/ in the default folder goes, for its key"
      + " now and one kept aside, catalog, request and invitations alike, and another desk's folder there stays: " + JSON.stringify(f3));
    if (!PLANTS) skip("4r23c lifting plant:reset-own-desks leaves the desk's own folder under desks/ (ETIUDA_PLANTS=off)");
    else {
      const L = liftedReset(lab, "plant:reset-own-desks", "        const keepIt = true;");
      const lifted = L ? ownFolders(L, "f3-lifted") : null;
      check(!!lifted && !lifted.mine, "4r23c lifting plant:reset-own-desks leaves the desk's own folder under desks/: " + JSON.stringify(lifted));
    }
  } finally {
    fs.rmSync(lab, { recursive: true, force: true });
  }
}

/* ONE PERSON'S RESET AND ANOTHER'S WORK. B resets a desk folder holding A's set-aside work and B's, a set naming nobody, one whose mark throws
   and a link, and both accounts' catalog versions, the loose ones A's. Each case answers what is left of it. */
const WHO_A = "a".repeat(32), WHO_B = "b".repeat(32);
const B_PLACE = "k-" + "b".repeat(16);
function workDesk(lab, name) {
  const user = path.join(lab, name), at = (...p) => path.join(user, "Previous account", ...p), hist = (...p) => path.join(user, "catalog-history", ...p);
  write(path.join(user, "desk.json"), JSON.stringify({ owner: WHO_B, place: B_PLACE }));
  write(path.join(user, "store.json"), "{}");
  /* Each account's own key with its teams, and the files those teams keep: A's where the first key's are, B's in its own place. */
  write(at("desk-" + WHO_A + ".json"), "A's"); write(at("desk-" + WHO_A + ".k-" + "1".repeat(16) + ".json"), "A's"); write(at("desk-" + WHO_B + ".json"), "B's");
  for (const n of [["relay", "rt-a.json"], ["relay", "rt-a", "team.json"], ["answers-kept", "one.json"], ["stats-seal.json"]]) write(path.join(user, ...n), "A's");
  for (const n of [["rt-b.json"], ["rt-b", "team.json"], ["stats-seal.json"]]) write(path.join(user, "relay", B_PLACE, ...n), "B's");
  write(at("2026-01-01 10.00", "owner.json"), WHO_A); write(at("2026-01-01 10.00", "store", "sync.json"), "A's"); write(at("2026-01-01 10.00", "a.ec"), "A's");
  write(at("2026-01-02 10.00", "owner.json"), WHO_B); write(at("2026-01-02 10.00", "store", "sync.json"), "B's"); write(at("2026-01-02 10.00", "z.ec"), "B's");
  write(at("2026-01-03 10.00", "n.ec"), "nobody's"); write(at("2026-01-04 10.00", "owner.json"), "throws");
  write(hist(WHO_A, "index.json"), "A's"); write(hist(WHO_B, "index.json"), "B's"); write(hist("index.json"), "A's, loose"); write(hist("scoped.json"), JSON.stringify({ format: 1, loose: WHO_A }));
  return user;
}
const ownerIn = dir => { const t = fs.readFileSync(path.join(dir, "owner.json"), "utf8"); if (t === "throws") throw new Error("unreadable"); return t; };
const leftOf = user => { const out = []; const walk = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else out.push(path.relative(user, p).split(path.sep).join("/")); } }; walk(user); return out.sort(); };
const A_WORK = ["Previous account/2026-01-01 10.00/a.ec", "Previous account/2026-01-01 10.00/owner.json", "Previous account/2026-01-01 10.00/store/sync.json", "Previous account/2026-01-03 10.00/n.ec", "Previous account/2026-01-04 10.00/owner.json",
  "catalog-history/" + WHO_A + "/index.json", "catalog-history/index.json", "catalog-history/scoped.json",
  "Previous account/desk-" + WHO_A + ".json", "Previous account/desk-" + WHO_A + ".k-" + "1".repeat(16) + ".json", "relay/rt-a.json", "relay/rt-a/team.json", "answers-kept/one.json", "stats-seal.json"];
const B_WORK = ["Previous account/desk-" + WHO_B + ".json", "relay/" + B_PLACE + "/rt-b.json", "relay/" + B_PLACE + "/rt-b/team.json", "relay/" + B_PLACE + "/stats-seal.json", "Previous account/2026-01-02 10.00/owner.json", "Previous account/2026-01-02 10.00/store/sync.json", "Previous account/2026-01-02 10.00/z.ec", "catalog-history/" + WHO_B + "/index.json"];
function workCases(M, lab, name) {
  const out = {}, same = (a, b) => JSON.stringify(a) === JSON.stringify(b.slice().sort());
  const honour = user => M.honourPendingReset({ userData: user, holdsLock: true, ownerOf: ownerIn });
  const stage = (user, who) => M.stageReset({ userData: user, who, ownerOf: ownerIn });
  let user = workDesk(lab, name + "-whole");
  stage(user, WHO_B);
  out.whole = honour(user).ok === true && same(leftOf(user), A_WORK);
  /* Stopped at each removal in turn, as a power cut stops it, the marker standing as it was staged, then started again. */
  const nodeFs = require("node:fs"), real = nodeFs.unlinkSync, realDir = nodeFs.rmdirSync;
  out.stops = 0; out.steps = 0; out.bad = "";
  for (let k = 1, cut = true; cut && k < 100; k++) {
    user = workDesk(lab, name + "-stop" + k);
    stage(user, WHO_B);
    const marker = path.join(user, M.MARKER_NAME), staged = fs.readFileSync(marker);
    let n = 0;
    cut = false;
    const stop = fn => p => { if (cut || ++n === k) { cut = true; throw Object.assign(new Error("cut"), { code: "EIO", path: String(p) }); } return fn(p); };
    nodeFs.unlinkSync = stop(real); nodeFs.rmdirSync = stop(realDir);
    try { honour(user); } finally { nodeFs.unlinkSync = real; nodeFs.rmdirSync = realDir; }
    if (!cut) break;
    out.steps++;
    for (const n2 of fs.readdirSync(user)) if (/^reset-/.test(n2)) real(path.join(user, n2));
    fs.writeFileSync(marker, staged);
    if (honour(user).ok === true && same(leftOf(user), A_WORK)) out.stops++; else out.bad = out.bad || k + ": " + leftOf(user).join();
  }
  /* A pass that could not finish, tried again at a later start: the sign-in is long gone and only the marker says whose Reset it is. */
  user = workDesk(lab, name + "-failed");
  stage(user, WHO_B);
  const stuck = path.join(user, "desk.json");
  nodeFs.unlinkSync = p => { if (path.resolve(String(p)) === stuck) throw Object.assign(new Error("EPERM"), { code: "EPERM", path: String(p) }); return real(p); };
  let first = null;
  try { first = honour(user); } finally { nodeFs.unlinkSync = real; }
  let mark = {};
  try { mark = JSON.parse(fs.readFileSync(path.join(user, M.MARKER_NAME), "utf8")); } catch (e) { mark = {}; }
  M.retryPendingReset({ userData: user, holdsLock: true });
  out.failed = !!first && first.notice === true && mark.who === WHO_B && honour(user).ok === true && same(leftOf(user), A_WORK);
  /* Nobody known, or a marker that does not say: all of it stays. */
  user = workDesk(lab, name + "-nobody");
  stage(user, "");
  out.nobody = honour(user).ok === true && same(leftOf(user), A_WORK.concat(B_WORK));
  user = workDesk(lab, name + "-one");
  fs.rmSync(path.join(user, "catalog-history"), { recursive: true }); for (const n of ["1", "3", "4"]) fs.rmSync(path.join(user, "Previous account", "2026-01-0" + n + " 10.00"), { recursive: true });
  for (const n of fs.readdirSync(path.join(user, "Previous account")).filter(n => n.startsWith("desk-" + WHO_A))) fs.rmSync(path.join(user, "Previous account", n));
  const others = M.keepsOthers({ userData: user, who: WHO_B, ownerOf: ownerIn });
  stage(user, WHO_B);
  out.alone = others === false && honour(user).ok === true && leftOf(user).length === 0 && !fs.existsSync(path.join(user, "Previous account"));
  out.others = M.keepsOthers({ userData: workDesk(lab, name + "-asked"), who: WHO_B, ownerOf: ownerIn }) === true;
  return out;
}
function workLeg(mod) {
  const lab = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-desk-reset-work-"));
  try {
    let r = {};
    try { r = workCases(mod, lab, "now"); } catch (e) { r = { threw: String(e && e.message) }; }
    check(r.whole === true && r.nobody === true && r.alone === true && r.others === true, "4w1 a Reset keeps another account's set-aside work and catalog versions and whatever names no owner or"
      + " cannot be read, takes the resetting person's own, each one's key with its teams' files among them, and with nobody known keeps them all: " + JSON.stringify(r));
    check(r.steps > 0 && r.stops === r.steps && r.failed === true, "4w2 stopped at any removal, or failing and tried again at a later start, the Reset ends with the same kept and the same gone");
    const tags = [["plant:reset-keep-others", "    if (!isDir(at)) { stays.push(at); return; }", r2 => !r2.whole, "another's set-aside work removed"],
      ["plant:reset-keep-versions", "      const mine = true;", r2 => !r2.whole, "another's versions removed"],
      ["plant:reset-owner-last", "", r2 => r2.whole && r2.stops < r2.steps, "the owner's mark removed before the rest, so a stop leaves the person's own as nobody's"],
      ["plant:reset-who-kept", "", r2 => r2.whole && !r2.failed, "the failed pass's marker no longer saying whose Reset it is"]];
    for (const [tag, line, red, what] of tags) {
      if (!PLANTS) { skip("4w3 lifting " + tag + " (ETIUDA_PLANTS=off)"); continue; }
      const L = liftedReset(lab, tag, line);
      let r2 = null;
      try { r2 = L ? workCases(L, lab, tag.slice(6)) : null; } catch (e) { r2 = { threw: String(e && e.message) }; }
      check(!!r2 && !r2.threw && red(r2), "4w3 lifting " + tag + ", " + what + ": " + JSON.stringify(r2));
    }
  } finally { fs.rmSync(lab, { recursive: true, force: true }); }
}

/* 4r23d (review 23, finding 5): the shell's reset press, run in the real shell/main.js under a stand-in electron over a
   lab folder. The single-instance lock is let go only at will-quit, after before-quit has ended, so a new start cannot take
   it and honour the marker while this process still flushes; the relaunch and the quit are asked at once. */
async function lockHeldLeg(src, lab, name) {
  const ud = path.join(lab, name, "user"), docs = path.join(lab, name, "Documents");
  write(path.join(ud, "desk.json"), JSON.stringify({ kind: "etiuda-desk", schema: 1, keys: { eUiLang: "en" } }));
  /* A person signed in: signed out the shell refuses. */
  write(path.join(ud, "signin.json"), JSON.stringify({ format: 2, held: { provider: "microsoft", sub: "x", refresh: "x", seed: "1".repeat(64) } }));
  fs.mkdirSync(docs, { recursive: true });
  const events = [], appOn = {}, handle = {};
  const noop = () => {};
  const inert = new Proxy(function () {}, { get: () => inert, set: () => true, apply: () => undefined });
  const electron = {
    app: { getPath: n => (n === "documents" ? docs : ud), setPath: noop, requestSingleInstanceLock: () => false, getVersion: () => "0.0.0",
      on: (k, fn) => { (appOn[k] = appOn[k] || []).push(fn); }, whenReady: () => new Promise(noop), commandLine: { appendSwitch: noop, hasSwitch: () => false },
      quit: () => events.push("quit"), relaunch: () => events.push("relaunch"), releaseSingleInstanceLock: () => events.push("release"),
      setLoginItemSettings: noop, getLoginItemSettings: () => ({ openAtLogin: false }) },
    ipcMain: { on: noop, handle: (ch, fn) => { handle[ch] = fn; } },
    BrowserWindow: inert, Menu: inert, dialog: inert, net: inert, protocol: inert, session: inert, shell: inert, screen: inert,
    systemPreferences: inert, nativeTheme: { themeSource: "system" }, globalShortcut: { unregisterAll: noop },
    safeStorage: { isEncryptionAvailable: () => false, encryptString: () => { throw new Error("no"); }, decryptString: () => { throw new Error("no"); } },
  };
  process.env.XDG_CURRENT_DESKTOP = "GNOME";
  /* The parts main.js requires beside it run through the same stand-ins (tests/shell-code.cjs). */
  const quiet = { log: noop, error: noop, warn: noop };
  new Function("require", "__dirname", "__filename", "module", "exports", "console", shellMain(src))(
    shellRequire(n => (n === "electron" ? electron : require(n)), path.join(ROOT, "shell"), src, { console: quiet }), path.join(ROOT, "shell"),
    path.join(ROOT, "shell", "main.js"), { exports: {} }, {}, quiet);
  events.length = 0;
  const ev = { sender: { id: 1, once: noop }, senderFrame: { parent: null, url: "file:///C:/lab/engine/etiuda.html" } };
  const staged = await Promise.resolve(handle["etiuda:desk-reset"](ev));
  await new Promise(r => setImmediate(r));
  const beforeQuit = events.slice();
  (appOn["before-quit"] || []).forEach(fn => fn({ preventDefault: noop }));
  const afterBeforeQuit = events.slice();
  (appOn["will-quit"] || []).forEach(fn => fn({ preventDefault: noop }));
  return { staged: !!staged && staged.ok === true, asked: beforeQuit, atBeforeQuit: afterBeforeQuit, atWillQuit: events.slice() };
}
async function lockLegs() {
  const lab = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-desk-reset-lock-held-"));
  try {
    const src = shellText(ROOT);
    let r = null;
    try { r = await lockHeldLeg(src, lab, "now"); } catch (e) { r = { error: String(e && e.message || e) }; }
    const ok = !!r && r.staged && r.asked.indexOf("relaunch") >= 0 && r.asked.indexOf("quit") >= 0 && r.atBeforeQuit.indexOf("release") < 0
      && r.atWillQuit.indexOf("release") >= 0;
    check(ok, "4r23d the reset press asks the relaunch and the quit, and lets the single-instance lock go only at will-quit, after"
      + " before-quit: " + JSON.stringify(r));
    if (!PLANTS) skip("4r23d lifting plant:reset-lock-late lets the lock go with the press again (ETIUDA_PLANTS=off)");
    else {
      const lines = src.split("\n"), at = lines.map((l, i) => (l.indexOf("plant:reset-lock-late") >= 0 ? i : -1)).filter(i => i >= 0);
      let lifted = null;
      if (at.length === 1) {
        lines[at[0]] = "      if (typeof app.releaseSingleInstanceLock === \"function\") app.releaseSingleInstanceLock();";
        try { lifted = await lockHeldLeg(lines.join("\n"), lab, "lifted"); } catch (e) { lifted = { error: String(e && e.message || e) }; }
      }
      check(!!lifted && Array.isArray(lifted.asked) && lifted.asked.indexOf("release") >= 0,
        "4r23d lifting plant:reset-lock-late lets the lock go with the press again: " + JSON.stringify(lifted));
    }
  } finally {
    fs.rmSync(lab, { recursive: true, force: true });
  }
}

/* 4r23e (review 23, finding 7): a folder in the desk folder that cannot be listed is a failed entry, not a throw. The
   pass records what it owes, says so, and the next start reads that list rather than throwing at the same folder; once the
   folder can be listed and the person tries again, the reset finishes. */
function unlistedLeg(M, lab, name) {
  const nodeFs = require("node:fs");
  const origReaddir = nodeFs.readdirSync;
  const dir = path.join(lab, name);
  write(path.join(dir, "desk.json"), "go");
  write(path.join(dir, "locked", "inside.txt"), "held");
  write(path.join(dir, M.MARKER_NAME), markerBody(dir));
  const locked = p => path.resolve(String(p)).toLowerCase() === path.join(dir, "locked").toLowerCase();
  nodeFs.readdirSync = function (p, ...rest) {
    if (locked(p)) { const e = new Error("EACCES: permission denied, scandir"); e.code = "EACCES"; e.path = String(p); throw e; }
    return origReaddir.call(this, p, ...rest);
  };
  const out = {};
  try {
    try { out.first = M.honourPendingReset({ userData: dir, holdsLock: true }); } catch (e) { out.threw = String(e && e.code || e); }
    let marker = null;
    try { marker = JSON.parse(fs.readFileSync(path.join(dir, M.MARKER_NAME), "utf8")); } catch (e) { marker = null; }
    out.owed = !!marker && Array.isArray(marker.owed) && marker.owed.some(p => locked(p));
    try { out.second = M.honourPendingReset({ userData: dir, holdsLock: true }); } catch (e) { out.threwAgain = String(e && e.code || e); }
  } finally { nodeFs.readdirSync = origReaddir; }
  M.retryPendingReset({ userData: dir, holdsLock: true });
  try { out.after = M.honourPendingReset({ userData: dir, holdsLock: true }); } catch (e) { out.after = { threw: String(e) }; }
  out.finished = gone(path.join(dir, "locked")) && gone(path.join(dir, M.MARKER_NAME));
  return out;
}
function unlistedLegs(mod) {
  if (!mod) return;
  const lab = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-desk-reset-unlisted-"));
  try {
    const r = unlistedLeg(mod, lab, "now");
    const ok = !r.threw && !r.threwAgain && !!r.first && r.first.notice === true && r.owed && !!r.second && r.second.notice === true
      && !!r.after && r.after.ok === true && r.finished;
    check(ok, "4r23e a folder that cannot be listed is a failed entry: the pass records it as owed and says so, the next start does"
      + " not throw, and once it can be listed and the person tries again the reset finishes: " + JSON.stringify(r));
    if (!PLANTS) skip("4r23e lifting plant:reset-unlisted throws at the folder again (ETIUDA_PLANTS=off)");
    else {
      const L = liftedReset(lab, "plant:reset-unlisted", "    names = namesOf(p);");
      let lifted = null;
      try { lifted = L ? unlistedLeg(L, lab, "lifted") : null; } catch (e) { lifted = { threw: String(e) }; }
      check(!!lifted && !!lifted.threw, "4r23e lifting plant:reset-unlisted throws at the folder again: " + JSON.stringify(lifted));
    }
  } finally {
    fs.rmSync(lab, { recursive: true, force: true });
  }
}

/* RESET SIGNS OUT FIRST (shell/main.js resetLeaveOwed, resetLeaveAgain): the reset removes this desk's key, so where an account or a
   store's keys are held, the key's signout/desk and the store's leave at its relay go first. Offline, they are kept in the file the reset
   keeps, with the old key still sealed, and sent after the reset under that key; the file goes once both are taken. The shell's functions
   are read from main.js and run over stand-ins: a sealing that is visible, the service's door and the relay's, the real reset. */
function mainDecl(src, start) {
  src = fileOf(src, "\n" + start);
  const at = src.indexOf("\n" + start);
  if (at < 0 || src.indexOf("\n" + start, at + 1) >= 0) throw new Error("not in shell/main.js once: " + start);
  if (/^(const|let) /.test(start)) return src.slice(at + 1, src.indexOf("\n", at + 1));
  return src.slice(at + 1, src.indexOf("\n}", at + 1) + 2);
}
const LEAVE_DECLS = ["const RESET_LEAVE_KIND", "function resetLeaveFile(", "function resetLeaveRead(", "function resetLeaveWrite(", "function resetLeaveAdd(",
  "function resetLeaveOwed(", "let resetLeaveFlight", "function resetLeaveAgain(", "async function resetLeaveSend(", "let SIGNOUT_SERVICE", "const SIGNOUT_DESK_LINE",
  "function signoutDeskBytes(", "function signoutDeskBody(", "async function signoutAsk(", "async function storeRelayLeave(", "function openPrivate(", "function branchIdOf("];
async function leaveScene(main, M, swap) {
  const crypto = await import("node:crypto");
  const ST = require(path.join(ROOT, "shell", "sync", "store.cjs"));
  let text = LEAVE_DECLS.map(d => mainDecl(main, d)).join("\n");
  if (swap) { if (text.split(swap[0]).length !== 2) throw new Error("plant anchor not in the slice once: " + swap[0]); text = text.replace(swap[0], swap[1]); }
  const lab = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-reset-leave-"));
  try {
    const user = path.join(lab, "user"), docs = path.join(lab, "Documents", "Etiuda");
    fs.mkdirSync(user, { recursive: true });
    const safeStorage = { encryptString: s => Buffer.from("sealed:" + s), decryptString: b => { const x = Buffer.from(b).toString(); if (!x.startsWith("sealed:")) throw new Error("not sealed"); return x.slice(7); } };
    const pair = () => {
      const k = crypto.generateKeyPairSync("ed25519"), pub = k.publicKey.export({ type: "spki", format: "der" }).subarray(-32).toString("hex");
      return { pub, pk: k.publicKey, priv: safeStorage.encryptString(k.privateKey.export({ type: "pkcs8", format: "der" }).toString("base64")).toString("base64") };
    };
    const old = pair();
    const keys = { k: "1".repeat(64), s: "2".repeat(64), rt: "3".repeat(32), url: "https://relay.test/relay/v1" };
    const w = { online: false, held: true, out: "", branch: { sign: { pub: old.pub, priv: old.priv } }, posted: [], relay: [] };
    const stand = {
      app: { getPath: () => user }, fs, path, crypto, Buffer, safeStorage, RESET_LEAVE_NAME: M.LEAVE_NAME, writeReplacing: (p, s) => fs.writeFileSync(p, s),
      signinState: () => ({ held: w.held ? { provider: "microsoft" } : null, out: w.out }), branchIdentity: () => ({ id: "k-" + crypto.createHash("sha256").update(Buffer.from(w.branch.sign.pub, "hex")).digest("hex").slice(0, 16), key: w.branch.sign.pub }),
      signinOutWanted: s => !!s.held, storeLocal: () => (w.held ? keys : null), storeLeaveKeys: () => null, storeCarried: () => true, StoreLib: () => ST,
      harnessLaunch: () => false, signinLabHeld: () => false, net: { fetch() {} },
      signinIo: () => ({ serviceAsk: async (url, body) => { if (!w.online) throw new Error("offline"); w.posted.push({ url, body }); return { status: 200, bytes: Buffer.from("{\"ok\":true}") }; } }),
      storeRelayAt: () => keys.url, storeRelayPost: async (url, body) => { if (!w.online) return { ok: false, why: "relay" }; w.relay.push({ url, body }); return { ok: true }; },
      signinSign: () => "",
    };
    const names = Object.keys(stand);
    const run = new Function(...names, "let deskBranch = null;\n" + text + "\nreturn { set: b => { deskBranch = b; }, owed: () => resetLeaveOwed(storeLocal()), add: x => resetLeaveAdd(x), again: () => resetLeaveAgain(), read: () => resetLeaveRead() };")(...Object.values(stand));
    run.set(w.branch);
    /* At the reset, offline: what the key owes is kept, sent nowhere. */
    const owed = run.owed();
    if (owed) run.add(owed);
    const first = await run.again();
    const file = path.join(user, M.LEAVE_NAME), keptBytes = fs.existsSync(file) ? fs.readFileSync(file) : null;
    write(path.join(user, "desk.json"), "{\"keys\":{}}");
    write(path.join(user, "signin.json"), "{\"format\":2}");
    write(path.join(user, "store.json"), "{}");
    const done = M.commitReset({ userData: user, catalogSetting: "", defaultCatalog: docs });
    const kept = !!keptBytes && fs.existsSync(file) && bytes(file).equals(keptBytes) && gone(path.join(user, "desk.json")) && gone(path.join(user, "signin.json")) && gone(path.join(user, "store.json"));
    /* After the reset, a new key, online: sent under the old key, and the file goes. */
    const fresh = pair();
    w.branch = { sign: { pub: fresh.pub, priv: fresh.priv } };
    run.set(w.branch);
    w.held = false;
    w.online = true;
    const after = await run.again();
    const out = w.posted.find(x => /signout\/desk$/.test(x.url)), leave = w.relay.find(x => /\/leave$/.test(x.url));
    const oldId = "k-" + crypto.createHash("sha256").update(Buffer.from(old.pub, "hex")).digest("hex").slice(0, 16);
    const outSigned = !!out && out.body.desk === old.pub && crypto.verify(null, Buffer.from("etiuda-licence-signout-desk\n" + old.pub + "\n" + out.body.t, "utf8"), old.pk, Buffer.from(out.body.sig, "hex"));
    const leaveSigned = !!leave && leave.body.key === oldId && leave.body.pub === old.pub && leave.url.indexOf("/t/" + keys.rt + "/") > 0
      && crypto.verify(null, ST.leaveBytes(keys.rt, leave.body.t, oldId), old.pk, Buffer.from(leave.body.sig, "hex"));
    /* The control: online at the reset, both go at once and nothing is kept; a desk holding nothing owes nothing. */
    w.branch = { sign: { pub: old.pub, priv: old.priv } }; run.set(w.branch); w.held = true; w.posted = []; w.relay = [];
    run.add(run.owed());
    const atOnce = await run.again();
    const none = (() => { w.held = false; return run.owed(); })();
    const ok = !!owed && owed.out === true && !!owed.store && first === false && done && done.ok === true && kept && after === true && !fs.existsSync(file) && outSigned && leaveSigned
      && atOnce === true && w.posted.length === 1 && w.relay.length === 1 && !fs.existsSync(file) && none === null;
    return { ok, detail: JSON.stringify({ owed: !!owed, first, reset: done && done.ok, kept, after, outSigned, leaveSigned, atOnce, none: none === null }) };
  } finally {
    fs.rmSync(lab, { recursive: true, force: true });
  }
}
async function leaveLeg(mod) {
  if (!mod || typeof mod.commitReset !== "function" || !mod.LEAVE_NAME) { check(false, "4e1 shell/desk-reset.cjs keeps no file of what a reset owes"); return; }
  const main = shellText(ROOT);
  let r = null;
  try { r = await leaveScene(main, mod); } catch (e) { r = { ok: false, detail: "threw " + (e && e.message) }; }
  check(r.ok, "4e1 reset signs out first: offline, the key's signout/desk and the store's leave are kept through the reset and sent after it under the old key, the file then gone; online, both go at once; a desk holding nothing owes nothing: " + r.detail);
  const H = fileOf(main, "ipcMain.handle(\"etiuda:desk-reset\"");
  const at = H.indexOf("ipcMain.handle(\"etiuda:desk-reset\""), stage = H.indexOf("stageReset({", at), body = at >= 0 && stage > at ? H.slice(at, stage) : "";
  check(/resetLeaveOwed\(/.test(body) && /resetLeaveAdd\(/.test(body) && /await Promise\.race\(\[resetLeaveAgain\(\)/.test(body) && /async function signinRenewNow\([^)]*\) \{[\s\S]{0,200}resetLeaveAgain\(\)/.test(main),
    "4e2 the reset handler settles what the key owes before it stages the reset, and each renewal turn sends what a reset left owed");
  if (!PLANTS) { skip("4e3 plants on the reset's leave"); return; }
  const red = async (swap) => { try { return !(await leaveScene(main, mod, swap)).ok; } catch (e) { return !/plant anchor not in/.test(String(e && e.message)); } };
  check(await red(["if (x.out) d.out = (await signoutAsk(", "if (false) d.out = (await signoutAsk("]), "4e3 plant: the owed signout/desk never sent after the reset turns 4e1 red");
  check(await red(["d.store = !keys || (await StoreLib().storeLeave(", "d.store = true || (await StoreLib().storeLeave("]), "4e3 plant: the store's leave taken as sent without sending turns 4e1 red");
  const reset = fs.readFileSync(path.join(ROOT, "shell", "desk-reset.cjs"), "utf8"), lifted = reset.split("\n").filter(l => l.indexOf("/* plant:reset-keep-leave */") < 0).join("\n");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-reset-plant-"));
  try {
    fs.writeFileSync(path.join(dir, "desk-reset.cjs"), lifted);
    const M2 = require(path.join(dir, "desk-reset.cjs"));
    let r2 = null;
    try { r2 = await leaveScene(main, M2); } catch (e) { r2 = { ok: false }; }
    check(lifted !== reset && !r2.ok, "4e3 plant: the reset removing the file of what it owes turns 4e1 red");
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

let mod = null, decision = null;
try { mod = require(path.join(ROOT, "shell", "desk-reset.cjs")); } catch (e) { mod = null; }
try { decision = require(path.join(ROOT, "tests", "install-plan.js")).uninstallDataDecision; } catch (e) { decision = null; }

/* THE DEFAULT'S TWO FOLDERS: the catalog files in Documents/Etiuda/catalogs, this desk's own folder in Documents/Etiuda/desks. */
function desksBesideLeg(mod) {
  const lab = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-reset-beside-"));
  try {
    const user = path.join(lab, "user"), top = path.join(lab, "Etiuda"), docs = path.join(top, "catalogs");
    const id = "k-0123456789abcdef", theirs = "k-fedcba9876543210";
    write(path.join(user, "desk.json"), "{}");
    write(path.join(docs, "shop.ec"), "{}");
    write(path.join(top, "desks", id, "shop-0a0b0c0d.ec"), "{}");
    write(path.join(top, "desks", theirs, "shop-0a0b0c0d.ec"), "{}");
    const has = (plan, p) => plan.remove.some(r => path.resolve(r).toLowerCase() === path.resolve(p).toLowerCase());
    const plan = mod.planReset({ userData: user, catalogSetting: "", defaultCatalog: docs, defaultDeskRoot: top, deskIds: [id] });
    const bare = mod.planReset({ userData: user, catalogSetting: "", defaultCatalog: docs, deskIds: [id] });
    check(plan.ok && has(plan, path.join(docs, "shop.ec")) && has(plan, path.join(top, "desks", id)) && !has(plan, path.join(top, "desks", theirs))
      && bare.ok && !has(bare, path.join(top, "desks", id)),
      "4d18 with the desk root given, the reset reaches the default's catalogs/ and this desk's own folder in the desks/ beside it,"
      + " never another desk's; THE CONTROL, without it, desks/ is looked for inside catalogs/ and the folder beside is left");
  } finally { try { fs.rmSync(lab, { recursive: true, force: true }); } catch (e) { /* the temp sweep has it */ } }
}

await uiLeg();
shellLeg(mod);
desksBesideLeg(mod);
workLeg(mod);
await leaveLeg(mod);
await unfinishedLeg(mod);
review23Leg(mod);
await lockLegs();
unlistedLegs(mod);
installLeg(decision);
plantLeg(mod, decision);
console.log("desk-reset " + (failed ? "FAILED " + failed + " of " : "passed ") + asserted
  + (skipped ? ", " + skipped + " skipped" : ""));
process.exitCode = failed ? Math.min(failed, 63) : 0;
