/* A PERSON'S STORE, ITS KNOWN FAULTS: each leg plays one sequence that loses a person's work on today's code, and asserts what should
 * stand instead, so it turns green once mended. A named gate (npm run store-faults) runs every leg: node tests/desk-store-faults.mjs [f1 f2 ...];
 * the node chain runs the mended legs by name, each with its plant, until every leg is green and the chain runs the file whole.
 * The store's sync runs as the shell runs it: shell/main.js evaluated whole under stub electron (as tests/desk-store-shell.mjs does),
 * its own storeSyncOf, storeSyncLocal, storeSyncApply and patchDesk, with the relay channel stood in by a ferry that copies each
 * computer's place between their mirrors. Reset runs shell/desk-reset.cjs on a scratch folder; Clear runs local-memory.js's own
 * declarations over a storage model (as tests/test.js does). Node builtins only, no window, nothing written outside one scratch folder.
 * Each leg is one line with its own name; a control beside a leg runs the same sequence without the fault and must be green.
 * Each mend's deciding line carries a plant: its leg run again over a copy with the line undone must turn red (skipped under ETIUDA_PLANTS=off). */
process.removeAllListeners("warning");
process.on("warning", () => {});

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { shellText, shellMain, shellRequire } from "./shell-code.cjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const nodeRequire = createRequire(import.meta.url);
nodeRequire("./reg-stand.cjs").regStand(nodeRequire("node:child_process"), { policy: null });
const MAIN = shellText(ROOT);
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), "desk-store-faults-"));
const CHANNEL = nodeRequire(path.join(ROOT, "shell", "relay", "channel.cjs"));
const STORE = nodeRequire(path.join(ROOT, "shell", "sync", "store.cjs"));
const PLANTS_OFF = process.env.ETIUDA_PLANTS === "off";

/* A product file's text, or its planted copy while a plant runs: the shell's in memory, a module's required from a copy under WORK. */
const PLANTED = {};
let copies = 0;
const textOf = rel => (PLANTED[rel] !== undefined ? PLANTED[rel] : rel === "shell/main.js" ? MAIN : fs.readFileSync(path.join(ROOT, rel), "utf8"));
function moduleOf(rel) {
  if (PLANTED[rel] === undefined) return nodeRequire(path.join(ROOT, rel));
  const file = path.join(WORK, "plant-" + (++copies), path.basename(rel));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, PLANTED[rel]);
  return nodeRequire(file);
}

let asserted = 0, failed = 0, skipped = 0, recording = null;
function check(ok, line) {
  if (recording) { recording.push({ ok, line }); return; }
  asserted++;
  if (ok) console.log("  ok   " + line);
  else { failed++; console.log("  FAIL " + line); }
}
function skip(line) { if (recording) return; skipped++; console.log("  SKIP  " + line); }
const brief = o => JSON.stringify(o);

/* One clock for every shell booted here: the store's sync reads Date.now at each merge. */
const DAY = 24 * 60 * 60 * 1000;
const REAL_NOW = Date.now;
let skew = 0;
Date.now = () => REAL_NOW() + skew;

/* ---- the shell, evaluated whole; `fsWrap` stands in front of its file system ---- */
const TAIL = "\n__test.T = { patchDesk, sealCatalog, storeSyncLocal, storeSyncApply, storeSyncFolder, branchIdentity,"
  + " held: () => storeSyncHeld, storeSyncOf: relay => { relayLayer = relay; return storeSyncOf(); }, sync: () => storeSyncing,"
  + " keys: () => { if (deskKeys === undefined) deskKeys = readDesk(); return deskKeys; }, refused: () => deskRefused, seen: seeRefused };";
function boot(ud, fsWrap) {
  const noop = () => {};
  const inert = new Proxy(function () {}, { get: () => inert, set: () => true, apply: () => undefined, construct: () => inert });
  const safeStorage = {
    isEncryptionAvailable: () => true, getSelectedStorageBackend: () => "gnome_libsecret",
    encryptString: s => Buffer.from(Buffer.from(String(s), "utf8").map(b => b ^ 0x5a)),
    decryptString: b => Buffer.from(Buffer.from(b).map(x => x ^ 0x5a)).toString("utf8"),
  };
  const electron = {
    app: { getPath: () => ud, setPath: noop, requestSingleInstanceLock: () => true, quit: noop, on: noop, getVersion: () => "0.0.0", getLocale: () => "en",
      getPreferredSystemLanguages: () => ["en"], whenReady: () => new Promise(noop), commandLine: { appendSwitch: noop, hasSwitch: () => false },
      getLoginItemSettings: () => ({ openAtLogin: false, args: [], launchItems: [] }), setLoginItemSettings: noop, setAppUserModelId: noop,
      setJumpList: () => ({ result: "ok" }), getJumpListSettings: () => ({ minItems: 0 }) },
    ipcMain: { on: noop, handle: noop }, BrowserWindow: Object.assign(function () { return inert; }, { fromWebContents: () => inert, getAllWindows: () => [] }),
    Menu: { setApplicationMenu: noop, buildFromTemplate: t => ({ items: t, popup() {} }) }, dialog: inert, protocol: inert, session: inert, screen: inert,
    shell: inert, systemPreferences: inert, nativeTheme: { themeSource: "system" }, Notification: Object.assign(function () { return inert; }, { isSupported: () => false }),
    Tray: function () { return inert; }, nativeImage: { createFromPath: p => ({ path: p, isEmpty: () => false }) }, safeStorage,
    net: { fetch: () => Promise.reject(new TypeError("fetch failed")) },
  };
  const said = [], quiet = { log: s => said.push(String(s)), error: s => said.push(String(s)), warn: noop, info: noop, debug: noop };
  const holder = {}, fsMod = fsWrap ? fsWrap(nodeRequire("node:fs")) : null, main = textOf("shell/main.js");
  const SYNC = path.join(ROOT, "shell", "sync", "sync.cjs"), sync = PLANTED["shell/sync/sync.cjs"] !== undefined ? moduleOf("shell/sync/sync.cjs") : null;
  new Function("require", "__dirname", "__filename", "module", "exports", "console", "__test", "setTimeout", "clearTimeout", shellMain(main + TAIL))(
    shellRequire(n => (n === "electron" ? electron : (fsMod && (n === "fs" || n === "node:fs")) ? fsMod : sync && n === SYNC ? sync : nodeRequire(n)), path.join(ROOT, "shell"), main, { console: quiet }),
    path.join(ROOT, "shell"), path.join(ROOT, "shell", "main.js"), { exports: {} }, {}, quiet, holder, setTimeout, clearTimeout);
  return { T: holder.T, said };
}
/* A file system whose `fail(path)` answers true for each write it refuses, once each time it is armed. */
function failingFs(test) {
  return real => new Proxy(real, {
    get(target, prop) {
      if (prop === "writeFileSync") return (f, ...a) => { if (test(String(f))) throw Object.assign(new Error("busy"), { code: "EBUSY" }); return target.writeFileSync(f, ...a); };
      const v = target[prop];
      return typeof v === "function" ? v.bind(target) : v;
    }
  });
}

