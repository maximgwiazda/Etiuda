/* An administrator's orders as the person sees them: added to a team, moved to another, taken off one.
 *
 *   node tools/gate-run.mjs file tests/desk-orders-page.mjs
 *
 * Headless Chrome on the built engine page, no window of the desk's own. The host is a stand-in for the shell: it hands the page the
 * view tests/desk-move-real.mjs proves the shell gives, keeps what it is told, and survives a reload as the desk file does. The two
 * catalogs are the sample's cards under other ids, each signed by its own team's lead; the teams and people are invented.
 *   op1  added: one blue bubble at the catalog's name in the words given, one filled Close; the catalog in use stays; the Library has a
 *        row "joining" under Team catalogs; Close is told to the shell and a restart says nothing again; the order gone, the row goes
 *   op2  added with nothing loaded: the empty desk and the bar say the team being joined, and nothing asks for a press
 *   op3  moved: the bubble, the old team's row in use, no longer updated and leaving, and the new team's row joining
 *   op4  the new team's catalog waits while a conversation is open, across a restart, then loads by itself with one bubble; the old one
 *        is on the list as kept, and loads again with the person's own changes
 *   op5  a catalog the shell kept before the desk left its team has a row that loads, in its words
 *   op6  taken off: the catalog in use says it stays as it is, after a restart too, and is kept when another takes its place
 *   op7  where the catalog in use cannot be kept, the new team's does not take its place
 *   op8  the Polish of each
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const E = require("./engine.js");
const { seatPage } = require("./seat-page.js");
const puppeteer = require("puppeteer-core");
const V2 = await import("../src/modules/catalog-v2.js");

const PRIO = E.belowNormal();
console.log("       this run at " + (PRIO.below ? "below-normal" : "priority " + PRIO.priority) + " priority");
let fails = 0, checks = 0;
const check = (ok, what, detail) => {
  checks++;
  console.log((ok ? "  ok   " : "  FAIL ") + what + (ok || detail === undefined ? "" : ": " + JSON.stringify(detail)));
  if (!ok) fails++;
};
const sleep = ms => new Promise(r => setTimeout(r, ms));
const sha = b => crypto.createHash("sha256").update(b).digest("hex");

const lab = fs.mkdtempSync(path.join(os.tmpdir(), "etiuda-orders-"));
fs.copyFileSync(E.ENGINE_PATH, path.join(lab, "etiuda.html"));
const url = "file:///" + path.join(lab, "etiuda.html").replace(/\\/g, "/");
const SPKI = Buffer.from("302a300506032b6570032100", "hex");
function lead(name, team) {
  const p = crypto.generateKeyPairSync("ed25519"), pub = p.publicKey.export({ type: "spki", format: "der" }).subarray(SPKI.length).toString("hex");
  return { name, team, pub, print: sha(Buffer.from(pub, "hex")).slice(0, 16), keyId: "studio-" + sha(Buffer.from(pub, "hex")).slice(0, 16), key: p.privateKey };
}
const OLD = lead("Piotr Zając", "t-" + "1".repeat(16)), NEW = lead("Marta Lis", "t-" + "2".repeat(16));
function catalogOf(l, id, rev) {
  const d = JSON.parse(fs.readFileSync(path.join(E.ROOT, "shell", "sample-catalog.ec"), "utf8"));
  delete d.sample;
  Object.assign(d, { id, rev });
  d.sig = { alg: V2.V2_SIG_ALG, keyId: l.keyId };
  d.sig.value = crypto.sign(null, Buffer.from(V2.v2SignedBytes(d)), l.key).toString("hex");
  return { text: JSON.stringify(d), row: { name: id + ".ec", mtime: Date.UTC(2026, 11, 1), cards: d.cards.length, edition: "", macros: 0, intents: 0, cats: 3, id, rev, leadSigned: true, sha: "sha256:" + sha(V2.v2SignedBytes(d)) } };
}
const CAT_OLD = catalogOf(OLD, "claims-lodz", 4), CAT_NEW = catalogOf(NEW, "claims-porto", 1);
const row = (l, over) => Object.assign({ team: l.team, print: l.print, admitted: true, lead: l.name, name: l === OLD ? "Claims Lodz" : "Claims Porto", folder: "", removed: false, policy: false }, over);
const ORDER = { team: NEW.team, name: "Claims Porto", leader: NEW.name, at: 1000, seen: false };
const MOVE = Object.assign({}, ORDER, { from: { team: OLD.team, name: "Claims Lodz" } });

/* The shell's stand-in. `st` is what it would answer: `view` (joinView's), `files` and `texts` of the folder shown, `keys` the leads trusted. */
const host = init => {
  const kept = localStorage.getItem("__st");
  const st = window.__st = kept ? JSON.parse(kept) : init;
  const save = () => localStorage.setItem("__st", JSON.stringify(st));
  const heard = { join: [], list: [] };
  window.__asked = JSON.parse(localStorage.getItem("__asked") || "[]");
  const ask = s => { window.__asked.push(s); localStorage.setItem("__asked", JSON.stringify(window.__asked)); };
  save();
  window.__set = over => { Object.assign(st, over); save(); heard.list.forEach(f => f(st.files)); heard.join.forEach(f => f(JSON.parse(JSON.stringify(st.view)))); };
  const view = () => JSON.parse(JSON.stringify(st.view));
  window.E_HOST = {
    catalogFolder: "C:/lab/shown", catalogIn: "C:/lab/shown", catalogFile: st.boot || "",
    catalogFiles: () => Promise.resolve(st.files), catalogLeads: () => Promise.resolve(st.keys),
    readCatalogFile: name => { ask("read " + name); return Promise.resolve(st.texts[name] ? { name, text: st.texts[name] } : { name, text: "" }); },
    onCatalogListing: f => { heard.list.push(f); }, onCatalogFile: () => {}, onTeamJoin: f => { heard.join.push(f); },
    teamJoin: (op, a) => {
      if (op === "content") return Promise.resolve({ team: "", private: [], listed: [], teamCatalogPins: [] });
      if (op !== "state" && op !== "leads" && op !== "library") ask(op + " " + a);
      if (op === "order-seen" && st.view.order) st.view.order.seen = true;
      if (op === "arrived" && a === "in" && st.view.arrived) { st.view.arrived = { team: st.view.arrived.team, name: st.view.arrived.name, leader: st.view.arrived.leader, in: true }; }
      if (op === "arrived" && a === "seen") delete st.view.arrived;
      save();
      return Promise.resolve(view());
    },
  };
  if (st.boot) window.E_CATALOG = JSON.parse(st.texts[st.boot]);
};
const base = over => Object.assign({ view: { sealed: null, join: null, joined: null, leads: [row(OLD)] }, files: [CAT_OLD.row], texts: { "claims-lodz.ec": CAT_OLD.text, "claims-porto.ec": CAT_NEW.text },
  keys: [{ keyId: OLD.keyId, public: OLD.pub }, { keyId: NEW.keyId, public: NEW.pub }], boot: "claims-lodz.ec" }, over);

