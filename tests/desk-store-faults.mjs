/* A PERSON'S STORE, ITS KNOWN FAULTS: each leg plays one sequence that loses a person's work on today's code, and asserts what should
 * stand instead, so it turns green once mended. A named gate (npm run store-faults), off the node chain while any leg is red: node tests/desk-store-faults.mjs [f1 f2 ...]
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
import { fileURLToPath } from "node:url";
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

let asserted = 0, failed = 0, skipped = 0, probe = null;
function check(ok, line) {
  if (probe) { probe.push(!!ok); return; }
  asserted++;
  if (ok) console.log("  ok   " + line);
  else { failed++; console.log("  FAIL " + line); }
}
function skip(line) { skipped++; console.log("  SKIP  " + line); }
const brief = o => JSON.stringify(o);

/* One clock for every shell booted here: the store's sync reads Date.now at each merge. */
const DAY = 24 * 60 * 60 * 1000;
const REAL_NOW = Date.now;
let skew = 0;
Date.now = () => REAL_NOW() + skew;

/* ---- the shell, evaluated whole; `fsWrap` stands in front of its file system ---- */
const TAIL = "\n__test.T = { patchDesk, storeSyncLocal, storeSyncApply, storeSyncFolder, branchIdentity,"
  + " storeSyncOf: relay => { relayLayer = relay; return storeSyncOf(); }, sync: () => storeSyncing,"
  + " keys: () => { if (deskKeys === undefined) deskKeys = readDesk(); return deskKeys; } };";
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
  return Object.assign({}, CHANNEL, { createChannel: opts => { c.onHere = opts.onHere; return { program: { loadTeamFile() {} }, start() {}, kick() {}, stop: async () => {}, idle: async () => {} }; } });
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
function f4() {
  const src = textOf("src/modules/local-memory.js");
  const LAYER = extractDecl(fs.readFileSync(path.join(ROOT, "src", "modules", "storage.js"), "utf8"), "const LAYER_KEYS=").replace(/^const LAYER_KEYS=/, "").replace(/;\s*$/, "");
  const markers = ["function catalogKeep(", "const CLEAR_KEEP_LAYER=", "const CLEAR_KEEP_PACK=", "function packKept(", "function keepKeys(", "function putBack(",
    "let clearedHold=", "function clearedHeld(", "function clearLocalMemory(", "function mergeById(", "function heldInto(", "function tabsInto(", "function bringBackCleared("];
  const w = { ls: { "eab12~Pack": JSON.stringify({ custom: [{ id: "u1" }], searchMisses: 3 }), eLayers: "[\"eab12~\"]" }, ss: {} };
  const session = ids => JSON.stringify({ v: 1, tabs: ids.map(id => ({ id, pax: "" })), activeTabId: ids[ids.length - 1], order: ids, screens: [] });
  w.ss.eSessionTabs = session(["t-a"]);
  const F = new Function("E_CATALOG_STORE", "E_CATALOG_KEY", "E_NS", "nsKey", "hooks", "flushStats", "clearTimeout", "tabSaveTimer",
    "saveTabSession", "ssGet", "ssSet", "ssDel", "TAB_KEY", "lsGet", "lsSet", "lsDel", "eLayers", "offerUndo", "LAYER_KEYS", "edCatalogTaken",
    "originOf", "document",
    markers.map(m => extractDecl(src, m)).join("\n") + "\nreturn { clearLocalMemory, bringBackCleared };")(
    "eCatalog", "eCatalogOk", "e", k => "e" + k, { flushPillState() {}, restartDesk() {} }, () => {}, () => {}, null, () => {},
    k => (k in w.ss ? w.ss[k] : null), (k, v) => { w.ss[k] = String(v); }, k => { delete w.ss[k]; }, "eSessionTabs",
    k => (k in w.ls ? w.ls[k] : null), (k, v) => { w.ls[k] = String(v); return true; }, k => { delete w.ls[k]; }, () => ["eab12~"],
    () => {}, JSON.parse(LAYER), () => {}, () => () => null, { getElementById: () => null });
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

const legs = [["f1", f1], ["R1", r1], ["f2", () => f2(true)], ["f2 control", () => f2(false)], ["f3", f3], ["f4", f4], ["f5", () => f5("done")], ["f5 stop", () => f5("stop")], ["R5", () => r5("done")], ["R5 stop", () => r5("stop")], ["R5 stub", () => r5("stub")],
  ["f6", f6], ["f8", () => f8(true)], ["f8 control", () => f8(false)], ["f9", f9]];
const only = process.argv.slice(2);
/* [leg, product file, the change undoing its mend's deciding line (null where the line is not there once), what then goes wrong] */
const swap = (from, to) => text => (text.split(from).length === 2 ? text.split(from).join(to) : null);
const PLANTS = [
  ["f1", "shell/sync/sync.cjs", swap("      if (backup) { /* plant:restored-back */", "      if (false) { /* plant:restored-back */"), "a desk read from its backup merged as it stands, its missing card published as this computer's removal"],
  ["f4", "src/modules/local-memory.js", swap("heldInto(k,was.keys[k],lsGet(k)); }); /* plant:bring-back-into */", "was.keys[k]; }); /* plant:bring-back-into */"), "Bring back puts the held layer back whole, over the card made since the clear"],
  ["f4", "src/modules/local-memory.js", swap("tabs:tabsInto(was.tabs,ssGet(TAB_KEY))}; /* plant:bring-back-tabs */", "tabs:was.tabs}; /* plant:bring-back-tabs */"), "Bring back puts the tabs saved at the clear back whole, over the tab opened since"],
  ["f5", "shell/desk-reset.cjs", swap("  if ((doc && doc.done === true) || lstatOf(doneFile(user, markerKey(bytes, doc)))) { /* plant:reset-done-read */", "  if (false) { /* plant:reset-done-read */"), "a marker the finished pass could not remove is read as a reset still to run, so the next start deletes the desk made since"],
  ["R1", "shell/sync/sync.cjs", swap("    if (e.h === null) { if (now !== undefined) back[item] = null; continue; } /* plant:restored-removal */", "    if (e.h === null) continue; /* plant:restored-removal */"), "a removal the store holds is left as the backup had the item, so the removed card comes back on both computers"],
  ["R5", "shell/desk-reset.cjs", swap("    try { fs.writeFileSync(doneFile(user, markerKey(raw, doc)), \"{\\\"v\\\":1}\", { flag: \"wx\" }); }", "    try { writeMarker(user, { v: 1, userData: user, done: true }); }"), "the pass done is written over the marker, which a program holding it open refuses, so the next start runs the reset again"],
  ["f2", "shell/main.js", swap("deskBridge().write(page.from, keys, took, true); /* plant:desk-take-later */", "deskBridge().write(page.from, keys, took); /* plant:desk-take-later */"), "the page's write uses up what the sync took before the desk has it, so the refused write's retry gives nothing back"],
];
try {
  const green = {};
  for (const [name, fn] of legs) {
    if (only.length && only.indexOf(name.split(" ")[0]) < 0) continue;
    const was = failed;
    try { fn(); } catch (e) { check(false, name + " threw " + (e && e.stack ? e.stack.split("\n").slice(0, 4).join(" | ") : e)); }
    green[name] = failed === was;
  }
  for (const [name, rel, change, what] of PLANTS) {
    if (only.length && only.indexOf(name) < 0) continue;
    const line = "p " + name + " in a copy of " + rel + " turns " + name + " red (" + what + ")";
    if (PLANTS_OFF) { skip(line); continue; }
    const next = change(textOf(rel));
    if (next === null) { check(false, line + ": the plant's line is not in " + rel + " once"); continue; }
    PLANTED[rel] = next;
    probe = [];
    let threw = "";
    try { legs.find(l => l[0] === name)[1](); } catch (e) { threw = String(e && e.message || e); }
    const red = threw !== "" || probe.some(ok => !ok);
    probe = null;
    delete PLANTED[rel];
    check(green[name] === true && red, line + ": " + (red ? "the leg turned red" + (threw ? " (threw " + threw.slice(0, 120) + ")" : "") : "the leg still held"));
  }
} finally {
  Date.now = REAL_NOW;
  fs.rmSync(WORK, { recursive: true, force: true });
}
console.log("#counts checks=" + asserted + " skipped=" + skipped + " failures=" + failed);
console.log("desk-store-faults " + (failed ? "FAILED " + failed + " of " : "passed ") + asserted + " check(s)");
process.exit(failed ? 1 : 0);