/* ---- a person's computers on one store: each a shell over its own folder, the relay a ferry between their mirrors ---- */
const RT = "a1b2c3d4e5f60718";
const STORE_KEYS = { s: crypto.randomBytes(32).toString("hex"), k: crypto.randomBytes(32).toString("hex") };
function channelStandIn(c) {
  return Object.assign({}, CHANNEL, { createChannel: opts => { c.onHere = opts.onHere; return { program: { loadTeamFile() {}, state: () => ({ sent: {} }) }, start() {}, kick() {}, stop: async () => {}, idle: async () => {} }; } });
}
function computer(name, o) {
  const c = { name, ud: (o && o.ud) || fs.mkdtempSync(path.join(WORK, name + "-")), fsWrap: o && o.fsWrap };
  Object.assign(c, boot(c.ud, c.fsWrap));
  const me = c.T.branchIdentity(true);
  c.id = me.id; c.pub = me.key;
  c.folder = c.T.storeSyncFolder();
  fs.mkdirSync(c.folder, { recursive: true });
  c.mirror = path.join(c.ud, "store", "mirror", RT);
  return c;
}
/* The same computer started again over its own folder: a new run of the shell. */
function restart(c, o) { return computer(c.name, Object.assign({ ud: c.ud, fsWrap: c.fsWrap }, o)); }
function look(all, c, made) {
  const sync = c.T.storeSyncOf(channelStandIn(c));
  sync.turn({ state: "on", made: made === true, store: { cert: true },
    keys: { rt: RT, s: STORE_KEYS.s, k: STORE_KEYS.k, url: "https://relay.test", rev: 1, devices: all.map(x => ({ id: x.id, pub: x.pub, desk: x.id })) } });
  c.onHere();
}
/* Each computer's place copied into every other's mirror, as the relay would carry it. */
function ferry(all) {
  for (const from of all) {
    const src = path.join(from.mirror, "desks", from.id);
    if (!fs.existsSync(src)) continue;
    for (const to of all) {
      if (to === from) continue;
      const dst = path.join(to.mirror, "desks", from.id);
      fs.rmSync(dst, { recursive: true, force: true });
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.cpSync(src, dst, { recursive: true });
    }
  }
}
function merge(all, c) { ferry(all); c.T.sync().merge(); ferry(all); }
const packOf = c => { try { return JSON.parse(c.T.keys().ePack || "{}"); } catch { return {}; } };
const ownIds = c => (packOf(c).custom || []).map(x => x.id).sort();
const card = (id, t) => ({ id, t: t || "Card " + id });
const putPack = (c, p) => c.T.patchDesk(JSON.stringify({ ePack: JSON.stringify(p) }));
/* Two computers of one person, synced, each holding own card u1. */
function pair() {
  const A = computer("A"), B = computer("B"), all = [A, B];
  putPack(A, { custom: [card("u1")] });
  look(all, A, true); ferry(all); look(all, B); ferry(all); merge(all, A);
  return { A, B, all };
}
function filesUnder(dir) {
  const out = [];
  const walk = d => { let names = []; try { names = fs.readdirSync(d); } catch { return; } for (const n of names) { const p = path.join(d, n); if (fs.statSync(p).isDirectory()) walk(p); else out.push(p); } };
  walk(dir);
  return out;
}
const holdsText = (c, text) => filesUnder(c.folder).concat(filesUnder(path.join(c.ud, "store", "kept"))).some(p => fs.readFileSync(p, "utf8").indexOf(text) >= 0);

/* (f1) A DESK READ FROM ITS BACKUP: desk.json damaged after a card synced, the backup older than the card. The desk opens from the
   backup, the ledger still names the card, and today the first merge publishes it as this computer's removal, taken by the other. */
function f1() {
  let { A, B, all } = pair();
  A = restart(A); all = [A, B];
  look(all, A);
  putPack(A, { custom: [card("u1"), card("u2")] });
  merge(all, A); merge(all, B);
  const bHad = ownIds(B).join();
  fs.writeFileSync(path.join(A.ud, "desk.json"), "{\"keys\": {\"ePack\": \"{\\\"cus");
  A = restart(A); all = [A, B];
  const restored = ownIds(A).join();
  look(all, A); merge(all, B); merge(all, A);
  const ok = bHad === "u1,u2" && restored === "u1" && ownIds(B).join() === "u1,u2" && ownIds(A).join() === "u1,u2";
  check(ok, "f1 a desk opened from a backup older than a synced card takes the card back from the store, and the other computer keeps it: "
    + brief({ bHad, restored, a: ownIds(A), b: ownIds(B) }));
}

/* (D2) f1 ACROSS A RESTART: the run that opens from the backup merges nothing (signed out, or the catalog folder not answering) and
   writes the desk (a setting), so the next start reads a desk.json that parses. What should stand: u2 on both, and nothing of the
   restore left once a merge has taken it. */
function d2() {
  let { A, B, all } = pair();
  A = restart(A); all = [A, B];
  look(all, A);
  putPack(A, { custom: [card("u1"), card("u2")] });
  merge(all, A); merge(all, B);
  const bHad = ownIds(B).join();
  fs.writeFileSync(path.join(A.ud, "desk.json"), "{\"keys\": {\"ePack\": \"{\\\"cus");
  A = restart(A); all = [A, B];
  const restored = ownIds(A).join();
  A.T.patchDesk(JSON.stringify({ eTheme: "dark" }));
  A = restart(A); all = [A, B];
  look(all, A); merge(all, B); merge(all, A); merge(all, B);
  const left = fs.readdirSync(path.join(A.ud, "store")).filter(n => /^restored/.test(n));
  const ok = bHad === "u1,u2" && restored === "u1" && ownIds(B).join() === "u1,u2" && ownIds(A).join() === "u1,u2" && !left.length;
  check(ok, "D2 a desk opened from its backup in a run that merged nothing, then started again, takes the card back and does not publish it as a removal: "
    + brief({ bHad, restored, a: ownIds(A), b: ownIds(B), left }));
}

/* (D2 hashed) THE RESTORE KEPT ACROSS A RESTART HOLDS NO COPY OF THE DESK: store/restored.json names the backup's items by hash alone,
   so a Clear made before the next merge leaves no card's text behind in it. */
function d2hashed() {
  let { A, B, all } = pair();
  A = restart(A); all = [A, B];
  look(all, A);
  putPack(A, { custom: [card("u1"), card("u2")] });
  merge(all, A); merge(all, B);
  fs.writeFileSync(path.join(A.ud, "desk.json"), "{\"keys\": {\"ePack\": \"{\\\"cus");
  A = restart(A); all = [A, B];
  const file = path.join(A.ud, "store", "restored.json");
  const text = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
  const kept = text.length > 0, carries = text.indexOf("Card u1") >= 0;
  look(all, A); merge(all, B); merge(all, A); merge(all, B);
  const ok = kept && !carries && ownIds(A).join() === "u1,u2" && ownIds(B).join() === "u1,u2";
  check(ok, "D2 hashed the restore kept in store/restored.json names the backup's items by hash, holding no card's text, and still takes the card back: "
    + brief({ kept, carries, a: ownIds(A), b: ownIds(B) }));
}
/* (D2 unread) A RESTORE FILE THAT DOES NOT READ AS ONE is kept aside beside itself, named by its bytes, and said, to the page as a desk
   file kept aside is, and across a start until seen; the start goes on. */
function d2unread() {
  let { A, B, all } = pair();
  const store = path.join(A.ud, "store"), bytes = "{\"not\": \"a restore";
  fs.writeFileSync(path.join(store, "restored.json"), bytes);
  A = restart(A); all = [A, B];
  look(all, A); merge(all, A); merge(all, B);
  const aside = fs.readdirSync(store).filter(n => /^restored\.unread-[0-9a-f]{12}\.json$/.test(n));
  const same = aside.length === 1 && fs.readFileSync(path.join(store, aside[0]), "utf8") === bytes;
  const left = fs.existsSync(path.join(store, "restored.json")), said = A.said.some(l => /restored\.json/.test(l) && /kept aside/.test(l));
  const toPage = r => (r || []).filter(x => x && x.restore === true && aside.length === 1 && x.kept === path.join(store, aside[0])).length;
  const page = toPage(A.T.refused());
  A.T.patchDesk(JSON.stringify({ eTheme: "dark" }));
  A = restart(A); all = [A, B];
  const again = toPage(A.T.refused());
  const ok = same && !left && said && page === 1 && again === 1 && ownIds(A).join() === "u1" && ownIds(B).join() === "u1";
  check(ok, "D2 unread a store/restored.json that does not read as a restore is kept aside beside itself and said, to the page and again at the next start, and the start goes on: "
    + brief({ aside: aside.length, same, left, said, page, again, a: ownIds(A), b: ownIds(B) }));
}

/* (D2 order) A DESK OPENED FROM ITS BACKUP WHILE A RESTORE'S MARK IS STILL UNSEEN: the page shows the first entry, so the desk's own
   comes first, and dismissing it marks only it seen; the mark's entry stays, and is said again at the next start. A backup is
   rotated once a run, so the mark reaches desk.bak1.json in the second run's write. */
