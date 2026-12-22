/* THE DESK STARTED AGAIN IN PLACE, held to a fresh start. Chrome, no fixtures.
 *
 *   node tests/swap.mjs
 *
 * Load, eject, clearing local memory and their Undos change the desk without reloading the page
 * (main.js, restartDesk). The oracle is this: a desk swapped from catalog
 * A to catalog B equals, in stored data and in the DOM, a desk freshly started with B, and A to the
 * empty desk and back to A equals a fresh A with the same personal layer. So every leg does the act
 * in place, takes a fingerprint, then starts the same page afresh from the same storage (the
 * session emptied, as a new launch has it) and takes another; the two must be equal. Any module
 * still holding a piece of A shows up as a difference, and a page that reloads to do the act fails
 * before any fingerprint is taken.
 *
 * THE FINGERPRINT has three parts, each compared whole:
 *   storage  every localStorage key and value, and every sessionStorage key and value
 *   state    every value the page exports on window (the bundle spreads every module export there),
 *            serialised to depth 6; a DOM node is written as its tag and id; and the copy count,
 *            which only a getter exports
 *   dom      document.body's markup, scripts and the passing surfaces removed (the toast, the Undo
 *            bubble, a leaving copy, the status text's event), style attributes kept
 * Tab ids are minted from the clock, so each part has them replaced by their place in the tab
 * list first. What else is volatile is named in VOLATILE, or for the markup in VOLATILE_MARKUP,
 * with its reason, and nothing else is.
 *
 * THE MARKER. Every word catalog A brings starts "Qalpha" and every own card "Qown"; after the swap
 * to B the marker may appear only under A's own layer in storage, which is where the orbit keeps it.
 *
 * WHAT IS A CATALOG'S OWN (scenarios 7 and 8; src/modules/catalog-scope.js). Over a change to another catalog: a catalog with no
 * scenarios gets none, its tokens are the desk's own, a Quick facts draft and a flag stay with the catalog they were made over, and
 * a closed conversation is offered only there. Over a newer edition, a closed conversation comes back on the scenarios it held, found
 * by id.
 *
 * NOTHING LOOSE IS ERASED ON A FILE'S WORD ALONE (scenario 9). The question over loose replies exports them and loads only once the
 * file, read again, holds them; a reply with more steps in one language than another is written so that it does; and a yes let go at
 * that question is no yes. Each of these, and of 7 and 8, has a plant, a page with the deciding line lifted, and ETIUDA_PLANTS=off prints those NOT RUN.
 *
 * Catalogs A and B are the shipped sample rewritten here, so nothing in this file is content.
 * Exit code is the number of failed checks; 78 when the run could not complete.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const E = require("./engine.js");
const { seatPage } = require("./seat-page.js");
const CH = require("./catalog-host.js");
const puppeteer = require("puppeteer-core");

let fails = 0, checks = 0;
const check = (ok, what) => { checks++; console.log((ok ? "  ok   " : "  FAIL ") + what); if (!ok) fails++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ---- the two catalogs ------------------------------------------------------------------- */
const sample = JSON.parse(fs.readFileSync(path.join(E.ROOT, "shell", "sample-catalog.ec"), "utf8"));
const clone = o => JSON.parse(JSON.stringify(o));
// The marker goes on every NAME (a title, a label, a clause) and never into a body, whose shape it would break.
function marked(doc, word, keepLangs) {
  const NAMES = ["title", "label", "clause", "action", "topic"];
  const walk = (o, named) => {
    if (!o || typeof o !== "object") return;
    if (named && typeof o.en === "string" && o.en) o.en = word + " " + o.en;
    if (!keepLangs && "pl" in o && "en" in o) delete o.pl;
    Object.keys(o).forEach(k => walk(o[k], NAMES.indexOf(k) > -1));
  };
  walk(doc.tags, false); walk(doc.cards, false);
  return doc;
}
const A = marked(Object.assign(clone(sample), { id: "swap-alpha" }), "Qalpha", true);
A.facts = "Qalpha facts\nfor the swap";
delete A.sample;
const B = marked(Object.assign(clone(sample), { id: "swap-beta" }), "Qbeta", false);
B.langs = [{ code: "en", label: "EN" }];
delete B.sample; delete B.facts; delete B.greet; delete B.role; delete B.commentLang;
B.cards = B.cards.slice(0, 40);
{
  const used = new Set(B.cards.map(c => c.shelf));
  B.tags = B.tags.filter(t => t.kind !== "shelf" || used.has(t.id));
}
const ALPHA_NS_SEED = A.id;
/* C speaks English and German, a language no build carries a word of, so its second button on the
   header is one no boot of this page made. It is loaded through the offer, over A. */
const renamed = (o, from, to) => {
  if (!o || typeof o !== "object") return;
  if (from in o) { o[to] = o[from]; delete o[from]; }
  Object.keys(o).forEach(k => renamed(o[k], from, to));
};
const C = marked(Object.assign(clone(sample), { id: "swap-gamma" }), "Qgamma", true);
delete C.sample; delete C.facts; delete C.greet; delete C.role; delete C.commentLang;
C.langs = [{ code: "en", label: "EN" }, { code: "de", label: "DE" }];
renamed(C.tags, "pl", "de"); renamed(C.cards, "pl", "de");
C.cards.forEach(c => { if (c.lockLang === "pl") c.lockLang = "de"; });
C.cards = C.cards.slice(0, 40);
{
  const used = new Set(C.cards.map(c => c.shelf));
  C.tags = C.tags.filter(t => t.kind !== "shelf" || used.has(t.id));
}

/* ---- the page ---------------------------------------------------------------------------- */
const lab = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-swap-"));
fs.copyFileSync(E.ENGINE_PATH, path.join(lab, "etiuda.html"));
const url = "file:///" + path.join(lab, "etiuda.html").replace(/\\/g, "/");

/* WHAT IS VOLATILE AND WHY. Nothing else is excused. */
const VOLATILE = {
  ePackEpoch: "counts every save the page has made, so a restart that saved once more reads higher",
  toastSerial: "counts toasts shown since the page opened",
  eDeskSeen: "the moment of the last start",
  tabSaveTimer: "a timer's handle, a number the browser picks",
};
/* WHAT IN THE MARKUP IS VOLATILE AND WHY. The header mark's phase is painted on a canvas and is
   not in the markup, so the path stays the standing outline and is compared, and a canvas bitmap
   is not serialised. Nothing else is excused. */
const VOLATILE_MARKUP = [];

/* EVERY WINDOW OR QUESTION STANDING OVER THE DESK, read by what can put one up rather than by the
   name of one that once did: a window not hidden, a bubble that asks, an alert. The Undo bubble is
   the act's own receipt, and a copy on its way out is leaving. */
