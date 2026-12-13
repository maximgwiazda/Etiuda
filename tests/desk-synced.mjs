/* Sync across computers: what the store's sync put on the desk appears on an open page without a reload, and nothing the person is
 * typing is disturbed.
 *
 *   node tests/desk-synced.mjs
 *
 * Headless Chrome on the built engine page and the shipped sample, under a stand-in desk host that keeps the desk as the shell would
 * (deskRead, deskPatch) and tells the page what the sync put in place as the shell's storeSyncApply does (onDeskSynced, the patch
 * in text); node for the shell's half.
 *   ds1 a setting from another computer: the theme turns at once, the page is the same document, and its copy holds the value
 *   ds2 a card edit from another computer: the card on the list shows it, with no reload
 *   ds3 the search box holding typing keeps its focus, its text and its caret through a setting and an edit arriving
 *   ds4 an editor holding typing over the card that changed keeps the typing and says the card changed elsewhere
 *   ds5 a key the page still owes (its send unanswered) keeps the person's value, and the next send carries it
 *   ds6 Settings in front is drawn again with what arrived; while its name field holds typing it is not, until the field lets go
 *   ds7 the shell: storeSyncApply sends etiuda:desk-synced with the keys it patched, to the window, and only once the desk took them
 *   ds8 the shell keeps a removal another computer made, a version of the value null, as a file of its own
 *   ds13 a desk the host could not read: the page writes nothing anywhere and says so
 *   ds12 the catalog taken away behind the page: the desk starts again in place without it
 *   ds10 each send names, per key, the last tell its copy holds (the shell's half is desk-store-shell z2)
 *   ds11 the page sends the writes it owes, and waits for them, before a sign-in press that may seat another account over this desk
 *   ds14 an own intent selected, and an own intent before it deleted on another computer: the same intent stays selected (ds14c, the
 *        same deletion made here, its control)
 *   ds15 an edit made on another computer to a card this desk's edition lacks, with the card it was made against: shown at once as an
 *        own card, as the next start shows it
 *   ds16 a layer taken from another computer for a catalog never opened here: the export of own work carries it and Clear local
 *        changes takes it (ds16c, the layer once listed as opening its catalog lists it, its control)
 *   ds17 a layer the sync wrote into the desk while no page was open, for a catalog never opened here, never taken live: listed at
 *        boot, the export of own work carries it and Clear local changes takes it
 *   An edit from another computer to a card this edition lacks is kept here as an own card that never travels: the edit, its base and
 *   its star stay in the layer's Pack as they came, the own card lives under the layer's Kept, which no sync follows, and shows starred
 *   ds18 taken live (the page half of the R4 attack)
 * Plants: the page's take not shown (ds1 and ds2 red); a key the page owes taken over (ds5 red); the tells heard not recorded (ds10 red); the sign-in press before the writes owed (ds11 red); the screen in front not drawn
 * again (ds6 red); the selection not found again by id (ds14 red); the edit to a card this edition lacks not kept as an own card
 * (ds15 red); a layer taken not noted (ds16 red); the desk's
 * layers not noted at boot (ds17 red); a kept own card written into Pack (ds18 red); in a copy of shell/main.js, the tell taken out (ds7 red), the product's sha unchanged.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { shellText, fileOf } from "./shell-code.cjs";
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
const EXPECTED = 34;
const PLANTS_OFF = process.env.ETIUDA_PLANTS === "off";
const MAIN = path.join(E.ROOT, "shell", "main.js");
/* MAIN is hashed as the shell's code, main.js and the parts it requires (tests/shell-code.cjs). */
const sha = f => crypto.createHash("sha256").update(f === MAIN ? shellText(MAIN) : fs.readFileSync(f)).digest("hex");

const lab = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-desk-synced-"));
const PAGE = fs.readFileSync(E.ENGINE_PATH, "utf8");
fs.writeFileSync(path.join(lab, "etiuda.html"), PAGE);
const SEED_CATALOG = fs.readFileSync(path.join(E.ROOT, "shell", "sample-catalog.ec"), "utf8");
const urlOf = name => "file:///" + path.join(lab, name).replace(/\\/g, "/");
let browser = null;

/* The desk as the shell keeps it, across the page's own reloads (kept under a name outside the engine's key shape), every patch the
   page sends recorded, and `hold` leaving a send unanswered as a busy shell would. */
async function boot(name = "etiuda.html") {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 860, deviceScaleFactor: 1 });
  await page.evaluateOnNewDocument(() => {
    const K = "__deskStand";
    let desk = null;
    try { desk = JSON.parse(localStorage.getItem(K) || "null"); } catch (e) {}
    if (!desk) desk = { eTourDone_v3: "1", eTourInvite_v3: "1", eFirstSigninSeen: "1", eAgent: "Bench Agent", eNameAsked: "1", eTheme: "light", eUiLang: "en",
      eStill: "1", eRail: "1" };
    const put = () => { try { localStorage.setItem(K, JSON.stringify(desk)); } catch (e) {} };
    const patch = t => { const p = JSON.parse(t); Object.keys(p).forEach(k => { if (p[k] === null) delete desk[k]; else desk[k] = p[k]; }); put(); return p; };
    window.__desk = { sends: [], hold: false, tell: null, get: () => desk };
    window.E_HOST = {
      deskRead: () => JSON.stringify(desk),
      deskSave: t => { desk = JSON.parse(t); put(); return true; },
      deskWrite: t => { desk = JSON.parse(t); put(); return Promise.resolve(true); },
      deskPatch: (t, now, took) => {
        const p = patch(t);
        window.__desk.sends.push(p);
        if (window.__desk.tooks) window.__desk.tooks.push(String(took));
        if (now) return true;
        return window.__desk.hold ? new Promise(() => {}) : Promise.resolve(true);
      },
      onDeskSynced: fn => { window.__desk.tell = fn; },
    };
  });
  await seatPage(page);
  await E.seedCatalog(page, SEED_CATALOG);
  await page.goto(urlOf(name), { waitUntil: "load", timeout: 60000 });
  await page.waitForFunction(() => !!document.getElementById("ecYes") || document.querySelectorAll("#list .card").length > 0, { timeout: 30000 });
  if (await page.$("#ecYes")) {
    await page.click("#ecYes");
    await page.waitForNavigation({ waitUntil: "load", timeout: 15000 }).catch(() => null);
  }
  await page.waitForFunction(() => document.querySelectorAll("#list .card").length > 0 && !document.getElementById("ecYes")
    && !document.querySelector(".e-launch-veil"), { timeout: 30000 });
  await page.evaluate(() => { document.documentElement.classList.add("e-still"); window.__sameDocument = 1; });
  return page;
}