function d2order() {
  let { A, B, all } = pair();
  fs.writeFileSync(path.join(A.ud, "store", "restored.json"), "{\"not\": \"a restore");
  A = restart(A); all = [A, B];
  A.T.keys();
  A.T.patchDesk(JSON.stringify({ eTheme: "dark" }));
  A = restart(A); all = [A, B];
  A.T.keys();
  A.T.patchDesk(JSON.stringify({ eTheme: "light" }));
  fs.writeFileSync(path.join(A.ud, "desk.json"), "{\"keys\": {\"ePack\": \"{\\\"cus");
  A = restart(A); all = [A, B];
  A.T.keys();
  const kinds = () => A.T.refused().map(r => (r.restore === true ? "mark" : r.restored ? "backup" : "fresh"));
  const first = kinds(), shown = A.T.refused()[0];
  A.T.seen(shown ? shown.kept : "");
  const left = kinds();
  A = restart(A); all = [A, B];
  A.T.keys();
  const next = kinds();
  const ok = first.join() === "backup,mark" && left.join() === "mark" && next.join() === "mark";
  check(ok, "D2 order a desk opened from its backup while a restore's mark is unseen is said first, and its dismissal leaves the mark's entry to be said: "
    + brief({ first, left, next }));
}

/* (R1) A BACKUP OLDER THAN A REMOVAL: B removes own card u2 and A takes the removal; A's desk.json is damaged and A opens from the
   backup written before the take, which still holds u2. What should stand: u2 stays removed on both computers. */
function r1() {
  let { A, B, all } = pair();
  putPack(A, { custom: [card("u1"), card("u2")] });
  merge(all, A); merge(all, B);
  const bHad = ownIds(B).join();
  A = restart(A); all = [A, B];
  look(all, A);
  putPack(B, { custom: [card("u1")] });
  merge(all, B); merge(all, A);
  const aTook = ownIds(A).join();
  fs.writeFileSync(path.join(A.ud, "desk.json"), "{\"keys\": {\"ePack\": \"{\\\"cus");
  A = restart(A); all = [A, B];
  const restored = ownIds(A).join();
  look(all, A); merge(all, A); merge(all, B); merge(all, A);
  const ok = bHad === "u1,u2" && aTook === "u1" && restored === "u1,u2" && ownIds(A).join() === "u1" && ownIds(B).join() === "u1";
  check(ok, "R1 a desk opened from a backup that predates a removal the store holds does not bring the removed card back on either computer: "
    + brief({ bHad, aTook, restored, a: ownIds(A), b: ownIds(B) }));
}

/* (R1b) A BACKUP OLDER THAN A BUILT-IN CARD'S REMOVAL: A edits built-in card c1; B takes it, then removes c1 (removeCard drops the edit
   with it); A takes the removal. A's desk.json is damaged and A opens from the backup written before the take: c1's edit, no removal.
   What should stand: c1 removed on both, with no edit, so f9 never reads the edit as another computer's and brings the card back. */
function r1b() {
  let { A, B, all } = pair();
  putPack(A, { custom: [card("u1")], overrides: { c1: { t: "A's edit" } } });
  merge(all, A); merge(all, B);
  const bHad = JSON.stringify(packOf(B).overrides || {});
  A = restart(A); all = [A, B];
  look(all, A);
  putPack(B, { custom: [card("u1")], removed: ["c1"] });
  merge(all, B); merge(all, A);
  const end = c => ({ removed: packOf(c).removed || [], overrides: Object.keys(packOf(c).overrides || {}) });
  const aTook = end(A);
  fs.writeFileSync(path.join(A.ud, "desk.json"), "{\"keys\": {\"ePack\": \"{\\\"cus");
  A = restart(A); all = [A, B];
  const restored = end(A);
  look(all, A); merge(all, A); merge(all, B); merge(all, A);
  const gone = e => e.removed.indexOf("c1") >= 0 && e.overrides.indexOf("c1") < 0;
  const ok = bHad.indexOf("A's edit") >= 0 && gone(aTook) && !gone(restored) && gone(end(A)) && gone(end(B));
  check(ok, "R1b a desk opened from a backup older than a built-in card's removal does not bring the card back, edited, on either computer: "
    + brief({ aTook, restored, a: end(A), b: end(B) }));
}

/* (f2) A PAGE WRITE THAT FAILS: the sync put card u2 on A's desk; the page writes its own copy, which lacks u2, and the desk file
   refuses that write once. Today the write consumed what the sync had taken, so the retry lands without taking it back, and the next
   merge publishes u2's absence as A's removal. The control runs the same write with no refusal. */
function f2(fault) {
  let armed = false;
  const fsWrap = failingFs(f => armed && /[\\/]desk\.json\.[^\\/]*\.tmp$/.test(f) && !(armed = false));
  const A = computer("A", { fsWrap }), B = computer("B"), all = [A, B];
  putPack(A, { custom: [card("u1")] });
  look(all, A, true); ferry(all); look(all, B); ferry(all); merge(all, A);
  putPack(B, { custom: [card("u1"), card("u2")] });
  merge(all, B); merge(all, A);
  const aTook = ownIds(A).join();
  const page = JSON.stringify({ ePack: JSON.stringify({ custom: [card("u1"), card("u3")] }) }), took = JSON.stringify({ ePack: 0 });
  armed = fault;
  const first = A.T.patchDesk(page, { from: 7, took });
  const second = fault ? A.T.patchDesk(page, { from: 7, took }) : null;
  merge(all, A); merge(all, B); merge(all, A);
  const ok = aTook === "u1,u2" && first === !fault && (!fault || second === true) && ownIds(B).join() === "u1,u2,u3" && ownIds(A).join() === "u1,u2,u3";
  check(ok, (fault ? "f2 a page write the desk file refused once, then written, still gives back what the sync had taken, so the other computer keeps u2: "
    : "f2 control: the same page write with no refusal gives back u2 and both computers hold u1, u2, u3: ")
    + brief({ aTook, first, second, a: ownIds(A), b: ownIds(B) }));
}

/* (f3) A HALF-WRITTEN CATALOG: another program's save of a synced catalog stops halfway. Today the half travels as a new version and
   replaces the complete file on the other computer, with no copy kept. */
function f3() {
  const { A, B, all } = pair();
  const whole = JSON.stringify({ kind: "etiuda-catalog", format: 2, id: "notes", rev: 1, cards: [{ id: "n1", t: "the whole file " + "x".repeat(400) }] });
  fs.writeFileSync(path.join(A.folder, "Notes.ec"), whole);
  merge(all, A); merge(all, B);
  const bHad = fs.existsSync(path.join(B.folder, "Notes.ec")) && fs.readFileSync(path.join(B.folder, "Notes.ec"), "utf8") === whole;
  fs.writeFileSync(path.join(A.folder, "Notes.ec"), whole.slice(0, whole.length >> 1));
  merge(all, A); merge(all, B);
  const bNow = fs.readFileSync(path.join(B.folder, "Notes.ec"), "utf8");
  const ok = bHad && bNow === whole;
  check(ok, "f3 a catalog half written on one computer leaves the other's complete file in place: "
    + brief({ bHad, bLength: bNow.length, whole: whole.length }));
  const again = whole.replace("the whole file", "the file saved whole again");
  fs.writeFileSync(path.join(A.folder, "Notes.ec"), again);
  merge(all, A); merge(all, B);
  const bThen = fs.readFileSync(path.join(B.folder, "Notes.ec"), "utf8");
  check(bThen === again, "f3 the same catalog saved whole again travels to the other computer: " + brief({ bLength: bThen.length, again: again.length }));
}

/* (f3 kinds) Every kind of .ec the person's catalog folder can hold, each made by this tree's own writer, reads whole to the store's sync,
   and the first half of each is held: the export's v2 text (catalog-file.js, catalogToV2 written as it writes it), a signed edition (its sig
   over v2SignedBytes), a team's sealed envelope (shell/main.js sealCatalog), a format 1 file (tools/catalog-v2 toV1), and the shipped
   sample as it ships, its byte order mark before it as a second form. */