const STANDING = () => [...document.querySelectorAll(".modal:not([hidden]), .bub-ask, [role=alertdialog]")]
  .filter(n => n.id !== "eUndo" && !n.closest(".e-gone")).map(n => n.id || n.className).sort().join("|");

async function fingerprint(q) {
  return q.evaluate((vol, volMarkup) => {
    const tabIds = (typeof tabs !== "undefined" && Array.isArray(tabs)) ? tabs.map(t => t.id) : [];
    const mask = s => { let o = String(s); tabIds.forEach((id, i) => { o = o.split(id).join("TAB" + i); }); return o; };
    const store = {};
    Object.keys(localStorage).sort().forEach(k => { store["ls:" + k] = mask(localStorage.getItem(k)); });
    Object.keys(sessionStorage).sort().forEach(k => { store["ss:" + k] = mask(sessionStorage.getItem(k)); });
    const seen = new WeakSet();
    const ser = (v, d) => {
      if (v === null || v === undefined) return String(v);
      const t = typeof v;
      if (t === "function") return "fn";
      if (t !== "object") return JSON.stringify(v);
      if (typeof Node !== "undefined" && v instanceof Node) return "<" + (v.nodeName || "") + (v.id ? "#" + v.id : "") + ">";
      if (seen.has(v)) return "[seen]";
      if (d > 6) return "[deep]";
      seen.add(v);
      let out;
      if (v instanceof Map) out = "Map{" + [...v.entries()].map(([k, x]) => ser(k, d + 1) + ":" + ser(x, d + 1)).join(",") + "}";
      else if (v instanceof Set) out = "Set{" + [...v].map(x => ser(x, d + 1)).join(",") + "}";
      else if (v instanceof WeakMap || v instanceof WeakSet || v instanceof Promise) out = "[weak]";
      else if (Array.isArray(v)) out = "[" + v.map(x => ser(x, d + 1)).join(",") + "]";
      else out = "{" + Object.keys(v).sort().map(k => k + ":" + ser(v[k], d + 1)).join(",") + "}";
      seen.delete(v);
      return out;
    };
    const state = {};
    (window.__swapNames || []).forEach(n => {
      if (vol[n]) return;
      let v;
      try { v = window[n]; } catch (e) { v = "[threw]"; }
      if (typeof v === "function") return;
      state[n] = mask(ser(v, 0));
    });
    /* The markup written canonically: attributes in name order and an empty style or class
       attribute as none, since neither the order a script sets them in nor an emptied attribute is
       a difference anybody sees. */
    const canon = n => {
      if (n.nodeType === 3) return n.data;
      if (n.nodeType !== 1) return "";
      const tag = n.nodeName.toLowerCase();
      /* The status text's event (#stxEvent) passes like the toast: it holds the credit for six seconds at each opening, or
         whatever the desk last told, so a fresh start and a page that has been running differ in it by the time alone.
         A problem line (#stxProblems) is state and stays compared. */
      if (tag === "script" || n.id === "toast" || n.id === "eUndo" || n.id === "stxEvent" || (n.classList && n.classList.contains("e-gone"))) return "";
      // A tour put away keeps its last step's placement on hidden markup until it next runs.
      if (n.id === "tourRoot" && n.hidden) return "<tourroot hidden>";
      const masked = volMarkup.filter(v => n.matches(v.sel)
        && Object.keys(v.while).every(k => n.getAttribute(k) === v.while[k])).map(v => v.attr);
      const at = [...n.attributes].filter(a => !((a.name === "style" || a.name === "class") && !a.value.trim()))
        .map(a => a.name + "=" + (masked.indexOf(a.name) > -1 ? "[volatile]" : JSON.stringify(a.value))).sort().join(" ");
      return "<" + tag + (at ? " " + at : "") + ">" + [...n.childNodes].map(canon).join("") + "</" + tag + ">";
    };
    return { store, state, dom: mask(canon(document.body)) };
  }, VOLATILE, VOLATILE_MARKUP);
}
function diff(a, b) {
  const out = [];
  ["store", "state"].forEach(part => {
    const keys = new Set(Object.keys(a[part]).concat(Object.keys(b[part])));
    keys.forEach(k => {
      const x = String(a[part][k]), y = String(b[part][k]);
      if (x === y) return;
      let i = 0;
      while (i < x.length && x[i] === y[i]) i++;
      out.push(part + " " + k + " at " + i + ": " + JSON.stringify(x.slice(Math.max(0, i - 50), i + 60)) + " | " + JSON.stringify(y.slice(Math.max(0, i - 50), i + 60)));
    });
  });
  if (a.dom !== b.dom) {
    let i = 0;
    while (i < a.dom.length && a.dom[i] === b.dom[i]) i++;
    out.push("dom at " + i + ": " + JSON.stringify(a.dom.slice(Math.max(0, i - 60), i + 80)) + " | "
      + JSON.stringify(b.dom.slice(Math.max(0, i - 60), i + 80)));
  }
  return out;
}

const PLANTS_OFF = process.env.ETIUDA_PLANTS === "off";
const PAGE = fs.readFileSync(path.join(lab, "etiuda.html"), "utf8");
/* The page with one deciding line lifted, beside the product's; its anchor must stand exactly once. */
let planted = 0;
function plantPage(from, to) {
  const n = PAGE.split(from).length - 1;
  if (n !== 1) throw new Error("the plant's anchor is there " + n + " times: " + from.slice(0, 60));
  const file = path.join(lab, "planted-" + (++planted) + ".html");
  fs.writeFileSync(file, PAGE.split(from).join(to));
  return "file:///" + file.replace(/\\/g, "/");
}

