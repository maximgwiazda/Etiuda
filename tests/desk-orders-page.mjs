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
 *   op9  taken off, one bubble at the catalog's name says so while its catalog is in use; it, the moved and the in-use bubble stay closed
 *        across a restart, and a later one is said again
 *   op10 a team or a leader with no name kept gets whole sentences
 *   op11 moved by the person's own Join of an invitation: the bubble says the move and what stays in use, and no administrator
 *   op13 taken off, then on a team by the person's own Join: its catalog has a row that loads, though its file carries the name of the one in
 *        use, and takes that one's place by itself between conversations; a catalog of no team the person has in use keeps its place
 *   op14 a catalog of the person's own stays in the Library of a team's folder, once
 *   op15 admitted with a catalog of one's own in use, the team's is offered between conversations, once
 *   op16 the question comes again for a team left and joined again
 *   op17 its Yes loads the file as it stands
 *   op18 an untouched sample is not kept on the list, an edited one is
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
      if (op === "arrived" && a === "in" && st.view.arrived) { st.view.arrived = { team: st.view.arrived.team, name: st.view.arrived.name, leader: st.view.arrived.leader, at: st.view.arrived.at, in: true }; }
      if (op === "gone-seen") st.view.leads.forEach(l => { if (l.team === a) l.goneSeen = true; });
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
const bubble = (page, id) => page.evaluate(id => {
  const all = document.querySelectorAll(id + ":not(.e-gone)"), b = all[0];
  if (!b) return null;
  const probe = document.body.appendChild(document.createElement("div"));
  probe.className = "bub"; const blue = getComputedStyle(probe).backgroundColor; probe.remove();
  const name = document.getElementById("catNow").getBoundingClientRect(), r = b.getBoundingClientRect(), btns = [...b.querySelectorAll("button")];
  return { n: all.length, title: b.querySelector("h3").textContent, line: b.querySelector("p").textContent, blue: getComputedStyle(b).backgroundColor === blue, role: b.getAttribute("role"),
    at: r.top >= name.bottom && r.left <= name.right && r.right >= name.left, close: btns.length === 1 && btns[0].classList.contains("primary") ? btns[0].textContent : "" };
}, id || "#eTeamOrder");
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
  check(head === GENERAL && told && !after && r && r.panel === "Team catalogs" && r.name === "Claims Porto" && r.note === "The catalog arrives once Marta Lis's Studio lets this computer in." && r.acts.length === 0,
    "op1 Close is told to the shell and a restart says nothing again; Team catalogs has the row joining, with nothing to press", { told, after, r, head });
  await set(page, { view: { sealed: null, join: null, joined: null, leads: [] } });
  const gone = await rows(page);
  check(!gone.some(x => x.tag === "joining") && gone.some(x => x.use) && await inUse(page) === "claims-lodz", "op1 the order gone, the row goes and the catalog in use stays", gone);
  await page.close();
};
legs.op2 = async () => {
  const page = await desk(added(base({ files: [], boot: "", texts: {} })), { empty: true });
  const s = await page.evaluate(() => ({ bar: document.querySelector("#catNow .cn-none").textContent, card: (document.querySelector("#list .e-join") || {}).textContent || "", acts: [...document.querySelectorAll("#list .e-join button")].map(b => b.textContent) }));
  check(s.bar === "Joining Claims Porto" && s.card.indexOf("Joining Claims Porto") >= 0 && s.card.indexOf("The catalog arrives once Marta Lis's Studio lets this computer in.") >= 0 && s.acts.join() === "Load another catalog file",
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
/* A team left, and its leader's other team brings the same catalog: it gets new revisions, so it says no otherwise and the mark goes. */
legs.op12 = async () => {
  const brought = async print => {
    const page = await desk(base({}));
    await keptByShell(page);
    await set(page, { view: { sealed: null, join: null, joined: null, leads: [row(NEW, { print })] } });
    const say = async () => { await library(page); return (await rows(page)).find(x => x.use); };
    const first = await say();
    await again(page);
    const after = await say(), mark = await page.evaluate(() => !!(JSON.parse(localStorage.getItem("eKeptCatalogs") || "{}")["claims-lodz"] || {}).left);
    await page.close();
    return { first: !!first && /no longer updated/.test(first.tag), after: !!after && /no longer updated/.test(after.tag), mark };
  };
  const same = await brought(OLD.print), other = await brought(NEW.print);
  check(!same.first && !same.after && !same.mark && other.first && other.after && other.mark,
    "op12 a catalog left with a team says it gets no revisions until its own leader has a team here, and the mark is then cleared", { same, other });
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
  const out = await desk(base({}));
  await set(out, off);
  await library(out);
  await out.evaluate(() => localStorage.setItem("eKeptCatalogs", "[]"));
  await press(out, "#mgCatList [data-ec-eject]");
  const held = await inUse(out);
  await out.evaluate(() => localStorage.removeItem("eKeptCatalogs"));
  await press(out, "#mgCatList [data-ec-eject]");
  const left = (await rows(out)).filter(x => !x.use);
  check(held === "claims-lodz" && await inUse(out) === "" && left.length === 1 && /lodz/.test(left[0].name) && left[0].note === "No longer on this team. Kept as it was until it is removed from the list.",
    "op6 ejected, that catalog is on the list, and where it cannot be kept it is not ejected", { held, left });
  await out.close();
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
  check(add && add.title === "Dodano do zespołu Claims Porto" && add.line === "Zmiany dokonał administrator. Katalog zespołu pojawi się, gdy Studio lidera (Marta Lis) przyjmie ten komputer." && add.close === "Zamknij"
    && mov && mov.title === "Przeniesiono do zespołu Claims Porto" && mov.line === "Zmiany dokonał administrator. Do czasu pojawienia się katalogu zespołu Claims Porto w użyciu pozostaje Claims Lodz."
    && old && old.tag === "bez aktualizacji" && old.note === "Odejście z zespołu: katalog pozostaje w użyciu do czasu pojawienia się katalogu zespołu Claims Porto." && next && next.note === "Katalog pojawi się, gdy Studio lidera (Marta Lis) przyjmie ten komputer.",
    "op8 the bubbles and rows in Polish", { add, mov, all });
  await page.close();
};
/* op9: each notice closed once is said no more, after a restart too, and a later order or taking off is said again. */
legs.op9 = async () => {
  const GONE = "#eTeamRemoved", offView = over => ({ view: { sealed: null, join: null, joined: null, leads: [row(OLD, Object.assign({ off: true }, over))] } });
  const page = await desk(base({}));
  await set(page, offView());
  const first = await bubble(page, GONE);
  const settings = await page.evaluate(() => { openSettings("all"); return new Promise(d => setTimeout(() => d(document.getElementById("screenHost").textContent), 600)); });
  await press(page, "#eTeamRemoved .btn");
  const told = (await asked(page)).indexOf("gone-seen " + OLD.team) >= 0;
  await again(page);
  const restarted = await bubble(page, GONE);
  /* The leader's Studio takes the desk off afterwards: the same taking off, already said. */
  await set(page, offView({ removed: true, goneSeen: true }));
  const later = await bubble(page, GONE);
  await set(page, { view: { sealed: null, join: null, joined: null, leads: [row(OLD)] } });
  await set(page, offView());
  const second = await bubble(page, GONE);
  await again(page);
  const unclosed = await bubble(page, GONE);
  check(first && first.n === 1 && first.title === "Claims Lodz no longer includes this desk" && first.line === "The catalog stays in use as it is, with no new revisions." && first.blue && first.at && first.close === "Close"
    && settings.indexOf("Claims Lodz") >= 0 && settings.indexOf("no longer includes") < 0 && told && !restarted && !later && second && unclosed,
    "op9 taken off, one bubble says so, closed for good across a restart, and a later taking off is said again; Settings does not repeat it", { first, settings: settings.indexOf("no longer includes"), told, restarted, later, second, unclosed });
  /* Another catalog in use: nothing to say at its name, and Settings keeps the sentence that is still true. */
  await set(page, Object.assign(offView({ removed: true }), { files: [Object.assign({}, CAT_NEW.row, { leadSigned: false })] }));
  await library(page);
  await press(page, '#mgCatList [data-ec-load="claims-porto.ec"]');
  if (await page.$("#ecYes")) await press(page, "#ecYes");
  const other = await bubble(page, GONE), kept = await page.evaluate(() => { openSettings("all"); return new Promise(d => setTimeout(() => d(document.getElementById("screenHost").textContent), 600)); });
  await page.close();
  const two = await desk(base({}));
  await set(two, moved(base({})));
  const mov = await bubble(two);
  await press(two, "#eoClose");
  await again(two);
  const movAgain = await bubble(two);
  await set(two, arrived());
  await sleep(2600);
  const used = await bubble(two), afterMove = await bubble(two, GONE);
  await press(two, "#eoClose");
  await again(two);
  const usedAgain = await bubble(two);
  await set(two, { view: Object.assign({}, arrived().view, { arrived: { team: NEW.team, name: "Claims Porto", leader: NEW.name, at: 3000, in: true } }) });
  const usedLater = await bubble(two);
  await press(two, "#eoClose");
  await set(two, { view: Object.assign({}, arrived().view, { arrived: { team: NEW.team, name: "Claims Porto", leader: NEW.name, at: 4000, in: true } }) });
  const usedThird = await bubble(two);
  check(!other && kept.indexOf("This team no longer includes this desk.") >= 0 && mov && !movAgain && used && !afterMove && !usedAgain && usedLater && usedThird,
    "op9 with another catalog in use, or after a move, that bubble is not there; the moved and in-use bubbles stay closed across a restart, and a later one is said", { other, kept: kept.indexOf("no longer includes"), mov: !!mov, movAgain, used: !!used, afterMove, usedAgain, usedLater: !!usedLater, usedThird: !!usedThird });
  await two.close();
};
/* op10: a team or a leader with no name kept gets whole sentences, in both languages. */
legs.op10 = async () => {
  const W = { en: { added: "Added to a team", addedLine: "By an administrator. Its catalog arrives once the team leader's Studio lets this computer in.", moved: "Moved to another team",
    movedLine: "By an administrator. The current catalog stays in use until the new team's catalog arrives.", oldLine: "By an administrator. Claims Lodz stays in use until the new team's catalog arrives.",
    newLine: "By an administrator. The current catalog stays in use until Claims Porto's catalog arrives.", use: "The team's catalog is in use",
    leaving: "Leaving: stays in use until the new team's catalog arrives.", row: "New team", joining: "Joining a team", note: "The catalog arrives once the team leader's Studio lets this computer in.",
    gone: "The team no longer includes this desk" },
  pl: { added: "Dodano do zespołu", addedLine: "Zmiany dokonał administrator. Katalog zespołu pojawi się, gdy Studio lidera przyjmie ten komputer.", moved: "Przeniesiono do innego zespołu",
    movedLine: "Zmiany dokonał administrator. Do czasu pojawienia się katalogu nowego zespołu w użyciu pozostaje obecny katalog.", oldLine: "Zmiany dokonał administrator. Do czasu pojawienia się katalogu nowego zespołu w użyciu pozostaje Claims Lodz.",
    newLine: "Zmiany dokonał administrator. Do czasu pojawienia się katalogu zespołu Claims Porto w użyciu pozostaje obecny katalog.", use: "W użyciu jest katalog zespołu",
    leaving: "Odejście z zespołu: katalog pozostaje w użyciu do czasu pojawienia się katalogu nowego zespołu.", row: "Nowy zespół", joining: "Dołączanie do zespołu", note: "Katalog pojawi się, gdy Studio lidera przyjmie ten komputer.",
    gone: "To stanowisko nie należy już do zespołu" } };
  for (const lang of ["en", "pl"]) {
    const w = W[lang], got = {}, bare = (st, over) => { const v = JSON.parse(JSON.stringify(st.view)); Object.assign(v.order, { name: "" }, over); v.leads.forEach(l => { l.name = ""; }); return { view: v }; };
    const page = await desk(base({}), { lang });
    await set(page, bare(added(base({})), { leader: "" }));
    const a = await bubble(page);
    await set(page, bare(moved(base({})), { at: 2000, from: { team: OLD.team, name: "" } }));
    const m = await bubble(page);
    const named = bare(moved(base({})), { at: 3000 });
    named.view.leads[0].name = "Claims Lodz";
    await set(page, named);
    const o = await bubble(page);
    await set(page, bare(moved(base({})), { at: 4000, name: "Claims Porto", from: { team: OLD.team, name: "" } }));
    const n = await bubble(page);
    await set(page, bare(moved(base({})), { at: 5000, seen: true, leader: "" }));
    await library(page);
    const all = await rows(page), old = all.find(x => x.use), next = all.find(x => x.panel && !x.use && !x.acts.length);
    await set(page, { view: { sealed: null, join: null, joined: null, leads: [row(NEW, { name: "" })], arrived: { team: NEW.team, name: "", leader: NEW.name, at: 6000, in: true } } });
    const u = await bubble(page);
    await set(page, { view: { sealed: null, join: null, joined: null, leads: [row(OLD, { name: "", off: true })] } });
    const g = await bubble(page, "#eTeamRemoved");
    await page.close();
    const st = added(base({ files: [], boot: "", texts: {} }));
    const empty = await desk(Object.assign(st, bare(st, { leader: "" })), { empty: true, lang });
    const e = await empty.evaluate(() => ({ bar: document.querySelector("#catNow .cn-none").textContent, title: (document.querySelector("#list .e-join h1, #list .e-join h2, #list .e-join h3, #list .e-join b") || {}).textContent, card: (document.querySelector("#list .e-join") || {}).textContent || "" }));
    await empty.close();
    Object.assign(got, { added: a && a.title, addedLine: a && a.line, moved: m && m.title, movedLine: m && m.line, oldLine: o && o.line, newLine: n && n.line, use: u && u.title,
      leaving: old && old.note, row: next && next.name, note: next && next.note, joining: e.bar, gone: g && g.title });
    const off = Object.keys(w).filter(k => got[k] !== w[k]);
    check(!off.length && e.card.indexOf(w.joining) >= 0 && e.card.indexOf(w.note) >= 0, "op10 no name kept: whole sentences, " + lang, { off, got, card: e.card });
  }
};
/* op11: the same move made by an invitation names no administrator, whichever names are kept, and on a computer that held no old team. */
legs.op11 = async () => {
  const W = { en: [["Moved to Claims Porto", "Claims Lodz stays in use until Claims Porto's catalog arrives."], ["Moved to another team", "Claims Lodz stays in use until the new team's catalog arrives."],
    ["Moved to Claims Porto", "The current catalog stays in use until Claims Porto's catalog arrives."], ["Added to Claims Porto", "The catalog arrives once Marta Lis's Studio lets this computer in."]],
  pl: [["Przeniesiono do zespołu Claims Porto", "Do czasu pojawienia się katalogu zespołu Claims Porto w użyciu pozostaje Claims Lodz."], ["Przeniesiono do innego zespołu", "Do czasu pojawienia się katalogu nowego zespołu w użyciu pozostaje Claims Lodz."],
    ["Przeniesiono do zespołu Claims Porto", "Do czasu pojawienia się katalogu zespołu Claims Porto w użyciu pozostaje obecny katalog."], ["Dodano do zespołu Claims Porto", "Katalog pojawi się, gdy Studio lidera (Marta Lis) przyjmie ten komputer."]] };
  for (const lang of ["en", "pl"]) {
    const page = await desk(base({}), { lang }), got = [];
    const say = async (order, leads) => { await set(page, { view: { sealed: null, join: null, joined: null, order: Object.assign({}, ORDER, { invited: true }, order), leads: leads || [row(OLD), row(NEW, { admitted: false, name: "" })] } }); const b = await bubble(page); got.push(b && [b.title, b.line]); };
    await say({ at: 11000, from: MOVE.from });
    await say({ at: 12000, name: "", from: MOVE.from });
    await say({ at: 13000, from: { team: OLD.team, name: "" } }, [row(OLD, { name: "" }), row(NEW, { admitted: false, name: "" })]);
    await say({ at: 14000 });
    check(JSON.stringify(got) === JSON.stringify(W[lang]), "op11 moved by an invitation, no administrator is named, " + lang, got);
    await page.close();
  }
};
legs.op13 = async () => {
  /* The new team's file came under the old one's name. */
  const file = "claims-lodz.ec", there = { files: [Object.assign({}, CAT_NEW.row, { name: file })], texts: { [file]: CAT_NEW.text } };
  const joined = (leads, how) => Object.assign({}, there, { view: Object.assign({ sealed: null, join: null, joined: null, leads }, how) });
  const off = row(OLD, { removed: true, admitted: false }), opens = { opens: { team: NEW.team, file } };
  const offDesk = async () => { const page = await desk(base({})); await set(page, { view: { sealed: null, join: null, joined: null, leads: [off] } }); await talk(page, true); await set(page, joined([off, row(NEW)], opens)); return page; };
  const page = await offDesk();
  await library(page);
  const got = await rows(page), old = got.filter(x => x.use), fresh = got.filter(x => !x.use);
  check(old.length === 1 && old[0].tag === "no longer updated" && fresh.length === 1 && fresh[0].panel === "Team catalogs" && fresh[0].acts.includes("Load"),
    "op13 the joined team's catalog has its own row with Load beside the one in use, whose file name it carries", got);
  await page.close();
  const next = await offDesk();
  await sleep(2600);
  const during = await inUse(next);
  await set(next, joined([off, row(NEW)]));
  await talk(next, false); await sleep(3500);
  const after = await inUse(next), kept = await next.evaluate(() => Object.keys(JSON.parse(localStorage.getItem("eKeptCatalogs") || "{}")));
  check(during === "claims-lodz" && after === "claims-porto" && kept.includes("claims-lodz"), "op13 once the open conversation ends it takes that one's place by itself, and the old one is kept on the list", { during, after, kept });
  await next.close();
  const own = await desk(base({ view: { sealed: null, join: null, joined: null, leads: [] } }));
  await set(own, joined([row(NEW)], opens)); await sleep(3500);
  check(await inUse(own) === "claims-lodz", "op13 a catalog in use that no team took this desk off keeps its place", await inUse(own));
  await own.close();
};
/* op14: a catalog of the person's own, from their own folder, on a desk that then joins a team: the Library lists the team's folder. */
legs.op14 = async () => {
  const own = Object.assign({}, CAT_OLD.row, { leadSigned: false }), alone = { sealed: null, join: null, joined: null, leads: [] };
  const team = { files: [CAT_NEW.row], view: Object.assign({}, alone, { leads: [row(NEW)] }) };
  const lodz = async page => (await rows(page)).filter(x => /lodz/.test(x.name));
  const run = async take => {
    const page = await desk(base({ view: alone, files: [own], keys: [{ keyId: NEW.keyId, public: NEW.pub }] }));
    await set(page, team);
    await library(page);
    await take(page);
    const there = await lodz(page);
    await set(page, { files: [own], view: alone });
    const back = await lodz(page), res = { there, back };
    await page.close();
    return res;
  };
  const kept = r => r.there.length === 1 && !r.there[0].use && r.there[0].acts.includes("Load") && r.back.length === 1;
  const loaded = await run(async page => { await press(page, "#mgCatList [data-ec-load]"); if (await page.$("#ecYes")) await press(page, "#ecYes"); });
  const ejected = await run(async page => { await press(page, "#mgCatList [data-ec-eject]"); });
  check(kept(loaded) && kept(ejected), "op14 a catalog of one's own stays in the Library of a team's folder, loaded over or ejected, and is there once when its folder is listed again", { loaded, ejected });
};
/* op15: admitted with a catalog of one's own in use, the team's is asked about by the Replace question, between conversations, once. */
legs.op15 = async () => {
  const own = Object.assign({}, CAT_OLD.row, { leadSigned: false }), alone = { sealed: null, join: null, joined: null, leads: [] }, file = "claims-porto.ec";
  const let_in = how => ({ files: [CAT_NEW.row], view: Object.assign({}, alone, { leads: [row(NEW)] }, how && { [how]: { team: NEW.team, file } }) });
  const start = () => desk(base({ view: alone, files: [own], keys: [{ keyId: NEW.keyId, public: NEW.pub }] }));
  const ask = page => page.evaluate(() => { const b = document.querySelector("#eCatalogOffer:not(.e-gone)"); return b ? b.querySelector("h3").textContent + " " + b.querySelector("b").textContent : ""; });
  const wanted = "Replace catalog? claims-porto.ec", wait = () => sleep(3500);
  /* Refused: at admission, after the conversation, and not again after a restart or a later word that it can be opened. */
  const no = await start();
  await talk(no, true);
  await set(no, let_in("joined"));
  await wait();
  const during = await ask(no);
  await talk(no, false); await wait();
  const shown = await ask(no);
  if (shown) await press(no, "#ecNo");
  await set(no, let_in());
  await again(no);
  await set(no, let_in("opens"));
  await wait();
  const after = await ask(no), use = await inUse(no);
  await library(no);
  const there = (await rows(no)).filter(x => /porto/.test(x.name) && x.acts.includes("Load")).length;
  await no.close();
  /* The desk closed before the gap: asked at its next start, and Yes loads it, the person's own staying on the list. */
  const yes = await start();
  await talk(yes, true);
  await set(yes, let_in("opens"));
  await set(yes, let_in());
  await again(yes);
  await talk(yes, false); await wait();
  const later = await ask(yes);
  if (later) await press(yes, "#ecYes");
  const took = await inUse(yes);
  await library(yes);
  const mine = (await rows(yes)).filter(x => /lodz/.test(x.name)).length;
  await yes.close();
  check(!during && shown === wanted && !after && use === "claims-lodz" && there === 1 && later === wanted && took === "claims-porto" && mine === 1,
    "op15 the joined team's catalog is offered by the Replace question between conversations, once: refused it stays in the Library, and Yes keeps one's own", { during, shown, after, use, there, later, took, mine });
};
/* A desk with a catalog of one's own in use, let into the team, for op16 to op18. */
const OWN = Object.assign({}, CAT_OLD.row, { leadSigned: false }), ALONE = { sealed: null, join: null, joined: null, leads: [] }, PORTO = "claims-porto.ec";
const letIn = (how, leads, cat) => Object.assign({ files: [(cat || CAT_NEW).row], view: Object.assign({}, ALONE, { leads: leads || [row(NEW)] }, how && { [how]: { team: NEW.team, file: PORTO } }) },
  cat && { texts: { "claims-lodz.ec": CAT_OLD.text, [PORTO]: cat.text } });
const ownDesk = () => desk(base({ view: ALONE, files: [OWN], keys: [{ keyId: NEW.keyId, public: NEW.pub }] }));
const question = page => page.evaluate(() => !!document.querySelector("#eCatalogOffer:not(.e-gone)"));
const revUsed = page => page.evaluate(() => { const c = localStorage.getItem("eCatalog"); return c ? JSON.parse(c).id + " " + JSON.parse(c).rev : ""; });
/* op16: an answer is for one membership: a team left, or that took this desk off, is asked about afresh. */
legs.op16 = async () => {
  const page = await ownDesk(), got = [];
  const say = async () => { await sleep(3500); got.push(await question(page)); if (got[got.length - 1]) await press(page, "#ecNo"); };
  await set(page, letIn("joined"));
  await say();
  await set(page, { view: ALONE });
  await set(page, letIn("joined"));
  await say();
  await set(page, { view: Object.assign({}, ALONE, { leads: [row(NEW, { removed: true })] }) });
  await set(page, letIn("opens"));
  await say();
  check(got.join() === "true,true,true" && await inUse(page) === "claims-lodz", "op16 refused, the question comes again after the team is left and joined again, and after it took this desk off and let it back", got);
  await page.close();
};
/* op17: the Yes loads the file as it stands, whether the newer revision came while the question waited or while it stood. */
legs.op17 = async () => {
  const CAT_TWO = catalogOf(NEW, "claims-porto", 2), newer = Object.assign({}, letIn(null, null, CAT_TWO));
  const waited = await ownDesk();
  await talk(waited, true);
  await set(waited, letIn("joined"));
  await sleep(1000);
  await set(waited, newer);
  await talk(waited, false); await sleep(3500);
  if (await question(waited)) await press(waited, "#ecYes");
  const first = await revUsed(waited);
  await waited.close();
  const stood = await ownDesk();
  await set(stood, letIn("joined"));
  await sleep(3500);
  const up = await question(stood);
  await set(stood, newer);
  await sleep(3500);
  const again = await question(stood);
  if (again) await press(stood, "#ecYes");
  const second = await revUsed(stood);
  await stood.close();
  check(first === "claims-porto 2" && up && again && second === "claims-porto 2", "op17 a newer revision that came while the question waited or stood is the one Yes loads", { first, up, again, second });
};
/* op18: the sample, listed no more on a team, goes as before while untouched; edited, it is kept. */
legs.op18 = async () => {
  const d = JSON.parse(fs.readFileSync(path.join(E.ROOT, "shell", "sample-catalog.ec"), "utf8")), file = "sample-catalog.ec";
  const mine = Object.assign({}, CAT_OLD.row, { name: file, id: d.id, rev: d.rev || 0, leadSigned: false, sha: "" });
  const start = () => desk(base({ view: ALONE, files: [mine], texts: { [file]: JSON.stringify(d), [PORTO]: CAT_NEW.text }, keys: [{ keyId: NEW.keyId, public: NEW.pub }], boot: file }));
  const run = async edit => {
    const page = await start();
    if (edit) await page.evaluate(() => { window.pack.removed = ["gone-reply"]; window.savePack(); });
    await set(page, { files: [CAT_NEW.row], view: Object.assign({}, ALONE, { leads: [row(NEW)] }) });
    await library(page);
    await press(page, "#mgCatList [data-ec-load]");
    if (await page.$("#ecYes")) await press(page, "#ecYes");
    const res = { use: await inUse(page), rows: (await rows(page)).length };
    await page.close();
    return res;
  };
  const untouched = await run(false), edited = await run(true);
  check(untouched.use === "claims-porto" && untouched.rows === 1 && edited.use === "claims-porto" && edited.rows === 2,
    "op18 an untouched sample leaves the list of a team's folder as before, and an edited one stays", { untouched, edited });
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
const EXPECTED = 30;
if (!process.argv[2] && checks !== EXPECTED) { fails++; console.log("  FAIL ran " + checks + " checks, expected " + EXPECTED); }
console.log("#counts checks=" + checks + " failed=" + fails + " expected=" + EXPECTED);
console.log((fails ? "FAIL" : "ok") + " desk-orders-page: " + (checks - fails) + "/" + checks + " checks");
process.exit(Math.min(fails, 63));