const V2 = await import(pathToFileURL(path.join(ROOT, "src", "modules", "catalog-v2.js")).href);
const V1 = await import(pathToFileURL(path.join(ROOT, "tools", "catalog-v2", "v2-to-v1.mjs")).href);
function f3kinds() {
  const sample = fs.readFileSync(path.join(ROOT, "shell", "sample-catalog.ec"), "utf8");
  const doc = V2.catalogToV2(V2.catalogFromV2(JSON.parse(sample)));
  const plainText = JSON.stringify(doc, null, 1) + "\n";
  const pair = crypto.generateKeyPairSync("ed25519"), pub = pair.publicKey.export({ format: "der", type: "spki" }).subarray(-32).toString("hex");
  const signed = Object.assign({}, doc, { sig: { alg: V2.V2_SIG_ALG, keyId: pub } });
  signed.sig.value = crypto.sign(null, Buffer.from(V2.v2SignedBytes(signed)), pair.privateKey).toString("hex");
  const signedText = JSON.stringify(signed, null, 1) + "\n";
  const { T } = boot(fs.mkdtempSync(path.join(WORK, "kinds-")));
  const kinds = {
    "plain.ec": plainText, "signed.ec": signedText,
    "sealed.ec": JSON.stringify(T.sealCatalog(crypto.randomBytes(32), "t-0123456789abcdef", 1, signedText)),
    "format1.ec": JSON.stringify(V1.toV1(doc).catalog), "sample.ec": sample, "sample-bom.ec": "\uFEFF" + sample,
  };
  const SY = moduleOf("shell/sync/sync.cjs");
  const held = [], whole = SY.localItems({}, kinds, held);
  const halves = {};
  for (const n of Object.keys(kinds)) halves[n] = kinds[n].slice(0, kinds[n].length >> 1);
  const heldHalf = [], half = SY.localItems({}, halves, heldHalf);
  const read = Object.keys(kinds).filter(n => whole["f:" + n] === kinds[n]);
  const heldNames = Object.keys(kinds).filter(n => heldHalf.indexOf("f:" + n) >= 0 && !("f:" + n in half));
  check(read.length === Object.keys(kinds).length && !held.length && heldNames.length === Object.keys(kinds).length,
    "f3 every kind of catalog the folder holds reads whole, and the first half of each is held: " + brief({ read, held, heldHalf: heldNames }));
}

/* (f6) TWO NAMES ONE FILE: on a volume that folds case, A makes Notes.ec and B makes notes.ec, each its own catalog. The ledger holds
   two items; B's folder holds one file. Today A's arrives over B's, and B's bytes are kept nowhere. */
function f6() {
  if (process.platform !== "win32") { skip("f6 two catalogs whose names differ only in case (a volume that folds case: Windows)"); return; }
  const { A, B, all } = pair();
  const mineA = JSON.stringify({ kind: "etiuda-catalog", format: 2, id: "a", rev: 1, cards: [{ id: "a1", t: "made on A" }] });
  const mineB = JSON.stringify({ kind: "etiuda-catalog", format: 2, id: "b", rev: 1, cards: [{ id: "b1", t: "made on B" }] });
  fs.writeFileSync(path.join(A.folder, "Notes.ec"), mineA);
  fs.writeFileSync(path.join(B.folder, "notes.ec"), mineB);
  merge(all, A); merge(all, B);
  const ok = holdsText(B, "made on B") && holdsText(B, "made on A");
  check(ok, "f6 two catalogs whose names differ only in case both stay on the computer that folds case, in its folder or kept aside: "
    + brief({ names: fs.readdirSync(B.folder), madeOnB: holdsText(B, "made on B"), madeOnA: holdsText(B, "made on A") }));
  fs.unlinkSync(path.join(A.folder, "Notes.ec"));
  merge(all, A); merge(all, B);
  const bOwn = fs.existsSync(path.join(B.folder, "notes.ec")) && fs.readFileSync(path.join(B.folder, "notes.ec"), "utf8") === mineB;
  check(bOwn, "f6 the other computer's removal of its catalog leaves the one whose name differs only in case in place: " + brief({ names: fs.readdirSync(B.folder) }));
}

/* (f8) A REMOVAL MERGED LATE: A deletes own card u1 and quits before the merge; three days on B edits u1; three weeks on A starts
   again. Today A's removal is stamped when it is merged, so it stands over B's later edit, which gives way on every computer and is
   only kept aside on B. The control merges A's removal at once, B not yet reading it, and B's later edit stands. */
function f8(late) {
  let { A, B, all } = pair();
  merge(all, B);
  putPack(A, { custom: [] });
  if (!late) A.T.sync().merge();
  skew += 3 * DAY;
  if (!late) { putPack(B, { custom: [card("u1", "edited on B, later")] }); B.T.sync().merge(); ferry(all); }
  else { putPack(B, { custom: [card("u1", "edited on B, later")] }); merge(all, B); }
  skew += 18 * DAY;
  A = restart(A); all = [A, B];
  look(all, A); merge(all, B); merge(all, A);
  const tOf = c => ((packOf(c).custom || []).find(x => x.id === "u1") || {}).t || null;
  const keptB = (B.T.sync().state().kept || []).length;
  skew = 0;
  const ok = tOf(B) === "edited on B, later" && tOf(A) === "edited on B, later";
  check(ok, (late ? "f8 an edit made after a removal that waited unmerged stands on both computers: "
    : "f8 control: an edit made after a removal merged at once stands on both computers: ") + brief({ a: tOf(A), b: tOf(B), keptB }));
}

/* (f9) A BUILT-IN CARD DELETED WHILE EDITED ELSEWHERE: A deletes card c9 (pack.removed, favourites.js removeCard) while B edits it
   (pack.overrides). The two are separate items and merge without a conflict; today the edit is kept in the pack but shown nowhere,
   since rebuild skips a removed card, and no version is kept for the person to choose. */
function f9() {
  const { A, B, all } = pair();
  merge(all, B);
  putPack(A, { custom: [card("u1")], removed: ["c9"] });
  putPack(B, { custom: [card("u1")], overrides: { c9: { t: "edited on B" } } });
  merge(all, A); merge(all, B); merge(all, A);
  const shown = c => { const p = packOf(c); return !(p.removed || []).includes("c9") && !!(p.overrides && p.overrides.c9); };
  const kept = c => (c.T.sync().state().kept || []).length;
  const ok = shown(B) || kept(B) > 0 || kept(A) > 0;
  check(ok, "f9 a card deleted on one computer and edited on the other leaves the edit shown or kept as a version to choose: "
    + brief({ a: packOf(A), b: packOf(B), keptA: kept(A), keptB: kept(B) }));
}

/* (r3, f6 meeting f3) Computer W, whose folder folds case, holds Harbour.ec held back from the sync: past the size cap, or half saved.
   Another computer, whose folder does not fold, holds a different catalog harbour.ec. W merges it through its own storeSyncLocal, mergeOnce
   with fold, and storeSyncApply on this disk: W's file is not written over, and the other's is kept as a version. The control: a whole
   Harbour.ec, read. */
function r3(kind) {
  if (process.platform !== "win32") { skip("r3 " + kind + " a held catalog meeting another computer's whose name differs only in case (a volume that folds case: Windows)"); return; }
  const SY = moduleOf("shell/sync/sync.cjs");
  const W = computer("W" + kind);
  const MINE = JSON.stringify({ kind: "etiuda-catalog", format: 2, id: "harbour-big", cards: [{ id: "c1", t: "the person's work in progress" }], pad: kind === "big" ? "x".repeat(21 * 1024 * 1024) : "" });
  const THEIRS = JSON.stringify({ kind: "etiuda-catalog", format: 2, id: "harbour-small", cards: [] });
  const ON_DISK = kind === "half" ? MINE.slice(0, Math.floor(MINE.length / 2)) : MINE;
  const L = "k-" + "c".repeat(16), F = "f:harbour.ec";
  fs.writeFileSync(path.join(W.folder, "Harbour.ec"), ON_DISK);
  const local = W.T.storeSyncLocal(), held = W.T.held().slice();
  const lr = SY.mergeOnce({ me: L, now: 100, state: { ledger: {}, kept: [] }, local: { [F]: THEIRS }, theirs: [] });
  const theirs = [SY.syncRead(lr.own[SY.syncRel(L)], L)];
  const fileOf = (by, item) => (by === L && item === F ? THEIRS : null);
  const r = SY.mergeOnce({ me: W.id, now: 200, state: { ledger: {}, kept: [] }, local, held, theirs, fileOf, fold: true });
  const failed = W.T.storeSyncApply(r.patch, r.copies);
  const names = fs.readdirSync(W.folder).filter(n => /\.ec$/i.test(n));
  const now = fs.readFileSync(path.join(W.folder, names[0]), "utf8");
  const copied = r.copies.some(c => c.item === F && c.value === THEIRS);
  const what = { big: "a held Harbour.ec past the 20 MB cap", half: "a half-saved Harbour.ec, held back (f3)", whole: "control: a whole Harbour.ec, read" }[kind];
  check(now === ON_DISK && copied, "r3 " + what + ", on a case-folding folder, is not written over by another computer's harbour.ec, which is kept as a version: "
    + brief({ inLocal: !!local["f:Harbour.ec"], held, patched: Object.keys(r.patch), copies: r.copies.map(c => c.item), failed, names,
      harbourNow: now === ON_DISK ? "as it stood" : now === THEIRS ? "the other computer's harbour.ec" : now.slice(0, 40) }));
}