let browser = null;
async function ready(page, empty) {
  await page.waitForFunction(e => e ? !!document.querySelector("#list .empty") : !!document.getElementById("ecYes") || document.querySelectorAll("#list .card").length > 0, { timeout: 30000 }, !!empty);
  if (await page.$("#ecYes")) await page.click("#ecYes");
  await page.waitForFunction(e => (e || document.querySelectorAll("#list .card").length > 0) && !document.querySelector(".e-launch-veil"), { timeout: 30000 }, !!empty);
  await page.evaluate(() => document.documentElement.classList.add("e-still"));
  await sleep(300);
}
/* A desk with the old team's catalog in use, the state after put in place as the shell would tell it. */
async function desk(st, o) {
  const opt = o || {}, ctx = await browser.createBrowserContext(), page = await ctx.newPage();
  await page.setViewport({ width: opt.width || 1280, height: 900, deviceScaleFactor: 1 });
  await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  await page.evaluateOnNewDocument(host, st);
  await page.evaluateOnNewDocument(lang => {
    try { for (const [k, v] of [["eTourDone_v3", "1"], ["eTourInvite_v3", "1"], ["eFirstSigninSeen", "1"], ["eAgent", "Bench Agent"], ["eNameAsked", "1"], ["eTheme", "light"], ["eRail", "1"], ["eUiLang", lang]]) if (localStorage.getItem(k) === null) localStorage.setItem(k, v); } catch (e) {}
  }, opt.lang || "en");
  await seatPage(page);
  await page.goto(url, { waitUntil: "load", timeout: 60000 });
  await ready(page, opt.empty);
  /* From here on nothing is handed at a start: the page works from what it holds. */
  await page.evaluate(() => window.__set({ boot: "" }));
  return page;
}
const set = (page, over) => page.evaluate(o => window.__set(o), over).then(() => sleep(400));
const again = async (page, empty) => { await page.reload({ waitUntil: "load" }); await ready(page, empty); };
const inUse = page => page.evaluate(() => { const c = Object.keys(localStorage).map(k => k === "eCatalog" ? localStorage[k] : "").join(""); return c ? JSON.parse(c).id : ""; });
const bubble = page => page.evaluate(() => {
  const all = document.querySelectorAll("#eTeamOrder:not(.e-gone)"), b = all[0];
  if (!b) return null;
  const probe = document.body.appendChild(document.createElement("div"));
  probe.className = "bub"; const blue = getComputedStyle(probe).backgroundColor; probe.remove();
  const name = document.getElementById("catNow").getBoundingClientRect(), r = b.getBoundingClientRect(), btns = [...b.querySelectorAll("button")];
  return { n: all.length, title: b.querySelector("h3").textContent, line: b.querySelector("p").textContent, blue: getComputedStyle(b).backgroundColor === blue, role: b.getAttribute("role"),
    at: r.top >= name.bottom && r.left <= name.right && r.right >= name.left, close: btns.length === 1 && btns[0].classList.contains("primary") ? btns[0].textContent : "" };
});
async function library(page) {
  await page.evaluate(() => window.openManage());
  await page.waitForSelector('#screenHost .sx-sec[data-lm="data"]', { timeout: 15000 });
  await page.evaluate(() => document.querySelector('#screenHost .sx-sec[data-lm="data"]').click());
  await page.waitForFunction(() => !!document.querySelector("#mgCatList .ec-row"), { timeout: 15000 });
  await sleep(500);
}
const rows = page => page.evaluate(() => [...document.querySelectorAll("#mgCatList .ec-row")].map(r => ({ panel: r.closest(".ec-pn").getAttribute("data-ec-panel"),
  name: r.querySelector("b").textContent, use: !!r.querySelector(".ec-inuse"), tag: [...r.querySelectorAll(".ec-tag")].map(x => x.textContent).join("|"),
  note: [...r.querySelectorAll(".ec-left")].map(x => x.textContent).join("|"), acts: [...r.querySelectorAll(".ec-acts button")].map(b => b.textContent.trim()) })));