/* The sync's word to the page, as the shell sends it: the desk changed first, then the keys told. Waits two frames and a task. */
async function arrive(page, keys) {
  await page.evaluate(keys => {
    const d = window.__desk.get();
    Object.keys(keys).forEach(k => { if (keys[k] === null) delete d[k]; else d[k] = keys[k]; });
    if (window.__desk.tell) window.__desk.tell(JSON.stringify(keys));
  }, keys);
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 30)))));
}
/* The layer in view's Pack with one card's title overridden, as text, and that card's id. */
async function packWithTitle(page, title, index = 0) {
  return page.evaluate((title, index) => {
    const el = document.querySelectorAll("#list .card[data-id]")[index];
    const id = el.dataset.id, key = window.eLayer() + "Pack";
    let p = {};
    try { p = JSON.parse(window.lsGet(key) || "{}") || {}; } catch (e) {}
    if (!p.overrides || typeof p.overrides !== "object") p.overrides = {};
    p.overrides[id] = Object.assign({}, p.overrides[id] || {}, { t: title });
    return { id, key, text: JSON.stringify(p) };
  }, title, index);
}
const cardText = (page, id) => page.evaluate(id => {
  const el = document.querySelector('#list .card[data-id="' + CSS.escape(id) + '"]');
  return el ? el.textContent : null;
}, id);

/* The layer in view's Pack, changed by `fn` in the page, as text with its key. */
const packWith = (page, fn) => page.evaluate(src => {
  const key = window.eLayer() + "Pack";
  let p = {};
  try { p = JSON.parse(window.lsGet(key) || "{}") || {}; } catch (e) {}
  (0, eval)("(" + src + ")")(p);
  return { key, text: JSON.stringify(p) };
}, fn.toString());

/* ds14: three own intents arrive, the second is selected, the first is deleted on the other computer and the pack arrives again. The
   control (here): the first deleted on this desk (favourites.js shiftIntentIdxAfterRemoval). "" where the same intent stays selected. */
async function intentKept(here, name = "etiuda.html") {
  const page = await boot(name);
  try {
    const clause = await page.evaluate(() => window.intentFieldKey("clause", window.CONTENT_LANGS[0]));
    const three = await packWith(page, new Function("p", "p.intentCustom=[{id:'ui:first',\"" + clause + "\":'First own clause'},{id:'ui:second',\"" + clause
      + "\":'Second own clause'},{id:'ui:third',\"" + clause + "\":'Third own clause'}];"));
    await arrive(page, { [three.key]: three.text });
    const chosen = await page.evaluate(() => { window.intentIdxs = [window.intentIdxFromId("ui:second")]; return window.intentIdxs.map(i => window.intentIdAt(i)); });
    if (here) await page.evaluate(() => { window.removeIntent("ui:first"); });
    else {
      const two = await packWith(page, p => { p.intentCustom = p.intentCustom.filter(x => x.id !== "ui:first"); });
      await arrive(page, { [two.key]: two.text });
    }
    const after = await page.evaluate(() => window.intentIdxs.map(i => window.intentIdAt(i)));
    return chosen.join() === "ui:second" && after.join() === "ui:second" ? "" : JSON.stringify({ chosen, after });
  } finally { await page.close(); }
}

/* ds15: a pack arrives with an edit to a card this edition lacks, and the card it was made against (editBases, as pack.js keeps it).
   "" where it shows at once and after a start in place. */
async function departedShown(name = "etiuda.html") {
  const page = await boot(name);
  try {
    const p = await packWith(page, p => {
      const base = {};
      const m = window.BASE_M[0];
      Object.keys(m).forEach(k => { if (k.charAt(0) !== "_") base[k] = m[k]; });
      base.id = "gone-card-1";
      p.overrides = Object.assign({}, p.overrides, { "gone-card-1": { t: "Edited on the other computer" } });
      p.editBases = Object.assign({}, p.editBases, { "gone-card-1": base });
    });
    await arrive(page, { [p.key]: p.text });
    const shown = () => page.evaluate(() => [...document.querySelectorAll("#list .card")].some(c => c.textContent.indexOf("Edited on the other computer") >= 0));
    const live = await shown();
    await page.evaluate(() => window.restartDesk());
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => setTimeout(r, 30))));
    const afterStart = await shown();
    return live && afterStart ? "" : JSON.stringify({ shownAtOnce: live, shownAfterAStart: afterStart });
  } finally { await page.close(); }
}

/* ds16: the other computer's layer for a catalog this desk never opened arrives; then the export of own work, and Clear local changes.
   The control (listed): the same layer once listed, as opening its catalog lists it. "" where both reach it. Each scene names a
   catalog of its own: the stand-in desk outlives the page, so a layer an earlier scene listed would hold a later one green. */