/* (f9 control) A card one computer holds both removed and edited, written there together, stays removed on the computer that takes it:
   only a removal and an edit written by two computers bring the card back. */
function f9control() {
  const { A, B, all } = pair();
  merge(all, B);
  putPack(A, { custom: [card("u1")], removed: ["c9"], overrides: { c9: { t: "edited on A" } } });
  merge(all, A); merge(all, B); merge(all, A);
  const removed = c => (packOf(c).removed || []).includes("c9");
  check(removed(A) && removed(B), "f9 control: a card removed and edited on one computer stays removed on both: " + brief({ a: packOf(A), b: packOf(B) }));
}

/* (f9 intent) The same for a built-in intent: A deletes intent i9 (pack.intentRemoved, favourites.js) while B edits it (pack.intentOverrides);
   the edit brings the intent back on both. The control: an intent removed and edited on one computer stays removed on both. */
function f9intent(sameComputer) {
  const { A, B, all } = pair();
  merge(all, B);
  if (sameComputer) putPack(A, { custom: [card("u1")], intentRemoved: ["i9"], intentOverrides: { i9: { t: "edited on A" } } });
  else {
    putPack(A, { custom: [card("u1")], intentRemoved: ["i9"] });
    putPack(B, { custom: [card("u1")], intentOverrides: { i9: { t: "edited on B" } } });
  }
  merge(all, A); merge(all, B); merge(all, A);
  const removed = c => (packOf(c).intentRemoved || []).includes("i9");
  const edited = c => { const o = packOf(c).intentOverrides; return !!(o && o.i9 && o.i9.t === "edited on B"); };
  if (sameComputer) check(removed(A) && removed(B), "f9 intent control: an intent removed and edited on one computer stays removed on both: " + brief({ a: packOf(A), b: packOf(B) }));
  else check(!removed(A) && !removed(B) && edited(A) && edited(B), "f9 intent: an intent deleted on one computer and edited on the other comes back with the edit on both: "
    + brief({ a: packOf(A), b: packOf(B) }));
}

/* (f4) BRING BACK AFTER NEW WORK: Clear, then a new own card and a tab opened while the one open at the clear is closed, then Bring
   back local changes. Today the held layer and the tabs saved at the clear are put back whole, and the card and the tab made since are gone. local-memory.js's declarations run over a storage model, as tests/test.js runs them. */
function extractDecl(src, marker) {
  const at = src.indexOf(marker);
  if (at < 0) throw new Error("extractDecl: marker not found: " + marker);
  const isFn = /^function\b/.test(marker);
  let par = 0, brk = 0, brc = 0, sawBrace = false;
  for (let i = at; i < src.length; i++) {
    const ch = src[i];
    if (ch === "(") par++; else if (ch === ")") par--;
    else if (ch === "[") brk++; else if (ch === "]") brk--;
    else if (ch === "{") { brc++; sawBrace = true; }
    else if (ch === "}") { brc--; if (isFn && sawBrace && !par && !brk && !brc) return src.slice(at, i + 1); }
    else if (ch === ";" && !par && !brk && !brc && !isFn) return src.slice(at, i + 1);
  }
  throw new Error("extractDecl: unterminated declaration: " + marker);
}
function f4world(pack, at) {
  const src = textOf("src/modules/local-memory.js");
  const LAYER = extractDecl(fs.readFileSync(path.join(ROOT, "src", "modules", "storage.js"), "utf8"), "const LAYER_KEYS=").replace(/^const LAYER_KEYS=/, "").replace(/;\s*$/, "");
  const markers = ["function catalogKeep(", "const CLEAR_KEEP_LAYER=", "const CLEAR_KEEP_PACK=", "function packKept(", "function keepKeys(", "function putBack(",
    "let clearedHold=", "function heldIntentIds(", "const tabsAside=", "function clearedHeld(", "function clearLocalMemory(", "function mergeById(", "function heldInto(", "function tabsInto(",
    "function heldWithIds(", "function bringBackCleared("];
  const w = { ls: { "eab12~Pack": JSON.stringify(pack), eLayers: "[\"eab12~\"]" }, ss: {}, layer: "eab12~" };
  const session = ids => JSON.stringify({ v: 1, tabs: ids.map(id => ({ id, pax: "" })), activeTabId: ids[ids.length - 1], order: ids, screens: [] });
  w.ss.eSessionTabs = session(["t-a"]);
  const F = new Function("E_CATALOG_STORE", "E_CATALOG_KEY", "E_NS", "nsKey", "hooks", "flushStats", "clearTimeout", "tabSaveTimer",
    "saveTabSession", "ssGet", "ssSet", "ssDel", "TAB_KEY", "lsGet", "lsSet", "lsDel", "eLayers", "offerUndo", "LAYER_KEYS", "edCatalogTaken",
    "originOf", "syncClearKind", "document", "eLayer", "intentIdAt",
    markers.map(m => extractDecl(src, m)).join("\n") + "\nreturn { clearLocalMemory, bringBackCleared, clearedHeld };")(
    "eCatalog", "eCatalogOk", "e", k => "e" + k, { flushPillState() {}, restartDesk() {} }, () => {}, () => {}, null, () => {},
    k => (k in w.ss ? w.ss[k] : null), (k, v) => { w.ss[k] = String(v); }, k => { delete w.ss[k]; }, "eSessionTabs",
    k => (k in w.ls ? w.ls[k] : null), (k, v) => { w.ls[k] = String(v); return true; }, k => { delete w.ls[k]; }, () => ["eab12~"],
    () => {}, JSON.parse(LAYER), () => {}, () => () => null, () => "", { getElementById: () => null }, () => w.layer, i => "t:s" + i);
  return { w, F, session };
}
function f4() {
  const { w, F, session } = f4world({ custom: [{ id: "u1" }], searchMisses: 3 });
  F.clearLocalMemory();
  const cleared = JSON.parse(w.ls["eab12~Pack"] || "{}");
  w.ls["eab12~Pack"] = JSON.stringify(Object.assign({}, cleared, { custom: [{ id: "u2" }] }));
  w.ss.eSessionTabs = session(["t-b"]);
  const brought = F.bringBackCleared();
  const ids = (JSON.parse(w.ls["eab12~Pack"] || "{}").custom || []).map(x => x.id).sort();
  let tabs = null;
  try { tabs = JSON.parse(w.ss.eSessionTabs); } catch { tabs = null; }
  const tabIds = tabs && Array.isArray(tabs.tabs) ? tabs.tabs.map(x => x.id).join() : "", front = tabs ? tabs.activeTabId : "";
  check(brought === true && ids.join() === "u1,u2" && tabIds === "t-b,t-a" && front === "t-b",
    "f4 Bring back local changes after a card made and a tab opened since the clear keeps both beside the ones brought back, the tab in front staying in front: "
    + brief({ brought, ids, tabIds, front }));
}

/* (f4 scope) A CONVERSATION IS ITS CATALOG'S: cleared over one catalog and brought back over another, the layers come back and the
   conversations held at the clear stay out of the other's tabs, whose scenarios at the same positions mean something else. They are still
   held, offered again once their own catalog is in use, and come back there naming their scenarios by id. */