let browser = null;
const t0 = Date.now();
const ctxs = [];
async function page(at) {
  const c = browser.createBrowserContext ? await browser.createBrowserContext() : await browser.createIncognitoBrowserContext();
  ctxs.push(c);
  const q = await c.newPage();
  await q.setViewport({ width: 1400, height: 900 });
  q.on("pageerror", x => errs.push("pageerror: " + String(x.message || x)));
  let navs = 0;
  q.on("framenavigated", f => { if (f === q.mainFrame()) navs++; });
  q.navs = () => navs;
  await seatPage(q);
  await q.goto(at || url, { waitUntil: "load", timeout: 60000 });
  await require("./launch-wait.js").waitLaunchGone(q, { who: "tests/swap.mjs page" });
  await q.evaluate(() => {
    localStorage.setItem("eTourDone_v3", "1"); localStorage.setItem("eTourInvite_v3", "1"); localStorage.setItem("eFirstSigninSeen", "1");
    localStorage.setItem("eAgent", "Invented Agent"); localStorage.setItem("eNameAsked", "1");
  });
  await fresh(q, false);
  return q;
}
// A new launch of the page on what is stored: the session emptied, the names the app exports read.
async function fresh(q, keepSession) {
  if (!keepSession) await q.evaluate(() => sessionStorage.clear());
  await q.reload({ waitUntil: "load", timeout: 60000 });
  await settle(q);
}
async function settle(q) {
  await require("./launch-wait.js").waitLaunchGone(q, { who: "tests/swap.mjs settle" });
  await q.waitForFunction(() => typeof boot === "undefined" || document.getElementById("eBooted") || true, { timeout: 30000 });
  await sleep(1800);
  /* A desk that has forgotten its tour starts one by itself once the logo has formed: waited for,
     so both sides of a comparison are read with it standing. */
  await q.waitForFunction(() => (localStorage.getItem("eTourDone_v3") != null || localStorage.getItem("eTourInvite_v3") != null)
    || (typeof tourActive === "function" && tourActive()), { timeout: 30000 }).catch(() => {});
  await sleep(700);
  await q.evaluate(() => {
    if (!window.__swapBase) {
      const f = document.createElement("iframe"); document.body.appendChild(f);
      window.__swapBase = new Set(Object.getOwnPropertyNames(f.contentWindow)); f.remove();
    }
    window.__swapNames = Object.getOwnPropertyNames(window).filter(n => !window.__swapBase.has(n) && n.indexOf("__swap") !== 0).sort();
  });
}
// The act in place: it must not navigate, and the desk settles before it is read.
async function inPlace(q, fn, arg) {
  const before = q.navs();
  await q.evaluate(fn, arg);
  await settle(q);
  return q.navs() === before;
}
// A catalog is named by its file: each load hands the file it came from beside the document.
const load = ([doc, file]) => { activateCatalog(parseCatalogFile(doc), { from: file }); };
const FILE_OF = new Map([[A, "alpha.ec"], [B, "beta.ec"]]);
const fileArg = doc => [JSON.stringify(doc), FILE_OF.get(doc)];
const errs = [];