const teamSaid = page => page.evaluate(() => document.querySelector('[data-ec-panel="Team catalogs"] .ec-group small').textContent);
const shield = page => page.evaluate(() => !!document.querySelector("#mgCatList .ec-row.is-loaded .ec-sig:not(.none)"));
const press = (page, sel) => page.evaluate(s => document.querySelector(s).click(), sel).then(() => sleep(400));
const asked = page => page.evaluate(() => window.__asked.slice());
const talk = (page, on) => page.evaluate(v => { const p = document.getElementById("pax"); p.value = v; p.dispatchEvent(new Event("input", { bubbles: true })); }, on ? "Anna Bench" : "").then(() => sleep(200));
const added = st => Object.assign({}, st, { view: Object.assign({}, st.view, { order: ORDER, join: { team: NEW.team, file: "", asked: 1, name: "", state: "waiting", invite: { lead: "", relay: "etiuda.dev", door: true } }, leads: [row(NEW, { admitted: false, name: "" })] }) });
const moved = st => Object.assign({}, st, { view: Object.assign({}, st.view, { order: MOVE, leads: [row(OLD), row(NEW, { admitted: false, name: "" })] }) });
/* The desk let into the new team: the old one left, its folder no longer shown, its catalog kept by the shell as the file's own text. */
const arrived = () => ({ files: [CAT_NEW.row], keys: [{ keyId: NEW.keyId, public: NEW.pub }],
  view: { sealed: null, join: null, joined: null, leads: [row(NEW)], arrived: { team: NEW.team, name: "Claims Porto", leader: NEW.name, file: "claims-porto.ec" } } });