function f4scope() {
  const run = sameCatalog => {
    const { w, F } = f4world({ custom: [{ id: "u1" }] });
    w.ss.eSessionTabs = JSON.stringify({ v: 1, tabs: [{ id: "t-a", pax: "Anna", intentIdxs: [1] }], activeTabId: "t-a", order: ["t-a"], screens: [] });
    F.clearLocalMemory();
    if (!sameCatalog) w.layer = "ecd34~";
    w.ss.eSessionTabs = JSON.stringify({ v: 1, tabs: [{ id: "t-b", pax: "" }], activeTabId: "t-b", order: ["t-b"], screens: [] });
    F.bringBackCleared();
    const tabsNow = () => {
      let tabs = null;
      try { tabs = JSON.parse(w.ss.eSessionTabs); } catch { tabs = null; }
      return tabs && Array.isArray(tabs.tabs) ? tabs.tabs.map(x => x.id + (x.intentIds ? "=" + x.intentIds.join("+") : "")).join() : "";
    };
    const first = { tabs: tabsNow(), layer: /u1/.test(w.ls["eab12~Pack"] || ""), offered: F.clearedHeld() };
    if (sameCatalog) return first;
    w.layer = "eab12~";
    w.ss.eSessionTabs = JSON.stringify({ v: 1, tabs: [{ id: "t-c", pax: "" }], activeTabId: "t-c", order: ["t-c"], screens: [] });
    const offered = F.clearedHeld(), brought = F.bringBackCleared();
    return Object.assign(first, { back: { offered, brought, tabs: tabsNow(), after: F.clearedHeld() } });
  };
  const other = run(false), own = run(true);
  check(other.tabs === "t-b" && other.layer && !other.offered && other.back.offered && other.back.brought && other.back.tabs === "t-c,t-a=t:s1" && !other.back.after
      && own.tabs === "t-b,t-a=t:s1" && own.layer && !own.offered,
    "f4 Bring back over another catalog brings the layers back and adds none of the conversations held at the clear; they are offered again over"
    + " their own catalog and come back there, their scenarios named by id; over its own at once: " + brief({ other, own }));
}

/* (f4 open) A CONVERSATION BEGUN SINCE THE CLEAR KEEPS ITS SCENARIO: what comes back moves the places its own scenario stands at, so each
   open tab names its scenarios by id, read before anything moves. */
function f4open() {
  const { w, F } = f4world({ custom: [{ id: "u1" }] });
  w.ss.eSessionTabs = JSON.stringify({ v: 1, tabs: [{ id: "t-a", intentIdxs: [2] }], activeTabId: "t-a", order: ["t-a"], screens: [] });
  F.clearLocalMemory();
  w.ss.eSessionTabs = JSON.stringify({ v: 1, tabs: [{ id: "t-b", intentIdxs: [1, 3] }, { id: "t-c", intentIdxs: [] }], activeTabId: "t-b", order: ["t-b", "t-c"], screens: [] });
  F.bringBackCleared();
  const got = JSON.parse(w.ss.eSessionTabs).tabs.map(x => x.id + "=" + (x.intentIds ? x.intentIds.join("+") : "by place")).join();
  check(got === "t-b=t:s1+t:s3,t-c=,t-a=t:s2", "f4 Bring back names the scenarios of every conversation open now by id, as it does those it gives back: " + got);
}

/* (f4 facts) Quick facts set, a clear, then a save of another reply: the save writes facts:null, and Bring back puts the held text back
   while the reply made since stays. */
function f4facts() {
  const { w, F } = f4world({ custom: [{ id: "u1" }], facts: "my own quick facts", searchMisses: 3 });
  F.clearLocalMemory();
  const cleared = JSON.parse(w.ls["eab12~Pack"] || "{}");
  w.ls["eab12~Pack"] = JSON.stringify(Object.assign({}, cleared, { custom: [{ id: "u2" }], facts: null }));
  const brought = F.bringBackCleared();
  const pack = JSON.parse(w.ls["eab12~Pack"] || "{}");
  const ids = (pack.custom || []).map(x => x.id).sort();
  check(brought === true && pack.facts === "my own quick facts" && ids.join() === "u1,u2",
    "f4 Bring back local changes after the clear and a save of another reply, which writes the facts as none, returns the personal quick facts and keeps the reply made since: "
    + brief({ brought, facts: pack.facts, ids }));
}

/* (f10) DELETING THE LOADED CATALOG puts it down, and every open conversation goes with it: the question says how many, in the words the
   window's close uses. A catalog not loaded takes no conversation, and none working says nothing. askDeleteCatalog runs over a page model. */
function f10(how) {
  const offer = textOf("src/modules/catalog-offer.js"), tabsSrc = textOf("src/modules/tabs.js");
  const imports = (/import \{([^}]*)\} from "\.\/tabs\.js";/.exec(offer) || [, ""])[1].split(",").map(x => x.trim());
  check(["tabs", "snapshotActiveTab", "tabHasWork"].every(n => imports.includes(n)), "f10 catalog-offer.js imports what its question counts the conversations by: " + brief({ imports }));
  const made = [];
  const node = () => ({ innerHTML: "", className: "", id: "", setAttribute() {}, addEventListener() {}, remove() {}, querySelector: () => ({ focus() {}, onclick: null }) });
  const doc = { getElementById: () => null, createElement: () => { const n = node(); made.push(n); return n; }, body: { appendChild() {} } };
  const tabs = how.working.map(w => ({ pax: w ? "a reply in progress" : "" }));
  const row = { classList: { contains: c => c === "is-loaded" && how.loaded }, querySelector: () => ({ hasAttribute: () => false }) };
  const run = new Function("document", "ecRowOf", "binWords", "esc", "t", "hangBubble", "dismissNode", "deleteCatalogFile", "tabs", "snapshotActiveTab",
    extractDecl(tabsSrc, "function tabHasWork(") + "\n" + extractDecl(offer, "function askDeleteCatalog(") + "\nreturn askDeleteCatalog;")(
    doc, () => row, () => ({ goes: "The file goes to the Recycle Bin.", first: "It is ejected first, and the file goes to the Recycle Bin." }), s => String(s), s => s,
    () => {}, () => {}, () => {}, tabs, () => {});
  run("shop.ec", true);
  const text = (made[0] ? made[0].innerHTML.match(/<p>[^<]*<\/p>/g) || [] : []).map(p => p.replace(/<\/?p>/g, ""));
  const lost = text.filter(x => /will be lost/.test(x));
  check(JSON.stringify(lost) === JSON.stringify(how.say), "f10 deleting " + how.what + " says " + (how.say.length ? how.say[0] : "nothing of conversations") + ": " + brief({ text }));
}

/* (f11) A CONVERSATION NAMED, OR HOLDING ONLY THE REPLIES COPIED IN IT, IS WORK: the page's judgement (tabs.js tabHasWork), which a
   revision waits on, and the shell's (tabsWork), by which an account's end seals the conversations and its return brings them back, agree. */
function f11() {
  const tabsSrc = textOf("src/modules/tabs.js"), main = textOf("shell/main.js");
  const page = new Function(extractDecl(tabsSrc, "function tabHasWork(") + "\nreturn tabHasWork;")();
  const shell = new Function(extractDecl(main, "function tabsWork(") + "\nreturn tabsWork;")();
  const named = { id: "t1", customName: "Order 4471", pax: "", path: [], log: [] };
  const copied = { id: "t2", pax: "", path: ["c1"], log: [{ id: "c1", at: 1, l: "en", b: 0 }] };
  const blank = { id: "t3", pax: "", customName: " ", path: [], log: [] };
  const pageSays = [named, copied, blank].map(page), shellSays = shell(JSON.stringify({ v: 1, tabs: [named, copied, blank] })).map(t => t.id);
  check(pageSays.join() === "true,true,false" && shellSays.join() === "t1,t2",
    "f11 a conversation with a name of its own, or only replies copied in it, is work to the page and to the shell, and a blank one is not: " + brief({ pageSays, shellSays }));
}

/* (f5) A RESET THAT CANNOT DISARM: the pass completes but the pending marker will not unlink that once. Today the pass answers done,
   the marker stays, and the next start runs the whole reset again over the desk made since. Stop the reset, the same. */
function f5(how) {
  const user = fs.mkdtempSync(path.join(WORK, "reset-"));
  fs.writeFileSync(path.join(user, "desk.json"), "{\"keys\":{}}");
  const marker = path.join(user, "reset-pending.json");
  const RESET = moduleOf("shell/desk-reset.cjs");
  const staged = RESET.stageReset({ userData: user });
  const unlink = fs.unlinkSync;
  fs.unlinkSync = p => { if (path.resolve(String(p)) === marker) throw Object.assign(new Error("busy"), { code: "EBUSY" }); return unlink(p); };
  let first;
  try { first = how === "stop" ? RESET.stopPendingReset({ userData: user, holdsLock: true }) : RESET.honourPendingReset({ userData: user, holdsLock: true }); }
  finally { fs.unlinkSync = unlink; }
  const fresh = "{\"keys\":{\"ePack\":\"{\\\"custom\\\":[{\\\"id\\\":\\\"made-after\\\"}]}\"}}";
  fs.writeFileSync(path.join(user, "desk.json"), fresh);
  RESET.honourPendingReset({ userData: user, holdsLock: true });
  const survived = fs.existsSync(path.join(user, "desk.json")) && fs.readFileSync(path.join(user, "desk.json"), "utf8") === fresh;
  const ok = staged.ok === true && survived;
  check(ok, (how === "stop" ? "f5 Stop the reset, its marker refusing to go once, leaves the desk made after it in place at the next start: "
    : "f5 a reset whose marker will not go once it is done leaves the desk made after it in place at the next start: ")
    + brief({ first, survived }));
}