try {
  browser = await puppeteer.launch({ executablePath: E.browserPath("chrome"), headless: true,
    args: ["--hide-scrollbars"], protocolTimeout: 180000 });

  /* 1. A TO B. A is loaded, a card of it is edited and another starred, and the page starts
     afresh; then B is loaded in place. */
  try {
    const q = await page();
    const stayed0 = await inPlace(q, load, fileArg(A));
    await fresh(q, false);
    await q.evaluate(() => {
      const ids = cards.map(c => c.id);
      pack.overrides[ids[1]] = { t: "Qalpha edited title" }; savePack(); rebuildCards();
      toggleFavourite(ids[3]);
    });
    await fresh(q, false);
    // A copy made and a card marked recent: what this page alone holds, which no storage carries.
    await q.evaluate(() => { eNoteRecent(cards[5].id); copy("swap copy", "Copied"); });
    await sleep(400);
    const stayed = await inPlace(q, load, fileArg(B));
    const got = await fingerprint(q);
    const inB = await q.evaluate(() => ({ id: (storedCatalog() || {}).id || null, cards: cards.length,
      words: /Qbeta/.test(document.getElementById("list").innerHTML) }));
    /* A WAS LOADED FROM NO FOLDER FILE, so its body is kept for its row (the kept row, board: no special mechanism for a team
       catalog made from a person's own): the kept store may hold A, and only as exactly one record, keyed by A's id, whose catalog
       is A's body, carrying none of A's layer (the edited title). Was: no key outside A's layer might hold A's words at all. */
    const leak = await q.evaluate((seed, aId, aCards) => {
      const alphaNs = eNsFor(seed);
      const bad = [];
      Object.keys(localStorage).forEach(k => {
        if (k.indexOf(alphaNs) === 0) return;
        const v = localStorage.getItem(k);
        if (!/Qalpha/.test(v)) return;
        if (k === "eKeptCatalogs") {
          let all = null;
          try { all = JSON.parse(v); } catch (e) { all = null; }
          const keys = all && typeof all === "object" ? Object.keys(all) : [];
          const r = keys.length === 1 && keys[0] === aId ? all[aId] : null;
          const body = r && r.catalog && Array.isArray(r.catalog.cards) ? r.catalog : null;
          const same = !!body && body.id === aId && JSON.stringify(body.cards.map(c => c.id)) === JSON.stringify(aCards);
          if (same && !/Qalpha edited title/.test(v)) return;
          bad.push("storage " + k + " (not A's body alone: " + JSON.stringify(keys) + ")");
          return;
        }
        bad.push("storage " + k);
      });
      if (/Qalpha/.test(document.body.innerHTML)) bad.push("dom");
      return bad;
    }, ALPHA_NS_SEED, A.id, A.cards.map(c => c.id));
    /* and the kept row offers A after the swap: A is a kept catalog, and not the one in use, which is the row's whole showing rule
       on a desk with no folder file of A (keptShown, in the Library's module, is not reachable from the page; its legs are test.js's) */
    const keptA = await q.evaluate(aId => {
      const k = (typeof listKept === "function" ? listKept() : []).map(r => r.id);
      const held = (storedCatalog() || {}).id || "";
      return { kept: k, held: held, ok: k.indexOf(aId) >= 0 && held !== aId };
    }, A.id);
    const stateLeak = Object.keys(got.state).filter(k => /Qalpha/.test(got.state[k]));
    await fresh(q, false);
    const ref = await fingerprint(q);
    const d = diff(got, ref);
    check(stayed0 && stayed, "1a loading a catalog does not reload the page (A " + stayed0 + ", then B " + stayed + ")");
    check(d.length === 0, "1b a desk swapped from A to B equals a fresh start with B, in storage, exported state and DOM"
      + (d.length ? ": " + d.length + " difference(s): " + d.slice(0, 8).join(" ; ") : ""));
    check(leak.length === 0 && stateLeak.length === 0, "1c nothing of A is left in view after the swap, and A's words stay only in A's own layer"
      + (leak.length || stateLeak.length ? ": " + leak.concat(stateLeak.map(k => "state " + k)).slice(0, 8).join(", ") : ""));
    check(keptA.ok, "1c2 and A, loaded from no folder file, is offered by its kept row after the swap: " + JSON.stringify(keptA));
    check(inB.id === "swap-beta" && inB.cards === B.cards.length && inB.words,
      "1d B is the catalog stored and its words are in view (" + JSON.stringify(inB) + ")");
    await q.close();
  } catch (x) { check(false, "the scenario stopped: " + String(x && x.message || x).split(String.fromCharCode(10))[0]); }

  /* 2. A TO THE EMPTY DESK AND BACK TO A, with a personal layer: an edit, a star, an own card. */
  try {
    const q = await page();
    await inPlace(q, load, fileArg(A));
    await fresh(q, false);
    const made = await q.evaluate(() => {
      const ids = cards.map(c => c.id);
      pack.overrides[ids[1]] = { t: "Qalpha edited title" };
      pack.custom.push({ id: "u:swapown", c: cards[0].c, t: "Qown card", en: "Qown body", pl: "" });
      savePack(); rebuildCards();
      toggleFavourite(ids[3]);
      return { edited: ids[1], starred: ids[3] };
    });
    await fresh(q, false);
    const withLayer = await fingerprint(q);
    const ejected = await inPlace(q, () => ejectCatalog());
    const empty = await fingerprint(q);
    const emptyShows = await q.evaluate(() => ({ cards: cards.length, desk: !!document.querySelector(".empty-desk"),
      own: /Qown|Qalpha/.test(document.getElementById("list").innerHTML) }));
    await fresh(q, false);
    const emptyRef = await fingerprint(q);
    const dEmpty = diff(empty, emptyRef);
    check(ejected, "2a ejecting does not reload the page");
    check(dEmpty.length === 0 && emptyShows.cards === 0 && emptyShows.desk && !emptyShows.own,
      "2b the ejected desk equals a fresh empty desk and shows nothing of A's layer ("
      + JSON.stringify(emptyShows) + ")" + (dEmpty.length ? ": " + dEmpty.slice(0, 8).join(" ; ") : ""));
    const back = await inPlace(q, load, fileArg(A));
    const again = await fingerprint(q);
    const shows = await q.evaluate(m => ({
      edit: !!document.querySelector('#list .card[data-id="' + m.edited + '"]') && /Qalpha edited title/.test(document.getElementById("list").innerHTML),
      star: isFavourite(m.starred), own: cards.some(c => c.id === "u:swapown") }), made);
    await fresh(q, false);
    const againRef = await fingerprint(q);
    const dBack = diff(again, againRef), dLayer = diff(againRef, withLayer);
    check(back && dBack.length === 0, "2c loading A again in place equals a fresh start with A"
      + (dBack.length ? ": " + dBack.slice(0, 8).join(" ; ") : ""));
    check(dLayer.length === 0 && shows.edit && shows.star && shows.own,
      "2d and it equals the fresh A the layer was made on: the edit, the star and the own card came back with the catalog ("
      + JSON.stringify(shows) + ")" + (dLayer.length ? ": " + dLayer.slice(0, 8).join(" ; ") : ""));

    /* 3. THE UNDOS. Eject, then its Undo, equals the fresh A with its layer; so does clearing local
       memory and its Undo. Cleared, the desk equals a fresh start from what the clear left. The
       empty desk's own loose layer is left out of the first comparison: a visit to the empty desk
       writes it, in place or fresh alike, and it is not A's. */
    const notLoose = f => { const o = { store: {}, state: f.state, dom: f.dom };
      Object.keys(f.store).forEach(k => { if (!/^ls:e(Pack|Stats|Days|CatOrder|IntentOrder|LinksAside|RequestsAside|Exported)$/.test(k)) o.store[k] = f.store[k]; });
      return o; };
    await inPlace(q, () => ejectCatalog());
    const undone = await inPlace(q, () => { const b = document.getElementById("eUndoBtn"); if (b) b.click(); });
    const afterUndo = await fingerprint(q);
    const dUndo = diff(notLoose(afterUndo), notLoose(withLayer));
    check(undone && dUndo.length === 0, "3a Eject and its Undo, in place, leave the desk a fresh start with A and its layer"
      + (dUndo.length ? ": " + dUndo.slice(0, 8).join(" ; ") : ""));
    const standingBefore = await q.evaluate(STANDING);
    const agentWas = await q.evaluate(() => localStorage.getItem("eAgent"));
    const cleared = await inPlace(q, () => clearLocalMemory());
    const clearedShows = await q.evaluate(m => ({ cards: cards.length, own: cards.some(c => c.id === "u:swapown"),
      star: isFavourite(m.starred), agent: localStorage.getItem("eAgent"), undo: !!document.getElementById("eUndoBtn") }), made);
    clearedShows.standing = await q.evaluate(STANDING);
    check(cleared && clearedShows.cards > 0 && !clearedShows.own && !clearedShows.star && clearedShows.agent === agentWas
          && clearedShows.undo && clearedShows.standing === standingBefore,
      "3b the clear itself, once asked, happens at once, keeps the catalog and the name and offers Undo, and takes the own card"
      + " and the star (" + JSON.stringify(clearedShows) + ")");
    const unCleared = await inPlace(q, () => { const b = document.getElementById("eUndoBtn"); if (b) b.click(); });
    const afterClearUndo = await fingerprint(q);
    const dClearUndo = diff(notLoose(afterClearUndo), notLoose(withLayer));
    check(unCleared && dClearUndo.length === 0, "3c the clear's Undo gives back the desk it cleared, equal to the fresh A with its layer"
      + (dClearUndo.length ? ": " + dClearUndo.slice(0, 8).join(" ; ") : ""));
    await inPlace(q, () => clearLocalMemory());
    await q.evaluate(() => { const u = document.getElementById("eUndo");
      if (u) u.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
    await settle(q);
    const clearedFp = await fingerprint(q);
    await fresh(q, false);
    const clearedRef = await fingerprint(q);
    const dClear = diff(clearedFp, clearedRef);
    check(dClear.length === 0, "3d the cleared desk, its Undo let go, equals a fresh start from what the clear left"
      + (dClear.length ? ": " + dClear.slice(0, 8).join(" ; ") : ""));
    await q.close();
  } catch (x) { check(false, "the scenario stopped: " + String(x && x.message || x).split(String.fromCharCode(10))[0]); }

  /* 4. LOOSE CONTENT. An own card made on the empty desk; loading a catalog over it asks first. */
  try {
    const q = await page();
    await q.evaluate(() => {
      pack.custom.push({ id: "u:loose", c: "gen", t: "Qown loose", en: "Qown loose body", pl: "" });
      savePack(); rebuildCards();
    });
    await q.evaluate(load, fileArg(A)); await sleep(600);
    const asked = await q.evaluate(() => ({ bubble: !!document.getElementById("eLoose"), loaded: !!storedCatalog(),
      loose: /Qown loose/.test(localStorage.getItem(eLayer() + "Pack") || "") }));
    const anyway = await inPlace(q, () => document.getElementById("eLooseLoad").click());
    const after = await q.evaluate(() => ({ loaded: (storedCatalog() || {}).id || null, own: cards.some(c => c.id === "u:loose"),
      looseKept: Object.keys(localStorage).some(k => /^e[A-Z]/.test(k) && /Qown loose/.test(localStorage.getItem(k))) }));
    check(asked.bubble && !asked.loaded && asked.loose, "4a loading a catalog over loose content never exported asks first, and nothing is loaded yet ("
      + JSON.stringify(asked) + ")");
    check(anyway && after.loaded === "swap-alpha" && !after.own && !after.looseKept,
      "4b Load anyway loads in place and erases the loose content (" + JSON.stringify(after) + ")");
    await q.evaluate(() => ejectCatalog()); await settle(q);
    await q.evaluate(() => {
      pack.custom.push({ id: "u:loose2", c: "gen", t: "Qown second", en: "Qown second body", pl: "" });
      savePack(); rebuildCards();
    });
    await q.evaluate(load, fileArg(A)); await sleep(600);
    /* MOVED: the save dialog is the host's, stood in for the one press (tests/catalog-host.js). Was: the browser's
       showSaveFilePicker, stubbed to answer "Mine.ec". */
    await CH.onPage(q, { saveAs: "Mine.ec" });
    const exported = await inPlace(q, () => document.getElementById("eLooseExport").click());
    const out = await q.evaluate(() => {
      const saved = window.__catalogHost.saved;
      const t = saved[0]; let d = null; try { d = JSON.parse(t); } catch (e) {}
      return { saved: saved.length, id: d && d.id, rev: d && d.rev, own: !!d && d.cards.some(c => /Qown second/.test(JSON.stringify(c.title))),
        loaded: (storedCatalog() || {}).id || null };
    });
    check(exported && out.saved === 1 && /^[a-z0-9][a-z0-9-]{2,63}$/.test(out.id || "") && out.id !== "swap-alpha" && out.rev === 1
          && out.own && out.loaded === "swap-alpha",
      "4c Export saves the loose cards as a new catalog, a random id of the format's shape and its first edition, and then loads ("
      + JSON.stringify(out) + ")");
    await q.close();
  } catch (x) { check(false, "the scenario stopped: " + String(x && x.message || x).split(String.fromCharCode(10))[0]); }
  /* 5. SETTINGS RESET happens at once with its Undo: two preferences set, the reset pressed as a
     person presses it, and the Undo gives both back, on screen as well as in storage. */
  try {
    const q = await page();
    await q.evaluate(() => { lsSet("eTheme", "light"); lsSet("eMotionOff", "1"); applyPrefs(); });
    await sleep(400);
    const had = await q.evaluate(() => document.documentElement.dataset.theme || "");
    await q.evaluate(() => openSettings("data")); await sleep(600);
    // The Data section stands before the press. A confirm would be a window over it.
    const settingsUp = await q.evaluate(() => {
      const host = document.getElementById("screenHost");
      const tab = !!(host && !host.hidden && document.getElementById("setBody") && document.getElementById("setReset"));
      const over = [...document.querySelectorAll(".modal:not([hidden]), .bub-ask, [role=alertdialog]")]
        .filter(n => n.id !== "eUndo" && !n.closest(".e-gone")).map(n => n.id || n.className).sort().join("|");
      return { tab, over };
    });
    await q.evaluate(() => document.getElementById("setReset").click()); await sleep(600);
    const reset = await q.evaluate(() => ({ theme: lsGet("eTheme"), still: document.documentElement.classList.contains("e-still"),
      undo: !!document.getElementById("eUndoBtn") }));
    const settingsAfter = await q.evaluate(STANDING);
    reset.asked = !settingsUp.tab || settingsAfter !== settingsUp.over;
    await q.evaluate(() => { const b = document.getElementById("eUndoBtn"); if (b) b.click(); }); await sleep(600);
    const back = await q.evaluate(() => ({ theme: lsGet("eTheme"), still: document.documentElement.classList.contains("e-still"),
      shown: document.documentElement.dataset.theme || "" }));
    check(reset.theme === null && !reset.still && reset.undo && !reset.asked && back.theme === "light" && back.still && back.shown === had,
      "5 resetting the settings happens at once with no window and offers Undo, which gives both preferences back on screen ("
      + JSON.stringify({ had, reset, back, settingsUp }) + ")");
    await q.close();
  } catch (x) { check(false, "the scenario stopped: " + String(x && x.message || x).split(String.fromCharCode(10))[0]); }

  /* 6. THE OFFER'S YES, as a person loads a file: C read through the picker's reading half over A, and
     the Yes pressed. The question is down once answered, the desk equals a fresh start with C, and
     every language button on the header answers a press, the one C brought as well as boot's. */
  try {
    const q = await page();
    await inPlace(q, load, fileArg(A));
    await fresh(q, false);
    await q.evaluate(text => { importCatalogText(text, "gamma.ec"); }, JSON.stringify(C));
    await sleep(600);
    const offered = await q.evaluate(STANDING);
    const answered = await inPlace(q, () => { const y = document.getElementById("ecYes"); if (y) y.click(); });
    const standing = await q.evaluate(STANDING);
    const loaded = await q.evaluate(() => (storedCatalog() || {}).id || null);
    const got = await fingerprint(q);
    const langs = await q.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const start = lang, folded = segFolded(), pressed = [];
      for (const b of [...document.querySelectorAll("#seg button")]) { b.click(); await wait(700); pressed.push(b.dataset.l + ">" + lang); }
      const home = document.querySelector('#seg button[data-l="' + start + '"]');
      if (home) home.click();
      await wait(700);
      return { declared: CONTENT_LANGS.join(" "), folded, pressed, end: lang === start };
    });
    await fresh(q, false);
    const ref = await fingerprint(q);
    const d = diff(got, ref);
    check(answered && /eCatalogOffer/.test(offered) && standing === "" && loaded === "swap-gamma",
      "6a a catalog offered over another and answered Yes loads in place, and the question is down ("
      + JSON.stringify({ offered, standing, loaded }) + ")");
    check(d.length === 0, "6b the desk it leaves equals a fresh start with that catalog"
      + (d.length ? ": " + d.length + " difference(s): " + d.slice(0, 8).join(" ; ") : ""));
    check(langs.declared === "en de" && !langs.folded && langs.pressed.join(" ") === "en>en de>de" && langs.end,
      "6c every language button on the header answers a press, the one the catalog brought included (" + JSON.stringify(langs) + ")");
    await q.close();
  } catch (x) { check(false, "the scenario stopped: " + String(x && x.message || x).split(String.fromCharCode(10))[0]); }
  /* 7. WHAT IS A'S STAYS WITH A, over a change to D and back. D holds no scenario and declares no token, and the shared file reaches a
     lead, so a card can be flagged. */
  const D = clone(B);
  D.id = "swap-delta";
  D.tags = D.tags.filter(x => x.kind !== "request");
  D.cards.forEach(c => { delete c.requests; delete c.variables; });
  const AV = clone(A);
  AV.variables = { list: [{ name: "SWAPWORD", rules: [{ when: [], write: { en: "Qalpha word", pl: "Qalpha word" } }] }] };
  const ownToA = async at => {
    const q = await page(at);
    await inPlace(q, load, [JSON.stringify(AV), "alpha.ec"]);
    const before = await q.evaluate(() => {
      const flags = JSON.stringify([{ card: cards[1].id, lang: "en", seen: flagWordsHash(findCard(cards[1].id), "en"), r: "00112233445566778899aabbccddeeff", note: "Qalpha note" }]);
      lsSet(eLayer() + "Flags", flags);
      pax.value = "Qalpha guest"; setIntentIdxs([1]); closeActiveTab();
      openFactsFor();
      return { scenarios: intentCount(), token: !!catalogVariable("SWAPWORD"), flags, closed: closedTabCount(), ns: eLayer() };
      function openFactsFor() {
        if (!factsPanelOpen()) toggleFactsPanel();
        document.getElementById("factsEditBtn").click();
        document.getElementById("factsEdit").value = "Qalpha draft";
      }
    });
    await inPlace(q, load, [JSON.stringify(D), "delta.ec"]);
    const over = await q.evaluate(ns => {
      const back = reopenClosedTab();
      const save = document.getElementById("factsSaveBtn"), standing = !!save && !save.hidden;
      if (standing) save.click();
      return { id: (storedCatalog() || {}).id, scenarios: intentCount(), token: !!catalogVariable("SWAPWORD"), flags: lsGet(ns + "Flags"), ends: lsGet(ns + "FlagEnds"),
        closed: closedTabCount(), back, standing, facts: typeof pack.facts === "string" ? pack.facts : null };
    }, before.ns);
    await inPlace(q, load, [JSON.stringify(AV), "alpha.ec"]);
    const home = await q.evaluate(() => {
      if (factsPanelOpen()) toggleFactsPanel();
      toggleFactsPanel();
      const ta = document.getElementById("factsEdit"), save = document.getElementById("factsSaveBtn");
      const draft = save && !save.hidden ? ta.value : null;
      const closed = closedTabCount(), back = reopenClosedTab();
      return { draft, closed, back, pax: pax.value, idx: intentIdxs.slice(), flag: cardFlag(cards[1].id) };
    });
    await inPlace(q, () => ejectCatalog());
    const empty = await q.evaluate(() => ({ loaded: !!storedCatalog(), token: !!catalogVariable("SWAPWORD") }));
    await q.close();
    return { before, over, home, empty };
  };
  const heldA = r => ({
    scenarios: r.before.scenarios > 1 && r.over.scenarios === 0,
    token: r.before.token && !r.over.token && !r.empty.loaded && !r.empty.token,
    draft: !r.over.standing && r.over.facts === null && r.home.draft === "Qalpha draft",
    flags: r.over.flags === r.before.flags && r.over.ends === null && !!r.home.flag && r.home.flag.state === "sent" && r.home.flag.note === "Qalpha note",
    closed: r.before.closed === 1 && r.over.closed === 0 && !r.over.back && r.home.closed === 1 && r.home.back && r.home.pax === "Qalpha guest" && r.home.idx.join() === "1",
  });
  try {
    const r = await ownToA(), h = heldA(r), say = ": " + JSON.stringify(r);
    check(r.over.id === "swap-delta" && h.scenarios, "7a a catalog with no scenarios, loaded over one that has them, has none" + (h.scenarios ? "" : say));
    check(h.token, "7b a token A declares is not one over a catalog that declares none, nor on the empty desk once A is ejected" + (h.token ? "" : say));
    check(h.draft, "7c a Quick facts edit begun over A is not saved into the next catalog, and is there when A is loaded again" + (h.draft ? "" : say));
    check(h.flags, "7d a flag and its note made over A are A's still, unanswered, over another catalog and back" + (h.flags ? "" : say));
    check(h.closed, "7e a conversation closed over A is not offered over another catalog, and comes back over A as it was" + (h.closed ? "" : say));
  } catch (x) { check(false, "the scenario stopped: " + String(x && x.message || x).split(String.fromCharCode(10))[0]); }

  /* 8. A NEWER EDITION with a scenario put first and one taken out: what was closed comes back on the scenarios it held. */
  const A2 = clone(A);
  A2.rev = (+A.rev || 1) + 1;
  {
    const asks = A2.tags.filter(x => x.kind === "request"), gone = asks[2].id, first = clone(asks[0]);
    first.id = "t-swap-first";
    A2.tags = [first].concat(A2.tags.filter(x => x.id !== gone));
    A2.cards.forEach(c => { if (Array.isArray(c.requests)) c.requests = c.requests.filter(x => x !== gone); });
  }
  const overEdition = async at => {
    const q = await page(at);
    await inPlace(q, load, fileArg(A));
    const was = await q.evaluate(() => {
      pax.value = "Qalpha guest"; setIntentIdxs([1, 2]);
      const ids = [intentIdAt(1), intentIdAt(2)];
      closeActiveTab();
      return ids;
    });
    await inPlace(q, load, [JSON.stringify(A2), "alpha.ec"]);
    const now = await q.evaluate(() => { const back = reopenClosedTab(); return { back, ids: intentIdxs.map(i => intentIdAt(i)), n: intentCount() }; });
    await q.close();
    return { was, now };
  };
  const editionHeld = r => r.now.back && r.now.ids.join() === r.was[0];
  try {
    const r = await overEdition();
    check(editionHeld(r), "8a a conversation closed before a newer edition comes back on the scenario it held, moved or not, and without the one the edition took out: " + JSON.stringify(r));
  } catch (x) { check(false, "the scenario stopped: " + String(x && x.message || x).split(String.fromCharCode(10))[0]); }

  /* 9. LOOSE REPLIES AND THE FILE THEY GO INTO. */
  const looseExport = async (at, own, host) => {
    const q = await page(at);
    await q.evaluate(own => { own.forEach(m => pack.custom.push(m)); savePack(); rebuildCards(); }, own);
    await q.evaluate(load, fileArg(A)); await sleep(500);
    await CH.onPage(q, Object.assign({ saveAs: "Mine.ec" }, host || {}));
    await inPlace(q, () => document.getElementById("eLooseExport").click());
    const r = await q.evaluate(own => {
      const text = window.__catalogHost.saved[0], flat = s => String(s || "").replace(/\s+/g, " ");
      let back = null, why = "";
      try { back = parseCatalogFile(text); } catch (e) { why = String(e && e.message || e); }
      return { written: window.__catalogHost.saved.length, why, loaded: (storedCatalog() || {}).id || null,
        inFile: !!back && own.every(m => { const b = back.cards.find(x => x.id === m.id); return !!b && flat(b.en) === flat(m.en) && flat(b.pl) === flat(m.pl); }),
        here: own.every(m => cards.some(x => x.id === m.id && x.en === m.en)), marked: lyGet("Exported") };
    }, own);
    await q.close();
    return r;
  };
  const UNEVEN = [{ id: "u:uneven1", c: "gen", t: "Qown steps", tPl: "Qown kroki", en: "One.\n\nTwo.\n\nThree.", pl: "Raz.", alt: 1, seq: 1 },
    { id: "u:uneven2", c: "gen", t: "Qown ways", tPl: "Qown sposoby", en: "Only way.", pl: "Tak.\n\nAlbo tak.", alt: 1 }];
  // A marker typed into a plain reply is refused by the importer, so this reply's file is one no desk opens.
  const UNREAD = [{ id: "u:unread", c: "gen", t: "Qown note", en: "Before.\n[step]\nAfter.", pl: "" }];
  const BRACKETS = [{ id: "u:br1", c: "gen", t: "Qown order", tPl: "Qown numer", en: "Before.\n[Order number]\nAfter.", pl: "Przed.\n[Numer]\nPo." },
    { id: "u:br2", c: "gen", t: "Qown asks", en: "One.\n[Order number]\n\n[Order number]\nTwo.", pl: "", alt: 1, seq: 1 }];
  const unevenHeld = r => r.written === 1 && !r.why && r.inFile && r.loaded === "swap-alpha";
  const unreadHeld = r => r.written === 1 && r.loaded === null && r.here && r.marked === null;
  try {
    const r = await looseExport(undefined, UNEVEN);
    check(unevenHeld(r), "9a replies whose languages hold different numbers of steps are exported into a file that opens with every word, and then the catalog loads: " + JSON.stringify(r));
    const u = await looseExport(undefined, UNREAD);
    check(unreadHeld(u) && !!u.why, "9b an exported file that does not open again loads nothing, and the replies stay, not counted as exported: " + JSON.stringify(u));
    const short = await looseExport(undefined, UNEVEN, { back: JSON.stringify(A) });
    check(unreadHeld(short), "9c nor does one that opens without those replies in it: " + JSON.stringify(short));
  } catch (x) { check(false, "the scenario stopped: " + String(x && x.message || x).split(String.fromCharCode(10))[0]); }
  /* Exported from the empty desk, read by the importer, loaded from that file, and looked at on the card. */
  const bracketTrip = async at => {
    const q = await page(at);
    await q.evaluate(own => { own.forEach(m => pack.custom.push(m)); savePack(); rebuildCards(); }, BRACKETS);
    await CH.onPage(q, { saveAs: "Mine.ec" });
    const out = await q.evaluate(async () => { const name = await exportCatalog(); return { name, text: window.__catalogHost.saved[0] }; });
    if (!out.name) { await q.close(); return { name: out.name }; }
    await inPlace(q, load, [out.text, "Mine.ec"]);
    const r = await q.evaluate(own => own.map(m => {
      const c = cards.find(x => x.id === m.id) || {}, el = document.querySelector('#list .card[data-id="' + m.id + '"]');
      return { same: c.en === m.en && (c.pl || "") === m.pl, shown: el ? el.innerText.split("\n").map(s => s.trim()).filter(s => s === "[Order number]").length : -1 };
    }), BRACKETS);
    const kept = await q.evaluate(() => pack.custom.length);
    await q.close();
    return { name: out.name, kept, r };
  };
  const bracketHeld = t => t.name === "Mine.ec" && t.kept === 0 && t.r.every(x => x.same) && t.r[0].shown === 1 && t.r[1].shown === 2;
  try {
    const t = await bracketTrip();
    check(bracketHeld(t), "9f a line in brackets, in a plain reply and inside a step, is exported, read back as typed and shown as typed: " + JSON.stringify(t));
  } catch (x) { check(false, "the scenario stopped: " + String(x && x.message || x).split(String.fromCharCode(10))[0]); }
  /* The same file with a marker mistyped in a step and a line in brackets in a plain reply: named in the offer, once, and loaded all the same. */
  const ASKED = JSON.parse(JSON.stringify(A)), [inStep, inPlain] = ASKED.cards;
  delete ASKED.hash;
  inStep.bodyShape = "steps"; inStep.title = { en: "Qasked steps" }; inStep.body = { en: "[step]\nOne.\n[stpe]\nTwo." };
  inPlain.bodyShape = "plain"; inPlain.title = { en: "Qasked plain" }; inPlain.body = { en: "Before.\n[Order number]" };
  const askedOffer = async at => {
    const q = await page(at);
    // Over a catalog in use: an empty desk takes a Library row's file without a question.
    await inPlace(q, load, fileArg(C));
    await q.evaluate(text => { window.E_HOST = Object.assign({}, window.E_HOST, { readCatalogFile: name => Promise.resolve({ name, text }) }); }, JSON.stringify(ASKED));
    await q.evaluate(() => loadCatalogFromFolder("alpha.ec", 1));
    await q.waitForFunction(() => !!document.getElementById("ecYes"), { timeout: 10000 });
    const said = await q.evaluate(() => [...document.querySelectorAll("#eCatalogOffer .ec-bracket")].map(p => p.textContent).join("|"));
    await inPlace(q, () => document.getElementById("ecYes").click());
    const loaded = await q.evaluate(() => (storedCatalog() || {}).id || null);
    await q.close();
    return { said, loaded };
  };
  const askedHeld = r => r.said.includes("Qasked steps") && r.said.includes("[stpe]") && !/Qasked plain|Order number|Other such/.test(r.said) && r.loaded === "swap-alpha";
  try {
    const r = await askedOffer();
    check(askedHeld(r), "9g a file whose reply of steps holds a line in brackets that is no marker names the reply and the line in its offer, says nothing of one in a plain reply, and loads: " + JSON.stringify(r));
  } catch (x) { check(false, "the scenario stopped: " + String(x && x.message || x).split(String.fromCharCode(10))[0]); }
  const loadedExport = async (at, own) => {
    const q = await page(at);
    await inPlace(q, load, fileArg(A));
    await q.evaluate(own => { own.forEach(m => pack.custom.push(Object.assign({}, m, { c: cards[0].c }))); savePack(); rebuildCards(); }, own);
    await CH.onPage(q, { saveAs: "Mine.ec" });
    const r = await q.evaluate(async own => {
      const name = await exportCatalog();
      return { name, written: window.__catalogHost.saved.length, said: document.getElementById("toast").textContent, here: own.every(m => cards.some(x => x.id === m.id && x.en === m.en)) };
    }, own);
    await q.close();
    return r;
  };
  const loadedHeld = r => r.written === 1 && r.name === null && !/Exported/.test(r.said) && /not every reply/.test(r.said) && r.here;
  try {
    const r = await loadedExport(undefined, UNREAD), good = await loadedExport(undefined, UNEVEN);
    check(loadedHeld(r) && good.name === "Mine.ec" && /^Exported Mine\.ec/.test(good.said), "9e with a catalog loaded an exported file that does not open again is not answered as exported, and one that does is: " + JSON.stringify([r, good]));
  } catch (x) { check(false, "the scenario stopped: " + String(x && x.message || x).split(String.fromCharCode(10))[0]); }
  const yesLetGo = async at => {
    const q = await page(at);
    // The Library row's Load of a file in the catalog folder, which the host reads.
    await q.evaluate(text => { window.E_HOST = Object.assign({}, window.E_HOST, { readCatalogFile: name => Promise.resolve({ name, text }) }); }, JSON.stringify(A));
    await q.evaluate(own => { own.forEach(m => pack.custom.push(m)); savePack(); rebuildCards(); }, UNEVEN);
    const offer = async () => {
      await q.evaluate(() => loadCatalogFromFolder("alpha.ec", 1));
      await sleep(500);
      await q.evaluate(() => { const y = document.getElementById("ecYes"); if (y) y.click(); });
      await sleep(500);
    };
    await offer();
    const asked = await q.evaluate(() => { const b = document.getElementById("eLoose");
      if (b) b.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); return !!b; });
    await sleep(300);
    const letGo = await q.evaluate(() => ({ loaded: !!storedCatalog(), yes: lsGet("eCatalogOk") }));
    await offer();
    await inPlace(q, () => document.getElementById("eLooseLoad").click());
    const taken = await q.evaluate(() => ({ loaded: (storedCatalog() || {}).id || null, yes: !!lsGet("eCatalogOk") }));
    await q.close();
    return { asked, letGo, taken };
  };
  const yesHeld = r => r.asked && !r.letGo.loaded && r.letGo.yes === null && r.taken.loaded === "swap-alpha" && r.taken.yes;
  try {
    const r = await yesLetGo();
    check(yesHeld(r), "9d a yes let go at the question over loose replies is not remembered as one, and a catalog that came in is: " + JSON.stringify(r));
  } catch (x) { check(false, "the scenario stopped: " + String(x && x.message || x).split(String.fromCharCode(10))[0]); }

  /* THE PLANTS: each line lifted turns its own claim red. */
  for (const [name, from, to, red] of [
    ["7a the live scenarios copied into a catalog that says it has none (catalog.js)", 'const noneListed = !!i && typeof i === "object";', "const noneListed = false;", async u => !heldA(await ownToA(u)).scenarios],
    ["7b the tokens left standing at a start (catalog-scope.js)", "setCatalogVariables(null);", "void 0;", async u => !heldA(await ownToA(u)).token],
    ["7c the open edit left standing over the next catalog (facts.js)", "if (!factsTyped || factsTyped.at === eLayer()", "if (true || factsTyped.at === eLayer()", async u => !heldA(await ownToA(u)).draft],
    ["7d flags judged in the layer in view (catalog-scope.js)", "settleFlags(c, catalogDocOf(c), layerNsOf(c));", "settleFlags(c, catalogDocOf(c));", async u => !heldA(await ownToA(u)).flags],
    ["9a a shorter language exported without its empty blocks (catalog-file.js)", "if (!o.alt) return o;", "return o;", async u => !unevenHeld(await looseExport(u, UNEVEN))],
    ["9b, 9c and 9e the file's word taken unread (catalog-file.js)", "if (!exportHolds(c, saved.back))", "if (false)", async u => !unreadHeld(await looseExport(u, UNREAD)) && !unreadHeld(await looseExport(u, UNEVEN, { back: JSON.stringify(A) })) && !loadedHeld(await loadedExport(u, UNREAD))],
    ["9f every line in brackets taken for a marker (catalog-v2.js)", "V2_MARKER_RE.test(s) === !!marks", "(V2_MARKER_RE.test(s) === !!marks || !!marks)", async u => !bracketHeld(await bracketTrip(u))],
    ["9g no line in brackets named in the offer (catalog-offer.js)", "if (m && m.alt) langs.forEach(", "if (false) langs.forEach(", async u => !askedHeld(await askedOffer(u))],
    ["9d the yes remembered before the catalog is in (catalog-file.js)", "if (looseUnexported()) {", "lsSet(E_CATALOG_KEY, String(opts && opts.sig)); if (looseUnexported()) {", async u => !yesHeld(await yesLetGo(u))],
    ["7e every catalog's closed conversations offered (tabs.js)", "e.at === eLayer()", "true", async u => !heldA(await ownToA(u)).closed],
  ]) {
    if (PLANTS_OFF) { console.log("  NOT RUN p " + name); continue; }
    try { const ok = await red(plantPage(from, to)); check(ok, "p " + name + " turns it red"); }
    catch (x) { check(false, "p " + name + ": " + String(x && x.message || x).split(String.fromCharCode(10))[0]); }
  }
  if (PLANTS_OFF) console.log("  NOT RUN p 8a the scenarios of a closed conversation read back by position (tabs.js)");
  else {
    try {
      const r = await overEdition(plantPage("tb.intentIdxs = tb.intentIdxs.map((id) => intentIdxOfId(id)).filter((i) => i >= 0);", "tb.intentIdxs = [1, 2];"));
      check(!editionHeld(r), "p 8a the scenarios of a closed conversation read back by position (tabs.js) turns it red");
    } catch (x) { check(false, "p 8a: " + String(x && x.message || x).split(String.fromCharCode(10))[0]); }
  }
  check(errs.length === 0, "no page errors" + (errs.length ? ": " + errs.slice(0, 4).join(" | ") : ""));
  console.log("\n" + (checks - fails) + "/" + checks + " checks passed in " + Math.round((Date.now() - t0) / 1000) + " s");
  console.log(fails ? "SWAP: " + fails + " FAILED" : "SWAP: ALL PASSED");
} catch (e) {
  console.log("  FAIL the run stopped: " + String(e && e.stack || e).split("\n").slice(0, 3).join(" | "));
  console.log("SUITE DID NOT COMPLETE");
  fails = 78;
} finally {
  for (const c of ctxs) { try { await c.close(); } catch (e) {} }
  if (browser) { try { await browser.close(); } catch (e) {} }
  E.removeLab(lab);
}
process.exit(fails === 78 ? 78 : E.exitOf(fails));