let unopenedSeen = 0;
async function unopenedReached(listed, name = "etiuda.html") {
  const page = await boot(name);
  try {
    const ns = await page.evaluate(n => window.eNsFor("a-catalog-never-opened-here-" + n), ++unopenedSeen);
    const text = JSON.stringify({ overrides: { c9: { t: "An edit made elsewhere" } }, custom: [{ id: "u:elsewhere", t: "An own card made elsewhere", cat: "info" }] });
    await arrive(page, { [ns + "Pack"]: text });
    if (listed) await page.evaluate(ns => { window.lsSet("eLayers", JSON.stringify(window.eLayers().concat([ns]))); }, ns);
    const r = await page.evaluate(ns => {
      const listed = window.eLayers().indexOf(ns) >= 0;
      let exported = null;
      try { exported = window.ownWorkFiles().some(f => JSON.stringify(f).indexOf("An own card made elsewhere") >= 0); } catch (e) { exported = "threw " + e.message; }
      window.clearLocalMemory();
      let p = null;
      try { p = JSON.parse(window.lsGet(ns + "Pack") || "null"); } catch (e) {}
      const cleared = !p || (!(p.overrides && Object.keys(p.overrides).length) && !(Array.isArray(p.custom) && p.custom.length));
      return { listed, exported, cleared };
    }, ns);
    return r.exported === true && r.cleared === true ? "" : JSON.stringify(r);
  } finally { await page.close(); }
}

/* ds17: the other computer's layer for a catalog this desk never opened, put in the desk while no page was open, and the page started
   on it: listed, the export of own work carries it, Clear local changes takes it. "" where all three hold. */
async function bootLayerReached(name = "etiuda.html") {
  const page = await boot(name);
  try {
    const ns = await page.evaluate(n => window.eNsFor("a-catalog-never-opened-here-" + n), ++unopenedSeen);
    const text = JSON.stringify({ overrides: { c9: { t: "An edit made elsewhere" } }, custom: [{ id: "u:elsewhere", t: "An own card made elsewhere", cat: "info" }] });
    await page.evaluate((ns, text) => { const d = window.__desk.get(); d[ns + "Pack"] = text; localStorage.setItem("__deskStand", JSON.stringify(d)); }, ns, text);
    await page.reload({ waitUntil: "load", timeout: 60000 });
    await page.waitForFunction(() => document.querySelectorAll("#list .card").length > 0 && !document.querySelector(".e-launch-veil"), { timeout: 30000 });
    const r = await page.evaluate(ns => {
      const listed = window.eLayers().indexOf(ns) >= 0;
      let exported = null;
      try { exported = window.ownWorkFiles().some(f => JSON.stringify(f).indexOf("An own card made elsewhere") >= 0); } catch (e) { exported = "threw " + e.message; }
      window.clearLocalMemory();
      let p = null;
      try { p = JSON.parse(window.lsGet(ns + "Pack") || "null"); } catch (e) {}
      const cleared = !p || (!(p.overrides && Object.keys(p.overrides).length) && !(Array.isArray(p.custom) && p.custom.length));
      return { listed, exported, cleared };
    }, ns);
    return r.listed === true && r.exported === true && r.cleared === true ? "" : JSON.stringify(r);
  } finally { await page.close(); }
}

/* ds18 to ds22: a card edited on another computer that this edition lacks. Each scene names cards of its own, as ds16 does. */
let goneSeen = 0;
const goneId = what => "gone-" + what + "-" + (++goneSeen);
const SEED = JSON.parse(SEED_CATALOG);
const editionText = cards => JSON.stringify(Object.assign({}, SEED, { cards }));
/* The layer in view's Pack with `id` edited to `title`, its base (the card itself where this edition has it, else a copy of the first
   card under that id) and a star on it, as text with its key. */
const packEditing = (page, id, title) => page.evaluate((id, title) => {
  const key = window.eLayer() + "Pack";
  let p = {};
  try { p = JSON.parse(window.lsGet(key) || "{}") || {}; } catch (e) {}
  const base = {}, m = window.BASE_M.find(x => x.id === id) || window.BASE_M[0];
  Object.keys(m).forEach(k => { if (k.charAt(0) !== "_") base[k] = m[k]; });
  base.id = id;
  p.overrides = Object.assign({}, p.overrides, { [id]: { t: title } });
  p.editBases = Object.assign({}, p.editBases, { [id]: base });
  p.favourites = (p.favourites || []).filter(x => x !== id).concat([id]);
  return { key, text: JSON.stringify(p) };
}, id, title);
/* What the page left on the desk for `id`, and what it lists. */
const deskFor = (page, key, id, title) => page.evaluate((key, id, title) => {
  const d = window.__desk.get(), ns = key.slice(0, -4);
  let p = {}, k = {};
  try { p = JSON.parse(d[key] || "{}") || {}; } catch (e) {}
  try { k = JSON.parse(d[ns + "Kept"] || "{}") || {}; } catch (e) {}
  const o = (p.overrides || {})[id];
  return { edit: o ? o.t : null, base: !!(p.editBases || {})[id], star: (p.favourites || []).indexOf(id) > -1,
    ownInPack: (p.custom || []).some(c => c && (c.id === id || c.t === title)), kept: (k.cards || []).some(c => c && c.id === id),
    gone: (k.gone || []).indexOf(id) > -1, listed: [...document.querySelectorAll("#list .card")].filter(c => c.textContent.indexOf(title) >= 0).length,
    starredOwn: (window.cards || []).some(c => c && c.id === id && c._custom) && (window.pack.favourites || []).indexOf(id) > -1 };
}, key, id, title);
const keptHere = (r, title) => r.edit === title && r.base && r.star && !r.ownInPack && r.kept && r.listed === 1 && r.starredOwn;
const settled = page => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 200)))));
/* An edition of the shipped sample put down in place, as a load of its file does. */
const putEdition = async (page, cards) => {
  await page.evaluate(text => { window.activateCatalog(window.parseCatalogFile(text), { from: window.catalogFileName() }); }, editionText(cards));
  await settled(page);
};