/* (R5) A RESET MARKER ANOTHER PROGRAM HOLDS OPEN: the pass completes while another program holds the pending marker without delete
   sharing, so Windows refuses a rename over it as it refuses its removal. `how` "done" the pass, "stop" Stop the reset, both under a real
   lock (an exclusive open, libuv's UV_FS_O_EXLOCK, taken as the pass first writes a file of its own beside the marker; Windows alone);
   "stub" the pass done with every rename onto the marker and its removal refused, on any system. What should stand: the desk made since. */
function r5(how) {
  if (how !== "stub" && process.platform !== "win32") { skip("R5 " + how + " under a real lock on the reset marker (an exclusive open: Windows)"); return; }
  const user = fs.mkdtempSync(path.join(WORK, "reset-"));
  fs.writeFileSync(path.join(user, "desk.json"), "{\"keys\":{}}");
  const marker = path.join(user, "reset-pending.json");
  const RESET = moduleOf("shell/desk-reset.cjs");
  const staged = RESET.stageReset({ userData: user });
  const at = p => path.resolve(String(p)) === marker;
  const unlink = fs.unlinkSync, rename = fs.renameSync, write = fs.writeFileSync;
  let fd = null, first = null;
  if (how === "stub") {
    fs.unlinkSync = p => { if (at(p)) throw Object.assign(new Error("busy"), { code: "EBUSY" }); return unlink(p); };
    fs.renameSync = (a, b) => { if (at(a) || at(b)) throw Object.assign(new Error("denied"), { code: "EPERM" }); return rename(a, b); };
  } else fs.writeFileSync = (f, ...a) => {
    if (fd === null && path.dirname(path.resolve(String(f))) === user && /^reset-/.test(path.basename(String(f)))) fd = fs.openSync(marker, 0x10000000 | fs.constants.O_RDONLY);
    return write(f, ...a);
  };
  try { first = how === "stop" ? RESET.stopPendingReset({ userData: user, holdsLock: true }) : RESET.honourPendingReset({ userData: user, holdsLock: true }); }
  finally { if (fd !== null) fs.closeSync(fd); fs.unlinkSync = unlink; fs.renameSync = rename; fs.writeFileSync = write; }
  const fresh = "{\"keys\":{\"ePack\":\"{\\\"custom\\\":[{\\\"id\\\":\\\"made-after\\\"}]}\"}}";
  fs.writeFileSync(path.join(user, "desk.json"), fresh);
  const second = RESET.honourPendingReset({ userData: user, holdsLock: true });
  const survived = fs.existsSync(path.join(user, "desk.json")) && fs.readFileSync(path.join(user, "desk.json"), "utf8") === fresh;
  check(staged.ok === true && survived && (how === "stub" || fd !== null), "R5 " + { done: "a reset pass done", stop: "Stop the reset", stub: "a reset pass done" }[how]
    + (how === "stub" ? " with every rename onto its marker and the marker's removal refused" : " while another program holds its marker open without delete sharing")
    + " leaves the desk made after it in place at the next start: " + brief({ first, lockTaken: fd !== null, second, survived, left: fs.readdirSync(user).filter(n => /^reset-/.test(n)) }));
}

const legs = [["f1", f1], ["D2", d2], ["D2 hashed", d2hashed], ["D2 unread", d2unread], ["D2 order", d2order], ["R1", r1], ["R1b", r1b], ["f3 kinds", f3kinds], ["f2", () => f2(true)], ["f2 control", () => f2(false)], ["f3", f3], ["f4", f4], ["f4 scope", f4scope], ["f4 open", f4open], ["f4 facts", f4facts], ["f10 one", () => f10({ what: "the loaded catalog with one conversation working", loaded: true, working: [true, false], say: ["A conversation in progress will be lost."] })],
  ["f10 two", () => f10({ what: "the loaded catalog with two conversations working", loaded: true, working: [true, true], say: ["Conversations in progress will be lost: 2."] })],
  ["f10 none", () => f10({ what: "the loaded catalog with no conversation working", loaded: true, working: [false, false], say: [] })],
  ["f10 other", () => f10({ what: "a catalog that is not loaded", loaded: false, working: [true, true], say: [] })], ["f11", f11],
  ["f5", () => f5("done")], ["f5 stop", () => f5("stop")],
  ["R5", () => r5("done")], ["R5 stop", () => r5("stop")], ["R5 stub", () => r5("stub")], ["f6", f6], ["f8", () => f8(true)], ["f8 control", () => f8(false)],
  ["r3 big", () => r3("big")], ["r3 half", () => r3("half")], ["r3 whole", () => r3("whole")], ["f9", f9], ["f9 control", f9control], ["f9 intent", () => f9intent(false)], ["f9 intent-control", () => f9intent(true)]];