const keptByShell = page => page.evaluate((t, team) => { localStorage.setItem("eKeptCatalogs", JSON.stringify({ "claims-lodz": { id: "claims-lodz", at: 5, from: "claims-lodz.ec", left: { team, name: "Claims Lodz" }, text: t } })); }, CAT_OLD.text, OLD.team);

const GENERAL = "Published by the team leader. The whole team uses the same revision.";

const legs = {};
legs.op1 = async () => {
  const page = await desk(base({ view: { sealed: null, join: null, joined: null, leads: [] }, keys: [{ keyId: OLD.keyId, public: OLD.pub }] }));
  await set(page, added(base({})));
  const b = await bubble(page), use = await inUse(page), joinBub = await page.evaluate(() => !!document.querySelector("#eTeamJoin:not(.e-gone)"));
  check(b && b.n === 1 && b.title === "Added to Claims Porto" && b.line === "By an administrator. Its catalog arrives once Marta Lis's Studio lets this computer in." && b.blue && b.at && b.role === "status" && b.close === "Close"
    && use === "claims-lodz" && !joinBub, "op1 added: one blue bubble at the catalog's name, in the words given, with one filled Close, and the catalog in use stays", { b, use, joinBub });
  await press(page, "#eoClose");
  const told = (await asked(page)).indexOf("order-seen 1000") >= 0;
  await again(page);
  const after = await bubble(page);
  await library(page);
  const r = (await rows(page)).find(x => x.tag === "joining"), head = await teamSaid(page);
  check(head === GENERAL && told && !after && r && r.panel === "Team catalogs" && r.name === "Claims Porto" && r.note === "Arrives once Marta Lis's Studio lets this computer in. Nothing is needed here." && r.acts.length === 0,
    "op1 Close is told to the shell and a restart says nothing again; Team catalogs has the row joining, with nothing to press", { told, after, r, head });
  await set(page, { view: { sealed: null, join: null, joined: null, leads: [] } });
  const gone = await rows(page);
  check(!gone.some(x => x.tag === "joining") && gone.some(x => x.use) && await inUse(page) === "claims-lodz", "op1 the order gone, the row goes and the catalog in use stays", gone);
  await page.close();
};
legs.op2 = async () => {
  const page = await desk(added(base({ files: [], boot: "", texts: {} })), { empty: true });
  const s = await page.evaluate(() => ({ bar: document.querySelector("#catNow .cn-none").textContent, card: (document.querySelector("#list .e-join") || {}).textContent || "", acts: [...document.querySelectorAll("#list .e-join button")].map(b => b.textContent) }));
  check(s.bar === "Joining Claims Porto" && s.card.indexOf("Joining Claims Porto") >= 0 && s.card.indexOf("Arrives once Marta Lis's Studio lets this computer in. Nothing is needed here.") >= 0 && s.acts.join() === "Load another catalog file",
    "op2 with nothing loaded the bar and the empty desk say the team being joined, with nothing to cancel", s);
  await page.close();
};
legs.op3 = async () => {
  const page = await desk(base({}));
  await set(page, moved(base({})));
  const b = await bubble(page);
  await press(page, "#eoClose");
  await library(page);
  const all = await rows(page), old = all.find(x => x.use), next = all.find(x => x.tag === "joining");
  /* Taken off the old team first, its file in the folder or gone: the row reads the same. */
  await set(page, { view: Object.assign({}, moved(base({})).view, { order: Object.assign({}, MOVE, { seen: true }), leads: [row(OLD, { off: true }), row(NEW, { admitted: false, name: "" })] }) });
  const off = (await rows(page)).find(x => x.use);
  await set(page, { files: [] });
  await again(page);
  await library(page);
  const loose = (await rows(page)).find(x => x.use), same = r => !!r && r.panel === old.panel && r.tag === old.tag && r.note === old.note;
  check(same(off) && same(loose) && b && b.title === "Moved to Claims Porto" && b.line === "By an administrator. Claims Lodz stays in use until Claims Porto's catalog arrives." && b.close === "Close"
    && old && old.panel === "Team catalogs" && old.tag === "no longer updated" && old.note === "Leaving: stays in use until Claims Porto's catalog arrives." && next && next.panel === "Team catalogs" && all.length === 2,
    "op3 moved: the bubble, the old row in use, no longer updated and leaving, and the new row joining; the same where the desk was taken off the old team first", { b, all, off, loose });
  await page.close();
};
legs.op4 = async () => {
  const page = await desk(base({}));
  await press(page, '#list .card [data-act="fav"]');
  const own = await page.evaluate(() => { const k = Object.keys(localStorage).filter(k => /~Pack$/.test(k) || /~Fav/.test(k)); return k.map(x => [x, localStorage[x]]); });
  await set(page, moved(base({})));
  await press(page, "#eoClose");
  await talk(page, true);
  await keptByShell(page);
  await set(page, arrived());
  await sleep(2600);
  const during = await inUse(page), quiet = await bubble(page);
  await again(page);
  await sleep(600);
  const restarted = await inUse(page), offer = await page.evaluate(() => !!document.getElementById("eCatalogOffer"));
  await talk(page, true); await talk(page, false);
  await sleep(2600);
  const after = await inUse(page), b = await bubble(page);
  check(during === "claims-lodz" && !quiet && restarted === "claims-lodz" && !offer, "op4 while a conversation is open, and after a restart, the catalog in use does not change and nothing asks", { during, quiet, restarted, offer });
  check(after === "claims-porto" && b && b.n === 1 && b.title === "Claims Porto is in use" && b.line === "This computer joined the team." && b.close === "Close", "op4 between conversations the new team's catalog takes over, with one bubble", { after, b });
  await press(page, "#eoClose");
  const told = await asked(page);
  await library(page);
  const all = await rows(page), old = all.find(x => /lodz/.test(x.name));
  check(told.indexOf("arrived in") >= 0 && told.indexOf("arrived seen") >= 0 && old && old.panel === "Team catalogs" && !old.use && old.tag === "no longer updated"
    && old.note === "No longer on this team. Kept as it was until it is removed from the list." && old.acts.join() === "Load,Remove from list", "op4 the old team's catalog is on the list as kept, with Remove from list", { told, all });
  await press(page, "#mgCatList [data-ec-kept-load]");
  if (await page.$("#ecYes")) await press(page, "#ecYes");
  const back = await inUse(page), mine = await page.evaluate(o => o.every(([k, v]) => localStorage[k] === v), own);
  check(back === "claims-lodz" && own.length > 0 && mine, "op4 the kept catalog loads again, with the person's own changes to it", { back, own: own.length, mine });
  await page.close();
};
legs.op5 = async () => {
  const page = await desk(base({}));
  await set(page, { files: [], keys: [], view: { sealed: null, join: null, joined: null, leads: [] } });
  await page.evaluate(t => { const d = JSON.parse(t); d.id = "claims-third"; localStorage.setItem("eKeptCatalogs", JSON.stringify({ "claims-third": { id: "claims-third", at: 5, from: "claims-third.ec", left: { team: "t-3333333333333333", name: "Third" }, text: JSON.stringify(d) } })); }, CAT_OLD.text);
  await library(page);
  const r = (await rows(page)).find(x => /third/.test(x.name));
  await press(page, "#mgCatList [data-ec-kept-load]");
  if (await page.$("#ecYes")) await press(page, "#ecYes");
  const use = await inUse(page);
  check(r && r.panel === "Team catalogs" && r.note === "No longer on this team. Kept as it was until it is removed from the list." && use === "claims-third", "op5 a catalog the shell kept has its row and loads", { r, use });
  await page.close();
};
legs.op6 = async () => {
  const page = await desk(base({}));
  const off = { files: [], view: { sealed: null, join: null, joined: null, leads: [row(OLD, { off: true })] } };
  await set(page, off);
  await library(page);
  const say = async () => (await rows(page)).find(x => x.use);
  const r1 = await say();
  await again(page);
  await library(page);
  const r2 = await say(), head = await teamSaid(page), signed = await shield(page), want = r => r && r.panel === "Team catalogs" && r.tag === "no longer updated" && r.note === "No longer on this team. Stays in use as it is, with no new revisions." && r.acts.indexOf("Load") < 0;
  check(want(r1) && want(r2) && head === GENERAL && signed && await inUse(page) === "claims-lodz", "op6 taken off: the catalog in use says it stays as it is, and after a restart too", { r1, r2, head, signed });
  await set(page, { files: [Object.assign({}, CAT_NEW.row, { leadSigned: false })], keys: [{ keyId: OLD.keyId, public: OLD.pub }] });
  await press(page, "#mgCatList [data-ec-load]");
  if (await page.$("#ecYes")) await press(page, "#ecYes");
  const all = await rows(page), old = all.find(x => /lodz/.test(x.name));
  check(await inUse(page) === "claims-porto" && old && old.note === "No longer on this team. Kept as it was until it is removed from the list.", "op6 another loaded, the team's catalog is kept on the list", all);
  await page.close();
};
legs.op7 = async () => {
  const page = await desk(base({}));
  await page.evaluate(() => localStorage.setItem("eKeptCatalogs", "[]"));
  await set(page, arrived());
  await sleep(2600);
  const use = await inUse(page), b = await bubble(page);
  check(use === "claims-lodz" && !b, "op7 where the catalog in use cannot be kept, the new team's does not take its place", { use, b });
  await page.close();
};
legs.op8 = async () => {
  const page = await desk(base({}), { lang: "pl" });
  await set(page, added(base({})));
  const add = await bubble(page);
  await set(page, moved(base({})));
  await set(page, { view: Object.assign({}, moved(base({})).view, { order: Object.assign({}, MOVE, { at: 2000 }) }) });
  const mov = await bubble(page);
  await press(page, "#eoClose");
  await library(page);
  const all = await rows(page), old = all.find(x => x.use), next = all.find(x => x.tag === "dołączanie");
  check(add && add.title === "Dodano do zespołu Claims Porto" && add.line === "Zmiana: administrator. Katalog zespołu pojawi się, gdy Studio lidera (Marta Lis) przyjmie ten komputer." && add.close === "Zamknij"
    && mov && mov.title === "Przeniesiono do zespołu Claims Porto" && mov.line === "Zmiana: administrator. Do czasu pojawienia się katalogu zespołu Claims Porto w użyciu pozostaje Claims Lodz."
    && old && old.tag === "bez aktualizacji" && old.note === "Odejście z zespołu: katalog pozostaje w użyciu do czasu pojawienia się katalogu zespołu Claims Porto." && next && next.note === "Pojawi się, gdy Studio lidera (Marta Lis) przyjmie ten komputer. Nic tu nie trzeba robić.",
    "op8 the bubbles and rows in Polish", { add, mov, all });
  await page.close();
};
try {
  browser = await puppeteer.launch({ executablePath: E.browserPath("chrome"), headless: true, args: ["--hide-scrollbars"], protocolTimeout: 120000 });
  for (const k of Object.keys(legs)) if (!process.argv[2] || process.argv.slice(2).indexOf(k) >= 0) {
    try { await legs[k](); } catch (e) { check(false, k + " threw", String(e && e.stack || e).split("\n").slice(0, 3).join(" ")); }
  }
} finally {
  if (browser) await browser.close();
  try { fs.rmSync(lab, { recursive: true, force: true }); } catch (e) { /* a handle still open; the temp folder keeps it */ }
}
const EXPECTED = 14;
if (!process.argv[2] && checks !== EXPECTED) { fails++; console.log("  FAIL ran " + checks + " checks, expected " + EXPECTED); }
console.log("#counts checks=" + checks + " failed=" + fails + " expected=" + EXPECTED);
console.log((fails ? "FAIL" : "ok") + " desk-orders-page: " + (checks - fails) + "/" + checks + " checks");
process.exit(Math.min(fails, 63));