async function keptLive(name = "etiuda.html") {
  const page = await boot(name);
  try {
    const id = goneId("live"), title = "Edited on A " + id;
    const p = await packEditing(page, id, title);
    await arrive(page, { [p.key]: p.text });
    await settled(page);
    const r = await deskFor(page, p.key, id, title);
    return keptHere(r, title) ? "" : JSON.stringify(r);
  } finally { await page.close(); }
}
async function keptAtStart(name = "etiuda.html") {
  const page = await boot(name);
  try {
    const id = goneId("start"), title = "Edited elsewhere " + id;
    const p = await packEditing(page, id, title);
    await page.evaluate((k, t) => { const d = window.__desk.get(); d[k] = t; localStorage.setItem("__deskStand", JSON.stringify(d)); }, p.key, p.text);
    await page.reload({ waitUntil: "load", timeout: 60000 });
    await page.waitForFunction(() => document.querySelectorAll("#list .card").length > 0 && !document.querySelector(".e-launch-veil"), { timeout: 30000 });
    await settled(page);
    const r = await deskFor(page, p.key, id, title);
    return keptHere(r, title) ? "" : JSON.stringify(r);
  } finally { await page.close(); }
}
/* ds20 and ds21 put down an edition lacking two of the sample's cards, and put the sample back before they close. */
async function keptAtLoad(name = "etiuda.html") {
  const page = await boot(name);
  try {
    const n = ++goneSeen, z = SEED.cards[200 + 2 * (n % 20)].id, w = SEED.cards[201 + 2 * (n % 20)].id, title = "Edited before the load " + n;
    const p = await packEditing(page, z, title);
    const starred = JSON.parse(p.text);
    starred.favourites = starred.favourites.concat([w]);
    await arrive(page, { [p.key]: JSON.stringify(starred) });
    await putEdition(page, SEED.cards.filter(c => c.id !== z && c.id !== w));
    const r = await deskFor(page, p.key, z, title);
    r.otherStar = await page.evaluate((key, w) => { try { return JSON.parse(window.__desk.get()[key]).favourites.indexOf(w) > -1; } catch (e) { return false; } }, p.key, w);
    await putEdition(page, SEED.cards);
    return keptHere(r, title) && r.otherStar ? "" : JSON.stringify(r);
  } finally { await page.close(); }
}
async function keptFolds(name = "etiuda.html") {
  const page = await boot(name);
  try {
    const n = ++goneSeen, z = SEED.cards[202 + 2 * (n % 20)].id, title = "Edited before the fold " + n, mine = "Changed here " + n;
    const p = await packEditing(page, z, title);
    await arrive(page, { [p.key]: p.text });
    await putEdition(page, SEED.cards.filter(c => c.id !== z));
    await page.evaluate((z, mine) => { const m = (window.pack.custom || []).find(c => c && c.id === z); if (m) { m.t = mine; window.savePack(); window.rebuildCards(); } }, z, mine);
    await putEdition(page, SEED.cards);
    const r = await deskFor(page, p.key, z, mine);
    r.cardsOfId = await page.evaluate(z => (window.cards || []).filter(c => c && c.id === z).length, z);
    const ok = r.edit === mine && !r.kept && !r.ownInPack && r.listed === 1 && r.cardsOfId === 1;
    return ok ? "" : JSON.stringify(r);
  } finally { await page.close(); }
}
async function keptDeleted(name = "etiuda.html") {
  const page = await boot(name);
  try {
    const id = goneId("delete"), title = "Edited and deleted " + id;
    const p = await packEditing(page, id, title);
    await arrive(page, { [p.key]: p.text });
    await settled(page);
    const before = await deskFor(page, p.key, id, title);
    await page.evaluate(id => { window.removeCard(id); }, id);
    await settled(page);
    const r = await deskFor(page, p.key, id, title);
    await page.evaluate(() => window.restartDesk());
    await settled(page);
    r.afterStart = (await deskFor(page, p.key, id, title)).listed;
    const ok = before.listed === 1 && r.edit === title && r.base && r.star && r.gone && !r.kept && r.listed === 0 && r.afterStart === 0;
    return ok ? "" : JSON.stringify({ before: before.listed, r });
  } finally { await page.close(); }
}

/* ds1 and ds2 on one page; "" where both held, else what went wrong. */
async function settingAndEdit(name) {
  const page = await boot(name);
  try {
    const was = await page.evaluate(() => document.documentElement.dataset.theme);
    await arrive(page, { eTheme: was === "dark" ? "light" : "dark" });
    const one = await page.evaluate(() => ({ theme: document.documentElement.dataset.theme, same: window.__sameDocument === 1,
      copy: window.lsGet("eTheme") }));
    const want = was === "dark" ? "light" : "dark";
    const r = { ds1: "", ds2: "" };
    if (one.theme !== want || !one.same || one.copy !== want) r.ds1 = JSON.stringify({ was, one });
    const p = await packWithTitle(page, "Synced from the other computer");
    await arrive(page, { [p.key]: p.text });
    const text = await cardText(page, p.id), same = await page.evaluate(() => window.__sameDocument === 1);
    if (!same || !text || text.indexOf("Synced from the other computer") < 0) r.ds2 = JSON.stringify({ same, text: text && text.slice(0, 80) });
    return r;
  } finally { await page.close(); }
}