/* ---- the plants: each mend's deciding line put back in a copy of its file's text, which turns its leg red; none under ETIUDA_PLANTS=off ---- */
/* [leg, product file, the change undoing its mend's deciding line (null where the line is not there once), what then goes wrong] */
const swap = (from, to) => text => (text.split(from).length === 2 ? text.split(from).join(to) : null);
const PLANTS = [
  ["f1", "shell/sync/sync.cjs", swap("      if (backup) { /* plant:restored-back */", "      if (false) { /* plant:restored-back */"), "a desk read from its backup merged as it stands, its missing card published as this computer's removal"],
  ["D2", "shell/main.js", swap("    if (!deskFromBackup) try { deskFromBackup = deskRestoredKept(); } /* plant:restored-kept */\n", "    try { void 0; }\n"), "the restore kept from an earlier run not read at a start, so its first merge publishes the card the backup lacked as a removal"],
  ["D2", "shell/main.js", swap("writeReplacing(storeSyncDir(\"restored.json\"), JSON.stringify({ kind: DESK_RESTORED_KIND, format: 1, items: deskFromBackup }));", "void 0;"), "the restore held in memory alone, so a run that merges nothing forgets it"],
  ["D2 hashed", "shell/main.js", swap("JSON.stringify({ kind: DESK_RESTORED_KIND, format: 1, items: deskFromBackup })", "JSON.stringify({ kind: DESK_RESTORED_KIND, format: 1, items: Object.assign({}, keys) })"), "the restore kept as the backup's own text, a copy of the desk"],
  ["D2 unread", "shell/main.js", swap("  try { /* plant:restored-unread */", "  if (false) try { /* plant:restored-unread */"), "a restore file that does not read as one left where it is, unsaid"],
  ["D2 unread", "shell/main.js", swap("  if (restoredUnread) noteRefused(restoredUnread, \"\", true); /* plant:restored-unread-said */", "  /* plant:restored-unread-said */"),
    "a restore file kept aside said only to the log, not to the page"],
  ["D2 unread", "shell/main.js", swap("noteRefused(r.kept, String(r.restored || \"\"), r.restore === true); });", "noteRefused(r.kept, String(r.restored || \"\")); });"),
    "the kept restore file said at the next start as the desk's own file"],
  ["D2 order", "shell/main.js", swap("const at = deskRefused.findIndex(r => r.restore === true); /* plant:refused-desk-first */", "const at = -1; /* plant:refused-desk-first */"),
    "the desk file's entry put after a carried restore's mark, so the page says everything else opened as it was"],
  ["D2 order", "shell/main.js", swap("if (r.kept !== kept) return true; deskRefusedSeen.add(r.kept); return false; }); /* plant:refused-seen-one */",
    "deskRefusedSeen.add(r.kept); return false; }); /* plant:refused-seen-one */"), "one dismissal marks every entry seen, the one not shown with it"],
  ["D2", "shell/main.js", swap("  try { fs.unlinkSync(storeSyncDir(\"restored.json\")); }", "  try { void 0; }"), "the restore's mark left once a merge has taken it"],
  ["f4", "src/modules/local-memory.js", swap("heldInto(k,was.keys[k],lsGet(k)); }); /* plant:bring-back-into */", "was.keys[k]; }); /* plant:bring-back-into */"), "Bring back puts the held layer back whole, over the card made since the clear"],
  ["f4", "src/modules/local-memory.js", swap("tabs:tabsInto(held,tabs)}; /* plant:bring-back-tabs */", "tabs:was.tabs}; /* plant:bring-back-tabs */"), "Bring back puts the tabs saved at the clear back whole, over the tab opened since"],
  ["f4 facts", "src/modules/local-memory.js", swap("  if(now==null) return held; /* plant:bring-back-null */\n", ""), "Bring back lets a field a later save wrote as none stand over the held text"],
  ["f10 one", "src/modules/catalog-offer.js", swap("  if(loaded){ snapshotActiveTab(); lost=tabs.filter(tabHasWork).length; } /* plant:delete-says-lost */", "  /* plant:delete-says-lost */"), "the question silent about the conversations the deletion ends"],
  ["f5", "shell/desk-reset.cjs", swap("  if ((doc && doc.done === true) || lstatOf(doneFile(user, markerKey(bytes, doc)))) { /* plant:reset-done-read */", "  if (false) { /* plant:reset-done-read */"), "a marker the finished pass could not remove is read as a reset still to run, so the next start deletes the desk made since"],
  ["R1", "shell/sync/sync.cjs", swap("    if (e.h === null) { if (now !== undefined) back[item] = null; continue; } /* plant:restored-removal */", "    if (e.h === null) continue; /* plant:restored-removal */"), "a removal the store holds is left as the backup had the item, so the removed card comes back on both computers"],
  ["R1b", "shell/sync/sync.cjs", swap("    if (e.h === null) { if (now !== undefined) back[item] = null; continue; } /* plant:restored-removal */", "    if (e.h === null) continue; /* plant:restored-removal */"), "the edit the removal dropped is left as the backup had it, so f9 reads it as another computer's edit and the card comes back, edited, on both"],
  ["R5", "shell/desk-reset.cjs", swap("    try { fs.writeFileSync(doneFile(user, markerKey(raw, doc)), \"{\\\"v\\\":1}\", { flag: \"wx\" }); }", "    try { writeMarker(user, { v: 1, userData: user, done: true }); }"), "the pass done is written over the marker, which a program holding it open refuses, so the next start runs the reset again"],
  ["f2", "shell/main.js", swap("deskBridge().write(page.from, keys, took, true); /* plant:desk-take-later */", "deskBridge().write(page.from, keys, took); /* plant:desk-take-later */"), "the page's write uses up what the sync took before the desk has it, so the refused write's retry gives nothing back"],
  ["f3", "shell/sync/sync.cjs", swap("<= CATALOG_MAX && readsWhole(v)) out[", "<= CATALOG_MAX) out["), "a catalog that does not parse travels as it stands"],
  ["f3 kinds", "shell/sync/sync.cjs", swap("<= CATALOG_MAX && readsWhole(v)) out[", "<= CATALOG_MAX) out["), "a half of each kind travels as it stands"],
  ["r3 big", "shell/sync/sync.cjs", swap("Object.keys(local).concat(held.filter(h => h.length > 2)).filter(", "Object.keys(local).filter("), "a held catalog left out of the names compared without case"],
  ["r3 half", "shell/sync/sync.cjs", swap("Object.keys(local).concat(held.filter(h => h.length > 2)).filter(", "Object.keys(local).filter("), "a held catalog left out of the names compared without case"],
  ["f6", "shell/sync/sync.cjs", swap("placed.has(foldOf(item)); /* plant:fold-clash */", "false; /* plant:fold-clash */"), "names compared with their case"],
  ["f6", "shell/sync/sync.cjs", swap("      if (v !== null && clash(item)) { keepAside(item, win, v); continue; } /* plant:fold-kept */\n", ""), "the other computer's catalog put in place over the one that folds onto it"],
  ["f6", "shell/main.js", swap("    fold: process.platform === \"win32\" || process.platform === \"darwin\", /* plant:fold-given */\n", ""), "the shell not telling the sync that the folder folds case"],
  ["f6", "shell/sync/sync.cjs", swap("    if (v === null && clash(item)) return;\n    patch[item] = v;", "    patch[item] = v;"), "a removal of the other computer's catalog put in place on the one that folds onto it"],
  ["f9", "shell/sync/sync.cjs", swap("typeof view[edit] !== \"string\") continue; /* plant:edit-brings-back */", "true) continue; /* plant:edit-brings-back */"), "the removal stands over an edit it never saw"],
  ["f9 control", "shell/sync/sync.cjs", swap("if (!was || !by || was.by === by.by) continue; /* plant:edit-two-writers */", "if (!was || !by) continue; /* plant:edit-two-writers */"), "a card one computer holds removed and edited is brought back"],
  ["f9 intent", "shell/sync/sync.cjs", swap("#(removed|intentRemoved)\\[\\](.+)$/.exec(item); /* plant:intent-brings-back */", "#(removed)\\[\\](.+)$/.exec(item); /* plant:intent-brings-back */"), "an intent's removal stands over an edit it never saw"],
  ["f9 intent-control", "shell/sync/sync.cjs", swap("if (!was || !by || was.by === by.by) continue; /* plant:edit-two-writers */", "if (!was || !by) continue; /* plant:edit-two-writers */"), "an intent one computer holds removed and edited is brought back"],
  ["f8", "shell/sync/sync.cjs", swap("return Number.isSafeInteger(s) && s > 0 && s < now ? s : now; }; /* plant:saved-at-stamp */", "return now; }; /* plant:saved-at-stamp */"), "a change stamped when it is merged"],
  ["f8", "shell/main.js", swap("  if (next) try { deskSavedAt = savedAtNow(deskKeys || {}, next); }", "  if (false) try { deskSavedAt = savedAtNow(deskKeys || {}, next); }"), "no save time recorded"],
  ["f8", "shell/main.js", swap("    deskSavedAt = savedAtKept(doc && doc.savedAt); /* plant:saved-at-read */\n", ""), "the save times not read back from desk.json at a start"],
  ["f8", "shell/main.js", swap("    saved: item => (Object.prototype.hasOwnProperty.call(deskSavedAt, item) ? deskSavedAt[item] : storeFileSaved(item)), /* plant:saved-at-given */\n", ""), "the save times not handed to the sync"],
];
const only = process.argv.slice(2);
const chosen = name => !only.length || only.indexOf(name.split(" ")[0]) >= 0;
const runLeg = (name, fn) => { try { fn(); } catch (e) { check(false, name + " threw " + (e && e.stack ? e.stack.split("\n").slice(0, 4).join(" | ") : e)); } };
try {
  const green = {};
  for (const [name, fn] of legs) {
    if (!chosen(name)) continue;
    const was = failed;
    runLeg(name, fn);
    green[name] = failed === was;
  }
  for (const [leg, rel, change, what] of PLANTS) {
    if (!chosen(leg)) continue;
    const line = "p " + leg + " in a copy of " + rel + " turns " + leg + " red (" + what + ")";
    if (PLANTS_OFF) { skip(line); continue; }
    const next = change(textOf(rel));
    if (next === null) { check(false, line + ": the plant's line is not in " + rel + " once"); continue; }
    const seen = [];
    recording = seen;
    PLANTED[rel] = next;
    try { runLeg(leg, legs.find(l => l[0] === leg)[1]); }
    finally { recording = null; delete PLANTED[rel]; skew = 0; }
    if (!seen.length) { skip(line + ": its leg skips here"); continue; }
    const red = seen.some(r => !r.ok);
    check(green[leg] === true && red, line + ": " + (red ? "the leg turned red" : "the leg still held"));
  }
} finally {
  Date.now = REAL_NOW;
  fs.rmSync(WORK, { recursive: true, force: true });
}
console.log("#counts checks=" + asserted + " skipped=" + skipped + " failures=" + failed);
console.log("desk-store-faults " + (failed ? "FAILED " + failed + " of " : "passed ") + asserted + " check(s)");
process.exit(failed ? 1 : 0);