/* ds5: the person's own press, its send unanswered, then the other computer's value for the same key. */
async function owedKept(name) {
  const page = await boot(name);
  try {
    await page.evaluate(() => { window.__desk.hold = true; });
    const was = await page.evaluate(() => document.documentElement.dataset.theme);
    await page.click("#theme");
    await sleep(60);
    const mine = await page.evaluate(() => document.documentElement.dataset.theme);
    await arrive(page, { eTheme: was });
    const after = await page.evaluate(() => ({ theme: document.documentElement.dataset.theme, copy: window.lsGet("eTheme") }));
    await page.evaluate(() => { window.__desk.hold = false; window.__desk.sends.length = 0; });
    await page.evaluate(() => { document.dispatchEvent(new Event("visibilitychange")); window.dispatchEvent(new Event("pagehide")); });
    await sleep(60);
    const sent = await page.evaluate(() => window.__desk.sends.filter(s => "eTheme" in s).map(s => s.eTheme));
    if (mine === was || after.theme !== mine || after.copy !== mine || sent.indexOf(mine) < 0) return JSON.stringify({ was, mine, after, sent });
    return "";
  } finally { await page.close(); }
}

/* ds12: the catalog itself taken away behind the page (Start from my account): the desk starts again in place without it, the same
   document, an Undo of an act before it gone as a desk started again leaves it (restart.js), the list drawn again from what remains. */
async function catalogGone(name) {
  const page = await boot(name);
  try {
    const had = await page.evaluate(() => { const c = document.querySelector("#list .card"); if (c) c.dataset.ds12 = "1"; const u = document.createElement("div"); u.id = "eUndo"; document.body.appendChild(u); return document.querySelectorAll("#list .card").length; });
    await page.evaluate(() => { window.__desk.hold = false; });
    await arrive(page, { eCatalog: null });
    await sleep(150);
    const after = await page.evaluate(() => ({ undo: !!document.getElementById("eUndo"), same: window.__sameDocument === 1, copy: window.lsGet("eCatalog") }));
    if (!had || after.undo || !after.same || after.copy !== null) return JSON.stringify({ had, after });
    return "";
  } finally { await page.close(); }
}

/* ds13: a host whose desk could not be read (deskRead throws): the page writes nothing, neither to the host nor to the browser's own
   storage, and says the session is not being saved. */
async function deskUnread(name) {
  const page = await browser.newPage();
  try {
    await page.evaluateOnNewDocument(() => {
      window.__unread = { sends: 0 };
      window.E_HOST = {
        deskRead: () => { throw new Error("the desk file could not be read"); },
        deskSave: () => { window.__unread.sends++; return true; },
        deskWrite: () => { window.__unread.sends++; return Promise.resolve(true); },
        deskPatch: () => { window.__unread.sends++; return Promise.resolve(true); },
        onDeskSynced: () => {},
      };
    });
    await seatPage(page);
    await E.seedCatalog(page, SEED_CATALOG);
  await page.goto(urlOf(name), { waitUntil: "load", timeout: 60000 });
    await sleep(1500);
    const r = await page.evaluate(() => {
      const set = window.lsSet("eTheme", "dark");
      return { set, kept: Object.keys(localStorage).filter(k => /^e(?:[A-Z]|[0-9a-z]+~)/.test(k)), sends: window.__unread.sends, trouble: !!window.eSaveTrouble() };
    });
    if (r.set !== false || r.kept.length || r.sends || !r.trouble) return JSON.stringify(r);
    return "";
  } finally { await page.close(); }
}

/* ds6: Settings in front. */
async function screenDrawn(name) {
  const page = await boot(name);
  try {
    await page.evaluate(() => window.openSettings());
    await page.waitForFunction(() => !!document.getElementById("setBody"), { timeout: 10000 });
    const mark = () => page.evaluate(() => { document.getElementById("setBody").dataset.synced = "before"; });
    const marked = () => page.evaluate(() => { const b = document.getElementById("setBody"); return !!b && b.dataset.synced === "before"; });
    await mark();
    await arrive(page, { eGlassOff: "1" });
    const drawn = !(await marked());
    const hasName = await page.evaluate(() => !!document.getElementById("setAgentName"));
    if (!hasName) return JSON.stringify({ drawn, why: "no name field" });
    await mark();
    await page.focus("#setAgentName");
    await page.evaluate(() => { const f = document.getElementById("setAgentName"); f.setSelectionRange(f.value.length, f.value.length); });
    await page.keyboard.type(" Typed");
    await arrive(page, { eNoteHover: "0" });
    const typing = await page.evaluate(() => {
      const f = document.getElementById("setAgentName");
      return { kept: document.getElementById("setBody").dataset.synced === "before", focus: document.activeElement === f, value: f.value };
    });
    await page.evaluate(() => document.getElementById("setAgentName").blur());
    await sleep(80);
    const after = !(await marked());
    if (!drawn || !typing.kept || !typing.focus || typing.value !== "Bench Agent Typed" || !after) return JSON.stringify({ drawn, typing, after });
    return "";
  } finally { await page.close(); }
}

/* ds10: each send names the last tell the page heard; a tell arriving while that key is owed is not taken and the send after it names
   the one before. */
async function tookSent(name) {
  const page = await boot(name);
  try {
    await page.evaluate(() => { window.__desk.tell(JSON.stringify({ eNoteHover: "0" }), 5); });
    await page.evaluate(() => { window.__desk.sends.length = 0; window.__desk.tooks = []; window.lsSet("eNoteHover", "1"); });
    await sleep(60);
    const first = await page.evaluate(() => window.__desk.tooks.slice());
    await page.evaluate(() => { window.__desk.hold = true; window.lsSet("eNoteHover", "0"); });
    await sleep(60);
    await page.evaluate(() => { window.__desk.tell(JSON.stringify({ eNoteHover: "1" }), 6); });
    const kept = await page.evaluate(() => window.lsGet("eNoteHover"));
    await page.evaluate(() => { window.__desk.hold = false; window.__desk.tooks = []; document.dispatchEvent(new Event("visibilitychange")); window.dispatchEvent(new Event("pagehide")); });
    await sleep(60);
    const second = await page.evaluate(() => window.__desk.tooks.slice());
    const named = l => l.length > 0 && l.every(t => { try { return JSON.parse(t).eNoteHover === 5; } catch (e) { return false; } });
    if (!named(first) || kept !== "0" || !named(second)) return JSON.stringify({ first, kept, second });
    return "";
  } finally { await page.close(); }
}

/* ds11: the page sends every write it owes, waiting for the disk (storage.js eDeskFlush), before the press that signs in, so that where another
   account is seated over this desk and its content is set aside by itself, those writes are set aside too: signin.js signinStart lifted
   into a sandbox over stand-ins. */
const SIGNIN = path.join(E.ROOT, "src", "modules", "signin.js");
function flushedFirst(text) {
  const at = text.indexOf("function signinStart(");
  if (at < 0) return "no signinStart";
  let i = text.indexOf("{", at), depth = 0;
  for (; i < text.length; i++) { if (text[i] === "{") depth++; else if (text[i] === "}" && --depth === 0) break; }
  const order = [], ctx = { order, Promise, String };
  vm.createContext(ctx);
  vm.runInContext("let signinChoosing = true, signinTried = \"\";\nfunction eDeskFlush(){ order.push('flushed'); }\nfunction signinCall(){ order.push('press'); return Promise.resolve(null); }\nfunction signinChanged(){}\n"
    + text.slice(at, i + 1) + "\nsigninStart('microsoft');", ctx);
  return order.join() === "flushed,press" ? "" : JSON.stringify(order);
}

async function main() {
  browser = await puppeteer.launch({ executablePath: E.browserPath("chrome"), headless: true, args: ["--hide-scrollbars"], protocolTimeout: 120000 });

  const se = await settingAndEdit("etiuda.html");
  check(!se.ds1, "ds1 a setting from another computer: the theme turns at once on the same document, and the page's copy holds it", se.ds1 || undefined);
  check(!se.ds2, "ds2 a card edit from another computer shows on the card in the list, with no reload", se.ds2 || undefined);

  /* ds3: the search box holding typing. */
  {
    const page = await boot();
    let r = "";
    try {
      await page.focus("#intent");
      await page.keyboard.type("zq");
      const before = await page.evaluate(() => { const f = document.getElementById("intent"); return { v: f.value, s: f.selectionStart }; });
      const p = await packWithTitle(page, "Another synced title");
      const was = await page.evaluate(() => document.documentElement.dataset.theme);
      await arrive(page, { eTheme: was === "dark" ? "light" : "dark", [p.key]: p.text });
      const after = await page.evaluate(() => { const f = document.getElementById("intent");
        return { v: f.value, s: f.selectionStart, focus: document.activeElement === f, theme: document.documentElement.dataset.theme }; });
      if (after.v !== before.v || after.s !== before.s || !after.focus || after.theme === was) r = JSON.stringify({ before, after });
    } finally { await page.close(); }
    check(!r, "ds3 the search box holding typing keeps its focus, text and caret while a setting and an edit arrive", r || undefined);
  }

  /* ds4: an editor holding typing over the card that changes. */
  {
    const page = await boot();
    let r = "";
    try {
      const id = await page.evaluate(() => document.querySelectorAll("#list .card[data-id]")[1].dataset.id);
      await page.evaluate(id => window.openCardEditor(id), id);
      await page.waitForFunction(() => { const m = document.getElementById("modal"); return m && !m.hidden && m.querySelector("input[type=text], input:not([type]), textarea"); }, { timeout: 10000 });
      const field = await page.evaluate(id => {
        const t = (window.cards || []).find(c => c.id === id);
        const fs = [...document.querySelectorAll("#modal input[type=text], #modal input:not([type]), #modal textarea")];
        const f = fs.find(x => t && x.value === t.t) || fs[0];
        f.setAttribute("data-synced-field", "1");
        return { title: t && t.t, value: f.value };
      }, id);
      await page.focus("[data-synced-field]");
      await page.evaluate(() => { const f = document.querySelector("[data-synced-field]"); f.setSelectionRange(f.value.length, f.value.length); });
      await page.keyboard.type(" and mine");
      const typed = await page.evaluate(() => document.querySelector("[data-synced-field]").value);
      const p = await page.evaluate((id) => {
        const key = window.eLayer() + "Pack";
        let o = {};
        try { o = JSON.parse(window.lsGet(key) || "{}") || {}; } catch (e) {}
        if (!o.overrides || typeof o.overrides !== "object") o.overrides = {};
        o.overrides[id] = Object.assign({}, o.overrides[id] || {}, { t: "Changed on the other computer" });
        return { key, text: JSON.stringify(o) };
      }, id);
      await arrive(page, { [p.key]: p.text });
      await sleep(120);
      const after = await page.evaluate(() => {
        const f = document.querySelector("#modal [data-synced-field]") || [...document.querySelectorAll("#modal input, #modal textarea")].find(x => / and mine$/.test(x.value));
        return { value: f ? f.value : null, line: (document.getElementById("modal").textContent || "").indexOf("This card changed elsewhere while it was open.") >= 0 };
      });
      if (after.value !== typed || !after.line) r = JSON.stringify({ field, typed, after });
    } finally { await page.close(); }
    check(!r, "ds4 an editor holding typing over the card that changed keeps the typing and says the card changed elsewhere", r || undefined);
  }

  const ds5 = await owedKept("etiuda.html");
  check(!ds5, "ds5 a key whose send is unanswered keeps the person's value over the other computer's, and the next send carries it", ds5 || undefined);

  const ds12 = await catalogGone("etiuda.html");
  check(!ds12, "ds12 the catalog taken away behind the page: the desk starts again in place without it, its list drawn again", ds12 || undefined);

  const ds13 = await deskUnread("etiuda.html");
  check(!ds13, "ds13 a desk the host could not read: nothing written to the host or the browser's storage, the session said unsaved", ds13 || undefined);

  const ds14 = await intentKept(false);
  check(!ds14, "ds14 an own intent selected, an own intent before it deleted on another computer: the same intent stays selected", ds14 || undefined);
  const ds14c = await intentKept(true);
  check(!ds14c, "ds14c the control: the same deletion made on this desk keeps the same intent selected", ds14c || undefined);

  const ds15 = await departedShown();
  check(!ds15, "ds15 an edit from another computer to a card this edition lacks, with its base: shown at once as an own card, as the next start shows it", ds15 || undefined);

  const ds16 = await unopenedReached(false);
  check(!ds16, "ds16 a layer taken for a catalog never opened here: the export of own work carries it and Clear local changes takes it", ds16 || undefined);
  const ds16c = await unopenedReached(true);
  check(!ds16c, "ds16c the control: that layer listed as opening its catalog lists it is exported and cleared", ds16c || undefined);

  const ds17 = await bootLayerReached();
  check(!ds17, "ds17 a layer put in the desk while no page was open, for a catalog never opened here: listed at boot, exported and cleared", ds17 || undefined);

  const ds18 = await keptLive();
  check(!ds18, "ds18 an edit taken live to a card this edition lacks: kept here as an own card, starred, while the edit, its base and star stay in Pack", ds18 || undefined);

  const ds6 = await screenDrawn("etiuda.html");
  check(!ds6, "ds6 Settings in front is drawn again with what arrived, not while its name field holds typing, and once the field lets go", ds6 || undefined);

  const ds10 = await tookSent("etiuda.html");
  check(!ds10, "ds10 each send names the last tell the page heard for that key, and one arriving while the key is owed is not taken nor named", ds10 || undefined);

  const ds11 = flushedFirst(fs.readFileSync(SIGNIN, "utf8"));
  check(!ds11, "ds11 a write the page owes is sent and waited for before the press that signs in", ds11 || undefined);

  /* ds7: the shell's half, storeSyncApply and the tell, lifted from shell/main.js into a sandbox. */
  const shellTells = (text) => {
    const slice = name => {
      const own = fileOf(text, "function " + name + "(");
      const at = own.indexOf("function " + name + "(");
      if (at < 0) throw new Error("no " + name);
      let i = own.indexOf("{", at), depth = 0;
      for (; i < own.length; i++) { if (own[i] === "{") depth++; else if (own[i] === "}" && --depth === 0) break; }
      return own.slice(at, i + 1);
    };
    const sent = [], patched = [], written = [], answers = [];
    const ctx = { sent, patched, written, answers, theWindow: { isDestroyed: () => false, webContents: { send: (ch, v) => sent.push([ch, v]) } }, JSON,
      Object, refuse: false };
    vm.createContext(ctx);
    vm.runInContext("function deskBridge() { return { tell: () => 1 }; } function storeSyncTaken() { return {}; }\n" + slice("deskSyncedTell") + "\n" + slice("storeSyncApply") + "\n"
      + "function patchDesk(t){ patched.push(t); return !refuse; }\nfunction storeSyncFile(n){ return n !== 'b.ec'; }\nfunction storeSyncDir(...rest){ return rest.join('/'); }\n"
      + "const fs={ mkdirSync(){} }; function writeReplacing(p, t){ written.push([p, t]); }\n"
      + "const console={ error(l){ written.push(['error', l]); } };\n"
      + "answers.push(storeSyncApply({ 'k:eTheme': 'dark', 'k:eabc~Pack': '{}', 'f:a.ec': 'x' }, []));\n"
      + "refuse = true; answers.push(storeSyncApply({ 'k:eUiLang': 'pl' }, []));\nanswers.push(storeSyncApply({ 'f:b.ec': 'y' }, []));\n"
      + "storeSyncApply({}, [{ item: 'k:eabc~Pack#hidden[]c5', by: 'k-0123456789abcdef', t: 7, h: null, value: null }]);", ctx);
    return { sent, patched, written, answers };
  };
  {
    let r = "";
    try {
      const { sent, patched } = shellTells(shellText(MAIN));
      const ok = sent.length === 1 && sent[0][0] === "etiuda:desk-synced" && sent[0][1] === JSON.stringify({ eTheme: "dark", "eabc~Pack": "{}" })
        && patched.length === 2;
      if (!ok) r = JSON.stringify({ sent, patched });
    } catch (e) { r = e.message; }
    check(!r, "ds7 the shell tells the window the keys the sync patched, once the desk took them, and nothing for a catalog file alone", r || undefined);
  }
  {
    let r = "";
    try {
      const { written } = shellTells(shellText(MAIN));
      const w = written[0];
      if (written.length !== 1 || w[0] !== "kept/k-0123456789abcdef-7-removed.txt" || JSON.parse(w[1]).value !== null) r = JSON.stringify(written);
    } catch (e) { r = e.message; }
    check(!r, "ds8 the shell keeps a removal another computer made as a version of the value null, in a file of its own", r || undefined);
  }
  /* ds9: what the desk refused (a patch) or could not write (a catalog file) is answered to the sync, which then takes none of it as taken
     (tests/desk-sync.mjs G5a holds the sync's half). */
  const answeredOk = a => JSON.stringify(a) === JSON.stringify([[], ["k:eUiLang"], ["f:b.ec"]]);
  {
    let r = "";
    try { const { answers } = shellTells(shellText(MAIN)); if (!answeredOk(answers)) r = JSON.stringify(answers); } catch (e) { r = e.message; }
    check(!r, "ds9 the shell answers the sync the items it could not put in place: a patch the desk refused, a catalog file not written", r || undefined);
  }

  /* The plants. */
  const pagePlant = async (tag, from, to, run, red, line) => {
    if (PLANTS_OFF) { skip(line); return; }
    const n = PAGE.split(from).length - 1;
    let detail = "the plant's anchor is there " + n + " times", ok = false;
    if (n === 1) {
      const file = "planted-" + tag + ".html";
      fs.writeFileSync(path.join(lab, file), PAGE.split(from).join(to));
      const r = await run(file);
      ok = red(r);
      detail = ok ? "red" : "still held: " + JSON.stringify(r);
    }
    check(ok, line, ok ? undefined : detail);
  };
  await pagePlant("shown", "hooks.takeSyncedDesk(keys);", "void keys;", settingAndEdit, r => !!r.ds1 && !!r.ds2,
    "p ds1 ds2 the page's take not shown turns ds1 and ds2 red");
  await pagePlant("owed", '|| eDeskOwed.has(k) || eDeskCarried.has(k)) return;', ") return;", owedKept, r => !!r,
    "p ds5 a key the page owes taken over turns ds5 red");
  await pagePlant("behind", "if (told) eDeskSeen = n;", "void n;", tookSent, r => !!r,
    "p ds10 the tells heard not recorded turns ds10 red");
  {
    const line = "p ds11 the flush taken out of a copy of src/modules/signin.js turns ds11 red, and the product file is never written";
    if (PLANTS_OFF) skip(line);
    else {
      const before = sha(SIGNIN), text = fs.readFileSync(SIGNIN, "utf8"), from = "  try{ eDeskFlush(); }catch(e){} /* plant:start-flush */\n";
      const red = text.split(from).length === 2 && !!flushedFirst(text.split(from).join(""));
      check(red && sha(SIGNIN) === before, line, red ? undefined : "still held, or the anchor is absent");
    }
  }
  await pagePlant("catalog", "    if (keys.indexOf(E_CATALOG_STORE) > -1) {\n      restartDesk();\n      return;\n    }\n", "", catalogGone, r => !!r,
    "p ds12 the desk not started again when its catalog is taken away turns ds12 red");
  await pagePlant("unread", "      return { map: /* @__PURE__ */ Object.create(null), save: h.deskSave, write: null, patch: null, host: h, unread: true };", "      return null;", deskUnread, r => !!r,
    "p ds13 a desk not read taken as no host turns ds13 red");
  await pagePlant("intents", "setIntentIdxs(back(sel));", "void sel;", name => intentKept(false, name), r => !!r,
    "p ds14 the selection not found again by id when another computer's pack arrives turns ds14 red");
  await pagePlant("rescue", "const kept = rescueEdits(alive, (id, l) => l, {});", "const kept = 0;", departedShown, r => !!r,
    "p ds15 the edit to a card this edition lacks not kept when another computer's pack arrives turns ds15 red");
  await pagePlant("noted", "taken.forEach(noteLayerOf);", "void taken;", name => unopenedReached(false, name), r => !!r,
    "p ds16 a layer taken from another computer not noted turns ds16 red");
  await pagePlant("boot-noted", "Object.keys(E_DESK.map).forEach(noteLayerOf);", "void 0;", bootLayerReached, r => !!r,
    "p ds17 the desk's layers not noted at boot turns ds17 red");
  await pagePlant("kept-off-pack", "layer.custom = (pack.custom || []).filter((m) => !(m && keptIds.has(m.id)));", "layer.custom = pack.custom;", keptLive, r => !!r,
    "p ds18 a kept own card written into the Pack that travels turns ds18 red");
  await pagePlant("screen", 'if (screenOn === "settings") repaintScreen();', 'if (screenOn === "settings") void 0;', screenDrawn, r => !!r,
    "p ds6 the screen in front not drawn again turns ds6 red");
  {
    const line = "p ds7 the tell taken out of a copy of shell/main.js turns ds7 red, and the product file is never written";
    if (PLANTS_OFF) skip(line);
    else {
      const before = sha(MAIN), text = shellText(MAIN);
      const from = "if (win && !win.isDestroyed()) try { win.webContents.send(\"etiuda:desk-synced\", JSON.stringify(keys), n); }";
      let red = false, detail = "the plant's anchor is absent";
      if (text.split(from).length === 2) {
        const { sent } = shellTells(text.split(from).join("if (false) try { void keys; }"));
        red = sent.length === 0;
        detail = red ? "red" : "still held";
      }
      check(red && sha(MAIN) === before, line, red ? undefined : detail);
    }
  }
  {
    const line = "p ds9 a refused patch not answered, in a copy of shell/main.js, turns ds9 red, and the product file is never written";
    if (PLANTS_OFF) skip(line);
    else {
      const before = sha(MAIN), text = shellText(MAIN);
      const from = "else failed.push(...Object.keys(keys).map(k => \"k:\" + k)); } /* plant:apply-desk-failed */";
      let red = false, detail = "the plant's anchor is absent";
      if (text.split(from).length === 2) {
        const { answers } = shellTells(text.split(from).join("} /* plant:apply-desk-failed */"));
        red = !answeredOk(answers);
        detail = red ? "red" : "still held";
      }
      check(red && sha(MAIN) === before, line, red ? undefined : detail);
    }
  }
}

try { await main(); }
catch (e) { check(false, "run crashed: " + (e && e.stack ? e.stack : e)); }
finally {
  if (browser) await browser.close();
  try { fs.rmSync(lab, { recursive: true, force: true }); } catch (e) {}
}
console.log("#counts checks=" + checks + " skipped=" + skipped + " failed=" + fails + " expected=" + EXPECTED);
console.log("RESULT checks=" + checks + " failed=" + fails);
process.exit(fails || checks + skipped !== EXPECTED ? 1 : 0);
